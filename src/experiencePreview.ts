import { cadProjection } from './core/cadProjection';
import { EscapeGeometry } from './core/escapeGeometry';
import type { PlanningAnalysis } from './core/verifiedPlanning';
import type { WorldRoom } from './types';

export function drawExperiencePreview(canvas: HTMLCanvasElement, room: WorldRoom, spatial: boolean, analysis: PlanningAnalysis) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  const ratio = Math.min((width - 40) / room.w, (height - 40) / room.d);
  const simple = (x: number, y: number) => ({ x: (width - room.w * ratio) / 2 + x * ratio, y: (height - room.d * ratio) / 2 + y * ratio });
  const { project } = cadProjection(room, { width, height, yawDeg: 36, pitch: 0.56, heightScale: 0.85, minimap: false, top: false });
  const point = spatial ? project : simple;
  const quad = (x: number, y: number, w: number, d: number, z: number) => [
    point(x, y, z), point(x + w, y, z), point(x + w, y + d, z), point(x, y + d, z)
  ];
  function polygon(points: Array<{ x: number; y: number }>, color: string) {
    ctx!.beginPath();
    points.forEach(({ x, y }, i) => i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y));
    ctx!.closePath();
    ctx!.fillStyle = color;
    ctx!.fill();
    ctx!.strokeStyle = '#526d81';
    ctx!.stroke();
  }
  ctx.fillStyle = '#0a131d';
  ctx.fillRect(0, 0, width, height);
  polygon(quad(0, 0, room.w, room.d, 0), '#142839');
  for (const item of [...room.modules, ...room.obstacles]) {
    const bounds = EscapeGeometry.itemBounds(item);
    const args = [bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY] as const;
    const top = quad(...args, bounds.maxZ);
    if (spatial) {
      const bottom = quad(...args, bounds.minZ);
      polygon([bottom[1], bottom[2], top[2], top[1]], '#25475a');
      polygon([bottom[2], bottom[3], top[3], top[2]], '#1d394b');
    }
    polygon(top, item.type === 'mirror' ? '#63aaa8' : '#35627a');
  }

  ctx.beginPath();
  analysis.trace.path.forEach(({ x, y }, index) => {
    const projected = point(x, y, room.ray.z);
    if (index === 0) ctx.moveTo(projected.x, projected.y);
    else ctx.lineTo(projected.x, projected.y);
  });
  ctx.strokeStyle = '#ffd985';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.font = '12px system-ui';
  const sensors = [['A', room.zones.ax, room.zones.ay], ['B', room.zones.bx, room.zones.by], ['C', room.zones.cx, room.zones.cy]] as const;
  for (const [id, x, y] of sensors.slice(0, Number(room.zones.count))) {
    const sensor = point(x, y, 0);
    const hit = analysis.logic.hitIds.includes(id);
    ctx.beginPath();
    ctx.arc(sensor.x, sensor.y, 7, 0, 2 * Math.PI);
    ctx.fillStyle = hit ? '#86f0c9' : '#f6ad76';
    ctx.fill();
    ctx.fillText(id, sensor.x + 10, sensor.y + 4);
  }
}
