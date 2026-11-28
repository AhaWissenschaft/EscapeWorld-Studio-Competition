import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateCommissioningCircuit, readCommissioningDetectors } from './commissioningCircuit';
import {
  EXPERIENCE_MODULES, solveExperience, validateExperienceRequirements, type ExperienceRequirements
} from './experienceModules';
import { boxesOverlap3D, itemBounds } from './escapeGeometry';
import { analyzeRoom } from './verifiedPlanning';
import { parseWorldFile } from './worldFile';

const mirrorDemo: ExperienceRequirements = {
  title: 'Mirror and receiver', theme: 'lab', w: 8, d: 6, h: 3, maxPowerW: 60,
  moduleIds: ['optical-source', 'planar-mirror', 'optical-receiver', 'control-relay', 'status-indicator', 'puzzle-lock']
};

test('the twelve neutral versioned demo modules can be placed together as real CAD objects', () => {
  assert.equal(EXPERIENCE_MODULES.length, 12);
  assert.equal(new Set(EXPERIENCE_MODULES.map(module => module.id)).size, 12);
  for (const module of EXPERIENCE_MODULES) {
    assert.match(module.version, /^\d+\.\d+\.\d+$/);
    assert.equal(module.evidence, 'synthetic-demo');
    assert.ok(module.parts.length > 0);
  }
  const result = solveExperience({ ...mirrorDemo, w: 12, d: 9, maxPowerW: 120, moduleIds: EXPERIENCE_MODULES.map(module => module.id) });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  if (!result.ok) return;
  assert.equal(result.billOfMaterials.length, 12);
  assert.equal(result.room.modules.length + result.room.obstacles.length, 13);
  assert.equal(result.billOfMaterials.reduce((sum, line) => sum + line.powerW, 0), result.powerW);
  assert.equal(result.analysis.issues.filter(issue => issue.severity === 'error').length, 0);
  const volumes = result.room.obstacles.map(item => itemBounds(item));
  assert.equal(volumes.some((box, index) => volumes.slice(index + 1).some(other => boxesOverlap3D(box, other))), false);
});

test('mirror case produces a reproducible room, actual ordered hits and a computed circuit release', () => {
  const first = solveExperience(mirrorDemo);
  const second = solveExperience({ ...mirrorDemo, moduleIds: [...mirrorDemo.moduleIds].reverse() });
  assert.deepEqual(first, second);
  assert.equal(first.ok, true, JSON.stringify(first.diagnostics));
  if (!first.ok) return;
  assert.equal(first.analysis.trace.hits.length, 1);
  assert.deepEqual(first.analysis.logic.hitIds, ['A', 'B']);
  assert.equal(first.analysis.logic.ready, true);
  assert.equal(first.verification.releasedVirtualLocks, 1);
  const changed = structuredClone(first.room);
  const mirror = changed.modules.find(item => item.type === 'mirror');
  assert.ok(mirror);
  mirror.y += 0.7;
  const changedAnalysis = analyzeRoom(changed);
  assert.deepEqual(changedAnalysis.logic.hitIds, []);
  assert.equal(changedAnalysis.logic.ready, false);
  const circuit = evaluateCommissioningCircuit(changed.commissioningCircuit, readCommissioningDetectors(changedAnalysis));
  assert.equal(circuit.outputs.get('puzzle-lock'), false);
});

test('both manual and AI requirements reject unknown, duplicate and extra data before the solver can apply it', () => {
  assert.deepEqual(validateExperienceRequirements(mirrorDemo), mirrorDemo);
  for (const [input, code] of [
    [{ ...mirrorDemo, moduleIds: ['unknown-module'] }, 'unknown-module'],
    [{ ...mirrorDemo, moduleIds: ['workbench', 'workbench'] }, 'duplicate-module'],
    [{ ...mirrorDemo, w: Infinity }, 'invalid-requirements'],
    [{ ...mirrorDemo, maxPowerW: -1 }, 'invalid-requirements'],
    [{ ...mirrorDemo, moduleIds: ['workbench'], room: { id: 'injected' } }, 'invalid-requirements']
  ] as const) {
    assert.throws(() => validateExperienceRequirements(input));
    const result = solveExperience(input);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0]?.code, code);
    assert.equal('room' in result, false);
  }
});

