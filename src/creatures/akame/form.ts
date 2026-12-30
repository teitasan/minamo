import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** アカメの形。写真から測った割合で、口先は低く、額がくぼんでから背が高く盛り上がる */

const { lerp } = MathUtils;
const END = 0.85;

/** 下あごの先が、上あごより前へ出る。目の上でいったん平らになり、うなじから急に盛り上がる */
const top = curve([
  [0, -0.0265], [0.003, -0.021], [0.0075, -0.018], [0.01, -0.0165], [0.013, -0.0085], [0.018, -0.0005], [0.028, 0.0105], [0.045, 0.024], [0.07, 0.0375], [0.095, 0.0475],
  [0.12, 0.06], [0.15, 0.084], [0.19, 0.1175], [0.24, 0.1475], [0.3, 0.167], [0.36, 0.1785], [0.42, 0.181], [0.49, 0.1755],
  [0.56, 0.161], [0.63, 0.137], [0.7, 0.103], [0.76, 0.071], [0.8, 0.0565], [0.83, 0.053], [END, 0.055],
], true);
const bottom = curve([
  [0, -0.0295], [0.003, -0.036], [0.01, -0.0435], [0.03, -0.0535], [0.07, -0.066], [0.12, -0.077], [0.17, -0.0855], [0.25, -0.0955], [0.33, -0.1005],
  [0.42, -0.102], [0.52, -0.101], [0.6, -0.0965], [0.65, -0.088], [0.7, -0.073], [0.755, -0.0575], [0.8, -0.052], [0.83, -0.0515], [END, -0.0535],
], true);
const width = curve([
  [0, 0], [0.004, 0.0145], [0.012, 0.0245], [0.03, 0.0345], [0.06, 0.042], [0.1, 0.0485], [0.16, 0.056], [0.24, 0.063], [0.33, 0.0665],
  [0.42, 0.066], [0.52, 0.0595], [0.62, 0.0465], [0.7, 0.034], [0.76, 0.0245], [0.8, 0.0175], [0.83, 0.0105], [END, 0.002],
], true);
const widest = curve([[0, -0.0285], [0.03, -0.025], [0.1, -0.015], [0.2, -0.004], [0.35, 0.008], [0.55, 0.01], [0.75, 0.003], [END, 0]], true);
/** 側線は背に沿って高く弧を描き、尾の付け根で真ん中へ下りる */
const lateral = curve([[0, 0.02], [0.2, 0.07], [0.3, 0.087], [0.42, 0.088], [0.53, 0.073], [0.65, 0.04], [0.74, 0.014], [0.8, 0.003], [END, 0.001]]);

const DUSK = new Color(0x2c2820);
const PECTORAL = new Color(0x847b62);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x2b261d;
const TAIL = new Color(TAIL_ROOT);

