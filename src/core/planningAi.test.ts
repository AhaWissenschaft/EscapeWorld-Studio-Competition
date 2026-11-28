import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCorrectionRequest, parseDraftProposal, parseCorrectionResponse, verifyInferenceSource, acceptLocalBrief } from './planningAi';

const draft = {
  widthM: 8, depthM: 6, heightM: 3,
  source: { x: 1, y: 1.5, z: 1, angle: 0 },
  sensorA: { x: 3, y: 3 }, sensorB: { x: 3, y: 4.4 },
  objects: [{ catalogId: 'cat-mirror-precision', x: 3, y: 1.5, angle: 45 }]
};

test('V10 draft maps to real CAD objects, ray, sensors and rule through the room schema', () => {
  const room = parseDraftProposal(JSON.stringify(draft), 'test-room', 'en');
  assert.equal(room.modules[0].type, 'mirror');
  assert.equal(room.modules[0].x, 3);
  assert.equal(room.rule.order, 'AB');
  assert.equal(room.zones.by, 4.4);
  assert.equal(room.ray.z, 1);
});

test('V11 reject unknown catalog items, extra output keys, out-of-room source and oversized output', () => {
  assert.throws(() => parseDraftProposal(JSON.stringify({ ...draft, extra: true }), 'test', 'en'));
  assert.throws(() => parseDraftProposal(JSON.stringify({ ...draft, objects: [{ ...draft.objects[0], catalogId: 'unknown' }] }), 'test', 'en'));
  assert.throws(() => parseDraftProposal(JSON.stringify({ ...draft, source: { ...draft.source, x: 9 } }), 'test', 'en'));
  assert.throws(() => parseDraftProposal(' '.repeat(20001), 'test', 'en'));
});

test('V12 correction payload excludes project identifiers, private names and user text', () => {
  const facts = { roomWidthM: 8, roomDepthM: 6, source: { ...draft.source, address: 'SECRET' },
    sensors: [{ x: 3, y: 3, radius: 0.2, hit: false, name: 'SECRET' }], reflections: 0, ready: false,
    selected: { x: 3, y: 2.2, angle: 45, kind: 'mirror', id: 'SECRET' }, brief: 'SECRET' } as const;
  const payload = buildCorrectionRequest(facts, 'en');
  assert.doesNotMatch(payload, /SECRET|address|brief/);
  assert.match(payload, /2\.2/);
});

test('V13 local-only rejects cloud or unknown inference sources and rejects cloud-routed briefs', () => {
  assert.throws(() => verifyInferenceSource('in_cloud', false));
  assert.throws(() => verifyInferenceSource(undefined, true));
  assert.equal(verifyInferenceSource('on_device', false), 'on_device');
  assert.equal(verifyInferenceSource('in_cloud', true), 'in_cloud');
  assert.throws(() => acceptLocalBrief('Private brief', true));
  assert.equal(acceptLocalBrief('Private brief', false), 'Private brief');
});

test('V14 correction cannot target another object or carry executable fields', () => {
  const suggestion = { x: 3, y: 1.5, angle: 45, explanation: 'Return the mirror to the ray.' };
  assert.deepEqual(parseCorrectionResponse(JSON.stringify(suggestion), 'known'), { correction: { id: 'known', x: 3, y: 1.5, angle: 45 }, explanation: suggestion.explanation });
  assert.throws(() => parseCorrectionResponse(JSON.stringify({ ...suggestion, id: 'other' }), 'known'));
});
