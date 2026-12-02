import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { irisApi } from '../js/api.js';

// Copia de docs/openapi.json de iris-backend. Al cambiar el contrato del backend, se vuelve a copiar aquí.
const openapi = JSON.parse(readFileSync(new URL('./support/openapi.backend.json', import.meta.url), 'utf8'));

// Aplana irisApi (incluye los grupos anidados) en pares [nombre, función].
function metodos(obj, prefijo = '') {
  return Object.entries(obj).flatMap(([nombre, valor]) =>
    typeof valor === 'function'
      ? [[`${prefijo}${nombre}`, valor]]
      : metodos(valor, `${prefijo}${nombre}.`),
  );
}

// '/incidentes/7/estado' → '/incidentes/{id}/estado', para compararla con las rutas del contrato.
const plantilla = (ruta) => ruta.replace(/\/\d+(?=\/|$)/g, '/{id}');

describe('Contrato: el cliente solo llama a rutas que el backend documenta', () => {
  const llamadas = [];
  const fetchOriginal = globalThis.fetch;

  before(async () => {
    globalThis.fetch = async (url, init = {}) => {
      const ruta = new URL(url).pathname.replace(/^\/api\/v1/, '');
      llamadas.push({ metodo: (init.method || 'GET').toLowerCase(), ruta: plantilla(ruta) });
      return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    for (const [nombre, fn] of metodos(irisApi)) {
      // Los argumentos solo necesitan ser válidos para el cliente: 7 sirve de id, de cuerpo vacío o de valor.
      await fn(7, { puntuacion: 5, rol: 'usuario', titulo: 'x', nombre: 'x', correo: 'a@b.co', estadoId: 1 }).catch(() => {});
    }
  });

  after(() => {
    globalThis.fetch = fetchOriginal;
  });

  it('cada método del cliente hace exactamente una llamada', () => {
    assert.equal(llamadas.length, metodos(irisApi).length);
  });

  it('cada llamada existe en docs/openapi.json con su verbo', () => {
    const faltantes = llamadas
      .filter(({ metodo, ruta }) => !openapi.paths?.[ruta]?.[metodo])
      .map(({ metodo, ruta }) => `${metodo.toUpperCase()} ${ruta}`);
    assert.deepEqual([...new Set(faltantes)], []);
  });
});
