/**
 * IRIS · Asistente Inteligente de Diagnóstico, Historial y Evaluación (Interfaz Ejecutiva)
 */

import { irisApi } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  createSkeletonBlock,
  createStatusBadge,
  createIcon,
  formatDateTime,
  setBusy,
  showToast,
} from '../ui.js';

function createRatingWidget(respuestaId, initialRating = null, onRated = null) {
  let selectedScore = initialRating?.puntuacion || 0;
  const commentInput = el('input', {
    type: 'text',
    className: 'field-control',
    maxLength: 500,
    placeholder: 'Agrega un comentario opcional sobre la utilidad de esta guía...',
    value: initialRating?.comentario || '',
  });
  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      disabled: selectedScore < 1,
    },
    initialRating ? 'Actualizar valoración' : 'Guardar valoración',
  );

  const starButtons = [1, 2, 3, 4, 5].map((score) => {
    const btn = el(
      'button',
      {
        type: 'button',
        className: `star-btn ${score <= selectedScore ? 'is-selected' : ''}`,
        'aria-label': `Calificar con ${score} de 5 estrellas`,
        title: `${score} de 5 estrellas`,
        onClick: () => {
          selectedScore = score;
          saveBtn.disabled = false;
          starButtons.forEach((b, idx) => b.classList.toggle('is-selected', idx + 1 <= selectedScore));
        },
      },
      '★',
    );
    return btn;
  });

  saveBtn.addEventListener('click', async () => {
    if (selectedScore < 1 || selectedScore > 5) return;
    setBusy(saveBtn, true, 'Guardando...');
    try {
      const calificacion = await irisApi.calificarRespuesta(respuestaId, {
        puntuacion: selectedScore,
        comentario: commentInput.value.trim() || null,
      });
      showToast(`Valoración registrada (${calificacion.puntuacion}/5 estrellas).`, 'success');
      onRated?.(calificacion);
    } catch (err) {
      showToast(err.message || 'No fue posible registrar la valoración.', 'error');
    } finally {
      setBusy(saveBtn, false);
    }
  });

  return el('div', { className: 'detail-block', style: { marginTop: '0.65rem' } }, [
    el('h4', {}, '¿Qué tan útil resultó esta orientación?'),
    el('div', { style: { display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.4rem' } }, [
      el('div', { className: 'star-group', role: 'group', 'aria-label': 'Valoración de 1 a 5 estrellas' }, starButtons),
      el('div', { style: { flex: '1', minWidth: '200px' } }, [commentInput]),
      saveBtn,
    ]),
  ]);
}

function renderRagResponseCard(data, { onRated } = {}) {
  if (!data) return null;

  if (data.estado === 'Sin resultados') {
    return createAlert({
      type: 'warning',
      title: 'Sin coincidencias suficientes en la Base de Conocimiento',
      message:
        data.mensaje ||
        'Por el momento no existe ninguna guía aprobada que coincida con suficiente precisión con este problema. Para evitar recomendaciones imprecisas, se recomienda escalar el caso a un especialista y documentar la solución una vez resuelto.',
    });
  }

  const pasosList = Array.isArray(data.pasos) ? data.pasos : [];
  const fuentesList = Array.isArray(data.fuentes) ? data.fuentes : [];

  return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' } }, [
    el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' } }, [
      createStatusBadge(data.estado || 'Respondida'),
      data.mensaje ? el('span', { className: 'field-hint', textContent: data.mensaje }) : null,
    ]),
    el('div', { className: 'detail-block' }, [
      el('h4', {}, 'Orientación recomendada'),
      el('p', { className: 'text-justify', textContent: data.solucion || '—' }),
    ]),
    pasosList.length > 0
      ? el('div', { className: 'detail-block' }, [
          el('h4', {}, 'Pasos sugeridos de atención'),
          el(
            'ol',
            { className: 'rag-steps' },
            pasosList.map((paso) => el('li', { className: 'text-justify', textContent: paso })),
          ),
        ])
      : null,
    el('div', { className: 'detail-block' }, [
      el('h4', {}, `Guías verificadas de respaldo (${fuentesList.length})`),
      fuentesList.length === 0
        ? el('p', { className: 'field-hint' }, 'Sin guías de referencia asociadas.')
        : el(
            'div',
            { className: 'source-list' },
            fuentesList.map((f, idx) =>
              el('div', { className: 'source-item' }, [
                el('span', {}, [
                  el('strong', { textContent: `[${idx + 1}] KB-${f.articuloId} · ` }),
                  el('span', { textContent: f.titulo || `Guía #${f.articuloId}` }),
                ]),
                el(
                  'span',
                  { className: 'hud-badge hud-badge--open' },
                  `Coincidencia: ${(Number(f.similitud || 0) * 100).toFixed(1)}%`,
                ),
              ]),
            ),
          ),
    ]),
    data.respuestaId ? createRatingWidget(data.respuestaId, data.calificacion || null, onRated) : null,
  ]);
}

