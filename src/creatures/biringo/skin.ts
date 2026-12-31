import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ビリンゴの色と模様。透けた淡い黄褐色に、細かい褐色の点が網目に散る。産卵期の雌は、体が山吹色を帯び、顔の下と、尾びれのほかのひれが黒く染まる */

const { eye, lip } = SHAPE;

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 体のうろこ。細かく、頭と胸にはない */
float scaled(vec4 q) {
  float nape = past(0.17, 0.02, q.x) * past(0.036, 0.01, q.y);
  float breast = (1.0 - smoothstep(0.27, 0.36, q.x)) * (1.0 - smoothstep(0.024, 0.042, q.w));
  return max(past(0.012, 0.006, gillGap(q)), nape) * (1.0 - breast);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.806, 0.826, q.x + 3.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
/** 目の縁からの隔たり。側線の線を目の中心に通してあるので、肌をたどった道のりで測れる。1 が目の縁 */
float eyeFar(vec4 q) { return length(vec2(q.x - ${num(eye.s)}, q.z)) / ${num(eye.radius)}; }
/** ほおとえらぶたの境 */
float cheekEdge(float y) { float d = y + 0.008; return 0.158 - (d > 0.0 ? 6.0 : 11.0) * d * d; }
/** 下あごの骨の縁。腹の真ん中からの道のりで、先では左右が合わさる */
float chinAt(float s) { return 0.036 * sqrt(clamp((s - 0.014) / 0.09, 0.0, 1.0)); }
float lipTop(float s) { return mix(0.0055, 0.0085, smoothstep(0.0, 0.05, s)); }
float upperLip(vec4 q) {
  float above = overLip(q);
  return past(0.0, 0.0012, above) * (1.0 - past(lipTop(q.x), 0.0012, above)) * (1.0 - past(${num(lip.end + 0.003)}, 0.003, q.x));
}
float lowerLip(vec4 q) {
  float below = -overLip(q);
  return past(0.0, 0.0012, below) * (1.0 - past(0.006, 0.0014, below)) * mouth(q);
}
float nostrils(vec4 q, float wide) { return ridge(length(q.xy - vec2(0.033, 0.0185)), wide) + ridge(length(q.xy - vec2(0.049, 0.0285)), wide * 0.85); }
/** あごの下で、下あごの骨の見える所 */
float jawUnder(vec4 q) { return smoothstep(0.0, -0.01, overLip(q)) * smoothstep(0.014, 0.03, q.x) * (1.0 - past(0.165, 0.02, q.x)); }
/** えらの膜のひだ。のどの両わきに弧を描いて並ぶ。x は何本目か、y は見える濃さ */
vec2 folds(vec4 q) {
  float across = (q.w - 0.009 - 0.2 * max(0.0, 0.175 - q.x)) / 0.0105;
  return vec2(across + (noise(vec2(q.x * 21.0, 3.0)) - 0.5) * 0.3, past(0.1, 0.02, q.x) * (1.0 - past(0.205, 0.012, q.x)) * past(0.0, 0.15, across) * (1.0 - past(3.1, 0.2, across)));
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(0.5, 1.0, t)); }
/** えらぶたの縁の溝が見える所。うなじの近くではつながっている */
float gillSide(vec4 q) { return smoothstep(0.014, 0.04, q.w) * (1.0 - past(0.03, 0.012, q.y)); }

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.0003 * plate.x * smoothstep(0.0, 0.22, plate.y);
  h -= 0.0011 * ridge(gillGap(q) - 0.003, 0.0032) * gillSide(q);
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.0032) * (1.0 - past(0.022, 0.01, q.y)) * past(0.036, 0.01, q.w);
  float above = overLip(q);
  h += 0.0009 * upperLip(q) + 0.0007 * lowerLip(q);
  h -= 0.002 * ridge(above, 0.0018) * mouth(q);
  h -= 0.0006 * ridge(above - lipTop(q.x) - 0.0008, 0.0018) * mouth(q);
  h -= 0.0008 * jawUnder(q) * ridge(q.w - chinAt(q.x), 0.0022);
  vec2 fold = folds(q);
  h += 0.0009 * foldAt(fold.x) * fold.y;
  h -= 0.0011 * min(1.0, nostrils(q, 0.0019));
  float far = eyeFar(q);
  h -= 0.0006 * ridge(far - 1.2, 0.11);
  // 目は頭の上寄りにあるので、目の下の肌に描いた目が空を映して白けないように、下を向かせる
  h -= 0.45 * q.z * exp(-0.3 * far * far);
  return h + (1.0 - on) * 0.00025 * (cloud(q.xz * 190.0) - 0.5);
}
/** 腹の中の、銀色の膜に包まれた袋。薄い皮を通して明るく透ける */
float sac(vec4 q) {
  float roof = q.y - mix(-0.004, -0.03, smoothstep(0.28, 0.5, q.x)) + (cloud(q.xy * 50.0) - 0.5) * 0.008;
  return (1.0 - smoothstep(-0.004, 0.006, roof)) * past(0.235, 0.02, q.x) * (1.0 - past(0.48, 0.045, q.x + 0.25 * (q.y + 0.05) + (cloud(q.xy * 40.0) - 0.5) * 0.04));
}
/** 粗さと、銀色に照り返す強さ。えらぶたと腹の袋だけが、青みのある銀に光る */
vec2 finish(vec4 q) {
  float on = scaled(q);
  float plate = headBone(q) * past(0.15, 0.02, q.x) * (1.0 - past(0.016, 0.014, q.y)) * smoothstep(0.02, 0.05, q.w);
  float rough = mix(0.68, mix(0.42, 0.48, on), smoothstep(1.2, 2.0, eyeFar(q)));
  float shine = max(max(sac(q) * 0.95, plate * smoothstep(0.3, 0.6, cloud(q.xy * 70.0))), 0.35 * smoothstep(0.35, 0.6, vLevel));
  return vec2(mix(rough, 0.6, tailRoot(q)), (1.0 - tailRoot(q)) * shine);
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float above = overLip(q);
  float shade = 1.0 - 0.42 * ridge(gillGap(q) - 0.0035, 0.0038) * gillSide(q);
  shade *= 1.0 - 0.2 * ridge(q.x - cheekEdge(q.y), 0.0034) * (1.0 - past(0.022, 0.01, q.y)) * past(0.036, 0.01, q.w);
  shade *= 1.0 - 0.75 * ridge(above, 0.0019) * mouth(q);
  shade *= 1.0 - 0.26 * ridge(above - lipTop(q.x) - 0.0008, 0.0019) * mouth(q);
  shade *= 1.0 - 0.34 * jawUnder(q) * ridge(q.w - chinAt(q.x), 0.0026);
  vec2 fold = folds(q);
  shade *= 1.0 - 0.24 * (1.0 - smoothstep(0.0, 0.45, foldAt(fold.x))) * fold.y;
  shade *= 1.0 - 0.7 * min(1.0, nostrils(q, 0.0015));
  return shade * mix(0.6, 1.0, smoothstep(0.92, 1.22, eyeFar(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = length(vec2(q.x - ${num(eye.s)}, (q.z - 0.003) * 0.9)) / ${num(eye.radius)};
  vec3 eye = mix(vec3(0.008), ${rgb(0xc9bd8e)}, smoothstep(0.5, 0.58, gap));
  return mix(eye, color, smoothstep(0.68, 0.82, gap));
}

/** 散る細かい点。size は升の細かさ、many は点の入る升の割合 */
float flecks(vec2 at, float size, float many) {
  vec2 p = at * mat2(0.91, 0.41, -0.41, 0.91) * size + (vec2(cloud(at * 70.0), cloud(at * 70.0 + 9.0)) - 0.5) * 1.2, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float wide = 0.12 + 0.2 * hash(cell + 17.0);
  return (1.0 - smoothstep(wide * 0.6, wide * 1.3, length(fract(p) - 0.5 - jitter * 0.5))) * step(1.0 - many, hash(cell + 11.0));
}
/** 背から体の真ん中まで広がる、褐色の細かい網目。下の縁はぎざぎざにほつれる */
float lace(vec4 q) {
  float grain = cloud(q.xz * vec2(185.0, 230.0) + 2.0), clump = cloud(q.xz * vec2(38.0, 62.0) + 8.0);
  float down = q.z - mix(0.004, 0.012, smoothstep(0.3, 0.6, q.x));
  return smoothstep(0.46, 0.6, grain * 0.62 + clump * 0.38 + 0.05) * (1.0 - smoothstep(-0.014, 0.012, down + (clump - 0.5) * 0.05));
}
/** 体の真ん中に、尾まで一列に並ぶ暗い点。前ほど、縦に長い薄いしみになる */
float dashes(vec4 q) {
  float found = 0.0;
  for (float i = 0.0; i < 12.0; i++) {
    float r = hash(vec2(i, 3.0)), r2 = hash(vec2(i, 12.0));
    float x = 0.33 + i * 0.0425 + (r - 0.5) * 0.014, rear = smoothstep(0.42, 0.58, x);
    vec2 d = (q.xz - vec2(x, mix(0.008, 0.001, rear))) / vec2(mix(0.0095, 0.0068, rear) * (0.7 + 0.6 * r2), mix(0.017, 0.0048, rear) * (0.8 + 0.5 * r));
    found = max(found, (1.0 - smoothstep(0.55, 1.1, length(d) + (cloud(q.xz * 160.0) - 0.5) * 0.5)) * mix(0.5, 1.0, rear));
  }
  return found;
}
/** 頭の模様。目から口先へ1本、目の下へ1本、えらぶたの上に暗いしみ */
float smears(vec4 q) {
  float wave = (cloud(q.xz * 80.0) - 0.5) * 0.008;
  float nose = ridge(q.y - 0.017 + (0.058 - q.x) * 0.5 + wave, 0.0028) * past(0.014, 0.006, q.x) * (1.0 - past(0.06, 0.005, q.x));
  float tear = ridge(q.x - 0.07 + (q.y + 0.004) * 0.35 + wave, 0.0032) * (1.0 - past(0.002, 0.005, q.y)) * past(-0.026, 0.008, q.y);
  float cover = ridge(length((q.xy - vec2(0.186, 0.014)) * vec2(0.8, 1.3)), 0.017);
  return max(max(nose, tear * 0.8), cover * smoothstep(0.3, 0.6, cloud(q.xy * 90.0)));
}

/** 透けた体の地の色。水の色をわずかに通し、真ん中に背骨の影、腹に銀の袋が透ける */
vec3 glassy(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x9c8d60)}, ${rgb(0xb0a47a)}, smoothstep(0.02, 0.3, level));
  color = mix(color, ${rgb(0xc2bb98)}, smoothstep(0.32, 0.6, level));
  color = mix(color, ${rgb(0xe3dfca)}, smoothstep(0.62, 0.88, level));
  // 尾へ向かう薄い所は、向こうの水が透ける
  float thin = smoothstep(0.46, 0.66, q.x) * (1.0 - tailRoot(q));
  color = mix(color, ${rgb(0xaebfa6)}, thin * 0.34 * (1.0 - ridge(q.z - 0.001, 0.012)));
  // 背骨と、そこから上下へ開く筋肉の節
  float bone = ridge(q.z - 0.003, 0.0052) * past(0.36, 0.08, q.x) * (1.0 - past(0.8, 0.02, q.x));
  color = mix(color, ${rgb(0xcf9a7c)}, bone * 0.26);
  float seam = abs(fract((q.x - abs(q.z - 0.004) * 0.6) * 38.0) - 0.5);
  color *= 1.0 - 0.09 * smoothstep(0.14, 0.0, seam) * past(0.3, 0.06, q.x) * scaled(q);
  // 腹の袋。上の縁は黒い膜でふちどられ、後ろの端が暗い
  float bag = sac(q);
  color = mix(color, ${rgb(0xeae8d8)}, bag * 0.75);
  color = mix(color, ${rgb(0xe0c88c)}, bag * smoothstep(0.38, 0.62, broad) * 0.4);
  float veil = bag * (1.0 - bag) * 4.0 * smoothstep(0.3, 0.44, q.x);
  color = mix(color, ${rgb(0x565a4c)}, max(veil * 0.42, ridge(length((q.xy - vec2(0.44, -0.012)) * vec2(0.6, 1.0)), 0.013) * 0.55));
  return color;
}
/** 仕上げ。どちらの色でも同じ、口、目、尾の付け根 */
vec3 finished(vec4 q, vec3 color) {
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q) * 0.8);
  float bar = ridge(q.x - 0.813 + 2.0 * q.y * q.y, 0.0058) * (1.0 - smoothstep(0.012, 0.026, abs(q.y)));
  color = mix(color, ${rgb(0x3f3520)}, bar * 0.75);
  return underEye(q, color * shadeAt(q));
}

