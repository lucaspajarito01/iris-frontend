/**
 * IRIS · Enrutador Principal SPA, Menú Lateral Desplegable y Telemetría de Conexión (INC-12)
 */

import {
  CONFIG,
  ROUTES,
  getApiBaseUrl,
  setApiBaseUrl,
  resetApiBaseUrl,
  isDemoModeEnabled,
  setDemoModeEnabled,
  isSidebarCollapsed,
  setSidebarCollapsed,
} from './config.js';
import { irisApi, onLoadingChange } from './api.js';
import {
  el,
  clearContainer,
  createAlert,
  showToast,
  openModal,
  closeModal,
  setBusy,
} from './ui.js';
import { renderDashboardView } from './views/dashboard.view.js';
import { renderIncidentesView } from './views/incidentes.view.js';
import { renderConocimientoView } from './views/conocimiento.view.js';
import { renderAsistenteView } from './views/asistente.view.js';

const VIEW_META = Object.freeze({
  '#/dashboard': {
    eyebrow: 'IRIS · RF06 / RF07 · MÓDULO ANALÍTICO SQL',
    heading: 'Dashboard Analítico',
    render: renderDashboardView,
  },
  '#/incidentes': {
    eyebrow: 'IRIS · RF01 · OPERACIONES DE SOPORTE',
    heading: 'Gestión de Incidentes',
    render: renderIncidentesView,
  },
  '#/conocimiento': {
    eyebrow: 'IRIS · RF02 · SOLUCIONES DOCUMENTADAS',
    heading: 'Base de Conocimiento',
    render: renderConocimientoView,
  },
  '#/asistente': {
    eyebrow: 'IRIS · RF04 / RF05 / RF08 · ARQUITECTURA RAG',
    heading: 'Asistente Inteligente IA',
    render: renderAsistenteView,
  },
});

const appState = {
  catalogos: null,
  currentRoute: ROUTES.DASHBOARD,
  currentQuery: {},
  healthOk: false,
};

export function parseHashLocation(rawHash = window.location.hash) {
  const clean = String(rawHash || '').trim();
  if (!clean || clean === '#' || clean === '#/') {
    return { route: ROUTES.DASHBOARD, query: {} };
  }

  const [pathPart, queryPart = ''] = clean.split('?');
  const normalizedRoute = pathPart.startsWith('#/')
    ? pathPart.toLowerCase().replace(/\/+$/, '')
    : `#/${pathPart.replace(/^#+/, '').replace(/^\/+/, '').toLowerCase()}`;

  const route = VIEW_META[normalizedRoute] ? normalizedRoute : ROUTES.DASHBOARD;
  const query = Object.fromEntries(new URLSearchParams(queryPart).entries());
  return { route, query };
}

