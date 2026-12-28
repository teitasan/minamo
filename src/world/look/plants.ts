import * as THREE from 'three';
import { packPlants, type PlantShadow } from './culling';
import { CONFIG } from '../../config';
import { num } from '../../creatures/fish/glsl';
import { patch } from '../../creatures/fish/light';
import { surfaceFlow } from '../current';
import { seeded, type Layout, type WeedKind } from '../layout';
import { mouthBare, mouthInshore } from '../pond/mouth';
import { cliffAt, inshore } from '../pond/shape';
import { fbm } from '../noise';
import { floorHeight, waterAt } from '../terrain';
import { bendAt, halfAt, MAIN, pointAt, type Course } from '../river/course';
import { LAKE_BOX, LAKE_LEVEL, lakeInshore, marshAt } from '../lake/shape';
import { BROOK, CANAL, DRAIN } from '../river/branches';
import { OUTLET } from '../river/outlet';
import { SEA_BOX, SEA_LEVEL, seaInshore } from '../estuary/sea';
import { FARM_BOX, FARM_LEVEL, farmInshore, fieldInshore } from '../farm/shape';
import { RICE_STEP, rowsAt } from '../farm/place';
import { MARSH_BOX, MARSH_LEVEL, marshInshore } from '../marsh/shape';
import type { Box } from '../shoreline';
import { ISLES, LENGTH, RAVINE_END } from '../river/plan';
import { groundAt } from './floor';
import { glowUniforms, LEVEL_HEAD, NEAR_FADE, SCENE_LOOK, type Glow } from './ground';
import { PART_HEAD, type Mover } from './part';
import { borrow, giveReach, REACH_HEAD, thinning, type Bed, type Eye, type Reach } from './reach';

const { waterLevel } = CONFIG.world;
const { reach } = CONFIG.view;

/** 葉や茎を帯で組み立てる。色、横の位置（-1〜1）と透けやすさ、押しのけられるときの基準になる「立っている所」を頂点に持つ */
class Weaver {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly blade: number[] = [];
  private readonly stand: number[] = [];
  private readonly index: number[] = [];

