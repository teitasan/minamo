import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/**
 * ヘラブナの色と模様。大きなうろこが整然と並ぶ、銀白色の体。色はすむ所で変わるので、
 * 装いは婚姻色ではなく、池に居着いて黒褐色と真鍮色に染まった姿にする
 */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない。背では、えらの上の端からうなじへ斜めに境が上がる */
float scaled(vec4 q) {
  float nape = past(0.186 - 0.42 * (q.y - 0.09), 0.005, q.x + (cloud(q.xy * 90.0) - 0.5) * 0.008);
  return past(0.006, 0.003, gillGap(q)) * mix(1.0, nape, past(0.082, 0.006, q.y));
}
float headBone(vec4 q) { return 1.0 - scaled(q); }
/** えらの縁の線が見える高さ。うなじの近くでは、皮がつながって消える */
float gillSeen(vec4 q) { return 1.0 - past(0.086, 0.01, q.y); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.012; return 0.114 - (d > 0.0 ? 5.0 : 8.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.05, 0.01, q.y)) * past(-0.077, 0.008, q.y); }
/** えらぶたの骨。手前の上の角から、細い筋が扇に広がる。x は骨の上か、y は筋 */
vec2 operculum(vec4 q) {
  float on = past(0.006, 0.004, q.x - cheekEdge(q.y)) * (1.0 - past(-0.024, 0.004, gillGap(q))) * (1.0 - past(0.075, 0.008, q.y)) * past(-0.088, 0.01, q.y);
  vec2 from = q.xy - vec2(0.128, 0.052);
  float turn = atan(from.y, max(0.004, from.x));
  float rib = sin(turn * 96.0 + (noise(q.xy * 70.0) - 0.5) * 5.0) * (0.4 + 0.6 * noise(q.xy * vec2(60.0, 80.0) + 3.0));
  return vec2(on, on * smoothstep(0.02, 0.05, length(from)) * rib);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { float d = q.y + 0.004; return smoothstep(0.8, 0.826, q.x + 3.4 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1050.0))); }
/** 側線。うろこ1枚ごとに、短い管が1本ずつ並ぶ */
float pores(vec4 q) { return ridge(q.z, 0.0014) * smoothstep(-0.1, 0.5, sin(lattice(q).x * 6.2832)) * scaled(q) * (1.0 - tailRoot(q)); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.007 - 0.24 * (q.x - 0.012), 0.0024) * past(0.022, 0.006, q.x) * (1.0 - past(0.105, 0.012, q.x));
  float folds = (ridge(gillGap(q) + 0.014, 0.0022) + 0.7 * ridge(gillGap(q) + 0.026, 0.002)) * past(0.118, 0.01, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 鼻の穴。目の前に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0295, 0.0135)), size) + ridge(length(q.xy - vec2(0.0365, 0.018)), size * 0.9); }
