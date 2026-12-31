import * as THREE from 'three';
import type { Supple } from '../arch';
import type { Shape } from './form';
import type { Gait } from './gait';
import { num } from './glsl';
import { gapeMove, headMove } from './jaw';
import { ARCH, FIN_LOOK, LIT, patch, PLACE, RAY_BULGE, REFLECT_ONLY, shadeFor, SHINE_THROUGH, skinNormal, spine, type WaterLight } from './light';
import { LEVELS } from '../../world/look/level';
import { PART } from './mold';

/** 肌の絵。体の片側を開いた形で、左右でも、すべての個体でも使い回す */
export interface FishSkin {
  /** ふだんの色と、装った色（婚姻色など）。個体ごとの割合で混ぜる */
  readonly plain: THREE.Texture;
  readonly dress: THREE.Texture;
  /** xy は面の傾き、b は粗さ、a は銀色に照り返す強さ */
  readonly relief: THREE.Texture;
}

/** 描くときに効く、種ごとの見た目。中身は GLSL */
export interface Finish {
  /** vec3 eyeColor(vec3 d, float dress)。d は目の中の向き（x が正面、y が前、z が上） */
  readonly eye: string;
  /** vec4 finColor(vec4 fin, float ray, float dress)。fin は（条の番号, 先へ向かう位置, 種類, 前後の位置）。a は膜の濃さ */
  readonly fins: string;
  /** vec3 film(float glance)。見る角度による、うろこの照りの色 */
  readonly film: string;
  /** 銀色の強さ。silver は映り込み、gleam は周りの水の明るさを返して光る分 */
  readonly silver: number;
  readonly gleam: number;
}

/** 育ち方による体つき。若いうちの、幅と体高と目の大きさの割合。grown は、育ちきるまでの体長 / 10cm */
export interface Build {
  readonly slim: number;
  readonly low: number;
  readonly eye: number;
  readonly grown: readonly [from: number, to: number];
  /** 装った個体の、体高の増え方と、尻びれの長さが装っていないときに縮む割合（前, 後ろ） */
  readonly deepen: number;
  readonly anal: readonly [front: number, rear: number];
  /** 背骨のしなやかさ（左右, 上下）。胴が長いほど大きく、体高があるほど小さい */
  readonly supple: Supple;
  /** 泳ぎの波の形 */
  readonly gait: Gait;
}

const moves = ({ slim, low, eye, grown: [from, to], deepen, anal, gait }: Build, shape: Shape) => /* glsl */ `
attribute vec4 aMove;  // 位相, 強さ, 曲がり, ひれを張って止まる強さ
attribute vec4 aGape;  // 口, のど, えら, 体の溜め
attribute vec4 aLook;  // 装いの割合, 個体ごとの明るさ, 尾を振る深さ, 胸びれや背びれの位相
attribute vec4 aRig;
attribute vec3 aBase;
attribute vec3 aTint;
varying vec3 vTint;
varying vec3 vWorld;
varying float vGrown;
varying vec2 vLook;
// 飛び出す前は、泳ぎの波を胴まで深くして S の字に溜める。飛び出すと、同じ波が尾へ抜けて体を押し出す
${spine(gait, 'aLook.z', ' + abs(aGape.w) * 0.085 * mix(0.25, 1.0, smoothstep(0.1, 0.4, t))')}
${ARCH}
#define follow followArch
const float EYE_YOUNG = ${num(eye)};
const vec2 ANAL_SHORT = vec2(${anal.map(num).join()});
vec3 build(vec3 p, float grown) { return p * vec3(mix(${num(slim)}, 1.0, grown), mix(${num(low)}, 1.0, grown) + ${num(deepen)} * aLook.x, 1.0); }
float grownAt() { return smoothstep(${num(from)}, ${num(to)}, length(instanceMatrix[0].xyz)); }
${headMove(shape)}
`;

const BODY_MOVE = /* glsl */ `
vec3 p = position, n = normal;
vGrown = grownAt();
vPart = aRig.z;
vSkin = uv;
vTint = aTint;
vLook = aLook.xy;
if (abs(aRig.z - ${PART.eye}.0) < 0.5) p = aBase + (p - aBase) * mix(EYE_YOUNG, 1.0, vGrown);
gape(p, n);
p = build(p, vGrown);
follow(p, n, p.z, 0.0);
vec3 objectNormal = n;
`;

