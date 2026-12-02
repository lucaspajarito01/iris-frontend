import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_API_BASE_URL,
  PRODUCTION_API_BASE_URL,
  PRODUCTION_HOST,
  resolveDefaultApiBaseUrl,
} from '../js/config.js';

describe('URL de la API según el dominio donde se sirve el frontend', () => {
  it('usa la API de producción solo en el dominio oficial', () => {
    assert.equal(resolveDefaultApiBaseUrl(PRODUCTION_HOST), PRODUCTION_API_BASE_URL);
    assert.equal(PRODUCTION_API_BASE_URL, 'https://api.lordepre.com/api/v1');
  });

  it('en local o en otro dominio mantiene la API local', () => {
    for (const host of ['localhost', '127.0.0.1', 'lucaspajarito01.github.io', 'app.lordepre.com.evil.test', undefined]) {
      assert.equal(resolveDefaultApiBaseUrl(host), DEFAULT_API_BASE_URL);
    }
  });
});
