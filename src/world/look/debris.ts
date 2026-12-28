import * as THREE from 'three';
import { cullDebris } from './debrisBatch';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONFIG } from '../../config';
import { patch } from '../../creatures/fish/light';
import { seeded } from '../layout';
import { hash, noise } from '../noise';
import type { Obstacles } from '../obstacles';
import type { Ground } from '../pond/ground';
import { halfAt, pointAt } from '../river/course';
import { LAKE_BOX, lakeInshore } from '../lake/shape';
import { FARM_BOX, farmInshore } from '../farm/shape';
import { MARSH_BOX, marshInshore } from '../marsh/shape';
import { BROOK, CANAL, DRAIN } from '../river/branches';
import { OUTLET } from '../river/outlet';
import { LENGTH } from '../river/plan';
import { floorHeight, nearPond, waterAt } from '../terrain';
import { groundAt } from './floor';
import { glowUniforms, LEVEL_HEAD, SCENE_LOOK, type Glow } from './ground';
import { borrow, giveReach, REACH_HEAD, thinning, type Bed, type Eye, type Reach } from './reach';

/** 池に置く数に対する、川に置く数 */
const RIVER_SHARE = 22;
const LAKE_SHARE = 3.6;
const OUTLET_SHARE = 1.1;
const BROOK_SHARE = 0.55;
const MARSH_SHARE = 1.5;
const FARM_SHARE = 0.5;
/** 落ちた物が留まれる、一番急な傾き */
const STEEPEST = 1.3;
const { reach } = CONFIG.view;
/** 描く数を場所で変えるための、区画の大きさ。池と川 */
const PLOT = 30;
const RIVER_PLOT = 42;

/** 水底に散らばる、小石、落ち葉、小枝、貝殻。絵だけでは平らに見える底に、近くで厚みを出す */
interface Bit {
  readonly at: THREE.Matrix4;
  readonly color: THREE.Color;
}

const sizeOf = ({ at }: Bit) => Math.hypot(at.elements[0]!, at.elements[1]!, at.elements[2]!);

const flat = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return g; };

/** これより小さい石（半径）は、粗い形で描く。距離で切り替えないので、近づいても形は変わらない */
const GRIT = 0.2;
/** 丸い小石。detail は面の細かさ */
function pebble(seed: number, detail: number): THREE.BufferGeometry {
  const g = mergeVertices(flat(new THREE.IcosahedronGeometry(1, detail)).deleteAttribute('normal'), 1e-4);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = 1 + 0.2 * noise(x * 1.3 + seed * 9, y * 1.3 + z, 300) + 0.08 * noise(z * 3 + seed, x * 3 - y, 301);
    p.setXYZ(i, x * r, y * r * 0.66, z * r * 0.82);
  }
  g.computeVertexNormals();
  return g;
}

