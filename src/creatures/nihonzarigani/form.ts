import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, joints, Mirror } from '../shell/form';
import type { Level } from '../shoal';

/** ニホンザリガニの形。写真から測った割合で、頭胸甲の後ろの縁は額角の先から 0.52、幅は 0.27。はさみは、育った雄の大きさで作る */

const { clamp, lerp, smoothstep } = MathUtils;

/** 部位の番号。aRig の x に入れる */
export const LIMB = { trunk: 0, tail: 1, leg: 2, arm: 3, hand: 4, thumb: 5, feeler: 6, paddle: 7, fan: 8, eye: 9, mouth: 10, flesh: 11, stalk: 12, hip: 13, stylet: 14 } as const;

/** 芯の線の高さと、そこから殻の上と下、横の縁まで。どれも額角の先からの距離 s で決まる */
const middle = curve([[0, 0.064], [0.08, 0.05], [0.15, 0.036], [0.3, 0.026], [0.52, 0.02], [0.6, 0.015], [0.7, 0.004], [0.8, -0.014], [0.87, -0.03], [1, -0.06]]);
const above = curve([[0, 0.004], [0.03, 0.019], [0.07, 0.04], [0.15, 0.067], [0.25, 0.084], [0.36, 0.09], [0.45, 0.088], [0.52, 0.081], [0.6, 0.075], [0.7, 0.064], [0.8, 0.048], [0.88, 0.032]]);
const below = curve([[0, 0.004], [0.07, 0.046], [0.15, 0.076], [0.25, 0.092], [0.36, 0.097], [0.45, 0.094], [0.52, 0.082], [0.6, 0.08], [0.7, 0.071], [0.8, 0.055], [0.88, 0.036]]);
const aside = curve([[0, 0.03], [0.02, 0.046], [0.055, 0.073], [0.1, 0.095], [0.14, 0.107], [0.2, 0.119], [0.3, 0.13], [0.42, 0.134], [0.5, 0.123], [0.55, 0.116], [0.65, 0.105], [0.75, 0.091], [0.85, 0.074], [0.88, 0.068]]);

const along = (s: number, y: number, x = 0) => new Vector3(x, y, 0.5 - s);
const core = (s: number) => along(s, middle(s));
/** 芯の線に垂直で、背の側を向く */
function upAt(s: number): Vector3 {
  const ahead = core(s - 0.01).sub(core(s + 0.01)).normalize();
  return new Vector3(0, ahead.z, -ahead.y);
}

/** 頭胸甲、6つの腹節、尾の扇の継ぎ目。腹はここで折れ曲がる */
const SEAMS = [0.515, 0.565, 0.632, 0.7, 0.764, 0.824, 0.88] as const;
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
const bent = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** (2 / n);
/** 頭胸甲の縁が届く、背からの角度。下の縁は、脚の付け根へ巻き込む */
const WRAP = 2.45;
/** 殻の表面。turn は背からの角度、grow は外へのふくらみ */
function shellAt(s: number, turn: number, grow: number): Vector3 {
  const rise = bent(Math.cos(turn), 2.25);
  const tall = rise * ((rise > 0 ? above(s) : below(s)) + grow);
  return core(s).addScaledVector(upAt(s), tall).setX(bent(Math.sin(turn), 2.25) * (aside(s) + grow));
}

/** 頭胸甲の前の縁。背の真ん中が短い三角の額角、その脇が目のくぼみ、横は下ほど後ろへ下がる */
const brow = curve([[0, 0], [0.12, 0.019], [0.22, 0.043], [0.32, 0.07], [0.4, 0.088], [0.54, 0.095], [0.72, 0.088], [0.95, 0.082], [1.35, 0.1], [1.8, 0.145], [WRAP, 0.2]]);
/** 頭と胸を分ける頸溝。背で後ろへ、横では前へ下がる */
const groove = curve([[0, 0.354], [0.5, 0.348], [1, 0.322], [1.5, 0.272], [2, 0.222], [WRAP, 0.208]]);

