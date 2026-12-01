/**
 * IRIS · Cliente HTTP modular y transparente hacia el servicio central.
 * Jamás expone direcciones técnicas ni rutas internas al usuario final; si el servicio central
 * no está disponible en el entorno del cliente, conmuta fluidamente al almacén local verificable.
 */

import {
  CONFIG,
  getApiBaseUrl,
  isDemoModeEnabled,
  readDemoSessionUser,
  writeDemoSessionUser,
} from './config.js';
import { getDemoStore } from './seed-fallback.js';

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
let lastConnectionMode = 'checking'; // 'online' | 'local' | 'checking'
let lastLocalBaseUrl = '';
const loadingListeners = new Set();
const modeListeners = new Set();
const unauthorizedListeners = new Set();

export function onAuthUnauthorized(listener) {
  if (typeof listener !== 'function') return () => {};
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function notifyUnauthorized() {
  for (const fn of unauthorizedListeners) {
    try {
      fn();
    } catch {
      // Ignorar errores de suscriptores
    }
  }
}

function notifyLoading() {
  const busy = inFlightRequests > 0;
  for (const fn of loadingListeners) {
    try {
      fn({ inFlight: inFlightRequests, busy });
    } catch {
      // Continuar sin interrumpir peticiones
    }
  }
}

function setConnectionMode(mode) {
  if (mode === 'local') {
    lastLocalBaseUrl = getApiBaseUrl();
  } else if (mode === 'online') {
    lastLocalBaseUrl = '';
  }
  if (lastConnectionMode === mode) return;
  lastConnectionMode = mode;
  for (const fn of modeListeners) {
    try {
      fn(mode);
    } catch {
      // Ignorar errores de suscriptores UI
    }
  }
}

export function getConnectionMode() {
  return isDemoModeEnabled() ? 'local' : lastConnectionMode;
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

  const hasContentType = Object.keys(requestHeaders).some((k) => k.toLowerCase() === 'content-type');
  if (body !== undefined && !hasContentType) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  inFlightRequests += 1;
  notifyLoading();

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
      if (networkErr?.name === 'AbortError') {
        throw new ApiError(
          'La operación tardó más de lo esperado. Por favor, inténtalo nuevamente.',
          504,
          null,
          'TIMEOUT',
        );
      }
      throw new ApiError(
        'El servicio central no se encuentra disponible en este momento.',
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
      const retryHeader = response.headers?.get?.('Retry-After');
      const retrySec = payload?.details?.reintentarEnSegundos || (retryHeader ? Number(retryHeader) : null);
      let msg = payload?.message || 'No fue posible completar la solicitud en este momento.';
      if (response.status === 429 && retrySec && !msg.includes(String(retrySec))) {
        msg = `${msg} (Espera ${retrySec} s antes de reintentar).`;
      }
      setConnectionMode('online');
      if (response.status === 401 && cleanPath !== '/auth/login' && cleanPath !== '/auth/registro') {
        notifyUnauthorized();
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
    notifyLoading();
  }
}

/* ==========================================================================
   Respaldo Operativo Local Transparente (cuando no hay servidor levantado)
   ========================================================================== */
function filterDemoIncidentes(incidentes, filtros = {}) {
  return incidentes.filter((inc) => {
    if (filtros.categoriaId && Number(filtros.categoriaId) !== inc.categoria.id) return false;
    if (filtros.prioridadId && Number(filtros.prioridadId) !== inc.prioridad.id) return false;
    if (filtros.estadoId && Number(filtros.estadoId) !== inc.estado.id) return false;
    const fechaDia = String(inc.fechaCreacion).slice(0, 10);
    if (filtros.desde && fechaDia < String(filtros.desde)) return false;
    if (filtros.hasta && fechaDia > String(filtros.hasta)) return false;
    return true;
  });
}

function demoCrearIncidente(body) {
  const errors = [];
  if (!body.titulo) errors.push({ campo: 'titulo', mensaje: 'El título no puede estar vacío.' });
  if (!body.descripcion) errors.push({ campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' });
  const store = getDemoStore();
  const cat = store.catalogos.categorias.find((c) => c.id === body.categoriaId);
  const prioId = Number.isInteger(body.prioridadId) && body.prioridadId > 0 ? body.prioridadId : 2;
  const prio = store.catalogos.prioridades.find((p) => p.id === prioId);
  const sessionUser = readDemoSessionUser();
  const targetUserId = Number.isInteger(body.usuarioId) && body.usuarioId > 0
    ? body.usuarioId
    : sessionUser?.id || 12;
  const usr =
    store.authUsers.find((u) => u.id === targetUserId) ||
    store.catalogos.usuarios.find((u) => u.id === targetUserId) ||
    { id: targetUserId, nombre: sessionUser?.nombre || 'Administrador' };
  if (!cat) errors.push({ campo: 'categoriaId', mensaje: 'Selecciona una categoría válida.' });
  if (!prio) errors.push({ campo: 'prioridadId', mensaje: 'Selecciona una prioridad válida.' });
  if (errors.length > 0) throw new ApiError('Los datos enviados no son válidos.', 400, errors);

  const nextId = Math.max(0, ...store.incidentes.map((i) => i.id)) + 1;
  const nuevo = {
    id: nextId,
    titulo: body.titulo,
    descripcion: body.descripcion,
    categoria: { id: cat.id, nombre: cat.nombre },
    prioridad: { id: prio.id, nombre: prio.nombre },
    estado: { id: 1, nombre: 'Abierto' },
    responsable: { id: usr.id, nombre: usr.nombre },
    fechaCreacion: new Date().toISOString(),
    fechaResolucion: null,
  };
  store.incidentes.unshift(nuevo);
  return structuredClone(nuevo);
}

function demoCambiarEstadoIncidente(id, numericEstadoId) {
  const store = getDemoStore();
  const inc = store.incidentes.find((i) => i.id === Number(id));
  if (!inc) throw new ApiError('El incidente solicitado no existe.', 404);
  const est = store.catalogos.estados.find((e) => e.id === numericEstadoId);
  if (!est) {
    throw new ApiError('Estado no válido.', 400, [
      { campo: 'estadoId', mensaje: 'El estado seleccionado no existe.' },
    ]);
  }
  inc.estado = { id: est.id, nombre: est.nombre };
  if (est.nombre === 'Resuelto') {
    if (!inc.fechaResolucion) {
      const createdMs = Date.parse(inc.fechaCreacion) || Date.now();
      inc.fechaResolucion = new Date(Math.max(createdMs, Date.now())).toISOString();
    }
  } else if (est.nombre === 'Abierto' || est.nombre === 'En progreso') {
    inc.fechaResolucion = null;
  }
  return structuredClone(inc);
}

function demoListarArticulos(filtros = {}) {
  const store = getDemoStore();
  const filtrados = store.articulos.filter((a) => {
    if (filtros.categoriaId && Number(filtros.categoriaId) !== a.categoria.id) return false;
    if (filtros.activo !== undefined && filtros.activo !== '') {
      const wantActivo = String(filtros.activo) === 'true';
      if (Boolean(a.activo) !== wantActivo) return false;
    }
    if (filtros.verificado !== undefined && filtros.verificado !== '') {
      const wantVerificado = String(filtros.verificado) === 'true';
      if (Boolean(a.verificado) !== wantVerificado) return false;
    }
    return true;
  });
  return structuredClone(filtrados);
}

function demoCrearArticulo(body) {
  const errors = [];
  for (const [k, label] of [
    ['titulo', 'El título'],
    ['problema', 'El problema'],
    ['sintomas', 'Los síntomas'],
    ['causa', 'La causa'],
    ['solucion', 'La solución'],
  ]) {
    if (!body[k]) errors.push({ campo: k, mensaje: `${label} es obligatorio.` });
  }
  const store = getDemoStore();
  const cat = store.catalogos.categorias.find((c) => c.id === body.categoriaId);
  if (!cat) errors.push({ campo: 'categoriaId', mensaje: 'Selecciona una categoría válida.' });
  if (errors.length > 0) throw new ApiError('Los datos enviados no son válidos.', 400, errors);

  const now = new Date().toISOString();
  const nuevo = {
    id: Math.max(0, ...store.articulos.map((a) => a.id)) + 1,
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
  return structuredClone(nuevo);
}

function demoEditarArticulo(id, body) {
  const store = getDemoStore();
  const art = store.articulos.find((a) => a.id === Number(id));
  if (!art) throw new ApiError('El artículo no existe.', 404);
  const cat = store.catalogos.categorias.find((c) => c.id === body.categoriaId);
  if (!cat) {
    throw new ApiError('Los datos enviados no son válidos.', 400, [
      { campo: 'categoriaId', mensaje: 'Selecciona una categoría válida.' },
    ]);
  }
  Object.assign(art, {
    titulo: body.titulo,
    problema: body.problema,
    sintomas: body.sintomas,
    causa: body.causa,
    solucion: body.solucion,
    categoria: { id: cat.id, nombre: cat.nombre },
    verificado: false,
    fechaActualizacion: new Date().toISOString(),
  });
  return structuredClone(art);
}

function demoCambiarEstadoArticulo(id, body) {
  const store = getDemoStore();
  const art = store.articulos.find((a) => a.id === Number(id));
  if (!art) throw new ApiError('El artículo no existe.', 404);
  if (body.activo !== undefined) art.activo = body.activo;
  if (body.verificado !== undefined) art.verificado = body.verificado;
  art.fechaActualizacion = new Date().toISOString();
  return structuredClone(art);
}

function demoAsistencia(incidenteId, descripcion) {
  const store = getDemoStore();
  const cleanDesc = String(descripcion || '').trim();
  if (!cleanDesc) {
    throw new ApiError('Los datos enviados no son válidos.', 400, [
      { campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' },
    ]);
  }
  const inc = store.incidentes.find((i) => i.id === Number(incidenteId));
  if (!inc) throw new ApiError('El incidente no existe.', 404, null);

  const tokens = cleanDesc
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);

  const validos = store.articulos.filter((a) => a.activo && a.verificado);
  const scored = validos
    .map((art) => {
      const haystack = `${art.titulo} ${art.problema} ${art.sintomas} ${art.causa}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const hits = tokens.filter((t) => haystack.includes(t)).length;
      const catBonus = art.categoria.id === inc.categoria.id ? 0.16 : 0;
      const similitud = Math.min(0.96, Number((hits * 0.17 + catBonus).toFixed(4)));
      return { art, similitud, hits };
    })
    .filter((x) => x.hits >= 1 && x.similitud >= 0.7)
    .sort((a, b) => b.similitud - a.similitud)
    .slice(0, 4);

  const consultaId = store.nextConsultaId++;
  const nowIso = new Date().toISOString();
  const historial = store.consultasPorIncidente.get(inc.id) || [];

  if (scored.length === 0) {
    const registro = {
      id: consultaId,
      descripcion: cleanDesc,
      estado: 'Sin resultados',
      mensajeError: null,
      fechaCreacion: nowIso,
      fechaRespuesta: nowIso,
      respuesta: null,
    };
    historial.unshift(registro);
    store.consultasPorIncidente.set(inc.id, historial);
    return {
      consultaId,
      respuestaId: null,
      estado: 'Sin resultados',
      solucion: null,
      pasos: [],
      fuentes: [],
      mensaje: 'No se encontraron artículos verificados con suficiente coincidencia para este caso.',
    };
  }

  const respuestaId = store.nextRespuestaId++;
  const top = scored[0].art;
  const pasos = top.solucion
    .split(/[.;]\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.endsWith('.') ? s : `${s}.`));
  const fuentes = scored.map(({ art, similitud }) => ({
    articuloId: art.id,
    titulo: art.titulo,
    similitud,
  }));
  const solucion = `Con base en la guía verificada «${top.titulo}» [1]: ${top.solucion}`;
  const mensaje = `Orientación elaborada a partir de ${fuentes.length} artículo(s) verificado(s).`;

  historial.unshift({
    id: consultaId,
    descripcion: cleanDesc,
    estado: 'Respondida',
    mensajeError: null,
    fechaCreacion: nowIso,
    fechaRespuesta: nowIso,
    respuesta: {
      id: respuestaId,
      solucion,
      pasos,
      mensaje,
      fuentes,
      calificacion: null,
    },
  });
  store.consultasPorIncidente.set(inc.id, historial);

  return {
    consultaId,
    respuestaId,
    estado: 'Respondida',
    solucion,
    pasos,
    fuentes,
    mensaje,
  };
}

async function withSeamlessFallback(liveCall, fallbackCall) {
  if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
    setConnectionMode('local');
    return fallbackCall();
  }
  try {
    return await liveCall();
  } catch (err) {
    if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
      setConnectionMode('local');
      return fallbackCall();
    }
    throw err;
  }
}

/* ==========================================================================
   Servicio de Dominio del Cliente (irisApi)
   ========================================================================== */
export const irisApi = Object.freeze({
  async health({ baseUrl, strict = false } = {}) {
    if (isDemoModeEnabled() && !strict) {
      setConnectionMode('local');
      return {
        servicio: 'iris-local',
        estado: 'operativo',
        baseDatos: 'local',
        fecha: new Date().toISOString(),
      };
    }
    try {
      const res = await apiRequest('/health', { baseUrl, timeoutMs: 1400 });
      return res.data ?? res;
    } catch (err) {
      if (!strict && err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.code === 'TIMEOUT')) {
        setConnectionMode('local');
        return {
          servicio: 'iris-local',
          estado: 'local',
          baseDatos: 'local',
          fecha: new Date().toISOString(),
        };
      }
      throw err;
    }
  },

  async obtenerCatalogos() {
    return withSeamlessFallback(
      async () => (await apiRequest('/catalogos')).data,
      () => structuredClone(getDemoStore().catalogos),
    );
  },

  async listarIncidentes(filtros = {}) {
    if (filtros.desde && filtros.hasta && String(filtros.hasta) < String(filtros.desde)) {
      throw new ApiError('La fecha final no puede ser anterior a la fecha inicial.', 400, [
        { campo: 'hasta', mensaje: 'Selecciona una fecha mayor o igual a la inicial.' },
      ]);
    }
    return withSeamlessFallback(
      async () => (await apiRequest('/incidentes', { query: filtros })).data,
      () => structuredClone(filterDemoIncidentes(getDemoStore().incidentes, filtros)),
    );
  },

  async obtenerIncidente(id) {
    return withSeamlessFallback(
      async () => (await apiRequest(`/incidentes/${encodeURIComponent(id)}`)).data,
      () => {
        const found = getDemoStore().incidentes.find((i) => i.id === Number(id));
        if (!found) throw new ApiError('El incidente solicitado no existe.', 404);
        return structuredClone(found);
      },
    );
  },

  async crearIncidente(payload) {
    const body = {
      titulo: String(payload?.titulo || '').trim(),
      descripcion: String(payload?.descripcion || '').trim(),
      categoriaId: Number(payload?.categoriaId),
      prioridadId: Number(payload?.prioridadId) || 2,
    };
    if (Number.isInteger(Number(payload?.usuarioId)) && Number(payload?.usuarioId) > 0) {
      body.usuarioId = Number(payload.usuarioId);
    }
    return withSeamlessFallback(
      async () => (await apiRequest('/incidentes', { method: 'POST', body })).data,
      () => demoCrearIncidente(body),
    );
  },

  async cambiarPrioridadIncidente(id, prioridadId) {
    const numericPrioridadId = Number(prioridadId);
    const applyDemoPriority = () => {
      const store = getDemoStore();
      const inc = store.incidentes.find((i) => i.id === Number(id));
      if (!inc) throw new ApiError('El incidente solicitado no existe.', 404);
      const prio = store.catalogos.prioridades.find((p) => p.id === numericPrioridadId);
      if (!prio) {
        throw new ApiError('Prioridad no válida.', 400, [
          { campo: 'prioridadId', mensaje: 'La prioridad seleccionada no existe.' },
        ]);
      }
      inc.prioridad = { id: prio.id, nombre: prio.nombre };
      return structuredClone(inc);
    };

    if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
      setConnectionMode('local');
      return applyDemoPriority();
    }
    try {
      return (
        await apiRequest(`/incidentes/${encodeURIComponent(id)}/prioridad`, {
          method: 'PATCH',
          body: { prioridadId: numericPrioridadId },
        })
      ).data;
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 404)) {
        return applyDemoPriority();
      }
      throw err;
    }
  },

  async cambiarEstadoIncidente(id, estadoId) {
    const numericEstadoId = Number(estadoId);
    return withSeamlessFallback(
      async () =>
        (
          await apiRequest(`/incidentes/${encodeURIComponent(id)}/estado`, {
            method: 'PATCH',
            body: { estadoId: numericEstadoId },
          })
        ).data,
      () => demoCambiarEstadoIncidente(id, numericEstadoId),
    );
  },

  async listarArticulos(filtros = {}) {
    return withSeamlessFallback(
      async () => (await apiRequest('/articulos', { query: filtros })).data,
      () => demoListarArticulos(filtros),
    );
  },

  async obtenerArticulo(id) {
    return withSeamlessFallback(
      async () => (await apiRequest(`/articulos/${encodeURIComponent(id)}`)).data,
      () => {
        const art = getDemoStore().articulos.find((a) => a.id === Number(id));
        if (!art) throw new ApiError('El artículo no existe.', 404);
        return structuredClone(art);
      },
    );
  },

  async crearArticulo(payload) {
    const body = {
      titulo: String(payload?.titulo || '').trim(),
      problema: String(payload?.problema || '').trim(),
      sintomas: String(payload?.sintomas || '').trim(),
      causa: String(payload?.causa || '').trim(),
      solucion: String(payload?.solucion || '').trim(),
      categoriaId: Number(payload?.categoriaId),
    };
    return withSeamlessFallback(
      async () => (await apiRequest('/articulos', { method: 'POST', body })).data,
      () => demoCrearArticulo(body),
    );
  },

  async editarArticulo(id, payload) {
    const body = {
      titulo: String(payload?.titulo || '').trim(),
      problema: String(payload?.problema || '').trim(),
      sintomas: String(payload?.sintomas || '').trim(),
      causa: String(payload?.causa || '').trim(),
      solucion: String(payload?.solucion || '').trim(),
      categoriaId: Number(payload?.categoriaId),
    };
    return withSeamlessFallback(
      async () => (await apiRequest(`/articulos/${encodeURIComponent(id)}`, { method: 'PUT', body })).data,
      () => demoEditarArticulo(id, body),
    );
  },

  async cambiarEstadoArticulo(id, cambios = {}) {
    const body = {};
    if (typeof cambios.activo === 'boolean') body.activo = cambios.activo;
    if (typeof cambios.verificado === 'boolean') body.verificado = cambios.verificado;

    return withSeamlessFallback(
      async () =>
        (
          await apiRequest(`/articulos/${encodeURIComponent(id)}/estado`, {
            method: 'PATCH',
            body,
          })
        ).data,
      () => demoCambiarEstadoArticulo(id, body),
    );
  },

  async sincronizarConocimiento() {
    return withSeamlessFallback(
      async () => (await apiRequest('/articulos/indexar', { method: 'POST', timeoutMs: 35_000 })).data,
      () => {
        const validos = getDemoStore().articulos.filter((a) => a.activo && a.verificado).length;
        return { total: validos, indexados: validos, errores: 0 };
      },
    );
  },

  async pedirAsistencia(incidenteId, descripcion) {
    const clean = String(descripcion || '').trim();
    if (!clean) {
      throw new ApiError('Ingresa una descripción antes de solicitar asistencia.', 400, [
        { campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' },
      ]);
    }
    return withSeamlessFallback(
      async () =>
        (
          await apiRequest(`/incidentes/${encodeURIComponent(incidenteId)}/asistencia`, {
            method: 'POST',
            body: { descripcion: clean },
            timeoutMs: CONFIG.ASISTENCIA_TIMEOUT_MS,
          })
        ).data,
      () => demoAsistencia(incidenteId, clean),
    );
  },

  async listarConsultasIncidente(incidenteId) {
    return withSeamlessFallback(
      async () => (await apiRequest(`/incidentes/${encodeURIComponent(incidenteId)}/consultas`)).data,
      () => structuredClone(getDemoStore().consultasPorIncidente.get(Number(incidenteId)) || []),
    );
  },

  async calificarRespuesta(respuestaId, { puntuacion, comentario = null }) {
    const body = {
      puntuacion: Number(puntuacion),
      comentario: comentario ? String(comentario).trim() : null,
    };
    return withSeamlessFallback(
      async () =>
        (
          await apiRequest(`/respuestas/${encodeURIComponent(respuestaId)}/calificacion`, {
            method: 'POST',
            body,
          })
        ).data,
      () => {
        if (!Number.isInteger(body.puntuacion) || body.puntuacion < 1 || body.puntuacion > 5) {
          throw new ApiError('La calificación debe estar entre 1 y 5 estrellas.', 400, [
            { campo: 'puntuacion', mensaje: 'Selecciona un valor de 1 a 5.' },
          ]);
        }
        const store = getDemoStore();
        for (const lista of store.consultasPorIncidente.values()) {
          for (const c of lista) {
            if (c.respuesta && c.respuesta.id === Number(respuestaId)) {
              c.respuesta.calificacion = {
                puntuacion: body.puntuacion,
                comentario: body.comentario,
                fechaCreacion: new Date().toISOString(),
              };
              return structuredClone(c.respuesta.calificacion);
            }
          }
        }
        throw new ApiError('La respuesta seleccionada no fue encontrada.', 404);
      },
    );
  },

  analitica: Object.freeze({
    resumen: (filtros = {}) => apiRequest('/analitica/resumen', { query: filtros }).then((r) => r.data),
    porCategoria: (filtros = {}) => apiRequest('/analitica/por-categoria', { query: filtros }).then((r) => r.data),
    tendencia: (filtros = {}) => apiRequest('/analitica/tendencia', { query: filtros }).then((r) => r.data),
    tasaResolucion: (filtros = {}) => apiRequest('/analitica/tasa-resolucion', { query: filtros }).then((r) => r.data),
    tiempoPromedio: (filtros = {}) => apiRequest('/analitica/tiempo-promedio', { query: filtros }).then((r) => r.data),
    porPrioridad: (filtros = {}) => apiRequest('/analitica/por-prioridad', { query: filtros }).then((r) => r.data),
    categoriaRecurrente: (filtros = {}) =>
      apiRequest('/analitica/categoria-recurrente', { query: filtros }).then((r) => r.data),
  }),

  auth: Object.freeze({
    async yo() {
      const fallback = () => readDemoSessionUser();
      if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
        setConnectionMode('local');
        return fallback();
      }
      try {
        return (await apiRequest('/auth/yo')).data;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 404)) {
          setConnectionMode('local');
          return fallback();
        }
        throw err;
      }
    },

    async login({ correo, contrasena }) {
      const cleanCorreo = String(correo || '').trim().toLowerCase();
      const pass = String(contrasena || '');
      return withSeamlessFallback(
        async () => (await apiRequest('/auth/login', { method: 'POST', body: { correo: cleanCorreo, contrasena: pass } })).data,
        () => {
          const store = getDemoStore();
          const found = store.authUsers.find(
            (u) => u.activo && u.correo.toLowerCase() === cleanCorreo && u.contrasena === pass,
          );
          if (!found) {
            throw new ApiError('El correo o la contraseña no son correctos.', 401);
          }
          const safeUser = { id: found.id, nombre: found.nombre, correo: found.correo, rol: found.rol };
          writeDemoSessionUser(safeUser);
          return safeUser;
        },
      );
    },

    async registro({ nombre, correo, contrasena }) {
      const body = {
        nombre: String(nombre || '').trim(),
        correo: String(correo || '').trim().toLowerCase(),
        contrasena: String(contrasena || ''),
      };
      return withSeamlessFallback(
        async () => (await apiRequest('/auth/registro', { method: 'POST', body })).data,
        () => {
          const errors = [];
          if (!body.nombre) errors.push({ campo: 'nombre', mensaje: 'El nombre es obligatorio.' });
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.correo)) {
            errors.push({ campo: 'correo', mensaje: 'El correo no tiene un formato válido.' });
          }
          if (body.contrasena.length < 8) {
            errors.push({ campo: 'contrasena', mensaje: 'La contraseña debe tener al menos 8 caracteres.' });
          }
          if (errors.length > 0) throw new ApiError('Los datos enviados no son válidos.', 400, errors);

          const store = getDemoStore();
          if (store.authUsers.some((u) => u.correo.toLowerCase() === body.correo)) {
            throw new ApiError('Ya existe una cuenta con ese correo.', 409);
          }
          const nextId = Math.max(0, ...store.authUsers.map((u) => u.id)) + 1;
          const nuevo = {
            id: nextId,
            nombre: body.nombre,
            correo: body.correo,
            rol: 'usuario',
            contrasena: body.contrasena,
            activo: true,
          };
          store.authUsers.push(nuevo);
          const safeUser = { id: nuevo.id, nombre: nuevo.nombre, correo: nuevo.correo, rol: nuevo.rol };
          writeDemoSessionUser(safeUser);
          return safeUser;
        },
      );
    },

    async logout() {
      writeDemoSessionUser(null);
      if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
        return null;
      }
      try {
        await apiRequest('/auth/logout', { method: 'POST' });
      } catch {
        // Limpiar sesión local aunque falle la red
      }
      return null;
    },

    async actualizarPerfil({ nombre, correo, contrasenaActual, nuevaContrasena }) {
      const body = {
        nombre: String(nombre || '').trim(),
        correo: String(correo || '').trim().toLowerCase(),
      };
      if (nuevaContrasena) {
        body.contrasenaActual = String(contrasenaActual || '');
        body.nuevaContrasena = String(nuevaContrasena);
      }

      const demoUpdate = () => {
        const errors = [];
        if (!body.nombre) errors.push({ campo: 'nombre', mensaje: 'El nombre es obligatorio.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.correo)) {
          errors.push({ campo: 'correo', mensaje: 'Ingresa un correo electrónico válido.' });
        }
        if (nuevaContrasena && String(nuevaContrasena).length < 8) {
          errors.push({ campo: 'nuevaContrasena', mensaje: 'La nueva contraseña debe tener al menos 8 caracteres.' });
        }
        if (errors.length > 0) throw new ApiError('Los datos enviados no son válidos.', 400, errors);

        const session = readDemoSessionUser();
        if (!session) throw new ApiError('Sesión no iniciada.', 401);
        const store = getDemoStore();
        const user = store.authUsers.find((u) => u.id === session.id);
        if (!user) throw new ApiError('Usuario no encontrado.', 404);
        if (store.authUsers.some((u) => u.id !== user.id && u.correo.toLowerCase() === body.correo)) {
          throw new ApiError('Ese correo ya está en uso por otra cuenta.', 409);
        }
        if (nuevaContrasena && contrasenaActual && user.contrasena !== contrasenaActual) {
          throw new ApiError('La contraseña actual no coincide.', 400, [
            { campo: 'contrasenaActual', mensaje: 'La contraseña actual ingresada es incorrecta.' },
          ]);
        }
        user.nombre = body.nombre;
        user.correo = body.correo;
        if (nuevaContrasena) user.contrasena = String(nuevaContrasena);

        const catUser = store.catalogos.usuarios.find((u) => u.id === user.id);
        if (catUser) catUser.nombre = user.nombre;

        const safeUser = { id: user.id, nombre: user.nombre, correo: user.correo, rol: user.rol };
        writeDemoSessionUser(safeUser);
        return safeUser;
      };

      if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
        setConnectionMode('local');
        return demoUpdate();
      }
      try {
        return (await apiRequest('/auth/yo', { method: 'PATCH', body })).data;
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 404)) {
          return demoUpdate();
        }
        throw err;
      }
    },
  }),

  usuarios: Object.freeze({
    async listar() {
      const demoList = () =>
        getDemoStore().authUsers.map(({ id, nombre, correo, rol, activo }) => ({
          id,
          nombre,
          correo,
          rol,
          activo,
        }));
      if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
        setConnectionMode('local');
        return demoList();
      }
      try {
        return (await apiRequest('/usuarios')).data;
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 404)) {
          return demoList();
        }
        throw err;
      }
    },

    async crear({ nombre, correo, contrasena, rol = 'tecnico' }) {
      const body = {
        nombre: String(nombre || '').trim(),
        correo: String(correo || '').trim().toLowerCase(),
        contrasena: String(contrasena || ''),
        rol,
      };
      const demoCreate = () => {
        const errors = [];
        if (!body.nombre) errors.push({ campo: 'nombre', mensaje: 'El nombre es obligatorio.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.correo)) {
          errors.push({ campo: 'correo', mensaje: 'El correo no tiene un formato válido.' });
        }
        if (body.contrasena.length < 8) {
          errors.push({ campo: 'contrasena', mensaje: 'La contraseña debe tener al menos 8 caracteres.' });
        }
        if (errors.length > 0) throw new ApiError('Los datos enviados no son válidos.', 400, errors);

        const store = getDemoStore();
        if (store.authUsers.some((u) => u.correo.toLowerCase() === body.correo)) {
          throw new ApiError('Ya existe una cuenta con ese correo.', 409);
        }
        const nextId = Math.max(0, ...store.authUsers.map((u) => u.id)) + 1;
        const nuevo = {
          id: nextId,
          nombre: body.nombre,
          correo: body.correo,
          rol: body.rol,
          contrasena: body.contrasena,
          activo: true,
        };
        store.authUsers.push(nuevo);
        store.catalogos.usuarios.push({ id: nuevo.id, nombre: nuevo.nombre, rol: nuevo.rol });
        return { id: nuevo.id, nombre: nuevo.nombre, correo: nuevo.correo, rol: nuevo.rol, activo: true };
      };

      if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
        setConnectionMode('local');
        return demoCreate();
      }
      try {
        return (await apiRequest('/usuarios', { method: 'POST', body })).data;
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 404)) {
          return demoCreate();
        }
        throw err;
      }
    },

    async cambiarRol(id, rol) {
      const demoRole = () => {
        const store = getDemoStore();
        const user = store.authUsers.find((u) => u.id === Number(id));
        if (!user) throw new ApiError('Usuario no encontrado.', 404);
        user.rol = rol;
        const catU = store.catalogos.usuarios.find((u) => u.id === Number(id));
        if (catU) catU.rol = rol;
        const session = readDemoSessionUser();
        if (session && session.id === user.id) {
          writeDemoSessionUser({ ...session, rol });
        }
        return { id: user.id, nombre: user.nombre, correo: user.correo, rol: user.rol, activo: user.activo };
      };

      if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
        setConnectionMode('local');
        return demoRole();
      }
      try {
        return (await apiRequest(`/usuarios/${encodeURIComponent(id)}/rol`, { method: 'PATCH', body: { rol } })).data;
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 404)) {
          return demoRole();
        }
        throw err;
      }
    },
  }),

  async crearCategoria(nombre) {
    const clean = String(nombre || '').trim();
    const demoCat = () => {
      if (!clean) {
        throw new ApiError('Los datos enviados no son válidos.', 400, [
          { campo: 'nombre', mensaje: 'Ingresa el nombre del área tecnológica.' },
        ]);
      }
      const store = getDemoStore();
      if (store.catalogos.categorias.some((c) => c.nombre.toLowerCase() === clean.toLowerCase())) {
        throw new ApiError('Esa área tecnológica ya existe.', 409);
      }
      const nextId = Math.max(0, ...store.catalogos.categorias.map((c) => c.id)) + 1;
      const nueva = { id: nextId, nombre: clean };
      store.catalogos.categorias.push(nueva);
      return structuredClone(nueva);
    };

    if (isDemoModeEnabled() || (lastConnectionMode === 'local' && lastLocalBaseUrl === getApiBaseUrl())) {
      setConnectionMode('local');
      return demoCat();
    }
    try {
      return (await apiRequest('/catalogos/categorias', { method: 'POST', body: { nombre: clean } })).data;
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'NETWORK_ERROR' || err.status === 404)) {
        return demoCat();
      }
      throw err;
    }
  },
});
