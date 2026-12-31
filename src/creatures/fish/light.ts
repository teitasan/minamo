import { NECK, REACH } from '../arch';
import * as THREE from 'three';
import { CAUSTIC_WEB } from '../../world/caustics';
import { WATER_AT } from '../../world/look/level';
import type { Gait } from './gait';
import { num } from './glsl';

/** どの魚も同じ水の中にいるように見せるための、動きと光の部品 */

/** 水中の光。水底の網目模様と同じ時計を使い、光がそろって揺れるようにする */
export interface WaterLight {
  readonly time: { value: number };
  /** 時刻による明るさ */
  readonly glow: { value: number };
  /** 水面で集まった光の網目の絵 */
  readonly web: { value: THREE.Texture };
}

/** 背骨に沿って曲げる。aMove は（位相, 強さ, 曲がり, 自由）。depth は尾を振る深さを表す式（swing.ts）、more は泳ぎの波の振れ幅に足す式で、t は鼻先からの位置 */
export const spine = ({ waves, slow, fast, still }: Gait, depth: string, more = '') => /* glsl */ `/** 背骨の横ずれ。lag は遅れて付いてくる分 */
float spineAt(float z, float lag) {
  float t = clamp(0.5 - z, 0.0, 1.05);
  float swell = mix(${num(still)}, 1.0, smoothstep(0.0, 0.08, aMove.y));
  float along = t * ${num(waves * 2 * Math.PI)};
  // 力を込めるときは頭も大きく振れ、惰性の間は体じゅうの振れが小さくなる
  float deep = max(${depth}, 0.0), ease = 1.0 + min(${depth}, 0.0);
  float wave = sin(aMove.x - along - lag) * ((0.012 * (1.0 + 0.4 * deep) + t * t * mix(${num(slow)}, ${num(fast)}, deep)) * ease * swell${more});
  // 曲がるときは、頭と尾の両方が内側へ入る
  float d = z - 0.08;
  return wave + aMove.z * d * d * (z > 0.08 ? 0.75 : 0.62);
}
/** 節 z にある点と向きを、背骨に沿って置き直す */
void follow(inout vec3 p, inout vec3 n, float z, float lag) {
  const float e = 0.01;
  float lean = (spineAt(z + e, lag) - spineAt(z - e, lag)) / (2.0 * e);
  vec3 ahead = normalize(vec3(lean, 0.0, 1.0));
  vec3 aside = vec3(ahead.z, 0.0, -ahead.x);
  p = vec3(spineAt(z, lag), p.y, z) + aside * p.x + ahead * (p.z - z);
  n = aside * n.x + ahead * n.z + vec3(0.0, n.y, 0.0);
}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;

/** 首より後ろを、頭の通った道に沿って曲げる背骨（arch.ts）。泳ぎの波は spine のまま、曲がった背骨の上に載せる。follow の代わりに使う */
export const ARCH = /* glsl */ `
attribute vec4 aArch;  // 頭に対する向き。左右の a, b と、上下の a, b
vec3 aheadAt(float d) {
  float yaw = d * (aArch.x + aArch.y * d), pitch = d * (aArch.z + aArch.w * d);
  return vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
}
void followArch(inout vec3 p, inout vec3 n, float z, float lag) {
  const float e = 0.01;
  float d = max(0.0, (0.5 - z - ${NECK}) / ${REACH});
  vec3 center = vec3(0.0, 0.0, z + d * ${REACH}) - (aheadAt(d * 0.1127) * 0.2778 + aheadAt(d * 0.5) * 0.4444 + aheadAt(d * 0.8873) * 0.2778) * d * ${REACH};
  vec3 ahead = aheadAt(d), aside = normalize(vec3(ahead.z, 0.0, -ahead.x)), above = cross(ahead, aside);
  center += aside * spineAt(z, lag);
  float lean = (spineAt(z + e, lag) - spineAt(z - e, lag)) / (2.0 * e);
  vec3 along = normalize(ahead + aside * lean), across = normalize(aside - ahead * lean);
  p = center + across * p.x + above * p.y + along * (p.z - z);
  n = across * n.x + above * n.y + along * n.z;
}
`;

export const PLACE = /* glsl */ `
vec3 transformed = p;
#ifdef USE_INSTANCING
  vWorld = (modelMatrix * instanceMatrix * vec4(p, 1.0)).xyz;