/** ふだんの色 */
vec3 plainColor(vec4 q) {
  float head = headBone(q);
  vec3 color = glassy(q);
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0));
  color = mix(color, mix(${rgb(0xb3a679)}, ${rgb(0xdcd6bd)}, smoothstep(0.3, 0.7, vLevel)), head * 0.7);
  // えらぶたとほおの下は、銀色に黄みが差す
  float plate = head * past(0.15, 0.02, q.x) * (1.0 - past(0.016, 0.014, q.y)) * smoothstep(0.02, 0.05, q.w);
  color = mix(color, mix(${rgb(0xdfe2d6)}, ${rgb(0xd9c98f)}, smoothstep(0.4, 0.62, mottle)), plate * 0.8);
  // のどとあごの下にも、薄い褐色のまだら。えらの透ける所は、わずかに赤い
  color = mix(color, ${rgb(0xa89a74)}, head * smoothstep(0.7, 0.84, vLevel) * smoothstep(0.44, 0.7, cloud(q.xz * 95.0)) * 0.5);
  color = mix(color, ${rgb(0xdba48c)}, ridge(q.x - 0.185, 0.034) * smoothstep(0.62, 0.86, vLevel) * 0.42);
  color = mix(color, ${rgb(0x5d4a2c)}, lace(q) * 0.66);
  color = mix(color, ${rgb(0x4b3c25)}, flecks(q.xz, 175.0, 0.5) * (1.0 - smoothstep(0.55, 0.78, vLevel)) * past(0.02, 0.02, q.x) * 0.5);
  color = mix(color, ${rgb(0x352a1a)}, dashes(q) * 0.82);
  color = mix(color, ${rgb(0x4d3f29)}, smears(q) * 0.62);
  color = mix(color, ${rgb(0xa8996e)}, upperLip(q) * 0.6);
  color = mix(color, ${rgb(0xdcd4b6)}, lowerLip(q) * 0.6);
  return finished(q, color);
}

