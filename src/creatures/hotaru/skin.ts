import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import { limbMotion } from '../kagero/form';
import type { ShellPlan } from '../shell/plan';
import { BEADS, build, EYE, FOLD, LAMP, LEGS, PIECE, RINGS } from './form';

/** ゲンジボタルの色と動きと光。装いは、腹の2節が光る雄。装わなければ、1節だけ光る雌 */

/** 光がひと回りする秒数。西日本の型 */
const BEAT = 2;

const MOTION = /* glsl */ `
${limbMotion(LEGS)}
bool of(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  float slow = phase * 0.16;
  if (of(rig, ${num(PIECE.leg)}) && rig.z > -0.5) {
    // 静かなときは、脚をゆっくり伸び縮みさせる。もがくときは、左右を互い違いにかく
    float stroke = phase * 0.55 + side * 1.5708 + rig.y * 2.1;
    float idle = sin(slow + side * 1.2 + rig.y * 2.2);
    paddle(p, n, rig, vec4(0.14 * idle + 0.3 * effort * sin(stroke + 1.0), 0.16 * idle + effort * (0.1 + 0.4 * cos(stroke)), 0.1 * idle + 0.5 * effort * sin(stroke), 0.12 * effort * cos(stroke)));
  } else if (of(rig, ${num(PIECE.sheath)}) || of(rig, ${num(PIECE.hindwing)})) {
    // もがくと、翅の鞘が少し開いて、下の後翅がのぞく
    float open = smoothstep(0.3, 1.0, effort) * (0.24 + 0.09 * sin(phase * 0.55)) * (of(rig, ${num(PIECE.hindwing)}) ? 0.45 : 1.0);
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.75 * open);
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), -side * open);
  } else if (of(rig, ${num(PIECE.horn)})) {
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), side * (0.12 * sin(slow * 1.3 + side) + 0.15 * effort * sin(phase * 0.5 + side)));
  }
  // 水面で体ごと揺れる
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), 0.02 * sin(slow * 0.9) + 0.09 * effort * sin(phase * 0.55));
  hinge(p, n, vec3(0.0), vec3(0.0, 1.0, 0.0), 0.08 * move.z * (0.5 - p.z) + 0.1 * effort * sin(phase * 0.55 - 0.8));
  if (of(rig, ${num(PIECE.halo)})) {
    // 光のにじみの板を、カメラの方へ向ける
    #ifdef USE_INSTANCING
      mat3 view = mat3(viewMatrix * modelMatrix * instanceMatrix);
    #else
      mat3 view = mat3(viewMatrix * modelMatrix);
    #endif
    vec2 off = (position.xy - base.xy) / ${num(FOLD)};
    // 腹にめり込まないよう、少し手前へ出す
    p = base + normalize(vec3(view[0].z, view[1].z, view[2].z)) * 0.05 + normalize(vec3(view[0].x, view[1].x, view[2].x)) * off.x + normalize(vec3(view[0].y, view[1].y, view[2].y)) * off.y;
    n = normalize(vec3(view[0].z, view[1].z, view[2].z));
  }
}`;

const SURFACE = /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 頭の先からの距離, 高さ, 中心からの隔たり */
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y, abs(at.x)); }
float line(float x, float w) { return ridge(x, w); }
/** 光の強さ（0〜1）。ふわっと明るくなり、ふわっと消える。明るさの違いを使って、個体ごとに時をずらす */
float pulse() { return pow(0.5 + 0.5 * cos(6.28318 * (uTime / ${num(BEAT)} + fract(vLook.y * 37.0))), 1.7); }
/** 腹の先の、光る節。雄は2節、雌は1節 */
float lamp(vec3 q, float dress) {
  float six = past(${num(RINGS[4])} + 0.03 * q.z, 0.003, q.x) * (1.0 - past(${num(RINGS[5] - 0.003)}, 0.0025, q.x));
  // 雄の先の節は、後ろの縁が浅く三つに分かれる
  float seven = past(${num(RINGS[5] + 0.004)}, 0.0025, q.x) * (1.0 - past(${num(RINGS[6] - 0.002)} - 0.022 * line(q.z - 0.036, 0.014) - 2.2 * q.z * q.z, 0.004, q.x));
  return max(six, seven * dress) * (1.0 - past(0.0, 0.012, q.y + 0.02));
}

