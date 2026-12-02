import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSeedStore, SEMILLA_FIJA } from './support/test-fixtures.js';
import { renderDashboardView } from '../js/views/dashboard.view.js';
import { renderIncidentesView } from '../js/views/incidentes.view.js';
import { renderConocimientoView } from '../js/views/conocimiento.view.js';
import { renderAsistenteView } from '../js/views/asistente.view.js';
import { renderLoginView } from '../js/views/login.view.js';
import { renderPerfilView } from '../js/views/perfil.view.js';
import { renderUsuarioView } from '../js/views/usuario.view.js';
import { renderTecnicoView } from '../js/views/tecnico.view.js';
import { renderAdminPendientesView, renderAdminGestionView } from '../js/views/admin-gestion.view.js';
import { parseHashLocation } from '../js/app.js';

/**
 * Arnés DOM minimalista libre de dependencias externas (Zero-Bloat)
 * para verificar renderizado real de vistas, tablas y gráficos SVG en Node.js.
 */
function installMinimalDom(apiBaseUrl) {
  class MiniElement {
    constructor(tagName) {
      this.tagName = String(tagName).toUpperCase();
      this.children = [];
      this.parentNode = null;
      this.attributes = new Map();
      this.dataset = {};
      this.style = {};
      this.className = '';
      this._text = '';
      this.value = '';
      this.checked = false;
      this.disabled = false;
      this.hidden = false;
      this.listeners = new Map();
      const clsSet = new Set();
      this.classList = {
        add: (...names) => names.forEach((n) => clsSet.add(n)),
        remove: (...names) => names.forEach((n) => clsSet.delete(n)),
        toggle: (n, force) => {
          const next = force === undefined ? !clsSet.has(n) : Boolean(force);
          if (next) clsSet.add(n);
          else clsSet.delete(n);
          return next;
        },
        contains: (n) => clsSet.has(n),
      };
    }

    get firstChild() {
      return this.children[0] || null;
    }

    set textContent(val) {
      this.children = [];
      this._text = String(val ?? '');
    }

    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map((c) => c.textContent).join('');
    }

    appendChild(child) {
      if (!child) return child;
      child.parentNode = this;
      this.children.push(child);
      return child;
    }

    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }

    setAttribute(k, v) {
      this.attributes.set(k, String(v));
      if (k === 'value') this.value = String(v);
      if (k === 'class') this.className = String(v);
    }

    getAttribute(k) {
      return this.attributes.get(k) ?? null;
    }

    removeAttribute(k) {
      this.attributes.delete(k);
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }

    removeEventListener(type, fn) {
      const arr = this.listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    }

    dispatchEvent(type, eventInit = {}) {
      const handlers = this.listeners.get(type) || [];
      for (const h of handlers) {
        h({ target: this, preventDefault: () => {}, ...eventInit });
      }
    }

    closest() {
      return null;
    }

    querySelectorAll(selector) {
      const matches = [];
      const visit = (node) => {
        for (const child of node.children || []) {
          if (matchesSimpleSelector(child, selector)) matches.push(child);
          visit(child);
        }
      };
      visit(this);
      return matches;
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }

    focus() {}
  }

  function matchesSimpleSelector(node, selector) {
    if (!node || !node.tagName) return false;
    const tag = node.tagName.toLowerCase();
    if (selector.includes(',')) {
      return selector.split(',').some((s) => matchesSimpleSelector(node, s.trim()));
    }
    if (selector.startsWith('.')) {
      const cls = selector.slice(1);
      return String(node.className || '').split(/\s+/).includes(cls) || node.classList.contains(cls);
    }
    if (selector === '[aria-invalid]') {
      return node.attributes?.has('aria-invalid');
    }
    const attrMatch = /^\[([a-zA-Z0-9_-]+)="([^"]+)"\]$/.exec(selector);
    if (attrMatch) {
      const [, attr, val] = attrMatch;
      if (attr.startsWith('data-')) {
        const camel = attr.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        return node.dataset?.[camel] === val || node.getAttribute(attr) === val;
      }
      return node.getAttribute(attr) === val;
    }
    return tag === selector.toLowerCase();
  }

  const byId = new Map();
  const modalRoot = new MiniElement('div');
  modalRoot.id = 'modal-root';
  byId.set('modal-root', modalRoot);

  const notifHost = new MiniElement('div');
  notifHost.id = 'notification-host';
  byId.set('notification-host', notifHost);

  const storageMap = new Map();

  globalThis.Node = MiniElement;
  globalThis.document = {
    body: new MiniElement('body'),
    activeElement: null,
    createElement: (tag) => new MiniElement(tag),
    createElementNS: (_ns, tag) => new MiniElement(tag),
    createTextNode: (txt) => {
      const t = new MiniElement('#text');
      t._text = String(txt);
      return t;
    },
    getElementById: (id) => byId.get(id) || null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  globalThis.window = {
    __IRIS_API_URL__: apiBaseUrl,
    location: { hash: '#/dashboard' },
    matchMedia: () => ({ matches: true }), // reduced-motion en test para aserciones síncronas inmediatas
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    },
    addEventListener: () => {},
  };
}

