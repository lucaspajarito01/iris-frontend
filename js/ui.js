/**
 * IRIS · Utilidades de Interfaz y Componentes Reutilizables (INC-12 · RNF09)
 * Manipulación segura del DOM contra XSS (createElement, textContent, CSS.escape),
 * componentes reutilizables de alertas, tablas responsivas, skeletons, modales y animaciones rAF.
 */

const SVG_NS = 'http://wwjw.w3.org/2000/svg';

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Creación segura de nodos HTML sin usar innerHTML con entradas de usuario (Prevención XSS).
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs || {})) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') {
      node.className = String(val);
    } else if (key === 'textContent') {
      node.textContent = String(val);
    } else if (key === 'checked' || key === 'selected' || key === 'disabled') {
      node[key] = Boolean(val);
      if (val) node.setAttribute(key, '');
    } else if (key === 'value' && (tag === 'input' || tag === 'textarea' || tag === 'select')) {
      node.value = String(val);
      if (tag === 'input') node.setAttribute('value', String(val));
    } else if (key === 'style' && typeof val === 'object') {
      Object.assign(node.style, val);
    } else if (key === 'dataset' && typeof val === 'object') {
      for (const [dk, dv] of Object.entries(val)) {
        if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
      }
    } else if (key.startsWith('on') && typeof val === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), val);
    } else if (val === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(val));
    }
  }

  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else if (typeof Node !== 'undefined' && child instanceof Node) {
      node.appendChild(child);
    }
  }
  return node;
}

export function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs || {})) {
    if (val === undefined || val === null || val === false) continue;
    node.setAttribute(key, String(val));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else if (typeof Node !== 'undefined' && child instanceof Node) {
      node.appendChild(child);
    }
  }
  return node;
}

export function clearContainer(container) {
  if (!container) return;
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
}

export function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/* ==========================================================================
   Formato de Fechas, Duraciones y Etiquetas Semánticas
   ========================================================================== */
export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatShortDate(iso) {
  if (!iso) return '—';
  const str = String(iso).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function formatHours(hours) {
  const n = Number(hours);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1 && n > 0) return `${Math.round(n * 60)} min`;
  return `${n.toFixed(1)} h`;
}

export function computeResolutionHours(fechaCreacion, fechaResolucion) {
  if (!fechaCreacion || !fechaResolucion) return null;
  const start = Date.parse(fechaCreacion);
  const end = Date.parse(fechaResolucion);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return (end - start) / 3_600_000;
}

export function createStatusBadge(nombre = '') {
  const clean = String(nombre || 'Desconocido');
  const norm = clean.toLowerCase();
  let variant = 'neutral';
  if (norm.includes('abierto') || norm.includes('pendiente')) variant = 'open';
  else if (norm.includes('progreso')) variant = 'progress';
  else if (norm.includes('resuelto') || norm.includes('respondida') || norm.includes('activo')) variant = 'resolved';
  else if (norm.includes('cerrado') || norm.includes('sin resultados')) variant = 'closed';
  else if (norm.includes('error') || norm.includes('inactivo')) variant = 'danger';

  return el('span', { className: `hud-badge hud-badge--${variant}` }, [
    el('span', { className: 'hud-badge__dot', 'aria-hidden': 'true' }),
    clean,
  ]);
}

export function createPriorityBadge(nombre = '') {
  const clean = String(nombre || 'Media');
  const norm = clean.toLowerCase();
  let variant = 'prio-medium';
  if (norm.includes('crít') || norm.includes('crit')) variant = 'prio-critical';
  else if (norm.includes('alta')) variant = 'prio-high';
  else if (norm.includes('baja')) variant = 'prio-low';

  return el('span', { className: `hud-badge hud-badge--${variant}` }, clean);
}

/* ==========================================================================
   Componente Reutilizable de Alerta y Notificación Global (INC-12 · RNF09)
   ========================================================================== */
export function createAlert({
  type = 'info',
  title = '',
  message = '',
  details = [],
  actions = [],
  dismissible = false,
} = {}) {
  const detailItems = Array.isArray(details)
    ? details.filter(Boolean).map((d) => {
        const text = typeof d === 'string' ? d : `${d.campo || d.field ? `${d.campo || d.field}: ` : ''}${d.mensaje || d.message || ''}`;
        return el('li', { textContent: text });
      })
    : [];

  const wrapper = el(
    'div',
    {
      className: `hud-alert hud-alert--${type}`,
      role: type === 'error' ? 'alert' : 'status',
      'aria-live': type === 'error' ? 'assertive' : 'polite',
    },
    [
      el('div', { className: 'hud-alert__body' }, [
        title ? el('strong', { className: 'hud-alert__title', textContent: title }) : null,
        message ? el('p', { className: 'hud-alert__message', textContent: message }) : null,
        detailItems.length > 0 ? el('ul', { className: 'hud-alert__list' }, detailItems) : null,
        actions.length > 0 ? el('div', { className: 'hud-alert__actions' }, actions) : null,
      ]),
      dismissible
        ? el(
            'button',
            {
              type: 'button',
              className: 'btn btn--ghost btn--sm',
              'aria-label': 'Cerrar alerta',
              onClick: () => wrapper.remove(),
            },
            '✕',
          )
        : null,
    ],
  );
  return wrapper;
}

