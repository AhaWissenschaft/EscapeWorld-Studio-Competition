import { z } from 'zod';
import { EscapeGeometry as geometry } from './escapeGeometry';
import type { DetectorZone, PuzzleState, WorldRoom } from '../types';
import { parseWorldFile } from './worldFile';
import { evaluateCommissioningCircuit, readCommissioningDetectors } from './commissioningCircuit';

export const PLANNING_CLEARANCE_M = 0.25;

export function applyPulse(room: WorldRoom, state: PuzzleState, hitIds: string[]) {
  if (room.rule.mode === 'sequence') {
    return geometry.stepPuzzleSequence(state, hitIds, room.rule.order.match(/[ABC]/g) ?? []);
  }
  if (room.rule.mode === 'single') {
    return geometry.stepPuzzleRule(state, hitIds.length > 0, room.rule.req);
  }
  const needed = room.zones.count === '3' ? ['A', 'B', 'C'] : ['A', 'B'];
  const count = needed.filter(id => hitIds.includes(id)).length;
  const active = count === needed.length;
  return {
    valid: true,
    transition: active ? 'AND condition met' : `${count}/${needed.length} required sensors`,
    state: { step: count, attempts: state.attempts + 1, active }
  };
}

type Finding = { code: string; detail: string; subjectIds?: string[] };

export function analyzeRoom(room: WorldRoom, clearanceMargin = PLANNING_CLEARANCE_M) {
  const issues = geometry.inspect(room, room.modules, room.obstacles, room.door, {
    clearanceMargin, emergencyExit: room.emergencyExit
  });
  const mirrors = room.modules.map(geometry.opticalMirrorFromModule).filter(mirror => mirror !== null);
  const trace = geometry.traceRay(room, room.ray, mirrors, room.ray.limit, {
    obstacles: room.ray.blockByObstacles ? room.obstacles : [],
    check3dZ: room.ray.check3dZ,
    rayZ: room.ray.z
  });
  const { ax, ay, bx, by, cx, cy, r } = room.zones;
  const sensors: DetectorZone[] = [{ id: 'A', x: ax, y: ay, radius: r }, { id: 'B', x: bx, y: by, radius: r }];
  if (room.zones.count === '3') sensors.push({ id: 'C', x: cx, y: cy, radius: r });
  const zones = geometry.detectZones(room, trace, sensors);
  const hitIds = zones.hits.map(sensor => sensor.id);
  const egress = geometry.computeFireSafetyAndEscapeRoutes(room, room.modules, room.obstacles, room.door, room.emergencyExit);
  const pulses = room.rule.mode === 'single' ? room.rule.req : 1;
  let state: PuzzleState = { attempts: 0, active: false };
  for (let index = 0; index < pulses; index++) state = applyPulse(room, state, hitIds).state;

  const findings: Finding[] = issues.map(issue => ({ code: issue.type, detail: issue.message, subjectIds: issue.subjectIds?.slice().sort() }));
  if (!trace.valid) findings.push({ code: 'ray-invalid', detail: trace.termination });
  if (trace.valid && !zones.valid) findings.push({ code: 'sensor-config', detail: zones.reason ?? 'invalid-input' });
  if (zones.valid) {
    const required = room.rule.mode === 'sequence' ? new Set(room.rule.order.match(/[ABC]/g)) : new Set(sensors.map(sensor => sensor.id));
    for (const sensor of sensors) {
      if (room.rule.mode === 'single' && hitIds.length > 0) break;
      if (required.has(sensor.id) && !hitIds.includes(sensor.id)) findings.push({ code: 'sensor-missed', detail: sensor.id });
    }
  }
  if (!state.active) findings.push({ code: 'logic-unmet', detail: room.rule.mode });
  for (const id of egress.invalidExitIds) findings.push({ code: 'exit-invalid', detail: id });
  for (const id of egress.blockedExitIds) findings.push({ code: 'exit-blocked', detail: id });
  if (!room.emergencyExit.illuminatedSign) findings.push({ code: 'exit-sign-unconfirmed', detail: 'emergency-exit' });
  if (!room.emergencyExit.failSafeUnlocked) findings.push({ code: 'exit-release-unconfirmed', detail: 'emergency-exit' });
  for (const route of egress.routes) {
    if (!route.reachable) findings.push({ code: 'route-unreachable', detail: route.stationId });
    else {
      if (route.minCorridorWidthM < egress.corridorWidthTargetM) findings.push({ code: 'route-narrow', detail: route.stationId });
      if (route.pathLengthM > egress.maxAllowedPathLengthM) findings.push({ code: 'route-long', detail: route.stationId });
    }
  }
  return { issues, trace, zones, egress, logic: { ready: state.active, pulses, hitIds, rule: room.rule.mode }, findings };
}

