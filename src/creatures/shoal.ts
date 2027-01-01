import * as THREE from 'three';
import { CONFIG } from '../config';
import { STIFF, STRAIGHT, type Arch, type Supple } from './arch';
import { fishParts, type FishPlan } from './fish/plan';
import { castShade, reflectionAt, type WaterLight } from './fish/light';
import { shellParts, type ShellPlan } from './shell/plan';
import { cullSchool } from './visibility';

/** 描画に渡す1匹分の姿勢 */
export interface Stance {
  readonly position: THREE.Vector3;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  /** 体長 / 10cm */
  readonly scale: number;
  /** 体を動かす位相と、0（微動）〜1（全力）の強さ */
  readonly swimPhase: number;
  readonly swimEffort: number;
  /** 尾を振る深さ（swing.ts）。省けば強さと同じ */
  readonly swimDepth?: number;
  /** 胸びれや背びれの位相。省けば尾と一緒に動く */
  readonly finPhase?: number;
}

/** 1匹ごとの見た目の違い */
export interface Look {
  /** 装い（婚姻色など）の割合 */
  readonly dress: number;
  /** 明るさの倍率 */
  readonly tone: number;
  /** 曲がる側へ体がしなる量（-1〜1） */
  readonly bend: number;
  /** 頭の通った道に沿う、胴と尾の曲がり。省けばまっすぐ */
  readonly arch?: Arch;
}
/** 食べるときに開くところ。どれも 0〜1 で、ふだんは 0。殻をもつ生き物では、口元の脚とはさみの動きになる（shell/plan.ts） */
export interface Gape {
  readonly mouth: number;
  /** のどの底の下がり */
  readonly throat: number;
  readonly gill: number;
  /** ひれを張って止まる強さ */
  readonly brake: number;
  /** 飛び出す前に、体を S の字に曲げて溜める量 */
  readonly coil: number;
}
export const SHUT: Gape = { mouth: 0, throat: 0, gill: 0, brake: 0, coil: 0 };

/** 体長（cm）と、個体ごとに決まる 0〜1 の数から、見た目を決める */
export type Dresser = (size: number, quirk: number) => Pick<Look, 'dress' | 'tone'>;

export const LEVELS = ['near', 'mid', 'far'] as const;
export type Level = (typeof LEVELS)[number];

/** 一つの材質で描く部分。体とひれのように、材質の違うものを分ける */
export interface Part {
  readonly material: THREE.MeshStandardMaterial;
  geometry(level: Level): THREE.BufferGeometry;
}
/** 種の見た目。魚と、殻をもつ生き物で作りが違う */
export type Plan = FishPlan | ShellPlan;

interface Tier {
  readonly meshes: readonly THREE.InstancedMesh[];
  readonly matrix: THREE.InstancedBufferAttribute;
  readonly move: THREE.InstancedBufferAttribute;
  readonly look: THREE.InstancedBufferAttribute;
  readonly gape: THREE.InstancedBufferAttribute;
  readonly arch: THREE.InstancedBufferAttribute | null;
  used: number;
}

const ORIGIN = new THREE.Vector3();

/** 同じ種の生き物をまとめて描く。画面に映る大きさに応じて、3段階の細かさを使い分ける */
export class Shoal {
  readonly group = new THREE.Group();
  /** 細かさを固定する。確認画面で使う */
  only: Level | null = null;
  readonly look: Dresser;
  /** 背骨のしなやかさ。STIFF なら arch を受け付けない */
  readonly supple: Supple;
  private readonly parts: readonly Part[];
  private readonly tiers: Readonly<Record<Level, Tier>>;
  private readonly eye = new THREE.Vector3();
  private readonly dummy = new THREE.Object3D();

