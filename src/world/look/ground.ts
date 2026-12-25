import * as THREE from 'three';
import { CONFIG } from '../../config';
import { num } from '../../creatures/fish/glsl';
import { patch } from '../../creatures/fish/light';
import { CAUSTIC_WEB } from '../caustics';
import { LEVELS, WATER_AT } from './level';
import { LAYER, MOTTLE, type Surfaces } from './surfaces';

const { waterLevel } = CONFIG.world;

/** 水の中の景色に当たる光。生き物の肌と同じ時計と明るさを使う */
export interface Glow {
  readonly time: { value: number };
  readonly glow: { value: number };
  readonly web: { value: THREE.Texture };
  /** まだらな濃淡の絵 */
  readonly mottle: { value: THREE.Texture };
}

/** 景色の材質の頂点の式に共通の宣言。vLevel には、その場所の水面の高さを入れる */
export const LEVEL_HEAD = `${WATER_AT}\nvarying float vLevel;`;

/** 景色の材質に共通の、質感の絵の読み方と、水面からの光 */
export const SCENE_LOOK = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSurface;
uniform sampler2DArray uGrain;
uniform float uTime;
uniform float uGlow;
varying vec3 vAt;
varying vec3 vUp;
varying float vLevel;
${MOTTLE}
${CAUSTIC_WEB}
struct Skin { vec3 color; float high; vec2 lean; float rough; float hollow; };
Skin skinAt(vec2 uv, vec2 dx, vec2 dy, float layer) {
  vec4 c = textureGrad(uSurface, vec3(uv, layer), dx, dy), g = textureGrad(uGrain, vec3(uv, layer), dx, dy);
  return Skin(c.rgb, c.a, g.rg * 2.0 - 1.0, g.b, g.a);
}
Skin weigh(Skin a, float share, Skin sum) {
  return Skin(sum.color + a.color * share, sum.high + a.high * share, sum.lean + a.lean * share, sum.rough + a.rough * share, sum.hollow + a.hollow * share);
}
Skin blend(Skin a, Skin b, float t) {
  return Skin(mix(a.color, b.color, t), mix(a.high, b.high, t), mix(a.lean, b.lean, t), mix(a.rough, b.rough, t), mix(a.hollow, b.hollow, t));
}
/** 三方から貼るときの、横、上、奥の割合。ほとんど効かない向きは 0 にする */
vec3 threeWays(vec3 up, float sharp) {
  vec3 share = pow(abs(up), vec3(sharp));
  share = max(share / dot(share, vec3(1.0)) - 0.03, 0.0);
  return share / dot(share, vec3(1.0));
}
/** 岩肌を三方から貼る。lean は、横と奥では絵の向きのまま足し合わせる */
Skin rockAround(vec3 p, vec3 dx, vec3 dy, vec3 share) {
  Skin sum = Skin(vec3(0.0), 0.0, vec2(0.0), 0.0, 0.0);
  if (share.y > 0.0) sum = weigh(skinAt(p.xz, dx.xz, dy.xz, ${LAYER.rock}.0), share.y, sum);
  if (share.x > 0.0) sum = weigh(skinAt(p.zy, dx.zy, dy.zy, ${LAYER.rock}.0), share.x, sum);
  if (share.z > 0.0) sum = weigh(skinAt(p.xy, dx.xy, dy.xy, ${LAYER.rock}.0), share.z, sum);
  return sum;
}
/** 高さの違いで縁がかみ合うように混ぜる割合。share は 0〜1 */
float bite(float share, float mine, float theirs) {
  return smoothstep(-0.13, 0.13, share * 1.3 - 0.65 + (mine - theirs) * 0.62 * (1.0 - abs(share * 2.0 - 1.0)) + 0.0);
}
/** 水面で集まったり散ったりした日の光。直に当たる光に掛けるので、影の中には出ない */
float sunWeb(vec3 at) {
  float under = vLevel - at.y;
  return mix(1.0, 0.62 + causticsAt(at.xz, uTime) * mix(1.5, 0.75, min(1.0, under / ${num(waterLevel)})), smoothstep(0.0, 1.5, under));
}
`;

/** カメラのすぐ前に来た草や茎を、細かな点で透かし、泳ぐ先を見えるようにする */
export const NEAR_FADE = /* glsl */ `
{
  float close = smoothstep(0.7, 2.6, length(vViewPosition));
  if (close < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > close) discard;
}
`;

export const glowUniforms = ({ time, glow, web, mottle }: Glow) => ({ uTime: time, uGlow: glow, uWeb: web, uMottle: mottle, uLevels: LEVELS });

export const sceneUniforms = (surfaces: Surfaces, light: Glow) => ({
  uSurface: { value: surfaces.color }, uGrain: { value: surfaces.relief }, ...glowUniforms(light),
});

/**
 * 水底と岸の材質。頂点に持たせた底の質（aGround：砂、れき、泥、岩盤）と、積もるもの（aCover：落ち葉、藻、陰り、草）で、
 * 質感の絵を混ぜ合わせる
 */
export function createGroundMaterial(surfaces: Surfaces, light: Glow): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sceneUniforms(surfaces, light));
    shader.vertexShader = `attribute vec4 aGround;\nattribute vec4 aCover;\nvarying vec4 vGround;\nvarying vec4 vCover;\nvarying vec3 vAt;\nvarying vec3 vUp;\n${LEVEL_HEAD}\n${patch(shader.vertexShader, [
      ['#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUp = normal; vGround = aGround; vCover = aCover * vec4(1.0, 1.0, 1.25, 1.0); vLevel = waterAt(vAt.xz);'],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\nvarying vec4 vGround;\nvarying vec4 vCover;\n${SCENE_LOOK}`],
      ['#include <map_fragment>', /* glsl */ `
        vec3 up = normalize(vUp);
        vec2 at = vAt.xz;
        // 急な斜面では、絵が縦に伸びないよう横から貼る
        float macro = cloud(at * 0.11), patchy = cloud(at * 0.35 + 11.0), tiny = noise(at * 2.3);
        vec3 lie3 = abs(up);
        bool steep = max(lie3.x, lie3.z) > 0.72 + (tiny - 0.5) * 0.16, eastward = lie3.x > lie3.z + (patchy - 0.5) * 0.4;
        vec3 wide = dFdx(vAt), tall = dFdy(vAt);
        vec2 flat_ = at / 8.0, dx = wide.xz / 8.0, dy = tall.xz / 8.0;
        if (steep) { flat_ = (eastward ? vAt.zy : vAt.xy) / 8.0; dx = (eastward ? wide.zy : wide.xy) / 8.0; dy = (eastward ? tall.zy : tall.xy) / 8.0; }
        vec4 mixing = vGround / max(0.001, dot(vGround, vec4(1.0)));
        // 混ぜる割合が小さい所と大きい所では、bite の答えがちょうど 0 か 1 になる。隠れて見えない絵は読まない
        float gravel = mixing.y / max(0.001, 1.0 - mixing.w), sand = clamp(mixing.x / max(0.001, mixing.x + mixing.z), 0.0, 1.0);
        Skin skin;
        if (mixing.w < 0.8) {
          if (gravel < 0.9) {
            if (sand < 0.9) skin = skinAt(flat_, dx, dy, ${LAYER.mud}.0);
            if (sand > 0.12) {
              Skin s = skinAt(flat_.yx * 0.93, dx.yx * 0.93, dy.yx * 0.93, ${LAYER.sand}.0);
              s.lean = s.lean.yx;
              if (sand < 0.9) skin = blend(skin, s, bite(sand + (patchy - 0.5) * 0.5 * (1.0 - abs(sand * 2.0 - 1.0)), s.high, skin.high));
              else skin = s;
            }
          }
          if (gravel > 0.12) {
            Skin s = skinAt(flat_ * 1.07 + 0.31, dx * 1.07, dy * 1.07, ${LAYER.gravel}.0);
            if (gravel < 0.9) skin = blend(skin, s, bite(gravel + (patchy - 0.5) * 0.6 * (1.0 - abs(gravel * 2.0 - 1.0)), s.high, 0.42));
            else skin = s;
          }
          float share = vCover.x + (patchy - 0.5) * 0.55 + (tiny - 0.5) * 0.12;
          if (vCover.x > 0.02 && share > 0.14) {
            Skin s = skinAt(flat_ * 1.15 + 0.67, dx * 1.15, dy * 1.15, ${LAYER.litter}.0);
            float lie = smoothstep(0.0, 0.1, share * 0.85 - 0.42 + s.high * 0.42 - 0.12) * smoothstep(0.25, 0.32, s.high + share * 0.15);
            s.color *= mix(0.7, 1.0, macro);
            skin = blend(skin, s, lie);
          }
        }
        if (mixing.w > 0.2) {
          Skin s = rockAround(vAt / 9.0, wide / 9.0, tall / 9.0, threeWays(up, 4.0));
          if (mixing.w < 0.8) skin = blend(skin, s, bite(mixing.w, s.high, skin.high));
          else skin = s;
        }
        vec3 coat = skin.color * mix(0.72, 1.22, macro);
        // 日の届く浅い所ほど、藻の膜で緑がかる
        float film = clamp(vCover.y * 1.1 - 0.25 + (patchy - 0.5) * 0.9 + (skin.high - 0.5) * 0.5, 0.0, 1.0);
        coat = mix(coat, vec3(0.105, 0.125, 0.045) * (0.7 + 0.7 * tiny), film * 0.62);
        // 水の上は、湿った土と草
        float dry = smoothstep(-0.2, 0.9, vAt.y - vLevel + (patchy - 0.5) * 0.8);
        vec3 turf = mix(vec3(0.09, 0.13, 0.03), vec3(0.20, 0.25, 0.07), cloud(at * 1.7)) * mix(0.75, 1.15, macro);
        coat = mix(coat, mix(coat * 0.75, turf, smoothstep(0.2, 0.75, vCover.w + (tiny - 0.5) * 0.5) * (1.0 - mixing.w * 0.8)), dry);
        diffuseColor.rgb = coat * mix(0.32, 1.0, vCover.z);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = skin.rough;'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        {
          // 絵の凹凸を、面の向きに足す。平らな所では、絵の右が +X、上が +Z
          vec3 push = steep ? (eastward ? vec3(0.0, skin.lean.y, skin.lean.x) : vec3(skin.lean.x, skin.lean.y, 0.0)) : vec3(skin.lean.x, 0.0, skin.lean.y);
          vec3 raised = normalize(up - push * mix(1.15, 0.5, dry));
          normal = normalize((viewMatrix * vec4(raised, 0.0)).xyz) * faceDirection;
        }`],
      ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= skin.hollow * mix(0.45, 1.0, vCover.z);\nreflectedLight.directDiffuse *= mix(1.0, skin.hollow, 0.5) * sunWeb(vAt);'],
    ]);
  };
  material.customProgramCacheKey = () => 'ground';
  return material;
}
