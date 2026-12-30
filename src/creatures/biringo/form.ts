import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ビリンゴの形。写真から測った割合で、口先が短くて目が大きく、腹はふくらみ、尾の付け根が細い。底を這う平たいハゼと違い、泳ぐ魚らしく左右に薄い */

const { lerp } = MathUtils;
const END = 0.838;

/** 口先は短く、目の前で急に立ち上がる。背はなだらかな弓形で、尾の付け根へ細くなる */
const top = curve([
  [0, -0.002], [0.004, 0.006], [0.01, 0.0125], [0.025, 0.026], [0.045, 0.0385], [0.065, 0.0455], [0.085, 0.049], [0.11, 0.0525], [0.15, 0.059],
  [0.22, 0.0665], [0.31, 0.069], [0.4, 0.068], [0.48, 0.0645], [0.56, 0.0555], [0.64, 0.0455], [0.72, 0.0375], [0.78, 0.0345], [0.81, 0.0345], [0.826, 0.03], [END, 0.021],
], true);
const bottom = curve([
  [0, -0.0085], [0.004, -0.0175], [0.012, -0.027], [0.03, -0.038], [0.05, -0.0455], [0.1, -0.057], [0.155, -0.0655], [0.22, -0.0705], [0.32, -0.072],
  [0.42, -0.07], [0.49, -0.065], [0.54, -0.0575], [0.62, -0.046], [0.7, -0.0385], [0.77, -0.0355], [0.81, -0.0355], [0.826, -0.0315], [END, -0.023],
], true);
/** 口先は丸く、えらの前で一番太い。胴から後ろは薄い */
const width = curve([
  [0, 0], [0.004, 0.0155], [0.012, 0.0265], [0.03, 0.039], [0.06, 0.049], [0.1, 0.0555], [0.16, 0.0605], [0.21, 0.0605], [0.27, 0.0565],
  [0.36, 0.0535], [0.45, 0.047], [0.55, 0.0355], [0.65, 0.0255], [0.74, 0.0185], [0.8, 0.0115], [0.824, 0.006], [END, 0.0016],
], true);
const widest = curve([[0, -0.005], [0.03, -0.007], [0.1, -0.009], [0.2, -0.014], [0.35, -0.016], [0.55, -0.004], [END, 0]], true);
/** ハゼの仲間に側線はない。うろこの並びと、体の真ん中の点の列の基準にする線で、頭では目の中心を通す */
const lateral = curve([[0, 0.004], [0.04, 0.0205], [0.079, 0.029], [0.13, 0.025], [0.24, 0.012], [0.4, 0.004], [0.6, 0], [END, 0]]);

