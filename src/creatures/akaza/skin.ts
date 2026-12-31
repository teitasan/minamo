import { MathUtils, Vector3 } from 'three';
import { surfaceOf } from '../fish/form';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, CHIN_BARBEL, SHAPE, TAIL_ROOT } from './form';

/** アカザの色と模様。うろこのない赤褐色一色の皮に、淡い点が散り、尾へ向かって筋肉の筋が矢羽のように透ける */

/** 側線から目の中心まで、肌をたどった道のり。頭の上が平たいので、目の周りの絵は高さではなくこの道のりで描く */
const EYE_PATH = (() => {
  const { eye: { s, y }, lateral } = SHAPE;
  const surface = surfaceOf(SHAPE);
  const [from, to] = [surface.angleAt(s, lateral(s)), surface.angleAt(s, y)];
  const spots = Array.from({ length: 41 }, (_, i) => surface.at(s, MathUtils.lerp(from, to, i / 40), new Vector3()));
  return Math.sign(to - from) * spots.slice(1).reduce((sum, at, i) => sum + at.distanceTo(spots[i]!), 0);
})();

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 筋肉が終わり、尾びれの色になる所。真ん中が後ろへ張り出す丸い境目 */
float tailRoot(vec4 q) { return smoothstep(0.822, 0.852, q.x + 16.0 * (q.y - 0.003) * (q.y - 0.003) + (cloud(q.xy * 80.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。細かな条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) {
  float gap = abs(fract((0.044 - q.y) / 0.0042 + 0.5) - 0.5);
  return mix(${rgb(TAIL_ROOT)}, ${rgb(0x7a4418)}, (1.0 - smoothstep(0.08, 0.32, gap)) * 0.6);
}
/** 目の縁からの隔たり。1 が目の縁 */
float eyeFar(vec4 q) { return length(q.xz - vec2(${num(SHAPE.eye.s)}, ${num(EYE_PATH)})) / ${num(SHAPE.eye.radius)}; }
/** えらの縁は、うなじの手前で消える */
float gillOpen(vec4 q) { return 1.0 - past(0.034, 0.01, q.y); }
/** 前の鼻の穴は口先に、後ろの鼻の穴は鼻のひげの付け根に開く */
float nostrils(vec4 q, float wide) {
  return ridge(length(q.xz - vec2(0.016, ${num(EYE_PATH + 0.004)})), wide) + ridge(length(q.xz - vec2(0.031, ${num(EYE_PATH - 0.001)})), wide);
}
/** 側線は、胸びれの上にだけ点々と並ぶ */
float sideLine(vec4 q, float wide) {
  return ridge(q.z + (cloud(vec2(q.x * 90.0, 3.0)) - 0.5) * 0.004, wide) * smoothstep(0.3, 0.75, sin(q.x * 540.0 + 4.0 * cloud(vec2(q.x * 60.0, 9.0)))) * past(0.012, 0.008, gillGap(q)) * (1.0 - past(0.27, 0.02, q.x));
}
/** 筋肉の節。体の真ん中から、上下の後ろへ斜めに流れる。尾へ向かうほどはっきり透ける */
float muscle(vec4 q) { return sin((q.x - 0.95 * abs(q.z) + (cloud(q.xz * 20.0) - 0.5) * 0.004) * 420.0); }
float muscled(vec4 q) { return smoothstep(0.32, 0.7, q.x) * (1.0 - tailRoot(q)) * smoothstep(0.003, 0.012, abs(q.z)); }
/** のどと腹の、横のしわ */
float throatFold(vec4 q) {
  float under = 1.0 - smoothstep(0.04, 0.06, q.w);
  return under * (ridge(gillGap(q) + 0.013, 0.0028) * 0.8 + ridge(gillGap(q) + 0.024, 0.0028) * 0.5) * past(0.008, 0.008, q.w);
}
/** ほおの筋肉のふくらみの縁と、頭の真ん中の溝 */
float brow(vec4 q) {
  float groove = ridge(vLevel, 0.03) * past(0.06, 0.015, q.x) * (1.0 - past(0.165, 0.02, q.x));
  float cheek = ridge(q.z - ${num(EYE_PATH + 0.016)} - 0.5 * (q.x - 0.07), 0.0035) * past(0.062, 0.008, q.x) * (1.0 - past(0.135, 0.015, q.x));
  return groove + cheek * 0.55;
}

/** 表面の高さ。うろこがないので、骨、しわ、皮の細かなちりめんだけ */
float relief(vec4 q) {
  float gill = gillGap(q), head = headBone(q);
  float h = 0.00022 * muscle(q) * muscled(q);
  h += 0.0005 * sideLine(q, 0.0016);
  h -= 0.0006 * ridge(q.z, 0.003) * smoothstep(0.35, 0.6, q.x) * (1.0 - tailRoot(q));
  h -= 0.002 * ridge(gill - 0.0026, 0.0032) * gillOpen(q);
  float line = overLip(q);
  // 厚い唇
  h += 0.0009 * past(-0.0005, 0.0018, line) * (1.0 - past(0.0062, 0.0018, line)) * mouth(q);
  h += 0.0007 * past(-0.0075, 0.0018, line) * (1.0 - past(-0.0005, 0.0018, line)) * mouth(q);
  h -= 0.0022 * ridge(line, 0.0018) * mouth(q);
  h -= 0.0022 * nostrils(q, 0.0021);
  h -= 0.0008 * throatFold(q) + 0.0008 * brow(q);
  float eye = eyeFar(q);
  h -= 0.0005 * ridge(eye - 1.3, 0.16);
  // 遠くで目の代わりになる絵が、水面を映して白けないように、下を向かせる
  h -= 0.7 * (q.z - ${num(EYE_PATH)}) * (1.0 - smoothstep(0.6, 0.9, eye));
  return h + 0.0003 * (cloud(q.xz * 200.0) - 0.5) + head * 0.0008 * (cloud(q.xz * 60.0) - 0.5);
}
/** 粗さと、照り返す強さ。ぬめりはあるが、銀色はない */
vec2 finish(vec4 q) {
  return vec2(mix(0.36, 0.55, tailRoot(q)) + 0.08 * (cloud(q.xz * 60.0) - 0.5), smoothstep(0.7, 0.95, vLevel) * 0.12);
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q), line = overLip(q);
  float shade = 1.0 - 0.55 * ridge(gill - 0.003, 0.0042) * gillOpen(q);
  shade *= 1.0 - 0.74 * ridge(line, 0.0017) * mouth(q);
  shade *= 1.0 - 0.3 * ridge(line - 0.0075, 0.0018) * mouth(q);
  shade *= 1.0 - 0.28 * ridge(line + 0.0088, 0.002) * mouth(q);
  shade *= 1.0 - 0.78 * min(1.0, nostrils(q, 0.0021));
  shade *= 1.0 - 0.2 * throatFold(q);
  shade *= 1.0 - 0.22 * brow(q);
  shade *= mix(0.6, 1.0, smoothstep(0.95, 1.4, eyeFar(q)));
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.176, -0.043)) * vec2(1.0, 0.8)), 0.012);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeFar(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0x7c6a50)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.78, 0.94, gap));
}
/** まばらに散る、淡い点 */
float flecks(vec4 q) {
  vec2 p = q.xz * 62.0 * mat2(0.86, 0.5, -0.5, 0.86), cell = floor(p);
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) for (float j = -1.0; j <= 1.0; j++) {
    vec2 at = cell + vec2(i, j);
    vec2 centre = at + 0.5 + (vec2(hash(at), hash(at + 17.0)) - 0.5) * 0.9;
    float big = mix(0.05, 0.17, hash(at + 5.0));
    found = max(found, (1.0 - smoothstep(big * 0.5, big * 1.5, length(p - centre))) * step(0.42, hash(at + 31.0)));
  }
  return found;
}
vec3 bodyColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0)), fine = cloud(q.xz * 180.0);
  float head = headBone(q);
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.07;
  // 背は焦げ茶、体側は赤れんが色、腹は黄みのある橙
  vec3 color = mix(${rgb(0x702f08)}, ${rgb(0xa64609)}, smoothstep(0.03, 0.26, level));
  color = mix(color, ${rgb(0xcc5a0a)}, smoothstep(0.22, 0.5, level));
  color = mix(color, ${rgb(0xe8822c)}, smoothstep(0.58, 0.8, level));
  color = mix(color, ${rgb(0xffba7a)}, smoothstep(0.8, 0.98, level) * (1.0 - 0.35 * past(0.5, 0.1, q.x)));
  color *= 0.72 + 0.56 * mottle;
  color *= 0.88 + 0.24 * fine;
  // 近くで見える、細かな暗い点
  color = mix(color, ${rgb(0x5a2208)}, smoothstep(0.6, 0.74, noise(q.xz * 330.0) * 0.7 + mottle * 0.3) * 0.38 * (1.0 - smoothstep(0.55, 0.85, vLevel)));
  // 筋肉の筋と、体の真ん中を通る暗い筋
  color *= 1.0 + 0.13 * muscle(q) * muscled(q);
  color = mix(color, ${rgb(0x5e1c08)}, ridge(q.z, 0.0042) * smoothstep(0.32, 0.62, q.x) * (1.0 - tailRoot(q)) * 0.62);
  // 背と腹の縁は、皮だけになって黄みに透ける
  float rim = smoothstep(0.45, 0.62, q.x) * max(1.0 - smoothstep(0.02, 0.1, vLevel), smoothstep(0.9, 0.98, vLevel));
  color = mix(color, ${rgb(0xd08a34)}, rim * 0.65);
  color = mix(color, ${rgb(0xf0b878)}, flecks(q) * (1.0 - head) * (1.0 - tailRoot(q)) * smoothstep(0.1, 0.25, vLevel) * 0.5);
  color = mix(color, ${rgb(0xcf8a4a)}, sideLine(q, 0.0016) * 0.42);
  // 頭の上は暗く、ほおの下は赤みがさす。のどは淡い
  color = mix(color, ${rgb(0x6c2c0c)} * (0.8 + 0.4 * mottle), head * (1.0 - smoothstep(0.22, 0.48, level)) * 0.6);
  color = mix(color, ${rgb(0xd2562a)}, head * smoothstep(0.42, 0.6, level) * (1.0 - smoothstep(0.68, 0.84, level)) * past(0.07, 0.03, q.x) * 0.45);
  color = mix(color, ${rgb(0xffc492)}, head * smoothstep(0.76, 0.96, level) * 0.55);
  // 唇。上唇は暗く厚く、下唇は淡い
  float line = overLip(q);
  color = mix(color, ${rgb(0x6d3214)}, past(0.0, 0.0014, line) * (1.0 - past(0.0068, 0.002, line)) * mouth(q) * 0.45);
  color = mix(color, ${rgb(0xd79a68)}, (1.0 - past(0.0, 0.0014, line)) * past(-0.0085, 0.0025, line) * mouth(q) * 0.75);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  // 小さな黒い瞳に、くすんだ金の細い輪。外は皮をかぶって暗い
  vec3 color = mix(${rgb(0xa88f5e)}, ${rgb(0x5d4630)}, smoothstep(0.56, 0.74, r));
  color = mix(vec3(0.004, 0.005, 0.009), color, smoothstep(0.46, 0.53, r));
  return mix(color, ${rgb(0x4a2410)}, smoothstep(0.86, 1.12, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 口ひげは、付け根が体と同じ赤褐色で、先へ淡くなる
  if (abs(kind - ${num(BARBEL)}) < 0.08) return vec4(mix(${rgb(0x8a4218)}, ${rgb(0xd49a58)}, smoothstep(0.25, 1.0, v)), 1.0);
  if (abs(kind - ${num(CHIN_BARBEL)}) < 0.08) return vec4(mix(${rgb(0xc87a38)}, ${rgb(0xf0c688)}, smoothstep(0.1, 0.8, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = 1.0 - step(0.5, abs(kind - 5.0));
  float isAdipose = step(5.5, kind), isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  float cloudy = finNoise(vec2(fin.x * 0.9, v * 2.8 + kind * 5.0));
  // 脂びれは体の続きの肉のひだで、縁だけが黄みに透ける
  if (isAdipose > 0.5) return vec4(mix(${rgb(0xe0661a)}, ${rgb(0xffc66c)}, smoothstep(0.25, 0.8, v)) * (0.86 + 0.28 * cloudy), 0.96);
  // 尾びれは、間にも細い条を描き足す
  float bone = isTail > 0.5 ? max(ray, 0.8 * rayAt(vec2(fin.x * 2.0, v), 1.0)) : ray;
  vec3 web = ${rgb(0xe2924a)} * isTail + ${rgb(0xd68038)} * isDorsal + ${rgb(0xe8a258)} * isAnal + ${rgb(0xc47c3a)} * isPectoral + ${rgb(0xd6a05c)} * isPelvic;
  vec3 stick = ${rgb(0x9e5a24)} * isTail + ${rgb(0x8e4a1c)} * isDorsal + ${rgb(0xa0622c)} * isAnal + ${rgb(0x98561f)} * isPectoral + ${rgb(0x9a6630)} * isPelvic;
  vec3 color = mix(web, stick, bone * 0.62) * (0.84 + 0.32 * cloudy);
  // 真ん中ほどが暗く、縁は淡く抜ける
  float inner = smoothstep(0.1, 0.45, v) * (1.0 - smoothstep(0.62, 0.92, v));
  color = mix(color, ${rgb(0x643612)}, inner * (0.4 * isDorsal + 0.3 * isTail + 0.2 * isPectoral));
  color = mix(color, ${rgb(0xf6d294)}, smoothstep(0.84, 0.94, v) * 0.85);
  // 背びれと胸びれの前の縁に、毒の棘が太く通る
  color = mix(color, ${rgb(0xd59a58)}, (isPectoral * (1.0 - smoothstep(0.03, 0.09, u)) + isDorsal * (1.0 - smoothstep(0.03, 0.1, u)) * (1.0 - smoothstep(0.6, 0.72, v))) * 0.7);
  float film = 0.9 * isTail + 0.84 * isDorsal + 0.82 * isAnal + 0.84 * isPectoral + 0.72 * isPelvic;
  return vec4(color, max(film, bone * 0.94));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(1.0, 0.96, 0.92), vec3(1.08, 1.0, 0.86), glance); }`;

export const AKAZA: FishPlan = {
  key: 'akaza',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.9, low: 0.88, eye: 1.45, grown: [0.4, 1], deepen: 0, anal: [1, 1], supple: [0.9, 0.55], gait: GAITS.long },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.08, gleam: 0.03 },
  // うろこはないので、共通の部品に渡す値だけを置く
  scales: { size: 0.01, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt)' },
  // 雌雄で色は変わらない。明るい橙から焦げ茶まで、個体ごとの濃さだけが違う
  look(_size, quirk) {
    return { dress: 0, tone: 0.72 + 0.4 * ((quirk * 7.31) % 1) };
  },
};
