import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { LIMB } from '../nihonzarigani/form';
import { addBall, addPatch, addTube, joints, Mirror, tubeAt, type Rig, type Tube } from '../shell/form';
import type { Level } from '../shoal';

/**
 * アメリカザリガニの形。写真と銅版画から測った割合で、頭胸甲の後ろの縁は額角の先から 0.51、幅は 0.24。
 * はさみは育った雄の大きさで作り、棘と粒は一つずつ立体で植える。部位の番号は、ニホンザリガニと同じものを使う
 */

const { clamp, lerp, smoothstep } = MathUtils;

/** 芯の線の高さと、そこから殻の上と下、横の縁まで。どれも額角の先からの距離 s で決まる */
const middle = curve([[0, 0.066], [0.08, 0.056], [0.15, 0.043], [0.25, 0.031], [0.35, 0.026], [0.45, 0.025], [0.52, 0.026], [0.62, 0.027], [0.7, 0.022], [0.78, 0.011], [0.845, -0.003], [0.92, -0.02], [1, -0.042]]);
const above = curve([[0, 0.003], [0.03, 0.013], [0.07, 0.029], [0.1, 0.041], [0.15, 0.063], [0.25, 0.09], [0.35, 0.104], [0.44, 0.107], [0.51, 0.098], [0.56, 0.086], [0.62, 0.079], [0.7, 0.072], [0.78, 0.062], [0.845, 0.05], [0.88, 0.04]]);
const below = curve([[0, 0.003], [0.07, 0.03], [0.12, 0.046], [0.17, 0.07], [0.25, 0.095], [0.35, 0.108], [0.45, 0.108], [0.52, 0.092], [0.56, 0.078], [0.62, 0.074], [0.7, 0.067], [0.78, 0.056], [0.845, 0.043], [0.88, 0.034]]);
const aside = curve([[0, 0.024], [0.05, 0.045], [0.09, 0.063], [0.12, 0.078], [0.17, 0.095], [0.25, 0.109], [0.32, 0.114], [0.4, 0.119], [0.46, 0.115], [0.51, 0.103], [0.56, 0.096], [0.65, 0.092], [0.75, 0.083], [0.845, 0.069], [0.88, 0.062]]);

const along = (s: number, y: number, x = 0) => new Vector3(x, y, 0.5 - s);
const core = (s: number) => along(s, middle(s));
/** 芯の線に垂直で、背の側を向く */
function upAt(s: number): Vector3 {
  const ahead = core(s - 0.01).sub(core(s + 0.01)).normalize();
  return new Vector3(0, ahead.z, -ahead.y);
}

/** 頭胸甲、6つの腹節、尾の扇の継ぎ目。腹はここで折れ曲がる */
const SEAMS = [0.505, 0.55, 0.612, 0.674, 0.735, 0.792, 0.846] as const;
/** 継ぎ目の芯の点 */
export const PIVOTS = SEAMS.map((s) => core(s));
/** s が何番目の節か。継ぎ目では .5 になる */
const nodeAt = (s: number) => {
  let i = 0;
  while (i < SEAMS.length && s > SEAMS[i]!) i++;
  const [from, to] = [SEAMS[i - 1] ?? 0.38, SEAMS[i] ?? 1];
  return i - 0.5 + clamp((s - from) / (to - from), 0, 1);
};

/** 角の丸い四角に寄せた断面。n が大きいほど四角い */
const SQUARE = 2.2;
const bent = (x: number) => Math.sign(x) * Math.abs(x) ** (2 / SQUARE);
/** 頭胸甲の縁が届く、背からの角度。下の縁は、脚の付け根へ巻き込む */
export const WRAP = 2.45;

/** 額角の縁の、真ん中からの隔たり。先の近くの小さな棘から、急に細くなってとがる */
const HORN = [[0, 0], [0.014, 0.0065], [0.026, 0.0165], [0.05, 0.0265], [0.075, 0.0355], [0.094, 0.043]] as const;
const horn = curve([...HORN, [0.16, 0.052]]);
/** 額角の上は浅くくぼみ、縁は土手のように盛り上がって、目の後ろの筋へ続く */
function brink(s: number, x: number): number {
  const wide = horn(s);
  if (wide < 1e-4) return 0;
  const q = Math.abs(x) / wide;
  const strong = Math.min(1, wide / 0.03) * (1 - smoothstep(s, 0.1, 0.2));
  return strong * (0.0055 * Math.exp(-(((q - 0.93) / 0.2) ** 2)) - 0.0075 * Math.max(0, 1 - q * q) ** 0.8);
}
/** 殻の表面。turn は背からの角度、grow は外へのふくらみ */
function shellAt(s: number, turn: number, grow: number): Vector3 {
  const rise = bent(Math.cos(turn));
  const x = bent(Math.sin(turn)) * (aside(s) + grow);
  const tall = rise * ((rise > 0 ? above(s) : below(s)) + grow) + (rise > 0 ? brink(s, x) : 0);
  return core(s).addScaledVector(upAt(s), tall).setX(x);
}

/** 頭胸甲の前の縁。真ん中が長い三角の額角、その脇が目のくぼみ、横は下ほど後ろへ下がる */
const brow = curve([
  ...HORN.map(([s, wide]) => [Math.asin(Math.min(1, wide / aside(s)) ** (SQUARE / 2)), s] as const),
  [0.86, 0.112], [1.0, 0.112], [1.15, 0.106], [1.4, 0.112], [1.7, 0.132], [2.0, 0.162], [WRAP, 0.212],
]);
/** 頭と胸を分ける頸溝。背で後ろへ、横では前へ下がる */
const groove = curve([[0, 0.332], [0.35, 0.327], [0.8, 0.303], [1.2, 0.272], [1.7, 0.234], [2.1, 0.212], [WRAP, 0.206]]);