export function navigateTo(route, queryParams = {}) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(queryParams || {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  const nextHash = `${route}${suffix}`;
  if (window.location.hash === nextHash) {
    mountActiveRoute();
  } else {
    window.location.hash = nextHash;
  }
}

async function ensureCatalogos({ force = false } = {}) {
  if (appState.catalogos && !force) return appState.catalogos;
  try {
    appState.catalogos = await irisApi.obtenerCatalogos();
  } catch {
    appState.catalogos = {
      categorias: [...CONFIG.CATALOGOS_REFERENCIA.categorias],
      estados: [...CONFIG.CATALOGOS_REFERENCIA.estados],
      prioridades: [...CONFIG.CATALOGOS_REFERENCIA.prioridades],
      usuarios: [],
    };
  }
  return appState.catalogos;
}

export async function refreshSidebarCounts() {
  const incBadge = document.getElementById('nav-count-incidentes');
  const artBadge = document.getElementById('nav-count-articulos');
  if (!incBadge && !artBadge) return;

  try {
    const [incidentes, articulos] = await Promise.all([
      irisApi.listarIncidentes(),
      irisApi.listarArticulos({ activo: 'true', verificado: 'true' }),
    ]);
    if (incBadge && Array.isArray(incidentes)) {
      const abiertos = incidentes.filter((i) => {
        const est = String(i?.estado?.nombre || '').toLowerCase();
        return est === 'abierto' || est === 'en progreso';
      }).length;
      incBadge.textContent = String(abiertos);
    }
    if (artBadge && Array.isArray(articulos)) {
      artBadge.textContent = String(articulos.length);
    }
  } catch {
    if (incBadge) incBadge.textContent = '—';
    if (artBadge) artBadge.textContent = '—';
  }
}

function updateTelemetryUi({ status, url, detailText }) {
  const dotSide = document.getElementById('telemetry-dot');
  const dotTop = document.getElementById('topbar-dot');
  const txtSide = document.getElementById('telemetry-status-text');
  const urlSide = document.getElementById('telemetry-api-url');
  const pillTop = document.getElementById('topbar-api-label');

  const dotClass =
    status === 'online'
      ? 'telemetry-dot telemetry-dot--online'
      : status === 'demo'
        ? 'telemetry-dot telemetry-dot--demo'
        : 'telemetry-dot telemetry-dot--offline';

  if (dotSide) dotSide.className = dotClass;
  if (dotTop) dotTop.className = dotClass;
  if (txtSide) txtSide.textContent = detailText;
  if (urlSide) urlSide.textContent = url;

  if (pillTop) {
    const shortUrl = String(url).replace(/^https?:\/\//, '');
    pillTop.textContent = status === 'demo' ? 'MODO SIMULACIÓN LOCAL' : `API: ${shortUrl}`;
  }
}

export async function verifyBackendConnection({ notify = false } = {}) {
  const apiUrl = getApiBaseUrl();
  if (isDemoModeEnabled()) {
    appState.healthOk = true;
    updateTelemetryUi({
      status: 'demo',
      url: `Semilla determinista · ${apiUrl}`,
      detailText: 'Simulación Local Activa',
    });
    if (notify) showToast('Modo Simulación Local activo (Semilla SQL 20260831).', 'warning');
    return true;
  }

  try {
    const data = await irisApi.health({ baseUrl: apiUrl });
    appState.healthOk = true;
    const dbStatus = data?.baseDatos || 'conectada';
    updateTelemetryUi({
      status: 'online',
      url: apiUrl,
      detailText: `API Activa (${dbStatus})`,
    });
    if (notify) showToast(`Conexión verificada con ${apiUrl} (${dbStatus}).`, 'success');
    return true;
  } catch (err) {
    appState.healthOk = false;
    updateTelemetryUi({
      status: 'offline',
      url: apiUrl,
      detailText: 'API sin conexión',
    });
    if (notify) {
      showToast(err.message || `No se pudo conectar con ${apiUrl}.`, 'error');
    }
    return false;
  }
}

export function openApiConfigModal() {
  const currentUrl = getApiBaseUrl();
  const demoActive = isDemoModeEnabled();

  const urlInput = el('input', {
    type: 'url',
    name: 'apiBaseUrl',
    className: 'field-control',
    value: currentUrl,
    placeholder: 'http://localhost:3000/api/v1',
    required: true,
  });

  const demoCheck = el('input', {
    type: 'checkbox',
    id: 'toggle-demo-mode',
    checked: demoActive,
  });

  const statusBox = el('div', {});

  const testBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      onClick: async () => {
        clearContainer(statusBox);
        setBusy(testBtn, true, 'Probando...');
        try {
          const clean = setApiBaseUrl(urlInput.value);
          urlInput.value = clean;
          const health = await irisApi.health({ baseUrl: clean });
          statusBox.appendChild(
            createAlert({
              type: 'success',
              title: 'Conexión exitosa con Express',
              message: `Servicio: ${health.servicio || 'iris-backend'} · Estado: ${health.estado || 'operativo'} · Base de datos: ${health.baseDatos || 'conectada'}.`,
            }),
          );
        } catch (err) {
          statusBox.appendChild(
            createAlert({
              type: 'error',
              title: 'Sin respuesta del servidor Express',
              message: err.message,
            }),
          );
        } finally {
          setBusy(testBtn, false);
        }
      },
    },
    'Probar /health',
  );

  const resetBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--ghost btn--sm',
      onClick: () => {
        const def = resetApiBaseUrl();
        urlInput.value = def;
      },
    },
    'Restaurar por defecto (:3000)',
  );

  const form = el(
    'form',
    {
      onSubmit: async (ev) => {
        ev.preventDefault();
        clearContainer(statusBox);
        try {
          const normalized = setApiBaseUrl(urlInput.value);
          setDemoModeEnabled(demoCheck.checked);
          appState.catalogos = null;
          closeModal();
          await verifyBackendConnection({ notify: true });
          await refreshSidebarCounts();
          await mountActiveRoute();
          showToast(`Configuración actualizada (${normalized}).`, 'success');
        } catch (err) {
          statusBox.appendChild(
            createAlert({ type: 'error', title: 'Dirección inválida', message: err.message }),
          );
        }
      },
    },
    [
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', for: 'input-api-url' }, 'URL Base de Express REST API (/api/v1)'),
        Object.assign(urlInput, { id: 'input-api-url' }),
        el(
          'span',
          { className: 'field-hint' },
          'El frontend jamás consume n8n, Qdrant ni modelos de IA directamente (RNF01). Todo tráfico pasa por Express.',
        ),
      ]),
      el('div', { style: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.6rem' } }, [
        testBtn,
        resetBtn,
      ]),
      el(
        'label',
        {
          style: {
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            marginTop: '1rem',
            padding: '0.8rem',
            borderRadius: '10px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-abyss)',
            cursor: 'pointer',
          },
        },
        [
          demoCheck,
          el('span', { style: { fontSize: '0.83rem' } }, [
            el('strong', { style: { display: 'block', color: 'var(--text-primary)' } }, 'Modo Simulación Local (Dataset Semilla 20260831)'),
            el(
              'span',
              { style: { color: 'var(--text-muted)' } },
              'Úsalo únicamente para validar la interfaz cuando MySQL/Express no estén levantados en esta máquina. Desactívalo para operar contra Express real.',
            ),
          ]),
        ],
      ),
      el('div', { style: { marginTop: '0.8rem' } }, [statusBox]),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '0.55rem', marginTop: '1.1rem' } }, [
        el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cancelar'),
        el('button', { type: 'submit', className: 'btn btn--primary' }, 'Guardar y reconectar'),
      ]),
    ],
  );

  openModal({
    title: 'Configuración de Dirección API y Conexión',
    subtitle: 'Ajuste de endpoint Express y verificación de disponibilidad en vivo',
    content: form,
    size: 'md',
  });
}

