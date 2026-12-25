import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Vector3 } from 'three';
import type { Curve } from './curve';
import { addFin, type FinDetail, type FinPlan } from './fins';
import { gillEdge, type Gill } from './gill';
import { addMouth, lipLine, skinRig, type Jaw, type MouthDetail } from './jaw';
import { Mold, PART } from './mold';

const { clamp, lerp, smoothstep } = MathUtils;

/** 群れや単独で泳ぐ魚の形。長さは体長を 1 とし、位置は鼻先からの距離 s で表す。種ごとの違いは、すべてここに数値で書く */
export interface Shape {
  /** 体が終わり、尾びれだけになる所 */
  readonly end: number;
  /** 背と腹の線、幅の半分、一番太い高さ、側線の高さ */
  readonly top: Curve;
  readonly bottom: Curve;
  readonly width: Curve;
  readonly widest: Curve;
  readonly lateral: Curve;
  /** 輪切りの丸み。1 で楕円、小さいほど角張る */
  readonly round: readonly [upper: number, lower: number];
  readonly eye: { readonly s: number; readonly y: number; readonly radius: number };
  readonly gill: Gill;
  /** えらぶたの縁の段の高さ */
  readonly gillStep: number;
  /** 口の線。先の高さ、s あたりの下がり方、終わる所。まっすぐでない口は、line に s から高さを返す式を書く */
  readonly lip: { readonly start: number; readonly fall: number; readonly end: number; readonly line?: Curve };
  /** 口とえらの開き方 */
  readonly jaw: Jaw;
  /** 体の表面から生えるので、表面を渡して決める */
  fins(surface: Surface): readonly FinPlan[];
}

/** 体の表面。a は背が 0、腹が π で、右半分だけを表す */
export interface Surface {
  at(s: number, a: number, out?: Vector3): Vector3;
  /** 高さ y にあたる a */
  angleAt(s: number, y: number): number;
  /** 腹の真ん中から表面をたどった道のり */
  bellyPath(s: number, a: number): number;
}

/** 面の細かさ。rings は前後、around は背から腹まで。eyes は目の面の数で、null なら目を作らない。mouth が null なら口は開かない */
export interface Detail {
  readonly rings: number;
  readonly around: number;
  readonly eyes: readonly [turns: number, bands: number] | null;
  readonly mouth: MouthDetail | null;
  readonly fins: FinDetail;
}

export function surfaceOf(shape: Shape): Surface {
  const { top, bottom, width, widest, round, eye, gillStep } = shape;
  const { inside } = gillEdge(shape.gill);
  const bellyPath = (s: number, a: number) => {
    const [across, deep, b] = [width(s), widest(s) - bottom(s), Math.PI - a];
    const pace = (x: number) => Math.hypot(across * Math.cos(x), deep * Math.sin(x));
    return (b / 6) * (pace(0) + 4 * pace(b / 2) + pace(b));
  };
  return {
    bellyPath,
    at(s, a, out = new Vector3()) {
      const upper = a < Math.PI / 2;
      const middle = widest(s);
      const height = upper ? top(s) - middle : middle - bottom(s);
      const power = round[upper ? 0 : 1];
      const y = middle + (upper ? 1 : -1) * height * Math.abs(Math.cos(a)) ** power;
      const across = Math.max(0, Math.sin(a)) ** power;
      // えらぶたは縁へ向かって浮き、段になって落ちる。目の周りはくぼむ
      const ahead = inside(s, y, bellyPath(s, a));
      const gill = gillStep * Math.exp(-Math.max(0, ahead) / 0.045) * smoothstep(ahead, -0.013, 0.003);
      const near = Math.hypot(s - eye.s, y - eye.y) / eye.radius;
      const socket = -0.13 * eye.radius * (1 - smoothstep(near, 0.7, 1.15));
      return out.set(width(s) * across + (gill + socket) * smoothstep(across, 0.1, 0.75) * smoothstep(s, 0, 0.02), y, 0.5 - s);
    },
    angleAt(s, y) {
      const middle = widest(s);
      const upper = y >= middle;
      const height = upper ? top(s) - middle : middle - bottom(s);
      if (height < 1e-6) return Math.PI / 2;
      const a = Math.acos(clamp(Math.abs(y - middle) / height, 0, 1) ** (1 / round[upper ? 0 : 1]));
      return upper ? a : Math.PI - a;
    },
  };
}