/** はさみ脚の折れ目。肩、ひじ、手首、指の先 */
export const ARM = [along(0.245, -0.05, 0.06), along(0.108, 0.004, 0.182), along(0.012, -0.012, 0.226), along(-0.402, -0.066, 0.122)] as const;
const reach = ARM[3].clone().sub(ARM[2]);
const palmLong = reach.length();
const forth = reach.clone().normalize();
/** 手は、甲がやや外へ傾く */
const outer = new Vector3(0.95, -0.3, 0).addScaledVector(forth, -new Vector3(0.95, -0.3, 0).dot(forth)).normalize();
const crown = new Vector3().crossVectors(forth, outer);
/** 手の中の点。t は手首から指の先へ、off は外への隔たり、lift は上への隔たり */
const handAt = (t: number, off: number, lift = 0) => ARM[2].clone().addScaledVector(forth, t * palmLong).addScaledVector(outer, off).addScaledVector(crown, lift);
/** 動く指の関節 */
export const KNUCKLE = handAt(0.465, -0.043);
/** 動く指が開く軸。手の甲に垂直 */
export const HINGE = crown;

export const EYE = along(0.094, 0.064, 0.0585);

/** 地の部位の印。棘と粒は（0, 根元から先への割合, 種類）を渡し、色を塗り分ける */
const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();
const plain = { base: ORIGIN, tint: () => BLANK };

/** 映り方ごとの、面の割り方。遠くでは細い脚が消えないように太らせる */
interface Detail {
  readonly around: number;
  /** 頭胸甲の、頸溝の前と後ろの段 */
  readonly shell: readonly [front: number, rear: number];
  readonly node: number;
  readonly limb: readonly [around: number, steps: number];
  readonly arm: readonly [around: number, steps: number];
  readonly hand: readonly [around: number, steps: number];
  readonly thread: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  readonly blade: readonly [around: number, steps: number];
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { around: 36, shell: [9, 5], node: 5, limb: [7, 14], arm: [12, 9], hand: [14, 22], thread: [4, 22], eye: [12, 8], blade: [6, 9], thick: 1 },
  mid: { around: 16, shell: [3, 2], node: 2, limb: [4, 6], arm: [6, 3], hand: [8, 9], thread: [3, 9], eye: [6, 4], blade: [4, 4], thick: 1.15 },
  far: { around: 8, shell: [0, 0], node: 1, limb: [3, 3], arm: [4, 1], hand: [5, 4], thread: [2, 4], eye: [4, 2], blade: [4, 2], thick: 1.5 },
};

