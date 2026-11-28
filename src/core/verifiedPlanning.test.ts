import { test } from 'node:test';
import assert from 'node:assert/strict';
import reference from '../../examples/verification-lab.json';
import { parseWorldFile } from './worldFile';
import { analyzeRoom, compareAnalysis, reviewCorrection, confirmCorrection, createTechnicalReport } from './verifiedPlanning';

const fixture = () => parseWorldFile(JSON.stringify(reference))[0];
const reflect = (y = 1.5) => {
  const room = fixture();
  room.modules[0].y = y;
  return room;
};

test('V01 reference predicts one 90° reflection at (3 m, 1.5 m), A then B, with no findings', () => {
  const analysis = analyzeRoom(fixture());
  assert.equal(analysis.trace.hits.length, 1);
  const hit = analysis.trace.hits[0];
  assert.ok(Math.abs(hit.x - 3) < 1e-8 && Math.abs(hit.y - 1.5) < 1e-8);
  assert.ok(Math.abs(hit.outgoingDeg - 90) < 1e-8);
  assert.deepEqual(analysis.zones.hits.map(sensor => sensor.id), ['A', 'B']);
  assert.equal(analysis.logic.ready, true);
  assert.deepEqual(analysis.findings, []);
});

test('V02 shifting mirror to y=2.2 m loses both detector hits and the ordered signal', () => {
  const before = analyzeRoom(fixture());
  const after = analyzeRoom(reflect(2.2));
  assert.equal(after.trace.hits.length, 0);
  assert.deepEqual(after.zones.hits, []);
  assert.equal(after.logic.ready, false);
  assert.deepEqual(compareAnalysis(before, after).added.map(f => f.code), ['sensor-missed', 'sensor-missed', 'logic-unmet']);
  assert.equal(after.egress.allExitsClear, true);
});

test('V03 cabinet blocks the north exit independently of the optical circuit', () => {
  const room = fixture();
  Object.assign(room.obstacles[0], { x: 6.5, y: 0.5 });
  const analysis = analyzeRoom(room);
  assert.equal(analysis.egress.allExitsClear, false);
  assert.equal(analysis.logic.ready, true);
  assert.ok(analysis.findings.some(f => f.code === 'exit-blocked' && f.detail === 'emergency-exit'));
});

test('V04 reversing AB to BA makes the sequence fail with both sensors still hit', () => {
  const room = fixture();
  room.rule.order = 'BA';
  const result = analyzeRoom(room);
  assert.deepEqual(result.zones.hits.map(sensor => sensor.id), ['A', 'B']);
  assert.equal(result.logic.ready, false);
  assert.deepEqual(result.findings.map(f => f.code), ['logic-unmet']);
});

test('V05 out-of-bounds and overlapping sensors are independent input faults', () => {
  const room = fixture();
  room.zones.ax = 0.1;
  assert.equal(analyzeRoom(room).zones.reason, 'zone-out-of-bounds');
  Object.assign(room.zones, { ax: 3, ay: 3, bx: 3, by: 3 });
  assert.equal(analyzeRoom(room).zones.reason, 'overlapping-zones');
});

test('V06 correction is staged and restores ordered hits only after confirmation', () => {
  const room = reflect(2.2);
  const reviewed = reviewCorrection(room, { id: 'mirror-1', x: 3, y: 1.5, angle: 45 });
  assert.equal(room.modules[0].y, 2.2);
  assert.equal(reviewed.eligible, true);
  assert.equal(reviewed.delta.resolved.length, 3);
  assert.equal(confirmCorrection(room, reviewed).modules[0].y, 1.5);
});

test('V07 unknown, out-of-bounds and worsening corrections cannot be applied', () => {
  const room = reflect(2.2);
  assert.throws(() => reviewCorrection(room, { id: 'unknown', x: 3, y: 1.5, angle: 45 }));
  const invalid = reviewCorrection(room, { id: 'mirror-1', x: 0, y: 1.5, angle: 45 });
  assert.equal(invalid.eligible, false);
  assert.throws(() => confirmCorrection(room, invalid));
  const stale = reviewCorrection(room, { id: 'mirror-1', x: 3, y: 1.5, angle: 45 });
  room.w = 9;
  assert.throws(() => confirmCorrection(room, stale), /changed/i);
});

test('V08 restoring a saved room reproduces the same trace, findings and evidence', () => {
  const room = fixture();
  const reopened = parseWorldFile(JSON.stringify({ schemaVersion: '2.5.0', worldRooms: [room] }))[0];
  assert.deepEqual(analyzeRoom(reopened), analyzeRoom(room));
  assert.deepEqual(createTechnicalReport(reopened, 0.25), createTechnicalReport(room, 0.25));
});

test('V09 a stored latched state cannot hide failed cold-start sensor logic', () => {
  const room = reflect(2.2);
  room.puzzleState.active = true;
  assert.equal(analyzeRoom(room).logic.ready, false);
});

test('V15 same-named obstacles cannot hide a newly introduced collision', () => {
  const room = reflect(2.2);
  const cabinet = room.obstacles[0];
  room.obstacles.push(
    { ...cabinet, id: 'cabinet-a', name: 'Matching box', x: 3, y: 2.2, w: 0.12, d: 0.12, h: 0.1 },
    { ...cabinet, id: 'cabinet-b', name: 'Matching box', x: 3, y: 1.5, w: 0.12, d: 0.12, h: 0.1 }
  );
  const review = reviewCorrection(room, { id: 'mirror-1', x: 3, y: 1.5, angle: 45 });
  assert.equal(review.after.logic.ready, true);
  assert.ok(review.delta.added.some(finding => finding.code === 'obstacle-overlap'));
  assert.equal(review.eligible, false);
});

test('V16 invalid exit offset or height is reported and excluded from routes', () => {
  for (const values of [{ offset: 8.2 }, { height: 4 }]) {
    const room = fixture();
    Object.assign(room.emergencyExit, values);
    const checks = analyzeRoom(room);
    assert.ok(checks.findings.some(finding => finding.code === 'exit-invalid' && finding.detail === 'emergency-exit'));
    assert.equal(checks.egress.allExitsClear, false);
    assert.ok(checks.egress.routes.every(route => route.targetExitId !== 'emergency-exit'));
  }
});

test('V17 missing exit sign remains a visible model assumption', () => {
  const room = fixture();
  room.emergencyExit.illuminatedSign = false;
  assert.ok(analyzeRoom(room).findings.some(finding => finding.code === 'exit-sign-unconfirmed'));
});

test('V18 restoring sensor hits cannot approve a moved mirror that still penetrates the room boundary', () => {
  const room = reflect(2.2);
  room.modules[0].z = -0.1;
  const review = reviewCorrection(room, { id: 'mirror-1', x: 3, y: 1.5, angle: 45 });
  assert.equal(review.after.logic.ready, true);
  assert.equal(review.eligible, false);
});
