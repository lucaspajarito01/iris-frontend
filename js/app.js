/**
 * IRIS · Enrutador Principal SPA, Control de Acceso por Rol y Sincronización Estricta con Backend
 * Jamás expone direcciones de red, puertos ni rutas técnicas en la interfaz y no opera sin backend sincronizado.
 */

import {
  ROUTES,
  getRoleGroup,
  getRoleLabel,
  getThemeMode,
  setThemeMode,
  isSidebarCollapsed,
  setSidebarCollapsed,
} from './config.js';
import {
  irisApi,
  onLoadingChange,
  onConnectionModeChange,
  onAuthUnauthorized,
  getConnectionMode,
} from './api.js';
import {
  el,
  clearContainer,
  createAlert,
  createIcon,
  showToast,
  openModal,
  closeModal,
} from './ui.js';
import { renderLoginView } from './views/login.view.js';
import { mostrarIntro } from './intro.js';
import { renderDashboardView } from './views/dashboard.view.js';
import { renderIncidentesView } from './views/incidentes.view.js';
import { renderConocimientoView } from './views/conocimiento.view.js';
import { renderAsistenteView } from './views/asistente.view.js';
import { renderUsuarioView } from './views/usuario.view.js';
import { renderTecnicoView } from './views/tecnico.view.js';
import { renderAdminPendientesView, renderAdminGestionView } from './views/admin-gestion.view.js';
import { renderPerfilView } from './views/perfil.view.js';

const ROLE_DEFAULT_ROUTE = Object.freeze({
  admin: ROUTES.DASHBOARD,
  tecnico: ROUTES.MI_DESEMPENO,
  usuario: ROUTES.MI_SOPORTE,
});

const ROLE_MENUS = Object.freeze({
  admin: [
    { route: ROUTES.DASHBOARD, title: 'Panel General', icon: 'grid' },
    { route: ROUTES.PENDIENTES, title: 'Pendientes y Guías', icon: 'clock', countId: 'nav-count-pendientes' },
    { route: ROUTES.INCIDENTES, title: 'Incidentes', icon: 'alert', countId: 'nav-count-incidentes' },
    { route: ROUTES.CONOCIMIENTO, title: 'Conocimiento', icon: 'book', countId: 'nav-count-articulos' },
    { route: ROUTES.ASISTENTE, title: 'Asistente IA', icon: 'spark' },
    { route: ROUTES.ADMINISTRACION, title: 'Roles y Áreas', icon: 'layers' },
    { route: ROUTES.PERFIL, title: 'Ajustes y Perfil', icon: 'check' },
  ],
  tecnico: [
    { route: ROUTES.MI_DESEMPENO, title: 'Mi Desempeño', icon: 'trend' },
    { route: ROUTES.INCIDENTES, title: 'Mis Solicitudes', icon: 'alert', countId: 'nav-count-incidentes' },
    { route: ROUTES.CONOCIMIENTO, title: 'Aportar Guía', icon: 'book' },
    { route: ROUTES.ASISTENTE, title: 'Asistente IA', icon: 'spark' },
    { route: ROUTES.PERFIL, title: 'Ajustes y Perfil', icon: 'check' },
  ],
  usuario: [
    { route: ROUTES.MI_SOPORTE, title: 'Mi Soporte y IA', icon: 'spark' },
    { route: ROUTES.PERFIL, title: 'Ajustes y Perfil', icon: 'check' },
  ],
});