  /**
   * 中心線に沿った帯。at は 0〜1 の位置での中心、横向き、幅の半分、色を返す。fold は、葉脈で二つに折れる深さ。
   * height は、茎に付く葉の付け根の高さ。葉は茎と一緒に動く。省くと、根元から生えて一枚ずつしなう葉になる
   */
  strip(steps: number, at: (t: number) => { p: THREE.Vector3; side: THREE.Vector3; half: number; color: THREE.Color }, sheer: number, fold = 0, height?: number): void {
    const across = fold === 0 ? 1 : 2;
    const first = this.position.length / 3;
    const next = new THREE.Vector3();
    const face = new THREE.Vector3();
    const middle = at(0.6).p.clone();
    for (let i = 0; i <= steps; i++) {
      const { p, side, half, color } = at(i / steps);
      const ahead = at(Math.min(1, i / steps + 0.01)).p;
      const behind = at(Math.max(0, i / steps - 0.01)).p;
      next.subVectors(ahead, behind).normalize();
      face.crossVectors(side, next).normalize();
      for (let k = 0; k <= across; k++) {
        const s = (k / across) * 2 - 1;
        const lift = fold * half * Math.abs(s);
        this.position.push(p.x + side.x * half * s + face.x * lift, p.y + side.y * half * s + face.y * lift, p.z + side.z * half * s + face.z * lift);
        // 縁ほど外を向かせ、丸みのある葉に見せる
        const n = face.clone().addScaledVector(side, s * 0.45).normalize();
        this.normal.push(n.x, n.y, n.z);
        this.color.push(color.r, color.g, color.b);
        this.blade.push(s, sheer);
        if (height === undefined) this.stand.push(middle.x, p.y, middle.z);
        else this.stand.push(0, height, 0);
        if (i < steps && k < across) {
          const a = first + i * (across + 1) + k;
          const b = a + across + 1;
          this.index.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
  }

  /** 丸い茎 */
  stem(steps: number, around: number, at: (t: number) => { p: THREE.Vector3; r: number; color: THREE.Color }): void {
    const first = this.position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const { p, r, color } = at(i / steps);
      for (let k = 0; k < around; k++) {
        const a = (k / around) * Math.PI * 2;
        this.position.push(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r);
        this.normal.push(Math.cos(a), 0, Math.sin(a));
        this.color.push(color.r, color.g, color.b);
        this.blade.push(0, 0);
        this.stand.push(0, p.y, 0);
        if (i < steps) {
          const [q, w] = [first + i * around + k, first + i * around + ((k + 1) % around)];
          this.index.push(q, q + around, w, w, q + around, w + around);
        }
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('aBlade', new THREE.Float32BufferAttribute(this.blade, 2));
    g.setAttribute('aStand', new THREE.Float32BufferAttribute(this.stand, 3));
    g.setIndex(this.index);
    return g;
  }
}

const tone = (hex: number) => new THREE.Color(hex);
const blendTone = (from: THREE.Color, to: THREE.Color, t: number) => from.clone().lerp(to, THREE.MathUtils.clamp(t, 0, 1));
const yawSide = (a: number) => new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
const yawAhead = (a: number) => new THREE.Vector3(Math.sin(a), 0, Math.cos(a));

/** セキショウモ。根元から束になって立ち上がる、細長いリボン状の葉。高さ 1 が 8 */
function ribbonTuft(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + random();
    const height = 8 * (0.45 + 0.55 * random());
    const out = 0.5 + random() * 1.3;
    const twist = (random() - 0.5) * 2.6;
    const [base, mid, tip] = [tone(0x8d9a5c), blendTone(tone(0x3d6b22), tone(0x5b8a2e), random()), blendTone(tone(0x6b8a35), tone(0x7a5f2c), random())];
    const old = random() < 0.16;
    w.strip(9, (t) => ({
      p: yawAhead(a).multiplyScalar(0.06 + out * t * t + 0.12 * Math.sin(t * 7 + i)).setY(height * (t - 0.05 * t * t * t)),
      side: yawSide(a + twist * t),
      half: 0.062 * (0.7 + 0.5 * Math.sin(Math.min(1, t * 1.15) * Math.PI)) * (t > 0.9 ? (1 - t) * 8 + 0.2 : 1),
      color: old ? blendTone(tone(0x6e5a30), tone(0x4a3a20), t) : t < 0.2 ? blendTone(base, mid, t * 5) : blendTone(mid, tip, (t - 0.55) * 2),
    }), 0.85);
  }
  return w.build();
}

/** ササバモ。長い茎に、波打つ細長い葉が互い違いに付く。高さ 1 が 11 */
function pondweedStem(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  const wave = random() * 6;
  const line = (t: number) => new THREE.Vector3(Math.sin(t * 5 + wave) * 0.28 * t, 11 * t, Math.cos(t * 4 + wave) * 0.28 * t);
  w.stem(12, 4, (t) => ({ p: line(t), r: 0.045 * (1 - 0.5 * t), color: blendTone(tone(0x5a4a26), tone(0x7a8a3a), t) }));
  const count = 19;
  for (let i = 0; i < count; i++) {
    const t = 0.1 + (0.9 * i) / count;
    const a = i * 2.5 + random() * 0.6;
    const root = line(t);
    const length = 1.55 * (0.75 + 0.35 * random()) * (t > 0.85 ? 0.75 : 1);
    const rise = 0.9 - 0.75 * random();
    const color = t > 0.86 ? blendTone(tone(0x8a5a28), tone(0x7f8a34), random()) : blendTone(tone(0x44641f), tone(0x6d8a30), random());
    const worn = blendTone(color, tone(0x5a4522), (1 - t) * 0.75);
    const ripple = random() * 6;
    w.strip(6, (s) => ({
      p: root.clone().addScaledVector(yawAhead(a), length * s * (1 - 0.12 * s)).add(new THREE.Vector3(0, length * (rise * s - 0.75 * s * s) + 0.05 * Math.sin(s * 11 + ripple), 0)),
      side: yawSide(a + 0.15 * Math.sin(s * 9 + ripple)),
      half: 0.15 * Math.sin(Math.PI * Math.min(1, 0.06 + s * 0.94) ** 0.8) ** 0.8 + 0.008,
      color: blendTone(worn, color, s),
    }), 1, 0.22, root.y);
  }
  return w.build();
}

/** マツモ。細かく分かれた針のような葉が、茎を輪になって取り巻く。高さ 1 が 6.5 */
function hornwortStem(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  const branch = (from: THREE.Vector3, lean: THREE.Vector3, height: number) => {
    const line = (t: number) => from.clone().addScaledVector(lean, height * t * t * 0.6).add(new THREE.Vector3(0, height * t, 0));
    w.stem(6, 3, (t) => ({ p: line(t), r: 0.035, color: tone(0x5f6a30) }));
    const whorls = Math.round(height * 3.6);
    for (let i = 0; i < whorls; i++) {
      // 先ほど節が詰まり、筆の穂のようになる
      const t = 1 - (1 - i / whorls) ** 1.35;
      const p = line(Math.max(0.03, t));
      const long = 0.62 * (0.8 + 0.3 * random()) * (t > 0.9 ? 0.7 : 1);
      const color = blendTone(tone(0x2f4a1a), tone(0x6f9a3a), t * 0.8 + random() * 0.2);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2 + i * 0.35;
        w.strip(2, (s) => ({
          p: p.clone().addScaledVector(yawAhead(a), long * s * (1 - 0.2 * s)).add(new THREE.Vector3(0, long * (0.12 + 0.55 * t) * s * s * 1.3, 0)),
          side: yawSide(a), half: 0.02 * (1.15 - s * 0.7), color,
        }), 0.7, 0, p.y);
      }
    }
  };
  branch(new THREE.Vector3(), yawAhead(random() * 6).multiplyScalar(0.25), 6.5);
  branch(new THREE.Vector3(0, 1.6, 0), yawAhead(random() * 6).multiplyScalar(0.75), 3.6);
  branch(new THREE.Vector3(0, 0.6, 0), yawAhead(random() * 6).multiplyScalar(0.9), 2.8);
  return w.build();
}

/** ヨシ。水底から水の上まで伸びる、節のある硬い茎。葉は水の上に付く。高さ 1 が 21 */
function reedStalk(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  const dead = seed % 4 === 3;
  const height = dead ? 9 + 5 * random() : 21;
  const lean = yawAhead(random() * 6).multiplyScalar(dead ? 2.2 : 0.8);
  const line = (t: number) => new THREE.Vector3(lean.x * t * t, height * t - 0.4, lean.z * t * t);
  const [low, high] = dead ? [tone(0x4a3c22), tone(0xa08a56)] : [tone(0x54502a), tone(0x7f9a42)];
  const nodes = height / 2.1;
  w.stem(Math.round(height * 1.1), 6, (t) => {
    const node = Math.exp(-(((t * nodes) % 1 - 0.5) ** 2) / 0.004);
    return { p: line(t), r: (dead ? 0.085 : 0.1) * (1 - 0.45 * t) * (1 + 0.22 * node), color: blendTone(blendTone(low, high, t * 2), tone(0x3a2e18), node * 0.6) };
  });
  // 水の中に残る、枯れた葉の鞘
  for (let i = 0; i < 3; i++) {
    const t = (1.5 + 1.8 * i) / height;
    const a = random() * 6;
    w.strip(4, (s) => ({ p: line(t).addScaledVector(yawAhead(a), 0.08 + 0.5 * s * s).add(new THREE.Vector3(0, 0.9 * s - 1.3 * s * s, 0)), side: yawSide(a), half: 0.09 * (1 - s * 0.9), color: blendTone(tone(0x6a5630), tone(0x8a7446), s) }), 0.6, 0, line(t).y);
  }
  if (dead) return w.build();
  for (let i = 0; i < 9; i++) {
    const t = 0.44 + (0.54 * i) / 9;
    const a = i * 2.9 + random();
    const long = 4.4 * (1 - 0.4 * (i / 9)) * (0.8 + 0.3 * random());
    const green = blendTone(tone(0x4c7a28), tone(0x86a544), random());
    w.strip(6, (s) => ({
      p: line(t).addScaledVector(yawAhead(a), long * s * 0.72).add(new THREE.Vector3(0, long * (0.85 * s - 0.75 * s * s), 0)),
      side: yawSide(a), half: 0.17 * Math.sin(Math.PI * (0.12 + 0.88 * s)) ** 0.7 + 0.004, color: green,
    }), 0.9, 0.3, line(t).y);
  }
  // 穂
  if (seed % 2 === 0) {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      w.strip(2, (s) => ({ p: line(0.95 + 0.05 * (i / 16)).addScaledVector(yawAhead(a), 0.75 * s).add(new THREE.Vector3(0, 0.95 * s - 0.75 * s * s, 0)), side: yawSide(a), half: 0.1 * (1 - s) + 0.01, color: tone(0x8a6a4a) }), 0.5, 0, height);
    }
  }
  return w.build();
}

/** 稲の一株。根元から何本も分かれ、葉の先が弓なりに垂れる。高さ 1 が 9.5 */
function riceHill(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + random();
    const root = yawAhead(a).multiplyScalar(0.08 + 0.26 * random());
    const height = 9.5 * (0.72 + 0.28 * random());
    const out = 0.5 + 0.9 * random();
    const line = (t: number) => root.clone().addScaledVector(yawAhead(a), out * t * t).setY(height * 0.72 * t - 0.2);
    const green = blendTone(tone(0x5c8a2a), tone(0x9ab84a), random());
    w.stem(3, 4, (t) => ({ p: line(t), r: 0.068 * (1 - 0.5 * t), color: blendTone(tone(0x8a8a4a), green, t * 2.2) }));
    // 茎の途中と先から出る葉
    for (const [at, long, turn] of [[0.45, 3.6, 0.5], [0.72, 4, -0.6], [1, 4.4, 0]] as const) {
      const way = a + turn + 0.4 * (random() - 0.5);
      const foot = line(at);
      w.strip(4, (s) => ({
        p: foot.clone().addScaledVector(yawAhead(way), long * 0.52 * s ** 1.3).add(new THREE.Vector3(0, long * (0.95 * s - 0.5 * s * s * s), 0)),
        side: yawSide(way), half: 0.13 * (1.05 - s) ** 0.6 + 0.004, color: blendTone(green, tone(0xb0c060), s * 0.5),
      }), 0.9, 0.2, foot.y);
    }
  }
  return w.build();
}

