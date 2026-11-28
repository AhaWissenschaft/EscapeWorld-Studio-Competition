import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cadProjection } from './cadProjection';

test('3D viewport projection inverts floor coordinates and displacement at every camera yaw', () => {
  for (const yawDeg of [0, 36, 90, 180, 285]) {
    const projection = cadProjection({ w: 8, d: 6, h: 3 }, {
      width: 950, height: 700, yawDeg, pitch: 0.57, heightScale: 0.83, minimap: false, top: false
    });
    const first = projection.project(2.15, 1.18, 0);
    const next = projection.project(2.75, 1.95, 0);
    const world = projection.unprojectFloor(first.x, first.y);
    const delta = projection.unprojectDelta(next.x - first.x, next.y - first.y);
    assert.ok(Math.abs(world.x - 2.15) < 1e-9 && Math.abs(world.y - 1.18) < 1e-9);
    assert.ok(Math.abs(delta.x - 0.6) < 1e-9 && Math.abs(delta.y - 0.77) < 1e-9);
  }
});
