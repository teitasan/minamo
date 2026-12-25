import { MathUtils, Vector3 } from 'three';
import { num } from '../fish/glsl';
import { PART, REACH, type Shape, spot } from './form';

/** イモリとサンショウウオの動き。3種で、大きさと強さだけを変えて使い回す */

export interface Gait {
  /** 歩くとき、脚を前後へ振る角度（前脚, 後ろ脚）と、持ち上げる角度 */
  readonly stride: readonly [front: number, hind: number];
  readonly lift: number;
  /** 歩くときに胴がしなる幅と、泳ぐときに尾の先が振れる幅 */
  readonly sway: number;
  readonly sweep: number;
  /** 口を開く角度、頭を持ち上げる角度、のどが下がる深さ */
  readonly gape: number;
  readonly raise: number;
  readonly gulp: number;
  /** じっとしているときに、のどが動く幅 */
  readonly breath: number;
  /** 装いで変わる形。p を書き換える GLSL。t は鼻先からの距離 */
  readonly guise?: string;
}

const vec = ({ x, y, z }: Vector3) => `vec3(${[x, y, z].map(num).join()})`;
const pair = (items: readonly Vector3[]) => `vec3[2](${items.map(vec).join()})`;
const both = (items: readonly number[]) => `float[2](${items.map(num).join()})`;
/** from の向きを to へ重ねる、軸と角度 */
function turnTo(from: Vector3, to: Vector3): { readonly axis: Vector3; readonly angle: number } {
  const [a, b] = [from.clone().normalize(), to.clone().normalize()];
  return { axis: a.clone().cross(b).normalize(), angle: Math.acos(MathUtils.clamp(a.dot(b), -1, 1)) };
}

