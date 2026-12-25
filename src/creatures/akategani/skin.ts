import { MathUtils } from 'three';
import { rgb } from '../fish/glsl';
import { crabPlan } from '../sawagani/skin';
import type { ShellPlan } from '../shell/plan';
import { AKATEGANI_SHAPE } from './form';

/** アカテガニの色。装いは、はさみの赤と額の黄が鮮やかな雄 */

const COLORS = /* glsl */ `
float smile(vec3 at, float wide) { return hollow(at, vec3(-0.03, 11.0, 0.044), wide); }
float furrows(vec3 at, float wide) {
  // 額のすぐ後ろに、4つのふくらみを分ける短い縦の溝がある
  float x = abs(at.x);
  float brow = max(ridge(x - 0.045, 0.003 * wide), ridge(x, 0.003 * wide)) * past(0.105, 0.012, at.z) * (1.0 - past(0.148, 0.004, at.z));
  return max(smile(at, wide), brow * 0.8);
}
float grain(vec3 at) { return 0.0006 * (cloud(spread(at) * 100.0) - 0.5) * calm(at, 0.009); }
vec3 backColor(vec3 at, float dress) {
  float broad = cloud(spread(at) * 15.0), fine_ = cloud(spread(at) * 80.0), x = abs(at.x);
  vec3 dark = mix(mix(${rgb(0x57492c)}, ${rgb(0x7d6a40)}, broad), mix(${rgb(0x23291f)}, ${rgb(0x434a34)}, broad), dress);
  vec3 bright = mix(mix(${rgb(0x9a6a34)}, ${rgb(0xb98a48)}, fine_), mix(${rgb(0xe08a1e)}, ${rgb(0xf4c23c)}, fine_), dress);
  // 前の縁から、目の後ろを回って横の縁へ、黄が広がる
  float reach = at.z - 0.112 + (broad - 0.5) * 0.075 + 0.18 * max(0.0, x - 0.1);
  float band = max(smoothstep(-0.006, 0.012, reach), 0.8 * smoothstep(0.156, 0.17, x) * smoothstep(-0.02, 0.03, at.z + (fine_ - 0.5) * 0.06));
  vec3 color = mix(dark * mix(0.85, 1.12, fine_), bright, band);
  // 額の面は、上の縁が淡く、下へ向かって橙に沈む
  float face = past(0.142, 0.004, at.z) * (1.0 - smoothstep(0.02, 0.05, at.y));
  color = mix(color, mix(${rgb(0x7a4a24)}, ${rgb(0xb8541a)}, dress), face * 0.75);
  // 笑った口のような溝と、その上の二つの淡い斑
  color = mix(color, ${rgb(0xa8421c)}, smile(at, 2.1) * 0.85);
  float spot = length(vec2(x - 0.052, at.z - 0.03) * vec2(0.75, 1.0));
  return mix(color, mix(${rgb(0xc09a58)}, ${rgb(0xb9b35a)}, dress), (1.0 - smoothstep(0.004, 0.011, spot)) * 0.8);
}
vec3 bellyColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float fine_ = cloud(spread(at) * 60.0);
  vec3 color = mix(${rgb(0xf7ead2)}, mix(${rgb(0x8d7a58)}, ${rgb(0x6c6450)}, dress), smoothstep(-0.055, 0.0, at.y) * 0.85);
  return color * mix(0.86, 1.06, fine_);
}
vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float broad = cloud(vec2(rig.z * 24.0, plate.x * 3.0) + rig.y * 2.0), fine_ = cloud(vec2(rig.z * 90.0, plate.x * 9.0));
  vec3 color = mix(mix(${rgb(0x5a4028)}, ${rgb(0x8a6840)}, broad), mix(${rgb(0x37262a)}, ${rgb(0x5e484a)}, broad), dress) * mix(0.8, 1.15, fine_);
  // 節の境に、赤が残る
  float place = rig.z * 4.0;
  color = mix(color, ${rgb(0xb0482a)}, (ridge(place - 1.0, 0.09) + ridge(place - 2.0, 0.07) + ridge(place - 3.0, 0.07)) * 0.6);
  return mix(color, ${rgb(0xc79a5c)}, smoothstep(0.94, 0.99, rig.z) * 0.8);
}
vec3 clawColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float fine_ = cloud(spread(at) * 60.0);
  vec3 red = mix(mix(${rgb(0x9c4424)}, ${rgb(0xc4683a)}, fine_), mix(${rgb(0xa80f0c)}, ${rgb(0xdd2a14)}, fine_), dress);
  // 腕節は暗い赤、手は指へ向かって橙から淡い黄へ
  if (rig.y < 1.5) return red * (rig.y > 0.5 ? 0.78 : 0.9);
  float v = rig.y > 2.5 ? 0.42 + 0.56 * rig.z : rig.z;
  vec3 color = mix(red, mix(${rgb(0xd98a4a)}, ${rgb(0xf5761e)}, dress), smoothstep(0.28, 0.46, v + (fine_ - 0.5) * 0.1));
  return mix(color, ${rgb(0xfbeccb)}, smoothstep(0.44, 0.62, v));
}
/** 淡い水色に、横長の黒い瞳 */
vec3 eyeColor(vec3 d) {
  vec3 color = mix(${rgb(0xe9efe2)}, ${rgb(0x8fb4ba)}, smoothstep(-0.2, 0.9, d.y));
  float pupil = length(vec2(dot(d, normalize(vec3(-0.75, 0.0, 0.66))) * 1.0, (d.y - 0.1) * 0.7));
  return mix(${rgb(0x10100e)}, color, max(smoothstep(0.3, 0.42, pupil), step(dot(d, vec3(0.66, 0.0, 0.75)), 0.0)));
}
`;

export const AKATEGANI: ShellPlan = crabPlan({
  key: 'akategani',
  shape: AKATEGANI_SHAPE,
  stride: 0.456,
  reach: {
    pick: [0.061, 0.308, 0.108, -0.008, 0.207], mouth: [0.022, -0.183, -0.009, -0.461, -0.279],
    hold: [0.022, 0.079, -0.108, 0.142, -0.028], fold: [0.149, -0.073, 0.002, -0.434, -0.2],
  },
  male: 'look.x',
  claw: 'mix(0.72, 1.0, look.x)',
  colors: COLORS,
  // 雄は6割ほどで、育つと赤が鮮やかになる
  look: (size, quirk) => ({ dress: quirk < 0.6 ? 0.35 + 0.65 * MathUtils.smoothstep(size, 4, 6.5) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
});