/** 肌の絵の横の位置 u（0〜1）が、体のどこにあたるか。頭ほど、えらぶたの縁のあたりはさらに細かい */
function placing(shape: Shape): (u: number) => number {
  const steps = 1200;
  const placeOf = (x: number) => shape.end * x ** 1.4;
  const crowd = [0];
  for (let k = 1; k <= steps; k++) crowd.push(crowd[k - 1]! + 1 + 1.3 * Math.exp(-(((placeOf(k / steps) - shape.gill.s) / 0.04) ** 2)));
  return (u) => {
    const want = clamp(u, 0, 1) * crowd[steps]!;
    let [low, high] = [0, steps];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (crowd[middle]! <= want) low = middle;
      else high = middle;
    }
    return placeOf((low + (want - crowd[low]!) / (crowd[high]! - crowd[low]!)) / steps);
  };
}

/** 輪切りの位置を、絵の横の位置 u で並べる。口が開くなら、一番近い輪切りを口角に合わせる */
function ringsOf(shape: Shape, { rings, mouth }: Detail): readonly { readonly u: number; readonly s: number }[] {
  const place = placing(shape);
  const { end } = shape.lip;
  const us = Array.from({ length: rings + 1 }, (_, i) => i / rings);
  if (mouth) {
    let [low, high] = [0, 1];
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2;
      if (place(middle) < end) low = middle;
      else high = middle;
    }
    us[clamp(Math.round(low * rings), 2, rings - 1)] = low;
  }
  return us.map((u) => ({ u, s: place(u) }));
}

/** 輪切りの周りの分割。口が開くなら、口の線の所を上唇と下唇として2つ重ねる。値は背から腹までの割合 */
function columnsOf(shape: Shape, surface: Surface, { around, mouth }: Detail): { readonly upper: number; at(s: number): readonly number[] } {
  const even = Array.from({ length: around + 1 }, (_, j) => j / around);
  if (!mouth) return { upper: around, at: () => even };
  const { end } = shape.lip;
  const line = lipLine(shape);
  // 鼻先では輪切りがつぶれるので、少し後ろの値を使う
  const seamAt = (s: number) => clamp(surface.angleAt(Math.max(s, end * 0.1), line(Math.max(s, end * 0.1))) / Math.PI, 0.3, 0.85);
  const upper = Math.round(around * clamp(seamAt(end * 0.6), 0.45, 0.72));
  return {
    upper,
    at(s) {
      const seam = s <= end ? seamAt(s) : lerp(seamAt(end), upper / around, smoothstep(s, end, end + 0.14));
      return [
        ...Array.from({ length: upper + 1 }, (_, j) => (seam * j) / upper),
        ...Array.from({ length: around - upper + 1 }, (_, j) => lerp(seam, 1, j / (around - upper))),
      ];
    },
  };
}

function addSkin(mold: Mold, shape: Shape, surface: Surface, detail: Detail): void {
  const [du, dv, from] = [new Vector3(), new Vector3(), new Vector3()];
  const normalAt = (s: number, a: number) => {
    if (s < 1e-5) return new Vector3(0, 0, 1);
    const [ds, da] = [Math.min(0.003, s * 0.5), 0.03];
    du.copy(surface.at(Math.min(shape.end, s + ds), a, from)).sub(surface.at(s - ds, a, from));
    dv.copy(surface.at(s, Math.min(Math.PI, a + da), from)).sub(surface.at(s, Math.max(0, a - da), from));
    const normal = new Vector3().crossVectors(dv, du);
    // 背と腹の真ん中は、左右の継ぎ目が見えないように真上か真下を向ける
    if (a < 1e-6 || a > Math.PI - 1e-6) normal.x = 0;
    return normal.normalize();
  };
  const rings = ringsOf(shape, detail);
  const { upper, at: columnsAt } = columnsOf(shape, surface, detail);
  const rigAt = skinRig(shape);
  for (const side of [1, -1]) {
    mold.grid(rings.map(({ u, s }) => {
      const columns = columnsAt(s);
      return columns.map((v, j) => {
        const at = surface.at(s, Math.PI * v);
        const normal = normalAt(s, Math.PI * v);
        const moved = rigAt(s, at, surface.bellyPath(s, Math.PI * v), j <= upper ? null : (j - upper - 1) / (columns.length - upper - 2));
        at.x *= side;
        normal.x *= side;
        return mold.add({ at, normal, uv: [u, v], ...moved });
      });
    }), (j) => detail.mouth !== null && j === upper);
  }
  if (detail.mouth) addMouth(mold, shape, surface, rings.map(({ s }) => s).filter((s) => s <= shape.lip.end + 1e-6), detail.mouth);
}

