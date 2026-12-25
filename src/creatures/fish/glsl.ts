import { Color } from 'three';

/** シェーダーに書き込む、色と数 */
export const rgb = (hex: number) => {
  const { r, g, b } = new Color(hex);
  return `vec3(${[r, g, b].map((n) => n.toFixed(5)).join()})`;
};
export const num = (n: number) => n.toFixed(5);

export const NOISE = /* glsl */ `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.15 + noise(p * 8.3) * 0.08; }
/** x より大きい側が 1 */
float past(float edge, float soft, float x) { return smoothstep(edge - soft, edge + soft, x); }
float ridge(float x, float w) { return exp(-x * x / (w * w)); }`;

export const SCALES = /* glsl */ `/** 重なり合ううろこ。x は高さ、y は縁の近さ、z は一枚ごとの乱数、w は一枚の中での前後 */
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
}`;
