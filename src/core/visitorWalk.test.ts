import assert from 'node:assert/strict';
import test from 'node:test';
import { visitorStep } from './visitorWalk';
import type { StudioItem, WallSide } from '../types';

function room(wall: WallSide, obstacles: StudioItem[] = []) {
  return { w: 6, d: 6, modules: [], obstacles, door: { wall, width: 1, offset: 3, height: 2.1, depth: 0.18 } };
}

test('only the unlocked main opening admits a visitor, on each of the four walls', () => {
  for (const wall of ['north', 'west', 'south', 'east'] as const) {
    const far = wall === 'south' || wall === 'east';
    const point = (depth: number, along: number) => {
      const axis = far ? 6 - depth : depth;
      return wall === 'west' || wall === 'east' ? { x: axis, y: along } : { x: along, y: axis };
    };
    const step = (open: boolean, along: number, height = 1.62) =>
      visitorStep(room(wall), point(0.5, along), point(-0.3, along), open, height);
    assert.equal(step(true, 3), 'escaped');
    assert.equal(step(false, 3), 'blocked');
    assert.equal(step(true, 3.4), 'blocked');
    assert.equal(step(true, 3, 2.1), 'blocked');
    assert.equal(visitorStep(room(wall), point(-0.3, 3), point(0.3, 3), true, 1.62), 'walk');
  }
});

test('movement respects rotated obstacle envelopes and the clearance below overhead objects', () => {
  const shelf: StudioItem = { kind: 'obstacle', id: 'shelf', name: 'Shelf', x: 3, y: 3,
    z: 0, w: 2, d: 0.1, h: 1.8, angle: 90 };
  const cross = (item: StudioItem) => visitorStep(room('north', [item]), { x: 2, y: 3.75 },
    { x: 4, y: 3.75 }, false, 1.62);
  assert.equal(cross(shelf), 'blocked');
  assert.equal(cross({ ...shelf, angle: 0 }), 'walk');
  assert.equal(cross({ ...shelf, z: 2 }), 'walk');
});