type Dress = Pick<Tube, 'rig' | 'base' | 'tint'>;
/** 植える棘と粒の種類。粒は丸く、棘はとがる */
const KNOB = { bead: 0, thorn: 1 } as const;
interface Knob {
  /** 根元の真ん中と、そこの外向き */
  readonly at: Vector3;
  readonly out: Vector3;
  /** 先が倒れる向きと、その長さ */
  readonly lean?: Vector3;
  readonly wide: number;
  readonly tall: number;
  readonly kind: number;
}
/** 殻から立つ、丸い粒ととがった棘。根元の輪を殻に埋め、粒は法線だけで丸く見せる */
function addKnob(mold: Mold, { at, out, lean = ORIGIN, wide, tall, kind }: Knob, rig: Rig, base: Vector3): void {
  const sides = kind === KNOB.bead ? 6 : 5;
  const side = new Vector3().crossVectors(out, Math.abs(out.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)).normalize();
  const rise = new Vector3().crossVectors(out, side);
  const foot = Array.from({ length: sides + 1 }, (_, i) => {
    const turn = (i / sides) * Math.PI * 2;
    const beside = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(rise, Math.sin(turn));
    return mold.add({ at: at.clone().addScaledVector(beside, wide).addScaledVector(out, -0.2 * wide), normal: beside.addScaledVector(out, 0.25).normalize(), uv: [i / sides, 0], rig, base, tint: new Color(0, 0, kind) });
  });
  const tip = out.clone().addScaledVector(lean, 0.5 / tall).normalize();
  const point = Array.from({ length: sides + 1 }, (_, i) => mold.add({ at: at.clone().addScaledVector(out, tall).add(lean), normal: tip, uv: [i / sides, 1], rig, base, tint: new Color(0, 1, kind) }));
  mold.grid([foot, point]);
}
type Surface = (u: number, v: number) => Vector3;
/** 曲面の上の、点と外向き。inside は、その内側にある点 */
function rootOn(surface: Surface, inside: (v: number) => Vector3, u: number, v: number): Pick<Knob, 'at' | 'out'> {
  const at = surface(u, v);
  const across = surface(u + 0.01, v).sub(surface(u - 0.01, v));
  const out = across.cross(surface(u, Math.min(1, v + 0.01)).sub(surface(u, Math.max(0, v - 0.01)))).normalize();
  return { at, out: out.dot(at.clone().sub(inside(v))) < 0 ? out.negate() : out };
}
/** 並びを崩すための、0 から 1 の決まった乱数 */
const chance = (i: number, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

/** 頭胸甲。前の縁は内側へ折り返して厚みを出し、頸溝で一段くぼむ */
function addCarapace(mold: Mold, level: Level, { around, shell: [front, rear] }: Detail): void {
  const last = SEAMS[0] + 0.008;
  /** 段ごとの、前後の位置と外へのふくらみ */
  const rows = (turn: number): readonly (readonly [s: number, grow: number])[] => {
    const [from, dip] = [brow(turn), groove(turn)];
    // 後ろの縁は、横で丸く前へ回り込む
    const back = last - 0.035 * smoothstep(turn, 1.35, WRAP) ** 1.5;
    if (!front) return [[from, 0], [dip, 0], [back, 0]];
    // 額角の裏は、縁の近くだけ薄く折り返す
    const thin = lerp(0.012, 0.026, smoothstep(turn, 0.3, 0.8));
    return [
      [from + 0.045, -thin], [from + 0.002, -0.005], [from, -0.001],
      ...Array.from({ length: front }, (_, i) => [lerp(from, dip - 0.01, ((i + 1) / front) ** 1.15), 0] as const),
      [dip - 0.002, -0.0055], [dip + 0.003, -0.005],
      ...Array.from({ length: rear + 1 }, (_, i) => [lerp(dip + 0.012, back - 0.012, i / rear), 0.0012] as const),
      // 後ろの縁は、溝を挟んで細く巻く
      [back - 0.009, -0.0022], [back - 0.004, 0.0008], [back, -0.006],
    ];
  };
  const steps = rows(0).length - 1;
  // 額角のあたりを細かく刻む
  const turnAt = (u: number) => { const x = 2 * u - 1; return WRAP * x * (0.42 + 0.58 * Math.abs(x)); };
  const place = (u: number, v: number) => {
    const list = rows(Math.abs(turnAt(u)));
    const i = Math.min(steps - 1, Math.floor(v * steps));
    const part = v * steps - i;
    return [lerp(list[i]![0], list[i + 1]![0], part), lerp(list[i]![1], list[i + 1]![1], part)] as const;
  };
  addPatch(mold, {
    at: (u, v) => { const [s, grow] = place(u, v); return shellAt(s, turnAt(u), grow); },
    columns: around, rows: steps,
    // 折り返した内側は、殻の厚みの側が裏になる
    inside: (u, v) => (front && v * steps < 1.5 ? shellAt(brow(Math.abs(turnAt(u))) + 0.05, turnAt(u), 0.004) : core(lerp(0.1, last, v))),
    // 頸溝と、前の縁からの隔たり
    rig: (u, v) => [LIMB.trunk, place(u, v)[0] - groove(Math.abs(turnAt(u))), place(u, v)[0] - brow(Math.abs(turnAt(u))), 0],
    base: ORIGIN, tint: (u) => new Color(1, turnAt(u) / WRAP / 2 + 0.5, 0),
  });
  if (level !== 'near') return;
  // 額角の先の近く、目の後ろ、頸溝の後ろに、小さな棘がある
  const thorn = (s: number, turn: number, wide: number, tall: number, lean: Vector3) => {
    const at = shellAt(s, turn, 0);
    addKnob(mold, { at, out: shellAt(s, turn, 0.01).sub(at).normalize(), lean, wide, tall, kind: KNOB.thorn }, [LIMB.trunk, 1, 1, 0], ORIGIN);
  };
  for (const half of [-1, 1]) {
    const rim = brow(0) + 0.028;
    thorn(rim, half * Math.asin((horn(rim) / aside(rim)) ** (SQUARE / 2)) * 0.96, 0.0032, 0.004, new Vector3(half * 0.003, 0, 0.009));
    thorn(0.124, half * 0.82, 0.0042, 0.0045, new Vector3(half * 0.002, 0, 0.011));
    thorn(groove(1.32) + 0.012, half * 1.32, 0.0045, 0.006, new Vector3(half * 0.003, 0, 0.009));
    thorn(groove(1.5) + 0.013, half * 1.5, 0.0036, 0.0045, new Vector3(half * 0.003, 0, 0.007));
  }
}

/** 腹節の側板の縁が届く角度 */
const SKIRT = 2.04;
/** 腹節。前の節の下へ潜り込み、側板は節ごとに丸く垂れて、後ろへ少しとがる */
function addNodes(mold: Mold, { around, node }: Detail): void {
  for (let k = 1; k <= 6; k++) {
    const [from, to] = [SEAMS[k - 1]! - 0.012, SEAMS[k]! + 0.008];
    addPatch(mold, {
      at: (u, v) => {
        const turn = lerp(-SKIRT, SKIRT, u);
        const low = smoothstep(Math.abs(turn), 1.3, 1.95);
        // 1番目の側板は小さく、頭胸甲の下に隠れる
        const lobe = (k === 1 ? 0.6 : 1) * (1 - 0.62 * Math.abs(2 * v - 1.12) ** 2.4);
        const s = lerp(from, to, v) + low * 0.008;
        // 節の前の方は、次の節が滑り込む段になる
        const grow = lerp(-0.006, 0.003, smoothstep(v, 0, 0.42)) + 0.0012 * Math.sin(Math.PI * v) - 0.003 * smoothstep(v, 0.92, 1);
        const place = shellAt(s, turn, grow);
        const hang = -Math.cos(turn) > 0 ? 1.62 * lobe : 1;
        return core(s).add(place.sub(core(s)).multiply(new Vector3(1 - 0.06 * low * (1 - lobe), hang, 1)));
      },
      columns: Math.round(around * 0.78), rows: node, inside: () => core((from + to) / 2),
      rig: (_, v) => [LIMB.tail, k, v, 0], ...plain,
    });
  }
}

/** 胸と腹の下の面。胸は脚の付け根のあいだの板、腹は薄い膜に、節ごとの細い板が渡る */
function addFlesh(mold: Mold, { around, shell: [front], node }: Detail): void {
  const [from, to] = [0.065, SEAMS[6] + 0.024];
  const s = (v: number) => lerp(from, to, v);
  addTube(mold, {
    path: (v) => core(s(v)),
    radius: (v) => {
      const close = Math.sqrt(Math.min(1, v * 7, (1 - v) * 30));
      const sunk = lerp(0.78, 0.5, smoothstep(s(v), 0.46, 0.55));
      // 前のほうは、頭胸甲の折り返しの内側に収める
      return [aside(s(v)) * lerp(0.7, 0.92, smoothstep(s(v), 0.12, 0.32)) * close, above(s(v)) * lerp(0.42, 0.9, smoothstep(s(v), 0.08, 0.3)) * close, below(s(v)) * sunk * close];
    },
    around: Math.max(4, Math.round(around * 0.4)), steps: 3 + node * 3 + front / 3,
    rig: (_, v) => [LIMB.flesh, nodeAt(s(v)), s(v), 0], ...plain,
  });
}

/** 目。額角の付け根の脇のくぼみに収まり、短い柄で横の前を向く */
function addEye(mold: Mold, level: Level, { eye: [around, steps] }: Detail): void {
  addBall(mold, { centre: EYE, radii: [0.0185, 0.0185, 0.0185], around, steps, rig: () => [LIMB.eye, 0, 0, 1], ...plain });
  if (level === 'far') return;
  const root = along(0.128, 0.05, 0.03);
  addTube(mold, { path: (v) => root.clone().lerp(EYE, v * 0.72), radius: (v) => { const r = lerp(0.012, 0.0168, v); return [r, r]; }, around: around - 2, steps: 3, rig: () => [LIMB.stalk, 1, 0.2, 1], ...plain });
}

/** 触角。体ほども長い一対は、太い柄から前の上へ出て後ろへなびく。短い二対は、額角の下から前へ伸びる */
function addFeelers(mold: Mold, level: Level, { thread: [around, steps], thick, limb: [sides] }: Detail): void {
  const at = (x: number, y: number, s: number) => along(s, y, x);
  const near = level === 'near';
  const thread = (points: readonly Vector3[], kind: number, width: number, share: number) => {
    const line = new CatmullRomCurve3([...points]);
    addTube(mold, {
      path: (v) => line.getPoint(v), up: points[1]!.clone().sub(points[0]!).cross(points.at(-1)!.clone().sub(points[1]!)).normalize(),
      radius: (v) => { const r = width * lerp(1, 0.2, v ** 0.8) * thick; return [r, r]; },
      around, steps: Math.max(2, Math.round(steps * share)), rig: (_, v) => [LIMB.feeler, kind, v, 1], base: points[0]!, tint: () => BLANK,
    });
  };
  const root = at(0.05, 0.027, -0.014);
  thread([root, at(0.082, 0.062, -0.1), at(0.17, 0.135, -0.2), at(0.31, 0.2, -0.2), at(0.43, 0.215, -0.06), at(0.49, 0.18, 0.13), at(0.5, 0.12, 0.3)], 0, 0.0062, 1);
  if (level === 'far') return;
  const tip = at(0.015, 0.037, 0.012);
  thread([tip, at(0.03, 0.058, -0.07), at(0.062, 0.066, -0.145)], 1, 0.0034, 0.45);
  if (near) thread([tip.clone().add(new Vector3(0.001, -0.004, 0)), at(0.02, 0.036, -0.055), at(0.034, 0.014, -0.112)], 2, 0.0032, 0.4);
  /** 節のある柄。節の境目でくびれる */
  const stalk = (from: Vector3, to: Vector3, wide: number, cuts: readonly number[]) => addTube(mold, {
    path: (v) => from.clone().lerp(to, v),
    radius: (v) => {
      const neck = cuts.reduce((most, cut) => Math.max(most, Math.exp(-(((v - cut) / 0.035) ** 2))), 0);
      const r = wide * lerp(1, 0.6, v) * (1 - 0.22 * neck) * (1 - 0.5 * smoothstep(v, 0.9, 1));
      return [r, r * 0.94];
    },
    around: near ? sides + 1 : 4, steps: near ? 12 : 2, rig: (_, v) => [LIMB.stalk, 0, v, 1], ...plain,
  });
  stalk(at(0.05, -0.002, 0.13), root, 0.0232, [0.42, 0.7]);
  stalk(at(0.016, 0.024, 0.09), tip, 0.0128, [0.4, 0.68]);
  // 触角の柄の外に付く、外の縁が棘になってとがる幅の広い板
  addPatch(mold, {
    at: (u, v) => at(0.073 - 0.034 * u * Math.sqrt(Math.max(0, 1 - ((v - 0.45) / 0.56) ** 2)) - 0.008 * v, 0.03 + 0.012 * v + 0.007 * u - 0.006 * u * u, lerp(0.112, -0.022, v ** (1 - 0.15 * u))),
    columns: near ? 4 : 2, rows: near ? 8 : 2, rig: (_, v) => [LIMB.stalk, 2, v, 1], ...plain,
  });
}

/** 口。大あごと、その下を覆う太い顎脚。顎脚は胸の前から、口の下を通って前へ伸びる */
function addMouth(mold: Mold, level: Level, { limb: [around] }: Detail): void {
  const at = (x: number, y: number, s: number) => along(s, y, x);
  const near = level === 'near';
  const points = [at(0.021, -0.062, 0.232), at(0.026, -0.066, 0.158), at(0.022, -0.046, 0.098), at(0.015, -0.018, 0.058)];
  addTube(mold, {
    path: joints(points, 0.12), radius: (v) => { const r = curve([[0, 0.008], [0.07, 0.0185], [0.3, 0.0175], [0.345, 0.0125], [0.45, 0.0138], [0.62, 0.0118], [0.68, 0.0088], [0.76, 0.0096], [0.93, 0.0056], [1, 0.0015]])(v); return [r, r * 0.82]; },
    around, steps: near ? 14 : 4, rig: (_, v) => [LIMB.mouth, 0, v, 1], base: points[0]!, tint: () => BLANK,
  });
  if (!near) return;
  // 顎脚の内側に並ぶ毛
  const line = joints(points, 0.12);
  addPatch(mold, {
    at: (u, v) => { const t = lerp(0.1, 0.96, v); return line(t).add(new Vector3(-0.011 * lerp(1, 0.5, t) - 0.0165 * u * lerp(1, 0.75, t), -0.004 - 0.004 * u, 0.006 * u)); },
    columns: 1, rows: 10, rig: (_, v) => [LIMB.mouth, 1, v, 1], base: points[0]!, tint: () => BLANK,
  });
  addBall(mold, { centre: at(0.02, -0.026, 0.142), radii: [0.0225, 0.022, 0.024], around: 10, steps: 6, rig: () => [LIMB.stalk, 1, 0.5, 1], ...plain });
  // 短い顎脚が、顎脚の外からのぞく
  const palp = [at(0.05, -0.052, 0.2), at(0.053, -0.045, 0.14), at(0.046, -0.022, 0.092)];
  addTube(mold, { path: joints(palp, 0.2), radius: (v) => { const r = lerp(0.0085, 0.0028, v); return [r, r]; }, around: 6, steps: 5, rig: (_, v) => [LIMB.mouth, 0, v, 1], base: palp[0]!, tint: () => BLANK });
}

/** 腕。肩からひじまでは先ほど太い三角の柱、ひじから手首までは短くずんぐりした節。どちらも棘が並ぶ */
function addArm(mold: Mold, level: Level, { arm: [around, steps], thick }: Detail): void {
  const [shoulder, elbow, wrist] = ARM;
  const fat = Math.sqrt(thick);
  const dress = (joint: number): Dress => ({ rig: (_, v) => [LIMB.arm, joint, v, 1], base: shoulder, tint: () => BLANK });
  const upper: Tube = {
    path: (v) => shoulder.clone().lerp(elbow, v).add(new Vector3(0, 0.007 * Math.sin(Math.PI * v), 0)),
    radius: (v) => {
      const r = curve([[0, 0.012], [0.07, 0.0225], [0.24, 0.0225], [0.3, 0.0185], [0.36, 0.0205], [0.62, 0.0275], [0.88, 0.0345], [0.965, 0.0315], [1, 0.018]])(v) * fat;
      return [r * 0.86, r * 1.02, r * 0.95];
    },
    around, steps: steps + (level === 'near' ? 2 : 0), ...dress(0),
  };
  const [near, far] = [elbow.clone().lerp(wrist, -0.05), wrist.clone().lerp(elbow, -0.03)];
  const fore: Tube = {
    path: (v) => near.clone().lerp(far, v),
    radius: (v) => {
      const r = curve([[0, 0.013], [0.07, 0.0235], [0.18, 0.0265], [0.3, 0.034], [0.62, 0.0415], [0.84, 0.039], [0.94, 0.03], [1, 0.02]])(v) * fat;
      return [r, r * 0.86];
    },
    around, steps, ...dress(1),
  };
  addTube(mold, upper);
  addTube(mold, fore);
  if (level === 'far') return;
  // 管の u は、外の横が 0、上が 0.25、内の横が 0.5、下が 0.75
  const plant = (tube: Tube, joint: number, u: number, v: number, wide: number, tall: number, kind: number) => {
    const { at, out } = rootOn(tubeAt(tube), tube.path, u, v);
    const ahead = tube.path(1).sub(tube.path(0)).normalize();
    addKnob(mold, { at, out, lean: ahead.multiplyScalar(tall * (kind ? 0.75 : 0.15)), wide, tall, kind }, [LIMB.arm, joint, v, 1], shoulder);
  };
  const [inner, over, under] = [0.5, 0.25, 0.75];
  // 手首の内側の、ひときわ大きな棘
  plant(fore, 1, inner, 0.6, 0.0092, 0.021, KNOB.thorn);
  plant(fore, 1, lerp(inner, under, 0.4), 0.84, 0.0075, 0.0145, KNOB.thorn);
  if (level !== 'near') return;
  plant(fore, 1, lerp(inner, over, 0.4), 0.42, 0.0062, 0.011, KNOB.thorn);
  plant(fore, 1, lerp(inner, over, 0.45), 0.8, 0.007, 0.012, KNOB.thorn);
  plant(fore, 1, lerp(inner, over, 0.85), 0.88, 0.0058, 0.009, KNOB.thorn);
  for (let i = 0; i < 15; i++) plant(fore, 1, 0.09 + 0.4 * chance(i, 5), 0.3 + 0.52 * ((i * 0.618) % 1), 0.0036 + 0.0016 * chance(i, 6), 0.0032, KNOB.bead);
  // 腕の下の縁に2列、上の縁の先に少し
  for (let i = 0; i < 8; i++) {
    const v = 0.42 + i * 0.071;
    plant(upper, 0, lerp(inner, under, 0.42), v, 0.0036 + 0.0032 * v, 0.0045 + 0.0062 * v, KNOB.thorn);
    if (i % 2) plant(upper, 0, 0.86, v, 0.0034 + 0.0028 * v, 0.0035 + 0.005 * v, KNOB.thorn);
    plant(upper, 0, 0.16 + 0.16 * chance(i, 8), v + 0.02 * chance(i, 9), 0.0032 + 0.002 * v, 0.0028 + 0.003 * v, KNOB.bead);
  }
  plant(upper, 0, 0.27, 0.93, 0.007, 0.0125, KNOB.thorn);
  plant(upper, 0, 0.38, 0.9, 0.0055, 0.0095, KNOB.thorn);
}

/** 指の噛み合わせの線。手の中の、外への隔たり。根元に隙間があり、先は合わさって少し交わる */
const fixedEdge = curve([[0.44, 0.002], [0.52, 0.0175], [0.62, 0.0185], [0.76, 0.0115], [0.9, -0.002], [1, -0.0105]]);
const movingEdge = curve([[0.44, -0.018], [0.54, -0.0135], [0.7, -0.0085], [0.85, -0.0095], [1, -0.0145]]);
/** 噛み合わせに並ぶ丸い歯。at の所に、ひときわ大きな歯がある */
const teeth = (t: number, at: number) => (0.0016 * Math.max(0, Math.cos(t * 150)) + 0.0072 * Math.exp(-(((t - at) / 0.014) ** 2))) * smoothstep(t, 0.53, 0.57) * (1 - smoothstep(t, 0.88, 0.96));

/** 手。長い掌の外側がそのまま動かない指になり、内側の指だけが動く。甲に粒、内側の縁に棘が並ぶ */
function addHand(mold: Mold, level: Level, { hand: [around, steps], thick }: Detail): void {
  const fat = Math.sqrt(thick);
  const outside = curve([[0, 0.017], [0.04, 0.038], [0.12, 0.06], [0.26, 0.0735], [0.4, 0.0735], [0.55, 0.0635], [0.72, 0.0465], [0.87, 0.024], [0.96, 0.0035], [1, -0.0085]]);
  const within = curve([[0, -0.018], [0.04, -0.041], [0.12, -0.0585], [0.26, -0.0665], [0.4, -0.0655], [0.45, -0.05]]);
  const depth = curve([[0, 0.018], [0.05, 0.032], [0.16, 0.0435], [0.3, 0.0465], [0.44, 0.04], [0.56, 0.0275], [0.75, 0.0195], [0.9, 0.0115], [0.97, 0.006], [1, 0.001]]);
  const edge = (t: number) => (t < 0.45 ? within(t) : lerp(-0.05, fixedEdge(t) - teeth(t, 0.64), smoothstep(t, 0.45, 0.505)));
  // 指の股で、面を細かく刻む
  const place = curve([[0, 0], [0.12, 0.05], [0.34, 0.33], [0.42, 0.44], [0.6, 0.515], [0.94, 0.95], [1, 1]]);
  /** 手の向きに直角な断面を並べた、指や掌の表面。u は外の横が 0、甲が 0.25、内の横が 0.5 */
  const slab = (part: number, along_: (v: number) => number, from: (t: number) => number, to: (t: number) => number, high: (t: number) => number, sides: number, rows: number) => {
    const inside = (v: number) => { const t = along_(v); return handAt(t, (from(t) + to(t)) / 2); };
    const surface: Surface = (u, v) => {
      const [t, turn] = [along_(v), u * Math.PI * 2];
      const lift = Math.sin(turn) * high(t) * fat;
      return handAt(t, (from(t) + to(t)) / 2 + Math.cos(turn) * ((from(t) - to(t)) / 2) * fat, lift > 0 ? lift : lift * 0.9);
    };
    addPatch(mold, { at: (u, v) => surface(u % 1, v), columns: sides, rows, inside: (_, v) => inside(v), rig: (_, v) => [part, 0, along_(v), 1], base: ARM[0], tint: () => BLANK });
    return (u: number, v: number, wide: number, tall: number, kind: number) =>
      addKnob(mold, { ...rootOn(surface, inside, u, v), lean: forth.clone().multiplyScalar(tall * (kind ? 0.7 : 0.12)), wide, tall, kind }, [part, 0, along_(v), 1], ARM[0]);
  };
  const onPalm = slab(LIMB.hand, place, outside, edge, depth, around, steps);
  const back = curve([[0.4, -0.05], [0.48, -0.0635], [0.6, -0.063], [0.76, -0.05], [0.9, -0.0325], [1, -0.0185]]);
  const slim = curve([[0.4, 0.022], [0.48, 0.0285], [0.6, 0.0245], [0.76, 0.0175], [0.9, 0.0105], [0.97, 0.0055], [1, 0.001]]);
  const span = (v: number) => lerp(0.405, 0.996, v);
  const bite = (t: number) => movingEdge(t) + teeth(t, 0.585);
  /** 付け根は、掌の中で丸く閉じる */
  const closed = (t: number) => Math.sqrt(Math.min(1, Math.max(0, t - 0.405) * 16));
  const mid = (t: number) => (back(t) + bite(t)) / 2;
  const onThumb = slab(LIMB.thumb, span, (t) => lerp(mid(t), bite(t), closed(t)), (t) => lerp(mid(t), back(t), closed(t)), (t) => slim(t) * closed(t), Math.max(4, around - 4), Math.max(2, Math.round(steps * 0.72)));
  if (level === 'far') return;
  const near = level === 'near';
  // 掌の内側の縁に、とがった棘が一列。その上に、小さい列がもう一つ
  for (let i = 0; i < 8; i += near ? 1 : 2) {
    const v = 0.105 + i * 0.041;
    const strong = Math.sin(Math.PI * lerp(0.25, 0.95, i / 7)) ** 0.5;
    onPalm(0.5 + 0.012 * (i % 2 ? 1 : -1), v, 0.0064 * strong + 0.0014, 0.0125 * strong + 0.001, KNOB.thorn);
    if (near) onPalm(0.415, v + 0.018, 0.0052, 0.0068, KNOB.thorn);
    if (near && i < 7) onPalm(0.575, v + 0.016, 0.0046, 0.006, KNOB.thorn);
  }
  if (!near) return;
  // 甲の粒。手首の側は細かく、指の股へ向かって大きい
  for (let row = 0; row < 11; row++) {
    const v = 0.09 + row * 0.032;
    const many = row < 2 ? 4 : 6;
    for (let i = 0; i < many; i++) {
      const u = 0.37 - 0.34 * ((i + (row % 2) * 0.5 + 0.4 * (chance(row * 9 + i, 1) - 0.5)) / (many - 0.5));
      const size = lerp(0.0034, 0.0052, row / 10) * lerp(0.75, 1.15, chance(row * 9 + i, 2));
      onPalm(u, v + 0.014 * (chance(row * 9 + i, 3) - 0.5), size, size * 0.72, KNOB.bead);
    }
  }
  // 指の付け根から中ほどまで、背に沿って粒が続く
  for (let i = 0; i < 8; i++) {
    const fade = 1 - i / 10;
    onPalm(0.1 - 0.03 * (i % 2), 0.47 + i * 0.043, 0.0042 * fade, 0.0032 * fade, KNOB.bead);
    onThumb(0.47 - 0.012 * (i % 2), 0.09 + i * 0.058, 0.0056 * fade, 0.0078 * fade, KNOB.thorn);
    if (i < 6) onThumb(0.33, 0.12 + i * 0.075, 0.0042 * fade, 0.0032 * fade, KNOB.bead);
  }
}

/** 歩く脚。付け根の s、真横から前への角度、伸ばす長さ。前の2対は、先が小さなはさみになる */
const LEGS = [[0.298, 0.74, 0.25], [0.352, 0.2, 0.255], [0.406, -0.32, 0.255], [0.458, -0.86, 0.265]] as const;

/** 脚の付け根の、胸の板の高さ */
const sternum = (s: number) => middle(s) - below(s) * 0.76;
/** 脚の折れ目。付け根、ひざ、その先の節、足首、足先。ひざは体の横で高く上がる */
function legAt(order: number): readonly Vector3[] {
  const [s, heading, long] = LEGS[order]!;
  const hip = along(s, sternum(s) - 0.004, 0.072);
  const at = (part: number, y: number) => new Vector3(hip.x + Math.cos(heading) * long * part, y, hip.z + Math.sin(heading) * long * part);
  return [hip, at(0.45, 0.004), at(0.61, -0.012), at(0.92, -0.09), at(1, -0.1188)];
}
/** 脚のひざの先の節と、脚を持ち上げる軸 */
export const SHINS = LEGS.map((_, order) => legAt(order)[2]!);
export const LIFTS = LEGS.map(([, heading]) => new Vector3(-Math.sin(heading), 0, Math.cos(heading)));

function addLeg(mold: Mold, level: Level, order: number, { limb: [around, steps], thick }: Detail): void {
  const [s] = LEGS[order]!;
  const points = legAt(order);
  const hip = points[0]!;
  const beside = LIFTS[order]!;
  const shared = { base: hip, tint: () => BLANK };
  const claw = order < 2 ? 1 : 0;
  const near = level === 'near';
  const line = joints(points, 0.13);
  /** はさみの指は、先へ向かって左右へ少し開く */
  const spread = (v: number) => claw * (near ? 0.0075 : 0) * smoothstep(v, 0.72, 0.95);
  addTube(mold, {
    path: (v) => line(v).addScaledVector(beside, spread(v)), up: beside,
    radius: (v) => {
      const r = curve([[0, 0.005], [0.05, 0.0135], [0.18, 0.0142], [0.235, 0.0124], [0.262, 0.0108], [0.3, 0.0122], [0.46, 0.0128], [0.5, 0.0106], [0.535, 0.0112], [0.64, 0.0112 + 0.0018 * claw], [0.71, 0.0098 + 0.0036 * claw], [0.755, 0.0072], [0.8, 0.0066], [0.9, 0.0046], [1, 0.0008]])(v) * 0.92 * thick;
      return [r, r * 0.86];
    },
    around, steps, rig: (_, v) => [LIMB.leg, order, v, 1], ...shared,
  });
  if (!near) return;
  if (claw) {
    // 小さなはさみの、もう一方の指
    addTube(mold, {
      path: (v) => line(lerp(0.68, 0.995, v)).addScaledVector(beside, -0.0085 * Math.sin(Math.PI * lerp(0.1, 0.62, v))), radius: (v) => { const r = 0.0066 * (1 - v ** 2.2) + 0.0006; return [r, r]; },
      up: beside, around: 6, steps: 5, rig: (_, v) => [LIMB.leg, order, lerp(0.76, 1, v), 1], ...shared,
    });
  }
  addHip(mold, along(s + 0.004, sternum(s) - 0.008, 0.009), hip.clone().add(new Vector3(beside.z * 0.02, 0.003, -beside.x * 0.02)), 0.0245 - order * 0.0006, 0.42, order);
}

/** 脚の付け根。胸の真ん中の近くから出る太い基節と、くびれを挟んだ短い節 */
function addHip(mold: Mold, from: Vector3, to: Vector3, wide: number, share: number, order: number): void {
  addTube(mold, {
    path: (v) => from.clone().lerp(to, v), up: new Vector3(0, 0, 1),
    radius: (v) => {
      const r = wide * curve([[0, 0.3], [0.1, 0.72], [share, 1], [share + 0.1, 0.78], [share + 0.2, 0.84], [0.9, 0.64], [1, 0.42]])(v);
      return [r, r * 0.95];
    },
    around: 7, steps: 6, rig: (_, v) => [LIMB.hip, order, v, 1], ...plain,
  });
}

/** 腹の下の、小さな泳ぐ脚。2番目から5番目の節に、内と外の2枚ずつ付く */
function addPaddles(mold: Mold): void {
  for (let k = 2; k <= 5; k++) {
    const s = lerp(SEAMS[k - 1]!, SEAMS[k]!, 0.42);
    const base = core(s).addScaledVector(upAt(s), -below(s) * 0.5).setX(aside(s) * 0.55);
    for (const lobe of [0, 1]) {
      addPatch(mold, {
        at: (u, v) => {
          const wide = (0.0105 - 0.002 * lobe) * lerp(0.4, 1, smoothstep(v, 0.2, 0.6)) * Math.sqrt(1 - clamp((v - 0.6) / 0.42, 0, 1) ** 2) * (2 * u - 1);
          const split = (lobe ? -0.016 : 0.005) * smoothstep(v, 0.15, 0.6);
          return new Vector3(-0.012 * v + wide * 0.85 + split, (-0.05 + 0.008 * lobe) * v + wide * 0.2, -0.038 * v - wide * 0.45).add(base);
        },
        columns: 2, rows: 5, rig: (_, v) => [LIMB.paddle, k, v, 1], base, tint: () => BLANK,
      });
    }
  }
  // 雄だけがもつ、前へ伸びて脚のあいだに収まる一対
  const root = along(0.538, middle(0.538) - below(0.538) * 0.55, 0.036);
  const points = [root, along(0.522, -0.048, 0.02), along(0.46, -0.072, 0.0085), along(0.412, -0.07, 0.007)];
  addTube(mold, {
    path: joints(points, 0.2), radius: (v) => { const r = curve([[0, 0.006], [0.2, 0.0088], [0.6, 0.008], [0.9, 0.006], [1, 0.002]])(v); return [r, r * 0.8]; },
    around: 6, steps: 8, rig: (_, v) => [LIMB.stylet, 0, v, 1], base: root, tint: () => BLANK,
  });
}

/** 尾の扇。真ん中の板と、太い柄から開く左右2枚ずつの丸い板。どれも厚みがあり、縁に短い毛が並ぶ */
function addFan(mold: Mold, level: Level, { blade: [around, steps] }: Detail): void {
  const root = SEAMS[6];
  const back = core(root + 0.02).sub(core(root - 0.02)).normalize();
  const up = upAt(root);
  /** 先の丸みを細かく刻む */
  const tip = (v: number) => 1 - (1 - v) ** 1.7;
  /** kind は、真ん中が 0、内の板が 1、外の板が 2 */
  const leaf = (into: Mold, base: Vector3, turn: number, roof: number, long: number, wide: (v: number) => number, thin: number, kind: number) => {
    const ahead = back.clone().applyAxisAngle(up, -turn);
    const lid = up.clone().applyAxisAngle(ahead, roof);
    const beside = new Vector3().crossVectors(lid, ahead).normalize();
    const spine = (t: number) => base.clone().addScaledVector(ahead, long * t).addScaledVector(up, 0.014 * t ** 2 * Math.min(1, kind) - 0.004 * t);
    addTube(into, {
      path: (v) => spine(tip(v)), up: lid,
      radius: (v) => { const t = tip(v); const edge = Math.sqrt(1 - t ** 8); return [wide(t), thin * lerp(1, 0.28, t ** 0.7) * edge, thin * lerp(0.8, 0.25, t) * edge]; },
      around, steps, rig: (_, v) => [LIMB.fan, 0, tip(v), kind], base, tint: () => BLANK,
    });
    if (level !== 'near') return;
    // 縁の毛。板の縁をたどる細い帯で、表面の側で毛の形に切り抜く
    const rim = (u: number) => {
      const x = 2 * u - 1;
      const t = 1 - Math.abs(x) ** 2.6 * 0.62;
      return spine(t).addScaledVector(beside, Math.sign(x) * wide(t) * (Math.abs(x) < 1e-6 ? 0 : 1));
    };
    addPatch(into, {
      at: (u, v) => {
        const x = 2 * u - 1;
        const out = ahead.clone().multiplyScalar(1 - Math.abs(x) ** 3 * 0.75).addScaledVector(beside, x * 0.9).normalize();
        return rim(u).addScaledVector(out, 0.0135 * v - 0.002);
      },
      columns: 18, rows: 1, rig: (_, v) => [LIMB.fan, 2, v, kind], base, tint: () => BLANK,
    });
  };
  const round = (wide: number, start: number) => (v: number) => wide * lerp(start, 1, smoothstep(v, 0, 0.5)) * Math.sqrt(Math.max(0, 1 - clamp((v - 0.6) / 0.4, 0, 1) ** 2.4)) + 0.0004;
  // 真ん中の板は、先へ少し狭まり、角が丸い
  const slab = (v: number) => lerp(0.055, 0.046, v) * Math.sqrt(Math.max(0, 1 - clamp((v - 0.74) / 0.26, 0, 1) ** 3)) + 0.0004;
  leaf(mold, core(root - 0.012).addScaledVector(up, 0.006), 0, 0, 0.152, slab, 0.0125, 0);
  for (const half of [mold, new Mirror(mold)]) {
    const socket = core(root - 0.012).addScaledVector(up, -0.01).setX(0.05);
    const split = core(root + 0.016).addScaledVector(up, -0.012).setX(0.066);
    if (level !== 'far') {
      addTube(half, {
        path: (v) => socket.clone().lerp(split, v), radius: (v) => { const r = curve([[0, 0.014], [0.5, 0.0205], [0.85, 0.019], [1, 0.008]])(v); return [r, r * 0.62]; },
        around: level === 'near' ? 8 : 4, steps: level === 'near' ? 5 : 1, rig: () => [LIMB.fan, 1, 0, 1], base: socket, tint: () => BLANK,
      });
    }
    leaf(half, split.clone().add(new Vector3(-0.008, 0.002, 0.004)), 0.34, 0.12, 0.124, round(0.046, 0.38), 0.0072, 1);
    leaf(half, split.clone().add(new Vector3(0.007, -0.002, 0.004)), 0.84, 0.22, 0.138, round(0.053, 0.34), 0.0078, 2);
  }
}

export function buildCrayfish(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addFlesh(mold, detail);
  addCarapace(mold, level, detail);
  addNodes(mold, detail);
  addFan(mold, level, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addEye(half, level, detail);
    addFeelers(half, level, detail);
    addArm(half, level, detail);
    addHand(half, level, detail);
    LEGS.forEach((_, order) => addLeg(half, level, order, detail));
    if (level !== 'far') addMouth(half, level, detail);
    if (level !== 'near') continue;
    addPaddles(half);
    // はさみ脚の付け根は、ほかの脚よりひと回り太い
    addHip(half, along(0.238, -0.06, 0.018), ARM[0].clone().add(new Vector3(0.014, 0.003, 0.016)), 0.0265, 0.42, 4);
  }
}
