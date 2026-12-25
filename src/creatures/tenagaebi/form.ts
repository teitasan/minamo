import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { Mold, type Vertex } from '../fish/mold';
import { addBall, addPatch, addTube, joints } from '../shell/form';
import type { Level } from '../shoal';

/** テナガエビの形。写真から測った割合で、頭胸甲の後ろの縁は額角の先から 0.44。はさみ脚は、大きな雄の長さで作る */

const { clamp, lerp, smoothstep } = MathUtils;
/** 丸い先を滑らかにするため、先ほど細かく刻む */
const crowd = (v: number) => 1 - (1 - v) ** 1.8;

/** 部位の番号。aRig の x に入れる */
export const LIMB = { trunk: 0, tail: 1, leg: 2, arm: 3, feeler: 4, paddle: 5, fan: 6, eye: 7, palp: 8, beak: 9, scale: 10, flesh: 11, stalk: 12 } as const;

/** 芯の線の高さと、そこから甲の上と下、横の縁まで。どれも額角の先からの距離 s で決まる */
const middle = curve([[0.1, 0.044], [0.2, 0.03], [0.32, 0.012], [0.44, 0.004], [0.52, 0.022], [0.59, 0.034], [0.66, 0.026], [0.74, -0.008], [0.84, -0.06], [1, -0.106]]);
const above = curve([[0.1, 0.012], [0.14, 0.03], [0.2, 0.054], [0.32, 0.072], [0.44, 0.077], [0.52, 0.072], [0.6, 0.068], [0.68, 0.058], [0.76, 0.044], [0.84, 0.029], [1, 0.01]]);
const below = curve([[0.1, 0.012], [0.14, 0.026], [0.2, 0.046], [0.3, 0.072], [0.36, 0.079], [0.44, 0.08], [0.52, 0.075], [0.6, 0.068], [0.68, 0.056], [0.76, 0.042], [0.84, 0.028], [1, 0.01]]);
const aside = curve([[0.1, 0.014], [0.14, 0.034], [0.2, 0.053], [0.32, 0.069], [0.44, 0.072], [0.52, 0.066], [0.6, 0.058], [0.68, 0.047], [0.76, 0.035], [0.84, 0.023], [1, 0.01]]);

const along = (s: number, y: number, x = 0) => new Vector3(x, y, 0.5 - s);
const core = (s: number) => along(s, middle(s));
/** 芯の線に垂直で、背の側を向く */
function upAt(s: number): Vector3 {
  const ahead = core(s - 0.01).sub(core(s + 0.01)).normalize();
  return new Vector3(0, ahead.z, -ahead.y);
}

/** 頭胸甲、6つの腹節、尾の扇の継ぎ目。腹はここで折れ曲がる */
export const SEAMS = [0.44, 0.492, 0.562, 0.634, 0.69, 0.745, 0.842] as const;
/** 継ぎ目の芯の点（高さと前後） */
export const PIVOTS = SEAMS.map((s) => core(s));
/** s が何番目の節か。継ぎ目では .5 になる */
const nodeAt = (s: number) => {
  let i = 0;
  while (i < SEAMS.length && s > SEAMS[i]!) i++;
  const [from, to] = [SEAMS[i - 1] ?? 0.3, SEAMS[i] ?? 1];
  return i - 0.5 + clamp((s - from) / (to - from), 0, 1);
};

/** 甲の縁が届く、背からの角度 */
const WRAP = 2.35;
/** 甲の表面。turn は背からの角度、grow は外へのふくらみ、hang は下の縁の垂れ */
function shellAt(s: number, turn: number, grow: number, hang = 1): Vector3 {
  const rise = Math.cos(turn);
  const tall = rise > 0 ? rise * (above(s) + grow) : ((rise / -Math.cos(WRAP)) * (below(s) + grow)) * hang;
  return core(s).addScaledVector(upAt(s), tall).setX(Math.sin(turn) * (aside(s) + grow));
}

