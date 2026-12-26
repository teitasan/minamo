import * as THREE from 'three';
import { checkInstances } from './culling';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { num } from '../../creatures/fish/glsl';
import { patch } from '../../creatures/fish/light';
import { seeded, type Rock } from '../layout';
import { floorHeight } from '../terrain';
import { LEVEL_HEAD, SCENE_LOOK, sceneUniforms, type Glow } from './ground';
import { borrow } from './reach';
import { LAYER, type Surfaces } from './surfaces';

/** 岩の形の種類。割れて角のある岩と、流れに丸められた岩 */
const SHAPES = 7;
const SIZE = 9;

/** 球を平らな面で何度も削ぎ、角を少し丸めた岩。当たり判定の楕円体から大きく外れないようにする */
function boulder(seed: number, slab: boolean, detail: number): THREE.BufferGeometry {
  const random = seeded(seed * 97 + 5);
  const rounded = !slab && seed % 3 === 2;
  const cuts = Array.from({ length: rounded ? 9 : 15 }, () => {
    const n = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    return { n, at: rounded ? 0.9 + random() * 0.1 : 0.74 + random() * 0.22 };
  });
  if (slab) {
    // 層に沿って割れた板。上下は平らで、まわりは切り立つ
    cuts.length = 0;
    cuts.push({ n: new THREE.Vector3(0.05, 1, 0.03).normalize(), at: 0.8 }, { n: new THREE.Vector3(0.04, -1, -0.05).normalize(), at: 0.8 });
    for (let i = 0; i < 8; i++) {
      const a = (i + (random() - 0.5) * 0.7) * 0.785;
      cuts.push({ n: new THREE.Vector3(Math.cos(a), (random() - 0.5) * 0.5, Math.sin(a)).normalize(), at: 0.84 + random() * 0.14 });
    }
  }
  const waves = Array.from({ length: 14 }, (_, i) => {
    const f = 1.6 * 1.32 ** i;
    return { n: new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar(f), shift: random() * 6.28, size: 0.075 / f ** 0.95 };
  });
  const geometry = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'), 1e-4);
  const position = geometry.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).normalize();
    // 面で削いだ所までの距離。角は丸める
    let r = slab ? 1.16 : 1.05;
    for (const { n, at } of cuts) {
      const facing = v.dot(n);
      if (facing <= 0.05) continue;
      const cut = at / facing;
      const k = rounded ? 0.16 : 0.055;
      const h = THREE.MathUtils.clamp(0.5 + (r - cut) / (2 * k), 0, 1);
      r = THREE.MathUtils.lerp(r, cut, h) - k * h * (1 - h);
    }
    for (const { n, shift, size } of waves) r += Math.sin(v.dot(n) * 3 + shift) * size;
    v.multiplyScalar(THREE.MathUtils.clamp(r, 0.72, slab ? 1.13 : 1.07));
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function createRockMaterial(surfaces: Surfaces, light: Glow): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sceneUniforms(surfaces, light));
    // 大きさの違う岩でも肌の細かさが揃うよう、絵は世界の位置から貼る。aRock は（埋もれる高さ, 色の違い, 苔の多さ）
    shader.vertexShader = `attribute vec3 aRock;\nvarying vec3 vRock;\nvarying vec3 vAt;\nvarying vec3 vUp;\n${LEVEL_HEAD}\n${patch(shader.vertexShader, [
      ['#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vRock = aRock;
        vAt = (instanceMatrix * vec4(position, 1.0)).xyz;
        vLevel = waterAt(vAt.xz);
        vec3 stretch = vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz));
        vUp = normalize(mat3(instanceMatrix) * (normal / stretch));`],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\nvarying vec3 vRock;\n${SCENE_LOOK}`],
      ['#include <map_fragment>', /* glsl */ `
        vec3 up = normalize(vUp);
        vec3 facing = threeWays(up, 5.0);
        vec3 p = vAt / 7.0 + vRock.y * 3.7;
        vec3 dx = dFdx(p), dy = dFdy(p), push = vec3(0.0);
        Skin skin = Skin(vec3(0.0), 0.0, vec2(0.0), 0.0, 0.0);
        if (facing.y > 0.0) { Skin s = skinAt(p.xz, dx.xz, dy.xz, ${LAYER.rock}.0); skin = weigh(s, facing.y, skin); push += vec3(s.lean.x, 0.0, s.lean.y) * facing.y; }
        if (facing.x > 0.0) { Skin s = skinAt(p.zy, dx.zy, dy.zy, ${LAYER.rock}.0); skin = weigh(s, facing.x, skin); push += vec3(0.0, s.lean.y, s.lean.x) * facing.x; }
        if (facing.z > 0.0) { Skin s = skinAt(p.xy, dx.xy, dy.xy, ${LAYER.rock}.0); skin = weigh(s, facing.z, skin); push += vec3(s.lean, 0.0) * facing.z; }
        vec3 coat = skin.color;
        float high = skin.high, hollow = skin.hollow;
        float patchy = cloud(vAt.xz * 0.6 + vAt.y * 0.4), tiny = noise(vAt.xz * 3.1 + vAt.y * 2.0);
        coat *= mix(vec3(0.78, 0.8, 0.8), vec3(1.2, 1.12, 1.0), fract(vRock.y * 7.13)) * mix(0.8, 1.15, patchy);
        // 上を向いた面に、細かな泥が降り積もり、藻が生える。くぼみほど厚い
        float top = smoothstep(0.35, 0.85, up.y + (patchy - 0.5) * 0.7 + (0.5 - high) * 0.5);
        float moss = smoothstep(0.42, 0.72, up.y * 0.45 + patchy * 0.75 + vRock.z * 0.35 - 0.15) * smoothstep(-0.2, 0.3, up.y);
        coat = mix(coat, mix(vec3(0.15, 0.13, 0.08), vec3(0.22, 0.19, 0.12), tiny), top * 0.72);
        coat = mix(coat, mix(vec3(0.045, 0.075, 0.018), vec3(0.14, 0.19, 0.05), tiny * 0.6 + 0.4 * high), moss * 0.85);
        float soft = max(top * 0.7, moss * 0.8);
        // 底に触れる所は、暗く、泥をかぶる
        float foot = smoothstep(0.0, 1.5, vAt.y - vRock.x + (patchy - 0.5) * 0.8);
        coat = mix(vec3(0.125, 0.105, 0.065), coat, mix(0.45, 1.0, foot)) * mix(0.42, 1.0, foot) * mix(0.62, 1.0, smoothstep(-0.7, 0.3, up.y));
        diffuseColor.rgb = coat * mix(hollow, 1.0, 0.45);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.82, 0.97, soft);'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 fuzz = (vec3(noise(vAt.zy * 7.0), noise(vAt.xz * 7.0), noise(vAt.xy * 7.0)) - 0.5) * moss * 1.1;
          vec3 raised = normalize(up - push * mix(1.25, 0.35, soft) + fuzz);
          normal = normalize((viewMatrix * vec4(raised, 0.0)).xyz);
        }`],
      ['#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= mix(hollow, 1.0, soft * 0.6) * mix(${num(0.5)}, 1.0, foot);\nreflectedLight.directDiffuse *= sunWeb(vAt);`],
    ]);
  };
  material.customProgramCacheKey = () => 'rock';
  return material;
}

