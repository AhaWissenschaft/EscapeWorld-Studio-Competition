import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traceRay, normAngleDeg, reflectRay, itemBounds, detectDetector, samplePointAlongPath } from './escapeGeometry';

const room = { w: 10, d: 8, h: 3 };
const source = { x: 2, y: 4, angle: 0 };
const near = (a: number, b: number) => assert.ok(Math.abs(a-b) < 1e-7, `${a} != ${b}`);

test('room boundary wins over a fully exterior imported obstacle', () => {
  const result = traceRay(room, source, [], 8, {
    obstacles: [{ x: 12, y: 4, w: 1, d: 1, h: 2 }]
  });
  assert.equal(result.termination, 'room-boundary');
  near(result.path.at(-1)!.x, 10);
  near(result.path.at(-1)!.y, 4);
});

test('two perpendicular-path reflections terminate at the room boundary', () => {
  const result = traceRay(room, source, [
    { x: 5, y: 4, angle: 45, length: 1 },
    { x: 5, y: 6, angle: 45, length: 1 }
  ], 8);
  assert.equal(result.termination, 'room-boundary');
  assert.equal(result.hits.length, 2);
  near(result.hits[0].x, 5); near(result.hits[0].y, 4);
  near(result.hits[1].x, 5); near(result.hits[1].y, 6);
  near(result.path.at(-1)!.x, 10); near(result.path.at(-1)!.y, 6);
});

test('opaque obstacle at a mirror hit takes precedence', () => {
  const result = traceRay(room, source, [{ x: 5, y: 4, angle: 90, length: 1 }], 8, {
    obstacles: [{ x: 5.5, y: 4, w: 1, d: 1, h: 2 }]
  });
  assert.equal(result.termination, 'obstacle-blocked');
  assert.equal(result.hits.length, 0);
  near(result.path.at(-1)!.x, 5);
});

test('malformed opaque obstacles fail closed without a path or sensor hits', () => {
  const valid = { x: 4, y: 4, w: 0.5, d: 0.5, h: 2 };
  const malformed = [
    null, undefined, 'opaque',
    { x: 4, y: 4, d: 0.5, h: 2 },
    { ...valid, x: NaN }, { ...valid, y: Infinity },
    { ...valid, w: NaN }, { ...valid, w: Infinity }, { ...valid, w: 0 }, { ...valid, w: -1 },
    { ...valid, d: NaN }, { ...valid, d: Infinity }, { ...valid, d: 0 }, { ...valid, d: -1 },
    { ...valid, h: NaN }, { ...valid, h: Infinity }, { ...valid, h: 0 }, { ...valid, h: -1 },
    { ...valid, z: NaN }, { ...valid, z: Infinity },
    { ...valid, angle: NaN }, { ...valid, angle: Infinity },
    { x: Number.MAX_VALUE, y: 4, w: Number.MAX_VALUE, d: 1, h: 1 },
  ];
  for (const obstacle of malformed) {
    const result = traceRay(room, source, [], 8, {
      obstacles: [obstacle as never],
    });
    assert.equal(result.valid, false);
    assert.equal(result.termination, 'invalid-obstacle');
    assert.deepEqual(result.path, []);
    assert.deepEqual(result.hits, []);
  }
});

test('a non-array obstacle collection fails closed instead of being treated as empty', () => {
  const result = traceRay(room, source, [], 8, {
    obstacles: null as never,
  });
  assert.equal(result.valid, false);
  assert.equal(result.termination, 'invalid-obstacle');
  assert.deepEqual(result.path, []);
  assert.deepEqual(result.hits, []);
});

test('source inside opaque envelope stops before any free-space segment', () => {
  const result = traceRay(room, source, [], 8, {
    obstacles: [{ name: 'Opaque', x: 2, y: 4, w: 1, d: 1, h: 2 }]
  });
  assert.equal(result.termination, 'obstacle-blocked');
  assert.equal(result.blockedBy, 'Opaque');
  assert.deepEqual(result.path, [{ x: 2, y: 4 }]);
  assert.equal(result.hits.length, 0);
});

test('source below opaque envelope is not blocked in height-filtered mode', () => {
  const result = traceRay(room, source, [], 8, {
    check3dZ: true, rayZ: 0.5,
    obstacles: [{ x: 2, y: 4, w: 1, d: 1, h: 1, z: 1 }]
  });
  assert.equal(result.termination, 'room-boundary');
  near(result.path.at(-1)!.x, 10);
});

test('nonfinite room dimensions cannot produce a valid optical trace', () => {
  for (const badRoom of [{ ...room, w: Infinity }, { ...room, w: NaN }, { ...room, d: Infinity }, { ...room, d: NaN }]) {
    const result = traceRay(badRoom, source);
    assert.equal(result.valid, false);
    assert.equal(result.termination, 'invalid-source');
    assert.deepEqual(result.path, []);
  }
});

test('height-filtered rays reject invalid and exterior slices', () => {
  for (const rayZ of [-0.01, 3.01, NaN, Infinity]) {
    const result = traceRay(room, source, [], 8, { check3dZ: true, rayZ });
    assert.equal(result.valid, false);
    assert.deepEqual(result.path, []);
  }
  assert.equal(traceRay({ ...room, h: Infinity }, source, [], 8, { check3dZ: true }).valid, false);
});

test('valid floor and ceiling slices remain supported', () => {
  for (const rayZ of [0, 3]) {
    const result = traceRay(room, source, [], 8, { check3dZ: true, rayZ });
    assert.equal(result.termination, 'room-boundary');
    near(result.path.at(-1)!.x, 10);
  }
});


