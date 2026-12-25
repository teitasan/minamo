import * as THREE from 'three';
import { CONFIG } from '../../config';
import { fbm, mix, smooth } from '../noise';
import type { Obstacles } from '../obstacles';
import { pondGround, type Ground } from '../pond/ground';
import { BOUNDS, floorHeight, POND_CELL, riffle, riverEdge } from '../terrain';

const { waterLevel } = CONFIG.world;
/** 池と川の水底を分けて作る境目の x と、川の網目の細かさ */
const SEAM = 80;
const CELL = 1.25;
const POND_EDGE = 62.5;

/** 川と水路の底の質。瀬はれき、淵は砂。縁ほど泥が混じる */
function riverGround(x: number, z: number, floor: number, slope: number): Ground {
  const patch = fbm(x * 0.14, z * 0.14, 3, 80);
  const rapid = riffle(z) * smooth(84, 110, x);
  const gravel = smooth(0.15, 0.65, rapid * 0.8 + 0.3 + patch * 0.6);
  const slack = smooth(0.55, 0.95, riverEdge(x, z)) * (1 - rapid) * smooth(84, 110, x);
  const mud = (1 - gravel) * slack * 0.7;
  const deep = waterLevel - floor;
  return {
    sand: 1 - gravel - mud, gravel, mud, rock: smooth(2.4, 3.2, slope) * 0.5,
    litter: Math.max(0, (slack * 0.5 + smooth(12, 22, deep) * 0.25 + patch * 0.6) * (1 - rapid) - 0.1),
    algae: smooth(24, 6, deep) * 0.6 + patch * 0.4,
  };
}

/** 池と、水路から先の川をつないだ、その場所の底の質 */
export function groundAt(x: number, z: number): Ground {
  const e = 0.7;
  const floor = floorHeight(x, z);
  const slope = Math.hypot(floorHeight(x + e, z) - floorHeight(x - e, z), floorHeight(x, z + e) - floorHeight(x, z - e)) / (2 * e);
  if (x < 42) return pondGround(x, z, floor, slope);
  const river = riverGround(x, z, floor, slope);
  if (x > 60) return river;
  const pond = pondGround(x, z, floor, slope);
  const t = smooth(42, 60, x);
  return Object.fromEntries(Object.entries(pond).map(([k, v]) => [k, mix(v, river[k as keyof Ground], t)])) as unknown as Ground;
}

/** 岩や倒木のそばと、くぼみの、届く光の少なさ（0〜1。1 が明るい） */
function openness(x: number, z: number, floor: number, obstacles: Obstacles): number {
  let shade = 0;
  for (const [h, w] of [[0.7, 0.4], [2, 0.38], [4.5, 0.3]] as const) shade += w * Math.max(0, 1 - Math.max(0, obstacles.solidDistance(x, floor + h, z)) / h);
  const r = 2.6;
  const around = (floorHeight(x + r, z) + floorHeight(x - r, z) + floorHeight(x, z + r) + floorHeight(x, z - r)) / 4;
  return Math.max(0.12, 1 - shade) * (1 - 0.45 * smooth(0, 1.8, around - floor)) * (1 + 0.12 * smooth(0, 1.2, floor - around));
}

function tile(minX: number, maxX: number, minZ: number, maxZ: number, cell: number, material: THREE.Material, obstacles: Obstacles): THREE.Mesh {
  const [nx, nz] = [Math.round((maxX - minX) / cell), Math.round((maxZ - minZ) / cell)];
  const count = (nx + 1) * (nz + 1);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const ground = new Float32Array(count * 4);
  const cover = new Float32Array(count * 4);
  const up = new THREE.Vector3();
  const e = 0.4;
  for (let j = 0, i = 0; j <= nz; j++) {
    for (let k = 0; k <= nx; k++, i++) {
      const x = minX + k * cell;
      const z = minZ + j * cell;
      // 網目の粗い隣の区画と、縁の高さを揃える
      const coarse = cell < CELL && x === SEAM && Math.abs(Math.round((z - BOUNDS.minZ) / cell)) % 2 === 1;
      const y = coarse ? (floorHeight(x, z - cell) + floorHeight(x, z + cell)) / 2 : floorHeight(x, z);
      position.set([x, y, z], i * 3);
      // 隣の区画と陰影が途切れないよう、面の向きは地形から直接求める
      up.set(floorHeight(x - e, z) - floorHeight(x + e, z), 2 * e, floorHeight(x, z - e) - floorHeight(x, z + e)).normalize();
      up.toArray(normal, i * 3);
      const g = groundAt(x, z);
      ground.set([g.sand, g.gravel, g.mud, g.rock], i * 4);
      const grass = 1 - 0.55 * smooth(1.6, 3, Math.hypot(up.x, up.z) / Math.max(0.05, up.y));
      cover.set([g.litter, g.algae, y > waterLevel + 3 ? 1 : openness(x, z, y, obstacles), grass], i * 4);
    }
  }
  const index = new Uint32Array(nx * nz * 6);
  for (let j = 0, i = 0; j < nz; j++) {
    for (let k = 0; k < nx; k++, i += 6) {
      const a = j * (nx + 1) + k;
      const b = a + nx + 1;
      index.set([a, b, a + 1, b, b + 1, a + 1], i);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('aGround', new THREE.BufferAttribute(ground, 4));
  geometry.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** 水底と岸。見えない区画を描かずに済むよう、いくつかに分ける */
export function createFloor(material: THREE.Material, obstacles: Obstacles): THREE.Mesh[] {
  const tiles: THREE.Mesh[] = [];
  const columns = [-POND_EDGE, -20, 20, SEAM];
  const rows = [-POND_EDGE, -20, 20, POND_EDGE];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) tiles.push(tile(columns[i]!, columns[i + 1]!, rows[j]!, rows[j + 1]!, POND_CELL, material, obstacles));
  const { minZ, maxZ, maxX } = BOUNDS;
  for (let z = minZ; z < maxZ; z += 80) tiles.push(tile(SEAM, SEAM + Math.ceil((maxX - SEAM) / CELL) * CELL, z, z + 80, CELL, material, obstacles));
  return tiles;
}
