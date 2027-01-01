import { MathUtils, type Vector3 } from 'three';
import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import type { LimbHabit } from '../limbs';
import { homeOf, LIMBS, sweepOf } from '../shell/limbs';
import type { ShellPlan } from '../shell/plan';
import { buildTurtle, eyeOf, KUSAGAME_SHAPE, PIECE, shellOf, type Limb, type TurtleShape } from './form';

/** クサガメの色と、カメに共通の動き。装いは黄色い線の残るふつうの色で、装わなければ、黒くなった大きな雄 */

const { lerp, smoothstep } = MathUtils;
const point = ({ x, y, z }: Vector3) => `vec3(${[x, y, z].map(num).join()})`;
const points = (list: readonly Vector3[]) => `vec3[${list.length}](${list.map(point).join()})`;
const floats = (list: readonly number[]) => `float[${list.length}](${list.map(num).join()})`;

/** 歩くときに、甲羅を持ち上げる高さ */
const STAND = 0.018;

/** 種ごとに違う、動きの大きさ */
export interface Habits {
  /** ひと歩きの長さと、足の着いている割合（CONFIG.limbs） */
  readonly habit: LimbHabit;
  /** 首を縮めて頭が下がる長さ、突き出す長さ、縮めたときに低くなる高さ */
  readonly tuck: number;
  readonly strike: number;
  readonly drop: number;
  /** 口の開く角度 */
  readonly gape: number;
  /** 甲羅の柔らかい縁が波打つ高さ。硬い甲羅では 0 */
  readonly flutter: number;
  /** 掻くときに脚を持ち上げる角度。水を戻す間と、押す間 */
  readonly lift: readonly [back: number, push: number];
  /** 掻くときに脚を前後へ振る幅。ふつうのカメで 1 */
  readonly swing?: number;
  /** 水底で待つ間、開けておく口の角度。舌の疑似餌を動かして、魚を誘う */
  readonly ambush?: number;
}

