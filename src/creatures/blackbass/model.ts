import * as THREE from 'three';
import type { SwarmPose } from '../swarm';
import { createBodyGeometry, createFinGeometry } from './form';
import { createBodyMaterial, createFinMaterial, type WaterLight } from './material';
import type { BassMotion } from './motion';
import { paintSkin, type Skin } from './skin';
import { createSurroundings } from './sky';

/** 何匹でも使い回せる、形と絵 */
export interface BassParts {
  readonly body: THREE.BufferGeometry;
  readonly fins: THREE.BufferGeometry;
  readonly skin: Skin;
  readonly surroundings: THREE.Texture;
}

export function createBassParts(renderer: THREE.WebGLRenderer): BassParts {
  return {
    body: createBodyGeometry(),
    fins: createFinGeometry(),
    skin: paintSkin(renderer),
    surroundings: createSurroundings(renderer),
  };
}

/** 主人公とその仲間のブラックバス。使い方は Swarm と同じで、体とひれの2回に分けて描く */
export class BlackBass {
  readonly group = new THREE.Group();
  private readonly body: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly fins: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly move: THREE.InstancedBufferAttribute;
  private readonly gear: THREE.InstancedBufferAttribute;
  private readonly dummy = new THREE.Object3D();
  private used = 0;

  constructor(parts: BassParts, private readonly light: WaterLight, private readonly capacity: number) {
    this.move = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.gear = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const own = (shape: THREE.BufferGeometry) => {
      const geometry = new THREE.BufferGeometry().setIndex(shape.index);
      for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
      return geometry.setAttribute('aMove', this.move).setAttribute('aGear', this.gear);
    };
    const { skin, surroundings } = parts;
    this.body = new THREE.InstancedMesh(own(parts.body), createBodyMaterial(skin, surroundings, light), capacity);
    this.fins = new THREE.InstancedMesh(own(parts.fins), createFinMaterial(surroundings, light), capacity);
    this.fins.instanceMatrix = this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.body.frustumCulled = this.fins.frustumCulled = false;
    this.group.add(this.body, this.fins);
    this.dummy.rotation.order = 'YXZ';
    this.setVisibility(1, false);
  }

  begin(): void {
    this.used = 0;
  }

  add(pose: SwarmPose, motion: BassMotion): void {
    if (this.used >= this.capacity) return;
    const { dummy } = this;
    dummy.position.copy(pose.position);
    dummy.rotation.set(-pose.pitch, pose.yaw, pose.roll);
    dummy.scale.setScalar(pose.scale);
    dummy.updateMatrix();
    this.body.setMatrixAt(this.used, dummy.matrix);
    this.move.setXYZW(this.used, pose.swimPhase, pose.swimEffort, motion.bend, motion.mouth);
    this.gear.setXYZ(this.used, motion.spread, motion.beat, motion.gill);
    this.used++;
  }

  end(): void {
    this.body.count = this.fins.count = this.used;
    this.body.instanceMatrix.needsUpdate = this.move.needsUpdate = this.gear.needsUpdate = true;
    // 夜は、映り込む水面も暗い
    this.body.material.envMapIntensity = this.fins.material.envMapIntensity = 0.1 + 0.75 * this.light.glow.value;
  }

  /** opacity が 1 未満なら透かす。overWater なら水面の手前に描く（Swarm と同じ理由） */
  setVisibility(opacity: number, overWater: boolean): void {
    const transparent = opacity < 1 || overWater;
    const { body, fins } = this;
    for (const material of [body.material, fins.material]) {
      if (material.transparent !== transparent) material.needsUpdate = true;
      material.transparent = transparent;
      material.opacity = opacity;
    }
    // ひれの膜は、ふだんは画素の標本を間引いて透かす。重なる順を気にせずに済む。
    // 標本の間引きに使った透明度が画面に残ると背景が透けるので、書き込まない
    const thin = fins.material;
    thin.alphaToCoverage = !transparent;
    thin.blending = transparent ? THREE.NormalBlending : THREE.CustomBlending;
    thin.blendSrc = THREE.OneFactor;
    thin.blendDst = THREE.ZeroFactor;
    thin.blendSrcAlpha = THREE.ZeroFactor;
    thin.blendDstAlpha = THREE.OneFactor;
    body.renderOrder = overWater ? 1 : 0;
    fins.renderOrder = overWater ? 2 : 0;
  }
}
