/**
 * IRIS · Espacio del Técnico y Experto
 * - Visualiza únicamente las solicitudes asignadas a su cuenta (ordenadas con las más críticas primero).
 * - Muestra sus propias gráficas de desempeño y tarjetas KPI calculadas sobre sus casos.
 * - Puede agregar nuevas guías como sugerencias para revisión del administrador (sin aprobar sugerencias ajenas).
 */

import { ROUTES } from '../config.js';
import { irisApi, ApiError } from '../api.js';
import { computeAnalyticsFromIncidentes } from '../analytics-engine.js';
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
  createStatusBadge,
  createPriorityBadge,
  createIcon,
  formatDateTime,
  applyFormErrors,
  setBusy,
  showToast,
  animateCounter,
} from '../ui.js';

const PRIO_ORDER = { crítica: 4, critica: 4, alta: 3, media: 2, baja: 1 };
const ESTADO_ORDER = { abierto: 4, 'en progreso': 3, resuelto: 2, cerrado: 1 };

function sortCriticalFirst(items) {
  return [...items].sort((a, b) => {
    const estA = ESTADO_ORDER[String(a.estado?.nombre || '').toLowerCase()] || 0;
    const estB = ESTADO_ORDER[String(b.estado?.nombre || '').toLowerCase()] || 0;
    const activeA = estA >= 3 ? 1 : 0;
    const activeB = estB >= 3 ? 1 : 0;
    if (activeB !== activeA) return activeB - activeA;

    const prioA = PRIO_ORDER[String(a.prioridad?.nombre || '').toLowerCase()] || 0;
    const prioB = PRIO_ORDER[String(b.prioridad?.nombre || '').toLowerCase()] || 0;
    if (prioB !== prioA) return prioB - prioA;

    return String(b.fechaCreacion).localeCompare(String(a.fechaCreacion));
  });
}

