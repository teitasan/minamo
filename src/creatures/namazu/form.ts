import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ナマズの形。写真から測った割合で、頭は幅が広くて平たく、腹びれから後ろは左右に平たい。尻びれが尾びれまで続く */

const { lerp } = MathUtils;
const END = 0.932;

/** 下あごが上あごより前へ出るので、口先の上に段が付く。背はほぼまっすぐ */
const top = curve([
  [0, -0.0078], [0.003, -0.0056], [0.0071, -0.0038], [0.009, -0.0024], [0.0122, 0.0058], [0.018, 0.0122], [0.032, 0.0206], [0.055, 0.0292], [0.08, 0.0378],
  [0.12, 0.0502], [0.17, 0.0608], [0.23, 0.0685], [0.3, 0.073], [0.4, 0.075], [0.5, 0.0735], [0.6, 0.0705], [0.7, 0.0645], [0.8, 0.055], [0.88, 0.0435], [END, 0.0325],
], true);
const bottom = curve([
  [0, -0.0125], [0.003, -0.0195], [0.0068, -0.0245], [0.014, -0.0305], [0.03, -0.0385], [0.055, -0.0465], [0.085, -0.0535], [0.12, -0.0615], [0.16, -0.0715],
  [0.21, -0.085], [0.27, -0.0955], [0.34, -0.099], [0.4, -0.096], [0.45, -0.0895], [0.52, -0.08], [0.6, -0.0705], [0.7, -0.0605], [0.8, -0.0495], [0.88, -0.0388], [END, -0.0305],
], true);
/** 口先は、上から見ると丸く幅が広い。腹びれから後ろは急に薄くなる */
const width = curve([
  [0, 0], [0.003, 0.021], [0.0068, 0.031], [0.013, 0.0405], [0.022, 0.048], [0.04, 0.0565], [0.07, 0.064], [0.11, 0.0695], [0.16, 0.073], [0.22, 0.0755],
  [0.29, 0.0745], [0.36, 0.0685], [0.42, 0.06], [0.48, 0.051], [0.56, 0.0415], [0.65, 0.032], [0.75, 0.0225], [0.83, 0.0145], [0.88, 0.009], [0.91, 0.005], [END, 0.002],
], true);
const widest = curve([[0, -0.0092], [0.0071, -0.0058], [0.0115, -0.0062], [0.02, -0.0085], [0.04, -0.009], [0.1, -0.012], [0.2, -0.018], [0.32, -0.018], [0.45, -0.008], [0.6, 0], [END, 0.001]], true);
/** 側線は、えらの上から体の真ん中へゆるく下がり、尾までまっすぐ続く */
const lateral = curve([[0, 0.012], [0.12, 0.024], [0.2, 0.031], [0.3, 0.022], [0.44, 0.007], [0.6, 0.003], [END, 0.001]]);

const DORSAL = new Color(0x3b372a);
const ANAL = new Color(0x4a443a);
const PECTORAL = new Color(0x4d4430);
const PELVIC = new Color(0x716850);
const WHISKER = new Color(0x5a5038);
const CHIN = new Color(0xcba994);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x474131;
const TAIL = new Color(TAIL_ROOT);

/** 口ひげ。ひれの部品で細い管を作るので、腹びれの仲間として小さく揺れ、色だけを塗り分ける。上あごの長いひげと、下あごの短いひげ */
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

export const DORSAL_BASE = [0.321, 0.341] as const;
export const ANAL_BASE = [0.442, 0.926] as const;
/** 尻びれの条は約76本。面を増やさないよう、3本に1本だけを張り、間の条は描いて足す */
export const ANAL_RAYS = { made: 26, drawn: 3 } as const;

