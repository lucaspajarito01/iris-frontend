/**
 * IRIS · Enrutador Principal SPA y Experiencia Ejecutiva Orientada al Cliente
 * Jamás expone direcciones de red, puertos ni rutas técnicas en la interfaz.
 */

import {
  CONFIG,
  ROUTES,
  isDemoModeEnabled,
  setDemoModeEnabled,
  isSidebarCollapsed,
  setSidebarCollapsed,
} from './config.js';
import { irisApi, onLoadingChange, onConnectionModeChange, getConnectionMode } from './api.js';
import {
  el,
  clearContainer,
  showToast,
  openModal,
  closeModal,
} from './ui.js';
import { renderDashboardView } from './views/dashboard.view.js';
import { renderIncidentesView } from './views/incidentes.view.js';
import { renderConocimientoView } from './views/conocimiento.view.js';
import { renderAsistenteView } from './views/asistente.view.js';

const VIEW_META = Object.freeze({
  '#/dashboard': {
    heading: 'Panel General',
    subtitle: 'Resumen ejecutivo de operaciones, niveles de atención y tendencias de servicio',
    render: renderDashboardView,
  },
  '#/incidentes': {
    heading: 'Gestión de Incidentes',
    subtitle: 'Registro centralizado, seguimiento de estados y asignación de casos tecnológicos',
    render: renderIncidentesView,
  },
  '#/conocimiento': {
    heading: 'Base de Conocimiento',
    subtitle: 'Catálogo de guías verificadas y procedimientos aprobados para resolución rápida',
    render: renderConocimientoView,
  },
  '#/asistente': {
    heading: 'Asistente Inteligente',
    subtitle: 'Orientación diagnóstica fundamentada en soluciones verificadas e historial de ayuda',
    render: renderAsistenteView,
  },
});

const appState = {
  catalogos: null,
  currentRoute: ROUTES.DASHBOARD,
  currentQuery: {},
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
      const activos = incidentes.filter((i) => {
        const est = String(i?.estado?.nombre || '').toLowerCase();
        return est === 'abierto' || est === 'en progreso';
      }).length;
      incBadge.textContent = String(activos);
    }
    if (artBadge && Array.isArray(articulos)) {
      artBadge.textContent = String(articulos.length);
    }
  } catch {
    if (incBadge) incBadge.textContent = '—';
    if (artBadge) artBadge.textContent = '—';
  }
}

function updateServiceIndicator(mode = getConnectionMode()) {
  const dot = document.getElementById('service-status-dot');
  const text = document.getElementById('service-status-text');
  if (!dot || !text) return;

  if (mode === 'local') {
    dot.className = 'status-dot status-dot--local';
    text.textContent = 'Modo autónomo activo';
  } else {
    dot.className = 'status-dot';
    text.textContent = 'Servicio en línea';
  }
}

export function openPreferencesModal() {
  const demoCheck = el('input', {
    type: 'checkbox',
    id: 'pref-local-mode',
    checked: isDemoModeEnabled(),
  });

  const form = el(
    'form',
    {
      onSubmit: async (ev) => {
        ev.preventDefault();
        setDemoModeEnabled(demoCheck.checked);
        appState.catalogos = null;
        closeModal();
        await irisApi.health();
        updateServiceIndicator();
        await refreshSidebarCounts();
        await mountActiveRoute();
        showToast('Preferencias de operación actualizadas.', 'success');
      },
    },
    [
      el(
        'p',
        { className: 'text-justify', style: { margin: '0 0 0.9rem', fontSize: '0.86rem', color: 'var(--text-muted)' } },
        'IRIS sincroniza automáticamente la información con el servicio central de soporte. Cuando trabajas sin conexión al servidor, puedes explorar y registrar actividades en modo autónomo con datos de demostración.',
      ),
      el(
        'label',
        {
          style: {
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.7rem',
            padding: '0.9rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--glass-border)',
            background: 'rgba(6, 20, 27, 0.5)',
            cursor: 'pointer',
          },
        },
        [
          demoCheck,
          el('span', { style: { fontSize: '0.85rem' } }, [
            el('strong', { style: { display: 'block', color: 'var(--text-primary)', marginBottom: '0.2rem' } }, 'Trabajar en modo autónomo de demostración'),
            el(
              'span',
              { className: 'text-justify', style: { display: 'block', color: 'var(--text-muted)' } },
              'Permite utilizar todos los tableros, filtros, artículos y simulaciones de asistencia de manera inmediata sin requerir conexión externa.',
            ),
          ]),
        ],
      ),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1.2rem' } }, [
        el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cancelar'),
        el('button', { type: 'submit', className: 'btn btn--primary' }, 'Aplicar preferencias'),
      ]),
    ],
  );

  openModal({
    title: 'Preferencias del Espacio de Trabajo',
    subtitle: 'Ajustes de experiencia y sincronización de datos',
    content: form,
    size: 'sm',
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
      collapseBtn.title = collapsed ? 'Expandir menú' : 'Contraer menú';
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
  const headingNode = document.getElementById('view-heading');
  const subtitleNode = document.getElementById('view-subtitle');
  if (headingNode) headingNode.textContent = meta.heading;
  if (subtitleNode) subtitleNode.textContent = meta.subtitle;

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
    openPreferencesModal,
  });
  updateServiceIndicator();
}

async function bootstrapApp() {
  const progressBar = document.getElementById('http-progress');
  onLoadingChange(({ busy }) => {
    progressBar?.classList.toggle('is-active', busy);
  });

  onConnectionModeChange((mode) => {
    updateServiceIndicator(mode);
  });

  setupInteractiveSidebar();

  document.getElementById('btn-preferences')?.addEventListener('click', openPreferencesModal);

  document.getElementById('btn-refresh-view')?.addEventListener('click', async () => {
    appState.catalogos = null;
    await irisApi.health();
    updateServiceIndicator();
    await refreshSidebarCounts();
    await mountActiveRoute();
    showToast('Información actualizada.', 'info', { durationMs: 2200 });
  });

  document.getElementById('btn-quick-incidente')?.addEventListener('click', () => {
    navigateTo(ROUTES.INCIDENTES, { accion: 'nuevo' });
  });

  const searchForm = document.getElementById('global-search-form');
  const searchInput = document.getElementById('global-search-input');
  searchForm?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = String(searchInput?.value || '').trim();
    navigateTo(ROUTES.INCIDENTES, q ? { q } : {});
  });

  window.addEventListener('hashchange', () => {
    mountActiveRoute();
  });

  if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
    window.history.replaceState(null, '', ROUTES.DASHBOARD);
  }

  await irisApi.health();
  updateServiceIndicator();
  await refreshSidebarCounts();
  await mountActiveRoute();
}

if (typeof document !== 'undefined' && document.getElementById('main-view')) {
  bootstrapApp();
}
