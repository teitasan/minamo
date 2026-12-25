import * as THREE from 'three';
import { CONFIG } from '../../config';
import { CAUSTIC_WEB } from '../../world/caustics';
import { FIN, JAW, LIP, PART } from './form';
import type { Skin } from './skin';

/** 水中の光。水底の網目模様と同じ時計を使い、光がそろって揺れるようにする */
export interface WaterLight {
  readonly time: { value: number };
  /** 時刻による明るさ */
  readonly glow: { value: number };
}

const f = (n: number) => n.toFixed(5);

/** 体もひれも同じ背骨に沿って曲げる。体長 1、正面 +Z の座標で動かす */
const MOVES = /* glsl */ `
attribute vec4 aMove;  // 位相, 強さ, 曲がり, 口の開き
attribute vec3 aGear;  // ひれの張り, 胸びれの位相, えらの開き
attribute vec4 aRig;
attribute vec3 aBase;
attribute vec3 aTint;
varying vec3 vTint;
varying vec3 vWorld;
varying float vGrown;

/** 背骨の横ずれ。lag は遅れて付いてくる分 */
float spineAt(float z, float lag) {
  float t = clamp(0.5 - z, 0.0, 1.05);
  float wave = sin(aMove.x - t * 4.2 - lag) * (0.012 + t * t * mix(0.05, 0.19, aMove.y));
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
/** 若い魚は細く、育つほど体高が出る */
vec3 build(vec3 p, float grown) { return p * vec3(mix(0.92, 1.06, grown), mix(0.9, 1.05, grown), 1.0); }
float grownAt() {
  #ifdef USE_INSTANCING
    return smoothstep(0.9, 4.2, length(instanceMatrix[0].xyz));
  #else
    return 0.5;
  #endif
}
`;

const BODY_MOVE = /* glsl */ `
vec3 p = position, n = normal;
vGrown = grownAt();
vPart = aRig.z;
vSkin = uv;
float open = aMove.w;
// 口の中は、開くまで光が届かない
vTint = aRig.z > 1.5 ? aTint * mix(0.05, 1.0, smoothstep(0.1, 0.9, open)) : aTint;
if (aRig.x > 0.0) {
  // 下あごは、口角を支点に開く
  mat2 hinge = turn(-open * 0.66 * aRig.x);
  vec2 pivot = vec2(${f(0.5 - JAW.s)}, ${f(JAW.y)});
  p.zy = pivot + hinge * (p.zy - pivot);
  n.zy = hinge * n.zy;
} else {
  p.zy += vec2(0.016, 0.012) * open * -aRig.x;
}
if (aRig.w > 0.0) {
  // 骨板の後ろの端が下がって、口の横をふさぐ
  mat2 swing = turn(open * 0.42 * aRig.w);
  vec2 pivot = vec2(${f(0.5 - 0.03)}, ${f(LIP.start - LIP.fall * 0.03)}) + vec2(0.016, 0.012) * open;
  p.zy = pivot + swing * (p.zy - pivot);
  n.zy = swing * n.zy;
  p.x += sign(p.x) * 0.004 * open * aRig.w;
}
float flare = aGear.z + open * 0.55;
p.x += sign(p.x) * aRig.y * flare * 0.014;
if (aRig.z > 0.5 && aRig.z < 1.5) p = aBase + (p - aBase) * mix(1.24, 0.94, vGrown);
p = build(p, vGrown);
follow(p, n, p.z, 0.0);
vec3 objectNormal = n;
`;

