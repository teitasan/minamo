import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ドジョウの形。写真から測った割合で、頭から尾の付け根までほとんど太さの変わらない、細長い筒形 */

const { lerp } = MathUtils;
const END = 0.872;

/** 口先は低い所にあり、額がゆるく上がって、えらの後ろからは背も腹もほぼ平ら */
const top = curve([
  [0, -0.0095], [0.004, 0.0005], [0.01, 0.0075], [0.02, 0.0165], [0.03, 0.0228], [0.045, 0.0302], [0.06, 0.0358], [0.08, 0.0413], [0.1, 0.0452],
  [0.125, 0.0482], [0.155, 0.0502], [0.2, 0.0515], [0.3, 0.052], [0.42, 0.0515], [0.52, 0.0495], [0.6, 0.0465], [0.7, 0.0442], [0.8, 0.0432], [0.85, 0.044], [END, 0.0465],
], true);
const bottom = curve([
  [0, -0.0145], [0.004, -0.0218], [0.01, -0.0258], [0.02, -0.0296], [0.035, -0.0332], [0.055, -0.0366], [0.08, -0.0396], [0.11, -0.0422], [0.15, -0.0448],
  [0.2, -0.0478], [0.28, -0.0515], [0.38, -0.053], [0.5, -0.0515], [0.57, -0.0482], [0.64, -0.0448], [0.72, -0.0415], [0.8, -0.0405], [0.85, -0.0425], [END, -0.0455],
], true);
/** 前は丸く、尾へ向かって左右に平たくなる */
const width = curve([
  [0, 0], [0.004, 0.0112], [0.01, 0.0166], [0.02, 0.0218], [0.035, 0.027], [0.06, 0.0325], [0.1, 0.0382], [0.15, 0.0422], [0.21, 0.0445],
  [0.3, 0.0462], [0.42, 0.0465], [0.52, 0.0438], [0.6, 0.039], [0.7, 0.0315], [0.78, 0.0238], [0.83, 0.0168], [0.855, 0.0098], [END, 0.002],
], true);
const widest = curve([[0, -0.012], [0.02, -0.009], [0.06, -0.004], [0.15, -0.002], [0.3, -0.002], [0.6, 0], [END, 0]], true);
/** 側線は短く、胸びれの上あたりで消える。うろこは体の真ん中に沿って並べる */
const lateral = curve([[0, 0], [0.14, 0.006], [0.3, 0.003], [0.6, 0.001], [END, 0]]);

const PALE = new Color(0xb79a68);
const DORSAL = new Color(0x6f5a38);
const WHISKER = new Color(0x8a6238);
const NOSE = new Color(0xa08a5c);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb59a66;
const TAIL = new Color(TAIL_ROOT);

