/**
 * Warum existiert diese Datei?
 * Liefert maßgeschneiderte, farbige isometrische SVG-Mini-Illustrationen (Thumbnails)
 * mit Glow-Effekten für alle 11 Escape-Room-Objekte der Fachbibliothek sowie für
 * die 5 atmosphärischen Raum-Farbthemen.
 *
 * Welches Problem löst sie?
 * Ersetzt reine Text-Kacheln in der Seitenleiste und im Schnell-Einfügen-Bereich durch
 * sofort erfassbare, visuell hochwertige 3D-Icon-Vorschaubilder im Dark-Studio-Look.
 */

import type { ThemeId } from '../types';
import { CATALOG_ITEMS } from './catalog';
import { furnitureColors, furnitureParts } from './furniture';

const furnitureThumbnails = new Map<string, string>();

function furnitureThumbnail(id: string) {
  const cached = furnitureThumbnails.get(id);
  if (cached) return cached;
  const entry = CATALOG_ITEMS.find(item => item.catalogId === id && item.category === 'furniture');
  if (!entry) return '';
  const { w, h, d } = entry;
  const scale = 44 / Math.max(w + d, h + (w + d) * 0.36);
  const project = (x: number, y: number, z: number) =>
    `${(28 + (x - z) * scale).toFixed(2)},${(28 + ((x + z) * 0.36 + h / 2 - y) * scale).toFixed(2)}`;
  const order = (p: ReturnType<typeof furnitureParts>[number]) => p.x*w + p.z*d + p.y*h;
  const surfaces = furnitureParts(id.slice('cat-furniture-'.length)).sort((a,b) => order(a)-order(b)).map(p => {
    const x0 = (p.x-p.width/2)*w, x1 = (p.x+p.width/2)*w;
    const y0 = (p.y-p.height/2)*h, y1 = (p.y+p.height/2)*h;
    const z0 = (p.z-p.depth/2)*d, z1 = (p.z+p.depth/2)*d;
    const side = [project(x1,y0,z0),project(x1,y0,z1),project(x1,y1,z1),project(x1,y1,z0)].join(' ');
    const front = [project(x0,y0,z1),project(x1,y0,z1),project(x1,y1,z1),project(x0,y1,z1)].join(' ');
    const top = [project(x0,y1,z0),project(x0,y1,z1),project(x1,y1,z1),project(x1,y1,z0)].join(' ');
    return `<g fill="${furnitureColors[p.surface]}"><polygon points="${side}"/><polygon points="${side}" fill="black" opacity=".25"/><polygon points="${front}"/><polygon points="${top}"/><polygon points="${top}" fill="white" opacity=".19"/></g>`;
  });
  const svg = `<svg viewBox="0 0 56 56" width="44" height="44" aria-hidden="true">${surfaces.join('')}</svg>`;
  furnitureThumbnails.set(id, svg);
  return svg;
}

