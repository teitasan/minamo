import { CatmullRomCurve3, Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, joints, Mirror } from '../shell/form';
import type { Level } from '../shoal';

/** 小さなエビの形。寸法（Measure）を渡して作り、ヌマエビとスジエビで使い回す。長さは額角の先から尾の扇の先までが 1 */

const { clamp, lerp, smoothstep } = MathUtils;
/** 丸い先を滑らかにするため、先ほど細かく刻む */
const crowd = (v: number) => 1 - (1 - v) ** 1.8;

/** 部位の番号。aRig の x に入れる */
export const LIMB = { trunk: 0, tail: 1, leg: 2, arm: 3, feeler: 4, paddle: 5, fan: 6, eye: 7, palp: 8, beak: 9, scale: 10, flesh: 11, stalk: 12, brush: 13, eggs: 14 } as const;

type Spot = readonly [x: number, y: number, s: number];
/** 節のある足。根元から先までの折れ目 */
type Limb = readonly Spot[];

export interface Measure {
  /** 芯の線の高さと、そこから甲の上と下、横の縁まで。どれも額角の先からの距離 s で決まる */
  readonly middle: Curve;
  readonly above: Curve;
  readonly below: Curve;
  readonly aside: Curve;
  /** 頭胸甲の後ろの縁、6つの腹節、尾の扇の継ぎ目 */
  readonly seams: readonly number[];
  /** 頭胸甲の前の縁。背からの角度ごとの s */
  readonly brow: Curve;
  /** 前の縁に生える棘。背からの角度、前へ伸びる長さ */
  readonly spines: readonly (readonly [turn: number, long: number])[];
  /** 額角。歯は、先の位置で並べる */
  readonly beak: { readonly upper: Curve; readonly lower: Curve; readonly end: number; readonly wide: number; readonly tooth: number; readonly teeth: readonly number[]; readonly under: readonly number[] };
  readonly eye: { readonly at: Spot; readonly root: Spot; readonly radius: number };
  /** 小さい触角の柄の先と、そこから出る鞭。長い触角の根元と鞭 */
  readonly horn: { readonly tip: Spot; readonly lashes: readonly Limb[] };
  readonly feeler: Limb;
  /** 触角の付け根に被さる板。根元と先 */
  readonly scale: readonly [Spot, Spot];
  /** 口元で動く小さなはさみ脚。先に、はさみの幅と、刷毛のような毛の長さ */
  readonly palps: readonly { readonly path: Limb; readonly wide: number; readonly claw: number; readonly brush: number }[];
  /** 長いはさみ脚。ない種は省く */
  readonly arm?: Limb;
  /** 歩く脚の付け根の s、真横から前への角度、伸ばす長さ */
  readonly legs: readonly (readonly [s: number, heading: number, reach: number])[];
  readonly fan: { readonly tail: number; readonly blade: number; readonly turns: readonly [number, number] };
  /** 腹に抱える卵の始まりと終わり。抱えない種は省く */
  readonly eggs?: readonly [from: number, to: number];
}

export interface Shrimp {
  build(mold: Mold, level: Level): void;
  /** 腹の折れ曲がる点。頭の側から7つ */
  readonly pivots: readonly Vector3[];
  readonly eye: Vector3;
  /** 口元の脚の、ひじと手首 */
  readonly elbows: readonly Vector3[];
  readonly wrists: readonly Vector3[];
  /** 口元の脚のうち、はさみをもつものの数。残りは顎脚 */
  readonly claws: number;
  /** 長いはさみ脚の折れ目 */
  readonly arm: readonly Vector3[];
}

