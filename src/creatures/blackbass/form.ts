import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Vector3 } from 'three';

/**
 * オオクチバスの形。長さは体長（尾びれの先まで）を 1 とし、正面は +Z。
 * 体に沿った位置は、鼻先からの距離 s（0 が鼻先、1 が尾びれの先）で表す。
 */

const { clamp, lerp, smoothstep } = MathUtils;
type Knot = readonly [at: number, value: number];

/** 点をすべて通り、点の間で行き過ぎない曲線。round なら始まりを丸める（鼻先や口先に使う） */
function curve(knots: readonly Knot[], round = false): (at: number) => number {
  const warp = (at: number) => (round ? Math.sqrt(Math.max(0, at)) : at);
  const xs = knots.map(([at]) => warp(at));
  const ys = knots.map(([, value]) => value);
  const last = knots.length - 1;
  const rise = xs.slice(1).map((x, i) => (ys[i + 1]! - ys[i]!) / (x - xs[i]!));
  const slopes = xs.map((_, i) => {
    if (i === 0) return rise[0]!;
    if (i === last) return rise[last - 1]!;
    const [a, b] = [rise[i - 1]!, rise[i]!];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (at) => {
    const x = clamp(warp(at), xs[0]!, xs[last]!);
    let i = 0;
    while (i < last - 1 && x > xs[i + 1]!) i++;
    const width = xs[i + 1]! - xs[i]!;
    const t = (x - xs[i]!) / width;
    const [t2, t3] = [t * t, t * t * t];
    return (
      ys[i]! * (2 * t3 - 3 * t2 + 1) + slopes[i]! * width * (t3 - 2 * t2 + t) +
      ys[i + 1]! * (3 * t2 - 2 * t3) + slopes[i + 1]! * width * (t3 - t2)
    );
  };
}

// ---- 体の輪郭 ----

/** 体が終わり、尾びれだけになる所 */
export const BODY_END = 0.865;

const top = curve([
  [0, -0.006], [0.01, 0.015], [0.03, 0.032], [0.06, 0.05], [0.1, 0.071], [0.15, 0.094], [0.2, 0.113], [0.27, 0.131],
  [0.35, 0.14], [0.45, 0.135], [0.55, 0.115], [0.65, 0.086], [0.73, 0.065], [0.79, 0.056], [0.835, 0.057], [BODY_END, 0.055],
], true);
const bottom = curve([
  [0, -0.006], [0.01, -0.029], [0.03, -0.047], [0.06, -0.064], [0.1, -0.082], [0.15, -0.099], [0.2, -0.112], [0.27, -0.125],
  [0.35, -0.131], [0.45, -0.127], [0.55, -0.107], [0.63, -0.083], [0.71, -0.059], [0.78, -0.048], [0.835, -0.05], [BODY_END, -0.048],
], true);
/** 体の幅の半分 */
const width = curve([
  [0, 0], [0.01, 0.022], [0.03, 0.036], [0.06, 0.047], [0.1, 0.057], [0.15, 0.066], [0.2, 0.073], [0.27, 0.078],
  [0.35, 0.077], [0.45, 0.072], [0.55, 0.059], [0.65, 0.042], [0.73, 0.027], [0.79, 0.017], [0.835, 0.01], [BODY_END, 0.002],
], true);
/** 体が一番太い高さ */
const widest = curve([[0, -0.006], [0.1, -0.014], [0.3, -0.006], [0.5, 0], [BODY_END, 0.003]], true);
/** 口の線。鼻先から口角までまっすぐ下がる */
export const LIP = { start: -0.006, fall: 0.3 } as const;
const JAW_END = 0.14;
/** 口角より後ろは、腹側の皮を動かす境目として使う */
const throatLine = curve([[JAW_END, LIP.start - LIP.fall * JAW_END], [0.3, -0.062], [0.5, -0.05], [BODY_END, -0.02]]);
const lipLine = (s: number) => (s < JAW_END ? LIP.start - LIP.fall * s : throatLine(s));
/** 側線 */
const lateral = curve([[0, 0.02], [0.15, 0.045], [0.3, 0.05], [0.4, 0.046], [0.55, 0.026], [0.68, 0.01], [BODY_END, 0.003]]);

/** 上あごと下あごの継ぎ目。オオクチバスの口は、目の後ろの縁より奥まで裂ける */
export const JAW = { s: JAW_END, y: lipLine(JAW_END) } as const;
export const EYE = { s: 0.099, y: 0.033, radius: 0.0215 } as const;
/** 弓なりの縁。s が一番後ろへ張り出す所、y がその高さ、above と below が上下での曲がり */
export const GILL = { s: 0.294, y: 0.012, above: 5.5, below: 7.5 } as const;
/** えらぶたの後ろの縁。y の高さでの s */
const gillEdge = (y: number): number => GILL.s - (y > GILL.y ? GILL.above : GILL.below) * (y - GILL.y) ** 2;

/** 上あごの骨板の幅。後ろの端で、へらのように広がる */
export const PLATE = { front: 0.007, rear: 0.023 } as const;
const plateAt = (s: number) => lerp(PLATE.front, PLATE.rear, clamp(s / JAW.s, 0, 1) ** 2);

/** 骨板の後ろの端。丸く終わる。above は口の線からの高さ */
export const PLATE_ROUND = 70;
const plateEnd = (above: number) => JAW.s + 0.006 - PLATE_ROUND * (above - PLATE.rear * 0.45) ** 2;

/** 骨や骨板による、体の表面のふくらみ */
function swell(s: number, y: number): number {
  // えらぶたは後ろの縁ほど浮き、縁で段になって落ちる
  const inside = gillEdge(y) - s;
  const gill = 0.0048 * Math.exp(-Math.max(0, inside) / 0.05) * smoothstep(inside, -0.007, 0.002);
  // 口の線の上に重なる、上あごの骨板。後ろほど幅広い
  const above = y - lipLine(s);
  const plateHeight = plateAt(s);
  const plate = 0.0022 * smoothstep(above, -0.001, 0.002) * (1 - smoothstep(above, plateHeight - 0.004, plateHeight + 0.002)) *
    smoothstep(s, 0.012, 0.03) * (1 - smoothstep(s, plateEnd(above) - 0.004, plateEnd(above) + 0.004));
  // 口の合わせ目は内へ巻き込む
  const lips = s < JAW.s ? -0.0022 * Math.exp(-((above / 0.0022) ** 2)) * smoothstep(s, 0.002, 0.02) : 0;
  const eye = Math.hypot(s - EYE.s, y - EYE.y) / EYE.radius;
  const socket = 0.0022 * Math.exp(-(((eye - 1.3) / 0.28) ** 2)) - 0.005 * (1 - smoothstep(eye, 0.7, 1.05));
  return gill + plate + lips + socket;
}

/** 体の表面。a は背が 0、腹が π で、負と π 超は反対側へ続く */
function surface(s: number, a: number, out: Vector3): Vector3 {
  const turn = a < 0 ? -a : a > Math.PI ? 2 * Math.PI - a : a;
  const side = a < 0 || a > Math.PI ? -1 : 1;
  const upper = turn < Math.PI / 2;
  const middle = widest(s);
  const height = upper ? top(s) - middle : middle - bottom(s);
  const power = upper ? 1.05 : 0.93;
  const y = middle + (upper ? 1 : -1) * height * Math.abs(Math.cos(turn)) ** power;
  const across = Math.max(0, Math.sin(turn)) ** power;
  const x = width(s) * across + swell(s, y) * smoothstep(across, 0.1, 0.75) * smoothstep(s, 0, 0.02);
  return out.set(side * x, y, 0.5 - s);
}

/** 高さ y にあたる a */
function angleAt(s: number, y: number): number {
  const middle = widest(s);
  const upper = y >= middle;
  const height = upper ? top(s) - middle : middle - bottom(s);
  if (height < 1e-6) return Math.PI / 2;
  const a = Math.acos(clamp(Math.abs(y - middle) / height, 0, 1) ** (1 / (upper ? 1.05 : 0.93)));
  return upper ? a : Math.PI - a;
}

const du = new Vector3();
const dv = new Vector3();
const from = new Vector3();

function surfaceNormal(s: number, a: number, out: Vector3): Vector3 {
  if (s < 1e-5) return out.set(0, 0, 1);
  const [ds, da] = [Math.min(0.0015, s * 0.5), 0.012];
  du.copy(surface(Math.min(BODY_END, s + ds), a, from)).sub(surface(s - ds, a, from));
  dv.copy(surface(s, a + da, from)).sub(surface(s, a - da, from));
  return out.crossVectors(dv, du).normalize();
}

// ---- 頂点を集める ----

export const PART = { skin: 0, eye: 1, mouth: 2 } as const;
export const FIN = { spiny: 0, soft: 1, tail: 2, pectoral: 3, pelvic: 4 } as const;

interface Vertex {
  at: Vector3;
  normal: Vector3;
  uv: readonly [number, number];
  /** 体では（顎, えら, 部位, 上あごの骨板）、ひれでは（種類, 前後の位置, 先へ向かう位置, 左右） */
  rig: readonly [number, number, number, number];
  /** 動くときの支点 */
  base: Vector3;
  tint: Color;
}

class Mold {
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

// ---- 体 ----

const RINGS = 132;
/** 背から口の線までと、口の線から腹までの分割 */
const ABOVE = 24;
const BELOW = 14;
const WHITE = new Color(1, 1, 1);

/** 頭ほど細かく刻む */
const ringAt = (i: number) => BODY_END * (i / RINGS) ** 1.5;

/** 体の周りの分割。口の線の所は、上唇と下唇として2つ重ねる */
function anglesAt(s: number): number[] {
  const lip = angleAt(s, lipLine(s));
  return [
    ...Array.from({ length: ABOVE + 1 }, (_, j) => (lip * j) / ABOVE),
    ...Array.from({ length: BELOW + 1 }, (_, j) => lip + ((Math.PI - lip) * j) / BELOW),
  ];
}

/** 下あごと一緒に動く割合。口角より後ろでは、のどの皮が伸びて薄れる */
function jawShare(s: number, j: number): number {
  if (j <= ABOVE) return 0;
  if (s < JAW.s) return 1;
  return (1 - smoothstep(s, JAW.s, JAW.s + 0.11)) * smoothstep(j - ABOVE - 1, 0, 6);
}

/** 上あごの先は、口を開くと前へせり出す */
const lipShare = (s: number) => -(1 - smoothstep(s, 0, 0.09));

/** 上あごの骨板は、前の端を支点に、後ろの端が下へ回る。y は口の線からの高さ */
const plateShare = (s: number, above: number) =>
  smoothstep(s, 0.012, 0.05) * (1 - smoothstep(s, JAW.s, JAW.s + 0.055)) * (1 - smoothstep(above, plateAt(s) * 0.8, plateAt(s) + 0.012));

const gillShare = (s: number, y: number) => smoothstep(s, 0.19, GILL.s) * smoothstep(gillEdge(y) - s, -0.004, 0.003);

function addSkin(mold: Mold): void {
  for (const side of [1, -1]) {
    const rows: number[][] = [];
    for (let i = 0; i <= RINGS; i++) {
      const s = ringAt(i);
      rows.push(anglesAt(s).map((a, j) => {
        const at = surface(s, a, new Vector3());
        const normal = surfaceNormal(s, a, new Vector3());
        const jaw = jawShare(s, j) || (j <= ABOVE ? lipShare(s) : 0);
        const v = j <= ABOVE ? (j / ABOVE) * LIP_V : LIP_V + ((j - ABOVE - 1) / BELOW) * (1 - LIP_V);
        const plate = j <= ABOVE ? plateShare(s, at.y - lipLine(s)) : 0;
        const rig = [jaw, gillShare(s, at.y), PART.skin, plate] as const;
        at.x *= side;
        normal.x *= side;
        return mold.add({ at, normal, uv: [i / RINGS, v], rig, base: at, tint: WHITE });
      }));
    }
    mold.grid(rows, (j) => j === ABOVE);
  }
}

/** 肌の絵の中での、口の線の位置 */
const LIP_V = 0.64;

const FLESH = new Color(0xc99a86);
const GUM = new Color(0xd9cba6);
const THROAT = new Color(0x170908);

/** 口の中。閉じているときは唇の裏に隠れる */
function addMouth(mold: Mold): void {
  const depth = 0.235;
  const lengthwise = 22;
  const across = 12;
  for (const roof of [true, false]) {
    const rows: number[][] = [];
    for (let i = 0; i <= lengthwise; i++) {
      const s = 0.002 + (depth - 0.002) * (i / lengthwise) ** 1.3;
      const lip = surface(s, angleAt(s, lipLine(s)), new Vector3());
      const far = smoothstep(s, JAW.s * 0.7, depth);
      // 奥へ行くほど狭まり、のどで閉じる
      const half = Math.max(0, lip.x - 0.0008 - far * lip.x * 0.55);
      const room = (roof ? top(s) - lip.y : lip.y - bottom(s)) * 0.62 * (1 - far * 0.65);
      rows.push(Array.from({ length: across + 1 }, (_, k) => {
        const turn = (Math.PI * k) / across;
        const tongue = roof ? 0 : 0.35 * Math.exp(-(((k / across - 0.5) / 0.16) ** 2)) * smoothstep(s, 0.03, 0.06);
        const rise = Math.sin(turn) ** 0.7 * room * (1 - tongue);
        const at = new Vector3(Math.cos(turn) * half, lip.y + (roof ? rise : -rise), 0.5 - s - (roof ? 0 : 0.001));
        const normal = new Vector3(-Math.cos(turn) * 0.8, roof ? -1 : 1, 0.25).normalize();
        const jaw = roof ? lipShare(s) : s < JAW.s ? 1 : 1 - smoothstep(s, JAW.s, depth);
        const rim = Math.abs(k / across - 0.5) * 2;
        const plate = roof ? plateShare(s, 0) * rim ** 3 : 0;
        const tint = FLESH.clone().lerp(GUM, smoothstep(rim, 0.6, 1)).lerp(THROAT, smoothstep(s - rim * 0.015, 0.012, roof ? 0.11 : 0.085));
        // uv は、縁に並ぶ細かい歯を描くのに使う
        return mold.add({ at, normal, uv: [s, rim], rig: [jaw, 0, PART.mouth, plate], base: at, tint });
      }));
    }
    mold.grid(rows);
  }
}

function addEyes(mold: Mold): void {
  const { s, y, radius } = EYE;
  const [turns, bands] = [22, 14];
  for (const side of [1, -1]) {
    const centre = surface(s, angleAt(s, y), new Vector3());
    centre.x = (centre.x - radius * 0.28) * side;
    // 真横より、少し前と上を見る
    const out = new Vector3(side, 0.12, 0.2).normalize();
    const ahead = new Vector3(0, 0, 1).addScaledVector(out, -out.z).normalize();
    const up = new Vector3().crossVectors(ahead, out).multiplyScalar(side);
    const rows = Array.from({ length: bands + 1 }, (_, i) => {
      const lean = ((Math.PI * 0.62) * i) / bands;
      return Array.from({ length: turns + 1 }, (_, k) => {
        const turn = (Math.PI * 2 * k) / turns;
        const [a, b, c] = [Math.cos(lean), Math.sin(lean) * Math.cos(turn), Math.sin(lean) * Math.sin(turn)];
        const normal = new Vector3().addScaledVector(out, a).addScaledVector(ahead, b).addScaledVector(up, c);
        const at = centre.clone().addScaledVector(normal, radius).addScaledVector(out, -radius * a * 0.3);
        // 目の中での向きを tint に入れ、虹彩と瞳を描くのに使う
        return mold.add({ at, normal, uv: [0, 0], rig: [0, 0, PART.eye, 0], base: centre, tint: new Color(a, b, c) });
      });
    });
    mold.grid(rows);
  }
}

export function createBodyGeometry(): BufferGeometry {
  const mold = new Mold();
  addSkin(mold);
  addEyes(mold);
  addMouth(mold);
  return mold.cast();
}

/**
 * 肌の絵を描くための型紙。体の片側を平らに開き、絵の各点が体のどこにあたるかを持たせる。
 * aAt は（s, 高さ, 側線からの道のり。下が正, 背から腹までの割合）
 */
export function createPattern(): BufferGeometry {
  const at: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const point = new Vector3();
  const before = new Vector3();
  const columns = ABOVE + BELOW + 2;
  for (let i = 0; i <= RINGS; i++) {
    const s = ringAt(i);
    // 背から周りを細かくたどって、道のりを測る
    const fine = 160;
    const walked = [0];
    surface(s, 0, before);
    for (let k = 1; k <= fine; k++) {
      surface(s, (Math.PI * k) / fine, point);
      walked.push(walked[k - 1]! + point.distanceTo(before));
      before.copy(point);
    }
    const pathTo = (a: number) => {
      const k = clamp((a / Math.PI) * fine, 0, fine - 1e-6);
      return lerp(walked[Math.floor(k)]!, walked[Math.floor(k) + 1]!, k % 1);
    };
    const line = pathTo(angleAt(s, lateral(s)));
    anglesAt(s).forEach((a, j) => {
      surface(s, a, point);
      at.push(s, point.y, pathTo(a) - line, (top(s) - point.y) / Math.max(1e-5, top(s) - bottom(s)));
      uv.push(i / RINGS, j <= ABOVE ? (j / ABOVE) * LIP_V : LIP_V + ((j - ABOVE - 1) / BELOW) * (1 - LIP_V));
      if (i === RINGS || j === columns - 1 || j === ABOVE) return;
      const corner = i * columns + j;
      index.push(corner, corner + 1, corner + columns, corner + 1, corner + columns + 1, corner + columns);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('aAt', new Float32BufferAttribute(at, 4));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  // 描画に使わないが、three が頂点の数を知るのに要る
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3));
  return geometry.setIndex(index);
}

// ---- ひれ ----

interface FinPlan {
  readonly kind: number;
  /** 条の数。0 番目が前（尾びれでは上） */
  readonly rays: number;
  /** 前から何本が、硬い棘か */
  readonly spines: number;
  /** 棘の間で、膜がどれだけ切れ込むか */
  readonly notch: number;
  /** 先が後ろへ反る量 */
  readonly sweep: number;
  readonly thickness: number;
  readonly tint: Color;
  readonly side: number;
  /** 付け根と先。u は 0（前）〜1（後ろ） */
  base(u: number): Vector3;
  tip(u: number): Vector3;
}

const ROWS = 12;
const BETWEEN = 4;

function addFin(mold: Mold, plan: FinPlan): void {
  const { kind, rays, spines, notch, sweep, thickness, side, tint } = plan;
  const last = rays - 1;
  /** 膜の上の点。条の間では、先が少し切れ込む */
  const place = (u: number, v: number): Vector3 => {
    const between = (u * last) % 1;
    const cut = (u * last < spines - 0.5 ? notch : 0.035) * 4 * between * (1 - between);
    const [base, tip] = [plan.base(u), plan.tip(u)];
    const reach = v * (1 - cut);
    const at = base.clone().lerp(tip, reach);
    // 途中が前へふくらみ、先が後ろへ反る
    at.z += sweep * 4 * reach * (1 - reach);
    return at;
  };
  const columns = last * BETWEEN;
  const normalAt = (u: number, v: number) => {
    const e = 0.4 / columns;
    const along = place(Math.min(1, u + e), Math.max(v, 0.04)).sub(place(Math.max(0, u - e), Math.max(v, 0.04)));
    const outward = plan.tip(u).sub(plan.base(u));
    const normal = along.cross(outward).normalize();
    return normal.x * (side || 1) < 0 ? normal.negate() : normal;
  };
  // 両面を別々に張り、付け根に厚みを持たせる
  for (const face of [1, -1]) {
    const rows: number[][] = [];
    for (let c = 0; c <= columns; c++) {
      const u = c / columns;
      const base = plan.base(u);
      rows.push(Array.from({ length: ROWS + 1 }, (_, r) => {
        const v = r / ROWS;
        const normal = normalAt(u, v).multiplyScalar(face);
        const at = place(u, v).addScaledVector(normal, thickness * (1 - v) ** 1.6 + 0.0003);
        return mold.add({ at, normal, uv: [u * last, v], rig: [kind, u, v, side], base, tint });
      }));
    }
    mold.grid(rows);
  }
  for (let k = 0; k < spines; k++) addSpine(mold, plan, k / last, place);
}

/** 先の尖った棘 */
function addSpine(mold: Mold, { kind, rays, side, tint, base }: FinPlan, u: number, place: (u: number, v: number) => Vector3): void {
  const [around, segments] = [6, 6];
  const axis = place(u, 1).sub(place(u, 0)).normalize();
  const across = new Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
  const along = new Vector3().crossVectors(axis, across);
  const root = base(u);
  const pale = tint.clone().lerp(WHITE, 0.18);
  const rows = Array.from({ length: segments + 1 }, (_, r) => {
    const v = r / segments;
    const radius = lerp(0.003, 0.0004, v ** 0.8);
    return Array.from({ length: around + 1 }, (_, k) => {
      const turn = (Math.PI * 2 * k) / around;
      const normal = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(along, Math.sin(turn));
      const at = place(u, v * 1.03).addScaledVector(normal, radius);
      return mold.add({ at, normal, uv: [Math.round(u * (rays - 1)), v], rig: [kind, u, v, side], base: root, tint: pale });
    });
  });
  mold.grid(rows);
}

const OLIVE = new Color(0x596a30);
const TAIL_TINT = new Color(0x53622d);
const AMBER = new Color(0x857f45);
const PALE = new Color(0x969058);

const along = (s: number, y: number, x = 0) => new Vector3(x, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const spiny = curve([[0, 0.03], [0.12, 0.053], [0.3, 0.07], [0.45, 0.071], [0.7, 0.056], [0.9, 0.038], [1, 0.032]]);
  const soft = curve([[0, 0.05], [0.12, 0.071], [0.35, 0.084], [0.6, 0.076], [0.85, 0.056], [1, 0.034]]);
  const anal = curve([[0, 0.018], [0.09, 0.034], [0.18, 0.05], [0.36, 0.068], [0.6, 0.062], [0.85, 0.046], [1, 0.03]]);
  const spinyAt = (u: number) => 0.352 + 0.2 * u;
  const softAt = (u: number) => 0.55 + 0.15 * u;
  const analAt = (u: number) => 0.632 + 0.098 * u;
  /** 尾びれの先の形。中ほどが浅く切れ込み、上下の角は丸い */
  const tailReach = curve([[0, 0.966], [0.25, 0.97], [0.5, 0.981], [0.7, 0.995], [0.82, 1], [0.92, 0.988], [1, 0.95]]);
  const tailSpan = curve([[0, 0], [0.25, 0.035], [0.5, 0.072], [0.7, 0.103], [0.82, 0.121], [0.92, 0.132], [1, 0.13]]);
  return [
    {
      kind: FIN.spiny, rays: 10, spines: 10, notch: 0.26, sweep: 0.004, thickness: 0.0022, tint: OLIVE, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.005),
      tip: (u) => along(spinyAt(u) + 0.012 + 0.03 * u, top(spinyAt(u)) + spiny(u)),
    },
    {
      kind: FIN.soft, rays: 14, spines: 1, notch: 0.1, sweep: 0.02, thickness: 0.0036, tint: OLIVE, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.005),
      tip: (u) => along(softAt(u) + 0.03 + 0.042 * u, top(softAt(u)) + soft(u)),
    },
    {
      kind: FIN.soft, rays: 14, spines: 3, notch: 0.22, sweep: 0.016, thickness: 0.0034, tint: AMBER, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005),
      tip: (u) => along(analAt(u) + 0.022 + 0.045 * u, bottom(analAt(u)) - anal(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.0042, tint: TAIL_TINT, side: 0,
      base: (u) => along(0.828 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.053, -0.046, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.002);
      },
    },
  ];
}

/** 左右で対になるひれ。付け根の線と、そこから扇に開く条で決める */
function pairedFins(side: number): FinPlan[] {
  const fan = (axis: Vector3, edge: Vector3, spread: readonly [number, number], reach: (u: number) => number) => {
    axis.normalize();
    edge.addScaledVector(axis, -edge.dot(axis)).normalize();
    return (u: number) => {
      const lean = lerp(spread[0], spread[1], u);
      return new Vector3().addScaledVector(axis, Math.cos(lean) * reach(u)).addScaledVector(edge, Math.sin(lean) * reach(u));
    };
  };
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface(s, angleAt(s, y), new Vector3());
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.62 * side, -0.1, -0.8), new Vector3(0, -1, 0), [-0.42, 0.62],
    curve([[0, 0.07], [0.15, 0.1], [0.4, 0.112], [0.7, 0.096], [1, 0.058]]));
  const pelvic = fan(new Vector3(0.34 * side, -0.55, -0.8), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.5],
    curve([[0, 0.058], [0.2, 0.088], [0.5, 0.086], [1, 0.05]]));
  const shoulder = (u: number) => onSkin(0.31 + 0.01 * u, lerp(-0.032, -0.062, u), 0.003);
  const hip = (u: number) => onSkin(0.32 + 0.022 * u, bottom(0.33) + lerp(0.013, 0.007, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0022, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.12, sweep: 0.006, thickness: 0.0026, tint: AMBER, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export function createFinGeometry(): BufferGeometry {
  const mold = new Mold();
  for (const plan of [...medianFins(), ...pairedFins(1), ...pairedFins(-1)]) addFin(mold, plan);
  return mold.cast();
}
