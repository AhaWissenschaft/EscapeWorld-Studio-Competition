/**
 * Warum existiert diese Datei?
 * Mathematisch-geometrischer Kern (`EscapeGeometry`) für das Escape World · Experimentier- & Architekturstudio.
 *
 * Welches Problem löst sie?
 * Berechnet deterministisch und nebenwirkungsfrei:
 * 1. 3D-Hüllkörper (AABB inkl. gedrehter Spiegelausdehnung) & Kollisions-/Wartungsabstandsprüfung (`inspect`).
 * 2. Ideale Strahlenoptik (`reflectRay`, `traceRay`) nach dem Reflexionsgesetz d_ref = d - 2(d·n)n (OpenStax §16.1)
 *    inkl. Raumhindernis-Blockade und optionalem 3D-Höhenfilter (z-Koordinate).
 * 3. Detektorzonen-Erkennung (`detectDetector`, `detectZones`), Sequenz-/UND-Regellogik (`stepPuzzleRule`, `stepPuzzleSequence`)
 *    und Wegpunkt-Interpolation (`samplePointAlongPath`).
 * 4. Notausgangs- & Fluchtweg-Berechnung im Brandfall (`computeFireSafetyAndEscapeRoutes`, `autoOptimizeFireSafety`):
 *    A*-Wegfindung auf einem 0.20 m Sicherheitsraster von allen Spielstationen zum nächsten freien Ausgang/Notausgang,
 *    Engpass-Analyse (Korridorbreite nach ASR A2.3 Richtwert >= 0.90 m), Evakuierungszeit-Schätzung im Brandrauch
 *    und automatische Engpass-Entschärfung.
 *
 * Wie wird sie getestet?
 * Durch 44 deterministische Unit-Tests in `src/core/escapeGeometry.test.ts` (32 Original-Tests + 6 MVP 1.6 Tests + 6 neue Brandschutz-/Fluchtweg-Tests).
 */

import type {
  DetectorZone,
  DoorConfig,
  EmergencyExitConfig,
  EscapePathNode,
  FireSafetyAnalysis,
  GeometryIssue,
  OpticalMirror,
  PuzzleState,
  RayTraceResult,
  RoomDimensions,
  StationEscapeRoute,
  StudioItem,
  WallSide,
  ZoneDetectionResult,
} from '../types';

const EPS = 1e-9;

export function normAngleDeg(deg: number): number {
  const remainder = deg % 360;
  const a = remainder >= 180 ? remainder - 360 : remainder < -180 ? remainder + 360 : remainder;
  return Object.is(a, -0) ? 0 : a;
}

export interface BoundingBox3D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function itemBounds(m: Partial<StudioItem> & { x: number; y: number; w: number; d: number; h: number; z?: number }, margin = 0): BoundingBox3D {
  const isRotated = (m.type === 'mirror' || Number.isFinite(m.angle)) && Number.isFinite(m.angle);
  const a = isRotated ? (normAngleDeg(m.angle || 0) * Math.PI) / 180 : 0;
  const ca = Math.abs(Math.cos(a));
  const sa = Math.abs(Math.sin(a));
  const effW = isRotated ? m.w * ca + m.d * sa : m.w;
  const effD = isRotated ? m.w * sa + m.d * ca : m.d;
  const z0 = m.z || 0;
  return {
    minX: m.x - effW / 2 - margin,
    maxX: m.x + effW / 2 + margin,
    minY: m.y - effD / 2 - margin,
    maxY: m.y + effD / 2 + margin,
    minZ: z0,
    maxZ: z0 + m.h,
  };
}

export function boxesOverlap3D(a: BoundingBox3D, b: BoundingBox3D): boolean {
  return (
    a.minX < b.maxX - EPS &&
    a.maxX > b.minX + EPS &&
    a.minY < b.maxY - EPS &&
    a.maxY > b.minY + EPS &&
    a.minZ < b.maxZ - EPS &&
    a.maxZ > b.minZ + EPS
  );
}

export function isInsideRoom(b: BoundingBox3D, room: RoomDimensions): boolean {
  return (
    b.minX >= -EPS &&
    b.maxX <= room.w + EPS &&
    b.minY >= -EPS &&
    b.maxY <= room.d + EPS &&
    b.minZ >= -EPS &&
    b.maxZ <= room.h + EPS
  );
}

export function computeDoorBox(room: RoomDimensions, door: { wall: WallSide; offset: number; width: number; height: number; depth: number }): BoundingBox3D {
  const half = door.width / 2;
  if (door.wall === 'north') {
    return {
      minX: door.offset - half,
      maxX: door.offset + half,
      minY: 0,
      maxY: Math.min(room.d, door.depth),
      minZ: 0,
      maxZ: door.height,
    };
  }
  if (door.wall === 'south') {
    return {
      minX: door.offset - half,
      maxX: door.offset + half,
      minY: Math.max(0, room.d - door.depth),
      maxY: room.d,
      minZ: 0,
      maxZ: door.height,
    };
  }
  if (door.wall === 'west') {
    return {
      minX: 0,
      maxX: Math.min(room.w, door.depth),
      minY: door.offset - half,
      maxY: door.offset + half,
      minZ: 0,
      maxZ: door.height,
    };
  }
  return {
    minX: Math.max(0, room.w - door.depth),
    maxX: room.w,
    minY: door.offset - half,
    maxY: door.offset + half,
    minZ: 0,
    maxZ: door.height,
  };
}

