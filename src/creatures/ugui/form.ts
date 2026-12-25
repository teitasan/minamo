import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ウグイの形。標本写真から測った割合で、丸い鼻先から尾まで細長い、流れに強い紡錘形 */

const { lerp } = MathUtils;
const END = 0.846;

/** 頭の上はなだらかで、こぶにならずに背へ続く。一番高いのは背びれのすぐ前 */
const top = curve([
  [0, -0.0032], [0.003, 0.0062], [0.009, 0.0132], [0.025, 0.0232], [0.05, 0.0342], [0.075, 0.043], [0.1, 0.0505], [0.15, 0.067], [0.2, 0.0805], [0.26, 0.0895],
  [0.33, 0.0935], [0.4, 0.0935], [0.46, 0.087], [0.55, 0.0735], [0.65, 0.0595], [0.72, 0.0485], [0.78, 0.0415], [0.815, 0.0415], [END, 0.0435],
], true);
/** 鼻先が下あごにかぶさる。s = 0.009 の段は、下あごの先が始まる所 */
const bottom = curve([
  [0, -0.0034], [0.003, -0.0098], [0.0065, -0.0126], [0.0088, -0.0142], [0.0125, -0.0222], [0.025, -0.0312], [0.05, -0.0435], [0.075, -0.052], [0.1, -0.0595],
  [0.15, -0.0725], [0.2, -0.0825], [0.27, -0.0905], [0.36, -0.0945], [0.45, -0.0925], [0.54, -0.086], [0.6, -0.0745], [0.66, -0.0615], [0.72, -0.0515], [0.78, -0.0455], [0.815, -0.0455], [END, -0.0475],
], true);
const width = curve([
  [0, 0], [0.003, 0.0105], [0.01, 0.0175], [0.025, 0.0262], [0.05, 0.0365], [0.075, 0.0425], [0.12, 0.0495], [0.18, 0.0555], [0.26, 0.0605], [0.35, 0.062],
  [0.45, 0.0585], [0.55, 0.0495], [0.65, 0.0375], [0.74, 0.0245], [0.8, 0.0145], [END, 0.002],
], true);
const widest = curve([[0, -0.0033], [0.05, -0.002], [0.1, -0.001], [0.3, 0.002], [0.5, 0.002], [END, -0.002]], true);
/** 側線は、えらの後ろから浅くたわみ、体の中ほどを尾まで通る。オイカワのように腹へは下がらない */
const lateral = curve([[0, 0.026], [0.18, 0.023], [0.23, 0.013], [0.3, 0.0005], [0.38, -0.0075], [0.48, -0.0095], [0.6, -0.006], [0.72, -0.003], [END, -0.002]]);

const PALE = new Color(0xc99a6a);
const DORSAL = new Color(0x6c6852);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x9a9578;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.418 + 0.088 * u;
  /** 背びれは、付け根が短く、前の角が高い三角 */
  const dorsalTip = curve([[0, 0.148], [0.12, 0.186], [0.26, 0.195], [0.5, 0.174], [0.76, 0.143], [1, 0.11]]);
  const dorsalLean = curve([[0, 0.459], [0.12, 0.482], [0.26, 0.503], [0.5, 0.526], [0.76, 0.54], [1, 0.544]]);
  const analAt = (u: number) => 0.576 + 0.08 * u;
  /** 尻びれは、前の角が長く、縁がわずかに内へ入る。雌雄の差は小さい */
  const analLean = curve([[0, 0.622], [0.14, 0.646], [0.28, 0.66], [0.55, 0.671], [0.8, 0.683], [1, 0.695]]);
  const analTip = curve([[0, -0.134], [0.14, -0.156], [0.28, -0.159], [0.55, -0.128], [0.8, -0.105], [1, -0.09]]);
  /** 尾びれは大きく、二股は中ほどの深さ。先はわずかに丸い */
  const tailReach = curve([[0, 0.917], [0.2, 0.927], [0.45, 0.955], [0.7, 0.983], [0.88, 1], [0.95, 0.997], [1, 0.98]]);
  const tailSpan = curve([[0, 0], [0.2, 0.022], [0.45, 0.053], [0.7, 0.083], [0.88, 0.104], [0.95, 0.111], [1, 0.114]]);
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
      base: (u) => along(0.818 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0405, -0.0445, u)),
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
    curve([[0, 0.112], [0.12, 0.132], [0.3, 0.132], [0.65, 0.102], [1, 0.056]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.46, -0.85), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.46],
    curve([[0, 0.086], [0.18, 0.104], [0.45, 0.099], [1, 0.057]]));
  const shoulder = (u: number) => onSkin(0.207 + 0.008 * u, lerp(-0.044, -0.064, u), 0.003);
  const hip = (u: number) => onSkin(0.41 + 0.02 * u, bottom(0.416) + lerp(0.014, 0.006, u), 0.003);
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
const cleft = curve([[0, -0.0033], [0.003, -0.0084], [0.0065, -0.0112], [0.0095, -0.0136], [0.0125, -0.0153], [0.025, -0.01945], [LIP_END, -0.0254]], true);

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.96, 0.93],
  eye: { s: 0.074, y: 0.0125, radius: 0.0185 },
  gill: { s: 0.2, y: -0.006, above: 13, apex: 0.106, reach: 0.105, round: 0.005 },
  gillStep: 0.0024,
  // start と fall は、口の線の後ろ半分を延ばした値
  lip: { start: -0.0112, fall: 0.33, end: LIP_END, line: cleft },
  // 底の虫をついばむ口。上あごが斜め下へ伸びる
  jaw: { open: 0.62, joint: [0.074, -0.034], reach: [0.012, 0.006], veil: 0.72, lift: 0.12, throat: 0.009, flare: 0.02, flesh: 0xcf9a86, rim: 0xd8c4ae, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