export async function renderTecnicoView(
  container,
  {
    catalogos,
    currentUser,
    navigateTo,
    refreshSidebarCounts,
    mode = 'desempeno', // 'desempeno' | 'casos' | 'guias'
  },
) {
  let misCasos = [];
  let granularidad = 'semanal';

  const kpiTotal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiRate = el('div', { className: 'kpi-card__value' }, '0.0%');
  const kpiAvg = el('div', { className: 'kpi-card__value' }, '—');
  const kpiCrit = el('div', { className: 'kpi-card__value' }, '0');

  const kpiSection = el('section', { className: 'kpi-grid', 'aria-label': 'Mis indicadores de desempeño' }, [
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--blue' }, [createIcon('layers', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Mis Casos Asignados'),
        ]),
      ]),
      kpiTotal,
      el('div', { className: 'kpi-card__meta' }, ['Total asignado a tu cuenta']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--teal' }, [createIcon('check', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Mi Tasa de Resolución'),
        ]),
      ]),
      kpiRate,
      el('div', { className: 'kpi-card__meta' }, ['Porcentaje resuelto o cerrado']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--amber' }, [createIcon('clock', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Mi Tiempo Promedio'),
        ]),
      ]),
      kpiAvg,
      el('div', { className: 'kpi-card__meta' }, ['Duración media de solución']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon' }, [createIcon('alert', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Críticos / Altos Activos'),
        ]),
      ]),
      kpiCrit,
      el('div', { className: 'kpi-card__meta' }, ['Casos prioritarios pendientes']),
    ]),
  ]);

  const chartsHost = el('div', {});
  const casesHost = el('div', {});

  function renderMetrics() {
    const analytics = computeAnalyticsFromIncidentes(misCasos, catalogos, { granularidad });
    animateCounter(kpiTotal, analytics.resumen.totalIncidentes);
    animateCounter(kpiRate, analytics.resumen.tasaResolucionPct, { decimals: 1, suffix: '%' });
    if (analytics.resumen.tiempoPromedioHoras !== null) {
      animateCounter(kpiAvg, analytics.resumen.tiempoPromedioHoras, { decimals: 1, suffix: ' h' });
    } else {
      kpiAvg.textContent = '—';
    }
    const critActivos = misCasos.filter((i) => {
      const est = String(i.estado?.nombre || '').toLowerCase();
      const pr = PRIO_ORDER[String(i.prioridad?.nombre || '').toLowerCase()] || 0;
      return (est === 'abierto' || est === 'en progreso') && pr >= 3;
    }).length;
    animateCounter(kpiCrit, critActivos);

    clearContainer(chartsHost);
    if (mode === 'desempeno') {
      chartsHost.appendChild(
        el('section', { className: 'dashboard-bento', 'aria-label': 'Gráficas de mi desempeño' }, [
          createTrendLineChart(analytics.tendencia, {
            granularidad,
            onGranularityChange: (g) => {
              granularidad = g;
              renderMetrics();
            },
          }),
          createCategoryBarChart(analytics.porCategoria),
        ]),
      );
      chartsHost.appendChild(
        el('section', { className: 'charts-grid', style: { marginTop: '1.15rem' } }, [
          createPriorityDistributionChart(analytics.porPrioridad),
          createResolutionTimeChart(analytics.tiempoPromedioPorCategoria, analytics.resumen.tiempoPromedioHoras),
        ]),
      );
    }
  }

  function renderCasesTable() {
    clearContainer(casesHost);
    const ordenados = sortCriticalFirst(misCasos);
    casesHost.appendChild(
      createDataTable({
        caption: 'Solicitudes asignadas a mi cuenta',
        rows: ordenados,
        emptyTitle: 'No tienes solicitudes asignadas actualmente',
        emptyMessage: 'Cuando el administrador te asigne casos tecnológicos aparecerán aquí ordenados por criticidad.',
        columns: [
          { key: 'id', label: 'Código', render: (r) => el('span', { className: 'cell-id' }, `#${r.id}`) },
          {
            key: 'titulo',
            label: 'Solicitud',
            render: (r) =>
              el('div', {}, [
                el('span', { className: 'cell-title', textContent: r.titulo }),
                el('span', { className: 'cell-sub', textContent: r.descripcion.length > 90 ? `${r.descripcion.slice(0, 90)}…` : r.descripcion }),
              ]),
          },
          { key: 'categoria', label: 'Área', render: (r) => el('span', { className: 'hud-badge' }, r.categoria?.nombre || '—') },
          { key: 'prioridad', label: 'Prioridad', render: (r) => createPriorityBadge(r.prioridad?.nombre) },
          {
            key: 'estado',
            label: 'Estado',
            render: (r) => {
              const sel = el(
                'select',
                {
                  className: 'inline-select',
                  'aria-label': `Actualizar estado del caso #${r.id}`,
                  onChange: async () => {
                    const nextId = Number(sel.value);
                    sel.disabled = true;
                    try {
                      const updated = await irisApi.cambiarEstadoIncidente(r.id, nextId);
                      const idx = misCasos.findIndex((x) => x.id === r.id);
                      if (idx >= 0) misCasos[idx] = updated;
                      showToast(`Caso #${r.id} actualizado a «${updated.estado.nombre}».`, 'success');
                      await refreshSidebarCounts?.();
                      renderMetrics();
                      renderCasesTable();
                    } catch (err) {
                      sel.value = String(r.estado?.id || '');
                      showToast(err.message || 'No se pudo actualizar el estado.', 'error');
                    } finally {
                      sel.disabled = false;
                    }
                  },
                },
                (catalogos?.estados || []).map((est) =>
                  el('option', { value: String(est.id), selected: est.id === r.estado?.id }, est.nombre),
                ),
              );
              return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.3rem' } }, [
                createStatusBadge(r.estado?.nombre),
                sel,
              ]);
            },
          },
          { key: 'fechaCreacion', label: 'Fecha', render: (r) => el('span', { className: 'field-hint', textContent: formatDateTime(r.fechaCreacion) }) },
          {
            key: 'acciones',
            label: 'Asistencia',
            align: 'right',
            render: (r) =>
              el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn--secondary btn--sm',
                  onClick: () => navigateTo(ROUTES.ASISTENTE, { incidenteId: r.id }),
                },
                '✦ Asistente IA',
              ),
          },
        ],
      }),
    );
  }

  /* ---- Formulario de Nueva Guía (enviada como sugerencia al Admin) ---- */
  function buildAddGuidePanel() {
    const alertHost = el('div', {});
    const gTitulo = el('input', { type: 'text', name: 'titulo', className: 'field-control', maxLength: 150, placeholder: 'Título de la guía técnica', required: true });
    const gCat = el(
      'select',
      { name: 'categoriaId', className: 'field-control', required: true },
      [
        el('option', { value: '' }, 'Seleccionar área...'),
        ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
      ],
    );
    const gProblema = el('textarea', { name: 'problema', className: 'field-control', style: { minHeight: '72px' }, placeholder: 'Descripción del problema...', required: true });
    const gSintomas = el('textarea', { name: 'sintomas', className: 'field-control', style: { minHeight: '72px' }, placeholder: 'Síntomas observados...', required: true });
    const gCausa = el('textarea', { name: 'causa', className: 'field-control', style: { minHeight: '72px' }, placeholder: 'Causa raíz identificada...', required: true });
    const gSolucion = el('textarea', { name: 'solucion', className: 'field-control', style: { minHeight: '84px' }, placeholder: 'Procedimiento de solución paso a paso...', required: true });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn--primary' }, 'Enviar guía para revisión');

    const form = el(
      'form',
      {
        noValidate: true,
        style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
        onSubmit: async (ev) => {
          ev.preventDefault();
          clearContainer(alertHost);
          const payload = {
            titulo: gTitulo.value.trim(),
            categoriaId: Number(gCat.value),
            problema: gProblema.value.trim(),
            sintomas: gSintomas.value.trim(),
            causa: gCausa.value.trim(),
            solucion: gSolucion.value.trim(),
          };
          const errs = [];
          if (!payload.titulo) errs.push({ campo: 'titulo', mensaje: 'El título es obligatorio.' });
          if (!payload.categoriaId) errs.push({ campo: 'categoriaId', mensaje: 'Selecciona un área.' });
          if (!payload.problema) errs.push({ campo: 'problema', mensaje: 'Describe el problema.' });
          if (!payload.sintomas) errs.push({ campo: 'sintomas', mensaje: 'Describe los síntomas.' });
          if (!payload.causa) errs.push({ campo: 'causa', mensaje: 'Describe la causa.' });
          if (!payload.solucion) errs.push({ campo: 'solucion', mensaje: 'Detalla la solución.' });
          if (errs.length > 0) {
            applyFormErrors(form, errs);
            return;
          }

          setBusy(submitBtn, true, 'Enviando...');
          try {
            await irisApi.crearArticulo(payload);
            gTitulo.value = '';
            gCat.value = '';
            gProblema.value = '';
            gSintomas.value = '';
            gCausa.value = '';
            gSolucion.value = '';
            showToast('Guía enviada al panel del administrador para su verificación.', 'success');
          } catch (err) {
            if (err instanceof ApiError && err.errors.length > 0) applyFormErrors(form, err.errors);
            alertHost.appendChild(createAlert({ type: 'error', title: 'No se pudo enviar la guía', message: err.message }));
          } finally {
            setBusy(submitBtn, false);
          }
        },
      },
      [
        alertHost,
        el('div', { className: 'form-grid-2' }, [
          el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Título *'), gTitulo, el('span', { className: 'field-error', dataset: { errorFor: 'titulo' } })]),
          el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Área tecnológica *'), gCat, el('span', { className: 'field-error', dataset: { errorFor: 'categoriaId' } })]),
        ]),
        el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Descripción del problema *'), gProblema, el('span', { className: 'field-error', dataset: { errorFor: 'problema' } })]),
        el('div', { className: 'form-grid-2' }, [
          el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Síntomas frecuentes *'), gSintomas, el('span', { className: 'field-error', dataset: { errorFor: 'sintomas' } })]),
          el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Causa identificada *'), gCausa, el('span', { className: 'field-error', dataset: { errorFor: 'causa' } })]),
        ]),
        el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Solución aplicada *'), gSolucion, el('span', { className: 'field-error', dataset: { errorFor: 'solucion' } })]),
        el('div', { style: { display: 'flex', justifyContent: 'flex-end' } }, [submitBtn]),
      ],
    );

    return el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Aportar Nueva Guía de Conocimiento'),
          el(
            'p',
            { className: 'section-header__desc text-justify' },
            'Documenta soluciones comprobadas en campo. Las propuestas quedan pendientes de aprobación por el administrador antes de publicarse en el catálogo oficial.',
          ),
        ]),
      ]),
      form,
    ]);
  }

  container.appendChild(kpiSection);
  if (mode === 'desempeno') {
    container.appendChild(chartsHost);
  }
  if (mode === 'guias') {
    container.appendChild(buildAddGuidePanel());
  } else {
    container.appendChild(
      el('section', { className: 'hud-panel' }, [
        el('div', { className: 'section-header' }, [
          el('div', {}, [
            el('h2', { className: 'section-header__title' }, 'Mis Solicitudes Asignadas (Prioridad Crítica Primero)'),
            el(
              'p',
              { className: 'section-header__desc text-justify' },
              'Visualiza únicamente los incidentes bajo tu responsabilidad directa, priorizados desde los casos críticos pendientes hasta los ya resueltos.',
            ),
          ]),
        ]),
        casesHost,
      ]),
    );
  }

  clearContainer(casesHost);
  casesHost.appendChild(createSkeletonBlock({ rows: 4, label: 'Cargando tus casos asignados...' }));
  try {
    const todos = await irisApi.listarIncidentes();
    misCasos = Array.isArray(todos)
      ? todos.filter((i) => !i.responsable?.id || i.responsable.id === currentUser?.id)
      : [];
    renderMetrics();
    if (mode !== 'guias') renderCasesTable();
  } catch (err) {
    clearContainer(casesHost);
    casesHost.appendChild(createAlert({ type: 'error', title: 'No se pudieron cargar tus casos', message: err.message }));
  }
}
