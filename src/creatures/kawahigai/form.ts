import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** カワヒガイの形。写真から測った割合で、小さな頭と丸く短い鼻先、葉巻のような丸い胴、太い尾の付け根をもつ */

const { lerp } = MathUtils;
const END = 0.84;

/** 鼻先は丸く、額から背びれの前まで弓なりに上がる。一番高いのは背びれの始まり */
const top = curve([
  [0, -0.0125], [0.003, 0.001], [0.008, 0.0103], [0.016, 0.0188], [0.03, 0.0292], [0.05, 0.0405], [0.075, 0.0505], [0.1, 0.0605], [0.15, 0.0755],
  [0.22, 0.0875], [0.3, 0.0935], [0.37, 0.0945], [0.43, 0.0855], [0.49, 0.0735], [0.585, 0.059], [0.69, 0.0485], [0.77, 0.0435], [0.81, 0.0445], [END, 0.047],
], true);
const bottom = curve([
  [0, -0.0145], [0.003, -0.026], [0.008, -0.0325], [0.016, -0.0378], [0.028, -0.0428], [0.055, -0.0515], [0.11, -0.0695], [0.175, -0.0845],
  [0.26, -0.0955], [0.34, -0.0975], [0.42, -0.0935], [0.52, -0.0855], [0.59, -0.0775], [0.69, -0.06], [0.77, -0.0485], [0.81, -0.047], [END, -0.049],
], true);
/** 輪切りはほぼ丸い */
const width = curve([
  [0, 0], [0.003, 0.0145], [0.008, 0.0222], [0.018, 0.0295], [0.035, 0.0345], [0.06, 0.042], [0.1, 0.0505], [0.15, 0.058], [0.21, 0.063],
  [0.3, 0.0655], [0.4, 0.063], [0.5, 0.055], [0.6, 0.0445], [0.7, 0.032], [0.77, 0.021], [0.81, 0.0125], [END, 0.002],
], true);
const widest = curve([[0, -0.0135], [0.02, -0.011], [0.06, -0.0075], [0.15, -0.004], [0.3, -0.002], [0.6, -0.003], [END, -0.001]], true);
/** 側線は、体の真ん中をほぼまっすぐ尾まで通る */
const lateral = curve([[0, 0.006], [0.18, 0.012], [0.26, 0.006], [0.4, 0.001], [0.6, -0.001], [END, -0.001]]);

/** 口角の位置 */
const LIP = { start: -0.0175, fall: 0.6, end: 0.028 } as const;
/** 口は鼻先の裏に開き、下へ傾く。前の端だけは、丸い鼻先の面に沿わせ、輪切りの中での高さの割合を口先までそろえる */
const LIP_FRONT = LIP.end * 0.1;
const slant = (s: number) => LIP.start - LIP.fall * s;
const low = (widest(LIP_FRONT) - slant(LIP_FRONT)) / (widest(LIP_FRONT) - bottom(LIP_FRONT));
const TIP = lerp(widest(0), bottom(0), low);
const cleft = (s: number) => (s < LIP_FRONT ? lerp(TIP, slant(LIP_FRONT), s / LIP_FRONT) : slant(s));

const CLEAR = new Color(0xb7a878);
const AMBER = new Color(0xc49a56);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb3a15c;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.373 + 0.114 * u;
  /** 背びれは、前の角が高い三角 */
  const dorsalTip = curve([[0, 0.202], [0.1, 0.216], [0.22, 0.213], [0.45, 0.184], [0.72, 0.145], [1, 0.106]]);
  const dorsalLean = curve([[0, 0.425], [0.1, 0.443], [0.22, 0.46], [0.45, 0.493], [0.72, 0.527], [1, 0.549]]);
  const analAt = (u: number) => 0.586 + 0.058 * u;
  const analTip = curve([[0, -0.143], [0.15, -0.157], [0.35, -0.156], [0.65, -0.135], [1, -0.099]]);
  const analLean = curve([[0, 0.638], [0.15, 0.657], [0.35, 0.676], [0.65, 0.695], [1, 0.7]]);
  /** 尾びれは、上下の葉の幅が広い、はっきりした二股 */
  const tailReach = curve([[0, 0.932], [0.2, 0.941], [0.45, 0.963], [0.7, 0.985], [0.88, 1], [0.95, 0.997], [1, 0.981]]);
  const tailSpan = curve([[0, 0], [0.2, 0.024], [0.45, 0.059], [0.7, 0.093], [0.88, 0.117], [0.95, 0.124], [1, 0.126]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: CLEAR, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: AMBER, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.812 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0435, -0.0455, u)),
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
  const pectoral = fan(new Vector3(0.44 * side, -0.24, -0.88), new Vector3(0, -1, 0), [-0.22, 0.44],
    curve([[0, 0.108], [0.14, 0.134], [0.34, 0.138], [0.68, 0.112], [1, 0.066]]));
  const pelvic = fan(new Vector3(0.28 * side, -0.48, -0.84), new Vector3(-0.2 * side, 0.3, -1), [-0.26, 0.5],
    curve([[0, 0.092], [0.18, 0.11], [0.45, 0.108], [1, 0.064]]));
  const shoulder = (u: number) => onSkin(0.187 + 0.01 * u, lerp(-0.05, -0.069, u), 0.003);
  const hip = (u: number) => onSkin(0.404 + 0.024 * u, bottom(0.415) + lerp(0.014, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: AMBER, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.97],
  eye: { s: 0.07, y: 0.0145, radius: 0.0198 },
  gill: { s: 0.182, y: -0.004, above: 8, apex: 0.108, reach: 0.108, round: 0.005 },
  gillStep: 0.0024,
  lip: { ...LIP, line: cleft },
  // 石の間の餌を吸う小さな口。開くと、下を向いた短い筒になる
  jaw: { open: 0.66, joint: [0.064, -0.034], reach: [0.003, 0.009], veil: 0.8, lift: 0.07, throat: 0.009, flare: 0.02, flesh: 0xcf9f90, rim: 0xc3ae90, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
