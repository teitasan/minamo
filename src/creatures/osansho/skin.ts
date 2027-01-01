import { MathUtils } from 'three';
import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import { build, NOSTRIL } from '../imori/form';
import { motionOf } from '../imori/motion';
import { TOOLS } from '../imori/surface';
import type { ShellPlan } from '../shell/plan';
import { OSANSHO_SHAPE as SHAPE } from './form';

/** オオサンショウウオの色と動き。ふだんは川底の石に紛れる褐色で、装うのは、まだらのはっきりした個体 */

const { smoothstep } = MathUtils;
const { corner } = SHAPE.mouth;

const SURFACE = TOOLS + /* glsl */ `
vec3 own(vec3 at) { return at + vec3(0.0, 0.0, vLook.y * 7.0); }
/** 黒いまだら。頭では細かく、背から尾へ大きくつながる。縁はぎざぎざ */
float blotches(vec3 at, float x) {
  float s = along(at);
  vec3 q = own(at);
  q += (vec3(noise3(q * 70.0), noise3(q * 70.0 + 9.0), noise3(q * 70.0 + 21.0)) - 0.5) * 0.013;
  float large = noise3(q * vec3(56.0, 56.0, 44.0)) * 0.64 + noise3(q * vec3(120.0, 120.0, 95.0) + 5.0) * 0.36;
  float small = noise3(q * 165.0 + 11.0), ragged = noise3(q * 300.0) * 0.65 + noise3(q * 620.0) * 0.35;
  float rare = mix(0.67, 0.565, smoothstep(0.12, 0.3, s)) - 0.06 * smoothstep(0.55, 0.85, s) + 0.12 * smoothstep(0.08, 0.3, x) * (1.0 - smoothstep(0.05, 0.2, vTint.y));
  float big = smoothstep(rare - 0.03, rare + 0.03, large + 0.2 * (small - 0.5) + 0.2 * (ragged - 0.5));
  return max(big, 0.8 * smoothstep(mix(0.7, 0.78, smoothstep(0.1, 0.25, s)), mix(0.75, 0.83, smoothstep(0.1, 0.25, s)), small));
}
/** 頭とのどに散る、小さないぼ。胴では、ごく低い粒になる */
float tubercles(vec3 at) {
  float head = 1.0 - smoothstep(0.17, 0.26, along(at));
  return max(grains(at * 118.0, 0.46, 0.55).x * mix(0.35, 1.0, head), grains(at * 235.0 + 3.0, 0.5, 0.75).x * 0.45);
}
/** 脇腹と首の、縦に流れるしわ */
float wrinkles(vec3 at, float x) {
  float s = along(at);
  float flank = smoothstep(0.02, 0.07, x) * smoothstep(0.17, 0.21, s) * (1.0 - smoothstep(0.56, 0.62, s));
  float wave = noise3(at * vec3(26.0, 30.0, 150.0)) * 0.65 + noise3(at * vec3(60.0, 60.0, 260.0)) * 0.35;
  return wave * max(flank, 0.55 * smoothstep(0.2, 0.3, vTint.y) * (1.0 - smoothstep(0.75, 0.85, vTint.y)));
}
vec3 skinColor(vec3 at, vec4 rig, float x, float dress) {
  float s = along(at), broad = lumps(at * 21.0 + 2.0), fine = lumps(at * 140.0), near_ = calm(at, 0.009);
  vec3 dull = mix(${rgb(0x56381f)}, ${rgb(0x9c6d40)}, smoothstep(0.28, 0.74, 0.65 * broad + 0.35 * fine));
  vec3 vivid = mix(${rgb(0x875c38)}, ${rgb(0xc09262)}, smoothstep(0.25, 0.75, 0.6 * broad + 0.4 * fine));
  vec3 color = mix(dull, vivid, dress);
  // のどと腹は、灰色がかって淡い
  float below = smoothstep(0.1, 0.24, x) * (1.0 - smoothstep(0.1, 0.3, vTint.y));
  color = mix(color, mix(${rgb(0x8f7660)}, ${rgb(0xb89c80)}, broad), below * 0.7);
  float dark = blotches(at, x);
  color = mix(color, mix(${rgb(0x1d1410)}, ${rgb(0x33231a)}, fine), dark * mix(0.74, 0.95, dress));
  // いぼの頭は淡く、周りに影が落ちる
  float bump = tubercles(at) * near_;
  color *= 1.0 - 0.16 * near_ + 0.36 * bump;
  color = mix(color, mix(${rgb(0x9b7a56)}, ${rgb(0xc7a478)}, dress), 0.4 * smoothstep(0.35, 0.9, -vTint.z));
  color *= 1.0 - 0.3 * smoothstep(0.55, 0.25, wrinkles(at, x)) * smoothstep(0.02, 0.07, x) * smoothstep(0.17, 0.21, s) * (1.0 - smoothstep(0.56, 0.62, s));
  // 脇腹のひだの縁は淡く、下に影が落ちる
  float trunk = smoothstep(0.2, 0.25, s) * (1.0 - smoothstep(0.55, 0.62, s));
  color = mix(color, color * 1.35 + 0.02, ridge(x, 0.022) * trunk * 0.6);
  color *= 1.0 - 0.5 * ridge(x - 0.068, 0.032) * trunk * (1.0 - smoothstep(0.05, 0.2, vTint.y));
  // 指先は白っぽく、角質になる
  color = mix(color, ${rgb(0xc9b195)}, smoothstep(0.93, 1.0, vTint.y) * 0.75);
  // 唇の合わせ目と、鼻の穴
  float mouth = 1.0 - smoothstep(${num(corner)}, ${num(corner + 0.012)}, s);
  color = mix(color, color * 1.18 + 0.015, (ridge(x - 0.03, 0.018) + ridge(x + 0.03, 0.018)) * mouth * 0.5);
  color *= 1.0 - 0.82 * ridge(x, 0.0065) * mouth;
  color *= 1.0 - 0.9 * (1.0 - smoothstep(0.0016, 0.0032, length(vec3(abs(at.x), at.yz) - ${NOSTRIL(SHAPE)})));
  return color * (1.0 - 0.55 * min(1.6, max(0.0, vTint.z)));
}
vec3 eyeColor(vec3 d) {
  // まぶたのない小さな目。黒い瞳を、青白い細い輪が囲む
  float r = acos(clamp(d.x, -1.0, 1.0));
  vec3 color = mix(${rgb(0x050507)}, ${rgb(0xa09a88)}, smoothstep(0.56, 0.64, r));
  return mix(color, ${rgb(0x4a3624)}, smoothstep(0.86, 0.98, r));
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (part(rig, EYE)) return vec4(eyeColor(tint), 1.0);
  if (part(rig, TOOTH)) return vec4(${rgb(0xe2d8bf)}, 1.0);
  if (part(rig, MOUTH)) return vec4(mouthColor(at, tint, ${rgb(0x9a6e60)}, ${rgb(0x94625a)}), 1.0);
  return vec4(skinColor(at, rig, plate.x, dress), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, EYE)) return vec2(0.08, 0.0);
  if (part(rig, MOUTH)) return vec2(0.55, 0.05);
  return vec2(mix(0.62, 1.0, clamp(vTint.z, 0.0, 1.0)), 0.0);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (rig.x > 0.5) return 0.0;
  return 0.0017 * tubercles(at) * calm(at, 0.009) + 0.0026 * wrinkles(at, plate.x) * calm(at, 0.012)
    + 0.0016 * lumps(at * 75.0) * calm(at, 0.012) + 0.0004 * noise3(at * 520.0) * calm(at, 0.0025);
}`;

export const OSANSHO: ShellPlan = {
  key: 'osansho',
  build: build(SHAPE),
  motion: motionOf(SHAPE, { habit: CONFIG.limbs.kinds.giantsalamander, lift: 0.028, stand: 0.008, sway: 0.024, sweep: 0.115, gape: 0.46, raise: 0.42, gulp: 0.03, breath: 0.0018 }),
  surface: SURFACE,
  supple: [0.85, 0.6],
  wet: [0.16, 0.5],
  look: (size, quirk) => ({ dress: quirk < 0.45 ? 0.6 + 0.4 * smoothstep(size, 30, 50) : 0.15, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