export function getCatalogSvgThumbnail(catalogId: string): string {
  if (catalogId.startsWith('cat-furniture-')) return furnitureThumbnail(catalogId);
  switch (catalogId) {
    case 'cat-star-chart':
      return '<svg viewBox="0 0 56 56" width="44" height="44" aria-hidden="true"><rect x="4" y="10" width="48" height="36" rx="2" fill="#172b46" stroke="#c3a369" stroke-width="3"/><path d="m10 29 10-9 8 8 13-4 6 7-11 6" fill="none" stroke="#c3a369"/><g fill="#ffdd92"><circle cx="10" cy="29" r="2"/><circle cx="20" cy="20" r="2"/><circle cx="28" cy="28" r="2"/><circle cx="41" cy="24" r="2"/><circle cx="47" cy="31" r="2"/></g></svg>';
    case 'cat-book-stack':
      return '<svg viewBox="0 0 56 56" width="44" height="44" aria-hidden="true"><g fill="#ddc8a2" stroke-width="3"><rect x="7" y="32" width="42" height="9" rx="2" stroke="#966659"/><rect x="10" y="23" width="39" height="8" rx="2" stroke="#448392"/><rect x="6" y="14" width="40" height="8" rx="2" stroke="#688b6c"/></g></svg>';
    case 'cat-mirror-precision':
      // Isometric Precision Mirror on Pedestal + Laser Reflection
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="mirGlass" x1="14" y1="10" x2="40" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#93C5FD" stop-opacity="0.85"/>
              <stop offset="50%" stop-color="#F8FAFC" stop-opacity="0.95"/>
              <stop offset="100%" stop-color="#38BDF8" stop-opacity="0.7"/>
            </linearGradient>
          </defs>
          <!-- Base Pedestal -->
          <ellipse cx="28" cy="46" rx="12" ry="4.5" fill="#1E293B" stroke="#475569" stroke-width="1.2"/>
          <rect x="26" y="34" width="4" height="12" fill="#334155"/>
          <!-- Mirror Back Frame -->
          <polygon points="17,14 37,8 37,34 17,40" fill="#0F172A" stroke="#64748B" stroke-width="1"/>
          <!-- Reflective Front Surface -->
          <polygon points="19,15 39,9 39,35 19,41" fill="url(#mirGlass)" stroke="#E2E8F0" stroke-width="1.3"/>
          <!-- Incoming & Reflected Laser Beam -->
          <line x1="6" y1="30" x2="29" y2="25" stroke="#34D399" stroke-width="2" stroke-linecap="round"/>
          <line x1="29" y1="25" x2="49" y2="37" stroke="#34D399" stroke-width="2" stroke-linecap="round"/>
          <circle cx="29" cy="25" r="2.8" fill="#A7F3D0"/>
          <!-- Normal Vector Tick -->
          <line x1="29" y1="25" x2="36" y2="20" stroke="#60A5FA" stroke-width="1.4" stroke-dasharray="2 2"/>
        </svg>
      `;

    case 'cat-beam-emitter':
      // Collimated Laser Emitter Turret
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <ellipse cx="22" cy="45" rx="11" ry="4" fill="#1E293B" stroke="#475569" stroke-width="1.2"/>
          <rect x="19.5" y="28" width="5" height="17" fill="#334155"/>
          <!-- Emitter Head -->
          <polygon points="12,22 28,18 32,24 16,28" fill="#334155" stroke="#94A3B8" stroke-width="1.1"/>
          <polygon points="16,28 32,24 32,31 16,35" fill="#1E293B" stroke="#64748B" stroke-width="1.1"/>
          <!-- Glowing Aperture & Laser Beam -->
          <circle cx="31" cy="26" r="3.5" fill="#FBBF24"/>
          <line x1="31" y1="26" x2="53" y2="18" stroke="#F59E0B" stroke-width="3.5" stroke-opacity="0.35" stroke-linecap="round"/>
          <line x1="31" y1="26" x2="53" y2="18" stroke="#FEF08A" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      `;

    case 'cat-peppers-ghost':
      // Pepper's Ghost Illusion Showcase with 45° Beam Splitter & Floating Hologram Diamond
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Dark Pedestal Base -->
          <polygon points="14,38 28,32 42,38 28,44" fill="#1E293B" stroke="#475569" stroke-width="1"/>
          <polygon points="14,38 28,44 28,50 14,44" fill="#0F172A" stroke="#334155" stroke-width="1"/>
          <polygon points="42,38 28,44 28,50 42,44" fill="#162032" stroke="#334155" stroke-width="1"/>
          <!-- Transparent Glass Showcase Enclosure -->
          <polygon points="14,14 28,8 42,14 28,20" fill="#1E293B" stroke="#64748B" stroke-width="1.1"/>
          <polygon points="14,14 28,20 28,44 14,38" fill="#38BDF8" fill-opacity="0.1" stroke="#38BDF8" stroke-opacity="0.45" stroke-width="1"/>
          <polygon points="42,14 28,20 28,44 42,38" fill="#38BDF8" fill-opacity="0.06" stroke="#38BDF8" stroke-opacity="0.45" stroke-width="1"/>
          <!-- 45° Diagonal Splitter Pane -->
          <polygon points="17,36 39,16 39,20 17,40" fill="#E0F2FE" fill-opacity="0.22" stroke="#7DD3FC" stroke-width="1" stroke-dasharray="2 2"/>
          <!-- Floating Glowing Hologram Diamond -->
          <polygon points="28,20 33,26 28,32 23,26" fill="#34D399" fill-opacity="0.85" stroke="#A7F3D0" stroke-width="1.3"/>
          <circle cx="28" cy="26" r="7" fill="#10B981" fill-opacity="0.22"/>
        </svg>
      `;

    case 'cat-puzzle-console':
      // Sloped Cryptex Command Console with Glowing Cyan/Green Interface
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Console Base Body -->
          <polygon points="12,34 28,42 28,49 12,41" fill="#161E2E" stroke="#475569" stroke-width="1"/>
          <polygon points="44,34 28,42 28,49 44,41" fill="#1E293B" stroke="#475569" stroke-width="1"/>
          <!-- Sloped Command Deck Top -->
          <polygon points="12,26 28,18 44,26 28,36" fill="#0F172A" stroke="#60A5FA" stroke-width="1.3"/>
          <!-- Glowing Cyan Interface & Dials -->
          <polygon points="17,26 28,20.5 39,26 28,32.5" fill="#06B6D4" fill-opacity="0.22" stroke="#22D3EE" stroke-width="1"/>
          <circle cx="25" cy="26.5" r="2.2" fill="#34D399"/>
          <circle cx="31" cy="26.5" r="2.2" fill="#38BDF8"/>
          <line x1="23" y1="29.5" x2="33" y2="29.5" stroke="#A7F3D0" stroke-width="1.4" stroke-linecap="round"/>
        </svg>
      `;

    case 'cat-pressure-plate':
      // Tactile Beveled Floor Pressure Plate with Glowing Sensor Border & Step Icon
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Outer Bevel Frame -->
          <polygon points="28,16 48,28 28,40 8,28" fill="#1E293B" stroke="#F59E0B" stroke-width="1.4"/>
          <!-- Inner Sensor Pad -->
          <polygon points="28,20 42,28 28,36 14,28" fill="#0F172A" stroke="#34D399" stroke-width="1.2"/>
          <!-- Footprint / Step Symbol -->
          <ellipse cx="25.5" cy="27" rx="2.3" ry="3.8" transform="rotate(-15 25.5 27)" fill="#FCD34D"/>
          <ellipse cx="30.5" cy="29" rx="2.3" ry="3.8" transform="rotate(-15 30.5 29)" fill="#FCD34D"/>
        </svg>
      `;

    case 'cat-uv-monolith':
      // Spectral UV Monolith (395 nm Violet Glow)
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="20,12 28,8 36,12 28,16" fill="#2E1065" stroke="#A855F7" stroke-width="1.1"/>
          <polygon points="20,12 28,16 28,46 20,42" fill="#1E1B4B" stroke="#7E22CE" stroke-width="1.1"/>
          <polygon points="36,12 28,16 28,46 36,42" fill="#0F172A" stroke="#6B21A8" stroke-width="1.1"/>
          <!-- Vertical UV Emitter Tube -->
          <line x1="24" y1="18" x2="24" y2="39" stroke="#E879F9" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="24" cy="28" r="6" fill="#C084FC" fill-opacity="0.25"/>
        </svg>
      `;

    case 'cat-sound-beacon':
      // Psychoacoustic Precedence Speaker Array
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="16" y="14" width="12" height="30" rx="3" fill="#1E293B" stroke="#64748B" stroke-width="1.2"/>
          <circle cx="22" cy="21" r="2.5" fill="#38BDF8"/>
          <circle cx="22" cy="29" r="2.5" fill="#38BDF8"/>
          <circle cx="22" cy="37" r="2.5" fill="#38BDF8"/>
          <!-- Sound Wave Arcs -->
          <path d="M33 22 C37 25, 37 33, 33 36" stroke="#22D3EE" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M38 18 C44 23, 44 35, 38 40" stroke="#22D3EE" stroke-opacity="0.65" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M43 14 C50 21, 50 37, 43 44" stroke="#22D3EE" stroke-opacity="0.35" stroke-width="1.4" stroke-linecap="round"/>
        </svg>
      `;

    case 'cat-fog-hazer':
      // DMX Fine Hazer & Volumetric Mist
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="10,32 24,26 34,31 20,37" fill="#334155" stroke="#94A3B8" stroke-width="1.1"/>
          <polygon points="10,32 20,37 20,45 10,40" fill="#1E293B" stroke="#64748B" stroke-width="1.1"/>
          <polygon points="34,31 20,37 20,45 34,39" fill="#0F172A" stroke="#64748B" stroke-width="1.1"/>
          <!-- Volumetric Haze Plume -->
          <circle cx="37" cy="26" r="6" fill="#38BDF8" fill-opacity="0.28"/>
          <circle cx="43" cy="21" r="8" fill="#7DD3FC" fill-opacity="0.22"/>
          <circle cx="33" cy="19" r="5" fill="#E0F2FE" fill-opacity="0.25"/>
        </svg>
      `;

    case 'cat-emergency-terminal':
      // Green Fail-Safe Emergency Release Pillar
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="20,18 28,14 36,18 28,22" fill="#065F46" stroke="#34D399" stroke-width="1.2"/>
          <polygon points="20,18 28,22 28,46 20,42" fill="#064E3B" stroke="#10B981" stroke-width="1.2"/>
          <polygon points="36,18 28,22 28,46 36,42" fill="#022C22" stroke="#059669" stroke-width="1.2"/>
          <circle cx="24" cy="29" r="3.5" fill="#6EE7B7" stroke="#FFFFFF" stroke-width="1"/>
          <circle cx="28" cy="14" r="4" fill="#10B981" fill-opacity="0.45"/>
        </svg>
      `;

    case 'cat-obstacle-pillar':
      // Architectural Pillar with Plinth Base, Vertical Fluting, and Capital Crown
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Base Plinth -->
          <polygon points="15,42 28,36 41,42 28,48" fill="#334155" stroke="#64748B" stroke-width="1"/>
          <!-- Main Shaft -->
          <polygon points="18,14 28,19 28,44 18,39" fill="#1E293B" stroke="#64748B" stroke-width="1.1"/>
          <polygon points="38,14 28,19 28,44 38,39" fill="#0F172A" stroke="#475569" stroke-width="1.1"/>
          <!-- Fluting Vertical Lines -->
          <line x1="21.5" y1="16" x2="21.5" y2="41" stroke="#475569" stroke-width="0.9"/>
          <line x1="24.8" y1="17.5" x2="24.8" y2="42.5" stroke="#475569" stroke-width="0.9"/>
          <line x1="31.5" y1="17.5" x2="31.5" y2="42.5" stroke="#334155" stroke-width="0.9"/>
          <!-- Capital Crown -->
          <polygon points="15,12 28,6 41,12 28,18" fill="#334155" stroke="#94A3B8" stroke-width="1.2"/>
        </svg>
      `;

    case 'cat-obstacle-wall':
    default:
      // Scenic B1 Partition Wall Baffle
      return `
        <svg viewBox="0 0 56 56" width="44" height="44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="10,20 38,8 46,12 18,24" fill="#334155" stroke="#94A3B8" stroke-width="1.1"/>
          <polygon points="10,20 18,24 18,46 10,42" fill="#1E293B" stroke="#64748B" stroke-width="1.1"/>
          <polygon points="46,12 18,24 18,46 46,34" fill="#151C28" stroke="#475569" stroke-width="1.1"/>
          <!-- Architectural Panel Seam Lines -->
          <line x1="27" y1="20" x2="27" y2="42" stroke="#334155" stroke-width="1"/>
          <line x1="37" y1="16" x2="37" y2="38" stroke="#334155" stroke-width="1"/>
        </svg>
      `;
  }
}

