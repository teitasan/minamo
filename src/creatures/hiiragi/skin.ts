import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ヒイラギの色と模様。うろこは見えないほど小さく、肌は磨いた銀の板のように光る。うなじに焦げ茶の斑、背びれの先に黒い斑、ひれと側線に黄色 */

const SHARED = /* glsl */ `
float bodySide(vec4 q) { return past(0.004, 0.003, gillGap(q)); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろをまっすぐ下り、下の角で前へ折れる */
float cheekEdge(float y) { float d = y + 0.03; return 0.188 - (d > 0.0 ? 1.6 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.05, 0.01, q.y)) * past(-0.105, 0.012, q.y) * headBone(q); }
float tailRoot(vec4 q) { return smoothstep(0.79, 0.826, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.88, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))); }
/** うろこの代わりの、細かい粒のきらめき */
float grainAt(vec4 q) { return noise(vec2(q.x * 330.0 + noise(q.xz * 60.0) * 3.0, q.z * 420.0)); }
/** 背と腹の縁からの、およその隔たり */
float tall(float s) { return mix(0.355, 0.062, smoothstep(0.38, 0.77, s)); }
float fromBack(vec4 q) { return vLevel * tall(q.x); }
float fromKeel(vec4 q) { return (1.0 - vLevel) * tall(q.x); }
/** 背びれと尻びれの付け根に沿って並ぶ、小さな骨の棘。x は濃さ、y は1つの中での前後 */
vec2 thorns(vec4 q) {
  float back = (1.0 - smoothstep(0.006, 0.01, fromBack(q))) * past(0.335, 0.01, q.x);
  float keel = (1.0 - smoothstep(0.008, 0.013, fromKeel(q))) * past(0.41, 0.01, q.x);
  return vec2(max(back, keel) * (1.0 - past(0.722, 0.008, q.x)), fract(q.x * 63.0));
}
/** うなじの焦げ茶の斑。背をまたぐ鞍の形で、縁は少し崩れる */
float nape(vec4 q) {
  vec2 d = (q.xy - vec2(0.216, 0.148)) / vec2(0.033, 0.03);
  d.x += d.y * 0.25;
  return 1.0 - smoothstep(0.78, 1.12, length(d) + (cloud(q.xy * 110.0) - 0.5) * 0.4);
}
/** 側線より上の、虫食いのような茶色の縦じま。切れ切れで、間隔もそろわない */
float worms(vec4 q) {
  float bend = cloud(vec2(q.x * 20.0, q.y * 34.0));
  float wave = sin(q.x * 150.0 + bend * 9.0 + sin(q.y * 95.0) * 0.8);
  float broken = smoothstep(0.38, 0.55, cloud(vec2(q.x * 26.0 + 3.0, q.y * 48.0 + 9.0)));
  return smoothstep(0.72, 0.97, wave) * broken * (1.0 - past(0.012, 0.012, q.z)) * past(0.262, 0.014, q.x) * (1.0 - past(0.7, 0.03, q.x)) * smoothstep(0.004, 0.02, fromBack(q));
}
/** 側線。黄土色の細い線で、筋のところだけわずかに盛り上がる */
float sideLine(vec4 q) { return ridge(q.z, 0.0026) * bodySide(q) * past(0.225, 0.008, q.x) * (1.0 - past(0.79, 0.02, q.x)); }
/** 側線の下を並んで走る、黄色の切れ切れの線と、胸びれの下の黄色い斑 */
float honey(vec4 q) {
  float run = ridge(q.y - (0.092 - 0.115 * q.x), 0.0036) * past(0.255, 0.012, q.x) * (1.0 - past(0.56, 0.05, q.x)) * smoothstep(0.36, 0.56, cloud(vec2(q.x * 46.0, 3.0)));
  float patch_ = ridge(length((q.xy - vec2(0.332, -0.082)) * vec2(1.4, 0.75)), 0.0135) * smoothstep(0.3, 0.6, cloud(q.xy * 120.0));
  return max(run, patch_) * bodySide(q);
}
/** 胸びれの付け根の上の、黒ずみ。上が濃く、付け根の後ろへ細く下りる */
float axil(vec4 q) {
  float spot = ridge(length((q.xy - vec2(0.268, 0.009)) * vec2(1.0, 0.8)), 0.0068);
  float tail = ridge(q.x - 0.281 - 0.3 * (0.0 - q.y), 0.0034) * past(-0.026, 0.008, q.y) * (1.0 - past(0.006, 0.006, q.y));
  return max(spot, tail * 0.7) * bodySide(q);
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.036, 0.056, q.w);
  float jaw = ridge(q.w - 0.006 - 0.16 * (q.x - 0.012), 0.002) * past(0.022, 0.006, q.x) * (1.0 - past(0.105, 0.01, q.x));
  float folds = ridge(gillGap(q) + 0.012, 0.0018) * past(0.12, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 伸びる口がたたまれた、鼻先の皮の縁。目の前を斜めに下りる */
float muzzle(vec4 q) { return past(0.0, 0.014, 0.056 - q.x - 0.45 * (q.y + 0.03) + (cloud(q.xy * 80.0) - 0.5) * 0.012); }
float fold(vec4 q) { return ridge(0.062 - q.x - 0.45 * (q.y + 0.03), 0.0026) * past(-0.075, 0.01, q.y) * (1.0 - past(0.026, 0.01, q.y)); }
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.062, 0.05)), size) + ridge(length(q.xy - vec2(0.071, 0.056)), size * 1.1); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = bodySide(q);
  float h = on * (1.0 - tailRoot(q)) * 0.00016 * grainAt(q);
  h += 0.0006 * sideLine(q) * (0.6 + 0.4 * sin(q.x * 620.0));
  vec2 thorn = thorns(q);
  h += 0.0008 * thorn.x * thorn.y * smoothstep(1.0, 0.8, thorn.y);
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.085, 0.012, q.y));
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.002) * mouth(q);
  h -= 0.0007 * ridge(lip - 0.0085, 0.002) * mouth(q) * past(0.01, 0.005, q.x);
  h -= 0.0008 * fold(q);
  h -= 0.0016 * nostrils(q, 0.0028);
  h -= 0.0008 * throat(q);
  h -= 0.0006 * ridge(eyeGap(q) - 1.16, 0.07);
  return h + (1.0 - on) * 0.00018 * (cloud(q.xz * 200.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。体側とえらぶたは鏡のように返し、斑と線は光らない */
vec2 finish(vec4 q) {
  float dark = max(max(nape(q), worms(q) * 0.8), max(max(axil(q), sideLine(q) * 0.7), thorns(q).x * 0.6));
  float flank = smoothstep(0.02, 0.3, vLevel) * (1.0 - 0.3 * smoothstep(0.85, 1.0, vLevel));
  float rough = mix(0.17, 0.26, grainAt(q)) + 0.1 * smoothstep(0.2, 0.04, vLevel);
  float shine = flank * mix(0.82, 1.0, grainAt(q)) * mix(1.0, 0.35, muzzle(q));
  return vec2(mix(rough, 0.45, max(tailRoot(q), dark)), (1.0 - tailRoot(q)) * (1.0 - 0.85 * dark) * shine);
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - mix(0.2, 0.42, smoothstep(0.015, 0.05, q.w)) * ridge(gillGap(q) - 0.003, 0.004) * (1.0 - past(0.085, 0.014, q.y));
  shade *= 1.0 - 0.3 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  shade *= 1.0 - 0.68 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.28 * fold(q);
  shade *= 1.0 - 0.7 * nostrils(q, 0.0026);
  shade *= 1.0 - 0.3 * throat(q);
  vec2 thorn = thorns(q);
  shade *= 1.0 - 0.42 * thorn.x * smoothstep(0.62, 0.92, thorn.y);
  return shade * mix(0.5, 1.0, smoothstep(0.92, 1.2, eyeGap(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  return mix(mix(vec3(0.01), ${rgb(0xdedccb)}, smoothstep(0.48, 0.58, gap)), color, smoothstep(0.85, 0.95, gap));
}
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 44.0, q.z * 56.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.06 + (mottle - 0.5) * 0.03;
  // 背は薄いオリーブ。側線のあたりから下は、白に近い銀
  vec3 color = mix(${rgb(0x77795a)}, ${rgb(0xa9ab8c)}, smoothstep(0.0, 0.12, level));
  color = mix(color, ${rgb(0xd3d8cb)}, smoothstep(0.1, 0.28, level));
  color = mix(color, ${rgb(0xeaf0ef)}, smoothstep(0.26, 0.46, level));
  color = mix(color, ${rgb(0xfbfcfa)}, smoothstep(0.6, 0.85, level));
  // 銀の面に、うすい青と桃色のむらが浮く
  float glow = bodySide(q) * smoothstep(0.26, 0.42, level);
  color = mix(color, mix(${rgb(0xcfe0ee)}, ${rgb(0xeedbe2)}, smoothstep(0.4, 0.62, cloud(q.xy * vec2(24.0, 30.0) + 7.0))), glow * 0.36);
  color *= 1.0 - 0.09 * bodySide(q) * (1.0 - grainAt(q));
  // 腹びれの上から尾へ、尻びれの筋肉が透けて、斜めの細い筋に見える
  float muscle = smoothstep(0.55, 0.95, sin((q.x * 1.0 + q.y * 1.1) * 330.0)) * bodySide(q) * past(0.42, 0.04, q.x) * smoothstep(0.62, 0.78, vLevel) * (1.0 - past(0.7, 0.02, q.x));
  color *= 1.0 - 0.1 * muscle;
  color = mix(color, ${rgb(0x6f5327)}, worms(q) * 0.62);
  color = mix(color, ${rgb(0xa8862c)}, sideLine(q) * 0.82);
  color = mix(color, ${rgb(0xe6b93a)}, honey(q) * 0.78);
  // 頭。上は褐色に透け、頬とえらぶたは白い銀の板。伸びる口のある鼻先は、灰色がかった肌色
  float head = headBone(q);
  color = mix(color, ${rgb(0x7c7558)}, head * (1.0 - smoothstep(0.1, 0.34, vLevel)) * 0.6);
  color = mix(color, ${rgb(0xf2f5f3)}, head * smoothstep(0.34, 0.5, vLevel) * past(0.06, 0.02, q.x) * 0.7);
  color = mix(color, ${rgb(0xc2cfd2)}, head * smoothstep(0.45, 0.7, cloud(q.xy * vec2(46.0, 34.0) + 3.0)) * smoothstep(0.4, 0.55, vLevel) * 0.4);
  color = mix(color, mix(${rgb(0x9c917c)}, ${rgb(0xdcd0c4)}, smoothstep(0.15, 0.7, vLevel)) * (0.9 + 0.2 * mottle), muzzle(q) * 0.72);
  color = mix(color, ${rgb(0x4c4433)}, (1.0 - smoothstep(0.5, 1.1, length((q.xy - vec2(0.034, 0.03)) / vec2(0.016, 0.01)))) * 0.4);
  // えらぶたの上の角の、黒ずんだ点
  color = mix(color, ${rgb(0x4a3f28)}, ridge(length((q.xy - vec2(0.221, 0.079)) * vec2(1.0, 1.4)), 0.0085) * 0.62);
  color = mix(color, ${rgb(0x20150d)}, nape(q) * 0.97);
  color = mix(color, ${rgb(0x2b2418)}, axil(q) * 0.8);
  color = mix(color, ${rgb(0xeef1ea)}, thorns(q).x * 0.1);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 大きな目。虹彩は白い銀で、上の縁だけが黒ずむ
  vec3 iris = mix(${rgb(0xcfcdb8)}, ${rgb(0xf0f0e6)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x4b4329)}, smoothstep(0.45, 0.98, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xe0c884)}, iris, smoothstep(0.59, 0.66, r));
  color = mix(vec3(0.003), color, smoothstep(0.54, 0.58, r));
  return mix(color, ${rgb(0x5c5a48)}, smoothstep(1.0, 1.24, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPelvic = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  // 地は、透きとおった膜
  vec3 web = mix(${rgb(0xe6e9dc)}, ${rgb(0xe2d28c)}, isTail);
  vec3 bone = mix(${rgb(0xb9bba4)}, ${rgb(0xb8a860)}, isTail);
  // 棘の間の膜は濃いめにする。透かすと、先の黒い斑が体から離れて浮いて見える
  float film = 0.26 + 0.2 * isTail + 0.3 * isPelvic + 0.4 * isSpiny;
  float ragged = (finNoise(vec2(fin.x * 2.3 + kind * 7.0, v * 3.0)) - 0.5) * 0.24;
  // 尻びれの外側と、背びれの後ろの縁は、濃い黄色
  float gold = isAnal * smoothstep(0.3, 0.55, v + ragged) * (1.0 - 0.45 * smoothstep(0.5, 0.95, u)) + isSoft * smoothstep(0.62, 0.86, v + ragged) * 0.8;
  gold = max(gold, isSpiny * smoothstep(0.24, 0.42, u) * smoothstep(0.42, 0.62, v + ragged));
  // 尾びれは、下の葉の先ほど黄色い
  gold = max(gold, isTail * smoothstep(0.45, 0.95, u) * smoothstep(0.35, 0.85, v) * 0.75);
  web = mix(web, ${rgb(0xf6b21c)}, gold);
  bone = mix(bone, ${rgb(0xcf8f1a)}, gold * 0.85);
  film = max(film, gold * 0.88);
  // 背びれの前の、高い棘の間を埋める黒い斑
  float ink = isSpiny * smoothstep(0.4, 0.54, v + ragged * 0.7) * (1.0 - smoothstep(0.34, 0.52, u + ragged * 0.3)) * smoothstep(0.03, 0.12, u);
  web = mix(web, ${rgb(0x15120f)}, ink * 0.96);
  bone = mix(bone, ${rgb(0x241d14)}, ink * 0.85);
  film = max(film, ink * 0.96);
  float dusk = isTail * smoothstep(0.75, 1.0, v) * 0.45;
  web = mix(web, ${rgb(0x6d6a50)}, dusk);
  bone = mix(bone, ${rgb(0x5c583e)}, dusk);
  return vec4(mix(web, bone, ray), max(film, ray * mix(0.66, 0.95, isSpiny)));
}`;

/** 見る角度で、白銀から、うすい青と桃色へ移る */
const FILM = /* glsl */ `
vec3 film(float glance) { return 1.06 + 0.16 * cos(6.2832 * (glance * 1.1 + vec3(0.08, 0.3, 0.52))); }`;

/** 口が小さく、中ほどの細かさの輪切りでは唇の形が出ないので、そこだけ増やす */
const DETAILS: FishPlan['details'] = { ...SHOALING, mid: { ...SHOALING.mid, rings: 28 } };

export const HIIRAGI: FishPlan = {
  key: 'hiiragi',
  shape: SHAPE,
  details: DETAILS,
  build: { slim: 0.88, low: 0.95, eye: 1.22, grown: [0.3, 0.8], deepen: 0, anal: [1, 1], supple: [0.36, 0.08], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.54, gleam: 0.27 },
  // うろこは描かない。値は省けないので置いてある
  scales: { size: 0.0168, shrink: 0.005 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  look: (_, quirk) => ({ dress: 0, tone: 0.95 + 0.1 * ((quirk * 7.31) % 1) }),
};
