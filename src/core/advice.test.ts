import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAdvice } from './advice';

test('only accepts bounded advice for the requested planning domain', () => {
  const advice = { action: 'review_clearance', explanation: 'Inspect the obstruction and rerun the route model.' };
  assert.deepEqual(parseAdvice(JSON.stringify(advice), 'route'), advice);
  assert.throws(() => parseAdvice(JSON.stringify({ ...advice, widthM: 100 }), 'route'));
  assert.throws(() => parseAdvice(JSON.stringify(advice), 'optics'));
  assert.throws(() => parseAdvice(JSON.stringify({ ...advice, explanation: 'x'.repeat(801) }), 'route'));
});
