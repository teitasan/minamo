import * as THREE from 'three';
import { WAVE_TILE } from './caustics';
import { seeded } from './layout';
import type { Glow } from './look/ground';
import { LEVELS, WATER_AT } from './look/level';

const COUNT = 1300;
const BOX = 26;

/**
 * 水中を漂う細かな粒。日の筋に入った粒だけが明るくきらめく。
 * 周りに目印がない場所でも、泳ぐ速さが目で分かるようにする役目もある
 */
export function createMotes({ glow, web }: Glow): { points: THREE.Points; update(dt: number, flow: THREE.Vector3): void } {
  const random = seeded(3);
  const positions = Float32Array.from({ length: COUNT * 3 }, () => random() * BOX);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  /** 流れに運ばれた分 */
  const carried = new THREE.Vector3();
  const uniforms = { uTime: { value: 0 }, uCarried: { value: carried }, uPixels: { value: 1 }, uGlow: glow, uWeb: web, uLevels: LEVELS };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixels;
      uniform vec3 uCarried;
      uniform sampler2D uWeb;
      ${WATER_AT}
      varying float vAlpha;
      varying float vLit;
      void main() {
        vec3 drift = vec3(sin(uTime * 0.3 + position.y), -uTime * 0.12, cos(uTime * 0.25 + position.x)) * 0.6;
        // カメラを囲む箱の中で繰り返し、どこへ泳いでも粒が続くようにする
        vec3 offset = mod(position + drift + uCarried - cameraPosition, ${BOX}.0) - ${BOX / 2}.0;
        vec3 world = cameraPosition + offset;
        vec4 view = viewMatrix * vec4(world, 1.0);
        float d = length(offset);
        vAlpha = smoothstep(${BOX / 2}.0, 4.0, d) * smoothstep(0.4, 1.5, d) * step(world.y, waterAt(world.xz) - 0.1);
        // ほとんどは塵のように小さく、たまに綿くずのような粒が混じる
        float pick = fract(position.x * 7.13 + position.z * 3.7);
        float size = mix(0.016, 0.07, pick * pick * pick);
        float pixels = uPixels * size / max(-view.z, 0.1);
        vAlpha *= mix(0.9, 0.4, pick) * min(1.0, pixels / 1.6);
        vLit = smoothstep(0.2, 0.62, textureLod(uWeb, world.xz / ${WAVE_TILE.toFixed(1)}, 3.0).r * 1.1);
        gl_PointSize = clamp(pixels, 1.6, 16.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGlow;
      varying float vAlpha;
      varying float vLit;
      void main() {
        float edge = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(mix(vec3(0.42, 0.55, 0.46), vec3(1.0, 1.0, 0.86), vLit), edge * vAlpha * mix(0.35, 0.95, vLit) * uGlow);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => {
    uniforms.uPixels.value = renderer.domElement.height;
  };
  return {
    points,
    update(dt, flow) {
      uniforms.uTime.value += dt;
      carried.addScaledVector(flow, dt);
      // 大きくなりすぎると描画の精度が落ちるので、箱の大きさで折り返す
      carried.set(carried.x % BOX, carried.y % BOX, carried.z % BOX);
    },
  };
}
