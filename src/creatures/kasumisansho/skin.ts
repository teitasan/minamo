import { MathUtils } from 'three';
import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import { build, NOSTRIL } from '../imori/form';
import { motionOf } from '../imori/motion';
import { TOOLS } from '../imori/surface';
import type { ShellPlan } from '../shell/plan';
import { KASUMISANSHO_SHAPE as SHAPE } from './form';

/** カスミサンショウウオの色と動き。ぬれた褐色の肌に、霧のような細かい点が散る。装うのは、尾の黄色い線がはっきりした個体 */

const { smoothstep } = MathUtils;
const { corner } = SHAPE.mouth;

const SURFACE = TOOLS + /* glsl */ `
vec3 own(vec3 at) { return at + vec3(0.0, 0.0, vLook.y * 7.0); }
/** 胴の横の溝。溝の底が 1 */
float grooves(vec3 at, float x) {
  float s = along(at), gap = abs(fract((s - 0.232) / 0.0222 - 0.25) - 0.5);
  return (1.0 - smoothstep(0.0, 0.2, gap)) * smoothstep(-0.36, -0.16, x) * (1.0 - smoothstep(0.2, 0.34, x))
    * smoothstep(0.235, 0.25, s) * (1.0 - smoothstep(0.505, 0.52, s)) * (1.0 - smoothstep(0.1, 0.25, vTint.y));
}
vec3 skinColor(vec3 at, vec4 rig, float x, float dress) {
  float s = along(at), broad = lumps(own(at) * 30.0), fine = lumps(at * 120.0), arm = smoothstep(0.1, 0.25, vTint.y);
  vec3 back = mix(${rgb(0x3c2a1a)}, ${rgb(0x7a5836)}, smoothstep(0.28, 0.74, 0.7 * broad + 0.3 * fine));
  // 霧を吹いたような、細かい黒い点。大小を重ねる
  vec3 q = own(at);
  float near_ = calm(at, 0.007);
  float mist = max(grains(q * 210.0, 0.5, 0.62).x, grains(q * 390.0 + 3.0, 0.5, 0.7).x * 0.8);
  back *= mix(0.84, 1.08 - 0.8 * smoothstep(0.1, 0.5, mist), near_);
  // 腹は、藤色がかった淡い灰色で、斑がない
  vec3 belly = mix(${rgb(0x8d7d7c)}, ${rgb(0xb3a29a)}, broad);
  float below = smoothstep(0.06, 0.27, x + 0.05 * (fine - 0.5)) * (1.0 - 0.4 * smoothstep(0.55, 0.7, s));
  vec3 color = mix(back, belly, below);
  // 脇腹と脚に、銀青の細かい点が粉のように散る
  float dust = mix(ridge(x - 0.08, 0.2), smoothstep(-0.25, 0.1, x), arm) * smoothstep(0.08, 0.16, s) * (1.0 - smoothstep(0.62, 0.75, s));
  vec2 silver = grains(q * 260.0 + 9.0, 0.5, 0.6);
  color = mix(color, ${rgb(0xb9c8cf)}, dust * mix(0.12, smoothstep(0.15, 0.6, silver.x) * (0.4 + 0.6 * silver.y), near_));
  // 尾の上下の縁を走る黄色い線。高く平たい縁だけを、少しちぎれながら染める
  float edge = (1.0 - smoothstep(0.004, 0.0085, abs(at.x))) * (1.0 - arm);
  float rim = edge * max((1.0 - smoothstep(0.2, 0.3, vTint.x)) * smoothstep(0.545, 0.62, s), 0.85 * smoothstep(0.7, 0.8, vTint.x) * smoothstep(0.57, 0.64, s));
  float broken = smoothstep(0.24, 0.5, noise3(q * vec3(20.0, 20.0, 60.0)) + 0.5 * dress);
  color = mix(color, mix(${rgb(0xc99a1c)}, ${rgb(0xf0c838)}, fine), rim * broken * mix(0.3, 0.95, dress));
  color *= 1.0 - 0.34 * grooves(at, x);
  // 指先は淡い
  color = mix(color, ${rgb(0x9c8468)}, smoothstep(0.86, 1.0, vTint.y) * 0.5);
  // 閉じた唇の溝と、鼻の穴
  color *= 1.0 - 0.72 * ridge(x, 0.008) * (1.0 - smoothstep(${num(corner)}, ${num(corner + 0.008)}, s));
  color *= 1.0 - 0.9 * (1.0 - smoothstep(0.0012, 0.0026, length(vec3(abs(at.x), at.yz) - ${NOSTRIL(SHAPE)})));
  return color * (1.0 - 0.55 * min(1.6, max(0.0, vTint.z)));
}
vec3 eyeColor(vec3 d) {
  // 丸く黒い目。虹彩も黒く、金の粉がまばらに光る
  float r = acos(clamp(d.x, -1.0, 1.0));
  float gold = smoothstep(0.62, 0.8, noise3(d * 13.0)) * smoothstep(0.52, 0.66, r) * (1.0 - smoothstep(1.0, 1.25, r));
  return mix(mix(${rgb(0x040303)}, ${rgb(0x1a120b)}, smoothstep(0.5, 0.56, r)), ${rgb(0xb08a3c)}, gold * 0.75);
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (part(rig, EYE)) return vec4(eyeColor(tint), 1.0);
  if (part(rig, TOOTH)) return vec4(${rgb(0xd8cdb4)}, 1.0);
  if (part(rig, MOUTH)) return vec4(mouthColor(at, tint, ${rgb(0xa8776c)}, ${rgb(0xb47c74)}), 1.0);
  return vec4(skinColor(at, rig, plate.x, dress), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, EYE)) return vec2(0.06, 0.0);
  if (part(rig, MOUTH)) return vec2(0.45, 0.1);
  return vec2(mix(0.4, 1.0, clamp(vTint.z, 0.0, 1.0)), 0.05);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (rig.x > 0.5) return 0.0;
  // なめらかな肌。胴の横の溝と、ごく浅いむらだけがある
  return -0.0016 * grooves(at, plate.x) * calm(at, 0.01) + 0.0005 * lumps(at * 85.0) * calm(at, 0.01);
}`;

export const KASUMISANSHO: ShellPlan = {
  key: 'kasumisansho',
  build: build(SHAPE),
  motion: motionOf(SHAPE, { habit: CONFIG.limbs.kinds.salamander, lift: 0.028, stand: 0.008, sway: 0.026, sweep: 0.12, gape: 0.4, raise: 0.28, gulp: 0.017, breath: 0.0022 }),
  surface: SURFACE,
  supple: [0.85, 0.6],
  wet: [0.22, 0.42],
  look: (size, quirk) => ({ dress: quirk < 0.45 ? smoothstep(size, 5, 7.5) : 0.1, tone: 0.86 + 0.28 * ((quirk * 7.31) % 1) }),
};
