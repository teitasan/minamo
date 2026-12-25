import { buildDragonfly, JOINT, PIECE } from '../akiakane/form';
import { kitOf, motionOf, wingOf } from '../akiakane/parts';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { SHAPE } from './form';

/** オニヤンマの色。黒地に黄色。装いは雌で、翅の付け根が橙がかる */

const SURFACE = /* glsl */ `
${kitOf(SHAPE)}
${wingOf(SHAPE, { cell: 0.0105, bold: 0.00155, nodus: [0.52, 0.43], stigma: [0.83, 0.915], rungs: 17, ink: 0x17130f, costa: 0xb9a62a, mark: 0x120e0b, film: 0xa8b6b2, stain: 0xc78327, stained: [0.02, 0.16] })}

const vec3 YELLOW = ${rgb(0xf2d21c)};
vec3 pitch(float fine) { return mix(${rgb(0x0f0d0b)}, ${rgb(0x2b2620)}, fine); }
/** 胸の傾きを戻した、前後の位置 */
float upright(vec3 q) { return q.x - 0.36 * (q.y + 0.032); }
/** 胸の黄色い所。横に太い帯が二本、前の面にハの字、背の翅の間に点が並ぶ */
float thoraxMarks(vec3 q) {
  float k = upright(q), h = (q.y + 0.11) / 0.147;
  // 帯は、上が広く、下の端が丸い
  float ends = smoothstep(0.1, 0.2, h) * smoothstep(0.97, 0.89, h);
  float first = bar(k - 0.162 - 0.006 * (h - 0.5), 0.0105 + 0.003 * h, 0.0014) * ends;
  float second = bar(k - 0.216 - 0.004 * (h - 0.5), 0.0125 + 0.002 * h, 0.0014) * ends;
  // 二本の間の、小さな点
  float speck = 1.0 - smoothstep(0.0025, 0.004, length(vec2(k - 0.19, (h - 0.3) * 0.12)));
  float hook = bar(q.z - 0.022 - 0.5 * (0.13 - k), 0.0062, 0.0014) * smoothstep(0.108, 0.114, k) * (1.0 - smoothstep(0.136, 0.141, k)) * smoothstep(0.5, 0.62, h);
  float top = smoothstep(0.86, 0.92, h);
  float studs = max(1.0 - smoothstep(0.0062, 0.0078, length(vec2(q.x - 0.195, (q.z - 0.0085) * 1.1))), 1.0 - smoothstep(0.006, 0.0076, length(vec2((q.x - 0.236) * 0.9, q.z - 0.009))));
  float collar = bar(q.x - 0.098, 0.003, 0.0012) * smoothstep(0.55, 0.7, h) * (1.0 - smoothstep(0.016, 0.02, q.z));
  return max(max(max(first, second), speck), max(max(hook, studs * top), collar));
}
vec3 thoraxColor(vec3 at) {
  vec3 q = place(at);
  float h = (q.y + 0.11) / 0.147, k = upright(q), fine = cloud(spread(at) * 150.0);
  vec3 color = mix(pitch(fine), YELLOW * (0.84 + 0.24 * fine), thoraxMarks(q));
  // 下の面。脚の付け根の後ろの板は黒褐色で、縁に黄色い斑
  float under = 1.0 - smoothstep(0.05, 0.13, h);
  vec3 plate = mix(${rgb(0x2a211a)}, ${rgb(0x54443a)}, fine);
  plate = mix(plate, YELLOW * 0.95, (1.0 - smoothstep(0.0075, 0.0095, length(vec2((k - 0.222) * 0.7, q.z - 0.02)))));
  plate *= 1.0 - 0.6 * max(bar(q.z, 0.0014, 0.001), bar(k - 0.2 - 8.0 * q.z * q.z, 0.0016, 0.001));
  color = mix(color, plate, under);
  return color * mix(0.4, 1.0, smoothstep(0.09, 0.122, q.x));
}
/** 腹の節の黄色い輪。2番目の節は太く、9番目からは途切れる */
float hoop(vec3 q, vec3 node, float low) {
  float place_ = (node.x - 0.5) * node.z;
  float wide = node.y < 1.5 ? 0.0 : node.y < 2.5 ? 0.0135 : node.y < 8.5 ? 0.0088 : 0.0;
  // 横へ下りるほど細くなり、真下では切れる
  wide *= mix(1.0, 0.72, smoothstep(-0.5, 0.5, low)) * (1.0 - 0.3 * step(7.5, node.y));
  float ring = bar(place_ + 0.0035 * smoothstep(-0.2, 0.7, low), wide, 0.0011) * step(0.001, wide);
  // 輪を二つに割る、細い黒い線
  ring *= 1.0 - 0.75 * bar(place_ + 0.0012, 0.0009, 0.0007) * (1.0 - smoothstep(-0.2, 0.3, low)) * step(2.5, node.y);
  float side = bar(low - 0.35, 0.22, 0.06) * step(8.5, node.y) * (1.0 - step(9.5, node.y)) * bar(place_ + 0.004, 0.0075, 0.0015);
  float flank = bar(low - 0.2, 0.3, 0.08) * (1.0 - step(1.5, node.y)) * smoothstep(0.35, 0.5, node.x);
  return max(max(ring, side), flank);
}
vec3 abdomenColor(vec3 at, vec2 plate) {
  vec3 q = place(at);
  vec3 node = nodeAt(q.x);
  float low = cos(plate.x * 6.28318), fine = cloud(vec2(q.x * 130.0, plate.x * 22.0));
  vec3 color = mix(pitch(fine), YELLOW * (0.84 + 0.24 * fine), hoop(q, node, low));
  // 真下は、背の殻の縁が折れ込み、その間に褐色の細い板が並ぶ
  float down = smoothstep(0.5, 0.7, low);
  vec2 plate_ = sternite(q.z, node, 0.0074);
  vec3 sheet = mix(mix(${rgb(0x2b2019)}, ${rgb(0x4a392c)}, fine), ${rgb(0x9a7f4e)}, plate_.y * 0.7);
  sheet *= 1.0 - 0.5 * bar(q.z, 0.0007, 0.0006);
  color = mix(color, sheet, (1.0 - smoothstep(0.84, 1.0, plate_.x)) * down);
  color = mix(color, ${rgb(0x5c4c3c)}, bar(plate_.x - 1.08, 0.1, 0.1) * down * 0.7);
  color *= 1.0 + 0.3 * smoothstep(0.2, 0.8, low);
  // 節の継ぎ目
  float seam = max(1.0 - smoothstep(0.0, 0.0026, node.x * node.z), smoothstep(0.003, 0.0012, (1.0 - node.x) * node.z));
  color = mix(color, color * 1.25 + 0.012, smoothstep(0.8, 0.93, node.x) * 0.8);
  color *= 1.0 - 0.7 * seam;
  return color * mix(0.55, 1.0, smoothstep(0.262, 0.285, q.x));
}
vec3 faceColor(vec3 at) {
  vec3 q = place(at);
  float fine = cloud(spread(at) * 190.0);
  // 黒い顔に、額の上、頭楯、上唇の黄色い帯が重なる
  float marks = bar(q.y + 0.0155, 0.0052, 0.0012) * smoothstep(0.0015, 0.0035, q.z);
  marks = max(marks, bar(q.y + 0.049 - 0.1 * q.z, 0.0085, 0.0012));
  marks = max(marks, (1.0 - smoothstep(0.0065, 0.0085, length(vec2((q.z - 0.0135) * 0.8, (q.y + 0.07) * 1.15)))) * step(q.x, 0.04));
  vec3 color = mix(pitch(fine), YELLOW * (0.86 + 0.2 * fine), marks);
  color *= 1.0 - 0.5 * max(bar(q.y + 0.0605 - 0.12 * q.z, 0.001, 0.0008), bar(q.y + 0.039, 0.001, 0.0008));
  // 顔の下の面は、大きな下唇。真ん中の板を、左右の板が挟む
  float under = smoothstep(0.024, 0.028, q.x + 0.35 * (q.y + 0.085)) * smoothstep(-0.07, -0.076, q.y);
  vec3 lip = mix(${rgb(0x8a7034)}, ${rgb(0xbd9f4c)}, fine);
  lip *= 1.0 - 0.7 * max(bar(q.z - 0.0075 - 0.2 * (q.x - 0.03), 0.001, 0.0008), max(bar(q.z, 0.0008, 0.0006) * step(q.x, 0.034), bar(q.x + 0.35 * (q.y + 0.085) - 0.029, 0.002, 0.001)));
  color = mix(color, lip, under);
  return color * mix(1.0, 0.45, smoothstep(0.044, 0.064, q.x) * (1.0 - under));
}
vec3 eyeColor(vec3 at) {
  vec3 d = gaze(at);
  // 鮮やかな緑。上は青みを帯びて淡く、黒い偽の瞳が浮かぶ
  vec3 color = mix(${rgb(0x159a5c)}, ${rgb(0x35c98a)}, smoothstep(-0.7, 0.75, d.y + 0.25 * d.z));
  color = mix(color, ${rgb(0x8be8c4)}, smoothstep(0.55, 0.95, d.y) * 0.45);
  color = mix(color, ${rgb(0x7ad45e)}, smoothstep(-0.2, -0.9, d.y) * 0.6);
  color = mix(color, ${rgb(0x04261a)}, (1.0 - smoothstep(0.08, 0.3, length(d.yz - vec2(-0.05, 0.35)))) * 0.75);
  color *= 1.0 - 0.14 * facets(at, d);
  return mix(color, ${rgb(0x0f0d0b)}, smoothstep(-0.7, -0.84, d.z));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.wing)})) return wingCoat(tint, rig.y, dress);
  if (piece(rig, ${num(PIECE.trunk)})) return vec4(mix(thoraxColor(at), abdomenColor(at, plate), smoothstep(0.262, 0.266, 0.5 - at.z)), 1.0);
  if (piece(rig, ${num(PIECE.eye)})) return vec4(eyeColor(at), 1.0);
  if (piece(rig, ${num(PIECE.face)})) return vec4(faceColor(at), 1.0);
  float fine = cloud(spread(at) * 170.0);
  if (piece(rig, ${num(PIECE.nape)})) {
    // 複眼の接する所の後ろの、小さな黄色い三角
    vec3 q = place(at);
    return vec4(mix(pitch(fine), YELLOW, smoothstep(0.004, 0.008, q.y) * (1.0 - smoothstep(0.007, 0.009, q.z))), 1.0);
  }
  if (piece(rig, ${num(PIECE.leg)})) {
    vec3 color = pitch(cloud(vec2(plate.y * 30.0, plate.x * 7.0) + rig.y * 5.0));
    // 基節の前の面に、黄色い斑
    float patch_ = step(rig.z, ${num(JOINT.coxa + 0.5)}) * bar(plate.y - 0.42, 0.13, 0.05) * smoothstep(0.1, 0.5, sin(plate.x * 6.28318 + 0.8));
    return vec4(mix(color, YELLOW * 0.85, patch_), 1.0);
  }
  if (piece(rig, ${num(PIECE.tail)}) || piece(rig, ${num(PIECE.horn)})) return vec4(pitch(fine), 1.0);
  return vec4(tint, 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.wing)})) return vec2(0.3, 0.95);
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.12, 0.0);
  if (piece(rig, ${num(PIECE.trunk)})) return at.z > 0.235 ? vec2(0.55, 0.05) : vec2(0.3, 0.05);
  // 黒い脚が、空を映して灰色に光らないようにする
  if (piece(rig, ${num(PIECE.leg)})) return vec2(0.78, 0.05);
  return vec2(0.36, 0.05);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  if (!piece(rig, ${num(PIECE.trunk)})) return 0.0;
  vec3 q = place(at);
  float pits = (cloud(spread(at) * 230.0) - 0.5) * 0.0008 * calm(at, 0.005);
  if (q.x > 0.266) return pits * 0.4;
  float k = upright(q);
  return pits - 0.0007 * max(ridge(k - 0.138, 0.0028), max(ridge(k - 0.19, 0.0028), ridge(k - 0.238, 0.0028))) * smoothstep(-0.095, -0.075, q.y);
}`;

export const ONIYANMA: ShellPlan = {
  key: 'oniyanma',
  build: buildDragonfly(SHAPE),
  motion: motionOf(SHAPE),
  surface: SURFACE,
  // 雌は大きいので、大きい個体ほど雌が多い
  look: (size, quirk) => ({ dress: quirk < (size - 8.4) / 3.2 ? 1 : 0, tone: 0.94 + 0.12 * ((quirk * 7.31) % 1) }),
};
