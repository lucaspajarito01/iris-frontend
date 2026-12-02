/**
 * Fixtures deterministas EXCLUSIVOS para la suite de pruebas automatizadas (tests/).
 * El código de producción (js/) jamás utiliza datos simulados ni opera sin el backend.
 */

export const SEMILLA_FIJA = 20260831;

const INICIO_UTC = Date.UTC(2026, 7, 31);
const MS_HORA = 3_600_000;
const MS_DIA = 24 * MS_HORA;
const SEMANAS = 12;
const FIN_UTC = INICIO_UTC + SEMANAS * 7 * MS_DIA;
const POR_SEMANA = [10, 11, 12, 13, 12, 14, 13, 12, 13, 14, 13, 13];
const TOTAL_ABIERTOS = 45;
const HORAS_RESOLUCION = { 4: [1, 8], 3: [4, 24], 2: [12, 72], 1: [24, 168] };

const CATEGORIAS = [
  { id: 1, nombre: 'Software' },
  { id: 2, nombre: 'Hardware' },
  { id: 3, nombre: 'Conectividad' },
  { id: 4, nombre: 'Aplicaciones' },
  { id: 5, nombre: 'Servicios y accesos' },
];

const ESTADOS = [
  { id: 1, nombre: 'Abierto' },
  { id: 2, nombre: 'En progreso' },
  { id: 3, nombre: 'Resuelto' },
  { id: 4, nombre: 'Cerrado' },
];

const PRIORIDADES = [
  { id: 1, nombre: 'Baja', nivel: 1 },
  { id: 2, nombre: 'Media', nivel: 2 },
  { id: 3, nombre: 'Alta', nivel: 3 },
  { id: 4, nombre: 'Crítica', nivel: 4 },
];

const USUARIOS = [
  { id: 1, nombre: 'Marta Gómez', rol: 'jefe_soporte' },
  { id: 2, nombre: 'Ricardo Salazar', rol: 'jefe_soporte' },
  { id: 3, nombre: 'Elena Ruiz', rol: 'experto' },
  { id: 4, nombre: 'Tomás Herrera', rol: 'experto' },
  { id: 5, nombre: 'Lucía Fernández', rol: 'experto' },
  { id: 6, nombre: 'Andrés Molina', rol: 'tecnico' },
  { id: 7, nombre: 'Camila Ortega', rol: 'tecnico' },
  { id: 8, nombre: 'Diego Paredes', rol: 'tecnico' },
  { id: 9, nombre: 'Valeria Núñez', rol: 'tecnico' },
  { id: 10, nombre: 'Javier Castillo', rol: 'tecnico' },
];

const ARTICULOS_BASE = Array.from({ length: 28 }, (_, idx) => ({
  categoria: (idx % 5) + 1,
  titulo: `Guía verificada #${idx + 1}`,
  problema: `Descripción del problema técnico #${idx + 1}.`,
  sintomas: `Síntomas observables #${idx + 1}.`,
  causa: `Causa raíz identificada #${idx + 1}.`,
  solucion: `Pasos de solución estándar #${idx + 1}.`,
  activo: idx < 25,
  verificado: idx < 25,
}));

function crearAleatorio(semilla) {
  let a = semilla >>> 0;
  const siguiente = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    siguiente,
    entero: (min, max) => min + Math.floor(siguiente() * (max - min + 1)),
    elegir: (lista) => lista[Math.floor(siguiente() * lista.length)],
    ponderado(valores, pesos) {
      const total = pesos.reduce((s, p) => s + p, 0);
      let r = siguiente() * total;
      for (let i = 0; i < valores.length; i += 1) {
        r -= pesos[i];
        if (r < 0) return valores[i];
      }
      return valores[valores.length - 1];
    },
  };
}

