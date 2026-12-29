import { num } from '../fish/glsl';
import { JOINT, legPoints, type LegPoints } from '../gengoro/form';
import { PIECE } from './form';

export interface Gait {
  /** 走るときに、体が左右へくねる大きさ */
  readonly weave: number;
  /** 首を振る支点の、頭の先からの距離 */
  readonly neck: number;
}

/** 水底を6本脚で這う動き。カワゲラとカゲロウの幼虫で使う。feed は、水底で拾って食べる種の並び */
export const crawlMotion = (legs: readonly LegPoints[], { weave, neck }: Gait) => /* glsl */ `
${legPoints(legs)}
const vec3 UP = vec3(0.0, 1.0, 0.0), AHEAD = vec3(0.0, 0.0, 1.0), ACROSS = vec3(1.0, 0.0, 0.0);
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, side = rig.w;
  float walk = smoothstep(0.01, 0.06, move.y), run = smoothstep(0.3, 0.85, move.y);
  vec3 mirror = vec3(side, 1.0, 1.0);
  bool limb = part(rig, ${num(PIECE.leg)}) || part(rig, ${num(PIECE.claw)}) || part(rig, ${num(PIECE.hair)});
  // 体の曲がりは、部位の付け根の位置で決める
  float along = 0.5 - p.z, planted = 0.0;
  if (limb) {
    int leg = int(rig.y + 0.5);
    vec3 hip = HIP[leg] * mirror;
    // 足先に近いほど、体の揺れから切り離す
    planted = smoothstep(HIP[leg].x, TOE[leg].x, abs(p.x));
    along = 0.5 - hip.z;
    // 右の前と後ろ、左の中を一組にして、3本ずつ交互に運ぶ。前へ振る間だけ、足先が浮く
    float beat = phase * 2.0 + 3.14159 * (rig.y + step(0.0, side));
    float idle = 0.012 * sin(phase * 0.23 + rig.y * 2.0 + side);
    float swing = cos(beat) * mix(0.17, 0.3, run) * walk + idle;
    float lift = max(0.0, sin(beat)) * mix(0.16, 0.24, run) * walk;
    if (rig.z > ${num(JOINT.tibia + 0.5)}) hinge(p, n, ANKLE[leg] * mirror, UP, -side * 0.5 * swing);
    if (rig.z > ${num(JOINT.femur + 0.5)}) hinge(p, n, KNEE[leg] * mirror, UP, side * 0.35 * swing);
    if (rig.z > ${num(JOINT.coxa + 0.5)}) {
      hinge(p, n, hip, UP, side * swing);
      hinge(p, n, hip, AHEAD, side * lift);
    }
  } else if (part(rig, ${num(PIECE.tail)})) {
    float v = rig.z;
    p.x += (0.05 * sin(phase * 0.17 + side * 1.4) + 0.02 * sin(phase * 0.41 - v * 2.0 + side)) * v * v * (1.0 - run);
    p.y += 0.02 * (0.5 + 0.5 * sin(phase * 0.13 + side)) * v * v;
    // 走ると、尾は流れになびいてそろう
    hinge(p, n, base, UP, side * 0.24 * run);
    along = 0.5 - p.z;
  } else if (part(rig, ${num(PIECE.gill)})) {
    // えらは、前から後ろへ順に波打って水を送る
    float v = rig.z, beat = sin(phase * 0.9 - rig.y * 0.95);
    hinge(p, n, base, AHEAD, side * (0.2 * beat - 0.1) * v);
    hinge(p, n, base, UP, side * (0.14 * cos(phase * 0.9 - rig.y * 0.95) + 0.5 * run) * v);
    along = 0.5 - base.z;
  }
  if (part(rig, ${num(PIECE.palp)})) {
    hinge(p, n, base, ACROSS, (0.1 * sin(phase * 0.7 + side + rig.y) + feed.x * 0.4 * sin(phase * 2.6 + side * 1.5 + rig.y * 2.0)) * rig.z);
    hinge(p, n, base, UP, -side * 0.3 * feed.x * (0.5 + 0.5 * sin(phase * 2.6 + rig.y)) * rig.z);
  } else if (part(rig, ${num(PIECE.horn)})) {
    float v = rig.z;
    hinge(p, n, base, ACROSS, (0.1 * sin(phase * 0.27 + side * 1.9) + 0.04 * sin(phase * 0.8 - v * 2.0 + side)) * v);
    hinge(p, n, base, UP, side * (0.12 * sin(phase * 0.21 + side) + 0.6 * run) * v);
  }
  if (part(rig, ${num(PIECE.head)}) || part(rig, ${num(PIECE.eye)}) || part(rig, ${num(PIECE.horn)}) || part(rig, ${num(PIECE.palp)})) {
    // 藻をこそげるたびに、頭を小さく振り下ろす
    vec3 nape = vec3(0.0, 0.0, ${num(0.5 - neck)});
    hinge(p, n, nape, ACROSS, feed.x * (0.06 + 0.07 * sin(phase * 1.3)) + 0.012 * sin(phase * 0.31));
    hinge(p, n, nape, UP, 0.03 * sin(phase * 0.19) + 0.08 * feed.x * sin(phase * 0.6) + 0.12 * move.z);
    along = ${num(neck)};
  }
  // 止まっている間は、ときどき体を上下させて、えらに水を当てる
  float press = pow(0.5 + 0.5 * sin(phase * 0.11), 4.0) * (1.0 - walk);
  float free = 1.0 - planted;
  p.y += (0.012 * press * sin(phase * 0.8) + 0.004 * walk * sin(phase * 4.0)) * free;
  float t = min(along, 1.7);
  p.x += (${num(weave)} * run * sin(phase * 1.0 - t * 4.2) * (0.2 + t) - 0.16 * move.z * t * t) * free;
  // 引きちぎるたびに、脚を踏ん張ったまま体ごと後ろへ下がる
  p.z -= 0.03 * feed.y * feed.z * free;
}`;