const VIEW_META = Object.freeze({
  [ROUTES.LOGIN]: {
    heading: 'Acceso a IRIS',
    subtitle: 'Autenticación por rol',
    roles: null,
  },
  [ROUTES.DASHBOARD]: {
    heading: 'Panel General',
    subtitle: 'Resumen ejecutivo de operaciones, niveles de atención y tendencias de servicio',
    roles: ['admin'],
  },
  [ROUTES.PENDIENTES]: {
    heading: 'Solicitudes Pendientes y Sugerencias',
    subtitle: 'Revisión de casos entrantes, asignación de prioridad y aprobación de guías compartidas',
    roles: ['admin'],
  },
  [ROUTES.INCIDENTES]: {
    heading: 'Gestión de Incidentes',
    subtitle: 'Seguimiento centralizado priorizando los casos más críticos primero',
    roles: ['admin', 'tecnico'],
  },
  [ROUTES.CONOCIMIENTO]: {
    heading: 'Base de Conocimiento',
    subtitle: 'Catálogo de guías verificadas y procedimientos aprobados para resolución rápida',
    roles: ['admin', 'tecnico'],
  },
  [ROUTES.ASISTENTE]: {
    heading: 'Asistente Inteligente',
    subtitle: 'Orientación diagnóstica fundamentada en soluciones verificadas e historial de ayuda',
    roles: ['admin', 'tecnico', 'usuario'],
  },
  [ROUTES.ADMINISTRACION]: {
    heading: 'Usuarios, Roles y Áreas Tecnológicas',
    subtitle: 'Asignación de roles de usuario y administrador y registro de áreas tecnológicas',
    roles: ['admin'],
  },
  [ROUTES.MI_SOPORTE]: {
    heading: 'Portal de Asistencia y Guías',
    subtitle: 'Reporta solicitudes al equipo, consulta al asistente inteligente y comparte guías de tu área',
    roles: ['usuario'],
  },
  [ROUTES.MI_DESEMPENO]: {
    heading: 'Mi Panel de Desempeño',
    subtitle: 'Indicadores personales de atención y solicitudes asignadas ordenadas por criticidad',
    roles: ['tecnico'],
  },
  [ROUTES.PERFIL]: {
    heading: 'Ajustes de Perfil y Apariencia',
    subtitle: 'Actualización de datos personales, contraseña, correo y modo claro u oscuro',
    roles: ['admin', 'tecnico', 'usuario'],
  },
});