/** 甲の縁が届く、背からの角度 */
const WRAP = 2.35;
/** 色は、どの部位も skin.ts で決める */
const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();
const plain = { base: ORIGIN, tint: () => BLANK };
const spot = ([x, y, s]: Spot) => new Vector3(x, y, 0.5 - s);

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
  /** 額角の歯を、いくつおきに残すか */
  readonly skip: number;
  readonly eggs: readonly [around: number, steps: number];
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { around: 20, carapace: 14, node: 5, limb: [4, 13], arm: [6, 20], thread: [3, 20], eye: [12, 8], blade: [6, 8], skip: 1, eggs: [10, 12], thick: 1 },
  mid: { around: 10, carapace: 6, node: 2, limb: [3, 7], arm: [4, 10], thread: [3, 8], eye: [7, 4], blade: [2, 4], skip: 3, eggs: [6, 4], thick: 1.3 },
  far: { around: 6, carapace: 2, node: 1, limb: [3, 3], arm: [3, 4], thread: [2, 4], eye: [4, 3], blade: [1, 2], skip: 99, eggs: [4, 2], thick: 1.9 },
};

export function createShrimp(measure: Measure): Shrimp {
  const { middle, above, below, aside, seams, brow, beak } = measure;
  const along = (s: number, y: number, x = 0) => new Vector3(x, y, 0.5 - s);
  const core = (s: number) => along(s, middle(s));
  /** 芯の線に垂直で、背の側を向く */
  const upAt = (s: number) => {
    const ahead = core(s - 0.01).sub(core(s + 0.01)).normalize();
    return new Vector3(0, ahead.z, -ahead.y);
  };
  /** s が何番目の節か。継ぎ目では .5 になる */
  const nodeAt = (s: number) => {
    let i = 0;
    while (i < seams.length && s > seams[i]!) i++;
    const [from, to] = [seams[i - 1] ?? seams[0]! - 0.14, seams[i] ?? 1];
    return i - 0.5 + clamp((s - from) / (to - from), 0, 1);
  };
  /** 甲の表面。turn は背からの角度、grow は外へのふくらみ、hang は下の縁の垂れ */
  const shellAt = (s: number, turn: number, grow: number, hang = 1) => {
    const rise = Math.cos(turn);
    const tall = rise > 0 ? rise * (above(s) + grow) : ((rise / -Math.cos(WRAP)) * (below(s) + grow)) * hang;
    return core(s).addScaledVector(upAt(s), tall).setX(Math.sin(turn) * (aside(s) + grow));
  };

  /** 頭胸甲。前の縁は、目のくぼみと、その下の角ばった張り出しを通る */
  function addCarapace(mold: Mold, { around, carapace }: Detail): void {
    const rear = seams[0]!;
    addPatch(mold, {
      at: (u, v) => {
        const turn = lerp(-WRAP, WRAP, u);
        const back = rear + 0.012 - 0.014 * smoothstep(Math.abs(turn), 1.7, WRAP);
        // 下の縁は、前と後ろの角が丸い
        return shellAt(lerp(brow(Math.abs(turn)), back, v), turn, 0.003 * v, 1 - 0.14 * smoothstep(v, 0.8, 1));
      },
      columns: around, rows: carapace, inside: (_, v) => core(lerp(0.2, rear, v)),
      rig: () => [LIMB.trunk, 0, 0, 0], ...plain,
    });
  }

  /** 腹節。前の節の下へ潜り込み、2番目の側板だけは、エビの仲間らしく前後の節の上に被さる */
  function addNodes(mold: Mold, { around, node }: Detail): void {
    for (let k = 1; k <= 6; k++) {
      const [from, to] = [seams[k - 1]! - 0.012, seams[k]! + (k === 6 ? 0.004 : 0.007)];
      const saddle = k === 2 ? 1 : 0;
      addPatch(mold, {
        at: (u, v) => {
          const turn = lerp(-WRAP, WRAP, u);
          const low = smoothstep(Math.abs(turn), 1.25, 2.1);
          const s = lerp(from, to, v) + saddle * low * lerp(-0.018, 0.01, v);
          const grow = lerp(-0.004, 0.0025, v) + 0.0035 * Math.sin(Math.PI * v) + saddle * low * 0.005 * (1 - v) - (k === 6 ? 0.011 * smoothstep(v, 0.55, 1) : 0);
          // 側板の下の縁は、節ごとに丸く垂れる
          return shellAt(s, turn, grow, 1.04 - 0.34 * Math.abs(2 * v - 1) ** 2.4 * low);
        },
        columns: around, rows: node, inside: () => core((from + to) / 2),
        rig: (_, v) => [LIMB.tail, k, v, 0], ...plain,
      });
    }
  }

  /** 甲の内側の身。頭の前と、腹の下に見える */
  function addFlesh(mold: Mold, { around, carapace, node }: Detail): void {
    const [from, to] = [0.1, seams[6]! + 0.026];
    const s = (v: number) => lerp(from, to, v);
    addTube(mold, {
      path: (v) => core(s(v)).addScaledVector(upAt(s(v)), (above(s(v)) - below(s(v))) * 0.46),
      radius: (v) => {
        const close = Math.sqrt(Math.min(1, v * 14, (1 - v) * 30));
        return [aside(s(v)) * 0.93 * close, (above(s(v)) + below(s(v))) * 0.46 * close];
      },
      around: Math.max(6, around / 2), steps: Math.round(carapace * 0.6 + node * 2),
      rig: (_, v) => [LIMB.flesh, nodeAt(s(v)), v, 0], ...plain,
    });
  }

  /** 額角。薄い刃で、歯は前を向く。歯の先のすぐ前で刃へ落ち、後ろへなだらかに下がる */
  function addBeak(mold: Mold, { skip, thick }: Detail): void {
    const { upper, lower, end, wide, tooth, teeth, under } = beak;
    const kept = (list: readonly number[]) => list.filter((_, i) => i % skip === 0 && skip < 9);
    const [tops, lows] = [kept(teeth), kept(under)];
    const stations = [0, ...[...tops, ...lows].flatMap((tip) => [tip - 0.0015, tip]), end].sort((a, b) => a - b);
    // 歯がない所も、刃の反りが出るように刻む
    if (stations.length < 4) stations.splice(1, 0, end * 0.3, end * 0.65);
    const rows = stations.length - 1;
    const place = (v: number) => {
      const i = Math.min(rows - 1, Math.floor(v * rows));
      return lerp(stations[i]!, stations[i + 1]!, v * rows - i);
    };
    /** 歯の盛り上がり。先が 1 */
    const bite = (s: number, tips: readonly number[]) => {
      const behind = tips.filter((tip) => tip <= s + 1e-9).at(-1);
      if (behind === undefined) return 0;
      const next = tips.find((tip) => tip > s + 1e-9) ?? behind + 0.02;
      return Math.max(0, 1 - (s - behind) / (Math.min(next - behind, 0.024) * 0.85));
    };
    addPatch(mold, {
      at: (u, v) => {
        const s = place(v);
        const turn = u * Math.PI * 2;
        const [top, low, rise] = [upper(s), lower(s), Math.sin(turn)];
        const lift = Math.max(0, rise) * tooth * bite(s, tops) - Math.max(0, -rise) * tooth * 0.8 * bite(s, lows);
        return along(s, (top + low) / 2 + (rise * (top - low)) / 2 + lift, Math.cos(turn) * wide * Math.sqrt(thick) * smoothstep(s, -0.03, 0.09));
      },
      columns: 4, rows, inside: (_, v) => along(place(v), (upper(place(v)) + lower(place(v))) / 2),
      rig: (_, v) => [LIMB.beak, 0, place(v), 0], ...plain,
    });
  }

  function addEye(mold: Mold, { eye: [around, steps], thick }: Detail): void {
    const [at, root, r] = [spot(measure.eye.at), spot(measure.eye.root), measure.eye.radius];
    addBall(mold, { centre: at, radii: [r * 0.96, r, r * 1.04], around, steps, rig: () => [LIMB.eye, 0, 0, 1], base: at, tint: () => BLANK });
    if (thick > 1.5) return;
    addTube(mold, {
      path: (v) => root.clone().lerp(at, v), radius: (v) => { const wide = r * lerp(0.5, 0.78, v); return [wide, wide]; },
      around: Math.max(4, around / 2), steps: 2, rig: (_, v) => [LIMB.stalk, 0, v, 1], ...plain,
    });
  }

  /** 前の縁の小さな棘。目の上や、触角の付け根にある */
  function addSpines(mold: Mold): void {
    for (const [turn, long] of measure.spines) {
      const s = brow(turn);
      const root = shellAt(s + 0.006, turn, -0.0005);
      const tip = shellAt(s - long, turn, 0.001);
      addTube(mold, { path: (v) => root.clone().lerp(tip, v), radius: (v) => [0.0034 * (1 - v) + 0.0002, 0.0034 * (1 - v) + 0.0002], around: 4, steps: 1, rig: () => [LIMB.trunk, 0, 0, 0], ...plain });
    }
  }

  /** なめらかに反る、先の細い糸 */
  function addThread(mold: Mold, points: readonly Vector3[], kind: number, width: number, { thread: [around, steps], thick }: Detail, share = 1): void {
    const line = new CatmullRomCurve3([...points]);
    const [start, end] = [points[0]!, points.at(-1)!];
    const bend = points[1]!.clone().sub(start).cross(end.clone().sub(points[1]!)).normalize();
    addTube(mold, {
      path: (v) => line.getPoint(v), up: bend,
      radius: (v) => { const r = width * lerp(1, 0.3, v) * thick; return [r, r]; },
      around, steps: Math.max(2, Math.round(steps * share)),
      rig: (_, v) => [LIMB.feeler, kind, v, 1], base: start, tint: () => BLANK,
    });
  }

  function addFeelers(mold: Mold, level: Level, detail: Detail): void {
    const [long, tip] = [measure.feeler.map(spot), spot(measure.horn.tip)];
    addThread(mold, long, 0, 0.0033, detail);
    measure.horn.lashes.slice(0, level === 'far' ? 1 : level === 'mid' ? 2 : 3).forEach((lash, i) => addThread(mold, [tip, ...lash.map(spot)], 1 + i, 0.0034, detail, 0.6));
    if (level === 'far') return;
    const near = level === 'near';
    const stalk = (from: Vector3, to: Vector3, wide: number) => addTube(mold, {
      path: (v) => from.clone().lerp(to, v),
      // 3つの節が、少しずつ細くなる
      radius: (v) => { const r = wide * lerp(1, 0.62, v) * (1 + 0.12 * Math.cos(v * Math.PI * 6)) * (1 - 0.6 * smoothstep(v, 0.84, 1)); return [r, r]; },
      around: near ? 6 : 4, steps: near ? 7 : 2, rig: (_, v) => [LIMB.stalk, 0, v, 1], ...plain,
    });
    const eye = spot(measure.eye.at);
    stalk(new Vector3(0.012, eye.y - 0.028, eye.z - 0.012), tip, 0.0102);
    stalk(new Vector3(0.027, eye.y - 0.058, eye.z - 0.04), long[0]!, 0.0115);
    // 触角の付け根に被さる、透けたうちわ形の板。外の縁はまっすぐで、内の縁が丸い
    const [root, end] = measure.scale.map(spot) as [Vector3, Vector3];
    addPatch(mold, {
      at: (u, part) => {
        const v = crowd(part);
        const across = 2 * u - 1;
        const wide = 0.02 * Math.sqrt(clamp(v * 7, 0, 1)) * Math.sqrt(1 - clamp((v - 0.7) / 0.3, 0, 1) ** 2);
        return root.clone().lerp(end, v).add(new Vector3(across * wide * (across < 0 ? 1.15 : 0.85), -0.006 * across * across, 0));
      },
      columns: near ? 4 : 2, rows: near ? 8 : 3, rig: (u, v) => [LIMB.scale, u, crowd(v), 1], ...plain,
    });
  }

  /** 体の半分ほどの、細いはさみ脚。手は細長く、内側の指だけが動く */
  function addArm(mold: Mold, limb: Limb, { arm: [around, steps], thick }: Detail): void {
    const points = limb.map(spot);
    // 腕は細く、手だけがわずかに太い
    const width = curve([[0, 0.002], [0.1, 0.0084], [0.5, 0.0078], [0.92, 0.0082], [1, 0.0096], [1.08, 0.0074], [1.5, 0.0072], [1.94, 0.0094], [2, 0.0088], [2.06, 0.0078], [2.5, 0.0116], [2.95, 0.0106], [3.05, 0.0062], [3.5, 0.005], [3.9, 0.0032], [4, 0.0008]]);
    addTube(mold, {
      path: joints(points, 0.07), radius: (v) => { const r = width(v * 4) * thick; return [r, r * 0.92]; }, around, steps,
      rig: (_, v) => [LIMB.arm, v * 4, v, 1], base: points[0]!, tint: () => BLANK,
    });
    const [knuckle, tip] = [points[3]!, points[4]!];
    addTube(mold, {
      path: (v) => knuckle.clone().lerp(tip, lerp(-0.1, 0.99, v)).add(new Vector3(-0.0105, 0.002, -0.004).multiplyScalar(Math.sin(Math.PI * clamp(v * 0.86 + 0.14, 0, 1)))),
      radius: (v) => { const r = curve([[0, 0.0046], [0.2, 0.0056], [0.7, 0.0038], [1, 0.0006]])(v) * thick; return [r, r]; },
      around: Math.max(3, around - 2), steps: Math.max(2, Math.round(steps * 0.3)),
      rig: (_, v) => [LIMB.arm, 5, lerp(0.76, 1, v), 1], base: points[0]!, tint: () => BLANK,
    });
  }

  /** 口の下で小さく動く、はさみ脚。先の2本の指に、刷毛のような毛が生える種もある */
  function addPalps(mold: Mold, level: Level, { limb: [around, steps], thick }: Detail): void {
    measure.palps.forEach(({ path, wide, claw, brush }, order) => {
      const points = path.map(spot);
      const [wrist, tip] = [points.at(-2)!, points.at(-1)!];
      const last = (points.length - 2) / (points.length - 1);
      const shared = { base: points[0]!, tint: () => BLANK };
      addTube(mold, {
        path: joints(points, 0.14),
        radius: (v) => {
          const hand = clamp((v - last) / (1 - last), 0, 1);
          const r = (wide * lerp(1.15, 0.8, v) * Math.sqrt(Math.min(1, 0.05 + v * 12)) + (claw - wide * 0.8) * Math.sin(Math.PI * hand ** 0.75)) * (1 - 0.8 * smoothstep(hand, 0.85, 1)) * thick;
          return [r, r];
        },
        around, steps: Math.max(3, Math.round(steps * 0.8)), rig: (_, v) => [LIMB.palp, order, v, 1], ...shared,
      });
      if (level !== 'near' || !claw) return;
      const ahead = tip.clone().sub(wrist);
      const long = ahead.length();
      ahead.normalize();
      const out = new Vector3(1, 0, 0).addScaledVector(ahead, -ahead.x).normalize();
      // 動く指
      addTube(mold, {
        path: (v) => wrist.clone().addScaledVector(ahead, long * lerp(0.42, 1.02, v)).addScaledVector(out, -claw * 1.15 * Math.sin(Math.PI * lerp(0.2, 0.95, v))),
        radius: (v) => [claw * 0.46 * (1 - 0.75 * v), claw * 0.46 * (1 - 0.75 * v)], around: 4, steps: 2, rig: (_, v) => [LIMB.palp, order, lerp(last, 1, v), 1], ...shared,
      });
      if (!brush) return;
      // 指の先の毛の束。根元は透けにくく、先ほどまばらになる
      const side = new Vector3().crossVectors(ahead, out);
      for (const [across, lean] of [[out, 0], [side, 0.35], [out.clone().add(side).normalize(), -0.35]] as const) {
        addPatch(mold, {
          at: (u, v) => tip.clone().addScaledVector(ahead, brush * (v * Math.cos((2 * u - 1) * 0.75) - 0.3)).addScaledVector(across, (2 * u - 1) * brush * lerp(0.14, 0.5, v)).addScaledVector(side, lean * brush * v * 0.5),
          columns: 3, rows: 2, rig: (_, v) => [LIMB.brush, order, v, 1], ...shared,
        });
      }
    });
  }

  /** 口。左右の大あごと、その下に重なる平たい口の脚。頭の前の下をふさぐ */
  function addJaws(mold: Mold): void {
    const jaw = (x: number, s: number, down: number, radii: readonly [number, number, number]) => addBall(mold, {
      centre: along(s, middle(s) - below(s) * down, x), radii, around: 8, steps: 6, rig: () => [LIMB.stalk, 1, 0.16, 1], ...plain,
    });
    jaw(0.0135, 0.186, 0.45, [0.0165, 0.021, 0.017]);
    jaw(0.011, 0.214, 0.78, [0.013, 0.015, 0.028]);
  }

  /** 脚の付け根の節。胸の下に並び、内側ほど狭まって、板状の胸につながる */
  function addHips(mold: Mold): void {
    const first = measure.legs[0]![0];
    const places = [first - 0.068, first - 0.034, ...measure.legs.map(([s]) => s)];
    for (const s of places) {
      const from = along(s, middle(s) - below(s) * 0.82, 0.012);
      const to = along(s, middle(s) - below(s) * 0.62, 0.037);
      addTube(mold, {
        path: (v) => from.clone().lerp(to, v), up: new Vector3(0, 0, 1),
        radius: (v) => { const r = 0.0125 * (0.72 + 0.3 * v) * Math.sqrt(1 - Math.abs(2 * v - 1) ** 5); return [r, r * 1.02]; },
        around: 8, steps: 4, rig: () => [LIMB.stalk, 1, 0.16, 1], ...plain,
      });
    }
  }

  /** 細い脚。腿節の先の膝が上がり、先は水底に着く。heading は真横から前への角度 */
  function addLeg(mold: Mold, [s, heading, reach]: readonly [number, number, number], order: number, { limb: [around, steps], thick }: Detail): void {
    const hip = along(s, middle(s) - below(s) * 0.62, 0.036);
    const at = (part: number, y: number) => new Vector3(Math.cos(heading) * reach * part, y, Math.sin(heading) * reach * part).add(new Vector3(hip.x, 0, hip.z));
    addTube(mold, {
      path: joints([hip, at(0.46, hip.y + 0.034), at(0.7, hip.y * 0.6 - 0.012), at(0.94, -0.095), at(1, -0.1186)], 0.16),
      up: new Vector3(-Math.sin(heading), 0, Math.cos(heading)),
      radius: (v) => { const r = curve([[0, 0.0066], [0.035, 0.0096], [0.12, 0.0086], [0.2, 0.0068], [0.5, 0.0052], [0.8, 0.0038], [1, 0.0013]])(v) * thick; return [r, r]; },
      around, steps, rig: (_, v) => [LIMB.leg, order, v, 1], base: hip, tint: () => BLANK,
    });
  }

  /** 腹の下の、泳ぐための脚。左右5対で、太い柄の先が2枚の葉に分かれる */
  function addPaddles(mold: Mold, level: Level): void {
    for (let k = 1; k <= 5; k++) {
      const s = lerp(seams[k - 1]!, seams[k]!, 0.5);
      const base = core(s).addScaledVector(upAt(s), -below(s) * 0.66).setX(aside(s) * 0.55);
      const long = lerp(0.082, 0.058, (k - 1) / 4);
      for (const blade of level === 'near' ? [0, 1] : [0]) {
        addPatch(mold, {
          at: (u, part) => {
            const v = crowd(part);
            // 柄は細く、葉は真ん中が広い
            const wide = (blade ? 0.0125 : 0.019) * lerp(0.42, 1, smoothstep(v, 0.2, 0.55)) * Math.sqrt(1 - clamp((v - 0.55) / 0.45, 0, 1) ** 2) * (2 * u - 1);
            const lean = 0.25 + blade * 0.3 + v * 0.5;
            return new Vector3(wide * 0.62 + (0.01 - blade * 0.018) * v, -Math.cos(lean) * long * v + Math.sin(lean) * wide * 0.78, -Math.sin(lean) * long * v - Math.cos(lean) * wide * 0.78).add(base);
          },
          columns: level === 'near' ? 2 : 1, rows: level === 'near' ? 5 : 2, rig: (_, v) => [LIMB.paddle, k, crowd(v), 1], base, tint: () => BLANK,
        });
      }
    }
  }

  /** 尾の扇。真ん中の尖った板と、左右2枚ずつの丸い板 */
  function addFan(mold: Mold, { blade: [columns, rows] }: Detail): void {
    const mirror = new Mirror(mold);
    const root = seams[6]! - 0.012;
    const back = core(root + 0.02).sub(core(root - 0.02)).normalize();
    const up = upAt(root);
    const { tail, blade, turns } = measure.fan;
    /** turn は外への開き、roof は外の縁が下がる傾き */
    const leaf = (into: Mold, turn: number, roof: number, long: number, wide: number, drop: number, kind: number) => {
      const ahead = back.clone().applyAxisAngle(up, turn);
      const across = new Vector3().crossVectors(up, ahead).applyAxisAngle(ahead, roof);
      const base = core(root).addScaledVector(up, -drop).add(new Vector3(kind * 0.0065, 0, 0));
      addPatch(into, {
        at: (u, part) => {
          const [off, v] = [2 * u - 1, crowd(part)];
          const half = kind === 0
            ? lerp(wide, wide * 0.28, v ** 0.8) * Math.sqrt(1 - clamp((v - 0.94) / 0.06, 0, 1) ** 2 * 0.9)
            : wide * smoothstep(v, -0.25, 0.55) * Math.sqrt(1 - clamp((v - 0.62) / 0.38, 0, 1) ** 2);
          return base.clone().addScaledVector(ahead, long * v).addScaledVector(across, off * half)
            .addScaledVector(up, (kind === 0 ? 0.009 * (1 - v) : 0.003) * (1 - off * off) + (kind === 0 ? -0.006 * v : 0.02 * v * v));
        },
        columns, rows, rig: (u, v) => [LIMB.fan, u, crowd(v), kind], base, tint: () => BLANK,
      });
    };
    leaf(mold, 0, 0, tail, 0.0195, -0.013, 0);
    for (const half of [mold, mirror]) {
      leaf(half, turns[0], 0.36, blade * 0.98, 0.0235, 0, 1);
      leaf(half, turns[1], 0.55, blade, 0.027, 0.005, 2);
    }
  }

  /** 腹の下に抱える卵のかたまり。抱えていない個体では、体の芯へ縮める */
  function addEggs(mold: Mold, [from, to]: readonly [number, number], { eggs: [around, steps] }: Detail): void {
    const s = (v: number) => lerp(from, to, v);
    addTube(mold, {
      path: (v) => core(s(v)).addScaledVector(upAt(s(v)), -below(s(v)) * 0.68),
      radius: (v) => {
        const round = Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 0.92) ** 2.6 / 1.24));
        return [aside(s(v)) * 0.88 * round, below(s(v)) * 0.62 * round, 0.054 * round];
      },
      around, steps, rig: (_, v) => [LIMB.eggs, nodeAt(s(v)), v, 0], base: core((from + to) / 2), tint: () => BLANK,
    });
  }

  return {
    build(mold, level) {
      const detail = DETAILS[level];
      addFlesh(mold, detail);
      if (measure.eggs) addEggs(mold, measure.eggs, detail);
      addCarapace(mold, detail);
      addNodes(mold, detail);
      addBeak(mold, detail);
      addFan(mold, detail);
      for (const half of [mold, new Mirror(mold)]) {
        addEye(half, detail);
        addFeelers(half, level, detail);
        if (measure.arm) addArm(half, measure.arm, detail);
        if (level !== 'far') {
          addPalps(half, level, detail);
          addPaddles(half, level);
        }
        if (level === 'near') {
          addJaws(half);
          addHips(half);
          addSpines(half);
        }
        measure.legs.forEach((leg, order) => addLeg(half, leg, order, detail));
      }
    },
    pivots: seams.map(core),
    eye: spot(measure.eye.at),
    elbows: measure.palps.map(({ path }) => spot(path[1]!)),
    wrists: measure.palps.map(({ path }) => spot(path[2]!)),
    claws: measure.palps.filter(({ claw }) => claw > 0).length,
    arm: (measure.arm ?? []).map(spot),
  };
}