function addEyes(mold: Mold, { eye: { s, y, radius } }: Shape, surface: Surface, [turns, bands]: readonly [number, number]): void {
  for (const side of [1, -1]) {
    const centre = surface.at(s, surface.angleAt(s, y));
    centre.x = (centre.x - radius * 0.3) * side;
    // 真横より、少し前と上を見る
    const out = new Vector3(side, 0.12, 0.16).normalize();
    const ahead = new Vector3(0, 0, 1).addScaledVector(out, -out.z).normalize();
    const up = new Vector3().crossVectors(ahead, out).multiplyScalar(side);
    mold.grid(Array.from({ length: bands + 1 }, (_, i) => {
      const lean = ((Math.PI * 0.6) * i) / bands;
      return Array.from({ length: turns + 1 }, (_, k) => {
        const turn = (Math.PI * 2 * k) / turns;
        const [a, b, c] = [Math.cos(lean), Math.sin(lean) * Math.cos(turn), Math.sin(lean) * Math.sin(turn)];
        const normal = new Vector3().addScaledVector(out, a).addScaledVector(ahead, b).addScaledVector(up, c);
        const at = centre.clone().addScaledVector(normal, radius).addScaledVector(out, -radius * a * 0.42);
        // 目の中での向きを tint に入れ、虹彩と瞳を描くのに使う
        return mold.add({ at, normal, uv: [0, 0], rig: [0, 0, PART.eye, 0], base: centre, tint: new Color(a, b, c) });
      });
    }));
  }
}

export function createBody(shape: Shape, detail: Detail): BufferGeometry {
  const mold = new Mold();
  const surface = surfaceOf(shape);
  addSkin(mold, shape, surface, detail);
  if (detail.eyes) addEyes(mold, shape, surface, detail.eyes);
  return mold.cast();
}

export function createFins(shape: Shape, detail: Detail): BufferGeometry {
  const mold = new Mold();
  for (const plan of shape.fins(surfaceOf(shape))) addFin(mold, plan, detail.fins);
  return mold.cast();
}

/**
 * 肌の絵を描くための型紙。体の片側を平らに開き、絵の各点が体のどこにあたるかを持たせる。
 * aAt は（s, 高さ, 側線からの道のり。下が正, 腹の真ん中からの道のり）、aLevel は背から腹までの割合
 */
export function createPattern(shape: Shape): BufferGeometry {
  const surface = surfaceOf(shape);
  const place = placing(shape);
  const [columns, rows] = [180, 48];
  const at: number[] = [];
  const level: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const [point, before] = [new Vector3(), new Vector3()];
  for (let i = 0; i <= columns; i++) {
    const s = place(i / columns);
    // 背から周りを細かくたどって、道のりを測る
    const walked = [0];
    surface.at(s, 0, before);
    for (let j = 1; j <= rows; j++) {
      surface.at(s, (Math.PI * j) / rows, point);
      walked.push(walked[j - 1]! + point.distanceTo(before));
      before.copy(point);
    }
    const k = clamp((surface.angleAt(s, shape.lateral(s)) / Math.PI) * rows, 0, rows - 1e-6);
    const line = lerp(walked[Math.floor(k)]!, walked[Math.floor(k) + 1]!, k % 1);
    const [high, low] = [shape.top(s), shape.bottom(s)];
    for (let j = 0; j <= rows; j++) {
      const a = (Math.PI * j) / rows;
      surface.at(s, a, point);
      at.push(s, point.y, walked[j]! - line, surface.bellyPath(s, a));
      level.push((high - point.y) / Math.max(1e-5, high - low));
      uv.push(i / columns, j / rows);
      if (i === columns || j === rows) continue;
      const corner = i * (rows + 1) + j;
      index.push(corner, corner + 1, corner + rows + 1, corner + 1, corner + rows + 2, corner + rows + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('aAt', new Float32BufferAttribute(at, 4));
  geometry.setAttribute('aLevel', new Float32BufferAttribute(level, 1));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  // 描画に使わないが、three が頂点の数を知るのに要る
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3));
  return geometry.setIndex(index);
}