/** 口ひげと鼻の管。ひれの部品で細い管を作るので、腹びれの仲間として小さく揺れ、色だけを塗り分ける */
export const BARBEL = 4.2;
export const NOSTRIL = 4.4;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** 背びれは体の真ん中から始まる。腹びれは、そのわずかに後ろ */
export const DORSAL_BASE = [0.494, 0.574] as const;
export const PELVIC_START = 0.522;
export const ANAL_BASE = [0.66, 0.714] as const;

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 棘のない、丸い扇 */
  const dorsalTip = curve([[0, 0.079], [0.1, 0.098], [0.28, 0.111], [0.5, 0.1105], [0.75, 0.096], [0.92, 0.077], [1, 0.065]]);
  const dorsalLean = curve([[0, 0.511], [0.1, 0.524], [0.28, 0.544], [0.5, 0.564], [0.75, 0.582], [0.92, 0.589], [1, 0.587]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  const analTip = curve([[0, -0.064], [0.14, -0.08], [0.38, -0.0895], [0.65, -0.081], [0.87, -0.065], [1, -0.053]]);
  const analLean = curve([[0, 0.682], [0.14, 0.7], [0.38, 0.724], [0.65, 0.744], [0.87, 0.75], [1, 0.744]]);
  /** 尾びれは、切れ込みのない丸いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.9975], [0.55, 0.985], [0.78, 0.961], [0.92, 0.934], [1, 0.907]]);
  const tailSpan = curve([[0, 0], [0.3, 0.026], [0.55, 0.046], [0.78, 0.0595], [0.92, 0.063], [1, 0.0605]]);
  return [
    {
      kind: FIN.soft, rays: 9, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 16, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.842 + 0.014 * (1 - (2 * u - 1) ** 2), lerp(0.0432, -0.0416, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)));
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
/**
 * 口ひげは5対。上あごに3対（口先、上唇、口角）、下唇に短い2対。
 * 共通の部品では、ひれは下あごと一緒に動かせない。下唇の2対は、開いた口から離れて浮かないように、上あごの中から生やして下唇を通す
 */
const WHISKERS: readonly Whisker[] = [
  { root: [0.0065, -0.0065, 0.004], to: [0.5, -0.02, 0.9], long: 0.043, bow: 0.002 },
  { root: [0.0135, -0.014, 0.003], to: [0.62, -0.66, 0.42], long: 0.045, bow: 0.006 },
  { root: [0.03, -0.0195, 0.003], to: [0.44, -0.86, -0.2], long: 0.05, bow: 0.006 },
  { root: [0.022, -0.0165, 0.011], to: [0.24, -0.96, 0.12], long: 0.037, bow: 0.003 },
  { root: [0.014, -0.0145, 0.0115], to: [0.16, -0.95, 0.24], long: 0.029, bow: 0.002 },
];

function headTubes(surface: Surface, side: number): FinPlan[] {
  /** 先の細い管 */
  const tube = (kind: number, tint: Color, { root: [s, y, sink], to, long, bow }: Whisker, thick: readonly [number, number]): FinPlan => {
    const root = surface.at(s, surface.angleAt(s, y));
    root.x -= sink;
    const out = new Vector3(...to).normalize();
    const aside = new Vector3(0, 0, 1).addScaledVector(out, -out.z);
    if (aside.lengthSq() < 0.05) aside.set(0, 1, 0).addScaledVector(out, -out.y);
    aside.normalize();
    const over = new Vector3().crossVectors(out, aside);
    const around = (u: number, radius: number, reach: number) => {
      const turn = u * Math.PI * 2;
      const at = root.clone().addScaledVector(out, reach).addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(over, Math.sin(turn) * radius);
      return at.setX(at.x * side);
    };
    return {
      kind, rays: 4, spines: 0, notch: 0, sweep: bow, thickness: 0.0002, tint, side,
      base: (u) => around(u, thick[0], 0), tip: (u) => around(u, thick[1], long),
    };
  };
  return [
    ...WHISKERS.map((whisker) => tube(BARBEL, WHISKER, whisker, [0.0024, 0.0005])),
    // 前の鼻の穴は、目の前で短い管になって立つ
    tube(NOSTRIL, NOSE, { root: [0.042, 0.0225, 0.002], to: [0.5, 0.85, 0.12], long: 0.0085, bow: 0 }, [0.0022, 0.0017]),
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは腹のすぐ上から、水底に沿って横へ開く */
  const pectoral = fan(new Vector3(0.6 * side, -0.4, -0.7), new Vector3(-0.2 * side, -0.75, -0.6), [-0.42, 0.5],
    curve([[0, 0.06], [0.14, 0.076], [0.32, 0.08], [0.65, 0.068], [1, 0.042]]));
  const pelvic = fan(new Vector3(0.4 * side, -0.42, -0.82), new Vector3(-0.3 * side, 0.2, -1), [-0.3, 0.42],
    curve([[0, 0.038], [0.25, 0.048], [0.6, 0.046], [1, 0.029]]));
  const shoulder = (u: number) => onSkin(0.16 + 0.013 * u, lerp(-0.0265, -0.033, u), 0.003);
  const hip = (u: number) => onSkin(PELVIC_START + 0.016 * u, bottom(0.53) + lerp(0.0085, 0.005, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 10, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0016, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 7, spines: 0, notch: 0, sweep: 0.002, thickness: 0.0013, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    ...headTubes(surface, side),
  ];
}

/** 口は口先の下側にあり、目よりずっと手前で終わる */
const LIP = { start: -0.0165, fall: 0.2, end: 0.034 } as const;
/** 前の端だけは、丸い口先の面に沿わせる。輪切りの中での高さの割合を、口先までそろえる */
const LIP_FRONT = LIP.end * 0.1;
const straight = (s: number) => LIP.start - LIP.fall * s;
const low = (widest(LIP_FRONT) - straight(LIP_FRONT)) / (widest(LIP_FRONT) - bottom(LIP_FRONT));
const TIP = lerp(widest(0), bottom(0), low);
const cleft = (s: number) => (s < LIP_FRONT ? lerp(TIP, straight(LIP_FRONT), s / LIP_FRONT) : straight(s));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.98, 0.95],
  /** 目は小さく、頭の高い所にある */
  eye: { s: 0.064, y: 0.0185, radius: 0.0098 },
  /** えらの穴は体の横だけに開き、のどの真ん中ではつながっている */
  gill: { s: 0.148, y: -0.014, above: 7, apex: 0.1, reach: 0.066, round: 0.014 },
  gillStep: 0.0014,
  lip: { ...LIP, line: cleft },
  // 泥の中の餌を吸う小さな口。上唇が下へ短く伸びる
  jaw: { open: 0.66, joint: [0.056, -0.03], reach: [0.003, 0.004], veil: 0.72, lift: 0.08, throat: 0.007, flare: 0.012, flesh: 0xc99684, rim: 0xc7a67c, deep: 0x1d0d0a },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
