import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PALETTE,
  DEFAULT_API_BASE_URL,
  normalizeApiBaseUrl,
  getRoleGroup,
  ROUTES,
} from '../js/config.js';
import { isRouteAllowedForUser, getDefaultRouteForUser } from '../js/app.js';
import { buildQueryString, ApiError } from '../js/api.js';
import { buildSeedStore, SEMILLA_FIJA } from './support/test-fixtures.js';
import {
  computeAnalyticsFromIncidentes,
  normalizeBackendAnalytics,
  getIsoMondayWeekInfo,
} from '../js/analytics-engine.js';
import { buildTrendLineModel, buildSmoothCurvePath, niceCeiling } from '../js/charts.js';
import { createStaticServer } from '../server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

describe('Pruebas Unitarias IRIS Frontend (INC-12 · INC-20 · INC-24)', () => {
  let staticServer;
  let staticUrl;

  before(async () => {
    staticServer = createStaticServer({ apiBaseUrl: 'http://localhost:3000/api/v1' });
    await new Promise((resolve) => {
      staticServer.listen(0, '127.0.0.1', () => {
        const { port } = staticServer.address();
        staticUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (staticServer) {
      await new Promise((resolve) => staticServer.close(resolve));
    }
  });

  it('1. Verifica paleta futurista exacta de 6 colores en config.js y styles.css', () => {
    const expectedColors = ['#06141B', '#11212D', '#253745', '#4A5C6A', '#9BA8AB', '#CCD0CF'];
    assert.deepEqual(Object.values(PALETTE), expectedColors);

    const cssContent = fs.readFileSync(path.join(ROOT_DIR, 'css', 'styles.css'), 'utf8');
    for (const hex of expectedColors) {
      assert.ok(
        cssContent.toUpperCase().includes(hex),
        `El color obligatorio ${hex} debe estar definido en css/styles.css`,
      );
    }
  });

  it('2. Normaliza direcciones de API (ajustes de URLs, protocolo seguro y prefijo /api/v1)', () => {
    assert.equal(normalizeApiBaseUrl(''), DEFAULT_API_BASE_URL);
    assert.equal(normalizeApiBaseUrl('http://localhost:3000'), 'http://localhost:3000/api/v1');
    assert.equal(normalizeApiBaseUrl('http://localhost:3000/'), 'http://localhost:3000/api/v1');
    assert.equal(normalizeApiBaseUrl('http://127.0.0.1:3000/api/v1///'), 'http://127.0.0.1:3000/api/v1');

    assert.throws(() => normalizeApiBaseUrl('javascript:alert(1)'));
    assert.throws(() => normalizeApiBaseUrl('ftp://localhost:3000/api/v1'));
    assert.throws(() => normalizeApiBaseUrl('no-es-url'));
  });

  it('3. Construye cadenas de consulta limpias y mapea errores de validación de iris-backend ({ campo, mensaje })', () => {
    const qs = buildQueryString({
      categoriaId: 3,
      prioridadId: '',
      estadoId: undefined,
      desde: '2026-09-01',
      hasta: null,
    });
    assert.equal(qs, '?categoriaId=3&desde=2026-09-01');

    const err = new ApiError('Los datos enviados no son válidos.', 400, [
      { campo: 'titulo', mensaje: 'El título no puede estar vacío.' },
      { field: 'categoriaId', message: 'Categoría inválida.' },
    ]);
    assert.equal(err.status, 400);
    assert.equal(err.errors.length, 2);
    assert.equal(err.errors[0].campo, 'titulo');
    assert.equal(err.errors[0].field, 'titulo');
    assert.equal(err.errors[1].campo, 'categoriaId');
  });

  it('4. Verifica paridad exacta del dataset semilla determinista (20260831) y los 7 indicadores SQL (Prueba #5)', () => {
    const store = buildSeedStore(SEMILLA_FIJA);
    assert.equal(store.catalogos.categorias.length, 5);
    assert.equal(store.catalogos.estados.length, 4);
    assert.equal(store.catalogos.prioridades.length, 4);
    assert.equal(store.catalogos.usuarios.length, 10);
    assert.equal(store.articulos.length, 28);
    assert.equal(store.articulos.filter((a) => a.activo && a.verificado).length, 25);
    assert.equal(store.incidentes.length, 150);

    const analytics = computeAnalyticsFromIncidentes(store.incidentes, store.catalogos, {
      granularidad: 'semanal',
    });

    // 150 incidentes totales, 105 resueltos/cerrados = 70.0%
    assert.equal(analytics.resumen.totalIncidentes, 150);
    assert.equal(analytics.resumen.resueltos, 105);
    assert.equal(analytics.resumen.pendientes, 45);
    assert.equal(analytics.tasaResolucion.porcentaje, 70.0);

    // 12 semanas exactas con distribución [10, 11, 12, 13, 12, 14, 13, 12, 13, 14, 13, 13]
    assert.equal(analytics.tendencia.length, 12);
    assert.deepEqual(
      analytics.tendencia.map((t) => t.total),
      [10, 11, 12, 13, 12, 14, 13, 12, 13, 14, 13, 13],
    );

    // Suma de frecuencias por categoría y por prioridad igual a 150
    const sumCat = analytics.porCategoria.reduce((s, c) => s + c.total, 0);
    const sumPrio = analytics.porPrioridad.reduce((s, p) => s + p.total, 0);
    assert.equal(sumCat, 150);
    assert.equal(sumPrio, 150);
    assert.ok(analytics.categoriaRecurrente !== null);
    assert.ok(analytics.resumen.tiempoPromedioHoras > 0);

    // Verificar tendencia diaria sin errores
    const daily = computeAnalyticsFromIncidentes(store.incidentes, store.catalogos, {
      granularidad: 'diaria',
    });
    assert.ok(daily.tendencia.length > 20);
    assert.equal(daily.tendencia.reduce((s, d) => s + d.total, 0), 150);
  });

  it('5. Endurece modelos de gráficos JS frente a valores extremos, vacíos, NaN e Infinity', () => {
    const emptyModel = buildTrendLineModel([]);
    assert.equal(emptyModel.points.length, 0);
    assert.ok(Number.isFinite(emptyModel.maxY));

    const poisonedModel = buildTrendLineModel([
      { label: 'S1', total: 'invalido', resueltos: NaN },
      { label: 'S2', total: Infinity, resueltos: -20 },
      { label: 'S3', total: 14, resueltos: 9 },
    ]);
    assert.equal(poisonedModel.points.length, 3);
    for (const pt of poisonedModel.points) {
      assert.ok(Number.isFinite(pt.x));
      assert.ok(Number.isFinite(pt.yTotal));
      assert.ok(Number.isFinite(pt.yRes));
    }

    assert.ok(Number.isFinite(niceCeiling(1.6e308)));
    assert.equal(getIsoMondayWeekInfo('2026-08-31T10:00:00.000Z').key, '2026-W36');
    assert.equal(buildSmoothCurvePath([]), '');
    assert.ok(buildSmoothCurvePath([[10, 40], [50, 20], [90, 30]]).includes(' C '));

    // Normalizador de contrato backend /analitica/*
    const norm = normalizeBackendAnalytics({
      resumen: { total: 40, resueltos: 30, horasPromedio: 12.4 },
      porCategoria: [{ id: 3, nombre: 'Conectividad', frecuencia: 18, porcentaje: 45 }],
      tendencia: [{ semana: '2026-W40', incidentes: 12, resueltos: 9 }],
      tasaResolucion: { total: 40, resueltos: 30, porcentaje: 75 },
      tiempoPromedio: [{ id: 3, nombre: 'Conectividad', resueltos: 15, horas_promedio: 8.5 }],
      porPrioridad: [{ id: 4, nombre: 'Crítica', total: 5, porcentaje: 12.5 }],
      categoriaRecurrente: { id: 3, nombre: 'Conectividad', total: 18, porcentaje: 45 },
    });
    assert.equal(norm.resumen.totalIncidentes, 40);
    assert.equal(norm.resumen.tasaResolucionPct, 75);
    assert.equal(norm.porCategoria[0].categoria, 'Conectividad');
    assert.equal(norm.tiempoPromedioPorCategoria[0].horasPromedio, 8.5);
  });

  it('6. Servidor estático sirve index.html con inyección de API, activos CSS/JS y devuelve 404 en módulos inexistentes', async () => {
    const htmlRes = await fetch(`${staticUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('window.__IRIS_API_URL__ = "http://localhost:3000/api/v1"'));
    assert.ok(html.includes('id="sidebar"'));
    assert.ok(html.includes('id="sidebar-collapse-btn"'));

    const cssRes = await fetch(`${staticUrl}/css/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.ok(cssRes.headers.get('content-type').includes('text/css'));

    const jsRes = await fetch(`${staticUrl}/js/app.js`);
    assert.equal(jsRes.status, 200);
    assert.ok(jsRes.headers.get('content-type').includes('application/javascript'));

    const missingJs = await fetch(`${staticUrl}/js/no-existe.js`);
    assert.equal(missingJs.status, 404);
  });

  it('7. Valida agrupación de roles y control de acceso por ruta (Usuario, Técnico/Experto, Admin/Jefe)', () => {
    assert.equal(getRoleGroup('usuario'), 'usuario');
    assert.equal(getRoleGroup('tecnico'), 'tecnico');
    assert.equal(getRoleGroup('experto'), 'tecnico');
    assert.equal(getRoleGroup('jefe_soporte'), 'admin');
    assert.equal(getRoleGroup('admin'), 'admin');

    const uUsr = { id: 11, rol: 'usuario' };
    const uTec = { id: 3, rol: 'experto' };
    const uAdm = { id: 12, rol: 'admin' };

    assert.equal(getDefaultRouteForUser(uUsr), ROUTES.MI_SOPORTE);
    assert.equal(getDefaultRouteForUser(uTec), ROUTES.MI_DESEMPENO);
    assert.equal(getDefaultRouteForUser(uAdm), ROUTES.DASHBOARD);

    // Seguridad de rutas por rol
    assert.equal(isRouteAllowedForUser(ROUTES.ADMINISTRACION, uUsr), false);
    assert.equal(isRouteAllowedForUser(ROUTES.PENDIENTES, uTec), false);
    assert.equal(isRouteAllowedForUser(ROUTES.MI_SOPORTE, uUsr), true);
    assert.equal(isRouteAllowedForUser(ROUTES.MI_DESEMPENO, uTec), true);
    assert.equal(isRouteAllowedForUser(ROUTES.ADMINISTRACION, uAdm), true);
    assert.equal(isRouteAllowedForUser(ROUTES.PERFIL, uUsr), true);
    assert.equal(isRouteAllowedForUser(ROUTES.PERFIL, uTec), true);
    assert.equal(isRouteAllowedForUser(ROUTES.PERFIL, uAdm), true);
  });
});
