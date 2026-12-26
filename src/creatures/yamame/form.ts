import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ヤマメの形。全長15cmの標本写真から測った割合で、体高は体長の0.22。厚みのある、渓流のマスの体つき */

const { lerp } = MathUtils;
const END = 0.858;

/** 鼻先の1点では、背、腹、一番太い高さ、口の線をそろえる */
const top = curve([
  [0, 0.0033], [0.003, 0.0125], [0.01, 0.0205], [0.02, 0.0282], [0.04, 0.04], [0.06, 0.05], [0.09, 0.063], [0.12, 0.074], [0.15, 0.0835], [0.2, 0.095],
  [0.27, 0.1055], [0.34, 0.1095], [0.39, 0.1092], [0.45, 0.1035], [0.52, 0.0905], [0.6, 0.0755], [0.68, 0.0625], [0.74, 0.0515], [0.785, 0.0428], [0.82, 0.0412], [END, 0.0425],
], true);
const bottom = curve([
  [0, 0.0027], [0.003, -0.0082], [0.01, -0.0192], [0.02, -0.0288], [0.04, -0.0425], [0.06, -0.053], [0.09, -0.0645], [0.12, -0.0732], [0.15, -0.0802], [0.2, -0.0902],
  [0.27, -0.1025], [0.35, -0.1092], [0.42, -0.1072], [0.5, -0.0985], [0.56, -0.0905], [0.61, -0.0815], [0.66, -0.0655], [0.71, -0.0512], [0.75, -0.0425], [0.79, -0.039], [0.82, -0.0394], [END, -0.0408],
], true);
const width = curve([
  [0, 0], [0.004, 0.0105], [0.012, 0.018], [0.03, 0.0272], [0.06, 0.0365], [0.09, 0.0425], [0.14, 0.0485], [0.2, 0.054], [0.28, 0.0585], [0.36, 0.0595],
  [0.46, 0.0555], [0.56, 0.0465], [0.65, 0.0355], [0.74, 0.0235], [0.8, 0.0155], [0.835, 0.0085], [END, 0.002],
], true);
const widest = curve([[0, 0.003], [0.05, 0.002], [0.1, 0], [0.3, 0.002], [0.5, 0.002], [END, 0.001]], true);
/** 側線は、えらの上から緩く下り、体の真ん中をまっすぐ尾まで通る */
const lateral = curve([[0, 0.043], [0.2, 0.037], [0.3, 0.0265], [0.42, 0.0155], [0.55, 0.0085], [0.7, 0.006], [END, 0.003]]);

const PALE = new Color(0xc9a878);
const DORSAL = new Color(0x736f4c);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x6d6a45);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xab9f7c;
const TAIL = new Color(TAIL_ROOT);

