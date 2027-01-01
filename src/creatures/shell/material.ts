import * as THREE from 'three';
import { NOISE } from '../fish/glsl';
import { LIT, patch, PLACE, REFLECT_ONLY, shadeFor, thinFilm, type WaterLight } from '../fish/light';
import { LEVELS } from '../../world/look/level';
import type { ShellPlan } from './plan';

const ATTRIBUTES = /* glsl */ `
attribute vec4 aMove;  // 位相, 強さ, 曲がり, 泳いでいる割合（足で歩く種だけ）
attribute vec4 aGape;  // 口元の脚の動き, はさみで支える割合, 引く力, 空き
attribute vec4 aLook;  // 装いの割合, 個体ごとの明るさ, 歩幅の割合, 歩みの位相（後ろの2つは足で歩く種だけ）
attribute vec4 aRig;
attribute vec3 aBase;
attribute vec3 aTint;
varying vec3 vTint;
varying vec3 vWorld;
varying float vGrown;
varying vec2 vLook;
varying vec3 vRest;
varying vec4 vRig;
varying vec2 vPlate;
/** 支点 base を通る軸 axis の周りに、angle だけ回す。axis は長さ 1 */
void hinge(inout vec3 p, inout vec3 n, vec3 base, vec3 axis, float angle) {
  float c = cos(angle), s = sin(angle);
  vec3 d = p - base;
  p = base + d * c + cross(axis, d) * s + axis * dot(axis, d) * (1.0 - c);
  n = n * c + cross(axis, n) * s + axis * dot(axis, n) * (1.0 - c);
}
`;

const MOVE = /* glsl */ `
vec3 p = position, n = normal;
vRest = position;
vRig = aRig;
vPlate = uv;
vTint = aTint;
vLook = aLook.xy;
#ifdef USE_INSTANCING
  vGrown = length(instanceMatrix[0].xyz);
#else
  vGrown = 1.0;
#endif
pose(p, n, aRig, aBase, aMove.xyz, aLook.xy, aGape);
vec3 objectNormal = n;
`;

/** 殻の材質。魚の肌と同じ光（水面の網目、映り込み、夜の暗さ）を受ける。色と動きは種ごとの GLSL で決める */
export function createShellMaterial({ key, motion, surface, glow, wet = [0.27, 0.2] }: Omit<ShellPlan, 'build' | 'look' | 'supple'>, surroundings: THREE.Texture, light: WaterLight): THREE.MeshPhysicalMaterial {
  const head = `${ATTRIBUTES}\n${motion}`;
  const material = new THREE.MeshPhysicalMaterial({ envMap: surroundings, roughness: 1, metalness: 0, clearcoat: wet[0], clearcoatRoughness: wet[1], side: THREE.DoubleSide });
  thinFilm(material, false);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: light.time, uGlow: light.glow, uWeb: light.web, uLevels: LEVELS });
    shader.vertexShader = `${head}\n${patch(shader.vertexShader, [
      ['#include <beginnormal_vertex>', MOVE],
      ['#include <begin_vertex>', PLACE],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', /* glsl */ `#include <common>
        ${LIT}
        varying vec2 vLook;
        varying vec3 vRest;
        varying vec4 vRig;
        varying vec2 vPlate;
        ${NOISE}
        ${surface}
        ${glow ?? ''}`],
      ['#include <map_fragment>', /* glsl */ `
        vec4 shellCoat = coat(vRest, vTint, vRig, vPlate, vLook.x);
        vec2 shellFinish = finish(vRest, vRig, vPlate);
        diffuseColor.rgb *= shellCoat.rgb * vLook.y;
        diffuseColor.a *= shellCoat.a;
        if (diffuseColor.a < 0.02) discard;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = shellFinish.x;'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        {
          // 表面の高さの差から、面の向きを傾ける
          float high = relief(vRest, vRig, vPlate) * vGrown;
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec3 r0 = cross(q1, normal), r1 = cross(normal, q0);
          float det = dot(q0, r0);
          vec3 slope = sign(det) * (dFdx(high) * r0 + dFdy(high) * r1);
          normal = normalize(abs(det) * normal - slope);
        }`],
      ['#include <emissivemap_fragment>', /* glsl */ `
        totalEmissiveRadiance += diffuseColor.rgb * caustics(normal) * 0.9;
        // 下を向いた面には、水と水底から返る光が当たる
        float beneath = smoothstep(0.2, -0.95, inverseTransformDirection(normal, viewMatrix).y);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.215, 0.215) * beneath * uGlow;
        ${glow ? 'totalEmissiveRadiance += glow(vRest, vRig, vPlate, uTime);' : ''}`],
      ['#include <lights_fragment_maps>', REFLECT_ONLY],
      ['#include <lights_fragment_end>', /* glsl */ `
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // 裏から当たった光が、薄い殻を透けて出てくる
          float through = saturate(-dot(normal, directionalLights[0].direction)) * shellFinish.y;
          reflectedLight.directDiffuse += directionalLights[0].color * through * BRDF_Lambert(material.diffuseColor);
        #endif`],
    ]);
  };
  material.customProgramCacheKey = () => `${key}-shell`;
  material.userData.shade = shadeFor(`${key}-shell`, head, MOVE);
  return material;
}
