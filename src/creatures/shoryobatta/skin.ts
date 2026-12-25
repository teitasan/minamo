import type { Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { build, CARINA, EYE, FOLD, JOINT, LEGS, PIECE, RINGS } from './form';

/** ショウリョウバッタの色と動き。装いは緑の型で、装わなければ褐色の型 */

const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
const three = (items: readonly Vector3[]) => `vec3[3](${items.map(vec).join(', ')})`;
/** ひざの曲がる軸。右の脚を、腿の向きからすねの向きへ回す */
const hinges = LEGS.map(({ hip, knee, ankle }) => knee.clone().sub(hip).cross(ankle.clone().sub(knee)).normalize());

const MOTION = /* glsl */ `
const vec3 HIP[3] = ${three(LEGS.map((leg) => leg.hip))};
const vec3 KNEE[3] = ${three(LEGS.map((leg) => leg.knee))};
const vec3 BEND[3] = ${three(hinges)};
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  // 弱いときの、かすかな動き
  float idle = sin(phase * 0.29 + side * 1.3 + rig.y * 2.1);
  if (part(rig, ${num(PIECE.leg)}) || part(rig, ${num(PIECE.spine)})) {
    int leg = int(rig.y + 0.5);
    vec3 mirror = vec3(side, 1.0, 1.0), fold = BEND[leg] * vec3(1.0, side, side);
    bool lower = rig.z > ${num(JOINT.femur + 0.5)};
    if (leg == 2) {
      // 長い後ろ脚は、左右を交互に、引き寄せてから蹴り出す。すねは腿より先に動く
      float beat = phase * 0.62 + side * 1.5708;
      float tuck = 0.5 + 0.5 * sin(beat), draw = 0.5 + 0.5 * sin(beat - 0.7);
      if (lower) hinge(p, n, KNEE[2] * mirror, fold, 0.05 * idle + effort * (1.35 * tuck - 0.42));
      hinge(p, n, HIP[2] * mirror, vec3(0.0, 1.0, 0.0), side * (0.035 * idle + effort * (0.32 - 0.62 * draw)) + move.z * 0.14);
      hinge(p, n, HIP[2] * mirror, vec3(0.0, 0.0, 1.0), -side * 0.1 * effort * draw);
    } else {
      // 前と中の脚は、左右を互い違いに水をかく
      float stroke = phase * 0.8 + side * 1.5708 + rig.y * 2.2;
      if (lower) hinge(p, n, KNEE[leg] * mirror, fold, 0.08 * idle + 0.32 * effort * cos(stroke));
      hinge(p, n, HIP[leg] * mirror, vec3(0.0, 1.0, 0.0), side * (0.05 * idle + 0.42 * effort * sin(stroke)) + move.z * 0.18);
      hinge(p, n, HIP[leg] * mirror, vec3(0.0, 0.0, 1.0), side * 0.14 * effort * (cos(stroke) - 0.6));
    }
  } else if (part(rig, ${num(PIECE.horn)})) {
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), side * (0.07 * idle + 0.12 * effort * sin(phase * 0.7)));
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.05 * sin(phase * 0.21 + side) + 0.08 * effort * sin(phase * 0.55 + side));
  } else if (part(rig, ${num(PIECE.palp)}) && rig.w != 0.0) {
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.16 * sin(phase * 0.8 + side));
  }
  // もがくたびに、細長い体がよじれて揺れる
  hinge(p, n, vec3(0.0), vec3(0.0, 1.0, 0.0), 0.07 * effort * sin(phase * 0.62));
  hinge(p, n, vec3(0.0), vec3(1.0, 0.0, 0.0), 0.01 * sin(phase * 0.37) + 0.03 * effort * sin(phase * 1.24));
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), 0.02 * sin(phase * 0.25) + 0.08 * effort * sin(phase * 0.62 + 1.2));
}`;

const SURFACE = /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 頭の先からの距離, 水面からの高さ, 中心からの隔たり */
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y, abs(at.x)); }
/** むらを描く平面。どの向きの面でも、筋に伸びない */
vec2 spread(vec3 at) { return vec2(at.z + 0.65 * at.x, at.y + 0.8 * at.x); }