/** はさみ脚の折れ目。肩、ひじ、手首、指の先 */
export const ARM = [along(0.25, -0.052, 0.062), along(0.118, -0.016, 0.168), along(0.022, -0.026, 0.204), along(-0.236, -0.058, 0.122)] as const;
const reach = ARM[3].clone().sub(ARM[2]);
const palmLong = reach.length();
const forth = reach.clone().normalize();
const outer = new Vector3(1, 0, 0).addScaledVector(forth, -forth.x).normalize();
const crown = new Vector3().crossVectors(forth, outer);
/** 手の中の点。t は手首から指の先へ、off は外への隔たり、lift は上への隔たり */
const handAt = (t: number, off: number, lift = 0) => ARM[2].clone().addScaledVector(forth, t * palmLong).addScaledVector(outer, off).addScaledVector(crown, lift);
/** 動く指の関節 */
export const KNUCKLE = handAt(0.49, -0.042);
/** 動く指が開く軸。手の甲に垂直 */
export const HINGE = crown;

export const EYE = along(0.073, 0.056, 0.056);

/** 色は、どの部位も skin.ts で決める */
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
  readonly hand: readonly [around: number, steps: number];
  readonly thread: readonly [around: number, steps: number];
  readonly eye: readonly [around: number, steps: number];
  readonly blade: readonly [around: number, steps: number];
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { around: 24, shell: [6, 4], node: 4, limb: [6, 11], hand: [12, 14], thread: [4, 17], eye: [8, 6], blade: [6, 7], thick: 1 },
  mid: { around: 12, shell: [2, 1], node: 2, limb: [4, 5], hand: [6, 7], thread: [3, 8], eye: [6, 4], blade: [4, 3], thick: 1.15 },
  far: { around: 8, shell: [0, 0], node: 1, limb: [3, 2], hand: [4, 3], thread: [2, 3], eye: [4, 2], blade: [4, 2], thick: 1.5 },
};

/** 頭胸甲。前の縁は内側へ折り返して厚みを出し、頸溝で一段くぼむ */
function addCarapace(mold: Mold, { around, shell: [front, rear] }: Detail): void {
  const last = SEAMS[0] + 0.006;
  /** 段ごとの、前後の位置と外へのふくらみ */
  const rows = (turn: number): readonly (readonly [s: number, grow: number])[] => {
    const [from, dip] = [brow(turn), groove(turn)];
    const back = last - 0.02 * smoothstep(turn, 1.3, WRAP);
    if (!front) return [[from, 0], [dip, 0], [back, 0]];
    return [
      [from + 0.05, -0.028], [from, -0.006], [from + 0.001, 0],
      ...Array.from({ length: front }, (_, i) => [lerp(from, dip - 0.012, (i + 1) / front), 0] as const),
      [dip, -0.0055],
      ...Array.from({ length: rear + 1 }, (_, i) => [lerp(dip + 0.01, back, i / rear), 0.0015] as const),
      [back - 0.003, -0.008],
    ];
  };
  const steps = rows(0).length - 1;
  // 額角のあたりを細かく刻む
  const turnAt = (u: number) => { const x = 2 * u - 1; return WRAP * x * (0.5 + 0.5 * Math.abs(x)); };
  const place = (u: number, v: number) => {
    const list = rows(Math.abs(turnAt(u)));
    const i = Math.min(steps - 1, Math.floor(v * steps));
    const part = v * steps - i;
    return [lerp(list[i]![0], list[i + 1]![0], part), lerp(list[i]![1], list[i + 1]![1], part)] as const;
  };
  addPatch(mold, {
    at: (u, v) => { const [s, grow] = place(u, v); return shellAt(s, turnAt(u), grow); },
    columns: around + (front ? 2 : 0), rows: steps,
    // 折り返した内側は、殻の厚みの側が裏になる
    inside: (u, v) => (front && v * steps < 2 ? shellAt(brow(Math.abs(turnAt(u))) + 0.05, turnAt(u), -0.002) : core(lerp(0.1, last, v))),
    // 頸溝と、前の縁からの隔たり
    rig: (u, v) => [LIMB.trunk, place(u, v)[0] - groove(Math.abs(turnAt(u))), place(u, v)[0] - brow(Math.abs(turnAt(u))), 0], ...plain,
  });
}

