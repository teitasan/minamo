import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { BUBBLE, build, EYE, JOINT, legPoints, LEGS, PIECE, vec } from './form';

/** ゲンゴロウの色と動き。装いは、背につやがあり前脚に吸盤をもつ雄。装わなければ、背に細かい筋のある雌 */

/** 泳ぐ脚の動き。タガメにも使う */
export const ROWING = /* glsl */ `
const vec3 UP = vec3(0.0, 1.0, 0.0);
/** ひと漕ぎ（beat は 0〜1）の中での、脚の振れ（前が 1、後ろが -1）と、掻く強さ（戻すときは負）。drive は、掻いている間の割合 */
vec2 strokeAt(float beat, float drive) {
  beat = fract(beat);
  float turn = 6.28318 * (beat < drive ? 0.5 * beat / drive : 0.5 + 0.5 * (beat - drive) / (1.0 - drive));
  return vec2(cos(turn), sin(turn));
}
/** 泳ぐ毛を畳む。offset は脚の縁からの隔たり、along は脚の先への向き */
void furl(inout vec3 p, vec3 offset, vec3 along, float side, float fold) {
  offset.x *= side;
  p += (along * length(offset) * 0.9 + offset * 0.12 - offset) * fold;
}`;

const MOTION = /* glsl */ `
${legPoints(LEGS)}
${ROWING}
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  float swim = smoothstep(0.02, 0.18, effort);
  vec3 mirror = vec3(side, 1.0, 1.0);
  // 左右の後ろ脚をそろえて漕ぐ
  vec2 stroke = strokeAt(phase * ${num(0.42 / (Math.PI * 2))}, 0.4);
  float idle = sin(phase * 0.21 + side * 1.1 + rig.y * 2.0);
  bool hair = part(rig, ${num(PIECE.fringe)});
  if (hair || (part(rig, ${num(PIECE.leg)}) && rig.y > 1.5)) {
    // 曲がるときは、内側の脚を小さく漕ぐ
    float reach = swim * mix(0.82, 1.0, effort) * (1.0 - 0.5 * max(0.0, move.z * side));
    float push = max(0.0, stroke.y) * swim, pull = max(0.0, -stroke.y) * swim;
    vec3 shin = normalize(ANKLE[2] - KNEE[2]) * mirror, foot = normalize(TOE[2] - ANKLE[2]) * mirror;
    if (hair) {
      // 掻くときは毛が開き、戻すときは畳む。前の縁の毛は、掻くときだけ開く
      float spread = smoothstep(0.0, 0.45, push);
      furl(p, aTint, rig.z > ${num(JOINT.tibia + 0.5)} ? foot : shin, side, rig.y > 0.5 ? 1.0 - spread : mix(0.22, 1.0 - spread, swim));
    }
    if (rig.z > ${num(JOINT.femur + 0.5)}) {
      // 掻く間は、平たい面を後ろへ向ける
      hinge(p, n, ANKLE[2] * mirror, normalize(TOE[2] - KNEE[2]) * mirror, side * 1.25 * smoothstep(0.0, 0.6, push));
      if (rig.z > ${num(JOINT.tibia + 0.5)}) hinge(p, n, ANKLE[2] * mirror, UP, side * (0.62 * pull - 0.16 * push + 0.04 * idle));
      hinge(p, n, KNEE[2] * mirror, UP, side * reach * (0.24 - 0.6 * stroke.x));
    }
    hinge(p, n, HIP[2] * mirror, UP, side * (reach * (0.1 - 0.4 * stroke.x) + 0.03 * idle));
  } else if (part(rig, ${num(PIECE.leg)}) || part(rig, ${num(PIECE.pad)})) {
    int leg = int(rig.y + 0.5);
    // 雌の前脚は、吸盤がなく細い
    if (part(rig, ${num(PIECE.pad)})) p = base + (p - base) * vec3(mix(0.24, 1.0, look.x), mix(0.6, 1.0, look.x), 1.0);
    // 泳ぐ間は、前脚はあごの下へ折り、中の脚は腹に沿わせて後ろへ流す
    if (rig.z > ${num(JOINT.femur + 0.5)}) hinge(p, n, KNEE[leg] * mirror, UP, side * (swim * (leg == 0 ? -1.25 : 0.35) + 0.07 * idle));
    if (rig.z > ${num(JOINT.coxa + 0.5)}) {
      hinge(p, n, HIP[leg] * mirror, UP, side * (swim * (leg == 0 ? 0.55 : 0.92) + 0.05 * idle));
      hinge(p, n, HIP[leg] * mirror, vec3(0.0, 0.0, 1.0), -side * swim * (leg == 0 ? 0.0 : 0.16));
    }
  } else if (part(rig, ${num(PIECE.horn)})) {
    float along = clamp(abs(p.x - base.x) * 4.0, 0.0, 1.0);
    hinge(p, n, base, UP, side * (0.13 * idle + 0.75 * effort * along + 0.2 * swim));
    hinge(p, n, base, vec3(0.0, 0.0, 1.0), side * 0.12 * sin(phase * 0.17 + side));
  } else if (part(rig, ${num(PIECE.palp)}) && rig.z < 0.1) {
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.2 * sin(phase * 0.8 + side * 0.9 + base.y * 90.0));
  } else if (part(rig, ${num(PIECE.bubble)})) {
    // 泡は水の動きで、かすかにゆがむ
    p = base + (p - base) * (1.0 + 0.04 * vec3(sin(phase * 0.6), sin(phase * 0.6 + 2.4), sin(phase * 0.43)));
  }
  // 掻くたびに体が押し出され、鼻先が少し上下する
  hinge(p, n, vec3(0.0), vec3(1.0, 0.0, 0.0), swim * 0.035 * stroke.x);
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), -0.22 * move.z * swim + 0.012 * sin(phase * 0.19));
  p.z += 0.014 * swim * stroke.x * -1.0;
}`;

