/**
 * IRIS · Panel Administrativo Especializado
 * - mode = 'pendientes': Ventana aparte para revisar solicitudes pendientes, asignar prioridad/estado
 *                        y aprobar o declinar sugerencias de guías enviadas por usuarios y técnicos.
 * - mode = 'administracion': Gestión de usuarios, asignación de roles, alta de técnicos y nuevas áreas tecnológicas.
 */

import { getRoleLabel } from '../config.js';
import { irisApi, ApiError } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  createDataTable,
  createSkeletonBlock,
  createStatusBadge,
  createPriorityBadge,
  formatDateTime,
  applyFormErrors,
  setBusy,
  showToast,
} from '../ui.js';

export async function renderAdminPendientesView(
  container,
  {
    catalogos,
    refreshSidebarCounts,
  },
) {
  const alertHost = el('div', {});
  const pendingTableHost = el('div', {});
  const guidesTableHost = el('div', {});

  async function loadPendientes() {
    clearContainer(pendingTableHost);
    pendingTableHost.appendChild(createSkeletonBlock({ rows: 4, label: 'Cargando solicitudes pendientes...' }));
    try {
      const todos = await irisApi.listarIncidentes();
      const pendientes = (todos || []).filter((i) => {
        const est = String(i.estado?.nombre || '').toLowerCase();
        return est === 'abierto' || est === 'en progreso';
      });
      clearContainer(pendingTableHost);

      pendingTableHost.appendChild(
        createDataTable({
          caption: 'Solicitudes pendientes de revisión y asignación de prioridad',
          rows: pendientes,
          emptyTitle: 'Sin solicitudes pendientes por revisar',
          emptyMessage: 'Todas las solicitudes registradas se encuentran resueltas o cerradas.',
          columns: [
            { key: 'id', label: 'Código', render: (r) => el('span', { className: 'cell-id' }, `#${r.id}`) },
            {
              key: 'titulo',
              label: 'Solicitud',
              render: (r) =>
                el('div', {}, [
                  el('span', { className: 'cell-title', textContent: r.titulo }),
                  el('span', { className: 'cell-sub', textContent: r.descripcion.length > 85 ? `${r.descripcion.slice(0, 85)}…` : r.descripcion }),
                ]),
            },
            { key: 'categoria', label: 'Área', render: (r) => el('span', { className: 'hud-badge' }, r.categoria?.nombre || '—') },
            {
              key: 'prioridad',
              label: 'Asignar Prioridad',
              render: (r) => {
                const sel = el(
                  'select',
                  {
                    className: 'inline-select',
                    'aria-label': `Asignar prioridad al caso #${r.id}`,
                    onChange: async () => {
                      const nextPrio = Number(sel.value);
                      sel.disabled = true;
                      try {
                        const updated = await irisApi.cambiarPrioridadIncidente(r.id, nextPrio);
                        showToast(`Prioridad del caso #${r.id} asignada a «${updated.prioridad.nombre}».`, 'success');
                        await loadPendientes();
                      } catch (err) {
                        showToast(err.message || 'No se pudo actualizar la prioridad.', 'error');
                      } finally {
                        sel.disabled = false;
                      }
                    },
                  },
                  (catalogos?.prioridades || []).map((p) =>
                    el('option', { value: String(p.id), selected: p.id === r.prioridad?.id }, p.nombre),
                  ),
                );
                return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.3rem' } }, [
                  createPriorityBadge(r.prioridad?.nombre),
                  sel,
                ]);
              },
            },
            {
              key: 'estado',
              label: 'Estado',
              render: (r) => {
                const sel = el(
                  'select',
                  {
                    className: 'inline-select',
                    'aria-label': `Cambiar estado del caso #${r.id}`,
                    onChange: async () => {
                      const nextEst = Number(sel.value);
                      sel.disabled = true;
                      try {
                        const updated = await irisApi.cambiarEstadoIncidente(r.id, nextEst);
                        showToast(`Caso #${r.id} pasó a «${updated.estado.nombre}».`, 'success');
                        await refreshSidebarCounts?.();
                        await loadPendientes();
                      } catch (err) {
                        showToast(err.message || 'No se pudo cambiar el estado.', 'error');
                      } finally {
                        sel.disabled = false;
                      }
                    },
                  },
                  (catalogos?.estados || []).map((e) =>
                    el('option', { value: String(e.id), selected: e.id === r.estado?.id }, e.nombre),
                  ),
                );
                return el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.3rem' } }, [
                  createStatusBadge(r.estado?.nombre),
                  sel,
                ]);
              },
            },
            { key: 'fechaCreacion', label: 'Recibido', render: (r) => el('span', { className: 'field-hint', textContent: formatDateTime(r.fechaCreacion) }) },
          ],
        }),
      );
    } catch (err) {
      clearContainer(pendingTableHost);
      alertHost.appendChild(createAlert({ type: 'error', title: 'Error al cargar pendientes', message: err.message }));
    }
  }

  async function loadSugerenciasGuias() {
    clearContainer(guidesTableHost);
    guidesTableHost.appendChild(createSkeletonBlock({ rows: 3, label: 'Cargando sugerencias de guías...' }));
    try {
      const sugerencias = await irisApi.listarArticulos({ activo: 'true', verificado: 'false' });
      clearContainer(guidesTableHost);

      guidesTableHost.appendChild(
        createDataTable({
          caption: 'Sugerencias de guías pendientes de aprobación',
          rows: sugerencias || [],
          emptyTitle: 'No hay sugerencias pendientes de revisión',
          emptyMessage: 'Cuando usuarios o técnicos compartan nuevas guías para su área aparecerán aquí para que las aceptes o declines.',
          columns: [
            { key: 'id', label: 'Código', render: (r) => el('span', { className: 'cell-id' }, `KB-${r.id}`) },
            {
              key: 'titulo',
              label: 'Propuesta de Guía',
              render: (r) =>
                el('div', {}, [
                  el('span', { className: 'cell-title', textContent: r.titulo }),
                  el('span', { className: 'cell-sub', textContent: `Síntomas: ${r.sintomas}` }),
                  el('span', { className: 'cell-sub', textContent: `Solución: ${r.solucion}` }),
                ]),
            },
            { key: 'categoria', label: 'Área', render: (r) => el('span', { className: 'hud-badge' }, r.categoria?.nombre || '—') },
            {
              key: 'acciones',
              label: 'Decisión',
              align: 'right',
              render: (r) => {
                const acceptBtn = el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn--primary btn--sm',
                    onClick: async () => {
                      setBusy(acceptBtn, true, '...');
                      try {
                        await irisApi.cambiarEstadoArticulo(r.id, { verificado: true, activo: true });
                        showToast(`Guía KB-${r.id} aceptada e incorporada a la Base de Conocimiento.`, 'success');
                        await refreshSidebarCounts?.();
                        await loadSugerenciasGuias();
                      } catch (err) {
                        showToast(err.message || 'No se pudo aprobar la guía.', 'error');
                      } finally {
                        setBusy(acceptBtn, false);
                      }
                    },
                  },
                  '✓ Aceptar',
                );
                const declineBtn = el(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn--danger btn--sm',
                    onClick: async () => {
                      setBusy(declineBtn, true, '...');
                      try {
                        await irisApi.cambiarEstadoArticulo(r.id, { activo: false, verificado: false });
                        showToast(`Sugerencia KB-${r.id} declinada.`, 'info');
                        await refreshSidebarCounts?.();
                        await loadSugerenciasGuias();
                      } catch (err) {
                        showToast(err.message || 'No se pudo declinar la sugerencia.', 'error');
                      } finally {
                        setBusy(declineBtn, false);
                      }
                    },
                  },
                  '✕ Declinar',
                );
                return el('div', { className: 'row-actions' }, [acceptBtn, declineBtn]);
              },
            },
          ],
        }),
      );
    } catch (err) {
      clearContainer(guidesTableHost);
      alertHost.appendChild(createAlert({ type: 'error', title: 'Error al cargar sugerencias', message: err.message }));
    }
  }

  container.appendChild(alertHost);
  container.appendChild(
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Verificación de Solicitudes Pendientes'),
          el(
            'p',
            { className: 'section-header__desc text-justify' },
            'Revisa las solicitudes entrantes, asigna su nivel de prioridad definitivo y actualiza su estado operativo conforme avanza la atención.',
          ),
        ]),
      ]),
      pendingTableHost,
    ]),
  );

  container.appendChild(
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Bandeja de Sugerencias de Guías'),
          el(
            'p',
            { className: 'section-header__desc text-justify' },
            'Evalúa los procedimientos compartidos por usuarios y técnicos para decidir si se aceptan en la Base de Conocimiento verificada o se declinan.',
          ),
        ]),
      ]),
      guidesTableHost,
    ]),
  );

  await Promise.all([loadPendientes(), loadSugerenciasGuias()]);
}

