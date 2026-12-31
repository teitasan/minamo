import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { MIDLINE, SHAPE, TAIL_ROOT } from './form';

/** カダヤシの色と模様。青みのある灰色の体に、うろこを縁どる網目。腹は青白く光り、後ろの端に黒い斑が透ける */

const SHARED = /* glsl */ `
/** 体のうろこ。目の後ろの頭の上にもある */
float scaled(vec4 q) {
  float nape = past(0.14, 0.014, q.x) * past(0.03, 0.01, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 目の後ろを回って、のどへ下りるほおの縁 */
float cheekEdge(float y) { float d = y + 0.01; return 0.146 - (d > 0.0 ? 6.0 : 8.0) * d * d; }
float cheekLine(vec4 q) { return ridge(q.x - cheekEdge(q.y), 0.0034) * (1.0 - past(0.026, 0.01, q.y)) * past(-0.066, 0.008, q.y) * headBone(q); }
/** えらぶたの、鏡のように光る丸い板 */
float cover(vec4 q) {
  float ragged = (cloud(q.xy * 90.0) - 0.5) * 0.3;
  return headBone(q) * past(0.004, 0.006, q.x - cheekEdge(q.y)) * (1.0 - past(1.0, 0.16, length((q.xy - vec2(0.177, -0.022)) / vec2(0.036, 0.045)) + ragged));
}
/** 背の真ん中からの、おおよその道のり */
float fromCrest() { return sqrt(max(0.0, vLevel)) * 0.2; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.774, 0.8, q.x + 3.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1080.0))); }
/** 仔と内臓を包む銀色の袋。後ろの端は丸く切れる */
float belly(vec4 q) {
  float d = q.y + 0.062;
  float rear = 0.466 - 5.0 * d * d + (cloud(q.xy * 60.0) - 0.5) * 0.012;
  float roof = 0.016 - 0.075 * past(0.36, 0.14, q.x) + (cloud(vec2(q.x * 50.0, 6.0)) - 0.5) * 0.018;
  return past(0.2, 0.012, q.x) * (1.0 - past(rear, 0.012, q.x)) * (1.0 - past(roof, 0.022, q.y));
}
/** 腹の後ろの端に透ける黒い斑。雌の目印で、袋の丸い縁に沿って曲がる */
float brood(vec4 q) {
  vec2 d = q.xy - vec2(0.452, -0.04);
  d.x += 6.0 * d.y * d.y;
  float r = length(d / vec2(0.0155, 0.032)) + (cloud(q.xy * 95.0) - 0.5) * 0.45;
  return 1.0 - smoothstep(0.78, 1.12, r);
}
/** 目の下の、くさび形の暗い影 */
float tear(vec4 q) {
  float down = -q.y - 0.024, s = q.x - 0.103 - 0.32 * down;
  return (1.0 - smoothstep(0.55, 1.0, abs(s) / mix(0.009, 0.015, smoothstep(0.0, 0.03, down)))) * smoothstep(0.0, 0.01, down) * (1.0 - smoothstep(0.022, 0.036, down));
}
/** 散らばる黒い色素の粒。fine が大きいほど細かい */
float specks(vec4 q, float fine, float wide) {
  vec2 p = mat2(0.86, 0.51, -0.51, 0.86) * q.xz * fine;
  vec2 cell = floor(p);
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) {
    for (float j = -1.0; j <= 1.0; j++) {
      vec2 at = cell + vec2(i, j);
      vec2 d = p - at - vec2(hash(at), hash(at + 13.1));
      found = max(found, step(hash(at + 4.7), wide) * (1.0 - smoothstep(0.12, 0.28 + 0.2 * hash(at + 2.9), length(d))));
    }
  }
  return found;
}
/** 前の鼻の穴 */
float nostril(vec4 q) { return ridge(length((q.xy - vec2(0.05, 0.0215)) * vec2(1.0, 1.3)), 0.0025); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.036, 0.01, q.y));
  h -= 0.0006 * cheekLine(q);
  // 口の線と、上唇のこぶの後ろのくびれ
  h -= 0.0018 * ridge(overLip(q), 0.0024) * mouth(q);
  h -= 0.0009 * ridge(q.x - 0.0215, 0.003) * past(0.011, 0.005, overLip(q));
  h -= 0.0014 * nostril(q);
  h -= 0.0006 * ridge(eyeGap(q) - 1.14, 0.07);
  return h + (1.0 - on) * 0.00025 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.38, mix(0.48, 0.28, smoothstep(0.0, 0.3, plate.y)), on);
  float under = smoothstep(0.42, 0.6, vLevel) * past(0.1, 0.03, q.x);
  // 体側は、うろこ1枚ごとに青く光る
  float side = smoothstep(0.16, 0.34, vLevel) * on * past(0.2, 0.06, q.x) * smoothstep(0.1, 0.5, plate.y) * mix(0.25, 0.7, plate.z);
  float bright = max(max(belly(q) * (0.66 + 0.24 * plate.z), cover(q) * 0.95), max(side, under * 0.4)) * (1.0 - brood(q));
  // 背の真ん中は平らで、つやがあると水面を映して白く見える
  rough = mix(rough, 0.72, 1.0 - smoothstep(0.012, 0.03, fromCrest()));
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * bright);
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.42 * ridge(gillGap(q) - 0.004, 0.005) * (1.0 - past(0.036, 0.012, q.y));
  shade *= 1.0 - 0.26 * cheekLine(q);
  shade *= 1.0 - 0.7 * ridge(overLip(q), 0.0024) * mouth(q);
  shade *= 1.0 - 0.6 * nostril(q);
  shade *= mix(0.5, 1.0, smoothstep(0.94, 1.2, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  // 目の球はやや前を向くので、絵の瞳も前へ寄せる
  float ring = eyeGap(q + vec4(${num(0.1 * SHAPE.eye.radius)}, 0.0, 0.0, 0.0));
  vec3 eye = mix(vec3(0.01), ${rgb(0xc3cbc6)}, smoothstep(0.38, 0.46, ring));
  eye = mix(eye, ${rgb(0x2b3338)}, smoothstep(0.64, 0.74, ring));
  return mix(eye, color, smoothstep(0.92, 1.04, eyeGap(q)));
}
/** うろこの縁を結ぶ、黒い網目。メダカと違い、体側の下まではっきり出る */
float netting(vec4 q) {
  vec4 plate = scales(lattice(q));
  return max(1.0 - smoothstep(0.06, 0.3, plate.y), 0.6 * (1.0 - smoothstep(0.18, 0.46, plate.x))) * (0.8 + 0.4 * plate.z) * scaled(q);
}
vec3 bodyColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 44.0, q.z * 56.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.05;
  // 背は暗いオリーブ灰、体側は青灰色、腹の縁は白
  vec3 color = mix(${rgb(0x2f332c)}, ${rgb(0x4d554e)}, smoothstep(0.02, 0.2, level));
  color = mix(color, ${rgb(0x75848c)}, smoothstep(0.18, 0.42, level));
  color = mix(color, ${rgb(0xa5b0b2)}, smoothstep(0.42, 0.72, level));
  color = mix(color, ${rgb(0xcdd0c6)}, smoothstep(0.7, 0.95, level));
  // うろこ1枚ごとに、青や紫へ揺れる
  vec4 flake = scales(lattice(q));
  vec3 sheen = mix(${rgb(0x6f8fc0)}, ${rgb(0x9a8cc0)}, smoothstep(0.35, 0.75, cloud(q.xy * 22.0 + 7.0)));
  float flank = scaled(q) * smoothstep(0.16, 0.34, level) * (1.0 - smoothstep(0.7, 0.9, level));
  color = mix(color, sheen, flank * mix(0.12, 0.5, flake.z) * smoothstep(0.1, 0.4, flake.y));
  // 腹の銀色の袋。上は青く沈み、下は真珠色に明るい
  float sac = belly(q);
  vec3 lining = mix(${rgb(0x7f97ad)}, ${rgb(0xb9cdd4)}, smoothstep(0.0, -0.05, q.y + (mottle - 0.5) * 0.03));
  lining = mix(lining, ${rgb(0xeef1ea)}, smoothstep(-0.05, -0.1, q.y));
  lining = mix(lining, ${rgb(0xd9c77e)}, ridge(length((q.xy - vec2(0.418, -0.052)) * vec2(1.0, 0.7)), 0.034) * 0.45);
  lining *= mix(vec3(0.86, 0.94, 1.04), vec3(1.08, 1.05, 1.0), smoothstep(0.2, 0.8, 0.6 * flake.z + 0.4 * broad)) * mix(0.88, 1.03, smoothstep(0.0, 0.3, flake.y));
  color = mix(color, lining, sac * 0.88);
  color *= 1.0 - netting(q) * mix(0.62, 0.3, smoothstep(0.25, 0.7, level)) * (1.0 - 0.75 * sac) * (1.0 - 0.7 * smoothstep(0.72, 0.9, level));
  // 頭。上は暗く、ほおは銀白、えらぶたは青紫に光る
  float head = headBone(q);
  color = mix(color, ${rgb(0x4a4c40)}, head * (1.0 - scaled(q)) * (1.0 - smoothstep(0.2, 0.4, vLevel)) * 0.75);
  color = mix(color, ${rgb(0xd5d8d2)}, head * smoothstep(0.46, 0.66, vLevel) * past(0.04, 0.02, q.x) * 0.7);
  vec3 pearl = mix(${rgb(0x8ea9e0)}, ${rgb(0xb58fc4)}, smoothstep(0.35, 0.7, cloud(q.xy * 46.0 + 2.0)));
  pearl = mix(pearl, ${rgb(0xd9d48e)}, smoothstep(0.52, 0.72, cloud(q.xy * 38.0 + 19.0)) * 0.7);
  pearl = mix(pearl, ${rgb(0xdde6e6)}, smoothstep(-0.03, -0.06, q.y));
  color = mix(color, pearl, cover(q) * 0.85);
  color = mix(color, ${rgb(0x25272a)}, tear(q) * head * (0.45 + 0.35 * mottle));
  // 体の中ほどの、ごく細い暗い線
  color = mix(color, ${rgb(0x30343a)}, ridge(q.y - ${num(MIDLINE)}, 0.0024) * past(0.46, 0.06, q.x) * (1.0 - past(0.77, 0.01, q.x)) * 0.45);
  // 背の真ん中の黒い筋と、うなじの後ろに並ぶ金色の斑。上から見たときの目印になる
  float crest = fromCrest(), reach = past(0.14, 0.02, q.x) * (1.0 - tailRoot(q));
  float gilt = ridge(crest - 0.034, 0.0085) * past(0.17, 0.02, q.x) * (1.0 - past(0.27, 0.04, q.x)) * smoothstep(0.36, 0.66, cloud(vec2(q.x * 60.0, q.z * 40.0)) + 0.4 * (flake.z - 0.5));
  color = mix(color, ${rgb(0xb09c58)}, gilt * 0.6);
  color = mix(color, ${rgb(0x1c1d18)}, (1.0 - smoothstep(0.006, 0.0145, crest)) * reach * 0.8);
  // 細かな色素の粒と、まばらな大きい粒
  float dense = mix(0.9, 0.12, smoothstep(0.12, 0.6, level)) * (1.0 - 0.8 * smoothstep(0.7, 0.85, level));
  color = mix(color, ${rgb(0x22241f)}, specks(q, 270.0, dense) * mix(0.66, 0.4, scaled(q)) * (1.0 - 0.6 * max(sac, cover(q))));
  color = mix(color, ${rgb(0x15161a)}, specks(q + 0.37, 92.0, 0.3) * scaled(q) * smoothstep(0.1, 0.2, level) * (1.0 - smoothstep(0.52, 0.66, level)) * 0.8);
  // 腹の黒い斑は、皮の下にあるので縁が青くにじむ
  color = mix(color, ${rgb(0x14161c)}, brood(q) * 0.92);
  // 唇は暗い
  color = mix(color, ${rgb(0x5a5a4b)}, (1.0 - smoothstep(0.01, 0.026, q.x + 0.35 * abs(overLip(q)))) * 0.6);
  color = mix(color, rootColor(q), tailRoot(q) * 0.7);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at), angle = atan(at.y, at.x);
  float grain = 0.5 + 0.5 * sin(angle * 5.0 + sin(angle * 3.0 + r * 4.0) * 2.0);
  // 銀白の虹彩。メダカのような青緑の光はない
  vec3 color = mix(${rgb(0xf0ecdc)}, ${rgb(0xb3bcbf)}, smoothstep(0.6, 1.0, r + (grain - 0.5) * 0.14));
  color = mix(color, ${rgb(0x4e5a66)}, smoothstep(0.98, 1.26, r + (grain - 0.5) * 0.12) * 0.8);
  color = mix(color, ${rgb(0x181c20)}, smoothstep(1.2, 1.5, r));
  // 上側は、頭と同じく暗い
  color *= mix(1.0, 0.45, smoothstep(0.55, 1.0, sin(angle)) * smoothstep(0.7, 1.1, r));
  color = mix(vec3(0.003), color, smoothstep(0.44, 0.48, r));
  // 大きな目の前の縁は、外からは皮の下に隠れるが、開いた口の奥にのぞく。口の中の色にして溶け込ませる
  return mix(color, ${rgb(0x7d6a60)}, smoothstep(0.5, 0.62, d.y) * (1.0 - smoothstep(0.4, 0.52, d.x)));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), marked = max(isTail, isDorsal);
  // 灰色に透けた膜。背びれと尾びれは、条に沿って黒い点が並び、弧を描く列になる
  vec3 web = mix(${rgb(0xc9d0c8)}, ${rgb(0xaab0a6)}, marked), bone = mix(${rgb(0x99a096)}, ${rgb(0x6d7268)}, marked);
  float line = v * mix(3.6, 5.2, isTail) + (finNoise(vec2(fin.x * 0.7, v * 2.0 + kind)) - 0.5) * 0.7;
  float row = floor(line + 0.5);
  float size = mix(0.04, 0.34, finHash(vec2(floor(fin.x + 0.5), row + kind * 7.0))) * step(0.5, row) * step(row, mix(2.5, 3.5, isTail));
  float across = abs(fract(fin.x + 0.5) - 0.5);
  float dots = marked * (1.0 - smoothstep(size * 0.6, size * 1.2 + 0.001, length(vec2(across * 1.1, fract(line + 0.5) - 0.5))));
  // 遠くで点が細かくなりすぎたら、平均の濃さに溶かす
  dots = mix(dots, 0.1 * marked, smoothstep(0.35, 0.8, fwidth(fin.x)));
  float edge = marked * smoothstep(0.9, 1.0, v) * 0.35;
  vec3 color = mix(mix(web, bone, ray), ${rgb(0x1f2220)}, max(dots * 0.85, edge));
  float film = max(mix(0.28, 0.4, marked), isTail * (0.84 - 0.44 * smoothstep(0.04, 0.26, v)));
  return vec4(color, max(max(film, ray * 0.7), dots * 0.85));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(0.96, 1.0, 1.1) + 0.3 * cos(6.2832 * (glance * 1.15 + vec3(0.5, 0.26, 0.0))); }`;

export const KADAYASHI: FishPlan = {
  key: 'kadayashi',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.76, eye: 1.25, grown: [0.12, 0.38], deepen: 0, anal: [1, 1], supple: [0.6, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.32, gleam: 0.12 },
  scales: { size: 0.0268, shrink: 0.007 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt)' },
  look(_size, quirk) {
    return { dress: 0, tone: 0.86 + 0.24 * ((quirk * 7.31) % 1) };
  },
};
