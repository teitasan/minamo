import * as THREE from 'three';

// ワールド座標が大きい下流でも、視野の境目で丸め誤差により消えないようにする。
const MARGIN = 0.02;

/** 動かない地形。球が視野にかかっていても、薄い水面や地面が丸ごと外れることがある。 */
export function checkBox(mesh: THREE.Mesh): void {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!.clone().expandByScalar(MARGIN);
  mesh.intersectsFrustum = (view) => view.intersectsObject(mesh) && view.intersectsBox(box);
}

/**
 * 景色専用。親とメッシュの変換は恒等で、配置は固定。区画の球が視野にかかったときだけ
 * 中身を調べる。影の描画では Three.js が光源の視野を渡すので、画面外から届く影も残る。
 * count や並び順は変えず、一つでも映り得る所で判定を終える。
 */
export function checkInstances(mesh: THREE.InstancedMesh, eye?: THREE.Vector3): void {
  const shape = mesh.geometry;
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  const bounds = shape.boundingSphere!.clone().expandByPoint(new THREE.Vector3());
  const ends = shape.getAttribute('aReach');
  const stand = shape.getAttribute('aStand');
  if (stand) {
    // plants.ts の swayVertex は各頂点を横に最大 rise と high、下にもそれぞれ
    // 同じ高さ以内で動かす。根元中心の球にして、縮小中も押し分け中も含める。
    const p = shape.getAttribute('position');
    bounds.center.set(0, 0, 0);
    bounds.radius = 0;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), high = Math.max(0, stand.getY(i));
      const width = Math.hypot(p.getX(i), p.getZ(i)) + Math.max(0, y) + high;
      bounds.radius = Math.max(bounds.radius, Math.hypot(width, Math.abs(y) + high));
    }
  }
  const sphere = new THREE.Sphere();
  const matrix = new THREE.Matrix4();
  const balls = new Float32Array(mesh.count * 4);
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    sphere.copy(bounds).applyMatrix4(matrix);
    sphere.center.toArray(balls, i * 4);
    balls[i * 4 + 3] = sphere.radius + MARGIN;
  }
  const root = new THREE.Vector3();
  mesh.intersectsFrustum = (view) => {
    if (!view.intersectsObject(mesh)) return false;
    for (let i = 0; i < mesh.count; i++) {
      if (eye && ends) {
        root.fromArray(mesh.instanceMatrix.array, i * 16 + 12);
        if (root.distanceToSquared(eye) > (ends.getX(i) + MARGIN) ** 2) continue;
      }
      sphere.center.fromArray(balls, i * 4);
      sphere.radius = balls[i * 4 + 3]!;
      if (view.intersectsSphere(sphere)) return true;
    }
    return false;
  };
}
