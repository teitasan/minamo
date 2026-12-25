import { Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { build, EYE, FOLD, JOINT, LEGS, PIECE, RINGS, SINK } from './form';

/** トノサマバッタの色と動き。装いは緑の型で、装わなければ褐色の型 */

const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
const three = (items: readonly Vector3[]) => `vec3[3](${items.map(vec).join(', ')})`;
/** ひざの曲がる軸。右の脚を、腿の向きからすねの向きへ回す */
const hinges = LEGS.map(({ hip, knee, ankle }) => knee.clone().sub(hip).cross(ankle.clone().sub(knee)).normalize());

const MOTION = /* glsl */ `
const vec3 HIP[3] = ${three(LEGS.map((leg) => leg.hip))};
const vec3 KNEE[3] = ${three(LEGS.map((leg) => leg.knee))};
const vec3 BEND[3] = ${three(hinges)};
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  // 弱いときの、かすかな動き
  float idle = sin(phase * 0.31 + side * 1.3 + rig.y * 2.1);
  if (abs(rig.x - ${num(PIECE.leg)}) < 0.5 || abs(rig.x - ${num(PIECE.spine)}) < 0.5) {
    int leg = int(rig.y + 0.5);
    vec3 mirror = vec3(side, 1.0, 1.0);
    bool lower = rig.z > ${num(JOINT.femur + 0.5)};
    if (leg == 2) {
      // 後ろ脚は両側をそろえ、縮めてから一気に蹴る
      float beat = 0.5 - 0.5 * cos(phase);
      float kick = effort * beat * beat;
      if (lower) hinge(p, n, KNEE[2] * mirror, BEND[2] * vec3(1.0, side, side), 0.05 * idle + 0.2 * effort - 0.95 * kick);
      hinge(p, n, HIP[2] * mirror, vec3(0.0, 1.0, 0.0), side * (0.04 * idle - 0.2 * effort + 0.42 * kick) + move.z * 0.14);
      hinge(p, n, HIP[2] * mirror, vec3(1.0, 0.0, 0.0), -0.1 * kick);
    } else {
      // 前と中の脚は、左右を互い違いに水をかく
      float stroke = phase + side * 1.5708 + rig.y * 2.2;
      if (lower) hinge(p, n, KNEE[leg] * mirror, BEND[leg] * vec3(1.0, side, side), 0.08 * idle + 0.3 * effort * cos(stroke));
      hinge(p, n, HIP[leg] * mirror, vec3(0.0, 1.0, 0.0), side * (0.05 * idle + 0.42 * effort * sin(stroke)) + move.z * 0.18);
      hinge(p, n, HIP[leg] * mirror, vec3(0.0, 0.0, 1.0), side * 0.16 * effort * cos(stroke));
    }
  } else if (abs(rig.x - ${num(PIECE.horn)}) < 0.5) {
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), side * (0.1 * idle + 0.12 * effort * sin(phase)));
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.09 * sin(phase * 0.23 + side) - 0.2 * effort);
  } else if (abs(rig.x - ${num(PIECE.palp)}) < 0.5 && side != 0.0) {
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), 0.16 * sin(phase * 0.9 + side));
  }
  // 蹴るたびに、体全体が少し揺れる
  hinge(p, n, vec3(0.0), vec3(1.0, 0.0, 0.0), 0.012 * sin(phase * 0.4) + 0.05 * effort * sin(phase));
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), 0.02 * sin(phase * 0.27) + 0.045 * effort * sin(phase + 1.2));
}`;

const SURFACE = /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 頭の先からの距離, 高さ, 中心からの隔たり */
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y + ${num(SINK)}, abs(at.x)); }
/** むらを描く平面。どの向きの面でも、筋に伸びない */
vec2 spread(vec3 at) { return vec2(at.z + 0.65 * at.x, at.y + 0.8 * at.x); }
float line(float x, float w) { return ridge(x, w); }

