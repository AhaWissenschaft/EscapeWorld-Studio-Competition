import { z } from 'zod';
import type { LanguageModelCreateCoreOptions, LanguageModelCreateOptions } from 'firebase/ai';
import { CATALOG_ITEMS } from '../data/catalog';
import type { Language, StudioItem, WorldRoom } from '../types';
import type { Correction } from './verifiedPlanning';
import { parseWorldFile } from './worldFile';

const xy = z.number().min(0).max(20);
const angle = z.number().min(-180).max(180);
const point = { x: xy, y: xy };
const draftSchema = z.strictObject({
  widthM: z.number().min(3).max(20),
  depthM: z.number().min(3).max(20),
  heightM: z.number().min(2.2).max(8),
  source: z.strictObject({ ...point, z: z.number().min(0).max(8), angle }),
  sensorA: z.strictObject(point),
  sensorB: z.strictObject(point),
  objects: z.array(z.strictObject({ catalogId: z.string().max(64), ...point, angle })).min(1).max(12)
});
const correctionResponse = z.strictObject({
  ...point, angle, explanation: z.string().trim().min(1).max(800)
});

export function parsePlanningModelJson(text: string) {
  if (text.length > 20_000) throw new Error('Model output exceeds the planning limit.');
  const clean = text.trim();
  const fenced = clean.match(/^\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60$/i);
  return JSON.parse(fenced?.[1] ?? clean) as unknown;
}

export function acceptLocalBrief(text: string, allowCloud: boolean) {
  if (allowCloud) throw new Error('Free-text briefs require the local privacy mode.');
  const brief = text.trim();
  if (brief.length < 10 || brief.length > 2000) throw new Error('Enter a brief of 10–2,000 characters.');
  return brief;
}

export function buildDraftRequest(brief: string) {
  return [
    'Plan a physical room layout. Use only virtual optical sources. Return JSON only.',
    'All distances are meters and angles are degrees measured from +X toward +Y.',
    'Answer with exactly {widthM,depthM,heightM,source:{x,y,z,angle},sensorA:{x,y},sensorB:{x,y},objects:[{catalogId,x,y,angle}]}',
    'Use a room between 3 and 20 m per side and a height between 2.2 and 8 m. Place items and sensors inside it.',
    'Aim for a ray from source to mirror(s) to sensors A then B. Doors are placed independently by the application. Leave the central north and south approach clear.',
    'Use at most 12 objects. Allowed catalog IDs: ' + CATALOG_ITEMS.map(item => item.catalogId).join(', '),
    'User brief: ' + acceptLocalBrief(brief, false)
  ].join('\n');
}

