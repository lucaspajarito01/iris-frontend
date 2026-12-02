/**
 * IRIS · Animación de carga previa al login.
 * Pantalla oscura → el ojo y el nombre emergen desde el fondo → el ojo gira,
 * la pupila se expande y a través de ella aparece la pantalla de login.
 */

const DURACION_ENTRADA_MS = 2900;
const DURACION_REVELADO_MS = 2200;

function prefiereMovimientoReducido() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function soportaMascaraAnimada() {
  return typeof CSS !== 'undefined' && 'registerProperty' in CSS;
}

function crearNodo() {
  const overlay = document.createElement('div');
  overlay.className = 'intro';
  overlay.setAttribute('aria-hidden', 'true');

  const ojo = document.createElement('img');
  ojo.className = 'intro__eye';
  ojo.src = './assets/branding/logo-iris-simbolo.png';
  ojo.alt = '';

  const nombre = document.createElement('p');
  nombre.className = 'intro__name';
  nombre.textContent = 'IRIS';

  overlay.append(ojo, nombre);
  return overlay;
}

/**
 * Monta la pantalla de carga de inmediato.
 * @returns {{ revelar: () => Promise<void>, descartar: () => void }}
 */
export function mostrarIntro() {
  const overlay = crearNodo();
  document.body.appendChild(overlay);

  const reducido = prefiereMovimientoReducido();
  const entradaTerminada = new Promise((resolve) => {
    setTimeout(resolve, reducido ? 0 : DURACION_ENTRADA_MS);
  });

  const quitar = () => overlay.remove();

  return {
    async revelar() {
      await entradaTerminada;
      await new Promise((resolve) => {
        const terminar = () => {
          overlay.removeEventListener('animationend', alTerminar);
          overlay.removeEventListener('transitionend', alTerminar);
          resolve();
        };
        const alTerminar = (ev) => {
          if (ev.target === overlay) terminar();
        };
        overlay.addEventListener('animationend', alTerminar);
        overlay.addEventListener('transitionend', alTerminar);
        setTimeout(terminar, DURACION_REVELADO_MS + 400);
        overlay.classList.add(soportaMascaraAnimada() ? 'is-revealing' : 'is-fading');
      });
      quitar();
    },

    descartar() {
      overlay.classList.add('is-fading');
      setTimeout(quitar, 500);
    },
  };
}
