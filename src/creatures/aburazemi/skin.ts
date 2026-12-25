import type { Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { build, dots, HINDWING, JOINT, LEGS, PIECE, SHAPE, VEINS, type CicadaShape, type WingShape } from './form';

/** アブラゼミの色と、セミに共通の動き。装いは、羽化して日の浅い、翅脈の緑がはっきりした個体 */

const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
const three = (items: readonly Vector3[]) => `vec3[3](${items.map(vec).join(', ')})`;
/** ひざの曲がる軸。右の脚を、腿の向きからすねの向きへ回す */
const hinges = LEGS.map(({ hip, knee, ankle }) => knee.clone().sub(hip).cross(ankle.clone().sub(knee)).normalize());

/** もがく動き。brief は、装わない個体の腹の長さの割合（雌の腹が短い種で使う） */
export const cicadaMotion = (brief = 1) => /* glsl */ `
const vec3 HIP[3] = ${three(LEGS.map((leg) => leg.hip))};
const vec3 KNEE[3] = ${three(LEGS.map((leg) => leg.knee))};
const vec3 BEND[3] = ${three(hinges)};
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  float follow = 1.0;
  if (abs(rig.x - ${num(PIECE.leg)}) < 0.5 || abs(rig.x - ${num(PIECE.spine)}) < 0.5) {
    // 左右と前後の脚が、互い違いに水をかく
    int leg = int(rig.y + 0.5);
    vec3 mirror = vec3(side, 1.0, 1.0);
    float stroke = phase * 0.42 + side * 1.5708 + rig.y * 2.2;
    float reach = 0.1 + 0.32 * effort;
    if (rig.z > ${num(JOINT.femur + 0.5)}) hinge(p, n, KNEE[leg] * mirror, BEND[leg] * vec3(1.0, side, side), 0.85 * reach * cos(stroke));
    if (rig.z > ${num(JOINT.coxa + 0.5)}) hinge(p, n, HIP[leg] * mirror, vec3(0.0, 1.0, 0.0), side * reach * sin(stroke) + move.z * 0.16);
  } else if (abs(rig.x - ${num(PIECE.fore)}) < 0.5 || abs(rig.x - ${num(PIECE.hind)}) < 0.5) {
    // 翅は水の膜に張り付いているので、下へだけ細かく震える。先ほど遅れる
    float beat = phase * 2.7 - rig.z * 1.6 + rig.x * 0.9 + side * 0.6;
    hinge(p, n, base, vec3(0.0, 0.0, 1.0), -side * (0.004 + 0.042 * effort) * (1.0 + sin(beat)));
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), side * (0.01 * sin(phase * 0.23) + 0.035 * effort * sin(phase * 0.84 + side)));
    follow = 0.3;
  } else if (abs(rig.x - ${num(PIECE.belly)}) < 0.5) {
${brief < 1 ? `    // 装わない個体は雌で、腹が短く、先へ向かって細く尖る
    float far = clamp((base.z - p.z) / 0.42, 0.0, 1.0), female = 1.0 - look.x;
    float slim = 1.0 - female * 0.36 * smoothstep(0.25, 0.8, far) * (1.0 - 0.6 * smoothstep(0.85, 0.95, far));
    p.x *= slim;
    p.y = (p.y + 0.012) * slim - 0.012;
    p.z += 0.42 * female * (far - ${num(brief - 0.12)} * far - 0.12 * far * far * far);
` : ''}    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.008 * sin(phase * 0.3) + 0.045 * effort * sin(phase * 0.84 + 1.0));
  } else if (abs(rig.x - ${num(PIECE.horn)}) < 0.5) {
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), 0.12 * sin(phase * 0.35 + side) + 0.1 * effort * sin(phase + side));
  }
  // 体は左右に小さく揺れる。水面に広がった翅は、あまり傾かない
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), follow * (0.012 * sin(phase * 0.17) + 0.075 * effort * sin(phase * 0.84)));
  hinge(p, n, vec3(0.0), vec3(1.0, 0.0, 0.0), follow * 0.02 * effort * sin(phase * 0.42 + 0.7));
  hinge(p, n, vec3(0.0), vec3(0.0, 1.0, 0.0), 0.045 * effort * sin(phase * 0.42));
}`;

const BANDS = 10;
/** 翅脈からこれより離れた所は、隔たりを測らない。翅の長さに対する割合 */
const REACH = 0.05;
/** いちばん近い翅脈までの隔たりと、その線に決まった乱数を返す関数。翅を付け根から先へ帯に分け、1画素ごとに調べる線を減らす */
function net(name: string, tracks: readonly string[]): string {
  const lines = tracks.flatMap((track) => {
    const stops = dots(track);
    return stops.slice(1).map((to, i) => [...stops[i]!, ...to] as const);
  });
  const bands = Array.from({ length: BANDS }, (_, k) => lines.filter(([a, , b]) => Math.max(a, b) > k / BANDS - REACH && Math.min(a, b) < (k + 1) / BANDS + REACH));
  const starts = bands.reduce((all, band) => [...all, all.at(-1)! + band.length], [0]);
  const all = bands.flat();
  return /* glsl */ `
const int ${name}_FROM[${starts.length}] = int[](${starts.join()});
const vec4 ${name}_LINE[${all.length}] = vec4[](${all.map((ends) => `vec4(${ends.map((n) => n.toFixed(3)).join()})`).join()});
vec2 ${name}(vec2 w) {
  int band = int(clamp(w.x, 0.0, 0.999) * ${num(BANDS)});
  vec2 near = vec2(${num(REACH)}, 0.5);
  for (int i = ${name}_FROM[band]; i < ${name}_FROM[band + 1]; i++) {
    vec4 ends = ${name}_LINE[i];
    vec2 along = ends.zw - ends.xy, from = w - ends.xy;
    float gap = length(from - along * clamp(dot(from, along) / dot(along, along), 0.0, 1.0));
    if (gap < near.x) near = vec2(gap, hash(ends.xy * 7.0 + ends.zw));
  }
  return near;
}`;
}
/** 動く前の位置から、翅の中での位置（付け根から先へ, 前の縁から後ろの縁へ）を求める。単位は翅の長さ */
const unfold = (name: string, { root: [x, s], long, lean }: WingShape) => /* glsl */ `
vec2 ${name}(vec3 at) {
  vec2 d = vec2(abs(at.x) - ${num(x)}, 0.5 - at.z - ${num(s)}) / ${num(long)};
  return vec2(dot(d, vec2(${num(Math.sin(lean))}, ${num(Math.cos(lean))})), dot(d, vec2(${num(-Math.cos(lean))}, ${num(Math.sin(lean))})));
}`;

/** セミに共通の、体の位置の測り方、殻の合わせ目、翅脈 */
export const cicadaMarks = ({ fore, hind, nose, eye, belly: { rings }, lid }: CicadaShape, veins: readonly string[]) => /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 頭の先からの距離, 高さ, 中心からの隔たり */
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y, abs(at.x)); }
/** むらを描く平面。どの向きの面でも、筋に伸びない */
vec2 spread(vec3 at) { return vec2(at.z + 0.65 * at.x, at.y + 0.8 * at.x); }

