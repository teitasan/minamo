import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ホトケドジョウの形。写真から測った割合で、ドジョウの約1.5倍の体高がある、頭の大きなずんぐりした体 */

const { lerp } = MathUtils;
const END = 0.845;

/** 口先は丸く、頭は平たい。うなじから背はほぼ平ら */
const top = curve([
  [0, 0.004], [0.004, 0.0155], [0.012, 0.0235], [0.025, 0.0295], [0.045, 0.0345], [0.065, 0.0385], [0.1, 0.0455], [0.14, 0.0545], [0.18, 0.0615],
  [0.25, 0.0685], [0.35, 0.0715], [0.46, 0.0705], [0.56, 0.0665], [0.66, 0.0615], [0.76, 0.0575], [0.815, 0.0565], [END, 0.058],
], true);
const bottom = curve([
  [0, -0.0055], [0.004, -0.0165], [0.012, -0.0235], [0.025, -0.031], [0.045, -0.0385], [0.07, -0.0445], [0.1, -0.0495], [0.14, -0.0555], [0.19, -0.0645],
  [0.27, -0.075], [0.35, -0.0795], [0.43, -0.0775], [0.5, -0.07], [0.57, -0.0605], [0.64, -0.0535], [0.72, -0.05], [0.8, -0.0495], [END, -0.0515],
], true);
/** 上から見ると、口先が四角く幅広く、頭と胴がほとんど同じ太さ */
const width = curve([
  [0, 0], [0.003, 0.0165], [0.008, 0.0252], [0.018, 0.0345], [0.034, 0.0435], [0.06, 0.0525], [0.1, 0.0592], [0.15, 0.063], [0.21, 0.0655],
  [0.3, 0.0692], [0.4, 0.0695], [0.5, 0.0652], [0.6, 0.0565], [0.7, 0.0435], [0.77, 0.032], [0.81, 0.022], [0.832, 0.0118], [END, 0.0025],
], true);
const widest = curve([[0, -0.001], [0.02, -0.004], [0.06, -0.006], [0.15, -0.004], [0.3, -0.004], [0.5, 0], [END, 0.003]], true);
/** 側線は見えない。体の中ほどの、斑の並ぶ高さを基準にする */
const lateral = curve([[0, 0.006], [0.15, 0.008], [0.4, 0.006], [END, 0.004]]);

const PALE = new Color(0xd6a873);
const DORSAL = new Color(0x97693a);
const WHISKER = new Color(0xc99a66);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xcf9a62;
const TAIL = new Color(TAIL_ROOT);