/** パーマーク。側線にまたがる縦長の小判形で、尾へ向かって小さく丸くなる。値は、中心の位置と高さ、幅と高さの半分 */
export const PARR = [
  [0.232, 0.036, 0.0142, 0.0435], [0.318, 0.0385, 0.016, 0.0425], [0.404, 0.0325, 0.0155, 0.0395], [0.488, 0.026, 0.0145, 0.0365], [0.568, 0.0195, 0.0138, 0.032],
  [0.636, 0.0145, 0.0128, 0.027], [0.7, 0.0105, 0.0124, 0.0225], [0.76, 0.0065, 0.012, 0.0175], [0.815, 0.005, 0.01, 0.0142],
] as const;
/** 腹の側に散る、濃い小さな斑。値は、位置、高さ、大きさ。パーマークの間のものほど大きい */
export const SPOTS = [
  [0.274, -0.0115, 0.0102], [0.359, -0.018, 0.0108], [0.45, -0.0155, 0.0082], [0.526, -0.0245, 0.0092], [0.604, -0.0205, 0.0062], [0.674, -0.0215, 0.0056],
  [0.246, -0.031, 0.0048], [0.312, -0.036, 0.007], [0.331, -0.0265, 0.0036], [0.392, -0.0405, 0.0048], [0.424, -0.03, 0.0044], [0.487, -0.039, 0.0066], [0.569, -0.0425, 0.0046], [0.639, -0.036, 0.0042], [0.729, -0.0185, 0.0044],
  [0.349, -0.056, 0.0036], [0.441, -0.053, 0.0044], [0.462, -0.0615, 0.003], [0.541, -0.059, 0.0034], [0.605, -0.052, 0.0028],
] as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.39 + 0.124 * u;
  const dorsalTip = curve([[0, 0.166], [0.1, 0.192], [0.24, 0.206], [0.5, 0.183], [0.76, 0.15], [1, 0.115]]);
  const dorsalLean = curve([[0, 0.423], [0.1, 0.441], [0.24, 0.464], [0.5, 0.503], [0.76, 0.534], [1, 0.552]]);
  const analAt = (u: number) => 0.611 + 0.09 * u;
  /** 尻びれは、前の角が丸く長く、後ろの縁がまっすぐ切れ上がる */
  const analLean = curve([[0, 0.65], [0.14, 0.674], [0.3, 0.692], [0.55, 0.706], [0.8, 0.717], [1, 0.726]]);
  const analTip = curve([[0, -0.115], [0.14, -0.136], [0.3, -0.142], [0.55, -0.121], [0.8, -0.096], [1, -0.073]]);
  /** あぶらびれ。根元がくびれ、先が丸くふくらんで背から浮く */
  const fatAt = (u: number) => 0.701 + 0.036 * u;
  const fatLean = curve([[0, 0.706], [0.2, 0.721], [0.4, 0.738], [0.6, 0.753], [0.8, 0.762], [1, 0.76]]);
  const fatRise = curve([[0, 0.004], [0.2, 0.021], [0.4, 0.033], [0.6, 0.0365], [0.8, 0.031], [1, 0.0195]]);
  /** 尾びれは幅が広く、切れ込みが浅い */
  const tailReach = curve([[0, 0.945], [0.2, 0.951], [0.45, 0.969], [0.7, 0.988], [0.88, 1], [0.96, 0.996], [1, 0.981]]);
  const tailSpan = curve([[0, 0], [0.2, 0.021], [0.45, 0.05], [0.7, 0.079], [0.88, 0.1], [0.96, 0.109], [1, 0.1125]]);
  return [
    {
      kind: FIN.soft, rays: 14, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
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
      base: (u) => along(0.836 + 0.014 * (1 - (2 * u - 1) ** 2), lerp(0.0395, -0.0378, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.0005);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.4 * side, -0.2, -0.9), new Vector3(0, -1, 0), [-0.2, 0.4],
    curve([[0, 0.106], [0.12, 0.124], [0.3, 0.125], [0.65, 0.098], [1, 0.054]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.46, -0.85), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.46],
    curve([[0, 0.08], [0.18, 0.096], [0.45, 0.091], [1, 0.052]]));
  const shoulder = (u: number) => onSkin(0.206 + 0.009 * u, lerp(-0.054, -0.071, u), 0.003);
  const hip = (u: number) => onSkin(0.452 + 0.022 * u, bottom(0.46) + lerp(0.015, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 10, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口の線。目の後ろの縁の下まで裂け、口角へ向かって下がりが急になる。肌にも同じ線を描く */
export const CLEFT = { start: 0.003, fall: 0.2, bend: 1.9 } as const;

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.95],
  eye: { s: 0.067, y: 0.0225, radius: 0.0192 },
  gill: { s: 0.206, y: 0, above: 10, apex: 0.106, reach: 0.115, round: 0.005 },
  gillStep: 0.0024,
  // start と fall は、曲がった線をまっすぐに近似した値
  lip: { start: 0.0045, fall: 0.38, end: 0.096, line: (s) => CLEFT.start - CLEFT.fall * s - CLEFT.bend * s * s },
  // 流れてくる虫を、大きく開いた口でくわえる。あごには小さな歯が並ぶ
  jaw: { open: 0.66, joint: [0.112, -0.043], reach: [0.005, 0.004], veil: 0.4, lift: 0.17, throat: 0.011, flare: 0.021, flesh: 0xd59f92, rim: 0xe0cfc0, deep: 0x2a100e, teeth: { count: 8, length: 0.0036 } },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
