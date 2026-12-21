import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeApiBaseUrl } from './apiUrl';

const FALLBACK = 'http://10.0.2.2:5000/api';

test('normalizeApiBaseUrl appends /api when omitted and strips trailing slashes', () => {
  assert.equal(normalizeApiBaseUrl('http://192.168.1.10:5000', FALLBACK), 'http://192.168.1.10:5000/api');
  assert.equal(normalizeApiBaseUrl('http://192.168.1.10:5000/', FALLBACK), 'http://192.168.1.10:5000/api');
  assert.equal(normalizeApiBaseUrl('https://api.gwanglab.app///', FALLBACK), 'https://api.gwanglab.app/api');
});

test('normalizeApiBaseUrl does not duplicate /api when already present', () => {
  assert.equal(normalizeApiBaseUrl('http://192.168.1.10:5000/api', FALLBACK), 'http://192.168.1.10:5000/api');
  assert.equal(normalizeApiBaseUrl('http://192.168.1.10:5000/api/', FALLBACK), 'http://192.168.1.10:5000/api');
  assert.equal(normalizeApiBaseUrl('https://api.gwanglab.app/API', FALLBACK), 'https://api.gwanglab.app/API');
});

test('normalizeApiBaseUrl uses fallback when empty or undefined', () => {
  assert.equal(normalizeApiBaseUrl(undefined, FALLBACK), FALLBACK);
  assert.equal(normalizeApiBaseUrl('   ', FALLBACK), FALLBACK);
  assert.equal(normalizeApiBaseUrl('', 'http://localhost:5000'), 'http://localhost:5000/api');
});

