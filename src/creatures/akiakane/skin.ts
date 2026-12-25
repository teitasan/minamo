import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { buildDragonfly, JOINT, PIECE, SHAPE } from './form';
import { kitOf, motionOf, wingOf } from './parts';

/** アキアカネの色。装いは、腹の赤い成熟した雄で、装わなければ橙がかった黄褐色の雌や若い個体 */

const SURFACE = /* glsl */ `
${kitOf(SHAPE)}
${wingOf(SHAPE, { cell: 0.0165, bold: 0.0021, nodus: [0.5, 0.42], stigma: [0.835, 0.915], rungs: 8, ink: 0x2b1d15, costa: 0x6d3a20, mark: 0x8f3a1c, film: 0xabb8b2, stain: 0xc9812f, stained: [0.1, 0.075] })}

/** 胸の傾きを戻した、前後の位置 */
float upright(vec3 q) { return q.x - 0.36 * (q.y + 0.03); }
/** 胸の横の黒い筋。真ん中の筋は、上へ向かって細く尖る（ナツアカネは角ばって切れ、ノシメトンボは太いまま上まで届く） */
float stripes(vec3 q) {
  float k = upright(q), h = (q.y + 0.118) / 0.164;
  float wander = (noise(vec2(h * 7.0, k * 30.0)) - 0.5) * 0.007;
  float front = bar(k - 0.168 + wander, 0.0034, 0.0012) * smoothstep(0.98, 0.88, h);
  float point = 0.0105 * (1.0 - smoothstep(0.3, 0.86, h));
  float middle = bar(k - 0.221 + wander * 0.6, point, 0.0011) * step(0.0009, point);
  float rear = bar(k - 0.286 - wander, 0.0048 - 0.0018 * h, 0.0012) * smoothstep(0.96, 0.86, h);
  // 下の縁では、黒が筋の根元で広がって隣とつながる。間に気門の黒い点
  float arch = 0.5 + 0.5 * cos((k - 0.168) / 0.056 * 6.28318);
  float join = bar(h - 0.17 - 0.05 * arch, 0.022 + 0.045 * arch * arch, 0.016) * smoothstep(0.146, 0.156, k) * (1.0 - smoothstep(0.3, 0.315, k)) * smoothstep(0.24, 0.4, noise(vec2(k * 90.0, h * 9.0)) + 0.35 * arch);
  float pore = 1.0 - smoothstep(0.004, 0.0062, length(vec2(k - 0.25, (h - 0.47) * 0.1)));
  return max(max(front, middle), max(max(rear, join), pore));
}
vec3 thoraxColor(vec3 at, float dress) {
  vec3 q = place(at);
  float k = upright(q), h = (q.y + 0.118) / 0.164, fine = cloud(spread(at) * 150.0), broad = cloud(spread(at) * 38.0);
  vec3 flank = mix(mix(${rgb(0xb79a3c)}, ${rgb(0xe3cf6c)}, broad), mix(${rgb(0x9f5f28)}, ${rgb(0xd29048)}, broad), dress);
  vec3 back = mix(mix(${rgb(0x7a5226)}, ${rgb(0xa8783a)}, broad), mix(${rgb(0x6d3d1c)}, ${rgb(0x9b5f2c)}, broad), dress);
  vec3 color = mix(flank, back, smoothstep(0.62, 0.86, h));
  // 雄は、胸の横の下寄りに赤みが差す
  color = mix(color, ${rgb(0xb5481f)}, dress * smoothstep(0.42, 0.6, noise(vec2(k * 55.0, h * 7.0))) * smoothstep(0.55, 0.25, h) * 0.7);
  // 翅の付け根は、赤みを帯びる
  float socket = min(length(vec2((q.x - 0.225) * 0.7, q.y - 0.02)), length(vec2((q.x - 0.3) * 0.5, q.y - 0.018)));
  color = mix(color, mix(${rgb(0x9b5a24)}, ${rgb(0xb03a1c)}, dress), 1.0 - smoothstep(0.009, 0.019, socket + 0.008 * (fine - 0.5)));
  color *= 0.84 + 0.32 * fine;
  // 下の面。脚の付け根の後ろに、縁の黒い淡い板が左右に並ぶ
  float under = 1.0 - smoothstep(0.05, 0.13, h);
  vec3 plate = mix(${rgb(0xe0c57a)}, ${rgb(0xd9a35c)}, dress) * (0.86 + 0.28 * fine);
  color = mix(color, plate * 1.25, under);
  float black = stripes(q) * (1.0 - under);
  black = max(black, under * max(bar(q.z, 0.0022, 0.001), bar(k - 0.262 - 9.0 * q.z * q.z, 0.0026, 0.001)));
  black = max(black, under * (1.0 - smoothstep(0.228, 0.246, k + 0.1 * q.z)) * 0.8);
  color = mix(color, ${rgb(0x1c130d)}, black * 0.94);
  return color * mix(0.4, 1.0, smoothstep(0.112, 0.15, q.x));
}
vec3 abdomenColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  vec3 node = nodeAt(q.x);
  // 腹の真下が 1、背が -1
  float low = cos(plate.x * 6.28318), fine = cloud(vec2(q.x * 120.0, plate.x * 22.0)), broad = cloud(vec2(q.x * 30.0, plate.x * 9.0 + 4.0));
  vec3 red = mix(${rgb(0xb3200f)}, ${rgb(0xe04a26)}, broad), ochre = mix(${rgb(0xb8741f)}, ${rgb(0xe2a544)}, broad);
  vec3 color = mix(ochre, red, dress);
  // 横から下は、いくらか橙に淡い
  color = mix(color, mix(${rgb(0xe8bd62)}, ${rgb(0xea7440)}, dress), smoothstep(0.05, 0.6, low) * 0.75);
  color *= 0.86 + 0.28 * fine;
  // 3〜8番目の節の横の下寄りに、後ろほど太い黒い斑
  float mid = step(2.5, node.y) * (1.0 - step(8.5, node.y));
  float tall = 0.09 + 0.16 * smoothstep(0.3, 0.95, node.x);
  float wedge = bar(low - 0.36, tall, 0.05) * smoothstep(0.3, 0.42, node.x) * (1.0 - smoothstep(0.93, 0.99, node.x)) * mid;
  color = mix(color, ${rgb(0x1f130d)}, wedge * 0.93);
  // 背の、8番目と9番目の節の黒い点
  color = mix(color, ${rgb(0x2a1710)}, bar(node.y - 8.5, 0.6, 0.01) * bar(low + 0.94, 0.05, 0.03) * smoothstep(0.35, 0.6, node.x) * 0.8);
  // 真下は、背の殻の縁が折れ込み、その間に黒ずんだ細い板が並ぶ
  float down = smoothstep(0.5, 0.7, low);
  vec2 plate_ = sternite(q.z, node, 0.0105);
  vec3 sheet = mix(mix(${rgb(0x2c1d14)}, ${rgb(0x4a3323)}, fine), mix(${rgb(0xb98f55)}, ${rgb(0xb36a40)}, dress), plate_.y * 0.8);
  sheet *= 1.0 - 0.5 * bar(q.z, 0.0009, 0.0007);
  color = mix(color, sheet, (1.0 - smoothstep(0.84, 1.0, plate_.x)) * down);
  color *= 1.0 - 0.6 * bar(plate_.x - 1.02, 0.1, 0.1) * down;
  // 折れ込んだ縁は、いくらか淡い
  color *= 1.0 + 0.16 * bar(plate_.x - 1.45, 0.28, 0.2) * down;
  // 下からは水面を背にして見られるので、陰に沈まないよう明るめにする
  color *= 1.0 + 0.45 * smoothstep(0.2, 0.8, low);
  // 節の後ろの縁の黒い輪と、次の節の始まりの陰
  float ring = max(1.0 - smoothstep(0.0, 0.0022, node.x * node.z), smoothstep(0.0026, 0.0012, (1.0 - node.x) * node.z));
  color = mix(color, color * 1.16 + 0.02, smoothstep(0.76, 0.9, node.x) * 0.7);
  color *= 1.0 - ring * mix(0.5, 0.74, smoothstep(-0.5, 0.3, low)) * mix(0.6, 1.0, calm(at, 0.005));
  return color * mix(0.55, 1.0, smoothstep(0.352, 0.385, q.x));
}
vec3 faceColor(vec3 at, float dress) {
  vec3 q = place(at);
  float fine = cloud(spread(at) * 190.0);
  vec3 color = mix(mix(${rgb(0xb79b45)}, ${rgb(0xe0cc7c)}, fine), mix(${rgb(0xa9602a)}, ${rgb(0xd98f48)}, fine), dress);
  // 額と頭楯、上唇の間の溝
  float seams = max(bar(q.y + 0.0535 - 0.12 * q.z, 0.0012, 0.0008), bar(q.y + 0.074 - 0.3 * q.z, 0.0012, 0.0008));
  color *= 1.0 - 0.55 * seams;
  // 額の上の黒い線と、頭の上のこぶ
  color = mix(color, ${rgb(0x1a100b)}, bar(q.y + 0.003, 0.0048, 0.0015) * 0.95);
  // 顔の下の面は、大きな下唇。左右の板が真ん中で合わさる
  float under = smoothstep(0.022, 0.027, q.x + 0.35 * (q.y + 0.092)) * smoothstep(-0.076, -0.082, q.y);
  vec3 lip = mix(${rgb(0xe2cd7c)}, ${rgb(0xd89c54)}, dress) * (0.88 + 0.26 * fine);
  lip *= 1.0 - 0.65 * max(bar(q.z, 0.0009, 0.0007) * step(q.x, 0.062), max(bar(q.x - 0.063 - 6.0 * q.z * q.z, 0.0012, 0.0009), bar(q.x + 0.35 * (q.y + 0.092) - 0.029, 0.0022, 0.001)));
  color = mix(color, lip * 1.2, under);
  return color * mix(1.0, 0.45, smoothstep(0.05, 0.075, q.x) * (1.0 - under));
}
vec3 eyeColor(vec3 at, float dress) {
  vec3 d = gaze(at);
  // 上の半分は赤褐色、下の半分は黄緑で、下には小さな黒い点が散る
  float below = smoothstep(0.12, -0.28, d.y + 0.1 * d.z);
  vec3 top = mix(${rgb(0x4e1f12)}, ${rgb(0x8a3e22)}, smoothstep(0.9, 0.0, d.y));
  vec3 bottom = mix(mix(${rgb(0x8f9a3e)}, ${rgb(0xc4c46a)}, smoothstep(0.0, -0.9, d.y)), mix(${rgb(0x9c7a30)}, ${rgb(0xd0b052)}, smoothstep(0.0, -0.9, d.y)), dress);
  vec3 color = mix(top, bottom, below);
  float dots = smoothstep(0.7, 0.8, noise(vec2(d.x * 6.5 + d.y * 4.0, d.z * 6.5 - d.y * 3.0) + 3.0));
  color = mix(color, ${rgb(0x2a1c10)}, dots * below * 0.75);
  color = mix(color, ${rgb(0x1a0d08)}, (1.0 - smoothstep(0.1, 0.3, length(d.yz - vec2(0.05, 0.3)))) * 0.6);
  color *= 1.0 - 0.12 * facets(at, d);
  // 後ろの縁の黒い枠
  return mix(color, ${rgb(0x17100c)}, smoothstep(-0.72, -0.86, d.z));
}
vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float fine = cloud(vec2(plate.y * 30.0, plate.x * 7.0) + rig.y * 5.0);
  vec3 black = mix(${rgb(0x17110e)}, ${rgb(0x34261d)}, fine);
  if (rig.z < ${num(JOINT.coxa + 0.5)}) {
    vec3 root = mix(${rgb(0xc9ab5c)}, ${rgb(0xb97a3c)}, dress) * (0.8 + 0.4 * fine);
    return mix(root, black, max(smoothstep(0.66, 0.8, plate.y), bar(plate.y - 0.36, 0.05, 0.05) * 0.7)) * mix(0.45, 1.0, smoothstep(0.1, 0.4, plate.y));
  }
  // 腿の内側に、黄色い筋が通る
  float inner = smoothstep(0.35, 0.8, -sin(plate.x * 6.28318)) * step(rig.z, ${num(JOINT.femur + 0.5)}) * (1.0 - smoothstep(0.6, 0.85, plate.y));
  return mix(black, ${rgb(0xb8933f)}, inner * mix(0.75, 0.2, step(0.5, rig.y)));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.wing)})) return wingCoat(tint, rig.y, dress);
  if (piece(rig, ${num(PIECE.trunk)})) return vec4(mix(thoraxColor(at, dress), abdomenColor(at, plate, dress), smoothstep(0.35, 0.356, 0.5 - at.z)), 1.0);
  if (piece(rig, ${num(PIECE.eye)})) return vec4(eyeColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.face)})) return vec4(faceColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.nape)})) {
    vec3 q = place(at);
    float patch_ = smoothstep(0.5, 0.6, noise(vec2(q.y * 60.0, 2.0))) * smoothstep(0.03, 0.036, q.z);
    return vec4(mix(${rgb(0x1a120d)}, ${rgb(0xc7a94e)}, patch_ * 0.9), 1.0);
  }
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(at, rig, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.tail)})) return vec4(mix(${rgb(0xc08a3a)}, ${rgb(0xc8401f)}, dress) * (1.0 - 0.6 * smoothstep(0.7, 1.0, plate.y)), 1.0);
  if (piece(rig, ${num(PIECE.horn)})) return vec4(${rgb(0x1a120e)}, 1.0);
  return vec4(tint, 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.wing)})) return vec2(0.3, 0.95);
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.14, 0.0);
  if (piece(rig, ${num(PIECE.trunk)})) return at.z > 0.145 ? vec2(0.62, 0.08) : vec2(0.38, 0.14);
  // 黒い脚が、空を映して灰色に光らないようにする
  if (piece(rig, ${num(PIECE.leg)})) return vec2(0.78, 0.05);
  return vec2(0.4, 0.1);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  if (!piece(rig, ${num(PIECE.trunk)})) return 0.0;
  vec3 q = place(at);
  float pits = (cloud(spread(at) * 230.0) - 0.5) * 0.0009 * calm(at, 0.005);
  if (q.x > 0.355) return pits * 0.4 - 0.0009 * bar(q.z - 0.0125, 0.0012, 0.0012) * smoothstep(-0.03, -0.04, q.y);
  float k = upright(q);
  return pits - 0.0008 * max(ridge(k - 0.168, 0.003), max(ridge(k - 0.221, 0.003), ridge(k - 0.286, 0.003))) * smoothstep(-0.1, -0.08, q.y);
}`;

export const AKIAKANE: ShellPlan = {
  key: 'akiakane',
  build: buildDragonfly(SHAPE),
  motion: motionOf(SHAPE),
  surface: SURFACE,
  look: (_, quirk) => ({ dress: quirk < 0.5 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