/** ヌマエビ。頭胸甲は体長の4割弱で短く、背は3番目の腹節で丸く盛り上がる */
export const NUMA = createShrimp({
  middle: curve([[0.1, 0.118], [0.155, 0.1], [0.2, 0.078], [0.25, 0.055], [0.304, 0.037], [0.378, 0.025], [0.45, 0.024], [0.537, 0.019], [0.603, 0.008], [0.668, -0.012], [0.743, -0.036], [0.84, -0.064], [1, -0.107]]),
  above: curve([[0.1, 0.012], [0.13, 0.028], [0.155, 0.04], [0.2, 0.054], [0.25, 0.068], [0.304, 0.077], [0.36, 0.076], [0.4, 0.074], [0.45, 0.078], [0.537, 0.085], [0.603, 0.075], [0.678, 0.054], [0.743, 0.039], [0.84, 0.025], [1, 0.01]]),
  below: curve([[0.1, 0.012], [0.13, 0.028], [0.155, 0.045], [0.2, 0.06], [0.25, 0.074], [0.304, 0.081], [0.378, 0.078], [0.45, 0.074], [0.537, 0.071], [0.603, 0.065], [0.678, 0.051], [0.743, 0.037], [0.84, 0.024], [1, 0.01]]),
  aside: curve([[0.1, 0.014], [0.14, 0.034], [0.2, 0.05], [0.3, 0.059], [0.38, 0.058], [0.5, 0.055], [0.6, 0.047], [0.68, 0.038], [0.75, 0.031], [0.84, 0.023], [1, 0.01]]),
  seams: [0.378, 0.43, 0.514, 0.6, 0.665, 0.728, 0.836],
  brow: curve([[0, 0.168], [0.55, 0.162], [0.95, 0.17], [1.35, 0.146], [1.75, 0.152], [WRAP, 0.188]]),
  spines: [[0.62, 0.02], [1.32, 0.016]],
  beak: {
    upper: curve([[0, 0.151], [0.04, 0.1505], [0.08, 0.149], [0.12, 0.1465], [0.155, 0.1425], [0.2, 0.1325], [0.25, 0.119]]),
    lower: curve([[0, 0.1495], [0.04, 0.1405], [0.08, 0.1365], [0.12, 0.134], [0.155, 0.129], [0.25, 0.104]]),
    end: 0.25, wide: 0.005, tooth: 0.0036,
    teeth: Array.from({ length: 19 }, (_, i) => 0.012 + i * 0.0118), under: [0.03, 0.052],
  },
  eye: { at: [0.062, 0.121, 0.146], root: [0.02, 0.107, 0.168], radius: 0.0182 },
  horn: { tip: [0.013, 0.148, 0.036], lashes: [
    [[0.028, 0.196, 0.004], [0.046, 0.25, -0.002], [0.066, 0.29, 0.016]],
    [[0.036, 0.163, -0.045], [0.08, 0.162, -0.112], [0.135, 0.142, -0.152]],
  ] },
  feeler: [[0.034, 0.104, 0.094], [0.085, 0.146, 0.0], [0.19, 0.196, -0.05], [0.33, 0.222, 0.03], [0.43, 0.205, 0.22], [0.47, 0.165, 0.44]],
  scale: [[0.034, 0.1, 0.135], [0.036, 0.146, 0.004]],
  palps: [
    { path: [[0.028, -0.014, 0.262], [0.062, -0.012, 0.175], [0.054, -0.062, 0.128], [0.036, -0.099, 0.104]], wide: 0.0056, claw: 0.0082, brush: 0.021 },
    { path: [[0.032, -0.026, 0.292], [0.092, 0.002, 0.17], [0.08, -0.05, 0.078], [0.058, -0.1, 0.05]], wide: 0.0052, claw: 0.0076, brush: 0.021 },
    { path: [[0.013, -0.002, 0.225], [0.022, 0.004, 0.155], [0.018, 0.026, 0.105], [0.012, 0.012, 0.06]], wide: 0.006, claw: 0, brush: 0 },
  ],
  legs: [[0.312, 0.62, 0.17], [0.336, -0.02, 0.165], [0.36, -0.72, 0.175]],
  fan: { tail: 0.142, blade: 0.168, turns: [0.17, 0.36] },
  eggs: [0.395, 0.7],
});