/** 腹節の側板の縁が届く角度 */
const SKIRT = 2.02;
/** 腹節。前の節の下へ潜り込み、側板は節ごとに丸く垂れる */
function addNodes(mold: Mold, { around, node }: Detail): void {
  for (let k = 1; k <= 6; k++) {
    const [from, to] = [SEAMS[k - 1]! - 0.012, SEAMS[k]! + 0.007];
    addPatch(mold, {
      at: (u, v) => {
        const turn = lerp(-SKIRT, SKIRT, u);
        const low = smoothstep(Math.abs(turn), 1.35, 1.9);
        // 1番目の側板は小さく、頭胸甲の下に隠れる
        const lobe = (k === 1 ? 0.62 : 1) * (1 - 0.55 * Math.abs(2 * v - 0.9) ** 2.2);
        const s = lerp(from, to, v) + low * 0.006;
        const grow = lerp(-0.006, 0.0025, v) + 0.004 * Math.sin(Math.PI * v);
        const place = shellAt(s, turn, grow);
        const hang = -Math.cos(turn) > 0 ? 1.55 * lobe : 1;
        return core(s).add(place.sub(core(s)).multiply(new Vector3(1 - 0.05 * low * (1 - lobe), hang, 1)));
      },
      columns: around - 2, rows: node, inside: () => core((from + to) / 2),
      rig: (_, v) => [LIMB.tail, k, v, 0], ...plain,
    });
  }
}

/** 胸と腹の下の面。胸は脚の付け根のあいだの板、腹は薄い膜に、節ごとの細い板が渡る */
function addFlesh(mold: Mold, { around, shell: [front], node }: Detail): void {
  const [from, to] = [0.06, SEAMS[6] + 0.024];
  const s = (v: number) => lerp(from, to, v);
  addTube(mold, {
    path: (v) => core(s(v)),
    radius: (v) => {
      const close = Math.sqrt(Math.min(1, v * 7, (1 - v) * 30));
      const sunk = lerp(0.78, 0.5, smoothstep(s(v), 0.47, 0.56));
      // 前のほうは、頭胸甲の折り返しの内側に収める
      return [aside(s(v)) * lerp(0.82, 0.93, smoothstep(s(v), 0.2, 0.32)) * close, above(s(v)) * lerp(0.7, 0.9, smoothstep(s(v), 0.1, 0.3)) * close, below(s(v)) * sunk * close];
    },
    around: around / 2, steps: 3 + node * 3 + front / 2,
    rig: (_, v) => [LIMB.flesh, nodeAt(s(v)), s(v), 0], ...plain,
  });
}

/** 目。額角の付け根の脇のくぼみに収まり、短い柄で前の外を向く */
function addEye(mold: Mold, { eye: [around, steps], thick }: Detail): void {
  addBall(mold, { centre: EYE, radii: [0.0178, 0.0178, 0.0185], around, steps, rig: () => [LIMB.eye, 0, 0, 1], ...plain });
  if (thick > 1) return;
  const root = along(0.105, 0.046, 0.028);
  addTube(mold, { path: (v) => root.clone().lerp(EYE, v * 0.62), radius: (v) => { const r = lerp(0.011, 0.014, v); return [r, r]; }, around: 6, steps: 2, rig: () => [LIMB.stalk, 1, 0.2, 1], ...plain });
}

