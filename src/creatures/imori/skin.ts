import { MathUtils } from 'three';
import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { build, IMORI_SHAPE as SHAPE, NOSTRIL } from './form';
import { motionOf } from './motion';
import { TOOLS } from './surface';

/** イモリの色と動き。装いは繁殖期の雄で、青紫がかった尾の幅が広がり、先が糸のように細くなる */

const { smoothstep } = MathUtils;
const { corner } = SHAPE.mouth;

/** 装うと、尾のひれが上下に広がり、先だけが細く残る */
const TAIL = /* glsl */ `
  if (skin && t > 0.5) {
    float tip = smoothstep(0.9, 0.952, t);
    float tall = mix(1.0, mix(1.0 + 0.36 * smoothstep(0.52, 0.68, t), 0.3, tip), look.x);
    p.y = -0.003 + (p.y + 0.003) * tall;
    p.x *= mix(1.0, 0.6, tip * look.x);
  }`;

const SURFACE = TOOLS + /* glsl */ `
/** 個体ごとに違う模様にするための、ずれ */
vec3 own(vec3 at) { return at + vec3(0.0, 0.0, vLook.y * 7.0); }
/** 腹の側なら 1。赤と黒の境は、頭では唇、胴では脇腹の下、尾では下の縁を通る。x は唇の列から下への隔たり */
float underside(vec3 at, vec4 rig, float x) {
  float s = along(at), arm = vTint.y;
  float edge = mix(0.014, 0.125, smoothstep(${num(corner)}, 0.14, s));
  edge = mix(edge, 0.2, smoothstep(0.5, 0.6, s)) + 0.5 * smoothstep(0.16, 0.42, arm);
  float ragged = (lumps(own(at) * vec3(60.0, 60.0, 42.0)) - 0.5) * mix(0.03, 0.13, smoothstep(${num(corner)}, 0.15, s));
  return past(edge, 0.012, x + ragged);
}
/** 腹に散る黒い斑。脇ほど多く、真ん中は抜けやすい */
float spots(vec3 at) {
  float s = along(at), beside = abs(at.x) / 0.045;
  vec3 q = own(at);
  float field = noise3(q * vec3(62.0, 24.0, 50.0) + 4.0) + 0.16 * (noise3(q * 170.0) - 0.5);
  float rare = mix(0.86, 0.6, smoothstep(0.1, 0.8, beside)) + 0.05 * smoothstep(0.13, 0.08, s) + 0.28 * (vLook.y - 1.0);
  rare = mix(rare, 0.66, smoothstep(0.5, 0.56, s));
  return smoothstep(rare - 0.035, rare + 0.035, field);
}
/** ざらざらした肌の粒 */
float bumps(vec3 at) {
  float big = grains(at * 175.0, 0.5, 0.85).x, small = grains(at * 330.0 + 3.0, 0.5, 0.9).x;
  return max(big, small * 0.6);
}
vec3 skinColor(vec3 at, vec4 rig, float x, float dress) {
  float s = along(at), broad = lumps(at * 34.0), fine = lumps(at * 130.0);
  float near_ = calm(at, 0.006);
  vec3 back = mix(${rgb(0x150e0a)}, ${rgb(0x35261c)}, smoothstep(0.25, 0.8, 0.6 * broad + 0.4 * fine));
  back = mix(back, ${rgb(0x553f30)}, 0.34 * bumps(at) * near_);
  // 装うと、背は紫がかり、尾の横が青白く光る
  back = mix(back, back * vec3(0.94, 0.9, 1.22) + vec3(0.004, 0.003, 0.012), dress);
  float tail = smoothstep(0.5, 0.62, s) * (1.0 - smoothstep(0.93, 0.97, s));
  vec3 violet = mix(${rgb(0x3c3558)}, ${rgb(0x8f9fc4)}, smoothstep(0.3, 0.75, lumps(at * vec3(20.0, 50.0, 14.0)) + 1.4 * x));
  back = mix(back, violet, dress * tail * smoothstep(-0.36, -0.05, x) * mix(0.55, 0.8, fine));
  vec3 red = mix(${rgb(0xe8380a)}, ${rgb(0xff8234)}, smoothstep(0.25, 0.75, 0.7 * broad + 0.3 * fine));
  red *= 0.9 + 0.2 * noise3(at * vec3(60.0, 60.0, 300.0));
  float below = underside(at, rig, x);
  vec3 color = mix(back, red, below * (1.0 - spots(at)));
  // 頬の下と脇腹の境に、青白い粉をふいたような細かい点
  float frost = ridge(x - 0.06, 0.06) * smoothstep(0.075, 0.1, s) * (1.0 - smoothstep(0.42, 0.5, s)) * (1.0 - below);
  color = mix(color, ${rgb(0x9fb0ba)}, frost * grains(at * 240.0, 0.5, 0.6).x * mix(0.35, 0.9, dress));
  // 指先は淡い
  color = mix(color, ${rgb(0x8a6a50)}, smoothstep(0.9, 1.0, vTint.y) * 0.6);
  // 閉じた唇の溝と、鼻の穴
  float lips = ridge(x, 0.009) * (1.0 - smoothstep(${num(corner)}, ${num(corner + 0.008)}, s));
  color *= 1.0 - 0.75 * lips;
  color *= 1.0 - 0.9 * (1.0 - smoothstep(0.0014, 0.0028, length(vec3(abs(at.x), at.yz) - ${NOSTRIL(SHAPE)})));
  return color * (1.0 - 0.55 * min(1.6, max(0.0, vTint.z)));
}
vec3 eyeColor(vec3 d) {
  // 横に長い瞳。その上下の虹彩は金色で、前後は暗い
  float pupil = length(vec2(d.y * 0.72, d.z * 1.12)) + (d.x < 0.0 ? 1.0 : 0.0);
  vec3 iris = mix(${rgb(0x1f140b)}, ${rgb(0x8a5f26)}, smoothstep(0.3, 0.7, abs(d.z + 0.05)));
  return mix(${rgb(0x040303)}, mix(iris, ${rgb(0x120c08)}, smoothstep(0.66, 0.84, pupil)), smoothstep(0.37, 0.42, pupil));
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (part(rig, EYE)) return vec4(eyeColor(tint), 1.0);
  if (part(rig, TOOTH)) return vec4(${rgb(0xd8cdb4)}, 1.0);
  if (part(rig, MOUTH)) return vec4(mouthColor(at, tint, ${rgb(0xa86a60)}, ${rgb(0xb8746a)}), 1.0);
  return vec4(skinColor(at, rig, plate.x, dress), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, EYE)) return vec2(0.08, 0.0);
  if (part(rig, MOUTH)) return vec2(0.35, 0.1);
  return vec2(mix(0.66, 1.0, clamp(vTint.z, 0.0, 1.0)), 0.0);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (rig.x > 0.5) return 0.0;
  float s = along(at);
  // 脇腹の縦のしわ
  float folds = noise3(at * vec3(24.0, 10.0, 125.0)) * smoothstep(0.17, 0.22, s) * (1.0 - smoothstep(0.42, 0.5, s));
  return 0.0009 * bumps(at) * calm(at, 0.006) + 0.0011 * folds * calm(at, 0.012) - 0.0012 * ridge(plate.x, 0.012) * (1.0 - smoothstep(${num(corner)}, ${num(corner + 0.01)}, s));
}`;

export const IMORI: ShellPlan = {
  key: 'imori',
  build: build(SHAPE),
  motion: motionOf(SHAPE, { habit: CONFIG.limbs.kinds.newt, lift: 0.032, stand: 0.01, sway: 0.026, sweep: 0.12, gape: 0.4, raise: 0.24, gulp: 0.016, breath: 0.0016, guise: TAIL }),
  surface: SURFACE,
  supple: [0.85, 0.6],
  look: (size, quirk) => ({ dress: quirk < 0.4 ? smoothstep(size, 8, 10) : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