/** 表面を描くための小さな道具。タガメにも使う */
export const DRAWING = /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** むらを描く平面。どの向きの面でも、筋に伸びない */
vec2 spread(vec3 at) { return vec2(at.z + 0.65 * at.x, at.y + 0.8 * at.x); }
/** 線分までの隔たり */
float gapTo(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
/** 泳ぐ毛。1本ずつ長さが違い、先ほどまばらになる。遠くでは、まとめて半分透かす */
float hairs(vec2 plate, float count) {
  float x = plate.y * count;
  float clear = 1.0 - smoothstep(0.35, 0.9, fwidth(x));
  float strand = 1.0 - smoothstep(0.26, 0.42, abs(fract(x) - 0.5));
  float tip = step(plate.x, 0.62 + 0.38 * hash(vec2(floor(x), 3.0)));
  return mix(0.5 * step(plate.x, 0.85), strand * tip * mix(1.0, 0.75, plate.x), clear);
}`;

const SURFACE = /* glsl */ `
${DRAWING}
/** 背と腹で、合わせ目までの横の隔たり。vTint.r は、その位置での体の横の張り出し */
float hem(vec2 plate) { return vTint.r * (1.0 - abs(sin((plate.x * 2.0 - 1.0) * 1.5708))); }

/** 前胸と翅の境の線と、翅の合わせ目、三角の小楯板 */
float seams(vec2 q, float wide) {
  float joint = ridge(q.x - 0.236 + 0.16 * q.y * q.y, 0.0022 * wide);
  float middle = ridge(q.y, 0.0016 * wide) * past(0.262, 0.004, q.x);
  float shield = ridge(q.y - 0.021 + (q.x - 0.238) * 0.88, 0.0018 * wide) * past(0.236, 0.002, q.x) * (1.0 - past(0.263, 0.002, q.x));
  return max(joint, max(middle, shield));
}
/** 翅に縦に並ぶ、小さな点の列 */
float pits(vec2 q, float across) {
  float rows = min(abs(across - 0.3), min(abs(across - 0.56), abs(across - 0.78)));
  vec2 cell = vec2(q.x * 46.0 + floor(across * 4.0) * 0.4, 0.0);
  float dot_ = length(vec2((fract(cell.x) - 0.5) / 46.0, rows * 0.24 + 0.002 * (hash(floor(cell)) - 0.5)));
  return (1.0 - smoothstep(0.0016, 0.0034, dot_)) * past(0.27, 0.01, q.x) * (1.0 - past(0.9, 0.02, q.x)) * 0.8;
}
/** 雌の背にある、縦の細かいしわ。翅の先と、背の真ん中にはない */
float wrinkles(vec3 at, vec2 q, float gap) {
  vec2 p = vec2(q.x * 95.0, at.x * 720.0);
  p.x += hash(vec2(floor(p.y), 1.0)) * 5.0;
  float dash = noise(vec2(p.x, p.y + noise(p * vec2(0.6, 0.2)) * 1.6));
  return smoothstep(0.35, 0.75, dash) * past(0.1, 0.02, q.x) * smoothstep(0.03, 0.045, gap) * (1.0 - smoothstep(0.62, 0.86, q.x + 0.3 * (0.12 - q.y)));
}

vec3 backColor(vec3 at, vec2 plate, float dress) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float across = abs(sin((plate.x * 2.0 - 1.0) * 1.5708)), gap = hem(plate);
  float broad = cloud(spread(at) * 11.0), fine = cloud(spread(at) * 70.0);
  // 緑がかった黒褐色。雄は緑が濃く、雌は褐色に寄る
  vec3 color = mix(mix(${rgb(0x252003)}, ${rgb(0x413906)}, broad), mix(${rgb(0x112a03)}, ${rgb(0x264d07)}, broad), mix(0.45, 1.0, dress));
  color *= 0.9 + 0.2 * fine;
  color *= 1.0 - 0.3 * pits(q, across) * calm(at, 0.006);
  color *= 1.0 - 0.28 * wrinkles(at, q, gap) * (1.0 - dress) * calm(at, 0.004);
  color *= 1.0 - 0.62 * seams(q, 1.0) - 0.16 * seams(q, 4.0);
  // 黄色い縁どり。胸で太く、翅の先へ向かって細くなって消える
  float shield = 1.0 - past(0.236, 0.002, q.x);
  float wide = mix(mix(0.026, 0.015, smoothstep(0.25, 0.86, q.x)), 0.034, shield) * (1.0 - smoothstep(0.86, 0.975, q.x) * 0.85);
  float ragged = (noise(vec2(q.x * 90.0, 2.0)) - 0.5) * 0.005 * past(0.66, 0.1, q.x);
  float band = 1.0 - smoothstep(-0.0016, 0.0016, gap - wide - ragged);
  vec3 yellow = mix(${rgb(0xdc9f34)}, ${rgb(0xeebf5c)}, 0.6 * fine + 0.4 * broad);
  yellow = mix(yellow, ${rgb(0xb9702c)}, ridge(gap - wide, 0.0035) * 0.7);
  color = mix(color, yellow * (1.0 - 0.4 * seams(q, 1.6)), band * (1.0 - smoothstep(0.965, 0.985, q.x)));
  // 前の縁は、頭に沿って黒い
  return color * mix(0.35, 1.0, smoothstep(0.0, 0.016, plate.y));
}

