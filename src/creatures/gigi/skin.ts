import { MathUtils, Vector3 } from 'three';
import { surfaceOf } from '../fish/form';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { BARBEL, CHIN_BARBEL, SHAPE, TAIL_ROOT } from './form';

/** ギギの色と模様。うろこのない黄褐色の皮に、暗い大きな斑が並び、細い黄色の側線が通る。腹は白い */

const { smoothstep } = MathUtils;

/** 側線から目の中心まで、肌をたどった道のり。頭の上が平たいので、目の周りの絵は高さではなくこの道のりで描く */
const EYE_PATH = (() => {
  const { eye: { s, y }, lateral } = SHAPE;
  const surface = surfaceOf(SHAPE);
  const [from, to] = [surface.angleAt(s, lateral(s)), surface.angleAt(s, y)];
  const spots = Array.from({ length: 41 }, (_, i) => surface.at(s, MathUtils.lerp(from, to, i / 40), new Vector3()));
  return Math.sign(to - from) * spots.slice(1).reduce((sum, at, i) => sum + at.distanceTo(spots[i]!), 0);
})();

/** 口の線は曲がっているので、点で拾って GLSL の折れ線にする */
const LIP_LINE = (() => {
  const { line, end } = SHAPE.lip;
  const spots = Array.from({ length: 11 }, (_, i) => end * (i / 10) ** 1.6);
  return spots.slice(1).reduce((made, s, i) => `mix(${made}, ${num(line!(s))}, clamp((s - ${num(spots[i]!)}) / ${num(s - spots[i]!)}, 0.0, 1.0))`, num(line!(0)));
})();

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 口の線からの高さ */
float gapeLine(vec4 q) { float s = q.x; return q.y - ${LIP_LINE}; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.818, 0.85, q.x + 9.0 * (q.y - 0.002) * (q.y - 0.002) + (cloud(q.xy * 80.0) - 0.5) * 0.014); }
vec3 rootColor(vec4 q) {
  float gap = abs(fract((0.0375 - q.y) / 0.0043 + 0.5) - 0.5);
  return mix(${rgb(TAIL_ROOT)}, ${rgb(0x3f3318)}, (1.0 - smoothstep(0.08, 0.32, gap)) * 0.55);
}
/** 目の縁からの隔たり。1 が目の縁 */
float eyeFar(vec4 q) { return length(q.xz - vec2(${num(SHAPE.eye.s)}, ${num(EYE_PATH)})) / ${num(SHAPE.eye.radius)}; }
float gillOpen(vec4 q) { return 1.0 - past(0.036, 0.01, q.y); }
/** 前の鼻の穴は口先に、後ろの鼻の穴は鼻のひげの付け根に開く */
float nostrils(vec4 q, float wide) {
  return ridge(length(q.xz - vec2(0.0135, ${num(EYE_PATH + 0.0075)})), wide) + ridge(length(q.xz - vec2(0.0375, ${num(EYE_PATH - 0.0045)})), wide * 1.1);
}
/** 側線。短い管が連なる、細い線 */
float sideLine(vec4 q, float wide) {
  return ridge(q.z, wide) * (0.55 + 0.45 * smoothstep(-0.3, 0.5, sin(q.x * 560.0))) * past(0.012, 0.01, gillGap(q)) * (1.0 - past(0.83, 0.012, q.x));
}
/** 筋肉の節。くの字に曲がった筋が、頭から尾まで並ぶ */
float muscle(vec4 q) { return sin((q.x - 0.55 * abs(q.z) + (cloud(q.xz * 20.0) - 0.5) * 0.005) * 270.0); }
/** のどの骨の縁と、えらの下のしわ */
float throatFold(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.062, q.w);
  float bone = ridge(q.w - 0.03 * sqrt(clamp((q.x - 0.03) / 0.09, 0.0, 1.0)), 0.0022) * past(0.034, 0.008, q.x) * (1.0 - past(0.12, 0.02, q.x));
  return under * max(bone, (ridge(gillGap(q) + 0.013, 0.0026) * 0.7 + ridge(gillGap(q) + 0.024, 0.0026) * 0.45) * past(0.01, 0.01, q.w));
}
/** 頭の骨の形。うなじから背びれへ続くざらついた骨、額の溝、胸びれの上の肩の骨 */
float bones(vec4 q) {
  float groove = ridge(vLevel, 0.022) * past(0.05, 0.015, q.x) * (1.0 - past(0.15, 0.02, q.x));
  float cheek = ridge(q.z - ${num(EYE_PATH + 0.022)} - 0.35 * (q.x - 0.08), 0.0032) * past(0.075, 0.01, q.x) * (1.0 - past(0.155, 0.015, q.x));
  return groove + cheek * 0.5;
}
float shoulderBone(vec4 q) {
  vec2 d = (q.xy - vec2(0.232, -0.02)) * mat2(0.94, 0.34, -0.34, 0.94);
  return 1.0 - smoothstep(0.7, 1.05, length(d / vec2(0.04, 0.0125)));
}