const EYE = { s: 0.088, y: 0.0215, radius: 0.0186 } as const;
/** 遠くの細かさで省かれる目の球の代わりに、赤く光る瞳だけを描く小さな円。近くでは目の球の中に隠れる。値は、目の半径に対する割合 */
export const SHINE = { kind: FIN.pelvic + 0.4, wide: 0.6, out: 0.15 } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 前の背びれは、短い2本のあとの3本目の棘がとび抜けて長い */
  const spinyAt = (u: number) => 0.412 + 0.168 * u;
  const spiny = curve([[0, 0.02], [0.167, 0.05], [0.333, 0.138], [0.5, 0.114], [0.667, 0.084], [0.833, 0.054], [1, 0.03]]);
  const spinyLean = curve([[0, 0.012], [0.167, 0.03], [0.333, 0.078], [0.5, 0.068], [0.667, 0.052], [0.833, 0.036], [1, 0.024]]);
  const softAt = (u: number) => 0.602 + 0.156 * u;
  const softLean = curve([[0, 0.63], [0.12, 0.668], [0.3, 0.715], [0.5, 0.762], [0.7, 0.8], [0.88, 0.814], [1, 0.809]]);
  const softTip = curve([[0, 0.17], [0.12, 0.196], [0.3, 0.203], [0.5, 0.19], [0.7, 0.155], [0.88, 0.108], [1, 0.079]]);
  const analAt = (u: number) => 0.622 + 0.118 * u;
  /** 前の3本は棘。軟条は丸いうちわになる */
  const analLean = curve([[0, 0.638], [0.1, 0.66], [0.2, 0.679], [0.4, 0.72], [0.65, 0.76], [0.85, 0.772], [1, 0.77]]);
  const analTip = curve([[0, -0.114], [0.1, -0.142], [0.2, -0.152], [0.4, -0.16], [0.65, -0.142], [0.85, -0.104], [1, -0.07]]);
  /** 尾びれは切れ込みがなく、後ろの縁が丸い */
  const tailReach = curve([[0, 1], [0.3, 0.997], [0.55, 0.987], [0.78, 0.968], [0.92, 0.946], [1, 0.922]]);
  const tailSpan = curve([[0, 0], [0.3, 0.033], [0.55, 0.062], [0.78, 0.09], [0.92, 0.104], [1, 0.106]]);
  return [
    {
      kind: FIN.spiny, rays: 7, spines: 7, notch: 0.24, sweep: 0.006, thickness: 0.0026, tint: DUSK, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.006), tip: (u) => along(spinyAt(u) + spinyLean(u), top(spinyAt(u)) + spiny(u)),
    },
    {
      kind: FIN.soft, rays: 12, spines: 1, notch: 0.12, sweep: 0.01, thickness: 0.003, tint: DUSK, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.006), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 3, notch: 0.14, sweep: 0.01, thickness: 0.003, tint: DUSK, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.006), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 16, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: TAIL, side: 0,
      base: (u) => along(0.819 + 0.014 * (1 - (2 * u - 1) ** 2), lerp(0.052, -0.051, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)));
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.38 * side, 0.04, -0.92), new Vector3(0, -1, 0), [-0.22, 0.52],
    curve([[0, 0.1], [0.18, 0.122], [0.42, 0.122], [0.75, 0.096], [1, 0.06]]));
  /** 腹びれは幅が広く、黒い */
  const pelvic = fan(new Vector3(0.26 * side, -0.52, -0.82), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.5],
    curve([[0, 0.112], [0.2, 0.138], [0.5, 0.13], [0.8, 0.1], [1, 0.07]]));
  const shoulder = (u: number) => onSkin(0.334 + 0.008 * u, lerp(-0.012, -0.046, u), 0.004);
  const hip = (u: number) => onSkin(0.352 + 0.024 * u, bottom(0.36) + lerp(0.015, 0.007, u), 0.004);
  const { s, y, radius } = EYE;
  const shine = (u: number, v: number) => {
    const [rise, ahead] = [(1 - 2 * u) * SHINE.wide * radius, (1 - 2 * v) * SHINE.wide * radius];
    // 目の球と同じく、少し前と上を向ける
    return onSkin(s, y, -SHINE.out * radius).add(new Vector3((-0.12 * rise - 0.16 * ahead) * side, rise, ahead));
  };
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: PECTORAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.06, sweep: 0.006, thickness: 0.0026, tint: DUSK, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: SHINE.kind, rays: 1, spines: 0, notch: 0, sweep: 0, thickness: 0, tint: new Color(0x5c1009), side,
      base: (u) => shine(u, 0), tip: (u) => shine(u, 1),
    },
  ];
}

const LIP_END = 0.138;
/** 口の線の高さ。先では、突き出た下あごの上へ下がる。肌の絵でも、同じ値から式を作る */
export const LIP = { start: -0.0075, fall: 0.325, dip: 0.0135, wide: 0.0105 } as const;
const lineAt = (s: number) => LIP.start - LIP.fall * s - LIP.dip * Math.exp(-((s / LIP.wide) ** 2));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1.02, 0.94],
  eye: EYE,
  gill: { s: 0.33, y: 0.012, above: 3.6, apex: 0.17, reach: 0.15, round: 0.007 },
  gillStep: 0.0032,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP_END, line: lineAt },
  // 目の後ろまで裂けた大口が、のどを大きく下げて水ごと吸い込む。歯は細かく、見えない
  jaw: { open: 0.72, joint: [0.158, -0.062], reach: [0.024, 0.006], under: 0.0145, veil: 0.7, lift: 0.2, throat: 0.026, flare: 0.032, flesh: 0xc9a798, rim: 0xd6cbb6, deep: 0x22110e },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
