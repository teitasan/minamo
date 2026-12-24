import * as THREE from 'three';
import { CONFIG } from '../config';

const { width, depth, waterLevel } = CONFIG.world;
const MAX_RIPPLES = 24;

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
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
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uSky;
  uniform float uGlow; // 波の照り返し
  uniform vec3 uDeep;
  varying vec3 vWorld;
  #include <fog_pars_fragment>

  vec2 waveSlope(vec2 p) {
    vec2 s = vec2(0.0);
    s += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 0.9 + uTime * 1.1) * 0.06;
    s += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86)) * 1.7 + uTime * 1.6) * 0.06;
    s += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 3.1 - uTime * 2.1) * 0.05;
    s += vec2(-0.7, -0.7) * cos(dot(p, vec2(-0.7, -0.7)) * 5.3 + uTime * 2.7) * 0.035;
    return s;
  }

  void main() {
    vec2 slope = waveSlope(vWorld.xz + 0.6 * sin(vWorld.zx * 0.35 + uTime * 0.3));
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
    if (cameraPosition.y < vWorld.y) {
      // 水中から見上げると、真上の円い範囲だけ空が透け、外側は水の色を映す
      float cosine = dot(toFragment, up);
      float window = smoothstep(0.6, 0.74, cosine);
      vec3 refracted = refract(toFragment, -up, 1.33);
      float sun = pow(max(dot(refracted, uSunDirection), 0.0), 90.0);
      vec3 mirrored = uDeep * (1.1 + 1.6 * smoothstep(0.0, 0.6, cosine));
      color = mix(mirrored, uSky + sun * uSunColor, window);
      color += max(crest, 0.0) * 0.35 * uGlow;
      alpha = mix(0.92, 0.55, window);
    } else {
      float facing = max(dot(-toFragment, up), 0.0);
      float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
      float glint = pow(max(dot(reflect(toFragment, up), uSunDirection), 0.0), 220.0);
      color = mix(uDeep * 1.2, uSky, fresnel) + glint * uSunColor * 1.15 + max(crest, 0.0) * 0.3 * uGlow;
      alpha = mix(0.72, 0.98, fresnel);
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

export function createWater(light: WaterLight): Water {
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
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  // 霧は頂点ごとの奥行きを補間して使うため、細かく分けておく
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth, 24, 24).rotateX(-Math.PI / 2), material);
  mesh.position.y = waterLevel;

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
