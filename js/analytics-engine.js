/**
 * IRIS · Motor Analítico Verificable contra SQL (INC-24 · RF06 · RF07 · RNF06)
 * Ninguna cifra es generada ni estimada por IA:
 *  1. Consume prioritariamente los 7 endpoints SQL de /api/v1/analitica/*.
 *  2. Si el backend aún no monta /analitica/* (404), calcula exactamente las mismas
 *     7 agregaciones SQL sobre los registros reales devueltos por GET /api/v1/incidentes.
 */

import { CONFIG, isDemoModeEnabled } from './config.js';
import { irisApi, ApiError, getConnectionMode } from './api.js';

function round1(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
}

/**
 * Calcula la clave semanal ISO (lunes como primer día, equivalente a YEARWEEK(fecha, 1) en MySQL).
 */
export function getIsoMondayWeekInfo(isoDateStr) {
  const d = new Date(isoDateStr);
  if (Number.isNaN(d.getTime())) {
    return { key: 'Sin fecha', label: '—', startIso: '' };
  }

  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7; // 1 = lunes ... 7 = domingo
  const monday = new Date(utc.getTime() - (dayNum - 1) * 86_400_000);

  // Jueves de la misma semana define el año ISO
  const thursday = new Date(monday.getTime() + 3 * 86_400_000);
  const isoYear = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const firstMonday = new Date(jan4.getTime() - (jan4Day - 1) * 86_400_000);
  const weekNo = 1 + Math.round((monday.getTime() - firstMonday.getTime()) / (7 * 86_400_000));

  const pad = (n) => String(n).padStart(2, '0');
  const startIso = `${monday.getUTCFullYear()}-${pad(monday.getUTCMonth() + 1)}-${pad(monday.getUTCDate())}`;
  const shortStart = `${pad(monday.getUTCDate())}/${pad(monday.getUTCMonth() + 1)}`;
  return {
    key: `${isoYear}-W${pad(weekNo)}`,
    yearWeek: isoYear * 100 + weekNo,
    label: `S${pad(weekNo)} (${shortStart})`,
    fullLabel: `Semana ${pad(weekNo)} · desde ${startIso}`,
    startIso,
  };
}

function isResolvedIncident(inc) {
  const est = String(inc?.estado?.nombre || '').toLowerCase();
  return est === 'resuelto' || est === 'cerrado';
}

function diffMinutesSql(fechaCreacion, fechaResolucion) {
  if (!fechaCreacion || !fechaResolucion) return null;
  const start = Date.parse(fechaCreacion);
  const end = Date.parse(fechaResolucion);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  // TIMESTAMPDIFF(MINUTE, fecha_creacion, fecha_resolucion) en MySQL trunca a minutos enteros
  return Math.floor((end - start) / 60_000);
}

/**
 * Calcula los 7 indicadores analíticos exactos (RF06/HU08) a partir de filas reales de incidentes.
 */
