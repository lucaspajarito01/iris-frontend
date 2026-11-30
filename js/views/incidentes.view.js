/**
 * Vista Base de Gestión de Incidentes (INC-12 · Conectada a CRUD completo en INC-20)
 */
import { el, createDataTable } from '../ui.js';

export async function renderIncidentesView(container) {
  container.appendChild(
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Gestión de Incidentes (Base INC-12)'),
          el('p', { className: 'section-header__desc' }, 'Estructura tabular y contenedor de filtros listos para integración con /api/v1/incidentes.'),
        ]),
      ]),
      createDataTable({
        columns: [
          { key: 'id', label: 'ID' },
          { key: 'titulo', label: 'Título' },
          { key: 'categoria', label: 'Categoría' },
          { key: 'prioridad', label: 'Prioridad' },
          { key: 'estado', label: 'Estado' },
        ],
        rows: [],
        emptyTitle: 'Vista base de incidentes preparada',
        emptyMessage: 'Los filtros reactivos, creación y cambio de estado se conectan en INC-20.',
      }),
    ]),
  );
}
