import { furnitureParts, furnitureColors, type FurnitureSurface } from './data/furniture';
import * as THREE from 'three';
import { visitorStep } from './core/visitorWalk';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { RayTraceResult, StudioItem, WorldRoom } from './types';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const extent = (value: number) => Number.isFinite(value) ? clamp(value, 0.02, 30) : 0.02;
const finite = (value: number | undefined, fallback = 0) => Number.isFinite(value) ? value as number : fallback;

export interface PlanPoint { x: number; y: number }

type VisitorRoom = Pick<WorldRoom, 'w' | 'd' | 'h' | 'door'>;

/** Deterministic visitor camera pose derived from the surveyed door and room envelope. */
export function visitorCameraPose(room: VisitorRoom) {
  const margin = Math.min(1, room.w * 0.2, room.d * 0.2);
  const offset = room.door.offset;
  let x = offset;
  let z = -margin;
  if (room.door.wall === 'south') z = -room.d + margin;
  if (room.door.wall === 'west') { x = margin; z = -offset; }
  if (room.door.wall === 'east') { x = room.w - margin; z = -offset; }
  return {
    entryWall: room.door.wall,
    position: new THREE.Vector3(x, Math.min(1.62, room.h * 0.68), z),
    target: new THREE.Vector3(room.w / 2, Math.min(1.45, room.h * 0.6), -room.d / 2)
  };
}

/** The solver is planar: map its exact floor coordinates into Three.js X/Z at a declared height. */
export function mapPlanTraceToThree(path: readonly PlanPoint[], height: number) {
  if (!Number.isFinite(height)) return [] as THREE.Vector3[];
  return path
    .filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
    .map(point => new THREE.Vector3(point.x, height, -point.y));
}

function mesh<T extends THREE.BufferGeometry>(
  parent: THREE.Object3D,
  geometry: T,
  material: THREE.Material,
  name: string,
  x = 0,
  y = 0,
  z = 0
) {
  const object = new THREE.Mesh(geometry, material);
  object.name = name;
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function rounded(
  parent: THREE.Object3D,
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  name: string,
  x: number,
  y: number,
  z: number,
  radius = 0.04
) {
  const safeW = extent(width);
  const safeH = extent(height);
  const safeD = extent(depth);
  return mesh(
    parent,
    new RoundedBoxGeometry(safeW, safeH, safeD, 3, Math.min(radius, safeW / 3, safeH / 3, safeD / 3)),
    material,
    name,
    x,
    y,
    z
  );
}

function metal(color = '#526475', roughness = 0.34) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.78,
    roughness,
    clearcoat: 0.35,
    clearcoatRoughness: 0.24
  });
}

function housing(color = '#263746') {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.28,
    roughness: 0.3,
    clearcoat: 0.7,
    clearcoatRoughness: 0.19
  });
}

function emissive(color = '#26e8d2', intensity = 2.2) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    metalness: 0.12,
    roughness: 0.22,
    toneMapped: false
  });
}

