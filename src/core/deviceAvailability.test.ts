import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeDeviceAvailability, probeDeviceAvailability, shouldWaitForDeviceDownload } from './deviceAvailability';
test('documented states pass unchanged', () => {
  for (const state of ['available', 'downloadable', 'downloading', 'unavailable']) assert.equal(normalizeDeviceAvailability(state), state);
});
test('only device-only calls wait for local model installation', () => {
  for (const availability of ['downloadable', 'downloading']) {
    assert.equal(shouldWaitForDeviceDownload(availability, false), true);
    assert.equal(shouldWaitForDeviceDownload(availability, true), false);
  }
  for (const availability of ['available', 'unavailable', 'unknown', 'check-failed', 'not-exposed']) {
    assert.equal(shouldWaitForDeviceDownload(availability, false), false);
    assert.equal(shouldWaitForDeviceDownload(availability, true), false);
  }
});
test('unexpected strings do not enter exported diagnostics', () => {
  for (const state of ['available private-id', 'AVAILABLE', '', 'private/token']) assert.equal(normalizeDeviceAvailability(state), 'unknown');
});
test('non-string values fail closed', () => {
  for (const state of [null, undefined, 1, {}, ['available']]) assert.equal(normalizeDeviceAvailability(state), 'unknown');
});
test('probe normalizes successful response', async () => {
  assert.equal(await probeDeviceAvailability(async () => 'available', 100), 'available');
  assert.equal(await probeDeviceAvailability(async () => 'private-id', 100), 'unknown');
});
test('probe hides synchronous and asynchronous failures', async () => {
  assert.equal(await probeDeviceAvailability(() => { throw new Error('private'); }, 100), 'check-failed');
  assert.equal(await probeDeviceAvailability(async () => { throw new Error('private'); }, 100), 'check-failed');
});
test('pending probe returns failure on deadline and late rejection is handled', async () => {
  let reject!: (reason: Error) => void;
  const pending = new Promise<unknown>((_, fail) => { reject = fail; });
  assert.equal(await probeDeviceAvailability(() => pending, 5), 'check-failed');
  reject(new Error('late failure'));
  await new Promise(resolve => setTimeout(resolve, 0));
});