export function turtleMotion(shape: TurtleShape, { habit: { stride, duty }, tuck, strike, drop, gape, flutter, lift, swing = 1, ambush }: Habits): string {
  const { head, fore, hind } = shape;
  const bends = [0.3, 0.57, 0.83];
  const axisAt = (s: number) => ({ x: 0, y: head.axis(s), z: 0.5 - s }) as Vector3;
  const each = (pick: (limb: Limb) => Vector3) => points([fore, hind].map(pick));
  const jaw = head.mouth[1] + 0.012;
  const sweep = sweepOf(stride, duty);
  return /* glsl */ `
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
const vec3 X = vec3(1, 0, 0), Y = vec3(0, 1, 0), Z = vec3(0, 0, 1);
const vec3 HIP[2] = ${each(({ points: [hip] }) => hip)};
const vec3 KNEE[2] = ${each(({ points: [, knee] }) => knee)};
const vec3 WRIST[2] = ${each(({ points: [, , wrist] }) => wrist)};
const vec3 HOME[2] = ${points([fore, hind].map((limb) => homeOf(limb.points, sweep, STAND)))};
const vec3 SHIN[2] = ${each(({ points: [, knee, , tip] }) => tip.clone().sub(knee).normalize())};
const vec3 PALM[2] = ${each(({ points: [, , wrist, tip], up }) => up.clone().cross(tip.clone().sub(wrist)).normalize())};
const vec3 BENDS[3] = ${points(bends.map((k) => axisAt(lerp(head.root, head.nape, k))))};
const float SHARES[3] = ${floats(bends)};
const float ROOT = ${num(0.5 - head.root)}, NAPE = ${num(0.5 - head.nape)};

${LIMBS}
/** 首の曲げ伸ばし。share は付け根が 0、頭が 1 */
void crane(inout vec3 p, inout vec3 n, float share, float wrap, vec3 move, vec4 feed, float swim) {
  float pull = min(1.0, abs(feed.w));
  float turn = (move.z * 0.34 + 0.11 * sin(idleClock() * 0.15) * sin(idleClock() * 0.37) * (1.0 - 0.6 * swim)) * (1.0 - pull);
  float nod = (0.03 * sin(idleClock() * 0.17 + 1.3) - 0.07 * feed.x) * (1.0 - pull);
  for (int i = 2; i >= 0; i--) {
    float part = smoothstep(SHARES[i] - 0.16, SHARES[i] + 0.16, share);
    hinge(p, n, BENDS[i], Y, turn * part);
    hinge(p, n, BENDS[i], X, nod * part);
  }
  float reach = ${num(strike)} * feed.x + 0.03 * swim + 0.02 * smoothstep(0.4, 1.0, move.y) + 0.005 * sin(idleClock() * 0.23) - 0.014 * feed.z;
  p.z += reach * (1.0 - pull) * share - ${num(tuck)} * pull * mix(share, 0.4 * share, wrap);
  p.y -= ${num(drop)} * pull * share;
}

/** 水底を歩く。足をその場に置いたまま、体だけを前へ送る。対角の脚がそろう */
void tread(inout vec3 p, inout vec3 n, vec4 rig, float power) {
  int leg = int(rig.y + 0.5);
  float side = sign(rig.w), walk = smoothstep(0.05, 0.5, power);
  vec3 m = vec3(side, 1, 1);
  vec2 pace = stepAt(aLook.w + rig.y * 0.52 + (side < 0.0 ? 0.5 : 0.0), ${num(duty)});
  vec3 to = mix(WRIST[leg], HOME[leg], walk) * m + vec3(0.0, 0.035 * pace.y * walk - ${num(STAND)} * walk, ${num(sweep)} * aLook.z * pace.x);
  vec3 share = vec3(smoothstep(0.0, 0.6, rig.z), smoothstep(0.75, 1.25, rig.z), smoothstep(1.75, 2.2, rig.z));
  reachFor(p, n, HIP[leg] * m, KNEE[leg] * m, WRIST[leg] * m, to, share, 0.5 * pace.y * walk);
  p.y += ${num(STAND)} * walk;
}

/** 脚で水を掻く。対角の脚がそろい、掻く間は水かきを立てて広げ、戻す間は寝かせてすぼめる */
void paddle(inout vec3 p, inout vec3 n, vec4 rig, float beat, vec3 move, float swim) {
  int leg = int(rig.y + 0.5);
  float side = sign(rig.w), along = rig.z;
  vec3 m = vec3(side, 1, 1);
  beat += (side > 0.0 ? 0.0 : 3.1416) + rig.y * 3.1416;
  // 押すときは速く、戻すときはゆっくり
  beat -= 0.35 * cos(beat);
  float push = smoothstep(-0.35, 0.65, sin(beat)), sweep = cos(beat), wide = ${num(swing)};
  vec3 across = PALM[leg] * m;
  p += across * dot(p - WRIST[leg] * m, across) * swim * mix(-0.3, 0.12, push) * smoothstep(2.0, 2.8, along);
  hinge(p, n, WRIST[leg] * m, Y, side * swim * smoothstep(1.7, 2.3, along) * (leg == 0 ? 0.55 * (1.0 - push) : 0.35 * (1.0 - push) - 0.3 * push));
  hinge(p, n, KNEE[leg] * m, SHIN[leg] * m, side * swim * 1.15 * push * smoothstep(0.8, 1.7, along));
  hinge(p, n, KNEE[leg] * m, Y, side * swim * 0.3 * (1.0 - push) * smoothstep(0.6, 1.4, along));
  hinge(p, n, HIP[leg] * m, Z, side * swim * mix(${num(lift[0])}, ${num(lift[1])}, push));
  float stroke = leg == 0 ? 0.42 - 0.72 * sweep * wide : -0.2 - 0.62 * sweep * wide;
  hinge(p, n, HIP[leg] * m, Y, side * swim * stroke + move.z * 0.16 * (rig.y * 2.0 - 1.0) * -swim);
}

void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  // 水中で止まっている間も、小さく掻いて釣り合いを取る
  float swim = aMove.w, beat = move.x, strong = swim * mix(0.3, 1.0, move.y), walk = (1.0 - swim) * smoothstep(0.05, 0.5, move.y);
  if (rig.x > ${num(PIECE.collar - 0.5)} && rig.x < ${num(PIECE.lid + 0.5)}${ambush ? ` || piece(rig, ${num(PIECE.lure)})` : ''}) {
    float s = 0.5 - p.z, share = clamp((p.z - ROOT) / (NAPE - ROOT), 0.0, 1.0);
    bool collar = piece(rig, ${num(PIECE.collar)});
    if (collar) {
      // 襟は、頭が下がってくると広がって包む
      share *= smoothstep(0.2, 1.0, rig.z);
      vec3 core = vec3(0.0, ${num(head.axis(0.5 - shape.shell.front))}, p.z);
      p = core + (p - core) * (1.0 + vec3(0.4, 0.1, 0.0) * min(1.0, abs(feed.w)) * share);
    } else {
      // のどは、吸い込むときにふくらみ、飲み込むときはふくらみが首へ下りていく
      float low = smoothstep(0.004, -0.03, p.y - ${num(head.axis(head.nape))});
      float slot = (s - ${num(head.mouth[1] + 0.05)}) / 0.05, gulp = (s - ${num(head.mouth[1] + 0.05)} - 0.1 * feed.z) / 0.03;
      float swell = 0.02 * feed.y * exp(-slot * slot) + 0.012 * feed.z * exp(-gulp * gulp);
      p.y -= low * swell;
      p.x *= 1.0 + 6.0 * swell * low;
${ambush ? /* glsl */ `
      // 待つ間は口を開けて、舌だけをくねらせる。食べる動きが始まったら、そちらに任せる
      float wait = (1.0 - swim) * (1.0 - walk) * (1.0 - min(1.0, abs(feed.w) + feed.y + feed.z)) * mix(0.25, 1.0, smoothstep(-0.75, -0.2, sin(idleClock() * 0.08 + 1.5)));
      if (piece(rig, ${num(PIECE.lure)})) {
        p.x += 0.016 * rig.z * sin(idleClock() * 2.0 - rig.z * 2.6 + rig.w) * wait;
        p.y += 0.009 * rig.z * (1.0 + sin(idleClock() * 1.47 + rig.w * 1.7)) * wait;
      }
      float open_ = max(${num(gape)} * feed.x, ${num(ambush)} * wait);` : ''}
      if (piece(rig, ${num(PIECE.jaw)}) || piece(rig, ${num(PIECE.mouth)})${ambush ? ` || piece(rig, ${num(PIECE.lure)})` : ''}) hinge(p, n, vec3(0.0, ${num(head.axis(jaw) + head.lips(jaw))}, ${num(0.5 - jaw)}), X, ${ambush ? 'open_' : `${num(gape)} * feed.x`} * rig.y);
    }
    crane(p, n, share, collar ? 1.0 : 0.0, move, feed, swim);
  } else if (piece(rig, ${num(PIECE.leg)}) || piece(rig, ${num(PIECE.claw)})) {
    vec3 q = p, m = n;
    if (swim < 0.999) tread(q, m, rig, move.y);
    paddle(p, n, rig, beat, move, strong);
    p = mix(q, p, swim);
    n = normalize(mix(m, n, swim));
  } else if (piece(rig, ${num(PIECE.tail)})) {
    hinge(p, n, base, Y, (0.1 * sin(idleClock() * 0.2) + 0.2 * strong * sin(beat) - 0.5 * move.z) * rig.z);
  }${flutter > 0 ? /* glsl */ ` else if (rig.x < ${num(PIECE.lip + 0.5)}) {
    // 柔らかい縁は、後ろ脚の動きに少し遅れて波打つ
    float loose = smoothstep(0.62, 1.0, rig.z);
    float wave = sin(beat * 2.0 - rig.y * 5.0 + 0.6) * 0.6 + sin(beat - rig.y * 3.0) * clamp(p.x / 0.16, -1.0, 1.0) * 0.5;
    p.y += ${num(flutter)} * loose * loose * mix(0.25, 1.0, smoothstep(0.3, 0.9, rig.y)) * wave * mix(0.12, 1.05, strong);
  }` : ''}
  // 歩く間は、甲羅を水底から浮かせ、踏み出す側へ少し傾ける
  if (!piece(rig, ${num(PIECE.leg)}) && !piece(rig, ${num(PIECE.claw)})) {
    p.y += ${num(STAND)} * walk;
    hinge(p, n, vec3(0), Z, 0.03 * walk * sin(aLook.w * 6.28319));
  }
  // 掻くたびに、体が少し揺れる
  float rock = strong;
  hinge(p, n, vec3(0), Y, 0.035 * rock * sin(beat));
  hinge(p, n, vec3(0), Z, 0.035 * rock * sin(beat + 1.1));
  p.y += 0.004 * rock * sin(beat * 2.0);
}`;
}

