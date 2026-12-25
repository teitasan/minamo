import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SpeciesId } from './species';

/** 形はどれも体長 1、正面 +Z、色は頂点に持たせる */

export interface FishLook {
  back: number;
  belly: number;
  fin: number;
  /** 体長に対する体高 */
  height: number;
  /** 体長に対する体の幅 */
  width: number;
  /** 背びれの前端・後端（体の中心が 0、頭側が正）と、体高に対する高さ */
  dorsal: readonly [front: number, rear: number, height: number];
  /** 口先の細さ。1 で丸く、大きいほど尖る */
  snout: number;
  /** 目の大きさの倍率 */
  eye?: number;
}

const FISH_LOOKS = {
  minnow: { back: 0x6fa3b8, belly: 0xf6fbfb, fin: 0x9cc0c9, height: 0.2, width: 0.11, dorsal: [0.02, -0.14, 0.45], snout: 1.3 },
  dace: { back: 0x4f7a6a, belly: 0xf4ecd0, fin: 0xd9854a, height: 0.24, width: 0.12, dorsal: [0.04, -0.16, 0.5], snout: 1.5 },
  sweetfish: { back: 0x6b7a45, belly: 0xf3edc4, fin: 0xe0b04a, height: 0.21, width: 0.12, dorsal: [0.1, -0.12, 0.75], snout: 1.7 },
  hunter: { back: 0x9a6b3c, belly: 0xf0d9a6, fin: 0xb9562e, height: 0.36, width: 0.16, dorsal: [0.2, -0.26, 0.5], snout: 1.1 },
  bass: { back: 0x454f72, belly: 0xd3d3cc, fin: 0x7d4658, height: 0.31, width: 0.18, dorsal: [0.16, -0.32, 0.42], snout: 1.7, eye: 0.85 },
  apex: { back: 0x2c3f38, belly: 0xa9b48f, fin: 0x3a4b3a, height: 0.23, width: 0.16, dorsal: [-0.2, -0.36, 0.7], snout: 2.8, eye: 0.7 },
} satisfies Record<string, FishLook>;

export function paint(geometry: THREE.BufferGeometry, colorAt: (x: number, y: number, z: number, out: THREE.Color) => void) {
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

export const flat = (hex: number) => {
  const color = new THREE.Color(hex);
  return (_x: number, _y: number, _z: number, out: THREE.Color) => void out.copy(color);
};

/** YZ 平面の薄いひれ。点は [z, y] */
function fin(points: [number, number][], color: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  return paint(new THREE.ShapeGeometry(shape).rotateY(-Math.PI / 2), flat(color));
}

/** 尾へ向かって細くし、口先は snout に応じて尖らせる。z は元の球の座標 */
function taperAt(z: number, snout: number): number {
  return z < 0 ? 1 - z * z * 2.4 : (1 - z * z * 4 + 1e-6) ** ((snout - 1) * 0.3);
}

function fishBody(look: FishLook): THREE.BufferGeometry {
  const h = look.height;
  const w = look.width;
  const torso = new THREE.SphereGeometry(0.5, 18, 20).rotateX(Math.PI / 2);
  const position = torso.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    const taper = taperAt(z, look.snout);
    position.setXYZ(i, position.getX(i) * w * taper, position.getY(i) * h * taper, z * 0.84 + 0.08);
  }
  torso.computeVertexNormals();
  const back = new THREE.Color(look.back);
  const belly = new THREE.Color(look.belly);
  paint(torso, (_x, y, _z, out) =>
    void out.lerpColors(belly, back, THREE.MathUtils.smoothstep(y / h, -0.18, 0.14)));

  /** 体の太さ（0〜0.5）。体高と幅にかけると、その位置の表面になる */
  const girth = (at: number) => {
    const z = (at - 0.08) / 0.84;
    return Math.sqrt(Math.max(0, 0.25 - z * z)) * taperAt(z, look.snout);
  };
  /** 体の表面より少し内側の高さ。ひれの付け根を体に埋める */
  const root = (at: number) => girth(at) * h * 0.85;
  const eyeAt = 0.33;
  const eyeSize = 0.026 * (look.eye ?? 1);
  const [front, rear, rise] = look.dorsal;
  const middle = (front + rear) / 2;
  const parts = [
    torso,
    fin([[front, root(front)], [middle, root(middle) + h * rise], [rear, root(rear) + h * rise * 0.45], [rear + 0.03, root(rear + 0.03)], [middle, root(middle)]], look.fin),
    fin([[-0.1, -root(-0.1)], [-0.2, -h * 0.62], [-0.27, -root(-0.27)]], look.fin),
    fin([[-0.24, 0], [-0.5, h * 0.62], [-0.43, 0], [-0.5, -h * 0.62]], look.fin),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      paint(
        new THREE.SphereGeometry(eyeSize, 8, 8).translate(side * w * girth(eyeAt) * 0.9, h * girth(eyeAt) * 0.4, eyeAt),
        flat(0x0b0f0f),
      ),
      fin([[0, 0], [-0.16, 0.03], [-0.13, -0.09]], look.fin)
        .rotateY(side * -0.6)
        .translate(side * w * 0.45, -h * 0.12, 0.16),
    );
  }
  return mergeGeometries(parts);
}

