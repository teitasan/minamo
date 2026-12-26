import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ニジマスの形。写真から測った割合で、丸い鼻先と太い胴をもつ、張りのある紡錘形。尾の付け根も太い */

const { lerp } = MathUtils;
const END = 0.866;

const top = curve([
  [0, -0.0032], [0.004, 0.0098], [0.012, 0.0188], [0.028, 0.0302], [0.05, 0.0417], [0.075, 0.0518], [0.1, 0.06], [0.15, 0.0765], [0.2, 0.089], [0.27, 0.1005],
  [0.35, 0.106], [0.43, 0.105], [0.5, 0.0975], [0.58, 0.0845], [0.66, 0.0695], [0.73, 0.056], [0.785, 0.0465], [0.825, 0.0445], [END, 0.0475],
], true);
const bottom = curve([
  [0, -0.0036], [0.004, -0.0135], [0.012, -0.0215], [0.028, -0.033], [0.05, -0.0455], [0.075, -0.0565], [0.1, -0.0655], [0.15, -0.0815], [0.2, -0.0945], [0.27, -0.1075],
  [0.36, -0.1145], [0.45, -0.1125], [0.54, -0.1045], [0.62, -0.0905], [0.68, -0.0735], [0.74, -0.0555], [0.79, -0.0455], [0.825, -0.0435], [END, -0.0465],
], true);
const width = curve([
  [0, 0], [0.004, 0.0125], [0.012, 0.02], [0.028, 0.029], [0.05, 0.0375], [0.075, 0.0445], [0.1, 0.0495], [0.15, 0.0565], [0.2, 0.0605], [0.29, 0.0645],
  [0.4, 0.063], [0.5, 0.056], [0.6, 0.0455], [0.7, 0.0325], [0.78, 0.021], [0.83, 0.012], [END, 0.002],
], true);
const widest = curve([[0, -0.0034], [0.05, -0.002], [0.1, 0], [0.3, 0.002], [0.5, 0.002], [END, 0]], true);
/** 側線は、えらの上の角から浅く下がり、体の真ん中をほぼまっすぐ通る */
const lateral = curve([[0, 0.032], [0.2, 0.0285], [0.3, 0.0195], [0.45, 0.01], [0.6, 0.0045], [END, 0.0005]]);

const PALE = new Color(0xcbb49a);
const DORSAL = new Color(0x767a58);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x70734f);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa09c80;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.432 + 0.136 * u;
  /** 背びれは体の真ん中に立つ、付け根の長い台形。先の角は丸い */
  const dorsalLean = curve([[0, 0.452], [0.12, 0.48], [0.28, 0.514], [0.5, 0.551], [0.75, 0.583], [1, 0.6]]);
  const dorsalTip = curve([[0, 0.142], [0.12, 0.175], [0.28, 0.191], [0.5, 0.178], [0.75, 0.15], [1, 0.12]]);
  const analAt = (u: number) => 0.65 + 0.092 * u;
  const analLean = curve([[0, 0.689], [0.15, 0.713], [0.3, 0.731], [0.55, 0.747], [0.8, 0.758], [1, 0.766]]);
  const analTip = curve([[0, -0.113], [0.15, -0.131], [0.3, -0.137], [0.55, -0.121], [0.8, -0.1], [1, -0.083]]);
  /** あぶらびれ。丸い舌の形で、後ろの端は背から離れて浮く */
  const fatAt = (u: number) => 0.722 + 0.03 * u;
  const fatLean = curve([[0, 0.727], [0.2, 0.737], [0.4, 0.751], [0.6, 0.765], [0.8, 0.774], [1, 0.773]]);
  const fatRise = curve([[0, 0.001], [0.2, 0.015], [0.4, 0.025], [0.6, 0.028], [0.8, 0.023], [1, 0.01]]);
  /** 尾びれは幅が広く、切れ込みが浅い */
  const tailReach = curve([[0, 0.964], [0.25, 0.968], [0.5, 0.978], [0.75, 0.991], [0.9, 1], [1, 0.982]]);
  const tailSpan = curve([[0, 0], [0.25, 0.026], [0.5, 0.054], [0.75, 0.082], [0.92, 0.103], [1, 0.109]]);
  return [
    {
      kind: FIN.soft, rays: 14, spines: 0, notch: 0, sweep: 0.007, thickness: 0.0025, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 12, spines: 0, notch: 0, sweep: 0.006, thickness: 0.0025, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.adipose, rays: 5, spines: 0, notch: 0, sweep: 0.002, thickness: 0.003, tint: ADIPOSE, side: 0,
      base: (u) => along(fatAt(u), top(fatAt(u)) - 0.004), tip: (u) => along(fatLean(u), top(fatLean(u)) + fatRise(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.0035, tint: TAIL, side: 0,
      base: (u) => along(0.846 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0445, -0.0435, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.001);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは低い所から生える。先は丸く、背びれには届かない */
  const pectoral = fan(new Vector3(0.42 * side, -0.26, -0.87), new Vector3(0, -1, 0), [-0.2, 0.42],
    curve([[0, 0.106], [0.14, 0.126], [0.35, 0.124], [0.7, 0.096], [1, 0.054]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.46, -0.85), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.46],
    curve([[0, 0.078], [0.18, 0.095], [0.45, 0.092], [1, 0.054]]));
  const shoulder = (u: number) => onSkin(0.2 + 0.01 * u, lerp(-0.064, -0.078, u), 0.006);
  const hip = (u: number) => onSkin(0.482 + 0.022 * u, bottom(0.49) + lerp(0.014, 0.006, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.002, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 10, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.95],
  eye: { s: 0.074, y: 0.014, radius: 0.0185 },
  gill: { s: 0.214, y: -0.006, above: 9, apex: 0.108, reach: 0.115, round: 0.005 },
  gillStep: 0.0024,
  // 口は、目の後ろの縁の下まで裂ける
  lip: { start: -0.0055, fall: 0.385, end: 0.097 },
  // 下あごが大きく開き、上あごの骨の板が横を支える。口の中は白く、縁に小さな歯が並ぶ
  jaw: { open: 0.7, joint: [0.115, -0.049], reach: [0.004, 0.002], veil: 0.3, lift: 0.2, throat: 0.015, flare: 0.024, flesh: 0xdcc6c0, rim: 0xe9e0d6, deep: 0x2b1716, teeth: { count: 11, length: 0.0034 } },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