export function buildSeedStore(semilla = SEMILLA_FIJA) {
  const azar = crearAleatorio(semilla);
  const catMap = new Map(CATEGORIAS.map((c) => [c.id, c]));
  const prioMap = new Map(PRIORIDADES.map((p) => [p.id, { id: p.id, nombre: p.nombre }]));
  const estMap = new Map(ESTADOS.map((e) => [e.id, e]));
  const usrMap = new Map(USUARIOS.map((u) => [u.id, { id: u.id, nombre: u.nombre }]));

  const articulos = ARTICULOS_BASE.map((a, idx) => {
    const iso = new Date(Date.UTC(2026, 5, 1) + idx * MS_DIA).toISOString();
    return {
      id: idx + 1,
      titulo: a.titulo,
      problema: a.problema,
      sintomas: a.sintomas,
      causa: a.causa,
      solucion: a.solucion,
      categoria: { ...catMap.get(a.categoria) },
      activo: a.activo,
      verificado: a.verificado,
      fechaCreacion: iso,
      fechaActualizacion: iso,
    };
  });

  const borrador = [];
  POR_SEMANA.forEach((cantidad, semana) => {
    for (let k = 0; k < cantidad; k += 1) {
      const dia = azar.entero(0, 4);
      const minutos = azar.entero(7 * 60, 19 * 60 + 59);
      borrador.push(INICIO_UTC + semana * 7 * MS_DIA + dia * MS_DIA + minutos * 60_000);
    }
  });
  borrador.sort((x, y) => x - y);

  const responsables = USUARIOS.filter((u) => u.rol !== 'jefe_soporte');
  const rawIncidentes = borrador.map((creado, idx) => {
    const categoriaId = azar.ponderado([1, 2, 3, 4, 5], [28, 17, 18, 22, 15]);
    const pesos = categoriaId === 3 ? [20, 38, 30, 12] : categoriaId === 5 ? [30, 38, 24, 8] : [34, 42, 18, 6];
    const prioridadId = azar.ponderado([1, 2, 3, 4], pesos);
    const usuario = azar.elegir(responsables);
    return {
      id: idx + 1,
      titulo: `Incidente de prueba #${idx + 1}`,
      descripcion: `Descripción de prueba #${idx + 1}.`,
      categoriaId,
      prioridadId,
      estadoId: 3,
      usuarioId: usuario.id,
      creado,
      resuelto: null,
    };
  });

  const pendientes = new Set();
  while (pendientes.size < TOTAL_ABIERTOS) {
    const candidatos = rawIncidentes.filter((x) => !pendientes.has(x.id));
    const pesos = candidatos.map((x) => {
      const edad = x.id / rawIncidentes.length;
      return (0.15 + edad * edad * 4) * (x.prioridadId === 4 ? 0.3 : 1);
    });
    pendientes.add(azar.ponderado(candidatos, pesos).id);
  }

  for (const inc of rawIncidentes) {
    if (pendientes.has(inc.id)) {
      inc.estadoId = azar.siguiente() < 0.55 ? 2 : 1;
      continue;
    }
    const [min, max] = HORAS_RESOLUCION[inc.prioridadId];
    const minutos = azar.entero(min * 60, max * 60);
    inc.resuelto = Math.min(inc.creado + minutos * 60_000, FIN_UTC - 60_000);
    inc.estadoId = inc.creado < FIN_UTC - 21 * MS_DIA && azar.siguiente() < 0.35 ? 4 : 3;
  }

  const incidentes = rawIncidentes
    .map((r) => ({
      id: r.id,
      titulo: r.titulo,
      descripcion: r.descripcion,
      categoria: { ...catMap.get(r.categoriaId) },
      prioridad: { ...prioMap.get(r.prioridadId) },
      estado: { ...estMap.get(r.estadoId) },
      responsable: { ...usrMap.get(r.usuarioId) },
      fechaCreacion: new Date(r.creado).toISOString(),
      fechaResolucion: r.resuelto === null ? null : new Date(r.resuelto).toISOString(),
    }))
    .sort((a, b) => b.fechaCreacion.localeCompare(a.fechaCreacion) || b.id - a.id);

  return {
    catalogos: {
      categorias: CATEGORIAS.map((c) => ({ ...c })),
      estados: ESTADOS.map((e) => ({ ...e })),
      prioridades: PRIORIDADES.map((p) => ({ ...p })),
      usuarios: USUARIOS.map((u) => ({ ...u })),
    },
    incidentes,
    articulos,
  };
}