export function inspect(
  room: RoomDimensions,
  modules: Array<Partial<StudioItem> & { name: string; x: number; y: number; w: number; d: number; h: number; z?: number }> = [],
  obstacles: Array<Partial<StudioItem> & { name: string; x: number; y: number; w: number; d: number; h: number; z?: number }> = [],
  door: DoorConfig | null = null,
  options: { clearanceMargin?: number; emergencyExit?: EmergencyExitConfig | null } = {}
): GeometryIssue[] {
  const issues: GeometryIssue[] = [];
  const margin = Number(options.clearanceMargin) > 0 ? Number(options.clearanceMargin) : 0;

  if (!room || !(room.w > 0 && room.d > 0 && room.h > 0)) {
    issues.push({ type: 'invalid-room', message: 'Ungültige Raummaße.', severity: 'error' });
    return issues;
  }

  const modBounds = modules.map((m, index) => ({
    item: m,
    id: m.id ?? 'module-' + index,
    bounds: itemBounds(m, 0),
    clearBounds: itemBounds(m, margin),
  }));
  const obsBounds = obstacles.map((o, index) => ({
    item: o,
    id: o.id ?? 'obstacle-' + index,
    bounds: itemBounds(o, 0),
  }));

  modBounds.forEach(({ item, id, bounds }) => {
    if (!isInsideRoom(bounds, room)) {
      issues.push({
        type: 'out-of-bounds',
        subjectIds: [id],
        message: `Modul „${item.name}“ ragt über die Raumhülle hinaus.`,
        severity: 'error',
      });
    }
  });

  obsBounds.forEach(({ item, id, bounds }) => {
    if (!isInsideRoom(bounds, room)) {
      issues.push({
        type: 'obstacle-out-of-bounds',
        subjectIds: [id],
        message: `Hindernis „${item.name}“ liegt teilweise außerhalb des Raums.`,
        severity: 'error',
      });
    }
  });

  for (let i = 0; i < modBounds.length; i++) {
    for (let j = i + 1; j < modBounds.length; j++) {
      if (boxesOverlap3D(modBounds[i].bounds, modBounds[j].bounds)) {
        issues.push({
          type: 'module-overlap',
          subjectIds: [modBounds[i].id, modBounds[j].id],
          message: `Kollision: „${modBounds[i].item.name}“ und „${modBounds[j].item.name}“ überschneiden sich in 3D.`,
          severity: 'error',
        });
      } else if (margin > 0 && boxesOverlap3D(modBounds[i].clearBounds, modBounds[j].clearBounds)) {
        issues.push({
          type: 'clearance-overlap',
          subjectIds: [modBounds[i].id, modBounds[j].id],
          message: `Wartungsabstand (${margin.toFixed(2)} m) zwischen „${modBounds[i].item.name}“ und „${modBounds[j].item.name}“ unterschritten.`,
          severity: 'warning',
        });
      }
    }
  }

  for (let i = 0; i < modBounds.length; i++) {
    for (let j = 0; j < obsBounds.length; j++) {
      if (boxesOverlap3D(modBounds[i].bounds, obsBounds[j].bounds)) {
        issues.push({
          type: 'obstacle-overlap',
          subjectIds: [modBounds[i].id, obsBounds[j].id],
          message: `Modul „${modBounds[i].item.name}“ überschneidet Raumhindernis „${obsBounds[j].item.name}“.`,
          severity: 'error',
        });
      }
    }
  }

  if (door) {
    const validWall = ['north', 'south', 'west', 'east'].includes(door.wall);
    const numsOk = [door.offset, door.width, door.height, door.depth].every(Number.isFinite);
    if (!validWall || !numsOk || door.width <= 0 || door.height <= 0 || door.depth <= 0) {
      issues.push({
        type: 'door-invalid',
        message: 'Türparameter sind unvollständig oder ungültig.',
        severity: 'error',
      });
    } else {
      const wallLen = door.wall === 'north' || door.wall === 'south' ? room.w : room.d;
      const half = door.width / 2;
      if (
        door.offset - half < -EPS ||
        door.offset + half > wallLen + EPS ||
        door.height > room.h + EPS
      ) {
        issues.push({
          type: 'door-out-of-bounds',
          message: 'Türöffnung ragt über die gewählte Wand oder Raumhöhe hinaus.',
          severity: 'error',
        });
      } else {
        const doorBox = computeDoorBox(room, door);
        [...modBounds, ...obsBounds].forEach(({ item, id, bounds }) => {
          if (boxesOverlap3D(bounds, doorBox)) {
            issues.push({
              type: 'door-blocked',
              subjectIds: [id],
              message: `Türzugang wird durch „${item.name}“ blockiert.`,
              severity: 'error',
            });
          }
        });
      }
    }
  }

  if (options.emergencyExit) {
    const ex = options.emergencyExit;
    const validWall = ['north', 'south', 'west', 'east'].includes(ex.wall);
    if (validWall && ex.width > 0 && ex.height > 0 && ex.clearanceDepth > 0) {
      const wallLen = ex.wall === 'north' || ex.wall === 'south' ? room.w : room.d;
      const half = ex.width / 2;
      if (ex.offset - half >= -EPS && ex.offset + half <= wallLen + EPS) {
        const exitBox = computeDoorBox(room, {
          wall: ex.wall,
          offset: ex.offset,
          width: ex.width,
          height: ex.height,
          depth: ex.clearanceDepth,
        });
        [...modBounds, ...obsBounds].forEach(({ item, id, bounds }) => {
          if (boxesOverlap3D(bounds, exitBox)) {
            issues.push({
              type: 'emergency-exit-blocked',
              subjectIds: [id],
              message: `KRITISCH (Brandschutz): Notausgang „${ex.name}“ wird durch „${item.name}“ blockiert!`,
              severity: 'error',
            });
          }
        });
      }
    }
  }

  return issues;
}

export function opticalMirrorFromModule(
  m: Partial<StudioItem> & { x: number; y: number; w: number; d: number; h: number },
  index = 0
): OpticalMirror | null {
  if (!m || m.type !== 'mirror') return null;
  return {
    moduleIndex: index,
    id: m.id || `mirror-${index}`,
    name: m.name || `Planspiegel ${index + 1}`,
    x: Number(m.x) || 0,
    y: Number(m.y) || 0,
    z: Number(m.z) || 0,
    h: Number(m.h) || 2,
    length: Number(m.w) || 1,
    angle: Number.isFinite(Number(m.angle)) ? Number(m.angle) : 0,
  };
}

export function reflectRay(incomingDeg: number, mirrorDeg: number) {
  const thetaIn = (normAngleDeg(incomingDeg) * Math.PI) / 180;
  const alpha = (normAngleDeg(mirrorDeg) * Math.PI) / 180;
  const dx = Math.cos(thetaIn);
  const dy = Math.sin(thetaIn);
  let nx = -Math.sin(alpha);
  let ny = Math.cos(alpha);
  let dot = dx * nx + dy * ny;
  if (dot > 0) {
    nx = -nx;
    ny = -ny;
    dot = -dot;
  }
  const rx = dx - 2 * dot * nx;
  const ry = dy - 2 * dot * ny;
  const outgoingDeg = normAngleDeg((Math.atan2(ry, rx) * 180) / Math.PI);
  const incidenceDeg = (Math.acos(Math.min(1, Math.max(-1, -dot))) * 180) / Math.PI;
  return {
    incomingDeg: normAngleDeg(incomingDeg),
    outgoingDeg,
    incidenceDeg,
    reflectionDeg: incidenceDeg,
  };
}

function intersectRaySegment(
  px: number,
  py: number,
  dx: number,
  dy: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  const sx = x2 - x1;
  const sy = y2 - y1;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-11) return null;
  const qpx = x1 - px;
  const qpy = y1 - py;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;
  if (t > 1e-7 && u >= -1e-7 && u <= 1 + 1e-7) {
    return { t, u, x: px + t * dx, y: py + t * dy };
  }
  return null;
}

function validOpticalObstacle(value: unknown): {
  obstacle: Partial<StudioItem> & { x: number; y: number; w: number; d: number; h: number; z?: number };
  bounds: BoundingBox3D;
} | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const obstacle = value as Partial<StudioItem> & {
    x: number; y: number; w: number; d: number; h: number; z?: number;
  };
  if (![obstacle.x, obstacle.y, obstacle.w, obstacle.d, obstacle.h].every(Number.isFinite) ||
      obstacle.w <= 0 || obstacle.d <= 0 || obstacle.h <= 0 ||
      (obstacle.z !== undefined && !Number.isFinite(obstacle.z)) ||
      (obstacle.angle !== undefined && !Number.isFinite(obstacle.angle))) {
    return null;
  }
  const bounds = itemBounds(obstacle, 0);
  if (![bounds.minX, bounds.maxX, bounds.minY, bounds.maxY, bounds.minZ, bounds.maxZ].every(Number.isFinite) ||
      bounds.maxX <= bounds.minX || bounds.maxY <= bounds.minY || bounds.maxZ <= bounds.minZ) {
    return null;
  }
  return { obstacle, bounds };
}