/** 甲羅の鱗板の割り付け。長さは前の縁からの割合、幅は体長に対する割合 */
export interface Scutes {
  /** 椎甲板の幅の半分。前の縁からの割合ごと */
  readonly spine: readonly (readonly [at: number, wide: number])[];
  /** 椎甲板どうしの継ぎ目 */
  readonly spines: readonly [number, number, number, number];
  /** 肋甲板どうしの継ぎ目。内側の端と外側の端 */
  readonly ribs: readonly (readonly [inner: number, outer: number])[];
  /** 縁甲板の幅 */
  readonly margin: number;
}

/** どのカメの表面にも使う、鱗、しわ、目 */
export function turtleSkin(shape: TurtleShape): string {
  const { centre, aim } = eyeOf(shape);
  return /* glsl */ `
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.35, size * 1.1, length(fwidth(at))); }
/** むらを描く平面。どの向きの面でも、筋に伸びない */
vec2 spread(vec3 at) { return vec2(at.z + 0.65 * abs(at.x), at.y + 0.8 * abs(at.x)); }
/** 多角形の小さな鱗。x は境目からの隔たり、y は鱗ごとの乱数。wrap は、ひと回りに並ぶ数 */
vec2 cells(vec2 p, float wrap) {
  vec2 home = floor(p);
  float near_ = 9.0, next = 9.0, id = 0.0;
  for (float j = -1.0; j <= 1.0; j++) for (float i = -1.0; i <= 1.0; i++) {
    vec2 c = home + vec2(i, j), k = vec2(mod(c.x, wrap), c.y);
    float d = length(p - c - 0.5 - (vec2(hash(k), hash(k + 17.3)) - 0.5) * 0.62);
    if (d < near_) { next = near_; near_ = d; id = hash(k + 5.1); } else if (d < next) next = d;
  }
  return vec2(next - near_, id);
}
/** 脚の鱗。手首に近いほど横に広い。tint は（手の幅の中での位置, 甲か手のひらか, 付け根からの節） */
vec2 legCells(vec3 tint, vec2 plate) {
  return tint.z < 2.0 ? cells(vec2(plate.x * 13.0, tint.z * 8.0), 13.0) : cells(vec2((tint.x * 0.5 + 0.5) * 10.0, tint.z * 13.0 + tint.y * 40.0), 10.0);
}
/** 指の芯で 1、水かきで 0 */
float digit(vec3 tint) { float c = cos(7.854 * tint.x); return smoothstep(0.15, 0.7, c * c) * smoothstep(2.1, 2.5, tint.z); }
/** 首の横じわ。縮む皮なので、どの種にもある */
float folds(vec3 at) {
  float s = 0.5 - at.z;
  return smoothstep(0.13, 0.2, s) * sin(s * 520.0 + 5.0 * cloud(vec2(s * 60.0, at.y * 40.0 + abs(at.x) * 30.0)) + 2.0 * sin(at.y * 60.0));
}
/** 目。まわりの皮と同じ向きの座標で、瞳からの角度を返す。x は横、y は縦 */
vec3 gaze(vec3 at) {
  const vec3 aim = ${point(aim)};
  vec3 d = normalize(vec3(abs(at.x), at.yz) - ${point(centre)});
  vec3 across = normalize(cross(vec3(0, 1, 0), aim));
  return vec3(dot(d, across), dot(d, cross(aim, across)), acos(clamp(dot(d, aim), -1.0, 1.0)));
}`;
}

