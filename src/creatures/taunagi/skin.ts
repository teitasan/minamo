import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { PLUG, SHAPE } from './form';

/** タウナギの色と模様。赤みのある黄褐色の、うろこのないぬめる皮に、黒い細かな斑が背ほど濃く散る。腹は橙色 */

const SHARED = /* glsl */ `
float trunk(vec4 q) { return past(0.004, 0.006, gillGap(q)); }
/** のどの下を横切る、1本につながったえら穴。横では、体の下3分の1で消える */
float slit(vec4 q, float wide) { return ridge(gillGap(q), wide) * (1.0 - smoothstep(0.012, 0.019, q.w)); }
/** 唇のひだ。上唇は厚く、下唇にかぶさる */
float lips(vec4 q) { float a = overLip(q); return (ridge(a - 0.0022, 0.0019) + 0.6 * ridge(a + 0.0019, 0.0015)) * (1.0 - past(0.036, 0.003, q.x)) * past(0.002, 0.002, q.x); }
/** 口角から後ろの下へ回る、頬の皮のしわ */
float cheek(vec4 q) { float d = q.y + 0.0125; return ridge(q.x - 0.0405 + 26.0 * d * d, 0.0015) * (1.0 - smoothstep(0.0055, 0.0095, abs(d))); }
/** のどの袋の、縦のひだ */
float folds(vec4 q) {
  float on = past(0.034, 0.012, q.x) * (1.0 - past(-0.004, 0.003, gillGap(q))) * smoothstep(0.003, 0.007, q.w) * (1.0 - smoothstep(0.017, 0.026, q.w));
  return on * (0.5 + 0.5 * sin((q.w + 0.1 * q.x) * 2300.0 + (noise(q.xw * vec2(110.0, 300.0)) - 0.5) * 2.6));
}
float nostril(vec4 q, float wide) { return ridge(length((q.xy - vec2(0.0158, 0.0036)) * vec2(0.75, 1.0)), wide) + 0.7 * ridge(length(q.xy - vec2(0.004, -0.001)), wide * 0.8); }
/** 側線のみぞ */
float line(vec4 q, float wide) { return ridge(q.z, wide) * past(0.084, 0.008, q.x) * (1.0 - past(0.95, 0.02, q.x)); }
/**
 * 黒い斑。体に沿って少し長い粒を、升目を傾けて散らす。fine は細かさ、much は出やすさ
 */
float dabs(vec2 at, float fine, float much) {
  vec2 p = mat2(0.86, 0.51, -0.51, 0.86) * (at * fine);
  vec2 cell = floor(p);
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) {
    for (float j = -1.0; j <= 1.0; j++) {
      vec2 c = cell + vec2(i, j);
      vec2 d = p - c - vec2(hash(c + 1.7), hash(c + 13.1));
      d = mat2(0.86, -0.51, 0.51, 0.86) * d;
      float size = mix(0.15, 0.34, hash(c + 2.9));
      found = max(found, step(hash(c + 4.7), much) * (1.0 - smoothstep(size * 0.5, size, length(d * vec2(0.62, 1.0)) + (noise(p * 3.0) - 0.5) * 0.22)));
    }
  }
  return found;
}
/** 頭の横に走る、黄色い虫食いの筋 */
float worms(vec4 q) {
  vec2 p = q.xy * vec2(250.0, 300.0) + (vec2(cloud(q.xy * 150.0), cloud(q.xy * 150.0 + 31.0)) - 0.5) * 3.0;
  float a = abs(noise(p) - 0.5) + 0.2 * smoothstep(0.42, 0.6, noise(q.xy * 330.0 + 5.0));
  float on = past(0.03, 0.01, q.x) * (1.0 - past(0.105, 0.022, q.x)) * smoothstep(0.05, 0.2, vLevel) * (1.0 - smoothstep(0.62, 0.78, vLevel));
  return (1.0 - smoothstep(0.03, 0.09, a)) * on;
}
/** 表面の高さ */
float relief(vec4 q) {
  float lip = overLip(q);
  float h = -0.0012 * ridge(lip, 0.0009) * mouth(q) + 0.0008 * lips(q);
  h -= 0.0004 * ridge(lip - 0.0048, 0.0013) * mouth(q) + 0.0002 * ridge(lip + 0.0042, 0.0012) * mouth(q) * past(0.008, 0.004, q.x);
  h -= 0.0009 * slit(q, 0.0017);
  h += 0.0003 * folds(q) - 0.0005 * cheek(q);
  h -= 0.0006 * nostril(q, 0.0009);
  h -= 0.0004 * line(q, 0.0009);
  // うろこのない皮の下に、筋肉の節が V 字に浮く
  h += 0.00011 * sin((q.x + 0.6 * abs(q.z)) * 390.0) * trunk(q) * smoothstep(0.004, 0.018, q.w) * smoothstep(0.1, 0.25, vLevel);
  h -= 0.0002 * ridge(eyeGap(q) - 1.3, 0.16);
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が水面を映して白けないように、下を向かせる
  h -= 0.8 * (${num(SHAPE.eye.y)} - q.y) * (1.0 - smoothstep(0.75, 1.0, eyeGap(q)));
  return h + 0.00007 * (cloud(q.xz * 260.0) - 0.5);
}
/** 粗さと、照り返す強さ。ぬめりで体側はつやがあり、背は水面を映して灰色に見えないように抑える */
vec2 finish(vec4 q) {
  float belly = smoothstep(0.55, 0.8, vLevel);
  return vec2(mix(0.66, 0.3, smoothstep(0.12, 0.45, vLevel)) + 0.05 * (cloud(q.xz * 80.0) - 0.5), max(worms(q) * 0.5, belly * 0.22));
}
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.78 * ridge(overLip(q), 0.0009) * mouth(q);
  shade *= 1.0 - 0.24 * ridge(overLip(q) - 0.0048, 0.0012) * mouth(q);
  shade *= 1.0 - 0.12 * ridge(overLip(q) + 0.0042, 0.0014) * mouth(q) * past(0.008, 0.004, q.x);
  shade *= 1.0 - 0.8 * slit(q, 0.0013);
  shade *= 1.0 - 0.22 * folds(q);
  shade *= 1.0 - 0.3 * cheek(q);
  shade *= 1.0 - 0.75 * nostril(q, 0.0008);
  shade *= mix(0.55, 1.0, smoothstep(0.95, 1.4, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0x85633a)}, smoothstep(0.46, 0.56, gap));
  // 口を開くと目の下の皮が伸びるので、色は目の球の縁より内側で終える
  return mix(eye, color, smoothstep(0.62, 0.76, gap));
}
vec3 bodyColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 60.0, q.z * 75.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 32.0));
  float on = trunk(q), rear = smoothstep(0.55, 0.85, q.x);
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.08;
  // 背は赤みのある暗い褐色。体側は黄褐色、腹は橙色へ、切れ目なく移る
  vec3 color = mix(${rgb(0x4a2409)}, ${rgb(0x8a4a14)}, smoothstep(0.0, 0.22, level));
  color = mix(color, ${rgb(0xc97a22)}, smoothstep(0.16, 0.42, level));
  color = mix(color, ${rgb(0xf09a36)}, smoothstep(0.42, 0.66, level));
  color = mix(color, ${rgb(0xffbb6c)}, smoothstep(0.66, 0.92, level));
  // 尾は橙が強い
  color = mix(color, ${rgb(0xd9741f)}, rear * smoothstep(0.16, 0.5, level) * 0.6);
  color *= 0.9 + 0.2 * mottle;
  // 節に沿った、斜めのうすい筋
  color *= 1.0 - 0.1 * smoothstep(0.3, 1.0, sin((q.x + 0.6 * abs(q.z)) * 390.0 + mottle * 1.6)) * on * smoothstep(0.24, 0.4, level);
  // 細かな黒い粒。背ほど密で、腹へ向かって消える
  vec3 ink = mix(${rgb(0x1a0f08)}, ${rgb(0x2c1a0c)}, mottle);
  float fall = 1.0 - smoothstep(0.5, 0.74, level);
  float dust = smoothstep(0.52, 0.66, noise(q.xz * vec2(420.0, 620.0)) * 0.6 + noise(q.xz * vec2(230.0, 330.0) + 9.0) * 0.4);
  color = mix(color, ink, dust * fall * mix(0.5, 0.3, smoothstep(0.1, 0.4, level)));
  float big = dabs(q.xz, 125.0, mix(0.74, 0.42, smoothstep(0.16, 0.5, level)) * fall);
  big = max(big, 0.85 * dabs(q.xz + 0.37, 230.0, mix(0.62, 0.3, smoothstep(0.2, 0.55, level)) * fall));
  // 背と腹の真ん中では、左右の絵が合わさって粒が蝶の形になるので、粒を消す
  big *= smoothstep(0.012, 0.05, vLevel);
  color = mix(color, ink, big * mix(0.9, 0.72, rear) * mix(0.8, 1.0, on));
  // 側線。暗いみぞの下に、淡い筋が沿う
  color = mix(color, ${rgb(0xffc26a)}, ridge(q.z - 0.0026, 0.0013) * line(q, 1.0) * 0.32);
  color = mix(color, ${rgb(0x2a190c)}, line(q, 0.00095) * (0.5 + 0.35 * mottle));
  // 頭。上は暗く、頬は黄色い虫食い模様、口先と唇は橙
  float head = 1.0 - on;
  color = mix(color, ${rgb(0x6a3a10)}, head * (1.0 - smoothstep(0.08, 0.26, level)) * 0.5);
  color = mix(color, ${rgb(0xf2bd4a)}, worms(q) * 0.7);
  // 口先から目を通って後ろへ、暗い筋
  color = mix(color, ink, ridge(q.y - 0.0036 - 0.1 * (q.x - 0.0225), 0.0019) * past(0.008, 0.003, q.x) * (1.0 - past(0.043, 0.008, q.x)) * 0.6);
  color = mix(color, ${rgb(0xb06a34)}, (1.0 - smoothstep(0.002, 0.012, q.x)) * 0.6);
  color = mix(color, ${rgb(0xd99a58)}, min(1.0, lips(q)) * 0.62);
  // のどの袋は赤みを帯び、うすい褐色のまだらが散る
  color = mix(color, ${rgb(0xf0966a)}, head * smoothstep(0.72, 0.9, vLevel) * 0.5);
  color = mix(color, ${rgb(0x9a5f34)}, head * smoothstep(0.42, 0.72, cloud(q.xw * 190.0)) * smoothstep(0.66, 0.84, vLevel) * 0.34);
  color = mix(color, ${rgb(0x9c3f2c)}, slit(q, 0.003) * 0.6);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at), angle = atan(at.y, at.x);
  // 皮に覆われた小さな目。虹彩は鈍い黄灰色で、瞳を淡い輪が囲む
  vec3 iris = mix(${rgb(0x6a5130)}, ${rgb(0x94754a)}, 0.5 + 0.5 * sin(angle * 11.0 + sin(angle * 5.0) * 2.0));
  vec3 color = mix(${rgb(0xdcc48c)}, iris, smoothstep(0.6, 0.72, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.56, r));
  return mix(color, ${rgb(0x4a2f16)}, smoothstep(0.92, 1.15, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, inout float ray, float dress) {
  // ひだに条はない。呼び出した側の値も 0 にして、条の盛り上がりが縞に見えないようにする
  ray = 0.0;
  if (abs(fin.z - ${num(PLUG)}) < 0.05) return vec4(${rgb(0x2a0f0d)}, 1.0);
  // 尾を縁取る皮のひだ。体と同じ色が縁へ向かって淡く透ける
  float flaw = finNoise(vec2(fin.x * 1.7, fin.y * 2.0 + fin.z * 30.0));
  vec3 color = mix(${rgb(0xa8621f)}, ${rgb(0xeeac58)}, smoothstep(0.1, 0.9, fin.y)) * (0.86 + 0.28 * flaw);
  return vec4(color, 0.75);
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(1.0, 0.98, 0.94), vec3(1.15, 1.0, 0.74), glance); }`;

export const TAUNAGI: FishPlan = {
  key: 'taunagi',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.84, low: 0.84, eye: 1.45, grown: [1.2, 4], deepen: 0, anal: [1, 1], supple: [1, 1], gait: GAITS.eel },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.2, gleam: 0.12 },
  // うろこはないので、共通の部品に渡す値だけを置く
  scales: { size: 0.0092, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt)' },
  look(_size, quirk) {
    return { dress: 0, tone: 0.84 + 0.3 * ((quirk * 7.31) % 1) };
  },
};
