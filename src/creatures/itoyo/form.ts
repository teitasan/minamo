import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** イトヨの形。写真から測った割合で、とがった頭と丸く張る胴が、尾の手前で糸のように細くなる。背の3本の棘は、1本ずつ離れて立つ */

const { lerp } = MathUtils;
const END = 0.862;

/** 下あごの先が、上あごよりわずかに前へ出る。背は棘のあたりが一番高く、尾の付け根は体の真ん中より上を通る */
const top = curve([
  [0, -0.0215], [0.003, -0.018], [0.0055, -0.016], [0.0075, -0.01], [0.014, -0.003], [0.03, 0.009], [0.07, 0.029], [0.12, 0.051], [0.17, 0.069], [0.22, 0.085],
  [0.28, 0.0985], [0.34, 0.1055], [0.42, 0.108], [0.5, 0.106], [0.57, 0.099], [0.64, 0.086], [0.7, 0.07], [0.76, 0.049], [0.8, 0.0375], [0.83, 0.0325], [0.848, 0.0315], [END, 0.0265],
], true);
const bottom = curve([
  [0, -0.026], [0.003, -0.0325], [0.01, -0.0405], [0.025, -0.0525], [0.05, -0.067], [0.1, -0.084], [0.16, -0.0955], [0.23, -0.1025], [0.32, -0.106],
  [0.42, -0.1045], [0.5, -0.098], [0.58, -0.0835], [0.64, -0.0645], [0.7, -0.043], [0.76, -0.022], [0.8, -0.0115], [0.83, -0.0085], [0.848, -0.0078], [END, -0.003],
], true);
/** 尾の付け根は、両わきの骨のへりで、高さとほぼ同じ幅になる */
const width = curve([
  [0, 0], [0.004, 0.011], [0.012, 0.0185], [0.03, 0.0285], [0.06, 0.0395], [0.1, 0.0505], [0.16, 0.0605], [0.23, 0.0665], [0.32, 0.0665],
  [0.42, 0.0615], [0.52, 0.0525], [0.62, 0.0395], [0.7, 0.0275], [0.77, 0.0185], [0.81, 0.0145], [0.838, 0.0095], [END, 0.002],
], true);
const widest = curve([[0, -0.0225], [0.05, -0.026], [0.15, -0.016], [0.3, -0.006], [0.5, 0], [0.7, 0.008], [END, 0.012]], true);
/** 鱗板が並ぶ帯の真ん中。頭では目の中心を通す */
const lateral = curve([[0, -0.014], [0.113, 0.004], [0.24, 0.016], [0.4, 0.016], [0.55, 0.013], [0.7, 0.0115], [END, 0.012]]);

const SPINE = new Color(0x8d8566);
const CLEAR = new Color(0xa9a585);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa59b68;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** 棘と、後ろに付く小さな三角の膜。u は 0 が棘、1 が膜の後ろの端。縁はえぐれて、棘の先だけが細く残る */
const SAIL = curve([[0, 1], [0.25, 0.8], [0.5, 0.46], [0.75, 0.2], [1, 0.06]]);
function spine(kind: number, side: number, root: (u: number) => Vector3, reach: Vector3): FinPlan {
  return {
    kind, rays: 3, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: SPINE, side,
    base: root, tip: (u) => root(u * 0.9).addScaledVector(reach, SAIL(u)),
  };
}

/** 背の3本の棘。前の2本が長く、3本目は背びれのすぐ前の小さな突起 */
export const DORSAL_SPINES = [
  { s: 0.318, long: 0.046, high: 0.07, lean: 0.022 },
  { s: 0.398, long: 0.05, high: 0.075, lean: 0.03 },
  { s: 0.518, long: 0.02, high: 0.031, lean: 0.015 },
] as const;

