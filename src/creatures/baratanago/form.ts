import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** タイリクバラタナゴの形。写真から測った割合で、体高は体長（尾びれの先まで）の約0.34。頭の後ろで背が急に盛り上がり、ひし形に近い */

const { lerp } = MathUtils;
const END = 0.835;

/** 小さな頭の後ろでいったんくぼみ、うなじから背びれの前まで盛り上がる */
const top = curve([
  [0, 0.002], [0.005, 0.011], [0.012, 0.0165], [0.025, 0.0235], [0.045, 0.033], [0.067, 0.043], [0.105, 0.061], [0.14, 0.084], [0.175, 0.109], [0.225, 0.138],
  [0.3, 0.161], [0.37, 0.167], [0.435, 0.158], [0.507, 0.133], [0.59, 0.097], [0.67, 0.067], [0.74, 0.049], [0.79, 0.043], [END, 0.045],
], true);
const bottom = curve([
  [0, -0.004], [0.005, -0.013], [0.012, -0.0205], [0.025, -0.032], [0.057, -0.058], [0.105, -0.093], [0.16, -0.124], [0.214, -0.148], [0.277, -0.166],
  [0.34, -0.172], [0.42, -0.169], [0.476, -0.157], [0.528, -0.132], [0.58, -0.103], [0.625, -0.081], [0.675, -0.064], [0.74, -0.052], [0.79, -0.047], [END, -0.049],
], true);
const width = curve([
  [0, 0], [0.006, 0.0115], [0.02, 0.021], [0.045, 0.031], [0.08, 0.039], [0.13, 0.045], [0.2, 0.051], [0.3, 0.055],
  [0.4, 0.053], [0.5, 0.044], [0.6, 0.032], [0.69, 0.022], [0.76, 0.015], [0.81, 0.009], [END, 0.002],
], true);
const widest = curve([[0, -0.002], [0.05, -0.006], [0.12, -0.012], [0.3, -0.014], [0.5, -0.008], [0.7, 0], [END, -0.001]], true);
/** 側線はえらの近くの数枚で終わる。うろこの並びの基準として、体の真ん中を尾まで通す */
const lateral = curve([[0, 0.016], [0.18, 0.014], [0.3, 0.004], [0.45, 0.002], [0.6, 0.002], [0.75, -0.002], [END, -0.002]]);

const DUSK = new Color(0x8a8468);
const PALE = new Color(0xc4b3a4);
const AMBER = new Color(0xc79f78);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xd8cbaa;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれは背のいちばん高い所から始まり、付け根が長い。先の縁は丸くふくらむ */
  const dorsalAt = (u: number) => lerp(0.378, 0.592, u);
  const dorsalLean = curve([[0, 0.408], [0.1, 0.44], [0.2, 0.478], [0.4, 0.562], [0.6, 0.64], [0.8, 0.703], [1, 0.735]]);
  const dorsalTip = curve([[0, 0.224], [0.1, 0.257], [0.2, 0.266], [0.4, 0.243], [0.6, 0.203], [0.8, 0.162], [1, 0.128]]);
  const analAt = (u: number) => lerp(0.455, 0.628, u);
  const analLean = curve([[0, 0.468], [0.1, 0.487], [0.25, 0.528], [0.45, 0.59], [0.7, 0.662], [1, 0.712]]);
  const analTip = curve([[0, -0.21], [0.1, -0.245], [0.25, -0.268], [0.45, -0.238], [0.7, -0.172], [1, -0.103]]);
  /** 尾びれは深めの二股で、先は丸い */
  const tailReach = curve([[0, 0.914], [0.25, 0.926], [0.5, 0.955], [0.75, 0.985], [0.9, 1], [1, 0.976]]);
  const tailSpan = curve([[0, 0], [0.25, 0.034], [0.5, 0.066], [0.75, 0.102], [0.9, 0.127], [1, 0.135]]);
  return [
    {
      kind: FIN.soft, rays: 14, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: DUSK, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 14, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.806 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.041, -0.045, u)),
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
  const pectoral = fan(new Vector3(0.36 * side, -0.12, -0.93), new Vector3(0, -1, 0), [-0.14, 0.4],
    curve([[0, 0.096], [0.12, 0.117], [0.3, 0.119], [0.65, 0.09], [1, 0.048]]));
  const pelvic = fan(new Vector3(0.2 * side, -0.62, -0.76), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.5],
    curve([[0, 0.082], [0.18, 0.1], [0.5, 0.094], [1, 0.052]]));
  const shoulder = (u: number) => onSkin(0.187 + 0.008 * u, lerp(-0.074, -0.093, u), 0.003);
  const hip = (u: number) => onSkin(0.33 + 0.018 * u, bottom(0.34) + lerp(0.013, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 12, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.95],
  eye: { s: 0.075, y: -0.002, radius: 0.0265 },
  gill: { s: 0.18, y: -0.022, above: 6, apex: 0.088, reach: 0.125, round: 0.005 },
  gillStep: 0.0022,
  // 小さな口が、鼻先のすぐ下で、わずかに下を向いて開く
  lip: { start: -0.003, fall: 0.5, end: 0.032 },
  jaw: { open: 0.52, joint: [0.062, -0.034], reach: [0.014, 0.006], veil: 0.84, lift: 0.1, throat: 0.008, flare: 0.018, flesh: 0xcf9d90, rim: 0xd9cab4, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