export function parseDraftProposal(text: string, id: string, lang: Language): WorldRoom {
  const model = draftSchema.parse(parsePlanningModelJson(text));
  const { widthM: w, depthM: d, heightM: h, source, sensorA, sensorB } = model;
  if (source.x <= 0 || source.x >= w || source.y <= 0 || source.y >= d || source.z > h) throw new Error('Source must be inside the room.');
  const sensorRadius = 0.2;
  if ([sensorA, sensorB].some(p => p.x < sensorRadius || p.x > w - sensorRadius || p.y < sensorRadius || p.y > d - sensorRadius)) {
    throw new Error('Sensor zones must fit inside the room.');
  }
  if (Math.hypot(sensorA.x - sensorB.x, sensorA.y - sensorB.y) < 2 * sensorRadius) throw new Error('Sensor zones overlap.');
  const items: StudioItem[] = model.objects.map((item, index) => {
    const catalog = CATALOG_ITEMS.find(entry => entry.catalogId === item.catalogId);
    if (!catalog || item.x > w || item.y > d) throw new Error('Unknown catalog item or position outside the room.');
    return {
      id: 'draft-' + (index + 1), catalogId: catalog.catalogId, kind: catalog.kind, type: catalog.type,
      name: (lang === 'de' ? catalog.nameDe : catalog.nameEn).replace(/[<>"'\x60]/g, ''),
      x: item.x, y: item.y, z: catalog.z, w: catalog.w, d: catalog.d, h: catalog.h,
      angle: item.angle, evidenceGrade: 'Schätzung'
    };
  });
  const room: WorldRoom = {
    id, title: lang === 'de' ? 'KI-Planungsentwurf' : 'AI planning draft', theme: 'lab', w, d, h,
    modules: items.filter(item => item.kind === 'module'),
    obstacles: items.filter(item => item.kind === 'obstacle'),
    door: { wall: 'south', offset: w / 2, width: 1.1, height: 2.1, depth: 1.1 },
    emergencyExit: { id: 'draft-north', name: 'North exit', wall: 'north', offset: w / 2, width: 1.1,
      height: 2.1, clearanceDepth: 1.1, illuminatedSign: false, failSafeUnlocked: false },
    ray: { ...source, limit: 8, check3dZ: true, blockByObstacles: true },
    zones: { ax: sensorA.x, ay: sensorA.y, bx: sensorB.x, by: sensorB.y,
      cx: w / 2, cy: d / 2, r: sensorRadius, count: '2' },
    rule: { mode: 'sequence', order: 'AB', req: 2 },
    puzzleState: { attempts: 0, active: false },
    idea: {
      theme: 'lab', titleDe: 'Technischer Entwurf', titleEn: 'Technical draft',
      textDe: 'Entwurfsmaße und angenommene Ausgangsdaten vor Ort prüfen.',
      textEn: 'Review draft dimensions and assumed exit configuration on site.',
      hintDe: 'Sensorfolge A, B testen.', hintEn: 'Test sensor sequence A, B.',
      ahaEffectDe: '', ahaEffectEn: '', metaDe: 'KI-Entwurf', metaEn: 'AI draft'
    }
  };
  return parseWorldFile(JSON.stringify({ schemaVersion: '2.5.0', worldRooms: [room] }))[0];
}

type Point = { x: number; y: number };
export type CorrectionFacts = {
  roomWidthM: number;
  roomDepthM: number;
  source: Point & { z: number; angle: number };
  sensors: readonly (Point & { radius: number; hit: boolean })[];
  reflections: number;
  ready: boolean;
  requiredOrder?: string;
  exitsClear?: boolean;
  reachableStations?: number;
  minimumClearanceM?: number;
  selected: Point & { angle: number; kind: 'mirror' | 'obstacle' };
};

export function buildCorrectionRequest(facts: CorrectionFacts, language: Language) {
  // Reconstruct the payload field by field. Never spread project objects into prompts.
  const number = (value: number) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Invalid numeric finding.');
    return Math.round(value * 1000) / 1000;
  };
  const { source, selected } = facts;
  const payload = {
    roomWidthM: number(facts.roomWidthM), roomDepthM: number(facts.roomDepthM),
    source: { x: number(source.x), y: number(source.y), z: number(source.z), angle: number(source.angle) },
    sensors: facts.sensors.slice(0, 3).map(sensor => ({
      x: number(sensor.x), y: number(sensor.y), radius: number(sensor.radius), hit: sensor.hit === true
    })),
    reflections: number(facts.reflections), ready: facts.ready === true,
    requiredOrder: typeof facts.requiredOrder === 'string' && /^[ABC]{2,32}$/.test(facts.requiredOrder) ? facts.requiredOrder : undefined,
    exitsClear: facts.exitsClear === true,
    reachableStations: number(facts.reachableStations ?? 0),
    minimumClearanceM: number(facts.minimumClearanceM ?? 0),
    selected: {
      x: number(selected.x), y: number(selected.y), angle: number(selected.angle),
      kind: selected.kind === 'mirror' ? 'mirror' : 'obstacle'
    }
  };
  return [
    'Propose one change to the selected virtual mirror or cabinet. Use a geometrically reasoned adjustment.',
    'Give exactly a JSON object with numeric x, y, angle and string explanation.',
    'Never claim safety clearance or regulatory approval.',
    `Use ${language === 'de' ? 'German' : 'English'} for the explanation, 800 characters maximum.`,
    'Planning facts: ' + JSON.stringify(payload)
  ].join('\n');
}

export function parseCorrectionResponse(text: string, targetId: string): { correction: Correction; explanation: string } {
  const { x, y, angle, explanation } = correctionResponse.parse(parsePlanningModelJson(text));
  return { correction: { id: targetId, x, y, angle }, explanation };
}

export function verifyInferenceSource(source: unknown, allowCloud: boolean): 'on_device' | 'in_cloud' {
  if (source === 'on_device' || (source === 'in_cloud' && allowCloud)) return source;
  throw new Error('The reported inference source does not match the selected privacy mode.');
}

export type DeviceModel = {
  availability: (options?: LanguageModelCreateCoreOptions) => Promise<string>;
  create: (options?: LanguageModelCreateOptions) => Promise<{
    prompt: (input: string, options?: { responseConstraint?: object; signal?: AbortSignal }) => Promise<string>;
    destroy: () => void;
  }>;
};

export function deviceModel() {
  return (globalThis as typeof globalThis & { LanguageModel?: DeviceModel }).LanguageModel;
}

export async function requestPrivateDraft(brief: string, id: string, lang: Language) {
  const prompt = buildDraftRequest(brief);
  const model = deviceModel();
  if (!model) throw new Error('The Chrome Prompt API is unavailable.');
  const started = performance.now();
  const session = await model.create();
  try {
    const inferenceStarted = performance.now();
    const text = await session.prompt(prompt);
    const inferenceMs = Math.round(performance.now() - inferenceStarted);
    return { room: parseDraftProposal(text, id, lang), source: 'on_device' as const, inferenceMs, elapsedMs: Math.round(performance.now() - started) };
  } finally {
    session.destroy();
  }
}