describe('Validación Funcional de Vistas DOM, Enrutador y Gráficos SVG', () => {
  let server;
  let apiBaseUrl;
  const store = buildSeedStore(SEMILLA_FIJA);
  // Respuesta de GET /usuarios según el contrato: solo roles usuario y admin.
  const usuariosContrato = [
    { id: 1, nombre: 'Marta Gómez', correo: 'marta@iris.local', rol: 'admin', activo: true },
    { id: 2, nombre: 'Ricardo Salazar', correo: 'ricardo@iris.local', rol: 'usuario', activo: true },
  ];

  before(async () => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const send = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      };

      if (url.pathname === '/api/v1/catalogos') {
        send(200, { ok: true, data: store.catalogos });
        return;
      }
      if (url.pathname === '/api/v1/incidentes') {
        send(200, { ok: true, data: store.incidentes });
        return;
      }
      if (url.pathname === '/api/v1/articulos') {
        send(200, { ok: true, data: store.articulos });
        return;
      }
      if (url.pathname === '/api/v1/usuarios') {
        send(200, { ok: true, data: usuariosContrato });
        return;
      }
      if (url.pathname.endsWith('/consultas')) {
        send(200, { ok: true, data: [] });
        return;
      }
      // /analitica/* responde 404 para probar el cálculo SQL exacto sobre los 150 incidentes en Dashboard
      send(404, { ok: false, status: 404, message: 'No montado', details: null });
    });

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        apiBaseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        installMinimalDom(apiBaseUrl);
        resolve();
      });
    });
  });

  after(async () => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.Node;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('1. Enrutador parseHashLocation normaliza direcciones vacías, parámetros y rutas desconocidas', () => {
    assert.deepEqual(parseHashLocation(''), { route: '#/dashboard', query: {} });
    assert.deepEqual(parseHashLocation('#/'), { route: '#/dashboard', query: {} });
    assert.deepEqual(parseHashLocation('#/incidentes?categoriaId=3&prioridadId=4'), {
      route: '#/incidentes',
      query: { categoriaId: '3', prioridadId: '4' },
    });
    assert.deepEqual(parseHashLocation('#/ruta-invalida'), { route: '#/dashboard', query: {} });
  });

  it('2. Monta Dashboard (INC-24) con las 4 tarjetas KPI (150, 70.0%) y los 4 gráficos SVG sin errores', async () => {
    const host = document.createElement('main');
    await renderDashboardView(host, {
      catalogos: store.catalogos,
      navigateTo: () => {},
    });

    const chartSvgs = host.querySelectorAll('.chart-svg');
    assert.equal(chartSvgs.length, 4, 'Deben renderizarse los 4 gráficos interactivos SVG');
    const fullText = host.textContent;
    assert.ok(fullText.includes('150'), 'Debe mostrar 150 incidentes totales');
    assert.ok(fullText.includes('70.0%'), 'Debe mostrar 70.0% de tasa de resolución');
    assert.ok(!fullText.includes('localhost:3000'), 'No debe exponer URLs técnicas');
    assert.ok(!fullText.includes('/api/v1'), 'No debe exponer rutas internas');
  });

  it('3. Monta vistas de Incidentes, Base de Conocimiento (INC-20) y Asistente IA (INC-26) sin exponer rutas ni jerga', async () => {
    const incHost = document.createElement('main');
    await renderIncidentesView(incHost, {
      catalogos: store.catalogos,
      query: {},
      navigateTo: () => {},
      refreshSidebarCounts: async () => {},
    });
    assert.equal(incHost.querySelectorAll('table').length, 1);
    assert.ok(incHost.textContent.includes('#150'));

    const kbHost = document.createElement('main');
    await renderConocimientoView(kbHost, {
      catalogos: store.catalogos,
      refreshSidebarCounts: async () => {},
    });
    assert.equal(kbHost.querySelectorAll('table').length, 1);
    assert.ok(kbHost.textContent.includes('KB-1'));
    assert.ok(kbHost.textContent.includes('✓ Verificada'));

    const ragHost = document.createElement('main');
    await renderAsistenteView(ragHost, {
      query: { incidenteId: '1' },
    });
    assert.ok(ragHost.textContent.includes('Consulta Inteligente y Orientación Verificada'));

    for (const viewNode of [incHost, kbHost, ragHost]) {
      const text = viewNode.textContent;
      assert.ok(!text.includes('localhost:3000'), 'Ninguna vista debe exponer localhost:3000');
      assert.ok(!text.includes('/api/v1'), 'Ninguna vista debe exponer /api/v1');
      assert.ok(viewNode.querySelectorAll('.text-justify').length > 0, 'Cada vista debe justificar sus párrafos descriptivos');
    }

    const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const rawHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    assert.ok(!rawHtml.includes('localhost:3000'), 'index.html no debe mostrar localhost:3000');
    assert.ok(!rawHtml.includes('/api/v1'), 'index.html no debe mostrar /api/v1');
  });

  it('4. Monta Login (con bloqueo sin backend), Perfil, Usuario, Técnico/Experto y Paneles Admin sin rutas ni botones demo', async () => {
    const loginHost = document.createElement('main');
    renderLoginView(loginHost, { theme: 'dark', serviceReady: true, onAuthenticated: () => {} });
    assert.ok(loginHost.textContent.includes('Ingresar a IRIS'));
    assert.ok(!loginHost.textContent.includes('Acceso rápido de demostración'));

    const offlineLoginHost = document.createElement('main');
    renderLoginView(offlineLoginHost, { theme: 'dark', serviceReady: false, onAuthenticated: () => {} });
    assert.ok(offlineLoginHost.textContent.includes('Servicio central no sincronizado'));

    const perfilHost = document.createElement('main');
    await renderPerfilView(perfilHost, {
      currentUser: { id: 11, nombre: 'Laura Méndez', correo: 'usuario@iris.local', rol: 'usuario' },
      theme: 'dark',
    });
    assert.ok(perfilHost.textContent.includes('Datos Personales y Credenciales'));
    assert.ok(perfilHost.textContent.includes('Modo oscuro activo'));

    const userHost = document.createElement('main');
    await renderUsuarioView(userHost, {
      catalogos: store.catalogos,
      currentUser: { id: 11, nombre: 'Laura Méndez', correo: 'usuario@iris.local', rol: 'usuario' },
    });
    assert.ok(userHost.textContent.includes('Solicitar Asistencia al Equipo'));
    assert.ok(userHost.textContent.includes('Consulta Directa al Asistente IA'));
    assert.ok(userHost.textContent.includes('Compartir Incidente como Guía de Conocimiento'));

    const techHost = document.createElement('main');
    await renderTecnicoView(techHost, {
      catalogos: store.catalogos,
      currentUser: { id: 3, nombre: 'Elena Ruiz', rol: 'experto' },
      navigateTo: () => {},
      mode: 'desempeno',
    });
    assert.ok(techHost.textContent.includes('Mis Casos Asignados'));
    assert.equal(techHost.querySelectorAll('.chart-svg').length, 4);

    const pendHost = document.createElement('main');
    await renderAdminPendientesView(pendHost, { catalogos: store.catalogos });
    assert.ok(pendHost.textContent.includes('Verificación de Solicitudes Pendientes'));
    assert.ok(pendHost.textContent.includes('Bandeja de Sugerencias de Guías'));

    const adminHost = document.createElement('main');
    await renderAdminGestionView(adminHost, {
      catalogos: store.catalogos,
      currentUser: { id: 1, nombre: 'Marta Gómez', rol: 'admin' },
    });
    assert.ok(adminHost.textContent.includes('Gestión de Usuarios y Roles'));
    assert.ok(adminHost.textContent.includes('Áreas Tecnológicas Activas'));
    assert.ok(!adminHost.textContent.includes('Crear Cuenta para Técnicos'), 'No hay endpoint para crear cuentas técnicas');

    for (const host of [loginHost, perfilHost, userHost, techHost, pendHost, adminHost]) {
      const txt = host.textContent;
      assert.ok(!txt.includes('localhost:3000'), 'No debe exponer localhost:3000');
      assert.ok(!txt.includes('/api/v1'), 'No debe exponer /api/v1');
    }
  });

  it('5. Gestión de roles ofrece solo usuario y admin y deshabilita el selector de la fila del propio admin', async () => {
    const adminHost = document.createElement('main');
    await renderAdminGestionView(adminHost, {
      catalogos: store.catalogos,
      currentUser: { id: 1, nombre: 'Marta Gómez', rol: 'admin' },
    });

    const selectores = adminHost.querySelectorAll('select');
    assert.equal(selectores.length, usuariosContrato.length);
    for (const sel of selectores) {
      const valores = sel.children.map((opt) => opt.value);
      assert.deepEqual(valores, ['usuario', 'admin']);
    }

    const propio = selectores.find((s) => s.getAttribute('aria-label') === 'Asignar rol a Marta Gómez');
    const ajeno = selectores.find((s) => s.getAttribute('aria-label') === 'Asignar rol a Ricardo Salazar');
    assert.equal(propio.disabled, true);
    assert.equal(ajeno.disabled, false);
  });

  it('6. Panel de técnico lista solo los casos asignados al usuario actual, sin los de otros ni los sin responsable', async () => {
    const original = store.incidentes;
    const base = original[0];
    store.incidentes = [
      { ...base, id: 901, titulo: 'Caso propio', responsable: { id: 3, nombre: 'Elena Ruiz' } },
      { ...base, id: 902, titulo: 'Caso ajeno', responsable: { id: 4, nombre: 'Tomás Herrera' } },
      { ...base, id: 903, titulo: 'Caso sin responsable', responsable: null },
    ];
    try {
      const host = document.createElement('main');
      await renderTecnicoView(host, {
        catalogos: store.catalogos,
        currentUser: { id: 3, nombre: 'Elena Ruiz', rol: 'experto' },
        navigateTo: () => {},
        mode: 'casos',
      });
      assert.equal(host.querySelectorAll('.hud-table__row').length, 1);
      assert.ok(host.textContent.includes('Caso propio'));
      assert.ok(!host.textContent.includes('Caso ajeno'));
      assert.ok(!host.textContent.includes('Caso sin responsable'));
    } finally {
      store.incidentes = original;
    }
  });
});