/** Build dimensioned component assemblies. The root origin remains the item's floor-plan centre. */
export function buildPremiumAsset(item: StudioItem) {
  const w = extent(item.w);
  const d = extent(item.d);
  const h = extent(item.h);
  const root = new THREE.Group();
  root.name = item.name;
  root.position.set(finite(item.x), finite(item.z), -finite(item.y));
  root.rotation.y = THREE.MathUtils.degToRad(finite(item.angle));
  root.userData = { itemId: item.id, itemKind: item.kind, itemName: item.name };
  root.userData.itemHeight = h;

  // Invisible, double-sided collision envelope: mirrors and sensors remain draggable
  // even when their visible surfaces face away from the current camera.
  const pickMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    colorWrite: false,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const pickVolume = mesh(root, new THREE.BoxGeometry(w, h, d), pickMaterial,
    'direct-manipulation-pick-volume', 0, h / 2, 0);
  pickVolume.castShadow = false;
  pickVolume.receiveShadow = false;

  const selection = mesh(
    root,
    new THREE.TorusGeometry(0.5, 0.012, 6, 48),
    emissive('#77f5df', 0.9),
    'selection-ring',
    0,
    0.025,
    0
  );
  selection.rotation.x = Math.PI / 2;
  selection.scale.set(Math.max(w, 0.35), Math.max(d, 0.35), 1);
  selection.visible = false;
  root.userData.selectionMarker = selection;

  if (item.type === 'mirror') {
    const base = metal('#253644', 0.28);
    const frame = metal('#78919f', 0.23);
    const silver = new THREE.MeshPhysicalMaterial({
      color: '#d8f0f2',
      metalness: 0.98,
      roughness: 0.055,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      envMapIntensity: 1.65
    });
    rounded(root, Math.max(w * 0.68, 0.22), 0.09, Math.max(d, 0.12), base, 'mirror-foot', 0, 0.045, 0, 0.035);
    mesh(root, new THREE.CylinderGeometry(0.045, 0.065, h * 0.48, 20), frame,
      'mirror-pedestal', 0, h * 0.24, 0);
    const pane = mesh(root, new THREE.PlaneGeometry(w * 0.9, h * 0.82), silver,
      'reflective-pane', 0, h * 0.59, 0);
    pane.userData.reflectivePane = true;
    for (const side of [-1, 1]) {
      mesh(root, new THREE.BoxGeometry(0.026, h * 0.84, 0.045), frame,
        `mirror-rail-${side}`, side * w * 0.465, h * 0.59, 0);
    }
    return root;
  }

  if (item.catalogId === 'cat-star-chart') {
    mesh(root, new THREE.BoxGeometry(w, h, d * 0.7), metal('#a68955', 0.46), 'chart-frame', 0, h / 2, 0);
    mesh(root, new THREE.BoxGeometry(w * 0.96, h * 0.93, d * 0.8),
      new THREE.MeshStandardMaterial({color:'#172b46',roughness:0.86}), 'chart-field', 0, h / 2, 0);
    const stars = [[-0.4,0.57],[-0.21,0.73],[-0.09,0.54],[0.16,0.62],[0.36,0.49],[0.21,0.31],[-0.03,0.37]];
    for (const side of [-1, 1]) {
      const points = stars.map(([x,y]) => new THREE.Vector3(x*w, y*h, side*d*0.45));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({color:'#bd9c69'}));
      root.add(line);
      for (const point of points) mesh(root, new THREE.SphereGeometry(Math.min(w,h)*0.014, 8, 6),
        emissive('#f7cd8a', 0.85), 'chart-star', point.x, point.y, point.z);
    }
    return root;
  }
  if (item.catalogId === 'cat-book-stack') {
    const paper = new THREE.MeshStandardMaterial({color:'#d9c59e',roughness:0.92});
    ['#513a36','#284c55','#49604a'].forEach((color,index) => {
      const cover = new THREE.MeshStandardMaterial({color,roughness:0.8});
      const x = (index-1)*w*0.025, y = index*h/3;
      for (const level of [0.025, 0.305]) mesh(root, new THREE.BoxGeometry(w*0.94,h*0.05,d),
        cover, 'cloth-cover', x, y+level*h, 0);
      mesh(root, new THREE.BoxGeometry(w*0.90,h*0.23,d*0.95), paper, 'pages', x, y+h*0.165, 0);
    });
    return root;
  }
  if (item.catalogId?.startsWith('cat-furniture-')) {
    const materials = new Map<FurnitureSurface, THREE.Material>();
    for (const part of furnitureParts(item.catalogId.slice('cat-furniture-'.length))) {
      let material = materials.get(part.surface);
      if (!material) {
        material = new THREE.MeshStandardMaterial({ color: furnitureColors[part.surface],
          metalness: part.surface === 'brass' ? 0.8 : 0, roughness: part.surface === 'cloth' ? 0.95 : 0.58 });
        materials.set(part.surface, material);
      }
      mesh(root, new THREE.BoxGeometry(part.width * w, part.height * h, part.depth * d), material,
        part.name, part.x * w, part.y * h, part.z * d);
    }
    return root;
  }

  if (item.kind === 'obstacle') {
    const material = new THREE.MeshPhysicalMaterial({
      color: '#424c58', metalness: 0.22, roughness: 0.58, clearcoat: 0.1
    });
    if (Math.abs(w - d) <= Math.min(w, d) * 0.28) {
      mesh(root, new THREE.CylinderGeometry(Math.min(w, d) * 0.49, Math.min(w, d) * 0.54, h, 24),
        material, 'structural-column', 0, h / 2, 0);
      mesh(root, new THREE.CylinderGeometry(Math.min(w, d) * 0.57, Math.min(w, d) * 0.57, 0.12, 24),
        metal('#687887'), 'column-capital', 0, h - 0.08, 0);
    } else {
      rounded(root, w, h, d, material, 'solid-obstacle', 0, h / 2, 0, 0.08);
      rounded(root, w * 0.94, 0.07, d * 0.94, metal('#657787'), 'obstacle-cap', 0, h - 0.035, 0, 0.035);
    }
    return root;
  }

  const accent = emissive(item.type === 'smoke_sensor' ? '#f3ad53' : '#37e2d2', 2.4);
  const shell = housing(item.type === 'pressure_plate' ? '#34424d' : '#263947');
  const trim = metal('#7c929e', 0.26);
  const id = item.catalogId ?? '';

  if (item.type === 'pressure_plate' || id.includes('pressure')) {
    rounded(root, w, 0.075, d, metal('#536674', 0.38), 'pressure-plate-body', 0, 0.04, 0, 0.045);
    for (let inset = 0; inset < 3; inset += 1) {
      const rim = new THREE.MeshStandardMaterial({ color: '#9ab0bb', metalness: 0.62, roughness: 0.28 });
      const width = w - (inset + 1) * 0.11;
      const depth = d - (inset + 1) * 0.11;
      const groove = mesh(root, new THREE.BoxGeometry(width, 0.009, 0.012), rim,
        `plate-groove-x-${inset}`, 0, 0.082, 0);
      groove.position.z = -depth * 0.42;
      const cross = mesh(root, new THREE.BoxGeometry(0.012, 0.009, depth), rim,
        `plate-groove-z-${inset}`, -width * 0.42, 0.082, 0);
      cross.position.x = -width * 0.42;
    }
    mesh(root, new THREE.TorusGeometry(Math.min(w, d) * 0.17, 0.012, 8, 28), accent,
      'plate-active-ring', 0, 0.09, 0);
    return root;
  }

  if (item.type === 'photo_sensor' || item.type === 'smoke_sensor' || item.type === 'sound_beacon') {
    const baseHeight = Math.max(0.055, h * 0.28);
    mesh(root, new THREE.CylinderGeometry(w * 0.46, w * 0.5, baseHeight, 24), trim,
      'sensor-base', 0, baseHeight / 2, 0);
    rounded(root, w * 0.76, Math.max(0.045, h * 0.28), d * 0.72, shell,
      'sensor-housing', 0, baseHeight + h * 0.12, 0, 0.035);
    mesh(root, new THREE.SphereGeometry(Math.min(w, d) * 0.23, 20, 12),
      new THREE.MeshPhysicalMaterial({ color: '#b5fcf3', metalness: 0.12, roughness: 0.08, transmission: 0.42, thickness: 0.1, emissive: '#22dcca', emissiveIntensity: 0.75 }),
      'sensor-lens', 0, h * 0.72, 0);
    mesh(root, new THREE.TorusGeometry(Math.min(w, d) * 0.31, 0.012, 8, 32), accent,
      'sensor-status-ring', 0, h * 0.58, 0);
    mesh(root, new THREE.SphereGeometry(0.017, 10, 8), emissive('#d6fff8', 3),
      'sensor-status-led', w * 0.29, h * 0.62, d * 0.28);
    return root;
  }

  if (item.type === 'puzzle' || id.includes('console') || id.includes('relay') || item.type === 'relay') {
    const bodyH = h * 0.72;
    rounded(root, w, bodyH, d, shell, 'console-cabinet', 0, bodyH / 2, 0, 0.075);
    rounded(root, w * 0.9, 0.06, d * 0.9, trim, 'console-top-trim', 0, bodyH + 0.03, 0, 0.025);
    const screen = rounded(root, w * 0.57, h * 0.28, 0.045, metal('#1d2a32'), 'console-display-frame',
      0, bodyH + h * 0.2, -d * 0.18, 0.035);
    screen.rotation.x = -0.16;
    const glass = rounded(root, w * 0.46, h * 0.19, 0.012, emissive('#177b7d', 0.8),
      'console-display', 0, bodyH + h * 0.21, -d * 0.15, 0.018);
    glass.rotation.x = -0.16;
    for (let index = -1; index <= 1; index += 1) {
      mesh(root, new THREE.CylinderGeometry(0.035, 0.035, 0.026, 16), index === 0 ? accent : trim,
        `console-control-${index}`, index * w * 0.23, bodyH + 0.055, d * 0.23);
    }
    rounded(root, w * 0.75, 0.025, 0.018, emissive('#8effe9', 1.3), 'console-indicator',
      0, bodyH * 0.55, d * 0.508, 0.01);
    return root;
  }

  if (item.type === 'beam' || item.type === 'projector' || item.type === 'uv_lamp') {
    const pedestalHeight = Math.max(0.16, h * 0.26);
    rounded(root, w * 0.72, 0.1, d * 0.72, trim, 'projector-foot', 0, 0.05, 0, 0.04);
    mesh(root, new THREE.CylinderGeometry(Math.min(w, d) * 0.13, Math.min(w, d) * 0.2, pedestalHeight, 20),
      metal('#41525d'), 'projector-neck', 0, 0.1 + pedestalHeight / 2, 0);
    rounded(root, w * 0.82, Math.max(0.13, h * 0.5), d * 0.72, shell,
      'projector-head', 0, h * 0.65, 0, 0.08);
    mesh(root, new THREE.CircleGeometry(Math.min(w, d) * 0.21, 24), accent,
      'projector-aperture', 0, h * 0.65, d * 0.371);
    return root;
  }

  if (item.type === 'mag_lock' || item.type === 'switch') {
    rounded(root, w, h, d, shell, 'control-module-body', 0, h / 2, 0, 0.055);
    rounded(root, w * 0.46, h * 0.16, 0.02, emissive('#159d9b', 1.1), 'control-display', 0, h * 0.72, d * 0.51, 0.012);
    mesh(root, new THREE.CylinderGeometry(Math.min(w, d) * 0.14, Math.min(w, d) * 0.16, 0.035, 20), accent,
      'control-switch', 0, h * 0.4, d * 0.52);
    return root;
  }

  // Parameterized cabinet/panel assembly for catalogue modules without a dedicated shape yet.
  const footH = Math.max(0.05, h * 0.06);
  rounded(root, w * 0.86, footH, d * 0.86, metal('#536977'), 'module-foot', 0, footH / 2, 0, 0.035);
  rounded(root, w, h * 0.78, d, shell, 'module-housing', 0, footH + h * 0.39, 0, 0.075);
  rounded(root, w * 0.68, h * 0.12, 0.03, trim, 'module-panel-frame', 0, h * 0.67, d * 0.52, 0.022);
  rounded(root, w * 0.56, h * 0.075, 0.014, emissive('#147d7b', 0.65), 'module-panel-glass',
    0, h * 0.68, d * 0.545, 0.016);
  for (let index = -1; index <= 1; index += 1) {
    mesh(root, new THREE.SphereGeometry(0.018, 10, 8), accent,
      `module-status-${index}`, index * w * 0.24, h * 0.18, d * 0.515);
  }
  return root;
}