/** 反り返った落ち葉。長さ 1 */
function leaf(seed: number): THREE.BufferGeometry {
  const [steps, across] = [8, 4];
  const [position, index]: [number[], number[]] = [[], []];
  const curl = 0.1 + 0.3 * hash(seed, 1, 310);
  const slim = 0.2 + 0.16 * hash(seed, 2, 310);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const half = slim * Math.sin(Math.PI * Math.min(1, 0.03 + t * 0.97) ** 0.85) + 0.006;
    for (let k = 0; k <= across; k++) {
      const s = (k / across) * 2 - 1;
      const edge = s * s;
      position.push(s * half, 0.05 + curl * (t - 0.45) ** 2 + edge * half * 0.55 * Math.sin(t * 5 + seed), t - 0.5);
      if (i < steps && k < across) {
        const a = i * (across + 1) + k;
        index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** 曲がった小枝。長さ 1 */
function twig(seed: number): THREE.BufferGeometry {
  const bend = (n: number) => (hash(seed, n, 320) - 0.5) * 0.3;
  const line = new THREE.CatmullRomCurve3([[0, 0, -0.5], [bend(1), 0.05 + bend(2) * 0.2, -0.15], [bend(3), 0.04, 0.2], [bend(4), 0.08 + Math.abs(bend(5)) * 0.4, 0.5]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const g = flat(new THREE.TubeGeometry(line, 9, 0.022, 5));
  // 先へ向かって細くする
  const p = g.getAttribute('position');
  const [v, core] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 6) / 9;
    v.fromBufferAttribute(p, i).sub(line.getPointAt(t, core)).multiplyScalar(t === 0 ? 0.35 : 1.1 - 0.85 * t).add(core);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** 二枚貝の殻。片側だけが、伏せるか仰向けになっている。長さ 1 */
function shell(): THREE.BufferGeometry {
  const g = flat(new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, x * (0.62 - 0.12 * z), y * 0.42 * (1 + 0.04 * Math.sin(Math.hypot(x, z + 0.3) * 60)), z);
  }
  g.computeVertexNormals();
  return g;
}

function bitMaterial(light: Glow, eye: Eye): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, glowUniforms(light), { uEye: eye });
    shader.vertexShader = `varying vec3 vAt;\nvarying vec3 vUp;\nvarying vec3 vOwn;\n${LEVEL_HEAD}\n${REACH_HEAD}\n${patch(shader.vertexShader, [
      ['#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= standing(); vAt = (instanceMatrix * vec4(transformed, 1.0)).xyz; vUp = normalize(mat3(instanceMatrix) * normal); vOwn = position; vLevel = waterAt(vAt.xz);'],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\nvarying vec3 vOwn;\n${SCENE_LOOK}`],
      ['#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float mottle = noise(vOwn.xz * 9.0 + vOwn.y * 7.0 + vColor.r * 40.0), fine = noise(vOwn.xz * 31.0 + vOwn.y * 19.0);
        diffuseColor.rgb *= mix(0.68, 1.25, mottle * 0.6 + fine * 0.4);
        float silt = smoothstep(0.55, 0.95, normalize(vUp).y + (mottle - 0.5) * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.165, 0.10), silt * 0.38);`],
      ['#include <aomap_fragment>', 'reflectedLight.directDiffuse *= sunWeb(vAt);'],
    ]);
  };
  material.customProgramCacheKey = () => 'debris';
  return material;
}

export function createDebris({ eye, ...light }: Glow & { readonly eye: Eye }, obstacles: Obstacles): Bed[] {
  const random = seeded(55);
  const material = bitMaterial(light, eye);
  const o = new THREE.Object3D();
  const up = new THREE.Vector3();
  const tilt = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  /** 底の傾きに沿わせて置く */
  const lay = (x: number, z: number, size: THREE.Vector3, sink: number, lean: number): THREE.Matrix4 => {
    const e = 0.4;
    up.set(floorHeight(x - e, z) - floorHeight(x + e, z), 2 * e, floorHeight(x, z - e) - floorHeight(x, z + e)).normalize();
    up.x += (random() - 0.5) * lean;
    up.z += (random() - 0.5) * lean;
    tilt.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, up.normalize());
    turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, random() * Math.PI * 2);
    o.position.set(x, floorHeight(x, z) + sink, z);
    o.quaternion.copy(tilt).multiply(turn);
    o.scale.copy(size);
    o.updateMatrix();
    return o.matrix.clone();
  };
  const pick = (colors: readonly number[]) => new THREE.Color(colors[Math.floor(random() * colors.length)]!).multiplyScalar(0.75 + 0.5 * random());
  /** 合う場所を探して散らす。chance は、そこに置く割合 */
  const scatter = (count: number, chance: (g: Ground) => number, make: (x: number, z: number) => Bit): Bit[] => {
    const bits: Bit[] = [];
    const drop = (many: number, spot: () => readonly [number, number]) => {
      const goal = bits.length + many;
      for (let i = 0; i < many * 7 && bits.length < goal; i++) {
        const [x, z] = spot();
        const floor = floorHeight(x, z);
        if (floor > waterAt(x, z) - 0.4 || random() > chance(groundAt(x, z, floor))) continue;
        if (obstacles.solidDistance(x, floor + 0.1, z) < 0.15) continue;
        // 滝の壁やえぐれた岸のような、急な面には留まらない
        if (Math.hypot(floorHeight(x + 0.4, z) - floorHeight(x - 0.4, z), floorHeight(x, z + 0.4) - floorHeight(x, z - 0.4)) > 0.8 * STEEPEST) continue;
        bits.push(make(x, z));
      }
    };
    drop(count, () => [-60 + random() * 122, -58 + random() * 116]);
    // 川は池の何倍も広いので、同じ混み具合になる数を置く
    drop(count * RIVER_SHARE, () => {
      const s = 4 + random() * (LENGTH - 24);
      return pointAt(s, (random() * 2 - 1) * halfAt(s));
    });
    for (const [share, course] of [[OUTLET_SHARE, OUTLET], [BROOK_SHARE, BROOK], [FARM_SHARE * 0.4, CANAL], [FARM_SHARE * 0.3, DRAIN]] as const) {
      drop(count * share, () => {
        const s = random() * course.plan.length;
        return course.pointAt(s, (random() * 2 - 1) * course.halfAt(s));
      });
    }
    for (const [share, box, inshore] of [[MARSH_SHARE, MARSH_BOX, marshInshore], [FARM_SHARE, FARM_BOX, farmInshore]] as const) {
      drop(count * share, () => {
        const [x, z] = [box.minX + random() * (box.maxX - box.minX), box.minZ + random() * (box.maxZ - box.minZ)];
        return inshore(x, z) > 0 ? [x, z] : [0, 1e4];
      });
    }
    // 湖では、目の届く浅い所に多く、沖の深みにはまばらに置く
    drop(count * LAKE_SHARE, () => {
      const [x, z] = [LAKE_BOX.minX + random() * (LAKE_BOX.maxX - LAKE_BOX.minX), LAKE_BOX.minZ + random() * (LAKE_BOX.maxZ - LAKE_BOX.minZ)];
      const d = lakeInshore(x, z);
      return d > 0 && random() < Math.max(0.35, 1 - d / 60) ? [x, z] : [0, 1e4];
    });
    return bits;
  };
  const stones = scatter(3000, (g) => g.gravel * 0.9 + g.sand * 0.07 + g.mud * 0.03, (x, z) => {
    const r = 0.1 + 0.42 * random() ** 3.2;
    return { at: lay(x, z, new THREE.Vector3(r, r, r), r * 0.18, 0.5), color: pick([0x8c8a80, 0x6f6a5c, 0xa89a80, 0x5c5f5c, 0xc2b8a4, 0x8a6a52]) };
  });
  const leaves = scatter(3200, (g) => g.litter * 1.1 + 0.035, (x, z) => {
    const r = 0.4 + 0.5 * random();
    return { at: lay(x, z, new THREE.Vector3(r, r, r), 0.04, 0.3), color: pick([0x72522c, 0x5a4026, 0x43331f, 0x8a6a36, 0x684c2e, 0x7a4426, 0x504a2c]) };
  });
  const twigs = scatter(520, (g) => g.litter * 0.8 + 0.05, (x, z) => {
    const r = 1.6 + 3.4 * random() ** 2;
    return { at: lay(x, z, new THREE.Vector3(r, r, r), 0.03, 0.35), color: pick([0x5a4630, 0x42342a, 0x7a6448]) };
  });
  const shells = scatter(90, (g) => g.sand * 0.6 + g.mud * 0.25, (x, z) => {
    const r = 0.55 + 0.6 * random();
    const cup = random() < 0.4 ? -1 : 1;
    return { at: lay(x, z, new THREE.Vector3(r, r * cup, r), cup < 0 ? 0.1 * r : -0.02, 0.5), color: pick(cup < 0 ? [0xd8d6cc, 0xc4c8c8] : [0x5a5640, 0x3f3c30, 0x787058]) };
  });
  const bed = (shapes: readonly THREE.BufferGeometry[], bits: readonly Bit[], reach: Reach): Bed => {
    const plots = new Map<string, Bit[]>();
    for (const bit of bits) {
      const { 12: x, 14: z } = bit.at.elements;
      const inPond = nearPond(x!, z!) && x! < 70;
      const size = inPond ? PLOT : RIVER_PLOT;
      const [px, pz] = [Math.floor(x! / size), Math.floor(z! / size)];
      // 川では、一つの区画に一種類の形だけを使い、描く回数を抑える
      const key = `${px} ${pz} ${inPond ? Math.floor(random() * shapes.length) : Math.abs(px * 5 + pz * 3) % shapes.length} ${inPond}`;
      const plot = plots.get(key);
      if (plot) plot.push(bit);
      else plots.set(key, [bit]);
    }
    const meshes = [...plots].map(([key, list]) => {
      const mesh = new THREE.InstancedMesh(borrow(shapes[Number(key.split(' ')[2])]!), material, list.length);
      // 大きいものほど遠くまで残す
      list.sort((a, b) => sizeOf(b) - sizeOf(a));
      list.forEach((bit, i) => {
        mesh.setMatrixAt(i, bit.at);
        mesh.setColorAt(i, bit.color);
      });
      mesh.computeBoundingSphere();
      giveReach(mesh, reach);
      cullDebris(mesh, eye.value);
      mesh.receiveShadow = true;
      return mesh;
    });
    return thinning(meshes, reach);
  };
  const pebbles = (detail: number) => [1, 2, 3].map((seed) => pebble(seed, detail));
  return [
    bed(pebbles(2), stones.filter((s) => sizeOf(s) >= GRIT), reach.stones), bed(pebbles(1), stones.filter((s) => sizeOf(s) < GRIT), reach.grit),
    bed([1, 2, 3, 4].map(leaf), leaves, reach.leaves), bed([1, 2, 3].map(twig), twigs, reach.twigs), bed([shell()], shells, reach.shells),
  ];
}