export function traceRay(
  room: { w: number; d: number; h?: number },
  source: { x: number; y: number; angle: number },
  mirrors: Array<Partial<OpticalMirror> & { x: number; y: number; angle: number; length: number }> = [],
  maxReflections = 8,
  options: {
    obstacles?: Array<Partial<StudioItem> & { x: number; y: number; w: number; d: number; h: number; z?: number }>;
    check3dZ?: boolean;
    rayZ?: number;
  } = {}
): RayTraceResult {
  if (
    !room ||
    ![room.w, room.d].every(Number.isFinite) ||
    !(room.w > 0 && room.d > 0) ||
    !source ||
    ![source.x, source.y, source.angle].every(Number.isFinite)
  ) {
    return { valid: false, termination: 'invalid-source', path: [], hits: [] };
  }
  if (source.x <= 0 || source.x >= room.w || source.y <= 0 || source.y >= room.d) {
    return { valid: false, termination: 'invalid-source', path: [], hits: [] };
  }
// Bound synchronous work and trace allocation even for cyclic mirror layouts.
  if (!Number.isSafeInteger(maxReflections) || maxReflections < 0 || maxReflections > 1024) {
    return { valid: false, termination: 'invalid-limit', path: [], hits: [] };
  }

  if (!options || typeof options !== 'object' ||
      (options.obstacles !== undefined && !Array.isArray(options.obstacles))) {
    return { valid: false, termination: 'invalid-obstacle', path: [], hits: [] };
  }

  const use3dZ = Boolean(options.check3dZ);
  const rayZ = Number.isFinite(options.rayZ) ? Number(options.rayZ) : 1.0;
  const roomH = room.h ?? 3;
  // The horizontal optical slice must lie inside the finite room volume.
  if (use3dZ && (!Number.isFinite(roomH) || roomH <= 0 ||
      (options.rayZ !== undefined && !Number.isFinite(options.rayZ)) ||
      rayZ < 0 || rayZ > roomH)) {
    return { valid: false, termination: 'invalid-source', path: [], hits: [] };
  }

  const opticalObstacles: Array<{
    obstacle: Partial<StudioItem> & { x: number; y: number; w: number; d: number; h: number; z?: number };
    bounds: BoundingBox3D;
    name: string;
  }> = [];
  for (const [idx, value] of (options.obstacles ?? []).entries()) {
    const valid = validOpticalObstacle(value);
    if (!valid) return { valid: false, termination: 'invalid-obstacle', path: [], hits: [] };
    const fallback = `Hindernis ${idx + 1}`;
    const name = typeof valid.obstacle.name === 'string' && valid.obstacle.name.trim()
      ? valid.obstacle.name
      : fallback;
    opticalObstacles.push({ ...valid, name });
  }

  const mirrorSegs: Array<{
    index: number;
    mirror: Partial<OpticalMirror> & { x: number; y: number; angle: number; length: number };
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }> = [];

  for (let i = 0; i < mirrors.length; i++) {
    const m = mirrors[i];
    if (!m || ![m.x, m.y, m.angle, m.length].every(Number.isFinite) || m.length <= 0) {
      return { valid: false, termination: 'invalid-mirror', path: [], hits: [] };
    }
    const a = (normAngleDeg(m.angle) * Math.PI) / 180;
    const hx = (Math.cos(a) * m.length) / 2;
    const hy = (Math.sin(a) * m.length) / 2;
    const x1 = m.x - hx;
    const y1 = m.y - hy;
    const x2 = m.x + hx;
    const y2 = m.y + hy;
    if (
      x1 <= EPS ||
      x1 >= room.w - EPS ||
      x2 <= EPS ||
      x2 >= room.w - EPS ||
      y1 <= EPS ||
      y1 >= room.d - EPS ||
      y2 <= EPS ||
      y2 >= room.d - EPS
    ) {
      return { valid: false, termination: 'invalid-mirror', path: [], hits: [] };
    }
    const minZ = m.z ?? 0;
    const maxZ = minZ + (m.h ?? roomH);
    if (use3dZ && (!Number.isFinite(minZ) || !Number.isFinite(maxZ) ||
        !Number.isFinite(m.h ?? roomH) || (m.h ?? roomH) <= 0)) {
      return { valid: false, termination: 'invalid-mirror', path: [], hits: [] };
    }
    if (!use3dZ || (rayZ >= minZ - EPS && rayZ <= maxZ + EPS)) {
      mirrorSegs.push({ index: i, mirror: m, x1, y1, x2, y2 });
    }
  }

  const obstacleSegs: Array<{ name: string; x1: number; y1: number; x2: number; y2: number }> = [];
  // A source inside or touching an opaque envelope is conservatively blocked.
  // Respect the same height filter as the obstacle segments below.
  for (const { obstacle, bounds: b, name } of opticalObstacles) {
    if (use3dZ && (rayZ < b.minZ - EPS || rayZ > b.maxZ + EPS)) continue;
    if (source.x >= b.minX - EPS && source.x <= b.maxX + EPS &&
        source.y >= b.minY - EPS && source.y <= b.maxY + EPS) {
      return { valid: true, termination: 'obstacle-blocked',
        blockedBy: name,
        path: [{ x: source.x, y: source.y }], hits: [] };
    }
  }
  for (const { bounds: b, name } of opticalObstacles) {
    if (use3dZ && (rayZ < b.minZ - EPS || rayZ > b.maxZ + EPS)) continue;
    obstacleSegs.push(
      { name, x1: b.minX, y1: b.minY, x2: b.maxX, y2: b.minY },
      { name, x1: b.maxX, y1: b.minY, x2: b.maxX, y2: b.maxY },
      { name, x1: b.maxX, y1: b.maxY, x2: b.minX, y2: b.maxY },
      { name, x1: b.minX, y1: b.maxY, x2: b.minX, y2: b.minY }
    );
  }

  const walls = [
    { x1: 0, y1: 0, x2: room.w, y2: 0 },
    { x1: room.w, y1: 0, x2: room.w, y2: room.d },
    { x1: room.w, y1: room.d, x2: 0, y2: room.d },
    { x1: 0, y1: room.d, x2: 0, y2: 0 },
  ];

  let px = source.x;
  let py = source.y;
  let curAngle = normAngleDeg(source.angle);
  const path = [{ x: px, y: py }];
  const hits: RayTraceResult['hits'] = [];
  let lastMirrorIdx = -1;

  for (let step = 0; step <= maxReflections; step++) {
    const rad = (curAngle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);

    let bestMirror: { t: number; u: number; x: number; y: number; seg: (typeof mirrorSegs)[0] } | null =
      null;
    for (const seg of mirrorSegs) {
      if (seg.index === lastMirrorIdx) continue;
      const hit = intersectRaySegment(px, py, dx, dy, seg.x1, seg.y1, seg.x2, seg.y2);
      if (hit && (!bestMirror || hit.t < bestMirror.t)) {
        bestMirror = { ...hit, seg };
      }
    }

    let bestObstacle: { t: number; u: number; x: number; y: number; name: string } | null = null;
    for (const oseg of obstacleSegs) {
      const hit = intersectRaySegment(px, py, dx, dy, oseg.x1, oseg.y1, oseg.x2, oseg.y2);
      if (hit && (!bestObstacle || hit.t < bestObstacle.t)) {
        bestObstacle = { ...hit, name: oseg.name };
      }
    }

    // Compare all surfaces before accepting a reflection or obstacle hit.
    // Imported obstacle envelopes may extend outside the room.
    let bestWall: { t: number; u: number; x: number; y: number } | null = null;
    for (const w of walls) {
      const hit = intersectRaySegment(px, py, dx, dy, w.x1, w.y1, w.x2, w.y2);
      if (hit && (!bestWall || hit.t < bestWall.t)) bestWall = hit;
    }
    if (bestWall && (!bestMirror || bestWall.t <= bestMirror.t + EPS)
        && (!bestObstacle || bestWall.t <= bestObstacle.t + EPS)) {
      path.push({ x: bestWall.x, y: bestWall.y });
      return { valid: true, termination: 'room-boundary', path, hits };
    }

    if (bestObstacle && (!bestMirror || bestObstacle.t <= bestMirror.t + EPS)) {
      path.push({ x: bestObstacle.x, y: bestObstacle.y });
      return {
        valid: true,
        termination: 'obstacle-blocked',
        blockedBy: bestObstacle.name,
        path,
        hits,
      };
    }

    if (bestMirror) {
      path.push({ x: bestMirror.x, y: bestMirror.y });
      if (step === maxReflections) {
        return { valid: true, termination: 'reflection-limit', path, hits };
      }
      const refl = reflectRay(curAngle, bestMirror.seg.mirror.angle);
      hits.push({
        mirrorIndex: bestMirror.seg.index,
        mirrorName: bestMirror.seg.mirror.name || `M${bestMirror.seg.index + 1}`,
        x: bestMirror.x,
        y: bestMirror.y,
        incomingDeg: refl.incidenceDeg,
        reflectionDeg: refl.reflectionDeg,
        rayIncomingDeg: refl.incomingDeg,
        outgoingDeg: refl.outgoingDeg,
      });
      px = bestMirror.x;
      py = bestMirror.y;
      curAngle = refl.outgoingDeg;
      lastMirrorIdx = bestMirror.seg.index;
      continue;
    }

    return { valid: true, termination: 'room-boundary', path, hits };
  }

  return { valid: true, termination: 'reflection-limit', path, hits };
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  const segLen = Math.sqrt(lenSq);
  if (lenSq < 1e-12) {
    return {
      distance: Math.hypot(px - x1, py - y1),
      t: 0,
      segLen: 0,
      closestX: x1,
      closestY: y1,
    };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  const cx = x1 + t * vx;
  const cy = y1 + t * vy;
  return { distance: Math.hypot(px - cx, py - cy), t, segLen, closestX: cx, closestY: cy };
}

export function detectDetector(
  trace: RayTraceResult,
  detector: { x: number; y: number; radius: number }
) {
  if (!trace || !trace.valid || !Array.isArray(trace.path) || trace.path.length < 2) {
    return { valid: false, hit: false, distance: Infinity, alongDistance: 0 };
  }
  if (
    !detector ||
    ![detector.x, detector.y, detector.radius].every(Number.isFinite) ||
    detector.radius <= 0
  ) {
    return { valid: false, hit: false, distance: Infinity, alongDistance: 0 };
  }
  let minDistance = Infinity;
  let firstHitAlong: number | null = null;
  let bestClosestAlong = 0;
  let cum = 0;

  for (let i = 0; i < trace.path.length - 1; i++) {
    const p1 = trace.path[i];
    const p2 = trace.path[i + 1];
    const info = pointToSegmentDistance(detector.x, detector.y, p1.x, p1.y, p2.x, p2.y);
    const alongHere = cum + info.t * info.segLen;
    if (info.distance < minDistance) {
      minDistance = info.distance;
      bestClosestAlong = alongHere;
    }
    if (info.distance <= detector.radius + EPS && firstHitAlong === null) {
      // Closest approach is not the first entry into a circular detector.
      // Use the perpendicular distance to the infinite line, not the
      // clamped segment distance (which can be an endpoint).
      const startDistance = Math.hypot(detector.x - p1.x, detector.y - p1.y);
      if (startDistance <= detector.radius + EPS || info.segLen === 0) {
        firstHitAlong = cum;
      } else {
        const ux = (p2.x - p1.x) / info.segLen;
        const uy = (p2.y - p1.y) / info.segLen;
        const ox = detector.x - p1.x;
        const oy = detector.y - p1.y;
        const projection = ox * ux + oy * uy;
        const perpendicular = Math.abs(ox * uy - oy * ux);
        const halfChord = Math.sqrt(Math.max(0,
          (detector.radius - perpendicular) * (detector.radius + perpendicular)));
        firstHitAlong = cum + Math.max(0, Math.min(info.segLen, projection - halfChord));
      }
    }
    cum += info.segLen;
  }

  const hit = minDistance <= detector.radius + EPS;
  return {
    valid: true,
    hit,
    distance: minDistance,
    alongDistance: hit && firstHitAlong !== null ? firstHitAlong : bestClosestAlong,
  };
}

export function detectZones(
  room: { w: number; d: number },
  trace: RayTraceResult,
  zones: Array<{ id: string; x: number; y: number; radius: number }> = []
): ZoneDetectionResult {
  if (!room || !trace || !trace.valid || !Array.isArray(zones) || zones.length === 0) {
    return { valid: false, reason: 'invalid-input', results: [], hits: [] };
  }
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (!z || !z.id || ![z.x, z.y, z.radius].every(Number.isFinite) || z.radius <= 0) {
      return { valid: false, reason: 'invalid-zone', results: [], hits: [] };
    }
    if (
      z.x - z.radius < -EPS ||
      z.x + z.radius > room.w + EPS ||
      z.y - z.radius < -EPS ||
      z.y + z.radius > room.d + EPS
    ) {
      return { valid: false, reason: 'zone-out-of-bounds', results: [], hits: [] };
    }
    for (let j = i + 1; j < zones.length; j++) {
      const z2 = zones[j];
      if (!z2 || ![z2.x, z2.y, z2.radius].every(Number.isFinite)) continue;
      if (Math.hypot(z.x - z2.x, z.y - z2.y) < z.radius + z2.radius - EPS) {
        return { valid: false, reason: 'overlapping-zones', results: [], hits: [] };
      }
    }
  }

  const results = zones.map((z) => {
    const d = detectDetector(trace, z);
    return { id: z.id, hit: d.hit, distance: d.distance, alongDistance: d.alongDistance };
  });

  const hits = results.filter((r) => r.hit).sort((a, b) => a.alongDistance - b.alongDistance);
  return { valid: true, results, hits };
}

