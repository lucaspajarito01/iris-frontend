/**
 * IRIS · Espacio del Usuario Final
 * - Panel de asistencia al equipo: enviar solicitud (título, área tecnológica, descripción) y consultar estado.
 * - Consulta directa al Asistente Inteligente en la misma interfaz.
 * - Compartir soluciones como sugerencia de guía (síntomas, causa, descripción y solución) para revisión del administrador.
 */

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
  applyFormErrors,
  setBusy,
  showToast,
  animateCounter,
} from '../ui.js';

export async function renderUsuarioView(
  container,
  {
    catalogos,
    currentUser,
    refreshSidebarCounts,
  },
) {
  let misSolicitudes = [];

  /* ---- 3 Tarjetas KPI del Usuario ---- */
  const kpiTotal = el('div', { className: 'kpi-card__value' }, '0');
  const kpiActivas = el('div', { className: 'kpi-card__value' }, '0');
  const kpiResueltas = el('div', { className: 'kpi-card__value' }, '0');

  const kpiRow = el('section', { className: 'kpi-grid', style: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }, 'aria-label': 'Resumen de mis solicitudes' }, [
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--blue' }, [createIcon('layers', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Mis Solicitudes'),
        ]),
      ]),
      kpiTotal,
      el('div', { className: 'kpi-card__meta' }, ['Reportes enviados al equipo']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--amber' }, [createIcon('clock', 18)]),
          el('span', { className: 'kpi-card__label' }, 'En Atención'),
        ]),
      ]),
      kpiActivas,
      el('div', { className: 'kpi-card__meta' }, ['Pendientes de cierre por soporte']),
    ]),
    el('article', { className: 'kpi-card' }, [
      el('div', { className: 'kpi-card__top' }, [
        el('div', { className: 'kpi-card__title-wrap' }, [
          el('span', { className: 'kpi-card__icon kpi-card__icon--teal' }, [createIcon('check', 18)]),
          el('span', { className: 'kpi-card__label' }, 'Resueltas'),
        ]),
      ]),
      kpiResueltas,
      el('div', { className: 'kpi-card__meta' }, ['Solicitudes finalizadas']),
    ]),
  ]);

  /* ---- 1. Formulario de Nueva Solicitud de Asistencia ---- */
  const solAlertHost = el('div', {});
  const solTitulo = el('input', {
    type: 'text',
    id: 'usr-sol-titulo',
    name: 'titulo',
    className: 'field-control',
    maxLength: 150,
    placeholder: 'Ej. No puedo acceder al portal corporativo desde mi equipo',
    required: true,
  });
  const solCat = el(
    'select',
    { id: 'usr-sol-cat', name: 'categoriaId', className: 'field-control', required: true },
    [
      el('option', { value: '' }, 'Seleccionar área tecnológica...'),
      ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
    ],
  );
  const solDesc = el('textarea', {
    id: 'usr-sol-desc',
    name: 'descripcion',
    className: 'field-control',
    maxLength: 2000,
    placeholder: 'Describe qué sucede, cuándo comenzó y qué mensaje aparece en pantalla...',
    required: true,
  });
  const solBtn = el('button', { type: 'submit', className: 'btn btn--primary' }, 'Enviar solicitud al equipo');

  const solicitudForm = el(
    'form',
    {
      noValidate: true,
      style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
      onSubmit: async (ev) => {
        ev.preventDefault();
        clearContainer(solAlertHost);
        const payload = {
          titulo: solTitulo.value.trim(),
          categoriaId: Number(solCat.value),
          descripcion: solDesc.value.trim(),
          prioridadId: 2, // El administrador ajustará la prioridad definitiva
          usuarioId: currentUser?.id,
        };
        const errs = [];
        if (!payload.titulo) errs.push({ campo: 'titulo', mensaje: 'Ingresa un título breve del problema.' });
        if (!payload.categoriaId) errs.push({ campo: 'categoriaId', mensaje: 'Selecciona un área tecnológica.' });
        if (!payload.descripcion) errs.push({ campo: 'descripcion', mensaje: 'Describe el problema presentado.' });
        if (errs.length > 0) {
          applyFormErrors(solicitudForm, errs);
          return;
        }

        setBusy(solBtn, true, 'Enviando...');
        try {
          const creado = await irisApi.crearIncidente(payload);
          solTitulo.value = '';
          solCat.value = '';
          solDesc.value = '';
          showToast(`Solicitud #${creado.id} enviada. El equipo administrativo revisará su prioridad y estado.`, 'success');
          await refreshSidebarCounts?.();
          await loadMisSolicitudes();
        } catch (err) {
          if (err instanceof ApiError && err.errors.length > 0) applyFormErrors(solicitudForm, err.errors);
          solAlertHost.appendChild(createAlert({ type: 'error', title: 'No se pudo enviar la solicitud', message: err.message }));
        } finally {
          setBusy(solBtn, false);
        }
      },
    },
    [
      solAlertHost,
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'usr-sol-titulo' }, 'Título del problema *'),
          solTitulo,
          el('span', { className: 'field-error', dataset: { errorFor: 'titulo' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'usr-sol-cat' }, 'Área tecnológica *'),
          solCat,
          el('span', { className: 'field-error', dataset: { errorFor: 'categoriaId' } }),
        ]),
      ]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', for: 'usr-sol-desc' }, 'Descripción del problema *'),
        solDesc,
        el('span', { className: 'field-error', dataset: { errorFor: 'descripcion' } }),
      ]),
      el(
        'p',
        { className: 'field-hint text-justify', style: { margin: 0 } },
        'Tu solicitud se registra automáticamente en estado «Abierto». El administrador asignará la prioridad correspondiente y actualizará su avance hasta resolverla.',
      ),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end' } }, [solBtn]),
    ],
  );

  /* ---- 2. Consulta Directa al Asistente IA en la misma interfaz ---- */
  const iaResultHost = el('div', {});
  const iaSelect = el('select', { id: 'usr-ia-incidente', className: 'field-control' });
  const iaDesc = el('textarea', {
    id: 'usr-ia-desc',
    className: 'field-control',
    maxLength: 2000,
    placeholder: 'Escribe tu duda técnica o selecciona una de tus solicitudes para recibir orientación inmediata...',
  });
  const iaBtn = el('button', { type: 'submit', className: 'btn btn--primary' }, '✦ Consultar Asistente IA');

  iaSelect.addEventListener('change', () => {
    const found = misSolicitudes.find((i) => i.id === Number(iaSelect.value));
    if (found) iaDesc.value = found.descripcion;
  });

  const iaForm = el(
    'form',
    {
      style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
      onSubmit: async (ev) => {
        ev.preventDefault();
        const incId = Number(iaSelect.value);
        const text = iaDesc.value.trim();
        clearContainer(iaResultHost);
        if (!incId) {
          iaResultHost.appendChild(
            createAlert({
              type: 'warning',
              title: 'Registra o selecciona una solicitud primero',
              message: 'Envía una solicitud en el panel izquierdo para asociar tu consulta con el Asistente Inteligente.',
            }),
          );
          return;
        }
        if (!text) {
          iaResultHost.appendChild(
            createAlert({
              type: 'warning',
              title: 'Describe tu consulta',
              message: 'Ingresa los síntomas o detalles del inconveniente antes de consultar al asistente.',
            }),
          );
          return;
        }

        iaResultHost.appendChild(createSkeletonBlock({ rows: 3, label: 'Buscando orientación verificada...' }));
        setBusy(iaBtn, true, 'Consultando...');
        try {
          const resp = await irisApi.pedirAsistencia(incId, text);
          clearContainer(iaResultHost);
          if (resp.estado === 'Sin resultados') {
            iaResultHost.appendChild(
              createAlert({
                type: 'warning',
                title: 'Sin guías coincidentes por el momento',
                message: resp.mensaje || 'No encontramos una guía verificada exacta para este caso; el equipo de soporte dará seguimiento a tu solicitud.',
              }),
            );
          } else {
            const pasos = Array.isArray(resp.pasos) ? resp.pasos : [];
            const fuentes = Array.isArray(resp.fuentes) ? resp.fuentes : [];
            iaResultHost.appendChild(
              el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.75rem' } }, [
                el('div', { className: 'detail-block' }, [
                  el('h4', {}, 'Orientación recomendada'),
                  el('p', { className: 'text-justify', textContent: resp.solucion || '—' }),
                ]),
                pasos.length > 0
                  ? el('div', { className: 'detail-block' }, [
                      el('h4', {}, 'Pasos sugeridos'),
                      el('ol', { className: 'rag-steps' }, pasos.map((p) => el('li', { className: 'text-justify', textContent: p }))),
                    ])
                  : null,
                fuentes.length > 0
                  ? el('div', { className: 'detail-block' }, [
                      el('h4', {}, `Guías verificadas (${fuentes.length})`),
                      el(
                        'div',
                        { className: 'source-list' },
                        fuentes.map((f, idx) =>
                          el('div', { className: 'source-item' }, [
                            el('span', { textContent: `[${idx + 1}] ${f.titulo}` }),
                            el('span', { className: 'hud-badge hud-badge--open' }, `${(Number(f.similitud || 0) * 100).toFixed(0)}%`),
                          ]),
                        ),
                      ),
                    ])
                  : null,
              ]),
            );
          }
        } catch (err) {
          clearContainer(iaResultHost);
          iaResultHost.appendChild(createAlert({ type: 'error', title: 'Asistente no disponible', message: err.message }));
        } finally {
          setBusy(iaBtn, false);
        }
      },
    },
    [
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', for: 'usr-ia-incidente' }, 'Solicitud asociada'),
        iaSelect,
      ]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', for: 'usr-ia-desc' }, 'Consulta directa al asistente *'),
        iaDesc,
      ]),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end' } }, [iaBtn]),
      iaResultHost,
    ],
  );

  /* ---- 3. Tabla de Seguimiento de Mis Solicitudes (solo lectura de estado) ---- */
  const tableHost = el('div', {});

  function renderSolicitudesTable() {
    clearContainer(tableHost);
    const activos = misSolicitudes.filter((i) => i.estado?.nombre === 'Abierto' || i.estado?.nombre === 'En progreso').length;
    const resueltos = misSolicitudes.filter((i) => i.estado?.nombre === 'Resuelto' || i.estado?.nombre === 'Cerrado').length;
    animateCounter(kpiTotal, misSolicitudes.length);
    animateCounter(kpiActivas, activos);
    animateCounter(kpiResueltas, resueltos);

    clearContainer(iaSelect);
    iaSelect.appendChild(el('option', { value: '' }, 'Seleccionar una de mis solicitudes...'));
    for (const inc of misSolicitudes) {
      iaSelect.appendChild(el('option', { value: String(inc.id) }, `#${inc.id} · ${inc.titulo}`));
    }
    if (misSolicitudes.length > 0 && !iaSelect.value) {
      iaSelect.value = String(misSolicitudes[0].id);
      iaDesc.value = misSolicitudes[0].descripcion;
    }

    tableHost.appendChild(
      createDataTable({
        caption: 'Estado de mis solicitudes enviadas',
        rows: misSolicitudes,
        emptyTitle: 'Aún no has enviado solicitudes',
        emptyMessage: 'Utiliza el formulario superior para reportar un inconveniente a tu área de soporte.',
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
          { key: 'estado', label: 'Estado actual', render: (r) => createStatusBadge(r.estado?.nombre) },
          { key: 'fechaCreacion', label: 'Enviado', render: (r) => el('span', { className: 'field-hint', textContent: formatDateTime(r.fechaCreacion) }) },
        ],
      }),
    );
  }

  async function loadMisSolicitudes() {
    clearContainer(tableHost);
    tableHost.appendChild(createSkeletonBlock({ rows: 4, label: 'Cargando tus solicitudes...' }));
    try {
      const todos = await irisApi.listarIncidentes();
      misSolicitudes = Array.isArray(todos)
        ? todos.filter((i) => !i.responsable?.id || i.responsable.id === currentUser?.id)
        : [];
      renderSolicitudesTable();
    } catch (err) {
      clearContainer(tableHost);
      tableHost.appendChild(createAlert({ type: 'error', title: 'No se pudieron cargar tus solicitudes', message: err.message }));
    }
  }

  /* ---- 4. Compartir Incidente como Sugerencia de Guía al Panel del Admin ---- */
  const guiaAlertHost = el('div', {});
  const gTitulo = el('input', { type: 'text', name: 'titulo', className: 'field-control', maxLength: 150, placeholder: 'Ej. Recuperar acceso tras bloqueo de credenciales', required: true });
  const gCat = el(
    'select',
    { name: 'categoriaId', className: 'field-control', required: true },
    [
      el('option', { value: '' }, 'Seleccionar área tecnológica...'),
      ...(catalogos?.categorias || []).map((c) => el('option', { value: String(c.id) }, c.nombre)),
    ],
  );
  const gProblema = el('textarea', { name: 'problema', className: 'field-control', style: { minHeight: '72px' }, placeholder: 'Descripción del problema ocurrido...', required: true });
  const gSintomas = el('textarea', { name: 'sintomas', className: 'field-control', style: { minHeight: '72px' }, placeholder: 'Síntomas más frecuentes observados...', required: true });
  const gCausa = el('textarea', { name: 'causa', className: 'field-control', style: { minHeight: '72px' }, placeholder: 'Causa identificada...', required: true });
  const gSolucion = el('textarea', { name: 'solucion', className: 'field-control', style: { minHeight: '84px' }, placeholder: 'Solución aplicada paso a paso...', required: true });
  const gBtn = el('button', { type: 'submit', className: 'btn btn--secondary' }, 'Enviar sugerencia al administrador');

  const guiaForm = el(
    'form',
    {
      noValidate: true,
      style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
      onSubmit: async (ev) => {
        ev.preventDefault();
        clearContainer(guiaAlertHost);
        const payload = {
          titulo: gTitulo.value.trim(),
          categoriaId: Number(gCat.value),
          problema: gProblema.value.trim(),
          sintomas: gSintomas.value.trim(),
          causa: gCausa.value.trim(),
          solucion: gSolucion.value.trim(),
        };
        const errs = [];
        if (!payload.titulo) errs.push({ campo: 'titulo', mensaje: 'Ingresa un título para la guía.' });
        if (!payload.categoriaId) errs.push({ campo: 'categoriaId', mensaje: 'Selecciona un área tecnológica.' });
        if (!payload.problema) errs.push({ campo: 'problema', mensaje: 'Describe el problema.' });
        if (!payload.sintomas) errs.push({ campo: 'sintomas', mensaje: 'Indica los síntomas frecuentes.' });
        if (!payload.causa) errs.push({ campo: 'causa', mensaje: 'Indica la causa identificada.' });
        if (!payload.solucion) errs.push({ campo: 'solucion', mensaje: 'Detalla la solución aplicada.' });
        if (errs.length > 0) {
          applyFormErrors(guiaForm, errs);
          return;
        }

        setBusy(gBtn, true, 'Enviando sugerencia...');
        try {
          await irisApi.crearArticulo(payload);
          gTitulo.value = '';
          gCat.value = '';
          gProblema.value = '';
          gSintomas.value = '';
          gCausa.value = '';
          gSolucion.value = '';
          showToast('Sugerencia de guía enviada al panel del administrador para su aprobación.', 'success');
          await refreshSidebarCounts?.();
        } catch (err) {
          if (err instanceof ApiError && err.errors.length > 0) applyFormErrors(guiaForm, err.errors);
          guiaAlertHost.appendChild(createAlert({ type: 'error', title: 'No se pudo enviar la sugerencia', message: err.message }));
        } finally {
          setBusy(gBtn, false);
        }
      },
    },
    [
      guiaAlertHost,
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label' }, 'Título de la guía *'),
          gTitulo,
          el('span', { className: 'field-error', dataset: { errorFor: 'titulo' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label' }, 'Área tecnológica *'),
          gCat,
          el('span', { className: 'field-error', dataset: { errorFor: 'categoriaId' } }),
        ]),
      ]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label' }, 'Descripción del problema *'),
        gProblema,
        el('span', { className: 'field-error', dataset: { errorFor: 'problema' } }),
      ]),
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label' }, 'Síntomas más frecuentes *'),
          gSintomas,
          el('span', { className: 'field-error', dataset: { errorFor: 'sintomas' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label' }, 'Causa identificada *'),
          gCausa,
          el('span', { className: 'field-error', dataset: { errorFor: 'causa' } }),
        ]),
      ]),
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label' }, 'Solución aplicada *'),
        gSolucion,
        el('span', { className: 'field-error', dataset: { errorFor: 'solucion' } }),
      ]),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end' } }, [gBtn]),
    ],
  );

  /* ---- Ensamblado del Panel del Usuario ---- */
  const topSplit = el('div', { className: 'rag-layout' }, [
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Solicitar Asistencia al Equipo'),
          el(
            'p',
            { className: 'section-header__desc text-justify' },
            'Reporta un incidente indicando título, área tecnológica y descripción detallada. Podrás seguir su estado en tiempo real desde la tabla inferior.',
          ),
        ]),
      ]),
      solicitudForm,
    ]),
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Consulta Directa al Asistente IA'),
          el(
            'p',
            { className: 'section-header__desc text-justify' },
            'Obtén orientación inmediata fundamentada en soluciones aprobadas de tu organización mientras el equipo revisa tu caso.',
          ),
        ]),
      ]),
      iaForm,
    ]),
  ]);

  const statusPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Estado de Mis Solicitudes'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Consulta el avance de cada reporte enviado. Los cambios de estado y prioridad son gestionados directamente por el administrador de soporte.',
        ),
      ]),
    ]),
    tableHost,
  ]);

  const shareGuidePanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Compartir Incidente como Guía de Conocimiento'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Si resolviste un caso en tu área tecnológica, documenta sus síntomas, causa y solución para enviarlo al panel del administrador, quien aprobará o declinará su incorporación.',
        ),
      ]),
    ]),
    guiaForm,
  ]);

  container.appendChild(kpiRow);
  container.appendChild(topSplit);
  container.appendChild(statusPanel);
  container.appendChild(shareGuidePanel);

  await loadMisSolicitudes();
}