/** 鱗板のある甲羅の割り付け。椎甲板 5、肋甲板 4対、縁甲板 12対と、首の上の小さな1枚 */
export function scuteLines(shape: TurtleShape, { spine, spines, ribs, margin }: Scutes): string {
  const { top } = shellOf(shape);
  const { front } = shape.shell;
  return /* glsl */ `
const float FRONT = ${num(front)}, LONG = ${num(front + 0.5)}, HALF = ${num(shape.shell.half(0.5))};
const float SPINE_AT[${spine.length}] = ${floats(spine.map(([at]) => at))};
const float SPINE_WIDE[${spine.length}] = ${floats(spine.map(([, wide]) => wide))};
const float SPINES[4] = ${floats(spines)};
const float RIB_IN[3] = ${floats(ribs.map(([inner]) => inner))}, RIB_OUT[3] = ${floats(ribs.map(([, outer]) => outer))};
/** 鱗板。gap は継ぎ目からの隔たり、kind は椎甲板 0・肋甲板 1・縁甲板 2、spot は板の中での位置（横, 前後。0〜1） */
struct Scute { float gap; float kind; float order; vec2 spot; };
float spineEdge(float f) {
  float wide = SPINE_WIDE[0];
  for (int i = 1; i < ${spine.length}; i++) wide = mix(wide, SPINE_WIDE[i], clamp((f - SPINE_AT[i - 1]) / (SPINE_AT[i] - SPINE_AT[i - 1]), 0.0, 1.0));
  return wide;
}
/** inn は、縁からの隔たり */
Scute rimScute(vec3 at, float u, float inn) {
  float cell = u * 12.0, x = abs(at.x);
  // いちばん前の真ん中は、小さな頸甲板
  float beside = cell < 0.5 ? abs(x - 0.011) : abs(cell - floor(cell + 0.5)) / 12.0 * ${num(top.rim)};
  return Scute(min(beside, ${num(margin)} - inn), 2.0, floor(cell), vec2(inn / ${num(margin)}, fract(cell)));
}
Scute scuteAt(vec3 at, vec2 plate, float depth) {
  float f = (FRONT - at.z) / LONG, x = abs(at.x), inn = (1.0 - plate.y) * depth;
  // 継ぎ目は定規で引いたようにはならない
  f += (noise(vec2(x * 38.0, at.z * 9.0)) - 0.5) * 0.012;
  float edge = spineEdge(f) + (noise(at.zx * 42.0) - 0.5) * 0.007;
  if (inn < ${num(margin)}) return rimScute(at, plate.x, inn);
  bool middle = x < edge;
  float out_ = clamp((x - edge) / (HALF - edge), 0.0, 1.0);
  float order = 0.0, gap = middle ? edge - x : min(x - edge, inn - ${num(margin)}), before = 0.06, after = middle ? 0.94 : 0.9;
  for (int i = 0; i < 4; i++) {
    if (!middle && i == 3) break;
    float seam = middle ? SPINES[i] : mix(RIB_IN[i], RIB_OUT[i], out_);
    gap = min(gap, abs(f - seam) * LONG);
    if (f > seam) { order += 1.0; before = seam; } else if (seam < after) after = seam;
  }
  return Scute(gap, middle ? 0.0 : 1.0, order, vec2(middle ? x / edge : out_, (f - before) / (after - before)));
}
/** 腹甲の6対の板。継ぎ目からの隔たりを x に、板の番号を y に返す */
const float PLATES[4] = float[4](0.26, 0.42, 0.655, 0.85);
vec2 plateAt(vec3 at) {
  float x = abs(at.x), f = (${num(shape.belly.front)} - at.z) / ${num(shape.belly.front - shape.belly.back)};
  float bow[4] = float[4](-0.35, 0.0, 0.1, 0.55);
  // いちばん前の一対は、三角に食い込む
  float gap = min(x, abs(f + x * 1.75 - 0.15) * 0.33), order = f + x * 1.75 > 0.15 ? 1.0 : 0.0;
  for (int i = 0; i < 4; i++) {
    float seam = PLATES[i] + bow[i] * x * x * 8.0 + (noise(vec2(x * 60.0, float(i))) - 0.5) * 0.008;
    gap = min(gap, abs(f - seam) * ${num(shape.belly.front - shape.belly.back)});
    if (f > seam) order = float(i) + 2.0;
  }
  return vec2(gap, order);
}
/** 板の縁と平行に重なる、成長の輪。gap は縁からの隔たり */
float rings(vec3 at, float gap) {
  float wobble = cloud(spread(at) * 30.0) * 0.006;
  return (0.5 + 0.5 * sin((gap + wobble) * 1150.0)) * smoothstep(0.0, 0.004, gap) * (1.0 - smoothstep(0.02, 0.042, gap));
}`;
}

