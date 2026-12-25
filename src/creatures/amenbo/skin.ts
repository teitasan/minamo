import type { Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { build, EYE, JOINT, LEGS, LIFT, PIECE, RINGS } from './form';

/** アメンボの色と動き。装いは翅の長い個体で、装わなければ翅が腹の途中までしかない */

const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
const three = (items: readonly Vector3[]) => `vec3[3](${items.map(vec).join(', ')})`;

const MOTION = /* glsl */ `
const vec3 HIP[3] = ${three(LEGS.map((leg) => leg.hip))};
const vec3 KNEE[3] = ${three(LEGS.map((leg) => leg.knee))};
const vec3 UP = vec3(0.0, 1.0, 0.0);
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  float idle = sin(phase * 0.23 + side * 1.3 + rig.y * 2.1);
  bool hollow = part(rig, ${num(PIECE.dimple)});
  if (hollow || part(rig, ${num(PIECE.leg)})) {
    int leg = int(rig.y + 0.5);
    vec3 mirror = vec3(side, 1.0, 1.0);
    bool lower = rig.z > ${num(JOINT.femur + 0.5)};
    float rows = smoothstep(0.02, 0.2, effort);
    // 一気に漕ぎ、脚を後ろへ伸ばしたまま滑り、水から上げて前へ戻す
    float beat = fract(phase / ${num(4.5 * Math.PI * 2)});
    float swept = smoothstep(0.0, 0.2, beat) - smoothstep(0.6, 0.96, beat);
    float push = smoothstep(0.0, 0.08, beat) * (1.0 - smoothstep(0.12, 0.26, beat));
    float raised = smoothstep(0.58, 0.68, beat) * (1.0 - smoothstep(0.86, 0.98, beat)) * rows;
    if (leg == 1) {
      // 曲がるときは、内側の脚を小さく漕ぐ
      float reach = rows * mix(0.8, 1.0, effort) * (1.0 - 0.5 * max(0.0, move.z * side));
      if (hollow) p = base + (p - base) * vec3(1.0, 1.0 + 0.7 * push * rows, 1.0) * (1.0 + 0.2 * push * rows) * (1.0 - raised);
      if (lower) hinge(p, n, KNEE[1] * mirror, UP, side * (0.3 * rows * swept - 0.42 * push * reach + 0.012 * idle));
      hinge(p, n, HIP[1] * mirror, UP, side * (1.15 * reach * swept - 0.08 * rows + 0.012 * idle));
      if (!hollow) hinge(p, n, HIP[1] * mirror, vec3(0.0, 0.0, 1.0), side * 0.1 * raised);
    } else if (leg == 2) {
      // 後ろ脚は舵。滑るあいだは後ろへ流し、曲がる側へ振る
      hinge(p, n, HIP[2] * mirror, UP, side * (0.3 * rows * (0.75 + 0.25 * swept) + 0.012 * idle) + 0.22 * move.z * rows);
    } else {
      // 前脚は、獲物に触れるように小さく探る。漕ぐときは前へそろえる
      if (lower) hinge(p, n, KNEE[0] * mirror, UP, side * 0.16 * idle);
      hinge(p, n, HIP[0] * mirror, UP, side * (0.07 * sin(phase * 0.17 + side) - 0.12 * rows));
    }
  } else if (part(rig, ${num(PIECE.horn)})) {
    hinge(p, n, base, UP, side * (0.1 * idle - 0.1 * effort));
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.08 * sin(phase * 0.19 + side));
  }
  // 体は脚の上で、わずかに上下する。水面に着いた所は動かさない
  p.y += max(0.0, p.y) * 0.05 * sin(phase * 0.29);
}`;

const SURFACE = /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 頭の先からの距離, 体の芯からの高さ, 中心からの隔たり */
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y - ${num(LIFT)}, abs(at.x)); }

/** 銀白色の、寝た短い毛。後ろへ流れ、向きがそろって光る */
vec3 silver(vec3 at) {
  float fur = mix(0.5, noise(vec2(at.x * 460.0, at.z * 70.0)), calm(at, 0.006));
  float broad = cloud(vec2(at.x * 16.0, at.z * 9.0));
  return mix(${rgb(0xbfc6c6)}, ${rgb(0xfbfdfb)}, smoothstep(0.1, 0.85, 0.4 * fur + 0.65 * broad)) * 1.7;
}
/** 腹の節の合わせ目 */
float seams(vec3 q) {
  float ring = (q.x - ${num(RINGS.from)}) / ${num(RINGS.wide)};
  float edge = min(fract(ring), 1.0 - fract(ring));
  return (1.0 - smoothstep(0.03, 0.12, edge)) * step(-0.05, ring);
}
/** 胸の下の、前胸と中胸の境と、中脚の付け根の前の弧 */
float plates(vec3 q) {
  return max(ridge(q.x - 0.165 - 0.35 * q.z, 0.0035), ridge(q.x - 0.352 - 4.0 * q.z * q.z, 0.0035) * past(0.012, 0.008, q.z));
}