/** 触角。長い一対は太い柄から出て後ろへなびき、短い二対は額角の下から前へ伸びる */
function addFeelers(mold: Mold, level: Level, { thread: [around, steps], thick, limb: [sides] }: Detail): void {
  const at = (x: number, y: number, s: number) => along(s, y, x);
  const thread = (points: readonly Vector3[], kind: number, width: number, share: number) => {
    const line = new CatmullRomCurve3([...points]);
    addTube(mold, {
      path: (v) => line.getPoint(v), up: points[1]!.clone().sub(points[0]!).cross(points.at(-1)!.clone().sub(points[1]!)).normalize(),
      radius: (v) => { const r = width * lerp(1, 0.25, v) * thick; return [r, r]; },
      around, steps: Math.max(2, Math.round(steps * share)), rig: (_, v) => [LIMB.feeler, kind, v, 1], base: points[0]!, tint: () => BLANK,
    });
  };
  const root = at(0.054, 0.018, 0.012);
  thread([root, at(0.1, 0.05, -0.07), at(0.215, 0.115, -0.135), at(0.36, 0.155, -0.07), at(0.44, 0.15, 0.1), at(0.45, 0.12, 0.27)], 0, 0.0052, 1);
  if (level === 'far') return;
  const tip = at(0.017, 0.03, 0.018);
  thread([tip, at(0.032, 0.046, -0.06), at(0.062, 0.05, -0.125)], 1, 0.0032, 0.45);
  if (level === 'near') thread([tip, at(0.022, 0.03, -0.05), at(0.036, 0.012, -0.1)], 2, 0.003, 0.4);
  /** 節のある柄。節の境目でくびれる */
  const stalk = (from: Vector3, to: Vector3, wide: number, rings: number) => addTube(mold, {
    path: (v) => from.clone().lerp(to, v),
    radius: (v) => { const r = wide * lerp(1, 0.68, v) * (1 - 0.2 * Math.abs(Math.cos(v * Math.PI * rings)) ** 6) * (1 - 0.55 * smoothstep(v, 0.86, 1)); return [r, r]; },
    around: sides, steps: level === 'near' ? 7 : 2, rig: (_, v) => [LIMB.stalk, 0, v, 1], ...plain,
  });
  stalk(at(0.05, -0.002, 0.118), root, 0.0205, 3);
  stalk(at(0.017, 0.022, 0.09), tip, 0.0125, 3);
  // 触角の柄の外に付く、先の尖った三角の板
  addPatch(mold, {
    at: (u, v) => at(0.06 + 0.031 * u * (1 - v ** 1.6) * Math.min(1, 0.6 + v * 3) + 0.014 * v, 0.024 + 0.014 * v - 0.007 * u, lerp(0.096, -0.006, v)),
    columns: 2, rows: level === 'near' ? 5 : 2, rig: (_, v) => [LIMB.stalk, 1, v, 1], ...plain,
  });
}

/** 口。大あごと、その下を覆う太い顎脚。顎脚は胸の前から、口の下を通って前へ伸びる */
function addMouth(mold: Mold, level: Level, { limb: [around, steps] }: Detail): void {
  const at = (x: number, y: number, s: number) => along(s, y, x);
  const points = [at(0.02, -0.06, 0.232), at(0.024, -0.062, 0.15), at(0.021, -0.038, 0.09), at(0.014, -0.026, 0.05)];
  addTube(mold, {
    path: joints(points, 0.12), radius: (v) => { const r = curve([[0, 0.008], [0.08, 0.0165], [0.3, 0.0158], [0.36, 0.0118], [0.5, 0.0125], [0.68, 0.0088], [0.9, 0.0062], [1, 0.0015]])(v); return [r, r * 0.86]; },
    around, steps: level === 'near' ? steps - 1 : 4, rig: (_, v) => [LIMB.mouth, 0, v, 1], base: points[0]!, tint: () => BLANK,
  });
  if (level !== 'near') return;
  addBall(mold, { centre: at(0.021, -0.028, 0.135), radii: [0.0235, 0.021, 0.022], around: 8, steps: 5, rig: () => [LIMB.stalk, 1, 0.5, 1], ...plain });
}

/** 腕の、ひじまでの太い節と、手首までの短い節。手首の内側に鋭い棘がある */
function addArm(mold: Mold, level: Level, { limb: [around], thick }: Detail): void {
  const [shoulder, elbow, wrist] = ARM;
  const shared = { base: shoulder, tint: () => BLANK };
  const fat = Math.sqrt(thick);
  const rod = (from: Vector3, to: Vector3, joint: number, radii: (v: number) => number, flat: number, count: number) => addTube(mold, {
    path: (v) => from.clone().lerp(to, v), radius: (v) => { const r = radii(v) * fat; return [r, r * flat]; }, around: around + (around % 2 ? 1 : 2), steps: count, rig: (_, v) => [LIMB.arm, joint, v, 1], ...shared,
  });
  const count = level === 'near' ? 7 : level === 'mid' ? 3 : 1;
  rod(shoulder, elbow, 0, curve([[0, 0.012], [0.08, 0.0215], [0.26, 0.0235], [0.32, 0.021], [0.42, 0.0255], [0.86, 0.0365], [0.97, 0.034], [1, 0.018]]), 0.92, count + 1);
  rod(elbow.clone().lerp(wrist, -0.06), wrist.clone().lerp(elbow, -0.04), 1, curve([[0, 0.012], [0.08, 0.026], [0.4, 0.0395], [0.78, 0.0385], [0.95, 0.029], [1, 0.018]]), 0.86, count);
  if (level === 'far') return;
  const thorn = (from: Vector3, to: Vector3, wide: number, joint: number) => addTube(mold, {
    path: (v) => from.clone().lerp(to, v), radius: (v) => { const r = wide * (1 - v) + 0.0003; return [r, r]; }, around: 4, steps: 1, rig: () => [LIMB.arm, joint, 2, 1], ...shared,
  });
  const inner = elbow.clone().lerp(wrist, 0.62);
  thorn(inner.clone().add(new Vector3(-0.03, 0.004, 0.004)), inner.clone().add(new Vector3(-0.06, 0.008, 0.022)), 0.0105, 1);
  if (level !== 'near') return;
  thorn(inner.clone().add(new Vector3(-0.022, -0.018, 0.02)), inner.clone().add(new Vector3(-0.036, -0.03, 0.038)), 0.0065, 1);
  // 腕の下の縁に並ぶ、小さな棘
  for (const v of [0.45, 0.58, 0.71, 0.84]) {
    const from = shoulder.clone().lerp(elbow, v).add(new Vector3(-0.0125, -0.022 - 0.008 * v, 0.0));
    thorn(from, from.clone().add(new Vector3(-0.0095, -0.007, 0.009)), 0.0048, 0);
  }
}

