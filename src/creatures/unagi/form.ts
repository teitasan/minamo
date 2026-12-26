import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ウナギの形。写真から測った割合で、体高は体長の6%しかない。背びれ、尾びれ、尻びれは1枚につながる */

const { lerp } = MathUtils;
const END = 0.975;

/** 口の線は、口先から目の後ろの縁の下まで、ほぼまっすぐ */
const LIP = { start: -0.0065, fall: 0.1, end: 0.034 } as const;
const cleft = (s: number) => LIP.start - LIP.fall * s;

/** 下あごが上あごより前へ出るので、口先で背の線に小さな段を付ける。頭は低く、えらの上までまっすぐ上がる */
const top = curve([
  [0, -0.0061], [0.0025, -0.0049], [0.0045, -0.0034], [0.0065, -0.0004], [0.01, 0.0022], [0.0165, 0.0048], [0.0255, 0.0076], [0.038, 0.011],
  [0.056, 0.0156], [0.077, 0.0207], [0.1, 0.0238], [0.14, 0.026], [0.2, 0.0272], [0.29, 0.0284], [0.38, 0.0288], [0.48, 0.0278],
  [0.6, 0.0252], [0.7, 0.0222], [0.78, 0.0188], [0.86, 0.0142], [0.92, 0.0098], [0.955, 0.0058], [END, 0.0017],
], true);
/** えらの膜のある、のどが少しふくらみ、胸びれの下でくびれる */
const bottom = curve([
  [0, -0.007], [0.002, -0.0098], [0.006, -0.0132], [0.013, -0.0164], [0.0255, -0.0197], [0.038, -0.0219], [0.056, -0.0249], [0.078, -0.0272],
  [0.1, -0.0262], [0.12, -0.0254], [0.145, -0.0262], [0.2, -0.0288], [0.29, -0.0308], [0.37, -0.0312], [0.41, -0.0298], [0.5, -0.0276],
  [0.6, -0.0254], [0.7, -0.0224], [0.78, -0.0187], [0.86, -0.0138], [0.92, -0.0093], [0.955, -0.0053], [END, -0.0013],
], true);
/** 口先は幅の広いへら形。前半は丸太のように丸く、肛門より後ろは左右に平たくなる */
const width = curve([
  [0, 0], [0.002, 0.0068], [0.006, 0.0104], [0.012, 0.0128], [0.0255, 0.016], [0.038, 0.0186], [0.056, 0.0222], [0.08, 0.0252], [0.1, 0.025], [0.12, 0.0236],
  [0.145, 0.0238], [0.2, 0.0262], [0.29, 0.0284], [0.38, 0.0288], [0.46, 0.0272], [0.56, 0.0238], [0.66, 0.0194], [0.76, 0.0148], [0.86, 0.0095], [0.93, 0.0052], [END, 0.0009],
], true);
/** 頭では、口の線の高さが一番太い */
const widest = curve([
  [0, cleft(0)], [0.0034, cleft(0.0034)], [0.01, cleft(0.01)], [0.02, cleft(0.02)], [LIP.end, cleft(LIP.end)],
  [0.055, -0.0072], [0.085, -0.003], [0.12, -0.0012], [0.2, -0.001], [0.4, -0.001], [0.6, 0], [END, 0.0002],
], true);
/** 側線は尾まで続く。胸びれの上では高く、肛門のあたりで体の真ん中へ下りる */
const lateral = curve([[0, 0.004], [0.09, 0.009], [0.14, 0.0105], [0.24, 0.0085], [0.36, 0.0035], [0.5, 0.0005], [END, 0.0002]]);

/**
 * 背から尾、尾から尻へ1枚につながるひれを、尾の先で合わさる2枚で作る。
 * 尾びれや背びれの種類は、先が遅れて付いてくるので、体長の1%しかない低いひれは横倒しになる。
 * 対のひれの種類（FIN.pelvic の仲間）を左右 0 で使うと、羽ばたかず、付け根の胴と一緒に曲がる
 */
export const UPPER = 4.1;
export const UNDER = 4.3;
export const NOSTRIL = 4.45;
export const PLUG = 4.2;
/** 条は実物の半分ほどの数。背びれは、胸びれよりずっと後ろから始まる。尻びれはさらに後ろの、肛門のすぐ後ろから */
export const DORSAL_START = 0.304;
export const ANAL_START = 0.397;