/** はさみ脚の折れ目。肩、長節と腕節の間、手首、指の付け根、指の先 */
const ARM = [
  [0.032, -0.044, 0.195], [0.34, 0.055, 0.18], [0.52, 0.0, 0.365], [0.485, -0.05, 0.53], [0.37, -0.092, 0.63],
] as const;
export const armAt = (joint: number) => new Vector3(...ARM[joint]!);

/** 柄の先の目 */
export const EYE = along(0.166, 0.062, 0.049);

/** 色は、どの部位も skin.ts で決める */
const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();

/** 映り方ごとの、面の割り方。遠くでは細い脚が消えないように太らせる */
interface Detail {
  readonly around: number;
  readonly carapace: number;
  readonly node: number;
  readonly limb: readonly [around: number, steps: number];
  readonly arm: readonly [around: number, steps: number];
  readonly thread: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  readonly blade: readonly [columns: number, rows: number];
  readonly teeth: number;
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { around: 20, carapace: 16, node: 5, limb: [5, 14], arm: [8, 26], thread: [3, 22], eye: [14, 9], blade: [6, 8], teeth: 13, thick: 1 },
  mid: { around: 10, carapace: 6, node: 2, limb: [3, 8], arm: [5, 12], thread: [3, 9], eye: [7, 5], blade: [2, 4], teeth: 7, thick: 1.25 },
  far: { around: 6, carapace: 2, node: 1, limb: [3, 3], arm: [3, 5], thread: [2, 4], eye: [4, 3], blade: [1, 2], teeth: 2, thick: 1.8 },
};

/** 左右を裏返して型に足す。右側だけを作れば、左側がぴったり対称になる */
class Mirror extends Mold {
  constructor(private readonly other: Mold) { super(); }

  override add({ at, normal, base, rig: [part, order, v, side], ...rest }: Vertex): number {
    const flip = (from: Vector3) => new Vector3(-from.x, from.y, from.z);
    return this.other.add({ ...rest, at: flip(at), normal: flip(normal), base: flip(base), rig: [part, order, v, -side] });
  }

  override triangle(a: number, b: number, c: number): void { this.other.triangle(a, b, c); }
}

