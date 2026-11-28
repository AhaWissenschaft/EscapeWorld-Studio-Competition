import type { MaterialRow } from './billOfMaterials';

export function summarizeMaterialPower(rows: readonly MaterialRow[]) {
  let knownPowerW = 0;
  let knownQuantity = 0;
  let unknownQuantity = 0;
  for (const row of rows) {
    if (row.kind === 'opening') continue;
    if (row.unitPowerW === null || !Number.isFinite(row.unitPowerW) || row.unitPowerW < 0) {
      unknownQuantity += row.quantity;
    } else {
      knownQuantity += row.quantity;
      knownPowerW += row.unitPowerW * row.quantity;
    }
  }
  return { knownPowerW, knownQuantity, unknownQuantity };
}
