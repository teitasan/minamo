import * as THREE from 'three';
import { checkBox } from './culling';
import { CONFIG } from '../../config';
import { LAND_SIGHT, WATER_SIGHT } from './optics';

/**
 * 遠くの草や小物の減らし方。急に現れたり消えたりして見えないよう、一つずつ決まった距離で、背丈を伸び縮みさせる。
 * 描く数を減らすのは、背丈が 0 になったものだけにする
 */
export type Reach = (typeof CONFIG.view.reach)[keyof typeof CONFIG.view.reach];

/** 見る位置。影を描くときも、太陽ではなくカメラからの距離で決めるため、別に渡す */
export type Eye = { value: THREE.Vector3 };

/** 背丈が伸びきる距離。消える距離に対する割合 */
const GROWN = 0.5;

/** 消える距離。並びの初めのものほど遠くまで残る。rank は 0〜1 */
const vanishAt = ({ whole, far }: Reach, rank: number) => THREE.MathUtils.lerp(far, whole, rank);

/** 見る位置に最も近い所が near のとき、描く必要のある割合。残りはすべて、背丈が 0 になっている */
export const shareWithin = ({ whole, far }: Reach, near: number): number => THREE.MathUtils.clamp((far - near) / (far - whole), 0, 1);

/** 頂点の中身を共有したまま、一つずつの性質だけを別に持てる形。区画の数だけ同じ形を写さずに済む */
export function borrow(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const own = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes)) own.setAttribute(name, attribute);
  own.setIndex(shape.index);
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  own.boundingSphere = shape.boundingSphere!.clone();
  return own;
}

/** 一つずつの消える距離を、形に持たせる */
export function giveReach(mesh: THREE.InstancedMesh, reach: Reach): void {
  const { count } = mesh.instanceMatrix;
  const ends = Float32Array.from({ length: count }, (_, i) => vanishAt(reach, i / count));
  mesh.geometry.setAttribute('aReach', new THREE.InstancedBufferAttribute(ends, 1));
}

export const REACH_HEAD = /* glsl */ `
attribute float aReach;
uniform vec3 uEye;
float standing() { return 1.0 - smoothstep(aReach * ${GROWN.toFixed(2)}, aReach, distance(instanceMatrix[3].xyz, uEye)); }
`;

/** 見える間だけ描くひとまとまり */
export interface Bed {
  readonly meshes: readonly THREE.Mesh[];
  readonly group?: THREE.Group;
  /** カメラから遠いものと、水の上か下かで要らないものを隠す */
  hide(at: THREE.Vector3, above: boolean): void;
}

/** 移動のたびに全水域を走査しない。再検索までに動ける距離を余分に残す。 */
const STEP = 24;
function nearby<T extends THREE.Mesh>(meshes: readonly T[], far: number) {
  const origin = new THREE.Vector3(Infinity, 0, 0);
  // 初回のシェーダー準備には全区画を含め、その後は近辺だけを Three.js に渡す。
  const group = new THREE.Group();
  if (meshes.length) group.add(...meshes);
  // 親も子も恒等行列で固定。子の行列更新のために毎コマ巡回する必要はない。
  group.updateMatrixWorld = () => {};
  const local: T[] = [];
  const around = (at: THREE.Vector3) => {
    if (origin.distanceToSquared(at) <= STEP * STEP) return local;
    origin.copy(at);
    local.length = 0;
    for (const mesh of meshes) {
      const sphere = mesh instanceof THREE.InstancedMesh ? mesh.boundingSphere! : mesh.geometry.boundingSphere!;
      if (sphere.distanceToPoint(at) <= far + STEP) local.push(mesh);
      else mesh.visible = false;
    }
    group.clear();
    if (local.length) group.add(...local);
    return local;
  };
  return { group, around };
}

/** 地面や岩のように、霧に溶けきるまで見えているもの */
export function lasting(meshes: readonly THREE.Mesh[]): Bed {
  for (const m of meshes) {
    if (m instanceof THREE.InstancedMesh) continue;
    checkBox(m);
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
  }
  const { group, around } = nearby(meshes, Math.max(LAND_SIGHT, WATER_SIGHT));
  return {
    meshes, group,
    hide(at, above) {
      const sight = above ? LAND_SIGHT : WATER_SIGHT;
      for (const m of around(at)) {
        const sphere = m instanceof THREE.InstancedMesh ? m.boundingSphere! : m.geometry.boundingSphere!;
        m.visible = sphere.distanceToPoint(at) < sight;
      }
    },
  };
}

/** 草と小物は、近くの区画だけ数を調整する。 */
export function thinning(meshes: readonly THREE.InstancedMesh[], reach: Reach, onShore = false): Bed {
  const { group, around } = nearby(meshes, reach.far);
  return {
    meshes, group,
    hide(at, above) {
      const local = around(at);
      if (onShore && !above) for (const m of local) m.visible = false;
      else thin(local, at, reach);
    },
  };
}

/** 描く数を、見る位置に合わせる */
export function thin(meshes: readonly THREE.InstancedMesh[], at: THREE.Vector3, reach: Reach): void {
  for (const m of meshes) {
    const share = shareWithin(reach, m.boundingSphere!.distanceToPoint(at));
    m.count = Math.ceil(m.instanceMatrix.count * share);
    m.visible = m.count > 0;
  }
}
