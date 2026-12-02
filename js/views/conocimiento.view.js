/**
 * IRIS · Base de Conocimiento de Soluciones Verificadas (Interfaz Orientada al Cliente)
 */

import { irisApi, ApiError } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  createDataTable,
  createSkeletonBlock,
  createStatusBadge,
  createIcon,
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

  /* ---- 4 Tarjetas KPI de Conocimiento ---- */
  const kpiTotalVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiValidVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiUnverifVal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiInactVal = el('div', { className: 'kpi-card__value' }, '0');

  const kpiRow = el('section', { className: 'kpi-grid', 'aria-label': 'Resumen de base de conocimiento' }, [
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--blue' }, [createIcon('book', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Total de Guías'),
        ]),
      ]),
      kpiTotalVal,
      el('div', { className: 'kpi-card__meta' }, ['Artículos documentados']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--teal' }, [createIcon('check', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Fuentes Aprobadas'),
        ]),
      ]),
      kpiValidVal,
      el('div', { className: 'kpi-card__meta' }, ['Activas y verificadas para consulta']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--amber' }, [createIcon('clock', 18)]),
          el('span', { className: 'kpi-card__label' }, 'En Revisión'),
        ]),
      ]),
      kpiUnverifVal,
      el('div', { className: 'kpi-card__meta' }, ['Pendientes de validación experta']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon' }, [createIcon('layers', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Archivadas'),
        ]),
      ]),
      kpiInactVal,
      el('div', { className: 'kpi-card__meta' }, ['Guías desactivadas o retiradas']),
    ]),
  ]);

  const selectCategoria = el('select', { className: 'field-control' }, [
    el('option', { value: '' }, 'Todas las áreas'),
    ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
  ]);

  const selectActivo = el('select', { className: 'field-control' }, [
    el('option', { value: '' }, 'Vigentes y archivadas'),
    el('option', { value: 'true' }, 'Solo vigentes'),
    el('option', { value: 'false' }, 'Solo archivadas'),
  ]);

  const selectVerificado = el('select', { className: 'field-control' }, [
    el('option', { value: '' }, 'Cualquier estado de revisión'),
    el('option', { value: 'true' }, 'Solo verificadas'),
    el('option', { value: 'false' }, 'Pendientes de revisión'),
  ]);

  const inputBusqueda = el('input', {
    type: 'search',
    className: 'field-control',
    placeholder: 'Buscar en títulos, síntomas, causas o soluciones...',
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
      const text = `kb-${a.id} ${a.titulo} ${a.problema} ${a.sintomas} ${a.causa} ${a.solucion} ${a.categoria?.nombre || ''}`.toLowerCase();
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
      isEdit ? 'Guardar cambios' : 'Publicar guía',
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
          if (!payload.titulo) clientErrors.push({ campo: 'titulo', mensaje: 'El título de la guía es obligatorio.' });
          if (!payload.categoriaId) clientErrors.push({ campo: 'categoriaId', mensaje: 'Selecciona un área tecnológica.' });
          if (!payload.problema) clientErrors.push({ campo: 'problema', mensaje: 'Describe el problema principal.' });
          if (!payload.sintomas) clientErrors.push({ campo: 'sintomas', mensaje: 'Indica las señales o síntomas.' });
          if (!payload.causa) clientErrors.push({ campo: 'causa', mensaje: 'Documenta el origen del fallo.' });
          if (!payload.solucion) clientErrors.push({ campo: 'solucion', mensaje: 'Redacta los pasos de solución.' });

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

            if (verifyCheck.checked && !saved.verificado) {
              saved = await irisApi.cambiarEstadoArticulo(saved.id, { verificado: true });
            }

            closeModal();
            showToast(
              isEdit
                ? `Guía «${saved.titulo}» actualizada correctamente.`
                : `Nueva guía «${saved.titulo}» incorporada al catálogo.`,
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
                title: 'No se pudo guardar el artículo',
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
            el('label', { className: 'field-label', for: 'art-titulo' }, 'Título de la guía *'),
            el('input', {
              type: 'text',
              id: 'art-titulo',
              name: 'titulo',
              className: 'field-control',
              maxLength: 150,
              value: existingArticle?.titulo || '',
              placeholder: 'Ej. Restablecimiento de acceso a red corporativa',
              required: true,
            }),
            el('span', { className: 'field-error', dataset: { errorFor: 'titulo' } }),
          ]),
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'art-categoria' }, 'Área tecnológica *'),
            el(
              'select',
              { id: 'art-categoria', name: 'categoriaId', className: 'field-control', required: true },
              [
                el('option', { value: '' }, 'Seleccionar área...'),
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
          el('label', { className: 'field-label', for: 'art-problema' }, 'Situación o problema *'),
          el('textarea', {
            id: 'art-problema',
            name: 'problema',
            className: 'field-control',
            style: { minHeight: '74px' },
            maxLength: 5000,
            placeholder: 'Describe de forma clara en qué consiste el inconveniente...',
            value: existingArticle?.problema || '',
            textContent: existingArticle?.problema || '',
          }),
          el('span', { className: 'field-error', dataset: { errorFor: 'problema' } }),
        ]),
        el('div', { className: 'form-grid-2' }, [
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'art-sintomas' }, 'Síntomas frecuentes *'),
            el('textarea', {
              id: 'art-sintomas',
              name: 'sintomas',
              className: 'field-control',
              style: { minHeight: '80px' },
              maxLength: 5000,
              placeholder: 'Mensajes en pantalla o señales visibles para el usuario...',
              value: existingArticle?.sintomas || '',
              textContent: existingArticle?.sintomas || '',
            }),
            el('span', { className: 'field-error', dataset: { errorFor: 'sintomas' } }),
          ]),
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'art-causa' }, 'Causa identificada *'),
            el('textarea', {
              id: 'art-causa',
              name: 'causa',
              className: 'field-control',
              style: { minHeight: '80px' },
              maxLength: 5000,
              placeholder: 'Motivo técnico que origina la incidencia...',
              value: existingArticle?.causa || '',
              textContent: existingArticle?.causa || '',
            }),
            el('span', { className: 'field-error', dataset: { errorFor: 'causa' } }),
          ]),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'art-solucion' }, 'Procedimiento de solución *'),
          el('textarea', {
            id: 'art-solucion',
            name: 'solucion',
            className: 'field-control',
            style: { minHeight: '96px' },
            maxLength: 5000,
            placeholder: 'Detalla paso a paso cómo resolver definitivamente el incidente...',
            value: existingArticle?.solucion || '',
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
              gap: '0.65rem',
              padding: '0.78rem 0.95rem',
              borderRadius: '12px',
              border: '1px solid var(--glass-border)',
              background: 'rgba(6, 20, 27, 0.5)',
              cursor: 'pointer',
              fontSize: '0.84rem',
            },
          },
          [
            verifyCheck,
            el('span', { className: 'text-justify' }, 'Aprobar guía como solución verificada (la habilita inmediatamente como referencia confiable para el Asistente Inteligente).'),
          ],
        ),
        el('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '0.55rem', marginTop: '0.8rem' } }, [
          el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cancelar'),
          submitBtn,
        ]),
      ],
    );

    openModal({
      title: isEdit ? `Editar Guía · KB-${existingArticle.id}` : 'Nueva Guía de Solución',
      subtitle: 'Documentación estandarizada para consulta del equipo de soporte',
      content: form,
      size: 'lg',
    });
  }

  async function openArticleDetailModal(articuloResumen) {
    let art = articuloResumen;
    try {
      art = await irisApi.obtenerArticulo(articuloResumen.id);
    } catch {
      // Conservar copia en memoria
    }

    const esFuenteValida = Boolean(art.activo && art.verificado);

    const content = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.9rem' } }, [
      el('div', { style: { display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' } }, [
        createStatusBadge(art.activo ? 'Activo' : 'Inactivo'),
        el(
          'span',
          { className: `hud-badge ${art.verificado ? 'hud-badge--resolved' : 'hud-badge--progress'}` },
          art.verificado ? '✓ Solución Verificada' : 'En revisión experta',
        ),
        el('span', { className: 'hud-badge' }, art.categoria?.nombre || '—'),
        el(
          'span',
          { className: `hud-badge ${esFuenteValida ? 'hud-badge--open' : 'hud-badge--closed'}` },
          esFuenteValida ? 'Habilitada en Asistente IA' : 'No utilizada por Asistente IA',
        ),
      ]),
      el('div', { className: 'detail-block' }, [el('h4', {}, 'Problema reportado'), el('p', { className: 'text-justify', textContent: art.problema })]),
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'detail-block' }, [el('h4', {}, 'Síntomas frecuentes'), el('p', { className: 'text-justify', textContent: art.sintomas })]),
        el('div', { className: 'detail-block' }, [el('h4', {}, 'Causa raíz'), el('p', { className: 'text-justify', textContent: art.causa })]),
      ]),
      el('div', { className: 'detail-block' }, [
        el('h4', {}, 'Solución paso a paso'),
        el('p', { className: 'text-justify', textContent: art.solucion }),
      ]),
      el('div', { className: 'detail-grid' }, [
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Fecha de publicación'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(art.fechaCreacion) }),
        ]),
        el('div', {}, [
          el('span', { className: 'detail-item__label' }, 'Última revisión'),
          el('span', { className: 'detail-item__val', textContent: formatDateTime(art.fechaActualizacion) }),
        ]),
      ]),
    ]);

    const footer = el('div', { style: { display: 'flex', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '0.5rem' } }, [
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
        '✎ Editar contenido',
      ),
      el('button', { type: 'button', className: 'btn btn--ghost', onClick: closeModal }, 'Cerrar'),
    ]);

    openModal({
      title: `KB-${art.id} · ${art.titulo}`,
      subtitle: 'Guía técnica de resolución',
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
        `Guía KB-${art.id}: ${updated.activo ? 'Vigente' : 'Archivada'} · ${updated.verificado ? 'Verificada' : 'En revisión'}.`,
        'success',
      );
      await refreshSidebarCounts?.();
      await loadArticulos();
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar la guía.', 'error');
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
        caption: 'Catálogo de guías de la base de conocimiento',
        rows: visible,
        emptyTitle: 'No se encontraron guías con estos criterios',
        emptyMessage: 'Prueba cambiando el filtro activo o documenta una nueva guía verificada para el equipo.',
        emptyAction: el(
          'button',
          { type: 'button', className: 'btn btn--primary btn--sm', onClick: () => openArticleFormModal(null) },
          '+ Nueva Guía',
        ),
        onRowClick: (row) => openArticleDetailModal(row),
        columns: [
          {
            key: 'id',
            label: 'Código',
            render: (row) => el('span', { className: 'cell-id' }, `KB-${row.id}`),
          },
          {
            key: 'titulo',
            label: 'Guía y Resumen',
            render: (row) =>
              el('div', {}, [
                el('span', { className: 'cell-title', textContent: row.titulo }),
                el('span', {
                  className: 'cell-sub',
                  textContent: row.problema.length > 92 ? `${row.problema.slice(0, 92)}…` : row.problema,
                }),
              ]),
          },
          {
            key: 'categoria',
            label: 'Área',
            render: (row) => el('span', { className: 'hud-badge' }, row.categoria?.nombre || '—'),
          },
          {
            key: 'elegibilidad',
            label: 'Disponibilidad',
            render: (row) => {
              const valida = Boolean(row.activo && row.verificado);
              return el('div', { style: { display: 'flex', gap: '0.35rem', flexWrap: 'wrap' } }, [
                createStatusBadge(row.activo ? 'Activo' : 'Inactivo'),
                el(
                  'span',
                  { className: `hud-badge ${valida ? 'hud-badge--resolved' : 'hud-badge--closed'}` },
                  valida ? '✓ Verificada' : row.verificado ? 'Archivada' : 'En revisión',
                ),
              ]);
            },
          },
          {
            key: 'fechaActualizacion',
            label: 'Última revisión',
            render: (row) => el('span', { className: 'field-hint', textContent: formatDateTime(row.fechaActualizacion) }),
          },
          {
            key: 'acciones',
            label: 'Gestión',
            align: 'right',
            render: (row) => {
              const verifBtn = el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn--secondary btn--sm',
                  onClick: () => toggleArticuloFlag(row, { verificado: !row.verificado }, verifBtn),
                },
                row.verificado ? 'Quitar aval' : '✓ Verificar',
              );

              const actBtn = el(
                'button',
                {
                  type: 'button',
                  className: 'btn btn--ghost btn--sm',
                  onClick: () => toggleArticuloFlag(row, { activo: !row.activo }, actBtn),
                },
                row.activo ? 'Archivar' : 'Reactivar',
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
    tableHost.appendChild(createSkeletonBlock({ rows: 6, label: 'Cargando base de conocimiento...' }));

    try {
      rawArticulos = await irisApi.listarArticulos({
        categoriaId: filters.categoriaId || undefined,
        activo: filters.activo || undefined,
        verificado: filters.verificado || undefined,
      });
      renderTable();
    } catch (err) {
      clearContainer(tableHost);
      alertHost.appendChild(
        createAlert({
          type: 'error',
          title: 'No fue posible consultar el catálogo',
          message: err.message,
          actions: [
            el('button', { type: 'button', className: 'btn btn--secondary btn--sm', onClick: loadArticulos }, 'Reintentar'),
          ],
        }),
      );
    }
  }

  const presetDefs = [
    { id: 'todos', label: 'Todas las guías', activo: '', verificado: '' },
    { id: 'fuentes', label: '✓ Fuentes aprobadas', activo: 'true', verificado: 'true' },
    { id: 'pendientes', label: 'En revisión', activo: 'true', verificado: 'false' },
    { id: 'inactivos', label: 'Archivadas', activo: 'false', verificado: '' },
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

  const syncBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--secondary',
      onClick: async () => {
        setBusy(syncBtn, true, 'Sincronizando...');
        try {
          const res = await irisApi.sincronizarConocimiento();
          showToast(`Buscador inteligente actualizado (${res.indexados ?? res.total ?? 0} guías verificadas).`, 'success');
        } catch (err) {
          showToast(err.message || 'No fue posible sincronizar el buscador inteligente en este momento.', 'warning');
        } finally {
          setBusy(syncBtn, false);
        }
      },
    },
    '↻ Sincronizar buscador',
  );

  const filterPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Biblioteca de Soluciones Verificadas'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Mantén centralizados los procedimientos de resolución del equipo. Para garantizar respuestas confiables, el Asistente Inteligente utiliza exclusivamente las guías vigentes que cuentan con verificación experta.',
        ),
      ]),
      el('div', { style: { display: 'flex', gap: '0.55rem', flexWrap: 'wrap' } }, [
        syncBtn,
        el(
          'button',
          { type: 'button', className: 'btn btn--primary', onClick: () => openArticleFormModal(null) },
          '+ Nueva Guía',
        ),
      ]),
    ]),
    el('div', { className: 'chip-group', style: { marginBottom: '0.9rem' } }, chipNodes),
    el('div', { className: 'filters-bar' }, [
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Área'), selectCategoria]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Vigencia'), selectActivo]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Revisión'), selectVerificado]),
      el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Buscar contenido'), inputBusqueda]),
    ]),
  ]);

  const listPanel = el('section', { className: 'hud-panel' }, [alertHost, tableHost]);

  container.appendChild(kpiRow);
  container.appendChild(filterPanel);
  container.appendChild(listPanel);

  await loadArticulos();
}
