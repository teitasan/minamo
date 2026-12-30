import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ビワコオオナマズの形。原記載の測定値と図に合わせ、背はほぼ水平で、しゃくれた下あごから腹びれまで、下側だけがくさびのように下がる */

const { lerp } = MathUtils;
const END = 0.915;

/** 下あごの先が、上あごより大きく前へ出る。鼻先の段は、その上に上あごがかぶさる所。頭は長く、上が平たい */
const top = curve([
  [0, 0.004], [0.003, 0.0079], [0.008, 0.0079], [0.013, 0.0087], [0.0185, 0.0094], [0.0215, 0.0178], [0.028, 0.0236], [0.038, 0.0285], [0.055, 0.0335], [0.08, 0.0385],
  [0.12, 0.0458], [0.17, 0.0535], [0.22, 0.06], [0.3, 0.0665], [0.4, 0.068], [0.5, 0.066], [0.6, 0.0615], [0.7, 0.0545], [0.8, 0.0435], [0.86, 0.0345], [END, 0.0245],
], true);
const bottom = curve([
  [0, 0.0005], [0.003, -0.0055], [0.008, -0.0115], [0.016, -0.0175], [0.03, -0.0245], [0.055, -0.0325], [0.085, -0.0405], [0.12, -0.049], [0.16, -0.0585],
  [0.21, -0.07], [0.27, -0.0815], [0.34, -0.0905], [0.39, -0.0925], [0.44, -0.0885], [0.52, -0.077], [0.6, -0.0655], [0.7, -0.052], [0.8, -0.0385], [0.86, -0.03], [END, -0.0205],
], true);
/** 口先は、上から見ると角ばって幅が広い。えらから後ろは、ナマズより細身 */
const width = curve([
  [0, 0], [0.003, 0.0215], [0.007, 0.0315], [0.013, 0.0405], [0.022, 0.0485], [0.04, 0.0575], [0.07, 0.065], [0.11, 0.0705], [0.16, 0.073], [0.22, 0.072],
  [0.29, 0.0685], [0.36, 0.0625], [0.42, 0.0555], [0.48, 0.048], [0.56, 0.0395], [0.65, 0.0305], [0.75, 0.021], [0.82, 0.0138], [0.87, 0.0082], [0.895, 0.005], [END, 0.002],
], true);
const widest = curve([[0, 0.0025], [0.008, 0], [0.0165, 0.0005], [0.03, 0.0015], [0.06, 0], [0.12, -0.004], [0.2, -0.012], [0.32, -0.016], [0.45, -0.008], [0.6, 0], [END, 0.002]], true);
/** 側線は、えらの上から体の真ん中へゆるく下がり、尾までまっすぐ続く */
const lateral = curve([[0, 0.014], [0.12, 0.025], [0.2, 0.03], [0.3, 0.022], [0.44, 0.008], [0.6, 0.003], [END, 0.002]]);

const DORSAL = new Color(0x3a3b46);
const ANAL = new Color(0x55525f);
const PECTORAL = new Color(0x41424e);
const PELVIC = new Color(0x6e6a76);
const WHISKER = new Color(0x4d4d58);
const CHIN = new Color(0xe3d3cd);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x3c3d4a;
const TAIL = new Color(TAIL_ROOT);

/** 口ひげ。ひれの部品で細い管を作るので、腹びれの仲間として小さく揺れ、色だけを塗り分ける。上あごの1対と、下あごのごく短い1対 */
export const BARBEL = 4.2;
export const CHIN_BARBEL = 4.4;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** ひれの線を先に刻んでおき、間はまっすぐつなぐ。条が多く、頂点ごとに体の表面から求め直すと、準備に時間がかかる */
function traced(line: (u: number) => Vector3, steps: number): (u: number) => Vector3 {
  const points = Array.from({ length: steps + 1 }, (_, i) => line(i / steps));
  return (u) => {
    const i = Math.min(steps - 1, Math.floor(u * steps));
    return points[i]!.clone().lerp(points[i + 1]!, u * steps - i);
  };
}

export const DORSAL_BASE = [0.3, 0.32] as const;
export const ANAL_BASE = [0.432, 0.908] as const;
/** 尻びれの条は77〜82本。面を増やさないよう、3本に1本だけを張り、間の条は描いて足す */
export const ANAL_RAYS = { made: 27, drawn: 3 } as const;
/** 尾びれの上の葉と下の葉の先、真ん中の切れ込みの奥 */
export const FORK = { upper: 1, lower: 0.968, notch: 0.942 } as const;

