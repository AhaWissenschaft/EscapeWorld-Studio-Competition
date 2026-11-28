/**
 * Warum existiert diese Datei?
 * Zentrale Fachbibliothek für vorgefertigte Escape-Room-Gegenstände, optische Module, Rätselstationen,
 * Sicherheits-/Brandschutzeinrichtungen sowie prozedurale Rätsel-Stories und Atmosphären-Themen.
 *
 * Welches Problem löst sie?
 * Liefert detaillierte Beschreibungen (DE/EN), technische Spezifikationen (Leistung, MTBF, Brandlast,
 * Reset-Zeit, Wartungshinweise), Einsatzszenarien und wissenschaftliche Evidenzgrade gemäß den
 * 18 Fachgrundlagen-Dokumenten.
 */

import type { CatalogEntry, PuzzleIdea, ThemeId } from '../types';

export const THEMES: Record<
  ThemeId,
  {
    nameDe: string;
    nameEn: string;
    floor: string;
    wall: string;
    beam: string;
    glow: string;
    ambient: string;
  }
> = {
  lab: {
    nameDe: '🔬 Quanten-Labor (Cyan)',
    nameEn: '🔬 Quantum Lab (Cyan)',
    floor: '#17313c',
    wall: '#1c3845',
    beam: '#ffd16b',
    glow: '#62e6db',
    ambient: '#0d1821',
  },
  temple: {
    nameDe: '🏛️ Antiker Sonnentempel (Gold)',
    nameEn: '🏛️ Ancient Sun Temple (Amber/Gold)',
    floor: '#2b2114',
    wall: '#3b2c1a',
    beam: '#ffae33',
    glow: '#ffd16b',
    ambient: '#171109',
  },
  cyber: {
    nameDe: '⚡ Cyberpunk-Tresor (Magenta/Neon)',
    nameEn: '⚡ Cyberpunk Vault (Magenta/Neon)',
    floor: '#19132b',
    wall: '#281c42',
    beam: '#ff38b8',
    glow: '#00f0ff',
    ambient: '#0c0817',
  },
  bio: {
    nameDe: '🧪 Bio-Reaktor (Smaragdgrün)',
    nameEn: '🧪 Bio-Reactor (Emerald)',
    floor: '#112920',
    wall: '#193b2d',
    beam: '#7be0a1',
    glow: '#a8ff60',
    ambient: '#07140f',
  },
  observatory: {
    nameDe: '🔭 Spuk-Observatorium (Violett/Silber)',
    nameEn: '🔭 Haunted Observatory (Violet/Silver)',
    floor: '#1a1b2e',
    wall: '#252742',
    beam: '#c792ea',
    glow: '#89ddff',
    ambient: '#0b0c16',
  },
};

function parametricPreset(
  catalogId: string, category: 'obstacle' | 'electrical', nameDe: string, nameEn: string,
  dimensions: [number, number, number], type?: CatalogEntry['type']
): CatalogEntry {
  const [w, d, h] = dimensions;
  return {
    catalogId, category, kind: category === 'obstacle' ? 'obstacle' : 'module', type,
    nameDe, nameEn, w, d, h, z: 0, angle: 0,
    descDe: 'Parametrischer Platzhalter für die räumliche Planung.',
    descEn: 'Parametric envelope for spatial planning.',
    scenarioDe: 'Maße im CAD-Inspektor an das ausgewählte Bauteil anpassen.',
    scenarioEn: 'Set dimensions in the CAD inspector to match the selected component.',
    colorHex: category === 'electrical' ? '#5ac7b3' : '#9aacc1',
    specs: {}, evidenceGrade: 'Schätzung'
  };
}

