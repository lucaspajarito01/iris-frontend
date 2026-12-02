/**
 * IRIS · Cliente HTTP modular hacia el servicio central (100% dependiente del backend).
 * Jamás expone direcciones técnicas ni rutas internas al usuario final y nunca utiliza datos simulados.
 */

import { CONFIG, getApiBaseUrl } from './config.js';

export class ApiError extends Error {
  constructor(message, status = 500, details = null, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.code = code;
    this.errors = ApiError.normalizeFieldErrors(details);
  }

  static normalizeFieldErrors(details) {
    if (!Array.isArray(details)) return [];
    return details
      .filter((item) => item && typeof item === 'object')
      .map((item) => {
        const field = String(item.campo || item.field || '').trim();
        const message = String(item.mensaje || item.message || 'Valor no válido.').trim();
        return { field, campo: field, message, mensaje: message };
      })
      .filter((item) => item.field.length > 0);
  }
}

let inFlightRequests = 0;
let lastConnectionMode = 'checking'; // 'online' | 'offline' | 'checking'
const loadingListeners = new Set();
const modeListeners = new Set();
const unauthorizedListeners = new Set();

function notifyListeners(set, payload) {
  for (const fn of set) {
    try {
      fn(payload);
    } catch {
      // Continuar sin interrumpir el ciclo de vida
    }
  }
}

export function onAuthUnauthorized(listener) {
  if (typeof listener !== 'function') return () => {};
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function setConnectionMode(mode) {
  if (lastConnectionMode === mode) return;
  lastConnectionMode = mode;
  notifyListeners(modeListeners, mode);
}

export function getConnectionMode() {
  return lastConnectionMode;
}

export function onConnectionModeChange(listener) {
  if (typeof listener !== 'function') return () => {};
  modeListeners.add(listener);
  return () => modeListeners.delete(listener);
}

export function onLoadingChange(listener) {
  if (typeof listener !== 'function') return () => {};
  loadingListeners.add(listener);
  listener({ inFlight: inFlightRequests, busy: inFlightRequests > 0 });
  return () => loadingListeners.delete(listener);
}

export function getInFlightCount() {
  return inFlightRequests;
}

export function buildQueryString(params = {}) {
  if (!params || typeof params !== 'object') return '';
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === '') continue;
    search.set(key, String(val));
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : '';
}