/** 胸の下の板と、腹の節の合わせ目。黒く太い */
float under(vec2 q, float wide) {
  float side = past(0.05, 0.004, q.y);
  // 後ろの胸の板の後ろの縁と、その内側の浅い線
  float lines = ridge(q.x - 0.285 - 0.1 * q.y - 1.1 * q.y * q.y, 0.0024 * wide) * side;
  lines = max(lines, 0.6 * ridge(q.x - 0.392 - 1.3 * (q.y - 0.13) * (q.y - 0.13), 0.0017 * wide) * past(0.075, 0.006, q.y) * (1.0 - past(0.2, 0.01, q.y)));
  // 後ろ脚の付け根の板は、後ろの縁が脚の付け根から前へくびれて、横へ広がる
  lines = max(lines, ridge((q.x - 0.5 - 0.09 * exp((0.05 - q.y) / 0.035)) * 0.75, 0.0026 * wide) * past(0.034, 0.004, q.y));
  lines = max(lines, ridge(q.x - 0.612 + 0.2 * q.y, 0.0022 * wide) * side);
  float bend = q.x + 0.3 * q.y * q.y;
  float rings = min(abs(bend - 0.66), min(abs(bend - 0.715), min(abs(bend - 0.778), min(abs(bend - 0.834), min(abs(bend - 0.886), abs(bend - 0.95))))));
  lines = max(lines, ridge(rings, 0.0028 * wide) * past(0.638, 0.004, bend));
  // 真ん中の縦の線と、胸の突起の両脇
  lines = max(lines, ridge(q.y, 0.0016 * wide) * past(0.31, 0.01, q.x) * (1.0 - past(0.62, 0.004, q.x)));
  return max(lines, ridge(q.y - 0.013 - 0.05 * max(0.0, q.x - 0.24), 0.002 * wide) * past(0.12, 0.004, q.x) * (1.0 - past(0.3, 0.006, q.x)));
}
vec3 bellyColor(vec3 at, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float gap = hem(plate), broad = cloud(at.xz * 17.0 + 3.0), fine = cloud(at.xz * 85.0);
  vec3 color = mix(${rgb(0xd8903e)}, ${rgb(0xf8c97c)}, broad * 0.7 + fine * 0.3);
  // 付け根の板の内側は、淡く透ける
  color = mix(color, ${rgb(0xf6e2b4)}, (1.0 - smoothstep(0.5, 1.2, length((q - vec2(0.45, 0.17)) / vec2(0.07, 0.055)))) * 0.6);
  // 腹の節は、後ろの縁ほど赤褐色になる
  float bend = q.x + 0.3 * q.y * q.y;
  float ring = bend < 0.715 ? (bend - 0.66) / 0.055 : bend < 0.778 ? (bend - 0.715) / 0.063 : bend < 0.834 ? (bend - 0.778) / 0.056 : bend < 0.886 ? (bend - 0.834) / 0.052 : (bend - 0.886) / 0.064;
  color = mix(color, ${rgb(0x8a4a20)}, smoothstep(0.45, 1.0, ring) * past(0.66, 0.004, bend) * 0.6);
  // 胸の真ん中は黒褐色で、後ろ脚の付け根の前で横へふくらむ
  float core = 0.027 + 0.058 * exp(-pow((q.x - 0.41) / 0.082, 2.0)) + 0.012 * (broad - 0.5) - q.y;
  float inside = past(0.27, 0.02, q.x) * (1.0 - past(0.625, 0.008, q.x));
  color = mix(color, ${rgb(0x9a5526)}, smoothstep(-0.03, 0.0, core) * inside * 0.7);
  color = mix(color, mix(${rgb(0x2b1d10)}, ${rgb(0x47331a)}, fine), smoothstep(-0.004, 0.006, core) * inside * 0.9);
  // 腹の後ろの節に、不揃いな黒いしみ
  color = mix(color, ${rgb(0x3a2413)}, smoothstep(0.56, 0.66, cloud(vec2(q.x * 40.0, at.x * 22.0) + 9.0)) * past(0.74, 0.03, q.x) * past(0.03, 0.02, q.y) * 0.7);
  // 前脚の間から後ろへ伸びる、つやのある突起
  color = mix(color, ${rgb(0xe9b872)}, (1.0 - smoothstep(0.009, 0.012, q.y)) * (1.0 - past(0.29, 0.01, q.x)));
  // 後ろ脚の付け根の、丸い二つの出っぱり
  float lobe = length((q - vec2(0.612, 0.021)) / vec2(0.024, 0.02));
  color = mix(color, ${rgb(0x2a170e)}, 1.0 - smoothstep(0.75, 1.05, lobe));
  // 下からは水面を背にして見られるので、陰に沈まないよう明るめにする
  color *= mix(1.1, 1.6, smoothstep(0.0, 0.07, gap));
  color *= 1.0 - 0.8 * under(q, 1.0) - 0.16 * under(q, 4.0);
  // 縁は、腹へ折れ込んだ翅。外が黄色く、内は黒褐色
  float fold = 1.0 - smoothstep(0.017, 0.019, gap);
  color = mix(color, mix(${rgb(0x2a1a10)}, ${rgb(0xd9a24a)}, 1.0 - smoothstep(0.004, 0.007, gap)), fold * mix(0.7, 1.0, past(0.23, 0.01, q.x)));
  // 前脚と中の脚の付け根、頭の後ろの陰
  float socket = min(length((q - vec2(0.17, 0.036)) / vec2(1.0, 1.4)), length((q - vec2(0.262, 0.036)) / vec2(1.0, 1.3)));
  color *= mix(0.4, 1.0, smoothstep(0.014, 0.036, socket));
  return color * mix(0.35, 1.0, smoothstep(0.1, 0.135, q.x));
}

