import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { KEEL, SHAPE, TAIL_ROOT } from './form';

/** ワタカの色と模様。背は金色を帯びたオリーブ色、体側は一枚ずつ縁の明るいうろこが並ぶ銀色で、尾の付け根が白く光る。産卵期にも婚姻色は出ない */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはなく、うなじの段から始まる */
float scaled(vec4 q) {
  float nape = past(0.128, 0.01, q.x) * past(0.036, 0.01, q.y);
  return max(past(0.005, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.004; return 0.113 - (d > 0.0 ? 2.0 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.03, 0.008, q.y)) * past(-0.056, 0.007, q.y); }
/** えらぶたの下の骨の継ぎ目 */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) ? 1.0 : q.y + 0.05 - 0.62 * (q.x - 0.112); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.83, 0.852, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0275, 0.0145)), size) + ridge(length(q.xy - vec2(0.0345, 0.0165)), size * 0.9); }
/** 腹の下の縁の峰。腹びれから尻びれまで続く */
float keel(vec4 q) { return ridge(q.w, 0.0042) * past(${num(KEEL.from)}, 0.012, q.x) * (1.0 - past(${num(KEEL.to)}, 0.008, q.x)); }
/** のどの中央の溝と、えらの膜のひだ */
float throat(vec4 q) {
  float jaw = ridge(q.w - 0.004 - 0.16 * (q.x - 0.01), 0.002) * past(0.018, 0.006, q.x) * (1.0 - past(0.075, 0.01, q.x));
  float gill = gillGap(q), folds = 0.0;
  for (float i = 1.0; i < 4.0; i++) folds += ridge(gill + 0.0085 * i, 0.002) * (1.0 - 0.18 * i);
  return max(jaw, folds * (1.0 - smoothstep(0.026, 0.044, q.w)) * past(0.003, 0.002, q.w));
}

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00068 * (1.0 - 0.5 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0015) * (0.55 + 0.45 * sin(cell.x * 6.2832)) * (1.0 - tailRoot(q));
  h += 0.0016 * keel(q);
  h -= 0.0012 * ridge(gillGap(q) - 0.003, 0.0034) * (1.0 - past(0.05, 0.01, q.y));
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.0028) * cheekSeen(q) * headBone(q);
  h -= 0.0004 * ridge(coverSeam(q), 0.0022) * headBone(q) * past(-0.07, 0.006, q.y);
  // 口の線と、上唇の縁
  float lip = overLip(q) * 0.78;
  h -= 0.0021 * ridge(lip, 0.002) * mouth(q);
  h -= 0.0009 * ridge(lip - 0.0072, 0.0018) * mouth(q) * past(0.004, 0.003, q.x);
  h -= 0.0008 * throat(q);
  h -= 0.0018 * nostril(q, 0.0024);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.00025 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.35, mix(0.44, 0.25, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.18, 0.4, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.04, 0.016, q.x) * past(0.95, 0.05, eyeGap(q));
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.72 + 0.28 * plate.z) + cover * 0.9));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.0038, 0.0048) * (1.0 - past(0.05, 0.012, q.y));
  shade *= 1.0 - 0.32 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q) * headBone(q);
  shade *= 1.0 - 0.18 * ridge(coverSeam(q), 0.0022) * headBone(q) * past(-0.07, 0.006, q.y);
  shade *= 1.0 - 0.8 * ridge(overLip(q) * 0.78, 0.0021) * mouth(q);
  shade *= 1.0 - 0.28 * ridge(overLip(q) * 0.78 - 0.0072, 0.0018) * mouth(q) * past(0.004, 0.003, q.x);
  shade *= 1.0 - 0.24 * throat(q);
  shade *= 1.0 - 0.75 * min(1.0, nostril(q, 0.0023));
  shade *= 1.0 - 0.2 * ridge(q.w - 0.0065, 0.004) * past(${num(KEEL.from)}, 0.012, q.x) * (1.0 - past(${num(KEEL.to)}, 0.008, q.x));
  shade *= mix(0.42, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.008), ${rgb(0xb8b48c)}, smoothstep(0.52, 0.64, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。ほかの銀色のコイ科と逆に、真ん中が暗く縁が明るいので、体側に明るい網目が浮く */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float rim = 1.0 - smoothstep(0.1, 0.34, plate.y);
  float tone = mix(1.0, mix(0.72, 1.3, rim), deep) * (1.0 + (plate.z - 0.5) * 0.16) * mix(0.9, 1.0, smoothstep(0.2, 0.6, plate.x));
  return mix(1.0, tone, scaled(q));
}
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.07 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x3d4022)}, ${rgb(0x74764a)}, smoothstep(0.0, 0.22, level));
  // 体側の上は、灰色の帯がかすむ。その下は銀、腹は白
  color = mix(color, ${rgb(0x8d9a9b)}, smoothstep(0.22, 0.33, level));
  color = mix(color, ${rgb(0xd3dddd)}, smoothstep(0.38, 0.56, level));
  color = mix(color, ${rgb(0xf7f8f3)}, smoothstep(0.66, 0.86, level));
  // 背と体側の境を、金色の筋が尾まで走る
  color = mix(color, ${rgb(0xcfc27a)}, ridge(level - 0.25, 0.026) * past(0.2, 0.06, q.x) * mix(0.25, 0.6, smoothstep(0.35, 0.65, cloud(vec2(q.x * 24.0, 3.0)))));
  color *= netting(q, 1.0 - 0.75 * smoothstep(0.6, 0.86, level));
  // 尾の付け根は、うろこの色が抜けて白く光る
  color = mix(color, ${rgb(0xf4f6f2)}, past(0.74, 0.05, q.x + (mottle - 0.5) * 0.03) * smoothstep(0.1, 0.3, level) * 0.9);
  // 側線は、暗い点の並びに見える
  color *= 1.0 - 0.5 * ridge(q.z, 0.0019) * scaled(q) * (0.62 + 0.38 * sin(lattice(q).x * 6.2832)) * (1.0 - past(0.76, 0.03, q.x));
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x46472c)}, ${rgb(0x7b7950)}, smoothstep(0.08, 0.3, level));
  face = mix(face, ${rgb(0xe9ecea)} * (0.88 + 0.24 * cloud(q.xy * vec2(46.0, 30.0))), smoothstep(0.26, 0.48, level) * past(0.03, 0.014, q.x));
  // えらぶたの上は、金色に照る
  face = mix(face, ${rgb(0xcdbf72)}, past(0.0, 0.006, q.x - cheekEdge(q.y)) * ridge(q.y - 0.016, 0.022) * smoothstep(0.3, 0.7, cloud(q.xy * vec2(70.0, 60.0))) * 0.6);
  // 口先は桃色がかった淡い茶色
  face = mix(face, ${rgb(0xb79a7c)}, (1.0 - smoothstep(0.012, 0.04, q.x)) * smoothstep(0.05, 0.2, vLevel) * 0.7);
  face = mix(face, ${rgb(0xf0e6da)}, (1.0 - past(-0.002, 0.003, overLip(q))) * (1.0 - past(0.05, 0.02, q.x)) * 0.8);
  color = mix(color, face, head);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at * vec2(at.x > 0.0 ? 0.94 : 1.0, 0.96));
  float angle = atan(at.y, at.x);
  // 淡い銀の虹彩で、上半分が黄色い
  vec3 iris = mix(${rgb(0xb9bcaa)}, ${rgb(0xdad9c2)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0xcdb547)}, smoothstep(-0.2, 0.9, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xdcc65c)}, iris, smoothstep(0.55, 0.63, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.54, r));
  return mix(color, ${rgb(0x3b3c2a)}, smoothstep(0.88, 1.12, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  // 背びれと尾びれは黄みを帯びた灰色で、縁が煤ける。ほかは白っぽく透ける
  float dusky = max(isTail, isDorsal);
  vec3 web = mix(${rgb(0xe9ecdc)}, ${rgb(0xcac89c)}, dusky);
  web = mix(web, ${rgb(0x55573f)}, dusky * smoothstep(0.62, 1.0, v) * 0.6);
  vec3 bone = mix(${rgb(0xb9bda6)}, ${rgb(0x77775a)}, dusky);
  // 尾びれの付け根は、体の端の白さを引き継ぐ
  float root = isTail * (1.0 - smoothstep(0.04, 0.3, v));
  web = mix(web, ${rgb(0xe6e7dc)}, root);
  bone = mix(bone, ${rgb(0xc2c3b2)}, root);
  float film = mix(0.4, 0.62, dusky);
  // 前の縁の条は太い
  float lead = isDorsal * (1.0 - smoothstep(0.04, 0.14, u));
  film = max(film, max(lead * 0.8, isTail * (0.92 - 0.3 * smoothstep(0.1, 0.45, v))));
  return vec4(mix(web, bone, max(ray, lead * 0.7)), max(film, ray * 0.78));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.05, 1.05, 1.0) + 0.24 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.2, 0.55))); }`;

export const WATAKA: FishPlan = {
  key: 'wataka',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.84, low: 0.82, eye: 1.34, grown: [0.6, 2.2], deepen: 0, anal: [1, 1], supple: [0.68, 0.27], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.16 },
  scales: { size: 0.0152, shrink: 0.0052 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  look(_size, quirk) {
    return { dress: 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