export async function renderAdminGestionView(
  container,
  {
    catalogos,
    onCatalogosChanged,
  },
) {
  const usersTableHost = el('div', {});
  const areaListHost = el('div', { className: 'chip-group', style: { marginTop: '0.85rem' } });

  const ROLE_OPTIONS = [
    { value: 'usuario', label: 'Usuario (Interfaz Usuario)' },
    { value: 'tecnico', label: 'Técnico (Interfaz Técnico/Experto)' },
    { value: 'experto', label: 'Experto (Interfaz Técnico/Experto)' },
    { value: 'jefe_soporte', label: 'Jefe de Soporte (Interfaz Admin)' },
    { value: 'admin', label: 'Administrador (Interfaz Admin)' },
  ];

  async function loadUsuarios() {
    clearContainer(usersTableHost);
    usersTableHost.appendChild(createSkeletonBlock({ rows: 4, label: 'Cargando usuarios registrados...' }));
    try {
      const lista = await irisApi.usuarios.listar();
      clearContainer(usersTableHost);
      usersTableHost.appendChild(
        createDataTable({
          caption: 'Directorio de usuarios y asignación de roles',
          rows: lista || [],
          emptyTitle: 'Sin usuarios registrados',
          columns: [
            { key: 'id', label: 'ID', render: (u) => el('span', { className: 'cell-id' }, `#${u.id}`) },
            {
              key: 'nombre',
              label: 'Integrante',
              render: (u) =>
                el('div', {}, [
                  el('span', { className: 'cell-title', textContent: u.nombre }),
                  el('span', { className: 'cell-sub', textContent: u.correo || '' }),
                ]),
            },
            {
              key: 'rolActual',
              label: 'Rol Actual',
              render: (u) => el('span', { className: 'hud-badge hud-badge--open' }, getRoleLabel(u.rol)),
            },
            {
              key: 'asignarRol',
              label: 'Asignar Rol / Interfaz',
              align: 'right',
              render: (u) => {
                const sel = el(
                  'select',
                  {
                    className: 'inline-select',
                    'aria-label': `Asignar rol a ${u.nombre}`,
                    onChange: async () => {
                      const nextRol = sel.value;
                      sel.disabled = true;
                      try {
                        await irisApi.usuarios.cambiarRol(u.id, nextRol);
                        showToast(`Rol de ${u.nombre} actualizado a ${getRoleLabel(nextRol)}.`, 'success');
                        await loadUsuarios();
                      } catch (err) {
                        showToast(err.message || 'No se pudo actualizar el rol.', 'error');
                      } finally {
                        sel.disabled = false;
                      }
                    },
                  },
                  ROLE_OPTIONS.map((opt) =>
                    el('option', { value: opt.value, selected: opt.value === u.rol }, opt.label),
                  ),
                );
                return sel;
              },
            },
          ],
        }),
      );
    } catch (err) {
      clearContainer(usersTableHost);
      usersTableHost.appendChild(createAlert({ type: 'error', title: 'No se pudo cargar el directorio', message: err.message }));
    }
  }

  function renderAreasChips(cats) {
    clearContainer(areaListHost);
    for (const c of cats || []) {
      areaListHost.appendChild(el('span', { className: 'hud-badge hud-badge--resolved' }, c.nombre));
    }
  }

  /* ---- Formulario: Crear Usuario Técnico ---- */
  const techAlert = el('div', {});
  const tNombre = el('input', { type: 'text', name: 'nombre', className: 'field-control', maxLength: 100, placeholder: 'Nombre del técnico o experto', required: true });
  const tCorreo = el('input', { type: 'email', name: 'correo', className: 'field-control', maxLength: 150, placeholder: 'tecnico@empresa.com', required: true });
  const tPass = el('input', { type: 'password', name: 'contrasena', className: 'field-control', placeholder: 'Contraseña inicial (mín. 8 caracteres)', required: true });
  const tRol = el(
    'select',
    { name: 'rol', className: 'field-control' },
    [
      el('option', { value: 'tecnico' }, 'Técnico'),
      el('option', { value: 'experto' }, 'Experto'),
      el('option', { value: 'jefe_soporte' }, 'Jefe de Soporte'),
    ],
  );
  const tBtn = el('button', { type: 'submit', className: 'btn btn--primary' }, '+ Crear cuenta técnica');

  const techForm = el(
    'form',
    {
      noValidate: true,
      style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
      onSubmit: async (ev) => {
        ev.preventDefault();
        clearContainer(techAlert);
        const payload = {
          nombre: tNombre.value.trim(),
          correo: tCorreo.value.trim().toLowerCase(),
          contrasena: tPass.value,
          rol: tRol.value,
        };
        const errs = [];
        if (!payload.nombre) errs.push({ campo: 'nombre', mensaje: 'Ingresa el nombre completo.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.correo)) errs.push({ campo: 'correo', mensaje: 'Ingresa un correo válido.' });
        if (payload.contrasena.length < 8) errs.push({ campo: 'contrasena', mensaje: 'Mínimo 8 caracteres.' });
        if (errs.length > 0) {
          applyFormErrors(techForm, errs);
          return;
        }
        setBusy(tBtn, true, 'Creando...');
        try {
          const creado = await irisApi.usuarios.crear(payload);
          tNombre.value = '';
          tCorreo.value = '';
          tPass.value = '';
          showToast(`Cuenta creada para ${creado.nombre} (${getRoleLabel(creado.rol)}).`, 'success');
          await loadUsuarios();
        } catch (err) {
          if (err instanceof ApiError && err.errors.length > 0) applyFormErrors(techForm, err.errors);
          techAlert.appendChild(createAlert({ type: 'error', title: 'No se pudo crear la cuenta', message: err.message }));
        } finally {
          setBusy(tBtn, false);
        }
      },
    },
    [
      techAlert,
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Nombre completo *'), tNombre, el('span', { className: 'field-error', dataset: { errorFor: 'nombre' } })]),
        el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Correo electrónico *'), tCorreo, el('span', { className: 'field-error', dataset: { errorFor: 'correo' } })]),
      ]),
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Contraseña temporal *'), tPass, el('span', { className: 'field-error', dataset: { errorFor: 'contrasena' } })]),
        el('div', { className: 'field-group' }, [el('label', { className: 'field-label' }, 'Rol inicial *'), tRol]),
      ]),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end' } }, [tBtn]),
    ],
  );

  /* ---- Formulario: Añadir Área Tecnológica ---- */
  const areaAlert = el('div', {});
  const areaInput = el('input', { type: 'text', name: 'nombre', className: 'field-control', maxLength: 60, placeholder: 'Ej. Ciberseguridad o Bases de Datos', required: true });
  const areaBtn = el('button', { type: 'submit', className: 'btn btn--secondary' }, '+ Añadir área tecnológica');

  const areaForm = el(
    'form',
    {
      noValidate: true,
      style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
      onSubmit: async (ev) => {
        ev.preventDefault();
        clearContainer(areaAlert);
        const nombre = areaInput.value.trim();
        if (!nombre) {
          applyFormErrors(areaForm, [{ campo: 'nombre', mensaje: 'Ingresa el nombre del área tecnológica.' }]);
          return;
        }
        setBusy(areaBtn, true, 'Añadiendo...');
        try {
          const creada = await irisApi.crearCategoria(nombre);
          areaInput.value = '';
          const updatedCatalogos = await onCatalogosChanged?.();
          renderAreasChips(updatedCatalogos?.categorias || [...(catalogos?.categorias || []), creada]);
          showToast(`Área tecnológica «${creada.nombre}» agregada.`, 'success');
        } catch (err) {
          areaAlert.appendChild(createAlert({ type: 'error', title: 'No se pudo agregar el área', message: err.message }));
        } finally {
          setBusy(areaBtn, false);
        }
      },
    },
    [
      areaAlert,
      el('div', { style: { display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'flex-start' } }, [
        el('div', { className: 'field-group', style: { flex: '1', minWidth: '220px' } }, [
          areaInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'nombre' } }),
        ]),
        areaBtn,
      ]),
    ],
  );

  renderAreasChips(catalogos?.categorias || []);

  container.appendChild(
    el('div', { className: 'rag-layout' }, [
      el('section', { className: 'hud-panel' }, [
        el('div', { className: 'section-header' }, [
          el('div', {}, [
            el('h2', { className: 'section-header__title' }, 'Crear Cuenta para Técnicos'),
            el(
              'p',
              { className: 'section-header__desc text-justify' },
              'Habilita nuevas credenciales para el personal técnico o experto, permitiendo que ingresen directamente a su panel de solicitudes y desempeño.',
            ),
          ]),
        ]),
        techForm,
      ]),
      el('section', { className: 'hud-panel' }, [
        el('div', { className: 'section-header' }, [
          el('div', {}, [
            el('h2', { className: 'section-header__title' }, 'Áreas Tecnológicas Activas'),
            el(
              'p',
              { className: 'section-header__desc text-justify' },
              'Añade nuevas áreas de especialidad para clasificar incidentes y guías de conocimiento en toda la plataforma.',
            ),
          ]),
        ]),
        areaForm,
        areaListHost,
      ]),
    ]),
  );

  container.appendChild(
    el('section', { className: 'hud-panel' }, [
      el('div', { className: 'section-header' }, [
        el('div', {}, [
          el('h2', { className: 'section-header__title' }, 'Gestión de Usuarios y Roles'),
          el(
            'p',
            { className: 'section-header__desc text-justify' },
            'Asigna el rol correspondiente a cada integrante: Técnico y Experto comparten su panel operativo; Jefe de Soporte y Administrador comparten el panel ejecutivo; Usuario accede a su portal de asistencia.',
          ),
        ]),
      ]),
      usersTableHost,
    ]),
  );

  await loadUsuarios();
}