/** 中胸の、左右に並ぶ丸い板。縁で 0、内側が負 */
float lobe(vec3 q) {
  vec2 d = abs(vec2(q.z - 0.0345, q.x - 0.265 - (q.z - 0.0345) * 0.22)) - vec2(0.0115, 0.0125);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.0095;
}
/** 胸の下の板の、合わせ目。wide は溝の幅の倍率 */
float sternum(vec3 q, float wide) {
  float x = q.z, s = q.x;
  float seams = line(s - 0.178 - 3.4 * x * x, 0.0015 * wide) * (1.0 - past(0.05, 0.008, x));
  seams = max(seams, line(lobe(q), 0.0014 * wide) * (1.0 - past(0.052, 0.004, x)));
  // 後胸の前の縁の小さな穴と、腹の最初の節を挟む弧
  seams = max(seams, 0.75 * line(s - 0.295 + 14.0 * x * x, 0.0022 * wide) * (1.0 - past(0.0095, 0.004, x)));
  seams = max(seams, line(s - 0.31 - 10.0 * x * x, 0.0016 * wide) * (1.0 - past(0.045, 0.008, x)));
  return seams * (0.62 + 0.5 * cloud(q.xz * 70.0));
}
/** 胸の横の、斜めの合わせ目 */
float flankSeams(vec3 q) {
  float lean = q.x + (q.y - 0.02) * 0.42;
  return max(max(line(lean - 0.205, 0.0017), line(lean - 0.246, 0.0019)), line(lean - 0.296, 0.0019)) * past(-0.032, 0.006, q.y);
}
/** 腹の節の中での位置（0〜1）と、節の番号 */
vec2 ringAt(float s) { float r = (s - ${num(RINGS.from)}) / ${num(RINGS.wide)}; return vec2(fract(r), floor(r)); }

vec3 leafy(vec3 at, float dress) {
  float broad = cloud(spread(at) * 38.0), fine = cloud(spread(at) * 190.0);
  vec3 green = mix(${rgb(0x5c8424)}, ${rgb(0xaac941)}, smoothstep(0.25, 0.75, broad * 0.75 + fine * 0.25));
  vec3 brown = mix(${rgb(0x64401f)}, ${rgb(0xc99257)}, smoothstep(0.28, 0.72, broad * 0.6 + fine * 0.4));
  return mix(brown, green, dress);
}