/** 産卵期の雌の色。体側は山吹色で、細い黄色の横帯が入り、顔の下からのどが黒い */
vec3 dressColor(vec4 q) {
  float head = headBone(q);
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), fine = cloud(q.xz * vec2(170.0, 190.0));
  vec3 color = mix(${rgb(0x5a4a28)}, ${rgb(0x8f7638)}, smoothstep(0.04, 0.34, vLevel + (mottle - 0.5) * 0.12));
  color = mix(color, ${rgb(0xb9963f)}, smoothstep(0.36, 0.62, vLevel) * (1.0 - 0.5 * smoothstep(0.55, 0.75, q.x)));
  color = mix(color, ${rgb(0xc7a95c)}, smoothstep(0.72, 0.92, vLevel));
  color = mix(color, ${rgb(0x33280f)}, lace(q) * 0.7);
  // 細い黄色の横帯。間隔は揃えない
  float t = (q.x + (cloud(vec2(q.x * 26.0, 3.0)) - 0.5) * 0.07 - 0.02 * sin(q.z * 40.0) + (cloud(q.xz * 60.0) - 0.5) * 0.014) * 20.0;
  float band = smoothstep(0.2, 0.04, abs(fract(t) - 0.5)) * smoothstep(0.3, 0.6, cloud(vec2(q.x * 30.0, q.z * 90.0))) * past(0.27, 0.02, q.x) * (1.0 - past(0.76, 0.03, q.x)) * smoothstep(0.2, 0.36, vLevel) * (1.0 - smoothstep(0.78, 0.94, vLevel));
  color = mix(color, ${rgb(0xf0cc4e)}, band * 0.62);
  color = mix(color, ${rgb(0x2c2416)}, flecks(q.xz, 135.0, 0.62) * smoothstep(0.1, 0.24, vLevel) * past(0.2, 0.03, q.x) * 0.62);
  color = mix(color, ${rgb(0x2f2615)}, dashes(q) * 0.62);
  // 頭は黒ずみ、下ほど濃い。えらぶたに銀が残る
  vec3 face = mix(${rgb(0x5a4c2d)}, ${rgb(0x1d1a15)}, smoothstep(0.34, 0.74, vLevel + (mottle - 0.5) * 0.24));
  face = mix(face, ${rgb(0xa8a284)}, smoothstep(0.5, 0.62, fine * 0.5 + mottle * 0.5) * past(0.14, 0.03, q.x) * (1.0 - past(0.02, 0.01, q.y)) * 0.6);
  // 黒い小点の寄り集まりなので、間に地の色が残る
  face = mix(face, ${rgb(0x8a7440)}, smoothstep(0.5, 0.7, fine) * (1.0 - smoothstep(0.55, 0.8, vLevel)) * 0.55);
  face = mix(face, ${rgb(0x15120d)}, max(smears(q), flecks(q.xz, 160.0, 0.6) * 0.7) * 0.6);
  color = mix(color, face, head);
  // 胸も黒い
  color = mix(color, ${rgb(0x26211a)}, (1.0 - smoothstep(0.27, 0.35, q.x + 0.6 * q.w)) * smoothstep(0.7, 0.86, vLevel) * 0.9);
  color = mix(color, ${rgb(0x8a7a48)}, upperLip(q) * 0.6);
  return finished(q, color);
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は大きく、前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  // 銀白の虹彩に、橙がかった褐色が上からかかる
  vec3 iris = mix(${rgb(0xb7b190)}, ${rgb(0xe6e2c8)}, 0.5 + 0.5 * sin(angle * 11.0 + sin(angle * 4.0) * 2.0));
  iris = mix(iris, ${rgb(0xa8743c)}, smoothstep(0.72, 0.96, r) * 0.7);
  iris = mix(iris, ${rgb(0x5a4527)}, smoothstep(0.2, 0.95, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xf0dfa2)}, iris, smoothstep(0.64, 0.72, r));
  color = mix(vec3(0.004), color, smoothstep(0.55, 0.6, r));
  return mix(color, ${rgb(0x5b4a2e)}, smoothstep(0.98, 1.25, r));
}`;

const FINS = /* glsl */ `
/** 条の上に並ぶ暗い点の列。細かすぎて見分けられない遠さでは、平均の濃さへ溶かす */
float beads(vec4 fin, float rows) {
  float ray = floor(fin.x + 0.5), at = fin.y * rows + (finHash(vec2(ray, fin.z + 2.0)) - 0.5) * 0.22;
  float spot = smoothstep(0.34, 0.2, abs(fract(at) - 0.5)) * smoothstep(0.34, 0.14, abs(fin.x - ray));
  float blur = smoothstep(0.3, 0.8, max(fwidth(fin.y) * rows, fwidth(fin.x)));
  return mix(spot, 0.2, blur) * smoothstep(0.02, 0.1, fin.y);
}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isDisc = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  float isBack = max(isSpiny, isSoft);
  // 膜はほとんど透明で、背びれだけに褐色の点が並ぶ
  vec3 color = mix(${rgb(0xd9d8bc)}, ${rgb(0xb8ad86)}, ray);
  float dots = isBack * beads(fin, 5.0) + isTail * beads(fin, 7.0) * 0.4;
  // 第1背びれの上の縁と、後ろの端に暗い斑
  float mark = isSpiny * max(smoothstep(0.8, 0.92, v) * 0.75, smoothstep(1.0, 0.45, length(vec2((u - 0.92) / 0.2, (v - 0.55) / 0.5))));
  dots = max(dots, mark);
  color = mix(color, ${rgb(0x33291a)}, min(1.0, dots) * 0.92);
  float film = 0.2 * isBack + 0.24 * isTail + 0.18 * isPectoral + 0.22 * isAnal + 0.4 * isDisc;
  float thick = max(max(film, ray * 0.55), min(1.0, dots) * 0.85);
  // 産卵期の雌は、背びれ、尻びれ、腹びれが黒い。尾びれと胸びれは透けたまま
  float black = dress * (1.0 - max(isTail, isPectoral));
  float grain = finNoise(vec2(fin.x * 5.0, v * 16.0 + kind * 3.0));
  vec3 soot = mix(${rgb(0x0f0e10)}, ${rgb(0x3d3a38)}, max(ray * 0.55, smoothstep(0.6, 0.85, grain) * (1.0 - smoothstep(0.2, 0.75, v)) * (1.0 - isDisc)));
  return vec4(mix(color, soot, black), mix(thick, max(0.86, ray * 0.95), black));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.9, 1.0, 1.12), vec3(1.06, 1.03, 0.92), glance); }`;

const { smoothstep } = MathUtils;

export const BIRINGO: FishPlan = {
  key: 'biringo',
  shape: SHAPE,
  details: SHOALING,
  // 卵を抱えた雌は、腹がふくらむぶん体高を増やす
  build: { slim: 0.88, low: 0.84, eye: 1.22, grown: [0.2, 0.5], deepen: 0.06, anal: [0.92, 0.88], supple: [0.72, 0.35], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.2 },
  scales: { size: 0.0145, shrink: 0.004 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    // 産卵期の雌だけなので、群れの一部にとどめる
    const female = quirk > 0.68;
    return { dress: female ? smoothstep(size, 4, 5) : 0, tone: 0.94 + 0.14 * ((quirk * 7.31) % 1) };
  },
};