/** 体の地の色。草の葉のように、縦に淡い筋が流れる */
vec3 leafy(vec3 at, float dress) {
  float broad = cloud(spread(at) * 26.0), fine = cloud(spread(at) * 170.0);
  float grass = noise(vec2(at.z * 9.0, (at.y + at.x * 0.7) * 150.0));
  float mixed = smoothstep(0.2, 0.8, 0.5 * broad + 0.25 * fine + 0.25 * grass);
  return mix(mix(${rgb(0x94602f)}, ${rgb(0xe3ab6c)}, mixed), mix(${rgb(0x5b9a2a)}, ${rgb(0xa6d452)}, mixed), dress);
}
/** 腹の側の色。緑の型は白緑、褐色の型は淡いわら色。下からは水面を背にして見られるので、明るめにする */
vec3 under(vec3 at, float dress) {
  float broad = cloud(at.xz * 34.0), fine = cloud(at.xz * 170.0);
  float mixed = 0.7 * broad + 0.3 * fine;
  return mix(mix(${rgb(0xdfae74)}, ${rgb(0xffe0b0)}, mixed), mix(${rgb(0xc4e0a2)}, ${rgb(0xf4fbe0)}, mixed), dress) * 1.55;
}
/** 目の後ろから胸へ続く、淡い筋の高さ */
float stripeAt(float s) { return mix(0.008, 0.046, smoothstep(0.05, 0.36, s)); }
/** 体の横の淡い筋と、その下の暗い縁取り */
vec3 striped(vec3 color, float gap, float dress) {
  color = mix(color, mix(${rgb(0x4a2c17)}, ${rgb(0x47741f)}, dress), ridge(gap + mix(0.0115, 0.0078, dress), mix(0.0082, 0.0046, dress)) * mix(0.85, 0.45, dress));
  return mix(color, mix(${rgb(0xf0dcb4)}, ${rgb(0xe9efbd)}, dress), ridge(gap, 0.0032) * 0.85);
}

/** 胸の下の板の、合わせ目。wide は溝の幅の倍率 */
float sternum(vec3 q, float wide) {
  float x = q.z, s = q.x;
  // 前胸と中胸の境、中胸の後ろの縁、後胸の後ろの縁。どれも真ん中が後ろへたわむ
  float seams = ridge(s - 0.236 + 1.6 * x * x, 0.0015 * wide);
  seams = max(seams, ridge(s - 0.312 + 6.0 * x * x, 0.0016 * wide) * (1.0 - past(0.036, 0.004, x)));
  seams = max(seams, ridge(s - 0.366 - 5.0 * x * x, 0.0016 * wide));
  // 中胸の板の両脇を、斜めに走る線
  seams = max(seams, 0.8 * ridge(x - 0.013 - (s - 0.262) * 0.24, 0.0012 * wide) * past(0.268, 0.004, s) * (1.0 - past(0.306, 0.004, s)));
  seams = max(seams, 0.6 * ridge(x - 0.009, 0.0012 * wide) * past(0.32, 0.004, s) * (1.0 - past(0.356, 0.004, s)));
  return seams;
}
/** 胸の横の、斜めの合わせ目 */
float flankSeams(vec3 q) {
  float lean = q.x + q.y * 0.45;
  return max(ridge(lean - 0.262, 0.0016), ridge(lean - 0.326, 0.0018)) * past(-0.046, 0.005, q.y);
}