/** 遠くの岩を描かずに済むよう、区画ごとにまとめる。小さな石は、粗い形で足りる */
const PLOT = 60;
const SMALL = 1.7;

export function createRocks(rocks: readonly Rock[], surfaces: Surfaces, light: Glow): THREE.InstancedMesh[] {
  const material = createRockMaterial(surfaces, light);
  const random = seeded(31);
  const o = new THREE.Object3D();
  const groups = new Map<string, { rock: Rock; pick: number }[]>();
  for (const rock of rocks) {
    const pick = random();
    const [x, , z] = rock.center;
    const [rx, ry, rz] = rock.radii;
    const shape = ry < 0.4 * Math.min(rx, rz * 1.4) ? SHAPES : Math.floor(random() * SHAPES);
    const key = `${Math.floor(x / PLOT)} ${Math.floor(z / PLOT)} ${shape} ${Math.max(rx, rz) < SMALL ? 1 : 0}`;
    groups.set(key, [...(groups.get(key) ?? []), { rock, pick }]);
  }
  const shapes = [SIZE, 5].map((detail) => Array.from({ length: SHAPES + 1 }, (_, i) => boulder(i, i === SHAPES, detail)));
  return [...groups].map(([key, list]) => {
    const [, , shape, small] = key.split(' ').map(Number);
    const geometry = borrow(shapes[small!]![shape!]!);
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    const looks = new Float32Array(list.length * 3);
    list.forEach(({ rock, pick }, i) => {
      o.position.set(...rock.center);
      o.scale.set(...rock.radii);
      o.rotation.set(0, rock.yaw, 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      const [x, , z] = rock.center;
      looks.set([floorHeight(x, z), pick, (pick * 5.7) % 1], i * 3);
    });
    geometry.setAttribute('aRock', new THREE.InstancedBufferAttribute(looks, 3));
    mesh.computeBoundingSphere();
    checkInstances(mesh);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
}