export async function apiRequest(
  path,
  {
    method = 'GET',
    query = undefined,
    body = undefined,
    headers = {},
    baseUrl = getApiBaseUrl(),
    timeoutMs = CONFIG.DEFAULT_TIMEOUT_MS,
  } = {},
) {
  const cleanBase = String(baseUrl || CONFIG.DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${cleanBase}${cleanPath}${buildQueryString(query)}`;

  const extraHeaders =
    typeof Headers !== 'undefined' && headers instanceof Headers
      ? Object.fromEntries(headers.entries())
      : { ...(headers || {}) };

  const requestHeaders = {
    Accept: 'application/json',
    ...extraHeaders,
  };

  if (body !== undefined && !Object.keys(requestHeaders).some((k) => k.toLowerCase() === 'content-type')) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  inFlightRequests += 1;
  notifyListeners(loadingListeners, { inFlight: inFlightRequests, busy: true });

  try {
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: requestHeaders,
        credentials: 'include',
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (networkErr) {
      setConnectionMode('offline');
      if (networkErr?.name === 'AbortError') {
        throw new ApiError(
          'El servicio central tardó demasiado en responder. Verifica que esté activo e inténtalo de nuevo.',
          504,
          null,
          'TIMEOUT',
        );
      }
      throw new ApiError(
        'El servicio central no se encuentra disponible o no está sincronizado en este momento.',
        0,
        null,
        'NETWORK_ERROR',
      );
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    const explicitlyFailed = payload && (payload.ok === false || payload.success === false);
    if (!response.ok || explicitlyFailed) {
      if (response.status === 503) {
        setConnectionMode('offline');
      } else {
        setConnectionMode('online');
      }

      if (response.status === 401 && cleanPath !== '/auth/login' && cleanPath !== '/auth/registro') {
        notifyListeners(unauthorizedListeners);
      }

      const retryHeader = response.headers?.get?.('Retry-After');
      const retrySec = payload?.details?.reintentarEnSegundos || (retryHeader ? Number(retryHeader) : null);
      let msg = payload?.message || 'No fue posible completar la solicitud en este momento.';
      if (response.status === 429 && retrySec && !msg.includes(String(retrySec))) {
        msg = `${msg} (Espera ${retrySec} s antes de reintentar).`;
      }

      throw new ApiError(
        msg,
        payload?.status || response.status,
        payload?.details ?? payload?.errors ?? null,
        response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR',
      );
    }

    setConnectionMode('online');
    return payload;
  } finally {
    clearTimeout(timer);
    inFlightRequests = Math.max(0, inFlightRequests - 1);
    notifyListeners(loadingListeners, { inFlight: inFlightRequests, busy: inFlightRequests > 0 });
  }
}

const dataOf = (promise) => promise.then((res) => (res && 'data' in res ? res.data : res));

/* ==========================================================================
   Servicio de Dominio del Cliente (irisApi) — Estricto contra Backend Real
   ========================================================================== */
export const irisApi = Object.freeze({
  async health({ baseUrl } = {}) {
    const res = await apiRequest('/health', { baseUrl, timeoutMs: 5000 });
    const data = res?.data ?? res;
    if (data?.baseDatos && data.baseDatos !== 'conectada') {
      setConnectionMode('offline');
      throw new ApiError('La base de datos del servicio central no está sincronizada.', 503, null, 'DB_OFFLINE');
    }
    return data;
  },

  obtenerCatalogos: () => dataOf(apiRequest('/catalogos')),

  crearCategoria: (nombre) =>
    dataOf(apiRequest('/catalogos/categorias', { method: 'POST', body: { nombre: String(nombre || '').trim() } })),

  listarIncidentes(filtros = {}) {
    if (filtros.desde && filtros.hasta && String(filtros.hasta) < String(filtros.desde)) {
      return Promise.reject(
        new ApiError('La fecha final no puede ser anterior a la fecha inicial.', 400, [
          { campo: 'hasta', mensaje: 'Selecciona una fecha mayor o igual a la inicial.' },
        ]),
      );
    }
    return dataOf(apiRequest('/incidentes', { query: filtros }));
  },

  obtenerIncidente: (id) => dataOf(apiRequest(`/incidentes/${encodeURIComponent(id)}`)),

  crearIncidente(payload) {
    const body = {
      titulo: String(payload?.titulo || '').trim(),
      descripcion: String(payload?.descripcion || '').trim(),
      categoriaId: Number(payload?.categoriaId),
      prioridadId: Number(payload?.prioridadId) || 2,
    };
    const uid = Number(payload?.usuarioId);
    if (Number.isInteger(uid) && uid > 0) body.usuarioId = uid;
    return dataOf(apiRequest('/incidentes', { method: 'POST', body }));
  },

  cambiarEstadoIncidente: (id, estadoId) =>
    dataOf(
      apiRequest(`/incidentes/${encodeURIComponent(id)}/estado`, {
        method: 'PATCH',
        body: { estadoId: Number(estadoId) },
      }),
    ),

  cambiarPrioridadIncidente: (id, prioridadId) =>
    dataOf(
      apiRequest(`/incidentes/${encodeURIComponent(id)}/prioridad`, {
        method: 'PATCH',
        body: { prioridadId: Number(prioridadId) },
      }),
    ),

  listarArticulos: (filtros = {}) => dataOf(apiRequest('/articulos', { query: filtros })),

  obtenerArticulo: (id) => dataOf(apiRequest(`/articulos/${encodeURIComponent(id)}`)),

  crearArticulo(payload) {
    const body = {
      titulo: String(payload?.titulo || '').trim(),
      problema: String(payload?.problema || '').trim(),
      sintomas: String(payload?.sintomas || '').trim(),
      causa: String(payload?.causa || '').trim(),
      solucion: String(payload?.solucion || '').trim(),
      categoriaId: Number(payload?.categoriaId),
    };
    return dataOf(apiRequest('/articulos', { method: 'POST', body }));
  },

  editarArticulo(id, payload) {
    const body = {
      titulo: String(payload?.titulo || '').trim(),
      problema: String(payload?.problema || '').trim(),
      sintomas: String(payload?.sintomas || '').trim(),
      causa: String(payload?.causa || '').trim(),
      solucion: String(payload?.solucion || '').trim(),
      categoriaId: Number(payload?.categoriaId),
    };
    return dataOf(apiRequest(`/articulos/${encodeURIComponent(id)}`, { method: 'PUT', body }));
  },

  cambiarEstadoArticulo(id, cambios = {}) {
    const body = {};
    if (typeof cambios.activo === 'boolean') body.activo = cambios.activo;
    if (typeof cambios.verificado === 'boolean') body.verificado = cambios.verificado;
    return dataOf(apiRequest(`/articulos/${encodeURIComponent(id)}/estado`, { method: 'PATCH', body }));
  },

  sincronizarConocimiento: () =>
    dataOf(apiRequest('/articulos/indexar', { method: 'POST', timeoutMs: 35_000 })),

  pedirAsistencia(incidenteId, descripcion) {
    const clean = String(descripcion || '').trim();
    if (!clean) {
      return Promise.reject(
        new ApiError('Ingresa una descripción antes de solicitar asistencia.', 400, [
          { campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' },
        ]),
      );
    }
    return dataOf(
      apiRequest(`/incidentes/${encodeURIComponent(incidenteId)}/asistencia`, {
        method: 'POST',
        body: { descripcion: clean },
        timeoutMs: CONFIG.ASISTENCIA_TIMEOUT_MS,
      }),
    );
  },

  listarConsultasIncidente: (incidenteId) =>
    dataOf(apiRequest(`/incidentes/${encodeURIComponent(incidenteId)}/consultas`)),

  calificarRespuesta(respuestaId, { puntuacion, comentario = null }) {
    return dataOf(
      apiRequest(`/respuestas/${encodeURIComponent(respuestaId)}/calificacion`, {
        method: 'POST',
        body: {
          puntuacion: Number(puntuacion),
          comentario: comentario ? String(comentario).trim() : null,
        },
      }),
    );
  },

  analitica: Object.freeze({
    resumen: (filtros = {}) => dataOf(apiRequest('/analitica/resumen', { query: filtros })),
    porCategoria: (filtros = {}) => dataOf(apiRequest('/analitica/por-categoria', { query: filtros })),
    tendencia: (filtros = {}) => dataOf(apiRequest('/analitica/tendencia', { query: filtros })),
    tasaResolucion: (filtros = {}) => dataOf(apiRequest('/analitica/tasa-resolucion', { query: filtros })),
    tiempoPromedio: (filtros = {}) => dataOf(apiRequest('/analitica/tiempo-promedio', { query: filtros })),
    porPrioridad: (filtros = {}) => dataOf(apiRequest('/analitica/por-prioridad', { query: filtros })),
    categoriaRecurrente: (filtros = {}) => dataOf(apiRequest('/analitica/categoria-recurrente', { query: filtros })),
  }),

  auth: Object.freeze({
    async yo() {
      try {
        return await dataOf(apiRequest('/auth/yo'));
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },

    login: ({ correo, contrasena }) =>
      dataOf(
        apiRequest('/auth/login', {
          method: 'POST',
          body: {
            correo: String(correo || '').trim().toLowerCase(),
            contrasena: String(contrasena || ''),
          },
        }),
      ),

    registro: ({ nombre, correo, contrasena }) =>
      dataOf(
        apiRequest('/auth/registro', {
          method: 'POST',
          body: {
            nombre: String(nombre || '').trim(),
            correo: String(correo || '').trim().toLowerCase(),
            contrasena: String(contrasena || ''),
          },
        }),
      ),

    logout: () => apiRequest('/auth/logout', { method: 'POST' }).then(() => null),

    actualizarPerfil({ nombre, correo, contrasenaActual, nuevaContrasena }) {
      const body = {
        nombre: String(nombre || '').trim(),
        correo: String(correo || '').trim().toLowerCase(),
      };
      if (nuevaContrasena) {
        body.contrasenaActual = String(contrasenaActual || '');
        body.nuevaContrasena = String(nuevaContrasena);
      }
      return dataOf(apiRequest('/auth/yo', { method: 'PATCH', body }));
    },
  }),

  usuarios: Object.freeze({
    listar: () => dataOf(apiRequest('/usuarios')),
    crear: ({ nombre, correo, contrasena, rol = 'tecnico' }) =>
      dataOf(
        apiRequest('/usuarios', {
          method: 'POST',
          body: {
            nombre: String(nombre || '').trim(),
            correo: String(correo || '').trim().toLowerCase(),
            contrasena: String(contrasena || ''),
            rol,
          },
        }),
      ),
    cambiarRol: (id, rol) =>
      dataOf(apiRequest(`/usuarios/${encodeURIComponent(id)}/rol`, { method: 'PATCH', body: { rol } })),
  }),
});