#else
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
#endif
`;

/** 影の絵に使う材質。体を動かす頂点の式（head と move）は、見た目の材質と同じものを渡す */
export function shadeFor(key: string, head: string, move: string): THREE.MeshDepthMaterial {
  const shade = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  shade.onBeforeCompile = (shader) => {
    shader.vertexShader = `${head}\n${patch(shader.vertexShader, [['#include <begin_vertex>', `${move}\n${PLACE}`]])}`;
  };
  shade.customProgramCacheKey = () => `${key}-shade`;
  return shade;
}

/** 体の動きに合わせて動く影を、水底に落とすようにする */
export function castShade(mesh: THREE.Mesh, material: THREE.Material): void {
  const { shade } = material.userData as { shade?: THREE.MeshDepthMaterial };
  if (!shade) return;
  mesh.customDepthMaterial = shade;
  mesh.castShadow = true;
}

export const LIT = /* glsl */ `
uniform float uTime;
uniform float uGlow;
varying vec3 vTint;
varying vec3 vWorld;
varying float vGrown;
${CAUSTIC_WEB}
${WATER_AT}
/** 上を向いた面に落ちる、水面からの光の網目 */
vec3 caustics(vec3 facing) {
  float up = smoothstep(0.05, 0.85, inverseTransformDirection(facing, viewMatrix).y);
  float under = smoothstep(0.0, 1.5, waterAt(vWorld.xz) - vWorld.y);
  return vec3(0.75, 0.95, 0.8) * causticsAt(vWorld.xz, uTime) * up * under * uGlow;
}
`;

/** 肌の絵の傾きを、面の向きに足す。share は効かせる割合 */
export const skinNormal = (share: string) => /* glsl */ `
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vSkin), st1 = dFdy(vSkin);
          vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0);
          vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          vec2 slope = (grain.xy * 2.0 - 1.0) * ${share};
          float size = min(dot(T, T), dot(B, B));
          if (size > 0.0) normal = normalize(normalize(T) * slope.x + normalize(B) * slope.y + normal * sqrt(max(0.05, 1.0 - dot(slope, slope))));
        }`;

/** 映り込みは使うが、周りの明るさは場面の光に任せる */
export const REFLECT_ONLY = THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', '');

/** シェーダーの決まった行を差し替える */
export function patch(source: string, changes: readonly (readonly [string, string])[]): string {
  return changes.reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error(`シェーダーに ${from} がない`);
    return text.replace(from, () => to);
  }, source);
}

export const FIN_LOOK = /* glsl */ `
varying vec4 vFin;  // 条の番号と、先へ向かう位置, 種類, 前後の位置
float finHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float finNoise(vec2 p) {
  vec2 i = floor(p), q = fract(p);
  q = q * q * (3.0 - 2.0 * q);
  return mix(mix(finHash(i), finHash(i + vec2(1, 0)), q.x), mix(finHash(i + vec2(0, 1)), finHash(i + vec2(1, 1)), q.x), q.y);
}
/** 条の濃さ（0〜1）。軟条は先へ向かって2回枝分かれする。遠くで細かくなりすぎたら平均の濃さにする */
float rayAt(vec2 at, float branching) {
  float gap = abs(fract(at.x + 0.5) - 0.5);
  gap = abs(gap - smoothstep(0.3, 1.0, at.y) * 0.21 * branching);
  gap = abs(gap - smoothstep(0.62, 1.0, at.y) * 0.1 * branching);
  float half_ = mix(0.17, mix(0.1, 0.055, branching), at.y);
  float blur = max(fwidth(at.x), 0.012);
  float line = 1.0 - smoothstep(half_ - blur, half_ + blur, gap);
  return mix(line, 0.42, smoothstep(0.35, 0.8, blur));
}
`;

/** 条のところだけ盛り上がらせる。ray は条の濃さ */
export const RAY_BULGE = /* glsl */ `
        {
          // 条のところだけ盛り上がる
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec3 T = cross(q1, normal) * dFdx(vFin.x) + cross(normal, q0) * dFdy(vFin.x);
          float across = fract(vFin.x + 0.5) - 0.5;
          float bulge = clamp(across * 5.0, -1.0, 1.0) * ray * (1.0 - smoothstep(0.2, 0.6, fwidth(vFin.x)));
          if (dot(T, T) > 0.0) normal = normalize(normal + normalize(T) * bulge * 0.55);
        }`;

/** 裏から当たった光を、ひれの膜に透かす。root は付け根の濃さ */
export const SHINE_THROUGH = /* glsl */ `
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // 裏から当たった光が、膜を透けて出てくる
          float through = saturate(-dot(normal, directionalLights[0].direction)) * (1.0 - root) * mix(0.55, 0.2, ray);
          reflectedLight.directDiffuse += directionalLights[0].color * through * BRDF_Lambert(material.diffuseColor * vec3(1.25, 1.15, 0.7));
        #endif`;

/** 映り込みの強さ。夜は、映り込む水面も暗い */
export const reflectionAt = ({ glow }: WaterLight): number => 0.1 + 0.75 * glow.value;

/**
 * ひれの膜は、ふだんは画素の標本を間引いて透かす。重なる順を気にせずに済む。
 * 標本の間引きに使った透明度が画面に残ると背景が透けるので、書き込まない。blended なら、ふつうの半透明にする
 */
export function thinFilm(material: THREE.Material, blended: boolean): void {
  material.alphaToCoverage = !blended;
  material.blending = blended ? THREE.NormalBlending : THREE.CustomBlending;
  material.blendSrc = THREE.OneFactor;
  material.blendDst = THREE.ZeroFactor;
  material.blendSrcAlpha = THREE.ZeroFactor;
  material.blendDstAlpha = THREE.OneFactor;
}