/** 表面の高さ。うろこがないので、骨、しわ、皮の細かなちりめんだけ */
float relief(vec4 q) {
  float gill = gillGap(q), head = headBone(q), tail = 1.0 - tailRoot(q);
  float h = 0.00018 * muscle(q) * past(0.05, 0.03, gill) * tail * smoothstep(0.02, 0.06, q.w);
  h += 0.0006 * sideLine(q, 0.0014);
  h -= 0.0022 * ridge(gill - 0.0028, 0.0034) * gillOpen(q);
  h += 0.0008 * shoulderBone(q) * (1.0 - head);
  float line = gapeLine(q);
  h += 0.0008 * past(-0.0005, 0.0015, line) * (1.0 - past(0.005, 0.0015, line)) * mouth(q);
  h += 0.0008 * past(-0.0065, 0.0016, line) * (1.0 - past(-0.0005, 0.0015, line)) * mouth(q);
  h -= 0.0022 * ridge(line, 0.0017) * mouth(q);
  h -= 0.0024 * nostrils(q, 0.0022);
  h -= 0.0008 * throatFold(q) + 0.0008 * bones(q);
  // 頭の骨は、薄い皮の下でざらつく
  h += 0.0005 * (noise(q.xz * 300.0) - 0.5) * head * (1.0 - smoothstep(0.2, 0.36, vLevel));
  float eye = eyeFar(q);
  h -= 0.0006 * ridge(eye - 1.22, 0.13);
  // 遠くで目の代わりになる絵が、水面を映して白けないように、下を向かせる
  h -= 0.6 * (q.z - ${num(EYE_PATH)}) * (1.0 - smoothstep(0.6, 0.9, eye));
  return h + 0.0003 * (cloud(q.xz * 190.0) - 0.5) + head * 0.0006 * (cloud(q.xz * 60.0) - 0.5);
}
/** 粗さと、照り返す強さ。黄色い所だけが、にぶい金色に光る */
vec2 finish(vec4 q) {
  float gold = smoothstep(0.2, 0.42, vLevel) * (1.0 - smoothstep(0.62, 0.8, vLevel)) * 0.35;
  return vec2(mix(0.32, 0.55, tailRoot(q)) + 0.08 * (cloud(q.xz * 60.0) - 0.5), (1.0 - tailRoot(q)) * max(gold, smoothstep(0.7, 0.9, vLevel) * 0.25));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q), line = gapeLine(q);
  float shade = 1.0 - 0.6 * ridge(gill - 0.0032, 0.0042) * gillOpen(q);
  shade *= 1.0 - 0.78 * ridge(line, 0.0018) * mouth(q);
  shade *= 1.0 - 0.26 * ridge(line - 0.0062, 0.0016) * mouth(q);
  shade *= 1.0 - 0.26 * ridge(line + 0.0078, 0.0018) * mouth(q);
  shade *= 1.0 - 0.8 * min(1.0, nostrils(q, 0.0022));
  shade *= 1.0 - 0.18 * throatFold(q);
  shade *= 1.0 - 0.22 * bones(q);
  shade *= mix(0.55, 1.0, smoothstep(0.98, 1.32, eyeFar(q)));
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.206, -0.046)) * vec2(1.0, 0.8)), 0.013);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeFar(q);
  vec3 eye = mix(vec3(0.005), ${rgb(0x8d7c4c)}, smoothstep(0.58, 0.68, gap));
  return mix(eye, color, smoothstep(0.8, 0.95, gap));
}
/** 暗い斑。頭、背びれの下、脂びれの下、尾の付け根に並び、間を黄色い帯が区切る */
float blotches(vec4 q) {
  float s = q.x + (cloud(q.xz * 26.0) - 0.5) * 0.05 + 0.25 * q.z;
  float bands = past(0.235, 0.02, s) * (1.0 - past(0.405, 0.022, s));
  bands = max(bands, past(0.455, 0.022, s) * (1.0 - past(0.635, 0.022, s)));
  bands = max(bands, past(0.705, 0.02, s) * (1.0 - past(0.785, 0.018, s)) * 0.9);
  // 体側の真ん中の下に、もう1本の黄色い筋が横に通る
  float stripe = ridge(q.z - 0.026 - (cloud(vec2(q.x * 30.0, 2.0)) - 0.5) * 0.012, 0.0065) * past(0.4, 0.05, q.x) * (1.0 - past(0.76, 0.04, q.x));
  return bands * (1.0 - 0.75 * stripe) * (0.75 + 0.25 * smoothstep(0.35, 0.6, cloud(q.xz * 60.0)));
}
/** bold は斑の強さ。若い魚と、色の派手な個体ほど強い */
vec3 bodyColor(vec4 q, float bold) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 46.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * 170.0);
  float head = headBone(q);
  // 腹の白は、尻びれの手前で終わる
  float down = vLevel - 0.3 * smoothstep(0.38, 0.56, q.x);
  float level = down + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.08;
  vec3 color = mix(${rgb(0x453310)}, ${rgb(0x6a4f18)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0x967224)}, smoothstep(0.2, 0.46, level));
  color = mix(color, ${rgb(0xb8923e)}, smoothstep(0.46, 0.7, level));
  // 体側には、黄色みの強いむらが散る
  float yellow = smoothstep(0.5, 0.66, mottle * 0.55 + broad * 0.45) * smoothstep(0.12, 0.3, vLevel) * (1.0 - head);
  color = mix(color, ${rgb(0xd8a834)}, yellow * mix(0.35, 0.75, bold));
  color *= 0.8 + 0.4 * mottle;
  color *= 0.9 + 0.2 * fine;
  color *= 1.0 + 0.05 * muscle(q) * (1.0 - head) * smoothstep(0.1, 0.3, vLevel);
  float dark = blotches(q) * (1.0 - smoothstep(0.7, 0.86, level));
  color = mix(color, ${rgb(0xdcae40)} * (0.85 + 0.3 * fine), (1.0 - blotches(q)) * past(0.38, 0.03, q.x) * smoothstep(0.08, 0.22, vLevel) * (1.0 - smoothstep(0.7, 0.9, level)) * mix(0.25, 0.7, bold));
  color = mix(color, ${rgb(0x2b1e0c)} * (0.8 + 0.5 * mottle), dark * mix(0.36, 0.8, bold));
  // 白い腹。境に灰色の細かな点が散る
  float white = smoothstep(0.7, 0.87, level);
  vec3 belly = mix(${rgb(0xd2c49a)}, ${rgb(0xfff0de)}, smoothstep(0.8, 0.96, down));
  belly = mix(belly, ${rgb(0x8a7c58)}, smoothstep(0.54, 0.68, fine * 0.55 + mottle * 0.45) * (1.0 - smoothstep(0.84, 0.98, down)) * 0.5);
  color = mix(color, belly, white);
  // 頭。上は暗いオリーブ色、ほおは淡い灰褐色で細かな暗い点、下あごは白い
  color = mix(color, ${rgb(0x41361a)} * (0.8 + 0.4 * mottle), head * (1.0 - smoothstep(0.26, 0.46, level)) * 0.7);
  // えらの縁へ向かって、体の色へなじませる
  float cheek = head * smoothstep(0.4, 0.58, level) * (1.0 - 0.7 * past(-0.045, 0.035, gillGap(q)) * (1.0 - smoothstep(0.62, 0.85, level)));
  color = mix(color, mix(${rgb(0xa88f58)}, ${rgb(0xecdcc4)}, smoothstep(0.52, 0.76, level)), cheek * 0.75);
  color = mix(color, ${rgb(0x4d4024)}, cheek * smoothstep(0.56, 0.7, fine) * (1.0 - smoothstep(0.62, 0.8, level)) * 0.6);
  // のどは、血の色が透けて赤みがさす
  color = mix(color, ${rgb(0xf2c4ac)}, head * smoothstep(0.8, 0.95, level) * smoothstep(0.35, 0.65, broad) * 0.5);
  // 唇
  float line = gapeLine(q);
  color = mix(color, ${rgb(0x7d6c48)}, past(0.0, 0.0012, line) * (1.0 - past(0.0056, 0.0018, line)) * mouth(q) * 0.7);
  color = mix(color, ${rgb(0xe6d3ba)}, (1.0 - past(0.0, 0.0012, line)) * past(-0.0075, 0.002, line) * mouth(q) * 0.8);
  // 側線は、細く明るい黄色
  color = mix(color, ${rgb(0xe2c65c)}, sideLine(q, 0.0015) * 0.8);
  color = mix(color, ${rgb(0x8f7a34)}, shoulderBone(q) * (1.0 - head) * 0.35);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 大きな黒い瞳を、細い金の輪が囲む。外の虹彩は暗い
  vec3 iris = mix(${rgb(0x33301f)}, ${rgb(0x665a36)}, 0.5 + 0.5 * sin(angle * 15.0 + sin(angle * 6.0) * 2.0));
  vec3 color = mix(${rgb(0xd6b55c)}, iris, smoothstep(0.63, 0.72, r));
  color = mix(vec3(0.003, 0.004, 0.008), color, smoothstep(0.54, 0.6, r));
  return mix(color, ${rgb(0x231e10)}, smoothstep(0.88, 1.12, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 上のひげは暗く、先が淡い。下あごのひげは白い
  if (abs(kind - ${num(BARBEL)}) < 0.08) return vec4(mix(${rgb(0x574a30)}, ${rgb(0x9b8b66)}, smoothstep(0.3, 1.0, v)), 1.0);
  if (abs(kind - ${num(CHIN_BARBEL)}) < 0.08) return vec4(mix(${rgb(0xe0d2b4)}, ${rgb(0xf6efdc)}, smoothstep(0.1, 0.7, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = 1.0 - step(0.5, abs(kind - 5.0));
  float isAdipose = step(5.5, kind), isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  float cloudy = finNoise(vec2(fin.x * 0.9, v * 2.8 + kind * 5.0));
  // 脂びれは条のない肉のひだで、暗い地に淡い黄色の縁が付く
  if (isAdipose > 0.5) {
    float rim = smoothstep(0.62, 0.82, v + 0.25 * smoothstep(0.75, 1.0, u));
    return vec4(mix(mix(${rgb(0x86682a)}, ${rgb(0x553f18)}, 0.5 * dress) * (0.8 + 0.4 * cloudy), ${rgb(0xdcc47e)}, rim * 0.85), 0.97);
  }
  float bone = isTail > 0.5 ? max(ray, 0.7 * rayAt(vec2(fin.x * 2.0, v), 1.0)) : ray;
  vec3 web = ${rgb(0x75633a)} * isTail + ${rgb(0x6e5c36)} * isDorsal + ${rgb(0x7b7150)} * isAnal + ${rgb(0x625840)} * isPectoral + ${rgb(0x857a5a)} * isPelvic;
  vec3 stick = ${rgb(0x37301c)} * isTail + ${rgb(0x342d1a)} * isDorsal + ${rgb(0x4f4730)} * isAnal + ${rgb(0x3f3722)} * isPectoral + ${rgb(0x5c5238)} * isPelvic;
  vec3 color = mix(web, stick, bone * 0.62) * (0.84 + 0.32 * cloudy);
  // 付け根は黄みがさし、先へ黒ずむ。斑の強い個体では、尾の葉の真ん中に暗い帯が通る
  color = mix(color, ${rgb(0x988040)}, (isAnal + 0.6 * isTail) * (1.0 - smoothstep(0.1, 0.42, v)) * 0.6);
  color = mix(color, ${rgb(0x221d12)}, (isDorsal * smoothstep(0.35, 0.9, v) + isPectoral * smoothstep(0.4, 0.95, v)) * 0.5);
  float lobe = abs(abs(u - 0.5) * 2.0 - 0.62);
  color = mix(color, ${rgb(0x201b10)}, isTail * (1.0 - smoothstep(0.1, 0.36, lobe)) * smoothstep(0.15, 0.5, v) * mix(0.3, 0.65, dress));
  color = mix(color, ${rgb(0x2a2414)}, isAnal * smoothstep(0.25, 0.5, v) * (1.0 - smoothstep(0.62, 0.86, v)) * mix(0.2, 0.55, dress));
  color = mix(color, ${rgb(0xcdbf98)}, smoothstep(0.9, 0.98, v) * 0.55 * (isTail + isAnal + isPelvic));
  // 背びれと胸びれの前の縁に、太い棘が立つ
  color = mix(color, ${rgb(0xb8a676)}, (isPectoral + isDorsal) * (1.0 - smoothstep(0.02, 0.07, u)) * 0.85);
  float film = 0.88 * isTail + 0.84 * isDorsal + 0.82 * isAnal + 0.84 * isPectoral + 0.72 * isPelvic;
  return vec4(color, max(film * mix(0.75, 1.0, vGrown), bone * 0.94));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(1.0, 0.96, 0.82), vec3(1.12, 1.0, 0.7), glance); }`;

export const GIGI: FishPlan = {
  key: 'gigi',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.88, low: 0.86, eye: 1.5, grown: [0.6, 2.2], deepen: 0, anal: [1, 1], supple: [0.7, 0.4], gait: GAITS.long },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.22, gleam: 0.03 },
  // うろこはないので、共通の部品に渡す値だけを置く
  scales: { size: 0.01, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt, 0.0)', dress: 'bodyColor(vAt, 1.0)' },
  // 雌雄で姿は変わらない。装いの割合は、斑の強さに使う。若いほどはっきりし、育つと薄れるが、個体差が残る
  look(size, quirk) {
    return { dress: MathUtils.lerp(0.95, 0.2 + 0.4 * ((quirk * 5.77) % 1), smoothstep(size, 6, 20)), tone: 0.86 + 0.26 * ((quirk * 7.31) % 1) };
  },
};
