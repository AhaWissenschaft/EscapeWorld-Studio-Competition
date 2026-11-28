import type { RoomDimensions } from '../types';

type Viewport = {
  width: number;
  height: number;
  yawDeg: number;
  pitch: number;
  heightScale: number;
  minimap: boolean;
  top: boolean;
};

export function cadProjection(room: RoomDimensions, viewport: Viewport) {
  const yaw = viewport.yawDeg * Math.PI / 180;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const pitch = viewport.minimap ? 0.52 : viewport.pitch;
  const heightScale = viewport.minimap ? 0.85 : viewport.heightScale;
  const padding = viewport.minimap ? 1.8 : 2.3;
  const scale = Math.min(
    viewport.width / (room.w + room.d + padding),
    viewport.height / (room.h * heightScale + (room.w + room.d) * pitch + 0.8)
  );
  const cx = viewport.width / 2;
  const cy = viewport.height * (viewport.minimap ? 0.64 : viewport.top ? 0.54 : 0.62);

  function unprojectDelta(dx: number, dy: number) {
    const horizontal = dx / scale;
    const diagonal = dy / (scale * pitch);
    return { x: horizontal * cos + diagonal * sin, y: -horizontal * sin + diagonal * cos };
  }

  return {
    project(x: number, y: number, z: number) {
      const rx = x - room.w / 2;
      const ry = y - room.d / 2;
      const diagonal = rx * sin + ry * cos;
      return {
        x: cx + (rx * cos - ry * sin) * scale,
        y: cy + (diagonal * pitch - z * heightScale) * scale,
        depth: diagonal + z * 0.25
      };
    },
    scale,
    unprojectDelta,
    unprojectFloor(x: number, y: number) {
      const point = unprojectDelta(x - cx, y - cy);
      return { x: point.x + room.w / 2, y: point.y + room.d / 2 };
    }
  };
}
