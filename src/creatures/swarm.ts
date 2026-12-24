import * as THREE from 'three';

/** 描画に渡す1匹分の姿勢 */
export interface SwarmPose {
  readonly position: THREE.Vector3;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  /** 体長 / 10cm */
  readonly scale: number;
  /** 体を波打たせる位相と、0（微動）〜1（全力）の強さ */
  readonly swimPhase: number;
  readonly swimEffort: number;
}

/**
 * 同じ形の生き物をまとめて一度で描く。
 * 頭から尾へ伝わる体の波は、頂点シェーダーで付ける。
 */
export class Swarm {
  readonly mesh: THREE.InstancedMesh;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly swim: THREE.InstancedBufferAttribute;
  private readonly dummy = new THREE.Object3D();
  private used = 0;

  /** sway は体の波の大きさ。0 なら波打たない */
  constructor(body: THREE.BufferGeometry, private readonly capacity: number, sway: number) {
    this.swim = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    this.swim.setUsage(THREE.DynamicDrawUsage);
    body.setAttribute('aSwim', this.swim);
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide });
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = `attribute vec2 aSwim;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float toTail = clamp(0.5 - transformed.z, 0.0, 1.0);
        transformed.x += sin(aSwim.x - toTail * 4.2) * (0.012 + toTail * toTail * mix(0.05, 0.19, aSwim.y)) * ${sway.toFixed(2)};`,
      );
    };
    this.material.customProgramCacheKey = () => `swarm-${sway}`;
    this.mesh = new THREE.InstancedMesh(body, this.material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 群れは広く散らばるので、まとめての画面外判定はしない
    this.mesh.frustumCulled = false;
    this.dummy.rotation.order = 'YXZ';
  }

  begin(): void {
    this.used = 0;
  }

  add(pose: SwarmPose): void {
    if (this.used >= this.capacity) return;
    const { dummy } = this;
    dummy.position.copy(pose.position);
    dummy.rotation.set(-pose.pitch, pose.yaw, pose.roll);
    dummy.scale.setScalar(pose.scale);
    dummy.updateMatrix();
    this.mesh.setMatrixAt(this.used, dummy.matrix);
    this.swim.setXY(this.used, pose.swimPhase, pose.swimEffort);
    this.used++;
  }

  end(): void {
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.swim.needsUpdate = true;
  }

  /**
   * opacity が 1 未満なら透かす。overWater なら水面の手前に描く。
   * 水面は半透明なので、手前に描くには同じ半透明の組に入れて順番を後にする。
   */
  setVisibility(opacity: number, overWater: boolean): void {
    const transparent = opacity < 1 || overWater;
    if (this.material.transparent !== transparent) this.material.needsUpdate = true;
    this.material.transparent = transparent;
    this.material.opacity = opacity;
    this.mesh.renderOrder = overWater ? 1 : 0;
  }
}
