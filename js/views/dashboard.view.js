/**
 * IRIS · Panel General Ejecutivo con Gráficos Interactivos y Filtros Dinámicos
 * Inspirado en el modelo visual Liquid-Glass Executive, sin jerga ni rutas técnicas expuestas.
 */

import { ROUTES } from '../config.js';
import { fetchDashboardAnalytics } from '../analytics-engine.js';
import {
  createCategoryBarChart,
  createTrendLineChart,
  createPriorityDistributionChart,
  createResolutionTimeChart,
} from '../charts.js';
import {
  el,
  clearContainer,
  createAlert,
  createDataTable,
  createSkeletonBlock,
  createIcon,
  animateCounter,
} from '../ui.js';

export async function renderDashboardView(
  container,
  {
    catalogos,
    navigateTo,
  },
) {
  const state = {
    desde: '',
    hasta: '',
    categoriaId: '',
    prioridadId: '',
    granularidad: 'semanal',
    preset: 'todo',
  };

  /* ---- 4 Tarjetas KPI de Cristal Esmerilado ---- */
  const totalValNode = el('div', { className: 'kpi-card__value' }, '0');
  const totalMetaNode = el('div', { className: 'kpi-card__meta' }, ['Actualizando periodo...']);
  const totalPillNode = el('span', { className: 'kpi-card__pill kpi-card__pill--neutral' }, 'Total');

  const rateValNode = el('div', { className: 'kpi-card__value' }, '0.0%');
  const rateBarNode = el('div', { className: 'kpi-progress__bar', style: { width: '0%' } });
  const rateMetaNode = el('div', { className: 'kpi-card__meta' }, ['Casos solucionados']);
  const ratePillNode = el('span', { className: 'kpi-card__pill' }, 'Efectividad');

  const avgTimeValNode = el('div', { className: 'kpi-card__value' }, '—');
  const avgTimeMetaNode = el('div', { className: 'kpi-card__meta' }, ['Tiempo medio de atención']);
  const avgPillNode = el('span', { className: 'kpi-card__pill kpi-card__pill--neutral' }, 'Promedio');

  const topCatValNode = el(
    'div',
    { className: 'kpi-card__value', style: { fontSize: 'clamp(1.2rem, 1.75vw, 1.55rem)' } },
    '—',
  );
  const topCatMetaNode = el('div', { className: 'kpi-card__meta' }, ['Mayor volumen del periodo']);
  const topCatPillNode = el('span', { className: 'kpi-card__pill kpi-card__pill--neutral' }, 'Foco');

  const kpiSection = el('section', { className: 'kpi-grid', 'aria-label': 'Indicadores principales de atención' }, [
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--blue' }, [createIcon('layers', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Total de Incidentes'),
        ]),
        totalPillNode,
      ]),
      totalValNode,
      totalMetaNode,
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--teal' }, [createIcon('check', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Tasa de Resolución'),
        ]),
        ratePillNode,
      ]),
      rateValNode,
      el('div', { className: 'kpi-progress', 'aria-hidden': 'true' }, [rateBarNode]),
      rateMetaNode,
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--amber' }, [createIcon('clock', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Tiempo Promedio'),
        ]),
        avgPillNode,
      ]),
      avgTimeValNode,
      avgTimeMetaNode,
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon' }, [createIcon('trend', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Categoría Recurrente'),
        ]),
        topCatPillNode,
      ]),
      topCatValNode,
      topCatMetaNode,
    ]),
  ]);

  /* ---- Controles de Filtro por Fechas, Categoría y Prioridad ---- */
  const inputDesde = el('input', { type: 'date', className: 'field-control', name: 'desde' });
  const inputHasta = el('input', { type: 'date', className: 'field-control', name: 'hasta' });

  const selectCategoria = el('select', { className: 'field-control', name: 'categoriaId' }, [
    el('option', { value: '' }, 'Todas las categorías'),
    ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
  ]);

  const selectPrioridad = el('select', { className: 'field-control', name: 'prioridadId' }, [
    el('option', { value: '' }, 'Todas las prioridades'),
    ...(catalogos?.prioridades || []).map((p) => el('option', { value: String(p.id) }, p.nombre)),
  ]);

  const alertHost = el('div', {});
  const chartsHost = el('div', {});
  const summaryHost = el('div', {});

  const presets = [
    { id: 'todo', label: 'Todo el historial', desde: '', hasta: '' },
    { id: 'trimestre', label: 'Últimas 12 semanas', desde: '2026-08-31', hasta: '2026-11-23' },
    { id: 'mes', label: 'Últimas 4 semanas', desde: '2026-10-26', hasta: '2026-11-23' },
    { id: 'sep', label: 'Septiembre 2026', desde: '2026-09-01', hasta: '2026-09-30' },
  ];

  const presetBtns = presets.map((p) => {
    const btn = el(
      'button',
      {
        type: 'button',
        className: `chip ${state.preset === p.id ? 'is-active' : ''}`,
        onClick: () => {
          state.preset = p.id;
          state.desde = p.desde;
          state.hasta = p.hasta;
          inputDesde.value = p.desde;
          inputHasta.value = p.hasta;
          presetBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
          loadDashboard();
        },
      },
      p.label,
    );
    return btn;
  });

  function resetAllFilters() {
    state.desde = '';
    state.hasta = '';
    state.categoriaId = '';
    state.prioridadId = '';
    state.preset = 'todo';
    inputDesde.value = '';
    inputHasta.value = '';
    selectCategoria.value = '';
    selectPrioridad.value = '';
    presetBtns.forEach((b, idx) => b.classList.toggle('is-active', idx === 0));
    loadDashboard();
  }

  async function loadDashboard() {
    clearContainer(alertHost);
    clearContainer(chartsHost);
    clearContainer(summaryHost);

    chartsHost.appendChild(
      el('div', { className: 'hud-panel' }, [
        createSkeletonBlock({ rows: 5, label: 'Actualizando métricas operativas...' }),
      ]),
    );

    try {
      const data = await fetchDashboardAnalytics(
        {
          desde: state.desde,
          hasta: state.hasta,
          categoriaId: state.categoriaId,
          prioridadId: state.prioridadId,
        },
        catalogos,
        { granularidad: state.granularidad },
      );

      const { resumen } = data;
      animateCounter(totalValNode, resumen.totalIncidentes);
      totalPillNode.textContent = `${resumen.pendientes} en curso`;
      clearContainer(totalMetaNode);
      totalMetaNode.appendChild(
        el('span', { textContent: `${resumen.resueltos} finalizados · ${resumen.pendientes} activos` }),
      );

      animateCounter(rateValNode, resumen.tasaResolucionPct, { decimals: 1, suffix: '%' });
      rateBarNode.style.width = `${Math.min(100, Math.max(0, resumen.tasaResolucionPct))}%`;
      ratePillNode.textContent = resumen.tasaResolucionPct >= 70 ? 'Óptimo' : 'En seguimiento';
      clearContainer(rateMetaNode);
      rateMetaNode.appendChild(
        el('span', { textContent: `${resumen.resueltos} casos resueltos de ${resumen.totalIncidentes}` }),
      );

      if (resumen.tiempoPromedioHoras !== null) {
        animateCounter(avgTimeValNode, resumen.tiempoPromedioHoras, { decimals: 1, suffix: ' h' });
      } else {
        avgTimeValNode.textContent = '—';
      }
      clearContainer(avgTimeMetaNode);
      avgTimeMetaNode.appendChild(
        el('span', { textContent: `Promedio sobre ${resumen.incidentesConResolucion} casos cerrados` }),
      );

      if (resumen.categoriaRecurrente) {
        topCatValNode.textContent = resumen.categoriaRecurrente.categoria;
        topCatPillNode.textContent = `${resumen.categoriaRecurrente.porcentaje.toFixed(0)}%`;
        clearContainer(topCatMetaNode);
        topCatMetaNode.appendChild(
          el('span', {
            textContent: `${resumen.categoriaRecurrente.total} solicitudes registradas en el área`,
          }),
        );
      } else {
        topCatValNode.textContent = 'Sin casos';
        topCatPillNode.textContent = '0%';
        clearContainer(topCatMetaNode);
        topCatMetaNode.appendChild(el('span', { textContent: 'Sin incidencias en el filtro seleccionado' }));
      }

      /* ---- Grilla Bento de 4 Visualizaciones Ejecutivas ---- */
      clearContainer(chartsHost);

      const topBento = el('section', { className: 'dashboard-bento', 'aria-label': 'Tendencia e incidencia por categoría' }, [
        createTrendLineChart(data.tendencia, {
          granularidad: state.granularidad,
          onGranularityChange: (nextGran) => {
            state.granularidad = nextGran;
            loadDashboard();
          },
        }),
        createCategoryBarChart(data.porCategoria, {
          onSelectCategory: (catId) => {
            if (!catId) return;
            const nextVal = String(state.categoriaId) === String(catId) ? '' : String(catId);
            state.categoriaId = nextVal;
            selectCategoria.value = nextVal;
            loadDashboard();
          },
        }),
      ]);

      const bottomGrid = el('section', { className: 'charts-grid', style: { marginTop: '1.15rem' }, 'aria-label': 'Prioridades y tiempos de solución' }, [
        createPriorityDistributionChart(data.porPrioridad, {
          onSelectPriority: (prioId) => {
            if (!prioId) return;
            const nextVal = String(state.prioridadId) === String(prioId) ? '' : String(prioId);
            state.prioridadId = nextVal;
            selectPrioridad.value = nextVal;
            loadDashboard();
          },
        }),
        createResolutionTimeChart(data.tiempoPromedioPorCategoria, resumen.tiempoPromedioHoras),
      ]);

      chartsHost.appendChild(topBento);
      chartsHost.appendChild(bottomGrid);

      /* ---- Resumen Ejecutivo Consolidado por Área ---- */
      const timeByCat = new Map(data.tiempoPromedioPorCategoria.map((t) => [t.categoriaId, t]));
      const auditRows = data.porCategoria.map((cat) => {
        const t = timeByCat.get(cat.categoriaId);
        return {
          ...cat,
          incidentesResueltos: t?.incidentesResueltos ?? 0,
          horasPromedio: t?.horasPromedio ?? 0,
        };
      });

      summaryHost.appendChild(
        el('section', { className: 'hud-panel' }, [
          el('div', { className: 'section-header' }, [
            el('div', {}, [
              el('h3', { className: 'section-header__title' }, 'Desempeño Detallado por Área Tecnológica'),
              el(
                'p',
                { className: 'section-header__desc text-justify' },
                'Comparativa consolidada de volumen de solicitudes recibidas, participación porcentual, casos solucionados y tiempo medio de respuesta en cada área de soporte.',
              ),
            ]),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn--secondary btn--sm',
                onClick: () =>
                  navigateTo(ROUTES.INCIDENTES, {
                    categoriaId: state.categoriaId || undefined,
                    prioridadId: state.prioridadId || undefined,
                    desde: state.desde || undefined,
                    hasta: state.hasta || undefined,
                  }),
              },
              'Ver listado de casos →',
            ),
          ]),
          createDataTable({
            caption: 'Desempeño operativo por categoría',
            rows: auditRows,
            columns: [
              { key: 'categoria', label: 'Área Tecnológica' },
              {
                key: 'total',
                label: 'Solicitudes',
                render: (r) => el('strong', { textContent: String(r.total) }),
              },
              {
                key: 'porcentaje',
                label: 'Participación',
                render: (r) => `${r.porcentaje.toFixed(1)}%`,
              },
              {
                key: 'incidentesResueltos',
                label: 'Solucionados',
                render: (r) => String(r.incidentesResueltos),
              },
              {
                key: 'horasPromedio',
                label: 'Tiempo Promedio',
                align: 'right',
                render: (r) => (r.incidentesResueltos > 0 ? `${r.horasPromedio.toFixed(1)} h` : '—'),
              },
            ],
          }),
        ]),
      );
    } catch (err) {
      clearContainer(chartsHost);
      alertHost.appendChild(
        createAlert({
          type: 'error',
          title: 'Revisa el rango seleccionado',
          message: err.message,
          details: err.errors || [],
          actions: [
            el('button', { type: 'button', className: 'btn btn--secondary btn--sm', onClick: resetAllFilters }, 'Restablecer filtros'),
          ],
        }),
      );
    }
  }

  for (const [ctrl, key] of [
    [inputDesde, 'desde'],
    [inputHasta, 'hasta'],
    [selectCategoria, 'categoriaId'],
    [selectPrioridad, 'prioridadId'],
  ]) {
    ctrl.addEventListener('change', () => {
      state[key] = ctrl.value;
      if (key === 'desde' || key === 'hasta') {
        state.preset = 'custom';
        presetBtns.forEach((b) => b.classList.remove('is-active'));
      }
      loadDashboard();
    });
  }

  const filterSection = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Exploración de Indicadores Operativos'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Selecciona un periodo, categoría o nivel de urgencia para analizar en tiempo real el comportamiento de las solicitudes tecnológicas y los tiempos de respuesta del equipo.',
        ),
      ]),
      el('div', { className: 'chip-group' }, presetBtns),
    ]),
    el('div', { className: 'filters-bar' }, [
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Desde'), inputDesde]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Hasta'), inputHasta]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Categoría'), selectCategoria]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Prioridad'), selectPrioridad]),
      el('div', { className: 'field-group' }, [
        el('button', { type: 'button', className: 'btn btn--ghost', onClick: resetAllFilters }, 'Limpiar filtros'),
      ]),
    ]),
  ]);

  container.appendChild(kpiSection);
  container.appendChild(filterSection);
  container.appendChild(alertHost);
  container.appendChild(chartsHost);
  container.appendChild(summaryHost);

  await loadDashboard();
}
