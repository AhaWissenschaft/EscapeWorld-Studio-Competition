/**
 * Warum existiert diese Datei?
 * Sie kapselt alle 44 deterministischen Verifikationstests (32 MVP 1.5, 6 MVP 1.6, 6 MVP 2.5 Brandschutz/Fluchtwege),
 * damit dieselbe Test-Suite sowohl in Node (`node:test`) als auch direkt im Browser-Prüflabor ausgeführt werden kann.
 *
 * Welches Problem löst sie?
 * Garantiert wissenschaftliche Reproduzierbarkeit und verhindert Abweichungen zwischen Browser-Selbsttest und CI-Tests.
 *
 * Welche Abhängigkeiten besitzt sie?
 * - `./escapeGeometry` (reine Mathematik- und Verifikations-Engine)
 */

import { EscapeGeometry } from './escapeGeometry';
import type { DoorConfig, EmergencyExitConfig, RoomDimensions, StudioItem } from '../types';

export interface VerificationTestResult {
  id: string;
  group: 'MVP_1_5' | 'MVP_1_6' | 'MVP_2_5_FIRE';
  name: string;
  passed: boolean;
  detail: string;
}

export function runAllVerificationTests(): {
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  results: VerificationTestResult[];
} {
  const results: VerificationTestResult[] = [];
  const assert = (
    id: string,
    group: VerificationTestResult['group'],
    name: string,
    cond: boolean,
    detail = 'OK'
  ) => {
    results.push({
      id,
      group,
      name,
      passed: Boolean(cond),
      detail: cond ? detail : `FEHLER: ${detail}`,
    });
  };

  const roomStd: RoomDimensions = { w: 6, d: 5, h: 3 };
  const doorSouth: DoorConfig = {
    wall: 'south',
    offset: 3.0,
    width: 1.0,
    height: 2.1,
    depth: 1.0,
    panicHardware: true,
  };
  const emExitNorth: EmergencyExitConfig = {
    id: 'em-north',
    name: 'Notausgang Nord',
    wall: 'north',
    offset: 3.0,
    width: 1.0,
    height: 2.1,
    clearanceDepth: 1.2,
    illuminatedSign: true,
    failSafeUnlocked: true,
  };

  // --- 32 Tests aus MVP 1.5 ---
  const b0 = EscapeGeometry.itemBounds({ x: 2, y: 2, z: 0, w: 0.8, d: 0.6, h: 1.5, angle: 0 });
  assert(
    'T01',
    'MVP_1_5',
    'AABB 0° Rotation Exaktheit',
    Math.abs(b0.minX - 1.6) < 1e-6 && Math.abs(b0.maxX - 2.4) < 1e-6,
    `minX=${b0.minX.toFixed(2)}, maxX=${b0.maxX.toFixed(2)}`
  );

  const b90 = EscapeGeometry.itemBounds({
    type: 'mirror',
    x: 2,
    y: 2,
    z: 0,
    w: 1.2,
    d: 0.2,
    h: 1.8,
    angle: 90,
  });
  assert(
    'T02',
    'MVP_1_5',
    'AABB 90° Rotation Achsentausch',
    Math.abs(b90.maxX - b90.minX - 0.2) < 1e-5 && Math.abs(b90.maxY - b90.minY - 1.2) < 1e-5,
    `dx=${(b90.maxX - b90.minX).toFixed(2)}m`
  );

  const b45 = EscapeGeometry.itemBounds({
    type: 'mirror',
    x: 0,
    y: 0,
    z: 0,
    w: 1,
    d: 1,
    h: 1,
    angle: 45,
  });
  assert(
    'T03',
    'MVP_1_5',
    'AABB 45° Diagonale √2',
    Math.abs(b45.maxX - b45.minX - Math.SQRT2) < 1e-4,
    `width=${(b45.maxX - b45.minX).toFixed(3)}m`
  );

  assert(
    'T04',
    'MVP_1_5',
    'Raumhülle: Objekt vollständig innen',
    EscapeGeometry.isInsideRoom(b0, roomStd) === true,
    'inside=true'
  );

  const bOutX = EscapeGeometry.itemBounds({ x: 5.8, y: 2, z: 0, w: 0.8, d: 0.8, h: 2 });
  assert(
    'T05',
    'MVP_1_5',
    'Raumhülle: Überschreitung Ostwand (+X) erkannt',
    EscapeGeometry.isInsideRoom(bOutX, roomStd) === false,
    'inside=false (+X)'
  );

  const bOutZ = EscapeGeometry.itemBounds({ x: 2, y: 2, z: 0, w: 0.8, d: 0.8, h: 3.4 });
  assert(
    'T06',
    'MVP_1_5',
    'Raumhülle: Überschreitung Decke (+Z) erkannt',
    EscapeGeometry.isInsideRoom(bOutZ, roomStd) === false,
    'inside=false (+Z)'
  );

  const a1 = EscapeGeometry.itemBounds({ x: 1, y: 1, z: 0, w: 1, d: 1, h: 1 });
  const a2 = EscapeGeometry.itemBounds({ x: 1.4, y: 1, z: 0, w: 1, d: 1, h: 1 });
  assert(
    'T07',
    'MVP_1_5',
    'AABB 3D-Kollision bei Überlappung erkannt',
    EscapeGeometry.boxesOverlap3D(a1, a2) === true,
    'overlap=true'
  );

  const issWarn = EscapeGeometry.inspect(
    roomStd,
    [
      { name: 'M1', x: 1.5, y: 2.5, z: 0, w: 0.8, d: 0.8, h: 1.5 },
      { name: 'M2', x: 2.5, y: 2.5, z: 0, w: 0.8, d: 0.8, h: 1.5 },
    ],
    [],
    null,
    { clearanceMargin: 0.25 }
  );
  assert(
    'T08',
    'MVP_1_5',
    'Wartungsabstand-Verletzung erkannt (clearance-overlap)',
    issWarn.some((i) => i.type === 'clearance-overlap'),
    `issues=${issWarn.length}`
  );

  const issClearOk = EscapeGeometry.inspect(
    roomStd,
    [
      { name: 'M1', x: 1.5, y: 2.5, z: 0, w: 0.8, d: 0.8, h: 1.5 },
      { name: 'M2', x: 3.5, y: 2.5, z: 0, w: 0.8, d: 0.8, h: 1.5 },
    ],
    [],
    null,
    { clearanceMargin: 0.25 }
  );
  assert(
    'T09',
    'MVP_1_5',
    'Wartungsabstand eingehalten (0 Fehler)',
    issClearOk.length === 0,
    'issues=0'
  );

  const dzS = EscapeGeometry.computeDoorBox(roomStd, doorSouth);
  assert(
    'T10',
    'MVP_1_5',
    'Tür-Freihaltezone Südwand Geometrie',
    Math.abs(dzS.minX - 2.5) < 1e-6 && Math.abs(dzS.maxX - 3.5) < 1e-6 && Math.abs(dzS.minY - 4.0) < 1e-6,
    `X=[${dzS.minX}..${dzS.maxX}]`
  );

  const dzN = EscapeGeometry.computeDoorBox(roomStd, {
    wall: 'north',
    offset: 3.0,
    width: 1.0,
    height: 2.1,
    depth: 1.0,
  });
  assert(
    'T11',
    'MVP_1_5',
    'Tür-Freihaltezone Nordwand Geometrie',
    Math.abs(dzN.minY - 0) < 1e-6 && Math.abs(dzN.maxY - 1.0) < 1e-6,
    `Y=[${dzN.minY}..${dzN.maxY}]`
  );

  const issDoorBlock = EscapeGeometry.inspect(
    roomStd,
    [{ name: 'BlockMod', x: 3.0, y: 4.5, z: 0, w: 0.8, d: 0.8, h: 1.8 }],
    [],
    doorSouth
  );
  assert(
    'T12',
    'MVP_1_5',
    'Türblockade durch Modul erkannt (door-blocked)',
    issDoorBlock.some((i) => i.type === 'door-blocked'),
    issDoorBlock[0]?.message || ''
  );

  const issDoorFree = EscapeGeometry.inspect(
    roomStd,
    [{ name: 'FreeMod', x: 1.2, y: 2.0, z: 0, w: 0.8, d: 0.8, h: 1.8 }],
    [],
    doorSouth
  );
  assert('T13', 'MVP_1_5', 'Freier Türbereich korrekt bestätigt', issDoorFree.length === 0, 'issues=0');

  const ref45 = EscapeGeometry.reflectRay(0, 45);
  assert(
    'T14',
    'MVP_1_5',
    'Reflexionsgesetz 45°-Spiegel (0° -> 90°)',
    Math.abs(ref45.outgoingDeg - 90) < 1e-6 && Math.abs(ref45.incidenceDeg - 45) < 1e-6,
    `out=${ref45.outgoingDeg.toFixed(1)}°`
  );

  const refNormal = EscapeGeometry.reflectRay(0, 90);
  assert(
    'T15',
    'MVP_1_5',
    'Senkrechter Einfall (90°-Spiegel) reflektiert um 180°',
    Math.abs(Math.abs(refNormal.outgoingDeg) - 180) < 1e-6 && Math.abs(refNormal.incidenceDeg) < 1e-6,
    `out=${refNormal.outgoingDeg}°`
  );

  const ptSeg = EscapeGeometry.pointToSegmentDistance(2, 0.5, 0, 0, 4, 0);
  assert(
    'T16',
    'MVP_1_5',
    'Punkt-Segment-Abstand exakt 0.50m bei t=0.5',
    Math.abs(ptSeg.distance - 0.5) < 1e-6 && Math.abs(ptSeg.t - 0.5) < 1e-6,
    `d=${ptSeg.distance.toFixed(2)}m`
  );

  const ptSegEnd = EscapeGeometry.pointToSegmentDistance(5, 0, 0, 0, 4, 0);
  assert(
    'T17',
    'MVP_1_5',
    'Punkt-Segment-Projektion klemmt am Segmentende (t=1)',
    Math.abs(ptSegEnd.distance - 1.0) < 1e-6 && Math.abs(ptSegEnd.t - 1.0) < 1e-6,
    `d=${ptSegEnd.distance.toFixed(2)}m`
  );

  const issObsOverlap = EscapeGeometry.inspect(
    roomStd,
    [{ name: 'Mod1', x: 2.0, y: 2.0, z: 0, w: 1.0, d: 1.0, h: 1.8 }],
    [{ name: 'Pillar1', x: 2.2, y: 2.0, z: 0, w: 0.8, d: 0.8, h: 2.5 }]
  );
  assert(
    'T18',
    'MVP_1_5',
    'Modul-Hindernis-Kollision erkannt (obstacle-overlap)',
    issObsOverlap.some((i) => i.type === 'obstacle-overlap'),
    issObsOverlap[0]?.message || ''
  );

  const trace1 = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.2, angle: 0 },
    [{ name: 'M1', x: 3.0, y: 1.2, angle: 45, length: 1.0 }],
    4
  );
  assert(
    'T19',
    'MVP_1_5',
    'Einzelspiegel-Pfad erzeugt 3 Knoten & 1 Reflexion',
    trace1.valid && trace1.path.length === 3 && trace1.hits.length === 1,
    `hits=${trace1.hits.length}`
  );

  const traceBlocked = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.2, angle: 0 },
    [{ name: 'M1', x: 4.2, y: 1.2, angle: 45, length: 1.0 }],
    4,
    {
      obstacles: [{ name: 'Betonsäule', x: 2.2, y: 1.2, z: 0, w: 0.6, d: 0.6, h: 2.5 }],
    }
  );
  assert(
    'T20',
    'MVP_1_5',
    'Hindernis blockiert Strahl vor dem Spiegel (obstacle-blocked)',
    traceBlocked.termination === 'obstacle-blocked' && traceBlocked.blockedBy === 'Betonsäule',
    `term=${traceBlocked.termination}`
  );

  const trace2M = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.2, angle: 0 },
    [
      { name: 'M1', x: 3.0, y: 1.2, angle: 45, length: 1.0 },
      { name: 'M2', x: 3.0, y: 3.6, angle: 45, length: 1.0 },
    ],
    5
  );
  assert(
    'T21',
    'MVP_1_5',
    'Z-Periskop Doppelreflexion (M1 -> M2)',
    trace2M.valid && trace2M.hits.length === 2 && trace2M.path.length === 4,
    `hits=${trace2M.hits.length}`
  );

  const traceLim = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.2, angle: 0 },
    [{ name: 'M1', x: 3.0, y: 1.2, angle: 45, length: 1.0 }],
    0
  );
  assert(
    'T22',
    'MVP_1_5',
    'Reflexionslimit maxReflections=0 stoppt am ersten Spiegel',
    traceLim.termination === 'reflection-limit' && traceLim.hits.length === 0,
    `term=${traceLim.termination}`
  );

  const detHit = EscapeGeometry.detectDetector(trace2M, { x: 3.0, y: 2.4, radius: 0.3 });
  assert('T23', 'MVP_1_5', 'Detektorkreis-Treffer auf Strahlsegment erkannt', detHit.hit === true, `dist=${detHit.distance.toFixed(2)}m`);

  const detMiss = EscapeGeometry.detectDetector(trace2M, { x: 1.2, y: 3.6, radius: 0.3 });
  assert('T24', 'MVP_1_5', 'Detektorkreis außerhalb des Strahlpfads verfehlt', detMiss.hit === false, `dist=${detMiss.distance.toFixed(2)}m`);

  const zRes = EscapeGeometry.detectZones(roomStd, trace2M, [
    { id: 'A', x: 3.0, y: 2.4, radius: 0.3 },
    { id: 'B', x: 4.5, y: 3.6, radius: 0.3 },
  ]);
  const seqAB = EscapeGeometry.stepPuzzleSequence(
    { step: 0, attempts: 0, active: false },
    zRes.hits.map((h) => h.id),
    ['A', 'B']
  );
  assert(
    'T25',
    'MVP_1_5',
    'Sequenzregel A -> B korrekt als PLANSIGNAL AKTIV gewertet',
    seqAB.state.active === true && zRes.hits.map((h) => h.id).join(',') === 'A,B',
    `transition=${seqAB.transition}`
  );

  const seqBAFail = EscapeGeometry.stepPuzzleSequence(
    { step: 0, attempts: 0, active: false },
    zRes.hits.map((h) => h.id),
    ['B', 'A']
  );
  assert(
    'T26',
    'MVP_1_5',
    'Falsche Reihenfolge A -> B bei Soll B -> A aktiviert Signal nicht',
    seqBAFail.state.active === false,
    `step=${seqBAFail.state.step}`
  );

  const singleRule1 = EscapeGeometry.stepPuzzleRule({ consecutiveHits: 0, attempts: 0, active: false }, true, 2);
  const singleRule2 = EscapeGeometry.stepPuzzleRule(singleRule1.state, true, 2);
  assert(
    'T27',
    'MVP_1_5',
    'Mehrfachtreffer-Regel (2 Treffer in Folge) aktiviert Signal nach 2. Impuls',
    singleRule1.state.active === false && singleRule2.state.active === true,
    `transition=${singleRule2.transition}`
  );

  const s0 = EscapeGeometry.samplePointAlongPath(trace2M.path, 0);
  const sEnd = EscapeGeometry.samplePointAlongPath(trace2M.path, 999);
  assert(
    'T28',
    'MVP_1_5',
    'Testimpuls-Sampling bei 0m und Pfadende',
    Math.abs(s0.x - 0.6) < 1e-5 && Math.abs(sEnd.reachedDistance - sEnd.totalLength) < 1e-5,
    `totalLen=${sEnd.totalLength.toFixed(2)}m`
  );

  const sMid = EscapeGeometry.samplePointAlongPath(trace2M.path, 2.0);
  assert(
    'T29',
    'MVP_1_5',
    'Testimpuls-Sampling bei 2.0m liefert gültigen Zwischenpunkt',
    Math.abs(sMid.reachedDistance - 2.0) < 1e-5 && sMid.x > 0.6,
    `pos=(${sMid.x.toFixed(2)}, ${sMid.y.toFixed(2)})`
  );

  const zOverlap = EscapeGeometry.detectZones(roomStd, trace2M, [
    { id: 'A', x: 2.5, y: 2.5, radius: 0.4 },
    { id: 'B', x: 2.7, y: 2.5, radius: 0.4 },
  ]);
  assert(
    'T30',
    'MVP_1_5',
    'Überlappende Detektorzonen werden als ungültig abgewiesen',
    zOverlap.valid === false && zOverlap.reason === 'overlapping-zones',
    `reason=${zOverlap.reason}`
  );

  const zOut = EscapeGeometry.detectZones(roomStd, trace2M, [
    { id: 'A', x: 5.9, y: 2.5, radius: 0.3 },
  ]);
  assert(
    'T31',
    'MVP_1_5',
    'Detektorzone außerhalb der Raumwand wird erkannt',
    zOut.valid === false && zOut.reason === 'zone-out-of-bounds',
    `reason=${zOut.reason}`
  );

  const mirConv = EscapeGeometry.opticalMirrorFromModule(
    { id: 'm-1', type: 'mirror', name: 'Spiegel 1', x: 2, y: 3, z: 0, w: 1.4, d: 0.15, h: 2.0, angle: 35 },
    0
  );
  assert(
    'T32',
    'MVP_1_5',
    'Konvertierung Studio-Modul -> Optischer Planspiegel',
    mirConv !== null && mirConv.length === 1.4 && mirConv.angle === 35,
    `len=${mirConv?.length}m`
  );

  // --- 6 Neue Tests aus MVP 1.6 ---
  const trace3M = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.0, angle: 0 },
    [
      { name: 'M1', x: 2.5, y: 1.0, angle: 45, length: 1.0 },
      { name: 'M2', x: 2.5, y: 3.8, angle: 45, length: 1.0 },
      { name: 'M3', x: 4.8, y: 3.8, angle: -45, length: 1.0 },
    ],
    6
  );
  const zABC = EscapeGeometry.detectZones(roomStd, trace3M, [
    { id: 'A', x: 2.5, y: 2.4, radius: 0.3 },
    { id: 'B', x: 3.6, y: 3.8, radius: 0.3 },
    { id: 'C', x: 4.8, y: 2.2, radius: 0.3 },
  ]);
  const seqABC = EscapeGeometry.stepPuzzleSequence(
    { step: 0, attempts: 0, active: false },
    zABC.hits.map((h) => h.id),
    ['A', 'B', 'C']
  );
  assert(
    'T33',
    'MVP_1_6',
    '3-Spiegel-Kaskade mit 3 Detektorzonen (A -> B -> C) löst Sequenz aus',
    trace3M.hits.length === 3 && seqABC.state.active === true,
    `hits=${zABC.hits.map((h) => h.id).join('->')}`
  );

  const seqCBAFail = EscapeGeometry.stepPuzzleSequence(
    { step: 0, attempts: 0, active: false },
    zABC.hits.map((h) => h.id),
    ['C', 'B', 'A']
  );
  assert(
    'T34',
    'MVP_1_6',
    '3-Zonen-Sequenz lehnt falsche Trefferfolge ab, während UND-Logik alle 3 bestätigt',
    seqCBAFail.state.active === false && zABC.hits.length === 3,
    `hitsCount=${zABC.hits.length}`
  );

  const traceZPassOver = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.2, angle: 0 },
    [{ name: 'M1', x: 4.0, y: 1.2, z: 0, h: 2.0, angle: 45, length: 1.0 }],
    4,
    {
      check3dZ: true,
      rayZ: 1.4,
      obstacles: [{ name: 'Niedrige Truhe', x: 2.2, y: 1.2, z: 0, w: 0.6, d: 0.6, h: 0.8 }],
    }
  );
  assert(
    'T35',
    'MVP_1_6',
    '3D-Höhenfilter (check3dZ=true): Strahl (z=1.4m) passiert niedriges Hindernis (h=0.8m)',
    traceZPassOver.termination !== 'obstacle-blocked' && traceZPassOver.hits.length === 1,
    `term=${traceZPassOver.termination}`
  );

  const traceZMissMirror = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.2, angle: 0 },
    [{ name: 'LowMirror', x: 3.0, y: 1.2, z: 0, h: 0.9, angle: 45, length: 1.0 }],
    4,
    {
      check3dZ: true,
      rayZ: 1.5,
    }
  );
  assert(
    'T36',
    'MVP_1_6',
    '3D-Höhenfilter (check3dZ=true): Strahl (z=1.5m) geht über niedrigen Spiegel (h=0.9m) hinweg',
    traceZMissMirror.hits.length === 0 && traceZMissMirror.termination === 'room-boundary',
    `hits=${traceZMissMirror.hits.length}`
  );

  const traceZBlocked = EscapeGeometry.traceRay(
    roomStd,
    { x: 0.6, y: 1.2, angle: 0 },
    [{ name: 'M1', x: 4.0, y: 1.2, z: 0, h: 2.0, angle: 45, length: 1.0 }],
    4,
    {
      check3dZ: true,
      rayZ: 1.4,
      obstacles: [{ name: 'Hohe Säule', x: 2.2, y: 1.2, z: 0, w: 0.6, d: 0.6, h: 2.5 }],
    }
  );
  assert(
    'T37',
    'MVP_1_6',
    '3D-Höhenfilter (check3dZ=true): Hohe Säule (h=2.5m) blockiert Strahl auf z=1.4m',
    traceZBlocked.termination === 'obstacle-blocked' && traceZBlocked.blockedBy === 'Hohe Säule',
    `blockedBy=${traceZBlocked.blockedBy}`
  );

  assert(
    'T38',
    'MVP_1_6',
    'Winkelnormalisierung normAngleDeg hält Werte exakt in (-180°, 180°]',
    EscapeGeometry.normAngleDeg(540) === -180 && EscapeGeometry.normAngleDeg(-90) === -90,
    `norm(540)=${EscapeGeometry.normAngleDeg(540)}`
  );

  // --- 6 Neue Tests aus MVP 2.5 (Notausgänge & Fluchtwege im Brandfall) ---
  const sampleMods: StudioItem[] = [
    { kind: 'module', id: 'm1', type: 'puzzle', name: 'Station 1', x: 1.2, y: 2.5, z: 0, w: 0.8, d: 0.8, h: 1.5 },
    { kind: 'module', id: 'm2', type: 'mirror', name: 'Spiegel 1', x: 4.6, y: 2.5, z: 0, w: 1.0, d: 0.2, h: 1.8, angle: 45 },
  ];
  const fireSafe = EscapeGeometry.computeFireSafetyAndEscapeRoutes(
    roomStd,
    sampleMods,
    [],
    doorSouth,
    emExitNorth
  );
  assert(
    'T39',
    'MVP_2_5_FIRE',
    'Fluchtweg-Routing (A*): Alle Stationen erreichen Ausgang bei freiem Korridor (safe)',
    fireSafe.overallStatus === 'safe' && fireSafe.allStationsReachable && fireSafe.allExitsClear,
    `status=${fireSafe.overallStatus}, maxLen=${fireSafe.maxPathLengthM}m`
  );

  const fireBlockedExit = EscapeGeometry.computeFireSafetyAndEscapeRoutes(
    roomStd,
    [
      ...sampleMods,
      { kind: 'module', id: 'm-block', type: 'puzzle', name: 'Block-Konsole', x: 3.0, y: 0.4, z: 0, w: 0.9, d: 0.7, h: 1.6 },
    ],
    [],
    doorSouth,
    emExitNorth
  );
  assert(
    'T40',
    'MVP_2_5_FIRE',
    'Blockierte Notausgangs-Freihaltezone löst Status critical aus',
    fireBlockedExit.overallStatus === 'critical' && fireBlockedExit.allExitsClear === false,
    `status=${fireBlockedExit.overallStatus}`
  );

  const fireNarrowExit = EscapeGeometry.computeFireSafetyAndEscapeRoutes(
    roomStd,
    sampleMods,
    [],
    doorSouth,
    { ...emExitNorth, width: 0.72, illuminatedSign: false }
  );
  assert(
    'T41',
    'MVP_2_5_FIRE',
    'Untermaßige Notausgangsbreite (< 0.90m) und fehlendes Piktogramm erzeugen Warnung',
    fireNarrowExit.overallStatus === 'warn' && fireNarrowExit.minMeasuredCorridorM < 0.9,
    `minCorridor=${fireNarrowExit.minMeasuredCorridorM}m`
  );

  const fireNoFailSafe = EscapeGeometry.computeFireSafetyAndEscapeRoutes(
    roomStd,
    sampleMods,
    [],
    doorSouth,
    { ...emExitNorth, failSafeUnlocked: false }
  );
  assert(
    'T42',
    'MVP_2_5_FIRE',
    'Fehlende Fail-Safe-Ruhestromentriegelung am Notausgang wird als critical eingestuft',
    fireNoFailSafe.overallStatus === 'critical',
    `status=${fireNoFailSafe.overallStatus}`
  );

  const optResult = EscapeGeometry.autoOptimizeFireSafety(
    roomStd,
    [
      { kind: 'module', id: 'm-block', type: 'puzzle', name: 'Block-Konsole', x: 3.0, y: 0.4, z: 0, w: 0.9, d: 0.7, h: 1.6 },
    ],
    [],
    { ...doorSouth, width: 0.75 },
    { ...emExitNorth, width: 0.75, illuminatedSign: false, failSafeUnlocked: false }
  );
  const fireAfterOpt = EscapeGeometry.computeFireSafetyAndEscapeRoutes(
    roomStd,
    optResult.modules,
    optResult.obstacles,
    optResult.door,
    optResult.emergencyExit
  );
  assert(
    'T43',
    'MVP_2_5_FIRE',
    'Automatische Brandschutz-Optimierung räumt Notausgang frei und normiert Türbreite >= 1.00m',
    fireAfterOpt.allExitsClear === true && optResult.emergencyExit.width >= 1.0 && optResult.emergencyExit.failSafeUnlocked === true,
    `changes=${optResult.changesMade.length}`
  );

  const floorPlateCheck = EscapeGeometry.computeFireSafetyAndEscapeRoutes(
    roomStd,
    [
      {
        kind: 'module',
        id: 'm-plate',
        type: 'pressure_plate',
        name: 'Bodendruckplatte',
        x: 3.0,
        y: 0.5,
        z: 0,
        w: 0.8,
        d: 0.8,
        h: 0.12,
      },
    ],
    [],
    doorSouth,
    emExitNorth
  );
  assert(
    'T44',
    'MVP_2_5_FIRE',
    'Flache stolperfreie Bodendruckplatte (h <= 0.12m) blockiert den Fluchtweg nicht',
    floorPlateCheck.allExitsClear === true && floorPlateCheck.overallStatus === 'safe',
    `status=${floorPlateCheck.overallStatus}`
  );

  const passedCount = results.filter((r) => r.passed).length;
  return {
    passedCount,
    totalCount: results.length,
    allPassed: passedCount === results.length,
    results,
  };
}
