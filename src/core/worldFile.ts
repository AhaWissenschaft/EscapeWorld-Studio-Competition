import { z } from 'zod';
import { EXPERIENCE_MODULE_IDS, EXPERIENCE_MODULE_VERSION, type WorldRoom } from '../types';
import { commissioningCircuitSchema } from './commissioningCircuit';

export const MAX_WORLD_FILE_BYTES = 2_000_000;
// The original MVP editor permits rooms from 2 to 30 m, and heights from 2 to 10 m.
export const MIN_ROOM_SIDE = 2;
export const MAX_ROOM_SIDE = 30;
export const MIN_ROOM_HEIGHT = 2;
export const MAX_ROOM_HEIGHT = 10;

const title = z.string().min(1).max(300).regex(/^[^<>"'\x60]+$/);
const prose = z.string().max(4000).regex(/^[^<>]*$/);
const id = z.string().min(1).max(128).regex(/^[\w-]+$/);
const measure = z.number().min(0.01).max(30);
const coordinate = z.number().min(-30).max(30);
const angle = z.number().min(-360).max(360);
const side = z.enum(['north', 'south', 'east', 'west']);
const theme = z.enum(['lab', 'temple', 'cyber', 'bio', 'observatory']);
const item = z.object({
  kind: z.enum(['module', 'obstacle']),
  id, name: title,
  type: z.enum(['mirror', 'puzzle', 'beam', 'projector', 'emergency_exit', 'smoke_sensor', 'pressure_plate', 'uv_lamp', 'mag_lock', 'tesla_coil', 'fog_jet', 'sound_beacon', 'relay', 'switch', 'photo_sensor']).optional(),
  catalogId: id.optional(),
  x: coordinate, y: coordinate, z: coordinate,
  w: measure, d: measure, h: measure, angle: angle.optional(),
  evidenceGrade: z.enum(['belegt', 'abgeleitet', 'Schätzung', 'nicht belegt']).optional(),
  specs: z.object({
    powerW: z.number().nonnegative().optional(),
    mtbfHours: z.number().nonnegative().optional(),
    fireLoadClass: title.optional(),
    resetTimeSec: z.number().nonnegative().optional(),
    ipRating: title.optional()
  }).optional()
});
const opening = z.object({ wall: side, offset: coordinate, width: measure, height: measure });
const experienceDesign = z.strictObject({
  version: z.literal('1.0.0'),
  modules: z.array(z.strictObject({
    id: z.enum(EXPERIENCE_MODULE_IDS),
    version: z.literal(EXPERIENCE_MODULE_VERSION)
  })).min(1).max(EXPERIENCE_MODULE_IDS.length),
  maxPowerW: z.number().min(0).max(5000)
}).refine(value => new Set(value.modules.map(module => module.id)).size === value.modules.length, {
  message: 'duplicate experience module ID'
});
const room = z.object({
  id, title, theme,
  clearanceMargin: z.number().min(0).max(30).optional(),
  commissioningCircuit: commissioningCircuitSchema.optional(),
  experienceDesign: experienceDesign.optional(),
  w: z.number().min(MIN_ROOM_SIDE).max(MAX_ROOM_SIDE),
  d: z.number().min(MIN_ROOM_SIDE).max(MAX_ROOM_SIDE),
  h: z.number().min(MIN_ROOM_HEIGHT).max(MAX_ROOM_HEIGHT),
  modules: z.array(item.refine(value => value.kind === 'module')).max(100),
  obstacles: z.array(item.refine(value => value.kind === 'obstacle')).max(100),
  door: opening.extend({ depth: measure, isEmergencyExit: z.boolean().optional(), panicHardware: z.boolean().optional() }),
  emergencyExit: opening.extend({ id, name: title, clearanceDepth: measure, illuminatedSign: z.boolean(), failSafeUnlocked: z.boolean() }),
  ray: z.object({ x: coordinate, y: coordinate, z: coordinate, angle, limit: z.number().int().min(0).max(100), check3dZ: z.boolean(), blockByObstacles: z.boolean() }),
  zones: z.object({ ax: coordinate, ay: coordinate, bx: coordinate, by: coordinate, cx: coordinate, cy: coordinate, r: measure, count: z.enum(['2', '3']) }),
  rule: z.object({ mode: z.enum(['sequence', 'single', 'all_in_one']), order: z.string().max(32).regex(/^[A-C\s,→>-]*$/), req: z.number().int().min(1).max(100) }),
  puzzleState: z.object({ step: z.number().int().nonnegative().optional(), consecutiveHits: z.number().int().nonnegative().optional(), attempts: z.number().int().nonnegative(), active: z.boolean() }),
  idea: z.object({ titleDe: prose, titleEn: prose, theme, textDe: prose, textEn: prose, hintDe: prose, hintEn: prose, ahaEffectDe: prose, ahaEffectEn: prose, metaDe: prose, metaEn: prose }),
}).refine(value => {
  const ids = [...value.modules, ...value.obstacles].map(part => part.id);
  return new Set(ids).size === ids.length;
}, { message: 'duplicate object ID' });

const worldFile = z.object({
  schemaVersion: z.literal('2.5.0'),
  worldRooms: z.array(room).min(1).max(20)
}).refine(value => new Set(value.worldRooms.map(entry => entry.id)).size === value.worldRooms.length, {
  message: 'duplicate room ID'
});

const legacyFile = z.object({
  schema: z.literal('escape-world-studio-1.6'),
  room: z.object({ w: measure, d: measure, h: measure }),
  modules: z.array(item).max(100),
  obstacles: z.array(item).max(100),
  raySource: room.shape.ray,
  clearanceMargin: z.number().min(0).max(30).optional(),
  detectorZones: z.array(z.object({
    id: z.enum(['A', 'B', 'C']), x: coordinate, y: coordinate, radius: measure
  })).min(2).max(3),
  door: room.shape.door,
  puzzleRule: z.object({
    mode: room.shape.rule.shape.mode,
    order: z.array(z.enum(['A', 'B', 'C'])).max(3),
    requiredConsecutiveHits: room.shape.rule.shape.req,
    state: room.shape.puzzleState
  })
});

function migrateLegacy(value: unknown) {
  const legacy = legacyFile.parse(value);
  const [a, b, c] = legacy.detectorZones;
  if (a.id !== 'A' || b.id !== 'B' || (c && c.id !== 'C') ||
      legacy.detectorZones.some(zone => zone.radius !== a.radius)) {
    throw new Error('Unsupported MVP detector configuration.');
  }
  return {
    schemaVersion: '2.5.0',
    worldRooms: [{
      ...legacy.room, id: 'mvp-1-6', title: 'MVP 1.6', theme: 'lab',
      modules: legacy.modules, obstacles: legacy.obstacles,
      door: legacy.door,
      emergencyExit: {
        ...legacy.door, id: 'mvp-door', name: 'MVP door',
        clearanceDepth: legacy.door.depth, illuminatedSign: false, failSafeUnlocked: false
      },
      ray: legacy.raySource, clearanceMargin: legacy.clearanceMargin,
      zones: { ax: a.x, ay: a.y, bx: b.x, by: b.y, cx: c?.x ?? 0, cy: c?.y ?? 0,
        r: a.radius, count: c ? '3' : '2' },
      rule: { mode: legacy.puzzleRule.mode, order: legacy.puzzleRule.order.join(''),
        req: legacy.puzzleRule.requiredConsecutiveHits },
      puzzleState: legacy.puzzleRule.state,
      idea: { titleDe: '', titleEn: '', theme: 'lab', textDe: '', textEn: '',
        hintDe: '', hintEn: '', ahaEffectDe: '', ahaEffectEn: '', metaDe: '', metaEn: '' }
    }]
  };
}

export function parseWorldFile(text: string): WorldRoom[] {
  if (text.length > MAX_WORLD_FILE_BYTES) throw new Error('Project file is too large.');
  const data = JSON.parse(text);
  return worldFile.parse(data?.schema === 'escape-world-studio-1.6' ? migrateLegacy(data) : data).worldRooms;
}