const FIN_MOVE = /* glsl */ `
vec3 p = position, n = normal;
vGrown = grownAt();
vFin = vec4(uv, aRig.x, aRig.y);
vTint = aTint;
float kind = aRig.x, u = aRig.y, v = aRig.z, side = aRig.w;
float effort = aMove.y, spread = aGear.x;
vec3 arm = p - aBase;
float lag = 0.0, node = p.z;
if (kind < ${FIN.soft}.5) {
  // 背びれと尻びれは、付け根から後ろへ倒して畳む
  float fold = (1.0 - spread) * (kind < 0.5 ? 1.02 : 0.42);
  mat2 lay = turn(arm.y > 0.0 ? fold : -fold);
  arm.zy = lay * arm.zy;
  n.zy = lay * n.zy;
  float soft = kind < 0.5 ? 0.25 : 1.0;
  arm.x += sin(aMove.x * 0.8 - u * 3.4 - v * 1.3) * v * v * 0.011 * soft * (0.5 + effort);
  lag = v * v * 0.34 * soft;
} else if (kind < ${FIN.tail}.5) {
  // 尾びれは先ほど遅れて付いてくる。上下の端は中ほどより硬い
  float edge = abs(u - 0.5) * 2.0;
  arm.y *= mix(0.86, 1.0, spread);
  lag = v * v * mix(0.75, 0.32, edge * edge) * (0.35 + 0.65 * effort);
} else {
  // 胸びれと腹びれ。止まっているときは漕ぎ、速く泳ぐときは体に添わせる
  bool front = kind < ${FIN.pectoral}.5;
  float rest = 1.0 - smoothstep(0.15, 0.85, effort);
  float beat = aGear.y + (side > 0.0 ? 0.0 : 0.5) - v * 1.15 - u * 0.5;
  float sweep = front ? mix(-0.5, 0.05, rest) + sin(beat) * 0.34 * rest + (spread - 0.5) * 0.7 : mix(-0.22, 0.0, rest) + (spread - 0.5) * 0.4;
  float flap = front ? cos(beat) * 0.3 * rest : sin(beat * 0.6) * 0.1 * rest;
  mat2 yaw = turn(-sweep * side), roll = turn(flap * side);
  arm.xz = yaw * arm.xz;
  n.xz = yaw * n.xz;
  arm.xy = roll * arm.xy;
  n.xy = roll * n.xy;
  node = aBase.z;
}
p = build(aBase + arm, vGrown);
if (kind < ${FIN.tail}.5) node = p.z;
follow(p, n, node, lag);
vec3 objectNormal = n;
`;

const PLACE = /* glsl */ `
vec3 transformed = p;
#ifdef USE_INSTANCING
  vWorld = (modelMatrix * instanceMatrix * vec4(p, 1.0)).xyz;
#else
  vWorld = (modelMatrix * vec4(p, 1.0)).xyz;
#endif
`;

const LIT = /* glsl */ `
uniform float uTime;
uniform float uGlow;
varying vec3 vTint;
varying vec3 vWorld;
varying float vGrown;
${CAUSTIC_WEB}
/** 上を向いた面に落ちる、水面からの光の網目 */
vec3 caustics(vec3 facing) {
  float up = smoothstep(0.05, 0.85, inverseTransformDirection(facing, viewMatrix).y);
  float under = smoothstep(${f(CONFIG.world.waterLevel)}, ${f(CONFIG.world.waterLevel - 1.5)}, vWorld.y);
  return vec3(0.75, 0.95, 0.8) * causticsAt(vWorld.xz, uTime) * up * under * uGlow;
}
`;

const BODY_LOOK = /* glsl */ `
uniform sampler2D uSkin;
uniform sampler2D uRelief;
varying vec2 vSkin;
varying float vPart;

/** 目の中の向き（x が正面、y が前、z が上）から、虹彩と瞳の色を決める */
vec3 eyeColor(vec3 d) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.86 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 38.0 + sin(angle * 9.0) * 2.0);
  vec3 iris = mix(vec3(0.33, 0.15, 0.03), vec3(0.62, 0.36, 0.07), fibre * smoothstep(0.42, 0.8, r));
  iris = mix(iris, vec3(0.05, 0.045, 0.02), smoothstep(0.1, 0.9, sin(angle)) * 0.65);
  vec3 color = mix(vec3(0.95, 0.66, 0.2), iris, smoothstep(0.56, 0.66, r));
  color = mix(vec3(0.002), color, smoothstep(0.52, 0.56, r));
  return mix(color, vec3(0.012, 0.014, 0.008), smoothstep(0.92, 1.12, r));
}
`;

