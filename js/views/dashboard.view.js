/**
 * Vista Base de Dashboard Analítico (INC-12 · Esqueleto base reemplazado en INC-24)
 */
import { el, createAlert } from '../ui.js';

export async function renderDashboardView(container, { navigateTo }) {
  container.appendChild(
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Panel Analítico de Incidentes (Base INC-12)'),
          el('p', { className: 'section-header__desc' }, 'Estructura base lista para integrar indicadores SQL y gráficos interactivos JS (RF07).'),
        ]),
        el(
          'button',
          {
            type: 'button',
            className: 'btn btn--secondary btn--sm',
            onClick: () => navigateTo('#/incidentes'),
          },
          'Ir a Incidentes →',
        ),
      ]),
      createAlert({
        type: 'info',
        title: 'Módulo base inicializado',
        message: 'Navegación responsive, cliente HTTP api.js y componentes reutilizables operativos.',
      }),
    ]),
  );
}