let toastTimer = null;

export function showToast(message, type = 'success', { durationMs = 4800 } = {}) {
  const host = typeof document !== 'undefined' ? document.getElementById('notification-host') : null;
  if (!host) return;
  clearContainer(host);
  if (toastTimer) clearTimeout(toastTimer);

  const toast = createAlert({
    type,
    message,
    dismissible: true,
  });
  toast.classList.add('hud-toast');
  host.appendChild(toast);

  if (!prefersReducedMotion() && typeof toast.animate === 'function') {
    toast.animate(
      [
        { opacity: 0, transform: 'translateY(-10px) scale(0.98)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }

  if (durationMs > 0) {
    toastTimer = setTimeout(() => {
      if (toast.parentNode === host) toast.remove();
    }, durationMs);
  }
}

/* ==========================================================================
   Estados de Carga (Spinners / Skeletons) y Validación de Formularios
   ========================================================================== */
export function setBusy(button, busy, busyLabel = 'Procesando...') {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalLabel) {
      button.dataset.originalLabel = button.textContent || '';
    }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = busyLabel;
  } else {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (button.dataset.originalLabel) {
      button.textContent = button.dataset.originalLabel;
      delete button.dataset.originalLabel;
    }
  }
}

export function createSkeletonBlock({ rows = 5, label = 'Cargando datos desde la API...' } = {}) {
  const items = [];
  for (let i = 0; i < rows; i += 1) {
    items.push(
      el('div', { className: 'hud-skeleton__row' }, [
        el('span', { className: 'hud-skeleton__line hud-skeleton__line--short' }),
        el('span', { className: 'hud-skeleton__line hud-skeleton__line--wide' }),
        el('span', { className: 'hud-skeleton__line hud-skeleton__line--med' }),
      ]),
    );
  }
  return el(
    'div',
    { className: 'hud-skeleton', role: 'status', 'aria-live': 'polite', 'aria-busy': 'true' },
    [el('p', { className: 'sr-only', textContent: label }), ...items],
  );
}

export function clearFormErrors(formElement) {
  if (!formElement) return;
  for (const field of formElement.querySelectorAll('[aria-invalid]')) {
    field.setAttribute('aria-invalid', 'false');
  }
  for (const msg of formElement.querySelectorAll('.field-error')) {
    msg.textContent = '';
  }
}

export function applyFormErrors(formElement, errors = []) {
  if (!formElement) return;
  clearFormErrors(formElement);

  const normalized = Array.isArray(errors) ? errors : [];
  let firstInvalid = null;

  for (const err of normalized) {
    const rawField = String(err?.campo || err?.field || '').trim();
    const message = String(err?.mensaje || err?.message || 'Dato inválido.').trim();
    if (!rawField) continue;

    const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(rawField) : rawField;
    const input = formElement.querySelector(`[name="${escaped}"]`);
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      if (!firstInvalid) firstInvalid = input;
    }
    const errNode = formElement.querySelector(`[data-error-for="${escaped}"]`);
    if (errNode) {
      errNode.textContent = message;
    }
  }

  if (firstInvalid && typeof firstInvalid.focus === 'function') {
    firstInvalid.focus();
  }
}

/* ==========================================================================
   Componente Reutilizable de Tabla Responsiva (INC-12)
   Soporta escritorio tabular y apilado etiquetado automático en móvil (390px)
   ========================================================================== */
export function createDataTable({
  columns = [],
  rows = [],
  emptyTitle = 'Sin registros para mostrar',
  emptyMessage = 'Ajusta los filtros activos o registra un nuevo elemento.',
  emptyAction = null,
  caption = '',
  onRowClick = null,
} = {}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return el('div', { className: 'hud-empty-state', role: 'status' }, [
      el('div', { className: 'hud-empty-state__icon', 'aria-hidden': 'true' }, '◈'),
      el('h3', { className: 'hud-empty-state__title', textContent: emptyTitle }),
      el('p', { className: 'hud-empty-state__desc', textContent: emptyMessage }),
      emptyAction ? el('div', { className: 'hud-empty-state__action' }, [emptyAction]) : null,
    ]);
  }

  const theadRow = el(
    'tr',
    {},
    columns.map((col) =>
      el('th', {
        scope: 'col',
        className: col.align ? `text-${col.align}` : '',
        textContent: col.label,
      }),
    ),
  );

  const tbodyRows = rows.map((row, index) => {
    const cells = columns.map((col) => {
      const content = typeof col.render === 'function' ? col.render(row, index) : row?.[col.key] ?? '—';
      return el(
        'td',
        {
          className: [col.align ? `text-${col.align}` : '', col.className || ''].filter(Boolean).join(' '),
          dataset: { label: col.label },
        },
        [content],
      );
    });

    const trAttrs = {
      className: onRowClick ? 'hud-table__row hud-table__row--interactive' : 'hud-table__row',
    };
    if (onRowClick) {
      trAttrs.onClick = (ev) => {
        if (ev.target.closest('button, select, a, input, label')) return;
        onRowClick(row);
      };
    }
    return el('tr', trAttrs, cells);
  });

  return el('div', { className: 'hud-table-wrap' }, [
    el('table', { className: 'hud-table' }, [
      caption ? el('caption', { className: 'sr-only', textContent: caption }) : null,
      el('thead', {}, [theadRow]),
      el('tbody', {}, tbodyRows),
    ]),
  ]);
}

