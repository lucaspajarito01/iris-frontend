/**
 * Vista Base del Asistente Inteligente IA (INC-12)
 */
import { el, createAlert } from '../ui.js';

export async function renderAsistenteView(container) {
  container.appendChild(
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Asistente Inteligente RAG (Base INC-12)'),
          el('p', { className: 'section-header__desc' }, 'Orientación técnica fundamentada exclusivamente en fuentes activas y verificadas.'),
        ]),
      ]),
      createAlert({
        type: 'info',
        title: 'Arquitectura segura Frontend → Express',
        message: 'Las consultas se enviarán únicamente a POST /api/v1/incidentes/:id/asistencia sin exponer n8n ni Qdrant.',
      }),
    ]),
  );
}
