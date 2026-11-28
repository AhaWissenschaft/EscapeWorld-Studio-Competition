export type FurnitureSurface = 'wood' | 'cloth' | 'brass' | 'linen';
export const furnitureColors = { wood: '#9c6d46', cloth: '#476e70', brass: '#b9975a', linen: '#ddd8c7' };

export interface FurniturePart {
  name: string; width: number; height: number; depth: number;
  x: number; y: number; z: number; surface: FurnitureSurface;
}

// Component dimensions and centres are fractions of the item's editable envelope.
export function furnitureParts(style: string) {
  const parts: FurniturePart[] = [];
  function part(name: string, width: number, height: number, depth: number,
    x: number, y: number, z: number, surface: FurnitureSurface = 'wood') {
    parts.push({ name, width, height, depth, x, y, z, surface });
  }
  if (['table', 'chair', 'armchair', 'sofa'].includes(style)) {
    const table = style === 'table', seat = table ? 0.92 : 0.46;
    for (const x of [-0.42, 0.42]) for (const z of [-0.40, 0.40])
      part('leg', 0.08, seat, 0.09, x, seat/2, z);
    part(table ? 'tabletop' : 'seat', 1, 0.08, 1, 0, seat+0.04, 0, table || style === 'chair' ? 'wood' : 'cloth');
    if (!table) part('backrest', 1, 0.46, 0.13, 0, 0.77, -0.435, style === 'chair' ? 'wood' : 'cloth');
    if (style === 'sofa' || style === 'armchair') for (const x of [-0.45, 0.45])
      part('armrest', 0.1, 0.23, 0.82, x, 0.655, 0.055, 'cloth');
  } else if (style === 'bookcase') {
    for (const x of [-0.48, 0.48]) part('upright', 0.04, 1, 1, x, 0.5, 0);
    for (const y of [0.025, 0.26, 0.5, 0.74, 0.975]) part('shelf', 0.92, 0.05, 1, 0, y, 0);
    part('back', 0.92, 0.9, 0.04, 0, 0.5, -0.48);
  } else if (style === 'bed') {
    part('bed-frame', 1, 0.34, 1, 0, 0.17, 0);
    part('mattress', 0.96, 0.23, 0.95, 0, 0.455, 0.025, 'cloth');
    part('headboard', 1, 0.66, 0.05, 0, 0.67, -0.475);
    part('pillow', 0.65, 0.09, 0.17, 0, 0.615, -0.31, 'linen');
  } else {
    part('case', 1, 1, 0.88, 0, 0.5, -0.06);
    const fronts = style === 'wardrobe' ? 2 : style === 'dresser' ? 3 : 1;
    for (let i=0; i<fronts; i++) {
      const vertical = style === 'wardrobe';
      const x = vertical ? (i+0.5)/fronts-0.5 : 0;
      const y = vertical ? 0.5 : (i+0.5)/fronts;
      part('front', vertical ? 0.48 : 0.96, vertical ? 0.96 : 0.94/fronts, 0.08, x, y, 0.42);
      part('pull', 0.1, 0.03, 0.04, x, y, 0.48, 'brass');
    }
  }
  return parts;
}