function medianFins(): FinPlan[] {
  /** 背びれは、条が5本だけの小さな旗。先へ広がる */
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  const dorsalTip = curve([[0, 0.119], [0.25, 0.1275], [0.5, 0.1265], [0.8, 0.116], [1, 0.1]]);
  const dorsalLean = curve([[0, 0.327], [0.25, 0.341], [0.5, 0.351], [0.8, 0.358], [1, 0.355]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  const analTall = curve([[0, 0.01], [0.03, 0.024], [0.09, 0.036], [0.2, 0.0415], [0.45, 0.0415], [0.7, 0.0375], [0.88, 0.032], [1, 0.0235]]);
  const analLean = curve([[0, 0.014], [0.09, 0.028], [0.45, 0.034], [0.85, 0.037], [1, 0.03]]);
  /** 尾びれは二股で、上の葉が下の葉より明らかに長い */
  const upperReach = curve([[0, FORK.notch], [0.18, 0.95], [0.42, 0.972], [0.66, 0.993], [0.83, FORK.upper], [0.94, 0.991], [1, 0.968]]);
  const lowerReach = curve([[0, FORK.notch], [0.18, 0.946], [0.42, 0.957], [0.66, 0.966], [0.82, FORK.lower], [0.94, 0.957], [1, 0.938]]);
  const upperSpan = curve([[0, 0], [0.18, 0.011], [0.42, 0.029], [0.66, 0.047], [0.83, 0.0575], [0.94, 0.0605], [1, 0.0575]]);
  const lowerSpan = curve([[0, 0], [0.18, 0.0105], [0.42, 0.0265], [0.66, 0.0405], [0.82, 0.0475], [0.94, 0.0485], [1, 0.0455]]);
  return [
    {
      kind: FIN.soft, rays: 5, spines: 0, notch: 0, sweep: 0.004, thickness: 0.003, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: ANAL_RAYS.made, spines: 0, notch: 0, sweep: 0.003, thickness: 0.004, tint: ANAL, side: 0,
      base: traced((u) => along(analAt(u), bottom(analAt(u)) + 0.005), 78),
      tip: traced((u) => along(analAt(u) + analLean(u), bottom(analAt(u)) - analTall(u)), 78),
    },
    {
      kind: FIN.tail, rays: 15, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: TAIL, side: 0,
      base: (u) => along(0.884 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0275, -0.0235, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return p > 0 ? along(upperReach(p), 0.002 + upperSpan(p)) : along(lowerReach(-p), 0.002 - lowerSpan(-p));
      },
    },
  ];
}

interface Whisker {
  readonly kind: number;
  readonly tint: Color;
  /** 付け根。鼻先からの位置、高さ、皮の下へ沈める深さ */
  readonly root: readonly [s: number, y: number, sink: number];
  readonly to: readonly [x: number, y: number, z: number];
  readonly long: number;
  /** 途中が前へふくらむ量 */
  readonly bow: number;
  readonly thick: readonly [root: number, tip: number];
}
/**
 * 口ひげは2対。上あごの1対は、胸びれの手前までしか届かない。下あごの1対は、ごく短く弱い。
 * 共通の部品では、ひれは下あごと一緒に動かせない。口を開いても離れにくいよう、下のひげは写真より後ろの、あごの関節の近くに置く
 */
const WHISKERS: readonly Whisker[] = [
  { kind: BARBEL, tint: WHISKER, root: [0.047, 0.007, 0.003], to: [0.62, -0.3, -0.62], long: 0.158, bow: 0.024, thick: [0.0031, 0.0009] },
  { kind: CHIN_BARBEL, tint: CHIN, root: [0.114, bottom(0.114) + 0.003, 0.001], to: [0.28, -0.86, -0.32], long: 0.025, bow: 0.003, thick: [0.0017, 0.0006] },
];

/** 先の細い管 */
function whisker(surface: Surface, side: number, { kind, tint, root: [s, y, sink], to, long, bow, thick }: Whisker): FinPlan {
  const root = surface.at(s, surface.angleAt(s, y));
  root.x -= sink;
  const out = new Vector3(...to).normalize();
  const aside = new Vector3(0, 0, 1).addScaledVector(out, -out.z).normalize();
  const over = new Vector3().crossVectors(out, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2;
    const at = root.clone().addScaledVector(out, reach).addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(over, Math.sin(turn) * radius);
    return at.setX(at.x * side);
  };
  return {
    kind, rays: 3, spines: 0, notch: 0, sweep: bow, thickness: 0.0002, tint, side,
    base: (u) => around(u, thick[0], 0), tip: (u) => around(u, thick[1], long),
  };
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは、前の縁に棘をもつ三角のひれ。横へ張り出し、先は背びれの下まで届く */
  const pectoral = fan(new Vector3(0.72 * side, -0.2, -0.67), new Vector3(0, -0.8, -0.6), [-0.36, 0.6],
    curve([[0, 0.094], [0.16, 0.101], [0.38, 0.092], [0.7, 0.07], [1, 0.045]]));
  const pelvic = fan(new Vector3(0.42 * side, -0.5, -0.76), new Vector3(-0.3 * side, 0.2, -1), [-0.35, 0.5],
    curve([[0, 0.044], [0.25, 0.0555], [0.6, 0.0535], [1, 0.035]]));
  const shoulder = traced((u) => onSkin(0.224 + 0.01 * u, lerp(-0.034, -0.052, u), 0.004), 8);
  const hip = traced((u) => onSkin(0.386 + 0.02 * u, bottom(0.396) + lerp(0.011, 0.006, u), 0.004), 8);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 1, notch: 0.05, sweep: 0.004, thickness: 0.0035, tint: PECTORAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 10, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0025, tint: PELVIC, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    ...WHISKERS.map((one) => whisker(surface, side, one)),
  ];
}

/** 口の線の高さ。先では、突き出た下あごの上へ下がる。肌の絵でも、同じ値から式を作る */
export const LIP = { start: 0.02, fall: 0.44, end: 0.077, dip: 0.0115, wide: 0.016 } as const;
const lineAt = (s: number) => LIP.start - LIP.fall * s - LIP.dip * Math.exp(-((s / LIP.wide) ** 2));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.84, 0.88],
  /** 目はごく小さく、平たい頭の横の縁にある */
  eye: { s: 0.079, y: 0.0195, radius: 0.0098 },
  gill: { s: 0.217, y: -0.014, above: 9, apex: 0.118, reach: 0.115, round: 0.016 },
  gillStep: 0.003,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP.end, line: lineAt },
  // 頭の幅いっぱいの大口。細かな歯が、やすりのように帯になって並ぶ
  jaw: {
    open: 0.76, joint: [0.118, -0.028], reach: [0.02, 0.003], under: 0.0205, veil: 0.34, lift: 0.24, throat: 0.018, flare: 0.028,
    flesh: 0xe0aaa0, rim: 0xeedfd2, deep: 0x6a3330, teeth: { count: 18, length: 0.0022 },
  },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
