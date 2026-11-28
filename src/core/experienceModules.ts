import { z } from 'zod';
import { CATALOG_ITEMS } from '../data/catalog';
import {
  EXPERIENCE_MODULE_IDS, EXPERIENCE_MODULE_VERSION, type ExperienceModuleId,
  type RoomDimensions, type StudioItem, type WorldRoom
} from '../types';
import {
  evaluateCommissioningCircuit, readCommissioningDetectors,
  type CommissioningCircuit, type CommissioningNode
} from './commissioningCircuit';
import { boxesOverlap3D, computeDoorBox, isInsideRoom, itemBounds } from './escapeGeometry';
import { analyzeRoom, PLANNING_CLEARANCE_M, type PlanningAnalysis } from './verifiedPlanning';

export { EXPERIENCE_MODULE_IDS } from '../types';

type Position = { x: number; y: number };
type Part = {
  id: string;
  catalogId: string;
  dimensions: RoomDimensions;
  powerW: number;
  z: number;
  angle: number;
  position?: Position;
};
type SignalRole = 'optical-output' | 'manual-output' | 'relay' | 'actuator' | 'none';

export type ExperienceModule = {
  id: ExperienceModuleId;
  version: typeof EXPERIENCE_MODULE_VERSION;
  category: 'optics' | 'controls' | 'feedback' | 'layout';
  nameDe: string;
  nameEn: string;
  descriptionDe: string;
  descriptionEn: string;
  minRoom: RoomDimensions;
  powerW: number;
  slot: 'optical-bench' | 'perimeter';
  parts: readonly Part[];
  requiresAll: readonly ExperienceModuleId[];
  requiresAny: readonly ExperienceModuleId[];
  evidence: 'synthetic-demo';
  contract: {
    signalRole: SignalRole;
    interface: 'virtual-boolean' | 'none';
    reset: 'release-test-input' | 'recompute' | 'none';
    mounting: 'floor-envelope' | 'equipment-envelope';
    massKg: null;
    loadLimitKg: null;
    manufacturer: null;
    availability: 'demo-data';
  };
};

const catalog = new Map(CATALOG_ITEMS.map(item => [item.catalogId, item]));
const opticalSource = { x: 1, y: 1.5, z: 1 };
const reflection = { x: 3, y: 1.5 };
const receiverA = { x: 3, y: 3, z: 0.975 };
const receiverB = { x: 3, y: 4.4, z: 0.975 };

function part(
  id: string, catalogId: string, powerW = 0,
  options: { dimensions?: RoomDimensions; z?: number; angle?: number; position?: Position } = {}
): Part {
  const preset = catalog.get(catalogId);
  if (!preset) throw new Error(`Missing CAD preset ${catalogId}`);
  return {
    id, catalogId, powerW,
    dimensions: options.dimensions ?? { w: preset.w, d: preset.d, h: preset.h },
    z: options.z ?? 0, angle: options.angle ?? 0, position: options.position
  };
}

function demoModule(
  id: ExperienceModuleId,
  category: ExperienceModule['category'],
  names: [string, string],
  descriptions: [string, string],
  parts: Part[],
  settings: {
    minRoom?: RoomDimensions;
    requiresAll?: ExperienceModuleId[];
    requiresAny?: ExperienceModuleId[];
    signalRole?: SignalRole;
  } = {}
): ExperienceModule {
  const signalRole = settings.signalRole ?? 'none';
  return {
    id, version: EXPERIENCE_MODULE_VERSION, category,
    nameDe: names[0], nameEn: names[1], descriptionDe: descriptions[0], descriptionEn: descriptions[1],
    minRoom: settings.minRoom ?? { w: 3, d: 3, h: Math.max(2.2, ...parts.map(component => component.z + component.dimensions.h)) },
    powerW: parts.reduce((total, component) => total + component.powerW, 0),
    slot: parts.some(component => component.position) ? 'optical-bench' : 'perimeter',
    parts, requiresAll: settings.requiresAll ?? [], requiresAny: settings.requiresAny ?? [],
    evidence: 'synthetic-demo',
    contract: {
      signalRole,
      interface: signalRole === 'none' ? 'none' : 'virtual-boolean',
      reset: signalRole === 'manual-output' ? 'release-test-input' : signalRole === 'none' ? 'none' : 'recompute',
      mounting: parts.some(component => component.z > 0) ? 'equipment-envelope' : 'floor-envelope',
      massKg: null, loadLimitKg: null, manufacturer: null, availability: 'demo-data'
    }
  };
}

