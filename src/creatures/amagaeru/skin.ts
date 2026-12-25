import { type Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { buildFrog, knots, PART, TREEFROG, type FrogShape } from './form';

/** カエルに共通の動きと、目、口の中、水かきの塗り方。アマガエルの色もここに書く */

const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
const is = (...parts: readonly number[]) => `(${parts.map((part) => `abs(rig.x - ${num(part)}) < 0.5`).join(' || ')})`;

/**
 * 泳ぎと、飛びついて食べる動き。脚の角度は、浮いて休む姿、縮めた姿、伸ばして滑る姿の3つの間を行き来する。
 * どの角度も、作ったときの半分曲げた姿からの差で書く（上から見て、前へ開くほうが正）
 */
export function frogMotion(shape: FrogShape): string {
  const { eye, corner, rim, leg, arm } = shape;
  const [hip, knee, ankle, sole] = knots(leg) as [Vector3, Vector3, Vector3, Vector3];
  const [shoulder, elbow, wrist] = knots(arm) as [Vector3, Vector3, Vector3];
  return /* glsl */ `
const vec3 HIP = ${vec(hip)}, KNEE = ${vec(knee)}, ANKLE = ${vec(ankle)}, SOLE = ${vec(sole)};
const vec3 SHOULDER = ${vec(shoulder)}, ELBOW = ${vec(elbow)}, WRIST = ${vec(wrist)};
const vec3 EYE = ${vec(eye.at)};
const vec3 JAW = vec3(0.0, ${num(rim(corner))}, ${num(0.5 - corner - 0.02)}), NECK = vec3(0.0, 0.0, 0.1);
/** 右の脚で書いた支点と軸を、左では裏返して回す */
void bendAt(inout vec3 p, inout vec3 n, vec3 pivot, vec3 axis, float angle, float side) {
  hinge(p, n, pivot * vec3(side, 1.0, 1.0), axis * vec3(1.0, side, side), angle);
}
const vec3 FORWARD = vec3(0.0, -1.0, 0.0), DROOP = vec3(0.0, 0.0, -1.0);
/** 縮めた割合。gather までかけて縮め、kick の間に一気に伸ばし、あとは伸ばしたまま滑る */
float folding(float beat, float gather, float kick) { return smoothstep(0.0, gather, beat) * (1.0 - smoothstep(gather, gather + kick, beat)); }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  vec3 rest = p;
  float side = rig.w < 0.0 ? -1.0 : 1.0, phase = move.x;
  float coil = smoothstep(0.0, 0.5, abs(feed.w)), swim = smoothstep(0.02, 0.14, move.y), burst = smoothstep(0.35, 0.95, move.y);
  float beat = fract(phase / 22.0), gather = mix(0.42, 0.36, burst), kick = mix(0.17, 0.11, burst);
  // 蹴りは、腿、すね、足先の順に伸びる
  vec3 fold = vec3(folding(beat, gather, kick), folding(beat - 0.02, gather, kick), folding(beat - 0.045, gather, kick));
  fold = mix(mix(fold, vec3(1.0), coil), vec3(0.0), feed.x);
  float push = smoothstep(gather - 0.06, gather + 0.02, beat) * (1.0 - smoothstep(gather + kick * 0.8, gather + kick * 1.7, beat)) * swim;
  float ready = max(swim, max(coil, feed.x)), drift = (1.0 - ready) * (1.0 - 0.6 * coil);
  float sway = sin(phase * 0.21 + side * 0.9), paddle = sin(phase * 0.17 + side * 2.1);
  bool toes = ${is(PART.toe, PART.web, PART.finger)};
  if (${is(PART.hind, PART.toe, PART.web)}) {
    vec4 share = clamp(vec4(rig.y, rig.y - 1.0, rig.y - 2.0, rig.y - 3.0), 0.0, 1.0);
    if (toes) {
      // 水かきは、蹴るときに大きく開き、ほかは閉じている。浮いて休むときは半分開く
      float open = mix(-0.62, 0.32, push);
      open = mix(0.06 + 0.05 * paddle, open, ready);
      bendAt(p, n, SOLE, FORWARD, rig.z * 0.5 * open * ${num((leg.digits.spread * Math.PI) / 180)}, side);
      bendAt(p, n, SOLE, vec3(${num(knots(leg)[3]!.clone().sub(ankle).normalize().z)}, 0.0, ${num(-knots(leg)[3]!.clone().sub(ankle).normalize().x)}), mix(-0.22, -0.1, ready) * share.w, side);
    }
    vec3 bent = mix(vec3(0.1 + 0.05 * sway, 0.12 - 0.08 * sway, -0.2 + 0.1 * paddle), mix(vec3(-1.02, 1.15, -1.18), vec3(0.8, -1.22, 0.72), fold), ready);
    // 足の裏を後ろへ向けて、水を押す
    bendAt(p, n, ANKLE, normalize(SOLE - ANKLE), -(0.95 * push + 0.25 * drift) * share.z, side);
    bendAt(p, n, ANKLE, FORWARD, bent.z * share.z, side);
    bendAt(p, n, KNEE, vec3(-1.0, 0.0, 0.0), (0.24 + 0.06 * paddle) * drift * share.y, side);
    bendAt(p, n, KNEE, FORWARD, bent.y * share.y, side);
    bendAt(p, n, HIP, DROOP, ((0.24 + 0.05 * sway) * drift - 0.05 * ready) * share.x, side);
    bendAt(p, n, HIP, FORWARD, (bent.x + side * move.z * 0.3) * share.x, side);
  } else if (${is(PART.fore, PART.finger)}) {
    vec3 share = clamp(vec3(rig.y, rig.y - 1.0, rig.y - 2.0), 0.0, 1.0);
    float reach = fold.x * mix(1.0, 0.25, burst);
    if (toes) bendAt(p, n, WRIST, FORWARD, rig.z * 0.5 * mix(0.08 * paddle, mix(-0.75, -0.1, reach), ready) * ${num((arm.digits.spread * Math.PI) / 180)}, side);
    // 滑る間は、体の横にそろえて後ろへ流す。縮めるときに、前へ戻して開く
    vec3 bent = mix(vec3(0.06 * sway, 0.22 + 0.08 * paddle, 0.1), mix(vec3(-0.74, -1.02, -0.2), vec3(-0.25, 0.75, 0.15), reach), ready);
    bendAt(p, n, WRIST, DROOP, 0.3 * drift * share.z, side);
    bendAt(p, n, WRIST, FORWARD, bent.z * share.z, side);
    bendAt(p, n, ELBOW, FORWARD, bent.y * share.y, side);
    bendAt(p, n, SHOULDER, DROOP, ((0.1 + 0.05 * sway) * drift - 0.12 * ready) * share.x, side);
    bendAt(p, n, SHOULDER, FORWARD, (bent.x + side * move.z * 0.15) * share.x, side);
  }
  if (!toes) {
    float body = 1.0 - clamp(rig.y, 0.0, 1.0) * float(rig.x < 1.5);
    // のどは、息をするたびに脈打ち、吸い込むときに大きくふくらむ
    float gular = smoothstep(0.36, 0.2, abs(0.5 - rest.z - ${num(corner * 0.72)}) * 2.6) * smoothstep(0.0, 0.05, ${num(rim(corner))} - rest.y) * float(rig.x < 1.5) * body;
    p += n * gular * (0.006 * (1.0 - 0.6 * swim) * sin(phase * 1.9) + 0.034 * feed.y);
    if (${is(PART.lid, PART.eye)}) {
      // 飲み込むときは、目を頭の中へ引っ込めてまぶたを閉じる
      float gulp = smoothstep(0.1, 0.8, feed.z);
      vec3 heart = EYE * vec3(side, 1.0, 1.0);
      float still = ${is(PART.eye)} ? 1.0 : rig.y;
      if (!${is(PART.eye)}) p.y = mix(p.y, heart.y, 0.62 * gulp * still * still);
      p += vec3(-0.28 * side, -0.62, 0.0) * ${num(eye.radius)} * gulp * (${is(PART.eye)} ? 1.35 : still);
    }
    if (${is(PART.tongue)}) {
      // 舌は、下あごの先を支点に裏返って前へ飛び出す
      float flick = smoothstep(0.45, 1.0, feed.x);
      p.z = base.z + (p.z - base.z) * (1.0 + 0.75 * flick - 0.8 * sin(3.1416 * flick));
      hinge(p, n, base, vec3(1.0, 0.0, 0.0), (2.0 + 0.75 * rig.y) * flick);
    }
    float jaw = ${is(PART.tongue)} ? 1.0 : rig.x < 1.5 || ${is(PART.gum)} ? rig.z : 0.0;
    hinge(p, n, JAW, vec3(1.0, 0.0, 0.0), 0.86 * feed.x * jaw);
    // 上あごは、頭ごとわずかに持ち上がる
    hinge(p, n, NECK, vec3(1.0, 0.0, 0.0), -0.24 * feed.x * smoothstep(0.04, 0.26, rest.z) * body);
    hinge(p, n, vec3(0.0), vec3(0.0, 1.0, 0.0), 0.16 * move.z * smoothstep(-0.05, 0.4, rest.z) * body);
  }
}`;
}

/**
 * 肌の塗り。色は種ごとに、次の2つを書いた GLSL で渡す。at は動く前の位置、q は（鼻先からの距離, 高さ, 中心からの隔たり）、
 * tint は（上を向く度合い, 脚に沿った位置, くぼみの暗さ）、limb は脚の番号（0 は胴、1 は後ろ脚、2 は前脚）と、その割合
 * vec3 hide(vec3 at, vec3 q, vec3 tint, vec2 limb, float dress)
 * float grain(vec3 at, vec3 q, vec3 tint, vec2 limb)：表面の高さ
 */
export function frogSurface({ eye, corner, rim }: FrogShape, { hide, iris, webbing }: { readonly hide: string; readonly iris: readonly [bright: number, dark: number]; readonly webbing: readonly [membrane: number, ray: number] }): string {
  return /* glsl */ `
float hash3(vec3 p) { return hash(p.xy + p.z * vec2(37.17, 17.31)); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 near_ = vec4(hash3(i), hash3(i + vec3(1, 0, 0)), hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)));
  vec4 far_ = vec4(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)));
  vec4 mixed = mix(near_, far_, f.z);
  return mix(mix(mixed.x, mixed.y, f.x), mix(mixed.z, mixed.w, f.x), f.y);
}
/** 格子の目が見えないよう、斜めの向きに読む */
float mist(vec3 p) { p = vec3(p.x * 0.8 + p.z * 0.6, p.y * 0.8 - p.x * 0.36 + p.z * 0.48, p.z * 0.64 - p.x * 0.48 - p.y * 0.6); return noise3(p) * 0.62 + noise3(p * 2.1 + 5.3) * 0.38; }
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y, abs(at.x)); }
/** 鼓膜の中心からの隔たり。半径が 1 */
float drumAt(vec3 q, vec2 centre, float radius) { return length((q.xy - centre) * vec2(1.0, 1.08)) / radius; }
float nostril(vec3 q, vec3 spot, float size) { return length((q - spot) * vec3(1.0, 1.2, 1.0)) / size; }
const float LIP[8] = float[8](${Array.from({ length: 8 }, (_, i) => num(rim(i * 0.05))).join(', ')});
/** 口の線の高さ */
float lipAt(float s) { float i = clamp(s / 0.05, 0.0, 6.999); return mix(LIP[int(i)], LIP[int(i) + 1], fract(i)); }
/** 背と腹の色を分ける高さからの隔たり。頭では口の線のすぐ下を通り、脇腹では flank の高さになる */
float dividing(vec3 q, float flank) { return q.y - mix(lipAt(q.x) - 0.006, flank, smoothstep(${num(corner - 0.02)}, ${num(corner + 0.2)}, q.x)); }
/** 腹の面の陰。のどと胸の境のひだと、下腹のくぼみ。水面を背に暗く沈むので、全体を明るめにする */
float underside(vec3 at, vec3 q, vec3 tint, vec2 limb) {
  float wave = (mist(at * 19.0) - 0.5) * 0.03, bulge = q.x + 0.35 * q.z * q.z + wave;
  float fold = 0.12 * ridge(bulge - ${num(corner + 0.09)}, 0.026) + 0.1 * ridge(bulge - ${num(corner + 0.087)}, 0.007) + 0.07 * ridge(bulge - ${num(corner + 0.125)}, 0.016);
  float groin = 0.2 * ridge(q.x - 0.86 + 0.9 * q.z + wave, 0.03) * smoothstep(0.01, 0.06, q.z);
  float grains = mist(at * 95.0) - 0.5;
  // 横へ回り込む面ほど陰らせて、丸みを出す。後ろを向く尻の先は、暗く沈まないよう弱める
  float round_ = mix(1.16, mix(0.42, 0.85, smoothstep(0.86, 0.95, q.x)), smoothstep(0.0, 0.36, tint.r));
  // 左右の胸のふくらみと、その間の浅い溝、丸い腹
  vec2 chest = vec2((q.z - 0.075) / 0.05, (q.x - ${num(corner + 0.165)}) / 0.045), paunch = vec2(q.z / 0.13, (q.x - 0.62) / 0.13);
  round_ += (0.2 * exp(-dot(chest, chest)) - 0.14 * ridge(q.z, 0.022) * ridge(q.x - ${num(corner + 0.17)}, 0.06) + 0.2 * exp(-0.6 * dot(paunch, paunch)) - 0.1) * (1.0 - limb.y);
  return 1.28 * round_ * (1.0 - (fold + groin) * (1.0 - limb.y)) * (1.0 + 0.24 * grains * calm(at, 0.012)) * (0.9 + 0.2 * mist(at * 12.0));
}
/** 背と腹の色を、面の向きで分ける割合。脚と尻では 1、胴では 0 で、胴は高さで分ける */
float byFacing(vec3 q, vec2 limb) { return max(limb.y, smoothstep(0.86, 0.94, q.x)); }
${hide}
vec2 limbOf(vec4 rig, float along) {
  if (${is(PART.hind)}) return vec2(1.0, clamp(rig.y, 0.0, 1.0));
  if (${is(PART.fore)}) return vec2(2.0, max(clamp(rig.y, 0.0, 1.0), smoothstep(0.12, 0.25, along)));
  if (${is(PART.toe)}) return vec2(1.0, 1.0);
  if (${is(PART.finger)}) return vec2(2.0, 1.0);
  return vec2(0.0);
}
/** 金色の虹彩と、横に長い瞳 */
vec3 eyeColor(vec3 at) {
  vec3 d = normalize((at - ${vec(eye.at)} * vec3(sign(at.x), 1.0, 1.0)) * vec3(sign(at.x), 1.0, 1.0));
  const vec3 GAZE = ${vec(eye.gaze)};
  vec3 across = normalize(cross(vec3(0, 1, 0), GAZE)), above = cross(GAZE, across);
  vec2 e = vec2(dot(d, across), dot(d, above));
  float r = length(e), turn = atan(e.y, e.x);
  float threads = noise(vec2(turn * 9.0, r * 13.0)) * 0.35 + noise(vec2(turn * 23.0, r * 31.0)) * 0.65;
  vec3 color = mix(${rgb(iris[1])}, ${rgb(iris[0])}, 0.25 + 0.75 * smoothstep(0.22, 0.72, threads + 0.36 * abs(e.y) - 0.16 * abs(e.x)));
  float pupil = length(e * vec2(1.0, 1.52 + 0.5 * abs(e.x)));
  color = mix(color, ${rgb(iris[0])} * 1.25, ridge(pupil - 0.45, 0.045) * 0.85);
  color = mix(color, vec3(0.006, 0.006, 0.008), 1.0 - smoothstep(0.385, 0.415, pupil));
  return color * mix(1.0, 0.12, smoothstep(0.8, 0.93, r));
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (${is(PART.eye)}) return vec4(eyeColor(at), 1.0);
  if (${is(PART.gum)}) {
    // 口の中は淡い桃色で、のどの奥ほど赤く暗い
    vec3 color = mix(${rgb(0xe0a093)}, ${rgb(0xcb7d75)}, mist(at * 38.0));
    color = mix(color, ${rgb(0x4a1518)}, smoothstep(0.62, 1.0, tint.g));
    return vec4(color * mix(1.0, 0.72, smoothstep(0.8, 1.0, tint.r)), 1.0);
  }
  if (${is(PART.tongue)}) return vec4(mix(${rgb(0xc0605f)}, ${rgb(0xdb8580)}, mist(at * 60.0)), 1.0);
  if (${is(PART.web)}) {
    // 膜は薄く透け、指の間に細い血管が走る
    vec3 color = mix(${rgb(webbing[0])}, ${rgb(webbing[1])}, 0.55 * mist(at * 34.0) + 0.45 * smoothstep(0.22, 0.02, min(plate.x, 1.0 - plate.x)));
    return vec4(color, 0.75);
  }
  vec3 color = hide(at, place(at), tint, limbOf(rig, tint.g), dress);
  if (rig.x < 1.5 && rig.y < 0.02) {
    // 唇の合わせ目
    float lip = abs(plate.x < 0.75 ? plate.x - 0.5 * step(0.25, plate.x) : plate.x - 1.0);
    color *= 1.0 - 0.72 * ridge(lip, 0.0085) * (1.0 - past(${num(corner - 0.004)}, 0.006, plate.y));
  }
  if (${is(PART.lid)}) color *= mix(1.0, 0.42, smoothstep(0.93, 1.0, rig.y));
  return vec4(color * mix(0.5, 1.0, ${is(PART.toe, PART.finger)} ? 1.0 : tint.b), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (${is(PART.eye)}) return vec2(0.07, 0.0);
  if (${is(PART.web)}) return vec2(0.42, 0.7);
  if (${is(PART.gum, PART.tongue)}) return vec2(0.3, 0.15);
  return vec2(0.42, 0.1);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (${is(PART.eye, PART.gum, PART.tongue)}) return 0.0;
  if (${is(PART.web)}) return 0.0008 * noise(plate * vec2(9.0, 4.0));
  return grain(at, place(at), limbOf(rig, 0.0));
}`;
}

const HIDE = /* glsl */ `
const vec2 DRUM = vec2(0.262, 0.022);
/** 鼻の穴から目を通り、鼓膜の後ろを回って脇腹へ下る、黒褐色の筋の中心の高さ */
float maskLine(float s) { return s < 0.17 ? mix(0.032, 0.046, smoothstep(0.03, 0.15, s)) : mix(0.046, -0.02, smoothstep(0.2, 0.4, s)); }
float mask(vec3 q, vec3 at) {
  float ragged = (mist(at * 48.0) - 0.5) * 0.012;
  float half_ = mix(0.0065, 0.026, smoothstep(0.17, 0.27, q.x)) * (1.0 - 0.75 * smoothstep(0.36, 0.52, q.x));
  return (1.0 - smoothstep(-0.0025, 0.0025, abs(q.y - maskLine(q.x)) - half_ - ragged * smoothstep(0.2, 0.3, q.x))) * past(0.035, 0.006, q.x) * (1.0 - past(0.5, 0.05, q.x)) * past(0.06, 0.012, q.z);
}
vec3 hide(vec3 at, vec3 q, vec3 tint, vec2 limb, float dress) {
  float broad = mist(at * 11.0), fine = mist(at * 85.0), speck = noise3(at * 230.0);
  float ragged = (mist(at * 40.0) - 0.5) * 0.2;
  vec3 green = mix(${rgb(0x3f7f16)}, ${rgb(0x76b030)}, 0.65 * broad + 0.35 * fine);
  // 色変わりした灰褐色の姿。背と脚に、暗いまだらが浮かぶ
  vec3 grey = mix(${rgb(0x6f6656)}, ${rgb(0x989079)}, 0.5 * broad + 0.5 * fine);
  float blot = smoothstep(0.5, 0.56, mist(at * vec3(13.0, 9.0, 11.0) + 3.7) + 0.05 * (fine - 0.5));
  float bars = smoothstep(0.1, 0.32, sin(tint.g * 44.0 + 1.0 + 2.0 * broad)) * step(0.05, tint.g);
  grey = mix(grey, ${rgb(0x40392c)}, max(blot * (1.0 - limb.y), bars * limb.y) * 0.8);
  vec3 back = mix(grey, green, dress);
  // 腹は白く、細かい粒が並ぶ。のどは少し黄みを帯びる
  vec3 belly = mix(${rgb(0xe9e6d2)}, ${rgb(0xfdfaf0)}, 0.5 * fine + 0.5 * speck);
  belly = mix(belly, ${rgb(0xe3dfae)}, 0.45 * (1.0 - smoothstep(0.2, 0.34, q.x)));
  belly *= underside(at, q, tint, limb);
  // 胴では脇腹の高さで、脚では上を向くかどうかで、背と腹の色を分ける
  float edge = dividing(q, 0.012) + ragged * 0.06;
  float upper = mix(smoothstep(-0.012, 0.012, edge), smoothstep(0.4, 0.56, tint.r + ragged * 0.4), byFacing(q, limb));
  vec3 side = mix(${rgb(0xb3a184)}, ${rgb(0x8d7a5f)}, smoothstep(0.42, 0.62, mist(at * 36.0)));
  float flank = ridge(edge + 0.02, 0.022) * past(0.3, 0.05, q.x) * (1.0 - past(0.84, 0.05, q.x)) * (1.0 - limb.y);
  belly = mix(belly, side, 0.75 * flank);
  // 腿の裏と、折りたたむと隠れる所は、黄褐色
  belly = mix(belly, ${rgb(0xd9b98a)}, limb.y * smoothstep(0.12, 0.42, tint.r) * 0.75);
  vec3 color = mix(belly, back, upper);
  // 緑の縁の、淡い線と褐色の線。脚の付け根と尻の先では途切れる
  float hem = past(0.28, 0.03, q.x) * (1.0 - 3.6 * limb.y * (1.0 - limb.y)) * (1.0 - past(0.9, 0.03, q.x) * (1.0 - limb.y));
  color = mix(color, ${rgb(0xf0e9c4)}, ridge(mix(edge - 0.002, (tint.r - 0.5) * 0.09, byFacing(q, limb)), 0.0032) * 0.75 * hem);
  color = mix(color, ${rgb(0x6b5236)}, ridge(mix(edge + 0.006, (tint.r - 0.43) * 0.09, byFacing(q, limb)), 0.0028) * 0.6 * hem);
  if (limb.y < 0.9) {
    // 上唇は淡く縁取られる
    float lipward = q.y - lipAt(q.x);
    color = mix(color, ${rgb(0xf1efcf)}, (1.0 - past(0.01, 0.004, lipward)) * past(-0.002, 0.002, lipward) * (1.0 - past(0.26, 0.02, q.x)) * 0.8);
    vec3 dark = mix(${rgb(0x2a1a10)}, ${rgb(0x4d331f)}, fine);
    float band = mask(q, at) * (1.0 - limb.y);
    color = mix(color, ${rgb(0xe9e3b0)}, ridge(q.y - maskLine(q.x) - mix(0.011, 0.031, smoothstep(0.17, 0.27, q.x)), 0.0035) * past(0.05, 0.01, q.x) * (1.0 - past(0.36, 0.04, q.x)) * past(0.07, 0.01, q.z) * 0.6);
    color = mix(color, dark, band);
    float drum = drumAt(q, DRUM, 0.024) + 10.0 * (1.0 - past(0.1, 0.02, q.z));
    color = mix(color, mix(${rgb(0x6a4a2c)}, ${rgb(0x8f6a42)}, fine), 1.0 - smoothstep(0.85, 1.0, drum));
    color = mix(color, ${rgb(0x20140c)}, ridge(drum - 1.04, 0.1) * 0.8);
    color *= mix(0.08, 1.0, smoothstep(0.7, 1.25, nostril(q, vec3(0.034, 0.036, 0.05), 0.0062)));
  }
  // 吸盤は、淡い褐色
  color = mix(color, ${rgb(0xcdb893)}, 0.55 * smoothstep(0.94, 1.0, tint.g));
  color = mix(color, ${rgb(0xd9bfa0)}, (1.0 - smoothstep(0.0, 0.5, tint.b)) * step(0.995, tint.g));
  return color;
}
float grain(vec3 at, vec3 q, vec2 limb) {
  float belly = (1.0 - smoothstep(-0.06, -0.02, q.y)) * (1.0 - limb.y);
  float bumps = mix(mist(at * 190.0) * 0.0006, mist(at * 105.0) * 0.0016, belly) * calm(at, 0.008);
  float drum = drumAt(q, DRUM, 0.024) + 10.0 * (1.0 - past(0.1, 0.02, q.z)) + 10.0 * limb.y;
  return bumps + 0.0022 * ridge(drum - 1.05, 0.16) - 0.003 * (1.0 - smoothstep(0.5, 1.3, nostril(q, vec3(0.034, 0.036, 0.05), 0.0062)));
}`;

export const AMAGAERU: ShellPlan = {
  key: 'amagaeru',
  build: (mold, level) => buildFrog(mold, level, TREEFROG),
  motion: frogMotion(TREEFROG),
  surface: frogSurface(TREEFROG, { hide: HIDE, iris: [0xc99b55, 0x3a2416], webbing: [0xd8c9a4, 0xb49a72] }),
  // 約8割が緑で、残りは灰褐色に色変わりしている
  look: (_, quirk) => ({ dress: quirk < 0.8 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
