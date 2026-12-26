import * as THREE from 'three';
import { CONFIG } from '../../config';
import { patch } from '../../creatures/fish/light';
import { seeded } from '../layout';
import { inshore } from '../pond/shape';
import { floorHeight } from '../terrain';
import { glowUniforms, NEAR_FADE, SCENE_LOOK } from './ground';
import { PART_HEAD } from './part';
import { LAND_SIGHT, WATER_SIGHT } from './optics';
import type { PlantUniforms } from './plants';
import type { Bed } from './reach';

const { waterLevel } = CONFIG.world;

interface Pad {
  /** 水面での位置と半径 */
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly yaw: number;
  /** 0 が古い葉、1 が若い赤い葉 */
  readonly young: number;
  /** 水底の根元 */
  readonly from: readonly [x: number, y: number, z: number];
}

/** スイレンの株。入り江の奥に集まり、川への口や岬の陰にも少しある。x, z, 葉の数, 広がり */
const CROWNS = [
  [30, -40, 15, 6], [38, -44, 16, 6.5], [44.5, -38, 14, 5.5], [36, -35.5, 13, 5.5], [43, -30, 13, 5], [29, -48, 12, 5], [49, -33, 9, 4], [36.5, -50, 10, 4.5],
  [32, -30, 9, 4.5], [42, -23.5, 9, 4], [24.5, -44.5, 9, 4.5],
  [36, 24, 10, 4.5], [31.5, 30, 9, 4.5], [-41, 34, 8, 4],
] as const;

function placePads(): Pad[] {
  const random = seeded(77);
  const pads: Pad[] = [];
  for (const [cx, cz, count, spread] of CROWNS) {
    const crown: Pad[] = [];
    for (let i = 0; i < count * 14 && crown.length < count; i++) {
      const angle = random() * Math.PI * 2;
      const out = Math.sqrt(random()) * spread;
      const [x, z] = [cx + Math.cos(angle) * out, cz + Math.sin(angle) * out];
      const young = random() < 0.2 ? 0.5 + random() * 0.5 : random() * 0.25;
      const r = (0.95 + 0.95 * random()) * (1 - young * 0.4);
      if (floorHeight(x, z) > waterLevel - 2 || inshore(x, z) < 1.2) continue;
      // 葉どうしは少し重なってよいが、覆いつくして光を遮りきらないようにする
      if (pads.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r + r) * 0.84)) continue;
      const [fx, fz] = [cx + (random() - 0.5) * 1.6, cz + (random() - 0.5) * 1.6];
      const pad = { x, z, r, yaw: random() * Math.PI * 2, young, from: [fx, floorHeight(fx, fz) - 0.1, fz] as const };
      crown.push(pad);
      pads.push(pad);
    }
  }
  return pads;
}