${unfold('foreAt', fore)}
${unfold('hindAt', hind)}
${net('foreVein', veins)}
${net('hindVein', HINDWING.veins)}
/** 脈の濃さ。1画素より細くなったら、太らせて faint まで淡くする */
float ink(float gap, float wide, float pixel, float faint) {
  float shown = max(wide, pixel * 0.8);
  return (1.0 - smoothstep(shown - pixel * 0.6, shown + pixel * 0.6, gap)) * mix(faint, 1.0, wide / shown);
}

/** 腹の節の中での位置（0〜1）と、節の番号 */
vec2 ringAt(float s) { float r = (s - ${num(rings.from)}) / ${num(rings.wide)}; return vec2(fract(r), floor(r)); }
/** 節の後ろの縁の溝 */
float ringSeam(vec2 ring) { return ring.y < ${num(rings.count + 0.5)} ? max(1.0 - smoothstep(0.0, 0.15, ring.x), past(0.96, 0.02, ring.x)) : 0.0; }

/** 中胸の後ろの、X の形の隆起 */
float crossed(vec3 q) { return ridge(q.z - 0.9 * abs(q.x - 0.32), 0.0045) * past(0.298, 0.003, q.x) * (1.0 - past(0.345, 0.004, q.x)); }
/** 脚の付け根がはまる、斜めの楕円のくぼみ。縁で 1 */
float cavity(vec3 q) {
  float near = 9.0;
  const vec2 SOCKET[3] = vec2[](${LEGS.map(({ root, hip }) => `vec2(${num(0.5 - (root.z + hip.z) / 2)}, ${num((root.x + hip.x) / 2)})`).join()});
  for (int i = 0; i < 3; i++) near = min(near, length((q.xz - SOCKET[i]) * mat2(0.8, 0.6, -0.6, 0.8) / vec2(0.026, 0.04)));
  return near;
}
/** 胸の下の板の合わせ目。wide は溝の幅の倍率 */
float sternum(vec3 q, float wide) {
  float x = q.z, s = q.x, waver = 0.006 * (noise(q.xz * 60.0) - 0.5);
  // 前胸と中胸、中胸と後胸の境。脇へ回るほど前へ寄る
  float seams = ridge(s - 0.156 + 1.6 * x * x + waver, 0.0017 * wide);
  seams = max(seams, ridge(s - 0.236 + 1.2 * x * x + waver, 0.0017 * wide));
  seams = max(seams, 0.5 * ridge((cavity(q) - 1.12) * 0.03, 0.0018 * wide));
  // 脇の板を分ける斜めの溝
  seams = max(seams, 0.7 * ridge(s - 0.2 - 0.9 * (x - 0.09) + waver, 0.0015 * wide) * past(0.082, 0.004, x));
  // 口吻の収まる、真ん中の溝
  return max(seams, 0.8 * ridge(x - 0.0115, 0.0022 * wide) * (1.0 - past(0.285, 0.01, s)));
}
/** 脚の付け根の陰。1 で明るい */
float sockets(vec3 q) { return mix(0.3, 1.0, smoothstep(0.55, 1.15, cavity(q))); }
/** 額の板の中での向き（横, 上, 前） */
vec3 noseAt(vec3 at) { return vec3(at.x, at.y - ${num(nose.at[0])}, at.z - ${num(0.5 - nose.at[1])}) / vec3(${nose.radii.map(num).join()}); }
/** 額の板に並ぶ、横向きの畝。真ん中の帯では途切れる */
float ribs(vec3 d) {
  float turn = atan(d.z, -d.y);
  return smoothstep(0.15, 0.6, abs(fract(turn * 4.3 - 1.1 * d.x * d.x) - 0.5) * 2.0) * smoothstep(0.17, 0.32, abs(d.x)) * (1.0 - smoothstep(0.8, 0.95, abs(d.x)));
}
vec3 eyeAt(vec3 at) { return (vec3(abs(at.x), at.yz) - vec3(${num(eye.at[0])}, ${num(eye.at[1])}, ${num(0.5 - eye.at[2])})) / vec3(${eye.radii.map(num).join()}); }
/** 目の周りの陰 */
float besideEye(vec3 at) { return mix(0.4, 1.0, smoothstep(0.95, 1.2, length(eyeAt(at)))); }
/** 腹弁の中での位置（内から外, 前から後ろ） */
vec2 lidAt(vec3 q) { return vec2((q.z - ${num(lid.gap)}) / ${num(lid.wide)}, (q.x - ${num(lid.from)}) / ${num(lid.long)}); }
`;

/** 表面の高さ。合わせ目の溝、額の畝、腹の節の筋 */
export const CICADA_RELIEF = /* glsl */ `
float relief(vec3 at, vec4 rig, vec2 plate) {
  vec3 q = place(at);
  if (piece(rig, ${num(PIECE.thorax)})) return (cloud(spread(at) * 210.0) - 0.5) * 0.0012 * calm(at, 0.005) + 0.004 * crossed(q) * step(0.0, at.y) - 0.0024 * sternum(q, 1.5) * (1.0 - past(-0.055, 0.012, q.y));
  if (piece(rig, ${num(PIECE.nose)})) return 0.0009 * ribs(noseAt(at)) * calm(at, 0.007);
  if (piece(rig, ${num(PIECE.belly)})) return (cloud(vec2(at.x * 60.0, at.z * 260.0)) - 0.5) * 0.0011 * calm(at, 0.005);
  if (piece(rig, ${num(PIECE.collar)}) || piece(rig, ${num(PIECE.head)})) return (cloud(spread(at) * 150.0) - 0.5) * 0.0016 * calm(at, 0.006);
  if (piece(rig, ${num(PIECE.lid)})) return (cloud(spread(at) * 120.0) - 0.5) * 0.0009 * calm(at, 0.007);
  return 0.0;
}`;

const SURFACE = /* glsl */ `
${cicadaMarks(SHAPE, VEINS)}
/** 粉の付き方。広いむらと、はげた細い傷 */
float bloom(vec3 at) {
  float broad = cloud(at.xz * vec2(30.0, 38.0) + 3.0), scratch = noise(vec2(at.x * 210.0 + at.z * 90.0, at.z * 330.0));
  return smoothstep(0.3, 0.62, broad) * mix(1.0, smoothstep(0.12, 0.5, scratch), 0.7 * calm(at, 0.005));
}
/** 白い粉。下からは水面を背にして見られるので、陰に沈まないよう明るめにする */
const vec3 POWDER = ${rgb(0xf2eadf)} * 1.7;
const vec3 COAL = ${rgb(0x1c1716)};