test('incompatible modules, undersized rooms and power limits are rejected with actionable diagnostics', () => {
  const dependency = solveExperience({ ...mirrorDemo, moduleIds: ['control-relay', 'puzzle-lock'] });
  assert.equal(dependency.ok, false);
  assert.ok(dependency.diagnostics.some(issue => issue.code === 'missing-dependency' && issue.moduleIds?.includes('control-relay')));
  const detachedLock = solveExperience({ ...mirrorDemo, moduleIds: ['puzzle-lock'] });
  assert.ok(detachedLock.diagnostics.some(issue => issue.messageEn.includes('Control relay')));
  const undersized = solveExperience({ ...mirrorDemo, w: 3, d: 3 });
  assert.equal(undersized.ok, false);
  assert.ok(undersized.diagnostics.some(issue => issue.code === 'room-too-small'));
  const overBudget = solveExperience({ ...mirrorDemo, maxPowerW: 1 });
  assert.equal(overBudget.ok, false);
  assert.ok(overBudget.diagnostics.some(issue => issue.code === 'power-budget' && issue.messageEn.includes('1 W')));
});

test('fixed optical placement conflicts with the reserved opening in a compact layout', () => {
  const result = solveExperience({ ...mirrorDemo, w: 5, d: 5 });
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.some(issue =>
    issue.code === 'placement-failed' && issue.moduleIds?.includes('planar-mirror')));
});

test('route-model failure prevents accepting an otherwise compatible compact equipment selection', () => {
  const result = solveExperience({
    ...mirrorDemo, w: 3, d: 3, h: 2.2,
    moduleIds: ['manual-switch', 'pressure-trigger', 'control-relay', 'status-indicator',
      'puzzle-lock', 'sound-cue', 'storage-cabinet', 'workbench']
  });
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.some(issue => issue.code === 'route-conflict' && issue.severity === 'error'));
});

test('manual inputs exercise an AND relay without a fabricated detector signal', () => {
  const result = solveExperience({ ...mirrorDemo, moduleIds: ['manual-switch', 'pressure-trigger', 'control-relay', 'puzzle-lock'] });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  if (!result.ok) return;
  assert.equal(result.verification.releasedVirtualLocks, 1);
  assert.deepEqual(result.verification.testSwitches, ['manual-switch', 'pressure-trigger']);
  const graph = result.room.commissioningCircuit;
  assert.equal(evaluateCommissioningCircuit(graph).outputs.get('puzzle-lock'), false);
  assert.equal(evaluateCommissioningCircuit(graph, {}, new Set(['manual-switch'])).outputs.get('puzzle-lock'), false);
  assert.equal(evaluateCommissioningCircuit(graph, {}, new Set(result.verification.testSwitches)).outputs.get('puzzle-lock'), true);
});

test('project round-trip preserves module versions, CAD, and virtual graph and rejects modified module metadata', () => {
  const result = solveExperience(mirrorDemo);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  if (!result.ok) return;
  const room = result.room;
  const file = { schemaVersion: '2.5.0', worldRooms: [room] };
  const [reopened] = parseWorldFile(JSON.stringify(file));
  assert.deepEqual(reopened, room);
  assert.deepEqual(analyzeRoom(reopened), result.analysis);
  const originalDesign = room.experienceDesign;
  assert.ok(originalDesign);
  for (const modules of [
    [{ id: 'unreviewed-preset', version: '1.0.0' }],
    [{ id: 'planar-mirror', version: '99.0.0' }],
    [originalDesign.modules[0], originalDesign.modules[0]]
  ]) {
    assert.throws(() => parseWorldFile(JSON.stringify({
      ...file, worldRooms: [{ ...room, experienceDesign: { ...originalDesign, modules } }]
    })));
  }
});