/** 頭胸甲。前の縁は、目のくぼみと、その下の角ばった張り出しを通る */
function addCarapace(mold: Mold, { around, carapace }: Detail): void {
  const front = curve([[0, 0.225], [0.55, 0.205], [0.95, 0.19], [1.35, 0.158], [1.75, 0.17], [WRAP, 0.205]]);
  addPatch(mold, {
    at: (u, v) => {
      const turn = lerp(-WRAP, WRAP, u);
      const back = SEAMS[0] + 0.012 - 0.012 * smoothstep(Math.abs(turn), 1.7, WRAP);
      return shellAt(lerp(front(Math.abs(turn)), back, v), turn, 0.0025 * v, 1 - 0.12 * smoothstep(v, 0.8, 1));
    },
    columns: around, rows: carapace,
    inside: (_, v) => core(lerp(0.2, SEAMS[0], v)),
    rig: () => [LIMB.trunk, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 腹節。前の節の下へ潜り込み、2番目の側板だけは、エビの仲間らしく前後の節の上に被さる */
function addNodes(mold: Mold, { around, node }: Detail): void {
  for (let k = 1; k <= 6; k++) {
    const [from, to] = [SEAMS[k - 1]! - 0.012, SEAMS[k]! + (k === 6 ? 0.004 : 0.007)];
    const saddle = k === 2 ? 1 : 0;
    addPatch(mold, {
      at: (u, v) => {
        const turn = lerp(-WRAP, WRAP, u);
        const low = smoothstep(Math.abs(turn), 1.25, 2.1);
        const s = lerp(from, to, v) + saddle * low * lerp(-0.014, 0.008, v);
        const grow = lerp(-0.004, 0.0025, v) + 0.0035 * Math.sin(Math.PI * v) + saddle * low * 0.005 * (1 - v) - (k === 6 ? 0.013 * smoothstep(v, 0.55, 1) : 0);
        // 側板の下の縁は、節ごとに丸く垂れる
        return shellAt(s, turn, grow, 1.02 - 0.34 * Math.abs(2 * v - 1) ** 2.4 * low);
      },
      columns: around, rows: node, inside: () => core((from + to) / 2),
      rig: (_, v) => [LIMB.tail, k, v, 0], base: ORIGIN, tint: () => BLANK,
    });
  }
}

/** 甲の内側の身。頭の前と、腹の下に見える */
function addFlesh(mold: Mold, { around, carapace, node }: Detail): void {
  const [from, to] = [0.1, 0.868];
  const s = (v: number) => lerp(from, to, v);
  addTube(mold, {
    path: (v) => core(s(v)).addScaledVector(upAt(s(v)), (above(s(v)) - below(s(v))) * 0.46),
    radius: (v) => {
      const close = Math.sqrt(Math.min(1, v * 14, (1 - v) * 30));
      return [aside(s(v)) * 0.93 * close, (above(s(v)) + below(s(v))) * 0.46 * close];
    },
    around: Math.max(6, around / 2), steps: Math.round(carapace * 0.6 + node * 2),
    rig: (_, v) => [LIMB.flesh, nodeAt(s(v)), v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 額角。薄い刃で、上の縁に前を向いた歯が並び、頭胸甲の背へ続く */
function addBeak(mold: Mold, { teeth, thick }: Detail): void {
  const upper = curve([[0, 0.112], [0.06, 0.114], [0.12, 0.106], [0.2, 0.0905], [0.25, 0.085], [0.29, 0.074]]);
  const lower = curve([[0, 0.11], [0.03, 0.094], [0.07, 0.081], [0.12, 0.075], [0.2, 0.066], [0.29, 0.066]]);
  addPatch(mold, {
    at: (u, v) => {
      const place = v * teeth;
      const step = Math.min(teeth - 1, Math.floor(place));
      const part = place - step;
      // 歯は前へ傾く。先は、付け根のすぐ後ろで立ち上がる
      const s = ((step + (part < 0.5 ? part * 0.36 : 0.18 + (part - 0.5) * 1.64)) / teeth) * 0.28;
      const tooth = (1 - Math.abs(2 * part - 1)) * 0.0068 * smoothstep(s, -0.01, 0.03);
      const turn = u * Math.PI * 2;
      const [top, low, rise] = [upper(s), lower(s), Math.sin(turn)];
      // 下の縁には、3つだけ小さな歯がある
      const under = step === 2 || step === 3 || step === 5 ? Math.max(0, -rise) * tooth * 0.7 : 0;
      return along(s, (top + low) / 2 + (rise * (top - low)) / 2 + Math.max(0, rise) * tooth - under, Math.cos(turn) * 0.0062 * Math.sqrt(thick) * smoothstep(s, -0.03, 0.09));
    },
    columns: 4, rows: teeth * 2,
    inside: (_, v) => along(v * 0.28, (upper(v * 0.28) + lower(v * 0.28)) / 2),
    rig: (_, v) => [LIMB.beak, 0, v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

function addEye(mold: Mold, { eye: [around, steps], thick }: Detail): void {
  const root = along(0.185, 0.05, 0.02);
  addBall(mold, { centre: EYE, radii: [0.0205, 0.0215, 0.0225], around, steps, rig: () => [LIMB.eye, 0, 0, 1], base: EYE, tint: () => BLANK });
  if (thick < 1.5) {
    addTube(mold, {
      path: (v) => root.clone().lerp(EYE, v), radius: (v) => [lerp(0.01, 0.0155, v), lerp(0.01, 0.0155, v)],
      around: Math.max(4, around / 2), steps: 2, rig: (_, v) => [LIMB.stalk, 0, v, 1], base: ORIGIN, tint: () => BLANK,
    });
  }
}

/** なめらかに反る、先の細い糸 */
function addThread(mold: Mold, points: readonly Vector3[], kind: number, width: number, { thread: [around, steps], thick }: Detail, share = 1): void {
  const line = new CatmullRomCurve3([...points]);
  const [start, end] = [points[0]!, points[points.length - 1]!];
  const bend = points[1]!.clone().sub(start).cross(end.clone().sub(points[1]!)).normalize();
  addTube(mold, {
    path: (v) => line.getPoint(v), up: bend,
    radius: (v) => { const r = width * lerp(1, 0.32, v) * thick; return [r, r]; },
    around, steps: Math.max(2, Math.round(steps * share)),
    rig: (_, v) => [LIMB.feeler, kind, v, 1], base: start, tint: () => BLANK,
  });
}

/** 触角と、その付け根。長い一対は後ろへ大きく反り、短い三対は額角の下から前へ開く */
function addFeelers(mold: Mold, level: Level, detail: Detail): void {
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const long = [at(0.04, 0.022, 0.42), at(0.085, 0.06, 0.55), at(0.2, 0.14, 0.625), at(0.36, 0.215, 0.5), at(0.445, 0.245, 0.2), at(0.45, 0.235, -0.16)];
  addThread(mold, long, 0, 0.0036, detail);
  const tip = at(0.018, 0.058, 0.455);
  addThread(mold, [tip, at(0.04, 0.125, 0.58), at(0.085, 0.21, 0.64), at(0.17, 0.27, 0.665)], 1, 0.0036, detail, 0.6);
  if (level === 'far') return;
  addThread(mold, [tip, at(0.05, 0.075, 0.57), at(0.125, 0.06, 0.645), at(0.22, 0.015, 0.645)], 2, 0.0034, detail, 0.6);
  if (level === 'near') addThread(mold, [tip, at(0.026, 0.09, 0.53), at(0.04, 0.125, 0.6)], 1, 0.0032, detail, 0.3);
  const [around, steps] = [detail.limb[0], level === 'near' ? 6 : 2];
  const stalk = (from: Vector3, to: Vector3, wide: number) => addTube(mold, {
    path: (v) => from.clone().lerp(to, v),
    // 3つの節が、少しずつ細くなる
    radius: (v) => { const r = wide * lerp(1, 0.62, v) * (1 + 0.12 * Math.cos(v * Math.PI * 6)) * (1 - 0.6 * smoothstep(v, 0.84, 1)); return [r, r]; },
    around, steps, rig: (_, v) => [LIMB.stalk, 0, v, 1], base: ORIGIN, tint: () => BLANK,
  });
  stalk(along(0.16, 0.042, 0.015), tip, 0.0125);
  stalk(along(0.17, 0.012, 0.034), long[0]!, 0.013);
  // 触角の付け根に被さる、透けたうちわ形の板
  addPatch(mold, {
    at: (u, part) => {
      const v = crowd(part);
      const wide = 0.021 * Math.sqrt(clamp(v * 7, 0, 1)) * Math.sqrt(1 - clamp((v - 0.72) / 0.28, 0, 1) ** 2);
      const across = 2 * u - 1;
      return along(lerp(0.16, 0.018, v), lerp(0.02, 0.05, v) - 0.006 * across * across, lerp(0.036, 0.044, v) + across * wide);
    },
    columns: level === 'near' ? 4 : 2, rows: level === 'near' ? 8 : 3,
    rig: (u, v) => [LIMB.scale, u, crowd(v), 1], base: ORIGIN, tint: () => BLANK,
  });
}

/** 体より長いはさみ脚。手は細長く、内側の指だけが動く */
function addArm(mold: Mold, { arm: [around, steps], thick }: Detail): void {
  const points = ARM.map((_, i) => armAt(i));
  const path = joints(points, 0.07);
  const width = curve([[0, 0.002], [0.1, 0.0115], [0.4, 0.0128], [0.94, 0.0155], [1, 0.0165], [1.06, 0.014], [1.5, 0.0145], [1.94, 0.0178], [2, 0.017], [2.06, 0.015], [2.5, 0.0195], [2.95, 0.018], [3.05, 0.0102], [3.5, 0.0082], [3.9, 0.0052], [4, 0.0012]]);
  addTube(mold, {
    path, radius: (v) => { const r = width(v * 4) * thick; return [r, r * 0.92]; }, around, steps,
    rig: (_, v) => [LIMB.arm, v * 4, v, 1], base: points[0]!, tint: () => BLANK,
  });
  const [knuckle, tip] = [points[3]!, points[4]!];
  const inward = new Vector3(-0.0135, 0.002, -0.005);
  addTube(mold, {
    path: (v) => knuckle.clone().lerp(tip, lerp(-0.12, 0.99, v)).addScaledVector(inward, Math.sin(Math.PI * clamp(v * 0.86 + 0.14, 0, 1)) * 1.25),
    radius: (v) => { const r = curve([[0, 0.007], [0.2, 0.0092], [0.7, 0.0062], [1, 0.001]])(v) * thick; return [r, r]; },
    around: Math.max(3, around - 2), steps: Math.max(2, Math.round(steps * 0.3)),
    rig: (_, v) => [LIMB.arm, 5, lerp(0.76, 1, v), 1], base: points[0]!, tint: () => BLANK,
  });
}

/** 脚の付け根の節。胸の下に、左右5つずつ並ぶ */
function addHips(mold: Mold): void {
  for (const [s, size] of [[0.275, 0.8], [0.305, 1.15], [0.34, 0.9], [0.375, 0.9], [0.41, 0.85]] as const) {
    const centre = along(s, middle(s) - below(s) * 0.7, 0.033);
    addBall(mold, {
      centre, radii: [0.021 * size, 0.014 * size, 0.0145 * size], around: 7, steps: 4,
      rig: () => [LIMB.stalk, 1, 0.3, 1], base: ORIGIN, tint: () => BLANK,
    });
  }
}

/** 細い脚。腿節の先の膝が上がり、先は水底に着く。heading は真横から前への角度 */
function addLeg(mold: Mold, hip: Vector3, heading: number, order: number, { limb: [around, steps], thick }: Detail): void {
  const at = (reach: number, y: number) => new Vector3(Math.cos(heading) * reach, y, Math.sin(heading) * reach).add(new Vector3(hip.x, 0, hip.z));
  const path = joints([hip, at(0.095, 0.006), at(0.145, -0.03), at(0.195, -0.095), at(0.21, -0.117)], 0.16);
  addTube(mold, {
    path, up: new Vector3(-Math.sin(heading), 0, Math.cos(heading)),
    radius: (v) => { const r = curve([[0, 0.007], [0.035, 0.0105], [0.12, 0.0092], [0.18, 0.0076], [0.5, 0.0058], [0.8, 0.0042], [1, 0.0014]])(v) * thick; return [r, r]; },
    around, steps, rig: (_, v) => [LIMB.leg, order, v, 1], base: hip, tint: () => BLANK,
  });
}

/** 口の下で小さく動く、いちばん前のはさみ脚と顎脚 */
function addPalps(mold: Mold, level: Level, { limb: [around, steps], thick }: Detail): void {
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const palp = (points: readonly Vector3[], wide: number, order: number) => addTube(mold, {
    path: joints(points, 0.16), radius: (v) => { const r = wide * lerp(1, 0.3, v) * Math.sqrt(Math.min(1, 0.05 + v * 9)) * (1 + 0.25 * Math.sin(v * Math.PI)) * thick; return [r, r]; },
    around, steps: Math.max(3, Math.round(steps * 0.7)),
    rig: (_, v) => [LIMB.palp, order, v, 1], base: points[0]!, tint: () => BLANK,
  });
  palp([at(0.032, -0.036, 0.225), at(0.085, -0.03, 0.28), at(0.082, -0.066, 0.36), at(0.05, -0.1, 0.42)], 0.0056, 0);
  if (level === 'near') palp([at(0.014, -0.012, 0.27), at(0.024, -0.03, 0.35), at(0.022, -0.012, 0.42), at(0.016, -0.03, 0.475)], 0.0072, 1);
}

/** 腹の下の、泳ぐための脚。左右5対で、どれも2枚に分かれる */
function addPaddles(mold: Mold, level: Level): void {
  for (let k = 1; k <= 5; k++) {
    const s = lerp(SEAMS[k - 1]!, SEAMS[k]!, 0.55);
    const base = core(s).addScaledVector(upAt(s), -below(s) * 0.62).setX(aside(s) * 0.5);
    const long = lerp(0.074, 0.056, (k - 1) / 4);
    for (const blade of level === 'near' ? [0, 1] : [0]) {
      addPatch(mold, {
        at: (u, part) => {
          const v = crowd(part);
          const wide = (blade ? 0.0085 : 0.0125) * smoothstep(v, -0.35, 0.4) * Math.sqrt(1 - clamp((v - 0.5) / 0.5, 0, 1) ** 2) * (2 * u - 1);
          const lean = 0.25 + blade * 0.35 + v * 0.3;
          return new Vector3(wide * 0.5 + (0.012 - blade * 0.02) * v, -Math.cos(lean) * long * v + wide * 0.3, -Math.sin(lean) * long * v + wide * 0.8).add(base);
        },
        columns: level === 'near' ? 2 : 1, rows: level === 'near' ? 4 : 2,
        rig: (_, v) => [LIMB.paddle, k, crowd(v), 1], base, tint: () => BLANK,
      });
    }
  }
}

/** 尾の扇。真ん中の尖った板と、左右2枚ずつの丸い板 */
function addFan(mold: Mold, { blade: [columns, rows] }: Detail): void {
  const mirror = new Mirror(mold);
  const root = SEAMS[6] - 0.012;
  const back = core(root + 0.02).sub(core(root - 0.02)).normalize();
  const up = upAt(root);
  /** turn は外への開き、roof は外の縁が下がる傾き */
  const leaf = (into: Mold, turn: number, roof: number, long: number, wide: number, drop: number, kind: number) => {
    const ahead = back.clone().applyAxisAngle(up, turn);
    const across = new Vector3().crossVectors(up, ahead).applyAxisAngle(ahead, roof);
    const base = core(root).addScaledVector(up, -drop).add(new Vector3(kind * 0.0065, 0, 0));
    addPatch(into, {
      at: (u, part) => {
        const [off, v] = [2 * u - 1, crowd(part)];
        const half = kind === 0
          ? lerp(wide, wide * 0.26, v ** 0.8) * Math.sqrt(1 - clamp((v - 0.94) / 0.06, 0, 1) ** 2 * 0.9)
          : wide * smoothstep(v, -0.25, 0.55) * Math.sqrt(1 - clamp((v - 0.62) / 0.38, 0, 1) ** 2);
        return base.clone().addScaledVector(ahead, long * v).addScaledVector(across, off * half)
          .addScaledVector(up, (kind === 0 ? 0.009 * (1 - v) : 0.003) * (1 - off * off) + (kind === 0 ? -0.008 * v : 0.026 * v * v));
      },
      columns, rows, rig: (u, v) => [LIMB.fan, u, crowd(v), kind], base, tint: () => BLANK,
    });
  };
  leaf(mold, 0, 0, 0.152, 0.0205, -0.0145, 0);
  for (const half of [mold, mirror]) {
    leaf(half, 0.24, 0.36, 0.178, 0.026, 0, 1);
    leaf(half, 0.52, 0.55, 0.182, 0.03, 0.005, 2);
  }
}

export function buildShrimp(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addFlesh(mold, detail);
  addCarapace(mold, detail);
  addNodes(mold, detail);
  addBeak(mold, detail);
  addFan(mold, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addEye(half, detail);
    addFeelers(half, level, detail);
    addArm(half, detail);
    if (level !== 'far') {
      addPalps(half, level, detail);
      addPaddles(half, level);
    }
    if (level === 'near') addHips(half);
    ([[0.34, 0.6], [0.375, -0.05], [0.41, -0.72]] as const).forEach(([s, heading], order) =>
      addLeg(half, along(s, middle(s) - below(s) * 0.66, 0.034), heading, order, detail));
  }
}