const FIN_MOVE = /* glsl */ `
vec3 p = position, n = normal;
vGrown = grownAt();
vFin = vec4(uv, aRig.x, aRig.y);
vTint = aTint;
vLook = aLook.xy;
float kind = aRig.x, u = aRig.y, v = aRig.z, side = aRig.w;
float effort = aMove.y, brake = aMove.w;
vec3 arm = p - aBase;
bool isTail = abs(kind - 2.0) < 0.5, isPaired = abs(kind - 3.5) < 1.0, isAnal = abs(kind - 5.0) < 0.5;
float lag = 0.0, node = p.z;
if (isTail) {
  // 尾びれは先ほど遅れて付いてくる。上下の端は中ほどより硬い
  float edge = abs(u - 0.5) * 2.0;
  // 水を押すときは広げ、惰性の間はすぼめる
  arm.y *= mix(0.86, 1.0, smoothstep(-0.6, 0.6, aLook.z));
  lag = v * v * mix(0.75, 0.32, edge * edge) * (0.35 + 0.65 * effort);
} else if (isPaired) {
  // 胸びれと腹びれ。止まっているときは漕ぎ、速く泳ぐときは、体に埋まらない所まで添わせる
  bool front = kind < 3.5;
  // 止まるときは、泳ぎの途中でも張り出して水を受ける。惰性で進む間は、少し開いて向きを整える
  float rest = max(max(1.0 - smoothstep(0.25, 0.5, effort), brake), 0.35 * smoothstep(0.0, 0.7, -aLook.z));
  float beat = aLook.w + (side > 0.0 ? 0.0 : 0.5) - v * 1.1 - u * 0.5;
  float sweep = front ? mix(-0.1, 0.06, rest) + sin(beat) * 0.32 * rest + brake * 0.5 : mix(-0.2, 0.0, rest) + brake * 0.3;
  float flap = front ? cos(beat) * 0.28 * rest : sin(beat * 0.6) * 0.08 * rest;
  mat2 yaw = turn(sweep * side), roll = turn(flap * side);
  arm.xz = yaw * arm.xz;
  n.xz = yaw * n.xz;
  arm.xy = roll * arm.xy;
  n.xy = roll * n.xy;
  node = aBase.z;
} else {
  // 背びれと尻びれは、速く泳ぐときに後ろへ倒す
  if (isAnal) arm *= mix(mix(ANAL_SHORT.x, ANAL_SHORT.y, u), 1.0, aLook.x);
  float fold = effort * (1.0 - brake) * (isAnal ? 0.16 : 0.5);
  mat2 lay = turn(arm.y > 0.0 ? fold : -fold);
  arm.zy = lay * arm.zy;
  n.zy = lay * n.zy;
  arm.x += sin(aLook.w * 1.1 - u * 3.4 - v * 1.3) * v * v * 0.009 * (0.75 - 0.5 * effort);
  lag = v * v * 0.3;
}
p = aBase + arm;
flareWith(p, aBase);
raiseHead(p, n, 0.5 - aBase.z);
p = build(p, vGrown);
if (!isPaired) node = p.z;
follow(p, n, node, lag);
vec3 objectNormal = n;
`;

