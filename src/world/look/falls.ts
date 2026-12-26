import * as THREE from 'three';
import { clamp01, mix, noise, smooth } from '../noise';
import { FALLS, floorOf, foamAt, halfAt, levelAlong, pointAt, slanted, speedAt, straight } from '../river/course';
import { wayOf } from '../river/map';
import type { Bed } from './reach';

/**
 * 滝。川の水面の網目（1.25間隔）では、斜めに横切る縁が階段状に崩れるので、縁の線に沿った専用の形で描く。
 * 水の模様は「縁を越えてから何秒たったか」で流す。落ちるほど速くなり、筋がひとりでに引き伸ばされる
 */
type Fall = (typeof FALLS)[number];

/** 専用の形で描く範囲。縁の手前と、落ちた先 */
const [BEFORE, AFTER] = [4, 7];
/** 網目の間隔。流れを横切る向きと、沿う向き */
const [ACROSS, ALONG] = [0.45, 0.3];
/** 岸へ食い込ませる長さ。岸の下に隠れる */
const TUCK = 3;

/** 川の水面の側で、描かずに空けておく所か。正なら滝の範囲の中で、値は端までの道のり */
export function fallZone(s: number, n: number): number {
  const t = slanted(s, n);
  let inside = -2;
  for (const { from, to } of FALLS) inside = Math.max(inside, Math.min(t - from + BEFORE, to + AFTER - t));
  return Math.min(inside, 3);
}

/** 縁の角を丸めた水面。端では、川の水面とぴったり合う */
function surfaceOf({ from, to }: Fall, t: number): number {
  const round = 0.9 * smooth(from - BEFORE, from - 1, t) * smooth(to + AFTER, to + 1.5, t);
  if (round < 0.01) return levelAlong(t);
  let sum = 0;
  for (let k = -3; k <= 3; k++) sum += levelAlong(t + (k / 3) * round);
  return sum / 7;
}

/** 水の厚みのむら。縁の岩に分けられ、太い筋と薄い所ができる（0〜1） */
const thickness = (n: number, fall: Fall): number => clamp01(0.55 + 0.75 * noise(n * 0.21, fall.from, 731) + 0.3 * noise(n * 0.7, fall.from, 732));

