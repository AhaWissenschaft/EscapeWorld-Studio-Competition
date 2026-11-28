/**
 * Warum existiert diese Datei?
 * Sie implementiert die räumliche 3D-/WebXR-Szene auf Basis von Three.js und `xrblocks` (`xb.Script`).
 *
 * Welches Problem löst sie?
 * Synchronisiert den aktuellen Escape-Raum (Raumhülle, zusammengesetzte 3D-Objekte für Spiegel/Konsole/Laser/Notausgang,
 * 3D-Laserstrahl-Röhren und Fluchtweg-Leitlinien) mit der immersiven WebXR-/Three.js-Darstellung.
 *
 * Welche Abhängigkeiten besitzt sie?
 * - `three`
 * - `xrblocks`
 * - `../types`
 * - `../data/catalog`
 */

import * as THREE from 'three';
import * as xb from 'xrblocks';
import type {
  FireSafetyAnalysis,
  GeometryIssue,
  RayTraceResult,
  WorldRoom,
  ZoneDetectionResult,
} from '../types';
import { THEMES } from '../data/catalog';

export class EscapeWorldXRScene extends xb.Script {
  private sceneRoot = new THREE.Group();
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private pointLight!: THREE.PointLight;
  private statusTitleText?: xb.UIText;
  private statusSubText?: xb.UIText;
  private hudCard?: xb.UICard;
  private isInitialized = false;
  private pendingSync: {
    room: WorldRoom;
    issues: GeometryIssue[];
    trace: RayTraceResult;
    zoneInfo: ZoneDetectionResult;
    fireAnalysis: FireSafetyAnalysis;
  } | null = null;

