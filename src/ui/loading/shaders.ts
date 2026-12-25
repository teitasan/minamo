/** 画面の真ん中を原点に、画面の高さを 1 とした座標 at で描く。奥行き z は、1 が水の切り口、大きいほど遠い */
const COMMON = /* glsl */ `#version 300 es
precision highp float;
/** 縦横比、目の x と y、水面の高さ（どれも世界の座標） */
uniform vec4 uView;
/** 時計、明るさ、水しぶきの強さ、1画素の大きさ */
uniform vec4 uFlow;
uniform vec3 uDeep, uMid, uLit, uSun;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** 遠くへ行くほど溶け込む、水の色 */
vec3 water(vec2 at) {
  float depth = max(0.0, uView.w - uView.z - at.y);
  float near = exp(-depth * 0.62);
  vec3 c = mix(uDeep, uMid, smoothstep(0.0, 0.5, near));
  c = mix(c, uLit, smoothstep(0.6, 1.1, near) * 0.8);
  return c * (0.7 + 0.6 * smoothstep(1.2, 0.0, length(at - vec2(0.2 * uView.x, 0.5)))) * uFlow.y;
}
vec3 hazed(vec3 c, vec2 at, float z) { return mix(water(at), c, exp(-max(0.0, z - 1.0) * 0.62)); }
/** 水面を通って斜めに差す、光の筋 */
float shafts(vec2 at) {
  vec2 way = at - vec2(0.2 * uView.x - uView.y * 0.4, uView.w - uView.z + 0.6);
  float turn = way.x / max(0.05, -way.y), t = uFlow.x;
  float ray = noise(vec2(turn * 8.0 + t * 0.08, t * 0.11)) * noise(vec2(turn * 23.0 - t * 0.15, 7.0 + t * 0.09));
  return smoothstep(0.16, 0.52, ray) * exp(-max(0.0, uView.w - uView.z - at.y) * 0.3);
}
`;

const vertex = (body: string) => `${COMMON}${body}`;
const fragment = (body: string) => `${COMMON}out vec4 outColor;\n${body}`;

const SCREEN = vertex(/* glsl */ `
out vec2 vAt;
void main() {
  vec2 corner = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.0 - 1.0;
  vAt = corner * 0.5 * vec2(uView.x, 1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`);

const PROJECT = /* glsl */ `
vec2 project(vec3 p) { return (p.xy - uView.yz) / p.z; }
vec4 place(vec2 at) { return vec4(at * 2.0 / vec2(uView.x, 1.0), 0.0, 1.0); }
`;

/** 水と、水底と、下から見た水面 */
export const BACKDROP = [SCREEN, fragment(/* glsl */ `
in vec2 vAt;
/** 水面のゆらぎが集めた、光の網目 */
float web(vec2 p) {
  float t = uFlow.x * 0.35;
  vec2 q = p + 0.9 * vec2(noise(p * 0.8 + t), noise(p * 0.8 + 9.0 - t));
  float a = 1.0 - abs(2.0 * noise(q * 1.3 + t * 0.4) - 1.0), b = 1.0 - abs(2.0 * noise(q * 2.1 - t * 0.5 + 4.0) - 1.0);
  return pow(a, 7.0) * 0.8 + pow(b, 8.0) * 0.45;
}
void main() {
  vec3 c = water(vAt);
  float sky = uView.w - uView.z;
  if (vAt.y < 0.0) {
    float z = uView.z / -vAt.y;
    vec2 at = vec2(vAt.x * z + uView.y, z * 1.3);
    float grain = noise(at * 9.0) * 0.5 + noise(at * 31.0) * 0.3 + noise(at * 2.3) * 0.5;
    vec3 sand = mix(uDeep, uMid * vec3(1.05, 1.0, 0.82), 0.42 + 0.4 * grain) * uFlow.y;
    sand += uLit * web(at * 1.7) * 0.34 * uFlow.y;
    c = mix(c, sand, exp(-max(0.0, z - 0.7) * 0.5));
  } else if (sky > 0.0) {
    float z = sky / max(vAt.y, 1e-3);
    vec2 at = vec2(vAt.x * z + uView.y, z * 1.3);
    float fade = exp(-max(0.0, z - 1.0) * 0.75);
    c = mix(c, uLit * uFlow.y, fade * 0.24);
    c += (uLit * 0.6 + uSun * 0.4) * web(at * vec2(1.5, 2.6)) * fade * 0.5;
  }
  // 水面ぎわで白く飛ばないよう、明るい所ほど控えめに足す
  c += mix(uLit, uSun, 0.55) * shafts(vAt) * 0.6 * uFlow.y * (1.0 - 0.75 * c);
  vec2 edge = vAt / vec2(uView.x, 1.0);
  c *= 1.0 - 0.6 * dot(edge, edge);
  // 暗いぼかしに、縞が出ないようにする
  outColor = vec4(c + (hash(gl_FragCoord.xy * 0.37) - 0.5) / 160.0, 1.0);
}`)] as const;