vec3 trunkColor(vec3 at, float dress) {
  vec3 q = place(at);
  float fine = cloud(at.xz * 160.0), broad = cloud(at.xz * 42.0);
  vec3 under = mix(mix(${rgb(0xc98d58)}, ${rgb(0xf2c08a)}, broad), mix(${rgb(0xd3ad7a)}, ${rgb(0xfadfb2)}, broad), dress);
  // 下からは水面を背にして見られるので、陰に沈まないよう明るめにする
  under *= 1.3;
  if (q.x < ${num(RINGS.from - 0.004)}) {
    float down = 1.0 - past(-0.0335, 0.005, q.y);
    vec3 color = mix(leafy(at, dress) * mix(0.55, 1.0, smoothstep(0.075, 0.03, q.y)), under * (0.86 + 0.28 * fine) * (0.88 + 0.24 * noise(vec2(at.x * 900.0, at.z * 130.0))), down);
    color *= 1.0 - 0.72 * flankSeams(q);
    color *= 1.0 - (0.5 * sternum(q, 1.0) + 0.24 * sternum(q, 4.0)) * down;
    // 中胸の板の間のくぼみ
    color *= 1.0 - 0.26 * down * smoothstep(0.236, 0.256, q.x) * (1.0 - smoothstep(0.28, 0.294, q.x)) * smoothstep(-0.001, 0.005, lobe(q)) * (1.0 - past(0.024, 0.006, q.z));
    color *= 1.0 + 0.1 * down * (1.0 - smoothstep(-0.009, 0.0, lobe(q)));
    // 脚の付け根の陰
    float socket = min(min(length(q.xz - vec2(0.137, 0.029)), length(q.xz - vec2(0.235, 0.054))), length((q.xz - vec2(0.333, 0.054)) * vec2(0.8, 0.86)));
    color *= mix(0.4, 1.0, smoothstep(0.012, 0.026, socket));
    color *= mix(0.45, 1.0, smoothstep(0.095, 0.15, q.x));
    return color;
  }
  vec2 ring = ringAt(q.x);
  // 腹は、下が淡く、横の溝から上が褐色を帯びる。緑の型では、胸に近いほど緑
  float fold = q.y + 0.012 + (q.x - 0.35) * -0.045;
  vec3 upper = mix(${rgb(0x935f36)}, ${rgb(0xd09a62)}, cloud(at.zy * vec2(50.0, 90.0)));
  upper = mix(upper, leafy(at, 1.0), dress * (0.35 + 0.65 * (1.0 - smoothstep(0.38, 0.52, q.x))));
  vec3 color = mix(under * (0.94 + 0.12 * hash(vec2(ring.y, 4.0))), upper, past(0.0, 0.0025, fold));
  color *= 0.88 + 0.24 * fine;
  color *= 1.0 - 0.5 * line(fold, 0.0022);
  // 節の後ろの縁は薄く透け、次の節との間に陰が落ちる
  color = mix(color, color * 1.18 + 0.03, past(0.78, 0.06, ring.x) * 0.8);
  color *= 1.0 - 0.62 * max(1.0 - smoothstep(0.0, 0.16, ring.x), past(0.985, 0.01, ring.x)) * calm(at, 0.007);
  // 節ごとに並ぶ、黒い小さな点
  float dots = 0.0;
  for (float i = 0.0; i < 3.0; i++) dots = max(dots, 1.0 - smoothstep(0.0013, 0.0023, length(vec2((ring.x - 0.5 - 0.1 * i - 0.16 * hash(vec2(ring.y, i))) * ${num(RINGS.wide)}, q.z - 0.0105 - 0.0125 * i - 0.003 * hash(vec2(i, ring.y))))));
  color = mix(color, ${rgb(0x3a2415)}, dots * 0.7 * calm(at, 0.006) * (1.0 - past(0.68, 0.01, q.x)));
  // 腹の板は真ん中が少し盛り上がり、脇へ陰る
  float beside = q.z / 0.05;
  color *= 1.08 - 0.3 * smoothstep(0.35, 0.95, beside) * (1.0 - past(0.0, 0.004, fold)) + 0.08 * line(q.z, 0.006);
  color *= 1.0 - 0.13 * smoothstep(0.42, 0.62, cloud(at.xz * vec2(70.0, 120.0) + 11.0));
  color *= mix(0.5, 1.0, smoothstep(0.34, 0.385, q.x));
  return color;
}

/** 頬の下の縁。ここから下に、大あごがのぞく */
float cheekLine(vec3 q) { return q.y - 0.019 + (q.x - 0.038) * 0.46; }
/** 上唇の後ろの縁。下の角は丸い */
float lipLine(vec3 q) {
  float side = q.z - 0.0325 - 0.2 * (0.03 - q.y) + 12.0 * pow(max(0.0, 0.004 - q.y), 2.0);
  return max(q.x - 0.0345 - (0.019 - q.y) * 0.5, side - 2.0 * max(0.0, 0.026 - q.x));
}
/** 額と、鼻先の板（頭楯）の境 */
float browLine(vec3 q) { return q.y - 0.0315 - q.z * 0.1; }
/** 下唇の縁。口を後ろから覆う板 */
float chinLine(vec3 q) { return q.x - 0.0735 - 0.35 * max(0.0, q.z - 0.012) + 0.25 * max(0.0, 0.006 - q.z); }
float eyeGap(vec3 q) { return length((q.xy - vec2(${num(EYE.at[2])}, ${num(EYE.at[1])})) / vec2(${num(EYE.radii[2])}, ${num(EYE.radii[1])})); }
/** 目の下の溝からの隔たり */
float groove(vec3 q) { return q.x - 0.0315 - (0.066 - q.y) * 0.08; }

