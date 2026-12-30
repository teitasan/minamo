import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/**
 * サヨリの形。写真から測った割合で、体高は体長の約0.08。体長は、下あごの先から尾びれの先まで。
 *
 * 口の部品は、上あごと下あごの先がそろう魚しか作れない。そこで、上あごの先より前の皮は目に見えない細さの糸にし、
 * 突き出した下あごは、ひれの部品で作った細い管をかぶせて見せる。
 * 口は、頭が持ち上がる角度と下あごの下がる角度を釣り合わせ、下あごを止めたまま上あごだけがはね上がるように開く。
 */

const { lerp } = MathUtils;
const END = 0.885;

/** 上あごの先。ここより前は、下あごだけが伸びる */
export const UPPER_TIP = 0.08;
/** 上あごの先の高さ */
export const LIP_Y = 0.0245;
export const LIP_FALL = 0.3;
/** 糸の太さ。これより細い面は、部品が捨てる */
const HAIR = 1e-8;
/** 上あごの先より前を、目に見えない糸にする */
const fromLip = (body: Curve, hair: number): Curve => (s) => (s <= UPPER_TIP - 0.001 ? hair : body(s));

const top = fromLip(curve([
  [UPPER_TIP - 0.001, LIP_Y], [0.084, 0.0262], [0.095, 0.0288], [0.115, 0.0312], [0.153, 0.0342], [0.2, 0.0358], [0.26, 0.0366], [0.4, 0.0368],
  [0.55, 0.036], [0.65, 0.0345], [0.71, 0.0322], [0.76, 0.0265], [0.8, 0.0214], [0.84, 0.0172], [END, 0.0155],
]), LIP_Y + HAIR);
const bottom = fromLip(curve([
  [UPPER_TIP - 0.001, LIP_Y], [0.0815, 0.0145], [0.086, 0.0112], [0.115, 0.0005], [0.153, -0.0155], [0.19, -0.0275], [0.226, -0.0348], [0.28, -0.0385],
  [0.4, -0.0412], [0.55, -0.0425], [0.65, -0.041], [0.71, -0.0385], [0.76, -0.031], [0.8, -0.0228], [0.84, -0.0158], [END, -0.0132],
]), LIP_Y - HAIR);
const width = fromLip(curve([
  [UPPER_TIP - 0.001, 0], [0.0815, 0.005], [0.086, 0.0068], [0.115, 0.0125], [0.153, 0.0195], [0.19, 0.0235], [0.24, 0.0268], [0.32, 0.0298],
  [0.45, 0.0308], [0.58, 0.029], [0.68, 0.0245], [0.76, 0.0165], [0.82, 0.0095], [END, 0.0028],
]), HAIR);
const widest = fromLip(curve([[UPPER_TIP - 0.001, LIP_Y], [0.086, 0.019], [0.115, 0.014], [0.153, 0.008], [0.23, 0.004], [0.5, 0.002], [END, 0.001]]), LIP_Y);
/** 本物の側線は腹の縁を通る。ここでは、うろこの並びの基準として体の真ん中を通す */
const lateral = curve([[0, 0.012], [0.2, 0.008], [0.5, 0.004], [END, 0.001]]);