const BACK = new Color(0x6a5a2a);
const VENT = new Color(0xa8935a);
const PALE = new Color(0xb08a4a);
const NOSE = new Color(0xc9b98c);
const GULLET = new Color(0x2a0f0d);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function ribbon(): FinPlan[] {
  /** 条は後ろへ寝る。尾の先へ向かって u を詰め、丸い先を追えるようにする */
  const half = (from: number, side: 1 | -1): Pick<FinPlan, 'base' | 'tip'> => {
    const edge = side > 0 ? top : bottom;
    const span = 0.95 - from;
    const rootAt = curve([[0, from], [0.17, from + span * 0.24], [0.34, from + span * 0.5], [0.5, from + span * 0.72], [0.67, from + span * 0.9], [0.8, 0.95], [0.92, 0.9685], [1, 0.972]]);
    const lean = curve([[0, 0.006], [0.05, 0.015], [0.2, 0.02], [0.5, 0.022], [0.67, 0.025], [0.8, 0.0285], [0.92, 0.0285], [1, 0.028]]);
    // 尻びれのほうが、わずかに高い
    const tall = curve([[0, 0.0008], [0.02, 0.0045], [0.05, 0.0085], [0.1, 0.0102], [0.5, 0.0104], [0.67, 0.0108], [0.8, 0.0088], [0.88, 0.0058], [0.94, 0.0036], [0.98, 0.0019], [1, 0]]);
    const share = side > 0 ? 1 : 1.14;
    const middle = 0.0003;
    return {
      base: (u) => along(rootAt(u), lerp(edge(rootAt(u)) - side * 0.0022, middle, MathUtils.smoothstep(u, 0.86, 1))),
      tip: (u) => along(rootAt(u) + lean(u), lerp(edge(rootAt(u)), middle, MathUtils.smoothstep(u, 0.92, 1)) + side * tall(u) * lerp(share, 1, MathUtils.smoothstep(u, 0.6, 0.9))),
    };
  };
  const common = { spines: 0, notch: 0, sweep: 0, thickness: 0.0014, side: 0 } as const;
  return [
    { ...common, kind: UPPER, rays: 111, tint: BACK, ...half(DORSAL_START, 1) },
    { ...common, kind: UNDER, rays: 101, tint: VENT, ...half(ANAL_START, -1) },
  ];
}

/** のどの奥の栓。共通の部品の口は、奥の端に細いすき間が残り、頭の小さなウナギでは向こうの水が透けて見える。体の中に暗い板を1枚立ててふさぐ */
function plug(): FinPlan {
  const across = (y: number, half: number) => (u: number) => along(0.09, y).setX(lerp(-half, half, u));
  return { kind: PLUG, rays: 3, spines: 0, notch: 0, sweep: 0, thickness: 0, tint: GULLET, side: 0, base: across(-0.019, 0.015), tip: across(0.0045, 0.0215) };
}

function headFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは、えらの穴のすぐ後ろに付く、小さく丸いうちわ */
  const pectoral = fan(new Vector3(0.62 * side, -0.16, -0.77), new Vector3(-0.1 * side, -1, 0), [-0.52, 0.56],
    curve([[0, 0.028], [0.16, 0.0385], [0.4, 0.0435], [0.65, 0.0405], [0.86, 0.032], [1, 0.022]]));
  const shoulder = (u: number) => onSkin(0.1225 + 0.004 * u, lerp(0.0002, -0.0112, u), 0.0016);
  /** 前の鼻の穴は、上唇の先で短い管になって前へ突き出る */
  const root = onSkin(0.0078, -0.0034, 0.0012);
  const out = new Vector3(0.6 * side, 0.26, 0.76).normalize();
  const aside = new Vector3(0, 1, 0).cross(out).normalize();
  const up = new Vector3().crossVectors(out, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2;
    return root.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(up, Math.sin(turn) * radius).addScaledVector(out, reach);
  };
  return [
    {
      kind: FIN.pectoral, rays: 17, spines: 0, notch: 0, sweep: 0.0015, thickness: 0.0014, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: NOSTRIL, rays: 7, spines: 0, notch: 0, sweep: 0, thickness: 0.0001, tint: NOSE, side,
      base: (u) => around(u, 0.0012, 0), tip: (u) => around(u, 0.0009, 0.0044),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.94, 0.94],
  /** 小さな目は、口角のすぐ上。遠目に見えるよう、実物の約1.2倍にする */
  eye: { s: 0.0265, y: 0.0012, radius: 0.0048 },
  /** えらの穴は、胸びれのすぐ前の小さな縦の切れ込みだけ。張り出す高さを低く置いて、赤いすき間が帯に見えないようにする */
  gill: { s: 0.1175, y: -0.0165, above: 6, apex: 0.1, reach: 0.0215, round: 0.006 },
  gillStep: 0.0006,
  lip: LIP,
  // 丈夫なあごで噛みつく。口は横に広く裂け、上あごは突き出さない
  jaw: { open: 0.74, joint: [0.05, -0.0125], reach: [0.0006, 0.0008], veil: 0.42, lift: 0.16, throat: 0.006, flare: 0.005, flesh: 0xc98a84, rim: 0xc4a68c, deep: 0x5c231f },
  fins: (surface) => [...ribbon(), plug(), ...headFins(surface, 1), ...headFins(surface, -1)],
};
