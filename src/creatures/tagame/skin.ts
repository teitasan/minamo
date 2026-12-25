import { num, rgb } from '../fish/glsl';
import { JOINT, legPoints, vec } from '../gengoro/form';
import { DRAWING, ROWING } from '../gengoro/skin';
import type { ShellPlan } from '../shell/plan';
import { build, EYE, LEGS, PIECE, SCUTUM_END, SHIELD_END, STRIP } from './form';

/** タガメの色と動き。装いは、背に濃い縞の残る、羽化して間もない成虫 */

const MOTION = /* glsl */ `
${legPoints(LEGS)}
${ROWING}
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  vec3 mirror = vec3(side, 1.0, 1.0);
  float swim = smoothstep(0.02, 0.18, effort);
  float idle = sin(phase * 0.19 + side * 1.3 + rig.y * 1.9);
  if (part(rig, ${num(PIECE.leg)}) || part(rig, ${num(PIECE.fringe)}) || part(rig, ${num(PIECE.claw)})) {
    int leg = int(rig.y + 0.5);
    float hip = 0.0, knee = 0.0, ankle = 0.0, lift = 0.0;
    if (leg == 0) {
      // 開いて突き出し、獲物を抱え込む。飲み込む間は feed.y と feed.z が交互に動くので、合わせて抱え続ける
      float open = smoothstep(0.35, 0.8, feed.x);
      float hold = smoothstep(0.02, 0.2, feed.z + 0.9 * feed.y) * (1.0 - open);
      float draw = min(1.0, abs(feed.w) * 2.5) * (1.0 - open);
      float tuck = smoothstep(0.3, 0.85, effort) * (1.0 - open) * (1.0 - hold) * (1.0 - draw);
      float squeeze = hold * 0.1 * sin(feed.y * 9.0);
      hip = 0.035 * idle - 0.12 * open - 0.72 * hold + 0.3 * draw - 0.5 * tuck;
      knee = 0.05 * idle + 0.78 * open - (1.45 + squeeze) * hold - 0.85 * draw - 1.9 * tuck;
      ankle = 0.3 * open - 0.25 * hold - 0.3 * tuck;
      // 左右のすねが、重ならずに互い違いに組む
      lift = 0.1 * open + (0.05 + 0.07 * side) * (hold + tuck);
    } else {
      // 左右を互い違いに漕ぐ。同じ側でも、中の脚と後ろの脚は逆に動く
      vec2 stroke = strokeAt(phase * ${num(0.4 / (Math.PI * 2))} + 0.25 * side + 0.5 * step(1.5, rig.y), 0.45);
      float reach = swim * mix(0.62, 1.0, effort) * (1.0 - 0.45 * max(0.0, move.z * side));
      float push = max(0.0, stroke.y) * swim, pull = max(0.0, -stroke.y) * swim;
      hip = reach * (0.1 - 0.45 * stroke.x) + 0.03 * idle;
      knee = reach * (0.22 - 0.42 * stroke.x) + 0.03 * idle;
      ankle = 0.5 * pull - 0.12 * push;
      lift = reach * 0.1 * stroke.y;
      if (part(rig, ${num(PIECE.fringe)})) {
        vec3 along = normalize(rig.z > ${num(JOINT.tibia + 0.5)} ? TOE[leg] - ANKLE[leg] : ANKLE[leg] - KNEE[leg]) * mirror;
        furl(p, aTint, along, side, mix(0.3, 1.0 - smoothstep(0.0, 0.45, push), swim));
      }
    }
    if (rig.z > ${num(JOINT.tibia + 0.5)}) hinge(p, n, ANKLE[leg] * mirror, UP, side * ankle);
    if (rig.z > ${num(JOINT.femur + 0.5)}) hinge(p, n, KNEE[leg] * mirror, UP, side * knee);
    if (rig.z > ${num(JOINT.coxa + 0.5)}) {
      hinge(p, n, HIP[leg] * mirror, UP, side * hip);
      hinge(p, n, HIP[leg] * mirror, vec3(1.0, 0.0, 0.0), -lift);
    }
  } else if (part(rig, ${num(PIECE.beak)})) {
    // ふだんはのどの下へ畳んだ口吻を、前へ差し出す
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), -1.35 * feed.y - 0.03 * sin(phase * 0.23));
  } else if (part(rig, ${num(PIECE.siphon)})) {
    hinge(p, n, base, UP, side * 0.05 * (1.0 + sin(phase * 0.15)));
  }
  // 漕ぐたびに体が左右へ揺れ、曲がるときは内へ傾く
  hinge(p, n, vec3(0.0), UP, swim * 0.03 * sin(phase * 0.4 + 0.6));
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), -0.2 * move.z * swim + 0.012 * sin(phase * 0.17));
}`;

