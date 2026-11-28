import type { WorldRoom } from '../types';

type Point = { x: number; y: number };
type WalkRoom = Pick<WorldRoom, 'w' | 'd' | 'door' | 'modules' | 'obstacles'>;

// Floor-plan metres. Walking uses a circular footprint and the catalogue envelopes.
const radius = 0.2;

function inwardDistance(room: WalkRoom, point: Point) {
  switch (room.door.wall) {
    case 'north': return point.y;
    case 'south': return room.d - point.y;
    case 'west': return point.x;
    case 'east': return room.w - point.x;
  }
}

export function visitorStep(room: WalkRoom, start: Point, end: Point, open: boolean, eyeHeight: number) {
  const samples = Math.max(1, Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / 0.05));
  const horizontal = room.door.wall === 'north' || room.door.wall === 'south';
  const objects = [...room.obstacles, ...room.modules];
  for (let i = 1; i <= samples; i++) {
    const x = start.x + (end.x - start.x) * i / samples;
    const y = start.y + (end.y - start.y) * i / samples;
    if (x < radius || y < radius || x > room.w - radius || y > room.d - radius) {
      const along = horizontal ? x : y;
      const sideLength = horizontal ? room.w : room.d;
      const inward = inwardDistance(room, { x, y });
      if (!open || inward >= radius || inward < -0.8 || along < radius || along > sideLength - radius ||
          Math.abs(along - room.door.offset) + radius > room.door.width / 2 ||
          eyeHeight + 0.1 > room.door.height) return 'blocked';
    }
    for (const item of objects) {
      if (item.z + item.h <= 0.05 || item.z >= eyeHeight + 0.1) continue;
      const angle = (item.angle ?? 0) * Math.PI / 180;
      const dx = x - item.x, dy = y - item.y;
      const edgeX = Math.max(0, Math.abs(dx * Math.cos(angle) + dy * Math.sin(angle)) - item.w / 2);
      const edgeY = Math.max(0, Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) - item.d / 2);
      if (edgeX * edgeX + edgeY * edgeY < radius * radius) return 'blocked';
    }
  }
  return inwardDistance(room, start) >= 0 && inwardDistance(room, end) < 0 ? 'escaped' : 'walk';
}