/** 水草。帯の形の葉と、茎に葉が互い違いに付くもの、浮き葉の茎 */
export const WEED_STEPS = 26;
export const WEEDS = [vertex(/* glsl */ `
layout(location = 0) in vec4 aRoot;
layout(location = 1) in vec4 aForm;
out vec2 vLeaf, vAt;
out vec3 vKind;
${PROJECT}
void main() {
  float up = float(gl_VertexID / 2) / ${WEED_STEPS}.0, side = float(gl_VertexID % 2) * 2.0 - 1.0;
  float kind = aRoot.w, t = uFlow.x;
  float bow = sin(t * 0.55 + aForm.z + up * 2.4) * 0.6 + sin(t * 0.31 + aForm.z * 1.7 + up * 4.0) * 0.4;
  float width = aForm.y * (kind < 0.5 ? (1.0 - up * up * up) * min(1.0, 0.45 + up * 3.0) : kind < 1.5 ? 1.0 - 0.35 * up : 1.0);
  vec3 p = aRoot.xyz + vec3(aForm.w * up * up + bow * 0.07 * aForm.x * up * up + side * width, aForm.x * up, 0.0);
  vLeaf = vec2(side, up);
  vKind = vec3(kind, aForm.x / max(0.001, aForm.y), aRoot.z);
  vAt = project(p);
  gl_Position = place(vAt);
}`), fragment(/* glsl */ `
in vec2 vLeaf, vAt;
in vec3 vKind;
void main() {
  float off = abs(vLeaf.x), soft = vKind.z < 1.0 ? 0.45 : 0.0;
  float a = smoothstep(1.0, 1.0 - max(soft, fwidth(vLeaf.x) * 1.5), off);
  float vein = 0.0;
  if (vKind.x > 0.5 && vKind.x < 1.5) {
    // 葉は、付け根から斜め上へ伸びる
    float row = vLeaf.y * vKind.y * 0.42 - off * 0.85 + (vLeaf.x > 0.0 ? 0.5 : 0.0);
    float apart = abs(fract(row) - 0.5) * 2.0, blade = 0.8 * pow(sin(3.14159 * pow(off, 0.62)), 0.75);
    float edge = max(fwidth(vLeaf.y * vKind.y * 0.42) * 2.5, soft);
    float stem = smoothstep(0.09, 0.09 - max(fwidth(vLeaf.x), soft * 0.2), off);
    a = max(stem, smoothstep(edge, -edge, apart - blade)) * smoothstep(1.0, 0.93, vLeaf.y);
    vein = 1.0 - smoothstep(0.0, 0.25, apart);
  } else {
    vein = 1.0 - smoothstep(0.0, 0.3, off);
  }
  vec3 c = mix(uDeep * 0.55, uMid * vec3(0.72, 0.92, 0.6), 0.2 + 0.62 * vLeaf.y) * uFlow.y;
  c += uLit * vec3(0.8, 1.0, 0.7) * (0.05 + 0.4 * shafts(vAt)) * (0.35 + vein * 0.4);
  // 切り口より手前のものは、暗い影として縁を飾る
  if (vKind.z < 1.0) c = uDeep * 0.42 * uFlow.y;
  outColor = vec4(hazed(c, vAt, vKind.z), 1.0) * a * (vKind.z < 1.0 ? 0.8 : 1.0);
}`)] as const;