vec3 thoraxColor(vec3 at) {
  vec3 q = place(at);
  float fine = cloud(at.xz * 150.0), down = 1.0 - past(-0.045, 0.02, q.y);
  // 背は黒く、中央に短い筋、後ろの縁に白い粉
  vec3 upper = mix(COAL, ${rgb(0x4a2b1f)}, 0.5 * smoothstep(0.55, 0.75, cloud(at.xz * 26.0)));
  upper = mix(upper, ${rgb(0x8a6a48)}, max(ridge(q.z, 0.0016), ridge(q.z - 0.045 + (q.x - 0.2) * 0.12, 0.0016)) * past(0.225, 0.008, q.x) * 0.6);
  upper = mix(upper, ${rgb(0xe9e4da)}, past(0.296 - 0.35 * max(0.0, q.z - 0.02), 0.006, q.x) * smoothstep(0.3, 0.62, cloud(at.xz * 48.0)) * 0.72);
  upper = mix(upper, ${rgb(0x8a5a38)}, crossed(q) * 0.9);
  // 胸の下は褐色の板で、くぼみほど白い粉が残る
  vec3 under = mix(${rgb(0x5a3a28)}, ${rgb(0xa67b56)}, fine) * 1.25;
  under = mix(under, POWDER, bloom(at) * mix(0.42, 0.95, sternum(q, 6.0)));
  under *= sockets(q) * (1.0 - 0.72 * sternum(q, 1.0) - 0.15 * sternum(q, 3.5));
  return mix(upper, under, down) * mix(0.5, 1.0, smoothstep(0.095, 0.135, q.x));
}

