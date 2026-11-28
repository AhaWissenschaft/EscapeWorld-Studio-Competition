import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { parseWorldFile } from './worldFile';

const fixture = readFileSync(new URL('../../examples/mvp-1.6.json', import.meta.url), 'utf8');

test('imports an original MVP export and round-trips to the current format', () => {
  const [room] = parseWorldFile(fixture);
  assert.equal(room.w, 8);
  assert.equal(room.modules[0].angle, 90);
  assert.equal(room.zones.ax, 1.5);
  assert.equal(room.rule.order, 'AB');
  assert.deepEqual(parseWorldFile(JSON.stringify({ schemaVersion: '2.5.0', worldRooms: [room] })), [room]);
});

test('rejects invalid legacy geometry', () => {
  const legacy = JSON.parse(fixture);
  legacy.modules[0].w = -1;
  assert.throws(() => parseWorldFile(JSON.stringify(legacy)));
});

test('preserves original MVP 1.6 room dimension limits across a current-format round trip', () => {
  for (const dimensions of [{ w: 2, d: 2, h: 2 }, { w: 30, d: 30, h: 10 }]) {
    const legacy = JSON.parse(fixture);
    legacy.room = dimensions;
    const [room] = parseWorldFile(JSON.stringify(legacy));
    assert.deepEqual({ w: room.w, d: room.d, h: room.h }, dimensions);
    const [restored] = parseWorldFile(JSON.stringify({ schemaVersion: '2.5.0', worldRooms: [room] }));
    assert.deepEqual({ w: restored.w, d: restored.d, h: restored.h }, dimensions);
  }
});

test('rejects room dimensions outside the original MVP range', () => {
  for (const dimensions of [{ w: 1.99, d: 8, h: 3 }, { w: 30.01, d: 8, h: 3 }, { w: 8, d: 8, h: 10.01 }]) {
    const legacy = JSON.parse(fixture);
    legacy.room = dimensions;
    assert.throws(() => parseWorldFile(JSON.stringify(legacy)));
  }
});
