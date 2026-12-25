import * as THREE from 'three';
import { LEVELS, WATER_AT } from '../../world/look/level';
import { GILL, JAW } from './form';
import type { BassMotion } from './motion';

const COUNT = 320;
/** 吸い込まれる粒が口に届くまでと、えらから出た水が消えるまでの秒数 */
const IN_TIME = 0.12;
const OUT_TIME = 0.75;
const SCALE_TIME = 1.5;

interface Body {
  readonly position: THREE.Vector3;
  readonly yaw: number;
  readonly pitch: number;
  /** 体長 / 10cm */
  readonly scale: number;
}

interface Grain {
  kind: 'in' | 'out' | null;
  age: number;
  life: number;
  size: number;
  shade: number;
  /** in は魚から見た出発点、out は水中での速さ */
  readonly way: THREE.Vector3;
}

/** 噛みつくときの水の動き。口の前の水を吸い込み、えらの後ろへ吐き出す */
export class Gulp {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly positions = new Float32Array(COUNT * 3);
  /** 大きさと濃さ */
  private readonly looks = new Float32Array(COUNT * 2);
  private readonly grains: Grain[] = Array.from({ length: COUNT }, () => (
    { kind: null, age: 0, life: 1, size: 0, shade: 0, way: new THREE.Vector3() }
  ));
  private next = 0;
  private owed = 0;
  private scales = 0;
  private readonly turn = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly mouth = new THREE.Vector3(0, JAW.y * 0.6, 0.5 - JAW.s * 0.45);
  private readonly at = new THREE.Vector3();

  constructor(glow: { value: number }) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aLook', new THREE.BufferAttribute(this.looks, 2).setUsage(THREE.DynamicDrawUsage));
    const uniforms = { uPixels: { value: 1 }, uGlow: glow, uLevels: LEVELS };
    const material = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aLook;
        uniform float uPixels;
        ${WATER_AT}
        varying float vShade;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vShade = aLook.y * exp(-pow(length(view.xyz) * 0.04, 2.0)) * step(position.y, waterAt(position.xz));
          gl_PointSize = clamp(uPixels * aLook.x * projectionMatrix[1][1] * 0.5 / max(-view.z, 0.1), 1.0, 64.0);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uGlow;
        varying float vShade;
        void main() {
          float edge = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
          if (vShade * edge < 0.004) discard;
          gl_FragColor = vec4(0.86, 1.0, 0.94, edge * vShade * mix(0.35, 1.0, uGlow));
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1;
    this.points.onBeforeRender = (renderer) => void (uniforms.uPixels.value = renderer.domElement.height);
  }

  /** 食べた獲物のうろこを、次に吐き出す水へ混ぜる */
  feed(amount: number): void {
    this.scales = amount;
  }

  /** 口の中の、獲物が消える所 */
  throatOf(body: Body, out: THREE.Vector3): THREE.Vector3 {
    return this.place(body, out.set(0, JAW.y * 0.7, 0.5 - JAW.s));
  }

  update(dt: number, body: Body, velocity: THREE.Vector3, motion: BassMotion, underwater: boolean): void {
    if (dt <= 0) return;
    if (underwater) this.pour(dt, body, velocity, motion);
    const slow = Math.exp(-4.5 * dt);
    this.grains.forEach((grain, i) => {
      if (!grain.kind) return;
      grain.age += dt;
      const t = grain.age / grain.life;
      if (t >= 1) {
        grain.kind = null;
        this.looks[i * 2 + 1] = 0;
        return;
      }
      if (grain.kind === 'in') {
        // 口に近いほど速く吸われる。魚と一緒に進むので、魚から見た位置で動かす
        this.at.lerpVectors(grain.way, this.mouth, t * t);
        this.place(body, this.at).toArray(this.positions, i * 3);
        this.looks[i * 2] = grain.size * (1 - 0.4 * t);
        this.looks[i * 2 + 1] = grain.shade * THREE.MathUtils.smoothstep(t, 0, 0.35) * (1 - THREE.MathUtils.smoothstep(t, 0.85, 1));
      } else {
        grain.way.multiplyScalar(slow);
        this.at.fromArray(this.positions, i * 3).addScaledVector(grain.way, dt).toArray(this.positions, i * 3);
        // 水の渦は広がりながら薄れる
        this.looks[i * 2] = grain.size * (1 + 1.6 * Math.sqrt(t));
        this.looks[i * 2 + 1] = grain.shade * (1 - t) ** 1.6;
      }
    });
    this.points.geometry.getAttribute('position').needsUpdate = true;
    this.points.geometry.getAttribute('aLook').needsUpdate = true;
  }

  private pour(dt: number, body: Body, velocity: THREE.Vector3, { intake, outflow }: BassMotion): void {
    const { scale } = body;
    this.owed += dt * (intake * 700 + outflow * 620);
    for (; this.owed >= 1; this.owed--) {
      const i = this.next;
      const grain = this.grains[i]!;
      this.next = (i + 1) % COUNT;
      grain.age = 0;
      if (intake > outflow) {
        // 口の前の、広がった筒から集まる
        const [angle, wide] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * 0.17];
        grain.kind = 'in';
        grain.life = IN_TIME * (0.7 + Math.random() * 0.6);
        grain.way.set(Math.cos(angle) * wide, this.mouth.y + Math.sin(angle) * wide, 0.56 + Math.random() * 0.28);
        Object.assign(grain, { size: 0.018 * scale, shade: 0.6 });
        this.place(body, this.at.copy(grain.way)).toArray(this.positions, i * 3);
        continue;
      }
      const side = Math.random() < 0.5 ? -1 : 1;
      const height = GILL.y - 0.02 + (Math.random() - 0.5) * 0.13;
      this.at.set(side * 0.092, height, 0.5 - GILL.s + 0.005);
      this.place(body, this.at).toArray(this.positions, i * 3);
      // えらぶたの縁から、斜め後ろへ押し出される
      const push = scale * outflow * (0.7 + Math.random() * 0.6);
      grain.kind = 'out';
      grain.way.set(side * 1.7, height * 5 - 0.2, -2.1).applyEuler(this.turn).multiplyScalar(push);
      grain.way.x += (Math.random() - 0.5) * scale * 0.7;
      grain.way.y += (Math.random() - 0.5) * scale * 0.7;
      grain.way.z += (Math.random() - 0.5) * scale * 0.7;
      grain.way.addScaledVector(velocity, 0.55);
      if (this.scales > 0 && Math.random() < 0.4) {
        this.scales--;
        Object.assign(grain, { life: SCALE_TIME * (0.7 + Math.random() * 0.6), size: 0.013 * scale ** 0.7, shade: 0.9 });
      } else {
        Object.assign(grain, { life: OUT_TIME * (0.6 + Math.random() * 0.7), size: (0.012 + Math.random() ** 3 * 0.05) * scale, shade: 0.26 });
      }
    }
  }

  /** 魚から見た位置を、水中の位置に直す */
  private place({ position, yaw, pitch, scale }: Body, at: THREE.Vector3): THREE.Vector3 {
    this.turn.set(-pitch, yaw, 0);
    return at.multiplyScalar(scale).applyEuler(this.turn).add(position);
  }
}