vec3 bellyColor(vec3 at) {
  vec3 q = place(at);
  vec2 ring = ringAt(q.x);
  float fine = cloud(at.xz * 170.0), down = 1.0 - past(-0.012, 0.012, q.y);
  vec3 upper = mix(COAL, POWDER * 0.5, 0.62 * smoothstep(0.42, 0.8, cloud(at.xz * vec2(34.0, 60.0)) + 0.26 * smoothstep(0.04, 0.1, q.z)));
  // 腹の下は粉で白く、真ん中（前の節ほど広い）と節の継ぎ目に、下地の焦げ茶がのぞく
  vec3 skin = mix(${rgb(0x4a2c1d)}, ${rgb(0x7c4e30)}, fine);
  float bare = ridge(q.z, 0.022 + 0.012 * hash(vec2(ring.y, 2.0)) + 0.016 * (1.0 - smoothstep(0.5, 4.0, ring.y))) * smoothstep(0.3, 0.5, cloud(vec2(at.x * 40.0, at.z * 60.0) + ring.y * 3.1) + 0.12);
  vec3 under = mix(skin, POWDER * mix(0.86, 1.05, fine), (1.0 - 0.9 * bare) * mix(0.55, 1.0, bloom(at)));
  // 腹の下の板と、背から回り込む板の合わせ目
  float fold = q.z - 0.076 * smoothstep(0.66, 0.4, q.x) - 0.004;
  under *= 1.0 - 0.6 * ridge(fold, 0.002) * step(q.x, 0.61);
  vec3 color = mix(upper, under, down);
  color *= 1.0 - 0.74 * ringSeam(ring) * calm(at, 0.008);
  color *= 1.08 - 0.22 * smoothstep(0.03, 0.1, q.z);
  // 腹の先は、粉のない褐色の殻
  color = mix(color, mix(${rgb(0x5b341e)}, ${rgb(0xa3683c)}, fine), past(0.618, 0.008, q.x) * 0.9);
  return color * mix(0.45, 1.0, smoothstep(0.35, 0.4, q.x));
}

