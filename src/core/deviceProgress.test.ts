import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boundedDeviceProgress } from './deviceProgress';

test('forwards valid monotonic progress and completion', () => {
  const values: number[] = [];
  const report = boundedDeviceProgress(value => values.push(value));
  [0, 0.25, 0.25, 0.1, 0.8, 1, 1].forEach(report);
  assert.deepEqual(values, [0, 0.25, 0.8, 1]);
});
test('rejects invalid progress without poisoning later updates', () => {
  const values: number[] = [];
  const report = boundedDeviceProgress(value => values.push(value));
  [NaN, Infinity, -Infinity, -0.1, 1.1, 0.5, 1].forEach(report);
  assert.deepEqual(values, [0.5, 1]);
});
test('each request has independent progress state', () => {
  const values: number[] = [];
  boundedDeviceProgress(value => values.push(value))(1);
  boundedDeviceProgress(value => values.push(value))(0);
  assert.deepEqual(values, [1, 0]);
});