/** 映り込みは使うが、周りの明るさは場面の光に任せる */
const REFLECT_ONLY = THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', '');

function patch(source: string, changes: readonly (readonly [string, string])[]): string {
  return changes.reduce((text, [from, to]) => {
    if (!text.includes(from)) throw new Error(`シェーダーに ${from} がない`);
    return text.replace(from, () => to);
  }, source);
}

export function createBodyMaterial(skin: Skin, surroundings: THREE.Texture, light: WaterLight): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    envMap: surroundings, roughness: 1, metalness: 1, clearcoat: 0.27, clearcoatRoughness: 0.2,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uSkin: { value: skin.color }, uRelief: { value: skin.relief }, uTime: light.time, uGlow: light.glow,
    });
    shader.vertexShader = `${MOVES}\nvarying vec2 vSkin;\nvarying float vPart;\n${patch(shader.vertexShader, [
      ['#include <beginnormal_vertex>', BODY_MOVE],
      ['#include <begin_vertex>', PLACE],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\n${LIT}\n${BODY_LOOK}`],
      ['#include <map_fragment>', /* glsl */ `
        vec4 hide = texture2D(uSkin, vSkin);
        vec4 grain = texture2D(uRelief, vSkin);
        float isSkin = 1.0 - step(0.5, vPart);
        float isEye = step(0.5, vPart) * (1.0 - step(${PART.eye}.5, vPart));
        // 若い魚ほど帯がはっきりし、育つと色が深くなる
        vec3 coat = mix(hide.rgb, hide.rgb * vec3(0.13, 0.17, 0.14), hide.a * mix(0.97, 0.82, vGrown));
        coat *= mix(vec3(1.08, 1.06, 1.0), vec3(0.88, 0.92, 0.84), vGrown);
        // あごの縁に並ぶ、やすりのような歯
        float teeth = smoothstep(0.8, 0.9, vSkin.y) * (1.0 - smoothstep(0.96, 1.0, vSkin.y)) * (0.5 + 0.5 * sin(vSkin.x * 1500.0)) * (0.5 + 0.5 * sin(vSkin.y * 160.0));
        vec3 inside = vTint * (1.0 + teeth * 0.9);
        diffuseColor.rgb *= isSkin > 0.5 ? coat : isEye > 0.5 ? eyeColor(vTint) : inside;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = isSkin > 0.5 ? grain.b : isEye > 0.5 ? 0.12 : 0.4;'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = isSkin * grain.a * 0.34;'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vSkin), st1 = dFdy(vSkin);
          vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0);
          vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          vec2 slope = (grain.xy * 2.0 - 1.0) * isSkin;
          float size = min(dot(T, T), dot(B, B));
          if (size > 0.0) normal = normalize(normalize(T) * slope.x + normalize(B) * slope.y + normal * sqrt(max(0.05, 1.0 - dot(slope, slope))));
        }`],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * caustics(nonPerturbedNormal) * (1.0 - isEye) * 1.1;'],
      ['#include <lights_physical_fragment>', /* glsl */ `
        #include <lights_physical_fragment>
        // 見る角度で、うろこの照りが金から緑へ移る
        float glance = saturate(dot(normal, normalize(vViewPosition)));
        vec3 film = 0.62 + 0.38 * cos(6.2832 * (glance * 0.9 + vec3(0.02, 0.2, 0.62)));
        material.specularColorBlended *= mix(vec3(1.0), film * 1.5, isSkin * grain.a * 0.75);
        // 口の中には、水面の光が映り込まない
        float wet = isSkin + isEye;
        material.specularColorBlended *= wet;
        material.specularF90 *= isSkin + isEye * 0.3;
        material.clearcoat = isEye > 0.5 ? 0.35 : material.clearcoat * wet;
        material.clearcoatRoughness = isEye > 0.5 ? 0.05 : material.clearcoatRoughness;`],
      ['#include <lights_fragment_maps>', REFLECT_ONLY],
    ]);
  };
  material.customProgramCacheKey = () => 'blackbass-body';
  return material;
}