/* ==========================================================================
   Gestor de Modales Accesibles (Escape + Retorno de Foco)
   ========================================================================== */
let previousFocusedElement = null;
let activeKeyHandler = null;

export function closeModal() {
  const modalRoot = typeof document !== 'undefined' ? document.getElementById('modal-root') : null;
  if (!modalRoot) return;
  clearContainer(modalRoot);
  modalRoot.hidden = true;
  document.body.classList.remove('modal-open');

  if (activeKeyHandler) {
    document.removeEventListener('keydown', activeKeyHandler);
    activeKeyHandler = null;
  }
  if (previousFocusedElement && typeof previousFocusedElement.focus === 'function') {
    previousFocusedElement.focus();
    previousFocusedElement = null;
  }
}

export function openModal({ title, subtitle = '', content, footer = null, size = 'md' }) {
  const modalRoot = typeof document !== 'undefined' ? document.getElementById('modal-root') : null;
  if (!modalRoot) return;

  previousFocusedElement = document.activeElement;
  clearContainer(modalRoot);
  modalRoot.hidden = false;
  document.body.classList.add('modal-open');

  const closeBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--ghost btn--icon',
      'aria-label': 'Cerrar ventana modal',
      onClick: closeModal,
    },
    '✕',
  );

  const dialog = el(
    'div',
    {
      className: `hud-modal hud-modal--${size}`,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'hud-modal-title',
    },
    [
      el('header', { className: 'hud-modal__header' }, [
        el('div', {}, [
          el('h2', { id: 'hud-modal-title', className: 'hud-modal__title', textContent: title }),
          subtitle ? el('p', { className: 'hud-modal__subtitle', textContent: subtitle }) : null,
        ]),
        closeBtn,
      ]),
      el('div', { className: 'hud-modal__body' }, [content]),
      footer ? el('footer', { className: 'hud-modal__footer' }, [footer]) : null,
    ],
  );

  const backdrop = el(
    'div',
    {
      className: 'hud-modal-backdrop',
      onClick: (ev) => {
        if (ev.target === backdrop) closeModal();
      },
    },
    [dialog],
  );

  modalRoot.appendChild(backdrop);

  if (activeKeyHandler) document.removeEventListener('keydown', activeKeyHandler);
  activeKeyHandler = (ev) => {
    if (ev.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', activeKeyHandler);

  const firstFocusable = dialog.querySelector('input, select, textarea, button');
  if (firstFocusable) firstFocusable.focus();
}

/* ==========================================================================
   Animación de Contadores en un Único Bucle requestAnimationFrame (60 FPS)
   ========================================================================== */
export function animateCounter(element, targetValue, { decimals = 0, suffix = '', prefix = '', duration = 520 } = {}) {
  if (!element) return;
  const finalVal = Number(targetValue);
  if (!Number.isFinite(finalVal)) {
    element.textContent = '—';
    return;
  }

  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
    element.textContent = `${prefix}${finalVal.toFixed(decimals)}${suffix}`;
    return;
  }

  const start = performance.now();
  function frame(now) {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = finalVal * eased;
    element.textContent = `${prefix}${current.toFixed(decimals)}${suffix}`;
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
