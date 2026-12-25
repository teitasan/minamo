import * as THREE from 'three';
import { CONFIG } from '../config';
import { WAVE_TILE } from './caustics';
import { surfaceFlow } from './current';
import { SKY_LOOK } from './look/sky';
import type { Waves } from './look/waves';
import { BOUNDS } from './terrain';

const { waterLevel } = CONFIG.world;
const MAX_RIPPLES = 24;
/** 水面の網目の細かさ */
const CELL = 5;

const vertexShader = /* glsl */ `
  attribute vec2 aFlow;
  varying vec3 vWorld;
  varying vec2 vFlow;
  #include <fog_pars_vertex>
  void main() {
    vFlow = aFlow;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec4 uRipples[${MAX_RIPPLES}]; // x, z, 始まった時刻, 強さ
  uniform vec3 uDeep;
  uniform sampler2D uSlope;
  uniform sampler2D uWeb;
  varying vec3 vWorld;
  varying vec2 vFlow;
  #include <common>
  #include <fog_pars_fragment>
  ${SKY_LOOK}

  /** 波の傾き。大きさと向きの違う二枚を重ね、繰り返しを目立たなくする */
  vec2 waves(vec2 p) {
    vec2 a = texture2D(uSlope, p / ${WAVE_TILE.toFixed(1)}).rg;
    vec2 b = texture2D(uSlope, mat2(0.29, 0.21, -0.21, 0.29) * p / ${WAVE_TILE.toFixed(1)} + 0.3).rg;
    return a * 0.8 + mat2(0.81, -0.59, 0.59, 0.81) * b * 0.9;
  }

  float hashAt(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(hashAt(i), hashAt(i + vec2(1, 0)), f.x), mix(hashAt(i + vec2(0, 1)), hashAt(i + 1.0), f.x), f.y);
  }

  /** 瀬の白い泡。流れの向き（z）に長く伸びる */
  float foam(vec2 p) {
    return smoothstep(0.6, 0.85, noise(p * vec2(1.3, 0.3)) * 0.6 + noise(p * vec2(3.1, 0.8) + 9.0) * 0.4);
  }

  void main() {
    // 模様を流れに乗せて動かす。伸びきる前に、半周期ずらしたもう一枚へ移り替わる
    float phase = fract(uTime * 0.7);
    vec2 early = vWorld.xz - vFlow * (phase / 0.7);
    vec2 late = vWorld.xz - vFlow * (fract(phase + 0.5) / 0.7);
    float swap = abs(phase * 2.0 - 1.0);
    float rapid = smoothstep(3.0, 8.0, length(vFlow));
    vec2 slope = mix(waves(early), waves(late), swap) * (0.9 + rapid * 2.4);
    float froth = rapid > 0.0 ? mix(foam(early), foam(late), swap) * rapid : 0.0;
    float crest = 0.0;
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      vec4 r = uRipples[i];
      float age = uTime - r.z;
      if (r.w <= 0.0 || age > 4.0) continue;
      vec2 away = vWorld.xz - r.xy;
      float d = length(away);
      float front = d - age * (2.2 + r.w * 2.0);
      float ring = exp(-front * front * 1.1) * exp(-age * 1.1) * r.w;
      slope += (away / max(d, 0.01)) * sin(front * 4.0) * ring * 0.9;
      crest += cos(front * 4.0) * ring;
    }

    vec3 toFragment = normalize(vWorld - cameraPosition);
    vec3 up = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 color;
    float alpha;
    bool under = cameraPosition.y < vWorld.y;
    if (under) {
      // 水中から見上げると、真上の円い範囲だけ外が透け、その外側は水の中を鏡のように映す
      float cosine = dot(toFragment, up);
      vec3 refracted = refract(toFragment, -up, 1.33);
      float window = dot(refracted, refracted) > 0.0 ? 1.0 - (0.02 + 0.98 * pow(1.0 - clamp(refracted.y, 0.0, 1.0), 5.0)) : 0.0;
      vec3 outside = window > 0.0 ? skyAt(normalize(refracted), uTime) : vec3(0.0);
      vec3 mirror = reflect(toFragment, -up);
      // 映るのは、下の方の暗い水と、日の当たった底の照り返し
      vec3 mirrored = uDeep * mix(0.75, 2.3, smoothstep(-0.9, -0.05, mirror.y));
      // 間近では、絵の粗さが見えないようぼかして読む
      vec2 lit = vWorld.xz / 23.0 + mirror.xz * 0.35;
      float shine = mix(textureLod(uWeb, lit, 2.6).g, texture2D(uWeb, lit, 2.5).g, smoothstep(4.0, 14.0, distance(vWorld, cameraPosition)));
      mirrored += uDeep * shine * 1.6 * uGlow;
      color = mix(mirrored, outside, window);
      color += (max(crest, 0.0) * 0.35 + froth * 0.3) * uGlow;
      alpha = max(mix(0.97, 0.8, window), froth * 0.9);
    } else {
      float facing = max(dot(-toFragment, up), 0.0);
      float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
      vec3 bounced = reflect(toFragment, up);
      bounced.y = abs(bounced.y);
      color = mix(uDeep * 0.9, skyAt(bounced, uTime), fresnel) + (max(crest, 0.0) * 0.3 + froth * 0.55) * uGlow;
      alpha = max(mix(0.62, 0.98, fresnel), froth);
    }
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export interface Water {
  readonly mesh: THREE.Mesh;
  /** 水面に輪を広げる。虫の落下、ジャンプ、フェーズ2のルアーの着水で共通に使う。strength は 0〜1 */
  ripple(x: number, z: number, strength: number): void;
  update(dt: number): void;
}

/** 時刻で変わる光。中身を書き換えると、水面にも映る */
export interface WaterLight {
  readonly direction: THREE.Vector3;
  readonly color: THREE.Color;
  readonly sky: THREE.Color;
  readonly deep: THREE.Color;
  readonly glow: { value: number };
}

export function createWater(light: WaterLight, waves: Waves): Water {
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0));
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uTime: { value: 0 },
    uRipples: { value: ripples },
    uSunDirection: { value: light.direction },
    uSunColor: { value: light.color },
    uSky: { value: light.sky },
    uDeep: { value: light.deep },
    uGlow: light.glow,
    uSlope: { value: waves.slope },
    uWeb: { value: waves.web },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  // 霧は頂点ごとの奥行きを補間して使うため、細かく分けておく
  const { minX, maxX, minZ, maxZ } = BOUNDS;
  const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, Math.round((maxX - minX) / CELL), Math.round((maxZ - minZ) / CELL))
    .rotateX(-Math.PI / 2)
    .translate((minX + maxX) / 2, waterLevel, (minZ + maxZ) / 2);
  const position = geometry.getAttribute('position');
  const flow = new THREE.Vector3();
  const flows = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    surfaceFlow(position.getX(i), position.getZ(i), flow);
    flows.set([flow.x, flow.z], i * 2);
  }
  geometry.setAttribute('aFlow', new THREE.BufferAttribute(flows, 2));
  const mesh = new THREE.Mesh(geometry, material);

  let next = 0;
  return {
    mesh,
    ripple(x, z, strength) {
      ripples[next]!.set(x, z, uniforms.uTime.value, strength);
      next = (next + 1) % MAX_RIPPLES;
    },
    update: (dt) => void (uniforms.uTime.value += dt),
  };
}
