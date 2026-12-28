import * as THREE from 'three';
import { clamp01, fbm, mix, smooth } from '../noise';
import type { Obstacles } from '../obstacles';
import { pondGround, type Ground } from '../pond/ground';
import { lakeGround } from '../lake/ground';
import { lakeInshore, lakeShare } from '../lake/shape';
import { farmGround } from '../farm/ground';
import { farmShare } from '../farm/shape';
import { marshGround } from '../marsh/ground';
import { marshInshore, marshShare } from '../marsh/shape';
import { tideGround } from '../estuary/ground';
import { seaInshore, seaShare } from '../estuary/sea';
import { halfAt, tideAt } from '../river/course';
import { mouthBare, mouthGround, mouthShare } from '../pond/mouth';
import { CELL, riverAt, SIDE, shown, spotOf, TILE, type Tile } from '../river/map';
import { floorHeight, nearPond, POND_CELL, waterAt } from '../terrain';

/** 池の側の網目が終わる x と z */
const SEAM = 80;
const POND_EDGE = 62.5;

const BARE: Ground = { sand: 0, gravel: 0, mud: 1, rock: 0, litter: 0, algae: 0 };

/**
 * 川の底の質。流れの速い所にはれきが残り、緩い所に砂、よどむ岸ぎわに泥がたまる。
 * 渓流は岩盤と大きなれき、下流は砂と泥が多い
 */
function riverGround(x: number, z: number, floor: number, slope: number): Ground {
  const at = riverAt(x, z);
  if (!at) return BARE;
  const { course: { shareAt, halfAt, barAt, fallAt, outAt, upperAt }, s, n } = at;
  const [steep, mid, low] = shareAt(s);
  // 上流の底も、岩盤と大きなれきが多い
  const ravine = steep + 0.45 * upperAt(s);
  const patch = fbm(x * 0.14, z * 0.14, 3, 80);
  const broad = fbm(x * 0.05, z * 0.05, 2, 81);
  const half = halfAt(s);
  const out = outAt(s, n);
  const deep = waterAt(x, z) - floor;
  const swift = out < 0 ? smooth(2.2, 6, at.speed) : 0;
  /** 川の中で、水面の上に出ている所。中州 */
  const isle = out < 0 ? smooth(2.5, -0.3, deep) * (1 - ravine) : 0;
  const bar = out > 0 ? barAt(s, n, out) : 0;
  /** 川の外なのに水がある所。池と湖の口の先 */
  const lake = out > 2 && deep > 0 ? 1 : 0;
  const rock = clamp01(smooth(2.3, 3.2, slope) * 0.6 + ravine * (fallAt(s, n) + smooth(0.9, 1.9, slope) * 0.8 + smooth(0.05, 0.4, broad + patch * 0.3) * 0.7));
  const gravel = clamp01(swift * 0.95 + ravine * 0.55 + mid * 0.26 - low * 0.08 + patch * 0.6 + bar * smooth(26, 4, out + patch * 14) * 0.7 + isle * 0.55 - lake) * (1 - rock);
  const edge = out < 0 ? smooth(0.6, 0.97, Math.abs(n) / half) : 1;
  const mud = (1 - gravel - rock) * clamp01((1 - swift) * (edge * 0.75 * (1 - bar) + low * 0.3 + patch * 0.35) * (1 - isle) + lake);
  return {
    sand: Math.max(0, 1 - gravel - rock - mud), gravel, mud, rock,
    litter: clamp01((1 - swift) * (edge * 0.4 + ravine * smooth(6, 14, deep) * 0.6 + low * 0.12 + lake * 0.35 + patch * 0.6) * (1 - rock) - 0.1),
    algae: clamp01(smooth(24, 6, deep) * 0.6 + patch * 0.4 + ravine * 0.12),
  };
}

const KEYS = ['sand', 'gravel', 'mud', 'rock', 'litter', 'algae'] as const;
/** other を share の割合だけ混ぜる */
function blend(ground: Ground, other: Ground, share: number): Ground {
  for (const k of KEYS) ground[k] = mix(ground[k], other[k], share);
  return ground;
}