export async function renderAsistenteView(
  container,
  { query = {} },
) {
  const alertHost = el('div', {});
  const resultHost = el('div', {});
  const historyHost = el('div', {});

  let incidentes = [];
  let selectedIncidenteId = query.incidenteId ? Number(query.incidenteId) : null;

  const selectIncidente = el('select', {
    id: 'rag-incidente-select',
    className: 'field-control',
  });

  const charHint = el('span', { className: 'field-hint' }, '0 / 2000 caracteres');
  const descInput = el('textarea', {
    id: 'rag-descripcion',
    className: 'field-control',
    maxLength: 2000,
    placeholder: 'Selecciona un caso registrado o detalla los síntomas observados para buscar soluciones verificadas...',
  });

  const askBtn = el(
    'button',
    {
      type: 'submit',
      className: 'btn btn--primary',
      disabled: true,
    },
    '✦ Solicitar orientación',
  );

  function syncButtonState() {
    const trimmed = descInput.value.trim();
    charHint.textContent = `${descInput.value.length} / 2000 caracteres`;
    askBtn.disabled = !selectedIncidenteId || trimmed.length === 0;
  }

  descInput.addEventListener('input', syncButtonState);

  async function loadHistorial() {
    clearContainer(historyHost);
    if (!selectedIncidenteId) {
      historyHost.appendChild(
        el('p', { className: 'field-hint text-justify' }, 'Selecciona un caso para visualizar las consultas previas y sus valoraciones.'),
      );
      return;
    }

    historyHost.appendChild(createSkeletonBlock({ rows: 3, label: 'Consultando historial de asistencia...' }));
    try {
      const consultas = await irisApi.listarConsultasIncidente(selectedIncidenteId);
      clearContainer(historyHost);

      if (!Array.isArray(consultas) || consultas.length === 0) {
        historyHost.appendChild(
          el('div', { className: 'hud-empty-state' }, [
            el('div', { className: 'hud-empty-state__icon', 'aria-hidden': 'true' }, [createIcon('spark', 24)]),
            el('h3', { className: 'hud-empty-state__title' }, 'Aún no hay consultas para este caso'),
            el(
              'p',
              { className: 'hud-empty-state__desc' },
              'Utiliza el panel izquierdo para buscar guías similares y obtener pasos recomendados de solución.',
            ),
          ]),
        );
        return;
      }

      const listWrap = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' } });
      for (const c of consultas) {
        const card = el('article', { className: 'detail-block' }, [
          el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.45rem' } }, [
            el('span', { className: 'cell-id', textContent: `Consulta #${c.id} · ${formatDateTime(c.fechaCreacion)}` }),
            createStatusBadge(c.estado),
          ]),
          el('p', { className: 'text-justify', style: { fontSize: '0.83rem', color: 'var(--text-muted)', marginBottom: '0.55rem' }, textContent: `«${c.descripcion}»` }),
          c.estado === 'Error'
            ? createAlert({
                type: 'error',
                title: 'Asistencia no completada',
                message: c.mensajeError || 'El servicio de orientación no pudo completar el análisis en ese intento.',
              })
            : null,
          c.estado === 'Sin resultados'
            ? el('p', { className: 'field-hint text-justify' }, 'No se encontraron guías aprobadas con coincidencia suficiente.')
            : null,
          c.respuesta
            ? renderRagResponseCard(
                {
                  estado: c.estado,
                  respuestaId: c.respuesta.id,
                  solucion: c.respuesta.solucion,
                  pasos: c.respuesta.pasos,
                  fuentes: c.respuesta.fuentes,
                  mensaje: c.respuesta.mensaje,
                  calificacion: c.respuesta.calificacion,
                },
                { onRated: () => loadHistorial() },
              )
            : null,
        ]);
        listWrap.appendChild(card);
      }
      historyHost.appendChild(listWrap);
    } catch (err) {
      clearContainer(historyHost);
      historyHost.appendChild(
        createAlert({
          type: 'error',
          title: 'No se pudo cargar el historial',
          message: err.message,
        }),
      );
    }
  }

  selectIncidente.addEventListener('change', () => {
    selectedIncidenteId = Number(selectIncidente.value) || null;
    const found = incidentes.find((i) => i.id === selectedIncidenteId);
    if (found) {
      descInput.value = found.descripcion;
    }
    clearContainer(resultHost);
    syncButtonState();
    loadHistorial();
  });

  const form = el(
    'form',
    {
      onSubmit: async (ev) => {
        ev.preventDefault();
        const cleanDesc = descInput.value.trim();
        if (!selectedIncidenteId || !cleanDesc) return;

        clearContainer(resultHost);
        resultHost.appendChild(
          createSkeletonBlock({
            rows: 4,
            label: 'Analizando el caso y buscando soluciones verificadas...',
          }),
        );
        setBusy(askBtn, true, 'Analizando caso...');

        try {
          const respuesta = await irisApi.pedirAsistencia(selectedIncidenteId, cleanDesc);
          clearContainer(resultHost);
          resultHost.appendChild(
            renderRagResponseCard(respuesta, {
              onRated: () => loadHistorial(),
            }),
          );
          await loadHistorial();
        } catch (err) {
          clearContainer(resultHost);
          resultHost.appendChild(
            createAlert({
              type: 'error',
              title: 'No fue posible generar la orientación en este momento',
              message: err.message,
            }),
          );
          await loadHistorial();
        } finally {
          setBusy(askBtn, false);
          syncButtonState();
        }
      },
    },
    [
      el('div', { className: 'field-group' }, [
        el('label', { className: 'field-label', for: 'rag-incidente-select' }, 'Caso de soporte a analizar *'),
        selectIncidente,
      ]),
      el('div', { className: 'field-group', style: { marginTop: '0.85rem' } }, [
        el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
          el('label', { className: 'field-label', for: 'rag-descripcion' }, 'Detalle de síntomas y contexto *'),
          charHint,
        ]),
        descInput,
        el(
          'span',
          { className: 'field-hint text-justify' },
          'El asistente redacta recomendaciones fundamentadas únicamente en artículos aprobados de tu organización, sin inventar procedimientos cuando no existe respaldo.',
        ),
      ]),
      el('div', { style: { marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' } }, [askBtn]),
    ],
  );

  const leftPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Consulta Inteligente y Orientación Verificada'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Selecciona un incidente para comparar su descripción con la biblioteca de soluciones verificadas y recibir una guía estructurada paso a paso.',
        ),
      ]),
    ]),
    form,
    el('div', { style: { marginTop: '1.1rem' } }, [resultHost]),
  ]);

  const rightPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Historial de Consultas del Caso'),
        el('p', { className: 'section-header__desc text-justify' }, 'Revisa las recomendaciones generadas anteriormente para este incidente y califica su efectividad.'),
      ]),
    ]),
    historyHost,
  ]);

  container.appendChild(alertHost);
  container.appendChild(el('div', { className: 'rag-layout' }, [leftPanel, rightPanel]));

  try {
    incidentes = await irisApi.listarIncidentes();
    clearContainer(selectIncidente);
    selectIncidente.appendChild(el('option', { value: '' }, 'Seleccionar un incidente...'));
    for (const inc of incidentes) {
      selectIncidente.appendChild(
        el(
          'option',
          { value: String(inc.id), selected: inc.id === selectedIncidenteId },
          `#${inc.id} · [${inc.categoria?.nombre}] ${inc.titulo}`,
        ),
      );
    }

    if (!selectedIncidenteId && incidentes.length > 0) {
      selectedIncidenteId = incidentes[0].id;
      selectIncidente.value = String(selectedIncidenteId);
    }

    const activeInc = incidentes.find((i) => i.id === selectedIncidenteId);
    if (activeInc) {
      descInput.value = activeInc.descripcion;
    }
    syncButtonState();
    await loadHistorial();
  } catch (err) {
    alertHost.appendChild(
      createAlert({
        type: 'error',
        title: 'No se pudieron cargar los casos disponibles',
        message: err.message,
      }),
    );
  }
}