vec3 headColor(vec3 at) {
  vec3 q = place(at);
  float fine = cloud(spread(at) * 130.0);
  vec3 color = mix(COAL, ${rgb(0x4d2e20)}, 0.55 * fine);
  // 目の間の橙の斑と、赤い単眼
  color = mix(color, ${rgb(0xb4703a)}, (1.0 - smoothstep(0.7, 1.2, length((q.xz - vec2(0.03, 0.026)) / vec2(0.011, 0.014)))) * past(0.02, 0.006, q.y) * 0.85);
  float simple = min(length(vec2(q.x - 0.05, q.z)), length(vec2(q.x - 0.059, q.z - 0.0125)));
  color = mix(color, ${rgb(0xc2261e)}, (1.0 - smoothstep(0.003, 0.0048, simple)) * past(0.03, 0.004, q.y));
  // 頬は褐色で、白い粉が残る
  float down = 1.0 - past(-0.03, 0.012, q.y);
  color = mix(color, mix(mix(${rgb(0x6b4128)}, ${rgb(0xa8744a)}, fine), POWDER, 0.5 * bloom(at)), down);
  return color * besideEye(at) * mix(0.5, 1.0, 1.0 - smoothstep(0.095, 0.12, q.x));
}
vec3 noseColor(vec3 at) {
  vec3 d = noseAt(at);
  float show = calm(at, 0.008);
  // 橙褐色の畝の間は黒い。真ん中に橙の斑が下る
  vec3 color = mix(COAL * 1.3, ${rgb(0xb0703f)}, ribs(d) * mix(0.6, 1.0, show) * smoothstep(0.75, 0.2, d.y));
  color = mix(color, ${rgb(0xc98146)}, ridge(d.x, 0.13) * (1.0 - smoothstep(-0.1, 0.3, d.y)) * 0.85);
  return color * mix(0.55, 1.0, smoothstep(-0.95, -0.5, d.z)) * 1.1;
}

vec3 collarColor(vec3 at, vec2 plate) {
  vec3 q = place(at);
  float t = abs(plate.x * 2.0 - 1.0), fine = cloud(spread(at) * 110.0);
  // 赤褐色の面を、黒い溝と、後ろの広い襟が囲む
  vec3 color = mix(${rgb(0x4b2519)}, ${rgb(0x7d4630)}, fine);
  float groove_ = max(ridge(t - 0.2 - 0.16 * plate.y, 0.045), ridge(t - 0.52 + 0.1 * plate.y, 0.05));
  color = mix(color, COAL, max(groove_, smoothstep(0.62, 0.74, plate.y)) * 0.92);
  color = mix(color, ${rgb(0xa9783f)}, ridge(t, 0.03) * (1.0 - smoothstep(0.5, 0.65, plate.y)) * 0.7);
  color = mix(color, ${rgb(0x8d5c38)}, smoothstep(0.9, 1.0, t) * 0.6);
  return color * mix(0.6, 1.0, smoothstep(0.0, 0.12, plate.y));
}

