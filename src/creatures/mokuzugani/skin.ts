import { MathUtils } from 'three';
import { num, rgb } from '../fish/glsl';
import { LIMB } from '../sawagani/form';
import { crabPlan } from '../sawagani/skin';
import type { ShellPlan } from '../shell/plan';
import { MOKUZUGANI_SHAPE } from './form';

/** モクズガニの色。装いは、毛の多い大きな雄 */

const COLORS = /* glsl */ `
float furrows(vec3 at, float wide) {
  // 胃の後ろの弧のほかに、背の中央を縦に通る浅い溝と、縁の棘から内へ入る溝がある
  float x = abs(at.x);
  float side = ridge(at.z - 0.075 + 0.42 * (x - 0.09), 0.0028 * wide) * past(0.085, 0.012, x) * (1.0 - past(0.152, 0.008, x));
  return max(hollow(at, vec3(-0.022, 7.0, 0.038), wide), max(side * 0.7, 0.45 * ridge(at.x, 0.003 * wide) * past(0.03, 0.02, at.z)));
}
/** 細かい粒の並ぶ、ざらついた甲羅 */
float grain(vec3 at) { return 0.0011 * (cloud(spread(at) * 105.0) - 0.5) * calm(at, 0.009); }
vec3 backColor(vec3 at, float dress) {
  float broad = cloud(spread(at) * 14.0);
  vec3 color = mix(${rgb(0x2f2a12)}, ${rgb(0x655a26)}, 0.75 * broad + 0.1);
  // 暗い点が網の目のように散る
  color = mix(color, ${rgb(0x1f1c10)}, specks(spread(at) * 88.0, 0.36) * 0.6);
  // 溝の脇に、淡い小さな斑が2対
  vec2 q = vec2(abs(at.x), at.z);
  float spot = min(length(q - vec2(0.05, 0.052)), length(q - vec2(0.026, 0.016)));
  color = mix(color, ${rgb(0xb8b07a)}, (1.0 - smoothstep(0.002, 0.0048, spot)) * 0.8);
  color = mix(color, ${rgb(0x4a2e1a)}, smoothstep(0.88, 1.04, length(vec2(at.x / 0.18, at.z / 0.18))) * 0.7);
  return color * mix(1.12, 0.92, dress);
}
vec3 bellyColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float fine_ = cloud(spread(at) * 60.0);
  vec3 color = mix(${rgb(0xf6ecd8)}, ${rgb(0x75683f)}, smoothstep(-0.05, 0.02, at.y) * 0.85);
  return color * mix(0.85, 1.08, fine_);
}
vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float mottle = specks(vec2(rig.z * 62.0, plate.x * 7.0 + rig.y), 0.38), broad = cloud(vec2(rig.z * 20.0, plate.x * 3.0) + rig.y);
  vec3 color = mix(${rgb(0x4a3f22)}, ${rgb(0x8c7a48)}, broad);
  color = mix(color, ${rgb(0x2a2012)}, mottle * 0.55);
  // 先の二節は暗く、爪の先だけ淡い
  color = mix(color, ${rgb(0x35241a)}, smoothstep(0.42, 0.6, rig.z) * 0.75);
  return mix(color, ${rgb(0xd9b56c)}, smoothstep(0.93, 0.99, rig.z) * 0.9);
}
vec3 clawColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  if (rig.x > ${num(LIMB.tuft - 0.5)}) {
    // 毛。根元は暗く、先ほど淡い。水の中では、綿のようにふくらむ
    bool wisp = part(rig, ${num(LIMB.wisp)});
    float strand = noise(wisp ? vec2(plate.x * 26.0 + rig.z * 40.0, plate.y) : vec2(plate.x * 70.0, rig.z * 9.0)), clump = cloud(spread(at) * 26.0);
    vec3 color = mix(${rgb(0x24170d)}, ${rgb(0x86643f)}, clamp(0.55 * strand + 1.3 * clump - 0.5, 0.0, 1.0));
    return wisp ? color * mix(0.7, 1.05, plate.y) : color;
  }
  vec3 color = mix(${rgb(0x4a3f22)}, ${rgb(0x857344)}, cloud(spread(at) * 30.0)) * (1.0 - 0.45 * specks(spread(at) * 60.0, 0.36));
  float tip = rig.y > 1.5 ? smoothstep(0.44, 0.62, rig.y > 2.5 ? 0.45 + 0.55 * rig.z : rig.z) : 0.0;
  // 指は白く、上の縁に赤茶の点が並ぶ
  vec3 nail = mix(${rgb(0xf4e6d2)}, ${rgb(0x9a5a44)}, specks(vec2(rig.z * 34.0, plate.x * 9.0), 0.24) * 0.7 * (1.0 - smoothstep(0.7, 0.9, rig.z)));
  return mix(color, nail, tip);
}
vec3 eyeColor(vec3 d) { return mix(${rgb(0x14100c)}, ${rgb(0x6a5a40)}, smoothstep(-0.1, -0.8, d.y + d.z * 0.5)); }
`;

export const MOKUZUGANI: ShellPlan = crabPlan({
  key: 'mokuzugani',
  shape: MOKUZUGANI_SHAPE,
  stride: 0.31,
  reach: {
    pick: [0.181, 0.239, 0.013, -0.071, 0.138], mouth: [0.007, -0.127, 0.007, -0.564, -0.318],
    hold: [-0.002, 0.137, 0.03, -0.095, -0.039], fold: [0.178, -0.004, -0.066, -0.48, -0.235],
  },
  male: 'look.x',
  claw: 'mix(0.74, 1.0, look.x)',
  colors: COLORS,
  // 雄は半分ほどで、育つにつれて毛の房が大きくなる
  look: (size, quirk) => ({ dress: quirk < 0.5 ? MathUtils.smoothstep(size, 9, 13) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
});
