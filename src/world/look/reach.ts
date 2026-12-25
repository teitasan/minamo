import * as THREE from 'three';
import { CONFIG } from '../../config';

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

/** 描く数を、見る位置に合わせる */
export function thin(meshes: readonly THREE.InstancedMesh[], at: THREE.Vector3, reach: Reach): void {
  for (const m of meshes) {
    const share = shareWithin(reach, m.boundingSphere!.distanceToPoint(at));
    m.count = Math.ceil(m.instanceMatrix.count * share);
    m.visible = m.count > 0;
  }
}