const DORSAL = new Color(0x9a8f6c);
const PALE = new Color(0xcfc9a8);
const DISC = new Color(0xcfcfb8);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb9ae86;
const TAIL = new Color(TAIL_ROOT);
/** 腹びれが左右でつながった、前後に長い吸盤。漂うときは腹に沿わせ、後ろだけが下がる。drop は縁の高さ（前, 後ろ） */
export const SUCKER = { s: 0.318, long: 0.077, wide: 0.036, drop: [-0.08, -0.104] } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 第1背びれは、上の縁が丸い、背の高い旗 */
  const spinyAt = (u: number) => 0.309 + 0.125 * u;
  const spinyLean = curve([[0, 0.315], [0.2, 0.347], [0.4, 0.383], [0.6, 0.417], [0.8, 0.443], [1, 0.449]]);
  const spinyTip = curve([[0, 0.152], [0.2, 0.171], [0.4, 0.172], [0.6, 0.16], [0.8, 0.139], [1, 0.108]]);
  const softAt = (u: number) => 0.479 + 0.15 * u;
  const softLean = curve([[0, 0.485], [0.15, 0.515], [0.4, 0.58], [0.7, 0.644], [0.9, 0.676], [1, 0.678]]);
  const softTip = curve([[0, 0.139], [0.15, 0.16], [0.4, 0.158], [0.7, 0.132], [0.9, 0.099], [1, 0.076]]);
  const analAt = (u: number) => 0.507 + 0.12 * u;
  const analLean = curve([[0, 0.512], [0.2, 0.543], [0.45, 0.592], [0.75, 0.652], [0.92, 0.678], [1, 0.678]]);
  const analTip = curve([[0, -0.113], [0.2, -0.141], [0.45, -0.147], [0.75, -0.127], [0.92, -0.096], [1, -0.077]]);
  /** 尾びれは大きく、後ろの縁がゆるく丸い。角は張る */
  const tailReach = curve([[0, 1], [0.35, 0.998], [0.6, 0.99], [0.82, 0.972], [0.94, 0.955], [1, 0.932]]);
  const tailSpan = curve([[0, 0], [0.35, 0.035], [0.6, 0.063], [0.82, 0.087], [0.94, 0.097], [1, 0.0985]]);
  return [
    {
      kind: FIN.spiny, rays: 7, spines: 7, notch: 0.08, sweep: 0.005, thickness: 0.0014, tint: DORSAL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.004), tip: (u) => along(spinyLean(u), spinyTip(u)),
    },
    {
      kind: FIN.soft, rays: 11, spines: 0, notch: 0, sweep: 0.007, thickness: 0.0014, tint: DORSAL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 10, spines: 0, notch: 0, sweep: 0.006, thickness: 0.0014, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.0022, tint: TAIL, side: 0,
      base: (u) => along(0.812 + 0.018 * (1 - (2 * u - 1) ** 2), lerp(0.034, -0.035, u)),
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
  /** 胸びれは、宙に漂うときに横で漕ぐ、透けたうちわ */
  const pectoral = fan(new Vector3(0.66 * side, -0.12, -0.76), new Vector3(0, -1, 0.05), [-0.5, 0.54],
    curve([[0, 0.094], [0.15, 0.123], [0.35, 0.143], [0.55, 0.143], [0.8, 0.118], [1, 0.082]]));
  const shoulder = (u: number) => onSkin(0.24 + 0.004 * Math.sin(u * Math.PI), lerp(0.006, -0.043, u), 0.003);
  /** 吸盤の片側。前の真ん中（u = 0）から外を回り、後ろの真ん中（u = 1）でもう片側とつながる */
  const ring = (u: number, s: number, long: number, wide: number, front: number, rear: number) => {
    const turn = Math.PI * u;
    return new Vector3(Math.sin(turn) * wide * side, lerp(front, rear, (1 - Math.cos(turn)) / 2), 0.5 - s + Math.cos(turn) * long);
  };
  return [
    {
      kind: FIN.pectoral, rays: 18, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0011, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      // 左右の縁が離れないよう、side をごく小さくして、ふつうの腹びれのような羽ばたきを止める
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0, thickness: 0.0012, tint: DISC, side: side * 0.001,
      base: (u) => ring(u, 0.262, 0.0012, 0.001, bottom(0.262) - 0.0012, bottom(0.262) - 0.0012),
      tip: (u) => ring(u, SUCKER.s, SUCKER.long, SUCKER.wide, ...SUCKER.drop),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.94, 0.92],
  eye: { s: 0.079, y: 0.027, radius: 0.0215 },
  gill: { s: 0.23, y: -0.012, above: 9, apex: 0.165, reach: 0.1, round: 0.018 },
  gillStep: 0.0024,
  // 口は小さく、斜め上を向いて、目の前の縁の下で終わる
  lip: { start: -0.0035, fall: 0.44, end: 0.06 },
  jaw: { open: 0.6, joint: [0.086, -0.036], reach: [0.011, 0.004], veil: 0.46, lift: 0.12, throat: 0.011, flare: 0.018, flesh: 0xd8b3a2, rim: 0xded6bc, deep: 0x2a1712 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