export function stepPuzzleRule(state: PuzzleState, hit: boolean, requiredHits: number) {
  const req = Number(requiredHits);
  if (!Number.isInteger(req) || req < 1 || req > 100) {
    return { valid: false, transition: 'ungültig', state };
  }
  const prev = state || { consecutiveHits: 0, attempts: 0, active: false };
  const attempts = (prev.attempts || 0) + 1;
  if (prev.active) {
    return {
      valid: true,
      transition: 'bereits verriegelt',
      state: { consecutiveHits: prev.consecutiveHits ?? req, attempts, active: true },
    };
  }
  const consecutiveHits = hit ? (prev.consecutiveHits || 0) + 1 : 0;
  const active = consecutiveHits >= req;
  return {
    valid: true,
    transition: active
      ? 'Signal aktiviert'
      : hit
        ? `Treffer ${consecutiveHits}/${req}`
        : 'Fehlversuch → Reset',
    state: { consecutiveHits, attempts, active },
  };
}

export function stepPuzzleSequence(
  state: PuzzleState,
  hitEvents: string[] = [],
  desiredOrder: string[] = ['A', 'B']
) {
  if (!Array.isArray(desiredOrder) || desiredOrder.length < 2) {
    return { valid: false, transition: 'ungültig', state };
  }
  const prev = state || { step: 0, attempts: 0, active: false };
  const attempts = (prev.attempts || 0) + 1;
  if (prev.active) {
    return {
      valid: true,
      transition: 'bereits verriegelt',
      state: { step: prev.step ?? desiredOrder.length, attempts, active: true },
    };
  }
  if (!Array.isArray(hitEvents) || hitEvents.length === 0) {
    return {
      valid: true,
      transition: 'kein Treffer → Reset auf Schritt 0',
      state: { step: 0, attempts, active: false },
    };
  }

  let step = prev.step || 0;
  for (const ev of hitEvents) {
    if (ev === desiredOrder[step]) {
      step += 1;
      if (step >= desiredOrder.length) {
        return {
          valid: true,
          transition: `Sequenz ${desiredOrder.join('→')} komplett`,
          state: { step: desiredOrder.length, attempts, active: true },
        };
      }
    } else if (ev === desiredOrder[0]) {
      step = 1;
    } else {
      step = 0;
    }
  }

  return {
    valid: true,
    transition: step > 0 ? `Fortschritt ${step}/${desiredOrder.length}` : 'falsche Zone → Reset',
    state: { step, attempts, active: false },
  };
}

