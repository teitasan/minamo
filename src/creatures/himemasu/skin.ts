import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { CLEFT, KYPE, SHAPE, TAIL_ROOT } from './form';

/** ヒメマスの色と模様。ふだんは黒点のない銀白で、背だけが青緑。育った個体の一部は、体が紅く頭が緑の婚姻色になる */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.138, 0.012, q.x) * past(0.056, 0.011, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 口の線からの高さ。線は奥ほど急に下がる */
float lipGap(vec4 q) { float s = min(q.x, ${num(CLEFT.end)}); return q.y - ${num(CLEFT.start)} + s * (${num(CLEFT.fall)} + ${num(CLEFT.sag)} * s); }
/** 上あごの骨。口の線の上に沿う細長い板で、目の後ろの縁の下で終わる */
float maxillaWide(float s) { return mix(0.0036, 0.0088, smoothstep(0.02, 0.078, s)); }
float maxillaTip(float up) { return 0.0915 - 110.0 * (up - 0.0036) * (up - 0.0036); }
float maxilla(vec4 q) {
  float up = lipGap(q);
  return past(-0.0004, 0.0008, up) * (1.0 - past(maxillaWide(q.x), 0.0011, up)) * (1.0 - past(maxillaTip(up), 0.0016, q.x));
}
/** 上あごの骨の、上と後ろの縁の溝 */
float maxillaEdge(vec4 q) {
  float up = lipGap(q);
  float over = ridge(up - maxillaWide(q.x) - 0.0006, 0.0015) * (1.0 - past(0.084, 0.004, q.x)) * past(0.012, 0.006, q.x);
  float behind = ridge(q.x - maxillaTip(up) - 0.001, 0.0016) * past(-0.003, 0.002, up) * (1.0 - past(0.0108, 0.002, up));
  return max(over, behind);
}
/** 下あごの骨の縁 */
float lowerLip(vec4 q) { float down = -lipGap(q); return past(0.0004, 0.0008, down) * (1.0 - past(0.0054, 0.0014, down)) * (1.0 - past(0.079, 0.006, q.x)); }
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y + 0.008; return 0.132 - (d > 0.0 ? 4.0 : 9.0) * d * d; }
float cheekSeen(float y) { return (1.0 - past(0.038, 0.01, y)) * past(-0.052, 0.008, y); }
/** えらぶたの骨の継ぎ目。上の丸い板と、下の細い板を分ける */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) ? 1.0 : q.y + 0.036 - 0.5 * (q.x - 0.14); }
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0255, 0.0175)), size) + ridge(length(q.xy - vec2(0.0315, 0.0198)), size * 0.85); }
/** のど。左右の下あごの骨の間の溝と、えらの膜のひだ */
float throat(vec4 q) {
  float jaw = ridge(q.w - 0.007 - 0.19 * (q.x - 0.01), 0.0021) * past(0.02, 0.008, q.x) * (1.0 - past(0.096, 0.012, q.x));
  float gill = gillGap(q), folds = 0.0;
  for (float i = 1.0; i < 6.0; i++) folds += ridge(gill + 0.0082 * i, 0.0018) * (1.0 - 0.13 * i);
  return max(jaw, folds * past(0.084, 0.01, q.x) * (1.0 - smoothstep(0.042, 0.062, q.w)) * past(0.003, 0.002, q.w));
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.836, 0.87, q.x + 6.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.013); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))); }
/** えらの縁は、のどの側では薄い膜になり、陰も淡い */
float beside(vec4 q) { return mix(0.35, 1.0, smoothstep(0.015, 0.06, q.w)); }
/** 銀色の頬。骨に沿う細い筋と、映り方の大きなむら */
float gloss(vec4 q) {
  float streak = cloud(vec2(length(q.xy - vec2(0.105, 0.02)) * 420.0, atan(q.y - 0.02, q.x - 0.105) * 2.0));
  return 0.84 + 0.26 * smoothstep(0.3, 0.7, cloud(q.xy * vec2(38.0, 26.0))) + 0.14 * (streak - 0.5);
}

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.00026 * plate.x * smoothstep(0.0, 0.22, plate.y);
  h += on * 0.00028 * ridge(q.z, 0.0013) * (1.0 - tailRoot(q));
  h -= 0.0012 * ridge(gillGap(q) - 0.003, 0.0032) * (1.0 - past(0.056, 0.01, q.y)) * beside(q);
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  h -= 0.00035 * ridge(coverSeam(q), 0.0024) * headBone(q) * past(-0.056, 0.008, q.y);
  h += 0.0008 * maxilla(q) + 0.0004 * lowerLip(q);
  h -= 0.0023 * ridge(lipGap(q), 0.0018) * mouth(q);
  h -= 0.001 * maxillaEdge(q);
  h -= 0.0009 * throat(q);
  h -= 0.0018 * nostril(q, 0.0022);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.09);
  return h + (1.0 - on) * 0.0002 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.34, mix(0.42, 0.26, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.18, 0.38, vLevel) * (1.0 - 0.45 * smoothstep(0.78, 0.97, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.066, 0.02, q.x) * past(0.95, 0.05, eyeGap(q));
  return vec2(mix(rough, 0.46, tailRoot(q)), (1.0 - 0.9 * tailRoot(q)) * flank * (on * (0.76 + 0.24 * plate.z) + cover * 0.9));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.52 * ridge(gillGap(q) - 0.0035, 0.0042) * (1.0 - past(0.056, 0.012, q.y)) * beside(q);
  shade *= 1.0 - 0.32 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.2 * ridge(coverSeam(q), 0.0022) * headBone(q) * past(-0.056, 0.008, q.y);
  shade *= 1.0 - 0.85 * ridge(lipGap(q), 0.0021) * mouth(q);
  shade *= 1.0 - 0.45 * maxillaEdge(q);
  shade *= 1.0 - 0.25 * throat(q);
  shade *= 1.0 - 0.8 * min(1.0, nostril(q, 0.0021));
  shade *= mix(0.44, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.008), ${rgb(0xb9b68c)}, smoothstep(0.54, 0.66, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** 細かいうろこの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = mix(1.0 - 0.42 * deep, 1.0 + 0.14 * deep, smoothstep(0.05, 0.5, plate.y)) * (1.0 + (plate.z - 0.5) * mix(0.1, 0.24, deep));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は青緑、体側は鏡のような銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.05 + (mottle - 0.5) * 0.03;
  vec3 color = mix(${rgb(0x0f3140)}, ${rgb(0x1c566a)}, smoothstep(0.0, 0.22, level));
  color = mix(color, ${rgb(0x6d9db0)}, smoothstep(0.21, 0.34, level));
  color = mix(color, ${rgb(0xd3e0e6)}, smoothstep(0.32, 0.46, level));
  color = mix(color, ${rgb(0xfbfcfa)}, smoothstep(0.62, 0.86, level));
  // 背と銀の境に、すみれ色の照りが沿う
  color = mix(color, ${rgb(0x9a9fd0)}, ridge(level - 0.35, 0.05) * past(0.2, 0.05, q.x) * 0.5);
  color *= netting(q, 1.0 - 0.72 * smoothstep(0.28, 0.6, level));
  color = mix(color, ${rgb(0xa9b9c0)}, ridge(q.z, 0.0012) * scaled(q) * 0.4);
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x1a3a44)}, ${rgb(0x44636a)}, smoothstep(0.1, 0.3, level));
  face = mix(face, ${rgb(0xeef3f3)} * gloss(q), smoothstep(0.3, 0.44, level) * past(0.036, 0.018, q.x));
  face = mix(face, ${rgb(0x33505a)}, (1.0 - smoothstep(0.012, 0.045, q.x)) * step(0.0, lipGap(q)) * 0.7);
  face = mix(face, ${rgb(0xf3f4ee)}, past(0.001, 0.003, -lipGap(q)) * (1.0 - past(0.09, 0.02, q.x)) * 0.7);
  face = mix(face, ${rgb(0xd5dcda)}, maxilla(q) * 0.6);
  color = mix(color, face, head);
  color = mix(color, rootColor(q), tailRoot(q) * 0.75);
  return underEye(q, color * shadeAt(q));
}
/** 婚姻色。体は紅く、腹は暗い紫がかった灰色。頭は黄みを帯びた緑で、下あごが白い */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.09 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x8a2016)}, ${rgb(0xd4321e)}, smoothstep(0.0, 0.26, level));
  color = mix(color, ${rgb(0xff4a2c)}, smoothstep(0.24, 0.42, level));
  // 体側の下は暗く濁り、尾へ向かうほど紅がまわる
  float murk = smoothstep(0.46, 0.7, level + (cloud(q.xz * vec2(60.0, 24.0)) - 0.5) * 0.16) * (1.0 - 0.75 * smoothstep(0.5, 0.74, q.x));
  color = mix(color, ${rgb(0x5f3c44)}, murk * 0.88);
  color = mix(color, ${rgb(0xb08e8c)}, smoothstep(0.86, 0.98, level) * (1.0 - 0.7 * smoothstep(0.55, 0.75, q.x)) * 0.8);
  // 側線に沿って、くすんだ帯がかすむ
  color = mix(color, ${rgb(0xb02c30)}, exp(-pow((q.z - 0.004) / 0.014, 2.0)) * 0.4);
  color *= netting(q, 0.7);
  color = mix(color, ${rgb(0xf0907a)}, ridge(q.z, 0.0012) * scaled(q) * 0.4);
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x34401f)}, ${rgb(0x66753a)}, smoothstep(0.08, 0.32, level));
  face = mix(face, ${rgb(0x9aa35c)}, smoothstep(0.3, 0.5, level) * past(0.07, 0.02, q.x) * mix(0.55, 1.0, smoothstep(0.35, 0.7, cloud(q.xy * 70.0))));
  face = mix(face, ${rgb(0x4c4f3c)}, smoothstep(0.62, 0.74, level) * past(0.09, 0.02, q.x) * 0.7);
  face = mix(face, ${rgb(0x262c1c)}, (1.0 - smoothstep(0.016, 0.05, q.x)) * step(0.0, lipGap(q)) * 0.85);
  face = mix(face, ${rgb(0xeee7d6)}, past(0.001, 0.003, -lipGap(q)) * (1.0 - past(0.085, 0.03, q.x)) * 0.92);
  face = mix(face, ${rgb(0x5b5b45)}, maxilla(q) * 0.6);
  color = mix(color, face, head);
  color = mix(color, rootColor(q) * vec3(1.05, 0.5, 0.36), tailRoot(q) * 0.7);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xb3b492)}, ${rgb(0xdedcb8)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x8a7a34)}, dress * 0.6);
  // 上と前後に、暗い影が差す
  iris = mix(iris, ${rgb(0x28302c)}, max(smoothstep(0.4, 1.0, sin(angle)), smoothstep(0.85, 1.0, abs(cos(angle)))) * smoothstep(0.62, 0.85, r) * 0.7);
  vec3 color = mix(${rgb(0xe2cf72)}, iris, smoothstep(0.6, 0.67, r));
  color = mix(vec3(0.003), color, smoothstep(0.54, 0.58, r));
  return mix(color, ${rgb(0x2a3230)}, smoothstep(0.98, 1.2, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 曲がった上あごの先は、婚姻色の個体だけに見せる
  if (abs(kind - ${num(KYPE)}) < 0.05) return vec4(mix(${rgb(0x2b3120)}, ${rgb(0x55593f)}, v), smoothstep(0.4, 0.8, dress));
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isAnal = 1.0 - step(0.5, abs(kind - 5.0));
  if (kind > 5.5) {
    // あぶらびれ。背の色で、装うと紅い
    vec3 flesh = mix(mix(${rgb(0x355461)}, ${rgb(0x6f8d97)}, smoothstep(0.2, 0.9, v)), ${rgb(0xe8482c)}, dress);
    return vec4(flesh, 0.95);
  }
  // 背びれ、尾びれ、胸びれは煤けた色で、腹びれと尻びれは白っぽく透ける
  float dusky = max(max(isTail, isDorsal), isPectoral);
  vec3 web = mix(${rgb(0xdfe6e4)}, ${rgb(0x5e7076)}, dusky);
  vec3 bone = mix(${rgb(0xb2bdbb)}, ${rgb(0x33454c)}, dusky);
  web = mix(web, ${rgb(0x2a383f)}, isTail * smoothstep(0.5, 0.95, v) * 0.7);
  float film = mix(0.6, mix(0.62, 0.84, isTail), dusky);
  // 装うと、背びれと尻びれが紅く、尾びれは黄みを帯びた暗いオリーブになる
  vec3 red = mix(${rgb(0xd23a24)}, ${rgb(0x8a3a38)}, smoothstep(0.3, 0.95, v));
  vec3 worn = mix(red, mix(${rgb(0x8e5a3a)}, ${rgb(0x565a3a)}, smoothstep(0.15, 0.55, v)), isTail);
  worn = mix(worn, ${rgb(0x4b3a3a)}, isPectoral * 0.85);
  web = mix(web, worn, dress);
  bone = mix(bone, worn * 0.6, dress);
  film = mix(film, max(film, 0.8), dress);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.95 - 0.3 * smoothstep(0.12, 0.5, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.8));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(0.98, 1.03, 1.08) + 0.22 * cos(6.2832 * (glance * 1.05 + vec3(0.1, 0.35, 0.55))); }`;

const { smoothstep } = MathUtils;

export const HIMEMASU: FishPlan = {
  key: 'himemasu',
  shape: SHAPE,
  // 湖の沖を数匹で泳ぎ、近くでは大きく映るので、単独の細かさにする
  details: LONE,
  build: { slim: 0.86, low: 0.86, eye: 1.36, grown: [0.8, 2.8], deepen: 0.2, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.2 },
  scales: { size: 0.0092, shrink: 0.0026 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    // 28cm から染まり始める。22〜35cm の群れの中で、3割ほどが紅くなる
    const spawning = quirk < 0.6;
    return { dress: spawning ? smoothstep(size, 27.5, 30.5) : 0, tone: 0.94 + 0.14 * ((quirk * 7.31) % 1) };
  },
};