function medianFins(): FinPlan[] {
  const softAt = (u: number) => 0.545 + 0.237 * u;
  const softLean = curve([[0, 0.566], [0.08, 0.594], [0.2, 0.632], [0.4, 0.69], [0.65, 0.752], [0.85, 0.794], [1, 0.81]]);
  const softTip = curve([[0, 0.158], [0.08, 0.188], [0.2, 0.19], [0.4, 0.168], [0.65, 0.128], [0.85, 0.092], [1, 0.062]]);
  const analAt = (u: number) => 0.625 + 0.153 * u;
  const analLean = curve([[0, 0.642], [0.12, 0.664], [0.35, 0.7], [0.65, 0.752], [0.87, 0.79], [1, 0.803]]);
  const analTip = curve([[0, -0.112], [0.12, -0.134], [0.35, -0.13], [0.65, -0.095], [0.87, -0.056], [1, -0.032]]);
  /** 尾びれは、角の丸い浅いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.998], [0.6, 0.99], [0.82, 0.973], [0.94, 0.948], [1, 0.922]]);
  const tailSpan = curve([[0, 0], [0.3, 0.036], [0.6, 0.072], [0.82, 0.097], [0.94, 0.106], [1, 0.104]]);
  return [
    ...DORSAL_SPINES.map(({ s, long, high, lean }) => spine(FIN.spiny, 0, (u) => along(s + long * u, top(s + long * u) - 0.003), new Vector3(0, high, -lean))),
    {
      kind: FIN.soft, rays: 12, spines: 12, notch: 0.05, sweep: 0.006, thickness: 0.002, tint: CLEAR, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softLean(u), softTip(u)),
    },
    spine(FIN.anal, 0, (u) => along(0.6 + 0.016 * u, bottom(0.6 + 0.016 * u) + 0.003), new Vector3(0, -0.024, -0.016)),
    {
      kind: FIN.anal, rays: 9, spines: 9, notch: 0.05, sweep: 0.006, thickness: 0.002, tint: CLEAR, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 13, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.838 + 0.01 * (1 - (2 * u - 1) ** 2), lerp(0.0335, -0.0095, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.008);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは、えらぶたからずっと後ろに、縦に広い付け根で付く。ふだんはこれを漕いで進む */
  const pectoral = fan(new Vector3(0.5 * side, 0, -0.86), new Vector3(0, -1, 0), [-0.42, 0.42],
    curve([[0, 0.14], [0.2, 0.154], [0.5, 0.15], [0.8, 0.132], [1, 0.108]]));
  const shoulder = (u: number) => onSkin(0.342 + 0.006 * Math.sin(u * Math.PI), lerp(0.026, -0.034, u), 0.003);
  /** 腹びれは、太い棘が1本と、わずかな膜だけ。斜め下へ張り出す */
  const hip = (u: number) => onSkin(0.4 + 0.026 * u, bottom(0.4) + 0.022, 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 10, spines: 10, notch: 0.05, sweep: 0.003, thickness: 0.0015, tint: CLEAR, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    spine(FIN.pelvic, side, hip, new Vector3(0.036 * side, -0.052, -0.07)),
  ];
}

/** 口の線。小さな口が、先から斜め下へ裂ける。先では、わずかに突き出た下あごの上へ下がる */
export const LIP = { start: -0.0145, fall: 0.6, dip: 0.006, wide: 0.0055 } as const;

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.98, 0.92],
  eye: { s: 0.113, y: 0.004, radius: 0.0295 },
  gill: { s: 0.266, y: -0.012, above: 5, apex: 0.15, reach: 0.12, round: 0.01 },
  gillStep: 0.0028,
  lip: { start: LIP.start, fall: LIP.fall, end: 0.055, line: (s) => LIP.start - LIP.fall * s - LIP.dip * Math.exp(-((s / LIP.wide) ** 2)) },
  // 小さな口が筒になって前へ伸び、小さなエビや虫を吸う
  jaw: { open: 0.66, joint: [0.074, -0.056], reach: [0.013, 0.004], under: 0.005, veil: 0.7, lift: 0.14, throat: 0.01, flare: 0.022, flesh: 0xbd8f7e, rim: 0xb5a988, deep: 0x1c0d0a },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