/** 下流の先の、沼と田と河口の底を、川の底に重ねる */
function lowGround(x: number, z: number, floor: number, slope: number): Ground {
  const ground = riverGround(x, z, floor, slope);
  const [farm, marsh, sea] = [farmShare(x, z), marshShare(x, z), seaShare(x, z)];
  if (farm > 0) blend(ground, farmGround(x, z, floor), farm);
  if (marsh > 0) blend(ground, marshGround(x, z, floor), marsh);
  const spot = spotOf(x, z);
  const tide = Math.max(sea, spot ? tideAt(spot[0]) : 0);
  if (tide > 0) blend(ground, tideGround(x, z, waterAt(x, z) - floor, spot ? halfAt(spot[0]) - Math.abs(spot[1]) : 0), tide);
  return ground;
}

/** 池と、その口と、川と湖をつないだ、その場所の底の質 */
export function groundAt(x: number, z: number, floor = floorHeight(x, z)): Ground {
  const e = 0.7;
  const slope = Math.hypot(floorHeight(x + e, z) - floorHeight(x - e, z), floorHeight(x, z + e) - floorHeight(x, z - e)) / (2 * e);
  const pondShare = nearPond(x, z) ? 1 - smooth(42, 60, x) : 0;
  const lake = nearPond(x, z) ? 0 : lakeShare(x, z);
  if (lake > 0) {
    const ground = lakeGround(x, z, floor, slope);
    return lake === 1 ? ground : blend(riverGround(x, z, floor, slope), ground, lake);
  }
  const opening = mouthShare(x, z);
  if (opening > 0) {
    const ground = mouthGround(x, z, floor);
    if (opening === 1) return ground;
    const around = pondShare === 1 ? pondGround(x, z, floor, slope) : riverGround(x, z, floor, slope);
    if (pondShare > 0 && pondShare < 1) blend(around, pondGround(x, z, floor, slope), pondShare);
    return blend(around, ground, opening);
  }
  if (pondShare === 1) return pondGround(x, z, floor, slope);
  const river = lowGround(x, z, floor, slope);
  if (pondShare === 0) return river;
  return blend(river, pondGround(x, z, floor, slope), pondShare);
}

/** 岩や倒木のそばと、くぼみの、届く光の少なさ（0〜1。1 が明るい） */
function openness(x: number, z: number, floor: number, obstacles: Obstacles): number {
  let shade = 0;
  for (const [h, w] of [[0.7, 0.4], [2, 0.38], [4.5, 0.3]] as const) shade += w * Math.max(0, 1 - Math.max(0, obstacles.solidDistance(x, floor + h, z)) / h);
  const r = 2.6;
  const around = (floorHeight(x + r, z) + floorHeight(x - r, z) + floorHeight(x, z + r) + floorHeight(x, z - r)) / 4;
  return Math.max(0.12, 1 - shade) * (1 - 0.45 * smooth(0, 1.8, around - floor)) * (1 + 0.12 * smooth(0, 1.2, floor - around));
}

