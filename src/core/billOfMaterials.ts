import type { Language, WorldRoom } from '../types';

export type MaterialRow = {
  room: string;
  kind: 'module' | 'obstacle' | 'opening';
  reference: string;
  label: string;
  widthM: number;
  depthM: number;
  heightM: number;
  quantity: number;
  unitPowerW: number | null;
};

export function buildBillOfMaterials(rooms: WorldRoom[], language: Language = 'en') {
  const rows = new Map<string, MaterialRow>();
  for (const room of rooms) {
    for (const item of [...room.modules, ...room.obstacles]) {
      const reference = item.catalogId ?? item.type ?? item.kind;
      const unitPowerW = item.specs?.powerW ?? null;
      const key = JSON.stringify([room.id, item.kind, reference, item.catalogId ? null : item.name, item.w, item.d, item.h, unitPowerW]);
      const current = rows.get(key);
      if (current) current.quantity++;
      else rows.set(key, {
        room: room.title, kind: item.kind, reference, label: item.name,
        widthM: item.w, depthM: item.d, heightM: item.h, unitPowerW, quantity: 1
      });
    }
    rows.set(JSON.stringify([room.id, 'opening', 'main']), {
      room: room.title, kind: 'opening', reference: 'main-opening',
      label: language === 'de' ? 'Hauptöffnung' : 'Main opening',
      widthM: room.door.width, depthM: room.door.depth, heightM: room.door.height, unitPowerW: null, quantity: 1
    });
    rows.set(JSON.stringify([room.id, 'opening', 'exit']), {
      room: room.title, kind: 'opening', reference: 'emergency-opening',
      label: room.emergencyExit.name,
      widthM: room.emergencyExit.width, depthM: room.emergencyExit.clearanceDepth,
      heightM: room.emergencyExit.height, unitPowerW: null, quantity: 1
    });
  }
  return Array.from(rows.values());
}

export function billOfMaterialsCsv(rows: MaterialRow[]) {
  const safeCell = (value: string | number | null) => {
    if (value === null) return '';
    if (typeof value === 'number') return String(value);
    const text = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const header = 'room,kind,reference,label,width_m,depth_or_opening_clearance_m,height_m,quantity,unit_power_w';
  const lines = rows.map(row => [row.room, row.kind, row.reference, row.label, row.widthM,
    row.depthM, row.heightM, row.quantity, row.unitPowerW].map(safeCell).join(','));
  return [header, ...lines].join('\r\n') + '\r\n';
}
