import * as THREE from 'three';

const COUNT = 160;
const LIFE = 1.6;

export interface Crumbs {
  readonly points: THREE.Points;
  /** 食べられた場所に、うろこのような粒を散らす */
  burst(at: THREE.Vector3, amount: number, spread: number): void;
  update(dt: number): void;
}

export function createCrumbs(): Crumbs {
  const positions = new Float32Array(COUNT * 3).fill(-100);
  const ages = new Float32Array(COUNT).fill(LIFE);
  const velocities = Array.from({ length: COUNT }, () => new THREE.Vector3());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aAge', new THREE.BufferAttribute(ages, 1).setUsage(THREE.DynamicDrawUsage));
  const uniforms = { uPixels: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aAge;
      uniform float uPixels;
      varying float vAlpha;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vAlpha = (1.0 - aAge / ${LIFE.toFixed(1)}) * exp(-pow(length(view.xyz) * 0.04, 2.0));
        gl_PointSize = clamp(uPixels * 0.09 / max(-view.z, 0.1), 1.0, 16.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.0 || length(gl_PointCoord - 0.5) > 0.5) discard;
        gl_FragColor = vec4(0.95, 1.0, 0.92, vAlpha);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => {
    uniforms.uPixels.value = renderer.domElement.height;
  };

  let next = 0;
  return {
    points,
    burst(at, amount, spread) {
      for (let i = 0; i < amount; i++) {
        at.toArray(positions, next * 3);
        ages[next] = Math.random() * 0.4;
        velocities[next]!.randomDirection().multiplyScalar(spread * (0.4 + Math.random()));
        next = (next + 1) % COUNT;
      }
    },
    update(dt) {
      const slow = Math.exp(-2.5 * dt);
      for (let i = 0; i < COUNT; i++) {
        if (ages[i]! >= LIFE) continue;
        ages[i]! += dt;
        const v = velocities[i]!.multiplyScalar(slow);
        positions[i * 3]! += v.x * dt;
        positions[i * 3 + 1]! += (v.y - 0.25) * dt;
        positions[i * 3 + 2]! += v.z * dt;
      }
      geometry.getAttribute('position').needsUpdate = true;
      geometry.getAttribute('aAge').needsUpdate = true;
    },
  };
}