function medianFins(): FinPlan[] {
  /** 背びれは、条が5本だけの小さな旗 */
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  const dorsalTip = curve([[0, 0.132], [0.25, 0.1435], [0.5, 0.1425], [0.8, 0.13], [1, 0.111]]);
  const dorsalLean = curve([[0, 0.348], [0.25, 0.3615], [0.5, 0.3705], [0.8, 0.3765], [1, 0.3735]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  const analTall = curve([[0, 0.01], [0.03, 0.024], [0.09, 0.0355], [0.2, 0.0415], [0.45, 0.0425], [0.7, 0.039], [0.88, 0.0355], [1, 0.0315]]);
  const analLean = curve([[0, 0.014], [0.09, 0.028], [0.45, 0.034], [0.85, 0.039], [1, 0.05]]);
  /** 尾びれは小さく、先はほぼまっすぐで、角が丸い */
  const tailReach = curve([[0, 0.99], [0.25, 0.9935], [0.5, 1], [0.7, 0.997], [0.86, 0.98], [1, 0.95]]);
  const tailSpan = curve([[0, 0], [0.25, 0.0145], [0.5, 0.029], [0.7, 0.039], [0.86, 0.0445], [1, 0.0438]]);
  return [
    {
      kind: FIN.soft, rays: 5, spines: 0, notch: 0, sweep: 0.004, thickness: 0.003, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: ANAL_RAYS.made, spines: 0, notch: 0, sweep: 0.003, thickness: 0.004, tint: ANAL, side: 0,
      base: traced((u) => along(analAt(u), bottom(analAt(u)) + 0.005), 75),
      tip: traced((u) => along(analAt(u) + analLean(u), bottom(analAt(u)) - analTall(u)), 75),
    },
    {
      kind: FIN.tail, rays: 15, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: TAIL, side: 0,
      base: (u) => along(0.902 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0325, -0.0305, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.001);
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
 * 口ひげは2対。上あごの1対は長く、目の前から横へ出て後ろへ流れる。下あごの1対は短く、あごの下に垂れる。
 * 共通の部品では、ひれは下あごと一緒に動かせない。口を開いても離れにくいよう、下のひげは写真より少し後ろの、あごの関節の近くに置く
 */
const WHISKERS: readonly Whisker[] = [
  { kind: BARBEL, tint: WHISKER, root: [0.036, -0.0065, 0.003], to: [0.74, -0.2, -0.42], long: 0.235, bow: 0.045, thick: [0.0036, 0.0011] },
  { kind: CHIN_BARBEL, tint: CHIN, root: [0.083, bottom(0.083) + 0.002, 0.001], to: [0.24, -0.9, -0.2], long: 0.059, bow: 0.006, thick: [0.0021, 0.0008] },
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
  /** 胸びれは、前の縁に太い棘をもつ丸いうちわ。横へ張り出す */
  const pectoral = fan(new Vector3(0.7 * side, -0.16, -0.7), new Vector3(0, -0.8, -0.6), [-0.42, 0.62],
    curve([[0, 0.076], [0.16, 0.093], [0.38, 0.0975], [0.7, 0.085], [1, 0.054]]));
  const pelvic = fan(new Vector3(0.42 * side, -0.52, -0.74), new Vector3(-0.3 * side, 0.2, -1), [-0.35, 0.5],
    curve([[0, 0.043], [0.25, 0.0545], [0.6, 0.053], [1, 0.034]]));
  const shoulder = traced((u) => onSkin(0.208 + 0.01 * u, lerp(-0.043, -0.062, u), 0.004), 8);
  const hip = traced((u) => onSkin(0.39 + 0.02 * u, bottom(0.4) + lerp(0.011, 0.006, u), 0.004), 8);
  return [
    {
      kind: FIN.pectoral, rays: 12, spines: 1, notch: 0.05, sweep: 0.004, thickness: 0.0035, tint: PECTORAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0025, tint: PELVIC, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    ...WHISKERS.map((one) => whisker(surface, side, one)),
  ];
}

/** 口は上向きに開き、目の前の縁の下で終わる */
const LIP = { start: -0.0022, fall: 0.37, end: 0.071 } as const;
/** 前の端だけは、丸い下あごの先の面に沿わせる。輪切りの中での高さの割合を、口先までそろえる */
const LIP_FRONT = LIP.end * 0.1;
const straight = (s: number) => LIP.start - LIP.fall * s;
const high = (straight(LIP_FRONT) - widest(LIP_FRONT)) / (top(LIP_FRONT) - widest(LIP_FRONT));
const cleft = (s: number) => (s < LIP_FRONT ? lerp(widest(s), top(s), high) : straight(s));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.86, 0.9],
  /** 目はごく小さく、頭の横の高い所にある */
  eye: { s: 0.081, y: 0.0145, radius: 0.0098 },
  gill: { s: 0.198, y: -0.018, above: 9, apex: 0.108, reach: 0.105, round: 0.016 },
  gillStep: 0.003,
  lip: { ...LIP, line: cleft },
  // 頭の幅いっぱいに開く大きな口。獲物を丸ごと吸い込む
  jaw: { open: 0.68, joint: [0.108, -0.032], reach: [0, 0], veil: 0.3, lift: 0.22, throat: 0.012, flare: 0.024, flesh: 0xd6aa98, rim: 0xd9c5a4, deep: 0x4b2824 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
