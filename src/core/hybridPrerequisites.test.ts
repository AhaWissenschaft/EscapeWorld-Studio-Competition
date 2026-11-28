import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isJsonConfigResponse, hasAttestationToken } from './hybridPrerequisites';
test('accepts JSON media type with optional parameters and case variation', () => {
  for (const value of ['application/json', 'Application/JSON; charset=utf-8']) assert.equal(isJsonConfigResponse(value), true);
});
test('rejects missing or misleading media types', () => {
  for (const value of [null, '', 'text/application/json', 'application/jsonp', 'text/html; note=application/json']) assert.equal(isJsonConfigResponse(value), false);
});
test('requires a nonblank attestation token', () => {
  for (const value of [null, undefined, 123, '', ' \t']) assert.equal(hasAttestationToken(value), false);
  assert.equal(hasAttestationToken('synthetic-token'), true);
});