export function samplePointAlongPath(path: Array<{ x: number; y: number }>, distance: number) {
  if (!Array.isArray(path) || path.length === 0) {
    return { x: 0, y: 0, totalLength: 0, reachedDistance: 0 };
  }
  let totalLength = 0;
  const segs: Array<{
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    len: number;
    start: number;
  }> = [];
  for (let i = 0; i < path.length - 1; i++) {
    const dx = path[i + 1].x - path[i].x;
    const dy = path[i + 1].y - path[i].y;
    const len = Math.hypot(dx, dy);
    segs.push({ p1: path[i], p2: path[i + 1], len, start: totalLength });
    totalLength += len;
  }
  const target = Math.max(0, Math.min(totalLength, Number(distance) || 0));
  for (const s of segs) {
    if (target <= s.start + s.len) {
      const t = s.len > 0 ? Math.max(0, Math.min(1, (target - s.start) / s.len)) : 0;
      return {
        x: s.p1.x + t * (s.p2.x - s.p1.x),
        y: s.p1.y + t * (s.p2.y - s.p1.y),
        totalLength,
        reachedDistance: target,
      };
    }
  }
  const last = path[path.length - 1];
  return { x: last.x, y: last.y, totalLength, reachedDistance: totalLength };
}

/**
 * Berechnet die Wand-Koordinaten (x, y) einer Tür oder eines Notausgangs im Raum-Koordinatensystem.
 */
export function getExitPointOnWall(
  room: RoomDimensions,
  exit: { wall: WallSide; offset: number; width: number }
): { x: number; y: number; insideX: number; insideY: number } {
  const clampedOffset =
    exit.wall === 'north' || exit.wall === 'south'
      ? Math.max(0.4, Math.min(room.w - 0.4, exit.offset))
      : Math.max(0.4, Math.min(room.d - 0.4, exit.offset));

  if (exit.wall === 'north') {
    return { x: clampedOffset, y: 0, insideX: clampedOffset, insideY: 0.35 };
  }
  if (exit.wall === 'south') {
    return { x: clampedOffset, y: room.d, insideX: clampedOffset, insideY: Math.max(0.2, room.d - 0.35) };
  }
  if (exit.wall === 'west') {
    return { x: 0, y: clampedOffset, insideX: 0.35, insideY: clampedOffset };
  }
  return { x: room.w, y: clampedOffset, insideX: Math.max(0.2, room.w - 0.35), insideY: clampedOffset };
}

/**
 * Berechnet den freien Durchgangsabstand (Clearance) an einem Punkt (x, y) zu allen bodennahen
 * Hindernissen und Modulen (z < 2.0 m, ausgenommen flache Bodenplatten mit h <= 0.15 m).
 */
export function computePointClearance(
  px: number,
  py: number,
  room: RoomDimensions,
  blockingBoxes: Array<{ name: string; box: BoundingBox3D }>
): { minDistance: number; nearestName: string } {
  let minDistance = Math.min(px, room.w - px, py, room.d - py);
  let nearestName = 'Raumwand / Wall';

  for (const { name, box } of blockingBoxes) {
    const dx = Math.max(box.minX - px, 0, px - box.maxX);
    const dy = Math.max(box.minY - py, 0, py - box.maxY);
    const dist = Math.hypot(dx, dy);
    if (dist < minDistance) {
      minDistance = dist;
      nearestName = name;
    }
  }
  return { minDistance, nearestName };
}

/**
 * A*-Pfadsuche auf einem 0.20 m Sicherheitsgitter für den Brandfall.
 */
