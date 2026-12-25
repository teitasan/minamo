import * as THREE from 'three';
import { CONFIG } from '../../config';
import { num } from '../../creatures/fish/glsl';
import { INLET, SPRINGS } from '../pond/shape';
import { floorHeight } from '../terrain';
import { seeded } from '../layout';

const { waterLevel } = CONFIG.world;
/** 湧き水1か所の砂粒と、流れ込みの泡の数 */
const GRAINS = 1500;
const BUBBLES = 620;

/** 湧き水が吹き上げる砂と、流れ込みが水に巻き込む泡。どちらも、決まった道すじを時計だけで動かす */
export function createPlumes(time: { value: number }, glow: { value: number }): THREE.Points {
  const random = seeded(91);
  const [from, seed]: [number[], number[]] = [[], []];
  for (const [x, z, r] of SPRINGS) {
    for (let i = 0; i < GRAINS * (r / 3); i++) {
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * r * 0.55;
      const [px, pz] = [x + Math.cos(angle) * out, z + Math.sin(angle) * out];
      from.push(px, floorHeight(px, pz), pz, 0);
      // 真ん中ほど高く吹き上がる
      seed.push(random(), random(), angle, (1 - out / (r * 0.6)) * r);
    }
  }
  for (let i = 0; i < BUBBLES; i++) {
    const across = (random() - 0.5) * 4.4;
    const along = 1 + random() * 3.5;
    from.push(INLET.x + INLET.dx * along - INLET.dz * across, waterLevel - 0.1, INLET.z + INLET.dz * along + INLET.dx * across, 1);
    seed.push(random(), random(), random() * Math.PI * 2, random());
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(from.filter((_, i) => i % 4 !== 3), 3));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(from.filter((_, i) => i % 4 === 3), 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  const uPixels = { value: 1 };
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, uGlow: glow, uPixels },
    transparent: true, depthWrite: false, fog: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixels;
      attribute float aKind;
      attribute vec4 aSeed;
      varying float vKind;
      varying float vAlpha;
      varying float vTint;
      #include <fog_pars_vertex>
      void main() {
        vec3 at = position;
        float size;
        float t = fract(uTime * mix(0.16, 0.3, aSeed.y) + aSeed.x);
        if (aKind < 0.5) {
          // 吹き上がり、外へ流れながら沈む
          float pulse = 0.75 + 0.25 * sin(uTime * 0.7 + position.x);
          float high = (0.4 + aSeed.w * 0.95) * pulse;
          at.y += high * 4.0 * t * (1.0 - t) * (1.0 - 0.35 * t) + 0.05;
          at.xz += vec2(cos(aSeed.z), sin(aSeed.z)) * t * t * (0.6 + aSeed.y * 1.3) + vec2(sin(uTime * 2.1 + aSeed.x * 40.0), cos(uTime * 1.8 + aSeed.y * 40.0)) * 0.06;
          size = mix(0.022, 0.06, aSeed.y * aSeed.y);
          vAlpha = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.75, t);
        } else {
          // 落ち込みで深く引き込まれ、流れに運ばれながら浮いて消える
          float sink = mix(0.8, 4.2, aSeed.w * aSeed.w);
          at.y -= sink * sin(3.14159 * pow(t, 0.55)) ;
          at.xz += vec2(${num(INLET.dx)}, ${num(INLET.dz)}) * t * mix(5.0, 11.0, aSeed.y) + vec2(sin(uTime * 3.0 + aSeed.z), cos(uTime * 2.6 + aSeed.z)) * 0.14;
          size = mix(0.025, 0.15, aSeed.x * aSeed.x * aSeed.x);
          vAlpha = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.85, t) * 0.8;
        }
        vKind = aKind; vTint = aSeed.x;
        vec4 mvPosition = viewMatrix * vec4(at, 1.0);
        vAlpha *= smoothstep(48.0, 30.0, length(mvPosition.xyz));
        gl_PointSize = clamp(uPixels * size / max(-mvPosition.z, 0.1), 1.0, 40.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uGlow;
      varying float vKind;
      varying float vAlpha;
      varying float vTint;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        vec3 color;
        float alpha = vAlpha;
        if (vKind < 0.5) {
          color = mix(vec3(0.34, 0.30, 0.21), vec3(0.72, 0.66, 0.50), vTint) * (0.8 - p.y * 0.3);
          alpha *= smoothstep(1.0, 0.5, r);
        } else {
          // 泡の縁は空を映して明るく、上に照り返しが乗る
          float rim = r * r;
          color = mix(vec3(0.18, 0.34, 0.32), vec3(0.75, 0.92, 0.9), rim) + smoothstep(0.35, 0.0, length(p - vec2(-0.3, -0.4)));
          alpha *= (0.35 + 0.35 * rim) * smoothstep(1.0, 0.8, r);
        }
        gl_FragColor = vec4(color * max(uGlow, 0.15), alpha);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => void (uPixels.value = renderer.domElement.height * 1.1);
  return points;
}