vec3 trunkColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  float h = 1.0 - abs(plate.x * 2.0 - 1.0);
  float fine = cloud(at.xz * 130.0 + at.y * 60.0), broad = cloud(at.xz * 34.0 + 3.0);
  // 下は黒褐色でつやがある。水面を背にしても板の境が読めるよう、実物より少し明るくする
  vec3 color = mix(${rgb(0x2a1c16)}, ${rgb(0x5a4032)}, 0.55 * fine + 0.45 * broad) * mix(1.0, 0.4, past(0.6, 0.06, h));
  if (q.x < ${num(RINGS[0])}) {
    // 胸の下。真ん中の溝と、中胸と後胸の境、脚の付け根のくぼみ
    float seams = max(line(q.z, 0.0035) * past(0.3, 0.02, q.x), max(line(q.x - 0.268 - 0.35 * q.z, 0.004), line(q.x - 0.4 + 0.25 * q.z, 0.004)));
    seams = max(seams, 0.8 * line(q.z - 0.104 - 0.1 * (q.x - 0.3), 0.004) * past(0.24, 0.02, q.x));
    color *= 1.0 - 0.7 * seams;
    color = mix(color, ${rgb(0x8c6448)}, 0.55 * line(q.x - 0.262 - 0.35 * q.z, 0.003));
    float socket = min(length(q.xz - vec2(0.265, 0.045)), length((q.xz - vec2(0.405, 0.045)) * vec2(1.0, 0.8)));
    color *= mix(0.4, 1.0, smoothstep(0.018, 0.045, socket));
    color *= mix(0.4, 1.0, smoothstep(0.19, 0.23, q.x));
  } else {
    float from = ${num(RINGS[0])}, to = ${num(RINGS[1])};
    ${RINGS.slice(1).map((from, i) => `if (q.x > ${num(from)}) { from = ${num(from)}; to = ${num(RINGS[i + 2] ?? 0.975)}; }`).join('\n    ')}
    float f = (q.x - from) / (to - from);
    // 節の後ろの縁は、細く淡い膜になる
    color = mix(color, ${rgb(0xa07a58)}, 0.75 * past(0.9, 0.05, f) * calm(at, 0.012));
    // 雌は、光る節の先が桃色で、いちばん先は黒い
    vec3 pink = mix(${rgb(0xb03a44)}, ${rgb(0xe97f82)}, broad);
    color = mix(color, pink, past(${num(RINGS[5])}, 0.003, q.x) * (1.0 - dress) * (1.0 - 0.85 * past(${num(RINGS[6])}, 0.004, q.x)));
    // 光る節は、消えていても乳白色に見える
    vec3 cream = mix(${rgb(0xd8d6a0)}, ${rgb(0xfbf8d8)}, 0.5 * fine + 0.5 * broad) * 1.1;
    color = mix(color, cream, lamp(q, dress));
    color *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.12, f)) * calm(at, 0.012);
    // 腹の板の両脇に、縦の浅い溝
    color *= 1.0 - 0.4 * line(q.z - 0.115 * sqrt(max(0.0, 1.0 - pow(max(0.0, q.x - 0.6) / 0.38, 2.0))), 0.0045) * (1.0 - past(0.45, 0.03, h));
  }
  return color;
}

/** 前胸の赤い板。plate.x は横、plate.y は前から後ろ */
vec3 shieldColor(vec3 at, vec2 plate) {
  vec3 q = place(at);
  float t = abs(plate.x * 2.0 - 1.0), v = plate.y;
  float fine = cloud(at.xz * 90.0), broad = cloud(at.xz * 26.0 + 5.0);
  vec3 color = mix(${rgb(0xb8242f)}, ${rgb(0xf0747a)}, 0.35 * fine + 0.65 * broad);
  // 両脇のふくらみは、桃色が明るい
  color = mix(color, ${rgb(0xf58d90)}, 0.5 * (1.0 - smoothstep(0.3, 1.0, length(vec2((t - 0.52) / 0.26, (v - 0.5) / 0.34)))));
  // 中央の黒い十字。縦の筋は前と後ろで広がり、中ほどが左右へ張り出す
  float half_ = 0.009 + 0.012 * past(0.86, 0.07, v) + 0.01 * (1.0 - past(0.12, 0.08, v));
  half_ += 0.026 * line(v - 0.42, 0.13);
  float mark = 1.0 - past(half_ + 0.007 * (fine - 0.5), 0.0028, q.z);
  color = mix(color, ${rgb(0x160b0b)}, mark * 0.96);
  // 縁は、黄みを帯びて薄い
  float rim = max(max(1.0 - smoothstep(0.0, 0.05, v), smoothstep(0.95, 1.0, v)), smoothstep(0.92, 1.0, t));
  color = mix(color, ${rgb(0xb98a4c)}, rim * 0.4 * (1.0 - mark));
  return color * (1.0 - 0.3 * line(v - 0.9, 0.03));
}

