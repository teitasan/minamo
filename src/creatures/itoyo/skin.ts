import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { LIP, SHAPE, TAIL_ROOT } from './form';

/** イトヨの色と模様。うろこの代わりに、縦長の骨の板（鱗板）が体側に並ぶ。ふだんは緑褐色と銀色で、雄は春に、のどから腹が赤く、背と目が青くなる */

const { lip } = SHAPE;

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** えらの縁の線。うなじの近くでは、皮がつながって消える */
float gillSeen(vec4 q) { return 1.0 - past(0.05, 0.014, q.y); }
/** 口の線からの高さ。先で下がる分も合わせる（form.ts の line と同じ式） */
float lipGap(vec4 q) { return overLip(q) + ${num(LIP.dip)} * exp(-pow(q.x / ${num(LIP.wide)}, 2.0)); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.828, 0.85, q.x + (cloud(q.xy * 120.0) - 0.5) * 0.01); }
/** ほおとえらぶたの境の、骨の縁 */
float cheekEdge(float y) { float d = y + 0.03; return 0.196 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.034, 0.012, q.y)) * past(0.03, 0.012, q.w) * headBone(q); }
/** えらぶたと胸びれの間の、むき出しの骨の板。後ろの縁までの隔たり */
float shieldGap(vec4 q) { float d = q.y + 0.026; return 0.332 - 4.5 * d * d - q.x; }
float shield(vec4 q) { return past(0.002, 0.003, gillGap(q)) * past(0.0, 0.003, shieldGap(q)) * (1.0 - past(0.026 + (cloud(q.xy * 90.0) - 0.5) * 0.02, 0.016, q.y)) * past(0.02, 0.012, q.w); }
/** 下あごの骨の縁。腹の真ん中からの道のり */
float chinAt(float s) { return 0.004 + 0.3 * s; }
/** 上あごの骨。口の線の上に細く沿う */
float upperLip(vec4 q) { float above = lipGap(q); return past(0.0, 0.0012, above) * (1.0 - past(0.0095, 0.0014, above)) * (1.0 - past(${num(lip.end + 0.004)}, 0.002, q.x)); }
/** 鱗板。x は何枚目の中のどこか（0 が前）、y は板のある所、z は1枚ごとのばらつき。背から腹まで届く縦長の板が、尾へ向かって低くなる */
vec3 plates(vec4 q) {
  float x = (q.x - 0.318 + 0.1 * abs(q.z)) / 0.0205;
  float r = hash(vec2(floor(x), 7.0));
  float tall = mix(0.058, 0.0125, smoothstep(0.4, 0.8, q.x)) * mix(0.9, 1.08, r);
  float t = fract(x) - 0.5;
  float edge = tall * (1.0 - 0.5 * t * t);
  return vec3(t + 0.5, (1.0 - past(edge, 0.004, abs(q.z + 0.004))) * step(0.0, x) * (1.0 - past(0.826, 0.008, q.x)), r);
}
/** 尾の付け根の両わきの、骨のへり */
float keel(vec4 q) { return ridge(q.z, 0.0055) * past(0.755, 0.02, q.x) * (1.0 - past(0.838, 0.008, q.x)); }
/** えらの膜のひだ。のどの両わきに並ぶ。x は何本目か、y は見える濃さ */
vec2 folds(vec4 q) {
  float across = (q.w - 0.012 - 0.2 * max(0.0, 0.2 - q.x)) / 0.0125;
  return vec2(across, past(0.1, 0.025, q.x) * (1.0 - past(0.225, 0.014, q.x)) * past(0.0, 0.15, across) * (1.0 - past(3.05, 0.2, across)));
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(0.5, 1.0, t)); }
/** 腹びれの棘を支える、腹の骨の板。後ろへとがる。縁までの隔たりで、中が正 */
float girdle(vec4 q) { return min((q.x - 0.352 - 14.0 * q.w * q.w) * 0.8, 0.034 * smoothstep(0.57, 0.38, q.x) - q.w); }
/** 鼻の穴 */
float nostrils(vec4 q, float wide) { return ridge(length(q.xy - vec2(0.058, 0.0085)), wide); }
/** 肌に散る黒い細かい点。升目を傾けて、並びを崩す */
float pepper(vec4 q, float scale, float rare) {
  vec2 p = q.xz * mat2(0.88, 0.47, -0.47, 0.88) * scale, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float size = 0.18 + 0.2 * hash(cell + 17.0);
  return (1.0 - smoothstep(size * 0.5, size, length(fract(p) - 0.5 - jitter * 0.5))) * step(rare, hash(cell + 11.0));
}
/** 背から体の真ん中へ下りる、ちぎれた暗い帯 */
float bars(vec4 q) {
  float torn = (cloud(q.xz * vec2(46.0, 34.0) + 5.0) - 0.5) * 0.05;
  float x = (q.x + 0.12 * q.y + torn - 0.3) / 0.052, i = floor(x);
  float r = hash(vec2(i, 3.0)), t = abs(fract(x) - 0.5);
  float low = 0.5 + 0.2 * r + torn * 4.0;
  return (1.0 - smoothstep(0.12, 0.3, t)) * mix(0.35, 1.0, smoothstep(0.35, 0.55, cloud(q.xz * vec2(60.0, 44.0) + 9.0))) * (1.0 - smoothstep(low - 0.08, low + 0.08, vLevel)) * past(0.29, 0.02, q.x) * mix(0.6, 1.0, r);
}