export interface PremiumViewportCallbacks {
  canEdit: () => boolean;
  onEmitterPress: () => void;
  onEscape?: () => void;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
}

function materialArray(material: THREE.Material | THREE.Material[]) {
  return Array.isArray(material) ? material : [material];
}

function disposeGroup(group: THREE.Group) {
  group.traverse(object => {
    const candidate = object as THREE.Object3D & { getRenderTarget?: () => THREE.WebGLRenderTarget };
    candidate.getRenderTarget?.().dispose();
    const renderable = object as THREE.Mesh;
    renderable.geometry?.dispose?.();
    if (renderable.material) materialArray(renderable.material).forEach(material => material.dispose());
  });
  group.clear();
}

/** A real-time presentation renderer. It consumes solver results, but never changes them. */
export class PremiumRoomViewport {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly environment: THREE.WebGLRenderTarget;
  private readonly roomRoot = new THREE.Group();
  private readonly rayVisuals: THREE.Object3D[] = [];
  private puzzleHinge?: THREE.Group;
  private doorFrameTime = 0;
  private readonly itemRoot = new THREE.Group();
  private readonly itemGroups = new Map<string, THREE.Group>();
  private readonly wallMaterials: Array<{ material: THREE.MeshPhysicalMaterial; side: string }> = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly dragHit = new THREE.Vector3();
  private room: WorldRoom | null = null;
  private trace: RayTraceResult | null = null;
  private selectedId: string | null = null;
  private currentSignature = '';
  private pulseMarker: THREE.Mesh | null = null;
  private visitor = false;
  private emitterPress?: { pointerId: number; id: string; x: number; y: number };
  private roomCameraId: string | null = null;
  private drag: { id: string; object: THREE.Group; offsetX: number; offsetZ: number; moved: boolean } | null = null;
  private readonly resizeObserver: ResizeObserver;
  private disposed = false;

