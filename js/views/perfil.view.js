/**
 * IRIS · Ajustes de Perfil Personal, Seguridad y Apariencia (Modo Claro / Oscuro)
 * Disponible de forma uniforme para Usuario, Técnico/Experto y Administrador/Jefe de Soporte.
 */

import { getRoleLabel } from '../config.js';
import { irisApi, ApiError } from '../api.js';
import {
  el,
  clearContainer,
  createAlert,
  applyFormErrors,
  setBusy,
  showToast,
} from '../ui.js';

export async function renderPerfilView(
  container,
  {
    currentUser,
    theme = 'dark',
    onUserUpdated,
    onToggleTheme,
    onLogout,
  },
) {
  const alertHost = el('div', {});

  const nombreInput = el('input', {
    type: 'text',
    id: 'perfil-nombre',
    name: 'nombre',
    className: 'field-control',
    maxLength: 100,
    value: currentUser?.nombre || '',
    required: true,
  });

  const correoInput = el('input', {
    type: 'email',
    id: 'perfil-correo',
    name: 'correo',
    className: 'field-control',
    maxLength: 150,
    value: currentUser?.correo || '',
    required: true,
  });

  const passActualInput = el('input', {
    type: 'password',
    id: 'perfil-pass-actual',
    name: 'contrasenaActual',
    className: 'field-control',
    placeholder: 'Solo si deseas cambiar tu contraseña',
    autocomplete: 'current-password',
  });

  const passNuevaInput = el('input', {
    type: 'password',
    id: 'perfil-pass-nueva',
    name: 'nuevaContrasena',
    className: 'field-control',
    placeholder: 'Mínimo 8 caracteres (opcional)',
    autocomplete: 'new-password',
  });

  const saveBtn = el('button', { type: 'submit', className: 'btn btn--primary' }, 'Guardar cambios');

  const form = el(
    'form',
    {
      noValidate: true,
      style: { display: 'flex', flexDirection: 'column', gap: '0.9rem' },
      onSubmit: async (ev) => {
        ev.preventDefault();
        clearContainer(alertHost);

        const payload = {
          nombre: nombreInput.value.trim(),
          correo: correoInput.value.trim().toLowerCase(),
          contrasenaActual: passActualInput.value,
          nuevaContrasena: passNuevaInput.value,
        };

        const errs = [];
        if (!payload.nombre) errs.push({ campo: 'nombre', mensaje: 'El nombre no puede estar vacío.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.correo)) {
          errs.push({ campo: 'correo', mensaje: 'Ingresa un correo electrónico válido.' });
        }
        if (payload.nuevaContrasena && payload.nuevaContrasena.length < 8) {
          errs.push({ campo: 'nuevaContrasena', mensaje: 'La nueva contraseña debe tener al menos 8 caracteres.' });
        }
        if (errs.length > 0) {
          applyFormErrors(form, errs);
          return;
        }

        setBusy(saveBtn, true, 'Guardando...');
        try {
          const updated = await irisApi.auth.actualizarPerfil(payload);
          passActualInput.value = '';
          passNuevaInput.value = '';
          onUserUpdated?.(updated);
          showToast('Datos personales actualizados correctamente.', 'success');
        } catch (err) {
          if (err instanceof ApiError && err.errors.length > 0) {
            applyFormErrors(form, err.errors);
          }
          alertHost.appendChild(
            createAlert({
              type: 'error',
              title: 'No se pudieron guardar los cambios',
              message: err.message,
              details: err.errors || [],
            }),
          );
        } finally {
          setBusy(saveBtn, false);
        }
      },
    },
    [
      alertHost,
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'perfil-nombre' }, 'Nombre completo *'),
          nombreInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'nombre' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'perfil-correo' }, 'Correo electrónico *'),
          correoInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'correo' } }),
        ]),
      ]),
      el('div', { className: 'form-grid-2' }, [
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'perfil-pass-actual' }, 'Contraseña actual'),
          passActualInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'contrasenaActual' } }),
        ]),
        el('div', { className: 'field-group' }, [
          el('label', { className: 'field-label', for: 'perfil-pass-nueva' }, 'Nueva contraseña'),
          passNuevaInput,
          el('span', { className: 'field-error', dataset: { errorFor: 'nuevaContrasena' } }),
        ]),
      ]),
      el('div', { style: { display: 'flex', justifyContent: 'flex-end' } }, [saveBtn]),
    ],
  );

  let currentTheme = theme;
  const themeBtn = el(
    'button',
    {
      type: 'button',
      className: 'btn btn--secondary',
      onClick: () => {
        currentTheme = onToggleTheme?.() || (currentTheme === 'dark' ? 'light' : 'dark');
        themeBtn.textContent = currentTheme === 'light' ? '🌙 Cambiar a modo oscuro' : '☀ Cambiar a modo claro';
        themeLabel.textContent = currentTheme === 'light' ? 'Modo claro activo' : 'Modo oscuro activo';
      },
    },
    currentTheme === 'light' ? '🌙 Cambiar a modo oscuro' : '☀ Cambiar a modo claro',
  );
  const themeLabel = el(
    'span',
    { className: 'field-hint' },
    currentTheme === 'light' ? 'Modo claro activo' : 'Modo oscuro activo',
  );

  const profilePanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Datos Personales y Credenciales'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Actualiza tu nombre visible, correo de contacto o contraseña de acceso manteniendo protegida tu sesión dentro de la plataforma.',
        ),
      ]),
      el('span', { className: 'hud-badge hud-badge--open' }, `Rol: ${getRoleLabel(currentUser?.rol)}`),
    ]),
    form,
  ]);

  const appearancePanel = el('section', { className: 'hud-panel' }, [
    el('div', { className: 'section-header' }, [
      el('div', {}, [
        el('h2', { className: 'section-header__title' }, 'Apariencia y Sesión'),
        el(
          'p',
          { className: 'section-header__desc text-justify' },
          'Elige entre el esquema oscuro de alto contraste o el esquema claro diurno respetando la paleta institucional de IRIS.',
        ),
      ]),
    ]),
    el('div', { className: 'theme-toggle-card' }, [
      el('div', {}, [
        el('strong', { style: { display: 'block', fontSize: '0.94rem' } }, 'Tema de la interfaz'),
        themeLabel,
      ]),
      themeBtn,
    ]),
    el('div', { style: { display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' } }, [
      el(
        'button',
        {
          type: 'button',
          className: 'btn btn--ghost',
          onClick: () => onLogout?.(),
        },
        'Cerrar sesión de forma segura',
      ),
    ]),
  ]);

  container.appendChild(profilePanel);
  container.appendChild(appearancePanel);
}
