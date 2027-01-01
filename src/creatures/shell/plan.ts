import type { Texture } from 'three';
import type { WaterLight } from '../fish/light';
import { Mold } from '../fish/mold';
import type { Supple } from '../arch';
import type { Dresser, Level, Part } from '../shoal';
import { createShellMaterial } from './material';

/** 魚でない生き物の見た目。エビやバッタのような殻と節のある足も、カエルやカメの体も、これで作る。種ごとに一つ */
export interface ShellPlan {
  /** シェーダーを使い回すための、種ごとに違う名前 */
  readonly key: string;
  /** 形。shell/form.ts の部品で mold に足していく。長さは 1、正面は +Z */
  build(mold: Mold, level: Level): void;
  /**
   * 動き。void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) を書いた GLSL。
   * move は（位相, 強さ, 曲がり）、look は（装い, 明るさ）。横に歩く種の曲がりは、進む向き（+X なら 1、-X なら -1）
   * feed は、水底を歩いて拾う種では（口元の脚の動き, はさみで支える割合, 引く力, 空き）、獲物に噛みつく種では（口の開き, のどのふくらみ, 閉じた後の動き, 溜め）
   */
  readonly motion: string;
  /**
   * 表面。次の3つを書いた GLSL。at は動く前の位置で、模様はこれを基に描く
   * vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress)：色と濃さ。濃さが 1 未満なら透ける
   * vec2 finish(vec3 at, vec4 rig, vec2 plate)：粗さと、裏からの光の透けやすさ
   * float relief(vec3 at, vec4 rig, vec2 plate)：表面の高さ。単位は体長
   */
  readonly surface: string;
  /** 自分で光る種だけ。vec3 glow(vec3 at, vec4 rig, vec2 plate, float time) を書いた GLSL。周りの明るさによらず、この色を足す。個体差には vLook（装い, 明るさ）を、昼夜に合わせて弱めるには uGlow を使える */
  readonly glow?: string;
  /** ぬれたつやの強さと粗さ。省けば [0.27, 0.2]。平たく広い背では、空の四角い映り込みが浮くので、粗くする */
  readonly wet?: readonly [amount: number, roughness: number];
  readonly look: Dresser;
  /** 背骨のしなやかさ（arch.ts）。頭の通った道と水底の起伏に、胴と尾を沿わせる種だけ。motion で ARCH の followArch を使う */
  readonly supple?: Supple;
}

export function shellParts({ build, supple: _, ...plan }: ShellPlan, surroundings: Texture, light: WaterLight): readonly Part[] {
  return [{
    material: createShellMaterial(plan, surroundings, light),
    geometry(level) {
      const mold = new Mold();
      build(mold, level);
      return mold.cast();
    },
  }];
}