vec3 sheathColor(vec3 at, vec2 plate) {
  float u = plate.x, fine = cloud(vec2(at.z * 90.0, u * 40.0));
  // 黒い鞘に、短い毛の細かなつやと、4本のかすかな縦の稜
  vec3 color = mix(${rgb(0x060506)}, ${rgb(0x161214)}, fine);
  float nap = noise(vec2(at.z * 420.0, (abs(at.x) - 1.7 * at.y) * 700.0));
  color += ${rgb(0x3a3436)} * 0.3 * smoothstep(0.62, 0.95, nap) * calm(at, 0.004);
  float ribs = abs(fract(u * 4.6 + 0.35) - 0.5) * 2.0;
  color *= 1.0 + 0.35 * smoothstep(0.8, 1.0, ribs) * calm(at, 0.02) * (1.0 - past(0.88, 0.02, u));
  color = mix(color, ${rgb(0x4a382e)}, 0.55 * max(1.0 - smoothstep(0.0, 0.03, u), past(0.86, 0.02, u)));
  return color * mix(0.6, 1.0, smoothstep(0.0, 0.05, plate.y));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.halo)})) {
    // 光のにじみ。粒の出ない濃さ 0.25 だけで塗り、薄れていく分は glow の色で付ける。昼と、消えている間と、水面より上は描かない
    float r = length(plate * 2.0 - 1.0);
    if (r > 1.0 || uGlow > 0.45) return vec4(0.0);
    if (r < tint.x * sqrt(pulse())) return vec4(vec3(0.0), 1.0);
    return vec4(vec3(0.0), pulse() < 0.01 || vWorld.y > ${num(CONFIG.world.waterLevel)} ? 0.0 : 0.25);
  }
  if (piece(rig, ${num(PIECE.trunk)})) return vec4(trunkColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.shield)})) return vec4(shieldColor(at, plate), 1.0);
  if (piece(rig, ${num(PIECE.sheath)})) return vec4(sheathColor(at, plate), 1.0);
  vec3 q = place(at);
  float fine = cloud(at.xz * 120.0 + at.y * 70.0);
  if (piece(rig, ${num(PIECE.neck)})) {
    // 前胸の下。両脇は桃色で、真ん中は暗い
    vec3 pink = mix(${rgb(0xb63a44)}, ${rgb(0xf2989a)}, fine) * 1.15;
    vec3 color = mix(${rgb(0x3a2420)}, pink, past(0.034, 0.012, q.z + 0.2 * (0.15 - q.x)));
    float socket = length(q.xz - vec2(0.15, 0.045));
    return vec4(color * mix(0.4, 1.0, smoothstep(0.016, 0.04, socket)) * mix(0.5, 1.0, smoothstep(0.08, 0.11, q.x)), 1.0);
  }
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 d = normalize((q.zyx - vec3(${EYE.at.map(num).join()})) / vec3(${EYE.radii.map(num).join()}));
    return vec4(mix(${rgb(0x0b0606)}, ${rgb(0x3d1f1a)}, smoothstep(-0.2, 1.0, -d.y) * 0.7), 1.0);
  }
  if (piece(rig, ${num(PIECE.head)})) {
    vec3 color = mix(${rgb(0x140f0f)}, ${rgb(0x352824)}, fine);
    // 口元と大あごは、褐色を帯びる
    float mouth = (1.0 - smoothstep(0.4, 1.0, length(vec2((q.x - 0.032) / 0.026, q.z / 0.026)))) * (1.0 - past(-0.002, 0.008, q.y));
    color = mix(color, ${rgb(0x7c5039)}, mouth * 0.7);
    color *= 1.0 - 0.7 * line(q.z, 0.0025) * mouth;
    return vec4(color, 1.0);
  }
  if (piece(rig, ${num(PIECE.horn)})) {
    float joint = abs(fract(plate.y * ${num(BEADS)}) - 0.5) * 2.0;
    return vec4(mix(${rgb(0x1c1615)}, ${rgb(0x6a5145)}, 0.7 * smoothstep(0.75, 0.98, joint) * calm(at, 0.03)), 1.0);
  }
  if (piece(rig, ${num(PIECE.hindwing)})) return vec4(mix(${rgb(0x2c2424)}, ${rgb(0x574a48)}, cloud(vec2(at.z * 30.0, plate.x * 12.0))), 0.75);
  // 脚。黒く、節の境だけ褐色
  vec3 color = mix(${rgb(0x211815)}, ${rgb(0x4d3a31)}, fine);
  float ends = max(1.0 - smoothstep(0.0, 0.06, plate.y), smoothstep(0.93, 1.0, plate.y));
  return vec4(mix(color, ${rgb(0x8a6248)}, 0.45 * ends * step(-0.5, rig.z)) * (rig.z < -0.5 ? mix(0.45, 1.0, smoothstep(0.1, 0.6, plate.y)) : 1.0), 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.halo)})) return vec2(1.0, 0.0);
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.13, 0.0);
  if (piece(rig, ${num(PIECE.sheath)})) return vec2(0.62, 0.0);
  if (piece(rig, ${num(PIECE.shield)})) return vec2(0.32, 0.15);
  return vec2(0.36, 0.05);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  vec3 q = place(at);
  if (piece(rig, ${num(PIECE.sheath)})) {
    float ribs = abs(fract(plate.x * 4.6 + 0.35) - 0.5) * 2.0;
    return 0.0022 * smoothstep(0.7, 1.0, ribs) * calm(at, 0.02) + 0.0009 * noise(vec2(at.z * 260.0, (abs(at.x) - 1.7 * at.y) * 330.0)) * calm(at, 0.006);
  }
  if (piece(rig, ${num(PIECE.shield)})) {
    // 中央の縦の溝と、後ろの縁に沿う溝
    return -0.0022 * line(q.z, 0.008) * smoothstep(0.1, 0.4, plate.y) - 0.004 * line(plate.y - 0.9, 0.04) + 0.0003 * noise(at.xz * 260.0) * calm(at, 0.006);
  }
  if (piece(rig, ${num(PIECE.trunk)})) {
    if (q.x < ${num(RINGS[0])}) return -0.004 * max(line(q.z, 0.005) * past(0.3, 0.02, q.x), max(line(q.x - 0.268 - 0.35 * q.z, 0.005), line(q.x - 0.4 + 0.25 * q.z, 0.005)));
    return 0.0007 * noise(at.xz * 220.0) * calm(at, 0.007);
  }
  return 0.0;
}`;

const GLOW = /* glsl */ `
vec3 glow(vec3 at, vec4 rig, vec2 plate, float time) {
  vec3 light = vec3(0.44, 1.0, 0.04) * pulse();
  if (piece(rig, ${num(PIECE.halo)})) {
    // 縁は、夜の水と同じ色にして、板の輪郭を消す
    float r = length(plate * 2.0 - 1.0), fade = max(0.0, 1.0 - r);
    if (r < vTint.x * sqrt(pulse())) return light * 1.25;
    // 水面で切れて見えないよう、水面へ近づくほど弱める
    fade *= sqrt(smoothstep(0.0, 0.16, (${num(CONFIG.world.waterLevel)} - vWorld.y) / vGrown));
    return ${rgb(0x172d45)} + light * fade * fade * (1.9 + 12.0 * vTint.x);
  }
  vec3 q = place(at);
  float lit = piece(rig, ${num(PIECE.trunk)}) ? lamp(q, vLook.x) : 0.0;
  // 光る節のまわりの腹、脚、鞘の縁も、ほのかに照らされる
  float near_ = length(at - vec3(${num(LAMP.x)}, ${num(LAMP.y)}, ${num(LAMP.z)}));
  float spill = 0.1 * exp(-near_ * near_ * 60.0) * (1.0 - past(0.03, 0.02, at.y));
  return light * (1.25 * lit * (0.85 + 0.3 * noise(at.xz * 90.0)) + spill);
}`;

export const HOTARU: ShellPlan = {
  key: 'hotaru',
  build,
  motion: MOTION,
  surface: SURFACE,
  glow: GLOW,
  // 飛び回るのは雄が多い。明るさは、光の時をずらすのにも使う
  look: (_, quirk) => ({ dress: quirk < 0.7 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
