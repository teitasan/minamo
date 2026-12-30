import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** マルタの形。標本写真から測った割合で、ウグイより胴が太く、目が小さく、背びれが後ろに付く */

const { lerp } = MathUtils;
const END = 0.85;

/** 頭の上はゆるく丸く、段を作らずに太い背へ続く */
const top = curve([
  [0, -0.003], [0.003, 0.0085], [0.009, 0.0168], [0.025, 0.0285], [0.05, 0.04], [0.075, 0.0485], [0.1, 0.0575], [0.15, 0.075], [0.2, 0.089], [0.27, 0.1],
  [0.35, 0.105], [0.44, 0.1045], [0.52, 0.096], [0.6, 0.082], [0.68, 0.066], [0.74, 0.053], [0.79, 0.046], [0.82, 0.0455], [END, 0.0475],
], true);
/** 鼻先が下あごにかぶさる。s = 0.009 の段は、下あごの先が始まる所 */
const bottom = curve([
  [0, -0.0032], [0.003, -0.0105], [0.0065, -0.0138], [0.0088, -0.0156], [0.0125, -0.0235], [0.025, -0.0335], [0.05, -0.0465], [0.075, -0.056], [0.1, -0.0645],
  [0.15, -0.079], [0.2, -0.091], [0.27, -0.101], [0.36, -0.107], [0.46, -0.106], [0.56, -0.099], [0.63, -0.087], [0.69, -0.0705], [0.74, -0.0575], [0.79, -0.0495], [0.82, -0.049], [END, -0.051],
], true);
const width = curve([
  [0, 0], [0.003, 0.0125], [0.01, 0.0205], [0.025, 0.03], [0.05, 0.0405], [0.075, 0.047], [0.12, 0.0545], [0.18, 0.0615], [0.26, 0.0675], [0.36, 0.0695],
  [0.46, 0.0665], [0.56, 0.0575], [0.66, 0.0435], [0.74, 0.0295], [0.8, 0.0175], [END, 0.0022],
], true);
const widest = curve([[0, -0.0031], [0.05, -0.002], [0.1, -0.001], [0.3, 0.002], [0.5, 0.002], [END, -0.002]], true);
/** 側線は、えらの後ろから浅くたわみ、体の中ほどを尾まで通る */
const lateral = curve([[0, 0.028], [0.19, 0.025], [0.25, 0.013], [0.32, 0.0005], [0.4, -0.0075], [0.5, -0.0095], [0.62, -0.006], [0.74, -0.003], [END, -0.002]]);

const PALE = new Color(0xc9a27c);
const DORSAL = new Color(0x4a4238);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x5e584c;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.462 + 0.092 * u;
  /** 背びれは体の真ん中より後ろから始まる、前の角が高い三角 */
  const dorsalTip = curve([[0, 0.147], [0.12, 0.177], [0.26, 0.184], [0.5, 0.166], [0.76, 0.14], [1, 0.112]]);
  const dorsalLean = curve([[0, 0.503], [0.12, 0.527], [0.26, 0.549], [0.5, 0.572], [0.76, 0.586], [1, 0.592]]);
  const analAt = (u: number) => 0.628 + 0.084 * u;
  /** 尻びれは、前の角が長く、縁がわずかに内へ入る */
  const analLean = curve([[0, 0.671], [0.14, 0.695], [0.28, 0.71], [0.55, 0.722], [0.8, 0.733], [1, 0.745]]);
  const analTip = curve([[0, -0.143], [0.14, -0.165], [0.28, -0.167], [0.55, -0.136], [0.8, -0.112], [1, -0.093]]);
  /** 尾びれの二股は中ほどの深さで、先は丸い */
  const tailReach = curve([[0, 0.925], [0.2, 0.934], [0.45, 0.958], [0.7, 0.984], [0.88, 1], [0.95, 0.996], [1, 0.978]]);
  const tailSpan = curve([[0, 0], [0.2, 0.022], [0.45, 0.052], [0.7, 0.081], [0.88, 0.101], [0.95, 0.108], [1, 0.111]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.822 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0445, -0.048, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) - 0.002);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.4 * side, -0.2, -0.9), new Vector3(0, -1, 0), [-0.18, 0.4],
    curve([[0, 0.112], [0.12, 0.136], [0.3, 0.135], [0.65, 0.104], [1, 0.056]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.46, -0.85), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.46],
    curve([[0, 0.084], [0.18, 0.102], [0.45, 0.098], [1, 0.056]]));
  const shoulder = (u: number) => onSkin(0.222 + 0.008 * u, lerp(-0.05, -0.072, u), 0.003);
  const hip = (u: number) => onSkin(0.45 + 0.022 * u, bottom(0.456) + lerp(0.014, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口角の位置。口は鼻先の下に開き、目の前の縁より手前で終わる */
const LIP_END = 0.043;
/** 口の線。下あごが始まるまでは、鼻先の裏の縁のすぐ内側を通す。外へ出すと、開いたときに下あごの先がとげになる */
const cleft = curve([[0, -0.0031], [0.003, -0.0091], [0.0065, -0.0124], [0.0095, -0.0148], [0.0125, -0.0165], [0.025, -0.0208], [LIP_END, -0.0268]], true);

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.96, 0.93],
  eye: { s: 0.077, y: 0.0145, radius: 0.0158 },
  gill: { s: 0.215, y: -0.008, above: 11, apex: 0.112, reach: 0.117, round: 0.005 },
  gillStep: 0.0024,
  // start と fall は、口の線の後ろ半分を延ばした値
  lip: { start: -0.0125, fall: 0.333, end: LIP_END, line: cleft },
  // 底の虫や藻をついばむ口。上あごが斜め下へ伸びる
  jaw: { open: 0.62, joint: [0.077, -0.036], reach: [0.012, 0.006], veil: 0.72, lift: 0.12, throat: 0.009, flare: 0.02, flesh: 0xcf9a86, rim: 0xd8c4ae, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
