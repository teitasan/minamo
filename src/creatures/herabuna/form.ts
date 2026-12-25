import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ヘラブナの形。写真から測った割合で、体高は体長（尾びれの先まで）の約0.36。頭が小さく、その後ろで肩が急に盛り上がり、横から見るとひし形に近い */

const { lerp } = MathUtils;
const END = 0.835;

/**
 * 頭の上はほぼまっすぐで、うなじ（0.1〜0.16）で一段と立ち上がり、背びれのすぐ前が一番高い。
 * 鼻先の1点（s = 0）では、背、腹、一番太い高さ、口の線の値をそろえる。ずれると、口の前の端で唇が合わさらない
 */
const top = curve([
  [0, -0.007], [0.006, 0.014], [0.015, 0.026], [0.03, 0.039], [0.055, 0.055], [0.1, 0.079], [0.13, 0.098], [0.16, 0.123], [0.2, 0.151],
  [0.25, 0.174], [0.3, 0.187], [0.35, 0.193], [0.39, 0.193], [0.44, 0.185], [0.5, 0.167], [0.56, 0.141], [0.62, 0.109], [0.67, 0.081], [0.72, 0.061], [0.76, 0.053], [0.8, 0.053], [END, 0.056],
], true);
const bottom = curve([
  [0, -0.007], [0.006, -0.025], [0.015, -0.035], [0.03, -0.049], [0.055, -0.068], [0.1, -0.097], [0.15, -0.123], [0.2, -0.144],
  [0.25, -0.159], [0.3, -0.168], [0.36, -0.171], [0.42, -0.168], [0.48, -0.158], [0.54, -0.144], [0.59, -0.125], [0.64, -0.097], [0.68, -0.075], [0.72, -0.065], [0.76, -0.061], [0.8, -0.062], [END, -0.065],
], true);
const width = curve([
  [0, 0], [0.006, 0.012], [0.015, 0.0175], [0.03, 0.025], [0.06, 0.041], [0.1, 0.055], [0.15, 0.065], [0.22, 0.074], [0.3, 0.078],
  [0.4, 0.075], [0.5, 0.064], [0.6, 0.047], [0.68, 0.033], [0.75, 0.022], [0.8, 0.012], [END, 0.002],
], true);
const widest = curve([[0, -0.007], [0.06, -0.01], [0.15, -0.012], [0.3, -0.014], [0.5, -0.01], [0.7, -0.005], [END, -0.004]], true);
/** 側線は、えらの上から浅くたわみ、体の中ほどを尾まで通る */
const lateral = curve([[0, 0.03], [0.24, 0.032], [0.34, 0.015], [0.45, 0.001], [0.6, -0.006], [0.72, -0.005], [END, -0.004]]);

/** 口は小さく、わずかに上を向く。鼻先から斜めに下がり、目の前の縁より手前で終わる */
const LIP = { start: -0.007, fall: 0.56, end: 0.029 } as const;

const DUSK = new Color(0x565a52);
const SMOKE = new Color(0x8f8c80);
const AMBER = new Color(0x94866a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x8b8f85;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** 背びれの付け根の範囲 */
export const DORSAL = { from: 0.388, to: 0.636 } as const;

function medianFins(): FinPlan[] {
  /** 背びれは付け根が長い。前の角が高く、縁は内へ浅く反って、後ろへ低く流れる */
  const dorsalAt = (u: number) => lerp(DORSAL.from, DORSAL.to, u);
  const dorsalLean = curve([[0, 0.449], [0.06, 0.474], [0.14, 0.497], [0.3, 0.534], [0.5, 0.578], [0.7, 0.624], [0.88, 0.67], [1, 0.7]]);
  const dorsalTip = curve([[0, 0.262], [0.06, 0.271], [0.14, 0.263], [0.3, 0.229], [0.5, 0.186], [0.7, 0.149], [0.88, 0.118], [1, 0.1]]);
  const analAt = (u: number) => 0.594 + 0.066 * u;
  const analLean = curve([[0, 0.636], [0.15, 0.656], [0.35, 0.676], [0.6, 0.693], [0.82, 0.703], [1, 0.706]]);
  const analTip = curve([[0, -0.183], [0.15, -0.193], [0.35, -0.186], [0.6, -0.162], [0.82, -0.133], [1, -0.107]]);
  /** 尾びれは中ほどの深さの二股。上下の葉は幅広く、先はわずかに丸い */
  const tailReach = curve([[0, 0.91], [0.25, 0.922], [0.5, 0.946], [0.75, 0.975], [0.9, 0.997], [1, 0.984]]);
  const tailSpan = curve([[0, 0], [0.25, 0.034], [0.5, 0.067], [0.75, 0.107], [0.9, 0.135], [1, 0.143]]);
  return [
    {
      kind: FIN.soft, rays: 19, spines: 1, notch: 0.05, sweep: 0.007, thickness: 0.0022, tint: DUSK, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 8, spines: 1, notch: 0.05, sweep: 0.005, thickness: 0.0022, tint: SMOKE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.806 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.051, -0.06, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) - 0.004);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは低い所から生え、後ろへ伸びて腹びれの付け根に届く */
  const pectoral = fan(new Vector3(0.34 * side, -0.16, -0.93), new Vector3(0, -1, 0), [-0.14, 0.46],
    curve([[0, 0.12], [0.12, 0.146], [0.3, 0.148], [0.6, 0.118], [1, 0.06]]));
  /** 腹びれは大きく、扇に開く */
  const pelvic = fan(new Vector3(0.26 * side, -0.62, -0.74), new Vector3(-0.2 * side, 0.4, -1), [-0.26, 0.56],
    curve([[0, 0.128], [0.16, 0.15], [0.45, 0.146], [0.75, 0.115], [1, 0.07]]));
  const shoulder = (u: number) => onSkin(0.236 + 0.01 * u, lerp(-0.09, -0.115, u), 0.003);
  const hip = (u: number) => onSkin(0.368 + 0.026 * u, bottom(0.38) + lerp(0.017, 0.009, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 16, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: SMOKE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1.1, 0.95],
  eye: { s: 0.061, y: -0.007, radius: 0.0215 },
  gill: { s: 0.246, y: 0.004, above: 8, apex: 0.125, reach: 0.185, round: 0.006 },
  gillStep: 0.003,
  lip: LIP,
  // 上あごが長く突き出し、丸い筒になって水ごと吸い込む
  jaw: { open: 0.6, joint: [0.062, -0.046], reach: [0.018, 0.005], veil: 0.8, lift: 0.1, throat: 0.013, flare: 0.024, flesh: 0xb58c80, rim: 0xd9d1c4, deep: 0x1a0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
