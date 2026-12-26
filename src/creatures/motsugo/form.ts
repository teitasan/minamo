import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** モツゴの形。写真から測った割合で、尖った小さな頭から背が盛り上がり、太い尾の付け根へ続く。別名はクチボソ */

const { lerp } = MathUtils;
const END = 0.835;

/** 下あごの先が一番前へ出る。s = 0.01 の段は、その上に上あごがかぶさる所。目の上はほぼまっすぐで、うなじから背が盛り上がる */
const top = curve([
  [0, 0.001], [0.003, 0.0052], [0.0065, 0.0076], [0.0095, 0.009], [0.0125, 0.0165], [0.0175, 0.0198], [0.03, 0.0247], [0.05, 0.0318], [0.088, 0.0455], [0.13, 0.0603],
  [0.18, 0.0785], [0.24, 0.0955], [0.3, 0.1055], [0.37, 0.11], [0.42, 0.1085], [0.5, 0.0955], [0.57, 0.082], [0.65, 0.068], [0.73, 0.0575], [0.8, 0.0525], [END, 0.052],
], true);
const bottom = curve([
  [0, -0.002], [0.003, -0.0085], [0.012, -0.0165], [0.03, -0.0285], [0.05, -0.0395], [0.088, -0.0555], [0.13, -0.0695], [0.18, -0.0825], [0.24, -0.0925],
  [0.32, -0.098], [0.41, -0.0975], [0.5, -0.088], [0.58, -0.0725], [0.65, -0.056], [0.72, -0.0445], [0.78, -0.04], [0.815, -0.0395], [END, -0.04],
], true);
/** 口先は細いが、口は横に開くので先は平たい */
const width = curve([
  [0, 0], [0.003, 0.0098], [0.01, 0.0146], [0.02, 0.0184], [0.04, 0.025], [0.07, 0.034], [0.1, 0.0405], [0.15, 0.048], [0.22, 0.0545],
  [0.32, 0.0575], [0.42, 0.055], [0.54, 0.0465], [0.65, 0.036], [0.74, 0.0245], [0.8, 0.0135], [END, 0.002],
], true);
const widest = curve([[0, -0.001], [0.02, -0.001], [0.1, 0], [0.3, 0.004], [0.5, 0.004], [END, 0.006]], true);
/** 側線は、ほぼまっすぐ尾まで通る */
const lateral = curve([[0, 0.012], [0.2, 0.008], [0.3, 0.004], [0.42, 0.006], [0.55, 0.008], [0.7, 0.008], [END, 0.007]]);

const PALE = new Color(0xaca680);
const DORSAL = new Color(0x84816a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xbdb58a;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.408 + 0.127 * u;
  /** 背びれは、先の丸い大きな扇 */
  const dorsalTip = curve([[0, 0.166], [0.1, 0.197], [0.25, 0.209], [0.5, 0.198], [0.75, 0.168], [1, 0.124]]);
  const dorsalLean = curve([[0, 0.463], [0.1, 0.489], [0.25, 0.517], [0.5, 0.548], [0.75, 0.566], [1, 0.569]]);
  const analAt = (u: number) => 0.592 + 0.08 * u;
  /** 尻びれは小さい。オイカワやカワムツのように、雄だけ長く伸びることはない */
  const analLean = curve([[0, 0.622], [0.15, 0.646], [0.4, 0.683], [0.7, 0.712], [1, 0.72]]);
  const analTip = curve([[0, -0.118], [0.15, -0.14], [0.4, -0.148], [0.7, -0.131], [1, -0.093]]);
  /** 尾びれの切れ込みは浅く、上下の葉は幅が広くて先が丸い */
  const tailReach = curve([[0, 0.925], [0.25, 0.938], [0.5, 0.962], [0.72, 0.986], [0.86, 0.998], [0.93, 1], [1, 0.98]]);
  const tailSpan = curve([[0, 0], [0.25, 0.029], [0.5, 0.06], [0.72, 0.087], [0.86, 0.104], [0.93, 0.112], [1, 0.116]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.807 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0505, -0.038, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.006);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.42 * side, -0.18, -0.9), new Vector3(0, -1, 0), [-0.2, 0.4],
    curve([[0, 0.112], [0.12, 0.138], [0.3, 0.142], [0.65, 0.114], [1, 0.064]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.46, -0.85), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.48],
    curve([[0, 0.1], [0.18, 0.122], [0.45, 0.118], [1, 0.068]]));
  const shoulder = (u: number) => onSkin(0.212 + 0.008 * u, lerp(-0.052, -0.072, u), 0.003);
  const hip = (u: number) => onSkin(0.41 + 0.02 * u, bottom(0.418) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口角の位置 */
const LIP_END = 0.027;
/** 口は上を向き、鼻先の上の縁から口角へ急に下りる。前の端は、上あごの段の手前 */
const cleft = curve([[0, 0.00014], [0.003, 0.0024], [0.0065, 0.0038], [0.0092, 0.0042], [0.012, 0.0015], [0.018, -0.0055], [LIP_END, -0.0145]]);

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.98, 0.94],
  eye: { s: 0.086, y: 0.0055, radius: 0.0245 },
  gill: { s: 0.204, y: 0, above: 8, apex: 0.114, reach: 0.112, round: 0.005 },
  gillStep: 0.0022,
  // start と fall は、口の線の後ろ半分を延ばした値
  lip: { start: 0.0145, fall: 1.08, end: LIP_END, line: cleft },
  // 小さな口が、上と前へ向けて短い筒になる。歯はない
  jaw: { open: 0.68, joint: [0.062, -0.028], reach: [0.007, 0], veil: 0.62, lift: 0.1, throat: 0.008, flare: 0.02, flesh: 0xc79a8c, rim: 0xb8ae9a, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
