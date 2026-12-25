import { PIECE } from '../aburazemi/form';
import { CICADA_RELIEF, cicadaMarks, cicadaMotion } from '../aburazemi/skin';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { BRIEF, build, SHAPE, SMUDGES, VEINS } from './form';

/** ヒグラシの色。装いは緑の強い雄で、装わなければ、腹の短い褐色がちの雌 */

const SURFACE = /* glsl */ `
${cicadaMarks(SHAPE, VEINS)}
const vec3 INK = ${rgb(0x1a1713)};
/** 顔と胸の緑。雌では褐色を帯びる */
vec3 leaf(vec3 at, float dress) {
  float broad = cloud(spread(at) * 34.0), fine = cloud(spread(at) * 170.0), mixed = 0.65 * broad + 0.35 * fine;
  return mix(mix(${rgb(0x6a6a38)}, ${rgb(0x9c9658)}, mixed), mix(${rgb(0x44703f)}, ${rgb(0x86a45c)}, mixed), 0.25 + 0.75 * dress);
}
/** 白い粉。まだらに残る */
float bloom(vec3 at) { return smoothstep(0.38, 0.66, cloud(at.xz * vec2(36.0, 44.0) + 6.0)); }

/** 中胸の背の模様。真ん中と両脇に、後ろへ伸びる黒い筋が並ぶ */
float spears(vec3 q) {
  float t = (q.x - 0.17) / 0.12;
  float middle = 1.0 - smoothstep(0.005, 0.0085, q.z + 0.004 * t);
  float inner = 1.0 - smoothstep(0.0095, 0.0135, abs(q.z - 0.027 - 0.004 * t) + 0.016 * max(0.0, t - 0.4));
  float outer = 1.0 - smoothstep(0.011, 0.016, abs(q.z - 0.064) + 0.024 * max(0.0, 0.25 - t));
  float dots_ = 1.0 - smoothstep(0.006, 0.0095, length(vec2(q.x - 0.288, q.z - 0.03)));
  return max(max(middle, dots_), max(inner * (1.0 - past(0.75, 0.08, t)), outer * (1.0 - past(0.95, 0.05, t))));
}
vec3 thoraxColor(vec3 at, float dress) {
  vec3 q = place(at);
  float fine = cloud(at.xz * 150.0), down = 1.0 - past(-0.045, 0.02, q.y);
  vec3 upper = mix(mix(${rgb(0x5f4126)}, ${rgb(0x8f6a40)}, fine), leaf(at, dress), 0.2 + 0.35 * dress + 0.45 * smoothstep(0.06, 0.1, q.z));
  upper = mix(upper, INK, spears(q) * 0.93);
  upper = mix(upper, leaf(at, dress), crossed(q) * 0.8);
  // 胸の下は、粉をふいた淡い青緑
  vec3 under = mix(mix(${rgb(0x8d8158)}, ${rgb(0xc4b98c)}, fine), mix(${rgb(0x7fa878)}, ${rgb(0xbfd8ae)}, fine), 0.3 + 0.7 * dress) * 1.15;
  under = mix(under, ${rgb(0xeceee4)} * 1.25, bloom(at) * mix(0.5, 0.9, sternum(q, 6.0)));
  under *= sockets(q) * (1.0 - 0.66 * sternum(q, 1.0) - 0.12 * sternum(q, 3.5));
  return mix(upper, under, down) * mix(0.5, 1.0, smoothstep(0.095, 0.135, q.x));
}

vec3 bellyColor(vec3 at, float dress) {
  vec3 q = place(at);
  vec2 ring = ringAt(q.x);
  float fine = cloud(at.xz * 150.0), broad = cloud(at.xz * vec2(26.0, 34.0) + ring.y * 1.7), down = 1.0 - past(-0.012, 0.012, q.y);
  // 雄の腹は中が空で、光を透かして赤褐色に明るい。雌は灰褐色で詰まっている
  vec3 skin = mix(mix(${rgb(0x57462f)}, ${rgb(0x94805a)}, 0.6 * broad + 0.4 * fine), mix(${rgb(0x653a26)}, ${rgb(0xa87659)}, 0.6 * broad + 0.4 * fine), dress);
  vec3 upper = mix(skin * 0.7, INK, 0.65 * smoothstep(0.5, 0.95, ring.x));
  vec3 under = skin * 1.22;
  under = mix(under, ${rgb(0xe3dfd2)}, 0.3 * bloom(at) * mix(1.0, 0.6, dress));
  // 節の後ろの縁は淡く、次の節との間に陰が落ちる
  under = mix(under, under * 1.25 + 0.05, past(0.74, 0.08, ring.x) * step(ring.y, 5.5));
  float fold = q.z - 0.073 * smoothstep(0.8, 0.5, q.x);
  under *= 1.0 - 0.55 * ridge(fold, 0.0022) * step(q.x, 0.69);
  vec3 color = mix(upper, under, down);
  color *= 1.0 - 0.66 * ringSeam(ring) * calm(at, 0.008);
  color *= 1.1 - 0.25 * smoothstep(0.03, 0.11, q.z);
  // 腹の先の手前に白い粉、先は暗い褐色
  color = mix(color, ${rgb(0xe9e8e2)}, smoothstep(0.672, 0.69, q.x) * (1.0 - smoothstep(0.708, 0.722, q.x)) * 0.8);
  color = mix(color, mix(${rgb(0x40281a)}, ${rgb(0x87552f)}, fine), past(0.722, 0.006, q.x) * 0.92);
  return color * mix(0.45, 1.0, smoothstep(0.35, 0.4, q.x));
}

vec3 headColor(vec3 at, float dress) {
  vec3 q = place(at);
  vec3 color = leaf(at, dress);
  float up = past(0.0, 0.01, q.y);
  // 頭の上は、単眼を囲む黒い斑と、目の内側の筋
  float mark = max(1.0 - smoothstep(0.013, 0.02, length(vec2((q.x - 0.055) * 0.9, q.z))), ridge(q.z - 0.045 - 0.25 * (q.x - 0.05), 0.0065));
  color = mix(color, INK, mark * up * 0.9);
  float simple = min(length(vec2(q.x - 0.049, q.z)), length(vec2(q.x - 0.058, q.z - 0.0105)));
  color = mix(color, ${rgb(0xb5322a)}, (1.0 - smoothstep(0.0025, 0.0042, simple)) * up);
  color = mix(color, ${rgb(0xe0e8d8)}, 0.45 * bloom(at) * (1.0 - past(-0.035, 0.012, q.y)));
  return color * besideEye(at) * mix(0.5, 1.0, 1.0 - smoothstep(0.095, 0.12, q.x));
}
vec3 noseColor(vec3 at, float dress) {
  vec3 d = noseAt(at);
  float show = calm(at, 0.008);
  // 緑の地に、黒い横縞。上は黒く、真ん中は緑に抜ける
  vec3 color = mix(leaf(at, dress), ${rgb(0x4a9048)}, 0.3 + 0.4 * dress);
  float stripe = (1.0 - ribs(d)) * smoothstep(0.17, 0.3, abs(d.x)) * (1.0 - smoothstep(0.75, 0.95, abs(d.x)));
  color = mix(color, INK, stripe * mix(0.45, 0.85, show) * smoothstep(-0.75, -0.35, d.y));
  color = mix(color, INK, smoothstep(0.35, 0.7, d.y) * 0.8);
  return color * mix(0.55, 1.0, smoothstep(-0.95, -0.5, d.z)) * 1.1;
}
vec3 collarColor(vec3 at, vec2 plate, float dress) {
  float t = abs(plate.x * 2.0 - 1.0), fine = cloud(spread(at) * 110.0);
  // 褐色の面を黒い溝が分け、中央の筋と後ろの襟は緑
  vec3 color = mix(${rgb(0x6d4528)}, ${rgb(0xa06a40)}, fine);
  color = mix(color, INK, max(ridge(t - 0.16 - 0.18 * plate.y, 0.035), ridge(t - 0.5 + 0.1 * plate.y, 0.04)) * 0.9);
  color = mix(color, leaf(at, dress), max(max(1.0 - smoothstep(0.05, 0.1, t), smoothstep(0.7, 0.78, plate.y)), smoothstep(0.66, 0.8, t)));
  color *= 1.0 - 0.6 * ridge(plate.y - 0.7, 0.03);
  return color * mix(0.6, 1.0, smoothstep(0.0, 0.12, plate.y));
}

/** 透き通った膜に、翅脈だけが濃く浮く。w が濃さ */
vec4 veined(vec2 w, float gap, float wide, vec3 line) {
  float pixel = length(fwidth(w)), vein = ink(gap, wide, pixel, 0.28);
  vec3 film = mix(${rgb(0x8f9c86)}, ${rgb(0xc6cdb4)}, cloud(w * vec2(9.0, 22.0)));
  // 細くて淡い脈は、膜の色へ寄せるより、透かして弱める
  return vec4(mix(film, line, pow(vein, 0.6)), mix(0.5, 1.0, smoothstep(0.3, 0.9, vein)));
}
vec4 foreColor(vec3 at, float dress) {
  vec2 w = foreAt(at);
  // 脈は付け根の側で緑、先へ向かって黒褐色
  vec3 line = mix(mix(${rgb(0x6a5530)}, ${rgb(0x55762f)}, dress), ${rgb(0x2b1f17)}, smoothstep(0.22, 0.5, w.x));
  vec4 color = veined(w, foreVein(w).x, 0.0021, line);
  // 横の脈と、縁の近くに並ぶ、煤けた斑
  const vec2 SMUDGE[${SMUDGES.length}] = vec2[](${SMUDGES.map((spot) => `vec2(${spot.map(num).join()})`).join()});
  float dark = 0.0;
  for (int i = 0; i < ${SMUDGES.length}; i++) {
    vec2 d = (w - SMUDGE[i]) / (i < 2 ? vec2(0.014, 0.03) : vec2(0.021, 0.014));
    dark = max(dark, 1.0 - smoothstep(0.6, 1.25, length(d)));
  }
  color = mix(color, vec4(${rgb(0x2a1a11)}, 1.0), dark * 0.95);
  return color;
}
vec4 hindColor(vec3 at, float dress) {
  vec2 w = hindAt(at);
  return veined(w, hindVein(w).x, 0.0026, mix(mix(${rgb(0x6a5530)}, ${rgb(0x55762f)}, dress), ${rgb(0x3a2c20)}, smoothstep(0.2, 0.6, w.x)));
}

vec3 legColor(vec4 rig, vec2 plate, vec3 at, float dress) {
  float v = plate.y, fine = cloud(vec2(v * 22.0, plate.x * 8.0) + rig.y * 5.0);
  vec3 green = mix(mix(${rgb(0x83774a)}, ${rgb(0xb8a76c)}, fine), mix(${rgb(0x7d9850)}, ${rgb(0xbccb86)}, fine), dress);
  vec3 brown = mix(${rgb(0x6f4526)}, ${rgb(0xa87345)}, fine);
  float ends = max(1.0 - smoothstep(0.0, 0.1, v), smoothstep(0.9, 1.0, v));
  if (rig.z < 0.5) return mix(green, ${rgb(0xe3e8d6)}, 0.4 * bloom(at)) * mix(0.35, 1.0, smoothstep(0.1, 0.45, v)) * (1.0 - 0.4 * ridge(v - 0.86, 0.05)) * (1.0 - 0.4 * ridge(abs(plate.x - 0.75) - 0.09, 0.03) * (1.0 - smoothstep(0.7, 0.85, v)));
  if (rig.z < 1.5) return mix(green, brown, 0.55 * smoothstep(0.35, 0.85, abs(sin(plate.x * 6.28318))) + 0.3 * smoothstep(0.7, 1.0, v)) * (1.0 - 0.3 * ends);
  if (rig.z < 2.5) return mix(mix(green, brown, 0.5), brown * 0.8, smoothstep(0.1, 0.7, v)) * (1.0 - 0.25 * ends);
  return brown * 0.6;
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.fore)})) return rig.y > 0.5 ? vec4(mix(mix(${rgb(0x7d6233)}, ${rgb(0x7f8c3c)}, dress), ${rgb(0x6b3a22)}, smoothstep(0.3, 0.6, plate.y)), 1.0) : foreColor(at, dress);
  if (piece(rig, ${num(PIECE.hind)})) return rig.y > 0.5 ? vec4(${rgb(0x6a5a34)}, 1.0) : hindColor(at, dress);
  if (piece(rig, ${num(PIECE.thorax)})) return vec4(thoraxColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.head)})) return vec4(headColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.nose)})) return vec4(noseColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.collar)})) return vec4(collarColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(rig, plate, at, dress), 1.0);
  if (piece(rig, ${num(PIECE.lid)})) {
    float rim = max(smoothstep(0.84, 0.98, plate.y), max(1.0 - smoothstep(0.0, 0.08, plate.x), smoothstep(0.93, 1.0, plate.x)));
    vec3 color = mix(mix(${rgb(0x9a8c62)}, ${rgb(0x9dba84)}, dress), ${rgb(0xeceee2)} * 1.1, 0.35 + 0.5 * bloom(at));
    return vec4(color * (1.0 - 0.6 * rim) * mix(0.55, 1.0, smoothstep(0.0, 0.25, plate.y)) * (gl_FrontFacing ? 1.0 : 0.2), 1.0);
  }
  if (piece(rig, ${num(PIECE.beak)})) return vec4(mix(mix(leaf(at, dress), ${rgb(0xb59a5e)}, smoothstep(0.15, 0.4, plate.y)), ${rgb(0x2a1c12)}, smoothstep(0.82, 0.96, plate.y)), 1.0);
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 d = normalize(eyeAt(at));
    // 緑がかった暗い目。奥に黒い偽の瞳が沈む
    vec3 color = mix(mix(${rgb(0x33291a)}, ${rgb(0x5c4a2e)}, 0.5 + 0.5 * d.y), mix(${rgb(0x2f3f22)}, ${rgb(0x71884a)}, 0.5 + 0.5 * d.y), dress);
    color = mix(color, ${rgb(0x0c0d08)}, (1.0 - smoothstep(0.2, 0.5, length(d.yz - vec2(-0.1, 0.2)))) * 0.88);
    return vec4(color * mix(0.5, 1.0, smoothstep(-0.2, 0.3, d.x)), 1.0);
  }
  return vec4(piece(rig, ${num(PIECE.spine)}) ? ${rgb(0x4a2f1c)} : ${rgb(0x2a1f16)}, 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.16, 0.0);
  if (piece(rig, ${num(PIECE.fore)}) || piece(rig, ${num(PIECE.hind)})) return vec2(0.3, 0.7);
  // 中が空の腹は、水面からの光を通す
  if (piece(rig, ${num(PIECE.belly)})) return vec2(0.42, 0.55);
  if (piece(rig, ${num(PIECE.thorax)}) || piece(rig, ${num(PIECE.lid)})) return vec2(0.55, 0.12);
  return vec2(0.38, 0.12);
}
${CICADA_RELIEF}`;

export const HIGURASHI: ShellPlan = {
  key: 'higurashi',
  build,
  motion: cicadaMotion(BRIEF),
  surface: SURFACE,
  // 雄と雌が半々
  look: (_, quirk) => ({ dress: quirk < 0.5 ? 1 : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