vec3 trunkColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  float height = sin(plate.x * 6.28318), fine = cloud(at.xz * 130.0);
  // 背。前胸は金色の毛をまぶした黒褐色で、翅は青みのある黒
  vec3 hood = mix(${rgb(0x2c2218)}, ${rgb(0x5a4a30)}, smoothstep(0.2, 0.85, fine));
  hood = mix(hood, ${rgb(0x8d7547)}, ridge(q.z, 0.0035) * 0.6);
  vec3 wing = mix(${rgb(0x1c1b1c)}, ${rgb(0x474645)}, 0.5 * fine + 0.5 * noise(vec2(q.z * 120.0, q.x * 9.0)));
  float veins = max(ridge(q.z - 0.018 - 0.02 * sin(q.x * 9.0), 0.0022), ridge(q.z - 0.045 + 0.02 * q.x, 0.0022));
  wing = mix(wing, ${rgb(0x8b7c62)}, veins * 0.6 * calm(at, 0.008));
  wing = mix(wing, ${rgb(0x6a5b45)}, ridge(q.z, 0.0025) * 0.5);
  // 翅が短い個体では、腹の背が見える
  vec3 bare = mix(${rgb(0x241c15)}, ${rgb(0x54442f)}, fine) * (1.0 - 0.45 * seams(q));
  wing = mix(bare, wing, max(dress, 1.0 - past(0.62 - 2.2 * q.z * q.z, 0.004, q.x)));
  vec3 above = mix(hood, wing, past(0.36 - 1.6 * q.z, 0.006, q.x));
  // 胸の横の銀色の筋と、腹の縁の淡い褐色
  vec3 flank = mix(${rgb(0x3a2f24)}, silver(at), smoothstep(0.3, 0.55, cloud(vec2(q.x * 30.0, height * 2.0)) + 0.25 * ridge(height + 0.12, 0.2)));
  vec3 rim = mix(${rgb(0x6d4a24)}, ${rgb(0xc99a58)}, fine) * (1.0 - 0.5 * seams(q));
  vec3 side = mix(flank, rim, past(0.47, 0.02, q.x));
  // 腹の側。銀白色の毛が、真ん中の稜の両脇で光る
  vec3 below = silver(at);
  below = mix(below, below * ${rgb(0xb9a888)}, past(0.5, 0.05, q.x) * 0.65);
  below *= 1.0 - 0.42 * ridge(q.z, 0.0045) * past(0.47, 0.03, q.x);
  below = mix(below, ${rgb(0xc58f4c)}, past(0.86, 0.03, q.x) * 0.7);
  below *= 1.0 - 0.45 * seams(q) - 0.5 * plates(q);
  // 脚の付け根の陰
  float socket = min(length(q.xz - vec2(0.375, 0.036)), min(length(q.xz - vec2(0.472, 0.036)), length(q.xz - vec2(0.115, 0.018)) + 0.006));
  below *= mix(0.45, 1.0, smoothstep(0.018, 0.034, socket));
  vec3 color = mix(side, above, smoothstep(0.16, 0.36, height));
  return mix(below, color, smoothstep(-0.52, -0.26, height));
}

vec3 headColor(vec3 at) {
  vec3 q = place(at);
  float fine = cloud(at.xz * 150.0);
  vec3 color = mix(${rgb(0x211a14)}, ${rgb(0x4b3b28)}, fine);
  // 頭の後ろに、淡い褐色の山形の斑
  color = mix(color, ${rgb(0x8f6833)}, ridge(q.x - 0.082 + 0.6 * q.z, 0.006) * step(0.0, q.y) * 0.8);
  return mix(silver(at) * ${rgb(0xd8d2c4)}, color, smoothstep(-0.016, -0.004, q.y));
}

