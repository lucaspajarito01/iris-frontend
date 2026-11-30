/**
 * IRIS · Configuración central del cliente frontend (INC-12).
 * El frontend únicamente conoce a Express (/api/v1); jamás consume n8n, Qdrant ni proveedores de IA (RNF01).
 */

export const PALETTE = Object.freeze({
  ABYSS: '#06141B',
  OBSIDIAN: '#11212D',
  SLATE_DARK: '#253745',
  STEEL: '#4A5C6A',
  MIST: '#9BA8AB',
  ICE: '#CCD0CF',
});

export const STORAGE_KEYS = Object.freeze({
  API_BASE_URL: 'iris_api_base_url',
  SIDEBAR_COLLAPSED: 'iris_sidebar_collapsed',
  DEMO_MODE: 'iris_demo_mode',
});

export const ROUTES = Object.freeze({
  DASHBOARD: '#/dashboard',
  INCIDENTES: '#/incidentes',
  CONOCIMIENTO: '#/conocimiento',
  ASISTENTE: '#/asistente',
});

export const DEFAULT_API_BASE_URL = 'http://localhost:3000/api/v1';

/**
 * Normaliza y valida una dirección de API HTTP/HTTPS.
 * Si recibe el origen raíz (p. ej. http://localhost:3000), añade /api/v1 automáticamente.
 */
export function normalizeApiBaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return DEFAULT_API_BASE_URL;
  const trimmed = rawUrl.trim();
  if (!trimmed) return DEFAULT_API_BASE_URL;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('La dirección de la API debe ser una URL completa válida (ej. http://localhost:3000/api/v1).');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('La dirección de la API debe utilizar protocolo http:// o https://.');
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (!pathname || pathname === '') {
    pathname = '/api/v1';
  }

  return `${parsed.origin}${pathname}`;
}

function readStorage(key) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Ignorar en entornos sin almacenamiento web
  }
  return null;
}

function writeStorage(key, value) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (value === null || value === undefined) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, String(value));
      }
    }
  } catch {
    // Ignorar en entornos restringidos
  }
}

export function getApiBaseUrl() {
  const stored = readStorage(STORAGE_KEYS.API_BASE_URL);
  if (stored) {
    try {
      return normalizeApiBaseUrl(stored);
    } catch {
      // Continuar al valor de ventana o por defecto
    }
  }

  if (typeof window !== 'undefined' && window.__IRIS_API_URL__) {
    try {
      return normalizeApiBaseUrl(window.__IRIS_API_URL__);
    } catch {
      // Continuar al valor por defecto
    }
  }

  return DEFAULT_API_BASE_URL;
}

export function setApiBaseUrl(newUrl) {
  const normalized = normalizeApiBaseUrl(newUrl);
  writeStorage(STORAGE_KEYS.API_BASE_URL, normalized);
  return normalized;
}

export function resetApiBaseUrl() {
  writeStorage(STORAGE_KEYS.API_BASE_URL, null);
  return getApiBaseUrl();
}

export function isDemoModeEnabled() {
  return readStorage(STORAGE_KEYS.DEMO_MODE) === 'true';
}

export function setDemoModeEnabled(enabled) {
  writeStorage(STORAGE_KEYS.DEMO_MODE, enabled ? 'true' : null);
  return Boolean(enabled);
}

export function isSidebarCollapsed() {
  return readStorage(STORAGE_KEYS.SIDEBAR_COLLAPSED) === 'true';
}

export function setSidebarCollapsed(collapsed) {
  writeStorage(STORAGE_KEYS.SIDEBAR_COLLAPSED, collapsed ? 'true' : 'false');
  return Boolean(collapsed);
}

export const CATALOGOS_REFERENCIA = Object.freeze({
  categorias: Object.freeze([
    Object.freeze({ id: 1, nombre: 'Software' }),
    Object.freeze({ id: 2, nombre: 'Hardware' }),
    Object.freeze({ id: 3, nombre: 'Conectividad' }),
    Object.freeze({ id: 4, nombre: 'Aplicaciones' }),
    Object.freeze({ id: 5, nombre: 'Servicios y accesos' }),
  ]),
  estados: Object.freeze([
    Object.freeze({ id: 1, nombre: 'Abierto' }),
    Object.freeze({ id: 2, nombre: 'En progreso' }),
    Object.freeze({ id: 3, nombre: 'Resuelto' }),
    Object.freeze({ id: 4, nombre: 'Cerrado' }),
  ]),
  prioridades: Object.freeze([
    Object.freeze({ id: 1, nombre: 'Baja', nivel: 1 }),
    Object.freeze({ id: 2, nombre: 'Media', nivel: 2 }),
    Object.freeze({ id: 3, nombre: 'Alta', nivel: 3 }),
    Object.freeze({ id: 4, nombre: 'Crítica', nivel: 4 }),
  ]),
});

export const CONFIG = Object.freeze({
  APP_NAME: 'IRIS',
  APP_SUBTITLE: 'Sistema Inteligente de Análisis de Incidentes y Asistencia IA',
  VERSION: '1.0.0',
  DEFAULT_API_BASE_URL,
  DEFAULT_TIMEOUT_MS: 15_000,
  ASISTENCIA_TIMEOUT_MS: 35_000,
  PALETTE,
  ROUTES,
  STORAGE_KEYS,
  CATALOGOS_REFERENCIA,
});