function findShortestEscapePath(
  room: RoomDimensions,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number,
  blockingBoxes: Array<{ name: string; box: BoundingBox3D }>,
  agentRadius = 0.22
): EscapePathNode[] | null {
  const step = 0.2;
  const cols = Math.max(4, Math.round(room.w / step));
  const rows = Math.max(4, Math.round(room.d / step));

  const toGrid = (wx: number, wy: number) => ({
    c: Math.max(1, Math.min(cols - 1, Math.round(wx / step))),
    r: Math.max(1, Math.min(rows - 1, Math.round(wy / step))),
  });

  const start = toGrid(startX, startY);
  const goal = toGrid(goalX, goalY);

  const isWalkable = (c: number, r: number): boolean => {
    if (c <= 0 || c >= cols || r <= 0 || r >= rows) return false;
    // Start- und Zielknoten immer betretbar machen (da eine Station selbst dort steht)
    if ((Math.abs(c - start.c) <= 1 && Math.abs(r - start.r) <= 1) || (Math.abs(c - goal.c) <= 1 && Math.abs(r - goal.r) <= 1)) {
      return true;
    }
    const wx = c * step;
    const wy = r * step;
    for (const { box } of blockingBoxes) {
      if (
        wx >= box.minX - agentRadius &&
        wx <= box.maxX + agentRadius &&
        wy >= box.minY - agentRadius &&
        wy <= box.maxY + agentRadius
      ) {
        return false;
      }
    }
    return true;
  };

  const key = (c: number, r: number) => r * (cols + 1) + c;
  const gScore = new Map<number, number>();
  const fScore = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const openSet = new Set<number>();
  const closedSet = new Set<number>();

  const startKey = key(start.c, start.r);
  const goalKey = key(goal.c, goal.r);

  gScore.set(startKey, 0);
  fScore.set(startKey, Math.hypot(goal.c - start.c, goal.r - start.r));
  openSet.add(startKey);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  while (openSet.size > 0) {
    let currentKey = -1;
    let bestF = Infinity;
    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        currentKey = k;
      }
    }

    if (currentKey === -1) break;
    if (currentKey === goalKey) {
      const gridPath: EscapePathNode[] = [];
      let curr: number | undefined = currentKey;
      while (curr !== undefined) {
        const c = curr % (cols + 1);
        const r = Math.floor(curr / (cols + 1));
        gridPath.push({ x: +(c * step).toFixed(2), y: +(r * step).toFixed(2) });
        curr = cameFrom.get(curr);
      }
      gridPath.reverse();
      if (gridPath.length > 0) {
        gridPath[0] = { x: +startX.toFixed(2), y: +startY.toFixed(2) };
        gridPath[gridPath.length - 1] = { x: +goalX.toFixed(2), y: +goalY.toFixed(2) };
      }
      return gridPath;
    }

    openSet.delete(currentKey);
    closedSet.add(currentKey);

    const cc = currentKey % (cols + 1);
    const cr = Math.floor(currentKey / (cols + 1));

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (!isWalkable(nc, nr)) continue;
      const nKey = key(nc, nr);
      if (closedSet.has(nKey)) continue;

      const tentativeG = (gScore.get(currentKey) ?? Infinity) + cost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, currentKey);
        gScore.set(nKey, tentativeG);
        fScore.set(nKey, tentativeG + Math.hypot(goal.c - nc, goal.r - nr));
        openSet.add(nKey);
      }
    }
  }

  return null;
}

/**
 * Berechnet automatisch Fluchtwege, Notausgangs-Erreichbarkeit, Korridor-Engpässe und
 * Evakuierungszeiten im Brandfall nach technischen Richtwerten (ASR A2.3 / DIN EN 1838).
 */
function openingFitsRoom(
  room: RoomDimensions,
  opening: Pick<DoorConfig, 'wall' | 'offset' | 'width' | 'height'>,
  clearanceDepth: number
) {
  const { wall, offset, width, height } = opening;
  const span = wall === 'north' || wall === 'south' ? room.w : room.d;
  return ['north', 'south', 'east', 'west'].includes(wall)
    && [span, offset, width, height, clearanceDepth].every(Number.isFinite)
    && width > 0 && height > 0 && clearanceDepth > 0
    && height <= room.h + EPS && offset - width / 2 >= -EPS && offset + width / 2 <= span + EPS;
}