const SURFACE = /* glsl */ `
${DRAWING}
/** 縁までの横の隔たり。vTint.r は、その位置での体の横の張り出し */
float hem(vec3 at) { return vTint.r - abs(at.x); }
/** 枯れ葉のような、大小2種類のむら。0〜1 */
float mottle(vec3 at) { return 0.4 * cloud(spread(at) * vec2(24.0, 32.0)) + 0.6 * cloud(spread(at) * vec2(95.0, 140.0) + 4.0); }
vec3 bark(vec3 at, float dress) {
  float m = mottle(at);
  vec3 color = mix(${rgb(0x1f1104)}, ${rgb(0x573711)}, smoothstep(0.24, 0.74, m));
  return mix(color, mix(${rgb(0x402709)}, ${rgb(0x91662a)}, smoothstep(0.24, 0.74, m)), dress);
}

/** 翅の合わせ目。小楯板の脇から真ん中へ寄り、交わってから膜の縁として開く、X の字 */
float crossing(vec2 q, float wide) {
  float before = ridge((q.y - 0.158 * (0.5 - q.x) / 0.25) * 0.85, 0.0026 * wide) * (1.0 - past(0.498, 0.004, q.x));
  float after = ridge((q.y - 0.205 * pow(max(0.0, (q.x - 0.5) / 0.17), 0.8)) * 0.7, 0.0026 * wide) * past(0.5, 0.004, q.x);
  float middle = ridge(q.y, 0.0018 * wide) * past(${num(SCUTUM_END)}, 0.004, q.x) * (1.0 - past(0.5, 0.004, q.x));
  return max(before, max(after, middle));
}
/** 翅の先の膜の中か */
float film(vec2 q) { return smoothstep(-0.003, 0.003, 0.205 * pow(max(0.0, (q.x - 0.5) / 0.17), 0.8) - q.y) * past(0.5, 0.004, q.x); }
/** 膜に広がる脈 */
float veins(vec2 q) {
  float fan = atan(q.y, max(0.01, q.x - 0.44)) * 13.0 + noise(q * 30.0) * 0.7;
  float cross_ = q.x * 30.0 + noise(q * 22.0 + 7.0) * 1.6 + hash(vec2(floor(fan), 2.0)) * 4.0;
  return max(smoothstep(0.38, 0.47, abs(fract(fan) - 0.5)), 0.7 * smoothstep(0.42, 0.48, abs(fract(cross_) - 0.5)) * past(0.72, 0.05, q.x));
}
vec3 wingColor(vec3 at, float dress) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float gap = hem(at), inside = film(q);
  vec3 color = bark(at, dress);
  color = mix(color, color * vec3(0.62, 0.55, 0.5), inside * 0.85);
  color = mix(color, ${rgb(0x7d5a30)}, veins(q) * inside * 0.45 * calm(at, 0.006));
  // 革のような前の部分には、脈に沿って濃い筋が流れる
  float streak = cloud(vec2(q.x * 12.0 - q.y * 10.0, q.y * 60.0 + q.x * 26.0));
  color *= mix(1.0, 0.7 + 0.55 * streak, 1.0 - inside);
  color = mix(color, ${rgb(0x20150b)}, smoothstep(0.48, 0.64, streak) * (1.0 - inside) * mix(0.3, 0.85, dress));
  // 合わせ目は、淡い線に陰が添う
  color *= 1.0 - 0.45 * crossing(q, 3.6);
  color = mix(color, ${rgb(0x9c7a44)}, crossing(q, 1.0) * mix(0.6, 0.85, dress));
  // 横の縁は赤みのある淡い褐色で、いちばん外に暗い刻みが並ぶ
  float edge = 1.0 - smoothstep(0.024, 0.03, gap);
  vec3 border = mix(${rgb(0x4e2d10)}, ${rgb(0x855423)}, cloud(vec2(q.x * 40.0, gap * 90.0)));
  color = mix(color, border, edge * 0.85);
  color *= 1.0 - 0.45 * ridge(gap - 0.028, 0.003);
  color = mix(color, ${rgb(0x2a1b0e)}, (1.0 - smoothstep(0.004, 0.007, gap)) * smoothstep(0.35, 0.6, noise(vec2(q.x * 70.0, 1.0))) * 0.7);
  // 胸の下へ潜る所の陰
  return color * mix(0.4, 1.0, smoothstep(${num(SHIELD_END - 0.008)}, ${num(SHIELD_END + 0.022)}, q.x));
}
vec3 scutumColor(vec3 at, vec2 plate, float dress) {
  float t = abs(plate.x * 2.0 - 1.0), s = 0.5 - at.z;
  vec3 color = bark(at, dress) * 0.94;
  color = mix(color, ${rgb(0x20150b)}, (1.0 - smoothstep(0.1, 0.55, t + (cloud(at.xz * 60.0) - 0.5) * 0.5)) * mix(0.35, 0.8, dress) * smoothstep(0.0, 0.3, plate.y));
  color = mix(color, ${rgb(0x9c7a44)}, smoothstep(0.88, 0.96, t) * 0.65);
  return color * mix(0.4, 1.0, smoothstep(${num(SHIELD_END - 0.008)}, ${num(SHIELD_END + 0.022)}, s));
}

/** 胸の背の溝。真ん中の細い線と、後ろ寄りを横切る弧 */
float sulci(vec2 q, float wide) {
  float cross_ = ridge(q.x - 0.178 - 0.9 * q.y * q.y, 0.0028 * wide) * (1.0 - past(0.13, 0.01, q.y));
  float middle = ridge(q.y, 0.0014 * wide) * past(0.085, 0.01, q.x);
  return max(cross_, max(middle * 0.8, 0.8 * ridge(length((q - vec2(0.125, 0.035)) * vec2(1.0, 0.7)) - 0.009, 0.0022 * wide)));
}
vec3 shieldColor(vec3 at, vec2 plate, float dress) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float gap = hem(at);
  vec3 color = bark(at, dress) * 1.08;
  // 若い成虫には、胸の背に濃い縞が縦に2本ある
  float wave = (cloud(q * vec2(30.0, 40.0)) - 0.5) * 0.03;
  float band = 1.0 - smoothstep(0.014, 0.022, abs(q.y - 0.05 - 0.12 * (q.x - 0.1) + wave));
  color = mix(color, ${rgb(0x1c120a)}, band * mix(0.22, 0.85, dress));
  color *= 1.0 - 0.45 * sulci(q, 1.0) - 0.15 * sulci(q, 3.5);
  // 縁は薄く、赤みのある黄褐色に細かい点が散る
  color = mix(color, mix(${rgb(0x5c3613)}, ${rgb(0x95642a)}, cloud(at.xz * 130.0)), (1.0 - smoothstep(0.008, 0.02, gap)) * 0.75);
  // 後ろの縁の、淡い帯
  color = mix(color, ${rgb(0xb08c50)}, smoothstep(0.93, 0.965, plate.y) * 0.55);
  return color * mix(0.45, 1.0, smoothstep(0.0, 0.09, plate.y));
}

float strip(float s) { return mix(${num(STRIP.front)}, ${num(STRIP.back)}, smoothstep(${num(STRIP.from)}, ${num(STRIP.to)}, s)); }
/** 腹の節の中での位置（0〜1）と番号。節の境は、真ん中が前に出た山形 */
vec2 ringAt(vec2 q) { float r = (q.x - 0.475 - 0.42 * max(0.0, q.y - strip(q.x) * 0.6)) / 0.072; return vec2(fract(r), floor(r)); }
/** 下の面の、板の合わせ目 */
float under(vec2 q, float wide) {
  float abdomen = past(0.462, 0.004, q.x);
  vec2 ring = ringAt(q);
  float rings = ridge(min(ring.x, 1.0 - ring.x) * 0.072, 0.0022 * wide) * step(-0.5, ring.x + ring.y) * (1.0 - step(4.5, ring.x + ring.y));
  float lines = max(rings, 0.8 * ridge(q.y - strip(q.x), 0.0022 * wide)) * abdomen;
  // 腹の先の、細長い板
  lines = max(lines, ridge(q.y - 0.052 * (0.985 - q.x) / 0.15, 0.002 * wide) * past(0.84, 0.004, q.x));
  // 胸は3つの節に分かれる。境の線は脚の付け根を避けて曲がり、所々で消える
  float chest = (1.0 - abdomen) * (0.45 + 0.75 * noise(q * vec2(40.0, 60.0)));
  lines = max(lines, ridge(q.x - 0.206 - 0.022 * sin(q.y * 30.0 + 0.6) - 0.3 * q.y, 0.0022 * wide) * chest);
  lines = max(lines, ridge(q.x - 0.338 - 0.75 * q.y + 2.6 * q.y * q.y, 0.0022 * wide) * chest * past(0.055, 0.008, q.y));
  return max(lines, 0.8 * ridge(q.y - 0.112 - 0.02 * sin(q.x * 34.0), 0.0019 * wide) * chest * past(0.225, 0.02, q.x));
}
vec3 bellyColor(vec3 at) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float gap = hem(at), broad = cloud(at.xz * 20.0), fine = cloud(at.xz * 100.0);
  vec3 color = mix(${rgb(0x7a3c14)}, ${rgb(0xb87636)}, broad * 0.6 + fine * 0.4);
  float abdomen = past(0.462, 0.006, q.x);
  // 真ん中の稜は暗く、細かい毛で毛羽立って見える
  float middle = 1.0 - smoothstep(-0.003, 0.003, q.y - strip(q.x));
  color = mix(color, mix(${rgb(0x4e3218)}, ${rgb(0x84592d)}, cloud(vec2(q.x * 30.0, at.x * 150.0))), middle * past(0.478, 0.016, q.x) * 0.75);
  // 縁に沿って、節ごとに途切れる黄褐色の帯。その外は暗い
  float band = smoothstep(0.021, 0.025, gap) * (1.0 - smoothstep(0.037, 0.042, gap));
  color = mix(color, ${rgb(0xe8ae58)}, band * abdomen * smoothstep(0.04, 0.12, ringAt(q).x) * (1.0 - past(0.9, 0.03, q.x)) * 0.85);
  color = mix(color, mix(${rgb(0x4f3319)}, ${rgb(0x9a6c38)}, fine), (1.0 - smoothstep(0.018, 0.022, gap)) * abdomen * 0.8);
  color = mix(color, ${rgb(0xb06a30)}, (1.0 - smoothstep(0.01, 0.03, gap)) * (1.0 - past(0.24, 0.01, q.x)) * 0.6);
  // 下からは水面を背にして見られるので、陰に沈まないよう明るめにする
  color *= mix(1.0, 1.65, smoothstep(0.0, 0.08, gap));
  // 胸の真ん中と脚の付け根の周りは、細かい毛で淡く曇る
  color = mix(color, ${rgb(0xc9a566)}, (1.0 - abdomen) * smoothstep(0.4, 0.7, cloud(at.xz * vec2(60.0, 45.0) + 6.0)) * (1.0 - smoothstep(0.07, 0.13, q.y)) * 0.55);
  color *= 1.0 - 0.72 * under(q, 1.0) - 0.18 * under(q, 4.0);
  float socket = min(gapTo(q, vec2(0.175, 0.028), vec2(0.1, 0.056)), min(gapTo(q, vec2(0.318, 0.016), vec2(0.28, 0.066)), gapTo(q, vec2(0.468, 0.018), vec2(0.438, 0.07))));
  color *= mix(0.4, 1.0, smoothstep(0.016, 0.044, socket));
  return color * mix(0.4, 1.0, smoothstep(0.05, 0.12, q.x));
}

vec3 headColor(vec3 at, vec2 plate, float dress) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float below = smoothstep(0.1, 0.5, cos(plate.x * 6.28318));
  vec3 color = bark(at, dress) * 1.1;
  // 目の間の淡い稜と、口先の淡い板
  color = mix(color, ${rgb(0x94713e)}, ridge(q.y, 0.005) * 0.6 * (1.0 - below));
  color = mix(color, ${rgb(0x9a6d34)}, (1.0 - smoothstep(0.004, 0.016, q.x)) * 0.7);
  color = mix(color, mix(${rgb(0x7a5029)}, ${rgb(0xb98848)}, mottle(at)) * 1.3, below);
  // 目の縁の陰
  vec3 d = vec3(q.y, at.yz) - ${vec(EYE)};
  float eye = length(vec3(d.x + 0.42 * d.z, d.y + 0.25 * d.z, d.z) / vec3(0.023, 0.0235, 0.036));
  return color * mix(0.35, 1.0, smoothstep(1.0, 1.25, eye)) * mix(0.4, 1.0, 1.0 - smoothstep(0.055, 0.08, q.x));
}

vec3 legColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float v = plate.y, turn = plate.x * 6.28318, fine = cloud(vec2(v * 14.0, plate.x * 7.0) + rig.yz * 7.0);
  vec3 wood = mix(${rgb(0x2f1b09)}, ${rgb(0x6c4519)}, fine), pale = mix(${rgb(0x5a3610)}, ${rgb(0x865825)}, fine), dark = ${rgb(0x20130a)};
  float ends = max(1.0 - smoothstep(0.0, 0.07, v), smoothstep(0.94, 1.0, v));
  // 下からの照り返しでは色が沈むので、下の面を少し明るくする
  float lit = mix(1.0, 1.35, smoothstep(0.0, -0.7, sin(turn)));
  if (rig.z < 0.5) return mix(wood, pale, 0.55) * lit * 1.1 * mix(0.5, 1.0, smoothstep(0.0, 0.3, v)) * (1.0 - 0.45 * ridge(v - (rig.y < 0.5 ? 0.75 : 0.66), 0.035));
  if (rig.y < 0.5) {
    if (rig.z < 1.5) {
      // 鎌の腿。前の縁に、すねを受ける溝が走り、その両脇は赤みを帯びる
      float inner = cos(turn) * rig.w;
      vec3 color = mix(wood, pale, 0.25 + 0.3 * smoothstep(0.2, -0.8, sin(turn)));
      color = mix(color, ${rgb(0xc07c36)}, ridge(abs(inner) - 0.8, 0.22) * 0.5);
      color = mix(color, dark, ridge(sin(turn) - 0.55, 0.14) * smoothstep(0.08, 0.2, v) * (1.0 - smoothstep(0.8, 0.94, v)) * mix(0.45, 0.8, dress));
      color = mix(color, dark, smoothstep(0.5, 0.75, cloud(vec2(v * 26.0, plate.x * 12.0) + 3.0)) * 0.4);
      return color * lit * (1.0 - 0.5 * ends);
    }
    if (rig.z < 2.5) return mix(mix(wood, pale, 0.35), dark, ridge(v - 0.55, 0.12) * 0.45) * lit * (1.0 - 0.5 * ends);
    return mix(wood, dark, 0.2 + 0.5 * v) * lit * (1.0 - 0.6 * max(ridge(v - 0.33, 0.03), ridge(v - 0.68, 0.03)));
  }
  // 中と後ろの脚は、淡い地に濃い輪がまだらに入る
  float rings = rig.z < 1.5 ? max(ridge(v - 0.42, 0.1), ridge(v - 0.78, 0.08)) : rig.z < 2.5 ? max(ridge(v - 0.3, 0.11), ridge(v - 0.7, 0.1)) : 0.6;
  vec3 color = mix(pale, mix(dark, wood, 0.35), smoothstep(0.35, 0.8, rings + (fine - 0.5) * 0.7) * 0.6);
  return color * lit * (1.0 - 0.45 * ends);
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (part(rig, ${num(PIECE.wing)})) return vec4(wingColor(at, dress), 1.0);
  if (part(rig, ${num(PIECE.shield)})) return vec4(shieldColor(at, plate, dress), 1.0);
  if (part(rig, ${num(PIECE.scutum)})) return vec4(scutumColor(at, plate, dress), 1.0);
  if (part(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at), 1.0);
  if (part(rig, ${num(PIECE.head)})) return vec4(headColor(at, plate, dress), 1.0);
  if (part(rig, ${num(PIECE.leg)})) return vec4(legColor(at, rig, plate, dress), 1.0);
  if (part(rig, ${num(PIECE.fringe)})) return vec4(mix(${rgb(0x7a5228)}, ${rgb(0xcfa468)}, plate.x), hairs(plate, 34.0));
  if (part(rig, ${num(PIECE.claw)})) return vec4(mix(${rgb(0x4a2a15)}, ${rgb(0x0d0805)}, smoothstep(0.1, 0.6, plate.y)), 1.0);
  if (part(rig, ${num(PIECE.siphon)})) return vec4(mix(${rgb(0x3b2813)}, ${rgb(0x8a6233)}, cloud(plate * vec2(6.0, 9.0))), 1.0);
  if (part(rig, ${num(PIECE.beak)})) {
    // 口吻は黄褐色で、節の境と先が黒い
    vec3 color = mix(${rgb(0xb97a38)}, ${rgb(0xe3ad62)}, cloud(plate * vec2(7.0, 12.0)));
    color = mix(color, ${rgb(0x1a0f08)}, max(max(ridge(rig.z - 0.4, 0.02), ridge(rig.z - 0.8, 0.02)) * 0.8, smoothstep(0.84, 0.95, rig.z)));
    return vec4(color * 1.25 * mix(0.5, 1.0, smoothstep(0.0, 0.12, rig.z)), 1.0);
  }
  // 目は黒く、上の縁だけ褐色がかる
  return vec4(mix(${rgb(0x070504)}, ${rgb(0x3a2a1c)}, smoothstep(0.35, 0.95, sin(plate.x * 6.28318) * sin(plate.y * 3.14159)) * 0.7), 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(PIECE.eye)})) return vec2(0.3, 0.0);
  if (part(rig, ${num(PIECE.fringe)})) return vec2(0.6, 0.8);
  if (part(rig, ${num(PIECE.wing)})) return vec2(mix(0.62, 0.42, film(vec2(0.5 - at.z, abs(at.x)))), 0.05);
  if (part(rig, ${num(PIECE.shield)}) || part(rig, ${num(PIECE.scutum)})) return vec2(0.62, 0.0);
  return vec2(0.46, 0.1);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  vec2 q = vec2(0.5 - at.z, abs(at.x));
  float grain = (cloud(spread(at) * 130.0) - 0.5) * calm(at, 0.006);
  if (part(rig, ${num(PIECE.wing)})) return 0.0012 * grain - 0.0016 * crossing(q, 2.2) + 0.0006 * veins(q) * film(q) * calm(at, 0.006);
  if (part(rig, ${num(PIECE.shield)})) return 0.0022 * grain - 0.0026 * sulci(q, 2.0);
  if (part(rig, ${num(PIECE.scutum)})) return 0.0016 * grain;
  if (part(rig, ${num(PIECE.belly)})) return 0.0008 * grain - 0.0018 * under(q, 1.8);
  if (part(rig, ${num(PIECE.leg)})) return 0.0008 * grain;
  return 0.0;
}`;

export const TAGAME: ShellPlan = {
  key: 'tagame',
  build,
  motion: MOTION,
  surface: SURFACE,
  // 約3割が、縞の濃い若い成虫
  look: (_, quirk) => ({ dress: quirk < 0.3 ? 1 : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