/** 顔の線。額の隆起の両脇、頬を下る溝、口の板の境。wide は溝の幅の倍率 */
float faceSeams(vec3 q, float wide) {
  float upper = past(0.0, 0.002, browLine(q)), front = 1.0 - past(0.0, 0.003, lipLine(q));
  float seams = 0.7 * line(q.z - 0.0095 - 0.045 * max(0.0, 0.085 - q.y), 0.0014 * wide) * upper * (1.0 - past(0.036, 0.008, q.x));
  seams = max(seams, 0.6 * line(groove(q), 0.0014 * wide) * upper * (1.0 - past(0.064, 0.006, q.y)));
  seams = max(seams, 0.9 * line(browLine(q), 0.0013 * wide) * (1.0 - past(0.042, 0.004, q.x)));
  // 頭楯と上唇の間と、上唇の中ほどのくびれ
  seams = max(seams, 0.8 * line(q.y - 0.0095 - q.z * 0.12, 0.0013 * wide) * front);
  seams = max(seams, 0.5 * line(q.y + 0.004 - q.z * 0.3, 0.0016 * wide) * front * past(0.008, 0.004, q.z));
  seams = max(seams, line(cheekLine(q), 0.0015 * wide) * past(-0.002, 0.003, lipLine(q)));
  seams = max(seams, line(lipLine(q), 0.0014 * wide) * (1.0 - past(0.0, 0.003, cheekLine(q))));
  float back = 1.0 - past(-0.004, 0.003, q.y);
  return max(seams, max(line(chinLine(q), 0.0013 * wide), 0.8 * line(q.z, 0.0012 * wide) * past(0.0, 0.002, chinLine(q))) * back);
}
vec3 headColor(vec3 at, float dress) {
  vec3 q = place(at);
  vec3 color = leafy(at, dress);
  float fine = cloud(spread(at) * 170.0), broad = cloud(at.xy * vec2(60.0, 34.0) + 5.0);
  vec3 bare = mix(${rgb(0xb0844f)}, ${rgb(0xe2bf88)}, 0.6 * fine + 0.4 * broad);
  // 目の後ろの淡い筋と、目の下を下る褐色の帯
  color = mix(color, mix(${rgb(0x32241a)}, ${rgb(0xcdbf84)}, dress), line(q.y - 0.097 - (q.x - 0.07) * 0.1, 0.0048) * past(0.068, 0.004, q.x) * 0.8);
  float streak = smoothstep(-0.014, -0.003, groove(q)) * (1.0 - smoothstep(-0.002, 0.007, groove(q))) * (1.0 - smoothstep(0.068, 0.084, q.y));
  color = mix(color, mix(${rgb(0x5a4129)}, ${rgb(0xa58d62)}, dress), streak * 0.7);
  // 額は、触角の間から鼻先へ淡い。隆起の両脇に、褐色の筋が下る
  float front = 1.0 - smoothstep(0.012, 0.034, q.x);
  color = mix(color, bare, front * mix(0.75, 0.5, dress) * (1.0 - smoothstep(0.1, 0.13, q.y)));
  color = mix(color, ${rgb(0x4a321d)}, line(q.z - 0.0125 - 0.05 * max(0.0, 0.085 - q.y), 0.0046) * front * smoothstep(0.026, 0.05, q.y) * mix(0.8, 0.5, dress) * (0.5 + 0.8 * broad));
  // 口の板は淡く、大あごは青黒い
  float mouth = 1.0 - past(0.0, 0.0018, browLine(q));
  vec3 plates = mix(mix(${rgb(0xb98a56)}, ${rgb(0xe8bf8a)}, broad), mix(${rgb(0xbfae7c)}, ${rgb(0xe8dab0)}, broad), dress) * (0.86 + 0.28 * fine);
  plates *= (1.0 - 0.3 * smoothstep(0.014, 0.034, q.z)) * mix(0.82, 1.0, smoothstep(0.032, 0.02, q.y));
  color = mix(color, plates, mouth * (1.0 - past(0.0, 0.0015, lipLine(q))));
  float jaw = (1.0 - past(0.0, 0.0012, cheekLine(q))) * past(0.0, 0.0012, lipLine(q));
  color = mix(color, mix(${rgb(0x0b1119)}, ${rgb(0x35536e)}, smoothstep(0.0, 0.02, q.y + 0.006) * 0.85), jaw);
  // 口を後ろから覆う下唇と、小あごの節
  float back = past(0.0, 0.0012, chinLine(q)) * (1.0 - smoothstep(-0.009, -0.003, q.y - (q.z - 0.02) * 0.2));
  color = mix(color, plates * 0.82, back);
  color *= 1.0 - 0.52 * faceSeams(q, 1.0) - 0.2 * faceSeams(q, 3.5);
  // 触角の付け根は、褐色の輪に収まる
  float socket = length(vec2(q.z - 0.0165, q.y - 0.095));
  color = mix(color, ${rgb(0x5d3f25)}, line(socket - 0.0068, 0.0018) * (1.0 - past(0.03, 0.004, q.x)) * 0.8);
  // 単眼。額の真ん中と、触角の上
  float simple = min(length(vec2(q.z, q.y - 0.07)), length(vec2(q.z - 0.0215, q.y - 0.116)) + 0.0006);
  color = mix(color, ${rgb(0x3d2616)}, (1.0 - smoothstep(0.0018, 0.0032, simple)) * (1.0 - past(0.045, 0.004, q.x)));
  color *= mix(0.4, 1.0, smoothstep(0.94, 1.16, eyeGap(q)));
  return color * mix(0.45, 1.0, 1.0 - smoothstep(0.086, 0.1, q.x));
}

