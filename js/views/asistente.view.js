/**
 * IRIS · Vista de Asistente Inteligente RAG, Historial y Calificación (RF04 · RF05 · RF08)
 * Consume exclusivamente Express: POST /incidentes/:id/asistencia, GET /incidentes/:id/consultas, POST /respuestas/:id/calificacion.
 */

import { isDemoModeEnabled } from '../config.js';
import { irisApi } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  createSkeletonBlock,
  createStatusBadge,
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
    placeholder: 'Comentario opcional de utilidad (máx. 500 caracteres)...',
    value: initialRating?.comentario || '',
  });
  const saveBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      disabled: selectedScore < 1,
    },
    initialRating ? 'Actualizar calificación' : 'Enviar calificación',
  );

  const starButtons = [1, 2, 3, 4, 5].map((score) => {
    const btn = el(
      'button',
      {
        type: 'button',
        className: `star-btn ${score <= selectedScore ? 'is-selected' : ''}`,
        'aria-label': `Calificar con ${score} de 5`,
        title: `${score} / 5`,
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
      showToast(`Calificación (${calificacion.puntuacion}/5) guardada en base de datos.`, 'success');
      onRated?.(calificacion);
    } catch (err) {
      showToast(err.message || 'No se pudo guardar la calificación.', 'error');
    } finally {
      setBusy(saveBtn, false);
    }
  });

  return el('div', { className: 'detail-block', style: { marginTop: '0.65rem' } }, [
    el('h4', {}, 'Evaluación de Utilidad Técnica (1 a 5 · RF08)'),
    el('div', { style: { display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.35rem' } }, [
      el('div', { className: 'star-group', role: 'group', 'aria-label': 'Puntuación de 1 a 5' }, starButtons),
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
      title: 'Ausencia de respaldo suficiente en la Base de Conocimiento (HU07 · RNF04)',
      message:
        data.mensaje ||
        'Ningún artículo activo y verificado superó el umbral de similitud configurado. El sistema se abstiene de inventar soluciones.',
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
      el('h4', {}, 'Solución Técnica Fundamentada'),
      el('p', { textContent: data.solucion || '—' }),
    ]),
    pasosList.length > 0
      ? el('div', { className: 'detail-block' }, [
          el('h4', {}, 'Pasos Recomendados'),
          el(
            'ol',
            { className: 'rag-steps' },
            pasosList.map((paso) => el('li', { textContent: paso })),
          ),
        ])
      : null,
    el('div', { className: 'detail-block' }, [
      el('h4', {}, `Fuentes Activas y Verificadas Recuperadas (${fuentesList.length})`),
      fuentesList.length === 0
        ? el('p', { className: 'field-hint' }, 'Sin fuentes asociadas.')
        : el(
            'div',
            { className: 'source-list' },
            fuentesList.map((f, idx) =>
              el('div', { className: 'source-item' }, [
                el('span', {}, [
                  el('strong', { textContent: `[${idx + 1}] KB-${f.articuloId} · ` }),
                  el('span', { textContent: f.titulo || `Artículo #${f.articuloId}` }),
                ]),
                el(
                  'span',
                  { className: 'hud-badge hud-badge--open' },
                  `Similitud: ${(Number(f.similitud || 0) * 100).toFixed(1)}%`,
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
  { query = {}, openApiConfigModal, enableDemoAndReload, disableDemoAndReload },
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
    placeholder: 'Selecciona un incidente o ajusta la descripción técnica a consultar en Qdrant/RAG...',
  });

  const askBtn = el(
    'button',
    {
      type: 'submit',
      className: 'btn btn--primary',
      disabled: true,
    },
    '✦ Generar Orientación Fundamentada',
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
        el('p', { className: 'field-hint' }, 'Selecciona un incidente para consultar su historial de asistencias IA.'),
      );
      return;
    }

    historyHost.appendChild(createSkeletonBlock({ rows: 3, label: 'Cargando historial de consultas IA...' }));
    try {
      const consultas = await irisApi.listarConsultasIncidente(selectedIncidenteId);
      clearContainer(historyHost);

      if (!Array.isArray(consultas) || consultas.length === 0) {
        historyHost.appendChild(
          el('div', { className: 'hud-empty-state' }, [
            el('div', { className: 'hud-empty-state__icon', 'aria-hidden': 'true' }, '✦'),
            el('h3', { className: 'hud-empty-state__title' }, 'Sin asistencias previas en este incidente'),
            el(
              'p',
              { className: 'hud-empty-state__desc' },
              'Ejecuta una consulta inteligente a la izquierda para registrar orientación técnica y fuentes.',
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
          el('p', { style: { fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }, textContent: `"${c.descripcion}"` }),
          c.estado === 'Error'
            ? createAlert({
                type: 'error',
                title: 'Fallo controlado del servicio externo',
                message: c.mensajeError || 'El servicio de asistencia no estuvo disponible.',
              })
            : null,
          c.estado === 'Sin resultados'
            ? el('p', { className: 'field-hint' }, 'Sin artículos verificados que superaran el umbral de similitud.')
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
          title: 'No se pudo obtener el historial del incidente',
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
            label: 'Generando embedding, consultando Qdrant y validando fuentes activas en MySQL...',
          }),
        );
        setBusy(askBtn, true, 'Consultando RAG vía Express...');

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
              title: 'Consulta registrada con error controlado (RNF03)',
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
        el('label', { className: 'field-label', for: 'rag-incidente-select' }, '1. Incidente Objetivo *'),
        selectIncidente,
      ]),
      el('div', { className: 'field-group', style: { marginTop: '0.85rem' } }, [
        el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, [
          el('label', { className: 'field-label', for: 'rag-descripcion' }, '2. Descripción Técnica para Búsqueda Semántica *'),
          charHint,
        ]),
        descInput,
        el(
          'span',
          { className: 'field-hint' },
          'RNF02/HU07: Una descripción vacía deshabilita el botón y nunca ejecuta el flujo inteligente.',
        ),
      ]),
      el('div', { style: { marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' } }, [askBtn]),
    ],
  );

  const leftPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Consulta Semántica y Orientación RAG'),
        el(
          'p',
          { className: 'section-header__desc' },
          'Express valida la entrada, invoca n8n → Qdrant → Gemini y revalida cada fuente activa y verificada en MySQL.',
        ),
      ]),
    ]),
    form,
    el('div', { style: { marginTop: '1.1rem' } }, [resultHost]),
  ]);

  const rightPanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Historial de Asistencias del Incidente'),
        el('p', { className: 'section-header__desc' }, 'Trazabilidad de estados (Respondida, Sin resultados, Error) y calificación 1–5.'),
      ]),
    ]),
    historyHost,
  ]);

  container.appendChild(alertHost);
  container.appendChild(el('div', { className: 'rag-layout' }, [leftPanel, rightPanel]));

  if (isDemoModeEnabled()) {
    alertHost.appendChild(
      createAlert({
        type: 'warning',
        title: 'Modo Simulación Local activo',
        message: 'El asistente simula localmente la recuperación sobre los 25 artículos verificados de la semilla.',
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
    incidentes = await irisApi.listarIncidentes();
    clearContainer(selectIncidente);
    selectIncidente.appendChild(el('option', { value: '' }, 'Seleccionar un incidente registrado...'));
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
    const actions = [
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
        title: 'No se pudieron cargar los incidentes para el Asistente IA',
        message: err.message,
        actions,
      }),
    );
  }
}
