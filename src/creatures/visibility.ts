import { Box3, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, InstancedInterleavedBuffer, InterleavedBufferAttribute, Sphere, type Frustum } from 'three';

/** 頭から尾、ひげや脚、泳ぎでしなる分も含める。 */
export const GIRTH = 1.5;

const ball = new Sphere();

/** 一つの種・細かさの全パーツで、同じ順の行列と姿勢を共有する。 */
function drawList(first: InstancedMesh) {
  const matrix = first.instanceMatrix;
  const fields = Object.entries(first.geometry.attributes).filter(
    (entry): entry is [string, InstancedBufferAttribute] => entry[1] instanceof InstancedBufferAttribute,
  );
  // 表情、泳ぎ、背骨などを1匹分ずつ連続させ、パーツや属性ごとの再転送を避ける。
  const stride = fields.reduce((size, [, a]) => size + a.itemSize, 16);
  const pose = new InstancedInterleavedBuffer(new Float32Array(matrix.count * stride), stride);
  pose.setUsage(DynamicDrawUsage);
  let count = 0;
  return {
    bind(mesh: InstancedMesh) {
      // Three.js の WebGL は同名の geometry 属性を優先する。mesh.instanceMatrix は
      // 初回の境界球と次のコマ用に、全個体の配置のまま残す。
      mesh.geometry.setAttribute('instanceMatrix', new InterleavedBufferAttribute(pose, 16, 0));
      let offset = 16;
      for (const [name, a] of fields) {
        mesh.geometry.setAttribute(name, new InterleavedBufferAttribute(pose, a.itemSize, offset));
        offset += a.itemSize;
      }
    },
    select(view: Pick<Frustum, 'intersectsSphere'>) {
      count = 0;
      const m = matrix.array;
      let dest = 0;
      for (let i = 0; i < first.count; i++) {
        const offset = i * 16;
        ball.center.fromArray(m, offset + 12);
        ball.radius = GIRTH * Math.hypot(m[offset]!, m[offset + 1]!, m[offset + 2]!) + 0.02;
        ball.applyMatrix4(first.matrixWorld);
        if (!view.intersectsSphere(ball)) continue;
        count++;
        for (let k = 0; k < 16; k++) pose.array[dest++] = m[offset + k]!;
        for (let j = 0; j < fields.length; j++) {
          const a = fields[j]![1];
          const start = i * a.itemSize;
          for (let k = 0; k < a.itemSize; k++) pose.array[dest++] = a.array[start + k]!;
        }
      }
      if (!count) return;
      pose.clearUpdateRanges();
      pose.addUpdateRange(0, dest);
      pose.needsUpdate = true;
    },
    get count() { return count; },
  };
}

/**
 * 全パーツが同じ親の下にあり、同じ姿勢・個体数・表示状態で描かれる群れ専用。
 * 本体のリスト作成と描画の間に影を描くので、転送先を分けて互いに上書きしない。
 */
export function cullSchool(meshes: readonly InstancedMesh[]): void {
  const first = meshes[0]!;
  const matrix = first.instanceMatrix;
  const body = drawList(first);
  const caster = meshes.find(m => m.castShadow);
  const shadow = caster && drawList(caster);
  let cameraView: Pick<Frustum, 'intersectsSphere'>;
  for (const mesh of meshes) {
    body.bind(mesh);
    let total = 0;
    mesh.intersectsFrustum = view => {
      // ひれの重なり順を決める中心は、初回の全個体の配置から求めて固定する。
      if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      if (mesh === first) {
        cameraView = view;
        body.select(view);
      }
      return body.count > 0;
    };
    mesh.onBeforeRender = () => { total = mesh.count; mesh.count = body.count; };
    mesh.onAfterRender = () => { mesh.count = total; };
    if (!mesh.castShadow || !shadow) continue;

    const geometry = new BufferGeometry().setIndex(mesh.geometry.index);
    for (const [name, a] of Object.entries(mesh.geometry.attributes)) geometry.setAttribute(name, a);
    const depth = new InstancedMesh(geometry, mesh.material, 0);
    depth.instanceMatrix = matrix;
    depth.boundingBox = new Box3(); // 図鑑の大きさは本体だけで測る
    depth.customDepthMaterial = mesh.customDepthMaterial;
    depth.castShadow = true;
    mesh.castShadow = false;
    shadow.bind(depth);
    mesh.add(depth);

    depth.intersectsFrustum = view => {
      // カメラは親と同じ視錐台。影では Three.js が光源の視錐台を渡す。
      if (view === cameraView) return false;
      if (mesh === caster) shadow.select(view);
      depth.count = shadow.count;
      return depth.count > 0;
    };
  }
}
