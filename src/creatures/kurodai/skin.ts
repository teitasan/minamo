import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { SHAPE } from './form';

/** クロダイの色と模様。いぶし銀の体に、うろこの列ごとの細い黒い線が並び、えらの上に黒い斑がある。淡い横縞は、背から体側へ薄れる */

const SHARED = /* glsl */ `
/** うろこのある所。えらの後ろから、うなじまで。目の間と口先にはない */
float scaled(vec4 q) {
  float ragged = (cloud(q.xz * 90.0) - 0.5) * 0.01;
  float nape = past(0.207, 0.006, q.x + 0.65 * (q.y - 0.084) + ragged) * past(0.07, 0.01, q.y);
  return max(past(0.007, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらの縁の線。上の端では、皮がつながって消える */
float gillSeen(vec4 q) { return 1.0 - past(0.09, 0.01, q.y); }
/** えらぶたの手前の骨の縁。まっすぐ下りてから、口角へ向かって前へ回る */
float cheekEdge(float y) { float d = y + 0.03; return 0.162 - (d > 0.0 ? 0.8 : 14.0) * d * d; }
/** 下あごの骨の下の縁。口角より後ろは、えらぶたの下の縁へ続く。値は腹の真ん中からの道のり */
float chinAt(float s) { return mix(0.005 + 0.4 * s, gillAt(s) + mix(0.028, 0.008, smoothstep(0.12, 0.21, s)), smoothstep(0.055, 0.1, s)); }
/** のどの縁より上。頬の線を、のどまで回さない */
float overChin(vec4 q) { return past(chinAt(q.x) + 0.003, 0.004, q.w); }
float cheekSeen(vec4 q) { return (1.0 - past(0.072, 0.012, q.y)) * overChin(q) * headBone(q); }
/** えらの下に並ぶ細い骨と、間の膜。x は何本目か、y は見える濃さ */
vec2 fanAt(vec4 q) {
  float from = gillAt(q.x), to = chinAt(q.x);
  float across = (to - q.w) / max(0.002, to - from);
  float seen = smoothstep(0.07, 0.12, q.x) * past(0.02, 0.05, across) * (1.0 - past(1.0, 0.04, across)) * (1.0 - past(0.21, 0.012, q.x));
  seen *= mix(past(0.005, 0.003, q.w), 1.0, past(${num(SHAPE.gill.apex)}, 0.012, q.x));
  return vec2(across * 3.6 + (noise(vec2(q.x * 19.0, 3.0)) - 0.5) * 0.3 + 0.3 * sin(across * 8.0), seen);
}
/** 骨の所が高く、次の骨へ向かって膜が沈む */
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.46, 1.0, t)); }
/** 厚い上唇の、上の縁までの高さ。口角の後ろで丸く閉じる */
float lipTop(float s) { float t = s / 0.066; return 0.0155 * sqrt(max(0.0, 1.0 - t * t * t * t)); }
/** 厚い唇。上と下 */
vec2 lips(vec4 q) {
  float lip = overLip(q), seen = 1.0 - past(0.064, 0.003, q.x);
  return seen * vec2(past(0.0, 0.0012, lip) * (1.0 - past(lipTop(q.x), 0.0016, lip)), past(-0.0145, 0.002, lip) * (1.0 - past(0.0, 0.0012, lip)));
}
/** 唇と、目の下の骨の境の溝 */
float lipGroove(vec4 q, float w) { return ridge(overLip(q) - lipTop(q.x), w) * (1.0 - past(0.0645, 0.0015, q.x)); }
/** 下唇の下の溝 */
float chinGroove(vec4 q, float w) { return ridge(overLip(q) + 0.0155, w) * (1.0 - past(0.05, 0.008, q.x)); }
/** 目の下の、口角へかぶさる幅広い骨の縁 */
float cheekBone(vec4 q, float w) { return ridge(q.y + 0.012 + 0.55 * (q.x - 0.06), w) * past(0.066, 0.006, q.x) * (1.0 - past(0.118, 0.012, q.x)); }
/** 鼻の穴。目の前に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.05, 0.016)), size * 0.8) + ridge(length((q.xy - vec2(0.0585, 0.0235)) * vec2(0.75, 1.0)), size); }
/** えらぶたの上の端から、側線の始まりにかかる黒い斑。形は崩れている */
float gillSpot(vec4 q) {
  vec2 d = (q.xy - vec2(0.224, 0.066)) / vec2(0.0175, 0.027);
  return 1.0 - smoothstep(0.45, 1.25, length(d) + (cloud(q.xy * 90.0) - 0.5) * 0.9);
}
/** 尾びれの付け根で、うろこが細かくなって消える割合 */
float tailRoot(vec4 q) { return smoothstep(0.798, 0.846, q.x + 3.0 * q.y * q.y + (cloud(q.xy * 110.0) - 0.5) * 0.014); }
/** 淡い横縞。背で広く、体側の下へ向かって薄れる */
float bars(vec4 q) {
  float x = q.x - 0.1 * q.y + (cloud(vec2(q.x * 16.0, q.y * 20.0)) - 0.5) * 0.018;
  float found = 0.0;
  for (float i = 0.0; i < 7.0; i++) {
    float r = hash(vec2(i, 5.0)), r2 = hash(vec2(i, 11.0));
    float at = 0.262 + i * 0.076 + (r - 0.5) * 0.012;
    float reach = smoothstep(0.72 + 0.1 * r2, 0.3, vLevel);
    float wide = mix(0.011, 0.021, reach) * mix(0.85, 1.1, r2);
    found = max(found, (1.0 - smoothstep(wide * 0.45, wide * 1.35, abs(x - at))) * reach);
  }
  return found * scaled(q);
}
/** うろこの列の間を通る細い黒い線。1枚ごとに途切れ、腹の下へは回らない */
float stripes(vec4 q) {
  vec2 cell = lattice(q);
  float row = 0.5 + 0.5 * cos(6.2832 * cell.y);
  float dash = mix(1.0, 0.55, smoothstep(0.5, 0.85, scales(cell).x));
  return smoothstep(0.6, 0.96, row) * dash * scaled(q) * (1.0 - tailRoot(q)) * smoothstep(0.045, 0.1, q.w);
}
/** のどの皮の、薄いしみ */
float stains(vec4 q) { return smoothstep(0.3, 0.75, cloud(vec2(q.x * 130.0, q.w * 170.0))); }
/** 頬の細かいうろこのある所。目の下から、えらぶたまで */
float cheeks(vec4 q) {
  return past(0.108, 0.01, q.x) * past(-0.075, 0.014, q.y) * headBone(q) * (1.0 - past(0.07, 0.012, q.y)) * smoothstep(1.4, 1.8, eyeGap(q)) * overChin(q);
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  // 胸のうろこは薄い
  float breast = (1.0 - smoothstep(0.03, 0.09, q.w)) * (1.0 - smoothstep(0.24, 0.4, q.x));
  float h = (1.0 - past(0.834, 0.01, q.x)) * on * mix(0.00055, 0.00085, smoothstep(0.12, 0.34, vLevel)) * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.24, plate.y);
  h += on * 0.0006 * ridge(q.z, 0.0016) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  vec4 small = scales(q.xz * 88.0);
  h += cheeks(q) * 0.00045 * small.x * smoothstep(0.0, 0.34, small.y);
  h -= 0.0015 * ridge(gillGap(q) - 0.002, 0.003) * gillSeen(q);
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0009 * ridge(cheek, 0.0024) * cheekSeen(q);
  h += 0.0005 * ridge(cheek + 0.008, 0.006) * cheekSeen(q);
  // 太い唇は、溝で縁取られて盛り上がる
  float lip = overLip(q);
  vec2 thick = lips(q);
  h -= 0.0022 * ridge(lip, 0.0018) * mouth(q);
  h += 0.0022 * (ridge(lip - 0.0075, 0.0052) * thick.x + ridge(lip + 0.0075, 0.0052) * thick.y);
  h -= 0.0013 * lipGroove(q, 0.0022) + 0.001 * chinGroove(q, 0.0022);
  h -= 0.0006 * cheekBone(q, 0.0022);
  // 下あごの骨の縁と、先の合わせ目
  float bone = q.w - chinAt(q.x);
  float underside = smoothstep(-0.004, -0.018, lip) * (1.0 - past(0.21, 0.012, q.x));
  h += underside * (0.0008 * ridge(bone - 0.005, 0.0036) - 0.0012 * ridge(bone, 0.0019));
  h -= 0.0007 * ridge(q.w, 0.0014) * smoothstep(0.02, 0.03, q.x) * (1.0 - smoothstep(0.04, 0.07, q.x));
  vec2 fan = fanAt(q);
  h += 0.0013 * foldAt(fan.x) * fan.y;
  h -= 0.0018 * nostrils(q, 0.0028);
  h -= 0.0008 * ridge(eyeGap(q) - 1.2, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.42, mix(0.48, 0.27, smoothstep(0.0, 0.3, plate.y)), on) + 0.12 * smoothstep(0.3, 0.1, vLevel);
  float flank = mix(0.3, 1.0, smoothstep(0.12, 0.42, vLevel)) * (1.0 - 0.35 * smoothstep(0.8, 0.97, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.09, 0.02, q.x) * overChin(q);
  float dull = max(tailRoot(q) * 0.8, gillSpot(q));
  // うろこは縁が光り、列の間の線は光らない
  float edge = 0.55 + 0.45 * smoothstep(0.35, 0.85, plate.x);
  return vec2(mix(rough, 0.6, dull), (1.0 - dull) * flank * (on * edge * (0.75 + 0.25 * plate.z) * (1.0 - 0.45 * bars(q)) * (1.0 - 0.5 * stripes(q)) + cover * 0.7));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.0035, mix(0.0032, 0.005, smoothstep(0.05, 0.12, q.w))) * gillSeen(q);
  shade *= 1.0 - 0.34 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  float lip = overLip(q);
  shade *= 1.0 - 0.75 * ridge(lip, 0.0021) * mouth(q);
  shade *= 1.0 - 0.42 * lipGroove(q, 0.0026);
  shade *= 1.0 - 0.3 * chinGroove(q, 0.0026);
  shade *= 1.0 - 0.2 * cheekBone(q, 0.0026);
  float bone = q.w - chinAt(q.x);
  shade *= 1.0 - 0.32 * ridge(bone + 0.0008, 0.0028) * smoothstep(-0.004, -0.018, lip) * (1.0 - past(0.21, 0.012, q.x));
  shade *= 1.0 - 0.8 * nostrils(q, 0.0028);
  // 胸びれの付け根
  shade *= 1.0 - 0.4 * ridge(length((q.xy - vec2(0.262, -0.044)) * vec2(1.0, 0.45)), 0.013);
  shade *= mix(0.4, 1.0, smoothstep(0.92, 1.28, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.008), ${rgb(0xb59a58)}, smoothstep(0.5, 0.57, gap) * (1.0 - smoothstep(0.66, 0.74, gap)));
  return mix(eye, color, smoothstep(0.76, 0.88, gap));
}
/** 背は黒みの強い灰、体側はいぶした銀、腹は白 */
vec3 bodyColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x23282a)}, ${rgb(0x474c48)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0x8b908a)}, smoothstep(0.18, 0.42, level));
  color = mix(color, ${rgb(0xc6cac7)}, smoothstep(0.4, 0.64, level));
  color = mix(color, ${rgb(0xeaecea)}, smoothstep(0.62, 0.86, level));
  color = mix(color, ${rgb(0xf8f8f4)}, smoothstep(0.86, 0.98, level));
  // うろこの付け根は暗く、縁が明るい
  vec4 plate = scales(lattice(q));
  float deep = 1.0 - 0.6 * smoothstep(0.5, 0.85, level);
  float tone = (0.95 + (plate.z - 0.5) * 0.18) * mix(1.0 - 0.4 * deep, 1.0 + 0.3 * deep, smoothstep(0.26, 0.78, plate.x)) * mix(1.0 - 0.36 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  color *= mix(1.0, tone, scaled(q));
  color *= 1.0 - stripes(q) * mix(0.74, 0.36, smoothstep(0.55, 0.88, level));
  color = mix(color, color * vec3(0.44, 0.45, 0.45), bars(q) * 0.74);
  // 額と口先は、青緑を帯びた黒灰。頬は銀色
  vec3 face = mix(${rgb(0x262d2f)}, ${rgb(0x46524f)}, smoothstep(0.1, 0.4, level));
  face = mix(face, ${rgb(0xa3aeac)}, smoothstep(0.38, 0.62, level) * smoothstep(0.05, 0.12, q.x));
  face = mix(face, ${rgb(0xd2d6d2)}, smoothstep(0.6, 0.85, level));
  vec4 small = scales(q.xz * 88.0);
  face *= mix(1.0, mix(0.74, 1.1, smoothstep(0.2, 0.75, small.x)), cheeks(q) * 0.9);
  vec2 fan = fanAt(q);
  face = mix(face, mix(${rgb(0xecebe4)}, ${rgb(0xdad9d2)}, stains(q)), (1.0 - overChin(q)) * 0.9);
  face = mix(face, mix(${rgb(0x9ca19e)}, ${rgb(0xe2e0d8)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.85);
  // 唇は、くすんだ桃色を帯びて白っぽい
  vec2 thick = lips(q);
  face = mix(face, ${rgb(0xaaa09c)}, thick.x * 0.85);
  face = mix(face, ${rgb(0xdccfc8)}, thick.y * 0.85);
  face *= 0.88 + 0.24 * cloud(q.xy * 130.0);
  color = mix(color, face, headBone(q) * (1.0 - scaled(q)));
  color = mix(color, ${rgb(0x101415)}, gillSpot(q) * 0.95);
  color = mix(color, ${rgb(0x5c615c)} * mix(0.8, 1.15, smoothstep(-0.2, 0.7, sin(q.y * 1000.0))), tailRoot(q) * 0.9);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は、前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 31.0 + sin(angle * 8.0) * 2.0);
  vec3 iris = mix(${rgb(0x8a7038)}, ${rgb(0xc9b06a)}, fibre * 0.6 + 0.4 * smoothstep(1.0, 0.6, r));
  iris = mix(iris, ${rgb(0x2a2a24)}, smoothstep(0.1, 0.95, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xe6cf8c)}, iris, smoothstep(0.58, 0.67, r));
  color = mix(vec3(0.002), color, smoothstep(0.53, 0.58, r));
  return mix(color, ${rgb(0x15161a)}, smoothstep(0.94, 1.14, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  float isSpiny = 1.0 - step(0.5, kind), isTail = 1.0 - step(0.5, abs(kind - 2.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  float isPelvic = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = 1.0 - step(0.5, abs(kind - 5.0));
  // 膜は煙ったような灰色で、縁へ向かって黒ずむ
  float smoke = finNoise(vec2(fin.x * 1.7 + kind * 9.0, v * 3.0));
  float edge = smoothstep(0.35, 0.95, v + (smoke - 0.5) * 0.35);
  vec3 web = mix(${rgb(0x5d625d)}, ${rgb(0x1c2022)}, edge);
  vec3 bone = mix(${rgb(0x4a4f4c)}, ${rgb(0x24282a)}, v);
  float film = mix(0.7, 0.88, edge);
  // 背びれとしりびれの棘は、銀色に光って膜から浮き立つ
  float spine = max(isSpiny, isAnal * (1.0 - step(2.5, fin.x)));
  bone = mix(bone, mix(${rgb(0x9aa09c)}, ${rgb(0xc6cac6)}, v), spine);
  // 腹びれは、前の縁の棘だけが白い
  bone = mix(bone, ${rgb(0xc9ccc6)}, isPelvic * (1.0 - step(0.5, fin.x)));
  // 尾びれは付け根が明るく、後ろの縁が黒い
  web = mix(web, mix(${rgb(0x5c615c)}, ${rgb(0x191c1e)}, smoothstep(0.45, 0.95, v)), isTail);
  film = mix(film, mix(1.0, 0.8, smoothstep(0.14, 0.5, v)), isTail);
  // 胸びれは透ける淡い灰褐色
  web = mix(web, ${rgb(0xa09c88)}, isPectoral);
  bone = mix(bone, ${rgb(0x6c6a5c)}, isPectoral);
  film = mix(film, 0.34, isPectoral);
  return vec4(mix(web, bone, ray), max(film, ray * mix(0.9, 0.66, isPectoral)));
}`;

/** 見る角度で、淡い金から青へわずかに移る銀色 */
const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.16 * cos(6.2832 * (glance * 0.8 + vec3(0.3, 0.22, 0.05))); }`;

export const KURODAI: FishPlan = {
  key: 'kurodai',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.88, low: 0.94, eye: 1.4, grown: [0.8, 3], deepen: 0, anal: [1, 1], supple: [0.52, 0.13], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.46, gleam: 0.26 },
  scales: { size: 0.0168, shrink: 0.005 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt)' },
  // 大物ほど黒ずむ
  look: (size, quirk) => ({ dress: 0, tone: 1 + 0.16 * (((quirk * 7.31) % 1) - 0.5) - 0.14 * Math.min(1, size / 60) }),
};
