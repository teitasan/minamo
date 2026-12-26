import * as THREE from 'three';

// ワールド座標が大きい下流でも、視野の境目で丸め誤差により消えないようにする。
const MARGIN = 0.02;

/** 動かない地形。球が視野にかかっていても、薄い水面や地面が丸ごと外れることがある。 */
export function checkBox(mesh: THREE.Mesh): void {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!.clone().expandByScalar(MARGIN);
  mesh.intersectsFrustum = (view) => view.intersectsObject(mesh) && view.intersectsBox(box);
}

function instanceBounds(mesh: THREE.InstancedMesh) {
  const shape = mesh.geometry;
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  const bounds = shape.boundingSphere!.clone().expandByPoint(new THREE.Vector3());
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
  return balls;
}

/**
 * 景色専用。親とメッシュの変換は恒等で、配置は固定。区画の球が視野にかかったときだけ
 * 中身を調べる。影の描画では Three.js が光源の視野を渡すので、画面外から届く影も残る。
 * count や並び順は変えず、一つでも映り得る所で判定を終える。
 */
export function checkInstances(mesh: THREE.InstancedMesh, eye?: THREE.Vector3): void {
  const balls = instanceBounds(mesh);
  const ends = mesh.geometry.getAttribute('aReach');
  const sphere = new THREE.Sphere();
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

export interface PlantShadow {
  /** Three.js が影の描画で渡す太陽の視錐台。行列が変わっても同じ参照を使う。 */
  readonly view: THREE.Frustum;
  readonly mover: THREE.Vector4;
  readonly soft: number;
}

/** 魚が届かない株には、流れと揺れだけを含む小さな球を使える。 */
function swayBounds(mesh: THREE.InstancedMesh, soft: number) {
  const p = mesh.geometry.getAttribute('position');
  const stand = mesh.geometry.getAttribute('aStand');
  const blade = mesh.geometry.getAttribute('aBlade');
  const plant = mesh.geometry.getAttribute('aPlant');
  let bottom = 0, top = 0, width = 0, base = 0, wave = 0;
  for (let i = 0; i < p.count; i++) {
    bottom = Math.min(bottom, p.getY(i));
    top = Math.max(top, p.getY(i));
    width = Math.max(width, Math.hypot(p.getX(i), p.getZ(i)));
    base = Math.max(base, Math.hypot(stand.getX(i), stand.getZ(i)));
    // swayVertex の swell と flutter の合計は各軸 0.145 以下。
    wave = Math.max(wave, Math.SQRT2 * 0.145 * Math.abs(0.6 + 0.7 * blade.getY(i)));
  }
  const bounds = new Float32Array(3 * mesh.count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    const scale = m.getMaxScaleOnAxis();
    const lean = Math.hypot(plant.getY(i), plant.getZ(i));
    // give <= rise * soft。倒れた頂点は根元より下に行かない。縮小中も含む。
    const bend = top * Math.min(0.92, (wave + lean) * soft);
    bounds[i * 3] = scale * base + MARGIN;
    bounds[i * 3 + 1] = scale * (top + bottom) / 2;
    bounds[i * 3 + 2] = scale * Math.hypot(width + bend, (top - bottom) / 2) + MARGIN;
  }
  return bounds;
}

/**
 * 区画内で映り得る株だけを元の順に詰める。Three.js は本体の描画リストを作った後、
 * 本体を描く前に影を描くので、両者の転送先は分ける。形の頂点と元の配置は共有する。
 */
export function packPlants(mesh: THREE.InstancedMesh, eye: THREE.Vector3, shadow?: PlantShadow): void {
  const balls = instanceBounds(mesh);
  const sphere = new THREE.Sphere();
  const matrix = mesh.instanceMatrix;
  const plant = mesh.geometry.getAttribute('aPlant') as THREE.InstancedBufferAttribute;
  const reach = mesh.geometry.getAttribute('aReach') as THREE.InstancedBufferAttribute;
  const source = [matrix, plant, reach];
  const capacity = mesh.count;
  const sway = shadow && swayBounds(mesh, shadow.soft);

  function configure(target: THREE.InstancedMesh, shade: boolean) {
    const attributes = source.map(a => {
      const copy = a.clone() as THREE.InstancedBufferAttribute;
      copy.setUsage(THREE.DynamicDrawUsage);
      return copy;
    });
    target.instanceMatrix = attributes[0]!;
    target.geometry.setAttribute('aPlant', attributes[1]!);
    target.geometry.setAttribute('aReach', attributes[2]!);
    const indices = Int32Array.from({ length: capacity }, (_, i) => i);
    let visible = 0;
    target.intersectsFrustum = view => {
      if (shade && view !== shadow?.view) return false;
      if (!view.intersectsObject(mesh)) return false;
      let changed = false;
      visible = 0;
      for (let i = 0; i < mesh.count; i++) {
        // 植生の境界球は根元中心。影の背丈もカメラからの距離で決まる。
        sphere.center.fromArray(balls, i * 4);
        if (sphere.center.distanceToSquared(eye) > (reach.getX(i) + MARGIN) ** 2) continue;
        sphere.radius = balls[i * 4 + 3]!;
        if (sway && shadow) {
          const { x, z, w } = shadow.mover;
          if ((sphere.center.x - x) ** 2 + (sphere.center.z - z) ** 2 > (w + sway[i * 3]!) ** 2) {
            sphere.center.y += sway[i * 3 + 1]!;
            sphere.radius = sway[i * 3 + 2]!;
          }
        }
        if (!view.intersectsSphere(sphere)) continue;
        if (indices[visible] !== i) {
          indices[visible] = i;
          for (let k = 0; k < attributes.length; k++) attributes[k]!.copyAt(visible, source[k]!, i);
          changed = true;
        }
        visible++;
      }
      if (changed) for (const a of attributes) a.needsUpdate = true;
      if (shade) target.count = visible;
      return visible > 0;
    };
    if (!shade) {
      // thin が決めた上限は影にも使う。本体を描く間だけ個数を絞る。
      let total = capacity;
      target.onBeforeRender = () => { total = target.count; target.count = visible; };
      target.onAfterRender = () => { target.count = total; };
    }
  }

  if (shadow) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, a);
    geometry.setIndex(mesh.geometry.index);
    const depth = new THREE.InstancedMesh(geometry, mesh.material, capacity);
    depth.matrixAutoUpdate = depth.matrixWorldAutoUpdate = false;
    depth.castShadow = true;
    depth.customDepthMaterial = mesh.customDepthMaterial;
    mesh.castShadow = false;
    mesh.add(depth);
    configure(depth, true);
  }
  configure(mesh, false);
}