export function getThemeSvgThumbnail(themeId: ThemeId): string {
  const palettes: Record<ThemeId, { bg: string; wall: string; beam: string; glow: string }> = {
    lab: { bg: '#0F242D', wall: '#1B3B48', beam: '#38BDF8', glow: '#34D399' },
    temple: { bg: '#261C10', wall: '#3D2C18', beam: '#FBBF24', glow: '#F59E0B' },
    cyber: { bg: '#1A112B', wall: '#2D1B4E', beam: '#F43F5E', glow: '#22D3EE' },
    bio: { bg: '#0E241B', wall: '#173B2D', beam: '#34D399', glow: '#A3E635' },
    observatory: { bg: '#161829', wall: '#252845', beam: '#C084FC', glow: '#38BDF8' },
  };
  const p = palettes[themeId] || palettes.lab;
  return `
    <svg viewBox="0 0 28 28" width="20" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0;">
      <polygon points="14,3 25,9 25,20 14,25 3,20 3,9" fill="${p.bg}" stroke="${p.wall}" stroke-width="1.5"/>
      <polygon points="14,14 25,9 14,3 3,9" fill="${p.wall}"/>
      <polyline points="6,17 14,12 22,18" stroke="${p.beam}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="14" cy="12" r="2.2" fill="${p.glow}"/>
    </svg>
  `;
}
