import assert from 'node:assert/strict';
import { test } from 'node:test';
import { safeDiagnosticFailure } from './diagnosticPrivacy';

test('known prerequisite is exported as a fixed label', () => {
  const reason = 'Firebase cloud configuration is incomplete.';
  assert.deepEqual(safeDiagnosticFailure(new Error(reason)), { code: 'prerequisite-failed', reason });
});
test('prefixed exception text and arbitrary SDK code are never exported', () => {
  const error = Object.assign(new Error('Firebase web configuration is missing. PRIVATE'), { code: 'private/customer-id' });
  assert.deepEqual(safeDiagnosticFailure(error), { code: 'diagnostic-failed', reason: undefined });
});
test('non-Error input is not exported', () => {
  assert.deepEqual(safeDiagnosticFailure({ code: 'secret', message: 'secret' }), { code: 'diagnostic-failed', reason: undefined });
});
