import type { Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { buildCrab, knuckleOf, legPoints, LIMB, palmFrame, SAWAGANI_SHAPE, type CrabShape } from './form';

/** サワガニの色と、3種のカニに共通の動き。装いは朱色の型で、装わなければ青白い型、その間が褐色の型 */

const vec = ({ x, y, z }: Vector3) => `vec3(${[x, y, z].map(num).join()})`;
const list = (items: readonly Vector3[]) => `vec3[${items.length}](${items.map(vec).join()})`;
const is = (part: number) => `(abs(rig.x - ${num(part)}) < 0.5)`;

/** はさみ脚の角度。肩の左右と上下、ひじ、手首の左右と上下 */
type Reach = readonly [turn: number, dip: number, elbow: number, wrist: number, nod: number];
export interface Crab {
  readonly key: string;
  readonly shape: CrabShape;
  /** 全力で走るときの歩幅。ゲームでの速さから、足先が滑らない値に決める */
  readonly stride: number;
  /** 水底の餌をつまむ、口へ運ぶ、死骸を支える、走るときにたたむ */
  readonly reach: Readonly<Record<'pick' | 'mouth' | 'hold' | 'fold', Reach>>;
  /** 雄らしさ（0〜1）と、はさみの大きさを返す GLSL の式。side は左右 */
  readonly male: string;
  readonly claw: string;
  /**
   * 種ごとの色を書いた GLSL。
   * vec3 backColor(vec3 at, float dress)、vec3 bellyColor(vec3 at, vec4 rig, vec2 plate, float dress)、vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress)、
   * vec3 clawColor(vec3 at, vec4 rig, vec2 plate, float dress)、vec3 eyeColor(vec3 d)、float furrows(vec3 at, float wide)、float grain(vec3 at)
   */
  readonly colors: string;
  readonly look: ShellPlan['look'];
}

const motionOf = ({ shape, stride, reach, male, claw }: Crab) => {
  const legs = [0, 1, 2, 3].map((order) => legPoints(shape, order));
  const [shoulder, elbow, wrist] = shape.arm.points;
  const frame = palmFrame(shape);
  const five = (name: string, [a, b, c, d, e]: Reach) => `const vec4 ${name} = vec4(${[a, b, c, d].map(num).join()}); const float ${name}_NOD = ${num(e)};`;
  return /* glsl */ `
const vec3 HIP[4] = ${list(legs.map((p) => p[0]!))};
const vec3 KNEE[4] = ${list(legs.map((p) => p[1]!))};
const vec3 TOE[4] = ${list(legs.map((p) => p[4]!))};
const vec3 SHOULDER = ${vec(shoulder)}, ELBOW = ${vec(elbow)}, WRIST = ${vec(wrist)}, KNUCKLE = ${vec(knuckleOf(shape))}, PALM = ${vec(frame.side)};
${five('PICK', reach.pick)}
${five('MOUTH', reach.mouth)}
${five('HOLD', reach.hold)}
${five('FOLD', reach.fold)}
/** 足先を goal に置くように、ひざと付け根を曲げる。lower は、ひざより先が 1 */
void plant(inout vec3 p, inout vec3 n, int leg, vec3 goal, float lower) {
  vec3 hip = HIP[leg], thigh = KNEE[leg] - hip, shin = TOE[leg] - KNEE[leg];
  float a = length(thigh), b = length(shin);
  float reach = clamp(length(goal - hip), abs(a - b) * 1.05, (a + b) * 0.995);
  float bend = acos(clamp((reach * reach - a * a - b * b) / (2.0 * a * b), -1.0, 1.0)) - acos(dot(thigh, shin) / (a * b));
  vec3 axis = normalize(cross(thigh, shin)), still = vec3(0.0);
  hinge(p, n, KNEE[leg], axis, bend * lower);
  vec3 tip = TOE[leg];
  hinge(tip, still, KNEE[leg], axis, bend);
  vec3 from = normalize(tip - hip), to = normalize(goal - hip), turn = cross(from, to);
  float size = length(turn);
  if (size > 1e-5) hinge(p, n, hip, turn / size, asin(min(1.0, size)));
}
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  const vec3 Y = vec3(0, 1, 0);
  float side = rig.w < 0.0 ? -1.0 : 1.0;
  float walk = abs(move.z) * smoothstep(0.01, 0.05, move.y), run = smoothstep(0.35, 0.9, move.y);
  float idle = sin(move.x * 0.31 + side * 1.3);
  // 速く走るほど、体を沈める。ちぎるときは、脚を踏ん張ったまま体ごと後ろへ引く
  vec3 sway = vec3(0.0, 0.0015 * sin(move.x * 0.4) + 0.003 * walk * sin(move.x * 4.0) - 0.02 * run, -0.028 * feed.y * feed.z);
  // 右側の形で動きを決め、最後に左右を戻す
  p.x *= side;
  n.x *= side;
  if (${is(LIMB.leg)} || ${is(LIMB.fringe)}) {
    int leg = int(rig.y + 0.5);
    // 4対を前から順に、左右は半回りずらして運ぶ。初めの6割は足先が地面に着き、進む向きと逆へ動く
    float turn = fract(move.x * 0.31831 - rig.y * 0.25 + (side < 0.0 ? 0.5 : 0.0));
    float swing = clamp((turn - 0.6) / 0.4, 0.0, 1.0);
    float place = turn < 0.6 ? 0.5 - turn / 0.6 : smoothstep(0.0, 1.0, swing) - 0.5;
    float step_ = min(0.27, ${num(stride)} * 6.0 * move.y / (1.0 + 5.0 * move.y)) * walk;
    vec3 goal = TOE[leg] - sway + vec3((place * sign(move.z) * side - 0.22) * step_, sin(swing * 3.14159) * mix(0.035, 0.055, run) * walk, 0.0);
    plant(p, n, leg, goal, smoothstep(0.235, 0.265, rig.z));
  } else if (${is(LIMB.arm)} || rig.x > ${num(LIMB.tuft - 0.5)}) {
    float size = ${claw};
    float joint = rig.y;
    if (joint > 0.5) {
      p = WRIST + (p - WRIST) * (joint > 1.5 ? size : mix(1.0, size, 0.6));
    }
    // 左右交互に、水底からつまんで口へ運ぶ。死骸は右のはさみで支える
    float hold = feed.y * (side > 0.0 ? 1.0 : 0.0), gather = feed.x * (1.0 - hold);
    float beat = move.x * 1.1 + (side > 0.0 ? 0.0 : 3.14159), carry = smoothstep(-0.55, 0.55, sin(beat));
    // つまむ瞬間だけ指を開く
    float open = 0.05 + 0.04 * idle + gather * 0.42 * smoothstep(0.35, 0.95, cos(beat + 0.9)) - 0.1 * hold;
    vec4 bend = mix(PICK, MOUTH, carry) * gather + HOLD * hold + FOLD * run * (1.0 - feed.x);
    float nod = mix(PICK_NOD, MOUTH_NOD, carry) * gather + HOLD_NOD * hold + FOLD_NOD * run * (1.0 - feed.x);
    bend.xy += vec2(0.02 * idle + 0.03 * walk * sin(move.x * 2.0 + side), 0.015 * sin(move.x * 0.23 + side));
    if (joint > 2.5) hinge(p, n, WRIST + (KNUCKLE - WRIST) * size, PALM, -open * (1.0 - 0.6 * run));
    if (joint > 1.5) {
      hinge(p, n, WRIST, PALM, nod + 0.12 * hold * feed.z);
      hinge(p, n, WRIST, Y, bend.w);
    }
    if (joint > 0.5) hinge(p, n, ELBOW, Y, bend.z);
    vec3 out_ = normalize(vec3(ELBOW.x - SHOULDER.x, 0.0, ELBOW.z - SHOULDER.z));
    hinge(p, n, SHOULDER, vec3(-out_.z, 0.0, out_.x), bend.y);
    hinge(p, n, SHOULDER, Y, bend.x);
  } else if (${is(LIMB.apron)}) {
    p.x *= mix(rig.y, 1.0, ${male});
  } else if (${is(LIMB.eye)} || ${is(LIMB.stalk)}) {
    hinge(p, n, base, vec3(1, 0, 0), 0.07 * sin(move.x * 0.27 + side * 2.0) + 0.05 * sin(move.x * 0.11));
    hinge(p, n, base, Y, 0.08 * sin(move.x * 0.19 + side));
  } else if (${is(LIMB.horn)}) {
    // 小触角は、細かく上下に振る
    float flick = rig.y > 0.5 ? 0.35 * sin(move.x * 1.9 + side) : 0.16 * sin(move.x * 0.43 + side * 1.7);
    hinge(p, n, base, vec3(1, 0, 0), flick * rig.z);
    hinge(p, n, base, Y, 0.14 * sin(move.x * 0.29 + side) * rig.z);
  } else if (${is(LIMB.door)}) {
    // 口の扉は、外の縁を軸に観音開きに動く
    float chew = 0.05 + 0.04 * sin(move.x * 0.5) + feed.x * (0.24 + 0.24 * sin(move.x * 2.3 + side * 0.6));
    if (rig.y < 1.5) hinge(p, n, base, Y, chew);
  }
  p += sway;
  p.x *= side;
  n.x *= side;
}`;
};

const HELPERS = /* glsl */ `
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
/** 細かい色の粒。遠くで細かくなりすぎたら平均の濃さにする */
float specks(vec2 p, float size) {
  vec2 cell = floor(p);
  vec2 centre = cell + 0.5 + (vec2(hash(cell), hash(cell + 7.7)) - 0.5) * 0.55;
  float grow = size * (0.45 + 0.75 * hash(cell + 3.1));
  float blur = max(0.06, max(fwidth(p.x), fwidth(p.y)));
  float dot_ = 1.0 - smoothstep(grow - blur, grow + blur, length(p - centre));
  return mix(dot_, 1.6 * size * size, smoothstep(0.35, 0.9, blur));
}
/** むらを描く平面。縁へ向かって下りるほど広げ、急な面でも筋に伸びないようにする */
vec2 spread(vec3 at) { return at.xz * (1.0 + 5.0 * (0.09 - at.y)); }
/** 面を正面から見るほど 1。真横から見た薄い板は、縁が白く光るので消す */
float facing() { return smoothstep(0.08, 0.35, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition)))); }
/** 縁に並ぶ毛。x は並ぶ向き、y は根元が 0 で先が 1 */
float hairs(vec2 p, float fine_) {
  float k = p.x + p.y * 0.8, long_ = 0.45 + 0.55 * hash(vec2(floor(k), 3.0));
  float strand = 1.0 - smoothstep(0.25, 0.5, abs(fract(k) - 0.5) / max(0.05, 1.0 - 0.8 * p.y / long_));
  return mix(0.45 * (1.0 - p.y), strand * step(p.y, long_), fine_);
}
/** 背の溝。胃の後ろの弧（中央の高さ z0、反り、半幅）と、その両脇を前へ上る短い溝 */
float hollow(vec3 at, vec3 arc, float wide) {
  float x = abs(at.x), z = at.z - arc.x;
  float bow = ridge(z - arc.y * x * x, 0.0026 * wide) * (1.0 - past(arc.z, 0.006, x));
  float lean = x - arc.z - 0.012 * sin(z * 60.0);
  return max(bow, 0.6 * ridge(lean, 0.003 * wide) * past(arc.y * arc.z * arc.z, 0.006, z) * (1.0 - past(0.05, 0.012, z)));
}
`;

const surfaceOf = ({ shape, colors }: Crab) => {
  const seams = [...shape.legs.map(([[, , z]]) => z), shape.arm.points[0].z];
  const reach = shape.legs[1]![0][0];
  return /* glsl */ `
${HELPERS}
${colors}
/** 胸の板の合わせ目。脚の付け根のあいだから、腹の板へ向かう */
float sternum(vec3 at, float wide) {
  float x = abs(at.x), seam = 0.0;
  ${[0, 1, 2].map((i) => `seam = max(seam, ridge(at.z - ${num((seams[i]! + seams[i + 1]!) / 2)} + 0.012 * sin(x * 38.0) - 0.05 * (x - 0.07), 0.0014 * wide));`).join('\n  ')}
  // いちばん前の大きな板と、はさみ脚の付け根の境
  seam = max(seam, ridge(at.z - ${num((seams[0]! + seams[4]!) / 2)} - 0.35 * (x - 0.05), 0.0014 * wide) * past(0.045, 0.006, x));
  seam = max(seam, ridge(length(vec2(at.x, at.z - ${num(shape.apron.tip - 0.03)})) - ${num(reach * 0.93)}, 0.0016 * wide) * past(-0.02, 0.02, at.z));
  // 腹の板より前では、真ん中まで届かない
  float ahead = past(${num(shape.apron.tip)}, 0.01, at.z) * (1.0 - past(${num(shape.apron.tip + 0.045)}, 0.004, at.z));
  return seam * (1.0 - past(${num(reach * 0.92)}, 0.006, x)) * (1.0 - ahead * (1.0 - past(0.034, 0.012, x)));
}
/** 腹の板の節。後ろほど短い */
float nodes(float v) { float k = pow(v, 0.82) * 7.4; return max(ridge(fract(k) - 0.5, 0.075) * step(0.8, k) * step(k, 6.9), 0.0); }
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  vec3 q = vec3(at.x * (rig.w < 0.0 ? -1.0 : 1.0), at.yz);
  if (part(rig, ${num(LIMB.eye)})) return vec4(eyeColor(normalize((q - ${vec(shape.eye.at)}) / vec3(0.92, 1.12, 1.0))), 1.0);
  if (part(rig, ${num(LIMB.shield)})) {
    vec3 color = backColor(at, dress);
    color *= 1.0 - 0.42 * furrows(at, 1.0) - 0.16 * furrows(at, 3.5);
    return vec4(color * (gl_FrontFacing ? 1.0 : 0.3), 1.0);
  }
  if (part(rig, ${num(LIMB.leg)})) {
    vec3 color = legColor(at, rig, plate, dress);
    // 節の境は、淡い膜を暗い筋が挟む
    float place = rig.z * 4.0, near_ = floor(place + 0.5);
    float gap = near_ > 0.5 && near_ < 3.5 ? place - near_ : 1.0;
    color *= 1.0 - 0.5 * (ridge(gap - 0.075, 0.03) + ridge(gap + 0.055, 0.028));
    // 付け根と下の面は、腹の色へ淡くなる
    float below = smoothstep(0.1, -0.9, cos(plate.x * 6.28318));
    color = mix(color, bellyColor(vec3(at.x, -0.06, at.z), rig, plate, dress) * 1.3, max(0.4 * below * (1.0 - smoothstep(0.3, 0.7, rig.z)), 0.8 * (1.0 - smoothstep(0.0, 0.07, rig.z))));
    return vec4(color, 1.0);
  }
  if (part(rig, ${num(LIMB.fringe)})) {
    return vec4(legColor(at, rig, vec2(0.25, plate.y), dress) * 0.55, hairs(vec2(rig.z * 300.0, plate.x), calm(at, 0.006)) * facing());
  }
  if (part(rig, ${num(LIMB.wisp)})) return vec4(clawColor(at, rig, plate, dress), hairs(vec2(plate.x * 13.0 + rig.z * 40.0, plate.y), calm(at, 0.01)) * facing());
  if (part(rig, ${num(LIMB.arm)}) || part(rig, ${num(LIMB.tuft)})) return vec4(clawColor(at, rig, plate, dress), 1.0);
  if (part(rig, ${num(LIMB.stalk)})) return vec4(mix(bellyColor(at, rig, plate, dress), backColor(at, dress), 0.6) * mix(0.5, 0.95, rig.z), 1.0);
  if (part(rig, ${num(LIMB.horn)})) return vec4(mix(backColor(at, dress), bellyColor(at, rig, plate, dress), rig.z), 1.0);
  // 下からは水面を背にして見られるので、陰に沈まないよう明るめにする。立った面と、日の当たる後ろの角では抑える
  float bright = mix(1.55, 0.85, max(past(-0.055, 0.025, at.y), 1.0 - past(${num(shape.shield.back(0) + 0.07)}, 0.03, at.z)));
  vec3 color = bellyColor(at, rig, plate, dress) * bright;
  if (part(rig, ${num(LIMB.under)})) {
    float down = 1.0 - past(-0.068, 0.006, at.y);
    float wall = 1.0 - down;
    color *= 1.0 - (0.55 * sternum(at, 1.0) + 0.2 * sternum(at, 4.0)) * down;
    // 甲羅の縁の陰と、目のくぼみの奥、脚の付け根の陰
    float front = past(${num(shape.shield.front(0) * 0.6)}, 0.03, at.z);
    // 縁のすぐ下は甲羅の色の折り返しで、目のくぼみの奥は暗い
    color = mix(color, backColor(at, dress) * 0.8, (1.0 - smoothstep(0.1, 0.2, plate.y)) * (1.0 - front));
    color *= mix(1.0, mix(0.3, 1.0, smoothstep(0.04, 0.13, plate.y)), front);
    // 腹の板の両脇も、後ろから見える所は甲羅の色になる
    color = mix(color, backColor(vec3(at.xy, -0.11), dress) * 0.8, smoothstep(-0.066, -0.035, at.y) * (1.0 - past(-0.12, 0.012, at.z)));
    // 目の下から口の扉の上へ通る、淡い縁
    color = mix(color, bellyColor(vec3(0.0, -0.08, 0.0), rig, plate, dress), ridge(plate.y - 0.14, 0.018) * front * 0.7);
    color *= 1.0 - 0.5 * ridge(plate.y - 0.2, 0.025) * front;
    color *= 1.0 - 0.45 * wall * (1.0 - front) * smoothstep(0.0, -0.05, at.y);
    return vec4(color, 1.0);
  }
  if (part(rig, ${num(LIMB.apron)})) {
    float across = abs(plate.x * 2.0 - 1.0);
    // 後ろへ回り込んだ節は、甲羅と同じ色になる
    color = mix(color, backColor(vec3(at.xy, -0.11), dress) * 1.35, smoothstep(-0.066, -0.035, at.y));
    color *= 1.0 - 0.5 * nodes(rig.z) - 0.35 * smoothstep(0.86, 1.0, across);
    return vec4(color * mix(0.7, 1.0, smoothstep(0.0, 0.3, rig.z)) * (gl_FrontFacing ? 1.0 : 0.35), 1.0);
  }
  if (part(rig, ${num(LIMB.door)})) {
    vec2 edge = abs(plate * 2.0 - 1.0);
    color = mix(color, color * color * vec3(0.4, 0.3, 0.22), max(smoothstep(0.76, 1.0, edge.x), smoothstep(0.84, 1.0, edge.y)) * step(rig.y, 1.5));
    // 内側の縁に沿う、浅い溝
    color *= 1.0 - 0.3 * ridge(plate.x - 0.32, 0.05) * step(rig.y, 1.5);
    return vec4(color * (gl_FrontFacing ? 1.0 : 0.6), 1.0);
  }
  // 付け根の節。くびれに筋が入る
  color *= 1.0 - 0.45 * ridge(rig.z - 0.52, 0.05) - 0.4 * (1.0 - smoothstep(0.0, 0.14, rig.z));
  return vec4(color, 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(LIMB.eye)})) return vec2(0.1, 0.0);
  if (rig.x > ${num(LIMB.hip + 0.5)}) return vec2(0.85, 0.2);
  // 腹の側は、つやを抑える
  return vec2(part(rig, ${num(LIMB.shield)}) || part(rig, ${num(LIMB.leg)}) || part(rig, ${num(LIMB.arm)}) ? ${num(shape.tuft > 0 ? 0.5 : 0.36)} : 0.62, 0.08);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(LIMB.shield)})) return grain(at) - 0.0022 * furrows(at, 2.2);
  if (part(rig, ${num(LIMB.under)})) return -0.0016 * sternum(at, 1.8) * (1.0 - past(-0.068, 0.006, at.y));
  if (part(rig, ${num(LIMB.apron)})) return -0.0014 * nodes(rig.z);
  if (part(rig, ${num(LIMB.arm)}) || part(rig, ${num(LIMB.leg)})) return 0.6 * grain(at);
  if (part(rig, ${num(LIMB.tuft)})) return 0.0045 * noise(vec2(plate.x * 70.0, rig.z * 9.0)) * calm(at, 0.006);
  return 0.0;
}`;
};

/** 3種のカニに共通の作り。色と寸法だけを、種ごとに渡す */
export function crabPlan(crab: Crab): ShellPlan {
  return { key: crab.key, build: (mold, level) => buildCrab(crab.shape, mold, level), motion: motionOf(crab), surface: surfaceOf(crab), look: crab.look };
}

const COLORS = /* glsl */ `
/** 青白い型、褐色の型、朱色の型を、装いの順に混ぜる */
vec3 type(vec3 pale, vec3 brown, vec3 red, float dress) { return dress < 0.5 ? mix(pale, brown, dress * 2.0) : mix(brown, red, dress * 2.0 - 1.0); }
float furrows(vec3 at, float wide) { return hollow(at, vec3(-0.032, 9.0, 0.036), wide); }
float grain(vec3 at) { return 0.0004 * (cloud(spread(at) * 120.0) - 0.5) * calm(at, 0.008); }
vec3 backColor(vec3 at, float dress) {
  float broad = cloud(spread(at) * 16.0), fine_ = cloud(spread(at) * 90.0);
  vec3 dark = type(${rgb(0x4f5f6c)}, ${rgb(0x46301f)}, ${rgb(0x541a0c)}, dress), rim = type(${rgb(0xa9b4b6)}, ${rgb(0x9a6838)}, ${rgb(0xe0562a)}, dress);
  // 前と横は細い縁だけ、後ろは広く、脚の色へ明るむ
  float edge = smoothstep(0.92, 1.03, length(vec2(at.x / 0.2, (at.z + 0.002) / 0.171)));
  vec3 color = mix(dark, rim, max(edge, smoothstep(-0.035, -0.135, at.z + (broad - 0.5) * 0.13 - 0.12 * max(0.0, abs(at.x) - 0.1))));
  color *= mix(0.8, 1.2, 0.5 * broad + 0.5 * fine_);
  return mix(color, rim, specks(spread(at) * 110.0, 0.14) * 0.3);
}
vec3 bellyColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float fine_ = cloud(spread(at) * 60.0);
  vec3 pale = type(${rgb(0xe8e4d4)}, ${rgb(0xd6c39f)}, ${rgb(0xffd3b4)}, dress), warm = type(${rgb(0xb9bcb4)}, ${rgb(0x8d6a48)}, ${rgb(0xdf7a45)}, dress);
  return mix(pale, warm, smoothstep(-0.062, 0.02, at.y) * 0.85) * mix(0.88, 1.08, fine_);
}
vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float fine_ = cloud(vec2(rig.z * 34.0, plate.x * 5.0) + rig.y * 3.0);
  vec3 color = mix(type(${rgb(0xc9c9bb)}, ${rgb(0x7a4c2a)}, ${rgb(0xc8401c)}, dress), type(${rgb(0xeae6d6)}, ${rgb(0xa8713f)}, ${rgb(0xf0733a)}, dress), fine_);
  return mix(color, ${rgb(0xe9c58c)}, smoothstep(0.86, 0.99, rig.z) * 0.8);
}
vec3 clawColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float fine_ = cloud(spread(at) * 70.0);
  vec3 color = mix(type(${rgb(0xcfcdbf)}, ${rgb(0x8a5430)}, ${rgb(0xd24a20)}, dress), type(${rgb(0xf1ecdc)}, ${rgb(0xb67c48)}, ${rgb(0xf58344)}, dress), fine_);
  // 指は白っぽい
  float tip = rig.y > 1.5 ? smoothstep(0.44, 0.68, rig.y > 2.5 ? 0.43 + 0.55 * rig.z : rig.z) : 0.0;
  return mix(color, ${rgb(0xf6ead2)}, tip * 0.9);
}
vec3 eyeColor(vec3 d) { return mix(${rgb(0x0c0a0a)}, ${rgb(0x5a4a42)}, smoothstep(0.1, -0.75, d.y + d.z * 0.6)); }
`;

/** 形の違いは look で渡せないので、個体ごとの明るさから、雌雄と、雄の大きいはさみの側を決める */
const MALE = 'step(abs(look.y - 1.0), 0.06)', LEFT_BIG = 'look.y < 1.0 ? -1.0 : 1.0';
export const SAWAGANI: ShellPlan = crabPlan({
  key: 'sawagani',
  shape: SAWAGANI_SHAPE,
  stride: 0.47,
  reach: {
    pick: [0.186, 0.302, 0.117, -0.112, 0.127], mouth: [0.062, -0.067, 0.104, -0.558, -0.278],
    hold: [0.057, 0.097, 0.019, -0.036, -0.042], fold: [0.216, -0.084, 0.001, -0.455, -0.187],
  },
  male: MALE,
  claw: `mix(0.68, side * (${LEFT_BIG}) > 0.0 ? 1.0 : 0.72, ${MALE})`,
  colors: COLORS,
  // 約7割が朱色、残りは褐色と青白
  look: (_, quirk) => ({ dress: quirk < 0.7 ? 1 : quirk < 0.88 ? 0.5 : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
});
