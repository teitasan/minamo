import * as THREE from 'three';

// 末端の水域でも視野と消失距離の丸め誤差を吸収する。
const MARGIN = 0.02;

/**
 * 水底の小物は影を落とさず、本体を一度描く。区画間の描画順と区画内の順位を変えず、
 * 映り得るものだけ行列・色・消失距離を一緒に詰める。
 */
export function cullDebris(mesh: THREE.InstancedMesh, eye: THREE.Vector3): void {
  const geometry = mesh.geometry;
  const matrix = mesh.instanceMatrix;
  const color = mesh.instanceColor!;
  const reach = geometry.getAttribute('aReach') as THREE.InstancedBufferAttribute;
  // standing() が縮める先の原点まで含める。貝殻の上下反転も長さには影響しない。
  const shape = geometry.boundingSphere!.clone().expandByPoint(new THREE.Vector3());
  const sphere = new THREE.Sphere();
  const bounds = new Float32Array(mesh.count * 4);
  const transform = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, transform);
    sphere.copy(shape).applyMatrix4(transform);
    sphere.center.toArray(bounds, i * 4);
    bounds[i * 4 + 3] = sphere.radius + MARGIN;
  }
  let indices: Int32Array | undefined;
  // GPU に渡す属性は使い回し、初めて詰めるときに元の配列だけを退避する。
  let original = matrix;
  let colors = color;
  let ends = reach;
  for (const a of [matrix, color, reach]) a.setUsage(THREE.DynamicDrawUsage);
  let visible = 0;
  let total = 0;
  mesh.intersectsFrustum = view => {
    if (!view.intersectsObject(mesh)) return false;
    let changed = false;
    visible = 0;
    for (let i = 0; i < mesh.count; i++) {
      sphere.center.fromArray(original.array, i * 16 + 12);
      if (sphere.center.distanceToSquared(eye) > (ends.getX(i) + MARGIN) ** 2) continue;
      sphere.center.fromArray(bounds, i * 4);
      sphere.radius = bounds[i * 4 + 3]!;
      if (!view.intersectsSphere(sphere)) continue;
      const slot = visible++;
      if ((indices ? indices[slot] : slot) === i) continue;
      // 遠い区画や末尾を切るだけの区画には、転送用の複製を作らない。
      if (!indices) {
        indices = Int32Array.from({ length: matrix.count }, (_, k) => k);
        original = matrix.clone() as THREE.InstancedBufferAttribute;
        colors = color.clone() as THREE.InstancedBufferAttribute;
        ends = reach.clone() as THREE.InstancedBufferAttribute;
      }
      indices[slot] = i;
      matrix.copyAt(slot, original, i);
      color.copyAt(slot, colors, i);
      reach.copyAt(slot, ends, i);
      changed = true;
    }
    if (changed) {
      matrix.needsUpdate = true;
      color.needsUpdate = true;
      reach.needsUpdate = true;
    }
    return visible > 0;
  };
  // thin が算出した区画の個数は次の描画でも使う。
  mesh.onBeforeRender = () => { total = mesh.count; mesh.count = visible; };
  mesh.onAfterRender = () => { mesh.count = total; };
}