/** 表面の高さ */
float relief(vec4 q) {
  float h = 0.00035 * (cloud(q.xz * 210.0) - 0.5) * (1.0 - tailRoot(q));
  vec3 plate = plates(q);
  h += 0.0024 * plate.y * smoothstep(0.0, 0.2, plate.x) * (1.0 - 0.7 * smoothstep(0.25, 1.0, plate.x));
  h += 0.0016 * keel(q);
  h -= 0.0012 * ridge(gillGap(q) - 0.0025, 0.0032) * gillSeen(q);
  h -= 0.0008 * ridge(q.x - cheekEdge(q.y), 0.0028) * cheekSeen(q);
  h += 0.0006 * shield(q);
  // 骨の板には、放射状の細いすじが走る
  vec2 fromHinge = q.xy - vec2(0.19, 0.05);
  h += 0.00014 * sin(atan(fromHinge.y, fromHinge.x) * 40.0) * past(0.05, 0.015, length(fromHinge)) * max(shield(q), headBone(q) * past(cheekEdge(q.y), 0.006, q.x) * cheekSeen(q));
  float above = lipGap(q);
  h += 0.0009 * upperLip(q);
  h -= 0.002 * ridge(above, 0.0019) * mouth(q);
  h -= 0.0009 * ridge(above - 0.0098, 0.0018) * (1.0 - past(${num(lip.end + 0.003)}, 0.005, q.x));
  h += 0.0008 * ridge(above + 0.0045, 0.0034) * mouth(q);
  float under = smoothstep(0.0, -0.01, above) * smoothstep(0.012, 0.03, q.x) * (1.0 - past(0.17, 0.03, q.x));
  h -= 0.0009 * under * ridge(q.w - chinAt(q.x), 0.0022);
  vec2 fold = folds(q);
  h += 0.001 * foldAt(fold.x) * fold.y;
  h += 0.0009 * past(0.0, 0.003, girdle(q)) - 0.0005 * ridge(q.w, 0.0016) * past(0.0, 0.003, girdle(q));
  h -= 0.0014 * nostrils(q, 0.0032);
  h -= 0.0008 * ridge(eyeGap(q) - 1.18, 0.08);
  return h;
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  vec3 plate = plates(q);
  float side = smoothstep(0.24, 0.46, vLevel) * (1.0 - 0.45 * smoothstep(0.82, 0.98, vLevel));
  float bright = side * (0.55 + 0.3 * plate.y * (0.5 + plate.z)) * (1.0 - 0.6 * bars(q));
  bright = max(bright, 0.85 * max(shield(q), cheekSeen(q) * past(1.25, 0.1, eyeGap(q))));
  return vec2(mix(0.44, 0.3, max(plate.y, shield(q))), bright * (1.0 - tailRoot(q)));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float above = lipGap(q);
  vec3 plate = plates(q);
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.0032, 0.0042) * past(0.012, 0.012, q.w) * gillSeen(q);
  shade *= 1.0 - 0.28 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  shade *= 1.0 - 0.3 * ridge(shieldGap(q), 0.003) * (1.0 - past(0.034, 0.008, q.y)) * past(0.02, 0.012, q.w);
  shade *= 1.0 - 0.55 * plate.y * (1.0 - smoothstep(0.0, 0.2, min(plate.x, 1.0 - plate.x)));
  shade *= 1.0 - 0.75 * ridge(above, 0.002) * mouth(q);
  shade *= 1.0 - 0.35 * ridge(above - 0.0098, 0.002) * (1.0 - past(${num(lip.end + 0.003)}, 0.005, q.x));
  float under = smoothstep(0.0, -0.01, above) * smoothstep(0.012, 0.03, q.x) * (1.0 - past(0.17, 0.03, q.x));
  shade *= 1.0 - 0.28 * under * ridge(q.w - chinAt(q.x), 0.003);
  vec2 fold = folds(q);
  shade *= 1.0 - 0.34 * (1.0 - smoothstep(0.0, 0.5, foldAt(fold.x))) * fold.y;
  shade *= 1.0 - 0.2 * ridge(girdle(q), 0.0034);
  shade *= 1.0 - 0.7 * nostrils(q, 0.0028);
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.343, -0.004)) * vec2(1.0, 0.36)), 0.011);
  return shade * mix(0.5, 1.0, smoothstep(0.92, 1.24, eyeGap(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color, vec3 iris) {
  float gap = eyeGap(q);
  return mix(mix(vec3(0.008), iris, smoothstep(0.52, 0.6, gap)), color, smoothstep(0.76, 0.88, gap));
}

/** ふだんの色。緑褐色の背、金を帯びた銀の体側、白い腹 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 48.0, q.z * 54.0)), broad = cloud(vec2(q.x * 14.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * 170.0);
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.06, head = headBone(q);
  vec3 color = mix(${rgb(0x4c4a22)}, ${rgb(0x747036)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0xada24e)}, smoothstep(0.22, 0.42, level));
  color = mix(color, ${rgb(0xc8c290)}, smoothstep(0.42, 0.62, level));
  color = mix(color, ${rgb(0xeeebda)}, smoothstep(0.66, 0.86, level));
  color = mix(color, ${rgb(0x38371a)}, smoothstep(0.52, 0.66, mottle) * (1.0 - smoothstep(0.26, 0.42, vLevel)) * 0.5);
  color = mix(color, ${rgb(0x34331b)}, bars(q) * 0.66);
  vec3 plate = plates(q);
  color = mix(color, mix(${rgb(0xb7ab5e)}, ${rgb(0xe6e0ae)}, smoothstep(0.25, 0.6, vLevel)), plate.y * smoothstep(0.15, 0.4, plate.x) * (0.3 + 0.35 * plate.z) * (1.0 - 0.6 * bars(q)));
  float dots = pepper(q, 120.0, 0.25) * 0.7 + pepper(q, 190.0, 0.4) * 0.5;
  color = mix(color, ${rgb(0x2c2a16)}, dots * (1.0 - smoothstep(0.55, 0.8, vLevel)) * 0.85);
  // ほおとえらぶた、後ろの骨の板は銀白で、褐色の点が散る
  float silver = max(shield(q), head * smoothstep(0.38, 0.56, level) * past(1.0, 0.1, eyeGap(q)));
  vec3 bone = mix(${rgb(0xd9d6bf)}, ${rgb(0xf0eee2)}, smoothstep(0.5, 0.8, vLevel)) * (0.92 + 0.16 * fine);
  bone = mix(bone, ${rgb(0x7f7350)}, pepper(q, 95.0, 0.3) * (1.0 - smoothstep(0.62, 0.8, vLevel)) * 0.75);
  color = mix(color, bone, silver * 0.9);
  // ほおの上には、金色の光りが散る
  color = mix(color, ${rgb(0xd9c25a)}, head * smoothstep(0.5, 0.64, fine * 0.5 + mottle * 0.5) * smoothstep(0.2, 0.32, vLevel) * (1.0 - smoothstep(0.44, 0.6, vLevel)) * 0.6);
  // 唇の先は黒い
  color = mix(color, ${rgb(0x3a3520)}, upperLip(q) * (1.0 - smoothstep(0.02, 0.045, q.x)) * 0.8);
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q));
  return underEye(q, color * shadeAt(q), ${rgb(0xaaa272)});
}

/** 春の雄の色。あごから腹までが朱赤、背は青緑に沈み、体側は青白く光る */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 48.0, q.z * 54.0)), broad = cloud(vec2(q.x * 14.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * 170.0);
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.06, head = headBone(q);
  vec3 color = mix(${rgb(0x0b4c58)}, ${rgb(0x107a84)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0x2c9a9c)}, smoothstep(0.2, 0.4, level));
  color = mix(color, ${rgb(0x86bdb6)}, smoothstep(0.42, 0.6, level));
  color = mix(color, ${rgb(0xb9cdc6)}, smoothstep(0.7, 0.9, level));
  color = mix(color, ${rgb(0x0f2324)}, max(smoothstep(0.5, 0.64, mottle) * (1.0 - smoothstep(0.26, 0.46, vLevel)) * 0.6, bars(q) * 0.7));
  vec3 plate = plates(q);
  color = mix(color, mix(${rgb(0x5fb3ad)}, ${rgb(0xc4e4e0)}, smoothstep(0.25, 0.6, vLevel)), plate.y * smoothstep(0.15, 0.4, plate.x) * (0.3 + 0.35 * plate.z) * (1.0 - 0.6 * bars(q)));
  // 赤。頭では目の下まで、胴では腹側だけに広がり、尻びれの手前で消える
  float rise = mix(0.42, 0.66, smoothstep(0.22, 0.46, q.x)) + (broad - 0.5) * 0.12 + (fine - 0.5) * 0.08;
  float red = smoothstep(rise, rise + 0.13, vLevel) * (1.0 - smoothstep(0.42, 0.68, q.x + (mottle - 0.5) * 0.1));
  vec3 blaze = mix(${rgb(0xf0702c)}, ${rgb(0xee3412)}, smoothstep(0.5, 0.75, vLevel)) * (0.9 + 0.2 * fine);
  blaze = mix(blaze, ${rgb(0xf0863c)}, shield(q) * 0.15);
  color = mix(color, blaze, red * 0.96);
  float dots = pepper(q, 120.0, 0.25) * 0.7 + pepper(q, 190.0, 0.4) * 0.5;
  color = mix(color, ${rgb(0x14201d)}, dots * (1.0 - smoothstep(0.5, 0.72, vLevel)) * mix(0.8, 0.5, head));
  color = mix(color, ${rgb(0x2a2a26)}, upperLip(q) * (1.0 - smoothstep(0.02, 0.045, q.x)) * 0.7);
  color = mix(color, ${rgb(0x3c6a66)}, tailRoot(q));
  return underEye(q, color * shadeAt(q), ${rgb(0x4fb6d8)});
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at), angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0);
  // ふだんは銀色で、上が暗い。春の雄は、虹彩ごと青く光る
  vec3 iris = mix(${rgb(0xb9b48c)}, ${rgb(0xe6e2c8)}, fibre * 0.6);
  iris = mix(iris, ${rgb(0x4d4a2c)}, smoothstep(0.3, 1.0, sin(angle)) * 0.75);
  vec3 blue = mix(${rgb(0x1f86bd)}, ${rgb(0x7fdcf0)}, fibre * 0.55 + 0.35 * smoothstep(0.95, 0.6, r));
  blue = mix(blue, ${rgb(0x1f7f78)}, smoothstep(0.3, 1.0, sin(angle)) * 0.5);
  iris = mix(iris, blue, dress);
  vec3 color = mix(mix(${rgb(0xf2e6b4)}, ${rgb(0xc8f2f4)}, dress), iris, smoothstep(0.55, 0.62, r));
  color = mix(vec3(0.002), color, smoothstep(0.48, 0.52, r));
  return mix(color, mix(${rgb(0x33301c)}, ${rgb(0x10333c)}, dress), smoothstep(0.96, 1.16, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  // 棘。前の縁が硬い骨で、後ろに薄い膜が付く。遠目に消えないよう、膜も濃くしておく
  if (isSpiny + isPelvic > 0.5) {
    float hard = 1.0 - smoothstep(0.16, 0.34, u);
    vec3 thorn = mix(${rgb(0x6b6542)}, ${rgb(0xcfc8a4)}, smoothstep(0.35, 1.0, v));
    vec3 sail = ${rgb(0x5d5a3a)};
    thorn = mix(thorn, mix(${rgb(0xc98a4a)}, ${rgb(0xe8cfa0)}, v), isPelvic);
    sail = mix(sail, ${rgb(0xc8743c)}, isPelvic);
    thorn = mix(thorn, mix(mix(${rgb(0x1d3f42)}, ${rgb(0x9cc4c4)}, smoothstep(0.35, 1.0, v)), mix(${rgb(0xd8401a)}, ${rgb(0xf0a060)}, v), isPelvic), dress);
    sail = mix(sail, mix(${rgb(0x1a3a40)}, ${rgb(0xdc3c16)}, isPelvic), dress);
    return vec4(mix(sail, thorn, hard), mix(0.74, 1.0, hard));
  }
  vec3 web = mix(${rgb(0xb9b58c)}, ${rgb(0xd8d6be)}, v);
  vec3 bone = mix(${rgb(0x7d7748)}, ${rgb(0xa8a374)}, v);
  float film = 0.2 + 0.1 * isTail - 0.04 * isPectoral;
  // 春の雄は、ひれの膜が青みを帯びる
  web = mix(web, mix(${rgb(0x4f9aa6)}, ${rgb(0xa6d4d8)}, v), dress * (1.0 - 0.6 * isPectoral));
  bone = mix(bone, mix(${rgb(0x1f4a50)}, ${rgb(0x5f979c)}, v), dress);
  film += 0.12 * dress * (1.0 - isPectoral);
  // 条に沿う、ごく細かい暗点
  float fleck = step(0.62, finHash(floor(vec2(fin.x * 2.0, v * 13.0)) + kind)) * ray * (1.0 - isPectoral);
  bone = mix(bone, ${rgb(0x3a3820)}, fleck * 0.5);
  // 尾びれの付け根は、体の端と同じ色で、透けない
  float stem = isTail * (1.0 - smoothstep(0.14, 0.42, v));
  vec3 trunk = mix(${rgb(TAIL_ROOT)}, ${rgb(0x3c6a66)}, dress);
  web = mix(web, trunk, stem);
  bone = mix(bone, trunk * 0.88, stem);
  return vec4(mix(web, bone, ray), max(mix(film, 1.0, stem), ray * 0.56));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.88, 1.08, 0.98), vec3(1.1, 1.0, 0.84), glance); }`;

const { smoothstep } = MathUtils;

export const ITOYO: FishPlan = {
  key: 'itoyo',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.86, eye: 1.25, grown: [0.25, 0.7], deepen: 0.03, anal: [1, 1], supple: [0.6, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.55, gleam: 0.14 },
  // うろこはない。値は部品に渡すだけで、絵には使わない
  scales: { size: 0.02, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.5;
    return { dress: male ? smoothstep(size, 5, 6.2) : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) };
  },
};
