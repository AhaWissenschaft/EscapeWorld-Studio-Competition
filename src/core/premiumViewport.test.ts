import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildPremiumAsset, mapPlanTraceToThree, visitorCameraPose } from '../premiumViewport';
import type { StudioItem } from '../types';

test('parametric mirror asset preserves its measured envelope and reflective PBR surface', () => {
  const mirror: StudioItem = {
    kind: 'module', id: 'mirror-1', type: 'mirror', catalogId: 'cat-mirror-precision',
    name: 'Plane mirror', x: 3, y: 2, z: 0, w: 1.2, d: 0.12, h: 2, angle: 45
  };
  const model = buildPremiumAsset(mirror);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const materials: THREE.Material[] = [];
  model.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      if (Array.isArray(object.material)) materials.push(...object.material);
      else materials.push(object.material);
    }
  });

  assert.equal(model.userData.itemId, mirror.id);
  assert.ok(model.children.length >= 3, 'mirror has a pane, support and base');
  assert.ok(bounds.getSize(new THREE.Vector3()).y >= 1.95);
  assert.ok(materials.some((material) => material instanceof THREE.MeshPhysicalMaterial
    && material.metalness >= 0.85 && material.roughness <= 0.12));
});

test('mirror can be directly picked from either side using its true parametric envelope', () => {
  const mirror: StudioItem = {
    kind: 'module', id: 'mirror-pick', type: 'mirror', name: 'Two-sided pick mirror',
    x: 0, y: 0, z: 0, w: 1.2, d: 0.12, h: 2, angle: 0
  };
  const model = buildPremiumAsset(mirror);
  model.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 20);
  camera.position.set(0, 1, -3);
  camera.lookAt(0, 1, 0);
  camera.updateMatrixWorld(true);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const pick = raycaster.intersectObject(model, true)[0];
  assert.equal(pick?.object.name, 'direct-manipulation-pick-volume');
  const material = (pick?.object as THREE.Mesh).material as THREE.MeshBasicMaterial;
  assert.equal(material.visible, true);
  assert.equal(material.colorWrite, false);
  assert.equal(material.side, THREE.DoubleSide);
});

test('switch and sensor assets contain dimensional surfaces instead of a single placeholder block', () => {
  const sensor: StudioItem = {
    kind: 'module', id: 'sensor-a', type: 'photo_sensor', catalogId: 'cat-optical-sensor',
    name: 'Optical receiver', x: 2, y: 2, z: 0.7, w: 0.24, d: 0.2, h: 0.18, angle: 0
  };
  const model = buildPremiumAsset(sensor);
  let meshCount = 0;
  model.traverse((object) => { if (object instanceof THREE.Mesh) meshCount += 1; });
  assert.equal(model.userData.itemId, sensor.id);
  assert.ok(meshCount >= 4, `expected a base, housing, lens and active indicator; got ${meshCount}`);
});

test('material beam uses the exact deterministic plan trace coordinates at the source height', () => {
  const points = mapPlanTraceToThree([{ x: 2, y: 0.85 }, { x: 3, y: 1.5 }, { x: 4.2, y: 2.1 }], 1.4);
  assert.deepEqual(points.map(({ x, y, z }) => [x, y, z]), [
    [2, 1.4, -0.85], [3, 1.4, -1.5], [4.2, 1.4, -2.1]
  ]);
});

test('empty solver traces and non-finite source heights create no visual path', () => {
  assert.deepEqual(mapPlanTraceToThree([], 1.4), []);
  assert.deepEqual(mapPlanTraceToThree([{ x: 1, y: 2 }], Number.NaN), []);
});

test('degenerate imported dimensions stay bounded and leave a selectable envelope', () => {
  const imported: StudioItem = {
    kind: 'module', id: 'zero-sized-import', type: 'switch', name: 'Degenerate import',
    x: 0, y: 0, z: 0, w: 0, d: 0, h: 0, angle: 0
  };
  const model = buildPremiumAsset(imported);
  const pick = model.getObjectByName('direct-manipulation-pick-volume') as THREE.Mesh;
  const geometry = pick.geometry as THREE.BoxGeometry;
  assert.deepEqual([geometry.parameters.width, geometry.parameters.height, geometry.parameters.depth], [0.02, 0.02, 0.02]);
  assert.equal(pick.visible, true);
});

test('visitor camera starts just inside the actual entry wall and faces the measured room center', () => {
  const pose = visitorCameraPose({
    w: 6.4, d: 5.2, h: 3,
    door: { wall: 'west', offset: 1.8, width: 0.9, height: 2.1, depth: 0.12 }
  });
  assert.deepEqual(pose.position.toArray(), [1, 1.62, -1.8]);
  assert.deepEqual(pose.target.toArray(), [3.2, 1.45, -2.6]);
  assert.equal(pose.entryWall, 'west');
});
