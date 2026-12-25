import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** カムルチーの形。写真から測った割合で、体は太い筒形、頭は上下に平たい */

const { lerp } = MathUtils;
const END = 0.868;

/** 下あごが上あごより前へ出るので、口先で背の線に小さな段を付ける */
const top = curve([
  [0, -0.006], [0.004, 0], [0.009, 0.004], [0.014, 0.013], [0.024, 0.021], [0.038, 0.028], [0.055, 0.034], [0.09, 0.043], [0.14, 0.054], [0.2, 0.066],
  [0.27, 0.075], [0.36, 0.079], [0.48, 0.078], [0.6, 0.071], [0.7, 0.061], [0.78, 0.05], [0.83, 0.044], [END, 0.042],
], true);
const bottom = curve([
  [0, -0.0085], [0.004, -0.0155], [0.012, -0.0235], [0.03, -0.0335], [0.055, -0.043], [0.09, -0.053], [0.14, -0.064], [0.2, -0.072],
  [0.28, -0.077], [0.4, -0.078], [0.47, -0.075], [0.6, -0.065], [0.7, -0.055], [0.78, -0.047], [0.83, -0.043], [END, -0.041],
], true);
const width = curve([
  [0, 0], [0.004, 0.015], [0.012, 0.026], [0.03, 0.038], [0.05, 0.044], [0.08, 0.05], [0.13, 0.058], [0.2, 0.065], [0.27, 0.068],
  [0.36, 0.067], [0.48, 0.061], [0.6, 0.051], [0.7, 0.04], [0.77, 0.031], [0.8, 0.025], [0.82, 0.019], [0.84, 0.0115], [0.856, 0.006], [END, 0.002],
], true);
/** 頭は、一番太い所を高めに置いて上を平たくする */
const widest = curve([[0, -0.008], [0.02, -0.004], [0.05, 0.004], [0.12, 0.008], [0.25, 0.004], [0.5, 0], [END, 0]], true);
/** 側線は、尻びれの始まる手前で、うろこ2枚分ほど下がる */
const lateral = curve([[0, 0.012], [0.12, 0.022], [0.27, 0.026], [0.4, 0.024], [0.5, 0.01], [0.62, 0.005], [END, 0.001]]);

const DORSAL = new Color(0x5b5238);
const ANAL = new Color(0x4a4536);
const PECTORAL = new Color(0x4c4431);
const PELVIC = new Color(0xb0a37d);
const NOSE = new Color(0x6d6440);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x3a3424;
const TAIL = new Color(TAIL_ROOT);
/** 鼻の管。ひれの部品で作るので、腹びれの仲間として小さく動き、色だけを塗り分ける */
export const NOSTRIL = 4.3;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** ひれの線を先に刻んでおき、間はまっすぐつなぐ。条が多く、頂点ごとに体の表面から求め直すと、準備に時間がかかる */
function traced(line: (u: number) => Vector3, steps: number): (u: number) => Vector3 {
  const points = Array.from({ length: steps + 1 }, (_, i) => line(i / steps));
  return (u) => {
    const i = Math.min(steps - 1, Math.floor(u * steps));
    return points[i]!.clone().lerp(points[i + 1]!, u * steps - i);
  };
}

