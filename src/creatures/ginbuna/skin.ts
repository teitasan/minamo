import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ギンブナの色と模様。背はオリーブ褐色、体側は真鍮を帯びた銀。大きなうろこの1枚ずつが、暗い芯と明るい縁で網目に見える */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.15, 0.01, q.x) * past(0.066, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.002; return 0.143 - (d > 0.0 ? 5.0 : 10.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.042, 0.01, q.y)) * past(-0.06, 0.008, q.y) * headBone(q); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.772, 0.81, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1150.0))); }
/** えらぶたの真ん中の、放射状の筋が入る板 */
float cover(vec4 q) { return 1.0 - smoothstep(0.6, 1.12, length((q.xy - vec2(0.179, 0.0)) / vec2(0.032, 0.05))); }
float rays(vec4 q) { vec2 d = q.xy - vec2(0.152, 0.052); return sin(atan(d.y, d.x) * 46.0 + noise(q.xy * 90.0) * 2.5); }
/** 鼻の穴。前後2つが、皮のひだを挟んで並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0385, 0.027)), size) + ridge(length(q.xy - vec2(0.0465, 0.0325)), size * 1.3); }
/** 唇の厚み。口角へ向かって細くなる */
float lipWide(float s) { return 0.0068 * sqrt(max(0.0, 1.0 - pow(s / 0.0365, 4.0))); }
/** 上下の唇 */
float lips(vec4 q) { return past(-0.85 * lipWide(q.x), 0.0012, overLip(q)) * (1.0 - past(lipWide(q.x), 0.0012, overLip(q))) * step(q.x, 0.0365); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.048, 0.072, q.w);
  float jaw = ridge(q.w - 0.008 - 0.24 * (q.x - 0.014), 0.0024) * past(0.024, 0.006, q.x) * (1.0 - past(0.096, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0135, 0.002), 0.8 * ridge(gill + 0.0245, 0.002)) * past(0.11, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.07, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  // 前のうろこの下から出てくる所を低くして、重なりの際に段を作らない
  float h = (1.0 - tailRoot(q)) * on * 0.0012 * (1.0 - 0.6 * breast) * max(0.0, plate.x - 0.36) * smoothstep(0.0, 0.3, plate.y);
  h += on * 0.0006 * ridge(q.z, 0.0019) * (0.5 + 0.5 * sin(cell.x * 6.2832));
  h -= 0.0012 * ridge(gillGap(q) - 0.003, 0.0038) * (1.0 - past(0.07, 0.012, q.y));
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  h += 0.00006 * rays(q) * cover(q);
  // 口の線と、唇の縁
  float lip = overLip(q);
  h -= 0.0022 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0008 * ridge(lip - lipWide(q.x) - 0.0008, 0.0018) * mouth(q) * past(0.006, 0.003, q.x);
  h -= 0.0012 * nostrils(q, 0.0036);
  h -= 0.0008 * throat(q);
  h -= 0.0006 * ridge(eyeGap(q) - 1.2, 0.09);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 200.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.38, mix(0.46, 0.28, smoothstep(0.0, 0.3, plate.y)), on) + 0.1 * smoothstep(0.24, 0.08, vLevel);
  float flank = smoothstep(0.14, 0.42, vLevel) * (1.0 - 0.45 * smoothstep(0.78, 0.97, vLevel));
  float bony = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * mix(0.5, 1.0, smoothstep(0.4, 0.9, plate.x)) * (0.75 + 0.25 * plate.z) + bony * 0.7));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.004, 0.0052) * (1.0 - past(0.07, 0.014, q.y));
  shade *= 1.0 - 0.3 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q);
  shade *= 1.0 - 0.72 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.26 * ridge(overLip(q) - lipWide(q.x) - 0.0008, 0.0017) * mouth(q) * past(0.006, 0.003, q.x);
  shade *= 1.0 - 0.75 * min(1.0, nostrils(q, 0.0034));
  shade *= 1.0 - 0.28 * throat(q);
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 iris = mix(${rgb(0xd3cdb4)}, ${rgb(0x8d8770)}, smoothstep(0.52, 0.64, gap));
  return mix(mix(vec3(0.01), iris, smoothstep(0.42, 0.52, gap)), color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。芯は暗く、後ろの縁は明るく、重なりの際に細い陰が落ちる */
vec3 armour(vec4 q, vec3 color, float deep) {
  vec4 plate = scales(lattice(q));
  float core = 1.0 - smoothstep(0.42, 0.86, plate.x);
  float rim = smoothstep(0.03, 0.12, plate.y) * (1.0 - smoothstep(0.16, 0.34, plate.y));
  vec3 worn = color * mix(1.0, mix(0.66, 0.52, deep), core) * (0.95 + 0.14 * plate.z);
  worn = mix(worn, worn * 1.25 + ${rgb(0x2a2818)}, rim * mix(0.65, 0.85, deep));
  worn *= mix(mix(0.7, 0.5, deep), 1.0, smoothstep(0.0, 0.1, plate.y));
  return mix(color, worn, scaled(q));
}
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 15.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x2a2416)}, ${rgb(0x55492b)}, smoothstep(0.0, 0.16, level));
  color = mix(color, ${rgb(0xa08f66)}, smoothstep(0.13, 0.34, level));
  color = mix(color, ${rgb(0xd5cbb0)}, smoothstep(0.34, 0.6, level));
  color = mix(color, ${rgb(0xf9f5ea)}, smoothstep(0.64, 0.88, level));
  // 体の中ほどが、尾までうっすら暗い
  color *= 1.0 - 0.2 * ridge(q.y - 0.004, 0.03) * past(0.27, 0.05, q.x);
  color = armour(q, color, 1.0 - smoothstep(0.3, 0.8, level) * 0.8);
  // 側線の細い管。うろこ1枚ずつに途切れる
  color *= 1.0 - 0.3 * ridge(q.z, 0.0016) * scaled(q) * smoothstep(-0.2, 0.5, sin(lattice(q).x * 6.2832)) * (1.0 - tailRoot(q));
  // 頭。上は暗い褐色、頬とえらぶたは鈍い真鍮色、あごの下は白い
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x2c271b)}, ${rgb(0x645a41)}, smoothstep(0.1, 0.36, level));
  face = mix(face, ${rgb(0xb9ae92)}, smoothstep(0.32, 0.52, level));
  face = mix(face, ${rgb(0xf4eedf)}, smoothstep(0.7, 0.92, level));
  face = mix(face, ${rgb(0xc4b68c)} * (0.94 + 0.09 * rays(q)), cover(q) * (0.4 + 0.5 * mottle));
  // えらぶたの上の角の、暗い斑
  face = mix(face, ${rgb(0x3a3522)}, ridge(length((q.xy - vec2(0.171, 0.05)) * vec2(0.62, 1.0)), 0.0115) * 0.7);
  face = mix(face, ${rgb(0x4d4631)}, past(0.05, 0.02, q.x) * smoothstep(0.58, 0.95, noise(q.xy * 300.0)) * (1.0 - smoothstep(0.55, 0.75, level)) * 0.35);
  face = mix(face, ${rgb(0x9c8d6c)}, lips(q) * 0.6);
  color = mix(color, face, head);
  // 胸びれの付け根の、暗い斑
  color = mix(color, ${rgb(0x2e2919)}, ridge(length((q.xy - vec2(0.226, -0.072)) * vec2(1.0, 0.62)), 0.0105) * 0.75);
  color = mix(color, rootColor(q), tailRoot(q) * 0.55);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0);
  // 瞳を白く細い輪が囲み、その外は煤けた褐色、縁へ向かって銀に戻る
  vec3 iris = mix(${rgb(0x4d4636)}, ${rgb(0x746b52)}, fibre);
  iris = mix(iris, ${rgb(0xb5b3a2)}, smoothstep(0.78, 0.98, r) * (1.0 - 0.7 * smoothstep(0.2, 0.9, sin(angle))));
  vec3 color = mix(${rgb(0xf1ecd8)}, iris, smoothstep(0.55, 0.61, r));
  color = mix(vec3(0.003), color, smoothstep(0.44, 0.47, r));
  return mix(color, ${rgb(0x3a3628)}, smoothstep(1.02, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isLow = 1.0 - max(isTail, isDorsal);
  // 背びれと尾びれは煤けた灰褐色、下のひれは淡い
  vec3 web = mix(${rgb(0x8f836b)}, ${rgb(0xcabfa3)}, isLow);
  vec3 bone = mix(${rgb(0x75684f)}, ${rgb(0xa39573)}, isLow);
  float smoke = finNoise(vec2(fin.x * 1.3 + kind * 7.0, v * 5.0));
  web *= 0.86 + 0.28 * smoke;
  // 縁へ向かって、わずかに暗くなる
  web = mix(web, ${rgb(0x45412f)}, (1.0 - 0.6 * isLow) * smoothstep(0.6, 0.98, v) * 0.5);
  float film = mix(0.62, 0.46, isLow);
  // 背びれと尻びれの一番前は、のこぎりの歯をもつ硬い棘
  float spine = (isDorsal * (1.0 - smoothstep(0.028, 0.05, u)) + isAnal * (1.0 - smoothstep(0.06, 0.11, u))) * (1.0 - smoothstep(0.8, 0.92, v));
  web = mix(web, ${rgb(0x3c3623)}, spine);
  bone = mix(bone, ${rgb(0x3c3623)}, spine);
  film = max(film, spine * 0.95);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.4 * smoothstep(0.1, 0.45, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.8));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.1, 1.04, 0.9) + 0.14 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

export const GINBUNA: FishPlan = {
  key: 'ginbuna',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.88, low: 0.9, eye: 1.3, grown: [0.5, 1.6], deepen: 0, anal: [1, 1], supple: [0.55, 0.15], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.36, gleam: 0.17 },
  scales: { size: 0.0242, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  // ほとんどが雌で、婚姻色は出ない。明るさだけを個体ごとに変える
  look: (_size, quirk) => ({ dress: 0, tone: 0.86 + 0.24 * ((quirk * 7.31) % 1) }),
};
