import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** アマゴの形。写真と論文の計測値から決めた割合で、体高は体長の約0.2。大きな口と、背びれの後ろの小さなあぶらびれをもつ紡錘形 */

const { lerp } = MathUtils;
const END = 0.858;

/** 頭の上はなだらかに上がり、背びれの始まりまで平らに続く */
const top = curve([
  [0, -0.004], [0.003, 0.0072], [0.01, 0.0165], [0.025, 0.0295], [0.05, 0.0445], [0.075, 0.0565], [0.1, 0.0662], [0.15, 0.0812], [0.2, 0.0912], [0.27, 0.0988],
  [0.34, 0.1015], [0.41, 0.1], [0.48, 0.092], [0.55, 0.0805], [0.63, 0.066], [0.7, 0.0548], [0.76, 0.0455], [0.805, 0.0412], [0.835, 0.0425], [END, 0.0455],
], true);
const bottom = curve([
  [0, -0.0044], [0.003, -0.0142], [0.01, -0.0225], [0.025, -0.0335], [0.05, -0.0455], [0.075, -0.0545], [0.1, -0.0628], [0.15, -0.0765], [0.2, -0.0862],
  [0.27, -0.0955], [0.35, -0.1008], [0.43, -0.101], [0.5, -0.0972], [0.57, -0.0888], [0.63, -0.0775], [0.69, -0.0625], [0.75, -0.0478], [0.8, -0.0412], [0.83, -0.0418], [END, -0.0455],
], true);
const width = curve([
  [0, 0], [0.003, 0.0115], [0.01, 0.0195], [0.025, 0.0282], [0.05, 0.0362], [0.075, 0.0408], [0.11, 0.0455], [0.16, 0.051], [0.22, 0.055], [0.3, 0.0572],
  [0.4, 0.0565], [0.5, 0.051], [0.6, 0.0415], [0.7, 0.029], [0.78, 0.0175], [0.83, 0.009], [END, 0.002],
], true);
const widest = curve([[0, -0.0042], [0.05, -0.001], [0.1, 0.001], [0.3, 0.003], [0.5, 0.002], [END, 0]], true);
/** 側線は、えらの上の角からわずかに下がり、体の真ん中をまっすぐ尾まで通る */
const lateral = curve([[0, 0.021], [0.2, 0.0225], [0.3, 0.014], [0.45, 0.005], [0.6, 0.001], [END, 0]]);

const PALE = new Color(0xd9b870);
const DORSAL = new Color(0x77704a);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x726c48);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa89a70;
const TAIL = new Color(TAIL_ROOT);

/** 背びれ、あぶらびれ、尻びれの付け根が続く所 */
export const DORSAL_BASE = [0.418, 0.55] as const;
export const ADIPOSE_BASE = [0.714, 0.748] as const;
export const ANAL_BASE = [0.612, 0.7] as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 背びれは、前の角が高い三角。縁はほぼまっすぐ下りる */
  const dorsalLean = curve([[0, 0.448], [0.1, 0.474], [0.22, 0.5], [0.36, 0.522], [0.58, 0.549], [0.8, 0.571], [1, 0.586]]);
  const dorsalTip = curve([[0, 0.132], [0.1, 0.166], [0.22, 0.188], [0.36, 0.187], [0.58, 0.162], [0.8, 0.135], [1, 0.108]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  const analLean = curve([[0, 0.642], [0.12, 0.669], [0.25, 0.692], [0.45, 0.711], [0.7, 0.727], [1, 0.741]]);
  const analTip = curve([[0, -0.112], [0.12, -0.137], [0.25, -0.149], [0.45, -0.134], [0.7, -0.105], [1, -0.077]]);
  /** あぶらびれ。指の先のような形で、後ろの端は背から離れて浮く */
  const fatAt = (u: number) => lerp(...ADIPOSE_BASE, u);
  const fatLean = curve([[0, 0.72], [0.2, 0.733], [0.4, 0.75], [0.6, 0.766], [0.78, 0.7765], [0.9, 0.7775], [1, 0.767]]);
  const fatRise = curve([[0, 0.002], [0.2, 0.0165], [0.4, 0.026], [0.6, 0.029], [0.78, 0.0225], [0.9, 0.0145], [1, 0.0065]]);
  /** 尾びれは幅が広く、切れ込みは浅い。上下の先は丸い */
  const tailReach = curve([[0, 0.94], [0.25, 0.948], [0.5, 0.965], [0.72, 0.985], [0.86, 0.999], [0.93, 0.997], [1, 0.968]]);
  const tailSpan = curve([[0, 0], [0.25, 0.026], [0.5, 0.054], [0.72, 0.079], [0.86, 0.097], [0.93, 0.106], [1, 0.111]]);
  return [
    {
      kind: FIN.soft, rays: 13, spines: 0, notch: 0, sweep: 0.009, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 13, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.adipose, rays: 5, spines: 0, notch: 0, sweep: 0.002, thickness: 0.003, tint: ADIPOSE, side: 0,
      base: (u) => along(fatAt(u), top(fatAt(u)) - 0.004), tip: (u) => along(fatLean(u), top(fatLean(u)) + fatRise(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.836 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0415, -0.0415, u)),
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
  const pectoral = fan(new Vector3(0.42 * side, -0.24, -0.88), new Vector3(0, -1, 0), [-0.2, 0.42],
    curve([[0, 0.108], [0.12, 0.126], [0.3, 0.127], [0.65, 0.099], [1, 0.056]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.44, -0.86), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.46],
    curve([[0, 0.078], [0.18, 0.096], [0.45, 0.09], [1, 0.052]]));
  const shoulder = (u: number) => onSkin(0.238 + 0.008 * u, lerp(-0.056, -0.073, u), 0.003);
  const hip = (u: number) => onSkin(0.476 + 0.02 * u, bottom(0.48) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口角の位置。口は大きく、目の後ろの縁の下まで裂ける */
export const LIP_END = 0.105;
/** 口の線。両端を結んだ線より、中ほどが LIP_BOW / 4 だけ高い弓なり。肌の絵でも同じ値を使う */
const [LIP_START, LIP_FALL] = [-0.0042, 0.345];
export const LIP_BOW = 0.008;
const cleft = (s: number) => {
  const t = s / LIP_END;
  return LIP_START - LIP_FALL * s + LIP_BOW * t * (1 - t);
};

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.98, 0.94],
  eye: { s: 0.083, y: 0.0165, radius: 0.0225 },
  gill: { s: 0.235, y: -0.008, above: 13, apex: 0.122, reach: 0.112, round: 0.005 },
  gillStep: 0.0024,
  lip: { start: LIP_START, fall: LIP_FALL, end: LIP_END, line: cleft },
  // 流れてくる虫を、大きく開いた口でくわえる。小さな円すいの歯が並ぶ
  jaw: {
    open: 0.74, joint: [0.124, -0.047], reach: [0.005, 0.002], veil: 0.4, lift: 0.17, throat: 0.012, flare: 0.022,
    flesh: 0xd3a596, rim: 0xe6d9c6, deep: 0x2a1311, teeth: { count: 9, length: 0.0032 },
  },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
