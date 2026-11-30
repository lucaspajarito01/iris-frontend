/**
 * IRIS · Vista Dashboard Analítico con Gráficos JS y Filtros Reactivos (INC-24 · RF07 · HU08 · HU09)
 * 4 tarjetas KPI + 4 gráficos interactivos JS + tabla verificable SQL (sin cifras inventadas por IA).
 */

import { ROUTES, isDemoModeEnabled } from '../config.js';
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
  animateCounter,
} from '../ui.js';

export async function renderDashboardView(
  container,
  {
    catalogos,
    navigateTo,
    openApiConfigModal,
    enableDemoAndReload,
    disableDemoAndReload,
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

  /* ---- 4 Tarjetas Resumen KPI (INC-24) ---- */
  const totalValNode = el('div', { className: 'kpi-card__value' }, '0');
  const totalMetaNode = el('div', { className: 'kpi-card__meta' }, ['Cargando periodo...']);

  const rateValNode = el('div', { className: 'kpi-card__value' }, '0.0%');
  const rateBarNode = el('div', { className: 'kpi-progress__bar', style: { width: '0%' } });
  const rateMetaNode = el('div', { className: 'kpi-card__meta' }, ['0 resueltos de 0']);

  const avgTimeValNode = el('div', { className: 'kpi-card__value' }, '—');
  const avgTimeMetaNode = el('div', { className: 'kpi-card__meta' }, ['Solo incidentes resueltos']);

  const topCatValNode = el('div', { className: 'kpi-card__value', style: { fontSize: 'clamp(1.15rem, 1.7vw, 1.5rem)' } }, '—');
  const topCatMetaNode = el('div', { className: 'kpi-card__meta' }, ['Categoría con mayor incidencia']);

  const kpiSection = el('section', { className: 'kpi-grid', 'aria-label': 'Indicadores clave de soporte tecnológico' }, [
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Total de Incidentes'),
      totalValNode,
      totalMetaNode,
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Tasa de Resolución'),
      rateValNode,
      el('div', { className: 'kpi-progress', 'aria-hidden': 'true' }, [rateBarNode]),
      rateMetaNode,
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Tiempo Promedio Resolución'),
      avgTimeValNode,
      avgTimeMetaNode,
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Categoría Más Recurrente'),
      topCatValNode,
      topCatMetaNode,
    ]),
  ]);

  /* ---- Controles de Filtro por Fechas, Categoría y Prioridad (RF07) ---- */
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

  const sourceBadge = el('span', { className: 'hud-badge' }, 'SQL Verificable');
  const alertHost = el('div', {});
  const chartsHost = el('div', {});
  const sqlAuditHost = el('div', {});

  const presets = [
    { id: 'todo', label: 'Todo el historial', desde: '', hasta: '' },
    { id: 'semilla12s', label: 'Periodo Semilla (12 semanas)', desde: '2026-08-31', hasta: '2026-11-23' },
    { id: 'oct-nov', label: 'Últimas 4 semanas (Oct–Nov)', desde: '2026-10-26', hasta: '2026-11-23' },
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
    clearContainer(sqlAuditHost);

    chartsHost.appendChild(
      el('div', { className: 'hud-panel' }, [
        createSkeletonBlock({ rows: 5, label: 'Calculando indicadores analíticos SQL...' }),
      ]),
    );

    if (isDemoModeEnabled()) {
      alertHost.appendChild(
        createAlert({
          type: 'warning',
          title: 'Modo Simulación Local activo · Dataset Semilla Determinista (20260831)',
          message:
            'Los indicadores reflejan exactamente los 150 incidentes, 70.0% de tasa de resolución y 12 semanas del generador SQL oficial.',
          actions: [
            el(
              'button',
              { type: 'button', className: 'btn btn--secondary btn--sm', onClick: disableDemoAndReload },
              'Conectar a Express API Real',
            ),
          ],
        }),
      );
    }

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

      // Etiqueta de trazabilidad del origen de datos (RNF06)
      if (data.source === 'api-analitica-sql') {
        sourceBadge.textContent = '✓ Origen: Endpoints SQL /api/v1/analitica/*';
        sourceBadge.className = 'hud-badge hud-badge--resolved';
      } else if (data.source === 'api-incidentes-sql') {
        sourceBadge.textContent = '✓ Origen: Filas SQL Reales /api/v1/incidentes';
        sourceBadge.className = 'hud-badge hud-badge--open';
      } else {
        sourceBadge.textContent = '◈ Origen: Semilla SQL Determinista (20260831)';
        sourceBadge.className = 'hud-badge hud-badge--progress';
      }

      // Actualizar las 4 tarjetas resumen
      const { resumen } = data;
      animateCounter(totalValNode, resumen.totalIncidentes);
      clearContainer(totalMetaNode);
      totalMetaNode.appendChild(
        el('span', { textContent: `${resumen.resueltos} resueltos · ${resumen.pendientes} abiertos/en curso` }),
      );

      animateCounter(rateValNode, resumen.tasaResolucionPct, { decimals: 1, suffix: '%' });
      rateBarNode.style.width = `${Math.min(100, Math.max(0, resumen.tasaResolucionPct))}%`;
      clearContainer(rateMetaNode);
      rateMetaNode.appendChild(
        el('span', { textContent: `${resumen.resueltos} cerrados/resueltos sobre ${resumen.totalIncidentes}` }),
      );

      if (resumen.tiempoPromedioHoras !== null) {
        animateCounter(avgTimeValNode, resumen.tiempoPromedioHoras, { decimals: 1, suffix: ' h' });
      } else {
        avgTimeValNode.textContent = '—';
      }
      clearContainer(avgTimeMetaNode);
      avgTimeMetaNode.appendChild(
        el('span', { textContent: `Calculado en ${resumen.incidentesConResolucion} incidentes resueltos` }),
      );

      if (resumen.categoriaRecurrente) {
        topCatValNode.textContent = resumen.categoriaRecurrente.categoria;
        clearContainer(topCatMetaNode);
        topCatMetaNode.appendChild(
          el('span', {
            textContent: `${resumen.categoriaRecurrente.total} incidentes (${resumen.categoriaRecurrente.porcentaje.toFixed(1)}%)`,
          }),
        );
      } else {
        topCatValNode.textContent = 'Sin datos';
        clearContainer(topCatMetaNode);
        topCatMetaNode.appendChild(el('span', { textContent: '0 incidentes en el filtro activo' }));
      }

      // Renderizar los 4 gráficos interactivos JS
      clearContainer(chartsHost);
      const grid = el('section', { className: 'charts-grid', 'aria-label': 'Gráficos interactivos del dashboard' }, [
        createCategoryBarChart(data.porCategoria, {
          onSelectCategory: (catId) => {
            if (!catId) return;
            const nextVal = String(state.categoriaId) === String(catId) ? '' : String(catId);
            state.categoriaId = nextVal;
            selectCategoria.value = nextVal;
            loadDashboard();
          },
        }),
        createTrendLineChart(data.tendencia, {
          granularidad: state.granularidad,
          onGranularityChange: (nextGran) => {
            state.granularidad = nextGran;
            loadDashboard();
          },
        }),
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
      chartsHost.appendChild(grid);

      // Tabla resumen cruzada para contraste directo con consultas SQL (Prueba Funcional #4 y #5 · RNF06)
      const timeByCat = new Map(
        data.tiempoPromedioPorCategoria.map((t) => [t.categoriaId, t]),
      );
      const auditRows = data.porCategoria.map((cat) => {
        const t = timeByCat.get(cat.categoriaId);
        return {
          ...cat,
          incidentesResueltos: t?.incidentesResueltos ?? 0,
          horasPromedio: t?.horasPromedio ?? 0,
        };
      });

      sqlAuditHost.appendChild(
        el('section', { className: 'hud-panel' }, [
          el('div', { className: 'section-header' }, [
            el('div', {}, [
              el('h3', { className: 'section-header__title' }, 'Matriz de Verificabilidad Analítica por Categoría (RNF06)'),
              el(
                'p',
                { className: 'section-header__desc' },
                'Contraste tabular exacto contra consultas SQL: frecuencia, porcentaje y tiempo promedio de resolución.',
              ),
            ]),
            el(
              'button',
              {
                type: 'button',
                className: 'btn btn--ghost btn--sm',
                onClick: () =>
                  navigateTo(ROUTES.INCIDENTES, {
                    categoriaId: state.categoriaId || undefined,
                    prioridadId: state.prioridadId || undefined,
                    desde: state.desde || undefined,
                    hasta: state.hasta || undefined,
                  }),
              },
              'Ver registros en Incidentes →',
            ),
          ]),
          createDataTable({
            caption: 'Desglose analítico verificable por categoría',
            rows: auditRows,
            columns: [
              { key: 'categoria', label: 'Categoría Tecnológica' },
              {
                key: 'total',
                label: 'Frecuencia',
                render: (r) => el('strong', { style: { fontFamily: 'var(--font-mono)' }, textContent: String(r.total) }),
              },
              {
                key: 'porcentaje',
                label: '% del Periodo',
                render: (r) => `${r.porcentaje.toFixed(1)}%`,
              },
              {
                key: 'incidentesResueltos',
                label: 'Resueltos',
                render: (r) => String(r.incidentesResueltos),
              },
              {
                key: 'horasPromedio',
                label: 'Tiempo Medio Resolución',
                align: 'right',
                render: (r) => (r.incidentesResueltos > 0 ? `${r.horasPromedio.toFixed(1)} h` : '—'),
              },
            ],
          }),
        ]),
      );
    } catch (err) {
      clearContainer(chartsHost);
      const actions = [
        el('button', { type: 'button', className: 'btn btn--secondary btn--sm', onClick: loadDashboard }, '↻ Reintentar'),
        el('button', { type: 'button', className: 'btn btn--ghost btn--sm', onClick: openApiConfigModal }, 'Configurar Dirección API'),
      ];
      if (err.code === 'NETWORK_ERROR') {
        actions.push(
          el(
            'button',
            { type: 'button', className: 'btn btn--primary btn--sm', onClick: enableDemoAndReload },
            'Activar Simulación Local (Semilla)',
          ),
        );
      }
      alertHost.appendChild(
        createAlert({
          type: 'error',
          title: 'No se pudieron cargar los indicadores analíticos',
          message: err.message,
          details: err.errors || [],
          actions,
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
        el('h2', { className: 'section-header__title' }, 'Filtros Analíticos en Tiempo Real (RF07)'),
        el(
          'p',
          { className: 'section-header__desc' },
          'Filtra por rango de fechas, categoría y prioridad. Ninguna cifra es estimada ni inventada por modelos de IA.',
        ),
      ]),
      sourceBadge,
    ]),
    el('div', { className: 'chip-group', style: { marginBottom: '0.9rem' } }, presetBtns),
    el('div', { className: 'filters-bar' }, [
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Fecha inicial (Desde)'), inputDesde]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Fecha final (Hasta)'), inputHasta]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Categoría'), selectCategoria]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Prioridad'), selectPrioridad]),
      el('div', { className: 'field-group' }, [
        el('button', { type: 'button', className: 'btn btn--ghost', onClick: resetAllFilters }, 'Restablecer filtros'),
      ]),
    ]),
  ]);

  container.appendChild(filterSection);
  container.appendChild(alertHost);
  container.appendChild(kpiSection);
  container.appendChild(chartsHost);
  container.appendChild(sqlAuditHost);

  await loadDashboard();
}