vec3 trunkColor(vec3 at, float dress) {
  vec3 q = place(at);
  vec3 pale = under(at, dress), leaf = leafy(at, dress);
  if (q.x < ${num(RINGS.from - 0.004)}) {
    float down = 1.0 - past(-0.0445, 0.005, q.y);
    vec3 color = mix(leaf * mix(1.0, 0.6, smoothstep(0.02, 0.05, q.y)), pale, down);
    color *= 1.0 - 0.55 * flankSeams(q);
    color *= 1.0 - (0.42 * sternum(q, 1.0) + 0.16 * sternum(q, 4.0)) * down;
    // 脚の付け根の陰
    float socket = min(min(length(q.xz - vec2(0.207, 0.022)), length(q.xz - vec2(0.284, 0.031))), length(q.xz - vec2(0.363, 0.037)));
    color *= mix(0.5, 1.0, smoothstep(0.01, 0.022, socket));
    // 頭に隠れる首の陰
    return color * mix(0.4, 1.0, smoothstep(0.19, 0.222, q.x));
  }
  float r = (q.x - ${num(RINGS.from)}) / ${num(RINGS.wide)};
  float ring = fract(r);
  // 腹の下の板と横の板は、縦の溝で分かれる
  float fold = q.y + 0.03 - (q.x - 0.4) * 0.028;
  vec3 color = mix(pale * (0.95 + 0.1 * hash(vec2(floor(r), 4.0))), mix(leaf, pale, 0.25), past(0.0, 0.003, fold));
  color *= 1.0 - 0.38 * ridge(fold, 0.002);
  // 節の後ろの縁は薄く透け、次の節との間に陰が落ちる
  color = mix(color, color * 1.12 + 0.03, past(0.78, 0.06, ring) * 0.8);
  color *= 1.0 - 0.52 * max(1.0 - smoothstep(0.0, 0.14, ring), past(0.985, 0.01, ring)) * calm(at, 0.007);
  // 下の板の両脇を通る、淡い緑（褐色の型では褐色）の帯
  color = mix(color, mix(${rgb(0xa87a48)}, ${rgb(0x86b85a)}, dress), ridge(q.z - 0.024, 0.0055) * (1.0 - past(-0.004, 0.003, fold)) * 0.5);
  color = mix(color, mix(${rgb(0xb08a58)}, ${rgb(0x9cba62)}, dress), smoothstep(0.8, 0.88, q.x) * 0.6);
  return color * mix(0.62, 1.0, smoothstep(0.385, 0.42, q.x));
}

/** 顔を横切る、額と口の板の境 */
float browLine(vec3 q) { return q.x - 0.139 + 0.35 * q.z; }
float lipLine(vec3 q) { return q.x - 0.159 + 0.2 * q.z; }
/** 上唇の後ろの縁。ここから大あごがのぞく */
float jawLine(vec3 q) { return q.x - 0.1765 + 9.0 * q.z * q.z; }
/** 顔の線。wide は溝の幅の倍率 */
float faceSeams(vec3 q, float wide) {
  float front = 1.0 - past(0.0, 0.002, browLine(q)), plate = 1.0 - past(0.021, 0.0015, q.z);
  // 真ん中の二本の稜と、目の下から頬へ開く稜
  float seams = 0.75 * ridge(q.z - 0.0046 - 0.012 * max(0.0, q.x - 0.03), 0.0011 * wide) * front * past(0.022, 0.006, q.x);
  seams = max(seams, 0.85 * ridge(q.z - 0.0108 - 0.105 * max(0.0, q.x - 0.05), 0.0012 * wide) * past(0.055, 0.01, q.x));
  seams = max(seams, 0.9 * ridge(browLine(q), 0.0012 * wide) * plate);
  seams = max(seams, 0.8 * ridge(lipLine(q), 0.0011 * wide) * plate);
  return seams;
}
vec3 headColor(vec3 at, float dress) {
  vec3 q = place(at);
  float fine = cloud(spread(at) * 190.0);
  // 顔の面は、体の横より淡い。頬は縦に細かな筋が入る
  float facing = 1.0 - smoothstep(-0.012, 0.0, q.y + (q.x - 0.03) * 0.28);
  vec3 color = mix(leafy(at, dress), mix(mix(${rgb(0xc79055)}, ${rgb(0xf3c78c)}, fine), mix(${rgb(0x9fd05a)}, ${rgb(0xdcf29e)}, fine), dress) * 1.35, facing * 0.85);
  color = mix(color, striped(color, q.y - stripeAt(q.x), dress), smoothstep(0.085, 0.1, q.x));
  // 額の先は、褐色を帯びる
  color = mix(color, mix(${rgb(0xb98a5c)}, ${rgb(0xc7b77e)}, dress), (1.0 - smoothstep(0.012, 0.045, q.x)) * 0.7);
  color *= 1.0 - 0.45 * faceSeams(q, 1.0) - 0.16 * faceSeams(q, 3.5);
  // 口の板は白っぽく、縁に黒い大あごがのぞく
  float mouth = past(0.0, 0.0012, browLine(q)) * (1.0 - past(0.021, 0.0015, q.z)) * facing;
  color = mix(color, color * 1.1 + 0.05, mouth);
  float jaw = past(0.0, 0.0008, jawLine(q)) * (1.0 - past(0.0032, 0.001, jawLine(q))) * (1.0 - past(0.0185, 0.002, q.z)) * past(0.0035, 0.001, q.z);
  color = mix(color, ${rgb(0x1a1310)}, jaw * facing * 0.95);
  color = mix(color, under(at, dress) * 0.8, past(0.0045, 0.001, jawLine(q)) * facing * (1.0 - past(0.025, 0.003, q.z)));
  // 目の周りの陰
  float gap = length((q.zyx - vec3(${EYE.at.map(num).join()})) / vec3(${EYE.radii.map(num).join()}));
  color *= mix(0.45, 1.0, smoothstep(0.95, 1.25, gap));
  return color * mix(0.5, 1.0, 1.0 - smoothstep(0.182, 0.198, q.x));
}