/** シャジクモやハリイのような、底を覆う短い草。高さ 1 が 1.1 */
function lawnTuft(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + random();
    const root = yawAhead(random() * 6.3).multiplyScalar(random() * 0.34);
    const height = 1.1 * (0.4 + 0.6 * random());
    const out = 0.2 + 0.45 * random();
    const color = blendTone(tone(0x3a5a1e), tone(0x7a9a3c), random());
    w.strip(3, (t) => ({
      p: root.clone().addScaledVector(yawAhead(a), out * t * t).setY(height * t * (1 - 0.18 * t)),
      side: yawSide(a), half: 0.03 * (1.1 - t), color: blendTone(blendTone(tone(0x4a4020), color, 0.4), color, t * 2),
    }), 0.8);
  }
  return w.build();
}

/** 岸の草。高さ 1 が 3.2 */
function grassTuft(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + random();
    const root = yawAhead(random() * 6.3).multiplyScalar(random() * 0.6);
    const height = 3.2 * (0.35 + 0.65 * random());
    const out = 0.5 + 1.5 * random();
    const color = blendTone(tone(0x4a7424), tone(0x8aa544), random());
    w.strip(4, (t) => ({
      p: root.clone().addScaledVector(yawAhead(a), out * t * t).setY(height * (t - 0.32 * t * t) * 1.2),
      side: yawSide(a), half: 0.075 * (1.05 - t), color: blendTone(tone(0x3a5a1e), color, t * 1.5),
    }), 0.9);
  }
  return w.build();
}

