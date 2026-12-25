import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ハスの形。標本の写真から測った割合で、オイカワより細長く、頭とあごが大きい */

const { lerp } = MathUtils;
const END = 0.85;

/** 下あごの先が、上あごより前へ出る。鼻先の段は、その上に上あごがかぶさる所 */
const top = curve([
  [0, -0.005], [0.002, 0.002], [0.005, 0.0055], [0.0085, 0.0075], [0.011, 0.0088], [0.0135, 0.0158], [0.0175, 0.0218], [0.026, 0.0278], [0.043, 0.037], [0.06, 0.044],
  [0.086, 0.0535], [0.142, 0.071], [0.198, 0.083], [0.254, 0.09], [0.31, 0.093], [0.407, 0.093], [0.494, 0.083], [0.589, 0.07], [0.7, 0.054],
  [0.8, 0.0395], [0.83, 0.0365], [END, 0.036],
], true);
const bottom = curve([
  [0, -0.007], [0.003, -0.0145], [0.01, -0.0205], [0.03, -0.033], [0.058, -0.049], [0.086, -0.0605], [0.142, -0.0735], [0.198, -0.0805], [0.254, -0.084],
  [0.33, -0.086], [0.41, -0.086], [0.5, -0.081], [0.572, -0.071], [0.667, -0.048], [0.756, -0.0365], [0.82, -0.0355], [END, -0.037],
], true);
const width = curve([
  [0, 0], [0.004, 0.0085], [0.012, 0.0155], [0.03, 0.0235], [0.06, 0.0325], [0.09, 0.0385], [0.14, 0.0445], [0.2, 0.0485], [0.28, 0.052], [0.36, 0.053],
  [0.46, 0.05], [0.56, 0.042], [0.66, 0.03], [0.75, 0.019], [0.81, 0.0115], [END, 0.002],
], true);
const widest = curve([[0, -0.006], [0.02, -0.004], [0.1, 0], [0.3, 0.002], [0.5, 0.002], [END, -0.001]], true);
/** 側線は、えらの後ろから腹の近くまで大きく下がる */
const lateral = curve([[0, 0.02], [0.19, 0.018], [0.25, 0], [0.34, -0.03], [0.45, -0.041], [0.58, -0.033], [0.7, -0.015], [0.78, -0.004], [END, -0.001]]);

const PALE = new Color(0xc8cab6);
const DORSAL = new Color(0x84866f);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xc2c0a4;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.405 + 0.105 * u;
  const dorsalTip = curve([[0, 0.17], [0.12, 0.208], [0.26, 0.21], [0.6, 0.166], [1, 0.112]]);
  const dorsalLean = curve([[0, 0.468], [0.12, 0.497], [0.26, 0.515], [0.6, 0.548], [1, 0.557]]);
  const analAt = (u: number) => 0.565 + 0.145 * u;
  /** 雄の尻びれは、先が尾の付け根へ向かって大きく張り出す。雌や若い魚では、描くときに縮める */
  const analLean = curve([[0, 0.67], [0.14, 0.752], [0.28, 0.812], [0.44, 0.822], [0.6, 0.812], [0.8, 0.8], [1, 0.785]]);
  const analTip = curve([[0, -0.166], [0.14, -0.196], [0.28, -0.202], [0.44, -0.172], [0.6, -0.136], [0.8, -0.098], [1, -0.066]]);
  /** 尾びれは、上下の先が尖った深い二股。体のわりに大きい */
  const tailReach = curve([[0, 0.904], [0.25, 0.921], [0.5, 0.948], [0.75, 0.979], [0.92, 1], [1, 0.984]]);
  const tailSpan = curve([[0, 0], [0.25, 0.024], [0.5, 0.052], [0.75, 0.08], [0.92, 0.1], [1, 0.104]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 12, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.823 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0345, -0.035, u)),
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
  const pectoral = fan(new Vector3(0.36 * side, -0.14, -0.92), new Vector3(0, -1, 0), [-0.16, 0.34],
    curve([[0, 0.122], [0.12, 0.142], [0.3, 0.142], [0.65, 0.106], [1, 0.056]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.4, -0.88), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.46],
    curve([[0, 0.086], [0.18, 0.106], [0.45, 0.099], [1, 0.054]]));
  const shoulder = (u: number) => onSkin(0.21 + 0.008 * u, lerp(-0.045, -0.063, u), 0.004);
  const hip = (u: number) => onSkin(0.415 + 0.018 * u, bottom(0.42) + lerp(0.012, 0.006, u), 0.003);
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

/** 口角の位置 */
const LIP_END = 0.0795;
/** への字に折れる口の線の高さ。先の切れ込みに下あごの先がはまり、一度上がってから折れて、口角まで深く下がる */
function heAt(s: number): number {
  const x = 0.5 * (s - 0.0275 + Math.sqrt((s - 0.0275) ** 2 + 0.00002));
  return 0.0022 - 0.0088 * Math.exp(-(((s - 0.015) / 0.0062) ** 2)) - 0.62 * x - 4.9 * x * x;
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.9],
  eye: { s: 0.09, y: 0.0285, radius: 0.0208 },
  gill: { s: 0.224, y: -0.008, above: 8, apex: 0.115, reach: 0.098, round: 0.005 },
  gillStep: 0.0024,
  // start と fall は、へ の字の両端を結んだ近い値
  lip: { start: 0.006, fall: 0.63, end: LIP_END, line: heAt },
  // 大きく裂けた口が、横を白い膜にふさがれて丸く開く。歯はない
  jaw: { open: 0.86, joint: [0.1, -0.052], reach: [0.012, 0.004], veil: 0.6, lift: 0.2, throat: 0.014, flare: 0.026, flesh: 0xc9a596, rim: 0xe4dccb, deep: 0x241210 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