  get perspective() { return this.visitor ? 'visitor' as const : 'architectural' as const; }

  constructor(private readonly canvas: HTMLCanvasElement, private readonly callbacks: PremiumViewportCallbacks) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.canvas.dataset.renderer = 'three-webgl';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    const environmentScene = new RoomEnvironment();
    this.environment = this.pmrem.fromScene(environmentScene, 0.035);
    environmentScene.traverse(object => {
      const renderable = object as THREE.Mesh;
      renderable.geometry?.dispose?.();
      if (renderable.material) materialArray(renderable.material).forEach(material => material.dispose());
    });
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.54;
    this.scene.background = new THREE.Color('#0a1118');
    this.scene.fog = new THREE.Fog('#0a1118', 17, 40);

    this.camera = new THREE.PerspectiveCamera(43, 1, 0.05, 90);
    this.camera.position.set(8.8, 6.6, -9.6);
    this.scene.add(new THREE.HemisphereLight('#d9efff', '#17222b', 1.15));
    const key = new THREE.DirectionalLight('#fff3d5', 2.4);
    key.position.set(-5, 11, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1536, 1536);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 35;
    key.shadow.bias = -0.00015;
    key.shadow.normalBias = 0.025;
    this.scene.add(key);
    const fill = new THREE.PointLight('#57d4e3', 12, 25, 2);
    fill.position.set(2, 3.5, -2);
    this.scene.add(fill);
    const rim = new THREE.PointLight('#db9d53', 8, 18, 2);
    rim.position.set(7, 2.5, -6);
    this.scene.add(rim);
    this.roomRoot.name = 'physical-room-shell';
    this.itemRoot.name = 'parametric-room-objects';
    this.scene.add(this.roomRoot, this.itemRoot);

