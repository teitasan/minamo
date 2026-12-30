import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** オショロコマの形。真横の写真2枚に目盛りを重ねて測った割合。イワナより頭が大きく、背びれと尻びれが後ろに寄る */

const { lerp } = MathUtils;
const END = 0.885;

/** 口の線。先はゆるく、奥ほど急に下がる。y = start - fall * s - sag * s * s で、肌の絵でも同じ式を使う */
export const CLEFT = { start: -0.0065, fall: 0.24, sag: 1.7, end: 0.098 } as const;
const cleft = (s: number) => CLEFT.start - CLEFT.fall * s - CLEFT.sag * s * s;

/** 頭の上はなだらかで、背びれの前まで緩く上がる。口先は丸く、下あごより前へかぶさる */
const top = curve([
  [0, CLEFT.start + 0.0006], [0.004, 0.0072], [0.01, 0.0158], [0.025, 0.0272], [0.05, 0.0392], [0.075, 0.0484], [0.1, 0.0566], [0.15, 0.0712], [0.2, 0.083],
  [0.3, 0.0978], [0.38, 0.1032], [0.43, 0.1026], [0.5, 0.0962], [0.58, 0.0852], [0.66, 0.073], [0.73, 0.0606], [0.8, 0.0484], [0.85, 0.0432], [END, 0.0448],
], true);
const bottom = curve([
  [0, CLEFT.start - 0.0006], [0.004, -0.0142], [0.01, -0.0212], [0.025, -0.0318], [0.05, -0.0446], [0.075, -0.0546], [0.1, -0.0626], [0.15, -0.0736], [0.2, -0.0816],
  [0.3, -0.092], [0.4, -0.0946], [0.5, -0.0892], [0.58, -0.0796], [0.65, -0.068], [0.7, -0.0572], [0.76, -0.0464], [0.8, -0.0424], [0.85, -0.0408], [END, -0.043],
], true);
const width = curve([
  [0, 0], [0.004, 0.0135], [0.01, 0.0208], [0.025, 0.0305], [0.05, 0.0402], [0.075, 0.0458], [0.12, 0.0515], [0.2, 0.0568], [0.3, 0.06], [0.4, 0.0596],
  [0.5, 0.0552], [0.6, 0.0466], [0.7, 0.0346], [0.77, 0.0252], [0.83, 0.0168], [0.863, 0.009], [END, 0.002],
], true);
const widest = curve([[0, CLEFT.start], [0.05, -0.004], [0.12, -0.003], [0.3, -0.002], [0.55, -0.002], [END, -0.001]], true);
/** 側線は、えらの上の角から体の真ん中を、ほぼまっすぐ通る */
const lateral = curve([[0, 0.024], [0.2, 0.022], [0.35, 0.013], [0.5, 0.006], [0.7, 0], [END, -0.001]]);

/** 対のひれと尻びれの付け根の色 */
const LOW = new Color(0xc98a44);
const DORSAL = new Color(0x4e5240);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x565840);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x6f6c52;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(0.43, 0.578, u);
  const dorsalTip = curve([[0, 0.142], [0.1, 0.176], [0.2, 0.195], [0.3, 0.197], [0.55, 0.165], [0.8, 0.13], [1, 0.1]]);
  const dorsalLean = curve([[0, 0.476], [0.1, 0.512], [0.2, 0.54], [0.3, 0.554], [0.55, 0.573], [0.8, 0.588], [1, 0.598]]);
  const analAt = (u: number) => lerp(0.668, 0.77, u);
  /** 一番前の条がひれの角まで届き、白い縁になる */
  const analTip = curve([[0, -0.144], [0.1, -0.15], [0.22, -0.149], [0.4, -0.136], [0.7, -0.105], [1, -0.075]]);
  const analLean = curve([[0, 0.768], [0.1, 0.785], [0.22, 0.795], [0.4, 0.8], [0.7, 0.802], [1, 0.8]]);
  /** あぶらびれ。小さな丸い山の形で、後ろの端は背から離れて浮く */
  const fatAt = (u: number) => lerp(0.755, 0.789, u);
  const fatLean = curve([[0, 0.758], [0.2, 0.77], [0.4, 0.785], [0.6, 0.801], [0.8, 0.813], [1, 0.811]]);
  const fatRise = curve([[0, 0.001], [0.2, 0.012], [0.4, 0.0205], [0.6, 0.0235], [0.8, 0.019], [1, 0.008]]);
  /** 尾びれは大きく、切れ込みが浅い */
  const tailReach = curve([[0, 0.962], [0.25, 0.966], [0.5, 0.977], [0.75, 0.991], [0.92, 1], [1, 0.988]]);
  const tailSpan = curve([[0, 0], [0.25, 0.027], [0.5, 0.056], [0.75, 0.085], [0.92, 0.104], [1, 0.109]]);
  return [
    {
      kind: FIN.soft, rays: 13, spines: 0, notch: 0, sweep: 0.008, thickness: 0.0025, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 12, spines: 0, notch: 0, sweep: 0.006, thickness: 0.0025, tint: LOW, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.adipose, rays: 5, spines: 0, notch: 0, sweep: 0.002, thickness: 0.0035, tint: ADIPOSE, side: 0,
      base: (u) => along(fatAt(u), top(fatAt(u)) - 0.004), tip: (u) => along(fatLean(u), top(fatLean(u)) + fatRise(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.0035, tint: TAIL, side: 0,
      base: (u) => along(0.858 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0425, -0.041, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) - 0.001);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは、水底に体を預けられる大きなうちわ */
  const pectoral = fan(new Vector3(0.5 * side, -0.3, -0.84), new Vector3(0, -1, 0.1), [-0.24, 0.44],
    curve([[0, 0.114], [0.12, 0.136], [0.3, 0.138], [0.65, 0.112], [1, 0.064]]));
  const pelvic = fan(new Vector3(0.32 * side, -0.46, -0.84), new Vector3(-0.2 * side, 0.3, -1), [-0.22, 0.46],
    curve([[0, 0.094], [0.18, 0.108], [0.45, 0.101], [1, 0.06]]));
  const shoulder = (u: number) => onSkin(0.228 + 0.01 * u, lerp(-0.052, -0.07, u), 0.004);
  const hip = (u: number) => onSkin(0.498 + 0.03 * u, bottom(0.51) + lerp(0.015, 0.007, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.002, tint: LOW, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: LOW, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.96, 0.94],
  eye: { s: 0.072, y: 0.0075, radius: 0.0172 },
  gill: { s: 0.222, y: -0.004, above: 8, apex: 0.09, reach: 0.112, round: 0.006 },
  gillStep: 0.0024,
  lip: { start: CLEFT.start, fall: CLEFT.fall, end: CLEFT.end, line: cleft },
  // 目の後ろまで裂けたあごで、流れてくる虫をくわえる。あごの縁に、細かい歯が並ぶ
  jaw: { open: 0.74, joint: [0.12, -0.049], reach: [0.003, 0.001], veil: 0.5, lift: 0.2, throat: 0.014, flare: 0.024, flesh: 0xd6aa9a, rim: 0xd9c7ac, deep: 0x3a201c, teeth: { count: 10, length: 0.0034 } },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
