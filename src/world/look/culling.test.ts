import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../config';
import { checkBox, checkInstances, packPlants } from './culling';
import { giveReach, thinning } from './reach';

function view(x: number) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  camera.position.set(x, 0, 10);
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

function pair() {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 2);
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-10, 0, 0));
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(10, 0, 0));
  mesh.computeBoundingSphere();
  return mesh;
}

describe('景色の視野判定', () => {
  it('区画の隙間は描かず、別の向きから見える影の判定を残す', () => {
    const mesh = pair();
    checkInstances(mesh);
    expect(view(0).intersectsObject(mesh)).toBe(true);
    expect(mesh.intersectsFrustum(view(0))).toBe(false);
    expect(mesh.intersectsFrustum(view(10))).toBe(true);
    expect(mesh.count).toBe(2);
    mesh.count = 1;
    expect(mesh.intersectsFrustum(view(10))).toBe(false);
    expect(mesh.intersectsFrustum(view(-10))).toBe(true);
  });

  it('視野に入る小物がすべて縮みきったときだけ省く', () => {
    const mesh = pair();
    const eye = new THREE.Vector3();
    const reach = CONFIG.view.reach.stones;
    giveReach(mesh, reach);
    checkInstances(mesh, eye);
    eye.x = -10 - reach.far;
    expect(mesh.intersectsFrustum(view(-10))).toBe(true);
    eye.x -= 1;
    expect(mesh.intersectsFrustum(view(-10))).toBe(false);
  });

  it('草が揺れて視野に入る余地を残す', () => {
    const mesh = pair();
    const g = mesh.geometry;
    g.setAttribute('aStand', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(3), 3));
    checkInstances(mesh);
    expect(mesh.intersectsFrustum(view(7))).toBe(true);
  });

  it('薄い地形が視野を外れたときだけ隠す', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 20, 1));
    checkBox(mesh);
    expect(view(5).intersectsObject(mesh)).toBe(true);
    expect(mesh.intersectsFrustum(view(5))).toBe(false);
    expect(mesh.intersectsFrustum(view(1.5))).toBe(true);
  });

  it('近辺の再検索の境目や水上への移動で表示が欠けない', () => {
    const mesh = pair();
    const reach = CONFIG.view.reach.grass;
    const bed = thinning([mesh], reach, true);
    expect(mesh.parent).toBe(bed.group);
    const at = new THREE.Vector3();
    for (const x of [500, 478, 440, 275, 251, 227, 206, 182, 0, -400, 20]) {
      at.x = x;
      bed.hide(at, false);
      expect(mesh.visible).toBe(false);
      bed.hide(at, true);
      expect(mesh.visible).toBe(mesh.boundingSphere!.distanceToPoint(at) < reach.far);
      if (mesh.visible) expect(mesh.parent).toBe(bed.group);
      if (x === 500) expect(mesh.parent).toBeNull();
    }
  });
});

describe('植生の本体と影', () => {
  function plants() {
    const mesh = pair();
    const g = mesh.geometry;
    const n = g.getAttribute('position').count;
    g.setAttribute('aStand', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(3), 3));
    g.setAttribute('aBlade', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('aPlant', new THREE.InstancedBufferAttribute(new Float32Array([1, 0, 0, 2, 3, 0, 0, 4]), 4));
    g.setAttribute('aReach', new THREE.InstancedBufferAttribute(new Float32Array([50, 40]), 1));
    const sun = view(-10);
    const eye = new THREE.Vector3();
    const mover = new THREE.Vector4(100, 0, 0, 1);
    packPlants(mesh, eye, { view: sun, mover, soft: 1 });
    return { mesh, sun, eye, mover, depth: mesh.children[0] as THREE.InstancedMesh };
  }

  it('カメラ外の株の影を残し、影を描いても本体の配置や色、消える距離は変わらない', () => {
    const { mesh, sun, depth } = plants();
    expect(mesh.intersectsFrustum(view(10))).toBe(true);
    expect(depth.intersectsFrustum(view(10))).toBe(false);
    expect(depth.intersectsFrustum(sun)).toBe(true);
    expect(depth.count).toBe(1);
    expect(depth.instanceMatrix.array[12]).toBe(-10);
    expect(depth.geometry.getAttribute('aPlant').getX(0)).toBe(1);
    expect(mesh.instanceMatrix.array[12]).toBe(10);
    expect(mesh.geometry.getAttribute('aPlant').getX(0)).toBe(3);
    expect(mesh.geometry.getAttribute('aReach').getX(0)).toBe(40);
    const version = mesh.instanceMatrix.version;
    mesh.intersectsFrustum(view(10));
    expect(mesh.instanceMatrix.version).toBe(version);
    expect(mesh.intersectsFrustum(view(-10))).toBe(true);
    expect(mesh.instanceMatrix.array[12]).toBe(-10);
    expect(mesh.geometry.getAttribute('aReach').getX(0)).toBe(50);
  });

  it('魚が押し分けるときは揺れの余白を広げ、縮みきった影はカメラからの距離で省く', () => {
    const { mesh, sun, depth, eye, mover } = plants();
    expect(mesh.intersectsFrustum(view(7))).toBe(false);
    mover.x = 10;
    expect(mesh.intersectsFrustum(view(7))).toBe(true);
    eye.x = 40;
    expect(depth.intersectsFrustum(sun)).toBe(true);
    eye.x = 41;
    expect(depth.intersectsFrustum(sun)).toBe(false);
  });
});
