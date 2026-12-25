import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../config';
import { giveReach, thin } from './reach';

describe('遠くの草や小物の減らし方', () => {
  it('描くのをやめるのは、背丈が 0 になったものだけ', () => {
    const at = new THREE.Vector3();
    for (const [name, reach] of Object.entries(CONFIG.view.reach)) {
      const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.Material(), 300);
      giveReach(mesh, reach);
      const ends = mesh.geometry.getAttribute('aReach');
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
      // 並びの後ろほど近くで消えるので、省いた中の先頭だけを見ればよい
      for (let i = 1; i < 300; i++) expect(ends.getX(i)).toBeLessThanOrEqual(ends.getX(i - 1));
      for (let near = 0; near < 300; near += 5) {
        thin([mesh], at.set(20 + near, 0, 0), reach);
        if (mesh.count < 300) expect(ends.getX(mesh.count), `${name} ${near}`).toBeLessThanOrEqual(near + 1e-3);
        expect(mesh.visible).toBe(mesh.count > 0);
      }
      expect(mesh.count).toBe(0);
    }
  });
});