/** 背びれは約50本、尻びれは約33本の軟条だけ。面を増やさないよう、ここでは1本おきに張り、間の条は描いて足す */
function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.312 + 0.513 * u;
  const dorsalTall = curve([[0, 0.012], [0.03, 0.026], [0.08, 0.038], [0.18, 0.048], [0.5, 0.053], [0.78, 0.061], [0.92, 0.066], [0.97, 0.06], [1, 0.044]]);
  const dorsalLean = curve([[0, 0.014], [0.1, 0.028], [0.5, 0.034], [0.8, 0.044], [0.93, 0.056], [1, 0.057]]);
  const analAt = (u: number) => 0.468 + 0.334 * u;
  const analTall = curve([[0, 0.014], [0.07, 0.033], [0.2, 0.042], [0.6, 0.046], [0.88, 0.05], [0.96, 0.045], [1, 0.032]]);
  const analLean = curve([[0, 0.014], [0.2, 0.03], [0.6, 0.037], [0.9, 0.05], [1, 0.05]]);
  /** 尾びれは、切れ込みのない丸いうちわ形 */
  const tailReach = curve([[0, 1], [0.3, 0.996], [0.55, 0.981], [0.8, 0.948], [0.92, 0.922], [1, 0.9]]);
  const tailSpan = curve([[0, 0], [0.3, 0.023], [0.55, 0.043], [0.8, 0.059], [0.92, 0.0615], [1, 0.058]]);
  return [
    {
      kind: FIN.soft, rays: 26, spines: 0, notch: 0, sweep: 0.004, thickness: 0.003, tint: DORSAL, side: 0,
      base: traced((u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), 75),
      tip: traced((u) => along(dorsalAt(u) + dorsalLean(u), top(dorsalAt(u)) + dorsalTall(u)), 75),
    },
    {
      kind: FIN.anal, rays: 17, spines: 0, notch: 0, sweep: 0.004, thickness: 0.003, tint: ANAL, side: 0,
      base: traced((u) => along(analAt(u), bottom(analAt(u)) + 0.004), 48),
      tip: traced((u) => along(analAt(u) + analLean(u), bottom(analAt(u)) - analTall(u)), 48),
    },
    {
      kind: FIN.tail, rays: 14, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: TAIL, side: 0,
      base: (u) => along(0.838 + 0.014 * (1 - (2 * u - 1) ** 2), lerp(0.041, -0.04, u)),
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
  /** 胸びれは、大きく丸いうちわ */
  const pectoral = fan(new Vector3(0.62 * side, -0.2, -0.76), new Vector3(0, -1, 0.1), [-0.5, 0.62],
    curve([[0, 0.088], [0.2, 0.118], [0.42, 0.128], [0.7, 0.114], [1, 0.07]]));
  const pelvic = fan(new Vector3(0.34 * side, -0.5, -0.8), new Vector3(-0.3 * side, 0.2, -1), [-0.24, 0.42],
    curve([[0, 0.06], [0.25, 0.074], [0.6, 0.07], [1, 0.042]]));
  const shoulder = traced((u) => onSkin(0.281 + 0.006 * u, lerp(-0.004, -0.036, u), 0.004), 8);
  const hip = traced((u) => onSkin(0.338 + 0.02 * u, bottom(0.345) + lerp(0.013, 0.007, u), 0.004), 8);
  // 前の鼻の穴は、上唇のすぐ上から突き出た短い管になっている
  const root = onSkin(0.021, 0.011, 0.002);
  const [out, up] = [new Vector3(0.45 * side, 0.55, 0.7).normalize(), new Vector3()];
  const aside = new Vector3(0, 1, 0).cross(out).normalize();
  up.crossVectors(out, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2;
    return root.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(up, Math.sin(turn) * radius).addScaledVector(out, reach);
  };
  return [
    {
      kind: FIN.pectoral, rays: 16, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0035, tint: PECTORAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0025, tint: PELVIC, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: NOSTRIL, rays: 3, spines: 0, notch: 0, sweep: 0, thickness: 0.0004, tint: NOSE, side,
      base: (u) => around(u, 0.0026, 0), tip: (u) => around(u, 0.0018, 0.0075),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.9, 0.9],
  eye: { s: 0.052, y: 0.02, radius: 0.0145 },
  gill: { s: 0.264, y: 0.004, above: 9, apex: 0.15, reach: 0.118, round: 0.016 },
  gillStep: 0.003,
  lip: { start: 0.0025, fall: 0.36, end: 0.084 },
  // 突き出さない丈夫なあごに、円すいの歯が並ぶ。口の中は淡い
  jaw: { open: 0.8, joint: [0.112, -0.036], reach: [0.002, 0], veil: 0.24, lift: 0.24, throat: 0.018, flare: 0.026, flesh: 0xd0a99c, rim: 0xdac2ae, deep: 0x4a2723, teeth: { count: 9, length: 0.0085 } },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