/** 水底の石と、水面に浮く丸い葉 */
export const SOLIDS = [vertex(/* glsl */ `
layout(location = 0) in vec4 aRoot;
layout(location = 1) in vec4 aForm;
out vec2 vIn, vAt;
out vec4 vKind;
${PROJECT}
void main() {
  vec2 corner = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.0 - 1.0;
  vec3 p = aRoot.xyz;
  if (aRoot.w < 0.5) p.xy += corner * aForm.xy + vec2(0.0, aForm.y * 0.75);
  else p.xz += corner * aForm.x * vec2(1.0, 0.77) + vec2(0.0, sin(uFlow.x * 0.7 + aForm.z) * 0.01);
  vIn = corner;
  vKind = vec4(aRoot.w, aForm.z, p.z, 0.0);
  vAt = project(p);
  gl_Position = place(vAt);
}`), fragment(/* glsl */ `
in vec2 vIn, vAt;
in vec4 vKind;
void main() {
  float a;
  vec3 c;
  if (vKind.x < 0.5) {
    float top = pow(max(0.0, 1.0 - pow(abs(vIn.x), 2.6)), 0.5) * (0.6 + 0.4 * noise(vec2(vIn.x * 1.9 + vKind.y, vKind.y)) + 0.05 * noise(vec2(vIn.x * 9.0, vKind.y)));
    float under = top * 2.0 - 1.0 - vIn.y, e = fwidth(vIn.y) * 1.5 + 0.006;
    a = smoothstep(-e, e, under) * smoothstep(-1.0, -0.6, vIn.y);
    float rough = noise(vIn * vec2(3.0, 4.0) + vKind.y) * 0.6 + noise(vIn * 11.0 + vKind.y) * 0.4;
    c = mix(uDeep * 0.6, uMid * 0.85, 0.22 + 0.45 * rough * smoothstep(-1.0, 1.0, vIn.y)) * uFlow.y;
    c += uLit * vec3(0.85, 1.0, 0.8) * exp(-under * 13.0) * 0.34 * uFlow.y;
  } else {
    float r = length(vIn), turn = atan(vIn.y, vIn.x) + vKind.y;
    float notch = smoothstep(0.0, 0.05, abs(mod(turn, 6.2832) - 3.1416) - 0.16 * r);
    a = smoothstep(1.0, 1.0 - fwidth(r) * 2.0, r) * notch;
    float vein = pow(abs(cos(turn * 9.0)), 24.0) * (1.0 - r) + 0.25 * r;
    c = mix(uDeep, uMid * vec3(0.8, 1.25, 0.6), 0.62 + 0.3 * vein) * uFlow.y + uSun * 0.1 * vein;
  }
  outColor = vec4(hazed(c, vAt, vKind.z), 1.0) * a;
}`)] as const;