    // Pointer listeners are registered before OrbitControls so a picked component can take the drag.
    this.canvas.addEventListener('pointerdown', this.pointerDown);
    this.canvas.addEventListener('pointermove', this.pointerMove);
    this.canvas.addEventListener('pointerup', this.pointerUp);
    this.canvas.addEventListener('pointercancel', this.pointerUp);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 2.3;
    this.controls.maxDistance = 26;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('change', this.updatePickTargets);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }

  private doorReleased = false;

  updateProject(room: WorldRoom, trace: RayTraceResult, selectedId: string | null, doorReleased: boolean, showBeam = true) {
    this.doorReleased = doorReleased;
    const signature = JSON.stringify({
      id: room.id, w: room.w, d: room.d, h: room.h, theme: room.theme,
      modules: room.modules, obstacles: room.obstacles, door: room.door,
      emergencyExit: room.emergencyExit, ray: room.ray, zones: room.zones, trace
    });
    this.room = room;
    this.trace = trace;
    if (signature !== this.currentSignature) {
      this.currentSignature = signature;
      this.rebuildScene();
    }
    for (const object of this.rayVisuals) object.visible = showBeam;
    this.canvas.dataset.beam = showBeam ? 'on' : 'off';
    this.setSelectedItem(selectedId);
    this.resize();
    this.render();
    this.canvas.dataset.ready = 'true';
  }

  setSelectedItem(id: string | null) {
    this.selectedId = id;
    for (const [itemId, group] of this.itemGroups) {
      const marker = group.userData.selectionMarker as THREE.Object3D | undefined;
      if (marker) marker.visible = itemId === id;
    }
    this.updatePickTargets();
  }

  setPulse(point: PlanPoint | null, height: number) {
    if (!this.pulseMarker) return;
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(height)) {
      this.pulseMarker.visible = false;
      return;
    }
    this.pulseMarker.position.set(point.x, height, -point.y);
    this.pulseMarker.visible = true;
  }

  floorAt(clientX: number, clientY: number) {
    if (!this.room) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.pointer.set((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const point = this.raycaster.ray.intersectPlane(floor, new THREE.Vector3());
    if (!point || point.x < 0 || point.x > this.room.w || -point.z < 0 || -point.z > this.room.d) return null;
    return { x: point.x, y: -point.z };
  }

  facePuzzleDoor() {
    if (!this.visitor || !this.room) return;
    const { door, w, d } = this.room;
    const x = door.wall === 'west' ? 0 : door.wall === 'east' ? w : door.offset;
    const z = door.wall === 'north' ? 0 : door.wall === 'south' ? -d : -door.offset;
    const direction = new THREE.Vector3(x - this.camera.position.x, 0, z - this.camera.position.z);
    if (direction.lengthSq() < 0.0001) return;
    this.controls.target.copy(this.camera.position).addScaledVector(direction.normalize(), 2);
    this.controls.update();
    this.render();
  }

  walkVisitor(forward: number, sideways: number) {
    if (!this.room || !this.visitor) return;
    const heading = this.controls.target.clone().sub(this.camera.position);
    heading.y = 0;
    if (heading.lengthSq() < 0.0001) return;
    heading.normalize();
    const right = new THREE.Vector3(-heading.z, 0, heading.x);
    const offset = heading.multiplyScalar(forward).addScaledVector(right, sideways);
    const next = this.camera.position.clone().add(offset);
    const step = visitorStep(this.room, { x: this.camera.position.x, y: -this.camera.position.z },
      { x: next.x, y: -next.z }, this.doorReleased && this.puzzleHinge?.rotation.y === Math.PI / 2,
      this.camera.position.y);
    if (step === 'blocked') return;
    this.camera.position.copy(next);
    this.controls.target.add(offset);
    if (step === 'escaped') this.callbacks.onEscape?.();
    this.controls.update();
    this.render();
  }

  setVisitorPerspective(enabled: boolean) {
    this.emitterPress = undefined;
    if (!this.room) return;
    this.visitor = enabled;
    this.canvas.dataset.perspective = enabled ? 'visitor' : 'architectural';
    const w = this.room.w;
    if (enabled) {
      const pose = visitorCameraPose(this.room);
      this.canvas.dataset.entryWall = pose.entryWall;
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
      this.controls.target.copy(pose.target);
      this.camera.position.copy(pose.position);
      this.controls.minDistance = 0.45;
      this.controls.maxDistance = 11;
      this.controls.enablePan = false;
    } else {
      this.setArchitecturalPerspective();
      return;
    }
    this.updateWallOpacity();
    this.controls.update();
    this.render();
  }

  setArchitecturalPerspective() {
    if (!this.room) return;
    this.visitor = false;
    this.canvas.dataset.perspective = 'architectural';
    this.camera.fov = 43;
    this.camera.updateProjectionMatrix();
    const { w, d, h } = this.room;
    this.controls.target.set(w / 2, h * 0.36, -d / 2);
    this.camera.position.set(w * 1.34, h * 1.72, -d * 1.48);
    this.controls.minDistance = 2.3;
    this.controls.maxDistance = Math.max(w, d) * 3.1;
    this.controls.enablePan = true;
    this.updateWallOpacity();
    this.controls.update();
    this.render();
  }

  rotateCamera(degrees: number) {
    if (!this.room) return;
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(degrees));
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.render();
  }

  setAutoRotate(enabled: boolean) {
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = 0.55;
  }

  resize() {
    if (this.disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    this.renderer.setSize(Math.round(rect.width), Math.round(rect.height), false);
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
    this.updatePickTargets();
    this.render();
  }

  render(force = true) {
    if (this.disposed || !this.room) return;
    let doorMoved = false;
    if (this.puzzleHinge) {
      const target = this.doorReleased ? Math.PI / 2 : 0;
      const angle = this.puzzleHinge.rotation.y;
      const now = performance.now();
      const step = Math.min(0.12, (now - this.doorFrameTime) / 1000) * 2.4;
      this.doorFrameTime = now;
      const next = angle + clamp(target - angle, -step, step);
      this.puzzleHinge.rotation.y = next;
      doorMoved = next !== angle;
      const state = next === 0 ? 'closed' : next === Math.PI / 2 ? 'open' : 'moving';
      if (this.canvas.dataset.puzzleDoor !== state) this.canvas.dataset.puzzleDoor = state;
    }
    const cameraChanged = this.controls.update();
    if (force || doorMoved || cameraChanged || this.pulseMarker?.visible) this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('pointerdown', this.pointerDown);
    this.canvas.removeEventListener('pointermove', this.pointerMove);
    this.canvas.removeEventListener('pointerup', this.pointerUp);
    this.canvas.removeEventListener('pointercancel', this.pointerUp);
    this.controls.removeEventListener('change', this.updatePickTargets);
    this.controls.dispose();
    disposeGroup(this.roomRoot);
    disposeGroup(this.itemRoot);
    this.rayVisuals.length = 0;
    this.scene.environment = null;
    this.environment.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    delete this.canvas.dataset.ready;
  }

  private rebuildScene() {
    if (!this.room || !this.trace) return;
    const room = this.room;
    const preserveCamera = this.roomCameraId === room.id;
    const cameraPosition = preserveCamera ? this.camera.position.clone() : null;
    const cameraTarget = preserveCamera ? this.controls.target.clone() : null;
    const cameraFov = this.camera.fov;
    const visitorPerspective = this.visitor;
    disposeGroup(this.roomRoot);
    disposeGroup(this.itemRoot);
    this.rayVisuals.length = 0;
    this.wallMaterials.length = 0;
    this.itemGroups.clear();
    this.pulseMarker = null;
    const colors: Record<string, string> = {
      lab: '#36434b', temple: '#62513d', cyber: '#202d3a', bio: '#334941', observatory: '#344053'
    };
    const floorMaterial = new THREE.MeshPhysicalMaterial({
      color: colors[room.theme] ?? colors.lab,
      roughness: 0.39,
      metalness: 0.15,
      clearcoat: 0.18,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.46
    });
    const floor = mesh(this.roomRoot, new THREE.PlaneGeometry(room.w, room.d), floorMaterial,
      'measured-room-floor', room.w / 2, 0, -room.d / 2);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.buildGrid(room);
    this.buildWalls(room);
    this.buildThreshold(room, 'door');
    this.buildThreshold(room, 'exit');
    this.buildZones(room);

    let firstReflector = false;
    for (const item of [...room.obstacles, ...room.modules]) {
      const asset = buildPremiumAsset(item);
      asset.userData.itemId = item.id;
      asset.userData.itemKind = item.kind;
      asset.userData.itemName = item.name;
      this.itemRoot.add(asset);
      this.itemGroups.set(item.id, asset);
      if (item.type === 'mirror' && !firstReflector) {
        this.makeLiveReflector(asset);
        firstReflector = true;
      }
    }
    this.buildRay(room, this.trace);
    const count = this.itemGroups.size;
    this.canvas.dataset.objectCount = String(count);
    this.canvas.dataset.traceTermination = this.trace.termination;
    this.canvas.dataset.reflectors = String(firstReflector ? 1 : 0);
    if (preserveCamera && cameraPosition && cameraTarget) {
      this.visitor = visitorPerspective;
      this.canvas.dataset.perspective = visitorPerspective ? 'visitor' : 'architectural';
      this.camera.position.copy(cameraPosition);
      this.camera.fov = cameraFov;
      this.camera.updateProjectionMatrix();
      this.controls.target.copy(cameraTarget);
      this.updateWallOpacity();
      this.controls.update();
    } else {
      this.setArchitecturalPerspective();
    }
    this.roomCameraId = room.id;
  }

  private buildGrid(room: WorldRoom) {
    const minor = new THREE.LineBasicMaterial({ color: '#a7c2ce', transparent: true, opacity: 0.11 });
    const major = new THREE.LineBasicMaterial({ color: '#b9d3de', transparent: true, opacity: 0.22 });
    for (let x = 0; x <= room.w + 1e-6; x += 0.5) {
      const isMajor = Math.abs(x - Math.round(x)) < 1e-6;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, 0.008, 0), new THREE.Vector3(x, 0.008, -room.d)]),
        isMajor ? major : minor
      );
      this.roomRoot.add(line);
    }
    for (let y = 0; y <= room.d + 1e-6; y += 0.5) {
      const isMajor = Math.abs(y - Math.round(y)) < 1e-6;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.008, -y), new THREE.Vector3(room.w, 0.008, -y)]),
        isMajor ? major : minor
      );
      this.roomRoot.add(line);
    }
  }

  private buildWalls(room: WorldRoom) {
    const wallPaint = new THREE.MeshPhysicalMaterial({
      color: '#667780',
      metalness: 0.2,
      roughness: 0.46,
      clearcoat: 0.15,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const sides = [
      { name: 'north', length: room.w, center: (a: number, b: number) => [((a + b) / 2), room.h / 2, -0.06] as const, size: (span: number) => [span, room.h, 0.12] as const },
      { name: 'south', length: room.w, center: (a: number, b: number) => [((a + b) / 2), room.h / 2, -room.d + 0.06] as const, size: (span: number) => [span, room.h, 0.12] as const },
      { name: 'west', length: room.d, center: (a: number, b: number) => [0.06, room.h / 2, -((a + b) / 2)] as const, size: (span: number) => [0.12, room.h, span] as const },
      { name: 'east', length: room.d, center: (a: number, b: number) => [room.w - 0.06, room.h / 2, -((a + b) / 2)] as const, size: (span: number) => [0.12, room.h, span] as const }
    ];
    const openings = [
      { wall: room.door.wall, offset: room.door.offset, width: room.door.width, height: room.door.height },
      { wall: room.emergencyExit.wall, offset: room.emergencyExit.offset, width: room.emergencyExit.width, height: room.emergencyExit.height }
    ];
    for (const side of sides) {
      const intervals = openings
        .filter(opening => opening.wall === side.name)
        .map(opening => ({
          start: clamp(opening.offset - opening.width / 2, 0, side.length),
          end: clamp(opening.offset + opening.width / 2, 0, side.length),
          height: clamp(opening.height, 0, room.h)
        }))
        .sort((a, b) => a.start - b.start);
      let cursor = 0;
      for (const interval of intervals) {
        if (interval.start > cursor) this.addWallSegment(side, cursor, interval.start, wallPaint);
        const top = room.h - interval.height;
        if (top > 0.02) this.addWallHeader(side, interval.start, interval.end, top, wallPaint);
        cursor = Math.max(cursor, interval.end);
      }
      if (cursor < side.length) this.addWallSegment(side, cursor, side.length, wallPaint);
    }
  }

  private addWallSegment(side: { name: string; center: (a: number, b: number) => readonly [number, number, number]; size: (span: number) => readonly [number, number, number] }, start: number, end: number, material: THREE.MeshPhysicalMaterial) {
    const span = end - start;
    if (span <= 0.03) return;
    const [x, y, z] = side.center(start, end);
    const [w, h, d] = side.size(span);
    const panel = mesh(this.roomRoot, new THREE.BoxGeometry(w, h, d), material.clone(), `${side.name}-wall-panel`, x, y, z);
    this.wallMaterials.push({ material: panel.material as THREE.MeshPhysicalMaterial, side: side.name });
  }

  private addWallHeader(side: { name: string; center: (a: number, b: number) => readonly [number, number, number]; size: (span: number) => readonly [number, number, number] }, start: number, end: number, topHeight: number, material: THREE.MeshPhysicalMaterial) {
    const span = end - start;
    if (span <= 0.03 || topHeight <= 0.02) return;
    const [x, , z] = side.center(start, end);
    const [w, , d] = side.size(span);
    const panel = mesh(this.roomRoot, new THREE.BoxGeometry(w, topHeight, d), material.clone(), `${side.name}-door-lintel`, x, topHeight / 2 + (this.room?.h ?? 3) - topHeight, z);
    this.wallMaterials.push({ material: panel.material as THREE.MeshPhysicalMaterial, side: side.name });
  }

  private buildThreshold(room: WorldRoom, which: 'door' | 'exit') {
    const config = which === 'door' ? room.door : room.emergencyExit;
    const width = config.width;
    const depth = 0.18;
    const accent = which === 'exit' ? emissive('#43f0aa', 1.7) : metal('#b0bdc3', 0.25);
    let x = 0;
    let z = 0;
    let geometry: THREE.BufferGeometry;
    if (config.wall === 'north' || config.wall === 'south') {
      x = config.offset;
      z = config.wall === 'north' ? -0.08 : -room.d + 0.08;
      geometry = new THREE.BoxGeometry(width, 0.025, depth);
    } else {
      x = config.wall === 'west' ? 0.08 : room.w - 0.08;
      z = -config.offset;
      geometry = new THREE.BoxGeometry(depth, 0.025, width);
    }
    mesh(this.roomRoot, geometry, accent, `${which}-threshold`, x, 0.015, z);
    if (which === 'door') {
      const frame = new THREE.Group();
      const orientation = { north: 0, west: -Math.PI / 2, south: Math.PI, east: Math.PI / 2 }[config.wall];
      frame.position.set(x - Math.cos(orientation) * width / 2, 0, z + Math.sin(orientation) * width / 2);
      frame.rotation.y = orientation;
      this.roomRoot.add(frame);
      this.puzzleHinge = new THREE.Group();
      frame.add(this.puzzleHinge);
      this.puzzleHinge.rotation.y = this.doorReleased ? Math.PI / 2 : 0;
      this.doorFrameTime = performance.now();
      const height = Math.min(room.h, config.height);
      mesh(this.puzzleHinge, new THREE.BoxGeometry(width * 0.98, height * 0.98, 0.045),
        metal('#50473c', 0.38), 'puzzle-door-leaf', width / 2, height / 2, 0);
      mesh(this.puzzleHinge, new THREE.BoxGeometry(width * 0.15, 0.035, 0.12),
        metal('#c3ac83', 0.3), 'puzzle-door-handle', width * 0.83, height * 0.48, 0);
    }
  }

  private buildZones(room: WorldRoom) {
    const zones = [
      { id: 'A', x: room.zones.ax, y: room.zones.ay },
      { id: 'B', x: room.zones.bx, y: room.zones.by },
      ...(room.zones.count === '3' ? [{ id: 'C', x: room.zones.cx, y: room.zones.cy }] : [])
    ];
    for (const zone of zones) {
      const hit = this.trace?.path.some(point => Math.hypot(point.x - zone.x, point.y - zone.y) <= room.zones.r) ?? false;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(room.zones.r * 0.84, room.zones.r, 40),
        new THREE.MeshStandardMaterial({
          color: hit ? '#8dffdf' : '#f3b453',
          emissive: hit ? '#25ddac' : '#e0a244',
          emissiveIntensity: hit ? 0.72 : 0.18,
          metalness: 0.34,
          roughness: 0.28,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.82
        })
      );
      ring.name = `sensor-zone-${zone.id}`;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(zone.x, 0.022, -zone.y);
      ring.receiveShadow = true;
      this.roomRoot.add(ring);
      this.rayVisuals.push(ring);
    }
  }

  private makeLiveReflector(asset: THREE.Group) {
    const pane = asset.getObjectByName('reflective-pane') as THREE.Mesh | null;
    if (!pane) return;
    const reflector = new Reflector(pane.geometry, {
      clipBias: 0.002,
      textureWidth: 384,
      textureHeight: 384,
      color: 0xa9c2ca,
      multisample: 0
    });
    reflector.name = 'live-scene-reflection';
    reflector.position.copy(pane.position);
    reflector.rotation.copy(pane.rotation);
    reflector.scale.copy(pane.scale);
    reflector.userData = { ...pane.userData, ...asset.userData };
    reflector.castShadow = false;
    reflector.receiveShadow = false;
    pane.parent?.remove(pane);
    materialArray(pane.material).forEach(material => material.dispose());
    asset.add(reflector);
  }

  private buildRay(room: WorldRoom, trace: RayTraceResult) {
    const height = clamp(finite(room.ray.z, 1), 0.12, Math.max(room.h - 0.1, 0.12));
    const points = mapPlanTraceToThree(trace.path, height);
    const source = new THREE.Group();
    source.name = 'laser-emitter';
    source.position.set(room.ray.x, height, -room.ray.y);
    mesh(source, new THREE.CylinderGeometry(0.055, 0.075, 0.18, 20), metal('#5d7681'), 'emitter-body', 0, 0, 0);
    this.rayVisuals.push(mesh(source, new THREE.SphereGeometry(0.038, 16, 12), emissive('#e6fff8', 4),
      'emitter-aperture', 0, 0.105, 0));
    this.roomRoot.add(source);
    if (points.length < 2) return;
    const aura = new THREE.MeshBasicMaterial({ color: trace.valid ? '#28f3da' : '#f4b94e', transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false });
    const core = new THREE.MeshBasicMaterial({ color: trace.valid ? '#d6fff9' : '#ffdd99', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
    for (let index = 1; index < points.length; index += 1) {
      const start = points[index - 1];
      const end = points[index];
      const delta = end.clone().sub(start);
      const length = delta.length();
      if (length < 0.001) continue;
      const center = start.clone().add(end).multiplyScalar(0.5);
      const glow = mesh(this.roomRoot, new THREE.CylinderGeometry(0.046, 0.046, length, 10, 1, true),
        aura, `solver-ray-aura-${index}`, center.x, center.y, center.z);
      const beam = mesh(this.roomRoot, new THREE.CylinderGeometry(0.008, 0.008, length, 8, 1, true),
        core, `solver-ray-core-${index}`, center.x, center.y, center.z);
      this.rayVisuals.push(glow, beam);
      const direction = delta.normalize();
      glow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      beam.quaternion.copy(glow.quaternion);
      glow.castShadow = beam.castShadow = false;
      glow.receiveShadow = beam.receiveShadow = false;
    }
    this.pulseMarker = mesh(this.roomRoot, new THREE.SphereGeometry(0.055, 18, 14), emissive('#c6fff5', 4.4),
      'live-test-pulse', points[0].x, points[0].y, points[0].z);
    this.pulseMarker.visible = false;
    const glow = new THREE.PointLight('#48ffe2', 1.7, 1.5, 2);
    this.pulseMarker.add(glow);
  }

  private updateWallOpacity() {
    for (const entry of this.wallMaterials) {
      const front = entry.side === 'south' || entry.side === 'east';
      const entryWall = this.room?.door.wall;
      const opacity = this.visitor
        ? (entry.side === entryWall ? 0.055 : 0.9)
        : (front ? 0.07 : 0.88);
      entry.material.opacity = opacity;
      entry.material.transparent = opacity < 0.98;
      entry.material.depthWrite = opacity >= 0.85;
      entry.material.needsUpdate = true;
    }
  }

  private setPointerFromEvent(event: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  private pickItem(event: PointerEvent) {
    this.setPointerFromEvent(event);
    const roots = [...this.itemGroups.values()];
    const hit = this.raycaster.intersectObjects(roots, true)[0];
    if (!hit) return;
    let object: THREE.Object3D | null = hit.object;
    while (object && !object.userData.itemId) object = object.parent;
    return object instanceof THREE.Group ? object : undefined;
  }

  private pointerDown = (event: PointerEvent) => {
    this.emitterPress = undefined;
    if (event.button !== 0 || !event.isPrimary || !this.room) return;
    const object = this.pickItem(event);
    if (!object) return;
    const id = String(object.userData.itemId);
    if (!this.callbacks.canEdit()) {
      const source = this.room.modules.find(item => item.id === id && item.type === 'beam');
      if (source && Math.abs(source.x - this.room.ray.x) <= source.w / 2 &&
          Math.abs(source.y - this.room.ray.y) <= source.d / 2) {
        this.emitterPress = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      }
      return;
    }
    this.selectedId = id;
    this.setSelectedItem(id);
    this.callbacks.onSelect(id);
    const height = finite(object.position.y);
    this.dragPlane.set(new THREE.Vector3(0, 1, 0), -height);
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) return;
    this.drag = {
      id,
      object,
      offsetX: this.dragHit.x - object.position.x,
      offsetZ: this.dragHit.z - object.position.z,
      moved: false
    };
    this.controls.enabled = false;
    this.canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  private pointerMove = (event: PointerEvent) => {
    const press = this.emitterPress;
    if (press && press.pointerId === event.pointerId &&
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) this.emitterPress = undefined;
    if (!this.drag) return;
    this.setPointerFromEvent(event);
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) return;
    const nextX = this.dragHit.x - this.drag.offsetX;
    const nextZ = this.dragHit.z - this.drag.offsetZ;
    this.drag.object.position.x = nextX;
    this.drag.object.position.z = nextZ;
    this.drag.moved = true;
    this.updatePickTargets();
    this.render();
  };

  private pointerUp = (event: PointerEvent) => {
    const press = this.emitterPress;
    this.emitterPress = undefined;
    if (press && event.type === 'pointerup' && event.pointerId === press.pointerId &&
        !this.callbacks.canEdit() && Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 5 &&
        this.pickItem(event)?.userData.itemId === press.id) this.callbacks.onEmitterPress();
    if (!this.drag) return;
    const drag = this.drag;
    this.drag = null;
    this.controls.enabled = true;
    if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
    if (drag.moved) this.callbacks.onMove(drag.id, drag.object.position.x, -drag.object.position.z);
    event.preventDefault();
  };

  private updatePickTargets = () => {
    if (!this.room || !this.camera || !this.renderer) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    // OrbitControls dispatches its change event before the renderer refreshes camera matrices.
    this.camera.updateMatrixWorld();
    const targets: Array<{ id: string; kind: string; x: number; y: number }> = [];
    for (const [id, group] of this.itemGroups) {
      const point = new THREE.Vector3(group.position.x, group.position.y + finite(group.userData.itemHeight, 1) * 0.58, group.position.z)
        .project(this.camera);
      if (point.z < -1 || point.z > 1) continue;
      targets.push({
        id,
        kind: String(group.userData.itemKind ?? 'module'),
        x: Math.round(rect.left + (point.x + 1) * rect.width / 2),
        y: Math.round(rect.top + (1 - point.y) * rect.height / 2)
      });
    }
    this.canvas.dataset.pickTargets = JSON.stringify(targets);
  };
}