export function createSkinMaterial(key: string, skin: FishSkin, finish: Finish, build: Build, shape: Shape, surroundings: THREE.Texture, light: WaterLight): THREE.MeshPhysicalMaterial {
  const head = `${moves(build, shape)}\n${gapeMove(shape)}\nvarying vec2 vSkin;\nvarying float vPart;`;
  const material = new THREE.MeshPhysicalMaterial({
    envMap: surroundings, roughness: 1, metalness: 1, clearcoat: 0.27, clearcoatRoughness: 0.2,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uPlain: { value: skin.plain }, uDress: { value: skin.dress }, uRelief: { value: skin.relief }, uTime: light.time, uGlow: light.glow, uWeb: light.web, uLevels: LEVELS,
    });
    shader.vertexShader = `${head}\n${patch(shader.vertexShader, [
      ['#include <beginnormal_vertex>', BODY_MOVE],
      ['#include <begin_vertex>', PLACE],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', /* glsl */ `#include <common>
        ${LIT}
        uniform sampler2D uPlain;
        uniform sampler2D uDress;
        uniform sampler2D uRelief;
        varying vec2 vSkin;
        varying float vPart;
        varying vec2 vLook;
        varying vec2 vSlit;
        ${finish.eye}
        ${finish.film}`],
      ['#include <map_fragment>', /* glsl */ `
        vec4 grain = texture2D(uRelief, vSkin);
        float isSkin = 1.0 - step(0.5, vPart), isEye = (1.0 - isSkin) * (1.0 - step(${PART.eye}.5, vPart));
        vec3 coat = mix(texture2D(uPlain, vSkin).rgb, texture2D(uDress, vSkin).rgb, vLook.x) * vLook.y;
        // 開いたえらぶたの奥に、赤いえらが見える
        float slit = isSkin * smoothstep(-0.0095, -0.0055, vSlit.x) * (1.0 - smoothstep(-0.0012, 0.0004, vSlit.x)) * smoothstep(0.2, 0.7, vSlit.y);
        coat = mix(coat, vec3(0.2, 0.024, 0.02) * (0.85 + 0.15 * sin(vSkin.y * 420.0)), slit);
        diffuseColor.rgb *= isSkin > 0.5 ? coat : isEye > 0.5 ? eyeColor(vTint, vLook.x) : vTint;`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = isSkin > 0.5 ? mix(grain.b, 0.6, slit) : isEye > 0.5 ? 0.12 : 0.4;'],
      ['#include <metalnessmap_fragment>', `float metalnessFactor = isSkin * grain.a * ${num(finish.silver)} * (1.0 - 0.45 * vLook.x) * (1.0 - slit);`],
      ['#include <normal_fragment_maps>', skinNormal('isSkin * (1.0 - slit)')],
      ['#include <emissivemap_fragment>', /* glsl */ `
        totalEmissiveRadiance += diffuseColor.rgb * caustics(nonPerturbedNormal) * (1.0 - isEye) * 1.1;
        // 下を向いた白い腹には、水と水底から返る光が当たる
        float beneath = smoothstep(0.2, -0.95, inverseTransformDirection(normal, viewMatrix).y);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.215, 0.215) * beneath * isSkin * uGlow;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.8, 1.0, 1.0) * grain.a * isSkin * (1.0 - slit) * uGlow * ${num(finish.gleam)};`],
      ['#include <lights_physical_fragment>', /* glsl */ `
        #include <lights_physical_fragment>
        float glance = saturate(dot(normal, normalize(vViewPosition)));
        material.specularColorBlended *= mix(vec3(1.0), film(glance), isSkin * grain.a);
        // 口の中には、水面の光が映り込まない
        float wet = isSkin + isEye;
        material.specularColorBlended *= wet;
        material.specularF90 *= isSkin + isEye * 0.3;
        material.clearcoat = isEye > 0.5 ? 0.35 : material.clearcoat * wet;
        material.clearcoatRoughness = isEye > 0.5 ? 0.05 : material.clearcoatRoughness;`],
      ['#include <lights_fragment_maps>', REFLECT_ONLY],
    ]);
  };
  material.customProgramCacheKey = () => `${key}-skin`;
  material.userData.shade = shadeFor(`${key}-skin`, head, BODY_MOVE);
  return material;
}

export function createFinMaterial(key: string, skin: FishSkin, finish: Finish, build: Build, shape: Shape, surroundings: THREE.Texture, light: WaterLight): THREE.MeshStandardMaterial {
  const head = `${moves(build, shape)}\nvarying vec4 vFin;`;
  const material = new THREE.MeshStandardMaterial({ envMap: surroundings, roughness: 0.42, alphaToCoverage: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPlain: { value: skin.plain }, uDress: { value: skin.dress }, uTime: light.time, uGlow: light.glow, uWeb: light.web, uLevels: LEVELS });
    shader.vertexShader = `${head}\n${patch(shader.vertexShader, [
      ['#include <beginnormal_vertex>', FIN_MOVE],
      ['#include <begin_vertex>', PLACE],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', /* glsl */ `#include <common>
        ${LIT}
        uniform sampler2D uPlain;
        uniform sampler2D uDress;
        varying vec2 vLook;
        ${FIN_LOOK}
        ${finish.fins}`],
      ['#include <map_fragment>', /* glsl */ `
        // 棘は枝分かれしない。あぶらびれには条がない
        float ray = rayAt(vFin.xy, step(0.5, vFin.z)) * step(vFin.z, 5.5);
        bool isTailFin = abs(vFin.z - 2.0) < 0.5;
        float root = 1.0 - smoothstep(0.02, isTailFin ? 0.34 : 0.16, vFin.y);
        vec4 membrane = finColor(vFin, ray, vLook.x);
        // 尾びれの付け根は、体の後ろの端の色を引き継いで、境目を消す
        vec2 end = vec2(0.985, acos(1.0 - 2.0 * vFin.w) / 3.14159);
        vec3 trunk = isTailFin ? mix(texture2D(uPlain, end).rgb, texture2D(uDress, end).rgb, vLook.x) * vLook.y : vTint;
        diffuseColor.rgb *= mix(membrane.rgb, trunk * mix(1.0, isTailFin ? 0.92 : 0.86, ray), root * (isTailFin ? 1.0 : 0.8));
        // 縁はわずかにほつれる
        float frayed = 1.0 - smoothstep(0.93, 0.995, vFin.y + (finNoise(vec2(vFin.x * 3.0, vFin.z * 5.0)) - 0.5) * 0.04);
        diffuseColor.a *= max(membrane.a, isTailFin ? smoothstep(0.0, 0.6, root) : root * 0.8) * frayed;
        if (diffuseColor.a < 0.02) discard;`],
      ['#include <normal_fragment_maps>', RAY_BULGE],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * caustics(normal) * 0.7;'],
      // 薄い膜は、縁から見ても鏡のようには光らない
      ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.3;'],
      ['#include <lights_fragment_maps>', REFLECT_ONLY],
      ['#include <lights_fragment_end>', SHINE_THROUGH],
    ]);
  };
  material.customProgramCacheKey = () => `${key}-fin`;
  material.userData.shade = shadeFor(`${key}-fin`, head, FIN_MOVE);
  return material;
}