/** 前胸背板を横切る、三本の溝 */
float sulci(vec3 q) {
  float t = 1.0 - past(0.115, 0.016, q.y);
  float main = line(q.x - 0.166 - 0.004 * sin(q.y * 70.0), 0.0016) * past(0.03, 0.012, q.y);
  return max(main, max(line(q.x - 0.147 + 0.004 * t, 0.0014) * past(0.045, 0.01, q.y), line(q.x - 0.122, 0.0014) * past(0.06, 0.008, q.y) * t) * 0.8);
}
vec3 shieldColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  float t = abs(plate.x * 2.0 - 1.0);
  float grain = cloud(spread(at) * 210.0);
  vec3 color = leafy(at, dress) * (0.86 + 0.28 * grain);
  // 横の裾の、褐色のしみ。褐色の型では、背の両脇に黒い筋も入る
  float stain = smoothstep(0.42, 0.7, cloud(at.zy * 95.0 + 4.0) + 0.42 * exp(-pow(length((q.xy - vec2(0.176, 0.066)) / vec2(0.017, 0.013)), 2.0)) - 0.1);
  float near_ = 1.0 - smoothstep(0.7, 1.7, length((q.xy - vec2(0.174, 0.066)) / vec2(0.02, 0.016)));
  color = mix(color, ${rgb(0x3d2413)}, stain * near_ * mix(0.75, 0.62, dress));
  float band = line(t - 0.36, 0.055) * past(0.1, 0.01, q.x) * smoothstep(0.3, 0.5, cloud(at.zy * 60.0));
  color = mix(color, ${rgb(0x2a1b11)}, band * (1.0 - dress) * 0.7);
  // 背の中央の稜と、縁の淡い線
  color = mix(color, mix(${rgb(0xd0b080)}, ${rgb(0xc9d88a)}, dress), line(t, 0.016) * 0.7);
  color *= 1.0 - 0.4 * line(t - 0.045, 0.02) * calm(at, 0.006);
  float rim = max(max(1.0 - smoothstep(0.0, 0.028, plate.y), smoothstep(0.972, 1.0, plate.y)), smoothstep(0.975, 1.0, t));
  color = mix(color, mix(${rgb(0xc7a878)}, ${rgb(0xd3d490)}, dress), rim * 0.65);
  return color * (1.0 - 0.34 * sulci(q));
}