vec3 shieldColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  float t = abs(plate.x * 2.0 - 1.0);
  vec3 color = leafy(at, dress) * (0.88 + 0.24 * cloud(spread(at) * 210.0));
  // 両脇の稜は淡く、その下が暗い
  color = striped(color, (${num(CARINA)} - t) * 0.075, dress);
  color = mix(color, mix(${rgb(0xe2c798)}, ${rgb(0xd3e49a)}, dress), ridge(t, 0.022) * 0.6);
  // 横切る溝が一本
  color *= 1.0 - 0.35 * ridge(q.x - 0.262 - 0.004 * t, 0.0015);
  float rim = max(smoothstep(0.965, 1.0, plate.y), smoothstep(0.955, 1.0, t));
  color = mix(color, mix(${rgb(0xe0c493)}, ${rgb(0xdfeab0)}, dress), rim * 0.7);
  return color * mix(0.7, 1.0, smoothstep(0.0, 0.08, plate.y));
}

vec3 wingColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  float u = plate.x, clear = calm(at, 0.005);
  float fine = cloud(vec2(q.x * 26.0, u * 30.0)), grass = noise(vec2(q.x * 7.0, u * 34.0));
  vec3 green = mix(${rgb(0x578f2c)}, ${rgb(0x9cc850)}, 0.55 * grass + 0.45 * fine);
  vec3 straw = mix(${rgb(0x976234)}, ${rgb(0xe2b073)}, 0.55 * grass + 0.45 * fine);
  vec3 color = mix(straw, green, dress);
  // 縦に長く通る翅脈
  float rib = abs(fract(u * 13.0 + 0.8 * noise(vec2(q.x * 6.0, 2.0))) - 0.5) * 2.0;
  color *= 1.0 - 0.24 * smoothstep(0.72, 0.95, rib) * clear;
  // 翅の中ほどを走る帯と、その中に並ぶ小さな白い斑。褐色の型ではっきり出る
  float band = ridge(u - 0.56, 0.085) * past(0.34, 0.02, q.x) * (1.0 - past(0.88, 0.05, q.x));
  color = mix(color, mix(${rgb(0x452d1b)}, ${rgb(0x46752a)}, dress), band * mix(0.85, 0.4, dress));
  float dots = (1.0 - smoothstep(0.5, 1.0, length(vec2((abs(fract(q.x * 30.0 + 0.3 * sin(q.x * 37.0)) - 0.5)) / 0.17, (u - 0.56) / 0.03)))) * band;
  color = mix(color, ${rgb(0xf3ead2)}, dots * mix(0.9, 0.12, dress) * clear);
  color = mix(color, mix(${rgb(0xe9d2a4)}, ${rgb(0xd9e69c)}, dress), ridge(u - 0.4, 0.028) * 0.6);
  // 下の縁の太い脈
  color = mix(color, mix(${rgb(0xdcc08c)}, ${rgb(0xc6dd84)}, dress), smoothstep(0.9, 0.97, u) * 0.6);
  color *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.04, u));
  // 翅の先は、枯れ葉のように褐色を帯びる
  color = mix(color, ${rgb(0xa9884e)}, smoothstep(0.93, 1.0, q.x) * 0.55);
  return color * mix(0.65, 1.0, smoothstep(0.3, 0.36, q.x)) * mix(1.0, 0.94, smoothstep(${num(FOLD - 0.05)}, ${num(FOLD)}, u));
}

vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float v = plate.y, fine = cloud(vec2(v * 22.0, plate.x * 8.0) + rig.y * 5.0), joint = rig.z;
  vec3 stalk = mix(mix(${rgb(0x9f6a37)}, ${rgb(0xe0ab6b)}, fine), mix(${rgb(0x77a83c)}, ${rgb(0xb7da70)}, fine), dress);
  vec3 dry = mix(${rgb(0x8c5a3a)}, ${rgb(0xc08d62)}, fine);
  if (joint < 0.5) return mix(under(at, dress) * 0.85, stalk, smoothstep(0.3, 0.7, v)) * (1.0 - 0.4 * ridge(v - 0.86, 0.035)) * mix(0.55, 1.0, smoothstep(0.1, 0.4, v));
  if (joint > 2.5) return dry * (1.0 - 0.5 * max(ridge(v - 0.16, 0.03), max(ridge(v - 0.4, 0.03), ridge(v - 0.6, 0.04))));
  if (rig.y < 1.5) {
    if (joint < 1.5) return stalk * (1.0 - 0.35 * smoothstep(0.9, 0.98, v)) * (1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.1, v)));
    return mix(stalk, dry, smoothstep(0.35, 1.0, v) * 0.85);
  }
  // すねは、ひざの下から先まで緑で、先へ向かって赤みを帯びる
  if (joint > 1.5) return mix(mix(stalk, ${rgb(0xb7774f)}, smoothstep(0.35, 0.95, v) * 0.7), mix(${rgb(0x8a5f38)}, ${rgb(0xc9b173)}, dress), 1.0 - smoothstep(0.015, 0.05, v));
  // 腿。細長く、外の面に縦の稜と、かすかな矢羽の筋
  float turn = plate.x * 6.28318, height = sin(turn), outer = smoothstep(0.1, 0.35, -cos(turn) * rig.w);
  float weave = abs(fract(v * 26.0 + abs(height) * 1.3) - 0.5) * 2.0;
  vec3 color = stalk * (1.0 - 0.18 * outer * (1.0 - smoothstep(0.55, 0.7, abs(height))) * (1.0 - smoothstep(0.1, 0.4, weave)) * calm(at, 0.007) * (1.0 - past(0.8, 0.04, v)));
  color = mix(color, mix(${rgb(0xead0a0)}, ${rgb(0xe0eeae)}, dress), max(ridge(height - 0.7, 0.12), ridge(height + 0.7, 0.12)) * outer * 0.7);
  color = mix(color, mix(${rgb(0x5a3a22)}, ${rgb(0x5d8a2c)}, dress), ridge(height, 0.16) * outer * mix(0.7, 0.3, dress) * (1.0 - past(0.86, 0.04, v)));
  // ひざは、緑の型でも淡い褐色
  color = mix(color, mix(${rgb(0x7a5030)}, ${rgb(0xcdb57a)}, dress), smoothstep(0.9, 0.95, v) * 0.85);
  return color * (1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.06, v)));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.trunk)})) return vec4(trunkColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.head)})) return vec4(headColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.shield)})) return vec4(shieldColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.wing)})) return vec4(wingColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(at, rig, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.horn)})) {
    // 触角は、付け根が緑を帯び、先へ向かって赤みのある淡い褐色になる
    float joints_ = abs(fract(plate.y * 18.0) - 0.5) * 2.0;
    vec3 horn = mix(mix(${rgb(0xb98f5c)}, ${rgb(0xb9cf86)}, dress), ${rgb(0xcf9b7c)}, smoothstep(0.1, 0.6, plate.y)) * 1.1;
    horn *= 1.0 - 0.3 * ridge(sin(plate.x * 6.28318) + 0.95, 0.12);
    return vec4(horn * (1.0 - 0.15 * smoothstep(0.74, 0.95, joints_) * calm(at, 0.006)), 1.0);
  }
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 d = normalize((place(at).zyx - vec3(${EYE.at.map(num).join()})) / vec3(${EYE.radii.map(num).join()}));
    // 淡い褐色に縦縞が並び、黒い偽の瞳がある
    vec3 color = mix(${rgb(0x8a5630)}, ${rgb(0xe0ab78)}, 0.5 - 0.3 * d.y + 0.07 * sin(d.z * 17.0 + 1.0) * calm(at, 0.006));
    color = mix(color, ${rgb(0x17100a)}, (1.0 - smoothstep(0.08, 0.3, length(vec2(d.y + 0.08, d.z - 0.05)))) * 0.55);
    return vec4(color * mix(0.5, 1.0, smoothstep(0.0, 0.3, d.x)), 1.0);
  }
  return vec4(tint * mix(vec3(1.0), vec3(0.92, 1.08, 0.86), dress), 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.16, 0.0);
  if (piece(rig, ${num(PIECE.wing)})) return vec2(0.5, 0.6);
  if (piece(rig, ${num(PIECE.horn)})) return vec2(0.5, 0.4);
  if (piece(rig, ${num(PIECE.trunk)})) return vec2(0.5, 0.12);
  return vec2(0.42, 0.15);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  vec3 q = place(at);
  float grain = (cloud(spread(at) * 260.0) - 0.5) * 0.0003 * calm(at, 0.005);
  if (piece(rig, ${num(PIECE.trunk)})) {
    if (q.x > ${num(RINGS.from - 0.004)}) return grain * 0.6 - 0.001 * ridge(q.y + 0.03 - (q.x - 0.4) * 0.028, 0.003);
    float down = 1.0 - past(-0.0445, 0.005, q.y);
    return grain * mix(1.4, 0.6, down) - 0.0019 * flankSeams(q) - 0.0015 * sternum(q, 1.8) * down;
  }
  if (piece(rig, ${num(PIECE.head)})) return grain - 0.001 * faceSeams(q, 1.6);
  if (piece(rig, ${num(PIECE.shield)})) return grain * 1.4 - 0.0012 * ridge(q.x - 0.262, 0.002);
  if (piece(rig, ${num(PIECE.wing)})) return 0.0004 * smoothstep(0.7, 0.95, abs(fract(plate.x * 13.0 + 0.8 * noise(vec2(q.x * 6.0, 2.0))) - 0.5) * 2.0) * calm(at, 0.005);
  if (piece(rig, ${num(PIECE.leg)}) && rig.y > 1.5 && rig.z > 0.5 && rig.z < 1.5) {
    float height = sin(plate.x * 6.28318);
    return 0.0013 * (ridge(height - 0.7, 0.12) + ridge(height + 0.7, 0.12));
  }
  return 0.0;
}`;

export const SHORYOBATTA: ShellPlan = {
  key: 'shoryobatta',
  build,
  motion: MOTION,
  surface: SURFACE,
  // 約7割が緑の型
  look: (_, quirk) => ({ dress: quirk < 0.7 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
