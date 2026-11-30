/**
 * IRIS · Cliente HTTP modular hacia Express REST API (/api/v1) · [INC-12] [INC-20] [INC-24]
 * Cumple RNF01 (solo consume Express), RNF02 (mapea details por campo) y RNF03 (timeouts y errores seguros).
 */

import { CONFIG, getApiBaseUrl, isDemoModeEnabled } from './config.js';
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
const loadingListeners = new Set();

function notifyLoading() {
  const busy = inFlightRequests > 0;
  for (const fn of loadingListeners) {
    try {
      fn({ inFlight: inFlightRequests, busy });
    } catch {
      // No interrumpir flujo HTTP por observadores UI
    }
  }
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

/**
 * Ejecuta una petición HTTP hacia Express con timeout, normalización de errores y estado de carga global.
 */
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
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (networkErr) {
      if (networkErr?.name === 'AbortError') {
        throw new ApiError(
          'La solicitud superó el tiempo máximo de espera del servidor.',
          504,
          null,
          'TIMEOUT',
        );
      }
      throw new ApiError(
        `No se pudo establecer conexión con la API en ${cleanBase}. Verifica que Express esté activo.`,
        0,
        { url: cleanBase },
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
      let msg = payload?.message || `Error HTTP ${response.status} al comunicarse con la API.`;
      if (response.status === 429 && retrySec && !msg.includes(String(retrySec))) {
        msg = `${msg} (Reintentar en ${retrySec} s).`;
      }
      throw new ApiError(
        msg,
        payload?.status || response.status,
        payload?.details ?? payload?.errors ?? null,
        response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR',
      );
    }

    return payload;
  } finally {
    clearTimeout(timer);
    inFlightRequests = Math.max(0, inFlightRequests - 1);
    notifyLoading();
  }
}

/* ==========================================================================
   Adaptador de Simulación Determinista (solo cuando el usuario activa Demo)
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
    .filter((x) => x.hits >= 1 && x.similitud >= 0.6)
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
      mensaje: 'No hay información suficiente en la base de conocimiento verificada para este incidente.',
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
  const solucion = `Con base en "${top.titulo}" [1]: ${top.solucion}`;
  const mensaje = `Orientación fundamentada en ${fuentes.length} artículo(s) activo(s) y verificado(s) (Modo Simulación Local).`;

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

/* ==========================================================================
   Servicio de Dominio del Cliente (irisApi)
   ========================================================================== */
