import * as THREE from 'three';
import { WATER_TINT } from './optics';

/** 水の上に見えるもの。空と雲、池を囲む木立、太陽のまわりの光 */
export const SKY_LOOK = /* glsl */ `
uniform vec3 uSky;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uGlow;
uniform vec3 uSea; // 海の開ける向き（x, z）と、そばに来た度合い
float skyHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float skyNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(skyHash(i), skyHash(i + vec2(1, 0)), f.x), mix(skyHash(i + vec2(0, 1)), skyHash(i + vec2(1, 1)), f.x), f.y);
}
float skyCloud(vec2 p) { return skyNoise(p) * 0.5 + skyNoise(p * 2.1 + 3.7) * 0.27 + skyNoise(p * 4.3 + 9.1) * 0.15 + skyNoise(p * 8.7) * 0.08; }
/** dir の向きに見える空。t は雲の流れる時計 */
vec3 skyAt(vec3 dir, float t) {
  float high = clamp(dir.y, 0.0, 1.0);
  vec3 color = mix(uSky * 1.02, uSky * vec3(0.42, 0.62, 0.9), smoothstep(0.02, 0.85, high));
  vec2 drift = dir.xz / (high + 0.22) * 0.9 + t * 0.004;
  float cloud = smoothstep(0.48, 0.78, skyCloud(drift * 1.6));
  color = mix(color, uSky * 1.12 + uSunColor * 0.06, cloud * 0.75 * smoothstep(0.02, 0.3, high));
  float toSun = max(dot(dir, uSunDirection), 0.0);
  color += uSunColor * (pow(toSun, 900.0) * 6.0 + pow(toSun, 40.0) * 0.28 + pow(toSun, 6.0) * 0.08) * (1.0 - cloud * 0.6);
  // 池を囲む林。奥の列ほど低く、かすむ
  // 木立の上端は最大 0.02 + 0.34 + 0.05 + 0.02。ぼかし幅 0.012 も越えたら空だけ。
  if (dir.y > 0.45) return color;
  float turn = atan(dir.x, dir.z);
  vec2 ring = vec2(cos(turn), sin(turn));
  float back = 0.15 + 0.10 * skyCloud(ring * 5.0 + 20.0) + 0.035 * skyNoise(ring * 41.0);
  float front = 0.02 + 0.34 * pow(skyCloud(ring * 3.1 + 4.0), 1.6) + 0.05 * skyNoise(ring * 29.0 + 7.0) + 0.02 * skyNoise(vec2(turn * 60.0, dir.y * 60.0));
  // 海の側では林が途切れ、水平線まで見通せる
  float open = uSea.z * smoothstep(-0.25, 0.3, dot(vec2(sin(turn), cos(turn)), uSea.xy) + 0.12 * (skyNoise(ring * 7.0) - 0.5));
  back -= open * 0.36;
  front -= open * 0.5;
  float leaf = skyCloud(vec2(turn * 26.0, dir.y * 34.0));
  vec3 wood = uSky * mix(vec3(0.07, 0.115, 0.045), vec3(0.24, 0.34, 0.11), leaf) + uSunColor * vec3(0.05, 0.075, 0.015) * leaf;
  color = mix(color, mix(wood, uSky, 0.35), smoothstep(0.012, -0.012, dir.y - back));
  float gap = smoothstep(0.3, 0.42, leaf + smoothstep(0.0, -0.09, dir.y - front) * 0.5);
  color = mix(color, wood * 0.8, smoothstep(0.012, -0.012, dir.y - front) * gap);
  return color;
}
`;

/** 見渡す限りを包む背景。水の中では、どこまでも続く水の色になる */
export function createDome(uniforms: Record<string, THREE.IUniform>): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms, uAbove: { value: 0 } },
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 fogColor;
      uniform float fogFar;
      uniform float uAbove;
      uniform float uTime;
      varying vec3 vRay;
      ${SKY_LOOK}
      ${WATER_TINT}
      void main() {
        vec3 ray = normalize(vRay);
        if (uAbove > 0.5) {
          gl_FragColor = vec4(skyAt(ray, uTime), 1.0);
          #include <colorspace_fragment>
        } else gl_FragColor = vec4(waterTint(fogColor, ray, fogFar - cameraPosition.y), 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}
