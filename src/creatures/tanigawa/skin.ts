import { num, rgb } from '../fish/glsl';
import { DRAWING } from '../gengoro/skin';
import { crawlMotion } from '../kawagera/crawl';
import { PIECE } from '../kawagera/form';
import type { ShellPlan } from '../shell/plan';
import { BELLY, build, CHEST, EYE, LEGS } from './form';

/** シロタニガワカゲロウの幼虫の色と動き。黒褐色の地に淡い点が散り、頭の前の縁には4つの白い点が並ぶ。装いは、翅の袋が黒くなった羽化の近い個体 */

const SURFACE = /* glsl */ `
${DRAWING}
const vec3 INK = ${rgb(0x1b120a)}, BROWN = ${rgb(0x4a3018)}, PALE = ${rgb(0x8f7450)}, CREAM = ${rgb(0xaa9a78)};
float spotAt(vec2 q, vec2 at, vec2 size) { return 1.0 - smoothstep(0.6, 1.15, length((q - at) / size)); }
/** 下の面か。体の周りを回る位置から決める */
float beneath(vec2 plate) { return smoothstep(0.02, -0.12, sin(plate.x * 6.28318)); }
/** 下からは水面を背にして見られるので、陰に沈まないよう明るめにする */
float lifted(vec2 plate) { return mix(1.0, 1.9, smoothstep(-0.15, -0.75, sin(plate.x * 6.28318))); }
/** 地の色。大小のむらと、細かな淡い点 */
vec3 ground(vec3 at, float light) {
  vec3 color = mix(INK, BROWN, smoothstep(0.3, 0.75, cloud(spread(at) * 26.0) + light));
  return mix(color, PALE, smoothstep(0.66, 0.78, noise(spread(at) * 95.0)) * 0.45 * calm(at, 0.01));
}
float eyeGap(vec3 at) { return length((vec3(abs(at.x), at.yz) - vec3(${num(EYE.at[0])}, ${num(EYE.at[1])}, ${num(0.5 - EYE.at[2])})) / vec3(${EYE.radii.map(num).join(', ')})); }

vec3 headColor(vec3 at, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  vec3 color = ground(at, 0.02);
  // 前の縁に沿って並ぶ、4つの白い点。この種のいちばんの目印
  float dots = max(spotAt(q, vec2(0.021, 0.026), vec2(0.0085, 0.0105)), spotAt(q, vec2(0.041, 0.078), vec2(0.0095, 0.0105)));
  color = mix(color, ${rgb(0xc9b48c)}, dots);
  // 触角の付け根と、目の間の淡い斑
  color = mix(color, PALE, 0.8 * max(spotAt(q, vec2(0.074, 0.05), vec2(0.011, 0.014)), max(spotAt(q, vec2(0.112, 0.02), vec2(0.018, 0.0085)), spotAt(q, vec2(0.166, 0.052), vec2(0.013, 0.02)))));
  color = mix(color, PALE, 0.7 * spotAt(q, vec2(0.12, 0.151), vec2(0.022, 0.012)));
  // 頭のてっぺんの、Y の字の継ぎ目
  color *= 1.0 - 0.4 * max(ridge(q.y, 0.0022) * past(0.11, 0.004, q.x), ridge(q.y - (0.11 - q.x) * 1.1, 0.0026) * (1.0 - past(0.11, 0.003, q.x)) * past(0.055, 0.008, q.x));
  color = mix(color, INK, smoothstep(1.35, 1.05, eyeGap(at)) * 0.85);
  color = mix(color, BROWN, 1.0 - smoothstep(0.002, 0.007, q.x));
  // 裏は、藻をこそげる板のような口が広がる
  vec3 below = mix(CREAM, ${rgb(0x8a6840)}, smoothstep(0.35, 0.8, cloud(at.xz * 34.0)) * 0.7);
  float lips = max(ridge(length(vec2(q.x - 0.1, q.y) * vec2(1.0, 0.8)) - 0.058, 0.0035), max(ridge(q.y, 0.002) * step(0.05, q.x) * (1.0 - past(0.15, 0.006, q.x)), ridge(q.x - 0.098 - 0.5 * q.y, 0.0028) * (1.0 - past(0.07, 0.006, q.y))));
  below *= 1.0 - 0.5 * lips;
  below = mix(below, BROWN, (1.0 - smoothstep(0.012, 0.024, min(q.x, vTint.r * 0.92 - q.y))) * 0.8);
  return mix(color, below * lifted(plate), beneath(plate));
}

vec3 chestColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float gap = vTint.r - q.y;
  vec3 color = ground(at, 0.0);
  if (rig.y < 0.5) {
    // 前胸の淡い斑。縁は薄く透けて明るい
    float spots = max(spotAt(q, vec2(0.236, 0.03), vec2(0.017, 0.013)), max(spotAt(q, vec2(0.232, 0.084), vec2(0.02, 0.013)), spotAt(q, vec2(0.258, 0.06), vec2(0.009, 0.013))));
    color = mix(color, PALE, spots * 0.8);
    color = mix(color, PALE, (1.0 - smoothstep(0.004, 0.02, gap)) * 0.7);
  } else {
    vec2 r = vec2(q.x - ${num(CHEST[1][0])}, q.y);
    float spots = max(spotAt(r, vec2(0.036, 0.024), vec2(0.018, 0.0105)), max(spotAt(r, vec2(0.05, 0.075), vec2(0.021, 0.0125)), max(spotAt(r, vec2(0.088, 0.03), vec2(0.013, 0.012)), spotAt(r, vec2(0.03, 0.118), vec2(0.018, 0.012)))));
    color = mix(color, PALE, spots * 0.75);
    // 翅の袋。縦の脈が走り、羽化が近づくと黒く透ける
    float pad = past(0.02 + 0.03 * smoothstep(0.24, 0.12, r.x), 0.006, q.y) * past(0.115, 0.02, r.x) * (1.0 - past(0.128, 0.008, q.y));
    float veins = smoothstep(0.32, 0.46, abs(fract(q.y * 62.0 + r.x * 5.0) - 0.5)) * calm(at, 0.008);
    vec3 bag = mix(mix(BROWN, PALE, 0.22 + 0.4 * veins), mix(${rgb(0x0b0706)}, BROWN, 0.45 * veins), dress);
    color = mix(color, bag, pad);
    color *= 1.0 - 0.45 * ridge(q.y, 0.003);
  }
  vec3 below = mix(CREAM, ${rgb(0x7d6038)}, smoothstep(0.075, 0.02, q.y + (cloud(at.xz * 30.0) - 0.5) * 0.05) * 0.75);
  below *= mix(0.55, 1.0, smoothstep(0.02, 0.045, min(length(q - vec2(0.24, 0.098)), min(length(q - vec2(0.352, 0.104)), length(q - vec2(0.452, 0.098))))));
  return mix(color, below * lifted(plate), beneath(plate));
}

vec3 bellyColor(vec3 at, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float r = (q.x - ${num(BELLY.from)}) / ${num((1 - BELLY.from) / BELLY.rings)};
  float ring = floor(r), t = fract(r), wide = q.y / vTint.r;
  // 節ごとに、淡い斑が左右に2つずつ。5節目と8、9節目は、とくに淡い
  float light = max(1.0 - step(0.5, abs(ring - 4.0)), step(6.5, ring) * (1.0 - step(8.5, ring)));
  float spots = max(spotAt(vec2(t, wide), vec2(0.46, 0.22), vec2(0.3, 0.13)), spotAt(vec2(t, wide), vec2(0.5, 0.68), vec2(0.34, 0.17)));
  vec3 color = mix(ground(at, -0.04), PALE, max(spots * 0.8, light * (0.35 + 0.4 * spots) * (1.0 - smoothstep(0.7, 0.86, t))));
  color = mix(color, INK, smoothstep(0.82, 0.92, t) * 0.8 + 0.5 * past(0.93, 0.03, wide) * (1.0 - light));
  // 裏は淡く、節ごとに暗い点が左右に1つずつ。真ん中には、腸が暗く透ける
  vec3 below = mix(CREAM, ${rgb(0x6b4f2c)}, (1.0 - smoothstep(0.12, 0.34, wide)) * 0.55);
  below = mix(below, BROWN, 0.8 * spotAt(vec2(t, wide), vec2(0.4, 0.58), vec2(0.2, 0.09)));
  below = mix(below, BROWN, smoothstep(0.86, 0.97, t) * 0.45);
  return mix(color, below * lifted(plate), beneath(plate));
}

vec3 legColor(vec4 rig, vec2 plate) {
  float v = plate.y, turn = plate.x * 6.28318, fine = cloud(vec2(v * 9.0, plate.x * 5.0) + rig.yz * 5.0);
  float under = smoothstep(0.0, -0.7, sin(turn));
  vec3 dark = mix(INK, BROWN, fine), pale = mix(PALE, ${rgb(0x6f5433)}, fine * 0.7);
  if (rig.z < 0.5) return pale * mix(0.6, 1.0, smoothstep(0.0, 0.3, v)) * mix(1.0, 1.8, under);
  float bars;
  if (rig.z < 1.5) {
    // 平たい腿には、淡い斑がまだらに抜ける
    vec2 p = vec2(v * 4.6 + 0.35 * cos(turn), cos(turn) * 1.4) + rig.y * 1.7;
    bars = 1.0 - smoothstep(0.5, 0.66, noise(p * 1.9 + 2.0) * 0.55 + noise(p * 4.2) * 0.45 + 0.12 * smoothstep(0.72, 0.5, abs(v - 0.62) * 3.0));
  } else if (rig.z < 2.5) bars = max(ridge(v - 0.05, 0.1), max(ridge(v - 0.42, 0.13), ridge(v - 0.96, 0.12)));
  else bars = max(ridge(v - 0.05, 0.12), smoothstep(0.62, 0.8, v));
  vec3 color = mix(pale, dark, smoothstep(0.3, 0.75, bars));
  return mix(color, mix(CREAM, dark, bars * 0.35) * 2.2, under * 0.8);
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (part(rig, ${num(PIECE.core)})) return vec4(mix(BROWN, PALE, 0.4), 1.0);
  if (part(rig, ${num(PIECE.head)})) return vec4(headColor(at, plate), 1.0);
  if (part(rig, ${num(PIECE.chest)})) return vec4(chestColor(at, rig, plate, dress), 1.0);
  if (part(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at, plate), 1.0);
  if (part(rig, ${num(PIECE.leg)})) return vec4(legColor(rig, plate), 1.0);
  if (part(rig, ${num(PIECE.hair)})) return vec4(${rgb(0x9a8a62)}, 0.5 * hairs(plate, 60.0));
  if (part(rig, ${num(PIECE.gill)})) {
    if (tint.r < 0.5) return vec4(${rgb(0x9c8f78)}, 1.0 - 0.4 * plate.y);
    // 薄い膜の真ん中を、枝分かれした黒い管が走る
    float across = abs(plate.x - 0.5);
    float tube = max(1.0 - smoothstep(0.02, 0.07, across), smoothstep(0.3, 0.44, abs(fract(plate.y * 5.0 - across * 3.0) - 0.5)) * 0.55 * calm(at, 0.006));
    return vec4(mix(${rgb(0x8d7f6a)}, ${rgb(0x33251d)}, max(tube, 0.45 * smoothstep(0.6, 1.0, plate.y))), 0.75);
  }
  if (part(rig, ${num(PIECE.eye)})) return vec4(mix(${rgb(0x0b0b09)}, ${rgb(0x34352b)}, smoothstep(0.3, 1.0, sin(plate.x * 6.28318) * sin(plate.y * 3.14159)) * 0.8), 1.0);
  if (part(rig, ${num(PIECE.claw)})) return vec4(mix(BROWN, INK, plate.y), 1.0);
  if (part(rig, ${num(PIECE.palp)})) return vec4(mix(PALE, BROWN, plate.y), 1.0);
  if (part(rig, ${num(PIECE.horn)})) return vec4(mix(PALE, BROWN, smoothstep(0.0, 0.3, plate.y)), 1.0);
  // 尾は、黒と淡い色の細かな輪が、先まで交互に並ぶ
  float bands = mix(0.42, smoothstep(0.2, 0.3, abs(fract(rig.z * 26.0) - 0.5)), calm(at, 0.03));
  return vec4(mix(INK * 1.3, PALE, bands * (1.0 - 0.45 * rig.z)), 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(PIECE.eye)})) return vec2(0.3, 0.0);
  if (part(rig, ${num(PIECE.gill)}) || part(rig, ${num(PIECE.hair)})) return vec2(0.6, 0.6);
  return vec2(0.56, 0.1);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  float grain = (cloud(spread(at) * 110.0) - 0.5) * calm(at, 0.006);
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  if (part(rig, ${num(PIECE.chest)})) return 0.0014 * grain - 0.0014 * ridge(q.y, 0.003) * (1.0 - beneath(plate));
  if (part(rig, ${num(PIECE.head)}) || part(rig, ${num(PIECE.belly)}) || part(rig, ${num(PIECE.leg)})) return 0.0011 * grain;
  return 0.0;
}`;

export const TANIGAWA: ShellPlan = {
  key: 'tanigawa',
  build,
  motion: crawlMotion(LEGS, { weave: 0.02, neck: 0.2 }),
  surface: SURFACE,
  // 平たい背に、空の映り込みが点になって浮かないようにする
  wet: [0.12, 0.4],
  // 育った個体の約半分は、羽化が近く、翅の袋が黒い
  look: (size, quirk) => ({ dress: size > 1.3 && quirk < 0.5 ? 1 : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