export const irisApi = Object.freeze({
  async health({ baseUrl } = {}) {
    if (isDemoModeEnabled() && !baseUrl) {
      return {
        servicio: 'iris-simulacion-local',
        estado: 'simulacion',
        baseDatos: 'semilla-20260831',
        fecha: new Date().toISOString(),
      };
    }
    const res = await apiRequest('/health', { baseUrl, timeoutMs: 6000 });
    return res.data ?? res;
  },

  async obtenerCatalogos() {
    if (isDemoModeEnabled()) {
      return structuredClone(getDemoStore().catalogos);
    }
    const res = await apiRequest('/catalogos');
    return res.data;
  },

  async listarIncidentes(filtros = {}) {
    if (filtros.desde && filtros.hasta && String(filtros.hasta) < String(filtros.desde)) {
      throw new ApiError('La fecha final ("hasta") no puede ser anterior a la fecha inicial ("desde").', 400, [
        { campo: 'hasta', mensaje: 'Debe ser mayor o igual a la fecha inicial.' },
      ]);
    }
    if (isDemoModeEnabled()) {
      return structuredClone(filterDemoIncidentes(getDemoStore().incidentes, filtros));
    }
    const res = await apiRequest('/incidentes', { query: filtros });
    return res.data;
  },

  async obtenerIncidente(id) {
    if (isDemoModeEnabled()) {
      const found = getDemoStore().incidentes.find((i) => i.id === Number(id));
      if (!found) throw new ApiError('El incidente no existe.', 404);
      return structuredClone(found);
    }
    const res = await apiRequest(`/incidentes/${encodeURIComponent(id)}`);
    return res.data;
  },

  async crearIncidente(payload) {
    const body = {
      titulo: String(payload?.titulo || '').trim(),
      descripcion: String(payload?.descripcion || '').trim(),
      categoriaId: Number(payload?.categoriaId),
      prioridadId: Number(payload?.prioridadId),
      usuarioId: Number(payload?.usuarioId),
    };

    if (isDemoModeEnabled()) {
      const errors = [];
      if (!body.titulo) errors.push({ campo: 'titulo', mensaje: 'El título no puede estar vacío.' });
      if (!body.descripcion) errors.push({ campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' });
      const store = getDemoStore();
      const cat = store.catalogos.categorias.find((c) => c.id === body.categoriaId);
      const prio = store.catalogos.prioridades.find((p) => p.id === body.prioridadId);
      const usr = store.catalogos.usuarios.find((u) => u.id === body.usuarioId);
      if (!cat) errors.push({ campo: 'categoriaId', mensaje: 'Selecciona una categoría válida.' });
      if (!prio) errors.push({ campo: 'prioridadId', mensaje: 'Selecciona una prioridad válida.' });
      if (!usr) errors.push({ campo: 'usuarioId', mensaje: 'Selecciona un responsable activo.' });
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

    const res = await apiRequest('/incidentes', { method: 'POST', body });
    return res.data;
  },

  async cambiarEstadoIncidente(id, estadoId) {
    const numericEstadoId = Number(estadoId);
    if (isDemoModeEnabled()) {
      const store = getDemoStore();
      const inc = store.incidentes.find((i) => i.id === Number(id));
      if (!inc) throw new ApiError('El incidente no existe.', 404);
      const est = store.catalogos.estados.find((e) => e.id === numericEstadoId);
      if (!est) {
        throw new ApiError('Estado inválido.', 400, [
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

    const res = await apiRequest(`/incidentes/${encodeURIComponent(id)}/estado`, {
      method: 'PATCH',
      body: { estadoId: numericEstadoId },
    });
    return res.data;
  },

  async listarArticulos(filtros = {}) {
    if (isDemoModeEnabled()) {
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

    const res = await apiRequest('/articulos', { query: filtros });
    return res.data;
  },

  async obtenerArticulo(id) {
    if (isDemoModeEnabled()) {
      const art = getDemoStore().articulos.find((a) => a.id === Number(id));
      if (!art) throw new ApiError('El artículo no existe.', 404);
      return structuredClone(art);
    }
    const res = await apiRequest(`/articulos/${encodeURIComponent(id)}`);
    return res.data;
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

    if (isDemoModeEnabled()) {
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

    const res = await apiRequest('/articulos', { method: 'POST', body });
    return res.data;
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

    if (isDemoModeEnabled()) {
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

    const res = await apiRequest(`/articulos/${encodeURIComponent(id)}`, { method: 'PUT', body });
    return res.data;
  },

  async cambiarEstadoArticulo(id, cambios = {}) {
    const body = {};
    if (typeof cambios.activo === 'boolean') body.activo = cambios.activo;
    if (typeof cambios.verificado === 'boolean') body.verificado = cambios.verificado;

    if (isDemoModeEnabled()) {
      const store = getDemoStore();
      const art = store.articulos.find((a) => a.id === Number(id));
      if (!art) throw new ApiError('El artículo no existe.', 404);
      if (body.activo !== undefined) art.activo = body.activo;
      if (body.verificado !== undefined) art.verificado = body.verificado;
      art.fechaActualizacion = new Date().toISOString();
      return structuredClone(art);
    }

    const res = await apiRequest(`/articulos/${encodeURIComponent(id)}/estado`, {
      method: 'PATCH',
      body,
    });
    return res.data;
  },

  async pedirAsistencia(incidenteId, descripcion) {
    if (isDemoModeEnabled()) {
      return demoAsistencia(incidenteId, descripcion);
    }
    const res = await apiRequest(`/incidentes/${encodeURIComponent(incidenteId)}/asistencia`, {
      method: 'POST',
      body: { descripcion },
      timeoutMs: CONFIG.ASISTENCIA_TIMEOUT_MS,
    });
    return res.data;
  },

  async listarConsultasIncidente(incidenteId) {
    if (isDemoModeEnabled()) {
      const store = getDemoStore();
      return structuredClone(store.consultasPorIncidente.get(Number(incidenteId)) || []);
    }
    const res = await apiRequest(`/incidentes/${encodeURIComponent(incidenteId)}/consultas`);
    return res.data;
  },

  async calificarRespuesta(respuestaId, { puntuacion, comentario = null }) {
    const body = {
      puntuacion: Number(puntuacion),
      comentario: comentario ? String(comentario).trim() : null,
    };

    if (isDemoModeEnabled()) {
      if (!Number.isInteger(body.puntuacion) || body.puntuacion < 1 || body.puntuacion > 5) {
        throw new ApiError('La puntuación debe ser un entero entre 1 y 5.', 400, [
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
      throw new ApiError('La respuesta indicada no existe.', 404);
    }

    const res = await apiRequest(`/respuestas/${encodeURIComponent(respuestaId)}/calificacion`, {
      method: 'POST',
      body,
    });
    return res.data;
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
});