export function computeAnalyticsFromIncidentes(
  incidentes = [],
  catalogos = null,
  { granularidad = 'semanal' } = {},
) {
  const list = Array.isArray(incidentes) ? incidentes : [];
  const categoriasBase = catalogos?.categorias?.length
    ? catalogos.categorias
    : CONFIG.CATALOGOS_REFERENCIA.categorias;
  const prioridadesBase = catalogos?.prioridades?.length
    ? catalogos.prioridades
    : CONFIG.CATALOGOS_REFERENCIA.prioridades;

  const totalIncidentes = list.length;
  let totalResueltos = 0;
  let totalAbiertos = 0;
  let totalEnProgreso = 0;

  let sumaMinutosGlobal = 0;
  let conteoConResolucionGlobal = 0;

  const catCounts = new Map(categoriasBase.map((c) => [c.id, { id: c.id, nombre: c.nombre, total: 0 }]));
  const catTimeAcc = new Map(
    categoriasBase.map((c) => [c.id, { id: c.id, nombre: c.nombre, minutos: 0, resueltos: 0 }]),
  );
  const prioCounts = new Map(
    prioridadesBase.map((p) => [
      p.id,
      { id: p.id, nombre: p.nombre, nivel: p.nivel ?? p.id, total: 0 },
    ]),
  );
  const trendMap = new Map();

  for (const inc of list) {
    const estNombre = String(inc?.estado?.nombre || '').toLowerCase();
    const resolved = isResolvedIncident(inc);
    if (resolved) totalResueltos += 1;
    else if (estNombre === 'en progreso') totalEnProgreso += 1;
    else totalAbiertos += 1;

    // Categoría
    const catId = inc?.categoria?.id;
    const catName = inc?.categoria?.nombre || `Categoría ${catId}`;
    if (!catCounts.has(catId)) {
      catCounts.set(catId, { id: catId, nombre: catName, total: 0 });
    }
    catCounts.get(catId).total += 1;

    // Prioridad
    const prioId = inc?.prioridad?.id;
    const prioName = inc?.prioridad?.nombre || `Prioridad ${prioId}`;
    if (!prioCounts.has(prioId)) {
      prioCounts.set(prioId, { id: prioId, nombre: prioName, nivel: prioId || 0, total: 0 });
    }
    prioCounts.get(prioId).total += 1;

    // Tiempos de resolución (solo incidentes con fechaResolucion no nula)
    const mins = diffMinutesSql(inc.fechaCreacion, inc.fechaResolucion);
    if (mins !== null) {
      sumaMinutosGlobal += mins;
      conteoConResolucionGlobal += 1;
      if (!catTimeAcc.has(catId)) {
        catTimeAcc.set(catId, { id: catId, nombre: catName, minutos: 0, resueltos: 0 });
      }
      const acc = catTimeAcc.get(catId);
      acc.minutos += mins;
      acc.resueltos += 1;
    }

    // Tendencia semanal o diaria
    if (granularidad === 'diaria') {
      const dayKey = String(inc.fechaCreacion || '').slice(0, 10) || 'Sin fecha';
      const shortLbl = /^\d{4}-\d{2}-\d{2}$/.test(dayKey)
        ? `${dayKey.slice(8, 10)}/${dayKey.slice(5, 7)}`
        : dayKey;
      if (!trendMap.has(dayKey)) {
        trendMap.set(dayKey, {
          periodo: dayKey,
          label: shortLbl,
          fullLabel: `Día ${dayKey}`,
          total: 0,
          resueltos: 0,
        });
      }
      const bucket = trendMap.get(dayKey);
      bucket.total += 1;
      if (resolved) bucket.resueltos += 1;
    } else {
      const wk = getIsoMondayWeekInfo(inc.fechaCreacion);
      if (!trendMap.has(wk.key)) {
        trendMap.set(wk.key, {
          periodo: wk.key,
          yearWeek: wk.yearWeek,
          label: wk.label,
          fullLabel: wk.fullLabel,
          total: 0,
          resueltos: 0,
        });
      }
      const bucket = trendMap.get(wk.key);
      bucket.total += 1;
      if (resolved) bucket.resueltos += 1;
    }
  }

  const porCategoria = Array.from(catCounts.values())
    .map((c) => ({
      categoriaId: c.id,
      categoria: c.nombre,
      total: c.total,
      porcentaje: totalIncidentes > 0 ? round1((c.total * 100) / totalIncidentes) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.categoriaId - b.categoriaId);

  const categoriaRecurrente =
    totalIncidentes > 0 && porCategoria.length > 0 && porCategoria[0].total > 0
      ? { ...porCategoria[0] }
      : null;

  const tasaResolucion = {
    total: totalIncidentes,
    resueltos: totalResueltos,
    pendientes: totalIncidentes - totalResueltos,
    abiertos: totalAbiertos,
    enProgreso: totalEnProgreso,
    porcentaje: totalIncidentes > 0 ? round1((totalResueltos * 100) / totalIncidentes) : 0,
  };

  const tiempoPromedioGlobalHoras =
    conteoConResolucionGlobal > 0 ? round1(sumaMinutosGlobal / conteoConResolucionGlobal / 60) : null;

  const tiempoPromedioPorCategoria = Array.from(catTimeAcc.values())
    .map((c) => ({
      categoriaId: c.id,
      categoria: c.nombre,
      incidentesResueltos: c.resueltos,
      horasPromedio: c.resueltos > 0 ? round1(c.minutos / c.resueltos / 60) : 0,
    }))
    .sort((a, b) => b.horasPromedio - a.horasPromedio || a.categoriaId - b.categoriaId);

  const porPrioridad = Array.from(prioCounts.values())
    .sort((a, b) => b.nivel - a.nivel)
    .map((p) => ({
      prioridadId: p.id,
      prioridad: p.nombre,
      nivel: p.nivel,
      total: p.total,
      porcentaje: totalIncidentes > 0 ? round1((p.total * 100) / totalIncidentes) : 0,
    }));

  const tendencia = Array.from(trendMap.values()).sort((a, b) =>
    String(a.periodo).localeCompare(String(b.periodo)),
  );

  return {
    resumen: {
      totalIncidentes,
      tasaResolucionPct: tasaResolucion.porcentaje,
      resueltos: totalResueltos,
      pendientes: totalIncidentes - totalResueltos,
      tiempoPromedioHoras: tiempoPromedioGlobalHoras,
      incidentesConResolucion: conteoConResolucionGlobal,
      categoriaRecurrente,
    },
    porCategoria,
    tendencia,
    tasaResolucion,
    tiempoPromedioPorCategoria,
    porPrioridad,
    categoriaRecurrente,
  };
}

/**
 * Normaliza respuestas cuando el backend expone directamente los 7 endpoints /api/v1/analitica/* (INC-16).
 */
export function normalizeBackendAnalytics({
  resumen,
  porCategoria,
  tendencia,
  tasaResolucion,
  tiempoPromedio,
  porPrioridad,
  categoriaRecurrente,
}) {
  const catListRaw = Array.isArray(porCategoria) ? porCategoria : porCategoria?.categorias || porCategoria?.items || [];
  const normPorCategoria = catListRaw.map((item, idx) => ({
    categoriaId: Number(item.categoriaId ?? item.id ?? idx + 1),
    categoria: String(item.categoria ?? item.nombre ?? `Categoría ${idx + 1}`),
    total: Number(item.total ?? item.frecuencia ?? item.incidentes ?? 0),
    porcentaje: round1(item.porcentaje ?? 0),
  }));

  const trendRaw = Array.isArray(tendencia) ? tendencia : tendencia?.serie || tendencia?.puntos || [];
  const normTendencia = trendRaw.map((pt) => {
    const periodo = String(pt.periodo ?? pt.semana ?? pt.fecha ?? '');
    return {
      periodo,
      label: String(pt.label ?? pt.etiqueta ?? periodo),
      fullLabel: String(pt.fullLabel ?? `Periodo ${periodo}`),
      total: Number(pt.total ?? pt.incidentes ?? pt.cantidad ?? 0),
      resueltos: Number(pt.resueltos ?? 0),
    };
  });

  const timeRaw = Array.isArray(tiempoPromedio)
    ? tiempoPromedio
    : tiempoPromedio?.categorias || tiempoPromedio?.items || [];
  const normTiempo = timeRaw.map((item, idx) => ({
    categoriaId: Number(item.categoriaId ?? item.id ?? idx + 1),
    categoria: String(item.categoria ?? item.nombre ?? `Categoría ${idx + 1}`),
    incidentesResueltos: Number(item.incidentesResueltos ?? item.resueltos ?? item.total ?? 0),
    horasPromedio: round1(item.horasPromedio ?? item.horas_promedio ?? item.promedioHoras ?? 0),
  }));

  const prioRaw = Array.isArray(porPrioridad) ? porPrioridad : porPrioridad?.prioridades || porPrioridad?.items || [];
  const normPrioridad = prioRaw.map((item, idx) => ({
    prioridadId: Number(item.prioridadId ?? item.id ?? idx + 1),
    prioridad: String(item.prioridad ?? item.nombre ?? `Prioridad ${idx + 1}`),
    nivel: Number(item.nivel ?? idx + 1),
    total: Number(item.total ?? item.frecuencia ?? item.incidentes ?? 0),
    porcentaje: round1(item.porcentaje ?? 0),
  }));

  const topCatRaw = categoriaRecurrente || resumen?.categoriaRecurrente || normPorCategoria[0] || null;
  const normTopCat =
    topCatRaw && Number(topCatRaw.total ?? topCatRaw.frecuencia ?? 0) > 0
      ? {
          categoriaId: Number(topCatRaw.categoriaId ?? topCatRaw.id ?? 0),
          categoria: String(topCatRaw.categoria ?? topCatRaw.nombre ?? '—'),
          total: Number(topCatRaw.total ?? topCatRaw.frecuencia ?? 0),
          porcentaje: round1(topCatRaw.porcentaje ?? 0),
        }
      : null;

  const totalIncidentes = Number(
    resumen?.totalIncidentes ?? resumen?.total ?? tasaResolucion?.total ?? 0,
  );
  const resueltos = Number(resumen?.resueltos ?? tasaResolucion?.resueltos ?? 0);
  const tasaPct = round1(
    resumen?.tasaResolucionPct ??
      resumen?.tasaResolucion ??
      tasaResolucion?.porcentaje ??
      tasaResolucion?.tasa ??
      (totalIncidentes > 0 ? (resueltos * 100) / totalIncidentes : 0),
  );
  const rawHorasGlobal =
    resumen?.tiempoPromedioHoras ??
    resumen?.horasPromedio ??
    tiempoPromedio?.horasPromedioGlobal ??
    null;

  return {
    resumen: {
      totalIncidentes,
      tasaResolucionPct: tasaPct,
      resueltos,
      pendientes: Math.max(0, totalIncidentes - resueltos),
      tiempoPromedioHoras: rawHorasGlobal === null || rawHorasGlobal === undefined ? null : round1(rawHorasGlobal),
      incidentesConResolucion: Number(resumen?.incidentesConResolucion ?? resueltos),
      categoriaRecurrente: normTopCat,
    },
    porCategoria: normPorCategoria,
    tendencia: normTendencia,
    tasaResolucion: {
      total: totalIncidentes,
      resueltos,
      pendientes: Math.max(0, totalIncidentes - resueltos),
      porcentaje: tasaPct,
    },
    tiempoPromedioPorCategoria: normTiempo,
    porPrioridad: normPrioridad,
    categoriaRecurrente: normTopCat,
  };
}

/**
 * Obtiene el paquete completo de analítica aplicando filtros de fechas, categoría y prioridad.
 */
export async function fetchDashboardAnalytics(
  filtros = {},
  catalogos = null,
  { granularidad = 'semanal' } = {},
) {
  if (filtros.desde && filtros.hasta && String(filtros.hasta) < String(filtros.desde)) {
    throw new ApiError('La fecha final ("hasta") no puede ser anterior a la fecha inicial ("desde").', 400, [
      { campo: 'hasta', mensaje: 'Debe ser mayor o igual a la fecha inicial.' },
    ]);
  }

  const cleanQuery = {
    desde: filtros.desde || undefined,
    hasta: filtros.hasta || undefined,
    categoriaId: filtros.categoriaId || undefined,
    prioridadId: filtros.prioridadId || undefined,
  };

  if (isDemoModeEnabled() || getConnectionMode() === 'local') {
    const incidentes = await irisApi.listarIncidentes(cleanQuery);
    return {
      source: 'simulacion-semilla-sql',
      ...computeAnalyticsFromIncidentes(incidentes, catalogos, { granularidad }),
    };
  }

  try {
    const [
      resumen,
      porCategoria,
      tendencia,
      tasaResolucion,
      tiempoPromedio,
      porPrioridad,
      categoriaRecurrente,
    ] = await Promise.all([
      irisApi.analitica.resumen(cleanQuery),
      irisApi.analitica.porCategoria(cleanQuery),
      irisApi.analitica.tendencia({ ...cleanQuery, granularidad }),
      irisApi.analitica.tasaResolucion(cleanQuery),
      irisApi.analitica.tiempoPromedio(cleanQuery),
      irisApi.analitica.porPrioridad(cleanQuery),
      irisApi.analitica.categoriaRecurrente(cleanQuery),
    ]);

    return {
      source: 'api-analitica-sql',
      ...normalizeBackendAnalytics({
        resumen,
        porCategoria,
        tendencia,
        tasaResolucion,
        tiempoPromedio,
        porPrioridad,
        categoriaRecurrente,
      }),
    };
  } catch (err) {
    // Si /api/v1/analitica/* devuelve 404 o el servicio central no está levantado (NETWORK_ERROR),
    // conmuta limpiamente al listado verificable de incidentes (remoto o autónomo local)
    if (err instanceof ApiError && (err.status === 404 || err.code === 'NETWORK_ERROR')) {
      const incidentes = await irisApi.listarIncidentes(cleanQuery);
      return {
        source: err.code === 'NETWORK_ERROR' ? 'simulacion-semilla-sql' : 'api-incidentes-sql',
        ...computeAnalyticsFromIncidentes(incidentes, catalogos, { granularidad }),
      };
    }
    throw err;
  }
}