/** 滝ひとつの水面。属性の中身は、川の水面（water.ts）と同じ */
export function fallSheets(): THREE.BufferGeometry[] {
  return FALLS.map((fall) => {
    const { from, to, drop } = fall;
    const half = halfAt(from) + TUCK + 2;
    const nx = Math.ceil((half * 2) / ACROSS);
    const nt = Math.ceil((to - from + BEFORE + AFTER) / ALONG);
    const position: number[] = [], flow: number[] = [], line: number[] = [], falling: number[] = [], index: number[] = [];
    // 縁を越えてからの時間。水は落ちた高さの分だけ速くなる
    const clock: number[] = [];
    let time = -BEFORE / 5;
    for (let j = 0; j <= nt; j++) {
      const t = from - BEFORE + j * ALONG;
      const fell = Math.max(0, levelAlong(from) - levelAlong(t));
      const fast = Math.sqrt(25 + 44 * fell);
      const pace = mix(fast, 4.5, smooth(to, to + 4, t));
      clock.push(time);
      time += (ALONG * Math.hypot(1, (levelAlong(t - 0.15) - levelAlong(t + 0.15)) / 0.3)) / pace;
    }
    for (let j = 0, at = 0; j <= nt; j++) {
      const t = from - BEFORE + j * ALONG;
      const height = surfaceOf(fall, t);
      const steep = (surfaceOf(fall, t + 0.3) - surfaceOf(fall, t - 0.3)) / 0.6;
      const face = smooth(from - 0.5, from + 1.5, t) * smooth(to + 2, to - 0.5, t);
      const foot = smooth(to - 1, to + 0.6, t) * smooth(to + AFTER, to + 1, t);
      const own = smooth(from - BEFORE, from - 0.6, t) * smooth(to + AFTER, to + 2.5, t);
      for (let i = 0; i <= nx; i++, at++) {
        const n = -half + (i / nx) * half * 2;
        const s = straight(t, n);
        const thick = thickness(n, fall);
        const [wx, wz] = wayOf(s);
        // 太い筋は前へふくらみ、落ちた先では水が盛り上がる
        const swell = face * (thick - 0.35) * Math.min(1.1, 0.35 + drop * 0.06);
        const heave = foot * (0.35 + 0.55 * noise(n * 0.45, t * 0.5, 733)) * Math.min(0.9, drop * 0.08);
        const [x, z] = pointAt(s, n);
        position.push(x + wx * swell, height + swell * 0.35 + heave, z + wz * swell);
        const speed = Math.abs(n) < halfAt(s) ? speedAt(s, n, 2.5) : 0;
        flow.push(wx * speed, wz * speed, wx * steep, wz * steep);
        line.push(n, s, foamAt(s, n), -1);
        falling.push(own, clock[j]!, thick);
        // 岸の上へは、はみ出させない
        if (i < nx && j < nt && Math.abs(n) < halfAt(s) + 1.4) index.push(at, at + 1, at + nx + 1, at + 1, at + nx + 2, at + nx + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
    geometry.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 4));
    geometry.setAttribute('aFall', new THREE.Float32BufferAttribute(falling, 3));
    geometry.setIndex(index);
    return geometry;
  });
}

/** 滝の水の見た目。川の水面の材質に差し込む。vFall は、滝らしさ、縁を越えてからの秒数、水の厚み */
export const FALL_LOOK = /* glsl */ `
  /** 落ちる水の筋。x が横の位置、y が時間なので、速い所ほど縦に長く伸びる */
  float strands(float across, float moment) {
    float sway = noise(vec2(across * 0.35, moment * 0.9)) * 1.3;
    return noise(vec2(across * 0.9 + sway, moment * 2.0)) * 0.42
      + noise(vec2(across * 2.7 + sway * 1.6, moment * 4.2 + 7.0)) * 0.33
      + noise(vec2(across * 7.5 + sway * 2.0, moment * 9.0 + 3.0)) * 0.25;
  }
  /** 砕けて混ざった白い水のかたまり */
  float churn(vec2 p, float t) {
    vec2 warp = vec2(noise(p * 0.7 + t * 0.8), noise(p * 0.7 - t * 0.7 + 5.0));
    return noise(p * 1.1 + warp * 2.2 - t * 0.5) * 0.5 + noise(p * 2.9 - warp * 1.7 + t * 0.9) * 0.32 + noise(p * 7.0 + warp * 2.0) * 0.18;
  }
`;

/** 滝つぼへ突っ込む、泡で白く濁った水の柱。何枚かの幕を重ねて、厚みを出す */
export function createPlunges(time: { value: number }, glow: { value: number }): Bed {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, uGlow: glow },
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec4 aPlunge; // 横の位置、進み具合（0〜1）、幕の番号、濃さ
      attribute vec2 aWay;
      varying vec4 vPlunge;
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vPlunge = aPlunge;
        // 突っ込んだ水は、ゆっくりうねりながら広がる
        float sway = sin(aPlunge.x * 0.55 + uTime * 1.3 + aPlunge.z * 2.1) + 0.6 * sin(aPlunge.x * 1.3 - uTime * 1.9 + aPlunge.z);
        vec3 at = position;
        at.xz += aWay * sway * aPlunge.y * 0.9;
        at.y += (0.6 + 0.6 * sin(aPlunge.x * 0.8 - uTime * 1.6 + aPlunge.z * 1.4)) * aPlunge.y;
        vWorld = at;
        vec4 mvPosition = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uGlow;
      varying vec4 vPlunge;
      varying vec3 vWorld;
      #include <common>
      #include <fog_pars_fragment>
      float hashAt(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3.0 - 2.0 * f);
        return mix(mix(hashAt(i), hashAt(i + vec2(1, 0)), f.x), mix(hashAt(i + vec2(0, 1)), hashAt(i + 1.0), f.x), f.y);
      }
      void main() {
        float u = vPlunge.y, layer = vPlunge.z;
        // 入った勢いは、深くなるほど衰える
        float run = pow(u, 0.7) * 4.2 - uTime * 1.5;
        vec2 p = vec2(vPlunge.x * 0.7 + layer * 7.3, run);
        vec2 warp = vec2(noise(p * 0.9 + 3.0), noise(p * 0.9 + 11.0)) - 0.5;
        float billow = noise(p + warp * 1.6) * 0.5 + noise(p * 2.3 + warp * 2.4) * 0.3 + noise(p * vec2(6.0, 5.0) + warp) * 0.2;
        float dense = smoothstep(0.05 + u * 0.34, 0.5 + u * 0.36, billow);
        float alpha = dense * vPlunge.w * 0.88 * smoothstep(0.0, 0.1 + 0.08 * noise(vec2(vPlunge.x * 1.3, layer)), u) * pow(1.0 - u, 0.7);
        // 幕を真横から見た線と、目の前に迫った幕は、薄める
        vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        float away = distance(vWorld, cameraPosition);
        alpha *= smoothstep(0.02, 0.3, abs(dot(normal, (cameraPosition - vWorld) / away))) * smoothstep(0.6, 4.0, away);
        if (alpha < 0.004) discard;
        // 上から日が差すので、柱の上と、かたまりの表が明るい
        float lump = noise(p * vec2(3.4, 3.0) + warp * 3.0);
        vec3 color = mix(vec3(0.28, 0.52, 0.57), vec3(0.98, 1.0, 1.0), clamp(billow * 1.3 + lump * 0.7 - 0.36 - u * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(color * max(uGlow, 0.15), alpha);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const LAYERS = 6;
  const STEPS = 14;
  const meshes = FALLS.map(({ from, to, drop }) => {
    const half = halfAt(from) + 1;
    const nx = Math.ceil((half * 2) / 0.8);
    const position: number[] = [], plunge: number[] = [], ways: number[] = [], index: number[] = [];
    for (let layer = 0; layer < LAYERS; layer++) {
      const depth = Math.min(6.5 + drop * 0.85, 16) * mix(0.65, 1.1, ((layer * 5) % LAYERS) / LAYERS);
      const reach = (8 + drop * 0.75) * mix(0.55, 1.25, layer / (LAYERS - 1));
      const base = position.length / 3;
      for (let j = 0; j <= STEPS; j++) {
        const u = j / STEPS;
        for (let i = 0; i <= nx; i++) {
          const n = -half + (i / nx) * half * 2;
          const thick = clamp01(0.55 + 0.75 * noise(n * 0.21, from, 731));
          const wobble = 1 + 0.35 * noise(n * 0.3, layer * 3.7, 735);
          const t = to - Math.min(2.4, (to - from) * 0.5) + layer * 0.4 + reach * wobble * u;
          const s = straight(t, n);
          // 落ちてくる水の裏から続ける
          const surface = levelAlong(t) - 0.12;
          const [x, z] = pointAt(s, n);
          // 掘れた斜面に沿って潜り込み、底の手前で前へ広がる
          const dive = surface - depth * wobble * (0.6 + 0.4 * thick) * Math.sin(Math.PI * 0.62 * u ** 0.75);
          position.push(x, Math.min(surface, Math.max(dive, floorOf(s, n) + 0.5 + (0.4 + layer * 0.55) * smooth(0, 0.3, u))), z);
          plunge.push(n, u, layer, (0.5 + 0.5 * thick) * smooth(half, half * 0.8, Math.abs(n)));
          ways.push(...wayOf(s));
          if (i < nx && j < STEPS) {
            const at = base + j * (nx + 1) + i;
            index.push(at, at + 1, at + nx + 1, at + 1, at + nx + 2, at + nx + 1);
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aPlunge', new THREE.Float32BufferAttribute(plunge, 4));
    geometry.setAttribute('aWay', new THREE.Float32BufferAttribute(ways, 2));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += 2;
    const mesh = new THREE.Mesh(geometry, material);
    return mesh;
  });
  return {
    meshes,
    hide(at, above) {
      for (const m of meshes) m.visible = !above && m.geometry.boundingSphere!.distanceToPoint(at) < 70;
    },
  };
}
