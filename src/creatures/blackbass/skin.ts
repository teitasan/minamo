import * as THREE from 'three';
import { createPattern, EYE, GILL, JAW, LIP, PLATE, PLATE_ROUND } from './form';

/** 肌の絵。体の片側を開いた形で、左右で使い回す */
export interface Skin {
  /** 色。a は体側の黒い帯の濃さ（育つと薄れるので、描くときに混ぜる） */
  readonly color: THREE.Texture;
  /** xy は面の傾き、b は粗さ、a は銀色に照り返す強さ */
  readonly relief: THREE.Texture;
  dispose(): void;
}

const SIZE = [2048, 1024] as const;

const rgb = (hex: number) => {
  const { r, g, b } = new THREE.Color(hex);
  return `vec3(${[r, g, b].map((n) => n.toFixed(5)).join()})`;
};
const num = (n: number) => n.toFixed(5);

/** うろこの並びと体の作り。q は（s, 高さ, 側線からの道のり） */
const ANATOMY = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.15 + noise(p * 8.3) * 0.08; }
/** x より大きい側が 1 */
float past(float edge, float soft, float x) { return smoothstep(edge - soft, edge + soft, x); }
float ridge(float x, float w) { return exp(-x * x / (w * w)); }

float gillEdge(float y) { float d = y - ${num(GILL.y)}; return ${num(GILL.s)} - (d > 0.0 ? ${num(GILL.above)} : ${num(GILL.below)}) * d * d; }
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y + 0.012; return 0.22 - (d > 0.0 ? 4.6 : 6.4) * d * d; }
float lipAt(float s) { return ${num(LIP.start)} - ${num(LIP.fall)} * s; }
float plateAt(float s) { float t = clamp(s / ${num(JAW.s)}, 0.0, 1.0); return mix(${num(PLATE.front)}, ${num(PLATE.rear)}, t * t); }
float plateEnd(float above) { float d = above - ${num(PLATE.rear * 0.45)}; return ${num(JAW.s + 0.006)} - ${num(PLATE_ROUND)} * d * d; }

/** うろこの列。尾へ向かって小さくなる */
const float SHRINK = 0.0085;
float scaleSize(float s) { return 0.0172 - SHRINK * s; }
vec2 lattice(vec3 q) { return vec2(-log(scaleSize(q.x)) / SHRINK, q.z / scaleSize(q.x)); }

/** 重なり合ううろこ。x は高さ、y は縁の近さ、z は一枚ごとの乱数、w は一枚の中での前後 */
vec4 scales(vec2 p) {
  const float R = 0.74;
  float row = floor(p.y * 2.0 + 0.5);
  float best = 1e9;
  vec4 found = vec4(0.0);
  for (float j = -2.0; j <= 2.0; j++) {
    float r = row + j;
    float shift = mod(r, 2.0) * 0.5;
    float base = floor(p.x - shift);
    for (float i = -1.0; i <= 1.0; i++) {
      vec2 centre = vec2(base + i + shift, r * 0.5);
      vec2 jitter = (vec2(hash(centre), hash(centre + 9.0)) - 0.5) * 0.09;
      vec2 d = p - centre - jitter;
      // 前のうろこが後ろのうろこに被さる
      float reach = R - length(d * vec2(1.0, 1.08));
      if (reach < 0.0 || centre.x >= best) continue;
      best = centre.x;
      found = vec4(0.5 + 0.5 * d.x / R, reach / R, hash(centre + 3.3), d.y);
    }
  }
  return found;
}

/** うろこのある所。頬とえらぶたは細かいうろこで、口先とあごにはない */
float scaled(vec3 q) {
  float body = past(gillEdge(q.y) + 0.004, 0.006, q.x);
  float nape = past(0.19, 0.03, q.x) * past(0.082, 0.012, q.y);
  return max(body, nape);
}
float cheeks(vec3 q) {
  float behindEye = past(${num(EYE.s + 0.045)}, 0.012, q.x) * past(-0.052, 0.01, q.y) * (1.0 - past(0.05, 0.012, q.y));
  return behindEye * (1.0 - past(gillEdge(q.y) - 0.012, 0.006, q.x)) * (1.0 - ridge(q.x - cheekEdge(q.y), 0.009));
}
float eyeGap(vec3 q) { return length(q.xy - vec2(${num(EYE.s)}, ${num(EYE.y)})) / ${num(EYE.radius)}; }

