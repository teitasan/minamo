import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** イトウの形。写真から測った割合で、体高は体長の約0.17。長く平たい頭に、目の後ろまで裂けた口が付く */

const { lerp } = MathUtils;
const END = 0.89;

/** 下あごの先は、上あごとほぼ並ぶ。頭の上は、鼻先からうなじまでまっすぐ上がる */
const top = curve([
  [0, -0.0046], [0.002, 0.0042], [0.005, 0.0105], [0.011, 0.0185], [0.022, 0.0275], [0.042, 0.0385], [0.074, 0.0505], [0.11, 0.0605], [0.15, 0.069], [0.19, 0.075],
  [0.24, 0.0805], [0.31, 0.085], [0.4, 0.087], [0.48, 0.086], [0.56, 0.0785], [0.64, 0.067], [0.72, 0.055], [0.79, 0.044], [0.835, 0.0385], [0.865, 0.0375], [END, 0.039],
], true);
const bottom = curve([
  [0, -0.0054], [0.0025, -0.0135], [0.008, -0.0215], [0.02, -0.031], [0.04, -0.041], [0.07, -0.051], [0.1, -0.058], [0.15, -0.066], [0.2, -0.0735],
  [0.26, -0.08], [0.34, -0.0855], [0.43, -0.087], [0.51, -0.085], [0.58, -0.079], [0.65, -0.069], [0.72, -0.056], [0.78, -0.0445], [0.83, -0.0385], [0.865, -0.037], [END, -0.038],
], true);
/** 頭は幅が広く、口先は丸い。胴は太い筒形で、尾の付け根で平たくなる */
const width = curve([
  [0, 0], [0.002, 0.0115], [0.008, 0.0205], [0.022, 0.0295], [0.05, 0.0395], [0.08, 0.0455], [0.12, 0.0515], [0.17, 0.0555], [0.23, 0.058], [0.31, 0.059],
  [0.41, 0.058], [0.51, 0.0535], [0.61, 0.0445], [0.7, 0.0335], [0.78, 0.023], [0.83, 0.0155], [0.865, 0.0075], [END, 0.002],
], true);
/** 頭は、一番太い所を高めに置いて上を平たくする */
const widest = curve([[0, -0.005], [0.03, -0.001], [0.08, 0.007], [0.16, 0.008], [0.3, 0.002], [0.5, 0], [END, 0]], true);
/** 側線は、えらの上から浅く下がり、体の真ん中を尾までまっすぐ通る */
const lateral = curve([[0, 0.026], [0.2, 0.027], [0.3, 0.015], [0.42, 0.007], [0.6, 0.003], [END, 0.0005]]);

const PALE = new Color(0xb9b3a4);
const OLIVE = new Color(0x77704f);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x958a5c);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb0a68c;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれは体の真ん中から始まり、前の角が高く、後ろは低い */
  const dorsalAt = (u: number) => 0.472 + 0.113 * u;
  const dorsalTip = curve([[0, 0.107], [0.1, 0.139], [0.24, 0.157], [0.5, 0.136], [0.78, 0.108], [1, 0.092]]);
  const dorsalLean = curve([[0, 0.502], [0.1, 0.536], [0.24, 0.571], [0.5, 0.594], [0.78, 0.607], [1, 0.613]]);
  const analAt = (u: number) => 0.705 + 0.07 * u;
  const analLean = curve([[0, 0.723], [0.12, 0.756], [0.3, 0.787], [0.6, 0.801], [1, 0.806]]);
  const analTip = curve([[0, -0.086], [0.12, -0.112], [0.3, -0.126], [0.6, -0.102], [1, -0.066]]);
  /** あぶらびれは大きく、後ろが丸いへら形。後ろの端は背から離れて浮く */
  const fatAt = (u: number) => 0.755 + 0.036 * u;
  const fatLean = curve([[0, 0.762], [0.2, 0.784], [0.4, 0.806], [0.6, 0.824], [0.8, 0.832], [1, 0.824]]);
  const fatRise = curve([[0, 0.002], [0.2, 0.019], [0.4, 0.0315], [0.6, 0.0335], [0.8, 0.0235], [1, 0.005]]);
  /** 尾びれは幅が広く、真ん中がはっきり切れ込む */
  const tailReach = curve([[0, 0.936], [0.25, 0.944], [0.5, 0.961], [0.75, 0.982], [0.92, 1], [1, 0.989]]);
  const tailSpan = curve([[0, 0], [0.25, 0.025], [0.5, 0.053], [0.75, 0.081], [0.92, 0.1005], [1, 0.106]]);
  return [
    {
      kind: FIN.soft, rays: 13, spines: 0, notch: 0, sweep: 0.008, thickness: 0.0025, tint: OLIVE, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 11, spines: 0, notch: 0, sweep: 0.006, thickness: 0.0025, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.adipose, rays: 5, spines: 0, notch: 0, sweep: 0.002, thickness: 0.0035, tint: ADIPOSE, side: 0,
      base: (u) => along(fatAt(u), top(fatAt(u)) - 0.004), tip: (u) => along(fatLean(u), top(fatLean(u)) + fatRise(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.866 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0365, -0.036, u)),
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
  const pectoral = fan(new Vector3(0.4 * side, -0.24, -0.88), new Vector3(0, -1, 0), [-0.18, 0.36],
    curve([[0, 0.106], [0.12, 0.124], [0.3, 0.123], [0.65, 0.092], [1, 0.05]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.46, -0.86), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.46],
    curve([[0, 0.082], [0.18, 0.1], [0.45, 0.092], [1, 0.05]]));
  const shoulder = (u: number) => onSkin(0.238 + 0.01 * u, lerp(-0.05, -0.066, u), 0.004);
  const hip = (u: number) => onSkin(0.53 + 0.02 * u, bottom(0.538) + lerp(0.013, 0.007, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.003, thickness: 0.002, tint: OLIVE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 10, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口の線の曲がり。先はゆるく、口角へ向かって深く下がる。肌の絵でも同じ値を使う */
export const GAPE = { start: -0.005, fall: 0.17, bend: 1.7 } as const;
const gapeAt = (s: number) => GAPE.start - GAPE.fall * s - GAPE.bend * s * s;
const LIP_END = 0.101;

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.93, 0.93],
  eye: { s: 0.074, y: 0.0215, radius: 0.0145 },
  gill: { s: 0.248, y: -0.012, above: 7, apex: 0.125, reach: 0.102, round: 0.01 },
  gillStep: 0.0028,
  // start と fall は、曲がった口の線の両端を結んだ近い値
  lip: { start: GAPE.start, fall: GAPE.fall + GAPE.bend * LIP_END, end: LIP_END, line: gapeAt },
  // 丈夫なあごに、鋭い歯が並ぶ。口の中は淡い桃色
  jaw: { open: 0.74, joint: [0.13, -0.036], reach: [0.003, 0.001], veil: 0.5, lift: 0.22, throat: 0.018, flare: 0.022, flesh: 0xd3a59a, rim: 0xdfccba, deep: 0x40201d, teeth: { count: 10, length: 0.0062 } },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