/** 切れ込みのある丸い葉。縁はわずかに反り返る。半径 1 */
function padGeometry(): THREE.BufferGeometry {
  const [around, rings] = [44, 6];
  const [position, normal, index]: [number[], number[], number[]] = [[], [], []];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    for (let k = 0; k <= around; k++) {
      // 切れ込みは、付け根から縁まで細く開く
      const a = 0.09 + (k / around) * (Math.PI * 2 - 0.18);
      const wavy = 1 + 0.022 * Math.sin(a * 9) + 0.015 * Math.sin(a * 17 + 1);
      const rim = Math.max(0, t - 0.82) / 0.18;
      position.push(Math.sin(a) * t * wavy, 0.035 * rim * rim * (0.6 + 0.6 * Math.sin(a * 4 + 1)) + 0.012 * Math.sin(a * 6) * t, Math.cos(a) * t * wavy);
      normal.push(0, 1, 0);
      if (j < rings && k < around) {
        const p = j * (around + 1) + k;
        index.push(p, p + around + 1, p + 1, p + 1, p + around + 1, p + around + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** 葉の浮き沈み。葉と茎の先が、同じ式で動く。uLift は、水面の手前に見せるための高さの差 */
const BOB = /* glsl */ `
uniform float uLift;
vec3 bob(vec3 at, float t) {
  return vec3(sin(t * 0.5 + at.x * 0.3) * 0.07, uLift + sin(t * 0.9 + at.x * 0.8 + at.z * 0.6) * 0.025, cos(t * 0.42 + at.z * 0.3) * 0.07);
}`;

type Lift = { value: number };

function padMaterial(uniforms: PlantUniforms, lift: Lift): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, glowUniforms(uniforms), { uLift: lift });
    shader.vertexShader = `uniform float uTime;\nattribute vec2 aPad;\nvarying vec2 vPad;\nvarying vec2 vLook;\nvarying vec3 vAt;\nvarying vec3 vUp;\nvarying float vLevel;\n${BOB}\n${patch(shader.vertexShader, [
      ['#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vPad = position.xz; vLook = aPad;
        vec3 centre = instanceMatrix[3].xyz, lift = bob(centre, uTime);
        // 波に合わせて傾く
        lift.y += dot(vec2(cos(uTime * 0.9 + centre.x * 0.8), sin(uTime * 0.7 + centre.z * 0.7)) * 0.022, position.xz);
        transformed += transpose(mat3(instanceMatrix)) * lift / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
        vAt = (instanceMatrix * vec4(position, 1.0)).xyz + lift; vUp = vec3(0.0, 1.0, 0.0); vLevel = ${waterLevel.toFixed(1)};`],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\nvarying vec2 vPad;\nvarying vec2 vLook;\n${SCENE_LOOK}`],
      ['#include <map_fragment>', /* glsl */ `
        float out_ = length(vPad), turn = atan(vPad.x, vPad.y);
        // 付け根から縁へ、枝分かれしながら広がる葉脈
        float spokes = turn * 11.0 / 3.14159;
        float line = abs(fract(spokes) - 0.5) * 2.0;
        float reach = smoothstep(0.25, 0.95, out_);
        float vein = 1.0 - smoothstep(0.0, 0.16 / max(out_, 0.18) * 0.55 + 0.04, abs(line - reach * 0.52));
        float net = smoothstep(0.62, 0.95, noise(vPad * 17.0)) * 0.35;
        vein = max(vein * smoothstep(1.02, 0.6, out_), net * 0.6);
        float blotch = cloud(vPad * 2.2 + vLook.y * 9.0), fine = noise(vPad * 26.0 + vLook.y * 5.0);
        bool below = !gl_FrontFacing;
        vec3 topSide = mix(mix(vec3(0.055, 0.13, 0.022), vec3(0.12, 0.21, 0.045), blotch), vec3(0.20, 0.055, 0.03), vLook.x * 0.8);
        topSide = mix(topSide, topSide * 1.6 + 0.01, vein * 0.5);
        // 葉の裏は赤紫。虫食いや枯れの斑もある
        vec3 under = mix(mix(vec3(0.20, 0.045, 0.05), vec3(0.30, 0.115, 0.06), blotch), vec3(0.34, 0.05, 0.05), vLook.x);
        under = mix(under, under * 0.42, vein);
        vec3 coat = below ? under : topSide;
        float decay = smoothstep(0.66, 0.78, cloud(vPad * 1.6 + vLook.y * 23.0) + out_ * 0.12) * (1.0 - vLook.x);
        coat = mix(coat, vec3(0.20, 0.145, 0.05) * mix(0.7, 1.2, fine), decay * 0.8);
        if (cloud(vPad * 3.4 + vLook.y * 31.0) > 0.79) discard;
        diffuseColor.rgb = coat * mix(0.82, 1.15, fine);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = below ? 0.75 : 0.32;'],
      ['#include <emissivemap_fragment>', /* glsl */ `
        // 波の返す光が、葉の裏で揺れる
        totalEmissiveRadiance += below ? diffuseColor.rgb * causticsAt(vAt.xz * 0.8 + 3.0, uTime * 0.8) * 0.5 * uGlow : vec3(0.0);`],
      ['#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // 日の光が葉を透け、葉脈だけが暗く残る
          float through = below ? saturate(dot(vec3(0.0, 1.0, 0.0), inverseTransformDirection(directLight.direction, viewMatrix))) : 0.0;
          vec3 lamp = mix(vec3(0.34, 0.42, 0.05), vec3(0.55, 0.12, 0.05), clamp(vLook.x + (0.55 - blotch) * 0.9, 0.0, 1.0));
          reflectedLight.directDiffuse += directionalLights[0].color * through * BRDF_Lambert(lamp) * (1.0 - vein * 0.72) * (1.0 - decay * 0.5) * 1.5;
        #endif`],
    ]);
  };
  material.customProgramCacheKey = () => 'lily-pad';
  return material;
}