const SURFACE = /* glsl */ `
${turtleSkin(KUSAGAME_SHAPE)}
${scuteLines(KUSAGAME_SHAPE, {
  spine: [[0, 0.05], [0.07, 0.092], [0.215, 0.064], [0.305, 0.088], [0.4, 0.063], [0.505, 0.089], [0.61, 0.062], [0.705, 0.083], [0.8, 0.05], [0.92, 0.082], [1, 0.085]],
  spines: [0.215, 0.4, 0.61, 0.8], ribs: [[0.305, 0.285], [0.505, 0.5], [0.705, 0.725]], margin: 0.04,
})}
vec3 shellColor(vec3 at, vec2 plate, float depth, float dress) {
  Scute c = scuteAt(at, plate, depth);
  float broad = cloud(at.zx * 14.0), fine = cloud(at.zx * vec2(90.0, 70.0) + at.y * 60.0);
  vec3 brown = mix(${rgb(0x24170c)}, ${rgb(0x553719)}, smoothstep(0.25, 0.75, broad * 0.6 + fine * 0.4));
  vec3 black = mix(${rgb(0x0c0a08)}, ${rgb(0x221c15)}, smoothstep(0.25, 0.75, broad * 0.6 + fine * 0.4));
  // 板の真ん中は明るく、継ぎ目へ向かって暗い。成長の輪が重なる
  vec3 color = mix(black, brown, dress) * mix(0.72, 1.12, smoothstep(0.002, 0.03, c.gap));
  color *= 1.0 - 0.2 * rings(at, c.gap) * calm(at, 0.0035);
  // 3本の筋の頂は、すれて明るい
  float x = abs(at.x), f = (FRONT - at.z) / LONG;
  float crest = ridge(x, 0.0075) * past(0.05, 0.02, f) * (1.0 - past(0.93, 0.02, f)) + 0.8 * ridge(x - 0.113 + 0.05 * abs(f - 0.42), 0.007) * past(0.17, 0.03, f) * (1.0 - past(0.7, 0.05, f));
  color = mix(color, mix(${rgb(0x4a4032)}, ${rgb(0xb08546)}, dress), crest * 0.75);
  // 継ぎ目は淡い
  float seam = 1.0 - smoothstep(0.0009, 0.0022, c.gap);
  color = mix(color, mix(${rgb(0x4b4436)}, ${rgb(0xb0945c)}, dress), max(seam, 0.3 * (1.0 - smoothstep(0.0, 0.005, c.gap))) * mix(0.55, 0.85, dress));
  return color;
}
/** 縁甲板の裏と、橋。黒い地に、継ぎ目と縁が黄色い */
vec3 underColor(vec3 at, float gap, float dress) {
  float jag = cloud(at.xz * vec2(120.0, 90.0)) - 0.5;
  vec3 dark = mix(${rgb(0x1a1511)}, ${rgb(0x3d3024)}, cloud(at.xz * 45.0));
  vec3 pale = mix(${rgb(0xb0903f)}, ${rgb(0xe6d083)}, cloud(at.zx * 70.0));
  float yellow = 1.0 - smoothstep(0.003, 0.0065, gap + jag * 0.016);
  return mix(dark, pale, yellow * mix(0.3, 0.95, dress)) * 1.25;
}
vec3 bellyColor(vec3 at, vec2 plate, float dress) {
  vec2 c = plateAt(at);
  float x = abs(at.x), f = (${num(KUSAGAME_SHAPE.belly.front)} - at.z) / ${num(KUSAGAME_SHAPE.belly.front - KUSAGAME_SHAPE.belly.back)};
  float fine = cloud(at.xz * 130.0);
  vec3 dark = mix(${rgb(0x1d1713)}, ${rgb(0x46382b)}, 0.45 * cloud(at.xz * 26.0) + 0.55 * fine);
  vec3 pale = mix(${rgb(0xc3a55a)}, ${rgb(0xf0dc9a)}, cloud(at.zx * 60.0));
  // 真ん中の黄色い帯は、板ごとにぎざぎざに広がる。前のほうほど広い
  float jag = noise(vec2(at.z * 190.0, x * 30.0 + sign(at.x) * 3.0)) * 0.01 + cloud(vec2(at.z * 60.0, sign(at.x) * 5.0)) * 0.018;
  float wide = mix(0.026, 0.002, smoothstep(0.0, 0.35, f));
  float yellow = 1.0 - smoothstep(-0.003, 0.003, x - wide - jag);
  // 脇にも、とぎれた黄色い筋
  float away = x - 0.122 + 0.02 * (cloud(at.zx * 34.0) - 0.5) + 0.09 * (f - 0.5) * (f - 0.5);
  float strokes = max(past(0.33, 0.01, f) * (1.0 - past(0.415, 0.006, f)), max(past(0.45, 0.02, f) * (1.0 - past(0.61, 0.02, f)), past(0.76, 0.02, f) * (1.0 - past(0.84, 0.01, f))));
  yellow = max(yellow, strokes * (1.0 - smoothstep(0.004, 0.0075, abs(away) + 0.008 * (noise(at.zx * 130.0) - 0.4))));
  // 真ん中の帯は、板の継ぎ目に沿って横へも伸びる
  yellow = max(yellow, (1.0 - smoothstep(0.001, 0.005, c.x + 0.006 * noise(at.zx * 120.0))) * (1.0 - smoothstep(0.03, 0.075, x + 0.03 * noise(vec2(f * 40.0, 2.0)))) * past(0.2, 0.02, f));
  float open_ = 1.0 - past(${num(KUSAGAME_SHAPE.belly.bridge[0])}, 0.03, f) * (1.0 - past(${num(KUSAGAME_SHAPE.belly.bridge[1])}, 0.03, f));
  yellow = max(yellow, smoothstep(0.86, 0.92, plate.y + (fine - 0.5) * 0.08) * 0.85 * open_);
  vec3 color = mix(dark, pale, yellow * mix(0.32, 1.0, dress));
  color *= 1.0 - 0.3 * rings(at, c.x) * calm(at, 0.0035);
  color = mix(color, color * 0.4, 1.0 - smoothstep(0.0008, 0.0022, c.x));
  // 下からは水面を背にして見られるので、陰に沈まないよう明るめにする
  return color * mix(1.0, 1.4, dress);
}
/** 頭の横と、のどの黄緑色の線。むらの等高線をたどるので、曲がりくねって閉じる */
float squiggles(vec3 at) {
  float s = 0.5 - at.z;
  float low = smoothstep(0.018, -0.02, at.y), behind = smoothstep(0.045, 0.07, s + 0.3 * at.y), back = smoothstep(0.13, 0.2, s);
  vec2 q = vec2(s * 34.0, at.y * 62.0 + abs(at.x) * 34.0);
  q += (vec2(noise(q * 0.7 + 4.0), noise(q * 0.7 + 9.0)) - 0.5) * 1.3;
  float field = noise(q) + 0.42 * noise(q * 2.2 + 3.0);
  float web = abs(fract(field * 2.1) - 0.5);
  float thin = mix(0.055, 0.1, low);
  float lines = (1.0 - smoothstep(thin, thin + 0.06, web)) * behind * (1.0 - back);
  // 首では、線がちぎれて細かい粒になる
  float crumbs = smoothstep(0.6, 0.68, noise(vec2(s * 95.0, at.y * 190.0 + abs(at.x) * 120.0))) * smoothstep(0.1, 0.2, s) * low;
  lines = max(lines, crumbs * 0.9);
  // 目の後ろから首へ走る、とぎれない2本
  float brow = ridge(at.y - 0.019 + 0.06 * (s - 0.06) + 0.0035 * sin(s * 90.0), 0.0026) * past(0.056, 0.004, s) * (1.0 - past(0.18, 0.02, s));
  float cheek = ridge(at.y + 0.002 + 0.1 * (s - 0.07) + 0.005 * sin(s * 75.0 + 1.0), 0.0028) * past(0.05, 0.004, s) * (1.0 - past(0.2, 0.02, s));
  return max(lines * (1.0 - smoothstep(0.012, 0.03, at.y)) * mix(0.85, 1.0, low), max(brow, cheek));
}
/** 閉じた口の、唇の合わせ目 */
float mouthLine(vec4 rig, vec2 plate, float s) {
  if (rig.x < ${num(PIECE.head - 0.5)} || rig.x > ${num(PIECE.jaw + 0.5)}) return 0.0;
  return (1.0 - smoothstep(0.008, 0.022, min(plate.x, 1.0 - plate.x))) * past(${num(KUSAGAME_SHAPE.head.mouth[0])}, 0.002, s) * (1.0 - past(${num(KUSAGAME_SHAPE.head.mouth[1])}, 0.003, s));
}
vec3 headColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z, fine = cloud(spread(at) * 140.0), broad = cloud(spread(at) * 34.0);
  float low = smoothstep(0.012, -0.03, at.y);
  vec3 olive = mix(mix(${rgb(0x3d3d2c)}, ${rgb(0x69674a)}, broad), ${rgb(0x7f7d5c)}, low * 0.55) * mix(0.82, 1.14, fine);
  vec3 black = mix(${rgb(0x0e0d0b)}, ${rgb(0x26231d)}, broad * 0.6 + fine * 0.4);
  vec3 color = mix(black, olive, dress);
  // くちばしは、淡い灰黄色
  float beak = (1.0 - smoothstep(0.034, 0.058, s + at.y * 0.35)) * smoothstep(0.03, 0.012, at.y);
  color = mix(color, mix(${rgb(0x3f3a30)}, ${rgb(0x9d9770)}, dress) * mix(0.85, 1.1, fine), beak * 0.75);
  float marks = squiggles(at);
  float edge = smoothstep(0.02, 0.5, marks);
  color = mix(color, color * 0.5, edge * dress);
  color = mix(color, mix(${rgb(0x3c392e)}, mix(${rgb(0xd2c64c)}, ${rgb(0xe8d983)}, low), dress), smoothstep(0.45, 0.9, marks) * mix(0.35, 0.95, dress));
  // 鼓膜の輪と、鼻の穴
  float drum = length(vec2(s - 0.098, at.y - 0.008) * vec2(1.0, 1.15));
  color *= 1.0 - 0.32 * ridge(drum - 0.0125, 0.0022) * step(0.02, abs(at.x));
  color = mix(color, ${rgb(0x0e0c0a)}, (1.0 - smoothstep(0.0014, 0.0026, length(vec2(abs(at.x) - 0.005, at.y - 0.0045)))) * (1.0 - step(0.012, s)));
  return color * (1.0 - 0.75 * mouthLine(rig, plate, s));
}
/** 体と脚の皮。下と付け根ほど淡く、黄色い粒が散る */
vec3 hideColor(vec3 at, float pale, float dress) {
  float fine = cloud(spread(at) * 120.0), broad = cloud(spread(at) * 30.0);
  vec3 plain = mix(mix(${rgb(0x35342a)}, ${rgb(0x5c5946)}, broad), ${rgb(0x8f8a6c)}, pale) * mix(0.8, 1.15, fine);
  float speck = smoothstep(0.66, 0.74, noise(spread(at) * 170.0)) * calm(at, 0.006);
  plain = mix(plain, ${rgb(0xcdbd68)}, speck * mix(0.25, 0.8, pale));
  vec3 black = mix(${rgb(0x0e0d0b)}, ${rgb(0x2b2822)}, 0.4 * broad + 0.3 * fine + 0.4 * pale);
  return mix(black, plain, dress);
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.shell)})) return vec4(shellColor(at, plate, tint.x, dress), 1.0);
  if (piece(rig, ${num(PIECE.lip)})) {
    Scute c = rimScute(at, plate.x, (1.0 - rig.z) * tint.x);
    vec3 color = underColor(at, min(c.gap, (1.0 - rig.z) * tint.x + 0.001), dress);
    return vec4(color * mix(0.42, 1.0, smoothstep(0.075, 0.045, (1.0 - rig.z) * tint.x)), 1.0);
  }
  if (piece(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.bridge)})) return vec4(underColor(at, min(abs(plate.x - 0.42) * 0.25, min(plate.y, 1.0 - plate.y) * 0.08), dress), 1.0);
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 g = gaze(at);
    // 黄緑の虹彩に、黒い瞳と、横へ走る褐色のにじみ
    vec3 iris = mix(${rgb(0xb7b44a)}, ${rgb(0x6d6a28)}, smoothstep(0.45, 1.0, g.z));
    iris = mix(iris, ${rgb(0x3f3414)}, ridge(g.y, 0.13) * 0.7);
    iris = mix(mix(iris, ${rgb(0x5d4c25)}, 1.0 - dress), ${rgb(0x17140d)}, smoothstep(0.88, 1.1, g.z));
    return vec4(mix(${rgb(0x050505)}, iris, smoothstep(0.36, 0.42, g.z)), 1.0);
  }
  if (piece(rig, ${num(PIECE.mouth)})) {
    // 奥ほど暗い。くちばしの縁の裏は、外と同じ色
    vec3 flesh = mix(${rgb(0xb98a78)}, ${rgb(0x5b2a26)}, smoothstep(0.25, 1.0, fract(min(rig.z, 1.999)))) * mix(0.85, 1.1, cloud(at.xz * 160.0));
    float brim = max(smoothstep(0.36, 0.46, abs(plate.x - 0.5)), 1.0 - smoothstep(0.1, 0.2, plate.y));
    return vec4(mix(flesh, mix(${rgb(0x3f3a30)}, ${rgb(0x8f8963)}, dress), brim), 1.0);
  }
  if (piece(rig, ${num(PIECE.claw)})) return vec4(mix(${rgb(0x2a241b)}, ${rgb(0x8d7f5c)}, plate.y), 1.0);
  // 頭と皮の色は、部位ごとに呼ばず、ここで1回だけ求める。何度も書くと GPU で急に重くなる
  bool lid = piece(rig, ${num(PIECE.lid)}), leg = piece(rig, ${num(PIECE.leg)});
  bool neck = piece(rig, ${num(PIECE.neck)}) || piece(rig, ${num(PIECE.collar)});
  bool head = piece(rig, ${num(PIECE.head)}) || piece(rig, ${num(PIECE.jaw)});
  float inner = smoothstep(0.9, 0.1, tint.z), palm = 1.0 - smoothstep(-0.6, 0.4, tint.y);
  float pale = 0.6;
  if (lid) pale = 0.25;
  else if (neck) pale = smoothstep(0.02, -0.05, at.y) * 0.6;
  else if (leg) pale = max(inner * 0.8, palm * 0.45);
  else if (piece(rig, ${num(PIECE.tail)})) pale = smoothstep(-0.05, -0.08, at.y) * 0.4;
  vec3 hide = hideColor(at, pale, dress), face = vec3(0);
  if (head || neck || lid) face = headColor(at, rig, plate, dress);
  if (head) return vec4(face, 1.0);
  if (lid) return vec4(mix(hide, face, 0.4) * mix(1.0, 0.6, smoothstep(0.75, 1.0, plate.y)), 1.0);
  if (neck) {
    vec3 color = mix(face, hide, smoothstep(0.15, 0.26, 0.5 - at.z) * 0.7);
    return vec4(color * (1.0 - 0.16 * smoothstep(0.2, 1.0, folds(at)) * calm(at, 0.006)), 1.0);
  }
  if (leg) {
    vec2 c = legCells(tint, plate);
    vec3 color = hide * mix(0.8, 1.16, c.y);
    color *= 1.0 - 0.4 * (1.0 - smoothstep(0.05, 0.2, c.x)) * calm(at, 0.008);
    // 前の縁に並ぶ、淡い大きな鱗
    color = mix(color, mix(${rgb(0x35322a)}, ${rgb(0x8d8866)}, dress), smoothstep(0.55, 0.95, abs(tint.x)) * step(tint.z, 2.4) * 0.35);
    return vec4(color * mix(0.78, 1.0, max(digit(tint), 1.0 - smoothstep(2.1, 2.5, tint.z))), 1.0);
  }
  // 甲羅の奥ほど陰になる
  float shade = piece(rig, ${num(PIECE.body)}) ? mix(0.45, 1.0, smoothstep(0.0, 0.5, plate.y)) : 1.0;
  return vec4(hide * shade, 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.08, 0.0);
  if (rig.x < ${num(PIECE.bridge + 0.5)}) return vec2(0.52, 0.0);
  if (piece(rig, ${num(PIECE.mouth)})) return vec2(0.3, 0.2);
  return vec2(0.58, 0.05);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.shell)})) {
    Scute c = scuteAt(at, plate, vTint.x);
    return -0.0016 * (1.0 - smoothstep(0.0, 0.0035, c.gap)) + 0.0005 * rings(at, c.gap) * calm(at, 0.0035) + 0.0008 * (cloud(at.zx * 60.0) - 0.5);
  }
  if (piece(rig, ${num(PIECE.belly)})) { vec2 c = plateAt(at); return -0.0012 * (1.0 - smoothstep(0.0, 0.003, c.x)) + 0.0004 * rings(at, c.x) * calm(at, 0.0035); }
  if (piece(rig, ${num(PIECE.lip)})) return -0.0012 * (1.0 - smoothstep(0.0, 0.003, rimScute(at, plate.x, (1.0 - rig.z) * vTint.x).gap));
  if (piece(rig, ${num(PIECE.leg)})) return 0.0016 * smoothstep(0.0, 0.3, legCells(vTint, plate).x) * calm(at, 0.008);
  if (piece(rig, ${num(PIECE.neck)}) || piece(rig, ${num(PIECE.collar)})) return 0.0007 * folds(at) * calm(at, 0.006);
  if (piece(rig, ${num(PIECE.eye)}) || piece(rig, ${num(PIECE.mouth)})) return 0.0;
  return 0.0007 * (cloud(spread(at) * 130.0) - 0.5) * calm(at, 0.005);
}`;

export const KUSAGAME: ShellPlan = {
  key: 'kusagame',
  build: (mold, level) => buildTurtle(mold, level, KUSAGAME_SHAPE),
  motion: turtleMotion(KUSAGAME_SHAPE, { habit: CONFIG.limbs.kinds.pondturtle, tuck: 0.262, strike: 0.075, drop: 0.018, gape: 0.62, flutter: 0, lift: [0.3, 0.1] }),
  surface: SURFACE,
  // 育った雄だけが、少しずつ黒くなる
  look: (size, quirk) => ({ dress: quirk < 0.45 ? 1 - smoothstep(size, 17, 21) : 1, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
