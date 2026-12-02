import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import { apiRequest, irisApi, ApiError } from '../js/api.js';
import { fetchDashboardAnalytics } from '../js/analytics-engine.js';
import { buildSeedStore, SEMILLA_FIJA } from './support/test-fixtures.js';

/**
 * Emulador HTTP fiel al contrato OpenAPI 3.1.0 de iris-backend (origin/develop):
 * - Prefijo /api/v1
 * - Respuesta éxito: { ok: true, data }
 * - Respuesta error: { ok: false, status, message, details }
 * - Permite conmutar si /analitica/* está montado (200) o pendiente (404) para validar ambos caminos.
 * - Solo existen los roles usuario y admin; la sesión simulada es la del administrador SESION_ADMIN_ID.
 * - No existe POST /usuarios: el alta de cuentas es únicamente el registro público.
 */
const SESION_ADMIN_ID = 1;
const CONTRASENA_VIGENTE = 'ClaveVigente1';

function createContractBackendServer({ enableAnaliticaEndpoints = true } = {}) {
  const store = buildSeedStore(SEMILLA_FIJA);
  const usuarios = [
    { id: 1, nombre: 'Marta Gómez', correo: 'marta@iris.local', rol: 'admin', activo: true },
    { id: 2, nombre: 'Ricardo Salazar', correo: 'ricardo@iris.local', rol: 'usuario', activo: true },
    { id: 3, nombre: 'Elena Ruiz', correo: 'elena@iris.local', rol: 'usuario', activo: true },
  ];
  let analiticaEnabled = enableAnaliticaEndpoints;

  const sendJson = (res, status, body, extraHeaders = {}) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    });
    res.end(JSON.stringify(body));
  };
  const sendInvalid = (res, details) =>
    sendJson(res, 400, { ok: false, status: 400, message: 'Los datos enviados no son válidos.', details });
  const sendNotFound = (res, message) => sendJson(res, 404, { ok: false, status: 404, message, details: null });

  const server = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url, 'http://127.0.0.1');
    const pathname = parsedUrl.pathname;
    const query = Object.fromEntries(parsedUrl.searchParams.entries());

    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      let body = {};
      if (chunks.length > 0) {
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        } catch {
          return sendJson(res, 400, {
            ok: false,
            status: 400,
            message: 'El cuerpo de la petición no es un JSON válido.',
            details: null,
          });
        }
      }

      if (pathname === '/api/v1/health' && req.method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          data: {
            servicio: 'iris-backend',
            estado: 'operativo',
            baseDatos: 'conectada',
            fecha: new Date().toISOString(),
          },
        });
      }

      if (pathname === '/api/v1/catalogos' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, data: store.catalogos });
      }

      if (pathname === '/api/v1/rate-limited') {
        return sendJson(
          res,
          429,
          {
            ok: false,
            status: 429,
            message: 'Hiciste demasiadas solicitudes en poco tiempo.',
            details: { reintentarEnSegundos: 25 },
          },
          { 'Retry-After': '25' },
        );
      }

      // Incidentes CRUD (RF01)
      if (pathname === '/api/v1/incidentes' && req.method === 'GET') {
        const list = store.incidentes.filter((inc) => {
          if (query.categoriaId && Number(query.categoriaId) !== inc.categoria.id) return false;
          if (query.prioridadId && Number(query.prioridadId) !== inc.prioridad.id) return false;
          if (query.estadoId && Number(query.estadoId) !== inc.estado.id) return false;
          const day = inc.fechaCreacion.slice(0, 10);
          if (query.desde && day < query.desde) return false;
          if (query.hasta && day > query.hasta) return false;
          return true;
        });
        return sendJson(res, 200, { ok: true, data: list });
      }

      if (pathname === '/api/v1/incidentes' && req.method === 'POST') {
        const details = [];
        if (!body.titulo || !String(body.titulo).trim()) {
          details.push({ campo: 'titulo', mensaje: 'El título no puede estar vacío.' });
        }
        if (!body.descripcion || !String(body.descripcion).trim()) {
          details.push({ campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' });
        }
        const cat = store.catalogos.categorias.find((c) => c.id === Number(body.categoriaId));
        const prio = store.catalogos.prioridades.find((p) => p.id === Number(body.prioridadId));
        const usr = store.catalogos.usuarios.find((u) => u.id === Number(body.usuarioId));
        if (!cat) details.push({ campo: 'categoriaId', mensaje: 'La categoría indicada no existe.' });
        if (!prio) details.push({ campo: 'prioridadId', mensaje: 'La prioridad indicada no existe.' });
        if (!usr) details.push({ campo: 'usuarioId', mensaje: 'El usuario responsable no existe.' });

        if (details.length > 0) {
          return sendJson(res, 400, {
            ok: false,
            status: 400,
            message: 'Los datos enviados no son válidos.',
            details,
          });
        }

        const nuevo = {
          id: store.incidentes.length + 1,
          titulo: String(body.titulo).trim(),
          descripcion: String(body.descripcion).trim(),
          categoria: { id: cat.id, nombre: cat.nombre },
          prioridad: { id: prio.id, nombre: prio.nombre },
          estado: { id: 1, nombre: 'Abierto' },
          responsable: { id: usr.id, nombre: usr.nombre },
          fechaCreacion: new Date().toISOString(),
          fechaResolucion: null,
        };
        store.incidentes.unshift(nuevo);
        return sendJson(res, 201, { ok: true, data: nuevo });
      }

      const incEstadoMatch = /^\/api\/v1\/incidentes\/(\d+)\/estado$/.exec(pathname);
      if (incEstadoMatch && req.method === 'PATCH') {
        const inc = store.incidentes.find((i) => i.id === Number(incEstadoMatch[1]));
        if (!inc) {
          return sendJson(res, 404, { ok: false, status: 404, message: 'El incidente no existe.', details: null });
        }
        const est = store.catalogos.estados.find((e) => e.id === Number(body.estadoId));
        if (!est) {
          return sendJson(res, 400, {
            ok: false,
            status: 400,
            message: 'Los datos enviados no son válidos.',
            details: [{ campo: 'estadoId', mensaje: 'Estado inválido.' }],
          });
        }
        inc.estado = { id: est.id, nombre: est.nombre };
        if (est.nombre === 'Resuelto' && !inc.fechaResolucion) {
          inc.fechaResolucion = new Date().toISOString();
        }
        return sendJson(res, 200, { ok: true, data: inc });
      }

      const incPrioridadMatch = /^\/api\/v1\/incidentes\/(\d+)\/prioridad$/.exec(pathname);
      if (incPrioridadMatch && req.method === 'PATCH') {
        const inc = store.incidentes.find((i) => i.id === Number(incPrioridadMatch[1]));
        if (!inc) return sendNotFound(res, 'El incidente no existe.');
        const prio = store.catalogos.prioridades.find((p) => p.id === Number(body.prioridadId));
        if (!prio) return sendInvalid(res, [{ campo: 'prioridadId', mensaje: 'Prioridad inválida.' }]);
        inc.prioridad = { id: prio.id, nombre: prio.nombre };
        return sendJson(res, 200, { ok: true, data: inc });
      }

      // Catálogos: alta de áreas tecnológicas (solo admin)
      if (pathname === '/api/v1/catalogos/categorias' && req.method === 'POST') {
        const nombre = String(body.nombre || '').trim();
        if (!nombre) return sendInvalid(res, [{ campo: 'nombre', mensaje: 'El nombre no puede estar vacío.' }]);
        const nueva = { id: store.catalogos.categorias.length + 1, nombre };
        store.catalogos.categorias.push(nueva);
        return sendJson(res, 201, { ok: true, data: nueva });
      }

      // Perfil propio (nombre, correo y contraseña)
      if (pathname === '/api/v1/auth/yo' && req.method === 'PATCH') {
        const yo = usuarios.find((u) => u.id === SESION_ADMIN_ID);
        const details = [];
        if (!String(body.nombre || '').trim()) details.push({ campo: 'nombre', mensaje: 'El nombre no puede estar vacío.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.correo || ''))) {
          details.push({ campo: 'correo', mensaje: 'El correo no es válido.' });
        }
        if (body.nuevaContrasena && body.contrasenaActual !== CONTRASENA_VIGENTE) {
          details.push({ campo: 'contrasenaActual', mensaje: 'La contraseña actual no es correcta.' });
        }
        if (details.length > 0) return sendInvalid(res, details);
        yo.nombre = String(body.nombre).trim();
        yo.correo = body.correo;
        return sendJson(res, 200, { ok: true, data: { id: yo.id, nombre: yo.nombre, correo: yo.correo, rol: yo.rol } });
      }

      // Usuarios y roles (solo admin; sin alta: el registro público ya existe)
      if (pathname === '/api/v1/usuarios' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, data: usuarios });
      }

      const usuarioRolMatch = /^\/api\/v1\/usuarios\/(\d+)\/rol$/.exec(pathname);
      if (usuarioRolMatch && req.method === 'PATCH') {
        const usuario = usuarios.find((u) => u.id === Number(usuarioRolMatch[1]));
        if (!usuario) return sendNotFound(res, 'El usuario no existe.');
        if (body.rol !== 'usuario' && body.rol !== 'admin') {
          return sendInvalid(res, [{ campo: 'rol', mensaje: 'El rol debe ser usuario o admin.' }]);
        }
        if (usuario.id === SESION_ADMIN_ID) {
          return sendJson(res, 409, {
            ok: false,
            status: 409,
            message: 'Un administrador no puede cambiar su propio rol.',
            details: null,
          });
        }
        usuario.rol = body.rol;
        return sendJson(res, 200, { ok: true, data: usuario });
      }

      // Artículos CRUD (RF02)
      if (pathname === '/api/v1/articulos' && req.method === 'GET') {
        const list = store.articulos.filter((a) => {
          if (query.categoriaId && Number(query.categoriaId) !== a.categoria.id) return false;
          if (query.activo !== undefined && Boolean(a.activo) !== (query.activo === 'true')) return false;
          if (query.verificado !== undefined && Boolean(a.verificado) !== (query.verificado === 'true')) return false;
          return true;
        });
        return sendJson(res, 200, { ok: true, data: list });
      }

      if (pathname === '/api/v1/articulos' && req.method === 'POST') {
        const cat = store.catalogos.categorias.find((c) => c.id === Number(body.categoriaId));
        if (!body.titulo || !cat) {
          return sendJson(res, 400, {
            ok: false,
            status: 400,
            message: 'Los datos enviados no son válidos.',
            details: [{ campo: 'titulo', mensaje: 'Datos incompletos.' }],
          });
        }
        const now = new Date().toISOString();
        const nuevo = {
          id: store.articulos.length + 1,
          titulo: body.titulo,
          problema: body.problema,
          sintomas: body.sintomas,
          causa: body.causa,
          solucion: body.solucion,
          categoria: { id: cat.id, nombre: cat.nombre },
          activo: true,
          verificado: false,
          fechaCreacion: now,
          fechaActualizacion: now,
        };
        store.articulos.unshift(nuevo);
        return sendJson(res, 201, { ok: true, data: nuevo });
      }

      const artEstadoMatch = /^\/api\/v1\/articulos\/(\d+)\/estado$/.exec(pathname);
      if (artEstadoMatch && req.method === 'PATCH') {
        const art = store.articulos.find((a) => a.id === Number(artEstadoMatch[1]));
        if (!art) return sendJson(res, 404, { ok: false, status: 404, message: 'No encontrado.', details: null });
        if (typeof body.activo === 'boolean') art.activo = body.activo;
        if (typeof body.verificado === 'boolean') art.verificado = body.verificado;
        return sendJson(res, 200, { ok: true, data: art });
      }

      // Asistencia RAG, Historial y Calificación (RF04/RF05/RF08)
      const asistMatch = /^\/api\/v1\/incidentes\/(\d+)\/asistencia$/.exec(pathname);
      if (asistMatch && req.method === 'POST') {
        if (!body.descripcion || !String(body.descripcion).trim()) {
          return sendJson(res, 400, {
            ok: false,
            status: 400,
            message: 'Los datos enviados no son válidos.',
            details: [{ campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' }],
          });
        }
        return sendJson(res, 200, {
          ok: true,
          data: {
            consultaId: 1,
            respuestaId: 10,
            estado: 'Respondida',
            solucion: 'Reiniciar servicio VPN y limpiar caché DNS [1].',
            pasos: ['Reiniciar cliente VPN.', 'Ejecutar ipconfig /flushdns.'],
            fuentes: [{ articuloId: 15, titulo: 'VPN conecta pero no llegan los recursos internos', similitud: 0.87 }],
            mensaje: 'Orientación generada a partir de 1 artículo verificado.',
          },
        });
      }

      const califMatch = /^\/api\/v1\/respuestas\/(\d+)\/calificacion$/.exec(pathname);
      if (califMatch && req.method === 'POST') {
        if (!Number.isInteger(body.puntuacion) || body.puntuacion < 1 || body.puntuacion > 5) {
          return sendJson(res, 400, {
            ok: false,
            status: 400,
            message: 'La puntuación debe ser de 1 a 5.',
            details: [{ campo: 'puntuacion', mensaje: 'Fuera de rango.' }],
          });
        }
        return sendJson(res, 201, {
          ok: true,
          data: {
            puntuacion: body.puntuacion,
            comentario: body.comentario || null,
            fechaCreacion: new Date().toISOString(),
          },
        });
      }

      // Analítica SQL (/api/v1/analitica/*)
      if (pathname.startsWith('/api/v1/analitica/') && req.method === 'GET') {
        if (!analiticaEnabled) {
          return sendJson(res, 404, {
            ok: false,
            status: 404,
            message: 'La ruta solicitada no existe.',
            details: null,
          });
        }
        if (pathname === '/api/v1/analitica/resumen') {
          return sendJson(res, 200, {
            ok: true,
            data: { totalIncidentes: 150, resueltos: 105, tasaResolucionPct: 70, tiempoPromedioHoras: 28.4 },
          });
        }
        if (pathname === '/api/v1/analitica/por-categoria') {
          return sendJson(res, 200, {
            ok: true,
            data: [{ categoriaId: 1, categoria: 'Software', total: 42, porcentaje: 28 }],
          });
        }
        if (pathname === '/api/v1/analitica/tendencia') {
          return sendJson(res, 200, {
            ok: true,
            data: [{ periodo: '2026-W36', label: 'S36', total: 10, resueltos: 8 }],
          });
        }
        if (pathname === '/api/v1/analitica/tasa-resolucion') {
          return sendJson(res, 200, {
            ok: true,
            data: { total: 150, resueltos: 105, porcentaje: 70 },
          });
        }
        if (pathname === '/api/v1/analitica/tiempo-promedio') {
          return sendJson(res, 200, {
            ok: true,
            data: [{ categoriaId: 1, categoria: 'Software', incidentesResueltos: 30, horasPromedio: 26.2 }],
          });
        }
        if (pathname === '/api/v1/analitica/por-prioridad') {
          return sendJson(res, 200, {
            ok: true,
            data: [{ prioridadId: 4, prioridad: 'Crítica', nivel: 4, total: 12, porcentaje: 8 }],
          });
        }
        if (pathname === '/api/v1/analitica/categoria-recurrente') {
          return sendJson(res, 200, {
            ok: true,
            data: { categoriaId: 1, categoria: 'Software', total: 42, porcentaje: 28 },
          });
        }
      }

      return sendJson(res, 404, {
        ok: false,
        status: 404,
        message: 'La ruta solicitada no existe.',
        details: null,
      });
    });
  });

  return {
    server,
    setAnaliticaEnabled: (flag) => {
      analiticaEnabled = flag;
    },
  };
}

