/**
 * IRIS · Motor de Gráficos Interactivos en JavaScript Puro + SVG (INC-24 · RF07 · HU09)
 * 4 visualizaciones interactivas con soporte de teclado, tooltips accesibles (role="status")
 * y endurecimiento numérico contra NaN / Infinity / XSS, fieles a la paleta futurista oficial.
 */

import { PALETTE } from './config.js';
import { el, svgEl } from './ui.js';

function safeNonNeg(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function niceCeiling(maxValue, fallback = 10) {
  const safeMax = safeNonNeg(maxValue);
  const base = Math.max(safeNonNeg(fallback), safeMax);
  const raw = base * 1.12;
  if (!Number.isFinite(raw)) return safeMax || fallback;
  if (raw <= 10) return Math.max(1, Math.ceil(raw));
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = mag / 2;
  const ceiled = Math.ceil(raw / step) * step;
  return Number.isFinite(ceiled) ? ceiled : safeMax;
}

/* ==========================================================================
   1. Gráfico de Barras Interactivas: Incidentes por Categoría (Frecuencia + %)
   ========================================================================== */
export function createCategoryBarChart(items = [], { onSelectCategory = null } = {}) {
  const safeItems = Array.isArray(items)
    ? items.map((x) => ({
        categoriaId: x?.categoriaId,
        categoria: String(x?.categoria || 'Categoría'),
        total: safeNonNeg(x?.total),
        porcentaje: safeNonNeg(x?.porcentaje),
      }))
    : [];

  const tooltip = el('div', { className: 'chart-tooltip', role: 'status', 'aria-live': 'polite' });

  const width = 620;
  const rowH = 44;
  const padTop = 18;
  const padBottom = 20;
  const padLeft = 152;
  const padRight = 98;
  const plotW = width - padLeft - padRight;
  const height = Math.max(180, padTop + padBottom + Math.max(1, safeItems.length) * rowH);

  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Gráfico de barras de incidentes por categoría con frecuencia y porcentaje',
  });
  svg.appendChild(svgEl('title', {}, 'Incidentes por Categoría'));

  const totalSum = safeItems.reduce((s, x) => s + x.total, 0);
  if (safeItems.length === 0 || totalSum === 0) {
    svg.appendChild(
      svgEl(
        'text',
        {
          x: width / 2,
          y: height / 2,
          'text-anchor': 'middle',
          fill: PALETTE.MIST,
          'font-size': '13',
        },
        'Sin incidentes registrados en este filtro para graficar por categoría.',
      ),
    );
    tooltip.textContent = 'Sin datos en el rango seleccionado.';
  } else {
    const maxVal = niceCeiling(Math.max(...safeItems.map((i) => i.total)), 5);

    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', { id: 'irisBarGrad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': PALETTE.STEEL }));
    grad.appendChild(svgEl('stop', { offset: '65%', 'stop-color': PALETTE.MIST }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': PALETTE.ICE }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    safeItems.forEach((item, idx) => {
      const yCenter = padTop + idx * rowH + rowH / 2;
      const barH = 20;
      const barY = yCenter - barH / 2;
      const barW = Math.max(item.total > 0 ? 4 : 0, Number(((item.total / maxVal) * plotW).toFixed(2)));

      // Pista de fondo (#253745)
      svg.appendChild(
        svgEl('rect', {
          x: padLeft,
          y: barY,
          width: plotW,
          height: barH,
          rx: 5,
          fill: PALETTE.SLATE_DARK,
          opacity: '0.65',
        }),
      );

      // Barra activa
      const rect = svgEl('rect', {
        x: padLeft,
        y: barY,
        width: barW,
        height: barH,
        rx: 5,
        fill: 'url(#irisBarGrad)',
      });
      svg.appendChild(rect);

      // Etiqueta izquierda
      svg.appendChild(
        svgEl(
          'text',
          {
            x: padLeft - 12,
            y: yCenter + 4,
            'text-anchor': 'end',
            fill: PALETTE.ICE,
            'font-size': '12.5',
            'font-weight': '600',
          },
          item.categoria.length > 20 ? `${item.categoria.slice(0, 19)}…` : item.categoria,
        ),
      );

      // Valor derecho (frecuencia + porcentaje)
      svg.appendChild(
        svgEl(
          'text',
          {
            x: padLeft + plotW + 10,
            y: yCenter + 4,
            'text-anchor': 'start',
            fill: PALETTE.ICE,
            'font-size': '12',
            'font-family': 'monospace',
          },
          `${item.total} (${item.porcentaje.toFixed(1)}%)`,
        ),
      );

      // Zona interactiva accesible
      const hit = svgEl('rect', {
        x: 8,
        y: yCenter - rowH / 2 + 2,
        width: width - 16,
        height: rowH - 4,
        rx: 6,
        fill: 'transparent',
        tabindex: '0',
        role: 'button',
        style: 'cursor:pointer;',
        'aria-label': `${item.categoria}: ${item.total} incidentes (${item.porcentaje.toFixed(1)}%)`,
      });

      const showInfo = () => {
        tooltip.textContent = `${item.categoria} · Frecuencia: ${item.total} incidentes · Participación: ${item.porcentaje.toFixed(1)}%${onSelectCategory ? ' (Clic para filtrar)' : ''}`;
      };
      hit.addEventListener('mouseenter', showInfo);
      hit.addEventListener('focus', showInfo);
      hit.addEventListener('click', () => {
        showInfo();
        onSelectCategory?.(item.categoriaId);
      });
      hit.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onSelectCategory?.(item.categoriaId);
        }
      });
      svg.appendChild(hit);
    });

    const first = safeItems[0];
    tooltip.textContent = `Mayor recurrencia: ${first.categoria} con ${first.total} incidentes (${first.porcentaje.toFixed(1)}%).`;
  }

  return el('article', { className: 'hud-panel chart-card' }, [
    el('div', { className: 'section-header', style: { marginBottom: '0.2rem' } }, [
      el('div', {}, [
        el('h3', { className: 'section-header__title' }, 'Incidentes por Categoría'),
        el('p', { className: 'section-header__desc' }, 'Frecuencia absoluta y porcentaje sobre el periodo (clic en barra para filtrar)'),
      ]),
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}

/* ==========================================================================
   2. Gráfico de Línea y Área: Tendencia Semanal / Diaria de Incidentes
   ========================================================================== */
export function buildTrendLineModel(
  serie = [],
  { width = 640, height = 250, padLeft = 44, padRight = 24, padTop = 20, padBottom = 42 } = {},
) {
  const safe = Array.isArray(serie)
    ? serie.map((pt, idx) => ({
        index: idx,
        label: String(pt?.label || pt?.periodo || `P${idx + 1}`),
        fullLabel: String(pt?.fullLabel || pt?.periodo || `Periodo ${idx + 1}`),
        total: safeNonNeg(pt?.total),
        resueltos: safeNonNeg(pt?.resueltos),
      }))
    : [];

  const plotW = Math.max(100, width - padLeft - padRight);
  const plotH = Math.max(80, height - padTop - padBottom);

  if (safe.length === 0) {
    return { width, height, padLeft, padRight, padTop, padBottom, plotW, plotH, maxY: 10, points: [] };
  }

  const maxY = niceCeiling(Math.max(...safe.flatMap((p) => [p.total, p.resueltos])), 5);
  const count = safe.length;

  const points = safe.map((p, idx) => {
    const x = count === 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
    const yTotal = padTop + plotH - (p.total / maxY) * plotH;
    const yRes = padTop + plotH - (p.resueltos / maxY) * plotH;
    return {
      ...p,
      x: Number(x.toFixed(2)),
      yTotal: Number(yTotal.toFixed(2)),
      yRes: Number(yRes.toFixed(2)),
    };
  });

  return { width, height, padLeft, padRight, padTop, padBottom, plotW, plotH, maxY, points };
}

export function createTrendLineChart(
  serie = [],
  { granularidad = 'semanal', onGranularityChange = null } = {},
) {
  const model = buildTrendLineModel(serie);
  const { width, height, padLeft, padTop, plotW, plotH, maxY, points } = model;
  const baselineY = padTop + plotH;

  const tooltip = el('div', { className: 'chart-tooltip', role: 'status', 'aria-live': 'polite' });
  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': `Evolución ${granularidad} de incidentes registrados y resueltos`,
  });
  svg.appendChild(svgEl('title', {}, `Tendencia ${granularidad} de incidentes`));

  if (points.length === 0) {
    svg.appendChild(
      svgEl(
        'text',
        { x: width / 2, y: height / 2, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '13' },
        'No hay serie temporal disponible para los filtros seleccionados.',
      ),
    );
    tooltip.textContent = 'Sin serie temporal en este rango.';
  } else {
    const defs = svgEl('defs');
    const areaGrad = svgEl('linearGradient', { id: 'irisTrendArea', x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
    areaGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': PALETTE.ICE, 'stop-opacity': '0.26' }));
    areaGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': PALETTE.ABYSS, 'stop-opacity': '0.02' }));
    defs.appendChild(areaGrad);
    svg.appendChild(defs);

    const ticks = 4;
    for (let i = 0; i <= ticks; i += 1) {
      const ratio = i / ticks;
      const y = Number((baselineY - ratio * plotH).toFixed(2));
      svg.appendChild(
        svgEl('line', {
          x1: padLeft,
          y1: y,
          x2: padLeft + plotW,
          y2: y,
          stroke: PALETTE.STEEL,
          'stroke-opacity': i === 0 ? '0.75' : '0.32',
          'stroke-dasharray': i === 0 ? 'none' : '4 4',
        }),
      );
      svg.appendChild(
        svgEl(
          'text',
          {
            x: padLeft - 8,
            y: y + 4,
            'text-anchor': 'end',
            fill: PALETTE.MIST,
            'font-size': '11',
            'font-family': 'monospace',
          },
          String(Math.round(maxY * ratio)),
        ),
      );
    }

    if (points.length > 1) {
      const dArea = `M ${points[0].x} ${baselineY} L ${points.map((p) => `${p.x} ${p.yTotal}`).join(' L ')} L ${points[points.length - 1].x} ${baselineY} Z`;
      svg.appendChild(svgEl('path', { d: dArea, fill: 'url(#irisTrendArea)' }));

      svg.appendChild(
        svgEl('polyline', {
          fill: 'none',
          stroke: PALETTE.ICE,
          'stroke-width': '2.8',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          points: points.map((p) => `${p.x},${p.yTotal}`).join(' '),
        }),
      );

      svg.appendChild(
        svgEl('polyline', {
          fill: 'none',
          stroke: '#5cd6b3',
          'stroke-width': '2.1',
          'stroke-dasharray': '5 4',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          points: points.map((p) => `${p.x},${p.yRes}`).join(' '),
        }),
      );
    }

    const guide = svgEl('line', {
      x1: points[points.length - 1].x,
      y1: padTop,
      x2: points[points.length - 1].x,
      y2: baselineY,
      stroke: PALETTE.ICE,
      'stroke-opacity': '0.35',
      'stroke-dasharray': '3 3',
    });
    svg.appendChild(guide);

    const labelStep = Math.max(1, Math.ceil(points.length / 8));
    points.forEach((p, idx) => {
      if (idx % labelStep === 0 || idx === points.length - 1) {
        svg.appendChild(
          svgEl(
            'text',
            {
              x: p.x,
              y: baselineY + 22,
              'text-anchor': 'middle',
              fill: PALETTE.MIST,
              'font-size': '10.5',
            },
            p.label.length > 12 ? p.label.slice(0, 11) : p.label,
          ),
        );
      }

      svg.appendChild(
        svgEl('circle', {
          cx: p.x,
          cy: p.yTotal,
          r: '4.2',
          fill: PALETTE.ICE,
          stroke: PALETTE.ABYSS,
          'stroke-width': '1.6',
        }),
      );

      svg.appendChild(
        svgEl('circle', {
          cx: p.x,
          cy: p.yRes,
          r: '3.4',
          fill: '#5cd6b3',
          stroke: PALETTE.ABYSS,
          'stroke-width': '1.2',
        }),
      );

      const hit = svgEl('circle', {
        cx: p.x,
        cy: p.yTotal,
        r: '14',
        fill: 'transparent',
        tabindex: '0',
        role: 'button',
        style: 'cursor:pointer;',
        'aria-label': `${p.fullLabel}: ${p.total} registrados, ${p.resueltos} resueltos`,
      });
      const activate = () => {
        guide.setAttribute('x1', String(p.x));
        guide.setAttribute('x2', String(p.x));
        tooltip.textContent = `${p.fullLabel} · Registrados: ${p.total} · Resueltos/Cerrados: ${p.resueltos}`;
      };
      hit.addEventListener('mouseenter', activate);
      hit.addEventListener('focus', activate);
      hit.addEventListener('click', activate);
      svg.appendChild(hit);
    });

    const last = points[points.length - 1];
    tooltip.textContent = `${last.fullLabel} · Registrados: ${last.total} · Resueltos/Cerrados: ${last.resueltos}`;
  }

  const toggleGroup = onGranularityChange
    ? el('div', { className: 'chip-group' }, [
        el(
          'button',
          {
            type: 'button',
            className: `chip ${granularidad === 'semanal' ? 'is-active' : ''}`,
            onClick: () => onGranularityChange('semanal'),
          },
          'Semanal (ISO)',
        ),
        el(
          'button',
          {
            type: 'button',
            className: `chip ${granularidad === 'diaria' ? 'is-active' : ''}`,
            onClick: () => onGranularityChange('diaria'),
          },
          'Diaria',
        ),
      ])
    : null;

  return el('article', { className: 'hud-panel chart-card' }, [
    el('div', { className: 'section-header', style: { marginBottom: '0.2rem' } }, [
      el('div', {}, [
        el('h3', { className: 'section-header__title' }, 'Tendencia Temporal de Incidentes'),
        el('p', { className: 'section-header__desc' }, 'Línea continua (#CCD0CF): total creados · Línea punteada: resueltos'),
      ]),
      toggleGroup,
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}

/* ==========================================================================
   3. Gráfico Dona + Desglose: Distribución por Prioridad
   ========================================================================== */
const PRIORITY_TONES = Object.freeze({
  crítica: '#ef6b73',
  critica: '#ef6b73',
  alta: '#eab364',
  media: PALETTE.ICE,
  baja: PALETTE.STEEL,
});

export function createPriorityDistributionChart(items = [], { onSelectPriority = null } = {}) {
  const safe = Array.isArray(items)
    ? items.map((p) => ({
        prioridadId: p?.prioridadId,
        prioridad: String(p?.prioridad || 'Prioridad'),
        total: safeNonNeg(p?.total),
        porcentaje: safeNonNeg(p?.porcentaje),
      }))
    : [];

  const total = safe.reduce((s, p) => s + p.total, 0);
  const tooltip = el('div', { className: 'chart-tooltip', role: 'status', 'aria-live': 'polite' });

  const width = 620;
  const height = 240;
  const cx = 135;
  const cy = 120;
  const radius = 76;
  const circumference = 2 * Math.PI * radius;

  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Distribución de incidentes por nivel de prioridad',
  });
  svg.appendChild(svgEl('title', {}, 'Incidentes por Prioridad'));

  if (total === 0) {
    svg.appendChild(
      svgEl(
        'text',
        { x: width / 2, y: height / 2, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '13' },
        'Sin incidentes para calcular distribución por prioridad.',
      ),
    );
    tooltip.textContent = 'Sin distribución disponible.';
  } else {
    // Anillo base
    svg.appendChild(
      svgEl('circle', {
        cx,
        cy,
        r: radius,
        fill: 'none',
        stroke: PALETTE.SLATE_DARK,
        'stroke-width': '24',
      }),
    );

    let accumulatedRatio = 0;
    safe.forEach((item, idx) => {
      const ratio = total > 0 ? item.total / total : 0;
      const dashLen = Number((ratio * circumference).toFixed(2));
      const dashOffset = Number((-accumulatedRatio * circumference).toFixed(2));
      accumulatedRatio += ratio;

      const color =
        PRIORITY_TONES[item.prioridad.toLowerCase()] ||
        [PALETTE.ICE, PALETTE.MIST, PALETTE.STEEL, PALETTE.SLATE_DARK][idx % 4];

      if (dashLen > 0) {
        const arc = svgEl('circle', {
          cx,
          cy,
          r: radius,
          fill: 'none',
          stroke: color,
          'stroke-width': '24',
          'stroke-dasharray': `${dashLen} ${Number(circumference.toFixed(2))}`,
          'stroke-dashoffset': dashOffset,
          transform: `rotate(-90 ${cx} ${cy})`,
          tabindex: '0',
          role: 'button',
          style: 'cursor:pointer;',
          'aria-label': `Prioridad ${item.prioridad}: ${item.total} incidentes (${item.porcentaje.toFixed(1)}%)`,
        });

        const activate = () => {
          tooltip.textContent = `Prioridad ${item.prioridad} · ${item.total} incidentes (${item.porcentaje.toFixed(1)}%)${onSelectPriority ? ' · Clic para filtrar' : ''}`;
        };
        arc.addEventListener('mouseenter', activate);
        arc.addEventListener('focus', activate);
        arc.addEventListener('click', () => {
          activate();
          onSelectPriority?.(item.prioridadId);
        });
        svg.appendChild(arc);
      }

      // Leyenda lateral interactiva a la derecha del anillo
      const legendY = 44 + idx * 44;
      const barMaxW = 190;
      const barW = Number((ratio * barMaxW).toFixed(2));

      svg.appendChild(svgEl('circle', { cx: 274, cy: legendY - 4, r: 6, fill: color }));
      svg.appendChild(
        svgEl(
          'text',
          { x: 288, y: legendY, fill: PALETTE.ICE, 'font-size': '12.5', 'font-weight': '600' },
          item.prioridad,
        ),
      );
      svg.appendChild(
        svgEl(
          'text',
          {
            x: 594,
            y: legendY,
            'text-anchor': 'end',
            fill: PALETTE.MIST,
            'font-size': '12',
            'font-family': 'monospace',
          },
          `${item.total} (${item.porcentaje.toFixed(1)}%)`,
        ),
      );
      svg.appendChild(
        svgEl('rect', {
          x: 288,
          y: legendY + 8,
          width: barMaxW,
          height: 7,
          rx: 3.5,
          fill: PALETTE.SLATE_DARK,
        }),
      );
      svg.appendChild(
        svgEl('rect', {
          x: 288,
          y: legendY + 8,
          width: barW,
          height: 7,
          rx: 3.5,
          fill: color,
        }),
      );

      const rowHit = svgEl('rect', {
        x: 264,
        y: legendY - 16,
        width: 340,
        height: 36,
        rx: 6,
        fill: 'transparent',
        style: 'cursor:pointer;',
      });
      rowHit.addEventListener('mouseenter', () => {
        tooltip.textContent = `Prioridad ${item.prioridad} · ${item.total} incidentes (${item.porcentaje.toFixed(1)}%)`;
      });
      rowHit.addEventListener('click', () => onSelectPriority?.(item.prioridadId));
      svg.appendChild(rowHit);
    });

    // Lectura central del anillo
    svg.appendChild(
      svgEl(
        'text',
        {
          x: cx,
          y: cy + 2,
          'text-anchor': 'middle',
          fill: PALETTE.ICE,
          'font-size': '22',
          'font-weight': '800',
          'font-family': 'monospace',
        },
        String(total),
      ),
    );
    svg.appendChild(
      svgEl(
        'text',
        { x: cx, y: cy + 20, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '10.5' },
        'INCIDENTES',
      ),
    );

    tooltip.textContent = `Distribución calculada sobre ${total} incidentes activos.`;
  }

  return el('article', { className: 'hud-panel chart-card' }, [
    el('div', { className: 'section-header', style: { marginBottom: '0.2rem' } }, [
      el('div', {}, [
        el('h3', { className: 'section-header__title' }, 'Distribución por Prioridad'),
        el('p', { className: 'section-header__desc' }, 'Proporción por severidad operativa (clic en segmento para filtrar)'),
      ]),
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}

/* ==========================================================================
   4. Gráfico de Columnas: Tiempo Promedio de Resolución por Categoría (Horas)
   ========================================================================== */
export function createResolutionTimeChart(items = [], globalAvgHours = null) {
  const safe = Array.isArray(items)
    ? items.map((c) => ({
        categoriaId: c?.categoriaId,
        categoria: String(c?.categoria || 'Categoría'),
        horasPromedio: safeNonNeg(c?.horasPromedio),
        incidentesResueltos: safeNonNeg(c?.incidentesResueltos),
      }))
    : [];

  const tooltip = el('div', { className: 'chart-tooltip', role: 'status', 'aria-live': 'polite' });

  const width = 620;
  const height = 245;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = padTop + plotH;

  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Tiempo promedio de resolución en horas por categoría (solo incidentes resueltos)',
  });
  svg.appendChild(svgEl('title', {}, 'Tiempo Promedio de Resolución por Categoría'));

  const hasResolved = safe.some((c) => c.incidentesResueltos > 0);
  if (!hasResolved) {
    svg.appendChild(
      svgEl(
        'text',
        { x: width / 2, y: height / 2, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '13' },
        'Sin incidentes resueltos en este rango para calcular tiempos promedio.',
      ),
    );
    tooltip.textContent = 'Ningún incidente con fecha de resolución en el filtro activo.';
  } else {
    const maxH = niceCeiling(
      Math.max(...safe.map((c) => c.horasPromedio), safeNonNeg(globalAvgHours)),
      8,
    );

    const defs = svgEl('defs');
    const colGrad = svgEl('linearGradient', { id: 'irisColGrad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
    colGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': PALETTE.ICE }));
    colGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': PALETTE.STEEL }));
    defs.appendChild(colGrad);
    svg.appendChild(defs);

    const ticks = 4;
    for (let i = 0; i <= ticks; i += 1) {
      const ratio = i / ticks;
      const y = Number((baselineY - ratio * plotH).toFixed(2));
      svg.appendChild(
        svgEl('line', {
          x1: padLeft,
          y1: y,
          x2: padLeft + plotW,
          y2: y,
          stroke: PALETTE.STEEL,
          'stroke-opacity': i === 0 ? '0.75' : '0.28',
          'stroke-dasharray': i === 0 ? 'none' : '4 4',
        }),
      );
      svg.appendChild(
        svgEl(
          'text',
          {
            x: padLeft - 8,
            y: y + 4,
            'text-anchor': 'end',
            fill: PALETTE.MIST,
            'font-size': '10.5',
            'font-family': 'monospace',
          },
          `${Math.round(maxH * ratio)}h`,
        ),
      );
    }

    const slotW = plotW / Math.max(1, safe.length);
    const barW = Math.min(54, Math.max(22, slotW * 0.52));

    safe.forEach((item, idx) => {
      const xCenter = padLeft + idx * slotW + slotW / 2;
      const barH = Number(((item.horasPromedio / maxH) * plotH).toFixed(2));
      const yTop = Number((baselineY - barH).toFixed(2));

      svg.appendChild(
        svgEl('rect', {
          x: Number((xCenter - barW / 2).toFixed(2)),
          y: yTop,
          width: Number(barW.toFixed(2)),
          height: Math.max(0, barH),
          rx: 5,
          fill: 'url(#irisColGrad)',
        }),
      );

      svg.appendChild(
        svgEl(
          'text',
          {
            x: xCenter,
            y: Math.max(14, yTop - 6),
            'text-anchor': 'middle',
            fill: PALETTE.ICE,
            'font-size': '11',
            'font-family': 'monospace',
          },
          `${item.horasPromedio.toFixed(1)}h`,
        ),
      );

      svg.appendChild(
        svgEl(
          'text',
          {
            x: xCenter,
            y: baselineY + 20,
            'text-anchor': 'middle',
            fill: PALETTE.MIST,
            'font-size': '10.5',
          },
          item.categoria.length > 13 ? `${item.categoria.slice(0, 12)}…` : item.categoria,
        ),
      );

      const hit = svgEl('rect', {
        x: Number((xCenter - slotW / 2 + 2).toFixed(2)),
        y: padTop,
        width: Number((slotW - 4).toFixed(2)),
        height: plotH + 26,
        fill: 'transparent',
        tabindex: '0',
        role: 'button',
        style: 'cursor:pointer;',
        'aria-label': `${item.categoria}: ${item.horasPromedio.toFixed(1)} horas promedio en ${item.incidentesResueltos} resueltos`,
      });
      const activate = () => {
        tooltip.textContent = `${item.categoria} · Tiempo medio: ${item.horasPromedio.toFixed(1)} h (${item.incidentesResueltos} incidentes resueltos)`;
      };
      hit.addEventListener('mouseenter', activate);
      hit.addEventListener('focus', activate);
      hit.addEventListener('click', activate);
      svg.appendChild(hit);
    });

    if (Number.isFinite(globalAvgHours) && globalAvgHours > 0) {
      const avgY = Number((baselineY - (globalAvgHours / maxH) * plotH).toFixed(2));
      svg.appendChild(
        svgEl('line', {
          x1: padLeft,
          y1: avgY,
          x2: padLeft + plotW,
          y2: avgY,
          stroke: '#eab364',
          'stroke-width': '1.6',
          'stroke-dasharray': '6 4',
        }),
      );
    }

    tooltip.textContent =
      Number.isFinite(globalAvgHours) && globalAvgHours > 0
        ? `Promedio global de resolución: ${globalAvgHours.toFixed(1)} h (línea punteada).`
        : 'Pasa el cursor o navega con Tab sobre cada columna para inspeccionar detalles.';
  }

  return el('article', { className: 'hud-panel chart-card' }, [
    el('div', { className: 'section-header', style: { marginBottom: '0.2rem' } }, [
      el('div', {}, [
        el('h3', { className: 'section-header__title' }, 'Tiempo Promedio de Resolución por Categoría'),
        el('p', { className: 'section-header__desc' }, 'Calculado en horas exclusivamente sobre incidentes con fecha de resolución'),
      ]),
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}
