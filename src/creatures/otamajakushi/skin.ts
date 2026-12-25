import { MathUtils, type Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { buildTadpole, EYE, FORE, HIND, MOUTH, PART } from './form';

/** オタマジャクシの色と動き。装い（dress）は育ち具合で、0 は脚のない姿、1 は後ろ脚が伸び、前脚も出そろった、カエルになる手前の姿 */

const point = ({ x, y, z }: Vector3) => `vec3(${[x, y, z].map(num).join()})`;
const is = (part: number) => `(abs(rig.x - ${num(part)}) < 0.5)`;

const MOTION = /* glsl */ `
const vec3 HIP = ${point(HIND[0])}, KNEE = ${point(HIND[1])}, HEEL = ${point(HIND[2])};
const vec3 SHOULDER = ${point(FORE[0])}, ELBOW = ${point(FORE[1])};
const vec3 MOUTH = ${point(MOUTH.at)}, FACING = ${point(MOUTH.facing)}, LIFT = vec3(0.0, FACING.z, -FACING.y);
/** 尾を振る大きさ。胴は 0.3 までほとんど曲がらない */
float strength(float effort) { return 0.42 * smoothstep(0.02, 0.22, effort) + 0.72 * smoothstep(0.22, 1.0, effort); }
/** 尾の芯の向き。t は尾の付け根が 0、先が 1 */
float headingAt(float t, vec3 move) {
  float swim = strength(move.y);
  // 止まっているときは、ときどき先だけがゆれる
  float idle = 0.34 * (1.0 - smoothstep(0.02, 0.15, move.y)) * smoothstep(-0.5, 0.9, sin(move.x * 0.13)) * t * t;
  return swim * t * (1.5 - 0.5 * t) * sin(move.x * 1.3 - t * 4.6) + idle * sin(move.x * 0.5 - t * 2.5) + move.z * 0.95 * t;
}
/** 体に沿った位置 s にある点を、尾の曲がりに乗せる */
void ride(inout vec3 p, inout vec3 n, float s, vec3 move) {
  const float ROOT = 0.3;
  float reach = max(0.0, s - ROOT);
  vec3 spot = vec3(0.0, 0.0, 0.5 - min(s, ROOT));
  for (float i = 0.5; i < 6.0; i++) {
    float lean = headingAt(reach * i / 6.0 / (1.0 - ROOT), move);
    spot += vec3(sin(lean), 0.0, -cos(lean)) * reach / 6.0;
  }
  float lean = headingAt(reach / (1.0 - ROOT), move);
  hinge(p, n, vec3(0.0, p.y, 0.5 - s), vec3(0, 1, 0), -lean);
  p += spot - vec3(0.0, 0.0, 0.5 - s);
}
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  const vec3 Y = vec3(0, 1, 0), X = vec3(1, 0, 0);
  float side = rig.w < 0.0 ? -1.0 : 1.0;
  float grown = look.x, late = smoothstep(0.55, 1.0, grown), burst = smoothstep(0.15, 0.7, move.y);
  // 水を吸って吐く、口とのどの動き
  float pump = sin(move.x * 0.7);
  float s = rig.y;
  if (${is(PART.skin)}) {
    p.y -= (0.0035 * pump + 0.0015) * rig.w;
    // 脚が生えそろうと、腹が細って腰がくびれる
    p.x *= 1.0 - 0.13 * late * smoothstep(0.16, 0.3, s) * (1.0 - smoothstep(0.36, 0.46, s));
    p.y *= 1.0 - 0.14 * late * smoothstep(0.16, 0.26, s) * (1.0 - smoothstep(0.33, 0.42, s)) * step(p.y, 0.0);
  } else if (${is(PART.fin)}) {
    // 膜は、脚が生えると低くなる。縁は芯に遅れてなびく
    p.y *= 1.0 - 0.26 * late * rig.z;
    p.x -= 0.014 * strength(move.y) * rig.z * rig.z * cos(move.x * 1.3 - s * 6.6) * smoothstep(0.3, 0.6, s) * (1.0 - smoothstep(0.8, 1.0, s));
  } else if (${is(PART.eye)}) {
    p += vec3(0.0, 0.004, 0.0) * late;
    s = 0.0;
  } else if (${is(PART.lips)}) {
    // 吸い込むと、口が縦に開いて真ん中が奥へ引っ込む
    p += LIFT * dot(p - MOUTH, LIFT) * 0.13 * pump - FACING * 0.0013 * (1.0 - rig.z) * pump;
    s = 0.0;
  } else {
    bool hind = ${is(PART.hind)} || (${is(PART.web)} && abs(rig.w) < 1.5);
    vec3 flip = vec3(side, 1.0, 1.0);
    vec3 root = (hind ? HIP : SHOULDER) * flip;
    vec3 share = clamp(vec3(rig.y, rig.y - 1.0, rig.y - 2.0), 0.0, 1.0);
    float tread = sin(move.x * 0.35 + side * 1.3);
    if (hind) {
      // 泳ぐときは、尾に沿わせて後ろへ流す。生えはじめの短い脚も、後ろを向く
      float trail = max(0.85 * burst, 0.7 * (1.0 - smoothstep(0.1, 0.6, grown)));
      hinge(p, n, HEEL * flip, Y, side * (0.45 * trail + 0.12 * tread) * share.z);
      hinge(p, n, KNEE * flip, Y, side * (-1.05 * trail - 0.1 * tread) * share.y);
      hinge(p, n, root, Y, side * (0.95 * trail + 0.07 * tread) * share.x);
      hinge(p, n, root, X, -0.3 * trail * share.x);
    } else {
      hinge(p, n, ELBOW * flip, Y, side * (0.8 * burst + 0.12 * tread) * share.y);
      hinge(p, n, root, Y, side * (0.55 * burst + 0.08 * tread) * share.x);
    }
    // 生える前は、胴の中の付け根へ縮んでいる
    float size = hind ? pow(clamp((grown - 0.03) / 0.92, 0.0, 1.0), 0.8) : smoothstep(0.78, 1.0, grown);
    p = root + (p - root) * size;
    s = hind ? 0.37 : 0.0;
  }
  if (s > 0.0) ride(p, n, s, move);
  // 尾を振る反動で、頭が反対へわずかに振れる
  float swim = strength(move.y);
  hinge(p, n, vec3(0.0, 0.0, 0.22), Y, 0.17 * swim * swim * sin(move.x * 1.3 - 0.5) + 0.1 * move.z);
}`;

/** 立体の中のむらと粒。体の表面で切り出すので、模様に継ぎ目がない */
export const LUMPS = /* glsl */ `
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.1377)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0, 1);
  return mix(
    mix(mix(hash3(i), hash3(i + o.yxx), f.x), mix(hash3(i + o.xyx), hash3(i + o.yyx), f.x), f.y),
    mix(mix(hash3(i + o.xxy), hash3(i + o.yxy), f.x), mix(hash3(i + o.xyy), hash3(i + o.yyy), f.x), f.y), f.z);
}
float lumps(vec3 p) { return noise3(p) * 0.6 + noise3(p * 2.1 + 3.0) * 0.4; }
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
/** 散らばる粒。size は粒の半径、share は粒のある割合 */
float grains(vec3 p, float size, float share) {
  vec3 cell = floor(p);
  vec3 centre = cell + 0.5 + (vec3(hash3(cell + 5.1), hash3(cell + 9.7), hash3(cell + 2.3)) - 0.5) * (1.0 - size * 1.6);
  float wide = size * mix(0.55, 1.0, hash3(cell + 7.9));
  return step(hash3(cell), share) * (1.0 - smoothstep(wide * 0.6, wide, length(p - centre)));
}
`;

const SURFACE = LUMPS + /* glsl */ `
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 腹に透ける、渦を巻いた腸。x は管の丸み（真ん中が 1）、y は見える割合 */
vec2 gut(vec3 at, float rise) {
  vec2 b = vec2(at.x + 0.006, 0.5 - at.z - 0.243) / vec2(0.086, 0.09);
  float r = length(b);
  float turn = fract(r * 3.3 - atan(b.y, b.x) / 6.2832 + 0.3 * (noise(b * 2.2 + 4.0) - 0.5));
  return vec2(1.0 - pow(abs(2.0 * turn - 1.0), 2.0), smoothstep(-0.3, -0.62, rise) * (1.0 - smoothstep(0.72, 1.02, r + 0.25 * (lumps(at * 40.0) - 0.5))));
}
/** 左の横にだけある噴水孔。後ろ上を向いた短い管で、x は管、y は先の穴 */
vec2 spiracle(vec3 at) {
  if (at.x < 0.0) return vec2(0.0);
  vec2 d = vec2(0.5 - at.z - 0.24, at.y + 0.028);
  d = vec2(dot(d, vec2(0.94, 0.34)), dot(d, vec2(-0.34, 0.94)));
  return vec2(1.0 - smoothstep(0.6, 1.0, length(d / vec2(0.021, 0.0095))), 1.0 - smoothstep(0.6, 1.0, length((d - vec2(0.0165, 0.0)) / vec2(0.0034, 0.0046))));
}
/** 瞳は丸く、金色の細い輪が囲む。d は目の中心からの向き */
vec3 iris(vec3 d, float flecks) {
  float r = acos(clamp(dot(d, normalize(vec3(0.86, 0.36, 0.3))), -1.0, 1.0));
  vec3 color = mix(${rgb(0x4a3a1c)}, ${rgb(0xc79a45)}, flecks);
  color = mix(${rgb(0xe8c069)}, color, smoothstep(0.52, 0.68, r));
  color = mix(${rgb(0x050505)}, color, smoothstep(0.42, 0.5, r));
  return mix(color, ${rgb(0x1f1a10)}, smoothstep(1.02, 1.2, r));
}
/** 脚の色。淡い地に、暗い帯が並ぶ */
vec3 limbColor(vec3 at, vec4 rig, float light) {
  float bars = smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(rig.y * 9.5 + 4.0 * lumps(at * 40.0)));
  vec3 color = mix(${rgb(0x82713f)}, ${rgb(0x3b321c)}, bars * light * step(rig.y, 3.4));
  return mix(${rgb(0xdccda0)}, color, smoothstep(-0.85, 0.1, light * 2.0 - 1.0));
}
vec3 skinColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z, rise = -cos(plate.x * 6.2832);
  float tail = smoothstep(0.33, 0.45, s), young = 1.0 - smoothstep(0.12, 0.26, vGrown);
  float broad = lumps(at * 24.0), fine_ = lumps(at * 85.0);
  // 背は黒褐色で、横へ向かってオリーブ色になる
  vec3 color = mix(${rgb(0x5c5029)}, ${rgb(0x30260f)}, smoothstep(-0.35, 0.6, rise + (broad - 0.5) * 1.3));
  color = mix(color, ${rgb(0x5f5a2c)}, 0.55 * dress * smoothstep(0.35, 0.65, broad));
  // 尾の芯は淡く、上半分に暗いまだらが並ぶ
  vec3 meat = mix(${rgb(0x94814f)}, ${rgb(0x4c4127)}, smoothstep(0.4, 0.66, 0.55 * fine_ + 0.45 * lumps(at * 46.0) + 0.17 * rise) * 0.85);
  float chevron = ridge(fract(s * 30.0 + 0.55 * abs(rise)) - 0.5, 0.14) * calm(at, 0.02);
  color = mix(color, meat * (1.0 - 0.22 * chevron), tail);
  // 腹は、銀色を帯びた淡い皮。奥に腸が透ける
  float belly = smoothstep(-0.26, -0.68, rise + (broad - 0.5) * 0.4) * (1.0 - tail) * smoothstep(0.03, 0.09, s);
  vec3 pale = mix(${rgb(0xd6c48e)}, ${rgb(0xf6e8bc)}, max(0.7 * dress, smoothstep(0.25, 0.7, fine_)));
  // のどは薄く、えらと心臓の赤みが透ける
  float gills = ridge(length(vec2(abs(at.x) - 0.045, s - 0.142) / vec2(1.0, 1.25)), 0.022) + 0.75 * ridge(length(vec2(at.x, s - 0.163)), 0.013);
  pale = mix(pale, ${rgb(0xa8977a)}, 0.5 * (1.0 - smoothstep(0.09, 0.17, s)));
  pale = mix(pale, ${rgb(0xb2553f)}, min(0.75, gills * 0.7) * (1.0 - 0.6 * dress));
  vec2 coil = gut(at, rise);
  vec3 bowel = mix(${rgb(0x5a4a2c)}, ${rgb(0xab965e)}, smoothstep(0.05, 0.75, coil.x + (fine_ - 0.5) * 0.5));
  pale = mix(pale, bowel, coil.y * mix(0.72, 0.14, dress) * mix(1.0, 0.72, broad));
  color = mix(color, pale, belly * mix(1.0, 0.75, young));
  // 金色の細かい斑。背にはまばらに、横と腹の縁には密に散る
  float cluster = smoothstep(0.32, 0.68, lumps(at * 17.0 + 4.0)) * mix(1.0, 0.45, smoothstep(0.0, 0.8, rise));
  vec3 bent = (noise3(at * 290.0) - 0.5) * vec3(1.1, -0.9, 0.8);
  float dust = grains(at * 165.0 + bent, 0.47, 0.25 + 0.65 * cluster) + 0.8 * grains(at * 92.0 + 11.0 + 0.6 * bent, 0.38, 0.5 * cluster);
  float gold = mix(0.08 + 0.16 * cluster, min(1.0, dust), calm(at, 0.0065)) * (1.0 - 0.75 * tail) * (1.0 - 0.55 * coil.y);
  color = mix(color, mix(${rgb(0xc39a4a)}, ${rgb(0xf0dca0)}, belly), gold * 0.7);
  // カエルになる前には、背の真ん中と両脇に淡い線が見えてくる
  float lines = ridge(at.x, 0.0055) + 0.7 * ridge(plate.x * 2.0 - 1.0 - 0.23 * sign(at.x) , 0.02);
  color = mix(color, ${rgb(0xa99c58)}, min(1.0, lines) * 0.7 * smoothstep(0.5, 1.0, dress) * smoothstep(0.3, 0.7, rise) * smoothstep(0.05, 0.1, s) * (1.0 - smoothstep(0.36, 0.5, s)));
  color = mix(color, ${rgb(0x15120b)}, 1.0 - smoothstep(0.6, 1.0, length(vec2(abs(at.x) - 0.022, s - 0.034) / vec2(0.0042, 0.005)) + 10.0 * step(rise, 0.0)));
  vec2 vent = spiracle(at);
  color = mix(color, ${rgb(0xa39265)}, vent.x * 0.6);
  color = mix(color, ${rgb(0x2a2214)}, vent.y * 0.85);
  // 目の球を省く細かさでも、目に見えるように描いておく
  vec3 d = (at - ${point(EYE)} * vec3(sign(at.x), 1.0, 1.0)) * vec3(sign(at.x), 1.0, 1.0);
  float socket = length(d) / 0.027;
  color *= 1.0 - 0.45 * ridge(socket - 1.05, 0.3);
  color = mix(iris(normalize(d + vec3(0.012, 0.004, 0.0)), 0.6), color, smoothstep(0.78, 1.0, socket));
  // 生まれたては、ほとんど黒い
  return mix(color, color * ${rgb(0x8a8478)}, young);
}
/** 口の円盤の上の位置。端が 1 で、y は上が正 */
vec2 discAt(vec4 rig, vec2 plate) { return vec2(sin(plate.x * 6.2832), cos(plate.x * 6.2832)) * rig.z; }
/** 黒いくちばし。上は弓なり、下は V の字で、上下からかみ合う。x はくちばし、y はその間の口の中 */
vec2 beak(vec2 q) {
  float x = abs(q.x) / 0.46;
  float top = 0.1 + 0.27 * (1.0 - x * x), low = -0.1 - 0.29 * (1.0 - x);
  float inner = 0.09 * (1.0 - x);
  float whole = (1.0 - past(top, 0.025, q.y)) * past(low, 0.025, q.y) * (1.0 - past(1.0, 0.05, x));
  float open = (1.0 - past(inner, 0.02, q.y)) * past(-inner, 0.02, q.y) * (1.0 - past(0.9, 0.05, x));
  return vec2(whole * (1.0 - open), open);
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z;
  if (part(rig, ${num(PART.eye)})) return vec4(iris(normalize((at - ${point(EYE)} * vec3(sign(at.x), 1.0, 1.0)) * vec3(sign(at.x), 1.0, 1.0)), smoothstep(0.35, 0.7, lumps(at * 260.0))), 1.0);
  if (part(rig, ${num(PART.fin)})) {
    float v = rig.z;
    // 枝分かれする細い血管と、散らばる暗い斑。付け根は芯の色から引き継ぐ
    vec2 q = vec2(s * 46.0 - v * 7.0, v * 6.0 + s * 9.0);
    float vein = ridge(noise(q) - 0.5, 0.05) + 0.6 * ridge(noise(q * 2.3 + 5.0) - 0.5, 0.06);
    float blot = grains(vec3(s * 60.0 + at.y * 90.0, at.y * 70.0 - s * 80.0, rig.w * 3.0), 0.45, 0.42) + smoothstep(0.63, 0.75, lumps(vec3(s * 50.0 + at.y * 60.0, at.y * 55.0 - s * 40.0, 3.0)));
    float seen = calm(at, 0.02);
    vec3 color = mix(${rgb(0xbcae7c)}, ${rgb(0x55492b)}, min(1.0, (blot * 0.72 + vein * 0.35) * seen + 0.2 * (1.0 - seen)));
    color = mix(color, ${rgb(0x75663f)}, 1.0 - smoothstep(0.0, 0.3, v));
    // 縁のほうから見た膜は、水面を映して白い線になるので、ほとんど消す
    float thin = fwidth(at.y) / (fwidth(s) + 1e-5);
    return vec4(color, thin > 5.0 ? 0.25 : v < 0.12 || max(blot, vein) * seen > 0.55 ? 0.75 : 0.5);
  }
  if (part(rig, ${num(PART.lips)})) {
    vec2 q = discAt(rig, plate);
    // 黒い角質の歯が、上に2列、下に3列並ぶ。突起は淡い
    float rows = ridge(q.y - 0.68 + 0.42 * q.x * q.x, 0.035) + ridge(q.y - 0.47 + 0.3 * q.x * q.x, 0.03) * smoothstep(0.14, 0.2, abs(q.x))
      + ridge(q.y + 0.46 - 0.2 * q.x * q.x, 0.03) + ridge(q.y + 0.6 - 0.25 * q.x * q.x, 0.03) + ridge(q.y + 0.74 - 0.35 * q.x * q.x, 0.028);
    rows *= (1.0 - smoothstep(0.5, 0.72, abs(q.x))) * (0.8 + 0.2 * sin(q.x * 170.0)) * 0.85;
    vec3 color = mix(${rgb(0x8a7452)}, ${rgb(0xa08d62)}, smoothstep(0.55, 0.95, rig.z));
    color = mix(color, ${rgb(0x1c140c)}, min(1.0, rows));
    vec2 bill = beak(q);
    color = mix(color, ${rgb(0x5a241c)}, bill.y);
    return vec4(mix(color, ${rgb(0x070605)}, bill.x), 1.0);
  }
  if (part(rig, ${num(PART.web)})) return vec4(mix(${rgb(0x9a8656)}, ${rgb(0x5d5030)}, smoothstep(0.4, 0.7, lumps(at * 60.0))), 0.75);
  if (rig.x > 3.5) return vec4(limbColor(at, rig, 0.5 + 0.5 * sin(plate.x * 6.2832)), 1.0);
  return vec4(skinColor(at, rig, plate, dress), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(PART.eye)})) return vec2(0.08, 0.0);
  if (part(rig, ${num(PART.fin)}) || part(rig, ${num(PART.web)})) return vec2(0.34, 0.65);
  if (part(rig, ${num(PART.lips)})) return vec2(0.62, 0.0);
  return vec2(0.5, 0.08);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(PART.lips)})) return 0.0007 * beak(discAt(rig, plate)).x;
  if (!part(rig, ${num(PART.skin)})) return 0.0;
  float rise = -cos(plate.x * 6.2832);
  vec2 coil = gut(at, rise), vent = spiracle(at);
  return 0.0006 * lumps(at * 90.0) * calm(at, 0.011) + 0.0016 * coil.x * coil.y + 0.0018 * vent.x - 0.0018 * vent.y;
}`;

const { smoothstep } = MathUtils;

export const OTAMAJAKUSHI: ShellPlan = {
  key: 'otamajakushi',
  build: buildTadpole,
  motion: MOTION,
  surface: SURFACE,
  // 3.6cm でカエルになって池を離れるので、その前に脚が生えそろう。早い子と遅い子がいる
  look: (size, quirk) => ({ dress: smoothstep(size, 1.95 + 0.3 * quirk, 3.2 + 0.3 * quirk), tone: 0.88 + 0.24 * ((quirk * 7.31) % 1) }),
};