vec3 headColor(vec3 at, float dress) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float fine = cloud(spread(at) * 90.0), broad = cloud(spread(at) * 30.0);
  vec3 color = mix(mix(${rgb(0x262410)}, ${rgb(0x423e1c)}, broad), mix(${rgb(0x182a10)}, ${rgb(0x344e1e)}, broad), mix(0.5, 1.0, dress));
  // 額の両脇の、浅いくぼみ
  color *= 1.0 - 0.35 * ridge(length(q - vec2(0.052, 0.05)), 0.008);
  // 口先の板と上唇は黄色い。黄色は目の前まで続く
  vec3 yellow = mix(${rgb(0xdba247)}, ${rgb(0xf2cc7c)}, fine);
  float front = q.x - 0.036 - 0.2 * max(0.0, q.y - 0.02) + 0.006 * smoothstep(0.03, 0.0, q.y);
  color = mix(color, yellow, 1.0 - smoothstep(-0.0015, 0.0015, front));
  color *= 1.0 - 0.6 * ridge(q.x - 0.014 + 0.9 * q.y * q.y, 0.0014) * step(-0.045, at.y) - 0.4 * ridge(front, 0.002);
  // 下は赤みのある黒褐色で、真ん中に下唇の板
  float low = 1.0 - smoothstep(-0.052, -0.044, at.y + 0.12 * q.x);
  vec3 throat = mix(${rgb(0x351d11)}, ${rgb(0x6a3f22)}, fine);
  float plate_ = length(max(abs(vec2(q.x - 0.046, q.y)) - vec2(0.004, 0.02 + 0.3 * (q.x - 0.046)), 0.0)) - 0.014;
  throat = mix(throat, mix(${rgb(0x80502a)}, ${rgb(0xb07a40)}, fine), (1.0 - smoothstep(-0.006, 0.003, plate_)) * 0.4);
  throat *= 1.0 - 0.6 * ridge(plate_, 0.0018) - 0.5 * ridge(q.x - 0.074 - 0.35 * q.y, 0.002);
  // 口の両脇の、赤い小あご
  throat = mix(throat, ${rgb(0xa8562a)}, (1.0 - smoothstep(0.7, 1.1, length((q - vec2(0.024, 0.036)) / vec2(0.011, 0.012)))) * 0.8);
  color = mix(color, throat * 1.25, low);
  // 目の縁と、胸に入る所の陰
  float eye = length((vec3(q.y, at.y, q.x) - vec3(${EYE.at.map(num).join()})) / vec3(${EYE.radii.map(num).join()}));
  return color * mix(0.4, 1.0, smoothstep(1.0, 1.16, eye)) * mix(0.35, 1.0, 1.0 - smoothstep(0.098, 0.112, q.x));
}