const PALE = new Color(0xd3d9d4);
const DUSK = new Color(0x5e6c6a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb3bfbd;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** 突き出した下あごの管。尾びれの仲間の番号にすると、背骨の曲がりには付いていき、頭が持ち上がっても動かない */
export const BEAK = 2.2;
/** 管の根もと（えらの後ろの、体の中）と先。先は縁のほつれで消えるので、その分だけ前へ伸ばす */
export const BEAK_FROM = 0.242;
export const BEAK_TO = -0.011;

/** u は周り（0 が上）。先は細く、上下にわずかに平たい */
function beak(s: number): (u: number) => Vector3 {
  const radius = 0.001 + 0.057 * Math.max(0, s);
  const centre = 0.0225 - 0.05 * Math.max(0, s);
  return (u) => new Vector3(Math.sin(u * Math.PI * 2) * radius * 1.1, centre + Math.cos(u * Math.PI * 2) * radius, 0.5 - s);
}

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(0.706, 0.808, u);
  const dorsalLean = curve([[0, 0.73], [0.1, 0.746], [0.22, 0.757], [0.45, 0.775], [0.75, 0.805], [1, 0.835]]);
  const dorsalTip = curve([[0, 0.061], [0.1, 0.068], [0.22, 0.061], [0.45, 0.044], [0.75, 0.034], [1, 0.0285]]);
  const analAt = (u: number) => lerp(0.71, 0.836, u);
  const analLean = curve([[0, 0.735], [0.1, 0.752], [0.22, 0.764], [0.45, 0.787], [0.75, 0.825], [1, 0.862]]);
  const analTip = curve([[0, -0.068], [0.1, -0.076], [0.22, -0.069], [0.45, -0.051], [0.75, -0.035], [1, -0.026]]);
  /** 尾びれは二股。下の葉のほうが長く、幅も広い。p は上の端が 1、下の端が -1 */
  const tailReach = curve([[-1, 0.996], [-0.92, 1], [-0.7, 0.984], [-0.4, 0.96], [0, 0.94], [0.4, 0.95], [0.7, 0.965], [0.92, 0.976], [1, 0.972]]);
  const tailSpan = curve([[-1, -0.066], [-0.92, -0.061], [-0.7, -0.046], [-0.4, -0.026], [0, 0], [0.4, 0.024], [0.7, 0.042], [0.92, 0.055], [1, 0.059]]);
  return [
    {
      kind: BEAK, rays: 9, spines: 0, notch: 0, sweep: 0, thickness: 0, tint: DUSK, side: 0,
      base: beak(BEAK_FROM), tip: beak(BEAK_TO),
    },
    {
      kind: FIN.soft, rays: 16, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: DUSK, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.003), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 17, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.003), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 15, spines: 0, notch: 0, sweep: 0, thickness: 0.002, tint: TAIL, side: 0,
      base: (u) => along(0.868 + 0.01 * (1 - (2 * u - 1) ** 2), lerp(0.0142, -0.012, u)),
      tip: (u) => along(tailReach(1 - 2 * u), tailSpan(1 - 2 * u)),
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  // 胸びれは高い所から生え、後ろへ短く伸びる
  const pectoral = fan(new Vector3(0.42 * side, 0.02, -0.9), new Vector3(0, -1, 0), [-0.14, 0.34],
    curve([[0, 0.07], [0.12, 0.076], [0.3, 0.07], [0.65, 0.05], [1, 0.028]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.24, -0.94), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.4],
    curve([[0, 0.05], [0.2, 0.054], [0.5, 0.044], [1, 0.028]]));
  const shoulder = (u: number) => onSkin(0.25 + 0.004 * u, lerp(0.0185, 0.0085, u), 0.002);
  const hip = (u: number) => onSkin(0.545 + 0.01 * u, bottom(0.55) + lerp(0.01, 0.006, u), 0.002);
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.002, thickness: 0.0012, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0012, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 脇が平たい筒
  round: [0.92, 0.9],
  eye: { s: 0.154, y: 0.0125, radius: 0.0158 },
  gill: { s: 0.232, y: 0.004, above: 14, apex: 0.135, reach: 0.054, round: 0.004 },
  // 段を付けると、上あごの先より前の糸まで太るので、えらの縁は肌の絵だけで描く
  gillStep: 0,
  // 三角の小さな上あごの下にだけ、口が開く。糸の所でも口の線が皮に載るように、高さを止める。
  // 口角を目のすぐ前まで下げておくと、上あごの皮が下あごにつられて下がらない
  lip: { start: LIP_Y, fall: LIP_FALL, end: 0.135, line: (s) => LIP_Y - LIP_FALL * Math.max(0, s - UPPER_TIP) },
  // 関節を後ろに置いて、口先では小さく回す
  jaw: { open: 0.21, joint: [0.16, -0.004], reach: [0, 0], veil: 0.1, lift: 0.125, throat: 0.004, flare: 0.012, flesh: 0xc9a59a, rim: 0xd5d3c8, deep: 0x1d1110 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
