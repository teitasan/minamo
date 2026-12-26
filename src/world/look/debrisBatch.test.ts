import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cullDebris } from './debrisBatch';

function view(x: number, width: number) {
  const camera = new THREE.OrthographicCamera(-width, width, 1, -1, 0.1, 30);
  camera.position.set(x, 0, 10);
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

function setup() {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial(), 3);
  const ends = new THREE.InstancedBufferAttribute(new Float32Array([60, 50, 40]), 1);
  g.setAttribute('aReach', ends);
  [-8, 8, 0].forEach((x, i) => {
    const m = new THREE.Matrix4().makeScale(1, i === 1 ? -1 : 1, 1).setPosition(x, 0, 0);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, new THREE.Color(i, 0, 0));
  });
  mesh.computeBoundingSphere();
  const eye = new THREE.Vector3();
  cullDebris(mesh, eye);
  function draw(f: THREE.Frustum) {
    if (!mesh.intersectsFrustum(f)) return [];
    Reflect.apply(mesh.onBeforeRender, mesh, []);
    const rows = Array.from({ length: mesh.count }, (_, i) => [
      mesh.instanceMatrix.array[i * 16 + 12], mesh.instanceMatrix.array[i * 16 + 5],
      mesh.instanceColor!.getX(i), ends.getX(i),
    ]);
    Reflect.apply(mesh.onAfterRender, mesh, []);
    return rows;
  }
  return { mesh, eye, draw };
}

describe('水底の小物', () => {
  it('視野を往復しても順序、貝の裏返し、色、縮みきる距離を保つ', () => {
    const { mesh, draw } = setup();
    const all = [[-8, 1, 0, 60], [8, -1, 1, 50], [0, 1, 2, 40]];
    expect(draw(view(4, 5))).toEqual(all.slice(1));
    expect(mesh.count).toBe(3);
    const version = mesh.instanceMatrix.version;
    expect(draw(view(4, 5))).toEqual(all.slice(1));
    expect(mesh.instanceMatrix.version).toBe(version);
    expect(draw(view(-4, 5))).toEqual([all[0], all[2]]);
    expect(draw(view(0, 10))).toEqual(all);
  });

  it('区画ごとの個数を超えず、境界の小物と縮みきる前の小物を残す', () => {
    const { mesh, eye, draw } = setup();
    mesh.count = 2;
    expect(draw(view(0, 1))).toHaveLength(0);
    expect(draw(view(9.4, 1))).toHaveLength(1);
    eye.x = 58;
    expect(draw(view(8, 1))).toHaveLength(1);
    eye.x = 58.1;
    expect(draw(view(8, 1))).toHaveLength(0);
    mesh.count = 3;
    eye.x = 0;
    expect(draw(view(0, 1))).toEqual([[0, 1, 2, 40]]);
  });
});
