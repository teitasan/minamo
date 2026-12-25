import { MathUtils } from 'three';
import { rgb } from '../fish/glsl';
import { shrimpMotion, shrimpSurface } from '../numaebi/skin';
import type { ShellPlan } from '../shell/plan';
import { SUJI } from './form';

/** スジエビの色と動き。ほとんど透けた体に黒褐色の筋が走り、装うと、体が褐色を帯びて筋が太くなる */

const { smoothstep } = MathUtils;

export const SUJIEBI: ShellPlan = {
  key: 'sujiebi',
  build: SUJI.build,
  motion: shrimpMotion(SUJI),
  surface: shrimpSurface(SUJI, {
    limb: 0x9fb0ae, fleck: 0x776a4c, knee: 0xe2a01e, joint: 1, feeler: 0xa0702a, fan: 0xb9b594, organ: 0x35281a, flesh: 0xcac8ae, deep: 0x6a4522, iris: 0xa98d5a,
    markings: /* glsl */ `
/** 筆で引いた筋。a から c へ、belly だけ脇へ反り、両端は細い */
float pen(vec2 q, vec2 a, vec2 c, float belly, float w) {
  vec2 d = c - a;
  float t = clamp(dot(q - a, d) / dot(d, d), 0.0, 1.0);
  vec2 middle = a + d * t + normalize(vec2(-d.y, d.x)) * belly * 4.0 * t * (1.0 - t);
  return ridge(length(q - middle), w * (1.0 - 0.6 * pow(abs(2.0 * t - 1.0), 4.0)));
}
/** 頭胸甲の横の筋。前の筋は下ほど後ろへ、後ろの筋は下ほど前へ傾いて、横から見て V の字に開き、そのあいだに短い斜めの筋が1本入る */
float carapaceLines(vec2 q, float bold) {
  q += (vec2(cloud(q * 60.0), cloud(q * 60.0 + 9.0)) - 0.5) * 0.008;
  float w = 0.0042 * bold;
  float lines = pen(q, vec2(0.227, 0.084), vec2(0.298, -0.014), -0.024, w * 1.1) + pen(q, vec2(0.35, 0.082), vec2(0.316, -0.022), 0.003, w * 1.25);
  lines += pen(q, vec2(0.306, 0.088), vec2(0.262, 0.036), -0.004, w) + pen(q, vec2(0.396, 0.07), vec2(0.39, -0.036), 0.03, w * 0.95);
  lines += pen(q, vec2(0.202, 0.05), vec2(0.154, 0.068), 0.003, w * 0.9) + pen(q, vec2(0.386, -0.022), vec2(0.292, -0.043), 0.0, w * 0.75);
  // 後ろの筋のすぐ後ろは、粒がとぎれとぎれに並ぶ
  return min(1.0, lines + pen(q, vec2(0.371, 0.062), vec2(0.364, -0.004), 0.0, w * 0.9) * smoothstep(0.42, 0.56, cloud(q * 120.0)));
}
/** 腹の横縞。節の後ろの縁に沿い、3番目がいちばん濃く、下まで届く。最後の節の終わりは太い */
float bands(float k, float rear, float level, float bold) {
  float wide = (k > 5.5 ? 0.085 : k > 2.5 && k < 3.5 ? 0.1 : 0.06) * mix(0.6, 1.0, bold);
  float reach = k < 1.5 ? 0.4 : k < 2.5 ? 0.34 : k < 3.5 ? 1.2 : k < 4.5 ? 0.78 : k < 5.5 ? 0.6 : 0.72;
  float line = ridge(rear - 0.82 + 0.05 * level, wide * (1.0 - 0.45 * smoothstep(0.5 * reach, reach, level))) * (k < 1.5 ? 0.62 : 1.0) * (1.0 - smoothstep(reach - 0.05, reach + 0.06, level));
  // 側板の下の縁には、短い縦の斑
  float spot_ = ridge(rear - 0.56, 0.07) * smoothstep(0.78, 0.84, level) * (1.0 - smoothstep(0.92, 0.97, level)) * step(k, 4.5);
  return min(1.0, line + spot_ * 0.8);
}
vec4 shellTone(vec3 at, vec4 rig, vec2 plate, float level, float dress) {
  float s = 0.5 - at.z;
  float broad = cloud(vec2(s * 14.0, at.y * 18.0 + sign(at.x) * 3.0));
  float tone = level + (broad - 0.5) * 0.3;
  vec3 clear_ = mix(${rgb(0xa39a66)}, ${rgb(0xcdc698)}, smoothstep(0.05, 0.5, tone));
  vec3 brown = mix(${rgb(0x5f3f20)}, ${rgb(0x9a6f3c)}, smoothstep(0.05, 0.7, tone));
  vec3 color = mix(clear_, brown, dress * 0.95);
  // 赤褐色の細かい点は、まばらに散る
  float dots = specks(vec2(s * 130.0, (level + 0.12 * sign(at.x)) * 32.0), 0.23);
  color = mix(color, ${rgb(0x5a2a14)}, dots * 0.8);
  float bold = 1.0 + 0.7 * dress;
  float lines = rig.x < 0.5 ? carapaceLines(vec2(s, at.y), bold) : bands(rig.y, rig.z, level, bold);
  // 筋は粒の集まりなので、縁がざらつく
  float ink = smoothstep(0.34, 0.52, lines * (0.5 + cloud(vec2(s * 260.0, at.y * 260.0 + at.x * 90.0))));
  color = mix(color, mix(${rgb(0x3a160a)}, ${rgb(0x1c0e07)}, dress), ink * 0.95);
  return vec4(color, ink > 0.5 || dots > 0.5 ? 1.0 : mix(0.5, 0.75, step(0.5, dress)));
}
vec4 fanTone(vec4 color, vec4 rig, vec2 plate, float dress) {
  // 縁は橙を帯び、真ん中の板に暗い筋、横の板の先に暗い斑が入る
  float level = abs(plate.x * 2.0 - 1.0);
  color.rgb = mix(color.rgb, ${rgb(0xc98a4a)}, smoothstep(0.55, 0.95, level) * 0.5);
  float streak = abs(rig.w) < 0.5 ? ridge(plate.x - 0.5, 0.16) * smoothstep(0.1, 0.3, rig.z) : ridge(length(vec2((rig.z - 0.78) * 2.2, (plate.x - 0.5) * 1.1)), 0.24);
  color.rgb = mix(color.rgb, ${rgb(0x3a1a0c)}, streak * 0.8);
  return color;
}`,
  }),
  look: (size, quirk) => ({ dress: quirk < 0.4 ? smoothstep(size, 3.4, 4.3) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
