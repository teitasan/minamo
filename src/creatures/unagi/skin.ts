import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import type { FishPlan } from '../fish/plan';
import { NOSTRIL, PLUG, SHAPE, UNDER, UPPER } from './form';

/** ウナギの色と模様。背は暗いオリーブ、腹は黄みのある白の黄ウナギ。海へ下る前の大きな個体は、黒い背といぶし銀の腹の銀ウナギになる */

const SHARED = /* glsl */ `
/** えらの穴より後ろの皮。うろこは皮の下に埋もれて見えない */
float trunk(vec4 q) { return past(0.002, 0.004, gillGap(q)); }
/** えらの穴。胸びれの付け根のすぐ前にある、三日月形の短い切れ込み */
float gillSlit(vec4 q, float wide) {
  float y = q.y + 0.0062;
  return ridge(q.x - 0.1208 + 55.0 * y * y, wide) * (1.0 - smoothstep(0.0055, 0.0095, abs(y)));
}
/** 側線の孔が、等しい間隔で並ぶ */
float linePores(vec4 q) {
  float x = fract(q.x / 0.0095) - 0.5;
  return ridge(length(vec2(x * 0.0095, q.z)), 0.0008) * past(0.1, 0.01, q.x) * (1.0 - past(0.955, 0.01, q.x));
}
/** 頭の感覚の孔。口先から目の上、上唇の上、下あごに並ぶ */
float headPores(vec4 q, float wide) {
  float found = 0.0;
  for (float i = 0.0; i < 5.0; i++) {
    float s = 0.0105 + i * 0.0068;
    found += ridge(length(q.xy - vec2(s, ${num(SHAPE.lip.start)} + 0.0036 - 0.03 * s)), wide);
    found += ridge(length(q.xy - vec2(s + 0.001, ${num(SHAPE.lip.start)} - 0.0042 - 0.18 * s)), wide);
  }
  found += ridge(length(q.xy - vec2(0.0125, 0.0008)), wide) + ridge(length(q.xy - vec2(0.0165, 0.0032)), wide);
  return min(1.0, found);
}
/** 後ろの鼻の穴。目のすぐ前に開く */
float nostril(vec4 q, float wide) { return ridge(length((q.xy - vec2(0.0195, 0.0022)) * vec2(0.8, 1.0)), wide); }
/** 唇のひだ。上下とも、口の線に沿って厚い */
float lips(vec4 q) { float a = overLip(q); return (ridge(a - 0.0015, 0.0012) + ridge(a + 0.0016, 0.0013)) * (1.0 - past(0.0365, 0.0025, q.x)) * past(0.0045, 0.002, q.x); }
/** のどの両わきに走る、えらの膜の細いひだ */
float folds(vec4 q) {
  float on = past(0.05, 0.012, q.x) * (1.0 - past(0.106, 0.006, q.x)) * smoothstep(0.004, 0.01, q.w) * (1.0 - smoothstep(0.02, 0.029, q.w));
  float across = q.w + 0.12 * (q.x - 0.08) - 3.0 * (q.x - 0.08) * (q.x - 0.08);
  return on * (0.5 + 0.5 * sin(across * 2600.0 + (noise(q.xw * vec2(90.0, 260.0)) - 0.5) * 2.4));
}
/** 頬のふくらみの後ろの縁 */
float cheek(vec4 q) { float d = q.y + 0.004; return ridge(q.x - 0.082 + 34.0 * d * d, 0.0022) * (1.0 - smoothstep(0.009, 0.014, abs(d))); }
/** のどの真ん中のみぞと、下あごの骨の縁。先で左右が合わさる */
float throat(vec4 q) {
  float middle = ridge(q.w, 0.0011) * past(0.012, 0.006, q.x) * (1.0 - past(0.075, 0.02, q.x));
  float jaw = ridge(q.w - 0.0125 * sqrt(clamp((q.x - 0.008) / 0.04, 0.0, 1.0)), 0.0012) * past(0.01, 0.004, q.x) * (1.0 - past(0.052, 0.012, q.x));
  return max(0.7 * middle, jaw);
}
/** 表面の高さ */
float relief(vec4 q) {
  float lip = overLip(q);
  float h = -0.0011 * ridge(lip, 0.00085) * mouth(q);
  h += 0.0005 * lips(q);
  h -= 0.0005 * ridge(lip + 0.0034, 0.0008) * mouth(q) * past(0.008, 0.004, q.x);
  h -= 0.0009 * gillSlit(q, 0.0016);
  h -= 0.0003 * throat(q);
  h += 0.0002 * folds(q) - 0.00025 * cheek(q);
  h -= 0.0005 * nostril(q, 0.0009) + 0.00022 * headPores(q, 0.0007);
  h -= 0.0002 * linePores(q);
  // 筋肉の節が、ぬめる皮の下にうっすらと浮く
  h += 0.00009 * sin((q.x + 0.5 * abs(q.z)) * 420.0) * trunk(q) * smoothstep(0.004, 0.02, q.w) * smoothstep(0.24, 0.4, vLevel) * (1.0 - past(0.94, 0.02, q.x));
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が水面を映して白けないように、下を向かせる
  h -= 0.8 * (${num(SHAPE.eye.y)} - q.y) * (1.0 - smoothstep(0.75, 1.0, eyeGap(q)));
  return h + 0.00006 * (cloud(q.xz * 260.0) - 0.5);
}
/** 金色の細かな照り。頬の下と、体側の色の境に散る */
float glint(vec4 q) {
  float front = (1.0 - smoothstep(0.3, 0.75, q.x)) * past(0.036, 0.008, q.x);
  return smoothstep(0.42, 0.7, cloud(q.xz * vec2(120.0, 190.0))) * front * ridge(vLevel - 0.56, 0.13);
}
/** 粗さと、照り返す強さ。ぬめりが強いので、うろこの魚よりなめらかにする */
vec2 finish(vec4 q) {
  float belly = smoothstep(0.52, 0.7, vLevel) * (1.0 - 0.75 * smoothstep(0.42, 0.75, q.x));
  // 背は、水面の映り込みで灰色に見えないように、つやを抑える
  return vec2(mix(0.5, 0.27, smoothstep(0.1, 0.42, vLevel)) + 0.05 * (cloud(q.xz * 80.0) - 0.5), max(glint(q), belly * 0.4));
}
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.72 * ridge(overLip(q), 0.00085) * mouth(q);
  shade *= 1.0 - 0.3 * ridge(overLip(q) + 0.0034, 0.0009) * mouth(q) * past(0.008, 0.004, q.x);
  shade *= 1.0 - 0.2 * ridge(overLip(q) - 0.0033, 0.0009) * mouth(q) * past(0.006, 0.003, q.x);
  shade *= 1.0 - 0.62 * gillSlit(q, 0.0014);
  shade *= 1.0 - 0.17 * folds(q);
  shade *= 1.0 - 0.24 * throat(q);
  shade *= 1.0 - 0.1 * cheek(q);
  shade *= 1.0 - 0.8 * nostril(q, 0.0009);
  shade *= mix(0.55, 1.0, smoothstep(0.95, 1.35, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0xb98a45)}, smoothstep(0.46, 0.56, gap));
  // 口を開くと目の下の皮が伸びるので、色は目の球の縁より内側で終える
  return mix(eye, color, smoothstep(0.7, 0.82, gap));
}
/** 背の暗い色が終わる所（背から腹までの割合）。頭では目のすぐ下、胴では体の真ん中、尾では腹の縁まで下りる */
float borderAt(float s) {
  float at = mix(0.62, 0.47, smoothstep(0.012, 0.05, s));
  at = mix(at, 0.56, smoothstep(0.2, 0.42, s));
  return mix(at, 1.12, smoothstep(0.42, 0.8, s));
}
vec3 bodyColor(vec4 q, float silver) {
  float mottle = cloud(vec2(q.x * 60.0, q.z * 75.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 30.0));
  float fine = noise(q.xz * 620.0) * 0.55 + noise(q.xz * 330.0 + 9.0) * 0.45;
  float border = borderAt(q.x);
  float level = vLevel + (broad - 0.5) * 0.05 + (mottle - 0.5) * 0.06;
  // 背は暗く、体側へ向かって黄みのあるオリーブになる
  vec3 back = mix(${rgb(0x30280f)}, ${rgb(0x57481c)}, smoothstep(0.02, 0.24, level));
  back = mix(back, ${rgb(0x86702f)}, smoothstep(0.2, 0.5, level) * mix(0.5, 1.0, smoothstep(0.3, 0.7, q.x)));
  back = mix(back, ${rgb(0xb39a58)}, smoothstep(0.46, 0.85, level) * smoothstep(0.42, 0.8, q.x));
  vec3 belly = mix(${rgb(0xf2dd9c)}, ${rgb(0xfff0cc)}, smoothstep(0.6, 0.84, level));
  belly = mix(belly, ${rgb(0xe2c886)}, smoothstep(0.42, 0.68, q.x) * 0.8);
  // 銀ウナギ。背は黒褐色、腹は銀白で、境に赤銅色が差す
  back = mix(back, mix(${rgb(0x14130f)}, ${rgb(0x3a342a)}, smoothstep(0.05, 0.6, level)), silver);
  belly = mix(belly, mix(${rgb(0xb9b2a2)}, ${rgb(0xeeeeea)}, smoothstep(0.55, 0.8, level)), silver);
  // 境は、黒い色素の細かな点になってほどける
  float soft = mix(0.05, 0.13, smoothstep(0.16, 0.44, q.x)) * mix(1.0, 0.6, silver);
  float down = (level - border) / soft;
  float ground = smoothstep(-1.0, 0.8, down + (fine - 0.5) * 1.3);
  vec3 color = mix(back, belly, ground);
  float seam = ridge(down, 1.1) * (1.0 - smoothstep(0.5, 0.8, q.x));
  color = mix(color, mix(${rgb(0xc3a245)}, ${rgb(0x8d5f3a)}, silver), seam * mix(0.42, 0.34, silver));
  color = mix(color, ${rgb(0x3f3819)}, smoothstep(0.6, 0.78, fine) * ridge(down - 0.4, 1.3) * 0.4);
  // 頬の下は、金色を帯びて明るい
  color = mix(color, mix(${rgb(0xf3dc8a)}, ${rgb(0xe2ddcc)}, silver), glint(q) * ground * 0.7);
  // 節に沿った、斜めのうすい筋
  float rib = smoothstep(0.35, 1.0, sin((q.x + 0.75 * q.z) * 420.0 + mottle * 1.6));
  color *= 1.0 + 0.09 * rib * trunk(q) * smoothstep(0.34, 0.5, level) * (1.0 - smoothstep(0.7, 0.9, level) * (1.0 - smoothstep(0.5, 0.7, q.x)));
  color *= 0.94 + 0.12 * mottle;
  // 側線の孔と、頭の孔は、白い小さな点に見える
  color = mix(color, mix(${rgb(0xc9bf92)}, ${rgb(0xa9a698)}, silver), linePores(q) * 0.38);
  color = mix(color, ${rgb(0xd8cfa8)}, headPores(q, 0.00055) * 0.45);
  // 口先と上唇は赤みのある黄褐色、下唇は淡い
  float upper = smoothstep(-0.0004, 0.0006, overLip(q));
  color = mix(color, mix(${rgb(0xd9c48c)}, ${rgb(0x8c7440)}, upper) * mix(1.0, 0.62, silver * upper), lips(q) * 0.7);
  color = mix(color, ${rgb(0x8a6a3c)} * mix(1.0, 0.55, silver), (1.0 - smoothstep(0.003, 0.014, q.x)) * 0.55);
  // のどには、灰褐色のうすいまだらが散る
  color = mix(color, ${rgb(0x8f8260)}, smoothstep(0.35, 0.8, cloud(mat2(0.8, 0.6, -0.6, 0.8) * q.xw * 210.0)) * (1.0 - past(0.1, 0.03, q.x)) * smoothstep(0.7, 0.85, vLevel) * 0.32);
  // えらの穴の縁は、赤みを帯びる
  color = mix(color, ${rgb(0xb27864)}, gillSlit(q, 0.003) * 0.4);
  // 尾の先は、ひれの色へ溶け込む
  color = mix(color, mix(${rgb(0x85713a)}, ${rgb(0x2b2721)}, silver), smoothstep(0.9, 0.965, q.x) * 0.8);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 虹彩は赤銅色で、瞳のすぐ外を金色の細い輪が囲む
  vec3 iris = mix(${rgb(0x7c4a22)}, ${rgb(0xc07a3a)}, 0.5 + 0.5 * sin(angle * 17.0 + sin(angle * 5.0) * 2.0));
  iris = mix(iris, ${rgb(0x4a3418)}, smoothstep(0.2, 0.95, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xe6c66c)}, iris, smoothstep(0.58, 0.68, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.55, r));
  return mix(color, ${rgb(0x3a331c)}, smoothstep(0.95, 1.2, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  if (abs(kind - ${num(NOSTRIL)}) < 0.05) return vec4(mix(${rgb(0xa8966a)}, ${rgb(0xe6dcbc)}, smoothstep(0.2, 0.7, v)), 1.0);
  if (abs(kind - ${num(PLUG)}) < 0.05) return vec4(${rgb(0x2a0f0d)}, 1.0);
  float flaw = finNoise(vec2(fin.x * 0.9, v * 2.0 + kind * 30.0));
  if (kind < 3.5) {
    // 胸びれ。付け根は橙を帯び、先は透ける。銀ウナギでは黒い
    vec3 web = mix(${rgb(0xc08a3a)}, ${rgb(0xc9bb8a)}, smoothstep(0.1, 0.65, v));
    vec3 bone = mix(${rgb(0x96682c)}, ${rgb(0x85764a)}, smoothstep(0.1, 0.7, v));
    web = mix(web, ${rgb(0x1e1c1a)}, dress * 0.92);
    bone = mix(bone, ${rgb(0x3a3630)}, dress * 0.9);
    float film = mix(0.8, 0.5, smoothstep(0.05, 0.6, v));
    return vec4(mix(web, bone, ray), max(mix(film, 0.88, dress), ray * 0.8));
  }
  // 背から尾を回って尻まで続くひれ。尾へ向かって濃くなり、縁が黒ずむ
  float under = step(${num((UPPER + UNDER) / 2)}, kind);
  float rear = smoothstep(0.42, 0.82, u);
  vec3 web = mix(${rgb(0xb0944a)}, ${rgb(0xe6d096)}, under);
  web = mix(web, ${rgb(0x927a3e)}, rear * 0.85);
  vec3 stick = web * 0.66;
  float rim = smoothstep(mix(0.96, 0.6, rear), 1.0, v + (flaw - 0.5) * 0.1) * mix(0.35, 1.0, rear) * mix(1.0, 0.35, under * (1.0 - rear));
  web = mix(web, ${rgb(0x2a2518)}, dress * mix(0.85, 0.6, under * (1.0 - rear)));
  vec3 color = mix(web, stick, ray * 0.5) * (0.88 + 0.24 * flaw);
  color = mix(color, ${rgb(0x2a2114)}, rim * 0.8);
  // 濃さを途中で変えると、標本を間引く数が切り替わる所に段が出る。どこも同じ濃さにして、色だけを変える
  return vec4(color, mix(0.75, 1.0, dress));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.95, 1.0, 1.06), vec3(1.1, 1.03, 0.84), glance); }`;

