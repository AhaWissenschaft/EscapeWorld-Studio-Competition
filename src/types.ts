import type { CommissioningCircuit } from './core/commissioningCircuit';

/**
 * Warum existiert diese Datei?
 * Zentrale Typdefinitionen für das Escape World · Experimentier- & Architekturstudio (MVP 2.5 Institutional Edition).
 *
 * Welches Problem löst sie?
 * Stellt typsichere Datenstrukturen für Raumgeometrie, Strahlenoptik, Fluchtweg-/Brandschutzberechnung,
 * Objektbibliothek, Ideen-Speicher, Multi-Raum-Graph und wissenschaftliche Evidenzgrade bereit.
 */

export type Language = 'de' | 'en';

export type EvidenceGrade = 'belegt' | 'abgeleitet' | 'Schätzung' | 'nicht belegt';

export type WallSide = 'north' | 'south' | 'west' | 'east';

export type ModuleType =
  | 'mirror'
  | 'puzzle'
  | 'beam'
  | 'projector'
  | 'emergency_exit'
  | 'smoke_sensor'
  | 'pressure_plate'
  | 'uv_lamp'
  | 'mag_lock'
  | 'tesla_coil'
  | 'fog_jet'
  | 'sound_beacon'
  | 'relay'
  | 'switch'
  | 'photo_sensor';

export type ThemeId = 'lab' | 'temple' | 'cyber' | 'bio' | 'observatory';

export interface RoomDimensions {
  w: number; // Breite X (m)
  d: number; // Länge Y (m)
  h: number; // Höhe Z (m)
}

export interface StudioItem {
  kind: 'module' | 'obstacle';
  id: string;
  type?: ModuleType;
  catalogId?: string;
  name: string;
  x: number; // m
  y: number; // m
  z: number; // Bodenhöhe m
  w: number; // Breite m
  d: number; // Tiefe m
  h: number; // Höhe m
  angle?: number; // Grad (°)
  evidenceGrade?: EvidenceGrade;
  specs?: {
    powerW?: number;
    mtbfHours?: number;
    fireLoadClass?: string;
    resetTimeSec?: number;
    ipRating?: string;
  };
}

export interface DoorConfig {
  wall: WallSide;
  offset: number; // m entlang der Wand
  width: number; // m (ASR A2.3 Richtwert >= 0.875m / 0.90m)
  height: number; // m
  depth: number; // Prüftiefe m
  isEmergencyExit?: boolean;
  panicHardware?: boolean; // EN 179 / EN 1125 Panikschloss
}

export interface EmergencyExitConfig {
  id: string;
  name: string;
  wall: WallSide;
  offset: number; // m entlang der Wand
  width: number; // m (Soll >= 0.90 m)
  height: number; // m (Soll >= 2.00 m)
  clearanceDepth: number; // Freihaltezone vor Notausgang (m)
  illuminatedSign: boolean; // Notbeleuchtung nach ASR A1.3 / DIN EN 1838
  failSafeUnlocked: boolean; // Ruhestromprinzip (stromlos offen im Brandfall)
}

export interface RaySourceConfig {
  x: number;
  y: number;
  z: number;
  angle: number;
  limit: number;
  check3dZ: boolean;
  blockByObstacles: boolean;
}

export interface DetectorZone {
  id: 'A' | 'B' | 'C';
  x: number;
  y: number;
  radius: number;
}

export interface OpticalMirror {
  moduleIndex: number;
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  h: number;
  length: number;
  angle: number;
}

export interface RayHit {
  mirrorIndex: number;
  mirrorName: string;
  x: number;
  y: number;
  incomingDeg: number;
  reflectionDeg: number;
  rayIncomingDeg: number;
  outgoingDeg: number;
}

export interface RayTraceResult {
  valid: boolean;
  termination:
    | 'room-boundary'
    | 'reflection-limit'
    | 'obstacle-blocked'
    | 'invalid-source'
    | 'invalid-limit'
    | 'invalid-mirror'
    | 'invalid-obstacle';
  blockedBy?: string;
  path: Array<{ x: number; y: number }>;
  hits: RayHit[];
}

export interface ZoneDetectionItem {
  id: string;
  hit: boolean;
  distance: number;
  alongDistance: number;
}

export interface ZoneDetectionResult {
  valid: boolean;
  reason?: string;
  results: ZoneDetectionItem[];
  hits: ZoneDetectionItem[];
}

export interface PuzzleState {
  step?: number;
  consecutiveHits?: number;
  attempts: number;
  active: boolean;
}

export interface PuzzleEventLogItem {
  attempt: number;
  hits: string[];
  transition: string;
  active: boolean;
}

export interface GeometryIssue {
  type:
    | 'invalid-room'
    | 'out-of-bounds'
    | 'obstacle-out-of-bounds'
    | 'module-overlap'
    | 'clearance-overlap'
    | 'obstacle-overlap'
    | 'door-invalid'
    | 'door-out-of-bounds'
    | 'door-blocked'
    | 'emergency-exit-blocked'
    | 'escape-route-blocked'
    | 'escape-route-too-long'
    | 'escape-width-narrow';
  message: string;
  subjectIds?: string[];
  severity?: 'error' | 'warning';
}

export interface EscapePathNode {
  x: number;
  y: number;
}