export const CATALOG_ITEMS: CatalogEntry[] = [
  {
    catalogId: 'cat-mirror-precision',
    category: 'optics',
    kind: 'module',
    type: 'mirror',
    nameDe: 'Präzisions-Planspiegel (5°-Magnetrastung)',
    nameEn: 'Precision Plane Mirror (5° Magnetic Detent)',
    descDe:
      'Oberflächenspiegel (First-Surface) auf drehbarem Aluminium-Standfuß mit rastender Magnetkupplung gegen Dejustage im Spielbetrieb.',
    descEn:
      'First-surface optical mirror on a rotatable aluminum pedestal with magnetic 5° detent indexing to prevent drift during gameplay.',
    scenarioDe:
      'Umlenkung von Leitstrahlen um tragende Säulen oder in mehrstufigen Z-Periskop- und 3-Spiegel-Kaskaden.',
    scenarioEn:
      'Redirecting guide beams around structural pillars or inside multi-stage Z-periscope and 3-mirror cascades.',
    w: 1.6,
    d: 0.15,
    h: 2.0,
    z: 0,
    angle: 45,
    colorHex: '#65d8d0',
    specs: {
      powerW: 0,
      mtbfHours: 25000,
      fireLoadClass: 'A1 (Nichtbrennbar / Glas-Alu)',
      resetTimeSec: 5,
      ipRating: 'IP54',
      maintenanceNoteDe: 'Wöchentlich mit Mikrofasertuch reinigen; Sicherheitsglas-Kantenschutz prüfen (Dok. 01/16).',
      maintenanceNoteEn: 'Clean weekly with microfiber cloth; verify safety glass edge protection (Doc 01/16).',
    },
    evidenceGrade: 'belegt',
  },
  {
    catalogId: 'cat-beam-emitter',
    category: 'optics',
    kind: 'module',
    type: 'beam',
    nameDe: 'Kollimierter LED-/Laser-Leitstrahler (Klasse 1)',
    nameEn: 'Collimated LED/Laser Guide Emitter (Class 1)',
    descDe:
      'Augensicherer kollimierter Pilotsender (520 nm / 635 nm) mit einstellbarer Blende und DMX-/RS485-Ansteuerung.',
    descEn:
      'Eye-safe collimated pilot emitter (520 nm / 635 nm) with adjustable aperture and DMX/RS485 control.',
    scenarioDe:
      'Primäre Strahlquelle für optische Detektorketten; nur in definierter Bauch-/Brusthöhe (0.9–1.2 m) unterhalb der Augenhöhe montieren.',
    scenarioEn:
      'Primary beam source for optical detector chains; mount at waist/chest height (0.9–1.2 m) below eye level.',
    w: 0.45,
    d: 0.45,
    h: 1.15,
    z: 0,
    colorHex: '#ffcf68',
    specs: {
      powerW: 18,
      mtbfHours: 15000,
      fireLoadClass: 'B1 (Schwer entflammbares Gehäuse)',
      resetTimeSec: 0,
      ipRating: 'IP52',
      maintenanceNoteDe: 'Strahlhöhe und Blendfreiheit vor Spielstart prüfen; niemals Klasse >1 ohne Laserschutzbeauftragten (Dok. 16).',
      maintenanceNoteEn: 'Verify beam elevation and glare-free alignment before sessions; never exceed Class 1 without laser safety officer (Doc 16).',
    },
    evidenceGrade: 'abgeleitet',
  },
  {
    catalogId: 'cat-peppers-ghost',
    category: 'optics',
    kind: 'module',
    type: 'projector',
    nameDe: 'Pepper’s-Ghost-Illusionsvitrine (45°-Strahlteiler)',
    nameEn: 'Pepper’s Ghost Illusion Showcase (45° Beam Splitter)',
    descDe:
      'Teilreflektierende 45°-Verbundglasscheibe mit verdecktem OLED-/Projektions-Zuspieler und lichtabsorbierender schwarzer Rückkammer.',
    descEn:
      'Partially reflective 45° laminated glass pane with concealed OLED/projection feed and light-absorbing black rear chamber.',
    scenarioDe:
      'Erscheinen eines schwebenden Artefakts oder Hinweis-Geistes, sobald das optische Plansignal ausgelöst wird.',
    scenarioEn:
      'Materializes a floating artifact or clue apparition once the optical plan signal is triggered.',
    w: 1.2,
    d: 1.0,
    h: 2.1,
    z: 0,
    colorHex: '#f28f68',
    specs: {
      powerW: 145,
      mtbfHours: 12000,
      fireLoadClass: 'B1 / VSG-Sicherheitsglas',
      resetTimeSec: 2,
      ipRating: 'IP40',
      maintenanceNoteDe: 'Kontrastverhältnis Leuchtdichte L = ρE/π gegen Umgebungslicht prüfen; keine Bezeichnung als „echtes Hologramm“ (Dok. 01/07).',
      maintenanceNoteEn: 'Check luminance contrast L = ρE/π against ambient spill; do not mislabel as true hologram (Doc 01/07).',
    },
    evidenceGrade: 'belegt',
  },
  {
    catalogId: 'cat-puzzle-console',
    category: 'puzzle',
    kind: 'module',
    type: 'puzzle',
    nameDe: 'Kryptex- & Phasen-Steuerpult (Hauptstation)',
    nameEn: 'Cryptex & Phase Control Desk (Main Station)',
    descDe:
      'Mechanisch-elektronischer Spieltisch mit Drehgebern, RFID-Lesern, beleuchteter Sequenzanzeige und Not-Entriegelungstaster.',
    descEn:
      'Electro-mechanical puzzle console with rotary encoders, RFID readers, illuminated sequence display, and emergency override button.',
    scenarioDe:
      'Zentrale kooperative Rätselstation für 2–5 Spieler; benötigt mindestens 0.90 m freien Fluchtkorridor zum nächsten Ausgang.',
    scenarioEn:
      'Central cooperative puzzle station for 2–5 players; requires at least 0.90 m clear escape corridor to the nearest exit.',
    w: 1.1,
    d: 0.75,
    h: 1.15,
    z: 0,
    colorHex: '#9d9cff',
    specs: {
      powerW: 65,
      mtbfHours: 18000,
      fireLoadClass: 'B1 (Stahlrahmen / HPL-Schichtstoff)',
      resetTimeSec: 15,
      ipRating: 'IP42',
      maintenanceNoteDe: 'Drehgeber-Verschleiß monatlich prüfen; galvanisch getrennte 24V-Steuerspannung (Dok. 10/16).',
      maintenanceNoteEn: 'Check rotary encoder wear monthly; galvanically isolated 24V control voltage (Doc 10/16).',
    },
    evidenceGrade: 'abgeleitet',
  },
  {
    catalogId: 'cat-pressure-plate',
    category: 'puzzle',
    kind: 'module',
    type: 'pressure_plate',
    nameDe: 'Taktile Bodendruckplatte (Kooperations-Trigger)',
    nameEn: 'Tactile Floor Pressure Plate (Co-op Trigger)',
    descDe:
      'Flache, abgeschrägte Wägezellen-Bodenplatte (Stolperkantenfrei ≤ 4 mm Fase) zur Erkennung einer Spielerposition.',
    descEn:
      'Low-profile beveled load-cell floor plate (trip-free ≤ 4 mm chamfer) for detecting player standing position.',
    scenarioDe:
      'Ein Spieler muss auf der Platte stehen, um die Blende vor Spiegel 1 zu öffnen, während der zweite Spieler den Spiegel ausrichtet.',
    scenarioEn:
      'One player must stand on the plate to open the shutter in front of Mirror 1 while a second player aligns the mirror.',
    w: 0.8,
    d: 0.8,
    h: 0.12,
    z: 0,
    colorHex: '#ffd16b',
    specs: {
      powerW: 12,
      mtbfHours: 30000,
      fireLoadClass: 'A2 (Riffelblech / Alu)',
      resetTimeSec: 0,
      ipRating: 'IP65',
      maintenanceNoteDe: 'Schaltschwelle (z. B. 25 kg) kalibrieren; barrierefreie Überrollbarkeit sicherstellen (Dok. 04/16).',
      maintenanceNoteEn: 'Calibrate trigger threshold (e.g. 25 kg); ensure wheelchair accessibility and trip-free bevel (Doc 04/16).',
    },
    evidenceGrade: 'abgeleitet',
  },
  {
    catalogId: 'cat-uv-monolith',
    category: 'puzzle',
    kind: 'module',
    type: 'uv_lamp',
    nameDe: 'Spektral-Monolith (Schmalband-Indikator 395 nm)',
    nameEn: 'Spectral Monolith (Narrowband Indicator 395 nm)',
    descDe:
      'Säulenmodul mit gefilterter UVA-Beleuchtung (395 nm) zur Sichtbarmachung fluoreszierender Winkelmarkierungen auf dem Boden.',
    descEn:
      'Pillar module with filtered UVA illumination (395 nm) revealing fluorescent angle markings on the floor.',
    scenarioDe:
      'Schaltet sich nach Detektorzone A ein und zeigt den versteckten Zielwinkel für Spiegel 2.',
    scenarioEn:
      'Activates after Detector Zone A is hit, revealing the hidden target angle for Mirror 2.',
    w: 0.55,
    d: 0.55,
    h: 1.65,
    z: 0,
    colorHex: '#c792ea',
    specs: {
      powerW: 28,
      mtbfHours: 14000,
      fireLoadClass: 'B1',
      resetTimeSec: 0,
      ipRating: 'IP44',
      maintenanceNoteDe: 'Expositionsdauer und aktinische Grenzwerte beachten; Fluoreszenzfarbe halbjährlich auffrischen (Dok. 05/07).',
      maintenanceNoteEn: 'Observe actinic exposure limits; refresh fluorescent paint every 6 months (Doc 05/07).',
    },
    evidenceGrade: 'Schätzung',
  },
  {
    catalogId: 'cat-sound-beacon',
    category: 'atmosphere',
    kind: 'module',
    type: 'sound_beacon',
    nameDe: 'Psychoakustik-Richtlautsprecher (Präzedenz-Bake)',
    nameEn: 'Psychoacoustic Directional Array (Precedence Beacon)',
    descDe:
      'Mehrkanal-Akustikmodul zur gezielten Aufmerksamkeitslenkung über den Haas-/Präzedenzeffekt und akustisches Treffer-Feedback.',
    descEn:
      'Multi-channel acoustic module for spatial attention steering via the Haas/precedence effect and audible hit feedback.',
    scenarioDe:
      'Gibt bei jedem getroffenen Spiegel einen harmonischen Teilton aus und leitet Spieler im abgedunkelten Raum.',
    scenarioEn:
      'Emits a harmonic partial for each mirror hit and guides players inside dimmed environments.',
    w: 0.5,
    d: 0.4,
    h: 1.8,
    z: 0,
    colorHex: '#62e6db',
    specs: {
      powerW: 45,
      mtbfHours: 22000,
      fireLoadClass: 'B1',
      resetTimeSec: 0,
      ipRating: 'IP40',
      maintenanceNoteDe: 'Im Brandfall sofortige Stummschaltung (Audio-Mute-Relais) für Sprachalarmierung zwingend (Dok. 03/16).',
      maintenanceNoteEn: 'Mandatory instant audio mute relay on fire alarm for emergency voice evacuation (Doc 03/16).',
    },
    evidenceGrade: 'belegt',
  },
  {
    catalogId: 'cat-fog-hazer',
    category: 'atmosphere',
    kind: 'module',
    type: 'fog_jet',
    nameDe: 'Fein-Hazer / Lichtstrahl-Visualisierer (DMX)',
    nameEn: 'Fine Hazer / Beam Visualizer (DMX)',
    descDe:
      'Erzeugt feinstes, rückstandsfreies Aerosol zur Tyndall-Streuung, damit Laser- und Lichtstrahlen im Raum als scharfe Linien sichtbar werden.',
    descEn:
      'Generates ultra-fine residue-free aerosol for Tyndall scattering so laser and light beams become visible in mid-air.',
    scenarioDe:
      'Kurzer 3-Sekunden-Impuls beim Betreten des Raums und beim Lösen des Rätsels.',
    scenarioEn:
      'Short 3-second burst upon room entry and upon puzzle completion.',
    w: 0.5,
    d: 0.45,
    h: 0.5,
    z: 0,
    colorHex: '#89ddff',
    specs: {
      powerW: 600,
      mtbfHours: 8000,
      fireLoadClass: 'A2 (Metallgehäuse)',
      resetTimeSec: 10,
      ipRating: 'IP20',
      maintenanceNoteDe: 'WICHTIG: Statt optischer Rauchmelder zwingend Thermodifferential-/Mehrfachsensor-Melder einsetzen, um Fehlalarme zu vermeiden (Dok. 06/16/17).',
      maintenanceNoteEn: 'CRITICAL: Use rate-of-rise thermal or multi-criteria detectors instead of optical smoke detectors to prevent false alarms (Doc 06/16/17).',
    },
    evidenceGrade: 'belegt',
  },
  {
    catalogId: 'cat-emergency-terminal',
    category: 'safety',
    kind: 'module',
    type: 'emergency_exit',
    nameDe: 'Not-Auf-Säule & Grüner Panik-Taster (Ruhestrom)',
    nameEn: 'Emergency Release Pillar & Green Break-Glass Button (Fail-Safe)',
    descDe:
      'Unabhängige Hardware-Notentriegelung (stromlos offen / Fail-Safe) mit grüner Hinterleuchtung und Erste-Hilfe-/Brandmelde-Koppelung.',
    descEn:
      'Independent hardware emergency release (de-energized open / fail-safe) with green backlight and fire alarm interlock.',
    scenarioDe:
      'Direkt neben Haupttür oder Notausgang platziert; trennt bei Betätigung oder Rauchmeldung sofort die 24V-Haltespannung aller Tür-Magnetschlösser.',
    scenarioEn:
      'Placed directly beside main door or emergency exit; immediately cuts 24V holding power to all magnetic door locks on press or fire alarm.',
    w: 0.4,
    d: 0.35,
    h: 1.4,
    z: 0,
    colorHex: '#7be0a1',
    specs: {
      powerW: 8,
      mtbfHours: 50000,
      fireLoadClass: 'A1',
      resetTimeSec: 3,
      ipRating: 'IP65',
      maintenanceNoteDe: 'Täglicher Funktionstest vor Betriebsbeginn; darf niemals durch Software-Rätsellogik übersteuert werden (Dok. 10/16).',
      maintenanceNoteEn: 'Daily functional test before opening; must never be overridden by software puzzle logic (Doc 10/16).',
    },
    evidenceGrade: 'belegt',
  },
  {
    catalogId: 'cat-obstacle-pillar',
    category: 'obstacle',
    kind: 'obstacle',
    nameDe: 'Tragende Betonsäule (Strahl- & Fluchtweg-Hindernis)',
    nameEn: 'Structural Concrete Pillar (Beam & Egress Obstacle)',
    descDe:
      'Massives bauliches Raumhindernis: blockiert sowohl den optischen Lichtstrahl als auch den begehbaren Fluchtwegkorridor.',
    descEn:
      'Solid structural room obstacle: blocks both the optical light beam and the walkable evacuation corridor.',
    scenarioDe:
      'Erzwingt eine optische Periskop-Umlenkung und wird in der Fluchtweg-Wegfindung (A*) mit Sicherheitsabstand umgangen.',
    scenarioEn:
      'Forces an optical periscope reflection and is routed around with safety clearance in A* evacuation pathfinding.',
    w: 0.8,
    d: 0.8,
    h: 3.0,
    z: 0,
    colorHex: '#ff7878',
    specs: {
      powerW: 0,
      mtbfHours: 100000,
      fireLoadClass: 'A1 (Stahlbeton)',
      resetTimeSec: 0,
      ipRating: 'IP68',
      maintenanceNoteDe: 'Kanten im abgedunkelten Raum mit nachleuchtender Markierung oder Polsterung entschärfen (Dok. 16).',
      maintenanceNoteEn: 'Mitigate sharp edges in dark rooms using photoluminescent strips or edge padding (Doc 16).',
    },
    evidenceGrade: 'belegt',
  },
  {
    catalogId: 'cat-obstacle-wall',
    category: 'obstacle',
    kind: 'obstacle',
    nameDe: 'Kulissen-Trennwand B1 (Sichtschutz-Schikane)',
    nameEn: 'B1 Scenic Partition Wall (Line-of-Sight Baffle)',
    descDe:
      'Schwer entflammbare Kulissenwand mit Durchreich- oder Spiegelöffnung zur räumlichen Trennung von Spielerbereichen.',
    descEn:
      'Flame-retardant scenic baffle wall separating player zones and blocking direct line of sight.',
    scenarioDe:
      'Teilt den Raum in zwei Kammern; erfordert Team-Kommunikation und prüft gleichzeitig, ob der Fluchtweg ≥ 0.90 m breit bleibt.',
    scenarioEn:
      'Splits the room into two chambers; enforces team communication while verifying ≥ 0.90 m egress corridor width.',
    w: 0.4,
    d: 2.2,
    h: 2.6,
    z: 0,
    colorHex: '#ff7878',
    specs: {
      powerW: 0,
      mtbfHours: 50000,
      fireLoadClass: 'B1 nach DIN 4102 / EN 13501-1',
      resetTimeSec: 0,
      ipRating: 'IP40',
      maintenanceNoteDe: 'Kippsicherheit am Boden/Decke nachweisen; keine Sackgassen ohne Notausgang bilden (Dok. 04/16).',
      maintenanceNoteEn: 'Verify floor/ceiling anchoring against tipping; never create dead-end alcoves without egress (Doc 04/16).',
    },
    evidenceGrade: 'belegt',
  },
  parametricPreset('cat-partition-panel', 'obstacle', 'Trennwandsegment', 'Partition panel', [2.4, 0.12, 2.4]),
  parametricPreset('cat-storage-cabinet', 'obstacle', 'Materialschrank', 'Storage cabinet', [0.9, 0.55, 1.8]),
  parametricPreset('cat-workbench', 'obstacle', 'Werkbank', 'Workbench', [1.4, 0.65, 0.9]),
  parametricPreset('cat-electrical-relay', 'electrical', 'Relaismodul', 'Relay module', [0.15, 0.08, 0.06], 'relay'),
  parametricPreset('cat-electrical-switch', 'electrical', 'Schaltergehäuse', 'Switch enclosure', [0.12, 0.08, 0.12], 'switch'),
  parametricPreset('cat-optical-sensor', 'electrical', 'Optischer Sensor', 'Optical sensor', [0.08, 0.05, 0.05], 'photo_sensor'),
  parametricPreset('cat-puzzle-maglock', 'electrical', 'Rätselschloss-Modul', 'Puzzle lock module', [0.18, 0.05, 0.08], 'mag_lock'),
  ...([
    ['sofa', 'Sofa', 'Sofa', 1.9, 0.88, 0.84],
    ['armchair', 'Lesesessel', 'Reading armchair', 0.76, 0.83, 0.9],
    ['chair', 'Holzstuhl', 'Wooden chair', 0.46, 0.49, 0.88],
    ['table', 'Esstisch', 'Dining table', 1.6, 0.82, 0.75],
    ['bookcase', 'Bücherregal', 'Bookcase', 0.95, 0.34, 1.8],
    ['wardrobe', 'Kleiderschrank', 'Wardrobe', 1.2, 0.59, 1.95],
    ['dresser', 'Kommode', 'Chest of drawers', 1.02, 0.48, 0.9],
    ['chest', 'Holztruhe', 'Wooden chest', 0.85, 0.45, 0.53],
    ['bed', 'Einzelbett', 'Single bed', 1, 2.05, 0.86],
  ] as const).map(([id, nameDe, nameEn, w, d, h]): CatalogEntry => ({
    ...parametricPreset('cat-furniture-' + id, 'obstacle', nameDe, nameEn, [w, d, h]),
    category: 'furniture', colorHex: '#ae8965',
    descDe: 'Einrichtung für den Raumplan und den Rundgang. Die Außenmaße bestimmen die belegte Fläche.',
    descEn: 'Furniture for the floor plan and walkthrough. Its dimensions determine the occupied space.',
  })),
  ...([
    ['cat-star-chart', 'Sternkarte', 'Star chart', 1.8, 0.055, 1.05],
    ['cat-book-stack', 'Bücherstapel', 'Stack of books', 0.36, 0.25, 0.18],
  ] as const).map(([id, nameDe, nameEn, w, d, h]): CatalogEntry => ({
    ...parametricPreset(id, 'obstacle', nameDe, nameEn, [w, d, h]),
    category: 'decor', colorHex: '#d8b37e',
    descDe: 'Dekorationsobjekt für die Gestaltung des Raums.',
    descEn: 'Scenery for dressing the room.',
  })),
];