export const EXPERIENCE_MODULES: readonly ExperienceModule[] = [
  demoModule('optical-source', 'optics', ['Optische Quelle', 'Optical source'],
    ['Erzeugt einen virtuellen Lichtstrahl.', 'Emits a virtual light ray.'],
    [part('optical-source', 'cat-beam-emitter', 8, { position: opticalSource })],
    { minRoom: { w: 4, d: 3, h: 2.2 }, signalRole: 'optical-output' }),
  demoModule('planar-mirror', 'optics', ['Planspiegel', 'Plane mirror'],
    ['Lenkt den modellierten Strahl um.', 'Redirects the modeled ray.'],
    [part('planar-mirror', 'cat-mirror-precision', 0, { angle: 45, position: reflection, dimensions: { w: 1.15, d: 0.15, h: 2 } })],
    { minRoom: { w: 4.5, d: 3, h: 2.2 }, requiresAll: ['optical-source'], signalRole: 'optical-output' }),
  demoModule('optical-receiver', 'optics', ['Optisches Sensorpaar', 'Optical receiver pair'],
    ['Liefert zwei berechnete Detektorsignale.', 'Provides two computed detector signals.'],
    [part('optical-receiver-a', 'cat-optical-sensor', 1, { z: receiverA.z, position: receiverA }),
      part('optical-receiver-b', 'cat-optical-sensor', 1, { z: receiverB.z, position: receiverB })],
    { minRoom: { w: 5, d: 5, h: 2.2 }, requiresAll: ['optical-source', 'planar-mirror'], signalRole: 'optical-output' }),
  demoModule('manual-switch', 'controls', ['Handschalter', 'Manual switch'],
    ['Schließt einen virtuellen Testkontakt.', 'Closes a virtual test contact.'],
    [part('manual-switch', 'cat-electrical-switch', 0, { z: 0.95 })],
    { signalRole: 'manual-output' }),
  demoModule('pressure-trigger', 'controls', ['Bodentaster', 'Pressure trigger'],
    ['Wird als manueller Testkontakt simuliert.', 'Simulated as a manual test contact.'],
    [part('pressure-trigger', 'cat-pressure-plate', 2, { dimensions: { w: 0.45, d: 0.45, h: 0.03 } })],
    { signalRole: 'manual-output' }),
  demoModule('control-relay', 'controls', ['Steuerrelais', 'Control relay'],
    ['Verknüpft alle gewählten Eingänge als UND.', 'Combines all selected inputs with AND logic.'],
    [part('control-relay', 'cat-electrical-relay', 2, { z: 0.95 })],
    { requiresAny: ['manual-switch', 'pressure-trigger', 'optical-receiver'], signalRole: 'relay' }),
  demoModule('status-indicator', 'feedback', ['Statusanzeige', 'Status indicator'],
    ['Zeigt das virtuelle Relaissignal an.', 'Displays the virtual relay signal.'],
    [part('status-indicator', 'cat-puzzle-console', 3, { z: 1.15, dimensions: { w: 0.18, d: 0.12, h: 0.1 } })],
    { requiresAll: ['control-relay'], signalRole: 'actuator' }),
  demoModule('puzzle-lock', 'feedback', ['Rätselschloss', 'Puzzle lock'],
    ['Simuliert die Freigabe eines Rätselbehälters.', 'Simulates release of a puzzle container.'],
    [part('puzzle-lock', 'cat-puzzle-maglock', 6, { z: 0.75 })],
    { requiresAll: ['control-relay'], signalRole: 'actuator' }),
  demoModule('sound-cue', 'feedback', ['Akustischer Hinweis', 'Sound cue'],
    ['Zeigt den virtuellen Schaltbefehl für einen Ton an.', 'Displays the virtual command for a sound cue.'],
    [part('sound-cue', 'cat-sound-beacon', 4, { z: 1.25, dimensions: { w: 0.24, d: 0.16, h: 0.18 } })],
    { requiresAll: ['control-relay'], signalRole: 'actuator' }),
  demoModule('partition-panel', 'layout', ['Trennwandsegment', 'Partition panel'],
    ['Belegt eine Fläche in der Raum- und Wegprüfung.', 'Occupies space in layout and route checks.'],
    [part('partition-panel', 'cat-partition-panel')],
    { minRoom: { w: 4, d: 3.5, h: 2.4 } }),
  demoModule('storage-cabinet', 'layout', ['Materialschrank', 'Storage cabinet'],
    ['Berücksichtigt Stellfläche und Zugänglichkeit.', 'Adds a storage footprint to layout checks.'],
    [part('storage-cabinet', 'cat-storage-cabinet')]),
  demoModule('workbench', 'layout', ['Werkbank', 'Workbench'],
    ['Reserviert die Stellfläche einer Arbeitsstation.', 'Reserves the footprint of a work station.'],
    [part('workbench', 'cat-workbench')])
];