vec3 legColor(vec4 rig, vec2 plate) {
  float v = plate.y, fine = cloud(vec2(v * 16.0, plate.x * 7.0) + rig.yz * 5.0);
  vec3 amber = mix(${rgb(0xb5722f)}, ${rgb(0xe2a75c)}, fine), dark = mix(${rgb(0x431a10)}, ${rgb(0x7a3a1e)}, fine);
  float ends = max(1.0 - smoothstep(0.0, 0.07, v), smoothstep(0.93, 1.0, v));
  if (rig.z < 0.5) return amber * 1.1 * mix(0.6, 1.0, fine);
  if (rig.y < 1.5) {
    if (rig.z < 1.5) return amber * (1.0 - 0.45 * ends);
    if (rig.z < 2.5) return mix(amber, dark, rig.y < 0.5 ? 0.25 + 0.3 * v : 0.35 + 0.5 * v) * (1.0 - 0.4 * ends);
    return dark * (1.0 - 0.5 * max(ridge(v - 0.26, 0.03), max(ridge(v - 0.49, 0.03), ridge(v - 0.74, 0.03))));
  }
  if (rig.z < 1.5) {
    // 太い腿は、真ん中が赤褐色で縁が明るい。ひざの近くに、すじの寄った三角の面がある
    vec3 color = mix(amber, dark, smoothstep(0.5, 0.95, abs(sin(plate.x * 6.28318))) * smoothstep(0.1, 0.35, v) * (1.0 - smoothstep(0.6, 0.86, v)) * 0.75);
    return color * (1.0 - 0.45 * ridge(v - 0.83, 0.02)) * (1.0 - 0.4 * ends);
  }
  if (rig.z < 2.5) return mix(dark, amber, 0.12) * (1.0 - 0.35 * ends);
  float knots = max(max(ridge(v - 0.29, 0.012), ridge(v - 0.49, 0.012)), max(ridge(v - 0.66, 0.012), ridge(v - 0.81, 0.012)));
  return dark * 0.95 * (1.0 - 0.6 * knots);
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (part(rig, ${num(PIECE.back)})) return vec4(backColor(at, plate, dress), 1.0);
  if (part(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at, plate), 1.0);
  if (part(rig, ${num(PIECE.head)})) return vec4(headColor(at, dress), 1.0);
  if (part(rig, ${num(PIECE.leg)})) return vec4(legColor(rig, plate), 1.0);
  if (part(rig, ${num(PIECE.fringe)})) return vec4(mix(${rgb(0xa85a22)}, ${rgb(0xf0bd72)}, plate.x), hairs(plate, rig.z > ${num(JOINT.tibia + 0.5)} ? 46.0 : 26.0));
  if (part(rig, ${num(PIECE.pad)})) {
    // 吸盤は、下の面に細かな毛が輪になって並ぶ
    float below = smoothstep(0.1, 0.5, -sin(plate.x * 6.28318) * sin(plate.y * 3.14159));
    vec3 color = mix(${rgb(0x9a5a28)}, ${rgb(0xd79a50)}, cloud(at.xz * 60.0));
    return vec4(mix(color, ${rgb(0x5d4420)} * (0.7 + 0.6 * step(0.5, fract(at.z * 130.0))), below * 0.8 * calm(at, 0.007)), 1.0);
  }
  if (part(rig, ${num(PIECE.horn)})) {
    float knots = abs(fract(plate.y * 11.0) - 0.5) * 2.0;
    return vec4(mix(${rgb(0xd99a4a)}, ${rgb(0xa8612c)}, plate.y) * (1.0 - 0.45 * smoothstep(0.7, 0.95, knots) * calm(at, 0.01)), 1.0);
  }
  if (part(rig, ${num(PIECE.palp)})) return vec4(rig.z > 0.1 ? ${rgb(0x24130b)} : mix(${rgb(0xd1924a)}, ${rgb(0x8a4a24)}, 0.6 * ridge(fract(plate.y * 3.0) - 0.5, 0.12) + 0.3 * plate.y), 1.0);
  if (part(rig, ${num(PIECE.eye)})) {
    vec3 d = normalize((vec3(abs(at.x), at.yz) - vec3(${num(EYE.at[0])}, ${num(EYE.at[1])}, ${num(0.5 - EYE.at[2])})) / vec3(${num(EYE.radii[0])}, ${num(EYE.radii[1])}, ${num(EYE.radii[2])}));
    // 黒い目に、青みのある灰色の照り
    vec3 color = mix(${rgb(0x08090b)}, ${rgb(0x232b31)}, smoothstep(0.1, 0.9, d.y) * 0.8);
    return vec4(mix(color, ${rgb(0x050506)}, 1.0 - smoothstep(0.2, 0.5, length(d - normalize(vec3(0.8, -0.05, 0.55))))), 1.0);
  }
  // 空気の泡。縁は水との境で明るく返し、下は体の色を映して暗い
  vec3 d = normalize((at - ${vec(BUBBLE.at)}) / vec3(${BUBBLE.radii.map(num).join()}));
  vec3 color = mix(${rgb(0x4f666b)}, ${rgb(0xa9bfc2)}, smoothstep(-0.3, 0.75, d.y) * 0.75 + 0.25 * smoothstep(-0.7, -0.95, d.y));
  return vec4(mix(color, ${rgb(0xe9f6f6)}, smoothstep(0.75, 0.95, abs(d.z)) * 0.5 + ridge(d.y - 0.3, 0.12) * 0.35), 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  // 雄の背はなめらかに光り、雌の背は筋のためにつやが鈍い
  if (part(rig, ${num(PIECE.back)})) return vec2(mix(0.44, 0.24, vLook.x), 0.0);
  if (part(rig, ${num(PIECE.eye)})) return vec2(0.3, 0.0);
  if (part(rig, ${num(PIECE.bubble)})) return vec2(0.06, 0.5);
  if (part(rig, ${num(PIECE.fringe)})) return vec2(0.6, 0.9);
  if (part(rig, ${num(PIECE.belly)})) return vec2(0.36, 0.08);
  return vec2(0.36, 0.12);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  if (part(rig, ${num(PIECE.back)})) {
    float across = abs(sin((plate.x * 2.0 - 1.0) * 1.5708));
    return -0.0016 * seams(q, 1.5) - 0.00008 * pits(q, across) * calm(at, 0.006) - 0.0002 * wrinkles(at, q, hem(plate)) * (1.0 - vLook.x) * calm(at, 0.004);
  }
  if (part(rig, ${num(PIECE.belly)})) {
    float lobe = length((q - vec2(0.612, 0.021)) / vec2(0.024, 0.02));
    return -0.002 * under(q, 1.7) + 0.003 * (1.0 - smoothstep(0.6, 1.1, lobe)) + 0.0025 * (1.0 - smoothstep(0.006, 0.014, q.y)) * (1.0 - past(0.29, 0.015, q.x));
  }
  return 0.0;
}`;

export const GENGORO: ShellPlan = {
  key: 'gengoro',
  build,
  motion: MOTION,
  surface: SURFACE,
  // 雄と雌が半々
  look: (_, quirk) => ({ dress: quirk < 0.5 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
