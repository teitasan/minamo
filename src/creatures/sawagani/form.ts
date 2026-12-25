import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, joints, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/** サワガニの形と、3種のカニに共通の骨組み。歩脚を広げた端から端までを 1 とし、原点は甲羅の真ん中、足先は y=-0.12 に置く */

const { lerp, smoothstep } = MathUtils;

/** 部位の番号。aRig の x に入れる。rig は（部位, 順番, 先へ向かう割合, 左右） */
export const LIMB = { shield: 0, under: 1, apron: 2, door: 3, eye: 4, stalk: 5, horn: 6, arm: 7, leg: 8, hip: 9, fringe: 10, tuft: 11, wisp: 12 } as const;
/** はさみ脚の節。rig の y に入れる */
export const ARM = { merus: 0, carpus: 1, palm: 2, finger: 3 } as const;
/** 足先の高さ */
export const GROUND = -0.12;

export interface CrabShape {
  /** 甲羅。v は前の縁が 0、後ろの縁が 1。t は中央が 0、横の縁が 1 */
  readonly shield: {
    /** v ごとの半幅。始まりは、目のくぼみの外の角 */
    readonly half: Curve;
    /** t ごとの、前と後ろの縁の位置（z） */
    readonly front: Curve;
    readonly back: Curve;
    /** v ごとの、背の中央と縁の高さ */
    readonly crown: Curve;
    readonly rim: Curve;
    /** 大きいほど背が平らで、縁が角ばる */
    readonly flat: number;
    /** 目のくぼみの始まりと終わり（t）と深さ */
    readonly orbit: readonly [from: number, to: number, deep: number];
    /** 額が、前の縁から折れ下がる高さ */
    readonly brow: number;
    /** 横の縁に並ぶ棘の位置（v）と大きさ */
    readonly spines: readonly (readonly [v: number, size: number])[];
  };
  /** 腹の板（ふんどし）の半幅。雄は細く、雌は広い */
  readonly apron: { readonly male: Curve; readonly female: Curve; readonly tip: number };
  /** 口の扉（第3顎脚）の外の縁と、左右の扉のすき間 */
  readonly door: { readonly wide: number; readonly gap: Curve };
  readonly eye: { readonly at: Vector3; readonly root: Vector3; readonly radius: number };
  /** 触角の長さ */
  readonly horn: number;
  /** はさみ脚の肩、ひじ、手首、指の先。palm は手の長さに対する割合ごとの、上と下の縁と厚み */
  readonly arm: {
    readonly points: readonly [shoulder: Vector3, elbow: Vector3, wrist: Vector3, tip: Vector3];
    readonly girth: number;
    readonly upper: Curve;
    readonly lower: Curve;
    readonly thick: Curve;
    /** 動く指の付け根の位置と、芯の高さ、半分の太さ */
    readonly root: number;
    readonly finger: Curve;
    readonly fat: Curve;
  };
  /** 歩脚の付け根、向き（真横から前への角度）、長さ */
  readonly legs: readonly (readonly [hip: readonly [x: number, y: number, z: number], heading: number, long: number])[];
  /** 歩脚の節の、付け根からの隔たりと高さ */
  readonly stance: readonly (readonly [reach: number, y: number])[];
  /** 歩脚の幅と厚み。0〜1 が長節、1〜2 が腕節、2〜3 が前節、3〜4 が指節 */
  readonly leg: { readonly wide: Curve; readonly thick: Curve };
  /** 歩脚の縁に生える毛の長さ。0 なら無い */
  readonly fringe: number;
  /** はさみの手を包む毛の房の厚み。0 なら無い */
  readonly tuft: number;
}

