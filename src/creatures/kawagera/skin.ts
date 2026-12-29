import { num, rgb } from '../fish/glsl';
import { DRAWING } from '../gengoro/skin';
import type { ShellPlan } from '../shell/plan';
import { crawlMotion } from './crawl';
import { BELLY, build, CHEST, EYE, LEGS, PIECE } from './form';

/** オオヤマカワゲラの幼虫の色と動き。黒褐色の地に、淡い黄褐色の唐草模様が左右対称に入る。装いは、模様が淡く黄みの強い個体 */

const SURFACE = /* glsl */ `
${DRAWING}
const vec3 INK = ${rgb(0x150e09)}, TAN = ${rgb(0x8e6242)}, PALE = ${rgb(0xb98f6c)}, CREAM = ${rgb(0xc0ab80)};
/** 左右対称の、唐草のような線。0〜1 */
float scroll(vec2 q, vec2 size, float seed, float wide) {
  vec2 p = q * size;
  p += 0.9 * vec2(noise(p * 0.6 + seed), noise(p * 0.6 + seed + 9.0));
  float f = noise(p + seed) * 0.72 + noise(p * 1.9 + seed * 2.0) * 0.28;
  return 1.0 - smoothstep(wide * 0.6, wide * 1.4, abs(f - 0.5));
}
/** 角のとれた、葉の形の斑。0〜1 */
float leaf(vec2 q, vec2 at, vec2 size, float lean) {
  vec2 d = q - at;
  d = vec2(d.x * cos(lean) - d.y * sin(lean), d.x * sin(lean) + d.y * cos(lean)) / size;
  return 1.0 - smoothstep(0.75, 1.1, length(vec2(d.x, d.y * (1.0 + 0.6 * d.x))));
}
/** 下からは水面を背にして見られるので、陰に沈まないよう明るめにする */
float lifted(vec2 plate) { return mix(1.0, 2.1, smoothstep(-0.15, -0.75, sin(plate.x * 6.28318))); }
/** 下の面か。甲の周りを回る位置から決める */
float beneath(vec2 plate) { return smoothstep(0.04, -0.12, sin(plate.x * 6.28318)); }
float eyeGap(vec3 at) { return length((vec3(abs(at.x), at.yz) - ${`vec3(${num(EYE.at[0])}, ${num(EYE.at[1])}, ${num(0.5 - EYE.at[2])})`}) / ${`vec3(${EYE.radii.map(num).join(', ')})`}); }

vec3 headColor(vec3 at, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  vec3 color = INK;
  // 口先のすぐ後ろを横切る、淡い帯。その後ろに、M の字の斑が並ぶ
  float band = 1.0 - smoothstep(0.0065, 0.0095, abs(q.x - 0.0315 - 1.3 * q.y * q.y + 0.0025 * sin(q.y * 160.0)));
  color = mix(color, PALE, band);
  float marks = max(leaf(q, vec2(0.054, 0.007), vec2(0.011, 0.0048), 0.5), max(leaf(q, vec2(0.056, 0.03), vec2(0.0095, 0.0055), -0.7), leaf(q, vec2(0.062, 0.052), vec2(0.009, 0.0055), 0.6)));
  marks = max(marks, max(leaf(q, vec2(0.08, 0.019), vec2(0.0085, 0.006), -0.4), leaf(q, vec2(0.083, 0.044), vec2(0.0075, 0.0068), 0.9)));
  color = mix(color, PALE, marks);
  // 後ろの縁と、目の後ろの淡い所
  float rear = past(0.1, 0.004, q.x - 0.25 * q.y * q.y);
  color = mix(color, mix(TAN, INK, scroll(q, vec2(120.0, 90.0), 3.0, 0.09)), rear * 0.9);
  color = mix(color, PALE, smoothstep(1.7, 1.45, eyeGap(at)));
  color = mix(color, INK, smoothstep(1.3, 1.1, eyeGap(at)));
  // 大あごの上の唇は、赤みを帯びる
  color = mix(color, ${rgb(0x6a3a1c)}, 1.0 - smoothstep(0.004, 0.009, q.x));
  vec3 below = mix(${rgb(0xa9784a)}, CREAM, smoothstep(0.02, 0.07, q.x + (cloud(at.xz * 60.0) - 0.5) * 0.04));
  // 下唇と小あごの合わせ目
  float seams = max(ridge(q.y - 0.03 + 0.25 * q.x, 0.0022) * (1.0 - past(0.085, 0.008, q.x)), max(ridge(q.x - 0.052, 0.0022) * (1.0 - past(0.032, 0.003, q.y)), ridge(q.y, 0.0016) * (1.0 - past(0.05, 0.004, q.x))));
  below *= 1.0 - 0.5 * seams;
  return mix(color, below * lifted(plate), beneath(plate));
}

vec3 chestColor(vec3 at, vec4 rig, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  int order = int(rig.y + 0.5);
  vec3 color;
  float gap = vTint.r - q.y;
  if (order == 0) {
    // 前胸は、淡い縁、黒い輪、その中に細かな唐草。真ん中を2本の線が縦に走る
    float rimmed = min(gap, min(q.x - ${num(CHEST[0][0] + 0.002)}, ${num(CHEST[0][1] - 0.002)} - q.x));
    float maze = scroll(q, vec2(62.0, 58.0), 5.0, 0.085);
    color = mix(INK, PALE, maze * past(0.016, 0.002, q.y));
    color = mix(color, PALE, 1.0 - smoothstep(0.001, 0.0024, abs(q.y - 0.0095)));
    color = mix(INK, color, smoothstep(0.022, 0.026, rimmed));
    color = mix(mix(TAN, ${rgb(0x9b7048)}, cloud(at.xz * 60.0)), color, smoothstep(0.0125, 0.0165, rimmed));
  } else {
    float from = order == 1 ? ${num(CHEST[1][0])} : ${num(CHEST[2][0])};
    vec2 r = vec2(q.x - from, q.y);
    // 中胸と後胸は、葉の形の斑が真ん中の線の両側に開く
    float spots = max(leaf(r, vec2(0.03, 0.011), vec2(0.021, 0.0068), -0.25), leaf(r, vec2(0.06, 0.02), vec2(0.022, 0.0105), -0.75));
    spots = max(spots, max(leaf(r, vec2(0.094, 0.014), vec2(0.016, 0.009), 0.5), leaf(r, vec2(0.052, 0.05), vec2(0.021, 0.0085), 0.65)));
    spots = max(spots, max(leaf(r, vec2(0.087, 0.045), vec2(0.0125, 0.0115), 0.2), leaf(r, vec2(0.024, 0.056), vec2(0.0095, 0.008), 0.0)));
    spots = max(spots, max(leaf(r, vec2(0.118, 0.028), vec2(0.013, 0.0085), -0.5), leaf(r, vec2(0.02, 0.031), vec2(0.0085, 0.0065), 0.8)));
    // 斑の間は、細い唐草で埋まる。後ろ寄りだけ、墨を流したように黒い
    float dark = ridge(r.x - 0.108, 0.02) * past(0.03, 0.008, q.y);
    spots = max(spots, 0.5 * scroll(q, vec2(46.0, 62.0), order == 1 ? 21.0 : 34.0, 0.045) * (1.0 - dark));
    spots *= 1.0 - 0.75 * scroll(q, vec2(80.0, 90.0), 11.0, 0.05);
    color = mix(INK, mix(TAN, PALE, cloud(at.xz * 44.0)), spots);
    // 翅の袋は、縁から黄褐色が差し、真ん中に黒い筋が残る
    float pad = past(0.074, 0.006, q.y) * past(0.062, 0.02, r.x);
    float streak = ridge(q.y - 0.098 + 0.22 * (r.x - 0.12), 0.008);
    color = mix(color, mix(TAN, INK, max(streak * 0.9, scroll(q, vec2(60.0, 80.0), 2.0, 0.035) * 0.6)), pad);
    color = mix(color, INK, (1.0 - smoothstep(0.002, 0.005, gap)) * 0.8);
  }
  vec3 below = mix(CREAM, ${rgb(0xc7a06a)}, smoothstep(0.35, 0.75, cloud(at.xz * 38.0)) * 0.7);
  // 腹側の、Y の字の溝と脚の付け根の陰
  float s = q.x - (order == 0 ? ${num(CHEST[0][0])} : order == 1 ? ${num(CHEST[1][0])} : ${num(CHEST[2][0])});
  below *= 1.0 - 0.45 * max(ridge(q.y, 0.0022) * (1.0 - past(0.075, 0.006, s)), ridge(q.y - max(0.0, s - 0.07) * 0.8, 0.0026) * past(0.07, 0.006, s));
  below *= mix(0.55, 1.0, smoothstep(0.018, 0.04, length(vec2(s - 0.075, q.y - 0.072))));
  return mix(color, below * lifted(plate), beneath(plate));
}

vec3 bellyColor(vec3 at, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float r = (q.x - ${num(BELLY.from)}) / ${num((1 - BELLY.from) / BELLY.rings)};
  float ring = floor(r), t = fract(r), wide = q.y / vTint.r;
  float late = smoothstep(2.0, 6.0, ring);
  // 節の前の縁は淡い黄色、後ろの縁は赤茶の細い線。後ろの節ほど、斑が大きく分かれる
  float wave = (cloud(vec2(ring * 7.0, wide * 5.0)) - 0.5) * 0.3;
  float pair = max(leaf(vec2(t, wide), vec2(0.5, 0.27), vec2(0.36, 0.19), wave), leaf(vec2(t, wide), vec2(0.52, 0.72), vec2(0.36, 0.16), -wave));
  vec3 color = mix(INK, mix(TAN, PALE, 0.3 + 0.4 * late), pair * mix(0.55, 1.0, late));
  color = mix(color, CREAM, (1.0 - smoothstep(0.06, 0.13, t)) * (1.0 - late) * 0.85);
  color = mix(color, ${rgb(0x7a4a26)}, smoothstep(0.8, 0.86, t) * 0.8);
  color = mix(color, INK, smoothstep(0.93, 0.98, t));
  color = mix(color, INK * 1.1, past(8.95, 0.05, r));
  vec3 below = mix(CREAM, ${rgb(0xb58752)}, smoothstep(0.25, 0.9, wide * 0.6 + cloud(at.xz * 30.0) * 0.5));
  below = mix(below, ${rgb(0x6d4524)}, smoothstep(0.82, 0.96, t) * 0.65);
  below = mix(below, ${rgb(0x5b371c)}, past(8.95, 0.1, r) * 0.7);
  return mix(color, below * lifted(plate), beneath(plate));
}

vec3 legColor(vec4 rig, vec2 plate) {
  float v = plate.y, turn = plate.x * 6.28318, fine = cloud(vec2(v * 9.0, plate.x * 6.0) + rig.yz * 5.0);
  float ends = max(1.0 - smoothstep(0.0, 0.08, v), smoothstep(0.93, 1.0, v));
  if (rig.z < 0.5) return mix(CREAM, TAN, fine) * mix(0.6, 1.0, smoothstep(0.0, 0.3, v));
  if (rig.z < 1.5) {
    // 腿は、淡い上の面を、黒い縁が縦に挟む。ひざの手前も黒い
    float edge = smoothstep(0.62, 0.86, abs(cos(turn)));
    vec3 color = mix(mix(TAN, PALE, 0.25 + 0.5 * fine), INK, max(edge * 0.88, smoothstep(0.78, 0.92, v) * 0.9));
    color = mix(color, mix(${rgb(0x8a6540)}, TAN, fine), smoothstep(-0.2, -0.7, sin(turn)) * 0.85) * mix(1.0, 2.6, smoothstep(0.0, -0.7, sin(turn)));
    return mix(color, PALE, smoothstep(0.955, 0.985, v) * 0.7);
  }
  if (rig.z < 2.5) return mix(mix(${rgb(0x8d5c34)}, ${rgb(0xab7a4c)}, fine), INK, (1.0 - smoothstep(0.02, 0.12, v)) * 0.5) * (1.0 - 0.3 * ends);
  return mix(${rgb(0x8f5226)}, ${rgb(0x5a2e13)}, smoothstep(0.4, 1.0, v));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  vec3 color;
  if (part(rig, ${num(PIECE.core)})) color = CREAM * 0.9;
  else if (part(rig, ${num(PIECE.head)})) color = headColor(at, plate);
  else if (part(rig, ${num(PIECE.chest)})) color = chestColor(at, rig, plate);
  else if (part(rig, ${num(PIECE.belly)})) color = bellyColor(at, plate);
  else if (part(rig, ${num(PIECE.leg)})) color = legColor(rig, plate);
  else if (part(rig, ${num(PIECE.hair)})) return vec4(${rgb(0xe6d9bd)}, 0.62 * hairs(plate, 64.0));
  else if (part(rig, ${num(PIECE.gill)})) {
    // 白い羽毛のようなえら。先ほど透ける
    return vec4(mix(${rgb(0xb0a784)}, ${rgb(0xebe5cc)}, plate.y), 1.0 - 0.45 * plate.y);
  }
  else if (part(rig, ${num(PIECE.eye)})) return vec4(mix(${rgb(0x070608)}, ${rgb(0x2c2a34)}, smoothstep(0.5, 1.0, sin(plate.x * 6.28318)) * 0.6), 1.0);
  else if (part(rig, ${num(PIECE.claw)})) color = mix(${rgb(0x8a4c20)}, ${rgb(0x2a140a)}, plate.y);
  else if (part(rig, ${num(PIECE.palp)})) color = mix(${rgb(0xd2a470)}, ${rgb(0x8f5a30)}, plate.y);
  else {
    // 触角と尾は赤茶で、細かい節が並ぶ。尾は先へ向かって黒ずむ
    bool tail = part(rig, ${num(PIECE.tail)});
    color = tail ? mix(${rgb(0xa4532a)}, ${rgb(0x2c100b)}, smoothstep(0.02, 0.6, rig.z)) : mix(${rgb(0xdcb888)}, ${rgb(0x9c5228)}, smoothstep(0.03, 0.09, rig.z));
    color *= 1.0 - 0.3 * smoothstep(0.3, 0.45, abs(fract(rig.z * 34.0) - 0.5)) * calm(at, 0.012);
  }
  return vec4(mix(color, color * vec3(1.2, 1.08, 0.72) + vec3(0.03, 0.02, 0.0), dress * 0.7), 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(PIECE.eye)})) return vec2(0.22, 0.0);
  if (part(rig, ${num(PIECE.gill)}) || part(rig, ${num(PIECE.hair)})) return vec2(0.65, 0.8);
  return vec2(0.56, 0.08);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  float grain = (cloud(spread(at) * 120.0) - 0.5) * calm(at, 0.006);
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  if (part(rig, ${num(PIECE.chest)})) return 0.0012 * grain - 0.0012 * ridge(q.y, 0.002) * (1.0 - beneath(plate)) - 0.001 * ridge(vTint.r - q.y - 0.014, 0.0026) * step(rig.y, 0.5);
  if (part(rig, ${num(PIECE.head)}) || part(rig, ${num(PIECE.belly)}) || part(rig, ${num(PIECE.leg)})) return 0.0008 * grain;
  return 0.0;
}`;

export const KAWAGERA: ShellPlan = {
  key: 'kawagera',
  build,
  motion: crawlMotion(LEGS, { weave: 0.055, neck: 0.125 }),
  surface: SURFACE,
  // 平たい背に、空の映り込みが点になって浮かないようにする
  wet: [0.1, 0.42],
  // 約3割が、黄みの強い個体
  look: (_, quirk) => ({ dress: quirk < 0.3 ? 1 : 0, tone: 0.92 + 0.18 * ((quirk * 7.31) % 1) }),
};
