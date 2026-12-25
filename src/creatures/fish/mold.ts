import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

export const PART = { skin: 0, eye: 1, mouth: 2 } as const;
/** anal は、雄だけ長く伸びるなど、背びれと別に動かしたい魚で使う。adipose は、アユやサケの仲間にある、条のない小さなあぶらびれ */
export const FIN = { spiny: 0, soft: 1, tail: 2, pectoral: 3, pelvic: 4, anal: 5, adipose: 6 } as const;

export interface Vertex {
  at: Vector3;
  normal: Vector3;
  uv: readonly [number, number];
  /** 体では（顎, えら。口の中ではのど, 部位, 上あごの骨板）、ひれでは（種類, 前後の位置, 先へ向かう位置, 左右） */
  rig: readonly [number, number, number, number];
  /** 動くときの支点 */
  base: Vector3;
  /** 色。目では中での向き、肌では（えらの縁の後ろへの隔たり, 縁が離れる割合, のど） */
  tint: Color;
}

export class Mold {
  private readonly data = { position: [] as number[], normal: [] as number[], uv: [] as number[], aRig: [] as number[], aBase: [] as number[], aTint: [] as number[] };
  private readonly index: number[] = [];
  private count = 0;

  add({ at, normal, uv, rig, base, tint }: Vertex): number {
    const { data } = this;
    data.position.push(at.x, at.y, at.z);
    data.normal.push(normal.x, normal.y, normal.z);
    data.uv.push(...uv);
    data.aRig.push(...rig);
    data.aBase.push(base.x, base.y, base.z);
    data.aTint.push(tint.r, tint.g, tint.b);
    return this.count++;
  }

  /** 頂点の法線と同じ側が表になるように張る。つぶれた三角形は捨てる */
  triangle(a: number, b: number, c: number): void {
    const { position, normal } = this.data;
    const read = (from: number[], i: number) => new Vector3(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]);
    const origin = read(position, a);
    const face = read(position, b).sub(origin).cross(read(position, c).sub(origin));
    if (face.lengthSq() < 1e-18) return;
    const facing = read(normal, a).add(read(normal, b)).add(read(normal, c));
    if (face.dot(facing) >= 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }

  /** 格子に面を張る。skip が真の行の間はあける */
  grid(rows: readonly (readonly number[])[], skip: (column: number) => boolean = () => false): void {
    for (let i = 0; i + 1 < rows.length; i++) {
      for (let j = 0; j + 1 < rows[i]!.length; j++) {
        if (skip(j)) continue;
        const [a, b, c, d] = [rows[i]![j]!, rows[i]![j + 1]!, rows[i + 1]![j]!, rows[i + 1]![j + 1]!];
        this.triangle(a, b, c);
        this.triangle(b, d, c);
      }
    }
  }

  cast(): BufferGeometry {
    const geometry = new BufferGeometry();
    const sizes = { position: 3, normal: 3, uv: 2, aRig: 4, aBase: 3, aTint: 3 } as const;
    for (const name of Object.keys(sizes) as (keyof typeof sizes)[]) {
      geometry.setAttribute(name, new Float32BufferAttribute(this.data[name], sizes[name]));
    }
    return geometry.setIndex(this.index);
  }
}