function shrimpBody(): THREE.BufferGeometry {
  const shell = flat(0xc98f6b);
  const parts: THREE.BufferGeometry[] = [];
  // 節を弧に沿って並べ、背中の丸みを出す
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const r = 0.1 - t * 0.055;
    parts.push(
      paint(
        new THREE.SphereGeometry(r, 9, 7).scale(0.8, 1, 1.35).translate(0, 0.06 + Math.sin(t * Math.PI) * 0.07, 0.28 - t * 0.62),
        shell,
      ),
    );
  }
  parts.push(fin([[-0.34, 0.06], [-0.5, 0.13], [-0.47, 0.05], [-0.5, -0.01]], 0xd96f4a));
  for (const side of [-1, 1]) {
    parts.push(paint(new THREE.SphereGeometry(0.022, 6, 6).translate(side * 0.06, 0.12, 0.36), flat(0x0b0f0f)));
    parts.push(
      paint(new THREE.CylinderGeometry(0.004, 0.006, 0.42, 4).rotateX(1.2).translate(side * 0.05, 0.16, 0.54).rotateY(side * 0.15), shell),
    );
    for (let leg = 0; leg < 3; leg++) {
      parts.push(
        paint(new THREE.CylinderGeometry(0.006, 0.004, 0.16, 4).rotateZ(side * 0.5).translate(side * 0.09, -0.03, 0.2 - leg * 0.11), shell),
      );
    }
  }
  return mergeGeometries(parts);
}

function insectBody(): THREE.BufferGeometry {
  const dark = flat(0x3a2c20);
  const parts = [
    paint(new THREE.SphereGeometry(0.12, 9, 7).scale(0.8, 0.7, 2).translate(0, 0.07, -0.04), dark),
    paint(new THREE.SphereGeometry(0.075, 8, 6).translate(0, 0.08, 0.24), dark),
  ];
  for (const side of [-1, 1]) {
    for (let leg = 0; leg < 3; leg++) {
      parts.push(
        paint(
          new THREE.CylinderGeometry(0.01, 0.007, 0.46, 4)
            .rotateZ(Math.PI / 2 - side * 0.12)
            .translate(side * 0.25, 0.03, 0)
            .rotateY((leg - 1) * side * 0.65),
          dark,
        ),
      );
    }
  }
  return mergeGeometries(parts);
}

export function createBody(kind: SpeciesId): THREE.BufferGeometry {
  if (kind === 'shrimp') return shrimpBody();
  if (kind === 'insect') return insectBody();
  return fishBody(FISH_LOOKS[kind]);
}