const { smoothstep } = MathUtils;

/** 条の多い長いひれを、条ごとに1列の膜で張る。胴は細長く大きく曲がるので、輪切りを群れの魚より増やす。上限は群れの魚と同じ */
const DETAILS: FishPlan['details'] = {
  near: { rings: 80, around: 20, eyes: [18, 8], mouth: [4, 8], fins: { between: 1, rows: 4, sheet: true } },
  mid: { rings: 30, around: 8, eyes: [6, 3], mouth: [1, 4], fins: { between: 0.34, rows: 2, sheet: true } },
  far: { rings: 14, around: 4, eyes: null, mouth: null, fins: { between: 0.09, rows: 1, sheet: true } },
};

export const UNAGI: FishPlan = {
  key: 'unagi',
  shape: SHAPE,
  details: DETAILS,
  build: { slim: 0.86, low: 0.86, eye: 1.4, grown: [1.5, 5], deepen: 0, anal: [1, 1], supple: [1, 1], gait: GAITS.eel },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.2, gleam: 0.15 },
  // うろこは見せないので、共通の部品に渡す値だけを置く
  scales: { size: 0.0092, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt, 0.0)', dress: 'bodyColor(vAt, 1.0)' },
  // 装いは、海へ下る前の銀ウナギ。大きく育った個体の一部だけが変わる
  look(size, quirk) {
    return { dress: quirk < 0.3 ? smoothstep(size, 48, 62) : 0, tone: 0.9 + 0.18 * ((quirk * 7.31) % 1) };
  },
};