/** 先寄りの部屋に散る、淡い斑と暗い雲。x が淡い、y が暗い */
vec2 patches(vec2 w) {
  // 暗い雲は、翅の中ほどを斜めに横切る帯と、先寄りの横脈の周り
  float dark = 0.95 * exp(-pow((w.x - 0.41 + 0.45 * w.y) / 0.06, 2.0)) * smoothstep(-0.11, -0.02, w.y);
  dark = max(dark, 0.9 * exp(-dot((w - vec2(0.69, -0.03)) / vec2(0.075, 0.05), (w - vec2(0.69, -0.03)) / vec2(0.075, 0.05))));
  dark = max(dark, 0.85 * exp(-dot((w - vec2(0.565, 0.085)) / vec2(0.06, 0.055), (w - vec2(0.565, 0.085)) / vec2(0.06, 0.055))));
  dark = max(dark, 0.6 * smoothstep(0.42, 0.7, noise(w * vec2(15.0, 21.0) + 4.0)) * past(0.36, 0.08, w.x));
  // 縁の部屋ごとに並ぶ、淡い斑
  float pale = 0.0;
  const vec2 SPOT[6] = vec2[](vec2(0.655, 0.145), vec2(0.74, 0.115), vec2(0.815, 0.078), vec2(0.872, 0.048), vec2(0.918, 0.022), vec2(0.945, -0.012));
  for (int i = 0; i < 6; i++) { vec2 d = (w - SPOT[i]) * mat2(0.86, 0.5, -0.5, 0.86) / vec2(0.028, 0.0125); pale = max(pale, 1.0 - smoothstep(0.55, 1.15, length(d))); }
  return vec2(pale, dark);
}
vec3 foreColor(vec3 at, float dress) {
  vec2 w = foreAt(at);
  float pixel = length(fwidth(w)), clear = 1.0 - smoothstep(0.012, 0.035, pixel);
  vec2 near = foreVein(w);
  float gap = near.x, vein = ink(gap, 0.0025, pixel, 0.12);
  float fine = cloud(w * 34.0), broad = cloud(w * 9.0 + 2.0);
  vec3 color = mix(${rgb(0x532815)}, ${rgb(0x8f4f28)}, 0.65 * broad + 0.35 * fine);
  // 脈に沿って、淡い四角い斑が並ぶ。広い部屋では、真ん中の暗い筋を挟んで二列になる
  float rung = 0.5 + 0.5 * cos((w.x + 0.3 * w.y) * 185.0 + 6.2832 * near.y);
  float row = smoothstep(0.005, 0.01, gap) * (1.0 - 0.8 * smoothstep(0.017, 0.023, gap) * (1.0 - smoothstep(0.029, 0.034, gap)));
  float light = row * mix(0.35, smoothstep(0.32, 0.7, rung) * mix(0.35, 1.0, fract(near.y * 7.7)), clear) * mix(0.6, 1.0, smoothstep(0.25, 0.5, w.x));
  vec2 mark = patches(w);
  color = mix(color, ${rgb(0xc99d70)}, light * mix(0.22, 0.72, smoothstep(0.38, 0.62, broad)));
  color = mix(color, mix(${rgb(0x20130d)}, ${rgb(0x3d2516)}, fine), mark.y * mix(0.92, 0.7, light));
  color = mix(color, ${rgb(0xecd3a6)}, mark.x * 0.9);
  // 脈の両脇は、暗く縁取られる
  color *= 1.0 - 0.34 * (1.0 - smoothstep(0.003, 0.013, gap)) * clear;
  vec3 line = mix(mix(${rgb(0x96602f)}, ${rgb(0xb98748)}, fine), mix(${rgb(0x6f7d2e)}, ${rgb(0x98a848)}, fine), dress);
  // 緑は付け根の側で強く、先へ向かって褐色に戻る
  line = mix(line, ${rgb(0x9a6536)}, smoothstep(0.62, 0.95, w.x) * mix(0.8, 0.45, dress));
  color = mix(color, line, vein);
  // 縁に沿う脈の外は、くすんだ褐色
  return color * mix(0.6, 1.0, smoothstep(0.0, 0.07, w.x));
}
vec3 hindColor(vec3 at, float dress) {
  vec2 w = hindAt(at);
  float pixel = length(fwidth(w)), gap = hindVein(w).x;
  float fine = cloud(w * vec2(14.0, 40.0)), broad = cloud(w * 7.0 + 8.0);
  // 後翅は赤みの強い褐色。付け根と脈の間が、光を透かして橙に明るい
  vec3 color = mix(${rgb(0x6b3014)}, ${rgb(0xb8672c)}, 0.5 * broad + 0.5 * fine);
  color = mix(color, ${rgb(0xcf8038)}, 0.5 * smoothstep(0.012, 0.04, gap) * (1.0 - smoothstep(0.35, 0.8, w.x)));
  color *= 1.0 - 0.35 * smoothstep(0.7, 1.0, w.x);
  color = mix(color, mix(${rgb(0x3f1d0e)}, ${rgb(0x7d7a34)}, dress * 0.6), ink(gap, 0.0036, pixel, 0.2) * 0.85);
  return color * mix(0.55, 1.0, smoothstep(0.0, 0.12, w.x));
}

