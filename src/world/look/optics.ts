import * as THREE from 'three';
import { CONFIG } from '../../config';
import { num } from '../../creatures/fish/glsl';

const { waterLevel } = CONFIG.world;

/**
 * 水を通した見え方。すべての材質に効くよう、three.js の霧の部品を差し替える。
 * 赤い光から先に水に吸われ、遠いほど、上は水面の光を受けた明るい水、下は暗い水の色に溶ける。
 * 濃さ 0 の霧では何も変わらないので、図鑑の絵には影響しない。空気中（濃さが LAND_FOG 以下）では、ふつうの霞にする。
 * 材質を作る前に、一度だけ読み込む
 */
const LAND_FOG = 0.012;

const { ShaderChunk } = THREE;
ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogView;
#endif
`;
ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogView = mvPosition.xyz;
#endif
`;
/** 水の色。ray は見ている向き、deep はカメラの深さ（0〜1） */
export const WATER_TINT = /* glsl */ `
vec3 waterTint(vec3 fog, vec3 ray, float eyeY) {
  float deep = clamp((${num(waterLevel)} - eyeY) / ${num(waterLevel)}, 0.0, 1.0);
  float up = ray.y * 0.5 + 0.5;
  // 上は水面から入る光で明るい緑に、下は暗く青く沈む
  vec3 tint = fog * mix(vec3(0.5, 0.6, 0.7), vec3(1.0), smoothstep(0.05, 0.5, up));
  tint = mix(tint, fog * vec3(1.7, 1.5, 1.28) + vec3(0.05, 0.09, 0.05) * fog.g * 2.0, smoothstep(0.48, 0.98, up));
  return tint * mix(1.12, 0.78, deep);
}
`;
ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vFogView;
  ${WATER_TINT}
  vec3 seenThrough(vec3 color, vec3 toward) {
    float far = length(toward);
    if (fogDensity < ${num(LAND_FOG)}) return mix(color, fogColor, 1.0 - exp(-fogDensity * fogDensity * far * far));
    vec3 ray = inverseTransformDirection(toward, viewMatrix);
    // 深い所ほど、届く光が弱く、赤みも失われている
    float depth = clamp((${num(waterLevel)} - cameraPosition.y - ray.y * far) / ${num(waterLevel)}, 0.0, 1.0);
    color *= mix(vec3(1.1, 1.06, 0.98), vec3(0.62, 0.82, 0.82), depth);
    // 赤、緑、青の順に吸われる。近くは澄み、離れるほど急に溶ける
    vec3 lost = pow(vec3(1.5, 0.92, 1.0) * fogDensity * far, vec3(1.35));
    return mix(waterTint(fogColor, ray, cameraPosition.y), color, exp(-lost));
  }
#endif
`;
/** 影の絵はカメラのまわりの分しかない。端で影が途切れて見えないよう、縁へ向けて薄める */
const SHADE_END = 'return mix( 1.0, shadow, shadowIntensity );';
if (!ShaderChunk.shadowmap_pars_fragment.includes(SHADE_END)) throw new Error('影の部品の書き方が変わった');
ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replace(SHADE_END, `
      vec2 rim = abs( shadowCoord.xy - 0.5 ) * 2.0;
      return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.72, 0.98, max( rim.x, rim.y ) ) ) );`);
ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  gl_FragColor.rgb = seenThrough(gl_FragColor.rgb, vFogView);
#endif
`;
