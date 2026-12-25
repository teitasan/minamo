import { num, rgb } from '../fish/glsl';
import { PART } from './form';

/** イモリとサンショウウオの肌を描くための、共通の GLSL。模様は、立体の中のむらを体の表面で切り出すので、どこにも継ぎ目がない */
export const TOOLS = /* glsl */ `
bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
const float SKIN = ${num(PART.skin)}, EYE = ${num(PART.eye)}, MOUTH = ${num(PART.mouth)}, TOOTH = ${num(PART.tooth)};
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.1377)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 o = vec2(0, 1);
  return mix(
    mix(mix(hash3(i), hash3(i + o.yxx), f.x), mix(hash3(i + o.xyx), hash3(i + o.yyx), f.x), f.y),
    mix(mix(hash3(i + o.xxy), hash3(i + o.yxy), f.x), mix(hash3(i + o.xyy), hash3(i + o.yyy), f.x), f.y), f.z);
}
float lumps(vec3 p) { return noise3(p) * 0.55 + noise3(p * 2.1 + 3.0) * 0.3 + noise3(p * 4.3 + 7.0) * 0.15; }
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
/** 立体の中に散らばる粒。x は粒の高さ（真ん中が 1）、y は粒ごとの乱数。share は粒のある割合 */
vec2 grains(vec3 p, float size, float share) {
  // 升目が縦横にそろって見えないよう、斜めに倒してゆがめる
  p = mat3(0.80, 0.36, -0.48, -0.60, 0.48, -0.64, 0.0, 0.80, 0.60) * p;
  p += (vec3(noise3(p * 0.43), noise3(p * 0.43 + 17.0), noise3(p * 0.43 + 31.0)) - 0.5) * 1.0;
  vec3 cell = floor(p);
  float seed = hash3(cell);
  vec3 centre = cell + 0.5 + (vec3(hash3(cell + 5.1), hash3(cell + 9.7), hash3(cell + 2.3)) - 0.5) * (1.0 - size * 1.6);
  float gap = length(p - centre) / (size * mix(0.6, 1.0, hash3(cell + 7.9)));
  float dome = max(0.0, 1.0 - gap * gap);
  return vec2(seed < share ? dome * dome * (3.0 - 2.0 * dome) : 0.0, hash3(cell + 4.4));
}
/** 鼻先からの距離 */
float along(vec3 at) { return 0.5 - at.z; }
/** 口の中。のどの奥へ向かって暗く沈む。tint は（舌, 唇から真ん中への位置, 奥行き） */
vec3 mouthColor(vec3 at, vec3 tint, vec3 flesh, vec3 tongue) {
  vec3 color = mix(flesh, tongue, tint.x) * (0.84 + 0.3 * lumps(at * 120.0));
  // 天井に、浅い横じわ
  color *= 1.0 - 0.12 * (1.0 - tint.x) * ridge(fract(along(at) * 90.0) - 0.5, 0.18);
  return mix(color, ${rgb(0x1a0808)}, smoothstep(0.0, 0.75, tint.z));
}
`;