vec3 legColor(vec4 rig, vec2 plate, vec3 at) {
  float v = plate.y, fine = cloud(vec2(v * 22.0, plate.x * 8.0) + rig.y * 5.0);
  vec3 dark = mix(${rgb(0x3a2116)}, ${rgb(0x5e3823)}, fine), pale = mix(${rgb(0x99633a)}, ${rgb(0xcf955c)}, fine);
  float ends = max(1.0 - smoothstep(0.0, 0.1, v), smoothstep(0.9, 1.0, v));
  if (rig.z < 0.5) return mix(mix(pale, POWDER, 0.55 * bloom(at)), dark, 0.75 * ridge(v - 0.86, 0.05)) * mix(0.35, 1.0, smoothstep(0.1, 0.45, v)) * (1.0 - 0.45 * ridge(abs(plate.x - 0.75) - 0.09, 0.03) * (1.0 - smoothstep(0.7, 0.85, v)));
  if (rig.z < 1.5) {
    // 腿は褐色で、両脇に淡い筋が通る
    float stripe = smoothstep(0.35, 0.8, abs(cos(plate.x * 6.28318)));
    return mix(dark * 1.2, pale, stripe * 0.85) * (1.0 - 0.35 * ends);
  }
  if (rig.z < 2.5) return mix(pale, dark, 0.35 + 0.5 * smoothstep(0.45, 1.0, v)) * (1.0 - 0.3 * ends);
  return dark * (1.0 - 0.3 * smoothstep(0.7, 1.0, v));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.fore)})) return vec4(rig.y > 0.5 ? mix(${rgb(0x7a3a22)}, ${rgb(0xb4683c)}, cloud(vec2(plate.y * 30.0, plate.x * 3.0))) : foreColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.hind)})) return vec4(rig.y > 0.5 ? ${rgb(0x6a3318)} : hindColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.thorax)})) return vec4(thoraxColor(at), 1.0);
  if (piece(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at), 1.0);
  if (piece(rig, ${num(PIECE.head)})) return vec4(headColor(at), 1.0);
  if (piece(rig, ${num(PIECE.nose)})) return vec4(noseColor(at), 1.0);
  if (piece(rig, ${num(PIECE.collar)})) return vec4(collarColor(at, plate), 1.0);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(rig, plate, at), 1.0);
  if (piece(rig, ${num(PIECE.lid)})) {
    // 褐色の固い板に、灰白色の粉がのる。縁は暗い
    float rim = max(smoothstep(0.86, 0.98, plate.y), max(1.0 - smoothstep(0.0, 0.05, plate.x), smoothstep(0.95, 1.0, plate.x)));
    vec3 color = mix(${rgb(0x7a5a45)}, POWDER * 0.86, 0.45 + 0.5 * bloom(at));
    // 裏は腹との隙間で、陰に沈む
    return vec4(color * (1.0 - 0.7 * rim) * mix(0.55, 1.0, smoothstep(0.0, 0.22, plate.y)) * (gl_FrontFacing ? 1.0 : 0.2), 1.0);
  }
  if (piece(rig, ${num(PIECE.beak)})) {
    vec3 color = mix(${rgb(0x8f5c34)}, ${rgb(0xc58f56)}, smoothstep(0.2, 0.4, plate.y));
    color = mix(color, ${rgb(0x2a1710)}, max(smoothstep(0.86, 0.97, plate.y), 0.55 * ridge(fract(plate.x + 0.25) - 0.5, 0.05)));
    return vec4(color, 1.0);
  }
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 d = normalize(eyeAt(at));
    // 赤褐色の目。奥に黒い偽の瞳が沈む
    vec3 color = mix(${rgb(0x4a2016)}, ${rgb(0x9a4a30)}, smoothstep(-0.4, 0.9, d.y) * 0.7 + 0.2);
    color = mix(color, ${rgb(0x140806)}, (1.0 - smoothstep(0.2, 0.5, length(d.yz - vec2(-0.1, 0.2)))) * 0.85);
    return vec4(color * mix(0.5, 1.0, smoothstep(-0.2, 0.3, d.x)), 1.0);
  }
  return vec4(piece(rig, ${num(PIECE.spine)}) ? ${rgb(0x3a2015)} : ${rgb(0x2a1b14)}, 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.16, 0.0);
  if (piece(rig, ${num(PIECE.fore)}) || piece(rig, ${num(PIECE.hind)})) return vec2(0.5, 0.6);
  if (piece(rig, ${num(PIECE.belly)}) || piece(rig, ${num(PIECE.lid)})) return vec2(0.66, 0.1);
  if (piece(rig, ${num(PIECE.thorax)})) return vec2(at.y > -0.03 ? 0.36 : 0.6, 0.05);
  return vec2(0.38, 0.1);
}
${CICADA_RELIEF}`;

export const ABURAZEMI: ShellPlan = {
  key: 'aburazemi',
  build,
  motion: cicadaMotion(),
  surface: SURFACE,
  // 約3割が、羽化して日の浅い、翅脈の緑が濃い個体
  look: (_, quirk) => ({ dress: quirk < 0.3 ? 1 : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