export type PlanningAnalysis = ReturnType<typeof analyzeRoom>;

export function compareAnalysis(before: PlanningAnalysis, after: PlanningAnalysis) {
  const difference = (left: Finding[], right: Finding[]) => {
    const remaining = right.slice();
    return left.filter(finding => {
      const index = remaining.findIndex(other => other.code === finding.code &&
        (finding.subjectIds || other.subjectIds
          ? JSON.stringify(other.subjectIds) === JSON.stringify(finding.subjectIds)
          : other.detail === finding.detail));
      if (index === -1) return true;
      remaining.splice(index, 1);
      return false;
    });
  };
  return { added: difference(after.findings, before.findings), resolved: difference(before.findings, after.findings) };
}

const correctionSchema = z.strictObject({
  id: z.string().min(1).max(128),
  x: z.number().min(0).max(20),
  y: z.number().min(0).max(20),
  angle: z.number().min(-180).max(180)
});
export type Correction = z.infer<typeof correctionSchema>;

export function reviewCorrection(room: WorldRoom, input: Correction, clearanceMargin = PLANNING_CLEARANCE_M) {
  const correction = correctionSchema.parse(input);
  const candidate = structuredClone(room);
  const item = [...candidate.modules, ...candidate.obstacles].find(object => object.id === correction.id);
  if (!item) throw new Error('Unknown correction target.');
  Object.assign(item, { x: correction.x, y: correction.y, angle: correction.angle });
  const before = analyzeRoom(room, clearanceMargin);
  const after = analyzeRoom(candidate, clearanceMargin);
  const delta = compareAnalysis(before, after);
  const lostHits = before.logic.hitIds.filter(id => !after.logic.hitIds.includes(id));
  const targetGeometryValid = !after.issues.some(issue => issue.severity === 'error' && issue.subjectIds?.includes(correction.id));
  return {
    correction, candidate, before, after, delta, lostHits, targetGeometryValid, clearanceMargin,
    sourceSnapshot: JSON.stringify(room),
    eligible: targetGeometryValid && delta.added.length === 0 && delta.resolved.length > 0 && lostHits.length === 0
  };
}

export type CorrectionReview = ReturnType<typeof reviewCorrection>;

export function confirmCorrection(room: WorldRoom, review: CorrectionReview, clearanceMargin = review.clearanceMargin) {
  if (JSON.stringify(room) !== review.sourceSnapshot || clearanceMargin !== review.clearanceMargin) throw new Error('Project changed; review the correction again.');
  const fresh = reviewCorrection(room, review.correction, clearanceMargin);
  if (!fresh.eligible) throw new Error('Correction did not pass model checks.');
  fresh.candidate.puzzleState = { attempts: 0, active: false };
  return fresh.candidate;
}

export function createTechnicalReport(room: WorldRoom, clearanceMargin: number) {
  const project = { schemaVersion: '2.5.0', worldRooms: [structuredClone(room)] };
  const analysis = analyzeRoom(parseWorldFile(JSON.stringify(project))[0], clearanceMargin);
  const circuit = room.commissioningCircuit
    ? evaluateCommissioningCircuit(room.commissioningCircuit, readCommissioningDetectors(analysis))
    : null;
  return {
    reportVersion: 'escape-world-planning-1',
    units: { distance: 'm', angle: 'deg', time: 's' },
    scope: 'Ideal geometric optics, virtual logic and simplified egress model. No physical measurements or regulatory certification.',
    assumptions: { clearanceMargin, coldStart: true, repeatSameRayForSingleMode: true },
    project, analysis,
    commissioning: circuit ? {
      scenario: 'cold-start',
      virtualOnly: true,
      valid: circuit.valid,
      outputs: Object.fromEntries(circuit.outputs)
    } : undefined
  };
}
