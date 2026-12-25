import * as THREE from 'three';
import { CONFIG } from '../../config';
import { num } from '../../creatures/fish/glsl';
import { WAVE_TILE } from '../caustics';

const { waterLevel } = CONFIG.world;
const COUNT = 170;
/** 光の筋を並べる範囲。カメラのまわりで繰り返す */
const BOX = 64;

export interface ShaftLight {
  /** 水の中での、太陽のある向き */
  readonly toward: { value: THREE.Vector3 };
  readonly color: { value: THREE.Color };
  readonly time: { value: number };
  readonly web: { value: THREE.Texture };
  /** 水面を覆う葉のすき間。池の広さの絵で、1 が開けた所 */
  readonly canopy: { value: THREE.Texture };
  readonly span: number;
}

/** 水面から差し込む、光の筋。波がゆらす光の集まりに合わせて、明るさが移ろう */
export function createShafts(light: ShaftLight): THREE.Mesh {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, -1, 1, 0, 1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  geometry.instanceCount = COUNT;
  const seeds = Float32Array.from({ length: COUNT * 4 }, (_, i) => (Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1).map(Math.abs);
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uToward: light.toward, uColor: light.color, uTime: light.time, uWeb: light.web, uCanopy: light.canopy },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true,
    vertexShader: /* glsl */ `
      uniform vec3 uToward;
      uniform float uTime;
      uniform sampler2D uWeb;
      uniform sampler2D uCanopy;
      attribute vec4 aSeed;
      varying vec3 vEdge; // 幅の中の位置、下りた割合、明るさ
      varying float vFar;
      void main() {
        // 水面の決まった場所に根を下ろし、カメラが動いても筋は動かない
        vec2 root = aSeed.xy * ${BOX}.0;
        root = root + ${BOX}.0 * floor((cameraPosition.xz - root) / ${BOX}.0 + 0.5);
        root += vec2(sin(uTime * 0.11 + aSeed.z * 6.3), cos(uTime * 0.09 + aSeed.w * 6.3)) * 1.6;
        float reach = mix(16.0, 32.0, aSeed.w);
        vec3 top = vec3(root.x, ${num(waterLevel - 0.05)}, root.y);
        vec3 at = top - uToward * reach * position.y;
        vec3 aside = normalize(cross(uToward, at - cameraPosition));
        float wide = mix(0.3, 2.6, aSeed.z * aSeed.z) * mix(0.8, 1.8, position.y);
        at += aside * position.x * wide;
        float pulse = textureLod(uWeb, root / ${WAVE_TILE}.0 + 0.13 * aSeed.zw, 4.5).r * 4.0;
        float slow = 0.5 + 0.5 * sin(uTime * mix(0.12, 0.3, aSeed.x) + aSeed.y * 40.0);
        vec2 map = root / ${num(light.span)} + 0.5;
        float open = map.x > 0.0 && map.x < 1.0 && map.y > 0.0 && map.y < 1.0 ? textureLod(uCanopy, map, 0.0).r : 1.0;
        float far = length((top + at) * 0.5 - cameraPosition);
        float d = length(at - cameraPosition);
        // 筋に沿って覗き込むと、帯の端が見えてしまうので薄める
        float along = abs(dot(normalize((top + at) * 0.5 - cameraPosition), uToward));
        // 端まで来た筋は、繰り返しで急に消えないよう薄める
        float rim = smoothstep(${num(BOX / 2)}, ${num(BOX / 2 - 9)}, max(abs(root.x - cameraPosition.x), abs(root.y - cameraPosition.z)));
        // 筋の全体に効く明るさ。ほぼ 0 なら、見えない帯を塗らずに済むよう、点につぶす
        float bright = slow * smoothstep(0.55, 1.35, pulse) * open * rim;
        vEdge = vec3(position.x, position.y, bright * smoothstep(0.9, 0.6, along) * smoothstep(1.5, 7.0, d) * smoothstep(${num(waterLevel)}, ${num(waterLevel - 1)}, cameraPosition.y));
        vFar = far;
        gl_Position = bright < 0.01 ? vec4(0.0, 0.0, 0.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 fogColor;
      uniform float fogDensity;
      varying vec3 vEdge;
      varying float vFar;
      void main() {
        float across = exp(-vEdge.x * vEdge.x * 4.5) - 0.011;
        float down = pow(1.0 - vEdge.y, 1.5) * smoothstep(0.0, 0.14, vEdge.y);
        float thin = exp(-pow(fogDensity * vFar * 0.9, 1.3));
        gl_FragColor = vec4(uColor * (fogColor + 0.12) * across * down * vEdge.z * thin * 0.3, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
