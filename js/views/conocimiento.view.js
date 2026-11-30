/**
 * Vista Base de Base de Conocimiento (INC-12 · Conectada a CRUD completo en INC-20)
 */
import { el, createDataTable } from '../ui.js';

export async function renderConocimientoView(container) {
  container.appendChild(
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Base de Conocimiento (Base INC-12)'),
          el('p', { className: 'section-header__desc' }, 'Estructura base para administración de artículos activos y verificados (/api/v1/articulos).'),
        ]),
      ]),
      createDataTable({
        columns: [
          { key: 'id', label: 'ID' },
          { key: 'titulo', label: 'Artículo' },
          { key: 'categoria', label: 'Categoría' },
          { key: 'estado', label: 'Elegibilidad RAG' },
        ],
        rows: [],
        emptyTitle: 'Vista base de conocimiento preparada',
        emptyMessage: 'El listado, formulario de creación/edición y verificación se conectan en INC-20.',
      }),
    ]),
  );
}