  init() {
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 2.2);
    this.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 2.4);
    this.dirLight.position.set(3, 6, 4);
    this.add(this.dirLight);

    this.pointLight = new THREE.PointLight(0x38bdf8, 2.5, 10);
    this.pointLight.position.set(0, 2.2, -1.8);
    this.add(this.pointLight);

    this.sceneRoot.position.set(0, 0.72, -1.55);
    this.sceneRoot.scale.setScalar(0.32);
    this.add(this.sceneRoot);

    this.statusTitleText = new xb.UIText({
      text: 'ESCAPE WORLD · XR ARCHITECT',
      style: { fontSize: 22, fontWeight: 'bold', textAlign: 'center', color: '#ffffff' },
    });
    this.statusSubText = new xb.UIText({
      text: 'Synchronisiere Raumgeometrie, Laser-Strahlenoptik & Fluchtwege…',
      style: { fontSize: 15, textAlign: 'center', opacity: 0.85, color: '#cbd5e1' },
    });

    this.hudCard = new xb.UICard({
      size: { width: 0.64, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 8,
        padding: 16,
        backgroundColor: 'rgba(11, 16, 27, 0.88)',
        borderRadius: 16,
      },
      children: [this.statusTitleText, this.statusSubText],
    });
    this.hudCard.position.set(0, 1.62, -1.35);
    this.add(this.hudCard);

    this.isInitialized = true;
    if (this.pendingSync) {
      this.syncRoomState(
        this.pendingSync.room,
        this.pendingSync.issues,
        this.pendingSync.trace,
        this.pendingSync.zoneInfo,
        this.pendingSync.fireAnalysis
      );
      this.pendingSync = null;
    }
  }

  public syncRoomState(
    room: WorldRoom,
    issues: GeometryIssue[],
    trace: RayTraceResult,
    zoneInfo: ZoneDetectionResult,
    fireAnalysis: FireSafetyAnalysis
  ) {
    if (!this.isInitialized) {
      this.pendingSync = { room, issues, trace, zoneInfo, fireAnalysis };
      return;
    }

    while (this.sceneRoot.children.length > 0) {
      const child = this.sceneRoot.children[0];
      this.sceneRoot.remove(child);
    }

    const theme = THEMES[room.theme] || THEMES.lab;
    const solved = Boolean(room.puzzleState?.active);
    const W = room.w;
    const D = room.d;
    const H = room.h;

    const toThree = (rx: number, ry: number, rz: number) =>
      new THREE.Vector3(rx - W / 2, rz, ry - D / 2);

    if (this.pointLight) {
      this.pointLight.color.set(solved ? 0x10b981 : theme.beam);
      this.pointLight.intensity = solved ? 3.8 : 2.2;
    }

    // 1. Floor & Wireframe Room Envelope
    const floorGroup = new THREE.Group();
    const floorSlab = new THREE.Mesh(
      new THREE.BoxGeometry(W, 0.06, D),
      new THREE.MeshStandardMaterial({
        color: solved ? 0x0f2922 : theme.floor,
        roughness: 0.75,
        metalness: 0.15,
      })
    );
    floorSlab.position.set(0, -0.03, 0);
    floorGroup.add(floorSlab);

    const gridHelper = new THREE.GridHelper(
      Math.max(W, D),
      Math.round(Math.max(W, D) * 2),
      0x334155,
      0x1e293b
    );
    gridHelper.position.y = 0.002;
    floorGroup.add(gridHelper);

    const envEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D));
    const envWire = new THREE.LineSegments(
      envEdges,
      new THREE.LineBasicMaterial({ color: solved ? 0x10b981 : 0x475569 })
    );
    envWire.position.set(0, H / 2, 0);
    floorGroup.add(envWire);
    this.sceneRoot.add(floorGroup);

    // 2. Main Door & Emergency Exit Assemblies
    const addPortalAssembly = (
      wall: 'south' | 'north' | 'west' | 'east',
      offset: number,
      width: number,
      height: number,
      isEmergency: boolean
    ) => {
      const group = new THREE.Group();
      const frameColor = isEmergency ? 0x10b981 : solved ? 0x10b981 : 0x38bdf8;
      const panelColor = isEmergency ? 0x059669 : solved ? 0x10b981 : 0x1e293b;

      const doorPanel = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, 0.06),
        new THREE.MeshStandardMaterial({
          color: panelColor,
          roughness: 0.4,
          metalness: 0.3,
          transparent: true,
          opacity: 0.82,
        })
      );
      doorPanel.position.y = height / 2;
      group.add(doorPanel);

      if (isEmergency) {
        const signMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.16, 0.08),
          new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x10b981,
            emissiveIntensity: 0.9,
          })
        );
        signMesh.position.set(0, height + 0.14, 0);
        group.add(signMesh);
      }

      if (wall === 'north') {
        group.position.copy(toThree(offset, 0, 0));
      } else if (wall === 'south') {
        group.position.copy(toThree(offset, D, 0));
      } else if (wall === 'west') {
        group.position.copy(toThree(0, offset, 0));
        group.rotation.y = Math.PI / 2;
      } else {
        group.position.copy(toThree(W, offset, 0));
        group.rotation.y = Math.PI / 2;
      }
      this.sceneRoot.add(group);
    };

    addPortalAssembly(room.door.wall, room.door.offset, room.door.width, room.door.height, false);
    addPortalAssembly(
      room.emergencyExit.wall,
      room.emergencyExit.offset,
      room.emergencyExit.width,
      room.emergencyExit.height,
      true
    );

    // 3. Modules & Mirrors (Composite 3D Objects)
    for (const m of room.modules) {
      const modGroup = new THREE.Group();
      if (m.type === 'mirror') {
        const stand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.14, m.h * 0.5, 16),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.3 })
        );
        stand.position.y = (m.h * 0.5) / 2;
        modGroup.add(stand);

        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(m.w, m.h * 0.65, Math.max(0.05, m.d)),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.35,
            metalness: 0.9,
            roughness: 0.1,
          })
        );
        plate.position.y = m.h * 0.62;
        plate.rotation.y = THREE.MathUtils.degToRad(-(m.angle || 0));
        modGroup.add(plate);
      } else {
        const baseMesh = new THREE.Mesh(
          new THREE.BoxGeometry(m.w, m.h * 0.8, m.d),
          new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.45, metalness: 0.25 })
        );
        baseMesh.position.y = (m.h * 0.8) / 2;
        modGroup.add(baseMesh);

        const capMesh = new THREE.Mesh(
          new THREE.BoxGeometry(m.w * 0.88, m.h * 0.2, m.d * 0.88),
          new THREE.MeshStandardMaterial({
            color: 0xa5b4fc,
            emissive: 0x312e81,
            emissiveIntensity: 0.4,
          })
        );
        capMesh.position.y = m.h * 0.9;
        modGroup.add(capMesh);
      }

      modGroup.position.copy(toThree(m.x, m.y, m.z || 0));
      this.sceneRoot.add(modGroup);
    }

    // 4. Obstacles
    for (const obs of room.obstacles) {
      const obsMesh = new THREE.Mesh(
        new THREE.BoxGeometry(obs.w, obs.h, obs.d),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6, metalness: 0.2 })
      );
      obsMesh.position.copy(toThree(obs.x, obs.y, (obs.z || 0) + obs.h / 2));
      this.sceneRoot.add(obsMesh);
    }

    // 5. Detector Zones
    for (const z of zoneInfo.results) {
      const zx = z.id === 'A' ? room.zones.ax : z.id === 'B' ? room.zones.bx : room.zones.cx;
      const zy = z.id === 'A' ? room.zones.ay : z.id === 'B' ? room.zones.by : room.zones.cy;
      const ringMesh = new THREE.Mesh(
        new THREE.TorusGeometry(room.zones.r, 0.03, 12, 32),
        new THREE.MeshStandardMaterial({
          color: z.hit ? 0x10b981 : 0xf59e0b,
          emissive: z.hit ? 0x10b981 : 0xd97706,
          emissiveIntensity: z.hit ? 0.85 : 0.35,
        })
      );
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.copy(toThree(zx, zy, 0.05));
      this.sceneRoot.add(ringMesh);
    }

    // 6. 3D Laser Beam Polyline
    const beamZ = room.ray.z || 1.0;
    if (trace.valid && trace.path.length >= 2) {
      for (let i = 0; i < trace.path.length - 1; i++) {
        const p1 = toThree(trace.path[i].x, trace.path[i].y, beamZ);
        const p2 = toThree(trace.path[i + 1].x, trace.path[i + 1].y, beamZ);
        const dist = p1.distanceTo(p2);
        if (dist > 0.01) {
          const mid = p1.clone().add(p2).multiplyScalar(0.5);
          const cyl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.025, dist, 12),
            new THREE.MeshBasicMaterial({ color: solved ? 0x34d399 : theme.beam })
          );
          cyl.position.copy(mid);
          cyl.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            p2.clone().sub(p1).normalize()
          );
          this.sceneRoot.add(cyl);
        }
      }
    }

    // 7. Escape Routes
    for (const route of fireAnalysis.routes) {
      if (route.path.length >= 2) {
        const pts = route.path.map((wp) => toThree(wp.x, wp.y, 0.04));
        const lineGeom = new THREE.BufferGeometry().setFromPoints(pts);
        const lineMat = new THREE.LineBasicMaterial({ color: 0x10b981 });
        this.sceneRoot.add(new THREE.Line(lineGeom, lineMat));
      }
    }

    if (this.statusTitleText && this.statusSubText) {
      this.statusTitleText.text = `${room.title.toUpperCase()} · ${solved ? 'PLANSIGNAL AKTIV' : 'BEREIT'}`;
      this.statusSubText.text = `Konflikte: ${issues.length} | Fluchtwege: ${fireAnalysis.overallStatus.toUpperCase()} (max ${fireAnalysis.maxPathLengthM}m) | Reflexionen: ${trace.hits.length}`;
    }
  }
}
