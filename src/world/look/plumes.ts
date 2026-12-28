import * as THREE from 'three';
import { CONFIG } from '../../config';
import { num } from '../../creatures/fish/glsl';
import { INFLOWS, LAKE_LEVEL, LAKE_SPRINGS } from '../lake/shape';
import { INLET, SPRINGS } from '../pond/shape';
import { floorHeight } from '../terrain';
import { seeded } from '../layout';
import { FALLS, halfAt, levelAt, pointAt, straight } from '../river/course';
import { BROOK } from '../river/branches';
import { wayOf } from '../river/map';
import { STEPS } from '../river/plan';
import type { Bed } from './reach';

const { waterLevel } = CONFIG.world;
/** 湧き水1か所の砂粒と、流れ込みの泡の数 */
const GRAINS = 1500;
const BUBBLES = 620;

/** 滝つぼと早瀬の泡の、幅1あたりの数 */
const FALL_BUBBLES = 42;
const RUN_BUBBLES = 14;
/** 滝つぼに白く立ちこめる、泡の雲の数（幅1あたり） */
const FALL_MIST = 8;
/** 滝つぼから水の上へ跳ねるしぶきと、立ちのぼる霧の数（幅1あたり） */
const SPRAY = 26;
const HAZE = 1.6;
/** これより遠い粒は、薄れて見えない */
const SIGHT = 48;

/** 湧き水が吹き上げる砂と、流れ込みや滝が水に巻き込む泡。どれも、決まった道すじを時計だけで動かす */
export function createPlumes(time: { value: number }, glow: { value: number }): Bed {
  const random = seeded(91);
  const material = createGrains(time, glow);
  let [from, seed, way]: [number[], number[], number[]] = [[], [], []];
  const boil = ([x, z, r]: readonly [number, number, number]) => {
    for (let i = 0; i < GRAINS * (r / 3); i++) {
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * r * 0.55;
      const [px, pz] = [x + Math.cos(angle) * out, z + Math.sin(angle) * out];
      from.push(px, floorHeight(px, pz), pz, 0);
      // 真ん中ほど高く吹き上がる
      seed.push(random(), random(), angle, (1 - out / (r * 0.6)) * r);
      way.push(0, 0, 0);
    }
  };
  /** 沢の水が、口で巻き込む泡 */
  const pour = ({ x, z, dx, dz }: typeof INLET | (typeof INFLOWS)[number], level: number, count: number, pull: number) => {
    for (let i = 0; i < count; i++) {
      const across = (random() - 0.5) * 4.4;
      const along = 1 + random() * 3.5;
      from.push(x + dx * along - dz * across, level - 0.1, z + dz * along + dx * across, 1);
      seed.push(random(), random(), random() * Math.PI * 2, random());
      way.push(dx, dz, pull);
    }
  };
  SPRINGS.forEach(boil);
  pour(INLET, waterLevel, BUBBLES, 4.2);
  const clouds = [grains(from, seed, way, material)];
  [from, seed, way] = [[], [], []];
  LAKE_SPRINGS.forEach(boil);
  clouds.push(grains(from, seed, way, material));
  // 小川の始まりの、湧き水の溜まり
  [from, seed, way] = [[], [], []];
  for (const [s, n, r] of [[9, -2, 2.4], [15, 3.5, 1.8]] as const) boil([...BROOK.pointAt(s, n), r]);
  clouds.push(grains(from, seed, way, material));
  for (const inflow of INFLOWS) {
    [from, seed, way] = [[], [], []];
    pour(inflow, LAKE_LEVEL, BUBBLES / 3, 1.6);
    clouds.push(grains(from, seed, way, material));
  }

  // 滝は、落ち口の幅いっぱいに、高いほど深くまで泡を引き込む
  const white = (line: number, drop: number, density: number, long: number, mist: number) => {
    const [from, seed, way]: [number[], number[], number[]] = [[], [], []];
    const half = halfAt(line);
    for (let i = 0; i < half * 2 * density; i++) {
      const n = (random() * 2 - 1) * half * 0.92;
      const s = straight(line - 0.8 + random() * long, n);
      const [x, z] = pointAt(s, n);
      from.push(x, levelAt(s, n) - 0.1, z, 1);
      seed.push(random(), random(), random() * Math.PI * 2, random());
      way.push(...wayOf(s), 2 + drop * 0.75);
    }
    // 細かな泡が集まって白く煙る所は、大きくやわらかな粒で表す
    for (let i = 0; i < half * 2 * mist; i++) {
      const n = (random() * 2 - 1) * half * 0.85;
      const s = straight(line + random() * long, n);
      const [x, z] = pointAt(s, n);
      from.push(x, levelAt(s, n) - 0.8, z, 2);
      seed.push(random(), random(), random() * Math.PI * 2, random());
      way.push(...wayOf(line), 1.5 + drop * 0.7);
    }
    clouds.push(grains(from, seed, way, material));
  };
  for (const { to, drop } of FALLS) white(to, drop, FALL_BUBBLES, 3.5, FALL_MIST);
  for (const { at, drop, run } of STEPS) if (run) for (let s = at + 4; s < at + run; s += 7) white(s, drop * 0.3, RUN_BUBBLES, 6, 0.8);
  /** 水の上だけで見えるもの */
  const sprays = FALLS.map(({ to, drop }) => {
    const [from, seed, way]: [number[], number[], number[]] = [[], [], []];
    const half = halfAt(to);
    const throwing = (count: number, kind: number, long: number, high: number) => {
      for (let i = 0; i < half * 2 * count; i++) {
        const n = (random() * 2 - 1) * half * 0.95;
        const s = straight(to - 0.6 + random() * long, n);
        const [x, z] = pointAt(s, n);
        from.push(x, levelAt(s, n) + 0.05, z, kind);
        seed.push(random(), random(), random() * Math.PI * 2, random());
        way.push(...wayOf(s), high);
      }
    };
    throwing(SPRAY, 3, 1.6, Math.min(3.4, 1 + drop * 0.2));
    throwing(HAZE, 4, 3, Math.min(5, 1 + drop * 0.32));
    return grains(from, seed, way, material);
  });
  return {
    meshes: [...clouds, ...sprays] as unknown as readonly THREE.Mesh[],
    hide(at, above) {
      for (const c of clouds) c.visible = !above && c.geometry.boundingSphere!.distanceToPoint(at) < SIGHT;
      for (const c of sprays) c.visible = above && c.geometry.boundingSphere!.distanceToPoint(at) < SIGHT;
    },
  };
}