/** 指の噛み合わせの線。手の中の、外への隔たり。先は内へ曲がり、2本の指の先が合わさる */
const bite = curve([[0.44, -0.008], [0.6, 0.001], [0.75, 0.003], [0.9, -0.006], [1, -0.014]]);
/** 噛み合わせに並ぶ、丸い歯 */
const teeth = (t: number) => 0.0022 * Math.max(0, Math.cos(t * 95)) * smoothstep(t, 0.54, 0.6) * (1 - smoothstep(t, 0.86, 0.95));

/** 手。厚く丸い掌の外側がそのまま動かない指になり、内側の指だけが動く */
function addHand(mold: Mold, { hand: [around, steps], thick }: Detail): void {
  const fat = Math.sqrt(thick);
  const outside = curve([[0, 0.016], [0.05, 0.034], [0.16, 0.052], [0.32, 0.0625], [0.48, 0.0605], [0.64, 0.0475], [0.82, 0.027], [0.94, 0.007], [1, -0.011]]);
  const within = curve([[0, -0.018], [0.05, -0.036], [0.15, -0.051], [0.3, -0.0585], [0.42, -0.0575], [0.47, -0.046]]);
  const depth = curve([[0, 0.016], [0.06, 0.029], [0.2, 0.0395], [0.36, 0.041], [0.5, 0.033], [0.62, 0.0225], [0.8, 0.0145], [0.94, 0.0075], [1, 0.0012]]);
  // 指の股で、面を細かく刻む
  const place = curve([[0, 0], [0.1, 0.04], [0.36, 0.34], [0.46, 0.465], [0.57, 0.53], [0.9, 0.93], [1, 1]]);
  const edge = (t: number) => (t < 0.47 ? within(t) : lerp(-0.046, bite(t) + 0.0012 - teeth(t), smoothstep(t, 0.47, 0.535)));
  addTube(mold, {
    path: (v) => { const t = place(v); return handAt(t, (outside(t) + edge(t)) / 2); }, up: crown,
    radius: (v) => { const t = place(v); return [((outside(t) - edge(t)) / 2) * fat, depth(t) * fat]; },
    around, steps, rig: (_, v) => [LIMB.hand, 0, place(v), 1], base: ARM[0], tint: () => BLANK,
  });
  const inside = curve([[0.42, -0.05], [0.5, -0.0585], [0.62, -0.0535], [0.8, -0.0385], [0.94, -0.0215], [1, -0.0165]]);
  const thumb = curve([[0.42, 0.02], [0.5, 0.0265], [0.62, 0.021], [0.8, 0.0135], [0.94, 0.007], [1, 0.0012]]);
  const span = (v: number) => lerp(0.43, 0.992, v);
  const gap = (t: number) => bite(t) - 0.0016 + teeth(t + 0.033);
  addTube(mold, {
    path: (v) => handAt(span(v), (inside(span(v)) + gap(span(v))) / 2), up: crown,
    radius: (v) => { const t = span(v); const round = Math.sqrt(Math.min(1, 0.15 + v * 7)); return [((gap(t) - inside(t)) / 2) * round * fat, thumb(t) * round * fat]; },
    around: Math.max(4, around - 4), steps: Math.max(2, Math.round(steps * 0.65)), rig: (_, v) => [LIMB.thumb, 0, span(v), 1], base: ARM[0], tint: () => BLANK,
  });
}

