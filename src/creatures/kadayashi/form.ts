import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** カダヤシの形。写真から測った割合で、仔を抱えた雌の姿。腹が前寄りで丸く張り、尻びれの前で急に細る */

const { lerp } = MathUtils;
const END = 0.815;

/** 口先から背びれの前まで、ゆるく上がり続ける。上あごの先は、下あごの先より少し後ろ */
const top = curve([
  [0, 0.0065], [0.003, 0.0095], [0.007, 0.0175], [0.012, 0.0205], [0.02, 0.0225], [0.05, 0.0315], [0.1, 0.045], [0.15, 0.0545], [0.19, 0.0605], [0.25, 0.0685],
  [0.31, 0.0755], [0.4, 0.082], [0.5, 0.0835], [0.545, 0.0815], [0.6, 0.0735], [0.664, 0.0615], [0.72, 0.0535], [0.77, 0.0505], [END, 0.053],
], true);
const bottom = curve([
  [0, -0.0015], [0.004, -0.0095], [0.02, -0.0235], [0.05, -0.0435], [0.1, -0.0665], [0.15, -0.085], [0.2, -0.104], [0.26, -0.1265], [0.32, -0.1395],
  [0.38, -0.1385], [0.43, -0.1235], [0.47, -0.1], [0.51, -0.079], [0.56, -0.0625], [0.62, -0.0535], [0.7, -0.049], [0.77, -0.048], [END, -0.0505],
], true);
/** 上から見ると、平たい頭がそのまま胴へ続き、腹で一番太い */
const width = curve([
  [0, 0], [0.003, 0.016], [0.01, 0.0275], [0.03, 0.0425], [0.06, 0.0515], [0.1, 0.0585], [0.14, 0.0665], [0.19, 0.0735], [0.27, 0.0795], [0.35, 0.0775],
  [0.44, 0.0645], [0.52, 0.0505], [0.62, 0.0375], [0.72, 0.026], [0.78, 0.0145], [END, 0.002],
], true);
/** 口先では口の線（lip）の所が一番広く、腹ではふくらみに合わせて下がる */
const widest = curve([[0, 0.005], [0.003, 0.004], [0.03, -0.004], [0.1, -0.008], [0.2, -0.024], [0.32, -0.044], [0.42, -0.032], [0.52, -0.004], [0.65, 0.003], [END, 0.002]], true);
/** 側線はない。うろこの並びの基準にする、体の中ほどの線 */
export const MIDLINE = 0.004;
const lateral = curve([[0, 0.008], [0.12, 0.008], [0.3, MIDLINE], [END, MIDLINE]]);

const PALE = new Color(0xb9bfb4);
const DORSAL = new Color(0x7f8478);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa9aa98;
const TAIL = new Color(TAIL_ROOT);
/** 尻びれと背びれの付け根。尻びれは短く、背びれより前から始まる（メダカの尻びれは長い） */
export const ANAL = [0.49, 0.582] as const;
export const DORSAL_BASE = [0.548, 0.655] as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 背びれは丸い扇 */
  const dorsalLean = curve([[0, 0.594], [0.18, 0.628], [0.42, 0.668], [0.7, 0.7], [0.9, 0.714], [1, 0.714]]);
  const dorsalTip = curve([[0, 0.139], [0.18, 0.159], [0.42, 0.158], [0.7, 0.139], [0.9, 0.111], [1, 0.091]]);
  const analAt = (u: number) => lerp(...ANAL, u);
  /** 雌の尻びれは、前の条が長く、先のとがった短い三角 */
  const analLean = curve([[0, 0.518], [0.16, 0.553], [0.36, 0.592], [0.62, 0.628], [0.86, 0.647], [1, 0.65]]);
  const analTip = curve([[0, -0.151], [0.16, -0.191], [0.36, -0.189], [0.62, -0.155], [0.86, -0.121], [1, -0.099]]);
  /** 尾びれは、後ろの縁が丸いうちわ（メダカは縁がまっすぐ） */
  const tailReach = curve([[0, 1], [0.3, 0.996], [0.55, 0.981], [0.78, 0.951], [0.92, 0.918], [1, 0.886]]);
  const tailSpan = curve([[0, 0], [0.3, 0.037], [0.55, 0.066], [0.78, 0.089], [0.92, 0.0975], [1, 0.0965]]);
  return [
    {
      kind: FIN.soft, rays: 8, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.782 + 0.016 * (1 - (2 * u - 1) ** 2), lerp(0.0495, -0.047, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.002);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.5 * side, 0.08, -0.86), new Vector3(0, -1, 0), [-0.28, 0.46],
    curve([[0, 0.112], [0.15, 0.134], [0.35, 0.134], [0.7, 0.102], [1, 0.062]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.3, -0.92), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.44],
    curve([[0, 0.054], [0.25, 0.068], [0.55, 0.06], [1, 0.034]]));
  const shoulder = (u: number) => onSkin(0.24 + 0.008 * u, lerp(-0.002, -0.034, u), 0.003);
  const hip = (u: number) => onSkin(0.4 + 0.014 * u, bottom(0.407) + lerp(0.013, 0.007, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 12, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 頭から背は平たく、腹は丸い
  round: [0.87, 1],
  eye: { s: 0.097, y: -0.001, radius: 0.0335 },
  gill: { s: 0.208, y: -0.02, above: 9, apex: 0.122, reach: 0.12, round: 0.006 },
  gillStep: 0.002,
  // 口は上向きで、下あごの先が上あごより前へ出る
  lip: { start: 0.005, fall: 0.32, end: 0.035 },
  jaw: { open: 0.52, joint: [0.07, -0.02], reach: [0.009, 0], veil: 0.76, lift: 0.1, throat: 0.007, flare: 0.018, flesh: 0xcfa79a, rim: 0xc3bfae, deep: 0x1c100e },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