const appState = {
  catalogos: null,
  currentUser: null,
  serviceReady: false,
  theme: getThemeMode(),
  currentRoute: ROUTES.LOGIN,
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

export function getDefaultRouteForUser(user) {
  if (!user) return ROUTES.LOGIN;
  return ROLE_DEFAULT_ROUTE[getRoleGroup(user.rol)] || ROUTES.MI_SOPORTE;
}

export function isRouteAllowedForUser(route, user) {
  if (!user) return route === ROUTES.LOGIN;
  if (route === ROUTES.LOGIN) return false;
  const meta = VIEW_META[route];
  if (!meta) return false;
  if (!meta.roles) return true;
  return meta.roles.includes(getRoleGroup(user.rol));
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

function applyTheme(nextTheme) {
  appState.theme = setThemeMode(nextTheme);
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('theme-light', appState.theme === 'light');
    const btn = document.getElementById('btn-theme-toggle');
    if (btn) {
      btn.textContent = appState.theme === 'light' ? '🌙' : '☀';
      btn.title = appState.theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro';
    }
  }
  return appState.theme;
}

function toggleTheme() {
  return applyTheme(appState.theme === 'light' ? 'dark' : 'light');
}

async function checkServiceSync() {
  try {
    await irisApi.health();
    appState.serviceReady = true;
  } catch {
    appState.serviceReady = false;
  }
  updateServiceIndicator();
  return appState.serviceReady;
}

async function ensureCatalogos({ force = false } = {}) {
  if (appState.catalogos && !force) return appState.catalogos;
  appState.catalogos = await irisApi.obtenerCatalogos();
  return appState.catalogos;
}

function renderSidebarMenu() {
  const navList = document.getElementById('nav-list');
  if (!navList) return;
  clearContainer(navList);

  const group = getRoleGroup(appState.currentUser?.rol);
  const items = ROLE_MENUS[group] || ROLE_MENUS.usuario;

  for (const item of items) {
    const link = el(
      'a',
      {
        href: item.route,
        className: 'nav-link',
        dataset: { route: item.route },
        title: item.title,
      },
      [
        el('span', { className: 'nav-link__icon', 'aria-hidden': 'true' }, [createIcon(item.icon, 19)]),
        el('span', { className: 'nav-link__title' }, item.title),
        item.countId ? el('span', { id: item.countId, className: 'nav-link__count' }, '—') : null,
      ],
    );
    navList.appendChild(el('li', {}, [link]));
  }

  const avatar = document.getElementById('operator-avatar');
  const nameNode = document.getElementById('operator-name');
  if (avatar && appState.currentUser?.nombre) {
    const initials = appState.currentUser.nombre
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join('');
    avatar.textContent = initials || 'IR';
  }
  if (nameNode) {
    nameNode.textContent = appState.currentUser
      ? `${appState.currentUser.nombre} · ${getRoleLabel(appState.currentUser.rol)}`
      : 'Mesa de Soporte';
  }
}

export async function refreshSidebarCounts() {
  if (!appState.currentUser || !appState.serviceReady) return;
  const incBadge = document.getElementById('nav-count-incidentes');
  const pendBadge = document.getElementById('nav-count-pendientes');
  const artBadge = document.getElementById('nav-count-articulos');
  if (!incBadge && !pendBadge && !artBadge) return;

  try {
    const group = getRoleGroup(appState.currentUser.rol);
    const [incidentes, articulos] = await Promise.all([
      irisApi.listarIncidentes(),
      group === 'admin' ? irisApi.listarArticulos({ activo: 'true', verificado: 'true' }) : Promise.resolve([]),
    ]);
    if (Array.isArray(incidentes)) {
      const relevant = group === 'tecnico'
        ? incidentes.filter((i) => !i.responsable?.id || i.responsable.id === appState.currentUser.id)
        : incidentes;
      const activos = relevant.filter((i) => {
        const est = String(i?.estado?.nombre || '').toLowerCase();
        return est === 'abierto' || est === 'en progreso';
      }).length;
      if (incBadge) incBadge.textContent = String(activos);
      if (pendBadge) pendBadge.textContent = String(activos);
    }
    if (artBadge && Array.isArray(articulos)) {
      artBadge.textContent = String(articulos.length);
    }
  } catch {
    if (incBadge) incBadge.textContent = '—';
    if (pendBadge) pendBadge.textContent = '—';
    if (artBadge) artBadge.textContent = '—';
  }
}

function updateServiceIndicator(mode = getConnectionMode()) {
  const dot = document.getElementById('service-status-dot');
  const text = document.getElementById('service-status-text');
  if (!dot || !text) return;

  if (!appState.serviceReady || mode === 'offline') {
    dot.className = 'status-dot status-dot--offline';
    text.textContent = 'Sin conexión con el servicio';
  } else {
    dot.className = 'status-dot';
    text.textContent = 'Servicio sincronizado';
  }
}

export function openPreferencesModal() {
  const lightCheck = el('input', {
    type: 'checkbox',
    id: 'pref-light-theme',
    checked: appState.theme === 'light',
  });
  const compactCheck = el('input', {
    type: 'checkbox',
    id: 'pref-compact-sidebar',
    checked: isSidebarCollapsed(),
  });

  const form = el(
    'form',
    {
      onSubmit: (ev) => {
        ev.preventDefault();
        applyTheme(lightCheck.checked ? 'light' : 'dark');
        setSidebarCollapsed(compactCheck.checked);
        document.body.classList.toggle('sidebar-collapsed', compactCheck.checked);
        closeModal();
        showToast('Preferencias visuales actualizadas.', 'success');
      },
    },
    [
      el(
        'p',
        { className: 'text-justify', style: { margin: '0 0 0.9rem', fontSize: '0.86rem', color: 'var(--text-muted)' } },
        'Personaliza la apariencia visual y la disposición del menú lateral en tu espacio de trabajo.',
      ),
      el(
        'label',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: '0.7rem',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--glass-border)',
            background: 'rgba(6, 20, 27, 0.25)',
            cursor: 'pointer',
            marginBottom: '0.65rem',
          },
        },
        [lightCheck, el('span', { style: { fontSize: '0.88rem', fontWeight: '600' } }, 'Activar modo claro diurno')],
      ),
      el(
        'label',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: '0.7rem',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--glass-border)',
            background: 'rgba(6, 20, 27, 0.25)',
            cursor: 'pointer',
          },
        },
        [compactCheck, el('span', { style: { fontSize: '0.88rem', fontWeight: '600' } }, 'Contraer menú lateral por defecto')],
      ),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1.2rem' } }, [
        el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cancelar'),
        el('button', { type: 'submit', className: 'btn btn--primary' }, 'Aplicar preferencias'),
      ]),
    ],
  );

  openModal({
    title: 'Preferencias del Espacio de Trabajo',
    subtitle: 'Ajustes de apariencia y navegación',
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
    setMobileDrawer(!document.body.classList.contains('sidebar-mobile-open'));
  });

  backdrop?.addEventListener('click', () => setMobileDrawer(false));

  sidebar?.addEventListener('click', (ev) => {
    if (ev.target.closest('.nav-link')) setMobileDrawer(false);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && document.body.classList.contains('sidebar-mobile-open')) {
      setMobileDrawer(false);
    }
  });
}