/** 口ひげ。ひれの部品で細い管を作るので、腹びれの仲間として小さく揺れ、色だけを塗り分ける */
export const BARBEL = 4.2;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** ドジョウと違い、腹びれが背びれより前から始まる */
export const DORSAL_BASE = [0.518, 0.604] as const;
export const PELVIC_START = 0.474;
const ANAL_BASE = [0.638, 0.71] as const;

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 棘のない、丸い扇 */
  const dorsalTip = curve([[0, 0.102], [0.1, 0.126], [0.28, 0.1435], [0.5, 0.1465], [0.75, 0.133], [0.92, 0.112], [1, 0.094]]);
  const dorsalLean = curve([[0, 0.53], [0.1, 0.541], [0.28, 0.562], [0.5, 0.589], [0.75, 0.616], [0.92, 0.627], [1, 0.626]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  const analTip = curve([[0, -0.079], [0.14, -0.1], [0.38, -0.1175], [0.65, -0.112], [0.87, -0.093], [1, -0.073]]);
  const analLean = curve([[0, 0.654], [0.14, 0.669], [0.38, 0.7], [0.65, 0.733], [0.87, 0.753], [1, 0.752]]);
  /** 尾びれは、体高より広い、大きな丸いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.9965], [0.55, 0.982], [0.78, 0.953], [0.92, 0.922], [1, 0.888]]);
  const tailSpan = curve([[0, 0], [0.3, 0.034], [0.55, 0.0605], [0.78, 0.081], [0.92, 0.0885], [1, 0.0865]]);
  return [
    {
      kind: FIN.soft, rays: 9, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 8, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 18, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.811 + 0.016 * (1 - (2 * u - 1) ** 2), lerp(0.0545, -0.0475, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.003);
      },
    },
  ];
}

interface Whisker {
  /** 付け根。鼻先からの位置、高さ、皮の下へ沈める深さ */
  readonly root: readonly [s: number, y: number, sink: number];
  readonly to: readonly [x: number, y: number, z: number];
  readonly long: number;
  /** 途中が前へふくらむ量 */
  readonly bow: number;
}
/** 口ひげは4対。鼻の穴から立つ1対と、上あごの3対（口先、上唇、口角）。ドジョウにある下唇のひげはない */
const WHISKERS: readonly Whisker[] = [
  { root: [0.026, 0.0205, 0.003], to: [0.42, 0.78, 0.5], long: 0.044, bow: 0.004 },
  { root: [0.006, -0.0035, 0.004], to: [0.5, -0.22, 0.86], long: 0.05, bow: 0.003 },
  { root: [0.0145, -0.0105, 0.003], to: [0.68, -0.62, 0.42], long: 0.058, bow: 0.007 },
  { root: [0.0325, -0.017, 0.003], to: [0.5, -0.85, -0.12], long: 0.06, bow: 0.008 },
];

function whiskers(surface: Surface, side: number): FinPlan[] {
  return WHISKERS.map(({ root: [s, y, sink], to, long, bow }) => {
    const root = surface.at(s, surface.angleAt(s, y));
    root.x -= sink;
    const out = new Vector3(...to).normalize();
    const aside = new Vector3(0, 0, 1).addScaledVector(out, -out.z).normalize();
    const over = new Vector3().crossVectors(out, aside);
    /** 先の細い管 */
    const around = (u: number, radius: number, reach: number) => {
      const turn = u * Math.PI * 2;
      const at = root.clone().addScaledVector(out, reach).addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(over, Math.sin(turn) * radius);
      return at.setX(at.x * side);
    };
    return {
      kind: BARBEL, rays: 4, spines: 0, notch: 0, sweep: bow, thickness: 0.0002, tint: WHISKER, side,
      base: (u) => around(u, 0.003, 0), tip: (u) => around(u, 0.0007, long),
    };
  });
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは丸いうちわで、水中に浮いて漕ぐ */
  const pectoral = fan(new Vector3(0.66 * side, -0.34, -0.67), new Vector3(-0.2 * side, -0.75, -0.6), [-0.45, 0.6],
    curve([[0, 0.072], [0.14, 0.09], [0.35, 0.098], [0.65, 0.086], [1, 0.054]]));
  const pelvic = fan(new Vector3(0.4 * side, -0.46, -0.79), new Vector3(-0.3 * side, 0.2, -1), [-0.32, 0.46],
    curve([[0, 0.055], [0.25, 0.069], [0.6, 0.066], [1, 0.04]]));
  const shoulder = (u: number) => onSkin(0.186 + 0.014 * u, lerp(-0.027, -0.041, u), 0.003);
  const hip = (u: number) => onSkin(PELVIC_START + 0.02 * u, bottom(0.484) + lerp(0.012, 0.007, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 11, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0016, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 7, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0014, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    ...whiskers(surface, side),
  ];
}

/** 口は小さく、口先のわずかに下に開き、目よりずっと手前で終わる */
const LIP = { start: -0.0105, fall: 0.26, end: 0.034 } as const;
/** 口の線の前の端は、丸い口先の面に沿わせる */
const FRONT = LIP.end * 0.1;
const straight = (s: number) => LIP.start - LIP.fall * s;
const share = (widest(FRONT) - straight(FRONT)) / (widest(FRONT) - bottom(FRONT));
const cleft = (s: number) => (s < FRONT ? lerp(lerp(widest(0), bottom(0), share), straight(FRONT), s / FRONT) : straight(s));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 頭と背は平たい
  round: [0.86, 0.94],
  eye: { s: 0.066, y: 0.0165, radius: 0.0135 },
  /** えらの穴は体の横だけに開き、のどの真ん中ではつながっている。張り出す高さを低く置いて、開いたすき間が四角い札に見えないようにする */
  gill: { s: 0.17, y: -0.031, above: 4.5, apex: 0.115, reach: 0.092, round: 0.018 },
  gillStep: 0.0016,
  lip: { ...LIP, line: cleft },
  jaw: { open: 0.6, joint: [0.06, -0.028], reach: [0.004, 0.003], veil: 0.74, lift: 0.08, throat: 0.009, flare: 0.014, flesh: 0xd6a08c, rim: 0xd2a878, deep: 0x1f0e0a },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