/** 茎の材質。根元と葉の位置を結ぶ、たわんだ線に沿わせる */
const STALK_PLACE = /* glsl */ `
  #include <begin_vertex>
  {
    float t = position.y;
    vec3 from = aFrom, to = aTo + bob(aTo, uTime);
    // 根元からまっすぐ立ち上がり、葉に近づくほど横へ寄る
    float s = t * t * (1.6 - 0.6 * t);
    vec3 at = vec3(mix(from.x, to.x, s), mix(from.y, to.y, t), mix(from.z, to.z, s));
    float free = sin(t * 3.14159);
    at.xz += vec2(sin(uTime * 0.5 + aFrom.x + t * 3.0), cos(uTime * 0.41 + aFrom.z + t * 2.6)) * 0.22 * free;
    at.xz += (vec2(fract(aTo.x * 7.3), fract(aTo.z * 5.1)) - 0.5) * 2.2 * free;
    at.xz += parting(at, fract(aTo.x * 3.7)) * 0.73 * free;
    transformed = at + vec3(position.x, 0.0, position.z) * mix(1.25, 0.8, t);
    vAt = transformed;
  }`;

function stalkMaterials(uniforms: PlantUniforms, lift: Lift): readonly [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial] {
  const shared = { ...glowUniforms(uniforms), uLift: lift, uMover: uniforms.mover.at, uPace: uniforms.mover.pace, uHeading: uniforms.mover.heading };
  const head = `uniform float uTime;\n${PART_HEAD}attribute vec3 aFrom;\nattribute vec3 aTo;\nvarying vec3 vAt;\n${BOB}\n`;
  const look = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  look.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = `${head}varying vec3 vUp;\nvarying float vLevel;\nvarying float vRise;\n${patch(shader.vertexShader, [['#include <begin_vertex>', `${STALK_PLACE}\nvUp = normal; vRise = position.y; vLevel = ${waterLevel.toFixed(1)};`]])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\nvarying float vRise;\n${SCENE_LOOK}`],
      ['#include <map_fragment>', /* glsl */ `
        ${NEAR_FADE}
        vec3 coat = mix(vec3(0.085, 0.075, 0.03), mix(vec3(0.21, 0.23, 0.06), vec3(0.30, 0.13, 0.05), smoothstep(0.6, 1.0, vRise)), smoothstep(0.0, 0.55, vRise));
        float fur = cloud(vec2(vAt.y * 2.4, vAt.x * 3.0));
        diffuseColor.rgb = mix(coat, vec3(0.10, 0.095, 0.045), smoothstep(0.5, 0.72, fur) * 0.7 * (1.0 - vRise * 0.7));`],
      ['#include <aomap_fragment>', 'reflectedLight.directDiffuse *= sunWeb(vAt);'],
    ]);
  };
  look.customProgramCacheKey = () => 'lily-stalk';
  const shade = new THREE.MeshDepthMaterial();
  shade.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = `${head}${patch(shader.vertexShader, [['#include <begin_vertex>', STALK_PLACE]])}`;
  };
  shade.customProgramCacheKey = () => 'lily-stalk-shade';
  return [look, shade];
}