/** 岸の低木。枝先に葉が塊になって付く。半径がおよそ 3.4 */
function shrub(seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const w = new Weaver();
  for (let b = 0; b < 15; b++) {
    const a = b * 2.4 + random();
    const tip = yawAhead(a).multiplyScalar(0.6 + 2.4 * random()).setY(1.2 + 3 * random());
    w.stem(3, 3, (t) => ({ p: tip.clone().multiplyScalar(t), r: 0.09 * (1 - 0.7 * t), color: tone(0x4a3a26) }));
    const light = blendTone(tone(0x24421a), tone(0x55752c), 0.25 * random() + tip.y / 6);
    for (let i = 0; i < 26; i++) {
      const spread = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.9);
      const [yaw, rise, long] = [random() * 6.3, random() - 0.35, 0.55 + 0.35 * random()];
      const root = tip.clone().add(spread);
      const color = blendTone(light, tone(0x6f8a38), random() * 0.4);
      w.strip(2, (s) => ({
        p: root.clone().addScaledVector(yawAhead(yaw), long * s).add(new THREE.Vector3(0, long * (rise * s - 0.4 * s * s), 0)),
        side: yawSide(yaw), half: 0.2 * Math.sin(Math.PI * (0.08 + 0.9 * s)) + 0.01, color,
      }), 0.3, 0, root.y);
    }
  }
  return w.build();
}

/** 揺れ方。やわらかさ、根元からの高さで効き始める長さ */
type Sway = readonly [soft: number, stiff: number];
const SWAY: Readonly<Record<WeedKind | 'lawn' | 'grass' | 'shrub', Sway>> = {
  ribbon: [1, 1], pondweed: [0.8, 1.6], hornwort: [0.55, 1.4], reed: [0.05, 3], rice: [0.12, 3], lawn: [0.35, 0.4], grass: [0.3, 1], shrub: [0.06, 3],
};

/** 揺れ、流れにたなびき、通りかかった魚に押されてしなう */
const swayVertex = ([soft, stiff]: Sway) => /* glsl */ `
  #include <begin_vertex>
  {
    transformed *= standing();
    vec4 root = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 here = (instanceMatrix * vec4(transformed, 1.0)).xyz;
    float rise = max(0.0, here.y - root.y);
    float give = rise * rise / (rise + ${num(stiff)}) * ${num(soft)};
    float t = uTime, seed = aPlant.x;
    // 大きなうねりが池を渡っていき、葉ごとの細かな揺れが重なる
    vec2 swell = vec2(sin(t * 0.55 + root.x * 0.11 + root.z * 0.07 - rise * 0.18), cos(t * 0.43 + root.z * 0.12 - rise * 0.15)) * 0.10;
    vec2 flutter = vec2(sin(t * 1.35 + seed * 6.3 + rise * 0.75 + position.x * 2.0), cos(t * 1.1 + seed * 9.1 + rise * 0.65 + position.z * 2.0)) * 0.045;
    vec2 bend = (swell + flutter) * give * mix(0.6, 1.3, aBlade.y) + aPlant.yz * give;
    float far = length(bend);
    bend *= min(1.0, rise * 0.92 / max(far, 1e-3));
    // 葉の長さを変えずに、倒れた分だけ低くなる
    float drop = rise - sqrt(max(0.0, rise * rise - min(far * far, rise * rise * 0.85)));
    // 魚に押されるときは、葉の幅を変えないよう、立っている所の高さだけで動きを決める
    vec3 stand = (instanceMatrix * vec4(aStand * standing(), 1.0)).xyz;
    float high = max(0.0, stand.y - root.y);
    vec2 push = parting(stand, seed) * smoothstep(0.0, 2.2, high) * ${num(Math.min(1, soft * 1.4))};
    push *= min(1.0, high * 0.9 / max(length(push), 1e-3));
    drop += high - sqrt(max(0.0, high * high - dot(push, push)));
    bend += push;
    vec3 shift = vec3(bend.x, -drop, bend.y);
    transformed += transpose(mat3(instanceMatrix)) * shift / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
    vAt = here + shift;
  }`;

export interface PlantUniforms extends Glow {
  readonly mover: Mover;
  readonly eye: Eye;
}