/** 歩く脚。付け根の s、真横から前への角度、伸ばす長さ。前の2対は、先が小さなはさみになる */
const LEGS = [[0.29, 0.78, 0.225], [0.345, 0.22, 0.225], [0.4, -0.32, 0.225], [0.455, -0.88, 0.24]] as const;

/** 脚の付け根の、胸の板の高さ */
const sternum = (s: number) => middle(s) - below(s) * 0.8;
/** 脚の折れ目。付け根、ひざ、その先の節、足首、足先 */
function legAt(order: number): readonly Vector3[] {
  const [s, heading, long] = LEGS[order]!;
  const hip = along(s, sternum(s) - 0.004, 0.074);
  const at = (part: number, y: number) => new Vector3(hip.x + Math.cos(heading) * long * part, y, hip.z + Math.sin(heading) * long * part);
  return [hip, at(0.45, -0.016), at(0.62, -0.026), at(0.93, -0.092), at(1, -0.1186)];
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
  addTube(mold, {
    path: joints(points, 0.16), up: beside,
    radius: (v) => {
      const r = curve([[0, 0.004], [0.07, 0.0148], [0.2, 0.0148], [0.245, 0.0124], [0.3, 0.0132], [0.48, 0.0122], [0.52, 0.0102], [0.6, 0.0108 + 0.0012 * claw], [0.72, 0.0096 + 0.0026 * claw], [0.77, 0.0068], [0.9, 0.0045], [1, 0.0009]])(v) * thick;
      return [r, r * 0.84];
    },
    around, steps, rig: (_, v) => [LIMB.leg, order, v, 1], ...shared,
  });
  if (level !== 'near') return;
  if (claw) {
    // 小さなはさみの、もう一方の指
    const [from, tip] = [points[2]!.clone().lerp(points[3]!, 0.72), points[4]!];
    addTube(mold, {
      path: (v) => from.clone().lerp(tip, v).addScaledVector(beside, 0.0088 * Math.sin(Math.PI * lerp(0.25, 0.97, v))), radius: (v) => { const r = 0.0052 * (1 - v ** 2) + 0.0006; return [r, r]; },
      around: 4, steps: 3, rig: (_, v) => [LIMB.leg, order, lerp(0.75, 1, v), 1], ...shared,
    });
  }
  addHip(mold, along(s + 0.004, sternum(s) - 0.008, 0.01), hip.clone().add(new Vector3(beside.z * 0.02, 0.003, -beside.x * 0.02)), 0.0255 - order * 0.0006, 0.42, order);
}

/** 脚の付け根。胸の真ん中の近くから出る太い基節と、くびれを挟んだ短い節 */
function addHip(mold: Mold, from: Vector3, to: Vector3, wide: number, share: number, order: number): void {
  addTube(mold, {
    path: (v) => from.clone().lerp(to, v), up: new Vector3(0, 0, 1),
    radius: (v) => {
      const r = wide * curve([[0, 0.3], [0.1, 0.72], [share, 1], [share + 0.1, 0.8], [share + 0.2, 0.84], [0.9, 0.64], [1, 0.42]])(v);
      return [r, r * 0.95];
    },
    around: 6, steps: 6, rig: (_, v) => [LIMB.hip, order, v, 1], ...plain,
  });
}

