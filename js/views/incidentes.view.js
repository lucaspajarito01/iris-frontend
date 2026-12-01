/**
 * IRIS · Gestión de Incidentes Tecnológicos (Interfaz Ejecutiva Orientada al Cliente)
 */

import { ROUTES } from '../config.js';
import { irisApi, ApiError } from '../api.js';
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
  formatHours,
  computeResolutionHours,
  openModal,
  closeModal,
  setBusy,
  applyFormErrors,
  showToast,
  animateCounter,
} from '../ui.js';

export async function renderIncidentesView(
  container,
  {
    catalogos,
    currentUser = null,
    query = {},
    navigateTo,
    refreshSidebarCounts,
  },
) {
  const filters = {
    categoriaId: query.categoriaId || '',
    prioridadId: query.prioridadId || '',
    estadoId: query.estadoId || '',
    desde: query.desde || '',
    hasta: query.hasta || '',
    busqueda: query.q || '',
  };

  let rawIncidentes = [];

  /* ---- 4 Tarjetas KPI Ejecutivas del Módulo ---- */
  const kpiTotalVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiOpenVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiProgVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiResVal = el('div', { className: 'kpi-card__value' }, '0');

  const kpiRow = el('section', { className: 'kpi-grid', 'aria-label': 'Resumen de solicitudes de soporte' }, [
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--blue' }, [createIcon('layers', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Solicitudes Listadas'),
        ]),
      ]),
      kpiTotalVal,
      el('div', { className: 'kpi-card__meta' }, ['Total en la vista actual']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon' }, [createIcon('alert', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Nuevos / Abiertos'),
        ]),
      ]),
      kpiOpenVal,
      el('div', { className: 'kpi-card__meta' }, ['Pendientes de atención inicial']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--amber' }, [createIcon('clock', 18)]),
          el('span', { className: 'kpi-card__label' }, 'En Progreso'),
        ]),
      ]),
      kpiProgVal,
      el('div', { className: 'kpi-card__meta' }, ['Diagnóstico técnico en curso']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--teal' }, [createIcon('check', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Solucionados'),
        ]),
      ]),
      kpiResVal,
      el('div', { className: 'kpi-card__meta' }, ['Casos resueltos o cerrados']),
    ]),
  ]);

  /* ---- Controles de Filtro ---- */
  const selectCategoria = el('select', { className: 'field-control', name: 'categoriaId' }, [
    el('option', { value: '' }, 'Todas las áreas'),
    ...(catalogos?.categorias || []).map((c) =>
      el('option', { value: String(c.id), selected: String(filters.categoriaId) === String(c.id) }, c.nombre),
    ),
  ]);

  const selectPrioridad = el('select', { className: 'field-control', name: 'prioridadId' }, [
    el('option', { value: '' }, 'Todas las prioridades'),
    ...(catalogos?.prioridades || []).map((p) =>
      el('option', { value: String(p.id), selected: String(filters.prioridadId) === String(p.id) }, p.nombre),
    ),
  ]);

  const selectEstado = el('select', { className: 'field-control', name: 'estadoId' }, [
    el('option', { value: '' }, 'Todos los estados'),
    ...(catalogos?.estados || []).map((e) =>
      el('option', { value: String(e.id), selected: String(filters.estadoId) === String(e.id) }, e.nombre),
    ),
  ]);

  const inputDesde = el('input', {
    type: 'date',
    className: 'field-control',
    name: 'desde',
    value: filters.desde,
  });

  const inputHasta = el('input', {
    type: 'date',
    className: 'field-control',
    name: 'hasta',
    value: filters.hasta,
  });

  const inputBusqueda = el('input', {
    type: 'search',
    className: 'field-control',
    placeholder: 'Buscar por código, asunto o responsable...',
    value: filters.busqueda,
  });

  const alertHost = el('div', {});
  const tableHost = el('div', {});

  function updateKpis(list) {
    const open = list.filter((i) => i.estado?.nombre === 'Abierto').length;
    const prog = list.filter((i) => i.estado?.nombre === 'En progreso').length;
    const res = list.filter((i) => i.estado?.nombre === 'Resuelto' || i.estado?.nombre === 'Cerrado').length;
    animateCounter(kpiTotalVal, list.length);
    animateCounter(kpiOpenVal, open);
    animateCounter(kpiProgVal, prog);
    animateCounter(kpiResVal, res);
  }

  const PRIO_RANK = { crítica: 4, critica: 4, alta: 3, media: 2, baja: 1 };
  const EST_RANK = { abierto: 4, 'en progreso': 3, resuelto: 2, cerrado: 1 };

  function applyLocalSearch(items) {
    const q = filters.busqueda.trim().toLowerCase();
    const filtered = !q
      ? items
      : items.filter((inc) => {
          const text = `#${inc.id} ${inc.titulo} ${inc.descripcion} ${inc.responsable?.nombre || ''} ${inc.categoria?.nombre || ''}`.toLowerCase();
          return text.includes(q);
        });

    // Ordenar de acuerdo al estado y criticidad: activos y más críticos primero
    return [...filtered].sort((a, b) => {
      const estA = EST_RANK[String(a.estado?.nombre || '').toLowerCase()] || 0;
      const estB = EST_RANK[String(b.estado?.nombre || '').toLowerCase()] || 0;
      const activeA = estA >= 3 ? 1 : 0;
      const activeB = estB >= 3 ? 1 : 0;
      if (activeB !== activeA) return activeB - activeA;
      if (estB !== estA) return estB - estA;

      const prioA = PRIO_RANK[String(a.prioridad?.nombre || '').toLowerCase()] || 0;
      const prioB = PRIO_RANK[String(b.prioridad?.nombre || '').toLowerCase()] || 0;
      if (prioB !== prioA) return prioB - prioA;

      return String(b.fechaCreacion).localeCompare(String(a.fechaCreacion));
    });
  }

  async function openDetailModal(incidenteResumen) {
    let inc = incidenteResumen;
    try {
      inc = await irisApi.obtenerIncidente(incidenteResumen.id);
    } catch {
      // Conservar datos de la fila actual si no hay cambios adicionales
    }

    const resHours = computeResolutionHours(inc.fechaCreacion, inc.fechaResolucion);
    const stateSelect = el(
      'select',
      { className: 'field-control', 'aria-label': 'Seleccionar nuevo estado' },
      (catalogos?.estados || []).map((est) =>
        el('option', { value: String(est.id), selected: est.id === inc.estado?.id }, est.nombre),
      ),
    );

    const saveStateBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn--secondary',
        onClick: async () => {
          const nextEstadoId = Number(stateSelect.value);
          if (nextEstadoId === inc.estado?.id) {
            showToast('El caso ya tiene asignado ese estado.', 'info');
            return;
          }
          setBusy(saveStateBtn, true, 'Guardando...');
          try {
            const updated = await irisApi.cambiarEstadoIncidente(inc.id, nextEstadoId);
            showToast(`Caso #${inc.id} actualizado a «${updated.estado.nombre}».`, 'success');
            closeModal();
            await refreshSidebarCounts?.();
            await loadIncidentes();
          } catch (err) {
            showToast(err.message || 'No fue posible actualizar el estado.', 'error');
          } finally {
            setBusy(saveStateBtn, false);
          }
        },
      },
      'Guardar estado',
    );

    const body = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.95rem' } }, [
      el('div', { style: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' } }, [
        createStatusBadge(inc.estado?.nombre),
        createPriorityBadge(inc.prioridad?.nombre),
        el('span', { className: 'hud-badge' }, inc.categoria?.nombre || 'General'),
      ]),
      el('div', { className: 'detail-block' }, [
        el('h4', {}, 'Descripción detallada del caso'),
        el('p', { className: 'text-justify', textContent: inc.descripcion }),
      ]),
      el('div', { className: 'detail-grid' }, [
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Especialista asignado'),
          el('span', { className: 'detail-item__val', textContent: inc.responsable?.nombre || '—' }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Fecha de registro'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(inc.fechaCreacion) }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Fecha de solución'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(inc.fechaResolucion) }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Tiempo empleado'),
          el('span', { className: 'detail-item__val', textContent: resHours !== null ? formatHours(resHours) : 'En seguimiento' }),
        ]),
      ]),
      el('div', { className: 'detail-block' }, [
        el('h4', {}, 'Seguimiento de estado'),
        el('div', { style: { display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.45rem' } }, [
          el('div', { style: { flex: '1', minWidth: '180px' } }, [stateSelect]),
          saveStateBtn,
        ]),
        el(
          'p',
          { className: 'field-hint text-justify', style: { marginTop: '0.5rem' } },
          'Al marcar el incidente como «Resuelto», el sistema registra automáticamente la fecha y hora de finalización para actualizar los indicadores de desempeño.',
        ),
      ]),
    ]);

    const footer = el('div', { style: { display: 'flex', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '0.5rem' } }, [
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn--primary',
          onClick: () => {
            closeModal();
            navigateTo(ROUTES.ASISTENTE, { incidenteId: inc.id });
          },
        },
        '✦ Consultar Asistente Inteligente',
      ),
      el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cerrar'),
    ]);

    openModal({
      title: `Caso #${inc.id} · ${inc.titulo}`,
      subtitle: 'Ficha completa de seguimiento y resolución',
      content: body,
      footer,
      size: 'lg',
    });
  }

  function openCreateModal() {
    const formAlert = el('div', {});
    const charCounter = el('span', { className: 'field-hint' }, '0 / 2000 caracteres');

    const descTextarea = el('textarea', {
      className: 'field-control',
      name: 'descripcion',
      id: 'inc-descripcion',
      maxLength: 2000,
      placeholder: 'Describe con claridad qué ocurre, qué equipo o servicio presenta la falla y a qué área afecta...',
      required: true,
      onInput: () => {
        charCounter.textContent = `${descTextarea.value.length} / 2000 caracteres`;
      },
    });

    const submitBtn = el('button', { type: 'submit', className: 'btn btn--primary' }, 'Registrar caso');

    const form = el(
      'form',
      {
        noValidate: true,
        onSubmit: async (ev) => {
          ev.preventDefault();
          clearContainer(formAlert);
          const fd = new FormData(form);
          const payload = {
            titulo: String(fd.get('titulo') || '').trim(),
            descripcion: String(fd.get('descripcion') || '').trim(),
            categoriaId: Number(fd.get('categoriaId')),
            prioridadId: Number(fd.get('prioridadId')),
            usuarioId: currentUser?.id || undefined,
          };

          const clientErrors = [];
          if (!payload.titulo) clientErrors.push({ campo: 'titulo', mensaje: 'Ingresa un asunto descriptivo.' });
          if (!payload.descripcion) clientErrors.push({ campo: 'descripcion', mensaje: 'Detalla la situación presentada.' });
          if (!payload.categoriaId) clientErrors.push({ campo: 'categoriaId', mensaje: 'Selecciona un área tecnológica.' });
          if (!payload.prioridadId) clientErrors.push({ campo: 'prioridadId', mensaje: 'Indica el nivel de prioridad.' });

          if (clientErrors.length > 0) {
            applyFormErrors(form, clientErrors);
            formAlert.appendChild(
              createAlert({
                type: 'error',
                title: 'Completa la información requerida',
                details: clientErrors,
              }),
            );
            return;
          }

          setBusy(submitBtn, true, 'Registrando...');
          try {
            const creado = await irisApi.crearIncidente(payload);
            closeModal();
            showToast(`Caso #${creado.id} registrado exitosamente.`, 'success');
            await refreshSidebarCounts?.();
            await loadIncidentes();
          } catch (err) {
            if (err instanceof ApiError && err.errors.length > 0) {
              applyFormErrors(form, err.errors);
            }
            formAlert.appendChild(
              createAlert({
                type: 'error',
                title: 'No se pudo registrar la solicitud',
                message: err.message,
                details: err.errors || [],
              }),
            );
          } finally {
            setBusy(submitBtn, false);
          }
        },
      },
      [
        formAlert,
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'inc-titulo' }, 'Asunto del incidente *'),
          el('input', {
            type: 'text',
            id: 'inc-titulo',
            name: 'titulo',
            className: 'field-control',
            maxLength: 150,
            placeholder: 'Ej. Intermitencia de red inalámbrica en el área administrativa',
            required: true,
          }),
          el('span', { className: 'field-error', dataset: { errorFor: 'titulo' } }),
        ]),
        el('div', { className: 'form-grid-2' }, [
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'inc-categoria' }, 'Área tecnológica *'),
            el(
              'select',
              { id: 'inc-categoria', name: 'categoriaId', className: 'field-control', required: true },
              [
                el('option', { value: '' }, 'Seleccionar área...'),
                ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
              ],
            ),
            el('span', { className: 'field-error', dataset: { errorFor: 'categoriaId' } }),
          ]),
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'inc-prioridad' }, 'Prioridad de atención *'),
            el(
              'select',
              { id: 'inc-prioridad', name: 'prioridadId', className: 'field-control', required: true },
              [
                el('option', { value: '' }, 'Seleccionar prioridad...'),
                ...(catalogos?.prioridades || []).map((p) => el('option', { value: String(p.id) }, p.nombre)),
              ],
            ),
            el('span', { className: 'field-error', dataset: { errorFor: 'prioridadId' } }),
          ]),
        ]),
        el('div', { className: 'field-group' }, [
          el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
            el('label', { className: 'field-label', for: 'inc-descripcion' }, 'Descripción del problema *'),
            charCounter,
          ]),
          descTextarea,
          el('span', { className: 'field-error', dataset: { errorFor: 'descripcion' } }),
        ]),
        el(
          'p',
          { className: 'field-hint text-justify', style: { margin: '0.2rem 0 0' } },
          'Toda nueva solicitud ingresa inicialmente en estado «Abierto» con registro automático de fecha y hora de recepción.',
        ),
        el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '0.55rem', marginTop: '0.9rem' } }, [
          el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cancelar'),
          submitBtn,
        ]),
      ],
    );

    openModal({
      title: 'Nuevo Incidente de Soporte',
      subtitle: 'Registra los detalles del caso para su atención y seguimiento',
      content: form,
      size: 'md',
    });
  }

  function renderTable() {
    clearContainer(tableHost);
    const visibleRows = applyLocalSearch(rawIncidentes);
    updateKpis(visibleRows);

    tableHost.appendChild(
      createDataTable({
        caption: 'Listado de incidentes tecnológicos',
        rows: visibleRows,
        emptyTitle: 'No se encontraron casos con los filtros seleccionados',
        emptyMessage: 'Prueba ampliando el rango de fechas, limpiando los filtros activos o registrando una nueva solicitud.',
        emptyAction: el(
          'button',
          { type: 'button', className: 'btn btn--primary btn--sm', onClick: openCreateModal },
          '+ Nuevo Incidente',
        ),
        onRowClick: (row) => openDetailModal(row),
        columns: [
          {
            key: 'id',
            label: 'Código',
            render: (row) => el('span', { className: 'cell-id' }, `#${row.id}`),
          },
          {
            key: 'titulo',
            label: 'Solicitud y Resumen',
            render: (row) =>
              el('div', {}, [
                el('span', { className: 'cell-title', textContent: row.titulo }),
                el('span', {
                  className: 'cell-sub',
                  textContent:
                    row.descripcion.length > 95 ? `${row.descripcion.slice(0, 95)}…` : row.descripcion,
                }),
              ]),
          },
          {
            key: 'categoria',
            label: 'Área',
            render: (row) => el('span', { className: 'hud-badge' }, row.categoria?.nombre || '—'),
          },
          {
            key: 'prioridad',
            label: 'Prioridad',
            render: (row) => createPriorityBadge(row.prioridad?.nombre),
          },
          {
            key: 'estado',
            label: 'Estado',
            render: (row) => {
              const sel = el(
                'select',
                {
                  className: 'inline-select',
                  'aria-label': `Actualizar estado del caso #${row.id}`,
                  onChange: async () => {
                    const nuevoEstadoId = Number(sel.value);
                    sel.disabled = true;
                    try {
                      const updated = await irisApi.cambiarEstadoIncidente(row.id, nuevoEstadoId);
                      const idx = rawIncidentes.findIndex((x) => x.id === row.id);
                      if (idx >= 0) rawIncidentes[idx] = updated;
                      showToast(`Caso #${row.id} actualizado a «${updated.estado.nombre}».`, 'success');
                      await refreshSidebarCounts?.();
                      renderTable();
                    } catch (err) {
                      sel.value = String(row.estado?.id || '');
                      showToast(err.message || 'No se pudo actualizar el estado.', 'error');
                    } finally {
                      sel.disabled = false;
                    }
                  },
                },
                (catalogos?.estados || []).map((est) =>
                  el('option', { value: String(est.id), selected: est.id === row.estado?.id }, est.nombre),
                ),
              );
              return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.3rem' } }, [
                createStatusBadge(row.estado?.nombre),
                sel,
              ]);
            },
          },
          {
            key: 'responsable',
            label: 'Responsable',
            render: (row) =>
              el('div', {}, [
                el('span', { className: 'cell-title', style: { fontSize: '0.83rem' }, textContent: row.responsable?.nombre || '—' }),
                el('span', { className: 'field-hint', textContent: formatDateTime(row.fechaCreacion) }),
              ]),
          },
          {
            key: 'acciones',
            label: 'Acciones',
            align: 'right',
            render: (row) =>
              el('div', { className: 'row-actions' }, [
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn--ghost btn--sm',
                    onClick: () => openDetailModal(row),
                  },
                  'Ver ficha',
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    title: 'Recibir sugerencias de solución para este caso',
                    onClick: () => navigateTo(ROUTES.ASISTENTE, { incidenteId: row.id }),
                  },
                  '✦ Asistir',
                ),
              ]),
          },
        ],
      }),
    );
  }

  async function loadIncidentes() {
    clearContainer(alertHost);
    clearContainer(tableHost);
    tableHost.appendChild(createSkeletonBlock({ rows: 6, label: 'Consultando solicitudes...' }));

    try {
      rawIncidentes = await irisApi.listarIncidentes({
        categoriaId: filters.categoriaId || undefined,
        prioridadId: filters.prioridadId || undefined,
        estadoId: filters.estadoId || undefined,
        desde: filters.desde || undefined,
        hasta: filters.hasta || undefined,
      });
      renderTable();
    } catch (err) {
      clearContainer(tableHost);
      alertHost.appendChild(
        createAlert({
          type: 'error',
          title: 'Revisa los criterios de filtrado',
          message: err.message,
          details: err.errors || [],
          actions: [
            el('button', { type: 'button', className: 'btn btn--secondary btn--sm', onClick: loadIncidentes }, 'Reintentar'),
          ],
        }),
      );
    }
  }

  for (const [ctrl, key] of [
    [selectCategoria, 'categoriaId'],
    [selectPrioridad, 'prioridadId'],
    [selectEstado, 'estadoId'],
    [inputDesde, 'desde'],
    [inputHasta, 'hasta'],
  ]) {
    ctrl.addEventListener('change', () => {
      filters[key] = ctrl.value;
      loadIncidentes();
    });
  }

  inputBusqueda.addEventListener('input', () => {
    filters.busqueda = inputBusqueda.value;
    renderTable();
  });

  const clearBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--ghost',
      onClick: () => {
        filters.categoriaId = '';
        filters.prioridadId = '';
        filters.estadoId = '';
        filters.desde = '';
        filters.hasta = '';
        filters.busqueda = '';
        selectCategoria.value = '';
        selectPrioridad.value = '';
        selectEstado.value = '';
        inputDesde.value = '';
        inputHasta.value = '';
        inputBusqueda.value = '';
        loadIncidentes();
      },
    },
    'Limpiar filtros',
  );

  const filterPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Bandeja Central de Solicitudes'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Administra los casos reportados por los usuarios de la organización, actualiza su estado de avance en tiempo real y solicita orientación inteligente con un clic.',
        ),
      ]),
      el(
        'button',
        { type: 'button', className: 'btn btn--primary', onClick: openCreateModal },
        '+ Registrar Incidente',
      ),
    ]),
    el('div', { className: 'filters-bar' }, [
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Área'), selectCategoria]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Prioridad'), selectPrioridad]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Estado'), selectEstado]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Desde'), inputDesde]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Hasta'), inputHasta]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Búsqueda'), inputBusqueda]),
      el('div', { className: 'field-group' }, [clearBtn]),
    ]),
  ]);

  const listPanel = el('section', { className: 'hud-panel' }, [alertHost, tableHost]);

  container.appendChild(kpiRow);
  container.appendChild(filterPanel);
  container.appendChild(listPanel);

  await loadIncidentes();

  if (query.accion === 'nuevo') {
    openCreateModal();
  }
}