/** 色は、どの部位も skin.ts で決める */
const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();
const UP = new Vector3(0, 1, 0);
export const point = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** 映り方ごとの、面の割り方。遠くでは細い脚が消えないように太らせる */
interface Detail {
  readonly shield: readonly [columns: number, rows: number];
  readonly under: readonly [columns: number, rows: number];
  readonly apron: readonly [columns: number, rows: number];
  readonly eye: readonly [around: number, steps: number];
  readonly arm: readonly [around: number, steps: number];
  readonly palm: readonly [around: number, steps: number];
  readonly leg: readonly number[];
  readonly around: number;
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: {
    shield: [26, 14], under: [34, 9], apron: [6, 18], eye: [12, 8], arm: [10, 7], palm: [12, 20],
    leg: [0, 0.05, 0.2, 0.6, 0.9, 0.99, 1.06, 1.3, 1.75, 1.96, 2.05, 2.25, 2.7, 2.95, 3.04, 3.4, 3.8, 4], around: 6, thick: 1,
  },
  mid: { shield: [14, 6], under: [18, 4], apron: [2, 5], eye: [6, 4], arm: [6, 3], palm: [6, 9], leg: [0, 0.3, 0.98, 1.5, 2.04, 2.6, 3.05, 4], around: 4, thick: 1.15 },
  far: { shield: [8, 3], under: [10, 2], apron: [2, 2], eye: [4, 2], arm: [4, 1], palm: [4, 4], leg: [0, 1, 2.6, 4], around: 4, thick: 1.5 },
};

/** 横の縁と目のくぼみに、列を寄せる */
const crowd = curve([[0, 0], [0.36, 0.56], [0.78, 0.94], [1, 1]]);
/** 目のくぼみの深さ（0〜1） */
const socket = ({ orbit: [from, to] }: CrabShape['shield'], t: number) => smoothstep(t, from - 0.03, from + 0.06) * (1 - smoothstep(t, to - 0.09, to));

/** 甲羅の表面。t は中央からの割合で、右が正。whole なら目のくぼみを埋める */
function shieldAt({ shield }: CrabShape, t: number, v: number, whole = false): Vector3 {
  const off = Math.abs(t);
  const front = shield.front(off) - (whole ? 0 : shield.orbit[2] * socket(shield, off));
  const low = shield.rim(v);
  return point(t * shield.half(v), low + (shield.crown(v) - low) * (1 - off ** shield.flat) ** 0.62, lerp(front, shield.back(off), v));
}