const FIN_LOOK = /* glsl */ `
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

export function createFinMaterial(surroundings: THREE.Texture, light: WaterLight): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ envMap: surroundings, roughness: 0.42, alphaToCoverage: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: light.time, uGlow: light.glow });
    shader.vertexShader = `${MOVES}\nvarying vec4 vFin;\n${patch(shader.vertexShader, [
      ['#include <beginnormal_vertex>', FIN_MOVE],
      ['#include <begin_vertex>', PLACE],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\n${LIT}\n${FIN_LOOK}`],
      ['#include <map_fragment>', /* glsl */ `
        float isSpiny = 1.0 - step(0.5, vFin.z);
        float ray = rayAt(vFin.xy, 1.0 - isSpiny);
        float root = 1.0 - smoothstep(0.04, 0.24, vFin.y);
        // 軟条の節
        float joints = 0.9 + 0.1 * sin(vFin.y * 95.0) * (1.0 - isSpiny) * (1.0 - smoothstep(0.004, 0.02, fwidth(vFin.y)));
        // 背びれと尾びれには、条をまたぐ黒い斑が並ぶ
        float isPaired = step(${FIN.pectoral}.0 - 0.5, vFin.z);
        float spots = smoothstep(0.52, 0.72, finNoise(vec2(vFin.x * 0.55 + vFin.z * 7.0, vFin.y * 6.0 - vFin.x * 0.12)));
        vec3 web = vTint * mix(1.18, 0.86, vFin.y);
        vec3 bone = vTint * mix(0.62, 1.05, vFin.y) * joints;
        diffuseColor.rgb *= mix(web, bone, ray);
        diffuseColor.rgb *= 1.0 - spots * 0.55 * (1.0 - isPaired);
        diffuseColor.rgb = mix(diffuseColor.rgb, vTint * 0.72, root * (1.0 - isPaired * 0.6));
        // 縁はわずかにほつれ、明るく透ける
        float frayed = 1.0 - smoothstep(0.93, 0.995, vFin.y + (finNoise(vec2(vFin.x * 3.0, vFin.z * 5.0)) - 0.5) * 0.04);
        float film = mix(isPaired > 0.5 ? 0.36 : 0.7, 1.0, max(ray * mix(1.0, 0.62, isPaired), root));
        diffuseColor.a *= film * mix(1.0, frayed, 1.0 - isSpiny);
        if (diffuseColor.a < 0.02) discard;`],
      ['#include <normal_fragment_maps>', /* glsl */ `
        {
          // 条のところだけ盛り上がる
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec3 T = cross(q1, normal) * dFdx(vFin.x) + cross(normal, q0) * dFdy(vFin.x);
          float across = fract(vFin.x + 0.5) - 0.5;
          float bulge = clamp(across * 5.0, -1.0, 1.0) * ray * (1.0 - smoothstep(0.2, 0.6, fwidth(vFin.x)));
          if (dot(T, T) > 0.0) normal = normalize(normal + normalize(T) * bulge * 0.55);
        }`],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * caustics(normal) * 0.7;'],
      ['#include <lights_fragment_maps>', REFLECT_ONLY],
      ['#include <lights_fragment_end>', /* glsl */ `
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // 裏から当たった光が、膜を透けて出てくる
          float through = saturate(-dot(normal, directionalLights[0].direction)) * (1.0 - root) * mix(0.55, 0.2, ray);
          reflectedLight.directDiffuse += directionalLights[0].color * through * BRDF_Lambert(material.diffuseColor * vec3(1.25, 1.15, 0.7));
        #endif`],
    ]);
  };
  material.customProgramCacheKey = () => 'blackbass-fin';
  return material;
}