  constructor(renderer: THREE.WebGLRenderer, plan: Plan, surroundings: THREE.Texture, private readonly light: WaterLight, private readonly capacity: number) {
    this.look = plan.look;
    this.supple = ('shape' in plan ? plan.build.supple : plan.supple) ?? STIFF;
    this.parts = 'shape' in plan ? fishParts(renderer, plan, surroundings, light) : shellParts(plan, surroundings, light);
    this.tiers = Object.fromEntries(LEVELS.map((level) => [level, this.tier(level)])) as Record<Level, Tier>;
    this.dummy.rotation.order = 'YXZ';
  }

  private tier(level: Level): Tier {
    const each = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * size), size).setUsage(THREE.DynamicDrawUsage);
    const [matrix, move, look, gape] = [each(16), each(4), each(4), each(4)];
    const arch = this.supple !== STIFF ? each(4) : null;
    const meshes = this.parts.map(({ material, geometry }) => {
      const mesh = new THREE.InstancedMesh(geometry(level).setAttribute('aMove', move).setAttribute('aLook', look).setAttribute('aGape', gape), material, this.capacity);
      if (arch) mesh.geometry.setAttribute('aArch', arch);
      mesh.instanceMatrix = matrix;
      // 遠くの小さな影は見えないので、描かない
      if (level !== 'far') castShade(mesh, material);
      this.group.add(mesh);
      return mesh;
    });
    cullSchool(meshes);
    return { meshes, matrix, move, look, gape, arch, used: 0 };
  }

  /** eye はカメラの位置 */
  begin(eye: THREE.Vector3): void {
    this.eye.copy(eye);
    for (const level of LEVELS) this.tiers[level].used = 0;
  }

  add({ position, yaw, pitch, roll, scale, swimPhase, swimEffort, swimDepth = swimEffort, finPhase = swimPhase * 0.7 }: Stance, { dress, tone, bend, arch = STRAIGHT }: Look, { mouth, throat, gill, brake, coil }: Gape = SHUT): void {
    // 画面に映る大きさの目安
    const share = scale / Math.max(1e-3, position.distanceTo(this.eye));
    const { near, mid } = CONFIG.view.detail;
    const tier = this.tiers[this.only ?? (share > near ? 'near' : share > mid ? 'mid' : 'far')];
    if (tier.used >= this.capacity) return;
    const { dummy } = this;
    dummy.position.copy(position);
    dummy.rotation.set(-pitch, yaw, roll);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    dummy.matrix.toArray(tier.matrix.array, tier.used * 16);
    tier.move.setXYZW(tier.used, swimPhase, swimEffort, bend, brake);
    tier.gape.setXYZW(tier.used, mouth, throat, gill, coil);
    tier.look.setXYZW(tier.used, dress, tone, swimDepth, finPhase);
    tier.arch?.setXYZW(tier.used, ...arch);
    tier.used++;
  }

  end(): void {
    for (const level of LEVELS) {
      const { meshes, used } = this.tiers[level];
      for (const mesh of meshes) {
        mesh.count = used;
        mesh.visible = used > 0;
      }
    }
    for (const { material } of this.parts) material.envMapIntensity = reflectionAt(this.light);
  }

  /** 影を落とす細かさのすべてで、1匹ずつ置く。描き方を先に用意しておくために使う */
  rehearse(position: THREE.Vector3): void {
    this.begin(ORIGIN);
    for (const level of ['near', 'mid'] as const) {
      this.only = level;
      this.add({ position, yaw: 0, pitch: 0, roll: 0, scale: 1, swimPhase: 0, swimEffort: 0 }, { dress: 0, tone: 1, bend: 0 });
    }
    this.only = null;
    this.end();
  }

  /** 図鑑に載せる、装った1匹。長さは 1 */
  portrait(): THREE.Object3D {
    this.begin(ORIGIN);
    this.add({ position: ORIGIN, yaw: 0, pitch: 0, roll: 0, scale: 1, swimPhase: 0, swimEffort: 0 }, { dress: 1, tone: 1, bend: 0 });
    this.end();
    return this.group;
  }
}
