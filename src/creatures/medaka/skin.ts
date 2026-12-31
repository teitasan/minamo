import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { ANAL, MIDLINE, SHAPE, TAIL_ROOT } from './form';

/** メダカの色と模様。飴色に透ける体に、銀青の腹と、青く光る大きな目。雄は、ひれと尾の縁が濃く染まる */

const SHARED = /* glsl */ `
/** 体のうろこ。メダカは、目の後ろの頭の上にもうろこがある */
float scaled(vec4 q) {
  float nape = past(0.13, 0.014, q.x) * past(0.036, 0.01, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 目の後ろを回って、のどへ下りるほおの縁 */
float cheekEdge(float y) { float d = y + 0.004; return 0.139 - (d > 0.0 ? 6.0 : 8.0) * d * d; }
/** えらぶたの、鏡のように光る丸い板 */
float cover(vec4 q) {
  float ragged = (cloud(q.xy * 90.0) - 0.5) * 0.3;
  return headBone(q) * past(0.004, 0.006, q.x - cheekEdge(q.y)) * (1.0 - past(1.0, 0.16, length((q.xy - vec2(0.169, -0.017)) / vec2(0.034, 0.043)) + ragged));
}
/** 背の真ん中からの、おおよその道のり */
float fromCrest() { return sqrt(max(0.0, vLevel)) * 0.2; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.786, 0.812, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1050.0))); }
/** 内臓を包む銀色の袋。体が透けて見えるので、後ろの端がはっきり切れる */
float belly(vec4 q) {
  float d = q.y + 0.045;
  float rear = 0.468 - 7.0 * d * d + (cloud(q.xy * 60.0) - 0.5) * 0.016;
  float roof = 0.022 - 0.05 * past(0.3, 0.12, q.x) + (cloud(vec2(q.x * 50.0, 6.0)) - 0.5) * 0.014;
  return past(0.19, 0.012, q.x) * (1.0 - past(rear, 0.013, q.x)) * (1.0 - past(roof, 0.016, q.y));
}
/** 体の中ほどを尾まで走る、細い黒い線。うろこごとに少し途切れる */
float midline(vec4 q) {
  float broken = 0.72 + 0.28 * sin(lattice(q).x * 6.2832);
  return ridge(q.y - ${num(MIDLINE)}, 0.0034) * past(0.4, 0.07, q.x) * (1.0 - past(0.79, 0.006, q.x)) * broken;
}
/** 尻びれの付け根から尾へ続く、腹の縁の黒い線 */
float keel(vec4 q) { return ridge(q.w - 0.0125, 0.0028) * past(${num(ANAL[0])}, 0.012, q.x) * (1.0 - past(${num(ANAL[1] + 0.05)}, 0.03, q.x)); }
/** 散らばる黒い色素の粒。wide は、広がった粒の割合 */
float specks(vec4 q, float wide) {
  vec2 p = mat2(0.86, 0.51, -0.51, 0.86) * q.xz * 270.0;
  vec2 cell = floor(p);
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) {
    for (float j = -1.0; j <= 1.0; j++) {
      vec2 at = cell + vec2(i, j);
      float r = hash(at + 4.7);
      vec2 d = p - at - vec2(hash(at), hash(at + 13.1));
      found = max(found, step(r, wide) * (1.0 - smoothstep(0.12, 0.3 + 0.24 * hash(at + 2.9), length(d))));
    }
  }
  return found;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0005 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  float gill = gillGap(q);
  h -= 0.001 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.04, 0.01, q.y));
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.0034) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.058, 0.008, q.y) * headBone(q);
  // 口の線と、上唇のこぶの後ろのくびれ
  h -= 0.0018 * ridge(overLip(q), 0.0024) * mouth(q);
  h -= 0.0009 * ridge(q.x - 0.0205, 0.003) * past(0.012, 0.005, overLip(q));
  h -= 0.0014 * ridge(length((q.xy - vec2(0.045, 0.0285)) * vec2(1.0, 1.3)), 0.0026);
  h -= 0.0006 * ridge(eyeGap(q) - 1.14, 0.07);
  return h + (1.0 - on) * 0.00025 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.46, 0.28, smoothstep(0.0, 0.3, plate.y)), on);
  float under = smoothstep(0.42, 0.6, vLevel) * past(0.1, 0.03, q.x) * (1.0 - 0.8 * past(0.46, 0.02, q.x));
  // 体の中ほどでは、うろこ1枚ごとに光る
  float glint = ridge(q.y - ${num(MIDLINE + 0.011)}, 0.009) * past(0.36, 0.08, q.x) * smoothstep(0.35, 0.8, plate.y + 0.3 * plate.z) * 0.6;
  float bright = max(max(belly(q) * (0.72 + 0.2 * plate.z), cover(q) * 0.95), max(glint * on, under * 0.5));
  // 背の真ん中は平らで、つやがあると水面を映して灰色に見える
  rough = mix(rough, 0.72, 1.0 - smoothstep(0.012, 0.03, fromCrest()));
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * bright);
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.42 * ridge(gillGap(q) - 0.004, 0.005) * (1.0 - past(0.04, 0.012, q.y));
  shade *= 1.0 - 0.26 * ridge(q.x - cheekEdge(q.y), 0.0034) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.058, 0.008, q.y) * headBone(q);
  shade *= 1.0 - 0.7 * ridge(overLip(q), 0.0024) * mouth(q);
  shade *= 1.0 - 0.6 * ridge(length((q.xy - vec2(0.045, 0.0285)) * vec2(1.0, 1.3)), 0.0026);
  shade *= mix(0.5, 1.0, smoothstep(0.94, 1.2, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  // 目の球はやや前を向くので、絵の瞳も前へ寄せる。虹彩は細くし、球の縁から明るい色がのぞかないようにする
  float ring = eyeGap(q + vec4(${num(0.1 * SHAPE.eye.radius)}, 0.0, 0.0, 0.0));
  vec3 eye = mix(vec3(0.01), ${rgb(0xb4cfc2)}, smoothstep(0.36, 0.44, ring));
  eye = mix(eye, ${rgb(0x1f3236)}, smoothstep(0.6, 0.7, ring));
  return mix(eye, color, smoothstep(0.92, 1.04, gap));
}
/** 背のうろこの縁を結ぶ、黒い網目 */
float netting(vec4 q) {
  vec4 plate = scales(lattice(q));
  return max(1.0 - smoothstep(0.08, 0.36, plate.y), 0.55 * (1.0 - smoothstep(0.2, 0.5, plate.x))) * (0.75 + 0.5 * plate.z) * scaled(q);
}
/** ふだんの色。ink は黒い色素の濃さ、warm は黄みの強さ */
vec3 coatColor(vec4 q, float ink, float warm) {
  float mottle = cloud(vec2(q.x * 44.0, q.z * 56.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.09 + (mottle - 0.5) * 0.05;
  // 背は飴色、体側は透けた淡い黄褐色、腹の縁は白
  vec3 color = mix(${rgb(0x3a3220)}, ${rgb(0x63593a)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0xa39a77)}, smoothstep(0.24, 0.5, level));
  color = mix(color, ${rgb(0xcfc9ac)}, smoothstep(0.5, 0.82, level));
  color = mix(color, ${rgb(0xc9a24c)}, warm * (1.0 - smoothstep(0.35, 0.7, level)) * 0.28);
  float upper = 1.0 - smoothstep(0.2, 0.46, level);
  color *= 1.0 - netting(q) * mix(0.1, 0.68, upper) * ink;
  // 透けた身の、筋肉の節
  float bent = q.x + 0.55 * abs(q.y - ${num(MIDLINE)});
  color *= 1.0 - 0.07 * smoothstep(0.55, 1.0, sin(bent * 300.0)) * past(0.47, 0.03, q.x) * (1.0 - tailRoot(q));
  // 腹の銀色の袋。上は青黒く沈み、下は真珠色に明るい
  float sac = belly(q);
  vec3 lining = mix(${rgb(0x5f7d88)}, ${rgb(0xa9c3c6)}, smoothstep(0.012, -0.034, q.y + (mottle - 0.5) * 0.03));
  lining = mix(lining, ${rgb(0xe6ebe2)}, smoothstep(-0.03, -0.075, q.y));
  // 銀色は、うろこ1枚ごとに青や真珠色へ揺れる
  vec4 flake = scales(lattice(q));
  lining *= mix(vec3(0.86, 0.94, 1.02), vec3(1.08, 1.05, 1.0), smoothstep(0.2, 0.8, 0.6 * flake.z + 0.4 * broad)) * mix(0.91, 1.03, smoothstep(0.0, 0.3, flake.y));
  color = mix(color, lining, sac * 0.88);
  color = mix(color, ${rgb(0xf3eedd)}, smoothstep(0.84, 0.97, level) * (1.0 - past(0.47, 0.02, q.x)) * 0.85);
  // 頭。ほおは銀白、えらぶたは紫がかった青に光る
  float head = headBone(q);
  color = mix(color, ${rgb(0x82734a)}, head * (1.0 - scaled(q)) * (1.0 - smoothstep(0.24, 0.42, vLevel)) * 0.7);
  color = mix(color, ${rgb(0xe3e1d2)}, head * smoothstep(0.46, 0.66, vLevel) * past(0.04, 0.02, q.x) * 0.7);
  vec3 pearl = mix(${rgb(0x9fb4dc)}, ${rgb(0xc7a6c4)}, smoothstep(0.35, 0.7, cloud(q.xy * 46.0 + 2.0)));
  pearl = mix(pearl, ${rgb(0xdfe8e4)}, smoothstep(-0.02, -0.05, q.y));
  color = mix(color, pearl, cover(q) * 0.85);
  // 透けた体の奥の、うなじの下の赤み
  color = mix(color, ${rgb(0xb98263)}, ridge(length((q.xy - vec2(0.158, 0.03)) * vec2(1.0, 1.8)), 0.026) * 0.35);
  // 体の中ほどの黒い線と、その上に並ぶ青い光の点
  vec2 cell = lattice(q);
  float beads = ridge(q.y - ${num(MIDLINE + 0.0085)}, 0.0045) * past(0.4, 0.06, q.x) * (1.0 - past(0.77, 0.02, q.x)) * smoothstep(-0.1, 0.7, sin(cell.x * 6.2832 + 1.6));
  color = mix(color, ${rgb(0xc3d6de)}, beads * 0.75);
  color = mix(color, ${rgb(0x231f18)}, midline(q) * 0.95 * ink);
  color = mix(color, ${rgb(0x3f392b)}, keel(q) * 0.85 * ink);
  // 背の真ん中の黒い筋と、その両わきの金色の筋。上から見たときの目印になる
  float crest = fromCrest();
  float reach = past(0.13, 0.02, q.x) * (1.0 - tailRoot(q));
  color = mix(color, ${rgb(0xcdb46c)}, ridge(crest - 0.023, 0.0065) * reach * (0.66 - 0.5 * smoothstep(0.24, 0.5, q.x)) * mix(0.55, 1.1, scales(lattice(q)).z));
  color = mix(color, ${rgb(0x241f13)}, (1.0 - smoothstep(0.006, 0.0135, crest)) * reach * 0.9 * ink);
  // 頭と背には、黒い色素の粒が密に散る
  float dense = mix(0.95, 0.16, smoothstep(0.12, 0.56, level)) * (1.0 - 0.8 * smoothstep(0.7, 0.85, level));
  color = mix(color, ${rgb(0x332c1c)}, specks(q, dense) * mix(0.72, 0.5, scaled(q)) * ink * (1.0 - 0.6 * max(sac, cover(q))));
  // 唇は、色が抜けて黄白い
  float lips = 1.0 - smoothstep(0.012, 0.024, q.x + 0.35 * abs(overLip(q)));
  color = mix(color, ${rgb(0xd9c99a)}, lips * 0.75);
  // 尾の付け根の、黒い弧
  float arc = q.x - 0.792 + 2.6 * (q.y - 0.003) * (q.y - 0.003);
  color = mix(color, rootColor(q), tailRoot(q) * 0.6);
  color = mix(color, ${rgb(0x3d3524)}, ridge(arc, 0.0052) * (1.0 - smoothstep(0.022, 0.034, abs(q.y - 0.003))) * (0.45 + 0.5 * mottle) * ink);
  // 尾びれの上下の縁へ続く黄色
  color = mix(color, ${rgb(0xdcb33e)}, smoothstep(0.029, 0.041, abs(q.y - 0.003)) * past(0.785, 0.02, q.x) * mix(0.45, 0.85, warm));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at), angle = atan(at.y, at.x);
  float grain = 0.5 + 0.5 * sin(angle * 5.0 + sin(angle * 3.0 + r * 4.0) * 2.0);
  // 瞳のまわりは金色を帯びた銀の輪。外へ向かって青緑に光り、縁は黒い
  vec3 color = mix(${rgb(0xf2edca)}, ${rgb(0x86b9ac)}, smoothstep(0.58, 0.98, r + (grain - 0.5) * 0.1));
  color = mix(color, ${rgb(0x2a6a7c)}, smoothstep(0.92, 1.2, r + (grain - 0.5) * 0.14) * 0.75);
  color = mix(color, ${rgb(0x15242a)}, smoothstep(1.16, 1.5, r));
  // 上側は、背と同じく暗い
  color *= mix(1.0, 0.5, smoothstep(0.6, 1.0, sin(angle)) * smoothstep(0.75, 1.1, r));
  color = mix(vec3(0.003), color, smoothstep(0.46, 0.5, r));
  // 大きな目の前の縁は、外からは皮の下に隠れるが、開いた口の奥にのぞく。口の中の色にして溶け込ませる
  return mix(color, ${rgb(0x7d6a60)}, smoothstep(0.5, 0.62, d.y) * (1.0 - smoothstep(0.4, 0.52, d.x)));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  // ガラスのように透けた膜に、淡い黄褐色の条
  vec3 web = mix(${rgb(0xd6d6c2)}, ${rgb(0xd2c79a)}, max(isTail, isDorsal * 0.6));
  vec3 bone = mix(${rgb(0x9d966f)}, ${rgb(0x8a7d50)}, isTail);
  float film = mix(0.3, 0.42, max(isTail, isDorsal));
  // 尾びれの条の間は、付け根から黒い筋が伸びる
  float ink = isTail * (1.0 - ray) * smoothstep(0.16, 0.34, v) * (1.0 - smoothstep(0.4, 0.7, v)) * smoothstep(0.5, 0.36, abs(u - 0.5));
  web = mix(web, ${rgb(0x3c3829)}, ink * 0.6);
  // 尾びれの上下の縁は黄色い。雄は濃い
  float rim = isTail * smoothstep(0.33, 0.46, abs(u - 0.5)) * (1.0 - smoothstep(0.35, 0.95, v));
  vec3 gold = ${rgb(0xe2b22e)};
  web = mix(web, gold, rim * mix(0.6, 0.95, dress));
  bone = mix(bone, gold, rim * mix(0.6, 0.95, dress));
  // 雄は、尻びれと腹びれが煤けて黒ずみ、縁が白く抜ける
  float soot = (isAnal * 0.72 + isPelvic * 0.8) * dress;
  web = mix(web, ${rgb(0x4a483f)}, soot * (1.0 - smoothstep(0.75, 0.95, v)));
  bone = mix(bone, ${rgb(0xb9b596)}, isAnal * dress * 0.7);
  float thick = max(max(film, soot * 0.8), max(ink * 0.62, rim * 0.72));
  float a = max(thick, ray * 0.68);
  // 雄の背びれは、最後の条の手前が深く切れ込む
  float cut = isDorsal * dress * smoothstep(0.16, 0.24, v) * (1.0 - smoothstep(0.0, 0.02, abs(u - 0.86) - 0.05 - 0.05 * v));
  return vec4(mix(web, bone, ray), a * (1.0 - cut));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.02 + 0.3 * cos(6.2832 * (glance * 1.15 + vec3(0.42, 0.2, 0.0))); }`;

const { smoothstep } = MathUtils;

export const MEDAKA: FishPlan = {
  key: 'medaka',
  shape: SHAPE,
  details: SHOALING,
  // 雌は卵を抱えて腹がふくらむので、雄（装った個体）のほうを少し細くする
  build: { slim: 0.86, low: 0.82, eye: 1.2, grown: [0.12, 0.28], deepen: -0.07, anal: [0.88, 0.5], supple: [0.55, 0.2], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.32, gleam: 0.12 },
  scales: { size: 0.0258, shrink: 0.0068 },
  coat: { shared: SHARED, plain: 'coatColor(vAt, 0.85, 0.15)', dress: 'coatColor(vAt, 1.0, 0.8)' },
  look(size, quirk) {
    const male = quirk < 0.5;
    return { dress: male ? smoothstep(size, 2, 2.8) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