function setupInteractiveSidebar() {
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const backdrop = document.getElementById('sidebar-backdrop');
  const sidebar = document.getElementById('sidebar');

  const applyDesktopState = (collapsed) => {
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    if (collapseBtn) {
      collapseBtn.setAttribute('aria-expanded', String(!collapsed));
      collapseBtn.textContent = collapsed ? '»' : '«';
      collapseBtn.title = collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral';
    }
  };

  applyDesktopState(isSidebarCollapsed());

  collapseBtn?.addEventListener('click', () => {
    const next = !document.body.classList.contains('sidebar-collapsed');
    setSidebarCollapsed(next);
    applyDesktopState(next);
  });

  const setMobileDrawer = (open) => {
    document.body.classList.toggle('sidebar-mobile-open', open);
    if (mobileBtn) mobileBtn.setAttribute('aria-expanded', String(open));
  };

  mobileBtn?.addEventListener('click', () => {
    const isOpen = document.body.classList.contains('sidebar-mobile-open');
    setMobileDrawer(!isOpen);
  });

  backdrop?.addEventListener('click', () => setMobileDrawer(false));

  sidebar?.addEventListener('click', (ev) => {
    if (ev.target.closest('.nav-link')) {
      setMobileDrawer(false);
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && document.body.classList.contains('sidebar-mobile-open')) {
      setMobileDrawer(false);
    }
  });
}

export async function mountActiveRoute() {
  const mainView = document.getElementById('main-view');
  if (!mainView) return;

  const { route, query } = parseHashLocation(window.location.hash);
  appState.currentRoute = route;
  appState.currentQuery = query;

  const meta = VIEW_META[route] || VIEW_META[ROUTES.DASHBOARD];
  const eyebrowNode = document.getElementById('view-eyebrow');
  const headingNode = document.getElementById('view-heading');
  if (eyebrowNode) eyebrowNode.textContent = meta.eyebrow;
  if (headingNode) headingNode.textContent = meta.heading;

  for (const link of document.querySelectorAll('.nav-link[data-route]')) {
    if (link.dataset.route === route) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  clearContainer(mainView);
  const catalogos = await ensureCatalogos();

  await meta.render(mainView, {
    catalogos,
    query,
    navigateTo,
    refreshSidebarCounts,
    openApiConfigModal,
    enableDemoAndReload: async () => {
      setDemoModeEnabled(true);
      appState.catalogos = null;
      await verifyBackendConnection({ notify: true });
      await refreshSidebarCounts();
      await mountActiveRoute();
    },
    disableDemoAndReload: async () => {
      setDemoModeEnabled(false);
      appState.catalogos = null;
      await verifyBackendConnection({ notify: true });
      await refreshSidebarCounts();
      await mountActiveRoute();
    },
  });
}

async function bootstrapApp() {
  const progressBar = document.getElementById('http-progress');
  onLoadingChange(({ busy }) => {
    progressBar?.classList.toggle('is-active', busy);
  });

  setupInteractiveSidebar();

  document.getElementById('btn-config-api')?.addEventListener('click', openApiConfigModal);
  document.getElementById('topbar-api-pill')?.addEventListener('click', openApiConfigModal);
  document.getElementById('btn-ping-api')?.addEventListener('click', () =>
    verifyBackendConnection({ notify: true }),
  );
  document.getElementById('btn-refresh-view')?.addEventListener('click', async () => {
    appState.catalogos = null;
    await verifyBackendConnection();
    await refreshSidebarCounts();
    await mountActiveRoute();
    showToast('Vista actualizada.', 'info', { durationMs: 2200 });
  });
  document.getElementById('btn-quick-incidente')?.addEventListener('click', () => {
    navigateTo(ROUTES.INCIDENTES, { accion: 'nuevo' });
  });

  window.addEventListener('hashchange', () => {
    mountActiveRoute();
  });

  if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
    window.history.replaceState(null, '', ROUTES.DASHBOARD);
  }

  await verifyBackendConnection();
  await refreshSidebarCounts();
  await mountActiveRoute();
}

if (typeof document !== 'undefined' && document.getElementById('main-view')) {
  bootstrapApp();
}