/** 翅脈をたどる座標。x は横の脈の、y は縦の脈の番号。縦の脈は、先へ向かって下の縁へ流れる */
vec2 netting(float s, float u) {
  float drift = u - 0.42 * max(0.0, s - 0.42) * smoothstep(${num(FOLD)}, 0.55, u);
  vec2 p = vec2(s * 112.0, drift * 18.5);
  p += (vec2(noise(p * 0.62), noise(p * 0.62 + 31.0)) - 0.5) * vec2(0.9, 0.62);
  p.x += hash(vec2(floor(p.y), 3.0)) * 7.0;
  return p;
}
/** 前翅の暗い斑。縦に並ぶ列ごとに前後へずれ、列の間で途切れるので、縞にはならない */
float blotches(float s, float u) {
  float lane = u * 6.4 + (noise(vec2(s * 17.0, u * 3.0)) - 0.5) * 0.9;
  float wobble = (noise(vec2(s * 30.0, u * 5.0)) - 0.5) * 0.5 + 0.62 * hash(vec2(floor(lane), 7.0));
  float band = 0.5 + 0.5 * cos(6.2832 * (s / 0.058 + wobble));
  float broken = noise(vec2(s * 44.0 + 9.0, u * 9.0));
  return smoothstep(0.5, 0.6, band * 0.6 + broken * 0.56 - 0.26 * smoothstep(0.5, 1.0, abs(fract(lane) - 0.5) * 2.0));
}
/** 翅脈の濃さ。横の脈は、背の平らな所では薄い */
float veins(vec2 p, float u) {
  vec2 f = abs(fract(p) - 0.5);
  float missing = step(0.84, hash(floor(p) + 5.0));
  float side = smoothstep(${num(FOLD - 0.02)}, ${num(FOLD + 0.04)}, u);
  return max(smoothstep(0.4, 0.48, f.y) * 0.9, smoothstep(0.4, 0.48, f.x) * (1.0 - missing) * side * 0.8);
}
vec3 wingColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  float u = plate.x, fine = cloud(vec2(q.x * 70.0, u * 44.0)), clear = calm(at, 0.0055);
  vec2 net = netting(q.x, u), cell = floor(net);
  float vein = veins(net, u) * clear, seed = hash(cell);
  vec3 ground = mix(${rgb(0x946433)}, ${rgb(0xdaa866)}, 0.7 * fine + 0.3 * mix(0.5, seed, clear));
  float side = smoothstep(${num(FOLD - 0.015)}, ${num(FOLD + 0.03)}, u);
  // 斑は、網の目ごとに染まる
  vec2 middle = vec2(q.x, u) + (cell + 0.5 - net) / vec2(112.0, 18.5);
  float dark = mix(blotches(q.x, u), blotches(middle.x, middle.y), clear * 0.85);
  // 付け根の側は、縦の筋が目立つ
  float basal = 1.0 - smoothstep(0.34, 0.46, q.x);
  dark = mix(dark, smoothstep(0.35, 0.6, noise(vec2(q.x * 14.0, u * 22.0))), basal * 0.7) * side;
  // 遠くでは、縞に見えないよう斑を淡くする
  vec3 color = mix(ground, mix(${rgb(0x24150c)}, ${rgb(0x47301c)}, seed), dark * mix(0.74, 0.93, clear));
  // 翅脈は、暗い斑の上では淡く抜け、淡い所では濃い
  color = mix(color, mix(${rgb(0x7d5a34)}, ${rgb(0xc79c5e)}, dark), vein * mix(0.5, 0.72, dark) * side);
  // 背で重なる所は、淡い一本の帯になる
  vec3 back = mix(${rgb(0x99713f)}, ${rgb(0xcda26a)}, cloud(vec2(q.x * 22.0, u * 30.0)));
  color = mix(color, back * (1.0 - 0.3 * vein), 1.0 - side);
  color *= 1.0 - 0.5 * line(u - ${num(FOLD + 0.02)}, 0.024);
  color *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.035, u));
  // 下の縁の、太い脈
  color = mix(color, ${rgb(0xcfa76c)}, line(u - 0.965, 0.018) * 0.6);
  return color * mix(0.7, 1.0, smoothstep(0.21, 0.28, q.x)) * mix(0.96, 1.05, dress);
}

vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float v = plate.y, fine = cloud(vec2(v * 26.0, plate.x * 9.0) + rig.y * 5.0);
  float joint = rig.z;
  vec3 tan_ = mix(mix(${rgb(0x855a33)}, ${rgb(0xc4915a)}, fine), mix(${rgb(0x957650)}, ${rgb(0xc4a678)}, fine), dress);
  vec3 rust = mix(${rgb(0x7a3e22)}, ${rgb(0xb4683c)}, fine);
  float ends = max(1.0 - smoothstep(0.0, 0.05, v), smoothstep(0.93, 1.0, v));
  if (joint < 0.5) {
    // 基節は胸と同じ色で、くびれの先から脚の色になる
    float speck = cloud(spread(at) * 110.0);
    vec3 root = mix(mix(${rgb(0xc98d58)}, ${rgb(0xecba84)}, speck), mix(${rgb(0xcba877)}, ${rgb(0xf2d8aa)}, speck), dress);
    root = mix(root, leafy(at, 1.0), 0.8 * dress * step(1.5, rig.y) * smoothstep(-0.07, -0.042, at.y));
    return mix(root, tan_, smoothstep(0.68, 0.84, v)) * (1.0 - 0.45 * line(v - 0.83, 0.035)) * mix(0.5, 1.0, smoothstep(0.3, 0.6, v)) * (1.0 - 0.3 * step(1.5, rig.y)) * (1.0 - 0.3 * smoothstep(0.93, 1.0, v));
  }
  if (rig.y < 1.5) {
    if (joint < 1.5) return mix(tan_, rust * 0.55, smoothstep(0.86, 0.97, v) * 0.8) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.1, v)));
    if (joint < 2.5) return mix(tan_, rust, smoothstep(0.15, 0.95, v)) * (1.0 - 0.35 * ends);
    return rust * 0.85 * (1.0 - 0.55 * max(line(v - 0.16, 0.03), max(line(v - 0.4, 0.03), line(v - 0.6, 0.04))));
  }
  if (joint > 2.5) return rust * (1.0 - 0.5 * max(line(v - 0.16, 0.03), line(v - 0.4, 0.03)));
  if (joint > 1.5) {
    // すねは、ひざの下に淡い輪があり、先へ向かって赤みを帯びる
    vec3 shin = mix(mix(${rgb(0xb88a54)}, ${rgb(0xd0a868)}, fine), ${rgb(0xbf5a34)}, smoothstep(0.2, 0.7, v) * 0.85);
    shin = mix(shin, ${rgb(0xe9d6a6)}, line(v - 0.13, 0.045) * 0.8);
    return mix(shin, ${rgb(0x3a2116)}, (1.0 - smoothstep(0.02, 0.075, v)) * 0.9) * (1.0 - 0.3 * smoothstep(0.94, 1.0, v));
  }
  // 腿。外の面には、矢羽の形の筋が並ぶ
  float turn = plate.x * 6.28318, height = sin(turn), outward = -cos(turn) * rig.w;
  vec3 color = mix(mix(${rgb(0x93652f)}, ${rgb(0xd09b60)}, fine), mix(${rgb(0x6c952a)}, ${rgb(0xafca4c)}, fine), dress);
  float outer = smoothstep(0.1, 0.35, outward);
  float field = outer * (1.0 - smoothstep(0.5, 0.66, abs(height)));
  float weave = abs(fract(v * 19.0 + abs(height + 0.06) * 1.5) - 0.5) * 2.0;
  color *= 1.0 - 0.3 * field * (1.0 - smoothstep(0.1, 0.42, weave)) * calm(at, 0.009) * past(0.06, 0.03, v) * (1.0 - past(0.84, 0.03, v));
  color *= 1.0 - 0.28 * field * line(height + 0.06, 0.07);
  // 上下の稜は淡い。下側の溝は、赤みのある淡い色
  color = mix(color, mix(${rgb(0xdab98a)}, ${rgb(0xd7dd9a)}, dress), max(line(height - 0.72, 0.1), line(height + 0.72, 0.1)) * smoothstep(-0.1, 0.3, outward) * 0.7);
  color = mix(color, ${rgb(0xc99a78)}, smoothstep(-0.72, -0.92, height) * 0.85);
  // 内側の面と背には、黒い帯が三つ
  float inner = max(smoothstep(0.05, 0.4, -outward), smoothstep(0.72, 0.95, height) * 0.75);
  float bands = max(line(v - 0.3, 0.07), max(line(v - 0.54, 0.055), line(v - 0.75, 0.04)));
  color = mix(color, mix(${rgb(0xb98d63)}, ${rgb(0xb9b56a)}, dress), smoothstep(0.05, 0.4, -outward) * 0.7);
  color = mix(color, ${rgb(0x1f1510)}, smoothstep(0.3, 0.7, bands) * inner * 0.9);
  // ひざは黒褐色で、横に淡い三日月
  float knee = smoothstep(0.875, 0.915, v);
  color = mix(color, ${rgb(0x4a2c1c)}, knee);
  color = mix(color, ${rgb(0xcfae84)}, knee * line(length(vec2((v - 0.95) * 0.37, height * 0.012)) - 0.009, 0.0028) * outer * 0.8);
  return color * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.07, v)));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.trunk)})) return vec4(trunkColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.head)})) return vec4(headColor(at, dress), 1.0);
  if (piece(rig, ${num(PIECE.shield)})) return vec4(shieldColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.wing)})) return vec4(wingColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(at, rig, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.horn)})) {
    float joints_ = abs(fract(plate.y * 22.0) - 0.5) * 2.0;
    vec3 horn = mix(${rgb(0xcfa878)}, ${rgb(0x8f5a34)}, smoothstep(0.3, 1.0, plate.y));
    return vec4(horn * (1.0 - 0.35 * smoothstep(0.72, 0.95, joints_) * calm(at, 0.006)), 1.0);
  }
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 d = normalize((place(at).zyx - vec3(${EYE.at.map(num).join()})) / vec3(${EYE.radii.map(num).join()}));
    // 灰褐色に、かすかな縦縞と、黒い偽の瞳
    vec3 color = mix(${rgb(0x6d4f36)}, ${rgb(0xa58460)}, 0.35 + 0.3 * smoothstep(-0.8, 0.5, -d.y) + 0.14 * sin(d.z * 21.0 + 1.0) * calm(at, 0.008));
    color = mix(color, ${rgb(0x3a2719)}, smoothstep(0.35, 0.95, d.y) * 0.6);
    color = mix(color, ${rgb(0x120a07)}, (1.0 - smoothstep(0.12, 0.34, length(d.yz * vec2(0.55, 1.0) - vec2(0.03, -0.14)))) * 0.92);
    return vec4(color * mix(0.45, 1.0, smoothstep(0.02, 0.3, d.x)), 1.0);
  }
  return vec4(tint, 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.16, 0.0);
  if (piece(rig, ${num(PIECE.wing)})) return vec2(0.52, 0.55);
  if (piece(rig, ${num(PIECE.shield)})) return vec2(0.4, 0.12);
  if (piece(rig, ${num(PIECE.trunk)})) return vec2(0.5, 0.1);
  return vec2(0.42, 0.15);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  vec3 q = place(at);
  if (piece(rig, ${num(PIECE.trunk)})) {
    float pits = (cloud(spread(at) * 240.0) - 0.5) * 0.0011 * calm(at, 0.005);
    if (q.x > ${num(RINGS.from - 0.004)}) return pits * 0.5 - 0.0012 * line(q.y + 0.012 - (q.x - 0.35) * 0.045, 0.003);
    float down = 1.0 - past(-0.0335, 0.005, q.y);
    return pits * mix(1.0, 0.45, down) - 0.0022 * flankSeams(q) - 0.0017 * sternum(q, 1.8) * down;
  }
  if (piece(rig, ${num(PIECE.head)})) return (cloud(spread(at) * 220.0) - 0.5) * 0.0005 * calm(at, 0.005) - 0.0011 * faceSeams(q, 1.6);
  if (piece(rig, ${num(PIECE.shield)})) return (cloud(spread(at) * 230.0) - 0.5) * 0.0012 * calm(at, 0.005) * smoothstep(0.1, 0.2, q.x) - 0.0014 * sulci(q);
  if (piece(rig, ${num(PIECE.wing)})) return 0.0003 * veins(netting(q.x, plate.x), plate.x) * calm(at, 0.0055);
  if (piece(rig, ${num(PIECE.leg)}) && rig.y > 1.5 && rig.z > 0.5 && rig.z < 1.5) {
    float height = sin(plate.x * 6.28318);
    float weave = abs(fract(plate.y * 19.0 + abs(height + 0.06) * 1.5) - 0.5) * 2.0;
    return 0.0008 * smoothstep(0.1, 0.5, weave) * (1.0 - smoothstep(0.5, 0.66, abs(height))) * calm(at, 0.009) + 0.0022 * (line(height - 0.72, 0.12) + line(height + 0.72, 0.12));
  }
  return 0.0;
}`;

export const TONOSAMABATTA: ShellPlan = {
  key: 'tonosamabatta',
  build,
  motion: MOTION,
  surface: SURFACE,
  // 約7割が緑の型
  look: (_, quirk) => ({ dress: quirk < 0.7 ? 1 : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