/** 花。重なり合う細い花びらと、黄色いしべ。半径 1 */
function flowerGeometry(): THREE.BufferGeometry {
  const [position, normal, color, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  const petal = (a: number, open: number, long: number, wide: number, tint: THREE.Color) => {
    const first = position.length / 3;
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const [out, up] = [long * Math.cos(open) * t, long * (Math.sin(open) * t + 0.18 * t * t)];
      const w = wide * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.7;
      for (const s of [-1, 0, 1]) {
        const lift = 0.35 * wide * Math.abs(s);
        position.push(Math.sin(a) * out + Math.cos(a) * w * s, up + lift, Math.cos(a) * out - Math.sin(a) * w * s);
        normal.push(-Math.sin(a) * 0.5 - Math.cos(a) * s * 0.3, 0.8, -Math.cos(a) * 0.5 + Math.sin(a) * s * 0.3);
        const c = tint.clone().lerp(new THREE.Color(0xffffff), 0.35 + 0.5 * t);
        color.push(c.r, c.g, c.b);
      }
      if (i < 5) for (const k of [0, 1]) index.push(first + i * 3 + k, first + i * 3 + k + 1, first + i * 3 + k + 3, first + i * 3 + k + 1, first + i * 3 + k + 4, first + i * 3 + k + 3);
    }
  };
  const [pink, yellow] = [new THREE.Color(0xe79ab8), new THREE.Color(0xf0b429)];
  for (let ring = 0; ring < 4; ring++) for (let k = 0; k < 8; k++) petal(((k + ring * 0.5) / 8) * Math.PI * 2, 0.22 + ring * 0.32, 1 - ring * 0.13, 0.2 - ring * 0.02, pink);
  for (let k = 0; k < 14; k++) petal((k / 14) * Math.PI * 2, 0.95 + 0.2 * (k % 3), 0.42, 0.045, yellow);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

/** 水面を覆う葉のすき間を、池の広さ（span 四方）の絵にする。開けた所が 1 */
function drawCanopy(pads: readonly Pad[], span: number): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size).fill(255);
  for (const { x, z, r } of pads) {
    const [cx, cz, reach] = [(x / span + 0.5) * size, (z / span + 0.5) * size, (r / span) * size];
    for (let j = Math.floor(cz - reach); j <= cz + reach; j++) {
      for (let i = Math.floor(cx - reach); i <= cx + reach; i++) if (Math.hypot(i - cx, j - cz) < reach) data[j * size + i] = 0;
    }
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createLilies(uniforms: PlantUniforms, span: number): Bed & { readonly canopy: THREE.Texture } {
  const pads = placePads();
  const lift: Lift = { value: 0 };
  const random = seeded(78);
  const o = new THREE.Object3D();
  const leaf = padGeometry();
  const leaves = new THREE.InstancedMesh(leaf, padMaterial(uniforms, lift), pads.length);
  const looks = new Float32Array(pads.length * 2);
  // 茎は細い筒。y が 0〜1
  const tube = new THREE.CylinderGeometry(0.075, 0.075, 1, 6, 16, true).translate(0, 0.5, 0);
  const [look, shade] = stalkMaterials(uniforms, lift);
  const stalks = new THREE.InstancedMesh(tube, look, pads.length);
  const [from, to] = [new Float32Array(pads.length * 3), new Float32Array(pads.length * 3)];
  pads.forEach((p, i) => {
    const y = waterLevel + 0.03 + random() * 0.05;
    o.position.set(p.x, y, p.z);
    o.rotation.set((random() - 0.5) * 0.05, p.yaw, (random() - 0.5) * 0.05);
    o.scale.setScalar(p.r);
    o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix);
    looks.set([p.young, random()], i * 2);
    stalks.setMatrixAt(i, new THREE.Matrix4());
    from.set(p.from, i * 3);
    to.set([p.x, y - 0.02, p.z], i * 3);
  });
  leaf.setAttribute('aPad', new THREE.InstancedBufferAttribute(looks, 2));
  tube.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 3));
  tube.setAttribute('aTo', new THREE.InstancedBufferAttribute(to, 3));
  stalks.customDepthMaterial = shade;
  leaves.castShadow = stalks.castShadow = stalks.receiveShadow = true;
  stalks.frustumCulled = false;
  leaves.computeBoundingSphere();

  const blooms = pads.filter((_, i) => i % 13 === 4);
  const flowers = new THREE.InstancedMesh(flowerGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }), blooms.length);
  blooms.forEach((p, i) => {
    o.position.set(p.x + p.r * 1.15, waterLevel + 0.05, p.z + p.r * 0.4);
    o.rotation.set(0, p.yaw, 0);
    o.scale.setScalar(0.62 + 0.2 * random());
    o.updateMatrix();
    flowers.setMatrixAt(i, o.matrix);
  });
  flowers.castShadow = true;
  flowers.computeBoundingSphere();
  return {
    meshes: [leaves, stalks, flowers],
    canopy: drawCanopy(pads, span),
    hide(at, above) {
      const away = leaves.boundingSphere!.distanceToPoint(at);
      leaves.visible = flowers.visible = away < (above ? LAND_SIGHT : WATER_SIGHT);
      stalks.visible = away < 120;
      // 下から見るときは水面のすぐ下、上から見るときはすぐ上に置き、水面に隠れないようにする
      lift.value = above ? 0 : -0.12;
    },
  };
}

