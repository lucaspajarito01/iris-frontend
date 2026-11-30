/**
 * IRIS · Vista de Base de Conocimiento conectada a Express API (INC-20 · RF02 · HU03)
 * Solo los artículos activos y verificados pueden utilizarse como fuentes válidas en RAG.
 */

import { isDemoModeEnabled } from '../config.js';
import { irisApi, ApiError } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  createDataTable,
  createSkeletonBlock,
  createStatusBadge,
  formatDateTime,
  openModal,
  closeModal,
  setBusy,
  applyFormErrors,
  showToast,
  animateCounter,
} from '../ui.js';

export async function renderConocimientoView(
  container,
  {
    catalogos,
    refreshSidebarCounts,
    openApiConfigModal,
    enableDemoAndReload,
    disableDemoAndReload,
  },
) {
  const filters = {
    categoriaId: '',
    activo: '',
    verificado: '',
    preset: 'todos',
    busqueda: '',
  };

  let rawArticulos = [];

  /* ---- KPIs de Base de Conocimiento ---- */
  const kpiTotalVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiValidVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiUnverifVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiInactVal = el('div', { className: 'kpi-card__value' }, '0');

  const kpiRow = el('section', { className: 'kpi-grid', 'aria-label': 'Indicadores de base de conocimiento' }, [
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Artículos Listados'),
      kpiTotalVal,
      el('div', { className: 'kpi-card__meta' }, ['Documentación técnica registrada']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Fuentes RAG Válidas'),
      kpiValidVal,
      el('div', { className: 'kpi-card__meta' }, ['Activos + Verificados (HU03 ≥ 25)']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Pendientes de Verificar'),
      kpiUnverifVal,
      el('div', { className: 'kpi-card__meta' }, ['Requieren revisión de experto']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('span', { className: 'kpi-card__label' }, 'Desactivados'),
      kpiInactVal,
      el('div', { className: 'kpi-card__meta' }, ['Excluidos de consultas futuras']),
    ]),
  ]);

  const selectCategoria = el('select', { className: 'field-control' }, [
    el('option', { value: '' }, 'Todas las categorías'),
    ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
  ]);

  const selectActivo = el('select', { className: 'field-control' }, [
    el('option', { value: '' }, 'Activos e inactivos'),
    el('option', { value: 'true' }, 'Solo activos'),
    el('option', { value: 'false' }, 'Solo desactivados'),
  ]);

  const selectVerificado = el('select', { className: 'field-control' }, [
    el('option', { value: '' }, 'Todos (verificación)'),
    el('option', { value: 'true' }, 'Solo verificados'),
    el('option', { value: 'false' }, 'Sin verificar'),
  ]);

  const inputBusqueda = el('input', {
    type: 'search',
    className: 'field-control',
    placeholder: 'Buscar en título, problema, síntomas, causa o solución...',
  });

  const alertHost = el('div', {});
  const tableHost = el('div', {});

  function updateKpis(items) {
    const validos = items.filter((a) => a.activo && a.verificado).length;
    const sinVerif = items.filter((a) => a.activo && !a.verificado).length;
    const inactivos = items.filter((a) => !a.activo).length;
    animateCounter(kpiTotalVal, items.length);
    animateCounter(kpiValidVal, validos);
    animateCounter(kpiUnverifVal, sinVerif);
    animateCounter(kpiInactVal, inactivos);
  }

  function applyLocalSearch(items) {
    const q = filters.busqueda.trim().toLowerCase();
    if (!q) return items;
    return items.filter((a) => {
      const text = `#${a.id} ${a.titulo} ${a.problema} ${a.sintomas} ${a.causa} ${a.solucion} ${a.categoria?.nombre || ''}`.toLowerCase();
      return text.includes(q);
    });
  }

  function openArticleFormModal(existingArticle = null) {
    const isEdit = Boolean(existingArticle);
    const formAlert = el('div', {});
    const verifyCheck = el('input', {
      type: 'checkbox',
      id: 'art-verificar-guardar',
      checked: isEdit ? Boolean(existingArticle.verificado) : true,
    });
    const submitBtn = el(
      'button',
      { type: 'submit', className: 'btn btn--primary' },
      isEdit ? 'Guardar Cambios' : 'Crear Artículo',
    );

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
            categoriaId: Number(fd.get('categoriaId')),
            problema: String(fd.get('problema') || '').trim(),
            sintomas: String(fd.get('sintomas') || '').trim(),
            causa: String(fd.get('causa') || '').trim(),
            solucion: String(fd.get('solucion') || '').trim(),
          };

          const clientErrors = [];
          if (!payload.titulo) clientErrors.push({ campo: 'titulo', mensaje: 'El título es obligatorio.' });
          if (!payload.categoriaId) clientErrors.push({ campo: 'categoriaId', mensaje: 'Selecciona una categoría.' });
          if (!payload.problema) clientErrors.push({ campo: 'problema', mensaje: 'Describe el problema técnico.' });
          if (!payload.sintomas) clientErrors.push({ campo: 'sintomas', mensaje: 'Indica los síntomas observables.' });
          if (!payload.causa) clientErrors.push({ campo: 'causa', mensaje: 'Registra la causa raíz identificada.' });
          if (!payload.solucion) clientErrors.push({ campo: 'solucion', mensaje: 'Documenta los pasos de solución.' });

          if (clientErrors.length > 0) {
            applyFormErrors(form, clientErrors);
            formAlert.appendChild(
              createAlert({ type: 'error', title: 'Completa los campos requeridos', details: clientErrors }),
            );
            return;
          }

          setBusy(submitBtn, true, 'Guardando...');
          try {
            let saved = isEdit
              ? await irisApi.editarArticulo(existingArticle.id, payload)
              : await irisApi.crearArticulo(payload);

            // En iris-backend, POST y PUT dejan verificado=false por diseño; si el experto marca verificar, encadenamos PATCH /estado
            if (verifyCheck.checked && !saved.verificado) {
              saved = await irisApi.cambiarEstadoArticulo(saved.id, { verificado: true });
            }

            closeModal();
            showToast(
              isEdit
                ? `Artículo #${saved.id} actualizado (${saved.verificado ? 'Verificado' : 'Pendiente de verificar'}).`
                : `Artículo #${saved.id} creado correctamente.`,
              'success',
            );
            await refreshSidebarCounts?.();
            await loadArticulos();
          } catch (err) {
            if (err instanceof ApiError && err.errors.length > 0) {
              applyFormErrors(form, err.errors);
            }
            formAlert.appendChild(
              createAlert({
                type: 'error',
                title: 'Error al guardar el artículo',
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
        el('div', { className: 'form-grid-2' }, [
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'art-titulo' }, 'Título del Artículo *'),
            el('input', {
              type: 'text',
              id: 'art-titulo',
              name: 'titulo',
              className: 'field-control',
              maxLength: 150,
              value: existingArticle?.titulo || '',
              placeholder: 'Ej. Conflicto de dirección IP en red corporativa',
              required: true,
            }),
            el('span', { className: 'field-error', dataset: { errorFor: 'titulo' } }),
          ]),
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'art-categoria' }, 'Categoría *'),
            el(
              'select',
              { id: 'art-categoria', name: 'categoriaId', className: 'field-control', required: true },
              [
                el('option', { value: '' }, 'Seleccionar categoría...'),
                ...(catalogos?.categorias || []).map((c) =>
                  el(
                    'option',
                    { value: String(c.id), selected: existingArticle?.categoria?.id === c.id },
                    c.nombre,
                  ),
                ),
              ],
            ),
            el('span', { className: 'field-error', dataset: { errorFor: 'categoriaId' } }),
          ]),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'art-problema' }, 'Problema (Vectorizado en Qdrant) *'),
          el('textarea', {
            id: 'art-problema',
            name: 'problema',
            className: 'field-control',
            style: { minHeight: '72px' },
            maxLength: 5000,
            placeholder: 'Descripción concisa de la falla principal...',
            textContent: existingArticle?.problema || '',
          }),
          el('span', { className: 'field-error', dataset: { errorFor: 'problema' } }),
        ]),
        el('div', { className: 'form-grid-2' }, [
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'art-sintomas' }, 'Síntomas Observables *'),
            el('textarea', {
              id: 'art-sintomas',
              name: 'sintomas',
              className: 'field-control',
              style: { minHeight: '78px' },
              maxLength: 5000,
              placeholder: 'Códigos de error, comportamiento en pantalla...',
              textContent: existingArticle?.sintomas || '',
            }),
            el('span', { className: 'field-error', dataset: { errorFor: 'sintomas' } }),
          ]),
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'art-causa' }, 'Causa Raíz *'),
            el('textarea', {
              id: 'art-causa',
              name: 'causa',
              className: 'field-control',
              style: { minHeight: '78px' },
              maxLength: 5000,
              placeholder: 'Origen técnico confirmado del incidente...',
              textContent: existingArticle?.causa || '',
            }),
            el('span', { className: 'field-error', dataset: { errorFor: 'causa' } }),
          ]),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'art-solucion' }, 'Solución Paso a Paso (Contexto RAG) *'),
          el('textarea', {
            id: 'art-solucion',
            name: 'solucion',
            className: 'field-control',
            style: { minHeight: '96px' },
            maxLength: 5000,
            placeholder: 'Procedimiento verificado para resolver el incidente...',
            textContent: existingArticle?.solucion || '',
          }),
          el('span', { className: 'field-error', dataset: { errorFor: 'solucion' } }),
        ]),
        el(
          'label',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              padding: '0.7rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-abyss)',
              cursor: 'pointer',
              fontSize: '0.83rem',
            },
          },
          [
            verifyCheck,
            el('span', {}, 'Confirmar como artículo verificado por experto (habilita su uso como fuente RAG si está activo)'),
          ],
        ),
        el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '0.55rem', marginTop: '0.75rem' } }, [
          el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cancelar'),
          submitBtn,
        ]),
      ],
    );

    openModal({
      title: isEdit ? `Editar Artículo #${existingArticle.id}` : 'Nuevo Artículo de Conocimiento',
      subtitle: isEdit
        ? 'Nota OpenAPI: editar un artículo requiere reconfirmar su verificación experta.'
        : 'Documentación estructurada para consulta humana e indexación semántica (RF02)',
      content: form,
      size: 'lg',
    });
  }

  async function openArticleDetailModal(articuloResumen) {
    let art = articuloResumen;
    try {
      art = await irisApi.obtenerArticulo(articuloResumen.id);
    } catch {
      // Usar copia en lista si falla refresco puntual
    }

    const esFuenteValida = Boolean(art.activo && art.verificado);

    const content = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' } }, [
      el('div', { style: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' } }, [
        createStatusBadge(art.activo ? 'Activo' : 'Inactivo'),
        el(
          'span',
          { className: `hud-badge ${art.verificado ? 'hud-badge--resolved' : 'hud-badge--progress'}` },
          art.verificado ? '✓ Verificado por Experto' : 'Pendiente de Verificación',
        ),
        el('span', { className: 'hud-badge' }, art.categoria?.nombre || '—'),
        el(
          'span',
          { className: `hud-badge ${esFuenteValida ? 'hud-badge--open' : 'hud-badge--closed'}` },
          esFuenteValida ? 'Indexable en Qdrant (Fuente RAG)' : 'Excluido de RAG',
        ),
      ]),
      el('div', { className: 'detail-block' }, [el('h4', {}, 'Problema'), el('p', { textContent: art.problema })]),
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'detail-block' }, [el('h4', {}, 'Síntomas'), el('p', { textContent: art.sintomas })]),
        el('div', { className: 'detail-block' }, [el('h4', {}, 'Causa Raíz'), el('p', { textContent: art.causa })]),
      ]),
      el('div', { className: 'detail-block' }, [
        el('h4', {}, 'Solución Documentada'),
        el('p', { textContent: art.solucion }),
      ]),
      el('div', { className: 'detail-grid' }, [
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Alta en repositorio'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(art.fechaCreacion) }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Última actualización'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(art.fechaActualizacion) }),
        ]),
      ]),
    ]);

    const footer = el('div', { style: { display: 'flex', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '0.5rem' } }, [
      el('div', { style: { display: 'flex', gap: '0.45rem', flexWrap: 'wrap' } }, [
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn--secondary btn--sm',
            onClick: () => {
              closeModal();
              openArticleFormModal(art);
            },
          },
          '✎ Editar Artículo',
        ),
      ]),
      el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cerrar'),
    ]);

    openModal({
      title: `KB-#${art.id} · ${art.titulo}`,
      subtitle: 'Artículo técnico de la Base de Conocimiento (RF02)',
      content,
      footer,
      size: 'lg',
    });
  }

  async function toggleArticuloFlag(art, changes, btn) {
    setBusy(btn, true, '...');
    try {
      const updated = await irisApi.cambiarEstadoArticulo(art.id, changes);
      const idx = rawArticulos.findIndex((x) => x.id === art.id);
      if (idx >= 0) rawArticulos[idx] = updated;
      showToast(
        `Artículo #${art.id}: ${updated.activo ? 'Activo' : 'Desactivado'} · ${updated.verificado ? 'Verificado' : 'Sin verificar'}.`,
        'success',
      );
      await refreshSidebarCounts?.();
      await loadArticulos();
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar el artículo.', 'error');
    } finally {
      setBusy(btn, false);
    }
  }

  function renderTable() {
    clearContainer(tableHost);
    const visible = applyLocalSearch(rawArticulos);
    updateKpis(visible);

    tableHost.appendChild(
      createDataTable({
        caption: 'Artículos técnicos de la base de conocimiento',
        rows: visible,
        emptyTitle: 'No hay artículos que coincidan con el filtro actual',
        emptyMessage: 'Modifica los criterios de estado/categoría o documenta una nueva solución verificada.',
        emptyAction: el(
          'button',
          { type: 'button', className: 'btn btn--primary btn--sm', onClick: () => openArticleFormModal(null) },
          '+ Crear Artículo',
        ),
        onRowClick: (row) => openArticleDetailModal(row),
        columns: [
          {
            key: 'id',
            label: 'ID',
            render: (row) => el('span', { className: 'cell-id' }, `KB-${row.id}`),
          },
          {
            key: 'titulo',
            label: 'Título y Problema',
            render: (row) =>
              el('div', {}, [
                el('span', { className: 'cell-title', textContent: row.titulo }),
                el('span', {
                  className: 'cell-sub',
                  textContent: row.problema.length > 86 ? `${row.problema.slice(0, 86)}…` : row.problema,
                }),
              ]),
          },
          {
            key: 'categoria',
            label: 'Categoría',
            render: (row) => el('span', { className: 'hud-badge' }, row.categoria?.nombre || '—'),
          },
          {
            key: 'elegibilidad',
            label: 'Estado & Fuente RAG',
            render: (row) => {
              const valida = Boolean(row.activo && row.verificado);
              return el('div', { style: { display: 'flex', gap: '0.35rem', flexWrap: 'wrap' } }, [
                createStatusBadge(row.activo ? 'Activo' : 'Inactivo'),
                el(
                  'span',
                  { className: `hud-badge ${valida ? 'hud-badge--resolved' : 'hud-badge--closed'}` },
                  valida ? '✓ Fuente RAG' : row.verificado ? 'Verificado (Inactivo)' : 'Sin verificar',
                ),
              ]);
            },
          },
          {
            key: 'fechaActualizacion',
            label: 'Actualizado',
            render: (row) => el('span', { className: 'cell-sub', textContent: formatDateTime(row.fechaActualizacion) }),
          },
          {
            key: 'acciones',
            label: 'Gestión (HU03)',
            align: 'right',
            render: (row) => {
              const verifBtn = el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn--secondary btn--sm',
                  onClick: () => toggleArticuloFlag(row, { verificado: !row.verificado }, verifBtn),
                },
                row.verificado ? 'Quitar verif.' : '✓ Verificar',
              );

              const actBtn = el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn--ghost btn--sm',
                  onClick: () => toggleArticuloFlag(row, { activo: !row.activo }, actBtn),
                },
                row.activo ? 'Desactivar' : 'Reactivar',
              );

              return el('div', { className: 'row-actions' }, [
                el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn--ghost btn--sm',
                    onClick: () => openArticleFormModal(row),
                  },
                  'Editar',
                ),
                verifBtn,
                actBtn,
              ]);
            },
          },
        ],
      }),
    );
  }

  async function loadArticulos() {
    clearContainer(alertHost);
    clearContainer(tableHost);
    tableHost.appendChild(createSkeletonBlock({ rows: 6, label: 'Cargando artículos de conocimiento...' }));

    if (isDemoModeEnabled()) {
      alertHost.appendChild(
        createAlert({
          type: 'warning',
          title: 'Modo Simulación Local activo (28 artículos semilla: 25 fuentes válidas + 3 inactivos)',
          message: 'Puedes crear, editar, verificar y desactivar artículos en memoria o reconectar a Express.',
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
      rawArticulos = await irisApi.listarArticulos({
        categoriaId: filters.categoriaId || undefined,
        activo: filters.activo || undefined,
        verificado: filters.verificado || undefined,
      });
      renderTable();
    } catch (err) {
      clearContainer(tableHost);
      const actions = [
        el('button', { type: 'button', className: 'btn btn--secondary btn--sm', onClick: loadArticulos }, '↻ Reintentar'),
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
          title: 'Error al cargar la Base de Conocimiento',
          message: err.message,
          actions,
        }),
      );
    }
  }

  /* ---- Chips de filtrado rápido ---- */
  const presetDefs = [
    { id: 'todos', label: 'Todos los artículos', activo: '', verificado: '' },
    { id: 'fuentes', label: '✓ Fuentes RAG Válidas', activo: 'true', verificado: 'true' },
    { id: 'pendientes', label: 'Sin verificar', activo: 'true', verificado: 'false' },
    { id: 'inactivos', label: 'Desactivados', activo: 'false', verificado: '' },
  ];

  const chipNodes = presetDefs.map((p) => {
    const btn = el(
      'button',
      {
        type: 'button',
        className: `chip ${filters.preset === p.id ? 'is-active' : ''}`,
        onClick: () => {
          filters.preset = p.id;
          filters.activo = p.activo;
          filters.verificado = p.verificado;
          selectActivo.value = p.activo;
          selectVerificado.value = p.verificado;
          chipNodes.forEach((n) => n.classList.toggle('is-active', n === btn));
          loadArticulos();
        },
      },
      p.label,
    );
    return btn;
  });

  for (const [ctrl, key] of [
    [selectCategoria, 'categoriaId'],
    [selectActivo, 'activo'],
    [selectVerificado, 'verificado'],
  ]) {
    ctrl.addEventListener('change', () => {
      filters[key] = ctrl.value;
      filters.preset = 'custom';
      chipNodes.forEach((n) => n.classList.remove('is-active'));
      loadArticulos();
    });
  }

  inputBusqueda.addEventListener('input', () => {
    filters.busqueda = inputBusqueda.value;
    renderTable();
  });

  const filterPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Repositorio de Soluciones Documentadas'),
        el(
          'p',
          { className: 'section-header__desc' },
          'Regla de negocio RF02/HU03: Únicamente los artículos activos y verificados son indexados en Qdrant y citados por el Asistente IA.',
        ),
      ]),
      el(
        'button',
        { type: 'button', className: 'btn btn--primary', onClick: () => openArticleFormModal(null) },
        '+ Nuevo Artículo',
      ),
    ]),
    el('div', { className: 'chip-group', style: { marginBottom: '0.9rem' } }, chipNodes),
    el('div', { className: 'filters-bar' }, [
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Categoría'), selectCategoria]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Vigencia'), selectActivo]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Verificación'), selectVerificado]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Buscar contenido'), inputBusqueda]),
    ]),
  ]);

  const listPanel = el('section', { className: 'hud-panel' }, [alertHost, tableHost]);

  container.appendChild(kpiRow);
  container.appendChild(filterPanel);
  container.appendChild(listPanel);

  await loadArticulos();
}