/** 腹の下の、小さな泳ぐ脚。2番目から5番目の節に付く */
function addPaddles(mold: Mold): void {
  for (let k = 2; k <= 5; k++) {
    const s = lerp(SEAMS[k - 1]!, SEAMS[k]!, 0.42);
    const base = core(s).addScaledVector(upAt(s), -below(s) * 0.5).setX(aside(s) * 0.52);
    addPatch(mold, {
      at: (u, v) => {
        const wide = 0.0125 * lerp(0.5, 1, smoothstep(v, 0.2, 0.6)) * Math.sqrt(1 - clamp((v - 0.6) / 0.42, 0, 1) ** 2) * (2 * u - 1);
        return new Vector3(-0.02 * v + wide * 0.85, -0.046 * v + wide * 0.2, -0.042 * v - wide * 0.45).add(base);
      },
      columns: 2, rows: 4, rig: (_, v) => [LIMB.paddle, k, v, 1], base, tint: () => BLANK,
    });
  }
  // 雄だけがもつ、前へ伸びて脚のあいだに収まる一対
  const root = along(0.548, middle(0.548) - below(0.548) * 0.55, 0.036);
  const points = [root, along(0.535, -0.05, 0.02), along(0.47, -0.074, 0.0085), along(0.425, -0.072, 0.007)];
  addTube(mold, {
    path: joints(points, 0.2), radius: (v) => { const r = curve([[0, 0.006], [0.2, 0.009], [0.6, 0.008], [0.9, 0.006], [1, 0.002]])(v); return [r, r * 0.8]; },
    around: 6, steps: 6, rig: (_, v) => [LIMB.stylet, 0, v, 1], base: root, tint: () => BLANK,
  });
}

/** 尾の扇。真ん中の四角い板と、太い柄から開く左右2枚ずつの丸い板。どれも厚みがある */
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
    addTube(into, {
      path: (v) => base.clone().addScaledVector(ahead, long * tip(v)).addScaledVector(up, 0.012 * tip(v) ** 2 * Math.min(1, kind) - 0.004 * tip(v)), up: lid,
      radius: (v) => { const t = tip(v); const edge = Math.sqrt(1 - t ** 8); return [wide(t), thin * lerp(1, 0.28, t ** 0.7) * edge, thin * lerp(0.8, 0.25, t) * edge]; },
      around, steps, rig: (_, v) => [LIMB.fan, 0, tip(v), kind], base, tint: () => BLANK,
    });
  };
  const round = (wide: number, start: number) => (v: number) => wide * lerp(start, 1, smoothstep(v, 0, 0.5)) * Math.sqrt(Math.max(0, 1 - clamp((v - 0.58) / 0.42, 0, 1) ** 2.4)) + 0.0004;
  // 真ん中の板は、先へ少し狭まり、角が丸い
  const slab = (v: number) => lerp(0.055, 0.046, v) * Math.sqrt(Math.max(0, 1 - clamp((v - 0.74) / 0.26, 0, 1) ** 3)) + 0.0004;
  leaf(mold, core(root - 0.012).addScaledVector(up, 0.006), 0, 0, 0.134, slab, 0.022, 0);
  for (const half of [mold, new Mirror(mold)]) {
    const socket = core(root - 0.012).addScaledVector(up, -0.012).setX(0.05);
    const split = core(root + 0.014).addScaledVector(up, -0.014).setX(0.066);
    if (level !== 'far') {
      addTube(half, {
        path: (v) => socket.clone().lerp(split, v), radius: (v) => { const r = curve([[0, 0.014], [0.5, 0.0205], [0.85, 0.019], [1, 0.008]])(v); return [r, r * 0.62]; },
        around: level === 'near' ? 8 : 4, steps: level === 'near' ? 4 : 1, rig: () => [LIMB.fan, 1, 0, 1], base: socket, tint: () => BLANK,
      });
    }
    leaf(half, split.clone().add(new Vector3(-0.008, 0.002, 0.004)), 0.24, 0.12, 0.108, round(0.037, 0.42), 0.007, 1);
    leaf(half, split.clone().add(new Vector3(0.007, -0.002, 0.004)), 0.72, 0.24, 0.118, round(0.042, 0.4), 0.0075, 2);
  }
}

export function buildCrayfish(mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addFlesh(mold, detail);
  addCarapace(mold, detail);
  addNodes(mold, detail);
  addFan(mold, level, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addEye(half, detail);
    addFeelers(half, level, detail);
    addArm(half, level, detail);
    addHand(half, detail);
    LEGS.forEach((_, order) => addLeg(half, level, order, detail));
    if (level !== 'far') addMouth(half, level, detail);
    if (level !== 'near') continue;
    addPaddles(half);
    // はさみ脚の付け根は、ほかの脚よりひと回り太い
    addHip(half, along(0.24, -0.062, 0.02), ARM[0].clone().add(new Vector3(0.016, 0.002, 0.018)), 0.0255, 0.42, 4);
  }
}
