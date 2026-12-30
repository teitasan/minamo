import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/**
 * クロダイの形。写真から測った割合で、体高は体長（尾びれの先まで）の約0.36。
 * 背だけが高く弧を描き、腹はまっすぐに近い。口先は、体の真ん中より低い所で前へ尖る
 */

const { lerp } = MathUtils;
const END = 0.845;

const top = curve([
  [0, -0.021], [0.008, -0.009], [0.02, 0.003], [0.05, 0.031], [0.0976, 0.081], [0.145, 0.126], [0.193, 0.161], [0.241, 0.185], [0.289, 0.198],
  [0.337, 0.2025], [0.385, 0.2], [0.432, 0.194], [0.48, 0.184], [0.528, 0.171], [0.576, 0.154], [0.624, 0.13], [0.66, 0.104], [0.7, 0.074], [0.74, 0.056], [0.78, 0.048], [0.81, 0.047], [END, 0.054],
], true);
const bottom = curve([
  [0, -0.029], [0.008, -0.046], [0.02, -0.056], [0.05, -0.077], [0.0976, -0.1], [0.145, -0.114], [0.193, -0.127], [0.241, -0.139], [0.289, -0.147],
  [0.337, -0.152], [0.432, -0.156], [0.528, -0.152], [0.576, -0.143], [0.624, -0.124], [0.66, -0.098], [0.7, -0.069], [0.74, -0.055], [0.78, -0.052], [0.81, -0.055], [END, -0.062],
], true);
const width = curve([
  [0, 0], [0.008, 0.016], [0.02, 0.0245], [0.05, 0.0375], [0.1, 0.053], [0.15, 0.0645], [0.22, 0.073], [0.3, 0.077],
  [0.4, 0.075], [0.5, 0.066], [0.6, 0.051], [0.69, 0.033], [0.76, 0.022], [0.81, 0.013], [END, 0.002],
], true);
const widest = curve([[0, -0.025], [0.05, -0.031], [0.1, -0.028], [0.25, -0.022], [0.45, -0.022], [0.65, -0.01], [END, -0.004]]);
/** 側線は背に沿って高く弧を描き、尾の付け根で中ほどへ下りる */
const lateral = curve([[0, 0.02], [0.15, 0.055], [0.236, 0.088], [0.337, 0.116], [0.432, 0.112], [0.528, 0.09], [0.624, 0.049], [0.72, 0.014], [0.8, 0], [END, -0.004]]);

const COAL = new Color(0x3c4140);
const SMOKE = new Color(0x8a8672);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 棘は3〜4本目が一番長く、後ろへ寝かせぎみに立つ */
  const spinyAt = (u: number) => 0.25 + 0.317 * u;
  const spiny = curve([[0, 0.034], [0.1, 0.06], [0.2, 0.084], [0.3, 0.09], [0.5, 0.083], [0.75, 0.071], [1, 0.062]]);
  const softAt = (u: number) => 0.564 + 0.131 * u;
  const softLean = curve([[0, 0.612], [0.3, 0.668], [0.6, 0.716], [0.85, 0.746], [1, 0.748]]);
  const softTip = curve([[0, 0.22], [0.3, 0.206], [0.6, 0.172], [0.85, 0.132], [1, 0.098]]);
  const analAt = (u: number) => 0.56 + 0.142 * u;
  const analLean = curve([[0, 0.582], [0.1, 0.63], [0.2, 0.655], [0.4, 0.7], [0.7, 0.735], [1, 0.742]]);
  const analTip = curve([[0, -0.178], [0.1, -0.212], [0.2, -0.206], [0.4, -0.182], [0.7, -0.136], [1, -0.098]]);
  /** 尾びれは浅い二又で、上下の先が尖る */
  const tailReach = curve([[0, 0.943], [0.25, 0.949], [0.5, 0.965], [0.75, 0.985], [0.9, 0.998], [1, 1]]);
  const tailSpan = curve([[0, 0], [0.25, 0.031], [0.5, 0.062], [0.75, 0.093], [0.9, 0.112], [1, 0.122]]);
  const anal = (u: number) => along(analLean(u), analTip(u));
  return [
    {
      kind: FIN.spiny, rays: 11, spines: 11, notch: 0.34, sweep: 0.006, thickness: 0.0022, tint: COAL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.005), tip: (u) => along(spinyAt(u) + 0.026 + 0.022 * u, top(spinyAt(u)) + spiny(u)),
    },
    {
      kind: FIN.soft, rays: 12, spines: 0, notch: 0, sweep: 0.008, thickness: 0.003, tint: COAL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.005), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 3, notch: 0.22, sweep: 0.008, thickness: 0.003, tint: COAL, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: anal,
    },
    {
      // しりびれの2本目の棘は、とび抜けて太い。棘の太さは選べないので、もう2本を寄せて束ねる
      kind: FIN.anal, rays: 2, spines: 2, notch: 0, sweep: 0.008, thickness: 0.002, tint: COAL, side: 0,
      base: (u) => along(analAt(0.1) + 0.004 * u - 0.002, bottom(analAt(0.1)) + 0.005), tip: (u) => anal(0.1 + 0.01 * u),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: COAL, side: 0,
      base: (u) => along(0.811 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.046, -0.054, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) - 0.004);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは鎌のように長く、先が肛門の上まで届く */
  const pectoral = fan(new Vector3(0.36 * side, -0.05, -0.93), new Vector3(0, -1, 0), [-0.08, 0.56],
    curve([[0, 0.23], [0.08, 0.27], [0.18, 0.272], [0.35, 0.21], [0.6, 0.135], [1, 0.06]]));
  const pelvic = fan(new Vector3(0.2 * side, -0.5, -0.86), new Vector3(-0.2 * side, 0.4, -1), [-0.16, 0.42],
    curve([[0, 0.125], [0.2, 0.158], [0.45, 0.14], [0.75, 0.105], [1, 0.068]]));
  const shoulder = (u: number) => onSkin(0.256 + 0.008 * u, lerp(-0.022, -0.068, u), 0.003);
  const hip = (u: number) => onSkin(0.29 + 0.024 * u, bottom(0.3) + lerp(0.013, 0.006, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: SMOKE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.1, sweep: 0.006, thickness: 0.0024, tint: COAL, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1.1, 0.88],
  eye: { s: 0.085, y: 0.036, radius: 0.0255 },
  gill: { s: 0.23, y: 0.005, above: 3.6, apex: 0.12, reach: 0.17, round: 0.007 },
  gillStep: 0.0036,
  lip: { start: -0.0296, fall: 0.27, end: 0.058 },
  // 前の犬歯が見えるように、口の横を開けておく。奥の臼歯は、面の数と部品の都合で作らない
  jaw: {
    open: 0.6, joint: [0.092, -0.052], reach: [0.012, 0.005], veil: 0.5, lift: 0.14, throat: 0.013, flare: 0.024,
    flesh: 0xb98a80, rim: 0xc9b6a8, deep: 0x1c0e0c, teeth: { count: 6, length: 0.0054 },
  },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