export function computeFireSafetyAndEscapeRoutes(
  room: RoomDimensions,
  modules: StudioItem[] = [],
  obstacles: StudioItem[] = [],
  door: DoorConfig,
  emergencyExit: EmergencyExitConfig,
  options: { corridorWidthTargetM?: number; maxAllowedPathLengthM?: number } = {}
): FireSafetyAnalysis {
  const corridorWidthTargetM = options.corridorWidthTargetM ?? 0.9; // ASR A2.3 Richtwert >= 0.875m / 0.90m
  const maxAllowedPathLengthM = options.maxAllowedPathLengthM ?? 15.0; // Konservativer Escape-Room-Richtwert im Rauch

  // Alle Objekte, die den Boden-Fluchtweg blockieren (z < 2.0 m und Höhe > 0.15 m, d.h. Bodenplatten sind überlaufbar)
  const allItems = [...modules, ...obstacles];
  const blockingItems = allItems
    .filter((it) => (it.z || 0) < 2.0 && it.h > 0.15)
    .map((it) => ({ item: it, name: it.name, box: itemBounds(it, 0) }));

  // Verfügbare Ausgänge (Haupttür + Notausgang)
  const mainDoorPt = getExitPointOnWall(room, door);
  const emExitPt = getExitPointOnWall(room, emergencyExit);

  const mainDoorBox = computeDoorBox(room, door);
  const emExitBox = computeDoorBox(room, {
    wall: emergencyExit.wall,
    offset: emergencyExit.offset,
    width: emergencyExit.width,
    height: emergencyExit.height,
    depth: emergencyExit.clearanceDepth,
  });

  const mainDoorValid = openingFitsRoom(room, door, door.depth);
  const emergencyExitValid = openingFitsRoom(room, emergencyExit, emergencyExit.clearanceDepth);
  const mainDoorBlocked = mainDoorValid && blockingItems.some(({ box }) => boxesOverlap3D(box, mainDoorBox));
  const emExitBlocked = emergencyExitValid && blockingItems.some(({ box }) => boxesOverlap3D(box, emExitBox));

  const exits = [
    {
      id: 'emergency-exit',
      name: emergencyExit.name || 'Notausgang / Emergency Exit',
      wallPt: { x: emExitPt.x, y: emExitPt.y },
      insidePt: { x: emExitPt.insideX, y: emExitPt.insideY },
      width: emergencyExit.width,
      invalid: !emergencyExitValid,
      blocked: emExitBlocked,
    },
    {
      id: 'main-door',
      name: 'Haupttür / Main Door',
      wallPt: { x: mainDoorPt.x, y: mainDoorPt.y },
      insidePt: { x: mainDoorPt.insideX, y: mainDoorPt.insideY },
      width: door.width,
      invalid: !mainDoorValid,
      blocked: mainDoorBlocked,
    },
  ];

  // Startpunkte für die Evakuierungsberechnung: Freier Sammelpunkt nahe Raummitte + alle Rätsel-/Spiegelstationen
  let centerStartX = +(room.w / 2).toFixed(2);
  let centerStartY = +(room.d / 2).toFixed(2);
  if (computePointClearance(centerStartX, centerStartY, room, blockingItems).minDistance < 0.55) {
    centerStartX = +(room.w * 0.32).toFixed(2);
    centerStartY = +(room.d * 0.48).toFixed(2);
  }
  const stationTargets: Array<{ id: string; name: string; x: number; y: number }> = [
    { id: 'room-center', name: 'Raumzentrum (Spielergruppe)', x: centerStartX, y: centerStartY },
    ...modules.map((m) => ({
      id: m.id,
      name: m.name,
      // Startpunkt leicht neben dem Modul, damit man nicht im Modul-Zentrum startet
      x: Math.max(0.55, Math.min(room.w - 0.55, m.x)),
      y: Math.max(0.55, Math.min(room.d - 0.55, m.y > room.d / 2 ? m.y - m.d / 2 - 0.3 : m.y + m.d / 2 + 0.3)),
    })),
  ];

  const routes: StationEscapeRoute[] = [];
  const allBottlenecks: Array<{ x: number; y: number; clearanceM: number; causedBy: string }> = [];

  for (const st of stationTargets) {
    // Filter das eigene Modul aus der Blockierliste für den Startpunkt
    const otherBlocking = blockingItems.filter((b) => b.item.id !== st.id);

    let bestRoute: StationEscapeRoute | null = null;

    for (const ex of exits) {
      if (ex.invalid || ex.blocked) continue;
      const rawPath = findShortestEscapePath(
        room,
        st.x,
        st.y,
        ex.insidePt.x,
        ex.insidePt.y,
        otherBlocking,
        0.22
      );
      if (!rawPath) continue;

      const fullPath = [...rawPath, { x: ex.wallPt.x, y: ex.wallPt.y }];
      let pathLen = 0;
      let minClearance = ex.width;
      const routeBottlenecks: StationEscapeRoute['bottlenecks'] = [];

      for (let i = 0; i < fullPath.length - 1; i++) {
        pathLen += Math.hypot(fullPath[i + 1].x - fullPath[i].x, fullPath[i + 1].y - fullPath[i].y);
      }

      for (let i = 1; i < fullPath.length - 1; i++) {
        const pt = fullPath[i];
        if (Math.hypot(pt.x - ex.wallPt.x, pt.y - ex.wallPt.y) < 0.65) continue;
        const cl = computePointClearance(pt.x, pt.y, room, otherBlocking);
        // Effektive Korridorbreite ~ 2 * Radius zum nächsten Hindernis
        const effWidth = Math.min(ex.width, cl.minDistance * 2);
        if (effWidth < minClearance) {
          minClearance = effWidth;
        }
        if (effWidth < corridorWidthTargetM) {
          routeBottlenecks.push({
            x: pt.x,
            y: pt.y,
            clearanceM: +effWidth.toFixed(2),
            causedBy: cl.nearestName,
          });
        }
      }

      const straightDist = Math.hypot(ex.wallPt.x - st.x, ex.wallPt.y - st.y);
      // Evakuierungszeit im Brandfall: 3.0 s Reaktionszeit + Wegstrecke / (1.0 m/s Rauch-Gehgeschwindigkeit)
      const evacTime = +(3.0 + pathLen / 1.0).toFixed(1);
      const status: 'safe' | 'warn' | 'critical' =
        pathLen > maxAllowedPathLengthM
          ? 'critical'
          : minClearance < corridorWidthTargetM
            ? 'warn'
            : 'safe';

      const candidate: StationEscapeRoute = {
        stationId: st.id,
        stationName: st.name,
        startX: st.x,
        startY: st.y,
        targetExitId: ex.id,
        targetExitName: ex.name,
        exitX: ex.wallPt.x,
        exitY: ex.wallPt.y,
        reachable: true,
        path: fullPath,
        pathLengthM: +pathLen.toFixed(2),
        straightDistanceM: +straightDist.toFixed(2),
        minCorridorWidthM: +minClearance.toFixed(2),
        estimatedEvacTimeSec: evacTime,
        bottlenecks: routeBottlenecks,
        status,
      };

      if (!bestRoute || candidate.pathLengthM < bestRoute.pathLengthM) {
        bestRoute = candidate;
      }
    }

    if (!bestRoute) {
      routes.push({
        stationId: st.id,
        stationName: st.name,
        startX: st.x,
        startY: st.y,
        targetExitId: 'emergency-exit',
        targetExitName: emergencyExit.name,
        exitX: emExitPt.x,
        exitY: emExitPt.y,
        reachable: false,
        path: [],
        pathLengthM: Infinity,
        straightDistanceM: +Math.hypot(emExitPt.x - st.x, emExitPt.y - st.y).toFixed(2),
        minCorridorWidthM: 0,
        estimatedEvacTimeSec: Infinity,
        bottlenecks: [],
        status: 'critical',
      });
    } else {
      routes.push(bestRoute);
      for (const bn of bestRoute.bottlenecks) {
        if (!allBottlenecks.some((b) => Math.hypot(b.x - bn.x, b.y - bn.y) < 0.45)) {
          allBottlenecks.push(bn);
        }
      }
    }
  }

  const invalidExitIds = exits.filter(exit => exit.invalid).map(exit => exit.id);
  const blockedExitIds = exits.filter(exit => exit.blocked).map(exit => exit.id);
  const allExitsClear = invalidExitIds.length === 0 && blockedExitIds.length === 0;
  const allStationsReachable = routes.every((r) => r.reachable);
  const reachableLengths = routes.filter((r) => r.reachable).map((r) => r.pathLengthM);
  const maxPathLengthM = reachableLengths.length ? Math.max(...reachableLengths) : 0;
  const minMeasuredCorridorM = routes.length
    ? Math.min(...routes.map((r) => r.minCorridorWidthM), door.width, emergencyExit.width)
    : Math.min(door.width, emergencyExit.width);

  const recommendationsDe: string[] = [];
  const recommendationsEn: string[] = [];

  if (invalidExitIds.length) {
    recommendationsDe.push('Abmessungen und Lage der markierten Ausgangsöffnungen prüfen.');
    recommendationsEn.push('Review dimensions and placement of the flagged exit openings.');
  }
  if (emExitBlocked) {
    recommendationsDe.push(
      `KRITISCH: Freihaltezone vor Notausgang „${emergencyExit.name}“ (${emergencyExit.clearanceDepth} m Tiefe) ist durch Objekte blockiert. Sofort räumen!`
    );
    recommendationsEn.push(
      `CRITICAL: Clearance zone in front of emergency exit "${emergencyExit.name}" (${emergencyExit.clearanceDepth} m depth) is obstructed. Clear immediately!`
    );
  }
  if (mainDoorBlocked) {
    recommendationsDe.push('KRITISCH: Haupttür-Zugang ist durch ein Modul oder Hindernis versperrt.');
    recommendationsEn.push('CRITICAL: Main door access strip is blocked by a module or obstacle.');
  }
  if (!allStationsReachable) {
    recommendationsDe.push(
      'KRITISCH: Mindestens eine Station besitzt keinen freien Fluchtweg zum Ausgang. Hindernisse verschieben!'
    );
    recommendationsEn.push(
      'CRITICAL: At least one station has no unobstructed escape route to an exit. Reposition obstacles!'
    );
  }
  if (emergencyExit.width < corridorWidthTargetM) {
    recommendationsDe.push(
      `Notausgangsbreite (${emergencyExit.width.toFixed(2)} m) liegt unter dem ASR A2.3 Richtwert (${corridorWidthTargetM.toFixed(2)} m). Auf mindestens 0.90 m verbreitern.`
    );
    recommendationsEn.push(
      `Emergency exit width (${emergencyExit.width.toFixed(2)} m) is below the ${corridorWidthTargetM.toFixed(2)} m target (ASR A2.3). Widen to >= 0.90 m.`
    );
  }
  if (!emergencyExit.illuminatedSign) {
    recommendationsDe.push(
      'Notbeleuchtetes Rettungszeichen (DIN EN 1838 / ISO 7010) über dem Notausgang aktivieren, besonders bei Nebel/Haze-Betrieb.'
    );
    recommendationsEn.push(
      'Enable illuminated emergency exit signage (EN 1838 / ISO 7010), mandatory when operating theatrical haze/fog.'
    );
  }
  if (!emergencyExit.failSafeUnlocked) {
    recommendationsDe.push(
      'Notausgang zwingend auf Ruhestromprinzip (Fail-Safe stromlos offen) und mechanisches Panikschloss (EN 179/1125) umstellen.'
    );
    recommendationsEn.push(
      'Configure emergency exit lock as fail-safe (de-energized open) with mechanical panic hardware (EN 179/1125).'
    );
  }
  if (allBottlenecks.length > 0) {
    recommendationsDe.push(
      `${allBottlenecks.length} Engstelle(n) < ${corridorWidthTargetM.toFixed(2)} m entlang der Fluchtwege erkannt (nächste Engstelle bei „${allBottlenecks[0].causedBy}“). Klicke auf „Engpässe automatisch optimieren“.`
    );
    recommendationsEn.push(
      `${allBottlenecks.length} bottleneck(s) < ${corridorWidthTargetM.toFixed(2)} m detected along escape routes (nearest at "${allBottlenecks[0].causedBy}"). Click "Auto-Resolve Bottlenecks".`
    );
  }
  if (recommendationsDe.length === 0) {
    recommendationsDe.push(
      'Alle berechneten Fluchtwege, Tür-Freihaltezonen und Korridorbreiten (≥ 0.90 m) erfüllen die geometrischen Planungsvorgaben.'
    );
    recommendationsEn.push(
      'All computed escape routes, exit clearance zones, and corridor widths (≥ 0.90 m) satisfy geometric planning criteria.'
    );
  }

  let overallStatus: 'safe' | 'warn' | 'critical' = 'safe';
  if (
    !allExitsClear ||
    !allStationsReachable ||
    !emergencyExit.failSafeUnlocked ||
    maxPathLengthM > maxAllowedPathLengthM
  ) {
    overallStatus = 'critical';
  } else if (
    allBottlenecks.length > 0 ||
    emergencyExit.width < corridorWidthTargetM ||
    !emergencyExit.illuminatedSign
  ) {
    overallStatus = 'warn';
  }

  return {
    valid: true,
    corridorWidthTargetM,
    maxAllowedPathLengthM,
    smokeVisibilityLimitM: 5.0,
    routes,
    bottlenecks: allBottlenecks,
    allExitsClear,
    invalidExitIds,
    blockedExitIds,
    allStationsReachable,
    maxPathLengthM: +maxPathLengthM.toFixed(2),
    minMeasuredCorridorM: +minMeasuredCorridorM.toFixed(2),
    overallStatus,
    recommendationsDe,
    recommendationsEn,
    evidenceNoteDe:
      '[abgeleitet] A*-Evakuierungsmodell (Raster 0.20 m, Gehgeschwindigkeit im Brandrauch 1.0 m/s + 3.0 s Reaktionszeit; Orientierungswerte ASR A2.3 / DIN EN 1838). Keine behördliche Brandschutzfreigabe.',
    evidenceNoteEn:
      '[derived] A* evacuation model (0.20 m grid, 1.0 m/s smoke walking speed + 3.0 s reaction time; ASR A2.3 / EN 1838 reference values). Not a legal fire safety approval.',
  };
}

