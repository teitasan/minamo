import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** クサフグの形。写真から測った割合で、前半は樽のように太く、背びれから後ろは急に細い。腹びれはない */

const { lerp } = MathUtils;
const END = 0.815;

/** 口先は短く丸い。目の上からうなじまで盛り上がり、背びれの付け根で落ち込む */
const top = curve([
  [0, 0.004], [0.004, 0.0155], [0.01, 0.0235], [0.02, 0.034], [0.035, 0.0465], [0.055, 0.061], [0.08, 0.075], [0.11, 0.088], [0.15, 0.1015], [0.2, 0.1125],
  [0.28, 0.12], [0.38, 0.1175], [0.47, 0.107], [0.54, 0.0925], [0.6, 0.075], [0.66, 0.0605], [0.72, 0.0495], [0.77, 0.043], [END, 0.0405],
], true);
/** のどから腹まで、袋のように丸くたるみ、しりびれの前で切れ上がる */
const bottom = curve([
  [0, -0.008], [0.004, -0.0185], [0.01, -0.0265], [0.02, -0.036], [0.035, -0.0465], [0.055, -0.0575], [0.08, -0.071], [0.12, -0.0905], [0.17, -0.1095],
  [0.24, -0.1225], [0.32, -0.125], [0.4, -0.1165], [0.47, -0.099], [0.54, -0.0735], [0.6, -0.0545], [0.66, -0.0435], [0.72, -0.0365], [0.77, -0.0335], [END, -0.0325],
], true);
/** 上から見ると、口先は細く、胸びれのあたりで一番太い */
const width = curve([
  [0, 0], [0.004, 0.0165], [0.01, 0.0245], [0.02, 0.0325], [0.035, 0.0435], [0.055, 0.0605], [0.08, 0.0775], [0.12, 0.094], [0.17, 0.1055],
  [0.24, 0.1115], [0.32, 0.1095], [0.4, 0.099], [0.48, 0.0805], [0.56, 0.0565], [0.64, 0.0375], [0.7, 0.0265], [0.75, 0.0185], [0.785, 0.0105], [END, 0.002],
], true);
const widest = curve([[0, -0.002], [0.04, -0.002], [0.1, 0], [0.2, -0.008], [0.35, -0.014], [0.5, -0.004], [0.65, 0.007], [END, 0.004]], true);
/** 水玉の並びの基準にする、体側の真ん中の線 */
const lateral = curve([[0, 0], [0.08, 0.04], [0.16, 0.03], [0.3, 0.012], [0.5, 0.008], [END, 0.004]]);

const DORSAL = new Color(0x4a4128);
const PALE = new Color(0xe2d7b4);
const PECTORAL = new Color(0xc9b06a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb9a76c;
const TAIL = new Color(TAIL_ROOT);
/** 胸びれの付け根。えらの穴は、すぐ前にある */
export const SHOULDER = { s: 0.226, high: 0.032, low: -0.046 } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれとしりびれは、体のずっと後ろで向かい合う。付け根は短く、先は後ろへ流れて丸い */
  const dorsalAt = (u: number) => 0.545 + 0.078 * u;
  const dorsalLean = curve([[0, 0.622], [0.2, 0.668], [0.45, 0.704], [0.7, 0.717], [0.88, 0.708], [1, 0.688]]);
  const dorsalTip = curve([[0, 0.148], [0.2, 0.1565], [0.45, 0.148], [0.7, 0.125], [0.88, 0.1], [1, 0.077]]);
  const analAt = (u: number) => 0.555 + 0.062 * u;
  const analLean = curve([[0, 0.624], [0.2, 0.662], [0.45, 0.692], [0.7, 0.703], [0.88, 0.696], [1, 0.678]]);
  const analTip = curve([[0, -0.127], [0.2, -0.134], [0.45, -0.1245], [0.7, -0.103], [0.88, -0.082], [1, -0.062]]);
  /** 尾びれの後ろの縁は、ほぼまっすぐ */
  const tailReach = curve([[0, 1], [0.5, 0.997], [0.85, 0.986], [1, 0.972]]);
  const tailSpan = curve([[0, 0], [0.5, 0.0395], [0.85, 0.0665], [1, 0.0745]]);
  return [
    {
      kind: FIN.soft, rays: 13, spines: 0, notch: 0, sweep: 0.008, thickness: 0.0024, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.005), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 0, notch: 0, sweep: 0.008, thickness: 0.0024, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 11, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.787 + 0.011 * (1 - (2 * u - 1) ** 2), lerp(0.0395, -0.0315, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.003);
      },
    },
  ];
}

/** 胸びれは短く幅の広いうちわ。水をかいて、体の向きを細かく変える */
function pectoralFin(surface: Surface, side: number): FinPlan {
  const spread = fan(new Vector3(0.6 * side, -0.05, -0.8), new Vector3(0, -1, 0.05), [-0.5, 0.52],
    curve([[0, 0.092], [0.2, 0.112], [0.5, 0.116], [0.8, 0.1], [1, 0.078]]));
  const base = (u: number) => {
    const { s, high, low } = SHOULDER;
    const at = 0.004 * Math.sin(u * Math.PI) + s;
    const skin = surface.at(at, surface.angleAt(at, lerp(high, low, u)));
    return skin.setX((skin.x - 0.004) * side);
  };
  return { kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: PECTORAL, side, base, tip: (u) => base(u).add(spread(u)) };
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 背はやや平たく、腹は袋のように丸い
  round: [0.86, 0.94],
  eye: { s: 0.08, y: 0.041, radius: 0.0225 },
  // えらの穴は胸びれの前の短い切れ目だけで、肌に描く。部品の、のどまで回るえらぶたは使わないので、y を体の下へ外し、開いても赤い帯が出ないようにする
  gill: { s: 0.207, y: -0.25, above: 0, apex: 0.027, reach: 0.15, round: 0.02 },
  gillStep: 0,
  // 口先だけの小さな口
  lip: { start: -0.001, fall: 0.2, end: 0.032 },
  // くちばしのように裂けないよう、関節を目の下に置いて小さく開き、横は膜でふさぐ。縁の色が、板のような白い歯に見える
  jaw: { open: 0.4, joint: [0.082, -0.028], reach: [0.004, 0.002], veil: 0.6, lift: 0.03, throat: 0.01, flare: 0.003, flesh: 0xd9b8a4, rim: 0xefe8d2, deep: 0x2a1510 },
  fins: (surface) => [...medianFins(), pectoralFin(surface, 1), pectoralFin(surface, -1)],
};
