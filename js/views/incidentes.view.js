/**
 * IRIS · Vista de Gestión de Incidentes conectada a Express API (INC-20 · RF01 · HU01 · HU02)
 */

import { ROUTES, isDemoModeEnabled } from '../config.js';
import { irisApi, ApiError } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  createDataTable,
  createSkeletonBlock,
  createStatusBadge,
  createPriorityBadge,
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
    query = {},
    navigateTo,
    refreshSidebarCounts,
    openApiConfigModal,
    enableDemoAndReload,
    disableDemoAndReload,
  },
) {
  const filters = {
    categoriaId: query.categoriaId || '',
    prioridadId: query.prioridadId || '',
    estadoId: query.estadoId || '',
    desde: query.desde || '',
    hasta: query.hasta || '',
    busqueda: '',
  };

  let rawIncidentes = [];

  /* ---- Indicadores rápidos del módulo ---- */
  const kpiTotalVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiOpenVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiProgVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiResVal = el('div', { className: 'kpi-card__value' }, '0');

  const kpiRow = el('section', { className: 'kpi-grid', 'aria-label': 'Resumen de incidentes listados' }, [
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Incidentes Filtrados'),
      kpiTotalVal,
      el('div', { className: 'kpi-card__meta' }, ['Registros activos en consulta']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Estado Abierto'),
      kpiOpenVal,
      el('div', { className: 'kpi-card__meta' }, ['Pendientes de asignación/avance']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'En Progreso'),
      kpiProgVal,
      el('div', { className: 'kpi-card__meta' }, ['Atención técnica en curso']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Resueltos / Cerrados'),
      kpiResVal,
      el('div', { className: 'kpi-card__meta' }, ['Con trazabilidad de cierre']),
    ]),
  ]);

  /* ---- Controles de Filtro Reactivos ---- */
  const selectCategoria = el('select', { className: 'field-control', name: 'categoriaId' }, [
    el('option', { value: '' }, 'Todas las categorías'),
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
    placeholder: 'Buscar por #ID, título, área o responsable...',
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

  function applyLocalSearch(items) {
    const q = filters.busqueda.trim().toLowerCase();
    if (!q) return items;
    return items.filter((inc) => {
      const text = `#${inc.id} ${inc.titulo} ${inc.descripcion} ${inc.responsable?.nombre || ''} ${inc.categoria?.nombre || ''}`.toLowerCase();
      return text.includes(q);
    });
  }

  async function openDetailModal(incidenteResumen) {
    let inc = incidenteResumen;
    try {
      inc = await irisApi.obtenerIncidente(incidenteResumen.id);
    } catch (err) {
      showToast(err.message || 'No se pudo cargar el detalle actualizado.', 'error');
    }

    const resHours = computeResolutionHours(inc.fechaCreacion, inc.fechaResolucion);
    const stateSelect = el(
      'select',
      { className: 'field-control', 'aria-label': 'Cambiar estado del incidente' },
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
            showToast('El incidente ya se encuentra en ese estado.', 'info');
            return;
          }
          setBusy(saveStateBtn, true, 'Actualizando...');
          try {
            const updated = await irisApi.cambiarEstadoIncidente(inc.id, nextEstadoId);
            showToast(`Incidente #${inc.id} actualizado a "${updated.estado.nombre}".`, 'success');
            closeModal();
            await refreshSidebarCounts?.();
            await loadIncidentes();
          } catch (err) {
            showToast(err.message || 'Error al actualizar estado.', 'error');
          } finally {
            setBusy(saveStateBtn, false);
          }
        },
      },
      'Actualizar Estado',
    );

    const body = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.9rem' } }, [
      el('div', { style: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' } }, [
        createStatusBadge(inc.estado?.nombre),
        createPriorityBadge(inc.prioridad?.nombre),
        el('span', { className: 'hud-badge' }, inc.categoria?.nombre || 'Sin categoría'),
      ]),
      el('div', { className: 'detail-block' }, [
        el('h4', {}, 'Descripción reportada'),
        el('p', { textContent: inc.descripcion }),
      ]),
      el('div', { className: 'detail-grid' }, [
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Responsable asignado'),
          el('span', { className: 'detail-item__val', textContent: inc.responsable?.nombre || '—' }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Fecha de creación'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(inc.fechaCreacion) }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Fecha de resolución'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(inc.fechaResolucion) }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Tiempo de resolución'),
          el('span', { className: 'detail-item__val', textContent: resHours !== null ? formatHours(resHours) : 'En atención' }),
        ]),
      ]),
      el('div', { className: 'detail-block' }, [
        el('h4', {}, 'Transición de Estado (HU02)'),
        el('div', { style: { display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.45rem' } }, [
          el('div', { style: { flex: '1', minWidth: '180px' } }, [stateSelect]),
          saveStateBtn,
        ]),
        el(
          'span',
          { className: 'field-hint', style: { display: 'block', marginTop: '0.4rem' } },
          'Al pasar a "Resuelto", el backend registra fechaResolucion >= fechaCreacion para el cálculo SQL de tiempos promedio.',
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
        '✦ Solicitar Orientación RAG',
      ),
      el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cerrar'),
    ]);

    openModal({
      title: `Incidente #${inc.id} · ${inc.titulo}`,
      subtitle: 'Ficha técnica e historial operativo del reporte',
      content: body,
      footer,
      size: 'lg',
    });
  }

  function openCreateModal() {
    const usuarios = catalogos?.usuarios || [];
    const formAlert = el('div', {});
    const charCounter = el('span', { className: 'field-hint' }, '0 / 2000 caracteres');

    const descTextarea = el('textarea', {
      className: 'field-control',
      name: 'descripcion',
      id: 'inc-descripcion',
      maxLength: 2000,
      placeholder: 'Describe síntomas detallados, mensajes de error y área afectada...',
      required: true,
      onInput: () => {
        charCounter.textContent = `${descTextarea.value.length} / 2000 caracteres`;
      },
    });

    const submitBtn = el('button', { type: 'submit', className: 'btn btn--primary' }, 'Registrar Incidente');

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
            usuarioId: Number(fd.get('usuarioId')),
          };

          const clientErrors = [];
          if (!payload.titulo) clientErrors.push({ campo: 'titulo', mensaje: 'El título es obligatorio.' });
          if (!payload.descripcion) clientErrors.push({ campo: 'descripcion', mensaje: 'La descripción no puede estar vacía.' });
          if (!payload.categoriaId) clientErrors.push({ campo: 'categoriaId', mensaje: 'Selecciona una categoría.' });
          if (!payload.prioridadId) clientErrors.push({ campo: 'prioridadId', mensaje: 'Selecciona una prioridad.' });
          if (!payload.usuarioId) clientErrors.push({ campo: 'usuarioId', mensaje: 'Selecciona un usuario responsable.' });

          if (clientErrors.length > 0) {
            applyFormErrors(form, clientErrors);
            formAlert.appendChild(
              createAlert({
                type: 'error',
                title: 'Revisa los campos obligatorios',
                details: clientErrors,
              }),
            );
            return;
          }

          setBusy(submitBtn, true, 'Registrando...');
          try {
            const creado = await irisApi.crearIncidente(payload);
            closeModal();
            showToast(`Incidente #${creado.id} registrado en estado "${creado.estado?.nombre || 'Abierto'}".`, 'success');
            await refreshSidebarCounts?.();
            await loadIncidentes();
          } catch (err) {
            if (err instanceof ApiError && err.errors.length > 0) {
              applyFormErrors(form, err.errors);
            }
            formAlert.appendChild(
              createAlert({
                type: 'error',
                title: 'No se pudo crear el incidente',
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
        usuarios.length === 0
          ? createAlert({
              type: 'warning',
              title: 'Catálogo de usuarios vacío',
              message: 'Verifica la conexión con Express (/api/v1/catalogos) o activa el Modo Simulación Local para cargar usuarios semilla.',
            })
          : null,
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'inc-titulo' }, 'Título del Incidente *'),
          el('input', {
            type: 'text',
            id: 'inc-titulo',
            name: 'titulo',
            className: 'field-control',
            maxLength: 150,
            placeholder: 'Ej. VPN corporativa conecta sin acceso a sistemas internos',
            required: true,
          }),
          el('span', { className: 'field-error', dataset: { errorFor: 'titulo' } }),
        ]),
        el('div', { className: 'form-grid-2' }, [
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'inc-categoria' }, 'Categoría Tecnológica *'),
            el(
              'select',
              { id: 'inc-categoria', name: 'categoriaId', className: 'field-control', required: true },
              [
                el('option', { value: '' }, 'Seleccionar categoría...'),
                ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
              ],
            ),
            el('span', { className: 'field-error', dataset: { errorFor: 'categoriaId' } }),
          ]),
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'inc-prioridad' }, 'Nivel de Prioridad *'),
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
          el('label', { className: 'field-label', for: 'inc-usuario' }, 'Técnico / Usuario Responsable *'),
          el(
            'select',
            { id: 'inc-usuario', name: 'usuarioId', className: 'field-control', required: true },
            [
              el('option', { value: '' }, 'Seleccionar responsable activo...'),
              ...usuarios.map((u) =>
                el('option', { value: String(u.id) }, `${u.nombre}${u.rol ? ` (${u.rol.replace('_', ' ')})` : ''}`),
              ),
            ],
          ),
          el('span', { className: 'field-error', dataset: { errorFor: 'usuarioId' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
            el('label', { className: 'field-label', for: 'inc-descripcion' }, 'Descripción Técnica Detallada *'),
            charCounter,
          ]),
          descTextarea,
          el('span', { className: 'field-error', dataset: { errorFor: 'descripcion' } }),
        ]),
        el(
          'p',
          { className: 'field-hint', style: { margin: '0.25rem 0 0' } },
          'Restricción HU01: El estado inicial será "Abierto" y la marca de tiempo será asignada automáticamente por Express.',
        ),
        el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '0.55rem', marginTop: '0.85rem' } }, [
          el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cancelar'),
          submitBtn,
        ]),
      ],
    );

    openModal({
      title: 'Registrar Nuevo Incidente Tecnológico',
      subtitle: 'Centralización de solicitudes de soporte (RF01 · HU01)',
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
        caption: 'Listado de incidentes tecnológicos registrados',
        rows: visibleRows,
        emptyTitle: 'No se encontraron incidentes con estos criterios',
        emptyMessage: 'Prueba limpiando los filtros de fecha/categoría o registra un nuevo incidente de soporte.',
        emptyAction: el(
          'button',
          { type: 'button', className: 'btn btn--primary btn--sm', onClick: openCreateModal },
          '+ Registrar Incidente',
        ),
        onRowClick: (row) => openDetailModal(row),
        columns: [
          {
            key: 'id',
            label: 'ID',
            render: (row) => el('span', { className: 'cell-id' }, `#${row.id}`),
          },
          {
            key: 'titulo',
            label: 'Incidente',
            render: (row) =>
              el('div', {}, [
                el('span', { className: 'cell-title', textContent: row.titulo }),
                el('span', {
                  className: 'cell-sub',
                  textContent:
                    row.descripcion.length > 88 ? `${row.descripcion.slice(0, 88)}…` : row.descripcion,
                }),
              ]),
          },
          {
            key: 'categoria',
            label: 'Categoría',
            render: (row) => el('span', { className: 'hud-badge' }, row.categoria?.nombre || '—'),
          },
          {
            key: 'prioridad',
            label: 'Prioridad',
            render: (row) => createPriorityBadge(row.prioridad?.nombre),
          },
          {
            key: 'estado',
            label: 'Estado (HU02)',
            render: (row) => {
              const sel = el(
                'select',
                {
                  className: 'inline-select',
                  'aria-label': `Cambiar estado del incidente #${row.id}`,
                  onChange: async () => {
                    const nuevoEstadoId = Number(sel.value);
                    sel.disabled = true;
                    try {
                      const updated = await irisApi.cambiarEstadoIncidente(row.id, nuevoEstadoId);
                      const idx = rawIncidentes.findIndex((x) => x.id === row.id);
                      if (idx >= 0) rawIncidentes[idx] = updated;
                      showToast(`Incidente #${row.id} → ${updated.estado.nombre}`, 'success');
                      await refreshSidebarCounts?.();
                      renderTable();
                    } catch (err) {
                      sel.value = String(row.estado?.id || '');
                      showToast(err.message || 'No se pudo cambiar el estado.', 'error');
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
            label: 'Responsable / Fecha',
            render: (row) =>
              el('div', {}, [
                el('span', { className: 'cell-title', style: { fontSize: '0.82rem' }, textContent: row.responsable?.nombre || '—' }),
                el('span', { className: 'cell-sub', textContent: formatDateTime(row.fechaCreacion) }),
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
                  'Detalle',
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    title: 'Consultar orientación técnica RAG para este incidente',
                    onClick: () => navigateTo(ROUTES.ASISTENTE, { incidenteId: row.id }),
                  },
                  '✦ IA',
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
    tableHost.appendChild(createSkeletonBlock({ rows: 6, label: 'Consultando incidentes en Express...' }));

    if (isDemoModeEnabled()) {
      alertHost.appendChild(
        createAlert({
          type: 'warning',
          title: 'Modo Simulación Local activo (Semilla 20260831)',
          message: 'Estás visualizando y operando sobre los 150 incidentes deterministas en memoria.',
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
      const actions = [
        el('button', { type: 'button', className: 'btn btn--secondary btn--sm', onClick: loadIncidentes }, '↻ Reintentar'),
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
          title: 'Error al consultar incidentes',
          message: err.message,
          details: err.errors || [],
          actions,
        }),
      );
    }
  }

  /* ---- Eventos reactivos de filtros ---- */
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
        el('h2', { className: 'section-header__title' }, 'Central de Solicitudes e Incidentes'),
        el(
          'p',
          { className: 'section-header__desc' },
          'Filtra por categoría, prioridad, estado o rango de fechas y actualiza estados con impacto directo en el Dashboard SQL.',
        ),
      ]),
      el(
        'button',
        { type: 'button', className: 'btn btn--primary', onClick: openCreateModal },
        '+ Registrar Incidente',
      ),
    ]),
    el('div', { className: 'filters-bar' }, [
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Categoría'), selectCategoria]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Prioridad'), selectPrioridad]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Estado'), selectEstado]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Desde'), inputDesde]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Hasta'), inputHasta]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Búsqueda rápida'), inputBusqueda]),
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