function addShield(mold: Mold, shape: CrabShape, { shield: [columns, rows] }: Detail): void {
  const { shield } = shape;
  const lip = 1 / rows;
  addPatch(mold, {
    at: (u, r) => {
      const t = Math.sign(u - 0.5) * crowd(Math.abs(2 * u - 1));
      if (r >= lip) return shieldAt(shape, t, (r - lip) / (1 - lip));
      // 最初の段は、額が折れ下がる面。目のくぼみでは、縁の厚みだけになる
      const drop = 0.004 + shield.brow * (1 - smoothstep(Math.abs(t), shield.orbit[0] - 0.12, shield.orbit[0] + 0.02));
      return shieldAt(shape, t, 0).add(point(0, -drop * (1 - r / lip), -0.12 * drop * (1 - r / lip)));
    },
    columns, rows, inside: (_, v) => point(0, -0.02, lerp(0.08, -0.08, v)),
    rig: (_, v) => [LIMB.shield, 0, v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 甲羅の縁を、前の中央（0）から後ろの中央（1）までたどる */
function rimAt(shape: CrabShape, h: number, whole = false): Vector3 {
  const [corner, rear] = [0.42, 0.84];
  if (h < corner) return shieldAt(shape, crowd(h / corner), 0, whole);
  return h < rear ? shieldAt(shape, 1, (h - corner) / (rear - corner)) : shieldAt(shape, 1 - (h - rear) / (1 - rear), 1);
}
/** 甲羅の下の面の、縁からの縮み方。前は口の扉の後ろまで立ち、横は脚の付け根へ斜めに入り込む */
const tuck = {
  front: curve([[0, 0.968], [0.12, 0.99], [0.34, 0.965], [0.58, 0.86], [0.8, 0.6], [1, 0]]),
  side: curve([[0, 0.968], [0.12, 0.95], [0.34, 0.87], [0.58, 0.7], [0.8, 0.52], [1, 0]]),
  back: curve([[0, 0.968], [0.12, 0.95], [0.34, 0.925], [0.58, 0.86], [0.8, 0.68], [1, 0]]),
};
const FLOOR = -0.078;
/** 縁の下から腹の底へ下りる割合 */
const sink = curve([[0.12, 0], [0.34, 0.36], [0.58, 0.76], [0.8, 0.96], [1, 1]]);
/** 甲羅の横と下の面。h は前の中央が 0、後ろの中央が 1。s は縁が 0、腹の真ん中が 1 */
function underAt(shape: CrabShape, h: number, s: number): Vector3 {
  const edge = rimAt(shape, h).lerp(rimAt(shape, h, true), smoothstep(s, 0, 0.12));
  const [front, back] = [1 - smoothstep(h, 0.3, 0.52), smoothstep(h, 0.74, 0.92)];
  const scale = tuck.front(s) * front + tuck.back(s) * back + tuck.side(s) * (1 - front - back);
  // 上の端は甲羅の裏へ差し込み、継ぎ目から中が見えないようにする
  const top = edge.y + 0.0025 - shape.shield.brow * (1 - smoothstep(h / 0.42, 0.3, 0.6)) * (1 - smoothstep(s, 0.1, 0.3));
  // 目の下の縁は、いったん張り出してから下りる
  return point(edge.x * scale, s < 0.12 ? top - (0.024 * s) / 0.12 : lerp(top - 0.024, FLOOR, sink(s)), edge.z * scale);
}

/** 前の壁の、中央からの隔たり x の所。口の扉をここに沿わせる */
function wallAt(shape: CrabShape, x: number, s: number): Vector3 {
  let [near, far] = [0, 0.42];
  for (let i = 0; i < 14; i++) {
    const h = (near + far) / 2;
    if (underAt(shape, h, s).x < x) near = h;
    else far = h;
  }
  return underAt(shape, near, s);
}

function addUnder(mold: Mold, shape: CrabShape, { under: [columns, rows] }: Detail): void {
  addPatch(mold, {
    at: (u, s) => {
      const p = underAt(shape, Math.abs(2 * u - 1), s);
      return u < 0.5 ? p.setX(-p.x) : p;
    },
    columns, rows, inside: () => point(0, 0, 0),
    rig: (_, v) => [LIMB.under, 0, v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 腹の板。甲羅の後ろの縁から下へ回り込み、胸の板の上を前へ伸びる */
function addApron(mold: Mold, shape: CrabShape, { apron: [columns, rows] }: Detail): void {
  const { apron, shield } = shape;
  const rear = shield.back(0);
  const spine = new CatmullRomCurve3([
    point(0, shield.crown(1) - 0.005, rear + 0.002), point(0, -0.032, rear + 0.006), point(0, -0.069, rear + 0.016),
    point(0, FLOOR - 0.006, rear + 0.062), point(0, FLOOR - 0.006, lerp(rear + 0.062, apron.tip, 0.55)), point(0, FLOOR - 0.005, apron.tip),
  ]);
  addPatch(mold, {
    at: (u, v) => {
      const across = 2 * u - 1;
      const under = smoothstep(v, 0.2, 0.5);
      // 縁は胸の板の溝にはまる
      return spine.getPoint(v).add(point(across * apron.male(v), across * across * lerp(-0.008, 0.0045, under), 0.007 * across ** 4 * (1 - under)));
    },
    columns, rows, inside: (_, v) => spine.getPoint(v).multiplyScalar(0.8),
    // 雌の広い板へは、動きの中で横に伸ばす
    rig: (_, v) => [LIMB.apron, apron.female(v) / apron.male(v), v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 目と、その柄。柄は額の脇から出て、くぼみに収まる */
function addEye(mold: Mold, { eye: { at, root, radius } }: CrabShape, { eye: [around, steps], thick }: Detail): void {
  addBall(mold, { centre: at, radii: [radius * 0.92, radius * 1.12, radius], around, steps, rig: () => [LIMB.eye, 0, 0, 1], base: root, tint: () => BLANK });
  if (thick > 1.3) return;
  addTube(mold, {
    path: (v) => root.clone().lerp(at, v * 0.9), radius: (v) => { const r = radius * lerp(0.62, 0.98, v); return [r, r]; },
    around: Math.max(4, around / 2), steps: 2, rig: (_, v) => [LIMB.stalk, 0, v, 1], base: root, tint: () => BLANK,
  });
}

/** 目の内側から出る短い触角と、額の下にたたまれた小触角 */
function addHorns(mold: Mold, { eye: { root }, shield, horn }: CrabShape): void {
  const thread = (from: Vector3, mid: Vector3, to: Vector3, wide: number, order: number, steps: number) => {
    const line = new CatmullRomCurve3([from, mid, to]);
    addTube(mold, {
      path: (v) => line.getPoint(v), radius: (v) => { const r = wide * lerp(1, 0.2, v ** 0.6); return [r, r]; }, up: point(1, 0, 0),
      around: 4, steps, rig: (_, v) => [LIMB.horn, order, v, 1], base: from, tint: () => BLANK,
    });
  };
  const low = shield.rim(0) - shield.brow;
  const from = point(root.x * 0.8, low - 0.014, shield.front(0.4) - 0.006);
  thread(from, from.clone().add(point(-0.02 * horn, 0.15 * horn, 0.55 * horn)), from.clone().add(point(0.14 * horn, 0.5 * horn, 1.05 * horn)), 0.0034, 0, 8);
  const middle = point(0.016, low - 0.01, shield.front(0) - 0.006);
  thread(middle, middle.clone().add(point(0.007, 0, 0.01)), middle.clone().add(point(0.018, 0.007, 0.012)), 0.0042, 1, 5);
}

/** 口の扉。前から見て左右一対で、上の四角い節と、下の長い節に分かれる */
function addDoor(mold: Mold, shape: CrabShape, fine: boolean): void {
  const { door } = shape;
  const [top, bottom] = [0.27, 0.7];
  const outer = curve([[0, door.wide * 0.88], [0.1, door.wide], [0.38, door.wide * 0.92], [0.7, door.wide * 0.82], [1, door.wide * 0.62]]);
  const plate = (from: number, to: number, order: number, rows: number) => addPatch(mold, {
    at: (u, v) => {
      const place = lerp(from, to, v);
      const edge = Math.max(Math.abs(2 * u - 1) ** 5, Math.abs(2 * v - 1) ** 7);
      const x = lerp(door.gap(place), outer(place), u);
      const wall = wallAt(shape, x, lerp(top, bottom, place));
      // 板は壁から浮き、縁だけ薄くなる
      const out = 0.0105 - 0.0065 * edge;
      return point(x, wall.y - out * 0.5 * place, wall.z + out);
    },
    columns: fine ? 5 : 2, rows, inside: (u, v) => { const place = lerp(from, to, v); return wallAt(shape, lerp(door.gap(place), outer(place), u), lerp(top, bottom, place)).add(point(0, 0.004, -0.02)); },
    rig: (_, v) => [LIMB.door, order, lerp(from, to, v), 1], base: wallAt(shape, door.wide, (top + bottom) / 2), tint: () => BLANK,
  });
  plate(0, 0.4, 0, fine ? 5 : 2);
  plate(0.42, 1, 1, fine ? 6 : 2);
  if (!fine) return;
  // 扉の外に沿う、細い枝
  addTube(mold, {
    path: (v) => { const x = outer(v) + 0.006; return wallAt(shape, x, lerp(top + 0.02, bottom, v)).add(point(0, 0, 0.003)); },
    radius: (v) => { const r = lerp(0.0022, 0.005, v); return [r, r]; }, up: point(1, 0, 0),
    around: 4, steps: 4, rig: (_, v) => [LIMB.door, 2, v, 1], base: ORIGIN, tint: () => BLANK,
  });
}

/** 手の座標。手首から指の先へ向かう割合と、それに垂直な高さから、位置を出す */
export function palmFrame({ arm: { points: [, , wrist, tip] } }: CrabShape) {
  const ahead = tip.clone().sub(wrist);
  const long = ahead.length();
  ahead.normalize();
  const side = new Vector3().crossVectors(UP, ahead).normalize();
  const up = new Vector3().crossVectors(ahead, side);
  return { long, side, up, at: (v: number, high: number) => wrist.clone().addScaledVector(ahead, long * v).addScaledVector(up, high) };
}
/** 動く指の付け根 */
export const knuckleOf = (shape: CrabShape) => palmFrame(shape).at(shape.arm.root, shape.arm.finger(shape.arm.root));

function addArm(mold: Mold, shape: CrabShape, detail: Detail): void {
  const { arm, tuft } = shape;
  const { arm: [around, steps], palm: [ring, stations], thick } = detail;
  const [shoulder, elbow, wrist] = arm.points;
  const fine = thick === 1;
  const frame = palmFrame(shape);
  const rig = (joint: number) => (_: number, v: number): Rig => [LIMB.arm, joint, v, 1];
  const fat = Math.sqrt(thick);

  const merus = curve([[0, 0.3], [0.12, 0.66], [0.5, 0.86], [0.85, 1.02], [0.95, 0.94], [1, 0.6]]);
  addTube(mold, {
    path: (v) => shoulder.clone().lerp(elbow, v), radius: (v) => { const r = merus(v) * arm.girth * fat; return [r * 0.82, r]; },
    around, steps, rig: rig(ARM.merus), base: shoulder, tint: () => BLANK,
  });
  // 腕節。外へ丸くふくらみ、内側に棘が1本ある
  const out = elbow.clone().sub(shoulder).setY(0).normalize();
  const [near, far] = [elbow.clone().addScaledVector(out, -arm.girth * 0.55), wrist.clone().addScaledVector(out, arm.girth * 0.1)];
  const carpus = curve([[0, 0.25], [0.08, 0.72], [0.3, 1.08], [0.6, 1.2], [0.85, 1.02], [0.97, 0.7], [1, 0.4]]);
  addTube(mold, {
    path: (v) => near.clone().lerp(far, v).addScaledVector(out, Math.sin(v * Math.PI) * arm.girth * 0.35).add(point(0, Math.sin(v * Math.PI) * arm.girth * 0.12, 0)),
    radius: (v) => { const r = carpus(v) * arm.girth * fat; return [r * 0.92, r]; },
    around, steps, rig: rig(ARM.carpus), base: shoulder, tint: () => BLANK,
  });
  // 手。下の縁は、そのまま動かない指になる
  const middle = (v: number) => (arm.upper(v) + arm.lower(v)) / 2;
  const jag = (v: number) => (fine ? 0.0016 * Math.abs(Math.sin(v * 58)) * smoothstep(v, arm.root + 0.06, arm.root + 0.14) * (1 - smoothstep(v, 0.86, 0.96)) : 0);
  // 動く指の付け根のまわりに、段を寄せる
  const hand = curve([[0, 0], [0.16, 0.08], [0.42, arm.root - 0.05], [0.66, arm.root + 0.13], [1, 1]]);
  addTube(mold, {
    path: (r) => frame.at(hand(r), middle(hand(r))), up: frame.up,
    radius: (r) => { const v = hand(r), tall = (arm.upper(v) - arm.lower(v)) / 2; return [arm.thick(v) * fat, (tall + jag(v)) * fat, tall * fat]; },
    around: ring, steps: stations, rig: (_, r) => [LIMB.arm, ARM.palm, hand(r), 1], base: shoulder, tint: () => BLANK,
  });
  const place = (v: number) => lerp(arm.root - 0.03, 0.985, v);
  addTube(mold, {
    path: (v) => frame.at(place(v), arm.finger(place(v))),
    radius: (v) => { const r = arm.fat(place(v)) * fat; return [r * 0.86, r, r + jag(place(v))]; }, up: frame.up,
    around: Math.max(4, ring - 4), steps: Math.max(2, Math.round(stations * 0.55)), rig: rig(ARM.finger), base: shoulder, tint: () => BLANK,
  });
  if (fine) {
    const inward = point(-0.75, 0.1, 0.65).normalize();
    const root = elbow.clone().lerp(wrist, 0.5).addScaledVector(inward, arm.girth * 0.75);
    addTube(mold, {
      path: (v) => root.clone().addScaledVector(inward, arm.girth * 0.85 * v), radius: (v) => { const r = arm.girth * 0.34 * (1 - v) ** 0.8; return [r, r]; },
      around: 5, steps: 3, rig: rig(ARM.carpus), base: shoulder, tint: () => BLANK,
    });
  }
  if (tuft > 0) addTuft(mold, shape, detail);
}

/** はさみの手を包む毛の房。かたまりの上に薄い板を寝かせて、けば立った輪郭にする */
function addTuft(mold: Mold, shape: CrabShape, { palm: [ring, stations], thick }: Detail): void {
  const { arm, tuft } = shape;
  const frame = palmFrame(shape);
  const [shoulder] = arm.points;
  const fine = thick === 1;
  const middle = (v: number) => (arm.upper(v) + arm.lower(v)) / 2;
  const [from, to] = [0.06, arm.root + 0.08];
  const puff = curve([[0, 0.1], [0.1, 0.75], [0.35, 1.1], [0.65, 1.15], [0.88, 0.85], [1, 0.2]]);
  /** 房の表面。turn は手の周りの角度 */
  const at = (turn: number, v: number, grow = 0) => {
    const place = lerp(from, to, v);
    const lump = 1 + 0.3 * Math.sin(turn * 3 + v * 5) + 0.18 * Math.sin(turn * 5 - v * 9 + 1.3) + 0.1 * Math.sin(v * 17 + turn * 2);
    const deep = tuft * puff(v) * lump + grow;
    const tall = (arm.upper(place) - arm.lower(place)) / 2;
    return frame.at(place, middle(place) + Math.sin(turn) * (tall + deep)).addScaledVector(frame.side, Math.cos(turn) * (arm.thick(place) + deep));
  };
  const core = (v: number) => frame.at(lerp(from, to, v), middle(lerp(from, to, v)));
  const rig = (v: number): Rig => [LIMB.tuft, ARM.palm, v, 1];
  addPatch(mold, {
    at: (u, v) => at((u % 1) * Math.PI * 2, v), columns: ring, rows: fine ? 8 : Math.max(2, Math.round(stations / 2)), inside: (_, v) => core(v),
    rig: (_, v) => rig(v), base: shoulder, tint: () => BLANK,
  });
  if (thick > 1.3) return;
  // 表面に立てた薄い板。毛のすき間は skin.ts で抜く
  const [rings, spokes] = fine ? [7, 14] : [3, 7];
  for (let i = 0; i < rings; i++) for (let k = 0; k < spokes; k++) {
    // 列に見えないよう、少しずつずらす
    const v = lerp(0.1, 0.94, i / (rings - 1)) + 0.05 * Math.sin(k * 2.9 + i * 1.7);
    const turn = ((k + (i % 2) * 0.5 + 0.3 * Math.sin(i * 5.3 + k * 1.9)) / spokes) * Math.PI * 2;
    const root = at(turn, v, -0.003);
    const across = at(turn + 0.05, v).sub(at(turn - 0.05, v)).normalize().multiplyScalar(tuft * (fine ? 0.8 : 1.3));
    // 毛は指の先へ向かって寝る
    const lean = root.clone().sub(core(v)).normalize().multiplyScalar(0.5).addScaledVector(frame.at(1, 0).sub(frame.at(0, 0)).normalize(), 0.85);
    const long = tuft * (0.8 + 0.3 * Math.sin(i * 7.1 + k * 3.7));
    addPatch(mold, {
      at: (u, w) => root.clone().addScaledVector(across, 2 * u - 1).addScaledVector(lean, long * w),
      columns: 1, rows: 1, rig: () => [LIMB.wisp, ARM.palm, (i * 0.37 + k * 0.61) % 1, 1], base: shoulder, tint: () => BLANK,
    });
  }
}

/** 歩脚の折れ目。付け根、ひざ、腕節の先、足首、爪の先 */
export function legPoints({ legs, stance }: CrabShape, order: number): Vector3[] {
  const [[x, y, z], heading, long] = legs[order]!;
  return stance.map(([reach, high], i) => (i ? point(x + Math.cos(heading) * reach * long, high, z + Math.sin(heading) * reach * long) : point(x, y, z)));
}

function addLeg(mold: Mold, shape: CrabShape, order: number, { leg: stations, around, thick }: Detail): void {
  const points = legPoints(shape, order);
  const heading = shape.legs[order]![1];
  const path = joints(points, 0.1);
  const steps = stations.length - 1;
  const place = (v: number) => { const i = Math.min(steps - 1, Math.floor(v * steps)); return lerp(stations[i]!, stations[i + 1]!, v * steps - i); };
  const flat = point(-Math.sin(heading), 0, Math.cos(heading));
  const size = thick * (order === 3 ? 0.9 : 1);
  const at = (v: number) => path(v / 4);
  addTube(mold, {
    path: (v) => at(place(v)), up: flat, radius: (v) => [shape.leg.thick(place(v)) * size, shape.leg.wide(place(v)) * size],
    around, steps, rig: (_, v) => [LIMB.leg, order, place(v) / 4, 1], base: points[0]!, tint: () => BLANK,
  });
  if (thick > 1.3) return;
  if (shape.fringe > 0) {
    // 毛は、前後の縁に沿う薄い帯。すき間は skin.ts で抜く
    for (const edge of [1, -1]) addPatch(mold, {
      at: (u, v) => { const w = lerp(1.1, 3.35, v); return at(w).addScaledVector(flat, edge * (shape.leg.wide(w) * size * 0.7 + shape.fringe * u * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.85)) ** 0.5)); },
      columns: 1, rows: thick === 1 ? 5 : 2, rig: (_, v) => [LIMB.fringe, order, lerp(1.1, 3.35, v) / 4, 1], base: points[0]!, tint: () => BLANK,
    });
  }
  if (thick > 1) return;
  // 付け根の節。胸の板の脇から出る
  const root = points[0]!.clone().add(point(-0.036, -0.016, -Math.sin(heading) * 0.014));
  const end = points[0]!.clone().lerp(points[1]!, 0.05);
  const ring = curve([[0, 0.7], [0.1, 1.12], [0.4, 1.16], [0.5, 0.84], [0.56, 1.02], [0.85, 0.96], [1, 0.62]]);
  addTube(mold, {
    path: (v) => root.clone().lerp(end, v), up: point(0, 0, 1), radius: (v) => { const r = ring(v) * 0.0205 * (order === 3 ? 0.88 : 1); return [r * 0.9, r]; },
    around: 8, steps: 6, rig: (_, v) => [LIMB.hip, order, v, 1], base: points[0]!, tint: () => BLANK,
  });
}

/** 横の縁の棘と、肩の付け根の節 */
function addSpines(mold: Mold, shape: CrabShape): void {
  for (const [v, size] of shape.shield.spines) {
    const root = shieldAt(shape, 0.985, v);
    const towards = point(0.62, 0.05, 0.78).normalize();
    addTube(mold, {
      path: (w) => root.clone().addScaledVector(towards, size * (w - 0.35)), radius: (w) => { const r = size * 0.42 * (1 - w) ** 0.8; return [r * 1.1, r * 0.55]; },
      around: 5, steps: 3, rig: () => [LIMB.shield, 1, 0.5, 1], base: ORIGIN, tint: () => BLANK,
    });
  }
  const [shoulder, elbow] = shape.arm.points;
  const root = shoulder.clone().add(point(-0.036, -0.016, -0.016));
  const { girth } = shape.arm;
  addTube(mold, {
    path: (v) => root.clone().lerp(shoulder.clone().lerp(elbow, 0.14), v), up: point(0, 1, 0), radius: (v) => { const r = curve([[0, 0.6], [0.15, 1], [0.5, 1], [0.6, 0.76], [0.75, 0.92], [1, 0.66]])(v) * girth; return [r, r * 0.8]; },
    around: 8, steps: 6, rig: (_, v) => [LIMB.hip, 4, v, 1], base: shoulder, tint: () => BLANK,
  });
}

export function buildCrab(shape: CrabShape, mold: Mold, level: Level): void {
  const detail = DETAILS[level];
  addShield(mold, shape, detail);
  addUnder(mold, shape, detail);
  addApron(mold, shape, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addEye(half, shape, detail);
    addArm(half, shape, detail);
    for (let order = 0; order < 4; order++) addLeg(half, shape, order, detail);
    if (level === 'far') continue;
    addDoor(half, shape, level === 'near');
    if (level === 'mid') continue;
    addHorns(half, shape);
    addSpines(half, shape);
  }
}

export const SAWAGANI_SHAPE: CrabShape = {
  shield: {
    half: curve([[0, 0.135], [0.05, 0.154], [0.13, 0.176], [0.26, 0.195], [0.38, 0.2], [0.5, 0.197], [0.65, 0.183], [0.8, 0.158], [0.92, 0.129], [1, 0.106]]),
    front: curve([[0, 0.152], [0.22, 0.158], [0.5, 0.158], [0.68, 0.152], [1, 0.14]]),
    back: curve([[0, -0.158], [0.7, -0.155], [1, -0.146]]),
    crown: curve([[0, 0.052], [0.05, 0.066], [0.15, 0.081], [0.35, 0.09], [0.55, 0.086], [0.75, 0.068], [0.9, 0.04], [1, 0.016]]),
    rim: curve([[0, 0.042], [0.1, 0.038], [0.3, 0.03], [0.5, 0.02], [0.7, 0.008], [0.85, 0], [1, -0.004]]),
    flat: 2.6, orbit: [0.6, 0.98, 0.03], brow: 0.006, spines: [],
  },
  apron: {
    male: curve([[0, 0.074], [0.2, 0.08], [0.42, 0.07], [0.6, 0.05], [0.8, 0.03], [0.92, 0.019], [0.98, 0.009], [1, 0.001]]),
    female: curve([[0, 0.066], [0.2, 0.068], [0.4, 0.074], [0.52, 0.086], [0.64, 0.095], [0.76, 0.092], [0.86, 0.072], [0.94, 0.044], [0.98, 0.022], [1, 0.001]]),
    tip: 0.02,
  },
  door: { wide: 0.052, gap: () => 0.0012 },
  eye: { at: point(0.1, 0.038, 0.144), root: point(0.07, 0.03, 0.126), radius: 0.0145 },
  horn: 0.022,
  arm: {
    points: [point(0.098, -0.063, 0.092), point(0.208, -0.024, 0.16), point(0.226, -0.034, 0.215), point(0.0, -0.08, 0.272)],
    girth: 0.031,
    upper: curve([[0, 0.013], [0.05, 0.029], [0.2, 0.046], [0.38, 0.051], [0.46, 0.043], [0.52, 0.002], [0.58, -0.014], [0.75, -0.019], [0.92, -0.017], [1, -0.014]]),
    lower: curve([[0, -0.015], [0.05, -0.031], [0.18, -0.046], [0.34, -0.05], [0.52, -0.045], [0.75, -0.036], [0.92, -0.025], [1, -0.0165]]),
    thick: curve([[0, 0.012], [0.05, 0.022], [0.2, 0.031], [0.36, 0.0295], [0.5, 0.0225], [0.7, 0.013], [0.92, 0.0065], [1, 0.0015]]),
    root: 0.46,
    finger: curve([[0.43, 0.026], [0.56, 0.04], [0.7, 0.037], [0.85, 0.019], [0.985, -0.008]]),
    fat: curve([[0.43, 0.015], [0.5, 0.0175], [0.7, 0.0135], [0.88, 0.008], [0.97, 0.0035], [0.985, 0.001]]),
  },
  legs: [[[0.114, -0.054, 0.05], 0.6, 0.95], [[0.12, -0.054, 0.006], 0.17, 1], [[0.12, -0.054, -0.038], -0.24, 0.985], [[0.112, -0.05, -0.078], -0.74, 0.86]],
  stance: [[0, 0], [0.176, 0.046], [0.246, 0.028], [0.335, -0.046], [0.3857, GROUND]],
  leg: {
    wide: curve([[0, 0.0153], [0.2, 0.023], [0.6, 0.023], [0.9, 0.0195], [1, 0.0147], [1.1, 0.0165], [1.7, 0.0183], [1.98, 0.0147], [2.08, 0.0159], [2.5, 0.0171], [2.95, 0.0124], [3.05, 0.0097], [3.4, 0.0078], [3.8, 0.0041], [4, 0.0007]]),
    thick: curve([[0, 0.0124], [0.2, 0.0171], [0.6, 0.0171], [0.9, 0.0153], [1, 0.0124], [1.1, 0.0136], [1.7, 0.0142], [1.98, 0.0116], [2.08, 0.0124], [2.5, 0.0124], [2.95, 0.0097], [3.05, 0.0078], [3.4, 0.0061], [3.8, 0.0035], [4, 0.0007]]),
  },
  fringe: 0, tuft: 0,
};