const modulesById = new Map<string, ExperienceModule>(EXPERIENCE_MODULES.map(module => [module.id, module]));
export const experienceRequirementsSchema = z.strictObject({
  title: z.string().trim().min(1).max(120).regex(/^[^<>"'\x60\u0000-\u001f\u007f]+$/),
  theme: z.enum(['lab', 'temple', 'cyber', 'bio', 'observatory']),
  w: z.number().min(3).max(20),
  d: z.number().min(3).max(20),
  h: z.number().min(2.2).max(8),
  moduleIds: z.array(z.string().min(1).max(64)).min(1).max(EXPERIENCE_MODULE_IDS.length),
  maxPowerW: z.number().min(0).max(5000)
});
export type ExperienceRequirements = z.infer<typeof experienceRequirementsSchema>;

type DiagnosticCode = 'invalid-requirements' | 'unknown-module' | 'duplicate-module' | 'room-too-small'
  | 'power-budget' | 'missing-dependency' | 'placement-failed' | 'geometry-conflict'
  | 'route-conflict' | 'optics-unmet' | 'circuit-unmet';
export type ExperienceDiagnostic = {
  code: DiagnosticCode;
  severity: 'error' | 'warning';
  moduleIds?: string[];
  messageDe: string;
  messageEn: string;
};

export type ExperienceBillItem = {
  id: ExperienceModuleId;
  version: typeof EXPERIENCE_MODULE_VERSION;
  nameDe: string;
  nameEn: string;
  quantity: number;
  powerW: number;
  partIds: string[];
};

type Verification = {
  detectorHits: string[];
  testSwitches: string[];
  releasedVirtualLocks: number;
  energizedNodes: string[];
};
type SolveResult =
  | {
    ok: true; room: WorldRoom; diagnostics: ExperienceDiagnostic[]; analysis: PlanningAnalysis;
    powerW: number; billOfMaterials: ExperienceBillItem[]; verification: Verification;
  }
  | { ok: false; diagnostics: ExperienceDiagnostic[] };

function diagnostic(
  code: DiagnosticCode, messageDe: string, messageEn: string, moduleIds?: string[],
  severity: ExperienceDiagnostic['severity'] = 'error'
): ExperienceDiagnostic {
  return { code, severity, messageDe, messageEn, moduleIds };
}

function readRequirements(input: unknown) {
  const parsed = experienceRequirementsSchema.safeParse(input);
  if (!parsed.success) {
    const paths = [...new Set(parsed.error.issues.map(issue => issue.path[0] ?? 'requirements'))].join(', ');
    return { diagnostics: [diagnostic('invalid-requirements',
      `Vorgaben korrigieren (${paths}). Erlaubt sind 3–20 m Breite und Tiefe, 2,2–8 m Höhe, 0–5000 W und mindestens ein Modul.`,
      `Correct the requirements (${paths}). Use 3–20 m width and depth, 2.2–8 m height, 0–5000 W and at least one module.`)] };
  }
  const diagnostics: ExperienceDiagnostic[] = [];
  const ids = new Set<string>();
  for (const id of parsed.data.moduleIds) {
    if (!modulesById.has(id)) diagnostics.push(diagnostic('unknown-module',
      'Unbekannte Modul-ID. Ein Modul aus dem Demo-Katalog auswählen.',
      'Unknown module ID. Select a module from the demo catalog.', [id]));
    if (ids.has(id)) diagnostics.push(diagnostic('duplicate-module',
      'Ein Modul wurde mehrfach ausgewählt. Doppelte Auswahl entfernen.',
      'A module is listed more than once. Remove the duplicate.', [id]));
    ids.add(id);
  }
  return { requirements: parsed.data, diagnostics };
}

export function validateExperienceRequirements(input: unknown): ExperienceRequirements {
  const { requirements, diagnostics } = readRequirements(input);
  if (!requirements || diagnostics.length) throw new Error(diagnostics[0]?.messageEn ?? 'Invalid requirements');
  return requirements;
}

function checkCompatibility(
  requirements: ExperienceRequirements, modules: ExperienceModule[], selected: Set<string>, powerW: number
) {
  const diagnostics: ExperienceDiagnostic[] = [];
  if (powerW > requirements.maxPowerW) diagnostics.push(diagnostic('power-budget',
    `Die Demo-Last beträgt ${powerW} W. Module abwählen oder die Modellgrenze von ${requirements.maxPowerW} W ändern.`,
    `The demo load is ${powerW} W. Remove modules or revise the ${requirements.maxPowerW} W design limit.`));
  for (const module of modules) {
    const { minRoom } = module;
    if (requirements.w < minRoom.w || requirements.d < minRoom.d || requirements.h < minRoom.h) {
      diagnostics.push(diagnostic('room-too-small',
        `${module.nameDe} braucht mindestens ${minRoom.w} × ${minRoom.d} × ${minRoom.h} m (B × T × H).`,
        `${module.nameEn} needs at least ${minRoom.w} × ${minRoom.d} × ${minRoom.h} m (W × D × H).`, [module.id]));
    }
    const missing = module.requiresAll.filter(id => !selected.has(id));
    const alternatives = module.requiresAny.length && !module.requiresAny.some(id => selected.has(id)) ? module.requiresAny : [];
    for (const [options, atLeastOne] of [[missing, false], [alternatives, true]] as const) {
      if (!options.length) continue;
      const choices = options.map(id => modulesById.get(id)!);
      const namesDe = choices.map(choice => choice.nameDe).join(atLeastOne ? ' oder ' : ', ');
      const namesEn = choices.map(choice => choice.nameEn).join(atLeastOne ? ' or ' : ', ');
      diagnostics.push(diagnostic('missing-dependency',
        `${module.nameDe} braucht ${namesDe}. Fehlende Eingänge ergänzen oder ${module.nameDe} abwählen.`,
        `${module.nameEn} requires ${namesEn}. Add the required inputs or remove ${module.nameEn}.`,
        [module.id, ...options]));
    }
  }
  return diagnostics;
}

function createRoom(requirements: ExperienceRequirements, modules: ExperienceModule[], optics: boolean): WorldRoom {
  const { title, theme, w, d, h } = requirements;
  const door = { offset: w - 1.3, width: 1.1, height: 2.1 };
  return {
    id: 'experience-preview', title, theme, w, d, h,
    modules: [], obstacles: [],
    door: { ...door, wall: 'south', depth: 1.1 },
    emergencyExit: { ...door, id: 'demo-north-opening', name: 'North opening', wall: 'north',
      clearanceDepth: 1.1, illuminatedSign: true, failSafeUnlocked: true },
    ray: { x: opticalSource.x, y: opticalSource.y, z: opticalSource.z, angle: 0, limit: 8,
      check3dZ: true, blockByObstacles: true },
    zones: { ax: optics ? receiverA.x : 0.75, ay: optics ? receiverA.y : 0.75,
      bx: optics ? receiverB.x : 1.5, by: optics ? receiverB.y : 0.75, cx: 0.3, cy: 0.3, r: 0.2, count: '2' },
    rule: { mode: 'sequence', order: 'AB', req: 2 },
    puzzleState: { attempts: 0, active: false },
    idea: {
      titleDe: title, titleEn: title, theme,
      textDe: 'Editierbarer Entwurf aus synthetischen Demo-Modulen.',
      textEn: 'Editable design assembled from synthetic demo modules.',
      hintDe: 'Signalwege und Abhängigkeiten im Prüfbericht prüfen.',
      hintEn: 'Inspect signal paths and dependencies in the verification report.',
      ahaEffectDe: 'CAD-Geometrie und Schaltlogik werden deterministisch berechnet.',
      ahaEffectEn: 'CAD geometry and circuit logic are computed deterministically.',
      metaDe: 'Herstellerneutrales Demo-Modell.',
      metaEn: 'Vendor-neutral demo model.'
    },
    experienceDesign: {
      version: '1.0.0', maxPowerW: requirements.maxPowerW,
      modules: modules.map(({ id, version }) => ({ id, version }))
    }
  };
}

function candidatePositions(room: RoomDimensions, item: StudioItem): Position[] {
  const envelope = itemBounds(item);
  const halfW = envelope.maxX - item.x;
  const halfD = envelope.maxY - item.y;
  const fitMargin = 0.12;
  const minX = halfW + fitMargin;
  const minY = halfD + fitMargin;
  const maxX = room.w - minX;
  const maxY = room.d - minY;
  const grid = 0.25;
  const candidates: Position[] = [];
  for (let x = minX; x <= maxX; x += grid) candidates.push({ x, y: minY }, { x, y: maxY });
  for (let y = minY; y <= maxY; y += grid) candidates.push({ x: minX, y }, { x: maxX, y });
  for (let x = minX + grid; x < maxX; x += grid) {
    for (let y = minY + grid; y < maxY; y += grid) candidates.push({ x, y });
  }
  return candidates;
}

function placeParts(room: WorldRoom, modules: ExperienceModule[]) {
  const reservations = [
    computeDoorBox(room, room.door),
    computeDoorBox(room, { ...room.emergencyExit, depth: room.emergencyExit.clearanceDepth })
  ];
  const placed: ReturnType<typeof itemBounds>[] = [];
  const parts = modules.flatMap(module => module.parts.map(component => ({ module, component })))
    .sort((a, b) => Number(Boolean(b.component.position)) - Number(Boolean(a.component.position))
      || b.component.dimensions.w * b.component.dimensions.d - a.component.dimensions.w * a.component.dimensions.d);
  for (const { module, component } of parts) {
    const preset = catalog.get(component.catalogId)!;
    const item: StudioItem = {
      kind: preset.kind, id: component.id, type: preset.type, catalogId: component.catalogId,
      name: module.parts.length > 1 ? `${module.nameEn} ${component.id.endsWith('-a') ? 'A' : 'B'}` : module.nameEn,
      x: 0, y: 0, z: component.z, ...component.dimensions, angle: component.angle,
      evidenceGrade: 'Schätzung', specs: { powerW: component.powerW }
    };
    const positions = component.position ? [component.position] : candidatePositions(room, item);
    const position = positions.find(candidate => {
      const bounds = itemBounds({ ...item, x: candidate.x, y: candidate.y });
      const clearance = itemBounds({ ...item, x: candidate.x, y: candidate.y }, PLANNING_CLEARANCE_M);
      return isInsideRoom(bounds, room)
        && !reservations.some(reserved => boxesOverlap3D(reserved, bounds))
        && !placed.some(existing => boxesOverlap3D(existing, clearance));
    });
    if (!position) return diagnostic('placement-failed',
      `Kein kollisionsfreier Platz für ${module.nameDe}. Raum vergrößern oder ein Modul abwählen.`,
      `No collision-free position found for ${module.nameEn}. Increase the room size or remove a module.`, [module.id]);
    Object.assign(item, { x: position.x, y: position.y });
    placed.push(itemBounds(item, PLANNING_CLEARANCE_M));
    (item.kind === 'obstacle' ? room.obstacles : room.modules).push(item);
  }
}

function buildCircuit(selected: Set<string>): CommissioningCircuit {
  const nodes: CommissioningNode[] = [];
  const edges: CommissioningCircuit['edges'] = [];
  if (selected.has('optical-receiver')) {
    nodes.push({ id: 'receiver-a', kind: 'signal', label: 'Receiver A', detector: 'A' });
    nodes.push({ id: 'receiver-b', kind: 'signal', label: 'Receiver B', detector: 'B' });
  }
  if (selected.has('manual-switch')) nodes.push({ id: 'manual-switch', kind: 'switch', label: 'Manual switch' });
  if (selected.has('pressure-trigger')) nodes.push({ id: 'pressure-trigger', kind: 'switch', label: 'Pressure trigger test contact' });
  if (selected.has('control-relay')) {
    for (const node of nodes) edges.push({ from: node.id, to: 'control-relay' });
    nodes.push({ id: 'control-relay', kind: 'relay', label: 'Control relay', mode: 'all' });
  }
  for (const [id, kind, label] of [
    ['status-indicator', 'indicator', 'Status indicator'],
    ['puzzle-lock', 'lock', 'Puzzle container lock'],
    ['sound-cue', 'indicator', 'Sound cue command']
  ] as const) {
    if (!selected.has(id)) continue;
    nodes.push({ id, kind, label });
    edges.push({ from: 'control-relay', to: id });
  }
  return { nodes, edges };
}

function verifyRoom(room: WorldRoom, selected: Set<string>, analysis: PlanningAnalysis) {
  const diagnostics: ExperienceDiagnostic[] = [];
  const geometryErrors = analysis.issues.filter(issue => issue.severity === 'error');
  if (geometryErrors.length) diagnostics.push(diagnostic('geometry-conflict',
    'Die Raumprüfung meldet eine Kollision oder blockierte Öffnung. Modulwahl oder Maße ändern.',
    'The room model found a collision or blocked opening. Adjust the module selection or dimensions.'));
  if (analysis.egress.invalidExitIds.length || analysis.egress.blockedExitIds.length
    || analysis.egress.routes.some(route => !route.reachable)) diagnostics.push(diagnostic('route-conflict',
    'Die vereinfachte Wegeprüfung findet eine blockierte Öffnung oder unerreichbare Station. Mehr freie Fläche vorsehen.',
    'The simplified route model found a blocked opening or unreachable station. Provide more free floor area.'));
  else if (analysis.egress.routes.some(route => route.minCorridorWidthM < analysis.egress.corridorWidthTargetM)) {
    diagnostics.push(diagnostic('route-conflict',
      'Die Modellwege enthalten einen Engpass. Abstände und Wege im CAD prüfen.',
      'The modeled routes contain a narrow point. Review walking space and distances in CAD.', undefined, 'warning'));
  }

  const opticalResult = readCommissioningDetectors(analysis);
  if (selected.has('optical-receiver') && !analysis.logic.ready) diagnostics.push(diagnostic('optics-unmet',
    'Der berechnete Strahl trifft A und B nicht in Reihenfolge. Raummaße, Hindernisse oder Spiegelanordnung prüfen.',
    'The computed ray misses the required A → B sequence. Review dimensions, obstacles and mirror placement.', ['optical-receiver']));

  const circuit = room.commissioningCircuit!;
  const testSwitches = circuit.nodes.filter(node => node.kind === 'switch').map(node => node.id);
  const test = evaluateCommissioningCircuit(circuit, opticalResult, new Set(testSwitches));
  const outputs = circuit.nodes.filter(node => node.kind === 'indicator' || node.kind === 'lock');
  if (!test.valid || outputs.some(node => test.outputs.get(node.id) !== true)) diagnostics.push(diagnostic('circuit-unmet',
    'Ein virtueller Ausgang schaltet im Prüffall nicht. Eingänge und Relaisabhängigkeiten prüfen.',
    'A virtual output did not activate in the test case. Check inputs and relay dependencies.'));
  return {
    diagnostics,
    verification: {
      detectorHits: selected.has('optical-receiver') ? [...analysis.logic.hitIds] : [],
      testSwitches,
      releasedVirtualLocks: outputs.filter(node => node.kind === 'lock' && test.outputs.get(node.id)).length,
      energizedNodes: [...test.outputs].filter(([, energized]) => energized).map(([id]) => id)
    }
  };
}

export function solveExperience(input: unknown): SolveResult {
  const { requirements, diagnostics: invalid } = readRequirements(input);
  if (!requirements || invalid.length) return { ok: false, diagnostics: invalid };
  const selected = new Set(requirements.moduleIds);
  const modules = EXPERIENCE_MODULES.filter(module => selected.has(module.id));
  const powerW = modules.reduce((total, module) => total + module.powerW, 0);
  const incompatible = checkCompatibility(requirements, modules, selected, powerW);
  if (incompatible.length) return { ok: false, diagnostics: incompatible };

  const room = createRoom(requirements, modules, selected.has('optical-receiver'));
  const placementIssue = placeParts(room, modules);
  if (placementIssue) return { ok: false, diagnostics: [placementIssue] };
  room.commissioningCircuit = buildCircuit(selected);
  const analysis = analyzeRoom(room);
  const { diagnostics, verification } = verifyRoom(room, selected, analysis);
  if (diagnostics.some(issue => issue.severity === 'error')) return { ok: false, diagnostics };
  const billOfMaterials = modules.map(({ id, version, nameDe, nameEn, parts, powerW }) => ({
    id, version, nameDe, nameEn, powerW, quantity: parts.length, partIds: parts.map(component => component.id)
  }));
  return { ok: true, room, diagnostics, analysis, powerW, billOfMaterials, verification };
}