export function motionOf(shape: Shape, { stride, lift, sway, sweep, gape, raise, gulp, breath, guise = '' }: Gait): string {
  const { limbs, mouth: { corner, joint } } = shape;
  const [front, hind] = limbs.map(({ path }) => 0.5 - path[0].z) as [number, number];
  // 泳ぐときに、脚を体の横へ畳む。付け根で後ろへ倒し、ひじと手首は伸ばし、指の開きをすぼめる
  const folds = limbs.map(({ path: [hip, elbow, wrist, palm] }, k) => ({
    hip: turnTo(elbow.clone().sub(hip), k ? new Vector3(0.15, 0.02, -1) : new Vector3(0.3, -0.03, -1)),
    elbow: turnTo(wrist.clone().sub(elbow), elbow.clone().sub(hip)),
    wrist: turnTo(palm.clone().sub(wrist), wrist.clone().sub(elbow)),
    fan: new Vector3(wrist.z - palm.z, 0, palm.x - wrist.x).normalize(),
  }));
  return /* glsl */ `
const vec3 HIP[2] = ${pair(limbs.map(({ path }) => path[0]))};
const vec3 ELBOW[2] = ${pair(limbs.map(({ path }) => path[1]))};
const vec3 WRIST[2] = ${pair(limbs.map(({ path }) => path[2]))};
const vec3 PALM[2] = ${pair(limbs.map(({ path }) => path[3]))};
const vec3 FAN[2] = ${pair(folds.map((f) => f.fan))};
const vec3 HIP_FOLD[2] = ${pair(folds.map((f) => f.hip.axis))};
const vec3 ELBOW_FOLD[2] = ${pair(folds.map((f) => f.elbow.axis))};
const vec3 WRIST_FOLD[2] = ${pair(folds.map((f) => f.wrist.axis))};
const float HIP_TURN[2] = ${both(folds.map((f) => f.hip.angle * 0.92))};
const float ELBOW_TURN[2] = ${both(folds.map((f) => f.elbow.angle * 0.95))};
const float WRIST_TURN[2] = ${both(folds.map((f) => f.wrist.angle * 0.95))};
const float STRIDE[2] = ${both(stride)};
/** ひと歩きの中での位置（0〜1）。右の前脚と左の後ろ脚が、ほぼ同時に出る。後ろ脚がわずかに早い */
float stepAt(float phase, int leg, float side) { return fract(phase / 22.0 + 0.75 + (leg == 1 ? 0.57 : 0.0) + (side < 0.0 ? 0.5 : 0.0)); }
/** 背骨の横ずれ */
float spineAt(float z, vec3 move, float walk, float swim) {
  float t = 0.5 - z;
  const float SPAN = ${num(hind - front)}, MID = ${num((hind + front) / 2)};
  float beat = move.x * ${num((Math.PI * 2) / 22)}, back = max(0.0, t - ${num(hind)});
  // 歩くとき、胴は出した前脚の側へふくらみ、頭と尾は反対へ振れる
  float stroll = back > 0.0 ? -sin(beat - back * 4.0) * sin(min(back * 3.1416 / SPAN, 1.5708)) * (1.0 + 2.2 * back) : sin(beat) * cos(3.1416 * max(-1.0, (t - MID) / SPAN));
  // 泳ぐとき、波は頭から尾へ、大きくなりながら進む
  float wave = sin(move.x - t * 6.6) * (0.007 + ${num(sweep)} * t * t) * mix(0.6, 1.0, move.y);
  float d = z - 0.08;
  return walk * ${num(sway)} * stroll + swim * wave + move.z * d * d * (d > 0.0 ? 0.8 : 0.72);
}
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  const vec3 X = vec3(1, 0, 0), Y = vec3(0, 1, 0), Z = vec3(0, 0, 1);
  float side = rig.w < 0.0 ? -1.0 : 1.0, t = 0.5 - p.z, place = p.z;
  float swim = smoothstep(0.3, 0.56, move.y), walk = smoothstep(0.02, 0.12, move.y) * (1.0 - swim);
  bool skin = rig.x < 0.5;
  if (skin && rig.y > 0.5) {
    int leg = rig.y > 1.5 ? 1 : 0;
    vec3 mirror = vec3(side, 1, 1), turned = vec3(1, side, side);
    float hip = smoothstep(0.0, ${num(REACH.root)}, rig.z), elbow = smoothstep(${num(REACH.elbow - 0.32)}, ${num(REACH.elbow + 0.32)}, rig.z), wrist = smoothstep(${num(REACH.wrist - 0.28)}, ${num(REACH.wrist + 0.28)}, rig.z);
    // 足は、地面に着いている間はまっすぐ後ろへ送られ、浮いている間に前へ戻る
    float part = stepAt(move.x, leg, side), up = max(0.0, part - 0.66) / 0.34;
    float ahead = part < 0.66 ? 1.0 - 2.0 * part / 0.66 : -1.0 + 2.0 * smoothstep(0.0, 1.0, up);
    float raised = sin(up * 3.1416) * walk;
    float swing = -side * STRIDE[leg] * ahead * walk;
    p -= FAN[leg] * mirror * dot(p - PALM[leg] * mirror, FAN[leg] * mirror) * 0.5 * swim * smoothstep(${num(REACH.palm - 0.5)}, ${num(REACH.palm + 0.1)}, rig.z);
    hinge(p, n, WRIST[leg] * mirror, WRIST_FOLD[leg] * turned, WRIST_TURN[leg] * swim * wrist);
    hinge(p, n, WRIST[leg] * mirror, Y, -swing * 0.75 * wrist);
    hinge(p, n, ELBOW[leg] * mirror, ELBOW_FOLD[leg] * turned, (ELBOW_TURN[leg] * swim + 0.22 * raised) * elbow);
    hinge(p, n, HIP[leg] * mirror, HIP_FOLD[leg] * turned, HIP_TURN[leg] * swim * hip);
    hinge(p, n, HIP[leg] * mirror, Z, side * ${num(lift)} * raised * hip);
    hinge(p, n, HIP[leg] * mirror, Y, (swing + 0.05 * side * swim * sin(move.x - 2.0)) * hip);
    // 脚は、付け根の節といっしょに、背骨に付いていく
    place = mix(place, HIP[leg].z, hip);
  }
  ${guise}
  if (t < ${num(joint[0] + corner)}) {
    float neck = 1.0 - smoothstep(${num(corner * 0.9)}, ${num(joint[0] + corner * 0.75)}, t);
    if (skin && rig.y > 0.5) neck *= 1.0 - smoothstep(0.0, 0.6, rig.z);
    // 飲み込むときに、目が引っ込む。目の base は、見ている向き
    bool eye = abs(rig.x - ${num(PART.eye)}) < 0.5;
    if (eye) p -= base * ${num(shape.eye.radius * 0.55)} * feed.z;
    float jaw = eye ? 0.0 : base.y, throat = eye ? 0.0 : base.z;
    // のど。じっとしていても、かすかに上下する
    float full = feed.y * ${num(gulp)} + ${num(breath)} * sin(move.x * 0.85) * (1.0 - 0.6 * swim) - feed.z * ${num(gulp * 0.16)};
    p += throat * full * vec3(sign(p.x) * smoothstep(0.0, ${num(corner * 0.3)}, abs(p.x)) * 0.42, -1.0, 0.0);
    hinge(p, n, ${vec(spot(...joint))}, X, ${num(gape)} * feed.x * jaw);
    hinge(p, n, ${vec(spot(joint[0] + corner * 0.35, joint[1]))}, X, -(${num(raise)} * feed.x + 0.05 * feed.z) * neck);
  }
  // 背骨に沿って置き直す
  const float e = 0.01;
  float lean = (spineAt(place + e, move, walk, swim) - spineAt(place - e, move, walk, swim)) / (2.0 * e);
  vec3 along = normalize(vec3(lean, 0, 1)), across = vec3(along.z, 0, -along.x);
  p = vec3(spineAt(place, move, walk, swim), p.y, place) + across * p.x + along * (p.z - place);
  n = across * n.x + along * n.z + vec3(0, n.y, 0);
}`;
}
