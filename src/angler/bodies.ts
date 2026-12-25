import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SpeciesId } from '../creatures/species';

/** 位置で決まる色を、頂点に持たせる */
function paint(geometry: THREE.BufferGeometry, colorAt: (x: number, y: number, z: number, out: THREE.Color) => void) {
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    colorAt(position.getX(i), position.getY(i), position.getZ(i), color);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

const flat = (hex: number) => {
  const color = new THREE.Color(hex);
  return (_x: number, _y: number, _z: number, out: THREE.Color) => void out.copy(color);
};

/** 正体を現したルアーの形。どれも長さ 1、糸を結ぶ先が +Z。生き物と見間違えないよう、塗り分けた硬い体と大きな針にする */

const STEEL = flat(0xcfd8dc);
const WHITE = flat(0xffffff);
const BLACK = flat(0x101214);

/** 糸を結ぶ輪 */
const ring = (z: number, y = 0) => paint(new THREE.TorusGeometry(0.028, 0.008, 5, 10).rotateY(Math.PI / 2).translate(0, y, z), STEEL);

/** 三つ又の針。y は吊り下げる高さ */
function treble(z: number, y: number, size: number): THREE.BufferGeometry[] {
  const parts = [paint(new THREE.CylinderGeometry(0.012, 0.012, size, 5).translate(0, y - size / 2, z), STEEL)];
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * Math.PI * 2;
    const place = (g: THREE.BufferGeometry) => paint(g.rotateY(turn).translate(0, y - size, z), STEEL);
    const r = size * 0.32;
    parts.push(
      place(new THREE.TorusGeometry(r, 0.012, 5, 10, Math.PI).rotateZ(Math.PI).translate(r, 0, 0)),
      place(new THREE.ConeGeometry(0.02, size * 0.35, 5).translate(r * 2, size * 0.16, 0)),
    );
  }
  return parts;
}

/** 白目の大きい、描いたような目 */
function eyes(x: number, y: number, z: number, size: number): THREE.BufferGeometry[] {
  return [-1, 1].flatMap((side) => [
    paint(new THREE.SphereGeometry(size, 10, 8).scale(0.45, 1, 1).translate(side * x, y, z), WHITE),
    paint(new THREE.SphereGeometry(size * 0.55, 8, 6).scale(0.5, 1, 1).translate(side * (x + size * 0.32), y, z), BLACK),
  ]);
}

/** 頭の色、背、腹、横縞で塗り分けた胴。z は中心、length は長さ */
function shell(z: number, length: number, height: number, width: number, head: number | null, back: number, belly: number, stripe: number) {
  const colors = { head: new THREE.Color(head ?? back), back: new THREE.Color(back), belly: new THREE.Color(belly), stripe: new THREE.Color(stripe) };
  return paint(new THREE.SphereGeometry(0.5, 28, 24).rotateX(Math.PI / 2).scale(width, height, length).translate(0, 0, z), (_x, y, at, out) => {
    const front = head !== null && at > z + length * 0.2;
    const striped = Math.abs(((at * 7) % 1) - 0.5) < 0.16 && y > -height * 0.12;
    out.copy(front ? colors.head : striped ? colors.stripe : y > 0 ? colors.back : colors.belly);
  });
}

/** 潜らせるための、口元の透けた板 */
const lip = (z: number, y: number, size: number) =>
  paint(new THREE.CylinderGeometry(size, size * 0.6, 0.014, 14).scale(0.8, 1, 1.3).rotateX(0.6).translate(0, y, z), flat(0xbfeaf2));

const BODIES: Partial<Record<SpeciesId, () => THREE.BufferGeometry[]>> = {
  // 水面で音を立てる、口のくぼんだ浮き
  insect: () => [
    shell(0, 0.74, 0.36, 0.34, 0xf0452e, 0xffd23f, 0xfff3b8, 0x2b2b2b),
    paint(new THREE.CylinderGeometry(0.17, 0.12, 0.08, 16).rotateX(Math.PI / 2).translate(0, 0, 0.36), flat(0xb3261a)),
    ...[-1, 1].flatMap((side) => [0.12, -0.08].map((z) =>
      paint(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4).rotateZ(Math.PI / 2 - side * 0.35).translate(side * 0.34, 0.04, z), flat(0xff7a2f)))),
    ...eyes(0.13, 0.08, 0.2, 0.05),
    ...treble(-0.12, -0.15, 0.22),
    ring(0.42),
  ],
  // おもりの付いた頭と、軟らかい節の尾
  shrimp: () => [
    paint(new THREE.SphereGeometry(0.12, 16, 12).translate(0, 0, 0.3), flat(0xff4f7b)),
    ...Array.from({ length: 8 }, (_, i) =>
      paint(new THREE.SphereGeometry(0.095 - i * 0.008, 10, 8).scale(1, 1, 0.75).translate(0, Math.sin(i * 0.55) * 0.02, 0.18 - i * 0.082), flat(i % 2 ? 0x8a35b0 : 0xb45be0))),
    paint(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 5).rotateX(Math.PI / 2).translate(0, 0.05, 0.1), STEEL),
    paint(new THREE.TorusGeometry(0.13, 0.014, 6, 14, Math.PI).rotateY(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.18, -0.1), STEEL),
    paint(new THREE.ConeGeometry(0.026, 0.1, 6).rotateX(Math.PI / 2).translate(0, 0.31, -0.06), STEEL),
    ...eyes(0.09, 0.03, 0.34, 0.04),
    ring(0.42, 0.08),
  ],
  // 赤い頭の、硬い小魚型
  minnow: () => [
    shell(0, 0.86, 0.24, 0.17, 0xe5322d, 0xf4f7f8, 0xffffff, 0x9fb4bd),
    lip(0.42, -0.1, 0.09),
    ...eyes(0.066, 0.03, 0.28, 0.036),
    ...treble(0.1, -0.11, 0.17),
    ...treble(-0.24, -0.09, 0.17),
    ring(0.45),
  ],
  // 胴を2つにつないだ、派手な大型
  hunter: () => [
    shell(0.17, 0.56, 0.32, 0.22, 0xff6a1f, 0xb9f02c, 0xfdf6c4, 0x1f5d3a),
    shell(-0.26, 0.42, 0.22, 0.15, null, 0xb9f02c, 0xfdf6c4, 0x1f5d3a),
    paint(new THREE.TorusGeometry(0.03, 0.01, 5, 10).translate(0, 0, -0.09), STEEL),
    lip(0.44, -0.13, 0.12),
    ...eyes(0.085, 0.05, 0.32, 0.042),
    ...treble(0.12, -0.15, 0.2),
    ...treble(-0.26, -0.1, 0.18),
    ring(0.46),
  ],
};

export function createLureBody(id: SpeciesId): THREE.BufferGeometry {
  // 部品ごとに添字の有無が違うと、まとめられない
  return mergeGeometries(BODIES[id]!().map((g) => (g.index ? g.toNonIndexed() : g)));
}