/** 厚い唇。口の線の上下の帯 */
float lips(vec4 q) {
  float lip = overLip(q), wide = 0.0068 * sqrt(max(0.0, 1.0 - pow(q.x / 0.032, 4.0)));
  return past(-wide, 0.0012, lip) * (1.0 - past(wide, 0.0012, lip)) * step(q.x, 0.032);
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.03, 0.08, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.26, plate.y);
  h += 0.0006 * pores(q);
  h -= 0.0013 * ridge(gillGap(q) - 0.003, 0.0036) * gillSeen(q);
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  // えらぶたの骨の後ろに、薄い皮の縁取りが付く
  h -= 0.0005 * ridge(gillGap(q) + 0.021, 0.0028) * gillSeen(q) * past(-0.09, 0.01, q.y);
  h += 0.00006 * operculum(q).y;
  float lip = overLip(q);
  h -= 0.0022 * ridge(lip, 0.002) * mouth(q);
  // 鼻先の1点では面がすぼまるので、唇の盛り上がりを消して切れ目に見せない
  h += 0.0009 * lips(q) * past(0.0045, 0.003, q.x);
  h -= 0.0018 * nostrils(q, 0.0028);
  h -= 0.0009 * throat(q);
  h -= 0.0007 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 200.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.48, 0.25, smoothstep(0.0, 0.26, plate.y)), on) + 0.14 * smoothstep(0.3, 0.1, vLevel);
  float flank = smoothstep(0.12, 0.34, vLevel) * (1.0 - 0.5 * smoothstep(0.75, 0.97, vLevel));
  float cover = (1.0 - on) * past(0.075, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - 0.6 * tailRoot(q)) * flank * (on * (0.8 + 0.2 * plate.z) + cover * 0.8));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.52 * ridge(gillGap(q) - 0.004, 0.005) * gillSeen(q);
  shade *= 1.0 - 0.26 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q);
  shade *= 1.0 - 0.16 * ridge(gillGap(q) + 0.021, 0.003) * gillSeen(q) * past(-0.09, 0.01, q.y);
  shade *= 1.0 + 0.05 * operculum(q).y;
  shade *= 1.0 - 0.75 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.75 * nostrils(q, 0.0026);
  shade *= 1.0 - 0.3 * throat(q);
  shade *= 1.0 - 0.3 * pores(q);
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.242, -0.104)) * vec2(1.0, 0.55)), 0.012);
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color, vec3 iris) {
  float gap = eyeGap(q);
  return mix(mix(vec3(0.01), iris, smoothstep(0.46, 0.58, gap)), color, smoothstep(0.85, 0.95, gap));
}
/** うろこ1枚ごとの濃淡。面は明るく、縁に細い暗い線が回って、整った網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float rim = 1.0 - smoothstep(0.02, 0.17, plate.y);
  float tone = (0.98 + (plate.z - 0.5) * mix(0.05, 0.12, deep)) * mix(1.0 - 0.26 * deep, 1.05, smoothstep(0.24, 0.62, plate.x)) * (1.0 - mix(0.13, 0.42, deep) * rim);
  return mix(1.0, tone, scaled(q) * (1.0 - tailRoot(q)));
}
/** ふだんの色。背は青みのある暗い灰緑、体側は銀白、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 15.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x20251f)}, ${rgb(0x444b42)}, smoothstep(0.0, 0.14, level));
  color = mix(color, ${rgb(0x9ba19b)}, smoothstep(0.11, 0.33, level));
  color = mix(color, ${rgb(0xe3e5e1)}, smoothstep(0.29, 0.5, level));
  color = mix(color, ${rgb(0xfdfbf5)}, smoothstep(0.58, 0.82, level));
  color *= netting(q, 1.0 - smoothstep(0.24, 0.6, level) * 0.75);
  float head = headBone(q);
  vec3 face = mix(${rgb(0x262b25)}, ${rgb(0x5c6259)}, smoothstep(0.08, 0.34, level));
  face = mix(face, ${rgb(0xe2e2da)}, smoothstep(0.33, 0.54, level));
  face = mix(face, ${rgb(0xfaf4ec)}, smoothstep(0.66, 0.86, level));
  // えらぶたには、うすい金色が差す
  face = mix(face, ${rgb(0xb9b08c)}, operculum(q).x * smoothstep(0.2, 0.36, level) * (1.0 - smoothstep(0.36, 0.66, level + (mottle - 0.5) * 0.4)) * mix(0.15, 0.55, broad));
  color = mix(color, face, head);
  color = mix(color, ${rgb(0xb9a898)}, lips(q) * 0.7);
  color = mix(color, rootColor(q), tailRoot(q) * 0.45);
  return underEye(q, color * shadeAt(q), ${rgb(0xcfd1c8)});
}
/** 居着きの色。背は黒褐色、体側は真鍮色を帯び、肩とえらぶたが金色に光る。腹は淡い黄土 */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 15.0));
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.06;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x231e14)}, ${rgb(0x463a28)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x85705a)}, smoothstep(0.16, 0.4, level));
  color = mix(color, ${rgb(0xb8a48c)}, smoothstep(0.38, 0.62, level));
  color = mix(color, ${rgb(0xeee0cf)}, smoothstep(0.64, 0.88, level));
  // 肩のうろこは、1枚ずつ金色に光る
  float gold = mix(0.35, 1.0, smoothstep(0.1, 0.9, plate.z)) * smoothstep(0.35, 0.7, cloud(q.xz * 14.0 + 2.0)) * smoothstep(0.06, 0.24, plate.y) * smoothstep(0.52, 0.3, q.x) * smoothstep(0.1, 0.22, level) * (1.0 - smoothstep(0.5, 0.72, level));
  color = mix(color, ${rgb(0xd6a663)}, gold * 0.75);
  color *= netting(q, 1.0 - smoothstep(0.4, 0.85, level) * 0.55);
  float head = headBone(q);
  vec3 face = mix(${rgb(0x282115)}, ${rgb(0x57462f)}, smoothstep(0.08, 0.36, level));
  face = mix(face, ${rgb(0xb09878)}, smoothstep(0.36, 0.58, level));
  face = mix(face, ${rgb(0xe4d5bc)}, smoothstep(0.7, 0.9, level));
  // えらぶたの金色は、骨の筋に沿って光る所と、くすんだ所がまだらになる
  vec2 cover = operculum(q);
  float sheen = smoothstep(0.2, 0.8, cloud(q.xy * vec2(34.0, 26.0) + 5.0)) * (0.8 + 0.2 * cover.y);
  face = mix(face, mix(${rgb(0x86683c)}, ${rgb(0xc99a50)}, sheen), cover.x * smoothstep(0.14, 0.32, level) * (1.0 - smoothstep(0.45, 0.78, level + (mottle - 0.5) * 0.4)) * 0.62);
  color = mix(color, face, head);
  color = mix(color, ${rgb(0x9a8468)}, lips(q) * 0.7);
  color = mix(color, rootColor(q) * vec3(0.72, 0.62, 0.46), tailRoot(q) * 0.55);
  return underEye(q, color * shadeAt(q), ${rgb(0xc9bd98)});
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0);
  // 白っぽい銀の虹彩に、黒い瞳がくっきり見える
  vec3 iris = mix(mix(${rgb(0xc4c7be)}, ${rgb(0xe8e9e0)}, fibre), mix(${rgb(0xb09c6c)}, ${rgb(0xdccfa4)}, fibre), dress * 0.7);
  iris = mix(iris, ${rgb(0x4e5048)}, smoothstep(0.35, 0.95, sin(angle)) * 0.5);
  vec3 color = mix(${rgb(0xd9c581)}, iris, smoothstep(0.52, 0.59, r));
  color = mix(vec3(0.003), color, smoothstep(0.46, 0.5, r));
  return mix(color, ${rgb(0x6a6d64)}, smoothstep(1.04, 1.3, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float dusky = max(isTail, isDorsal);
  // 背びれと尾びれは、銀色の体と対照的に黒ずんだ灰色。下側のひれは淡い
  vec3 web = mix(${rgb(0xd6d2c6)}, ${rgb(0x767c77)}, dusky);
  vec3 bone = mix(${rgb(0xa09a8c)}, ${rgb(0x434843)}, dusky);
  float film = mix(0.42, 0.66, dusky);
  // 居着いた魚のひれは、黒褐色に濃くなる
  web = mix(web, mix(${rgb(0xb09c7c)}, ${rgb(0x5e5240)}, dusky), dress);
  bone = mix(bone, mix(${rgb(0x75654c)}, ${rgb(0x2f281c)}, dusky), dress);
  film = mix(film, mix(0.52, 0.74, dusky), dress);
  // 条の間に、黒い粒がにじむ。縁へ向かって濃い
  float smoke = (1.0 - ray) * smoothstep(0.3, 0.75, finNoise(vec2(fin.x * 1.9 + kind * 9.0, v * 5.0))) * mix(0.35, 1.0, dusky) * smoothstep(0.1, 0.5, v);
  // 尾びれは、上下の縁と先が黒ずむ
  float hem = isTail * max(smoothstep(0.62, 0.95, abs(u - 0.5) * 2.0), smoothstep(0.7, 1.0, v)) + isDorsal * smoothstep(0.74, 1.0, v) * 0.7;
  float dark = max(smoke * 0.55, hem * 0.6);
  web = mix(web, mix(${rgb(0x3a3e39)}, ${rgb(0x1f1a13)}, dress), dark);
  bone = mix(bone, mix(${rgb(0x2f332f)}, ${rgb(0x18140e)}, dress), dark * 0.7);
  // 背びれと尻びれの前の縁には、太く硬い棘が1本通る
  float spine = max(isDorsal, step(4.5, kind)) * (1.0 - smoothstep(0.3, 0.55, fin.x)) * (1.0 - smoothstep(0.9, 0.97, v));
  vec3 color = mix(mix(web, bone, ray), bone * 0.8, spine);
  return vec4(color, max(max(film, dark * 0.85), max(ray * 0.78, spine)));
}`;

/** 見る角度で、うすい青から金へわずかに移る。白い銀に見せるため、色の振れは小さい */
const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.2 * cos(6.2832 * (glance * 1.0 + vec3(0.12, 0.22, 0.42))); }`;

const { smoothstep } = MathUtils;

/** 体高があって輪郭が大きく曲がり、口も小さいので、群れの魚の上限の中で輪切りを増やす */
const DETAILS: FishPlan['details'] = {
  near: { ...SHOALING.near, rings: 78, around: 20, mouth: [5, 10] },
  mid: { ...SHOALING.mid, rings: 26 },
  far: { ...SHOALING.far, rings: 14 },
};

export const HERABUNA: FishPlan = {
  key: 'herabuna',
  shape: SHAPE,
  details: DETAILS,
  // 若い魚は体高が低く、ほかのフナと紛らわしい
  build: { slim: 0.88, low: 0.81, eye: 1.32, grown: [0.6, 2.2], deepen: 0, anal: [1, 1], supple: [0.5, 0.12], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.4, gleam: 0.14 },
  scales: { size: 0.0228, shrink: 0.0045 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const settled = quirk < 0.35;
    return { dress: settled ? smoothstep(size, 14, 22) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