function grains(from: number[], seed: number[], way: number[], material: THREE.Material): THREE.Points {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(from.filter((_, i) => i % 4 !== 3), 3));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(from.filter((_, i) => i % 4 === 3), 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  geometry.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3));
  geometry.computeBoundingSphere();
  // 沈んだり流されたりする分
  geometry.boundingSphere!.radius += 12;
  const points = new THREE.Points(geometry, material);
  points.onBeforeRender = (renderer) => void ((material as THREE.ShaderMaterial).uniforms.uPixels!.value = renderer.domElement.height * 1.1);
  return points;
}

function createGrains(time: { value: number }, glow: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, uGlow: glow, uPixels: { value: 1 } },
    transparent: true, depthWrite: false, fog: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixels;
      attribute float aKind;
      attribute vec4 aSeed;
      attribute vec3 aWay; // 流される向きと、引き込まれる深さ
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
        } else if (aKind > 3.5) {
          // 霧。低く立ちのぼって薄れる
          at.y += aWay.z * t * (0.3 + 0.7 * aSeed.w);
          at.xz += aWay.xy * t * 4.0 * aSeed.y + vec2(sin(uTime * 0.7 + aSeed.z), cos(uTime * 0.6 + aSeed.z)) * 0.6;
          size = mix(1.6, 4.2, aSeed.x) * mix(0.6, 1.4, t);
          vAlpha = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.35, t) * 0.13;
        } else if (aKind > 2.5) {
          // 跳ね上がって落ちる、しぶきの粒
          t = fract(uTime * mix(1.0, 1.9, aSeed.y) + aSeed.x);
          at.y += aWay.z * (0.25 + 0.75 * aSeed.w * aSeed.w) * 4.0 * t * (1.0 - t);
          at.xz += (aWay.xy * 1.4 + vec2(cos(aSeed.z), sin(aSeed.z))) * t * (0.5 + aSeed.w * 1.3);
          size = mix(0.03, 0.13, aSeed.x * aSeed.x);
          vAlpha = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.8, t) * 0.85;
        } else if (aKind > 1.5) {
          // 白い雲。引き込まれながら広がり、薄れる
          at.y -= aWay.z * sin(3.14159 * pow(t, 0.7)) * (0.35 + 0.65 * aSeed.w);
          at.xz += aWay.xy * t * mix(3.0, 9.0, aSeed.y) + vec2(sin(uTime * 1.1 + aSeed.z), cos(uTime * 0.9 + aSeed.z)) * 0.4;
          size = mix(1.2, 3.4, aSeed.x) * mix(0.6, 1.5, t);
          vAlpha = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.3, t) * 0.34;
        } else {
          // 落ち込みで深く引き込まれ、流れに運ばれながら浮いて消える
          float sink = mix(0.8, aWay.z, aSeed.w * aSeed.w);
          at.y -= sink * sin(3.14159 * pow(t, 0.55)) ;
          at.xz += aWay.xy * t * mix(5.0, 11.0, aSeed.y) + vec2(sin(uTime * 3.0 + aSeed.z), cos(uTime * 2.6 + aSeed.z)) * 0.14;
          size = mix(0.025, 0.15, aSeed.x * aSeed.x * aSeed.x);
          vAlpha = smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.85, t) * 0.8;
        }
        vKind = aKind; vTint = aSeed.x;
        vec4 mvPosition = viewMatrix * vec4(at, 1.0);
        vAlpha *= smoothstep(${num(SIGHT)}, 30.0, length(mvPosition.xyz));
        // 目の前に来た雲は、画面を白く覆う前に薄める
        bool wide = aKind > 1.5 && (aKind < 2.5 || aKind > 3.5);
        if (wide) vAlpha *= smoothstep(1.5, 6.0, -mvPosition.z);
        gl_PointSize = clamp(uPixels * size / max(-mvPosition.z, 0.1), 1.0, wide ? 420.0 : 40.0);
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
        } else if (vKind > 2.5 && vKind < 3.5) {
          color = mix(vec3(0.72, 0.84, 0.88), vec3(1.0), vTint);
          alpha *= smoothstep(1.0, 0.4, r);
        } else if (vKind > 1.5) {
          color = vKind > 3.5 ? vec3(0.92, 0.97, 0.98) : vec3(0.72, 0.88, 0.88);
          alpha *= (1.0 - r) * (1.0 - r);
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
}
