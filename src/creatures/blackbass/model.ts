import * as THREE from 'three';
import { CONFIG } from '../../config';
import { castShade, reflectionAt, thinFilm, type WaterLight } from '../fish/light';
import { createSurroundings } from '../fish/sky';
import type { Stance } from '../shoal';
import { cullSchool } from '../visibility';
import { createBodyGeometry, createFinGeometry } from './form';
import { createBodyMaterial, createFinMaterial } from './material';
import type { BassMotion } from './motion';
import { paintSkin, type Skin } from './skin';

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

/** 主人公とその仲間のブラックバス。使い方は Shoal と同じで、体とひれの2回に分けて描く */
export class BlackBass {
  readonly group = new THREE.Group();
  private readonly body: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly fins: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly move: THREE.InstancedBufferAttribute;
  private readonly gear: THREE.InstancedBufferAttribute;
  private readonly curl: THREE.InstancedBufferAttribute;
  private readonly arch: THREE.InstancedBufferAttribute;
  private readonly dummy = new THREE.Object3D();
  private used = 0;

  constructor(parts: BassParts, private readonly light: WaterLight, private readonly capacity: number) {
    this.move = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.gear = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.curl = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    this.arch = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const own = (shape: THREE.BufferGeometry) => {
      const geometry = new THREE.BufferGeometry().setIndex(shape.index);
      for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
      return geometry.setAttribute('aMove', this.move).setAttribute('aGear', this.gear).setAttribute('aCurl', this.curl).setAttribute('aArch', this.arch);
    };
    const { skin, surroundings } = parts;
    this.body = new THREE.InstancedMesh(own(parts.body), createBodyMaterial(skin, surroundings, light), capacity);
    this.fins = new THREE.InstancedMesh(own(parts.fins), createFinMaterial(surroundings, light), capacity);
    this.fins.instanceMatrix = this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (const mesh of [this.body, this.fins]) {
      cullSchool(mesh);
      castShade(mesh, mesh.material);
    }
    this.group.add(this.body, this.fins);
    this.dummy.rotation.order = 'YXZ';
    this.setVisibility(1, false);
  }

  begin(): void {
    this.used = 0;
  }

  add(pose: Stance, motion: BassMotion): void {
    if (this.used >= this.capacity) return;
    const { dummy } = this;
    dummy.position.copy(pose.position);
    dummy.position.y -= motion.settle * pose.scale;
    dummy.rotation.set(-pose.pitch, pose.yaw, pose.roll);
    dummy.scale.setScalar(pose.scale);
    dummy.updateMatrix();
    this.body.setMatrixAt(this.used, dummy.matrix);
    const effort = THREE.MathUtils.lerp(pose.swimEffort, CONFIG.strike.sweep, motion.kick);
    this.move.setXYZW(this.used, pose.swimPhase + motion.stroke, effort, motion.bend, motion.mouth);
    this.gear.setXYZW(this.used, motion.spread, motion.beat, motion.gill, motion.throat);
    this.curl.setX(this.used, motion.curl);
    // 噛みつく位置とずれないように、頭は動かさず、胴と尾だけを曲げる
    this.arch.setXYZW(this.used, ...motion.arch);
    this.used++;
  }

  end(): void {
    this.body.count = this.fins.count = this.used;
    this.body.instanceMatrix.needsUpdate = this.move.needsUpdate = this.gear.needsUpdate = this.curl.needsUpdate = this.arch.needsUpdate = true;
    this.body.material.envMapIntensity = this.fins.material.envMapIntensity = reflectionAt(this.light);
  }

  /**
   * opacity が 1 未満なら透かす。overWater なら水面の手前に描く。
   * 水面は半透明なので、手前に描くには同じ半透明の組に入れて順番を後にする。
   */
  setVisibility(opacity: number, overWater: boolean): void {
    const transparent = opacity < 1 || overWater;
    const { body, fins } = this;
    for (const material of [body.material, fins.material]) {
      if (material.transparent !== transparent) material.needsUpdate = true;
      material.transparent = transparent;
      material.opacity = opacity;
    }
    thinFilm(fins.material, transparent);
    body.renderOrder = overWater ? 1 : 0;
    fins.renderOrder = overWater ? 2 : 0;
  }
}
