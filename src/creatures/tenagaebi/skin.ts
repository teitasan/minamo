import { MathUtils, type Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { armAt, buildShrimp, EYE, LIMB, PIVOTS } from './form';

/** テナガエビの色と動き。ふだんは透けた灰褐色で、大きな雄だけが、黒っぽく長いはさみ脚を装う */

const point = ({ x, y, z }: Vector3) => `vec3(${[x, y, z].map(num).join()})`;
const is = (part: number) => `(abs(rig.x - ${num(part)}) < 0.5)`;

const MOTION = /* glsl */ `
const vec3 PIVOTS[7] = vec3[7](${PIVOTS.map(point).join()});
/** 跳ねるときに、節ごとに折れ曲がる角度 */
const float CURL[7] = float[7](0.12, 0.26, 0.46, 0.52, 0.5, 0.42, 0.3);
/** 腹の節を、尾の側から順に曲げる。node は何番目の節か */
void flex(inout vec3 p, inout vec3 n, float node, float curl, vec3 move) {
  for (int k = 6; k >= 0; k--) {
    float share = smoothstep(float(k) + 0.25, float(k) + 0.75, node);
    if (share <= 0.0) continue;
    hinge(p, n, PIVOTS[k], vec3(0, 1, 0), -move.z * 0.085 * share);
    hinge(p, n, PIVOTS[k], vec3(1, 0, 0), -(CURL[k] * curl + 0.008 * sin(move.x * 0.4 - float(k))) * share);
  }
}
vec3 armPoint(vec3 rest, vec3 base, float side, float reach) { return base + (vec3(rest.x * side, rest.yz) - base) * reach; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float side = sign(rig.w);
  float walk = smoothstep(0.015, 0.06, move.y) * (1.0 - smoothstep(0.22, 0.5, move.y));
  float burst = smoothstep(0.2, 0.7, move.y);
  // 尾を打つたびに、腹が開いて閉じる
  float curl = burst * (0.68 + 0.32 * sin(move.x));
  const vec3 Y = vec3(0, 1, 0), X = vec3(1, 0, 0), Z = vec3(0, 0, 1);
  if (${is(LIMB.tail)} || ${is(LIMB.flesh)}) flex(p, n, rig.y, curl, move);
  else if (${is(LIMB.fan)}) {
    hinge(p, n, base, Y, -rig.w * (0.16 * burst + 0.02 * sin(move.x * 0.3)));
    flex(p, n, 7.0, curl, move);
  } else if (${is(LIMB.paddle)}) {
    // 泳ぐ脚は、後ろから前へ順に波打つ
    float beat = sin(move.x * 1.5 + rig.y * 0.9) * (0.1 + 0.3 * walk);
    hinge(p, n, base, X, beat - 0.5 * burst);
    flex(p, n, rig.y, curl, move);
  } else if (${is(LIMB.leg)}) {
    // 左右の脚を、前後で少しずつずらして運ぶ。前へ振る間だけ、足先が浮く
    float beat = move.x * 3.0 + rig.y * 2.1 + step(0.0, side) * 3.1416;
    float swing = side * cos(beat) * 0.2 * walk + 0.02 * sin(move.x * 0.31 + rig.y * 2.0 + side);
    float lift = max(0.0, sin(beat)) * 0.2 * walk;
    hinge(p, n, base, Z, side * (lift + 0.25 * burst * rig.z));
    hinge(p, n, base, Y, swing - side * burst * (0.5 + 0.35 * rig.y));
  } else if (${is(LIMB.palp)}) {
    // 口元の小さな脚は、止まっていても餌を探して動く
    float pick = sin(move.x * 0.9 + rig.y * 1.7 + side * 1.2);
    // 食べるときは、小さなはさみが左右交互に下へ伸び、つまんで口へ運ぶ。顎脚は細かく送り込む
    float gather = rig.y < 0.5 ? 0.42 * pick - 0.08 : 0.16 * sin(move.x * 2.4 + side * 1.6);
    hinge(p, n, base, X, mix(0.09 * pick, gather, feed.x) * rig.z - 0.3 * burst);
    hinge(p, n, base, Y, side * (0.07 * sin(move.x * 0.53 + side) - feed.x * (rig.y < 0.5 ? 0.2 - 0.2 * pick : 0.05)) * rig.z);
  } else if (${is(LIMB.arm)}) {
    // 雌や若いエビのはさみ脚は、短くて細い
    float reach = mix(0.7, 1.0, look.x);
    p = base + (p - base) * reach;
    float idle = sin(move.x * 0.23 + side * 1.3);
    if (rig.y > 4.5) hinge(p, n, armPoint(${point(armAt(3))}, base, side, reach), Y, -side * (0.1 + 0.08 * sin(move.x * 0.17 + side * 2.0)) * (1.0 - 0.7 * burst));
    // 跳ねるときは、手首、ひじ、肩を伸ばして前へそろえる
    float wrist = smoothstep(1.93, 2.07, rig.y), elbow = smoothstep(0.93, 1.07, rig.y);
    // 大きな餌は、右のはさみ脚を口の前へ折り曲げて支え、手前へ引く
    float hold = feed.y * step(side, 0.0), pull = hold * feed.z;
    hinge(p, n, armPoint(${point(armAt(2))}, base, side, reach), Y, side * wrist * (1.2 * burst + 0.07 * idle - 0.72 * hold - 0.16 * pull));
    hinge(p, n, armPoint(${point(armAt(1))}, base, side, reach), Y, side * elbow * (0.55 * burst - 0.05 * idle));
    hinge(p, n, base, X, 0.05 * burst - 0.012 * idle + 0.09 * hold - 0.12 * pull);
    hinge(p, n, base, Y, -side * (1.36 * burst + 0.05 * idle + 0.03 * walk * sin(move.x * 1.5 + side) + 0.5 * hold));
  } else if (${is(LIMB.feeler)}) {
    float v = rig.z;
    // 触角はいつも探るように揺れ、後ろへ跳ねると前へなびく
    float slow = sin(move.x * 0.27 + side * 1.9 + rig.y), quick = sin(move.x * 0.71 + rig.y * 2.0 - v * 2.0 + side);
    hinge(p, n, base, X, (0.07 * slow + 0.03 * quick) * v);
    hinge(p, n, base, Y, side * (0.09 * slow + 0.04 * quick) * v - side * burst * v * mix(2.2, 0.5, min(1.0, rig.y)) + move.z * 0.2 * v);
  }
  // 引きちぎるたびに、脚を踏ん張ったまま体ごと後ろへ下がる
  p.z -= 0.035 * feed.y * feed.z * (${is(LIMB.leg)} ? 1.0 - rig.z : 1.0);
}`;

const SURFACE = /* glsl */ `
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 細かい色の粒。遠くで細かくなりすぎたら平均の濃さにする */
float specks(vec2 p, float size) {
  vec2 cell = floor(p);
  vec2 centre = cell + 0.5 + (vec2(hash(cell), hash(cell + 7.7)) - 0.5) * 0.55;
  float grow = size * (0.45 + 0.75 * hash(cell + 3.1));
  float blur = max(0.06, max(fwidth(p.x), fwidth(p.y)));
  float dot_ = 1.0 - smoothstep(grow - blur, grow + blur, length(p - centre));
  return mix(dot_, 1.6 * size * size, smoothstep(0.35, 0.9, blur));
}
/** 線分までの隔たり */
float stroke(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
/** 頭胸甲の横にある、m の字に似た暗い筋。後ろの1本が濃く、前の3本はとぎれる */
float marks(vec2 q) {
  float wave = (cloud(q * vec2(50.0, 38.0)) - 0.5) * 0.016;
  float thin = 0.55 + 0.9 * cloud(q * 95.0);
  float rear = ridge(q.x - 0.409 + 5.0 * q.y * q.y + wave * 0.5, 0.0052 * thin) * past(-0.06, 0.01, q.y) * (1.0 - past(0.046, 0.012, q.y));
  float mid_ = ridge(q.x - 0.35 + 6.0 * (q.y + 0.004) * (q.y + 0.004) + wave, 0.0048 * thin) * past(-0.046, 0.012, q.y) * (1.0 - past(0.034, 0.012, q.y));
  float bar = ridge(q.y - 0.04 - 0.25 * (q.x - 0.36) + wave, 0.004 * thin) * past(0.322, 0.01, q.x) * (1.0 - past(0.388, 0.008, q.x));
  float front = ridge(stroke(q, vec2(0.232, 0.014), vec2(0.292, -0.042)) + wave, 0.005 * thin) + ridge(q.x - 0.29 - 0.5 * q.y + wave, 0.004 * thin) * past(-0.03, 0.012, q.y) * (1.0 - past(0.03, 0.012, q.y)) * 0.7;
  return min(1.0, rear + mid_ * 0.8 + bar * 0.6 + front * 0.7);
}
/** 甲の色。level は背が 0、下の縁が 1 */
vec3 shellColor(vec3 at, float level, float dress) {
  float s = 0.5 - at.z;
  float broad = cloud(vec2(s * 14.0, at.y * 18.0 + sign(at.x) * 3.0)), fine_ = cloud(vec2(s * 60.0, at.y * 60.0 + at.x * 40.0));
  float tone = level + (broad - 0.5) * 0.35;
  vec3 plain = mix(${rgb(0x5f5a2e)}, ${rgb(0x938a56)}, smoothstep(0.08, 0.5, tone));
  plain = mix(plain, ${rgb(0xc3ba8e)}, smoothstep(0.5, 0.95, tone));
  vec3 deep = mix(${rgb(0x2e2b12)}, ${rgb(0x5a5226)}, smoothstep(0.05, 0.5, tone));
  deep = mix(deep, ${rgb(0x8c7f46)}, smoothstep(0.55, 1.0, tone));
  vec3 color = mix(plain, deep, dress * 0.85) * mix(0.84, 1.14, fine_);
  // 殻に散る、さび色と墨色の細かい粒
  vec2 grid = vec2(s * 170.0, (level + 0.12 * sign(at.x)) * 42.0);
  color = mix(color, ${rgb(0x5e3a1e)}, specks(grid, 0.27) * 0.6);
  return mix(color, ${rgb(0x2e2c1e)}, specks(grid * 0.55 + 4.3, 0.2) * 0.55);
}
/** 頭胸甲の中の、胃や肝臓のかたまり。腹の側にはない */
float organs(vec3 at, vec2 plate) {
  float s = 0.5 - at.z, rise = sin(plate.x * 6.2832);
  float round_ = length(vec2((s - 0.31) / 0.105, (rise - 0.1) / 0.85)) + (cloud(vec2(s * 45.0, rise * 3.0 + sign(at.x) * 4.0)) - 0.5) * 0.35;
  return (1.0 - smoothstep(0.55, 1.1, round_)) * smoothstep(-0.5, -0.2, rise);
}
/** 殻の内側の身。背に沿って暗い腸が通り、腹の側には節ごとの継ぎ目がある */
vec3 fleshColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z;
  float rise = sin(plate.x * 6.2832);
  vec3 color = mix(${rgb(0xcabf92)}, ${rgb(0x8f8655)}, smoothstep(-0.7, 0.5, rise));
  color = mix(color, ${rgb(0x5f5628)}, dress * 0.6) * mix(0.85, 1.1, cloud(vec2(s * 40.0, rise * 6.0)));
  float gut = smoothstep(0.82, 0.96, rise) * past(0.3, 0.03, s);
  color = mix(color, ${rgb(0x3a2f1c)}, gut * 0.75);
  color = mix(color, ${rgb(0x75602f)}, organs(at, plate) * (0.8 - 0.4 * dress));
  color = mix(color, ${rgb(0x33291a)}, ridge(length(vec2(s - 0.32, rise * 0.05 - 0.03)), 0.04) * 0.8);
  float seam = rig.y > 0.4 ? ridge(fract(rig.y) - 0.5, 0.09) : ridge(fract(s * 22.0) - 0.5, 0.12) * smoothstep(0.2, 0.28, s);
  return color * (1.0 - 0.35 * seam * smoothstep(-0.2, -0.8, rise));
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z;
  float level = abs(plate.x * 2.0 - 1.0);
  if (part(rig, ${num(LIMB.eye)})) {
    vec3 d = normalize((at - vec3(${num(EYE.x)} * sign(at.x), ${num(EYE.y)}, ${num(EYE.z)})) * vec3(sign(at.x), 1.0, 1.0));
    float r = acos(clamp(dot(d, normalize(vec3(0.86, -0.12, 0.42))), -1.0, 1.0));
    vec3 color = mix(${rgb(0x100d0a)}, ${rgb(0x5a452c)}, smoothstep(0.78, 0.95, r));
    color = mix(color, ${rgb(0x9c875e)}, smoothstep(0.92, 1.12, r));
    return vec4(mix(color, ${rgb(0x6f6a50)}, smoothstep(1.7, 2.0, r)), 1.0);
  }
  if (part(rig, ${num(LIMB.leg)}) || part(rig, ${num(LIMB.palp)})) {
    // 透けた脚に、関節だけ橙の輪が目立つ
    float place = rig.z * (part(rig, ${num(LIMB.leg)}) ? 4.0 : 3.0);
    float knee = ridge(place - floor(place + 0.5), 0.11) * step(0.5, place) * step(place, 3.5);
    vec3 color = mix(${rgb(0xbdb791)}, ${rgb(0x7f7a5a)}, smoothstep(0.45, 0.7, cloud(vec2(rig.z * 26.0, rig.y * 7.0 + rig.w))) * 0.7);
    color = mix(color, ${rgb(0x6d6442)}, dress * 0.45);
    return vec4(mix(color, ${rgb(0xe0a03a)}, knee * 0.9), 1.0);
  }
  if (part(rig, ${num(LIMB.arm)})) {
    float place = min(4.0, rig.z * 4.0);
    float knee = ridge(place - 1.0, 0.05) + ridge(place - 2.0, 0.05) + ridge(place - 3.0, 0.035) * 0.7;
    float turn = plate.x * 6.2832;
    float mottle = cloud(vec2(rig.z * 52.0, cos(turn) * 1.3 + rig.w * 5.0));
    vec3 plain = mix(${rgb(0xa79f74)}, ${rgb(0x5a573c)}, smoothstep(0.32, 0.68, mottle) * smoothstep(0.3, 1.2, place) * 0.7);
    vec3 deep = mix(${rgb(0x1f1f16)}, ${rgb(0x4d4628)}, smoothstep(0.35, 0.75, mottle));
    vec3 color = mix(plain, deep, dress);
    color = mix(color, ${rgb(0xd98f3a)}, min(1.0, knee) * mix(0.9, 0.6, dress));
    return vec4(mix(color, ${rgb(0xc4843c)}, smoothstep(3.6, 3.95, place) * 0.8), 1.0);
  }
  if (part(rig, ${num(LIMB.feeler)})) return vec4(mix(${rgb(0x8f7f4c)}, ${rgb(0xc9bd8c)}, smoothstep(0.1, 0.9, rig.z)), 1.0);
  if (part(rig, ${num(LIMB.paddle)})) {
    vec3 color = mix(${rgb(0x8c865f)}, ${rgb(0x3d3a28)}, ridge(plate.x - 0.5, 0.2) * (1.0 - 0.6 * rig.z));
    return vec4(color, 0.75);
  }
  if (part(rig, ${num(LIMB.scale)})) {
    float rim = smoothstep(0.7, 0.95, level);
    return vec4(mix(${rgb(0xb9b592)}, ${rgb(0x77704c)}, rim * 0.6 + specks(plate * vec2(7.0, 22.0), 0.22) * 0.5), 0.5);
  }
  if (part(rig, ${num(LIMB.fan)})) {
    float v = rig.z;
    float vein = ridge(plate.x - 0.5, 0.05) + 0.35 * ridge(fract(plate.x * 9.0) - 0.5, 0.16) * min(1.0, abs(rig.w));
    vec3 color = mix(${rgb(0x9a9470)}, ${rgb(0xb9b592)}, smoothstep(0.0, 0.7, v));
    color = mix(color, ${rgb(0x6d6746)}, vein * 0.55);
    // 先のほうに、藍色の斑がにじむ
    float stain = smoothstep(0.4, 0.75, v + (cloud(plate * vec2(5.0, 9.0) + rig.w * 3.0) - 0.5) * 0.7) * (1.0 - smoothstep(0.88, 0.97, v));
    color = mix(color, ${rgb(0x2c3a44)}, stain * mix(0.45, 0.9, dress));
    color = mix(color, ${rgb(0x4e4a30)}, dress * 0.35 * (1.0 - v));
    color = mix(color, ${rgb(0xd8b98a)}, smoothstep(0.93, 0.99, v) * 0.7);
    return vec4(color, abs(rig.w) < 0.5 ? 1.0 : 0.75);
  }
  if (part(rig, ${num(LIMB.beak)})) {
    vec3 color = mix(${rgb(0xa39d78)}, ${rgb(0x595334)}, dress * 0.6);
    color = mix(color, ${rgb(0x6b3a20)}, smoothstep(0.35, 0.9, sin(plate.x * 6.2832)) * 0.65);
    return vec4(color, 1.0);
  }
  if (part(rig, ${num(LIMB.stalk)})) {
    // 触角の付け根。3つの節の継ぎ目に、墨色の輪が入る。脚の付け根（rig.y が 1）は無地
    vec3 color = mix(${rgb(0xaea780)}, ${rgb(0x5b5636)}, (specks(vec2(rig.z * 22.0, plate.x * 9.0), 0.26) * 0.7 + 0.5 * ridge(fract(rig.z * 3.0) - 0.5, 0.1)) * (1.0 - rig.y));
    return vec4(mix(color, ${rgb(0x56502f)}, dress * 0.4), 1.0);
  }
  if (part(rig, ${num(LIMB.flesh)})) {
    // ふだんは体の向こうが透けて見え、内臓のかたまりだけが透けない
    return vec4(fleshColor(at, rig, plate, dress), dress < 0.5 && organs(at, plate) < 0.35 ? 0.75 : 1.0);
  }
  // 殻の内側は、体の陰になる
  vec3 color = shellColor(at, level, dress) * (gl_FrontFacing ? 1.0 : 0.5);
  if (part(rig, ${num(LIMB.trunk)})) {
    // 殻を透けて見える、暗い胃と、m の字の筋
    vec2 q = vec2(s, at.y);
    color = mix(color, ${rgb(0x3d3220)}, ridge(length((q - vec2(0.315, 0.034)) * vec2(1.0, 1.4)), 0.034) * 0.6);
    color = mix(color, ${rgb(0x2b2418)}, marks(q) * mix(1.0, 0.7, dress));
    return vec4(color, 0.75);
  }
  // 腹節。後ろの縁に暗い筋と淡い帯が重なり、前の縁は前の節の陰になる
  float rear = rig.z;
  color *= mix(0.62, 1.0, smoothstep(0.0, 0.26, rear));
  color = mix(color, ${rgb(0x3a2c18)}, ridge(rear - 0.86, 0.05) * mix(0.75, 0.35, level));
  color = mix(color, ${rgb(0xd9c48e)}, smoothstep(0.92, 0.97, rear) * mix(0.75, 0.15, level) * (1.0 - 0.4 * dress) * step(rig.y, 5.5));
  color = mix(color, ${rgb(0xb5622c)}, ridge(length(vec2((rear - 0.74) * 1.3, level - 0.62)), 0.09) * 0.8);
  return vec4(color, 0.75);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(LIMB.eye)})) return vec2(0.12, 0.0);
  if (part(rig, ${num(LIMB.arm)})) return vec2(0.5, 0.05);
  if (part(rig, ${num(LIMB.paddle)}) || rig.x > 10.5) return vec2(0.45, 0.2);
  if (rig.x > 3.5) return vec2(0.45, 0.6);
  return vec2(0.36, 0.12);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  float s = 0.5 - at.z;
  if (part(rig, ${num(LIMB.trunk)})) return 0.0006 * (cloud(vec2(s * 90.0, plate.x * 40.0)) - 0.5) - 0.0008 * marks(vec2(s, at.y));
  if (part(rig, ${num(LIMB.arm)})) return 0.0012 * (cloud(vec2(rig.z * 120.0, plate.x * 9.0)) - 0.5);
  if (part(rig, ${num(LIMB.fan)})) return 0.0012 * ridge(plate.x - 0.5, 0.06) + 0.0005 * ridge(fract(plate.x * 9.0) - 0.5, 0.2);
  return 0.0004 * (cloud(vec2(s * 90.0, plate.x * 40.0)) - 0.5);
}`;

const { smoothstep } = MathUtils;

export const TENAGAEBI: ShellPlan = {
  key: 'tenagaebi',
  build: buildShrimp,
  motion: MOTION,
  surface: SURFACE,
  look(size, quirk) {
    const male = quirk < 0.42;
    return { dress: male ? smoothstep(size, 5, 6.5) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