/** 正方形の升目を並べた面を作る。draws は、描く升目か。底の質と積もるものは、0〜1 を 1 バイトずつで持つ */
function sheet(
  minX: number, minZ: number, nx: number, nz: number, cell: number, material: THREE.Material, obstacles: Obstacles,
  heightAt: (x: number, z: number, at: number) => number, draws: (i: number, j: number) => boolean,
): THREE.Mesh | null {
  const count = (nx + 1) * (nz + 1);
  const cells: number[] = [];
  const used = new Uint8Array(count);
  for (let j = 0; j < nz; j++) {
    for (let k = 0; k < nx; k++) {
      if (!draws(k, j)) continue;
      const a = j * (nx + 1) + k;
      const b = a + nx + 1;
      cells.push(a, b, a + 1, b, b + 1, a + 1);
      used[a] = used[b] = used[a + 1] = used[b + 1] = 1;
    }
  }
  if (cells.length === 0) return null;
  const position = new Float32Array(count * 3);
  const normal = new Int16Array(count * 4);
  const ground = new Uint8Array(count * 4);
  const cover = new Uint8Array(count * 4);
  const up = new THREE.Vector3();
  const e = 0.4;
  const byte = (v: number) => Math.round(clamp01(v) * 255);
  for (let j = 0, i = 0; j <= nz; j++) {
    for (let k = 0; k <= nx; k++, i++) {
      const [x, z] = [minX + k * cell, minZ + j * cell];
      const y = used[i] ? heightAt(x, z, i) : 0;
      position.set([x, y, z], i * 3);
      if (!used[i]) continue;
      // 隣の区画と陰影が途切れないよう、面の向きは地形から直接求める
      up.set(floorHeight(x - e, z) - floorHeight(x + e, z), 2 * e, floorHeight(x, z - e) - floorHeight(x, z + e)).normalize();
      normal.set([up.x * 32767, up.y * 32767, up.z * 32767], i * 4);
      const g = groundAt(x, z, y);
      ground.set([byte(g.sand), byte(g.gravel), byte(g.mud), byte(g.rock)], i * 4);
      const spot = nearPond(x, z) && x < 60 ? null : riverAt(x, z);
      const out = spot ? spot.course.outAt(spot.s, spot.n) : -1;
      // 砂州と中州は、洪水のたびに洗われるので、草が少ない
      const bare = Math.max(spot && out >= 0 ? spot.course.barAt(spot.s, spot.n, out) : 1, mouthBare(x, z), lakeShare(x, z) * smooth(-9, -2, lakeInshore(x, z)) * 0.8,
        // 浜の砂には、砂丘に上がるまで草がない
        seaShare(x, z) * smooth(-62, -38, seaInshore(x, z)), marshShare(x, z) * smooth(-1.5, 0, marshInshore(x, z)) * 0.6);
      const grass = (1 - 0.55 * smooth(1.6, 3, Math.hypot(up.x, up.z) / Math.max(0.05, up.y))) * (1 - 0.85 * bare);
      // 明るさは 1 を少し超えることがあるので、1.25 で割って収める
      cover.set([byte(g.litter), byte(g.algae), byte((y > waterAt(x, z) + 3 ? 1 : openness(x, z, y, obstacles)) / 1.25), byte(grass)], i * 4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute('aGround', new THREE.BufferAttribute(ground, 4, true));
  geometry.setAttribute('aCover', new THREE.BufferAttribute(cover, 4, true));
  geometry.setIndex(new THREE.BufferAttribute(count > 65535 ? new Uint32Array(cells) : new Uint16Array(cells), 1));
  const [box, sphere] = [new THREE.Box3(), new THREE.Sphere()];
  for (let i = 0; i < count; i++) if (used[i]) box.expandByPoint(up.fromArray(position, i * 3));
  geometry.boundingBox = box;
  geometry.boundingSphere = box.getBoundingSphere(sphere);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** 池と口の水底と岸 */
export function createPondFloor(material: THREE.Material, obstacles: Obstacles): THREE.Mesh[] {
  const columns = [-POND_EDGE, -20, 20, SEAM];
  const rows = [-POND_EDGE, -20, 20, POND_EDGE];
  const cell = POND_CELL;
  // 網目の粗い川の区画と、縁の高さを揃える
  const height = (x: number, z: number) =>
    x === SEAM && Math.abs(Math.round(z / cell)) % 2 === 1 ? (floorHeight(x, z - cell) + floorHeight(x, z + cell)) / 2 : floorHeight(x, z);
  const meshes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const [x, z] = [columns[i]!, rows[j]!];
      meshes.push(sheet(x, z, Math.round((columns[i + 1]! - x) / cell), Math.round((rows[j + 1]! - z) / cell), cell, material, obstacles, height, () => true)!);
    }
  }
  return meshes;
}

/** 川の1区画の水底と岸。池の側と重なる升目は作らない */
export function createRiverFloor(tile: Tile, material: THREE.Material, obstacles: Obstacles): THREE.Mesh | null {
  const near = tile.x < 120 && Math.abs(tile.z + TILE / 2) < 120;
  const visible = Uint8Array.from({ length: SIDE * SIDE }, (_, k) => Number(shown(tile, k)));
  return sheet(tile.x, tile.z, SIDE - 1, SIDE - 1, CELL, material, obstacles, (x, z, at) => (near ? floorHeight(x, z) : tile.floor[at]!), (i, j) => {
    const at = j * SIDE + i;
    const [x, z] = [tile.x + i * CELL, tile.z + j * CELL];
    if (x < SEAM && z >= -POND_EDGE && z < POND_EDGE) return false;
    return visible[at]! + visible[at + 1]! + visible[at + SIDE]! + visible[at + SIDE + 1]! > 0;
  });
}
