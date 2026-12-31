import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ウグイの色と模様。ふだんは背の暗い銀色。春の装いでは、黒い体側を挟んで朱の縦帯が3本走り、頭と背に白い追星が散る */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.145, 0.012, q.x) * past(0.046, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.004; return 0.13 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
/** 頭の骨の線が見える高さ */
float cheekSeen(float y) { return (1.0 - past(0.036, 0.008, y)) * past(-0.05, 0.007, y); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { float d = q.y + 0.002; return smoothstep(0.812, 0.85, q.x + 7.0 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))) * mix(0.62, 1.0, smoothstep(0.05, 0.6, vLevel)); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 鼻の穴。鼻先と目の前縁の、ちょうど中ほど */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0305, 0.0172)), size) + ridge(length(q.xy - vec2(0.0385, 0.0205)), size * 0.9); }
/** 唇の厚み。口角へ向かって細くなる */
float lipWide(float s) { return 0.0064 * sqrt(max(0.0, 1.0 - pow(s / 0.0465, 4.0))); }
/** 上唇。口の線のすぐ上の帯 */
float upperLip(vec4 q) { return past(0.0, 0.0008, overLip(q)) * (1.0 - past(lipWide(q.x), 0.0012, overLip(q))) * past(0.004, 0.002, q.x) * step(q.x, 0.0465); }
/** 下唇 */
float lowerLip(vec4 q) { return past(-0.9 * lipWide(q.x), 0.0012, overLip(q)) * (1.0 - past(0.0, 0.0008, overLip(q))) * step(q.x, 0.0465); }
/** うろこ1枚の中心の、前後の位置と高さ。模様の縁を、うろこの形に切りそろえる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.y + plate.w * size);
}
/** 縁をうろこの形に近づけた高さ */
float stepped(vec4 q, vec4 plate) { return mix(seat(q, plate).y, q.y, 0.35) + (plate.z - 0.5) * 0.004; }
/** 黒い帯の上の縁。ここから上に、1本目の朱の帯が乗る */
float bandTop(float s) { return mix(0.05, 0.026, smoothstep(0.34, 0.8, s)); }
/** 黒い帯の下の縁。尻びれの前で側線まで切れ上がり、そこから後ろは、下の朱の帯が広がる */
float bandFoot(float s) { return mix(-0.036, -0.013, smoothstep(0.5, 0.64, s)); }
/** 下の朱の帯の、下の縁。ここから下は白い腹 */
float redFoot(float s) { return mix(-0.063, -0.0375, smoothstep(0.42, 0.74, s)) + 0.012 * (1.0 - smoothstep(0.2, 0.3, s)); }
/** 体側の黒い帯 */
float band(vec4 q, vec4 plate) {
  float y = stepped(q, plate);
  return past(bandFoot(q.x), 0.0035, y) * (1.0 - past(bandTop(q.x), 0.004, y)) * past(0.012, 0.01, gillGap(q));
}
/** 側線に沿う、細い真ん中の朱の帯。後ろで下の帯に合わさる */
float middleRed(vec4 q, vec4 plate) {
  float d = mix(q.z - plate.w * scaleSize(q.x), q.z, 0.55);
  float wide = mix(0.0062, 0.0036, smoothstep(0.24, 0.6, q.x));
  return (1.0 - smoothstep(wide * 0.6, wide * 1.35, abs(d))) * past(0.01, 0.008, gillGap(q)) * (1.0 - smoothstep(0.6, 0.7, q.x));
}
/** えらぶたの真ん中の、鈍く光る板 */
float cover(vec4 q) { return 1.0 - smoothstep(0.55, 1.15, length((q.xy - vec2(0.157, 0.008)) / vec2(0.022, 0.034))); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.007 - 0.22 * (q.x - 0.016), 0.0022) * past(0.026, 0.006, q.x) * (1.0 - past(0.094, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.106, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00058 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0015) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.001 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.05, 0.01, q.y));
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  // 口の線と、厚い上唇の縁
  float lip = overLip(q);
  h -= 0.0022 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0009 * ridge(lip - lipWide(q.x) - 0.0008, 0.0017) * mouth(q) * past(0.006, 0.003, q.x);
  h -= 0.0009 * nostril(q, 0.0028);
  h -= 0.0006 * ridge(eyeGap(q) - 1.2, 0.09);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.37, mix(0.46, 0.27, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.16, 0.4, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  float bony = headBone(q) * (1.0 - on) * past(0.055, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.76 + 0.24 * plate.z) + bony * 0.85));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.004, 0.0048) * (1.0 - past(0.05, 0.012, q.y));
  shade *= 1.0 - 0.32 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.75 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.28 * ridge(overLip(q) - lipWide(q.x) - 0.0008, 0.0016) * mouth(q) * past(0.006, 0.003, q.x);
  shade *= 1.0 - 0.85 * min(1.0, nostril(q, 0.0026));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xc9c8b6)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, vec4 plate, float deep) {
  float tone = (0.98 + (plate.z - 0.5) * mix(0.07, 0.16, deep)) * mix(1.0 - 0.28 * deep, 1.05, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.46 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は青みのある灰褐色、体側は銀に暗い帯が1本かすみ、腹は白 */
vec3 plainColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.06 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x1c2019)}, ${rgb(0x3e4337)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x9fa79f)}, smoothstep(0.2, 0.35, level));
  color = mix(color, ${rgb(0xe6e9e3)}, smoothstep(0.42, 0.58, level));
  color = mix(color, ${rgb(0xfaf8f0)}, smoothstep(0.62, 0.8, level));
  color *= netting(q, plate, 1.0 - smoothstep(0.3, 0.66, level) * 0.7);
  // 側線の上を通る、縁のぼやけた暗い帯
  float dusk = past(0.002, 0.007, q.y) * (1.0 - past(bandTop(q.x) - 0.006, 0.008, q.y)) * past(0.012, 0.012, gillGap(q)) * (1.0 - tailRoot(q));
  color = mix(color, ${rgb(0x31383a)}, dusk * mix(0.86, 0.34, smoothstep(0.5, 0.88, plate.x)) * (0.75 + 0.5 * mottle));
  // 春の名残の朱が、腹びれの上にうっすら残る
  float trace = past(redFoot(q.x), 0.006, q.y) * (1.0 - past(bandFoot(q.x), 0.008, q.y)) * scaled(q) * (1.0 - tailRoot(q));
  color = mix(color, ${rgb(0xeab488)}, trace * 0.4 * smoothstep(0.3, 0.7, broad));
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x2a2c23)}, head * (1.0 - smoothstep(0.24, 0.44, level)) * 0.9);
  color = mix(color, ${rgb(0xc9cabb)}, head * smoothstep(0.34, 0.52, level) * past(0.05, 0.02, q.x) * 0.8);
  color = mix(color, ${rgb(0xd9cf9c)}, head * cover(q) * smoothstep(0.35, 0.65, mottle) * 0.55);
  color = mix(color, ${rgb(0xf4efe3)}, head * smoothstep(0.62, 0.78, level) * 0.85);
  // えらぶたには、細かい黒い点が散る
  color = mix(color, ${rgb(0x4a4a3e)}, head * past(0.05, 0.02, q.x) * smoothstep(0.55, 0.95, noise(q.xy * 330.0)) * (1.0 - smoothstep(0.5, 0.7, level)) * 0.45);
  color = mix(color, ${rgb(0x5e5644)}, (1.0 - smoothstep(0.006, 0.034, q.x)) * (1.0 - smoothstep(0.5, 0.66, vLevel)) * 0.5);
  color = mix(color, ${rgb(0xcdb9a0)}, max(upperLip(q), lowerLip(q)) * 0.7);
  // えらぶたのすぐ後ろの、暗い縁
  color = mix(color, ${rgb(0x3f3d36)}, ridge(gillGap(q) - 0.008, 0.0052) * smoothstep(0.14, 0.28, vLevel) * (1.0 - smoothstep(0.62, 0.76, vLevel)) * 0.65);
  color = mix(color, rootColor(q), tailRoot(q) * 0.55);
  return underEye(q, color * shadeAt(q));
}
/** 追星の1粒。上が明るく、下に陰が付く */
void bead(inout vec3 color, float r, float lean) {
  color *= 1.0 - 0.4 * (1.0 - smoothstep(1.0, 1.4, r));
  color = mix(color, mix(${rgb(0xb9b6a8)}, ${rgb(0xfffdf4)}, smoothstep(-0.8, 0.3, lean)), 1.0 - smoothstep(0.8, 1.06, r));
}
/** 頭の上に散る追星。升目を傾け、位置と大きさを崩す */
void crown(inout vec3 color, vec4 q) {
  vec2 p = mat2(0.86, 0.51, -0.51, 0.86) * vec2(q.x, q.z) / 0.0098;
  vec2 cell = floor(p);
  vec2 d = fract(p) - 0.5 - (vec2(hash(cell + 2.0), hash(cell + 6.0)) - 0.5) * 0.5;
  float size = mix(0.14, 0.27, hash(cell + 11.0));
  float where = (1.0 - scaled(q)) * headBone(q) * (1.0 - smoothstep(0.24, 0.34, vLevel)) * past(0.016, 0.004, q.x) * step(1.25, eyeGap(q)) * step(0.28, hash(cell + 17.0));
  if (where > 0.5) bead(color, length(d) / size, -d.y / size);
}
/** 春の装い。黒い体側を、上、側線、下の3本の朱の帯が貫く。雌雄とも染まる */
vec3 dressColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float y = stepped(q, plate);
  vec3 vermilion = mix(${rgb(0xe2521c)}, ${rgb(0xf47a2c)}, smoothstep(0.25, 0.75, mottle));
  vec3 color = mix(${rgb(0x1c1d17)}, ${rgb(0x3d3a2a)}, smoothstep(0.0, 0.14, vLevel + (mottle - 0.5) * 0.04));
  // 1本目。背の肩を、えらの上から尾の付け根まで走る
  float shoulder = mix(0.071, 0.0375, smoothstep(0.42, 0.8, q.x)) - 0.008 * (1.0 - smoothstep(0.17, 0.27, q.x));
  float upper = (1.0 - past(shoulder, 0.0065, y + (broad - 0.5) * 0.008)) * past(bandTop(q.x) - 0.002, 0.004, y);
  color = mix(color, vermilion * vec3(0.7, 0.66, 0.6), upper * (0.74 + 0.2 * plate.x));
  color *= netting(q, plate, 0.75);
  // 黒い帯。うろこの後ろの縁だけ、銀が残る
  float dark = band(q, plate);
  vec3 coal = mix(${rgb(0x15181b)}, ${rgb(0x6f7674)}, smoothstep(0.74, 0.92, plate.x) * (0.45 + 0.4 * plate.z));
  color = mix(color, coal, dark);
  color = mix(color, vermilion * 1.04, middleRed(q, plate) * 0.94);
  // 3本目。口元からほおとえらぶたの下、胸びれの上を通って、尾びれの付け根の下まで続く
  float under = 1.0 - past(bandFoot(q.x), 0.0035, y);
  vec3 low = mix(vermilion * vec3(1.06, 1.0, 0.95), ${rgb(0xfaf5ea)}, 1.0 - past(redFoot(q.x), 0.005, y + (mottle - 0.5) * 0.006));
  color = mix(color, low * mix(1.0, netting(q, plate, 0.4), 0.7), under);
  // 顔。上は暗く、えらぶたは鈍い銀、目の下からあごの線へ朱が差し、のどは白い
  float head = headBone(q) * (1.0 - scaled(q));
  float level = vLevel + (broad - 0.5) * 0.08;
  vec3 face = mix(${rgb(0x22231c)}, ${rgb(0x4d4b3c)}, smoothstep(0.1, 0.36, level));
  face = mix(face, ${rgb(0x8c8a78)}, smoothstep(0.32, 0.5, level) * past(0.06, 0.02, q.x) * (0.5 + 0.6 * mottle));
  face = mix(face, ${rgb(0xcdbd84)}, cover(q) * (0.35 + 0.75 * smoothstep(0.3, 0.7, mottle)));
  face *= 1.0 - 0.4 * ridge(q.x - cheekEdge(q.y) - 0.0045, 0.0055) * cheekSeen(q.y);
  face = mix(face, vermilion, ridge(q.y - 0.037, 0.0095) * past(0.112, 0.016, q.x) * 0.85);
  float line = mix(-0.0155, -0.03, smoothstep(0.03, 0.12, q.x)) + (mottle - 0.5) * 0.006;
  face = mix(face, ${rgb(0xf7f1e6)}, 1.0 - past(line - 0.0125, 0.004, q.y));
  face = mix(face, vermilion * 1.06, past(line - 0.0125, 0.0035, q.y) * (1.0 - past(line + 0.0095, 0.005, q.y)) * past(0.012, 0.01, q.x));
  face = mix(face, ${rgb(0xd8481e)}, max(upperLip(q), lowerLip(q)) * 0.95);
  color = mix(color, face, head);
  float gill = gillGap(q);
  color = mix(color, ${rgb(0x14140f)}, ridge(gill - 0.008, 0.0056) * smoothstep(0.2, 0.3, vLevel) * (1.0 - smoothstep(0.56, 0.68, vLevel)) * 0.85);
  // 帯は尾の付け根で黒へ沈み、下の縁にだけ朱が残る
  float sink = smoothstep(0.785, 0.832, q.x + 5.0 * q.y * q.y + (mottle - 0.5) * 0.02);
  color = mix(color, mix(vermilion * 0.62, rootColor(q) * vec3(0.24, 0.2, 0.17), smoothstep(-0.037, -0.026, q.y)), sink * 0.9);
  color *= shadeAt(q);
  // 追星。頭の上に散り、背ではうろこ1枚に1粒ずつ乗る
  crown(color, q);
  vec2 dot_ = vec2((plate.x * 2.0 - 1.0) * 0.74 - 0.3, plate.w) - (vec2(fract(plate.z * 13.7), fract(plate.z * 29.1)) - 0.5) * vec2(0.34, 0.42);
  float back = scaled(q) * step(bandTop(q.x) + 0.016 * plate.z, y) * step(q.x, 0.74) * step(0.46, fract(plate.z * 7.3));
  float grain = mix(0.075, 0.15, fract(plate.z * 3.7));
  if (back > 0.5) bead(color, length(dot_) / grain, -dot_.y / grain);
  return underEye(q, color);
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xa9a894)}, ${rgb(0xe2e0d0)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 虹彩は銀色で、上側が暗い
  iris = mix(iris, ${rgb(0x55513f)}, smoothstep(0.35, 0.95, sin(angle)) * mix(0.6, 0.85, dress));
  vec3 color = mix(${rgb(0xe8d9a0)}, iris, smoothstep(0.54, 0.6, r));
  color = mix(vec3(0.003), color, smoothstep(0.48, 0.52, r));
  return mix(color, ${rgb(0x3f3e36)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float isLow = 1.0 - max(isTail, isDorsal);
  // 背びれと尾びれは煤けた灰褐色。胸びれ、腹びれ、尻びれは、前の縁と付け根が橙を帯びる
  vec3 web = mix(mix(${rgb(0x9a9680)}, ${rgb(0x9b9474)}, isTail), ${rgb(0xe9d6b4)}, isLow);
  vec3 bone = mix(mix(${rgb(0x5f5c4a)}, ${rgb(0x676148)}, isTail), ${rgb(0xc79a62)}, isLow);
  float warm = isLow * (1.0 - smoothstep(0.12, 0.62, u + v * 0.22));
  vec3 orange = mix(${rgb(0xee9a4e)}, ${rgb(0xf0561f)}, dress);
  // 尾びれは、縁へ向かって暗くなる
  float edge = isTail * smoothstep(0.55, 0.95, v);
  web = mix(web, ${rgb(0x4a4838)}, edge * 0.5);
  float film = mix(0.44, 0.58, isTail);
  // 装いでは、下のひれが朱に染まって縁が白く抜け、背びれと尾びれは黒ずんで付け根に朱が差す
  float glowing = isLow * (1.0 - smoothstep(0.4, 0.86, v + 0.34 * u));
  vec3 dusk = mix(${rgb(0x9c4a26)}, ${rgb(0x3a352c)}, max(smoothstep(0.05, 0.5, v), isTail * (1.0 - smoothstep(0.72, 0.95, u) * 0.8)));
  vec3 dressed = mix(mix(${rgb(0xf6e6d6)}, orange, max(glowing, warm)), dusk, 1.0 - isLow);
  vec3 dressedBone = mix(mix(${rgb(0xf0c8ae)}, orange * 0.9, max(glowing, warm)), dusk * 0.6, 1.0 - isLow);
  web = mix(mix(web, orange, warm * 0.75), dressed, dress);
  bone = mix(mix(bone, orange * 0.85, warm * 0.7), dressedBone, dress);
  film = mix(max(film, warm * 0.68), max(film, max(max(glowing, warm) * 0.86, (1.0 - isLow) * 0.72)), dress);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.4 * smoothstep(0.12, 0.5, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.77));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.06, 1.04, 0.98) + 0.2 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const UGUI: FishPlan = {
  key: 'ugui',
  shape: SHAPE,
  details: SHOALING,
  // 尻びれの長さは雌雄でほぼ同じなので、縮めない
  build: { slim: 0.88, low: 0.86, eye: 1.36, grown: [0.6, 2], deepen: 0.03, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.15 },
  scales: { size: 0.0136, shrink: 0.004 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    // 婚姻色は雌雄とも出る。装わないのは、まだ産卵に加わらない個体
    const spawning = quirk < 0.6;
    return { dress: spawning ? smoothstep(size, 14, 19) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