function renderServiceBlockedState(mainView) {
  mainView.appendChild(
    el('section', { className: 'hud-panel' }, [
      createAlert({
        type: 'error',
        title: 'Servicio central no disponible o sin sincronizar',
        message:
          'IRIS requiere conexión activa y sincronizada con el servidor principal para operar con datos reales. Verifica que el servicio esté en ejecución e inténtalo nuevamente.',
        actions: [
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn--primary btn--sm',
              onClick: async () => {
                await retryFullSync();
              },
            },
            '↻ Reintentar sincronización',
          ),
        ],
      }),
    ]),
  );
}

async function retryFullSync() {
  const ready = await checkServiceSync();
  if (ready) {
    try {
      appState.currentUser = await irisApi.auth.yo();
    } catch {
      appState.currentUser = null;
    }
    if (appState.currentUser) {
      renderSidebarMenu();
      await refreshSidebarCounts();
    }
  }
  await mountActiveRoute();
}

async function handleAuthenticated(user) {
  appState.currentUser = user;
  appState.serviceReady = true;
  appState.catalogos = null;
  renderSidebarMenu();
  const target = getDefaultRouteForUser(user);
  window.history.replaceState(null, '', target);
  await refreshSidebarCounts();
  await mountActiveRoute();
}

async function handleLogout() {
  try {
    await irisApi.auth.logout();
  } catch {
    // Limpiar sesión en memoria aunque falle la red
  }
  appState.currentUser = null;
  appState.catalogos = null;
  window.history.replaceState(null, '', ROUTES.LOGIN);
  showToast('Sesión cerrada correctamente.', 'info');
  await mountActiveRoute();
}