test('source on opaque envelope face cannot trace through the solid', () => {
  for (const angle of [0, 180]) {
    const result = traceRay(room, { ...source, angle }, [], 8, {
      obstacles: [{ x: 2.5, y: 4, w: 1, d: 1, h: 2 }]
    });
    assert.equal(result.termination, 'obstacle-blocked');
    assert.deepEqual(result.path, [{ x: 2, y: 4 }]);
  }
});
test('source separated from opaque face retains free-space propagation', () => {
  const result = traceRay(room, { ...source, x: 1.99 }, [], 8, {
    obstacles: [{ x: 2.5, y: 4, w: 1, d: 1, h: 2 }]
  });
  assert.equal(result.termination, 'obstacle-blocked');
  assert.equal(result.path.length, 2);
  near(result.path.at(-1)!.x, 2);
});

 test('reflection budget rejects fractional and unsafe integer values', () => {
  for (const limit of [0.5, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, -1, 1025]) {
    const result = traceRay(room, source, [], limit);
    assert.equal(result.valid, false);
    assert.equal(result.termination, 'invalid-limit');
    assert.deepEqual(result.path, []);
  }
});

test('zero reflection budget stops at first mirror without reflecting', () => {
  for (const angle of [45, 90]) {
    const result = traceRay(room, source, [{ x: 5, y: 4, angle, length: 1 }], 0);
    assert.equal(result.valid, true);
    assert.equal(result.termination, 'reflection-limit');
    assert.equal(result.hits.length, 0);
    near(result.path.at(-1)!.x, 5);
  }
});

 test('cyclic mirror traces have a bounded reflection budget', () => {
  const mirrors = [
    { x: 1, y: 4, angle: 90, length: 2 },
    { x: 5, y: 4, angle: 90, length: 2 }
  ];
  const rejected = traceRay(room, source, mirrors, 1025);
  assert.equal(rejected.termination, 'invalid-limit');
  assert.equal(rejected.valid, false);
  const bounded = traceRay(room, source, mirrors, 1024);
  assert.equal(bounded.termination, 'reflection-limit');
  assert.equal(bounded.hits.length, 1024);
  assert.equal(bounded.path.length, 1026);
});

test('periodic imported angles retain equivalent reflection and bounds', () => {
  const angle = 360 * 2 ** 40 + 45;
  const mirror = { x: 5, y: 4, angle: 45, length: 1 };
  const actual = traceRay(room, source, [{ ...mirror, angle }]);
  const expected = traceRay(room, source, [mirror]);
  assert.equal(actual.termination, expected.termination);
  assert.deepEqual(actual.path, expected.path);
  assert.equal(actual.hits.length, expected.hits.length);
  assert.deepEqual(reflectRay(0, angle), reflectRay(0, 45));
  assert.deepEqual(itemBounds({ x: 5, y: 4, w: 1, d: 0.2, h: 2, angle }),
    itemBounds({ x: 5, y: 4, w: 1, d: 0.2, h: 2, angle: 45 }));
});
test('extreme finite angles are reduced before conversion to radians', () => {
  assert.equal(normAngleDeg(Number.MAX_VALUE), 128);
  assert.equal(normAngleDeg(-Number.MAX_VALUE), -128);
  assert.deepEqual(reflectRay(0, Number.MAX_VALUE), reflectRay(0, 128));
});

test('height-filtered mirror rejects malformed explicit vertical dimensions', () => {
  const mirror = { x: 5, y: 4, angle: 45, length: 1 };
  for (const bad of [{ z: NaN }, { z: Infinity }, { h: NaN }, { h: Infinity },
    { h: 0 }, { h: -1 }, { z: Number.MAX_VALUE, h: Number.MAX_VALUE }]) {
    const result = traceRay(room, source, [{ ...mirror, ...bad }], 8,
      { check3dZ: true, rayZ: 1 });
    assert.equal(result.valid, false);
    assert.equal(result.termination, 'invalid-mirror');
    assert.deepEqual(result.path, []);
  }
});

test('height-filtered mirrors retain defaults and exclude elevated surfaces', () => {
  const mirror = { x: 5, y: 4, angle: 45, length: 1 };
  const options = { check3dZ: true, rayZ: 1 };
  assert.equal(traceRay(room, source, [mirror], 8, options).hits.length, 1);
  assert.equal(traceRay(room, source, [{ ...mirror, z: 2, h: 1 }], 8, options).hits.length, 0);
  assert.equal(traceRay(room, source, [{ ...mirror, h: NaN }]).hits.length, 1);
});

test('detector distance is first circle entry, not closest approach', () => {
  const trace = traceRay(room, source);
  near(detectDetector(trace, { x: 5, y: 4, radius: 1 }).alongDistance, 2);
  near(detectDetector(trace, { x: 5, y: 4.6, radius: 1 }).alongDistance, 2.2);
  near(detectDetector(trace, { x: 2, y: 4, radius: 1 }).alongDistance, 0);
  near(detectDetector(trace, { x: 10.5, y: 4, radius: 1 }).alongDistance, 7.5);
  near(detectDetector(trace, { x: 5, y: 5, radius: 1 }).alongDistance, 3);
});

 test('path sampling never extrapolates past a corner or drops short segments', () => {
  const path = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }];
  const next = samplePointAlongPath(path, 1 + 5e-10);
  assert.equal(next.x, 1);
  assert.ok(next.y > 0);
  assert.equal(samplePointAlongPath([{ x: 0, y: 0 }, { x: 5e-10, y: 0 }], 5e-10).x, 5e-10);
  assert.equal(samplePointAlongPath(path, 99).y, 1);
  assert.equal(samplePointAlongPath(path, -1).x, 0);
  assert.equal(samplePointAlongPath([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }], 0.5).x, 0.5);
});