export interface StationEscapeRoute {
  stationId: string;
  stationName: string;
  startX: number;
  startY: number;
  targetExitId: string;
  targetExitName: string;
  exitX: number;
  exitY: number;
  reachable: boolean;
  path: EscapePathNode[];
  pathLengthM: number;
  straightDistanceM: number;
  minCorridorWidthM: number;
  estimatedEvacTimeSec: number; // bei Rauch-Gehgeschwindigkeit v = 1.0 m/s + Reaktionszeit
  bottlenecks: Array<{ x: number; y: number; clearanceM: number; causedBy: string }>;
  status: 'safe' | 'warn' | 'critical';
}

export interface FireSafetyAnalysis {
  valid: boolean;
  corridorWidthTargetM: number; // z.B. 0.90 m (ASR A2.3 Richtwert bis 5 Personen: 0.875m, empfohlen >= 0.90m)
  maxAllowedPathLengthM: number; // z.B. 35.0 m (ASR A2.3) bzw. Escape-Room-Richtwert 15.0 m
  smokeVisibilityLimitM: number; // Sichtweite im Brandrauch
  routes: StationEscapeRoute[];
  bottlenecks: Array<{ x: number; y: number; clearanceM: number; causedBy: string }>;
  allExitsClear: boolean;
  invalidExitIds: string[];
  blockedExitIds: string[];
  allStationsReachable: boolean;
  maxPathLengthM: number;
  minMeasuredCorridorM: number;
  overallStatus: 'safe' | 'warn' | 'critical';
  recommendationsDe: string[];
  recommendationsEn: string[];
  evidenceNoteDe: string;
  evidenceNoteEn: string;
}

export interface PuzzleIdea {
  titleDe: string;
  titleEn: string;
  theme: ThemeId;
  textDe: string;
  textEn: string;
  hintDe: string;
  hintEn: string;
  ahaEffectDe: string;
  ahaEffectEn: string;
  metaDe: string;
  metaEn: string;
}

export interface CatalogEntry {
  catalogId: string;
  category: 'optics' | 'puzzle' | 'safety' | 'atmosphere' | 'obstacle' | 'electrical' | 'furniture' | 'decor';
  kind: 'module' | 'obstacle';
  type?: ModuleType;
  nameDe: string;
  nameEn: string;
  descDe: string;
  descEn: string;
  scenarioDe: string;
  scenarioEn: string;
  w: number;
  d: number;
  h: number;
  z: number;
  angle?: number;
  colorHex: string;
  specs: {
    powerW?: number;
    mtbfHours?: number;
    fireLoadClass?: string;
    resetTimeSec?: number;
    ipRating?: string;
    maintenanceNoteDe?: string;
    maintenanceNoteEn?: string;
  };
  evidenceGrade: EvidenceGrade;
}

export const EXPERIENCE_MODULE_VERSION = '1.0.0';
export const EXPERIENCE_MODULE_IDS = [
  'optical-source', 'planar-mirror', 'optical-receiver', 'manual-switch', 'control-relay',
  'status-indicator', 'puzzle-lock', 'pressure-trigger', 'sound-cue',
  'partition-panel', 'storage-cabinet', 'workbench'
] as const;
export type ExperienceModuleId = typeof EXPERIENCE_MODULE_IDS[number];

export interface ExperienceDesign {
  version: '1.0.0';
  modules: { id: ExperienceModuleId; version: typeof EXPERIENCE_MODULE_VERSION }[];
  maxPowerW: number;
}

export interface WorldRoom {
  clearanceMargin?: number;
  commissioningCircuit?: CommissioningCircuit;
  experienceDesign?: ExperienceDesign;
  id: string;
  title: string;
  w: number;
  d: number;
  h: number;
  theme: ThemeId;
  modules: StudioItem[];
  obstacles: StudioItem[];
  door: DoorConfig;
  emergencyExit: EmergencyExitConfig;
  ray: RaySourceConfig;
  zones: {
    ax: number;
    ay: number;
    bx: number;
    by: number;
    cx: number;
    cy: number;
    r: number;
    count: '2' | '3';
  };
  rule: {
    mode: 'sequence' | 'single' | 'all_in_one';
    order: string;
    req: number;
  };
  puzzleState: PuzzleState;
  idea: PuzzleIdea;
}

export interface VaultEntry {
  commissioningCircuit?: WorldRoom['commissioningCircuit'];
  experienceDesign?: WorldRoom['experienceDesign'];
  clearanceMargin?: number;
  id: string;
  createdAt: string;
  title: string;
  rating: number;
  notes: string;
  idea: PuzzleIdea;
  theme: ThemeId;
  room: RoomDimensions;
  modules: StudioItem[];
  obstacles: StudioItem[];
  door: DoorConfig;
  emergencyExit: EmergencyExitConfig;
  ray: RaySourceConfig;
  zones: WorldRoom['zones'];
  rule: WorldRoom['rule'];
  verificationPassed: boolean;
}

export interface VariantSnapshot {
  label: 'A' | 'B';
  timestamp: string;
  room: RoomDimensions;
  moduleCount: number;
  obstacleCount: number;
  reflectionCount: number;
  rayPathLengthM: number;
  zonesHit: string[];
  issuesCount: number;
  maxEscapePathM: number;
  minEscapeClearanceM: number;
  allStationsReachable: boolean;
  modules: StudioItem[];
}
