/**
 * IRIS · Interfaz de Autenticación y Registro Profesional (Liquid-Glass)
 * Utiliza estrictamente la paleta de 6 colores oficial sin exponer rutas técnicas.
 */

import { irisApi, ApiError } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  createIcon,
  applyFormErrors,
  setBusy,
  showToast,
} from '../ui.js';

export function renderLoginView(
  container,
  {
    onAuthenticated,
    theme = 'dark',
    onToggleTheme = null,
  } = {},
) {
  let mode = 'login'; // 'login' | 'registro'
  const alertHost = el('div', {});
  const formHost = el('div', {});

  const tabLogin = el('button', { type: 'button', className: 'auth-tab is-active' }, 'Iniciar sesión');
  const tabRegistro = el('button', { type: 'button', className: 'auth-tab' }, 'Crear cuenta');

  function syncTabs() {
    tabLogin.classList.toggle('is-active', mode === 'login');
    tabRegistro.classList.toggle('is-active', mode === 'registro');
  }

  function renderForm() {
    clearContainer(alertHost);
    clearContainer(formHost);

    if (mode === 'login') {
      const correoInput = el('input', {
        type: 'email',
        id: 'login-correo',
        name: 'correo',
        className: 'field-control',
        placeholder: 'nombre@empresa.com',
        autocomplete: 'email',
        required: true,
      });
      const passInput = el('input', {
        type: 'password',
        id: 'login-contrasena',
        name: 'contrasena',
        className: 'field-control',
        placeholder: 'Ingresa tu contraseña',
        autocomplete: 'current-password',
        required: true,
      });
      const submitBtn = el('button', { type: 'submit', className: 'btn btn--primary', style: { width: '100%' } }, 'Ingresar a IRIS');

      const form = el(
        'form',
        {
          noValidate: true,
          style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
          onSubmit: async (ev) => {
            ev.preventDefault();
            clearContainer(alertHost);
            const correo = correoInput.value.trim().toLowerCase();
            const contrasena = passInput.value;

            const errs = [];
            if (!correo) errs.push({ campo: 'correo', mensaje: 'Ingresa tu correo electrónico.' });
            if (!contrasena) errs.push({ campo: 'contrasena', mensaje: 'Ingresa tu contraseña.' });
            if (errs.length > 0) {
              applyFormErrors(form, errs);
              return;
            }

            setBusy(submitBtn, true, 'Verificando acceso...');
            try {
              const user = await irisApi.auth.login({ correo, contrasena });
              showToast(`Bienvenido, ${user.nombre}.`, 'success');
              await onAuthenticated?.(user);
            } catch (err) {
              if (err instanceof ApiError && err.errors.length > 0) {
                applyFormErrors(form, err.errors);
              }
              alertHost.appendChild(
                createAlert({
                  type: 'error',
                  title: 'No fue posible iniciar sesión',
                  message: err.message,
                }),
              );
            } finally {
              setBusy(submitBtn, false);
            }
          },
        },
        [
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'login-correo' }, 'Correo electrónico'),
            correoInput,
            el('span', { className: 'field-error', dataset: { errorFor: 'correo' } }),
          ]),
          el('div', { className: 'field-group' }, [
            el('label', { className: 'field-label', for: 'login-contrasena' }, 'Contraseña'),
            passInput,
            el('span', { className: 'field-error', dataset: { errorFor: 'contrasena' } }),
          ]),
          submitBtn,
        ],
      );

      const quickAccess = el('div', { style: { marginTop: '0.45rem', paddingTop: '0.9rem', borderTop: '1px solid var(--glass-border)' } }, [
        el('p', { className: 'field-hint text-justify', style: { margin: '0 0 0.55rem' } }, 'Acceso rápido de demostración por perfil para explorar las tres interfaces en entorno local:'),
        el('div', { className: 'auth-quick-grid' }, [
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              onClick: async () => {
                correoInput.value = 'usuario@iris.local';
                passInput.value = 'Usuario1234!';
                form.dispatchEvent(new Event('submit', { cancelable: true }));
              },
            },
            'Usuario',
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              onClick: async () => {
                correoInput.value = 'elena.ruiz@iris.local';
                passInput.value = 'Tecnico1234!';
                form.dispatchEvent(new Event('submit', { cancelable: true }));
              },
            },
            'Técnico / Experto',
          ),
          el(
            'button',
            {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              onClick: async () => {
                correoInput.value = 'admin@iris.local';
                passInput.value = 'Admin1234!';
                form.dispatchEvent(new Event('submit', { cancelable: true }));
              },
            },
            'Administrador',
          ),
        ]),
      ]);

      formHost.appendChild(form);
      formHost.appendChild(quickAccess);
      return;
    }

    const nombreInput = el('input', {
      type: 'text',
      id: 'reg-nombre',
      name: 'nombre',
      className: 'field-control',
      maxLength: 100,
      placeholder: 'Nombre y apellido',
      required: true,
    });
    const correoInput = el('input', {
      type: 'email',
      id: 'reg-correo',
      name: 'correo',
      className: 'field-control',
      maxLength: 150,
      placeholder: 'nombre@empresa.com',
      required: true,
    });
    const passInput = el('input', {
      type: 'password',
      id: 'reg-contrasena',
      name: 'contrasena',
      className: 'field-control',
      placeholder: 'Mínimo 8 caracteres',
      required: true,
    });
    const submitBtn = el('button', { type: 'submit', className: 'btn btn--primary', style: { width: '100%' } }, 'Crear mi cuenta');

    const regForm = el(
      'form',
      {
        noValidate: true,
        style: { display: 'flex', flexDirection: 'column', gap: '0.85rem' },
        onSubmit: async (ev) => {
          ev.preventDefault();
          clearContainer(alertHost);
          const payload = {
            nombre: nombreInput.value.trim(),
            correo: correoInput.value.trim().toLowerCase(),
            contrasena: passInput.value,
          };

          const errs = [];
          if (!payload.nombre) errs.push({ campo: 'nombre', mensaje: 'Ingresa tu nombre completo.' });
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.correo)) {
            errs.push({ campo: 'correo', mensaje: 'Ingresa un correo electrónico válido.' });
          }
          if (payload.contrasena.length < 8) {
            errs.push({ campo: 'contrasena', mensaje: 'La contraseña debe tener al menos 8 caracteres.' });
          }
          if (errs.length > 0) {
            applyFormErrors(regForm, errs);
            return;
          }

          setBusy(submitBtn, true, 'Creando cuenta...');
          try {
            const user = await irisApi.auth.registro(payload);
            showToast(`Cuenta creada. Bienvenido, ${user.nombre}.`, 'success');
            await onAuthenticated?.(user);
          } catch (err) {
            if (err instanceof ApiError && err.errors.length > 0) {
              applyFormErrors(regForm, err.errors);
            }
            alertHost.appendChild(
              createAlert({
                type: 'error',
                title: 'No se pudo completar el registro',
                message: err.message,
                details: err.errors || [],
              }),
            );
          } finally {
            setBusy(submitBtn, false);
          }
        },
      },
      [
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'reg-nombre' }, 'Nombre completo *'),
          nombreInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'nombre' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'reg-correo' }, 'Correo electrónico *'),
          correoInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'correo' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'reg-contrasena' }, 'Contraseña *'),
          passInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'contrasena' } }),
        ]),
        el(
          'p',
          { className: 'field-hint text-justify', style: { margin: 0 } },
          'Las cuentas registradas desde este formulario inician con acceso de Usuario para reportar solicitudes, consultar al asistente inteligente y compartir guías.',
        ),
        submitBtn,
      ],
    );

    formHost.appendChild(regForm);
  }

  tabLogin.addEventListener('click', () => {
    mode = 'login';
    syncTabs();
    renderForm();
  });

  tabRegistro.addEventListener('click', () => {
    mode = 'registro';
    syncTabs();
    renderForm();
  });

  const themeBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--ghost btn--sm',
      onClick: () => {
        const next = onToggleTheme?.();
        themeBtn.textContent = next === 'light' ? '🌙 Modo oscuro' : '☀ Modo claro';
      },
    },
    theme === 'light' ? '🌙 Modo oscuro' : '☀ Modo claro',
  );

  const hero = el('div', { className: 'auth-hero' }, [
    el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' } }, [
      el('span', { className: 'auth-hero__badge' }, [createIcon('spark', 15), 'Plataforma IRIS']),
      themeBtn,
    ]),
    el('div', {}, [
      el('h1', { style: { margin: '0 0 0.7rem', fontSize: 'clamp(1.65rem, 2.6vw, 2.2rem)', color: '#CCD0CF', lineHeight: '1.15' } }, 'Soporte Tecnológico Inteligente'),
      el(
        'p',
        { className: 'text-justify', style: { margin: 0, fontSize: '0.93rem', color: '#9BA8AB', lineHeight: '1.65' } },
        'Centraliza el seguimiento de solicitudes, consulta orientación respaldada por guías verificadas en tiempo real y visualiza indicadores operativos según tu rol dentro de la organización.',
      ),
    ]),
    el('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.55rem', fontSize: '0.82rem', color: '#9BA8AB' } }, [
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '0.5rem' } }, [createIcon('check', 16), 'Control de acceso autenticado por rol']),
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '0.5rem' } }, [createIcon('book', 16), 'Biblioteca colaborativa de guías verificadas']),
      el('div', { style: { display: 'flex', alignItems: 'center', gap: '0.5rem' } }, [createIcon('trend', 16), 'Métricas de atención y desempeño en vivo']),
    ]),
  ]);

  const formPane = el('div', { className: 'auth-form-pane' }, [
    el('div', {}, [
      el('h2', { style: { margin: 0, fontSize: '1.35rem', fontWeight: '750' } }, 'Bienvenido'),
      el('p', { className: 'field-hint text-justify', style: { margin: '0.25rem 0 0' } }, 'Inicia sesión con tus credenciales o crea una nueva cuenta de usuario.'),
    ]),
    el('div', { className: 'auth-tabs', role: 'tablist' }, [tabLogin, tabRegistro]),
    alertHost,
    formHost,
  ]);

  container.appendChild(el('section', { className: 'auth-shell', 'aria-label': 'Autenticación de usuario' }, [
    el('div', { className: 'auth-card' }, [hero, formPane]),
  ]));

  renderForm();
}