export async function mountActiveRoute() {
  const mainView = document.getElementById('main-view');
  if (!mainView) return;

  let { route, query } = parseHashLocation(window.location.hash);

  if (!appState.currentUser) {
    route = ROUTES.LOGIN;
  } else if (!isRouteAllowedForUser(route, appState.currentUser)) {
    route = getDefaultRouteForUser(appState.currentUser);
    window.history.replaceState(null, '', route);
  }

  appState.currentRoute = route;
  appState.currentQuery = query;

  const isAuthScreen = route === ROUTES.LOGIN;
  document.body.classList.toggle('is-auth-screen', isAuthScreen);

  const quickBtn = document.getElementById('btn-quick-incidente');
  const searchForm = document.getElementById('global-search-form');
  const roleGroup = getRoleGroup(appState.currentUser?.rol);
  if (quickBtn) quickBtn.hidden = isAuthScreen || roleGroup === 'usuario' || !appState.serviceReady;
  if (searchForm) searchForm.hidden = isAuthScreen || roleGroup === 'usuario' || !appState.serviceReady;

  clearContainer(mainView);

  if (isAuthScreen) {
    renderLoginView(mainView, {
      theme: appState.theme,
      serviceReady: appState.serviceReady,
      onToggleTheme: toggleTheme,
      onRetrySync: retryFullSync,
      onAuthenticated: handleAuthenticated,
    });
    return;
  }

  const meta = VIEW_META[route] || VIEW_META[getDefaultRouteForUser(appState.currentUser)];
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

  if (!appState.serviceReady) {
    renderServiceBlockedState(mainView);
    return;
  }

  let catalogos;
  try {
    catalogos = await ensureCatalogos();
  } catch {
    appState.serviceReady = false;
    updateServiceIndicator('offline');
    renderServiceBlockedState(mainView);
    return;
  }

  if (route === ROUTES.PERFIL) {
    await renderPerfilView(mainView, {
      currentUser: appState.currentUser,
      theme: appState.theme,
      onToggleTheme: toggleTheme,
      onUserUpdated: (updated) => {
        appState.currentUser = updated;
        renderSidebarMenu();
      },
      onLogout: handleLogout,
    });
  } else if (route === ROUTES.MI_SOPORTE) {
    await renderUsuarioView(mainView, {
      catalogos,
      currentUser: appState.currentUser,
      refreshSidebarCounts,
    });
  } else if (route === ROUTES.MI_DESEMPENO) {
    await renderTecnicoView(mainView, {
      catalogos,
      currentUser: appState.currentUser,
      navigateTo,
      refreshSidebarCounts,
      mode: 'desempeno',
    });
  } else if (route === ROUTES.INCIDENTES && roleGroup === 'tecnico') {
    await renderTecnicoView(mainView, {
      catalogos,
      currentUser: appState.currentUser,
      navigateTo,
      refreshSidebarCounts,
      mode: 'casos',
    });
  } else if (route === ROUTES.CONOCIMIENTO && roleGroup === 'tecnico') {
    await renderTecnicoView(mainView, {
      catalogos,
      currentUser: appState.currentUser,
      navigateTo,
      refreshSidebarCounts,
      mode: 'guias',
    });
  } else if (route === ROUTES.PENDIENTES) {
    await renderAdminPendientesView(mainView, {
      catalogos,
      refreshSidebarCounts,
    });
  } else if (route === ROUTES.ADMINISTRACION) {
    await renderAdminGestionView(mainView, {
      catalogos,
      currentUser: appState.currentUser,
      onCatalogosChanged: () => ensureCatalogos({ force: true }),
    });
  } else if (route === ROUTES.DASHBOARD) {
    await renderDashboardView(mainView, { catalogos, navigateTo });
  } else if (route === ROUTES.INCIDENTES) {
    await renderIncidentesView(mainView, {
      catalogos,
      currentUser: appState.currentUser,
      query,
      navigateTo,
      refreshSidebarCounts,
    });
  } else if (route === ROUTES.CONOCIMIENTO) {
    await renderConocimientoView(mainView, { catalogos, refreshSidebarCounts });
  } else if (route === ROUTES.ASISTENTE) {
    await renderAsistenteView(mainView, { query });
  }

  updateServiceIndicator();
}

async function bootstrapApp() {
  const intro = mostrarIntro();
  applyTheme(appState.theme);

  const progressBar = document.getElementById('http-progress');
  onLoadingChange(({ busy }) => {
    progressBar?.classList.toggle('is-active', busy);
  });

  onConnectionModeChange((mode) => {
    if (mode === 'offline') appState.serviceReady = false;
    else if (mode === 'online') appState.serviceReady = true;
    updateServiceIndicator(mode);
  });

  onAuthUnauthorized(() => {
    if (appState.currentUser) {
      appState.currentUser = null;
      appState.catalogos = null;
      window.history.replaceState(null, '', ROUTES.LOGIN);
      mountActiveRoute();
    }
  });

  setupInteractiveSidebar();

  document.getElementById('btn-theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('btn-preferences')?.addEventListener('click', openPreferencesModal);

  document.getElementById('btn-refresh-view')?.addEventListener('click', async () => {
    appState.catalogos = null;
    await retryFullSync();
    if (appState.serviceReady) {
      showToast('Información sincronizada con el servidor.', 'info', { durationMs: 2200 });
    }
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

  await checkServiceSync();

  if (appState.serviceReady) {
    try {
      appState.currentUser = await irisApi.auth.yo();
    } catch {
      appState.currentUser = null;
    }
  } else {
    appState.currentUser = null;
  }

  if (appState.currentUser && appState.serviceReady) {
    renderSidebarMenu();
    if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/' || window.location.hash === ROUTES.LOGIN) {
      window.history.replaceState(null, '', getDefaultRouteForUser(appState.currentUser));
    }
    await refreshSidebarCounts();
  } else {
    window.history.replaceState(null, '', ROUTES.LOGIN);
  }

  await mountActiveRoute();

  if (appState.currentUser) intro.descartar();
  else await intro.revelar();
}

if (typeof document !== 'undefined' && document.getElementById('main-view')) {
  bootstrapApp();
}