/** 表面の高さ。長さの単位は体長 */
float relief(vec3 q) {
  float h = 0.0;
  vec4 plate = scales(lattice(q));
  float on = scaled(q);
  h += on * 0.0013 * plate.x * smoothstep(0.0, 0.16, plate.y);
  // うろこの筋
  h += on * 0.00002 * sin(plate.y * 42.0) * smoothstep(0.1, 0.3, plate.y);
  // 側線の管
  vec2 cell = lattice(q);
  h += on * 0.0007 * ridge(q.z, 0.0016) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  vec4 small = scales(vec2(q.x, q.z) * 125.0);
  h += cheeks(q) * 0.00045 * small.x * smoothstep(0.0, 0.2, small.y);
  // えらぶたの縁と、その手前の骨
  float gill = q.x - gillEdge(q.y);
  h -= 0.0016 * ridge(gill - 0.002, 0.0028) * (1.0 - past(0.085, 0.012, q.y));
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0009 * ridge(cheek, 0.0022) * (1.0 - past(0.05, 0.015, q.y));
  h += 0.0006 * ridge(cheek + 0.007, 0.005) * (1.0 - past(0.05, 0.015, q.y));
  // えらぶたの上を走る骨の筋
  h += 0.0003 * sin(atan(q.y + 0.01, q.x - 0.186) * 26.0) * past(0.0, 0.012, cheek - 0.008) * past(0.0, 0.012, -gill - 0.006) * (1.0 - past(0.07, 0.02, q.y));
  // 上あごの骨板の縁と溝
  float above = q.y - lipAt(q.x);
  float plateTop = plateAt(q.x);
  float jaws = 1.0 - past(${num(JAW.s)}, 0.006, q.x);
  h -= 0.0009 * ridge(above - plateTop, 0.0018) * (1.0 - past(plateEnd(above), 0.002, q.x)) * past(0.02, 0.01, q.x);
  h -= 0.0012 * ridge(above, 0.0013) * jaws;
  h -= 0.001 * ridge(q.x - plateEnd(above) - 0.001, 0.002) * past(-0.002, 0.003, above) * (1.0 - past(plateTop + 0.002, 0.004, above));
  // 下あごに並ぶ穴
  for (float i = 0.0; i < 5.0; i++) {
    vec2 pore = vec2(0.03 + i * 0.026, lipAt(0.03 + i * 0.026) - 0.016 - i * 0.002);
    h -= 0.0007 * ridge(length(q.xy - pore), 0.0016);
  }
  // 鼻の穴と、目の周り
  h -= 0.002 * (ridge(length((q.xy - vec2(0.048, 0.029)) * vec2(1.0, 1.3)), 0.0022) + ridge(length((q.xy - vec2(0.059, 0.034)) * vec2(1.0, 1.3)), 0.0026));
  float eye = eyeGap(q);
  h -= 0.0011 * ridge(eye - 1.22, 0.07) + 0.0005 * ridge(eye - 1.55, 0.09);
  // 頭の皮の細かなしぼ
  h += (1.0 - on) * 0.0003 * (cloud(q.xz * 260.0) - 0.5);
  return h;
}
`;

const VERTEX = /* glsl */ `
attribute vec4 aAt;
varying vec4 vAt;
void main() {
  vAt = aAt;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const COLOR = /* glsl */ `
varying vec4 vAt;
${ANATOMY}
void main() {
  vec3 q = vAt.xyz;
  float s = q.x, down = vAt.w;
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float mottle = cloud(vec2(s * 34.0, q.z * 46.0));
  float broad = cloud(vec2(s * 11.0 + 4.0, q.z * 17.0));

  // 背は暗いオリーブ、体側は緑がかった金、腹は白
  float level = down + (broad - 0.5) * 0.13 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x2a3816)}, ${rgb(0x4b6320)}, smoothstep(0.02, 0.26, level));
  color = mix(color, ${rgb(0x87923a)}, smoothstep(0.24, 0.44, level));
  color = mix(color, ${rgb(0xcdc484)}, smoothstep(0.44, 0.64, level));
  color = mix(color, ${rgb(0xf3eedb)}, smoothstep(0.62, 0.82, level));
  // 背のまだら
  color = mix(color, ${rgb(0x1e2811)}, smoothstep(0.5, 0.68, mottle) * (1.0 - smoothstep(0.2, 0.42, down)) * 0.6);

  // 一枚ごとの濃淡。付け根が濃く、縁が細く光る
  float tone = 0.86 + 0.22 * plate.z;
  tone *= mix(0.72, 1.12, smoothstep(0.28, 0.72, plate.x));
  tone *= mix(0.62, 1.0, smoothstep(0.0, 0.13, plate.y));
  color *= mix(1.0, tone, on * mix(1.0, 0.45, smoothstep(0.5, 0.8, level)));
  // 腹側のうろこには、列に沿って黒い点が並ぶ
  float dots = ridge(length(vec2(plate.x - 0.42, plate.w)), 0.2) * on * step(0.42, plate.z);
  color = mix(color, ${rgb(0x4d5228)}, dots * smoothstep(0.52, 0.6, level) * (1.0 - smoothstep(0.7, 0.82, level)) * 0.55);

  // 頭
  float head = 1.0 - on;
  float lower = smoothstep(0.004, -0.004, q.y - lipAt(s)) * (1.0 - past(${num(JAW.s)}, 0.04, s));
  color = mix(color, mix(${rgb(0x5d6a33)}, ${rgb(0x9aa056)}, smoothstep(0.28, 0.62, down)), head * 0.55 * (1.0 - smoothstep(0.55, 0.72, down)));
  color = mix(color, ${rgb(0xe9e4cc)}, lower * smoothstep(-0.006, -0.026, q.y - lipAt(s)));
  color = mix(color, ${rgb(0x4a5529)}, lower * (1.0 - smoothstep(0.0, 0.05, s)) * 0.6);
  color *= 1.0 - 0.28 * head * (cloud(q.xy * 120.0) - 0.4);
  // 目からえらぶたへ流れる、頬の黒い筋
  float away = max(0.0, s - ${num(EYE.s)});
  float bars = ridge(q.y - ${num(EYE.y)} + away * 0.12, 0.0062 + away * 0.02) + ridge(q.y - 0.012 + away * 0.36, 0.0048) * 0.85 + ridge(q.y + 0.006 + away * 0.5, 0.004) * 0.7;
  bars *= past(${num(EYE.s + 0.012)}, 0.014, s) * (1.0 - past(gillEdge(q.y) - 0.012, 0.01, s)) * smoothstep(0.3, 0.55, cloud(q.xy * 60.0));
  // 目から口先へも一筋
  bars += ridge(q.y - ${num(EYE.y)} + (${num(EYE.s)} - s) * 0.3, 0.004) * (1.0 - past(${num(EYE.s - 0.01)}, 0.01, s)) * past(0.03, 0.02, s) * 0.55;
  // えらぶたの角の黒い点
  float spot = ridge(length((q.xy - vec2(${num(GILL.s - 0.015)}, 0.018)) * vec2(1.0, 0.72)), 0.0105);
  color = mix(color, ${rgb(0x20270f)}, clamp(bars * 0.72 + spot * 0.9, 0.0, 0.92));

  // 尾びれの付け根は、ひれの色へ溶け込む
  color = mix(color, ${rgb(0x4c582b)}, smoothstep(0.815, 0.858, s + (mottle - 0.5) * 0.03));

  // 溝や重なりの陰
  float shade = 1.0;
  float gill = s - gillEdge(q.y);
  shade *= 1.0 - 0.62 * ridge(gill - 0.0035, 0.0045) * (1.0 - past(0.085, 0.015, q.y));
  shade *= 1.0 - 0.3 * ridge(s - cheekEdge(q.y), 0.003) * (1.0 - past(0.05, 0.015, q.y));
  float above = q.y - lipAt(s);
  float jaws = 1.0 - past(${num(JAW.s)}, 0.006, s);
  shade *= 1.0 - 0.75 * ridge(above, 0.0017) * jaws;
  float plateTop = plateAt(s);
  shade *= 1.0 - 0.34 * ridge(above - plateTop, 0.0022) * (1.0 - past(plateEnd(above), 0.002, s)) * past(0.02, 0.01, s);
  shade *= 1.0 - 0.34 * ridge(s - plateEnd(above) - 0.001, 0.0028) * past(-0.002, 0.003, above) * (1.0 - past(plateTop + 0.002, 0.004, above));
  shade *= 1.0 - 0.85 * (ridge(length((q.xy - vec2(0.048, 0.029)) * vec2(1.0, 1.3)), 0.0022) + ridge(length((q.xy - vec2(0.059, 0.034)) * vec2(1.0, 1.3)), 0.0026));
  float eye = eyeGap(q);
  shade *= mix(0.3, 1.0, smoothstep(0.92, 1.3, eye));
  // ひれの付け根
  shade *= 1.0 - 0.4 * ridge(length((q.xy - vec2(0.317, -0.047)) * vec2(1.0, 0.6)), 0.014);
  color *= shade;

  // 体側の帯。形の揃わない斑が、尾へ向かってつながる
  float wander = (cloud(vec2(s * 24.0, 1.7)) - 0.5) * 0.02;
  float half_ = (0.012 + 0.013 * cloud(vec2(s * 30.0, 8.0))) * mix(1.0, 0.72, smoothstep(0.55, 0.85, s));
  float ragged = (cloud(vec2(s * 90.0, q.z * 120.0)) - 0.5) * 0.02;
  float band = 1.0 - smoothstep(half_ * 0.55, half_ * 1.25, abs(q.z - 0.006 + wander) + ragged);
  band *= past(0.3, 0.02, s) * mix(0.62, 1.0, smoothstep(0.25, 0.5, cloud(vec2(s * 21.0, 3.0)) + smoothstep(0.55, 0.8, s) * 0.3));
  band *= mix(1.0, 0.72 + 0.28 * plate.x, on);
  gl_FragColor = vec4(color, clamp(band, 0.0, 1.0));
}`;

const RELIEF = /* glsl */ `
varying vec4 vAt;
${ANATOMY}
void main() {
  vec3 q = vAt.xyz;
  // 高さ y は、体の周りをたどると一緒に変わる
  float fall = clamp(dFdy(vAt.y) / max(1e-6, abs(dFdy(vAt.z))), -1.0, 0.0);
  const float e = 0.00035;
  float here = relief(q);
  float back = relief(q + vec3(e, 0.0, 0.0));
  float under = relief(q + vec3(0.0, fall * e, e));
  vec2 slope = clamp(vec2(here - back, here - under) / e, -1.6, 1.6);
  vec3 normal = normalize(vec3(slope, 1.0));

  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.44, mix(0.5, 0.3, smoothstep(0.0, 0.3, plate.y)), on);
  float side = smoothstep(0.2, 0.42, vAt.w) * (1.0 - smoothstep(0.72, 0.95, vAt.w) * 0.5);
  float gillPlate = past(cheekEdge(q.y) + 0.006, 0.008, q.x) * (1.0 - on);
  float silver = side * (on * (0.55 + 0.45 * plate.z) + gillPlate * 0.8 + 0.15);
  gl_FragColor = vec4(normal.xy * 0.5 + 0.5, rough, clamp(silver, 0.0, 1.0));
}`;

/** 肌の絵を GPU で描く。始めに一度だけ呼ぶ */
export function paintSkin(renderer: THREE.WebGLRenderer): Skin {
  const pattern = createPattern();
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const mesh = new THREE.Mesh(pattern);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const draw = (fragmentShader: string, colorSpace: THREE.ColorSpace) => {
    const target = new THREE.WebGLRenderTarget(...SIZE, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
      colorSpace,
    });
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, side: THREE.DoubleSide, depthTest: false });
    mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    material.dispose();
    return target;
  };
  const before = renderer.getRenderTarget();
  const color = draw(COLOR, THREE.SRGBColorSpace);
  const relief = draw(RELIEF, THREE.NoColorSpace);
  renderer.setRenderTarget(before);
  pattern.dispose();
  return {
    color: color.texture,
    relief: relief.texture,
    dispose() {
      color.dispose();
      relief.dispose();
    },
  };
}