/** 影絵の生き物。体の波は、横から見た縮みと明るさの揺れで見せる */
export const FISH_STEPS = 24;
export const FISH = [vertex(/* glsl */ `
/** 場所と体長 */
layout(location = 0) in vec4 aPlace;
/** 振り向き（0 が左向き）、上向き、泳ぐ位相、泳ぐ強さ */
layout(location = 1) in vec4 aPose;
/** 影絵の番号、濃さ、現れたときの光、ぼけ */
layout(location = 2) in vec4 aLook;
out vec3 vCell, vMood;
out vec2 vAt, vUp;
${PROJECT}
void main() {
  vec2 uv = vec2(float(gl_VertexID / 2) / ${FISH_STEPS}.0, float(gl_VertexID % 2));
  float along = (uv.x - 0.5) * 1.36, tail = smoothstep(-0.25, 0.62, along), beat = aPose.z - along * 5.2;
  float swing = aPose.w * (0.02 + 0.13 * tail * tail), aside = swing * sin(beat), lean = aPose.w * tail * cos(beat);
  float x = along - 0.55 * swing * (0.5 - 0.5 * cos(2.0 * beat)) * step(0.0, along);
  float c = cos(aPose.x), s = sin(aPose.x);
  vec2 p = vec2(x * c + aside * s, (0.5 - uv.y) * 0.68);
  p *= 1.0 + 0.34 * (x * s - aside * c);
  float tilt = aPose.y * sign(-c);
  p = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p;
  vCell = vec3(uv, aLook.x);
  vMood = aLook.yzw;
  vUp = vec2(lean * c, aPlace.z);
  vAt = project(vec3(aPlace.xy + p * aPlace.w, aPlace.z));
  gl_Position = place(vAt);
}`), fragment(/* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uShape;
in vec3 vCell, vMood;
in vec2 vAt, vUp;
void main() {
  vec3 ink = texture(uShape, vCell, vMood.z).rgb;
  float w = 0.16 + 0.1 * vMood.z, a = smoothstep(0.5 - w, 0.5 + w, ink.r);
  if (a < 0.004) discard;
  float rim = clamp(ink.r - texture(uShape, vCell - vec3(0.0, 0.03, 0.0), 1.0).r, 0.0, 1.0);
  float belly = smoothstep(0.35, 0.75, vCell.y);
  vec3 c = mix(uDeep * 0.5, uMid * 0.42, 0.45);
  c = mix(c, uMid * 1.05 + uLit * 0.04, ink.g * 0.85);
  c = mix(c, mix(uLit, uSun, 0.15), ink.b * 0.72);
  c *= (1.0 - 0.18 * belly) * (0.95 + 0.42 * vUp.x);
  float ray = shafts(vAt);
  c += (uLit * 0.55 + uSun * 0.2) * rim * (0.55 + 1.2 * ray) + uLit * ink.g * ray * 0.16;
  // 生き物は、遠くでも見分けられるよう、景色より霞ませない
  c = hazed(c * uFlow.y, vAt, 1.0 + (vUp.y - 1.0) * 0.45) + (uSun * 0.8 + uLit * 0.4) * vMood.y * (0.35 + rim);
  outColor = vec4(c, 1.0) * a * vMood.x;
}`)] as const;

/** 細かい粒。0 水中のちり、1 光る虫、2 泡、3 波紋、4 しぶき */
export const GRAINS = [vertex(/* glsl */ `
layout(location = 0) in vec4 aPlace;
layout(location = 1) in vec2 aLook;
out vec2 vLook, vAt;
${PROJECT}
void main() {
  vAt = project(aPlace.xyz);
  vLook = aLook;
  gl_Position = place(vAt);
  gl_PointSize = max(1.5, aPlace.w / aPlace.z / uFlow.w);
}`), fragment(/* glsl */ `
in vec2 vLook, vAt;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p), kind = vLook.x, a = 0.0;
  vec3 c = uLit;
  if (r > 1.0) discard;
  if (kind < 0.5) a = pow(1.0 - r, 1.6) * 0.5;
  else if (kind < 1.5) {
    a = exp(-r * r * 26.0) + exp(-r * r * 5.0) * 0.32 * (1.0 - r);
    c = mix(uSun, vec3(1.0), exp(-r * r * 30.0) * 0.6);
  } else if (kind < 2.5) {
    a = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.92, r) * 0.75 + 0.07 + exp(-dot(p + vec2(-0.36, 0.38), p + vec2(-0.36, 0.38)) * 34.0) * 0.95;
    c = mix(uLit, vec3(1.0), 0.45);
  } else if (kind < 3.5) {
    a = smoothstep(0.8, 0.96, r) * smoothstep(1.0, 0.96, r) * 0.34;
    c = mix(uLit, uSun, 0.5);
  } else {
    a = smoothstep(1.0, 0.6, r) * (0.55 + 0.45 * smoothstep(0.7, 0.0, length(p + vec2(-0.25, 0.3))));
    c = mix(uLit, vec3(1.0), 0.6);
  }
  // 光は足し、縁取りは半ば重ねる
  outColor = vec4(c, kind > 3.5 ? 0.8 : kind > 1.5 ? 0.35 : 0.0) * a * vLook.y;
}`)] as const;

/** 水面より上を透かし、水際に光の筋と泡を足す */
export const WATERLINE = [SCREEN, fragment(/* glsl */ `
in vec2 vAt;
void main() {
  float t = uFlow.x, x = vAt.x, wild = uFlow.z;
  float line = uView.w - uView.z + 0.007 * sin(x * 7.0 + t * 1.7) + 0.005 * sin(x * 15.0 - t * 2.3) + wild * (0.045 * (noise(vec2(x * 4.0, t * 1.9)) - 0.5) + 0.02 * (noise(vec2(x * 13.0, t * 3.0)) - 0.5));
  float under = line - vAt.y, pixel = uFlow.w;
  float keep = smoothstep(-pixel, pixel, under);
  float froth = wild * smoothstep(0.35, 0.75, noise(vec2(x * 26.0, under * 34.0 + t * 1.4)) + 0.3 - under * 9.0);
  float glint = exp(-max(0.0, under) * 210.0) + 0.3 * exp(-max(0.0, under) * 28.0);
  vec3 c = mix(uLit, vec3(1.0), 0.55) * (glint * 0.85 + froth * 0.7) * keep;
  outColor = vec4(c, keep);
}`)] as const;