/** 葉の材質。裏から当たった光を透かす */
function createLeafMaterial(kind: string, sway: Sway, { mover, eye, ...light }: PlantUniforms): readonly [look: THREE.MeshStandardMaterial, shade: THREE.MeshDepthMaterial] {
  const uniforms = { ...glowUniforms(light), uMover: mover.at, uPace: mover.pace, uHeading: mover.heading, uEye: eye };
  const head = `uniform float uTime;\nattribute vec2 aBlade;\nattribute vec3 aStand;\nattribute vec4 aPlant;\nvarying vec3 vAt;\n${PART_HEAD}${REACH_HEAD}`;
  const look = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62 });
  look.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${head}varying vec3 vUp;\nvarying vec2 vBlade;\nvarying vec2 vPlant;\n${LEVEL_HEAD}\n${patch(shader.vertexShader, [
      ['#include <begin_vertex>', `${swayVertex(sway)}\nvUp = normalize(mat3(instanceMatrix) * normal); vBlade = aBlade; vPlant = vec2(aPlant.w, vAt.y - instanceMatrix[3].y); vLevel = waterAt(instanceMatrix[3].xz);`],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\nvarying vec2 vBlade;\nvarying vec2 vPlant;\n${SCENE_LOOK}`],
      ['#include <color_fragment>', /* glsl */ `#include <color_fragment>
        ${NEAR_FADE}
        diffuseColor.rgb *= mix(vec3(0.72, 0.78, 0.8), vec3(1.28, 1.16, 0.95), vPlant.x);
        // 中央の葉脈と、付着した藻や泥の斑
        float rib = exp(-vBlade.x * vBlade.x * 60.0) * step(0.65, vBlade.y);
        diffuseColor.rgb *= 1.0 + rib * 0.35;
        float grime = smoothstep(0.5, 0.8, cloud(vAt.xz * 2.1 + vAt.y * 1.7)) * step(vAt.y, vLevel);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.11, 0.055), grime * 0.45);
        float shaded = mix(0.4, 1.0, smoothstep(0.0, 2.2, vPlant.y));
        diffuseColor.rgb *= shaded;`],
      ['#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // 裏から当たった光が、葉を透けて黄緑に光る
          float through = saturate(-dot(normal, directLight.direction)) * vBlade.y;
          reflectedLight.directDiffuse += directLight.color * through * BRDF_Lambert(diffuseColor.rgb * vec3(1.7, 1.75, 0.6));
        #endif
        reflectedLight.directDiffuse *= sunWeb(vAt);`],
    ]);
  };
  look.customProgramCacheKey = () => `leaf-${kind}`;
  const shade = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  shade.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${head}${patch(shader.vertexShader, [['#include <begin_vertex>', swayVertex(sway)]])}`;
  };
  shade.customProgramCacheKey = () => `leaf-shade-${kind}`;
  return [look, shade];
}

/** 一株の置き場所。lean は、流れにたなびく向きと強さ */
interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
  readonly lean: readonly [x: number, z: number];
}

/** 見えない所を描かずに済むよう、区画ごとにまとめて置く */
const PLOT = 34;

/** 置き場所を区画に分け、種類（形）ごとにまとめる */
export function plant(
  shapes: readonly THREE.BufferGeometry[], [look, shade]: readonly [THREE.Material, THREE.Material | null], spots: readonly Spot[], reach: Reach, eye: Eye,
  { shadow, onShore = false, plotSize = PLOT, varied = true }: {
    shadow?: PlantShadow;
    onShore?: boolean; plotSize?: number; varied?: boolean;
  } = {},
): Bed {
  const random = seeded(spots.length + 7);
  const o = new THREE.Object3D();
  const plots = new Map<string, Spot[]>();
  for (const s of spots) {
    const [px, pz] = [Math.floor(s.x / plotSize), Math.floor(s.z / plotSize)];
    // varied でなければ、一つの区画では一種類の形だけを使い、描く回数を抑える
    const key = `${px} ${pz} ${varied ? Math.floor(random() * shapes.length) : Math.abs(px * 7 + pz * 3) % shapes.length}`;
    const plot = plots.get(key);
    if (plot) plot.push(s);
    else plots.set(key, [s]);
  }
  const meshes = [...plots].map(([key, list]) => {
    // 遠くで間引いたときに、一か所だけ薄くならないよう、並びを混ぜておく
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    const geometry = borrow(shapes[Number(key.split(' ')[2])]!);
    const mesh = new THREE.InstancedMesh(geometry, look, list.length);
    const extra = new Float32Array(list.length * 4);
    list.forEach((s, i) => {
      o.position.set(s.x, s.y, s.z);
      o.rotation.set(0, s.yaw, 0);
      o.scale.setScalar(s.scale);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      extra.set([random(), s.lean[0], s.lean[1], random()], i * 4);
    });
    geometry.setAttribute('aPlant', new THREE.InstancedBufferAttribute(extra, 4));
    giveReach(mesh, reach);
    mesh.computeBoundingSphere();
    // 揺れて広がる分
    mesh.boundingSphere!.radius += 2;
    mesh.receiveShadow = true;
    if (shade) mesh.customDepthMaterial = shade;
    packPlants(mesh, eye.value, shadow);
    return mesh;
  });
  return thinning(meshes, reach, onShore);
}

const flow = new THREE.Vector3();
/** 流れにたなびく向き */
function leanAt(x: number, z: number, most: number): readonly [number, number] {
  surfaceFlow(x, z, flow).multiplyScalar(0.12);
  flow.clampLength(0, most);
  return [flow.x, flow.z];
}

/** 種類ごとの、茂る密さ（面積1あたりの株の数）と大きさ */
const HABIT: Readonly<Record<WeedKind, { readonly density: number; readonly scale: readonly [number, number] }>> = {
  ribbon: { density: 1.7, scale: [0.55, 1.15] },
  pondweed: { density: 1.5, scale: [0.6, 1.25] },
  hornwort: { density: 1.15, scale: [0.6, 1.2] },
  reed: { density: 1.05, scale: [0.85, 1.1] },
  // 稲は、密さではなく列の間で決める
  rice: { density: 0, scale: [0.82, 1.08] },
};

/** 稲の列の間と、列の中の株の間 */
const [ROWS, HILLS] = [3.3, 2.1];
/** 稲の植わる所の、升目一つ分。隣の升目と、列が途切れずにつながる */
function riceRows(x: number, z: number, random: () => number, [low, high]: readonly [number, number]): Spot[] {
  const spots: Spot[] = [];
  const angle = rowsAt(x, z);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const [u, v] = [x * c - z * s, x * s + z * c];
  const half = RICE_STEP / 2;
  for (let i = Math.floor((u - half * 1.5) / ROWS); i * ROWS < u + half * 1.5; i++) {
    for (let j = Math.floor((v - half * 1.5) / HILLS); j * HILLS < v + half * 1.5; j++) {
      const [ru, rv] = [i * ROWS, j * HILLS];
      const [px, pz] = [ru * c + rv * s, -ru * s + rv * c];
      if (px < x - half || px >= x + half || pz < z - half || pz >= z + half || fieldInshore(px, pz) < 10.5 || random() < 0.02) continue;
      const [ox, oz] = [px + (random() - 0.5) * 0.35, pz + (random() - 0.5) * 0.35];
      spots.push({ x: ox, y: floorHeight(ox, oz) - 0.1, z: oz, yaw: random() * 6.3, scale: low + (high - low) * random(), lean: [0, 0] });
    }
  }
  return spots;
}

export function createPlants(layout: Layout, uniforms: PlantUniforms, sun: THREE.Frustum): Bed[] {
  const random = seeded(11);
  const shapes: Readonly<Record<WeedKind, THREE.BufferGeometry[]>> = {
    ribbon: [1, 2, 3].map(ribbonTuft), pondweed: [1, 2, 3].map(pondweedStem), hornwort: [1, 2].map(hornwortStem), reed: [0, 1, 2, 3].map(reedStalk), rice: [1, 2, 3].map(riceHill),
  };
  const beds: Bed[] = [];
  for (const kind of Object.keys(HABIT) as WeedKind[]) {
    const { density, scale } = HABIT[kind];
    const spots: Spot[] = [];
    for (const patch of layout.weeds) {
      if (patch.kind !== kind) continue;
      if (kind === 'rice') {
        spots.push(...riceRows(patch.x, patch.z, random, scale));
        continue;
      }
      const count = Math.round(Math.PI * patch.radius ** 2 * density);
      for (let i = 0; i < count; i++) {
        const angle = random() * Math.PI * 2;
        const r = Math.sqrt(random()) * patch.radius;
        const [x, z] = [patch.x + Math.cos(angle) * r, patch.z + Math.sin(angle) * r];
        const y = floorHeight(x, z);
        // 縁ほど背が低い
        const size = (scale[0] + (scale[1] - scale[0]) * random()) * (kind === 'reed' ? 1 : 1.12 - 0.4 * (r / patch.radius) ** 2);
        const surface = waterAt(x, z);
        if (y > surface + (kind === 'reed' ? 1.2 : -2)) continue;
        // 水面に届く株は、水の中に収まる丈にする
        const room = (surface - 0.6 - y) / { ribbon: 8, pondweed: 11, hornwort: 6.5, reed: 0.01, rice: 0.01 }[kind];
        spots.push({ x, y: y - 0.1, z, yaw: random() * Math.PI * 2, scale: Math.min(size, kind === 'reed' ? size : room), lean: kind === 'reed' ? [0, 0] : leanAt(x, z, 0.55) });
      }
    }
    if (spots.length > 0) {
      const shadow = { view: sun, mover: uniforms.mover.at.value, soft: SWAY[kind][0] };
      beds.push(plant(shapes[kind], createLeafMaterial(kind, SWAY[kind], uniforms), spots, reach[kind], uniforms.eye, { shadow }));
    }
  }

  // 日の届く棚を覆う、短い草
  const lawn: Spot[] = [];
  for (let i = 0; i < 40000 && lawn.length < 6600; i++) {
    const [x, z] = [-60 + random() * 160, -60 + random() * 120];
    const y = floorHeight(x, z);
    const deep = waterLevel - y;
    if (deep < 1.6 || deep > 17 || (inshore(x, z) < 1 && mouthInshore(x, z) < 2) || cliffAt(x, z) > 0.3) continue;
    const g = groundAt(x, z);
    const thick = fbm(x * 0.12, z * 0.12, 3, 200) * 1.5 + 0.25 - g.gravel * 0.7 - g.rock - g.litter * 0.35 - Math.max(0, deep - 10) * 0.07;
    if (random() > thick) continue;
    lawn.push({ x, y: y - 0.05, z, yaw: random() * 6.3, scale: 0.6 + 0.8 * random() * Math.min(1.3, 0.6 + thick), lean: leanAt(x, z, 0.4) });
  }
  beds.push(plant([1, 2, 3].map(lawnTuft), [createLeafMaterial('lawn', SWAY.lawn, uniforms)[0], null], lawn, reach.lawn, uniforms.eye));

  beds.push(...createRiverPlants(uniforms));

  // 岸の草。水ぎわほど茂る
  const grass: Spot[] = [];
  for (let i = 0; i < 30000 && grass.length < 3600; i++) {
    const [x, z] = [-62 + random() * 126, -62 + random() * 124];
    const y = floorHeight(x, z);
    if (y < waterLevel + 0.2 || y > waterLevel + 15 || random() > 1.15 - (y - waterLevel) * 0.06 - mouthBare(x, z) * 0.75) continue;
    grass.push({ x, y: y - 0.1, z, yaw: random() * 6.3, scale: 0.6 + 0.9 * random(), lean: [0, 0] });
  }
  beds.push(plant([1, 2, 3].map(grassTuft), [createLeafMaterial('grass', SWAY.grass, uniforms)[0], null], grass, reach.grass, uniforms.eye, { onShore: true }));
  // 土手を覆う低木。水ぎわの草の後ろから、斜面の上まで
  const shrubs: Spot[] = [];
  for (let i = 0; i < 9000 && shrubs.length < 520; i++) {
    const [x, z] = [-62 + random() * 126, -62 + random() * 124];
    const y = floorHeight(x, z);
    if (y < waterLevel + 2.2 || y > waterLevel + 27 || cliffAt(x, z) * random() > 0.35) continue;
    if (shrubs.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 + (s.y - y) ** 2 < 7)) continue;
    shrubs.push({ x, y: y - 0.4, z, yaw: random() * 6.3, scale: 0.7 + 0.8 * random(), lean: [0, 0] });
  }
  beds.push(plant([1, 2, 3].map(shrub), [createLeafMaterial('shrub', SWAY.shrub, uniforms)[0], null], shrubs, reach.shrub, uniforms.eye, { onShore: true }));
  return beds;
}

/** 川と湖の底と岸の、短い草と草木 */
function createRiverPlants(uniforms: PlantUniforms): Bed[] {
  const random = seeded(23);
  const between = (min: number, max: number) => min + (max - min) * random();
  /** 岸から out だけ離れた所（負なら水の中） */
  const beside = (out: number, course: Course) => {
    const s = between(6, course.plan.length - 24);
    const side = random() < 0.5 ? -1 : 1;
    // 池の岬では、その先を岸として測る
    const half = course.halfAt(s);
    const n = side * (half - course.outAt(s, side * half) + out);
    const [x, z] = course.pointAt(s, n);
    return { s, n, x, z };
  };
  const spot = (x: number, y: number, z: number, scale: number, lean: readonly [number, number] = [0, 0]): Spot => ({ x, y, z, yaw: random() * 6.3, scale, lean });

  // 日の届く、流れの緩い浅場を覆う短い草。渓流には生えない
  const lawn: Spot[] = [];
  const sprout = (x: number, z: number, want: number) => {
    const y = floorHeight(x, z);
    const deep = waterAt(x, z) - y;
    if (deep < 1.4 || deep > 13) return;
    const g = groundAt(x, z, y);
    const thick = fbm(x * 0.1, z * 0.1, 3, 210) * 1.5 + want - g.gravel * 1.1 - g.rock - g.litter * 0.3 - Math.max(0, deep - 7) * 0.08;
    if (random() > thick) return;
    lawn.push(spot(x, y - 0.05, z, 0.6 + 0.8 * random() * Math.min(1.3, 0.6 + thick), leanAt(x, z, 0.5)));
  };
  for (let i = 0; i < 157000 && lawn.length < 35000; i++) {
    const s = between(RAVINE_END[1], LENGTH - 30);
    const bend = bendAt(s);
    // 曲がりの内側の、砂のたまる浅場に多い
    const side = Math.abs(bend) > 0.2 && random() < 0.8 ? -Math.sign(bend) : random() < 0.5 ? -1 : 1;
    const [x, z] = pointAt(s, side * halfAt(s) * (1 - 0.75 * random() ** 1.4));
    sprout(x, z, 0.2);
  }
  for (let i = 0; i < 9000; i++) {
    const s = between(20, OUTLET.plan.length - 10);
    sprout(...OUTLET.pointAt(s, between(-1, 1) * OUTLET.halfAt(s)), 0.35);
  }
  for (let i = 0; i < 2600; i++) {
    const s = between(120, BROOK.plan.length - 10);
    sprout(...BROOK.pointAt(s, between(-1, 1) * BROOK.halfAt(s)), 0.3);
  }
  /** 囲まれた水のまわりの、水ぎわから沖へ near〜far の帯の中の一点。外れたら null */
  const waterside = ({ minX, maxX, minZ, maxZ }: Box, inshore: (x: number, z: number) => number, wide = 0) => (near: number, far: number): readonly [number, number] | null => {
    const [x, z] = [between(minX - wide, maxX + wide), between(minZ - wide, maxZ + wide)];
    const d = inshore(x, z);
    return d > near && d < far ? [x, z] : null;
  };
  const lakeside = waterside(LAKE_BOX, lakeInshore);
  const [marshside, farmside, seaside] = [waterside(MARSH_BOX, marshInshore), waterside(FARM_BOX, farmInshore), waterside(SEA_BOX, seaInshore)];
  for (let i = 0; i < 60000; i++) {
    const at = lakeside(1, 45);
    if (at) sprout(...at, 0.3 + marshAt(...at) * 0.4);
  }

  // 岸の草。水ぎわほど茂り、砂州の先と渓流の岩場では少ない
  const grass: Spot[] = [];
  const verdure = (course: Course) => {
    const out = 0.3 + 24 * random() ** 1.6;
    const { s, n, x, z } = beside(out, course);
    const [y, surface] = [floorHeight(x, z), waterAt(x, z)];
    if (y < surface + 0.2 || y > surface + 20) return;
    if (random() > 1.1 - out * 0.02 - course.barAt(s, n, out) * smoothEdge(out) - course.shareAt(s)[0] * 0.35) return;
    grass.push(spot(x, y - 0.1, z, 0.6 + 0.9 * random()));
  };
  for (let i = 0; i < 132000 && grass.length < 43500; i++) verdure(MAIN);
  for (let i = 0; i < 10000; i++) verdure(OUTLET);
  for (let i = 0; i < 5200; i++) verdure(BROOK);
  for (let i = 0; i < 4200; i++) verdure(CANAL);
  for (let i = 0; i < 3400; i++) verdure(DRAIN);
  // 沼と田のまわりの草と、砂丘の草
  for (const [tries, side, near, level, thick] of [[17000, marshside, -24, MARSH_LEVEL, 0.95], [17000, farmside, -26, FARM_LEVEL, 0.85]] as const) {
    for (let i = 0; i < tries; i++) {
      const at = side(near, -0.3);
      if (!at || Math.abs(waterAt(...at) - level) > 0.02) continue;
      const high = floorHeight(...at) - level;
      if (high > 0.2 && high < 20 && random() < thick - high * 0.03) grass.push(spot(at[0], high + level - 0.1, at[1], 0.6 + 0.9 * random()));
    }
  }
  for (let i = 0; i < 26000; i++) {
    const at = seaside(-104, -40);
    if (!at || random() > 0.35 + fbm(at[0] * 0.05, at[1] * 0.05, 2, 213) * 1.2) continue;
    const y = floorHeight(...at);
    if (y > SEA_LEVEL + 2.6 && y > waterAt(...at) + 0.6 && y < SEA_LEVEL + 34) grass.push(spot(at[0], y - 0.1, at[1], 0.7 + 0.8 * random()));
  }
  for (let i = 0; i < 60000; i++) {
    const at = lakeside(-26, -0.3);
    if (!at) continue;
    const y = floorHeight(...at);
    const high = y - LAKE_LEVEL;
    if (high < 0.2 || high > 20 || waterAt(...at) !== LAKE_LEVEL || random() > 0.72 - high * 0.03 + marshAt(...at) * 0.3) continue;
    grass.push(spot(at[0], y - 0.1, at[1], 0.6 + 0.9 * random()));
  }
  // 中州には、洪水に耐えた草が、高い所にまばらに残る
  for (const [at, across, long, wide] of ISLES) {
    for (let i = 0; i < 700; i++) {
      const [x, z] = pointAt(at + between(-1, 1) * long, across + between(-1, 1) * wide);
      const high = floorHeight(x, z) - waterAt(x, z);
      if (high < 0.5 || random() > high * 0.22 + fbm(x * 0.2, z * 0.2, 2, 212) * 0.9) continue;
      grass.push(spot(x, high + waterAt(x, z) - 0.1, z, 0.5 + 0.7 * random()));
    }
  }
  // 低木と、土手を覆う茂み。水ぎわの少し上から、斜面の上まで
  const shrubs: Spot[] = [];
  const thicket = (course: Course) => {
    const out = 2 + 38 * random() ** 1.3;
    const { s, n, x, z } = beside(out, course);
    const [y, surface] = [floorHeight(x, z), waterAt(x, z)];
    if (y < surface + 2.2 || y > surface + 34 || random() < course.barAt(s, n, out) * 0.92) return;
    shrubs.push(spot(x, y - 0.4, z, 0.7 + 1.1 * random()));
  };
  for (let i = 0; i < 38000 && shrubs.length < 7500; i++) thicket(MAIN);
  for (let i = 0; i < 1900; i++) thicket(OUTLET);
  for (let i = 0; i < 800; i++) thicket(BROOK);
  for (const [tries, side, near, far, level, most] of [[2600, marshside, -40, -8, MARSH_LEVEL, 0.5], [2400, farmside, -40, -15, FARM_LEVEL, 0.4]] as const) {
    for (let i = 0; i < tries; i++) {
      const at = side(near, far);
      if (!at || random() > most) continue;
      const y = floorHeight(...at);
      if (y > level + 3.4 && y < level + 34) shrubs.push(spot(at[0], y - 0.4, at[1], 0.7 + 1.1 * random()));
    }
  }
  for (let i = 0; i < 9000; i++) {
    const at = lakeside(-42, -3);
    if (!at) continue;
    const y = floorHeight(...at);
    if (y < LAKE_LEVEL + 2.2 || y > LAKE_LEVEL + 44 || random() > 0.62) continue;
    shrubs.push(spot(at[0], y - 0.4, at[1], 0.7 + 1.1 * random()));
  }
  const wide = { plotSize: 46, varied: false };
  return [
    plant([1, 2, 3].map(lawnTuft), [createLeafMaterial('lawn', SWAY.lawn, uniforms)[0], null], lawn, reach.lawn, uniforms.eye, wide),
    plant([1, 2, 3].map(grassTuft), [createLeafMaterial('grass', SWAY.grass, uniforms)[0], null], grass, reach.grass, uniforms.eye, { ...wide, onShore: true }),
    plant([1, 2, 3].map(shrub), [createLeafMaterial('shrub', SWAY.shrub, uniforms)[0], null], shrubs, reach.shrub, uniforms.eye, { ...wide, onShore: true }),
  ];
}
/** 砂州は、水ぎわは砂れきのままで、奥ほど草が生える */
const smoothEdge = (out: number) => 1 - 0.7 * THREE.MathUtils.smoothstep(out, 10, 24);
