import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, SHOULDER, TAIL_ROOT } from './form';

/** クサフグの色と模様。暗い緑褐色の背に白い水玉が散り、胸びれの後ろに黒い斑、腹は真っ白。うろこはなく、背と腹に細かい棘がある */

const { lip } = SHAPE;

const SHARED = /* glsl */ `
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.782, 0.81, q.x + 2.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
/** 口を囲む、厚く柔らかい唇 */
float lips(vec4 q) {
  float above = overLip(q), wide = above > 0.0 ? 0.0095 : 0.0085;
  return smoothstep(1.0, 0.72, length(vec2(max(0.0, q.x - 0.014) / ${num(lip.end - 0.006)}, above / wide)));
}
/** 上下の唇の間から、板のような白い歯がわずかに覗く */
float beak(vec4 q) { return smoothstep(0.0032, 0.0018, abs(overLip(q))) * (1.0 - past(0.0075, 0.002, q.x)); }
/** 体側の下を、のどから尾まで走る皮のひだ。ここから下の腹がふくらむ */
float pleat(vec4 q) { return ridge(vLevel - 0.765 - 0.02 * sin(q.x * 13.0), 0.02) * past(0.09, 0.03, q.x) * (1.0 - past(0.72, 0.06, q.x)); }
/** えらの穴。胸びれの前の短い切れ目 */
float slit(vec4 q, float wide) { return ridge(q.x - ${num(SHOULDER.s - 0.019)} - 6.0 * (q.y + 0.007) * (q.y + 0.007), wide) * past(${num(SHOULDER.low - 0.004)}, 0.008, q.y) * (1.0 - past(${num(SHOULDER.high)}, 0.008, q.y)); }
/** 胸びれの付け根の、丸くふくらむ肉 */
float pad(vec4 q) { return smoothstep(1.1, 0.5, length((q.xy - vec2(${num(SHOULDER.s - 0.004)}, ${num((SHOULDER.high + SHOULDER.low) / 2)})) / vec2(0.017, 0.05))); }
/** 鼻は、目の前の小さな突起に穴が2つ */
float snub(vec4 q) { return length((q.xy - vec2(0.042, 0.0335)) * vec2(1.0, 1.1)); }
/** 小さな棘。背は目の間から背びれの前まで、腹はのどから肛門の前まで。x は高さ、y は棘のある割合 */
vec2 prickles(vec4 q) {
  float back = past(0.07, 0.02, q.x) * (1.0 - past(0.5, 0.03, q.x)) * (1.0 - smoothstep(0.24, 0.36, vLevel));
  float belly = past(0.1, 0.03, q.x) * (1.0 - past(0.47, 0.03, q.x)) * smoothstep(0.74, 0.82, vLevel);
  vec2 p = q.xz * mat2(0.93, 0.37, -0.37, 0.93) * 125.0, cell = floor(p);
  vec2 jitter = (vec2(hash(cell), hash(cell + 5.0)) - 0.5) * 0.5;
  return vec2(1.0 - smoothstep(0.08, 0.34, length(fract(p) - 0.5 - jitter)), max(back, belly));
}
/** 白い水玉。うろこの升目を間借りして、頭では小さく、後ろほど大きくまばらに散らす */
float polka(vec4 q) {
  vec2 p = lattice(q);
  float row = floor(p.y);
  p.x += 0.5 * mod(row, 2.0) + 0.35 * hash(vec2(row, 2.0));
  vec2 cell = vec2(floor(p.x), row);
  vec2 jitter = (vec2(hash(cell + 1.7), hash(cell + 8.1)) - 0.5) * 0.44;
  float size = 0.11 + 0.14 * hash(cell + 4.4);
  float gap = length((p - cell - 0.5 - jitter) * vec2(1.0, 1.0 + 0.25 * (hash(cell + 6.0) - 0.5)));
  return (1.0 - smoothstep(size * 0.8, size * 1.2, gap)) * step(0.14, hash(cell + 3.1));
}
/** 頬や体側の、細かいちりめんじわ */
float crinkle(vec4 q) { return cloud(vec2(q.x * 95.0 + cloud(q.xz * 40.0) * 3.0, q.z * 190.0)); }

/** 表面の高さ */
float relief(vec4 q) {
  float h = 0.0007 * (crinkle(q) - 0.5) * (1.0 - tailRoot(q));
  vec2 thorn = prickles(q);
  h += 0.00085 * thorn.x * thorn.y;
  h += 0.0016 * lips(q) + 0.001 * pad(q) + 0.0011 * pleat(q);
  h -= 0.0024 * ridge(overLip(q), 0.0018) * mouth(q);
  h -= 0.0018 * slit(q, 0.0034);
  float nose = snub(q);
  h += 0.0016 * ridge(nose, 0.0062) - 0.0016 * (ridge(length(q.xy - vec2(0.0385, 0.0335)), 0.0018) + ridge(length(q.xy - vec2(0.0455, 0.0345)), 0.0018));
  h -= 0.0008 * ridge(eyeGap(q) - 1.22, 0.12);
  return h;
}
/** 粗さと、銀色に照り返す強さ。体側から腹は、白く光る */
vec2 finish(vec4 q) {
  float flank = smoothstep(0.4, 0.6, vLevel) * (1.0 - tailRoot(q));
  float rough = mix(0.5, 0.42, flank) + 0.12 * prickles(q).y + 0.1 * (crinkle(q) - 0.5);
  rough = mix(0.68, rough, smoothstep(1.2, 2.0, eyeGap(q)));
  return vec2(rough, flank * (0.55 + 0.35 * cloud(q.xz * 30.0)));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.75 * ridge(overLip(q), 0.0016) * mouth(q) * (1.0 - 0.8 * beak(q));
  float rim = lips(q);
  shade *= 1.0 - 0.3 * rim * (1.0 - rim) * 4.0;
  shade *= 1.0 - 0.65 * slit(q, 0.0036);
  shade *= 1.0 - 0.16 * ridge(vLevel - 0.8 - 0.02 * sin(q.x * 13.0), 0.018) * past(0.09, 0.03, q.x) * (1.0 - past(0.6, 0.06, q.x));
  shade *= 1.0 - 0.75 * max(ridge(length(q.xy - vec2(0.0385, 0.0335)), 0.0017), ridge(length(q.xy - vec2(0.0455, 0.0345)), 0.0017));
  // 棘の根元と、しわの谷
  vec2 thorn = prickles(q);
  shade *= 1.0 - thorn.y * mix(0.13, -0.05, thorn.x);
  shade *= 0.94 + 0.12 * crinkle(q);
  return shade * mix(0.55, 1.0, smoothstep(0.95, 1.22, eyeGap(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xcf7a30)}, smoothstep(0.5, 0.58, gap));
  return mix(eye, color, smoothstep(0.76, 0.9, gap));
}

vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 44.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0)), fine = cloud(q.xz * vec2(150.0, 170.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.09;
  // 暗い背から、体側の真ん中で黄みを帯びて薄れ、腹は白い
  vec3 color = mix(${rgb(0x342d18)}, ${rgb(0x544a28)}, smoothstep(0.04, 0.3, level));
  color = mix(color, ${rgb(0x8d8150)}, smoothstep(0.33, 0.47, level));
  color = mix(color, ${rgb(0xcfc79d)}, smoothstep(0.45, 0.59, level));
  color = mix(color, ${rgb(0xece7d6)}, smoothstep(0.57, 0.72, level));
  color = mix(color, ${rgb(0xf8f6f0)}, smoothstep(0.73, 0.83, vLevel));
  // 頭の横と口先は、背より明るい
  color = mix(color, ${rgb(0x8a7f58)}, (1.0 - smoothstep(0.03, 0.085, q.x)) * smoothstep(0.06, 0.3, vLevel) * (1.0 - smoothstep(0.52, 0.7, vLevel)) * 0.55);
  color *= 0.92 + 0.16 * fine;

  // 胸びれの後ろの黒い斑。背を越えて、左右が薄い帯でつながる。背びれの付け根も黒い
  float wave = (mottle - 0.5) * 0.016;
  float blot = length((q.xy - vec2(0.32, 0.036)) / vec2(0.031, 0.033)) + wave * 22.0;
  float spot = 1.0 - smoothstep(0.82, 1.04, blot);
  float strap = ridge(q.x - 0.318 + wave, 0.026) * (1.0 - smoothstep(0.3, 0.42, vLevel));
  float rump = 1.0 - smoothstep(0.7, 1.05, length(vec2((q.x - 0.572) / 0.044, vLevel / 0.4)) + wave * 14.0);
  // 水玉は背から体側の真ん中まで。黒い斑の中には入らない
  float dots = polka(q) * (1.0 - smoothstep(0.5, 0.62, vLevel)) * past(0.03, 0.012, q.x) * (1.0 - tailRoot(q));
  color = mix(color, ${rgb(0x201b10)}, strap * 0.6);
  color = mix(color, ${rgb(0x14110b)}, max(rump * 0.9, spot * 0.96));
  color = mix(color, ${rgb(0xf3efdc)}, dots * (1.0 - max(spot, rump * 0.85)) * smoothstep(1.35, 1.6, eyeGap(q)) * 0.95);
  // 斑の縁は、淡く抜ける
  color = mix(color, ${rgb(0xe6e0c4)}, ridge(blot - 1.2, 0.1) * smoothstep(0.3, 0.45, vLevel) * 0.5);

  color = mix(color, ${rgb(0xc9b98a)}, pad(q) * 0.55);
  // 腹は、のどのしわと、わずかな血の色
  float under = smoothstep(0.78, 0.9, vLevel);
  color = mix(color, ${rgb(0xe9cbb4)}, under * ridge(q.x - 0.09, 0.05) * 0.5);
  float folds = abs(fract(q.x * 34.0 + (cloud(vec2(q.x * 20.0, q.w * 30.0)) - 0.5) * 2.4) - 0.5);
  color *= 1.0 - 0.1 * under * smoothstep(0.14, 0.0, folds) * past(0.06, 0.02, q.x) * (1.0 - past(0.46, 0.05, q.x));
  // 肛門
  color = mix(color, ${rgb(0xb98e72)}, ridge(length(vec2(q.x - 0.528, q.w * 0.8)), 0.0062) * 0.75);

  color = mix(color, mix(${rgb(0x9c8d68)}, ${rgb(0xd8c8a6)}, smoothstep(0.002, -0.002, overLip(q))), lips(q) * 0.85);
  color = mix(color, ${rgb(0xf2ecd9)}, beak(q) * 0.95);
  color = mix(color, ${rgb(0x6f6240)}, ridge(snub(q), 0.0065) * 0.5);
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q) * 0.4);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at), angle = atan(at.y, at.x);
  // 瞳を金の細い輪が囲み、外は橙から赤。外の縁は暗い
  vec3 iris = mix(${rgb(0xd98a34)}, ${rgb(0xb84a1e)}, smoothstep(0.68, 0.98, r + 0.05 * sin(angle * 7.0)));
  iris = mix(iris, ${rgb(0x6b4a24)}, smoothstep(0.3, 1.0, sin(angle)) * 0.5);
  vec3 color = mix(${rgb(0xf0d98e)}, iris, smoothstep(0.6, 0.69, r));
  color = mix(vec3(0.004, 0.006, 0.012), color, smoothstep(0.52, 0.57, r));
  return mix(color, ${rgb(0x3d3520)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isAnal = step(4.5, kind);
  float dust = finNoise(vec2(fin.x * 1.3, v * 9.0 + kind * 7.0));
  // 尾びれは山吹色で、先ほど濃い。胸びれと背びれは黄みを帯びて透け、しりびれは白っぽい
  vec3 web = isTail * mix(${rgb(0xe0cc80)}, ${rgb(0xf0ae38)}, smoothstep(0.15, 0.8, v)) + isPectoral * ${rgb(0xd9c27a)} + isSoft * ${rgb(0xb8a768)} + isAnal * ${rgb(0xece2c2)};
  vec3 bone = isTail * mix(${rgb(0xc2ab5c)}, ${rgb(0xd28e28)}, smoothstep(0.15, 0.8, v)) + isPectoral * ${rgb(0xbd9d4c)} + isSoft * ${rgb(0x85764a)} + isAnal * ${rgb(0xd6c594)};
  vec3 color = mix(web, bone, ray) * (0.88 + 0.24 * dust);
  // 尾びれの先と、背びれの付け根は暗い
  color = mix(color, ${rgb(0x8a6a28)}, isTail * smoothstep(0.86, 0.98, v) * 0.5);
  color = mix(color, ${rgb(0x1d180e)}, isSoft * smoothstep(0.34, 0.08, v + 0.25 * u) * 0.85);
  float film = 0.78 * isTail + 0.42 * isPectoral + 0.4 * isSoft + 0.44 * isAnal;
  return vec4(color, max(film, ray * (0.7 + 0.15 * isTail)));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.95, 1.0, 1.04), vec3(1.05, 1.03, 0.94), glance); }`;

export const KUSAFUGU: FishPlan = {
  key: 'kusafugu',
  shape: SHAPE,
  // 口がごく小さいので、中ほどの細かさでは輪切りを増やさないと、口の面が足りなくなる
  details: { ...SHOALING, mid: { ...SHOALING.mid, rings: 30 } },
  build: { slim: 0.96, low: 0.95, eye: 1.25, grown: [0.45, 1.1], deepen: 0, anal: [1, 1], supple: [0.42, 0.1], gait: GAITS.stiff },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.14, gleam: 0.14 },
  // うろこはない。水玉を並べる升目の大きさとして使い、後ろほど広げる
  scales: { size: 0.0175, shrink: -0.024 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  look: (_, quirk) => ({ dress: 0, tone: 0.9 + 0.18 * ((quirk * 7.31) % 1) }),
};