vec3 legColor(vec4 rig, vec2 plate) {
  float v = plate.y, fine = noise(vec2(v * 14.0, plate.x * 6.0) + rig.y * 5.0);
  vec3 dark = mix(${rgb(0x2b2018)}, ${rgb(0x55412d)}, fine);
  vec3 tan_ = mix(${rgb(0x80592c)}, ${rgb(0xbd9152)}, fine);
  if (rig.z < 0.5) return mix(mix(tan_, ${rgb(0xc9c4b6)}, 0.45), dark, smoothstep(0.62, 0.9, v)) * mix(0.5, 1.0, smoothstep(0.0, 0.3, v));
  // 前脚の腿は、付け根の側が淡い褐色
  if (rig.y < 0.5) return rig.z < 1.5 ? mix(tan_, dark, smoothstep(0.3, 0.7, v)) : dark;
  if (rig.z < 1.5) return mix(dark * 1.15, dark * 0.7, smoothstep(0.93, 1.0, v));
  return dark * mix(0.95, 0.75, smoothstep(0.0, 0.4, v));
}

/** くぼみの中での位置。x は足先への向き、y は横。縁で長さ 1 */
vec2 dishAt(vec2 plate) { float turn = plate.x * 6.28318; return vec2(cos(turn), sin(turn)) * plate.y; }
/** くぼみの傾いた面が、空の光を集めて光る強さ。足先の側の縁に、三日月形に強く出る */
float halo(vec2 plate) {
  vec2 d = dishAt(plate);
  float ring = smoothstep(0.12, 0.62, plate.y) * (1.0 - smoothstep(0.78, 1.0, plate.y));
  return ring * (0.42 + 0.58 * smoothstep(-0.25, 0.65, d.x + 0.35 * abs(d.y)));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.trunk)})) return vec4(trunkColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.head)})) return vec4(headColor(at), 1.0);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(rig, plate), 1.0);
  if (piece(rig, ${num(PIECE.dimple)})) {
    // 真ん中を暗くすると目玉に見えるので、全体を明るくし、三日月形の照り返しだけを強める
    vec3 water = mix(${rgb(0x9cc9c6)}, ${rgb(0xf0fbf8)}, halo(plate));
    return vec4(water, plate.y < 0.82 ? 0.75 : 0.5 * step(plate.y, 0.97));
  }
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 d = normalize((vec3(abs(at.x), place(at).yx) - vec3(${EYE.at.map(num).join()})) / vec3(${EYE.radii.map(num).join()}));
    return vec4(mix(${rgb(0x4a2416)}, ${rgb(0x140b08)}, smoothstep(-0.4, 0.6, d.y)), 1.0);
  }
  if (piece(rig, ${num(PIECE.horn)})) return vec4(mix(${rgb(0x5a4128)}, ${rgb(0x2a1e16)}, smoothstep(0.1, 0.45, plate.y)), 1.0);
  if (piece(rig, ${num(PIECE.beak)})) return vec4(mix(${rgb(0x8a5f30)}, ${rgb(0x1d1410)}, smoothstep(0.35, 0.7, plate.y)), 1.0);
  return vec4(${rgb(0x4a3421)}, 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.16, 0.0);
  if (piece(rig, ${num(PIECE.dimple)})) return vec2(0.1, 0.8);
  if (piece(rig, ${num(PIECE.trunk)})) return vec2(sin(plate.x * 6.28318) < -0.2 ? 0.34 : 0.55, 0.0);
  return vec2(0.45, 0.05);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  if (!piece(rig, ${num(PIECE.trunk)})) return 0.0;
  vec3 q = place(at);
  float under = 1.0 - smoothstep(-0.5, -0.2, sin(plate.x * 6.28318));
  float fur = (noise(vec2(at.x * 420.0, at.z * 90.0)) - 0.5) * 0.0009 * calm(at, 0.006);
  return fur - 0.0026 * under * (plates(q) + 0.7 * seams(q)) + 0.002 * under * ridge(q.z, 0.006) * past(0.47, 0.03, q.x);
}`;

/** くぼみは周りの水面より明るい空の光を通す。昼夜の明るさに合わせて足す */
const GLOW = /* glsl */ `
vec3 glow(vec3 at, vec4 rig, vec2 plate, float time) {
  if (!piece(rig, ${num(PIECE.dimple)})) return vec3(0.0);
  float shimmer = 0.86 + 0.14 * sin(time * 2.3 + rig.y * 2.0 + rig.w);
  return ${rgb(0xc4e6e6)} * mix(0.2, 1.0, halo(plate)) * shimmer * 0.45 * uGlow;
}`;

export const AMENBO: ShellPlan = {
  key: 'amenbo',
  build,
  motion: MOTION,
  surface: SURFACE,
  glow: GLOW,
  // 約7割が翅の長い個体
  look: (_, quirk) => ({ dress: quirk < 0.7 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