describe('Integración E2E Cliente Frontend <-> Contrato OpenAPI 3.1 de iris-backend', () => {
  let mockBackend;
  let apiBaseUrl;

  before(async () => {
    mockBackend = createContractBackendServer({ enableAnaliticaEndpoints: true });
    await new Promise((resolve) => {
      mockBackend.server.listen(0, '127.0.0.1', () => {
        const { port } = mockBackend.server.address();
        apiBaseUrl = `http://127.0.0.1:${port}/api/v1`;
        globalThis.window = { __IRIS_API_URL__: apiBaseUrl };
        resolve();
      });
    });
  });

  after(async () => {
    delete globalThis.window;
    if (mockBackend?.server) {
      await new Promise((resolve) => mockBackend.server.close(resolve));
    }
  });

  it('1. Valida conexión /health, /catalogos y manejo de límite 429 con Retry-After', async () => {
    const health = await irisApi.health();
    assert.equal(health.servicio, 'iris-backend');
    assert.equal(health.baseDatos, 'conectada');

    const catalogos = await irisApi.obtenerCatalogos();
    assert.equal(catalogos.categorias.length, 5);
    assert.equal(catalogos.estados.length, 4);

    await assert.rejects(
      () => apiRequest('/rate-limited', { baseUrl: apiBaseUrl }),
      (err) => err instanceof ApiError && err.status === 429 && err.code === 'RATE_LIMITED' && err.message.includes('25'),
    );
  });

  it('2. Valida flujo completo INC-20 de Incidentes: filtros, rechazo 400, creación 201 y cambio a Resuelto', async () => {
    const conect = await irisApi.listarIncidentes({ categoriaId: 3 });
    assert.ok(conect.length > 0);
    assert.ok(conect.every((i) => i.categoria.id === 3));

    await assert.rejects(
      () =>
        irisApi.crearIncidente({
          titulo: '',
          descripcion: '',
          categoriaId: 99,
          prioridadId: 1,
          usuarioId: 6,
        }),
      (err) => err instanceof ApiError && err.status === 400 && err.errors.some((e) => e.campo === 'titulo'),
    );

    const creado = await irisApi.crearIncidente({
      titulo: 'Switch de piso 3 sin enlace ascendente',
      descripcion: 'Ningún puesto del ala norte obtiene enlace Ethernet.',
      categoriaId: 3,
      prioridadId: 4,
      usuarioId: 6,
    });
    assert.equal(creado.estado.nombre, 'Abierto');
    assert.equal(creado.fechaResolucion, null);

    const resuelto = await irisApi.cambiarEstadoIncidente(creado.id, 3);
    assert.equal(resuelto.estado.nombre, 'Resuelto');
    assert.ok(resuelto.fechaResolucion !== null);
  });

  it('3. Valida flujo completo INC-20 de Base de Conocimiento: alta sin verificar, verificación y desactivación', async () => {
    const validosIniciales = await irisApi.listarArticulos({ activo: 'true', verificado: 'true' });
    assert.equal(validosIniciales.length, 25);

    const nuevoArt = await irisApi.crearArticulo({
      titulo: 'Falla de resolución DNS interna en VPN',
      problema: 'El túnel conecta pero no resuelve nombres corporativos.',
      sintomas: 'nslookup agota tiempo de espera.',
      causa: 'Sufijo DNS no inyectado en adaptador virtual.',
      solucion: 'Agregar sufijo DNS corporativo y ejecutar ipconfig /registerdns.',
      categoriaId: 3,
    });
    assert.equal(nuevoArt.activo, true);
    assert.equal(nuevoArt.verificado, false);

    const verificado = await irisApi.cambiarEstadoArticulo(nuevoArt.id, { verificado: true });
    assert.equal(verificado.verificado, true);

    const desactivado = await irisApi.cambiarEstadoArticulo(nuevoArt.id, { activo: false });
    assert.equal(desactivado.activo, false);
  });

  it('4. Valida Dashboard INC-24 tanto por endpoints /analitica/* como por fallback SQL /incidentes', async () => {
    const catalogos = await irisApi.obtenerCatalogos();

    // Camino 1: /api/v1/analitica/* activo (200)
    mockBackend.setAnaliticaEnabled(true);
    const viaAnalitica = await fetchDashboardAnalytics({}, catalogos, { granularidad: 'semanal' });
    assert.equal(viaAnalitica.source, 'api-analitica-sql');
    assert.equal(viaAnalitica.resumen.totalIncidentes, 150);

    // Camino 2: /api/v1/analitica/* devuelve 404 (INC-16 aún no desplegado) -> calcula exacto desde GET /incidentes
    mockBackend.setAnaliticaEnabled(false);
    const viaFallbackSql = await fetchDashboardAnalytics(
      { categoriaId: 3 },
      catalogos,
      { granularidad: 'semanal' },
    );
    assert.equal(viaFallbackSql.source, 'api-incidentes-sql');
    assert.ok(viaFallbackSql.resumen.totalIncidentes > 0);
    assert.equal(viaFallbackSql.categoriaRecurrente.categoria, 'Conectividad');

    // Camino 3: Cuando el backend no está corriendo (NETWORK_ERROR) -> rechaza con error y NO usa datos simulados
    const prevUrl = globalThis.window.__IRIS_API_URL__;
    globalThis.window.__IRIS_API_URL__ = 'http://127.0.0.1:1/api/v1';
    try {
      await assert.rejects(
        () => fetchDashboardAnalytics({}, catalogos, { granularidad: 'semanal' }),
        (err) => err instanceof ApiError && err.code === 'NETWORK_ERROR',
      );
      await assert.rejects(
        () => irisApi.health(),
        (err) => err instanceof ApiError && err.code === 'NETWORK_ERROR',
      );
    } finally {
      globalThis.window.__IRIS_API_URL__ = prevUrl;
      await irisApi.health();
    }
  });

  it('5. Valida conexión del Asistente RAG y calificación 1-5 (rechazo de descripción vacía)', async () => {
    await assert.rejects(
      () => irisApi.pedirAsistencia(1, '   '),
      (err) => err instanceof ApiError && err.status === 400,
    );

    const rag = await irisApi.pedirAsistencia(1, 'La VPN conecta pero no abre sistemas internos');
    assert.equal(rag.estado, 'Respondida');
    assert.equal(rag.fuentes.length, 1);

    const calif = await irisApi.calificarRespuesta(rag.respuestaId, {
      puntuacion: 5,
      comentario: 'Pasos precisos y verificados.',
    });
    assert.equal(calif.puntuacion, 5);
  });

  it('6. Valida el cambio de prioridad de un incidente: asignación, prioridad inexistente 400 e incidente inexistente 404', async () => {
    const [incidente] = await irisApi.listarIncidentes();
    const nuevaPrioridad = incidente.prioridad.id === 1 ? 2 : 1;

    const actualizado = await irisApi.cambiarPrioridadIncidente(incidente.id, nuevaPrioridad);
    assert.equal(actualizado.prioridad.id, nuevaPrioridad);
    assert.equal((await irisApi.obtenerCatalogos()).prioridades.find((p) => p.id === nuevaPrioridad).nombre, actualizado.prioridad.nombre);

    await assert.rejects(
      () => irisApi.cambiarPrioridadIncidente(incidente.id, 99),
      (err) => err instanceof ApiError && err.status === 400 && err.errors.some((e) => e.campo === 'prioridadId'),
    );
    await assert.rejects(
      () => irisApi.cambiarPrioridadIncidente(9999, 1),
      (err) => err instanceof ApiError && err.status === 404,
    );
  });

  it('7. Valida la creación de áreas tecnológicas: alta 201 visible en catálogos y rechazo 400 de nombre vacío', async () => {
    const creada = await irisApi.crearCategoria('  Ciberseguridad  ');
    assert.equal(creada.nombre, 'Ciberseguridad');

    const catalogos = await irisApi.obtenerCatalogos();
    assert.ok(catalogos.categorias.some((c) => c.id === creada.id && c.nombre === 'Ciberseguridad'));

    await assert.rejects(
      () => irisApi.crearCategoria('   '),
      (err) => err instanceof ApiError && err.status === 400 && err.errors.some((e) => e.campo === 'nombre'),
    );
  });

  it('8. Valida gestión de roles (usuario | admin): listado, cambio de rol, rol inválido 400 y propio rol 409; sin alta de usuarios', async () => {
    const lista = await irisApi.usuarios.listar();
    assert.equal(lista.length, 3);
    assert.ok(lista.every((u) => ['usuario', 'admin'].includes(u.rol) && typeof u.activo === 'boolean'));

    const ascendido = await irisApi.usuarios.cambiarRol(2, 'admin');
    assert.equal(ascendido.rol, 'admin');
    const degradado = await irisApi.usuarios.cambiarRol(2, 'usuario');
    assert.equal(degradado.rol, 'usuario');

    await assert.rejects(
      () => irisApi.usuarios.cambiarRol(2, 'tecnico'),
      (err) => err instanceof ApiError && err.status === 400 && err.errors.some((e) => e.campo === 'rol'),
    );
    await assert.rejects(
      () => irisApi.usuarios.cambiarRol(SESION_ADMIN_ID, 'usuario'),
      (err) => err instanceof ApiError && err.status === 409,
    );

    // El backend no expone POST /usuarios: el cliente tampoco ofrece crear cuentas.
    assert.equal(irisApi.usuarios.crear, undefined);
    await assert.rejects(
      () => apiRequest('/usuarios', { method: 'POST', body: { nombre: 'Nuevo' } }),
      (err) => err instanceof ApiError && err.status === 404,
    );
  });

  it('9. Valida la actualización de perfil: nombre y correo normalizados, y cambio de contraseña con validación de la actual', async () => {
    const perfil = await irisApi.auth.actualizarPerfil({ nombre: '  Marta G. Ruiz ', correo: ' MARTA.RUIZ@Iris.local ' });
    assert.deepEqual(perfil, { id: SESION_ADMIN_ID, nombre: 'Marta G. Ruiz', correo: 'marta.ruiz@iris.local', rol: 'admin' });

    await assert.rejects(
      () =>
        irisApi.auth.actualizarPerfil({
          nombre: 'Marta G. Ruiz',
          correo: 'marta.ruiz@iris.local',
          contrasenaActual: 'incorrecta',
          nuevaContrasena: 'NuevaClave123',
        }),
      (err) => err instanceof ApiError && err.status === 400 && err.errors.some((e) => e.campo === 'contrasenaActual'),
    );

    const conClave = await irisApi.auth.actualizarPerfil({
      nombre: 'Marta G. Ruiz',
      correo: 'marta.ruiz@iris.local',
      contrasenaActual: CONTRASENA_VIGENTE,
      nuevaContrasena: 'NuevaClave123',
    });
    assert.equal(conClave.correo, 'marta.ruiz@iris.local');
  });
});