export const PUZZLE_IDEAS_CATALOG: PuzzleIdea[] = [
  {
    titleDe: 'Rätsel-Konzept: „Das Periskop des Archivars“',
    titleEn: 'Puzzle Concept: "The Archivist’s Periscope"',
    theme: 'temple',
    textDe:
      'Ein gebündelter Sonnenstrahl fällt durch eine Wandöffnung. Die Spieler müssen zwei antike Bronzespiegel synchron ausrichten, um den Strahl um eine eingestürzte Tempelsäule herum erst durch das Vor-Siegel (Zone A) und dann in das Herz-Amulett (Zone B) zu lenken.',
    textEn:
      'A collimated sunbeam enters through a wall aperture. Players must synchronize two ancient bronze mirrors to guide the beam around a collapsed temple pillar—first through the Pre-Seal (Zone A) and then into the Heart Amulet (Zone B).',
    hintDe:
      'Versteckter Hinweis: Auf dem Sockel der Säule zeigt ein goldener Skarabäus den 45°-Einfallswinkel zur Flächennormalen.',
    hintEn:
      'Hidden Clue: A golden scarab carved into the pillar base points along the 45° angle of incidence relative to the surface normal.',
    ahaEffectDe:
      'Show-Effekt: Bei PLANSIGNAL AKTIV färbt sich der Strahl smaragdgrün, der Nebel leuchtet im Raum auf und das schwere Steintor schwenkt mit Soundeffekt um 90° auf.',
    ahaEffectEn:
      'Show Effect: When PLAN SIGNAL ACTIVE triggers, the beam turns emerald green, room haze illuminates, and the stone gate swings open 90° with deep rumble audio.',
    metaDe:
      'Aufbau, Wartung & Brandschutz: Spiegel 1 auf 45° fixieren (Vandalismusschutz), Spiegel 2 mit 5°-Magnetrastung lagern. Fluchtkorridor ≥ 0.90 m zum Notausgang Süd freihalten [abgeleitet, Dok. 01/16].',
    metaEn:
      'Setup, Maintenance & Fire Safety: Fix Mirror 1 at 45° (vandal-proof), mount Mirror 2 on 5° magnetic detents. Keep ≥ 0.90 m egress corridor to South Emergency Exit clear [derived, Doc 01/16].',
  },
  {
    titleDe: 'Rätsel-Konzept: „Quanten-Verschränkung S-04“',
    titleEn: 'Puzzle Concept: "Quantum Entanglement S-04"',
    theme: 'lab',
    textDe:
      'Der Sicherheitslaser wird durch einen massiven Reaktorkern blockiert. Nur wenn der Strahl über eine Z-Kaskade geleitet wird und die Kalibrierungs-Sensoren (A → B) in exakter Reihenfolge schneidet, entriegelt sich die Druckschleuse zum nächsten Laborsektor.',
    textEn:
      'The containment laser is blocked by a solid reactor core. Only by routing the beam through a Z-cascade to intersect calibration sensors (A → B) in exact order will the airlock to the next lab sector unlock.',
    hintDe:
      'Versteckter Hinweis: Das UV-Schwarzlicht am Steuerpult enthüllt auf dem Boden die Koordinaten (x, y) des zweiten Umlenkpunkts.',
    hintEn:
      'Hidden Clue: UV blacklight at the control console reveals floor coordinates (x, y) of the second deflection node.',
    ahaEffectDe:
      'Show-Effekt: Notfall-Beleuchtung wechselt auf Cyan, ein kurzer Haze-Stoß macht den kompletten Strahlengang 5 Sekunden lang plastisch sichtbar, Magnetschloss klackt hörbar.',
    ahaEffectEn:
      'Show Effect: Emergency lighting shifts to cyan, a brief haze burst renders the full beam geometry vividly in 3D space, and the mag-lock releases audibly.',
    metaDe:
      'Aufbau, Wartung & Brandschutz: Ruhestrom-Magnetschloss (Fail-Safe) fällt bei Stromausfall oder Brandmelder-Trigger sofort ab [belegt, Dok. 10/16].',
    metaEn:
      'Setup, Maintenance & Fire Safety: Fail-safe magnetic lock immediately releases on power loss or fire alarm trigger [verified, Doc 10/16].',
  },
  {
    titleDe: 'Rätsel-Konzept: „Der blinde Wächter im Neon-Tresor“',
    titleEn: 'Puzzle Concept: "The Blind Sentinel in the Neon Vault"',
    theme: 'cyber',
    textDe:
      'Eine lasergeschützte Sicherheitssäule versperrt den direkten Weg zum Tresor-Empfänger. Die Spieler nutzen drehbare Reflektor-Türme, um den Daten-Laser über drei Knoten (A → B → C) einzuspeisen, ohne den Alarmkörper zu streifen.',
    textEn:
      'A laser-guarded security pillar blocks the direct path to the vault receiver. Players rotate reflector towers to feed the data laser across three nodes (A → B → C) without grazing the alarm core.',
    hintDe:
      'Versteckter Hinweis: Jeder getroffene Spiegel erzeugt über die Präzedenz-Soundbake einen aufsteigenden Synthesizer-Ton (C4 → E4 → G4).',
    hintEn:
      'Hidden Clue: Each mirror hit triggers an ascending synth chord (C4 → E4 → G4) from the directional audio beacon.',
    ahaEffectDe:
      'Show-Effekt: Neon-Puls läuft entlang der Polylinie, Tresortür schwenkt auf und schaltet im Raum-Graph automatisch den Folgeraum frei.',
    ahaEffectEn:
      'Show Effect: A neon pulse races along the polyline, the vault door swings open, and the next room in the World Graph unlocks automatically.',
    metaDe:
      'Aufbau, Wartung & Brandschutz: Akustik-Anlage besitzt Hardware-Mute-Relais bei Brandalarm; Notausgang-Leuchte dauerhaft aktiv (DIN EN 1838) [belegt, Dok. 03/16].',
    metaEn:
      'Setup, Maintenance & Fire Safety: Audio system includes hardware mute relay on fire alarm; emergency exit luminaire permanently active (EN 1838) [verified, Doc 03/16].',
  },
  {
    titleDe: 'Rätsel-Konzept: „Biolumineszenz-Kaskade“',
    titleEn: 'Puzzle Concept: "Bioluminescence Cascade"',
    theme: 'bio',
    textDe:
      'Zwei Sporen-Inkubatoren (A und B) müssen durch denselben Leitstrahl im Simultan-Durchlauf aktiviert werden. Eine Dekontaminations-Wand steht im Weg – erst die präzise 45°-Spiegelung bringt den Reaktor auf Starttemperatur.',
    textEn:
      'Two spore incubators (A and B) must be energized simultaneously by a single guide beam. A decontamination baffle stands in the way—precise 45° mirror alignment brings the reactor online.',
    hintDe:
      'Versteckter Hinweis: Einer der Spieler muss auf der taktilen Bodendruckplatte stehen, damit das Schutzschott vor Zone B offen bleibt.',
    hintEn:
      'Hidden Clue: One player must stand on the tactile floor pressure plate to hold open the blast shutter in front of Zone B.',
    ahaEffectDe:
      'Show-Effekt: Smaragdgrüne Reaktor-Röhren pulsieren synchron, Pepper’s-Ghost-Vitrine zeigt den Ausgangs-Code.',
    ahaEffectEn:
      'Show Effect: Emerald reactor tubes pulse in sync while the Pepper’s Ghost showcase materializes the exit code.',
    metaDe:
      'Aufbau, Wartung & Brandschutz: Bodendruckplatte mit ≤ 4 mm Fase stolperfrei einlassen; Mindestbreite Fluchtweg 0.90 m wird live überwacht [abgeleitet, Dok. 04/16].',
    metaEn:
      'Setup, Maintenance & Fire Safety: Flush-mount floor plate with ≤ 4 mm bevel; minimum 0.90 m egress width monitored live [derived, Doc 04/16].',
  },
  {
    titleDe: 'Rätsel-Konzept: „Das Sternen-Astrolabium“',
    titleEn: 'Puzzle Concept: "The Celestial Astrolabe"',
    theme: 'observatory',
    textDe:
      'Im kuppelförmigen Observatorium muss das Sternenlicht auf 1.20 m Höhe (3D-Höhenfilter aktiv) über niedrige Hindernisse hinweg auf die Himmelsscheiben A und B gelenkt werden.',
    textEn:
      'Inside the domed observatory, starlight at 1.20 m elevation (3D Z-filter active) must be guided over low obstacles onto celestial discs A and B.',
    hintDe:
      'Versteckter Hinweis: Niedrige Truhen (Höhe 0.80 m) blockieren zwar den Bodenweg, lassen aber den Laserstrahl in 1.20 m Höhe frei passieren!',
    hintEn:
      'Hidden Clue: Low chests (0.80 m height) block floor walking paths but allow the 1.20 m elevated laser beam to pass right over them!',
    ahaEffectDe:
      'Show-Effekt: Sternenkarte projiziert das gelöste Sternbild an die Decke und entriegelt die geheime Bibliothekstür.',
    ahaEffectEn:
      'Show Effect: Star projector casts the solved constellation onto the ceiling and unlocks the secret library door.',
    metaDe:
      'Aufbau, Wartung & Brandschutz: Zeigt den Unterschied zwischen 3D-Strahlhöhe (z = 1.20 m) und 2D-Boden-Fluchtweg-Hindernissen [belegt, Dok. 01/09/16].',
    metaEn:
      'Setup, Maintenance & Fire Safety: Demonstrates the distinction between 3D beam elevation (z = 1.20 m) and 2D floor egress obstacles [verified, Doc 01/09/16].',
  },
];
