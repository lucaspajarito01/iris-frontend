/**
 * IRIS · Gráficos Ejecutivos Interactivos en JavaScript Puro + SVG (Estilo Liquid-Glass)
 * Curvas suaves Bézier, cápsulas redondeadas, anillos luminosos y soporte completo de teclado.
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
  const raw = base * 1.14;
  if (!Number.isFinite(raw)) return safeMax || fallback;
  if (raw <= 10) return Math.max(1, Math.ceil(raw));
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = mag / 2;
  const ceiled = Math.ceil(raw / step) * step;
  return Number.isFinite(ceiled) ? ceiled : safeMax;
}

/**
 * Construye un trazado SVG curvo suave mediante interpolación cúbica monótona horizontal.
 */
export function buildSmoothCurvePath(coords = []) {
  if (!Array.isArray(coords) || coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0][0]} ${coords[0][1]}`;
  let d = `M ${coords[0][0]} ${coords[0][1]}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const [x0, y0] = coords[i];
    const [x1, y1] = coords[i + 1];
    const cx = Number(((x0 + x1) / 2).toFixed(2));
    d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }
  return d;
}

/* ==========================================================================
   1. Barras Tipo Cápsula Redondeada: Incidencia por Categoría
   ========================================================================== */
const CATEGORY_ACCENTS = ['#7bc7dd', '#5cd6b3', '#CCD0CF', '#9BA8AB', '#eab364'];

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

  const width = 560;
  const rowH = 48;
  const padTop = 14;
  const padBottom = 14;
  const padLeft = 150;
  const padRight = 96;
  const plotW = width - padLeft - padRight;
  const height = Math.max(185, padTop + padBottom + Math.max(1, safeItems.length) * rowH);

  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Distribución de casos por categoría tecnológica',
  });
  svg.appendChild(svgEl('title', {}, 'Incidencia por Categoría'));

  const totalSum = safeItems.reduce((s, x) => s + x.total, 0);
  if (safeItems.length === 0 || totalSum === 0) {
    svg.appendChild(
      svgEl(
        'text',
        { x: width / 2, y: height / 2, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '13' },
        'No se registran casos en el periodo seleccionado.',
      ),
    );
    tooltip.textContent = 'Ajusta los filtros superiores para explorar otros periodos.';
  } else {
    const maxVal = niceCeiling(Math.max(...safeItems.map((i) => i.total)), 5);

    safeItems.forEach((item, idx) => {
      const yCenter = padTop + idx * rowH + rowH / 2;
      const barH = 12;
      const barY = yCenter - barH / 2;
      const barW = Math.max(item.total > 0 ? 8 : 0, Number(((item.total / maxVal) * plotW).toFixed(2)));
      const accent = CATEGORY_ACCENTS[idx % CATEGORY_ACCENTS.length];

      // Pista translúcida redondeada
      svg.appendChild(
        svgEl('rect', {
          x: padLeft,
          y: barY,
          width: plotW,
          height: barH,
          rx: 6,
          fill: PALETTE.ABYSS,
          opacity: '0.72',
        }),
      );

      // Cápsula luminosa
      svg.appendChild(
        svgEl('rect', {
          x: padLeft,
          y: barY,
          width: barW,
          height: barH,
          rx: 6,
          fill: accent,
        }),
      );

      // Nombre de categoría
      svg.appendChild(
        svgEl(
          'text',
          {
            x: padLeft - 14,
            y: yCenter + 4,
            'text-anchor': 'end',
            fill: PALETTE.ICE,
            'font-size': '12.5',
            'font-weight': '600',
          },
          item.categoria.length > 20 ? `${item.categoria.slice(0, 19)}…` : item.categoria,
        ),
      );

      // Cantidad y porcentaje
      svg.appendChild(
        svgEl(
          'text',
          {
            x: padLeft + plotW + 12,
            y: yCenter + 4,
            'text-anchor': 'start',
            fill: PALETTE.MIST,
            'font-size': '12',
            'font-weight': '600',
          },
          `${item.total} · ${item.porcentaje.toFixed(0)}%`,
        ),
      );

      const hit = svgEl('rect', {
        x: 6,
        y: yCenter - rowH / 2 + 2,
        width: width - 12,
        height: rowH - 4,
        rx: 10,
        fill: 'transparent',
        tabindex: '0',
        role: 'button',
        style: 'cursor:pointer;',
        'aria-label': `${item.categoria}: ${item.total} casos (${item.porcentaje.toFixed(1)}%)`,
      });

      const showInfo = () => {
        tooltip.textContent = `${item.categoria}: ${item.total} casos registrados (${item.porcentaje.toFixed(1)}% del total)`;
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
    tooltip.textContent = `Mayor volumen en ${first.categoria}: ${first.total} casos (${first.porcentaje.toFixed(1)}%).`;
  }

  return el('article', { className: 'hud-panel chart-card' }, [
    el('div', { className: 'section-header', style: { marginBottom: '0.2rem' } }, [
      el('div', {}, [
        el('h3', { className: 'section-header__title' }, 'Incidencia por Categoría'),
        el('p', { className: 'section-header__desc' }, 'Selecciona una barra para filtrar el panel por área'),
      ]),
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}

/* ==========================================================================
   2. Gráfico de Área con Curva Suave: Evolución de Casos
   ========================================================================== */
export function buildTrendLineModel(
  serie = [],
  { width = 680, height = 248, padLeft = 42, padRight = 22, padTop = 20, padBottom = 40 } = {},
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
    'aria-label': `Evolución ${granularidad} de incidentes reportados y resueltos`,
  });
  svg.appendChild(svgEl('title', {}, 'Evolución de Incidentes'));

  if (points.length === 0) {
    svg.appendChild(
      svgEl(
        'text',
        { x: width / 2, y: height / 2, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '13' },
        'Sin registros disponibles para graficar la evolución en este periodo.',
      ),
    );
    tooltip.textContent = 'No hay actividad registrada con los filtros actuales.';
  } else {
    const defs = svgEl('defs');
    const areaGrad = svgEl('linearGradient', { id: 'irisSmoothArea', x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
    areaGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#7bc7dd', 'stop-opacity': '0.38' }));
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
          'stroke-opacity': i === 0 ? '0.6' : '0.24',
          'stroke-dasharray': i === 0 ? 'none' : '4 4',
        }),
      );
      svg.appendChild(
        svgEl(
          'text',
          {
            x: padLeft - 10,
            y: y + 4,
            'text-anchor': 'end',
            fill: PALETTE.MIST,
            'font-size': '11',
          },
          String(Math.round(maxY * ratio)),
        ),
      );
    }

    if (points.length > 1) {
      const totalCoords = points.map((p) => [p.x, p.yTotal]);
      const resCoords = points.map((p) => [p.x, p.yRes]);
      const curveTotal = buildSmoothCurvePath(totalCoords);
      const curveRes = buildSmoothCurvePath(resCoords);
      const areaPath = `${curveTotal} L ${points[points.length - 1].x} ${baselineY} L ${points[0].x} ${baselineY} Z`;

      svg.appendChild(svgEl('path', { d: areaPath, fill: 'url(#irisSmoothArea)' }));
      svg.appendChild(
        svgEl('path', {
          d: curveTotal,
          fill: 'none',
          stroke: '#7bc7dd',
          'stroke-width': '3',
          'stroke-linecap': 'round',
        }),
      );
      svg.appendChild(
        svgEl('path', {
          d: curveRes,
          fill: 'none',
          stroke: '#5cd6b3',
          'stroke-width': '2.3',
          'stroke-linecap': 'round',
        }),
      );
    }

    const guide = svgEl('line', {
      x1: points[points.length - 1].x,
      y1: padTop,
      x2: points[points.length - 1].x,
      y2: baselineY,
      stroke: PALETTE.ICE,
      'stroke-opacity': '0.3',
      'stroke-dasharray': '3 3',
    });
    svg.appendChild(guide);

    const labelStep = Math.max(1, Math.ceil(points.length / 7));
    points.forEach((p, idx) => {
      if (idx % labelStep === 0 || idx === points.length - 1) {
        const cleanLabel = p.label.replace(/\s*\(.*\)/, '');
        svg.appendChild(
          svgEl(
            'text',
            {
              x: p.x,
              y: baselineY + 22,
              'text-anchor': 'middle',
              fill: PALETTE.MIST,
              'font-size': '11',
            },
            cleanLabel,
          ),
        );
      }

      svg.appendChild(
        svgEl('circle', {
          cx: p.x,
          cy: p.yTotal,
          r: '4.2',
          fill: '#7bc7dd',
          stroke: PALETTE.OBSIDIAN,
          'stroke-width': '1.8',
        }),
      );

      svg.appendChild(
        svgEl('circle', {
          cx: p.x,
          cy: p.yRes,
          r: '3.5',
          fill: '#5cd6b3',
          stroke: PALETTE.OBSIDIAN,
          'stroke-width': '1.5',
        }),
      );

      const hit = svgEl('circle', {
        cx: p.x,
        cy: p.yTotal,
        r: '15',
        fill: 'transparent',
        tabindex: '0',
        role: 'button',
        style: 'cursor:pointer;',
        'aria-label': `${p.fullLabel}: ${p.total} reportados, ${p.resueltos} resueltos`,
      });
      const activate = () => {
        guide.setAttribute('x1', String(p.x));
        guide.setAttribute('x2', String(p.x));
        tooltip.textContent = `${p.fullLabel} · Reportados: ${p.total} · Resueltos: ${p.resueltos}`;
      };
      hit.addEventListener('mouseenter', activate);
      hit.addEventListener('focus', activate);
      hit.addEventListener('click', activate);
      svg.appendChild(hit);
    });

    const last = points[points.length - 1];
    tooltip.textContent = `${last.fullLabel} · Reportados: ${last.total} · Resueltos: ${last.resueltos}`;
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
          'Semanal',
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
        el('h3', { className: 'section-header__title' }, 'Evolución de Solicitudes en el Tiempo'),
        el('p', { className: 'section-header__desc' }, ' Azul claro: casos recibidos · Verde: casos solucionados'),
      ]),
      toggleGroup,
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}

/* ==========================================================================
   3. Anillo Luminoso + Leyenda Ejecutiva: Distribución por Prioridad
   ========================================================================== */
const PRIORITY_TONES = Object.freeze({
  crítica: '#ef6b73',
  critica: '#ef6b73',
  alta: '#eab364',
  media: '#7bc7dd',
  baja: '#5cd6b3',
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

  const width = 580;
  const height = 236;
  const cx = 126;
  const cy = 118;
  const radius = 74;
  const circumference = 2 * Math.PI * radius;

  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Proporción de incidentes según nivel de prioridad',
  });
  svg.appendChild(svgEl('title', {}, 'Distribución por Prioridad'));

  if (total === 0) {
    svg.appendChild(
      svgEl(
        'text',
        { x: width / 2, y: height / 2, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '13' },
        'Sin casos en el filtro actual para mostrar prioridades.',
      ),
    );
    tooltip.textContent = 'No hay casos activos bajo estos criterios.';
  } else {
    svg.appendChild(
      svgEl('circle', {
        cx,
        cy,
        r: radius,
        fill: 'none',
        stroke: PALETTE.ABYSS,
        'stroke-width': '22',
        opacity: '0.75',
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
        ['#7bc7dd', '#5cd6b3', PALETTE.ICE, PALETTE.MIST][idx % 4];

      if (dashLen > 0) {
        const arc = svgEl('circle', {
          cx,
          cy,
          r: radius,
          fill: 'none',
          stroke: color,
          'stroke-width': '22',
          'stroke-dasharray': `${dashLen} ${Number(circumference.toFixed(2))}`,
          'stroke-dashoffset': dashOffset,
          transform: `rotate(-90 ${cx} ${cy})`,
          tabindex: '0',
          role: 'button',
          style: 'cursor:pointer;',
          'aria-label': `Prioridad ${item.prioridad}: ${item.total} casos (${item.porcentaje.toFixed(1)}%)`,
        });

        const activate = () => {
          tooltip.textContent = `Prioridad ${item.prioridad}: ${item.total} casos (${item.porcentaje.toFixed(1)}% del total)`;
        };
        arc.addEventListener('mouseenter', activate);
        arc.addEventListener('focus', activate);
        arc.addEventListener('click', () => {
          activate();
          onSelectPriority?.(item.prioridadId);
        });
        svg.appendChild(arc);
      }

      const legendY = 42 + idx * 44;
      const barMaxW = 185;
      const barW = Number((ratio * barMaxW).toFixed(2));

      svg.appendChild(svgEl('circle', { cx: 258, cy: legendY - 4, r: 5.5, fill: color }));
      svg.appendChild(
        svgEl(
          'text',
          { x: 272, y: legendY, fill: PALETTE.ICE, 'font-size': '12.5', 'font-weight': '600' },
          item.prioridad,
        ),
      );
      svg.appendChild(
        svgEl(
          'text',
          {
            x: 556,
            y: legendY,
            'text-anchor': 'end',
            fill: PALETTE.MIST,
            'font-size': '12',
            'font-weight': '600',
          },
          `${item.porcentaje.toFixed(0)}% · ${item.total}`,
        ),
      );
      svg.appendChild(
        svgEl('rect', {
          x: 272,
          y: legendY + 8,
          width: barMaxW,
          height: 6.5,
          rx: 3.25,
          fill: PALETTE.ABYSS,
          opacity: '0.75',
        }),
      );
      svg.appendChild(
        svgEl('rect', {
          x: 272,
          y: legendY + 8,
          width: barW,
          height: 6.5,
          rx: 3.25,
          fill: color,
        }),
      );

      const rowHit = svgEl('rect', {
        x: 248,
        y: legendY - 16,
        width: 318,
        height: 36,
        rx: 8,
        fill: 'transparent',
        style: 'cursor:pointer;',
      });
      rowHit.addEventListener('mouseenter', () => {
        tooltip.textContent = `Prioridad ${item.prioridad}: ${item.total} casos (${item.porcentaje.toFixed(1)}%)`;
      });
      rowHit.addEventListener('click', () => onSelectPriority?.(item.prioridadId));
      svg.appendChild(rowHit);
    });

    svg.appendChild(
      svgEl(
        'text',
        {
          x: cx,
          y: cy + 3,
          'text-anchor': 'middle',
          fill: PALETTE.ICE,
          'font-size': '22',
          'font-weight': '800',
        },
        String(total),
      ),
    );
    svg.appendChild(
      svgEl(
        'text',
        { x: cx, y: cy + 20, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '11' },
        'Total casos',
      ),
    );

    tooltip.textContent = `Resumen sobre ${total} casos clasificados por nivel de urgencia.`;
  }

  return el('article', { className: 'hud-panel chart-card' }, [
    el('div', { className: 'section-header', style: { marginBottom: '0.2rem' } }, [
      el('div', {}, [
        el('h3', { className: 'section-header__title' }, 'Distribución por Prioridad'),
        el('p', { className: 'section-header__desc' }, 'Haz clic en cualquier prioridad para enfocar la vista'),
      ]),
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}

/* ==========================================================================
   4. Columnas Tipo Cápsula Vertical: Tiempo Promedio de Atención por Área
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

  const width = 580;
  const height = 236;
  const padLeft = 46;
  const padRight = 20;
  const padTop = 24;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = padTop + plotH;

  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': 'Tiempo promedio de atención en horas por categoría',
  });
  svg.appendChild(svgEl('title', {}, 'Tiempo Promedio de Resolución'));

  const hasResolved = safe.some((c) => c.incidentesResueltos > 0);
  if (!hasResolved) {
    svg.appendChild(
      svgEl(
        'text',
        { x: width / 2, y: height / 2, 'text-anchor': 'middle', fill: PALETTE.MIST, 'font-size': '13' },
        'Aún no hay casos finalizados en este filtro para promediar tiempos.',
      ),
    );
    tooltip.textContent = 'Sin casos finalizados en el periodo actual.';
  } else {
    const maxH = niceCeiling(
      Math.max(...safe.map((c) => c.horasPromedio), safeNonNeg(globalAvgHours)),
      8,
    );

    const defs = svgEl('defs');
    const colGrad = svgEl('linearGradient', { id: 'irisCapsuleCol', x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
    colGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#7bc7dd' }));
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
          'stroke-opacity': i === 0 ? '0.6' : '0.24',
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
          },
          `${Math.round(maxH * ratio)}h`,
        ),
      );
    }

    const slotW = plotW / Math.max(1, safe.length);
    const barW = Math.min(36, Math.max(20, slotW * 0.42));

    safe.forEach((item, idx) => {
      const xCenter = padLeft + idx * slotW + slotW / 2;
      const barH = Number(((item.horasPromedio / maxH) * plotH).toFixed(2));
      const yTop = Number((baselineY - barH).toFixed(2));

      // Pista vertical de fondo
      svg.appendChild(
        svgEl('rect', {
          x: Number((xCenter - barW / 2).toFixed(2)),
          y: padTop,
          width: Number(barW.toFixed(2)),
          height: plotH,
          rx: 9,
          fill: PALETTE.ABYSS,
          opacity: '0.52',
        }),
      );

      // Cápsula activa
      svg.appendChild(
        svgEl('rect', {
          x: Number((xCenter - barW / 2).toFixed(2)),
          y: yTop,
          width: Number(barW.toFixed(2)),
          height: Math.max(0, barH),
          rx: 9,
          fill: 'url(#irisCapsuleCol)',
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
            'font-weight': '600',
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
        'aria-label': `${item.categoria}: ${item.horasPromedio.toFixed(1)} horas en promedio (${item.incidentesResueltos} resueltos)`,
      });
      const activate = () => {
        tooltip.textContent = `${item.categoria} · Promedio: ${item.horasPromedio.toFixed(1)} horas (${item.incidentesResueltos} casos solucionados)`;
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
          'stroke-dasharray': '5 4',
        }),
      );
    }

    tooltip.textContent =
      Number.isFinite(globalAvgHours) && globalAvgHours > 0
        ? `Promedio general de solución: ${globalAvgHours.toFixed(1)} horas (línea ámbar punteada).`
        : 'Explora cada columna para ver el tiempo medio por área.';
  }

  return el('article', { className: 'hud-panel chart-card' }, [
    el('div', { className: 'section-header', style: { marginBottom: '0.2rem' } }, [
      el('div', {}, [
        el('h3', { className: 'section-header__title' }, 'Tiempo Promedio de Solución'),
        el('p', { className: 'section-header__desc' }, 'Duración media en horas hasta resolver cada solicitud'),
      ]),
    ]),
    el('div', { className: 'chart-svg-wrap' }, [svg]),
    tooltip,
  ]);
}