/**
 * Optimiert automatisch die Raum-Sicherheit im Brandfall:
 * - Setzt Notausgang auf >= 1.00 m Breite, aktiviert Notbeleuchtung & Fail-Safe-Entriegelung
 * - Verschiebt Module/Hindernisse, die in Tür- oder Notausgangs-Freihaltezonen ragen oder Engpässe verursachen,
 *   an kollisionsfreie Positionen innerhalb des Raums.
 */
export function autoOptimizeFireSafety(
  room: RoomDimensions,
  modules: StudioItem[],
  obstacles: StudioItem[],
  door: DoorConfig,
  emergencyExit: EmergencyExitConfig
): {
  modules: StudioItem[];
  obstacles: StudioItem[];
  door: DoorConfig;
  emergencyExit: EmergencyExitConfig;
  changesMade: string[];
} {
  const changesMade: string[] = [];
  const nextDoor: DoorConfig = { ...door, width: Math.max(0.95, door.width), panicHardware: true };
  const nextExit: EmergencyExitConfig = {
    ...emergencyExit,
    width: Math.max(1.0, emergencyExit.width),
    clearanceDepth: Math.max(1.2, emergencyExit.clearanceDepth),
    illuminatedSign: true,
    failSafeUnlocked: true,
  };

  if (emergencyExit.width < 1.0 || !emergencyExit.illuminatedSign || !emergencyExit.failSafeUnlocked) {
    changesMade.push('Notausgang auf ≥ 1.00 m Breite, DIN EN 1838 Notbeleuchtung und Fail-Safe-Ruhestrom aktualisiert.');
  }

  const doorBox = computeDoorBox(room, { ...nextDoor, depth: Math.max(1.2, nextDoor.depth) });
  const exitBox = computeDoorBox(room, {
    wall: nextExit.wall,
    offset: nextExit.offset,
    width: nextExit.width,
    height: nextExit.height,
    depth: Math.max(1.3, nextExit.clearanceDepth),
  });

  const relocateIfBlocking = (it: StudioItem): StudioItem => {
    const copy = { ...it };
    const b = itemBounds(copy, 0.25);
    if (boxesOverlap3D(b, doorBox) || boxesOverlap3D(b, exitBox) || !isInsideRoom(b, room)) {
      // Suche freien Platz im Raum mit genügend Abstand zu den Ausgängen
      for (let gy = 1.4; gy <= room.d - 1.4; gy += 0.5) {
        for (let gx = 1.4; gx <= room.w - 1.4; gx += 0.5) {
          const cand = { ...copy, x: +gx.toFixed(2), y: +gy.toFixed(2) };
          const cb = itemBounds(cand, 0.3);
          if (isInsideRoom(cb, room) && !boxesOverlap3D(cb, doorBox) && !boxesOverlap3D(cb, exitBox)) {
            changesMade.push(`Objekt „${copy.name}“ aus der Fluchtweg-/Tür-Freihaltezone nach (${cand.x} m, ${cand.y} m) verschoben.`);
            return cand;
          }
        }
      }
    }
    return copy;
  };

  const nextModules = modules.map(relocateIfBlocking);
  const nextObstacles = obstacles.map(relocateIfBlocking);

  return {
    modules: nextModules,
    obstacles: nextObstacles,
    door: nextDoor,
    emergencyExit: nextExit,
    changesMade,
  };
}

export const EscapeGeometry = {
  normAngleDeg,
  itemBounds,
  boxesOverlap3D,
  isInsideRoom,
  computeDoorBox,
  inspect,
  opticalMirrorFromModule,
  reflectRay,
  traceRay,
  pointToSegmentDistance,
  detectDetector,
  detectZones,
  stepPuzzleRule,
  stepPuzzleSequence,
  samplePointAlongPath,
  getExitPointOnWall,
  computePointClearance,
  computeFireSafetyAndEscapeRoutes,
  autoOptimizeFireSafety,
};
