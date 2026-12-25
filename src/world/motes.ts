import * as THREE from 'three';
import { CONFIG } from '../config';
import { seeded } from './layout';

const COUNT = 700;
const BOX = 26;

/** 水中を漂う粒。周りに目印がない場所でも、泳ぐ速さが目で分かるようにする。 */
export function createMotes(glow: { value: number }): { points: THREE.Points; update(dt: number, flow: THREE.Vector3): void } {
  const random = seeded(3);
  const positions = Float32Array.from({ length: COUNT * 3 }, () => random() * BOX);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  /** 流れに運ばれた分 */
  const carried = new THREE.Vector3();
  const uniforms = { uTime: { value: 0 }, uCarried: { value: carried }, uPixels: { value: 1 }, uGlow: glow };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixels;
      uniform vec3 uCarried;
      varying float vAlpha;
      void main() {
        vec3 drift = vec3(sin(uTime * 0.3 + position.y), -uTime * 0.12, cos(uTime * 0.25 + position.x)) * 0.6;
        // カメラを囲む箱の中で繰り返し、どこへ泳いでも粒が続くようにする
        vec3 offset = mod(position + drift + uCarried - cameraPosition, ${BOX}.0) - ${BOX / 2}.0;
        vec3 world = cameraPosition + offset;
        vec4 view = viewMatrix * vec4(world, 1.0);
        float d = length(offset);
        vAlpha = smoothstep(${BOX / 2}.0, 4.0, d) * smoothstep(0.4, 1.5, d) * step(world.y, ${CONFIG.world.waterLevel}.0 - 0.1);
        gl_PointSize = clamp(uPixels * 0.045 / max(-view.z, 0.1), 1.0, 12.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGlow;
      varying float vAlpha;
      void main() {
        float edge = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(0.85, 1.0, 0.93, edge * vAlpha * 0.55 * uGlow);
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
