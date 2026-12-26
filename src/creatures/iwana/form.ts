import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** イワナの形。写真から測った割合で、体高は体長の約0.195。丸みのある太い筒形で、口が目の後ろまで裂ける */

const { lerp } = MathUtils;
const END = 0.872;

/** 口の線。先はゆるく、奥ほど急に下がる。y = start - fall * s - sag * s * s で、肌の絵でも同じ式を使う */
export const CLEFT = { start: -0.0065, fall: 0.25, sag: 1.75, end: 0.096 } as const;
const cleft = (s: number) => CLEFT.start - CLEFT.fall * s - CLEFT.sag * s * s;

/** 頭の上はなだらかで、うなじにこぶを作らずに背びれの前まで上がる */
const top = curve([
  [0, CLEFT.start + 0.0004], [0.004, 0.0052], [0.01, 0.0128], [0.025, 0.0235], [0.05, 0.036], [0.075, 0.0455], [0.1, 0.0535], [0.15, 0.067], [0.2, 0.077],
  [0.3, 0.0895], [0.38, 0.0935], [0.45, 0.0905], [0.55, 0.0785], [0.65, 0.0645], [0.73, 0.053], [0.79, 0.0445], [0.83, 0.0425], [END, 0.0455],
], true);
/** 下あごは厚く、先が丸い */
const bottom = curve([
  [0, CLEFT.start - 0.0004], [0.004, -0.0162], [0.01, -0.0235], [0.025, -0.0335], [0.05, -0.0452], [0.075, -0.0545], [0.1, -0.0628], [0.15, -0.0765], [0.2, -0.087],
  [0.3, -0.1], [0.38, -0.1025], [0.46, -0.1], [0.55, -0.0915], [0.62, -0.0815], [0.67, -0.071], [0.73, -0.056], [0.79, -0.0465], [0.83, -0.0445], [END, -0.0475],
], true);
const width = curve([
  [0, 0], [0.004, 0.0125], [0.01, 0.0195], [0.025, 0.0295], [0.05, 0.0395], [0.075, 0.0455], [0.12, 0.052], [0.2, 0.0585], [0.3, 0.0625], [0.4, 0.062],
  [0.5, 0.057], [0.6, 0.0475], [0.7, 0.0345], [0.77, 0.0245], [0.82, 0.0165], [0.85, 0.009], [END, 0.002],
], true);
const widest = curve([[0, CLEFT.start], [0.05, -0.004], [0.12, -0.003], [0.3, -0.002], [0.55, -0.002], [END, -0.001]], true);
/** 側線は、えらの上の角から体の真ん中を、ほぼまっすぐ通る */
const lateral = curve([[0, 0.024], [0.2, 0.022], [0.35, 0.013], [0.5, 0.006], [0.7, 0], [END, -0.001]]);

/** 対のひれと尻びれの付け根の色 */
const LOW = new Color(0xa08a62);
const DORSAL = new Color(0x57503a);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x5a5036);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x786848;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(0.402, 0.53, u);
  const dorsalTip = curve([[0, 0.132], [0.1, 0.16], [0.2, 0.175], [0.32, 0.176], [0.6, 0.146], [0.85, 0.115], [1, 0.097]]);
  const dorsalLean = curve([[0, 0.438], [0.1, 0.464], [0.2, 0.489], [0.32, 0.507], [0.6, 0.534], [0.85, 0.551], [1, 0.557]]);
  const analAt = (u: number) => lerp(0.652, 0.742, u);
  /** 一番前の条がひれの角まで届き、白い縁になる */
  const analTip = curve([[0, -0.139], [0.1, -0.147], [0.22, -0.147], [0.4, -0.138], [0.7, -0.113], [1, -0.084]]);
  const analLean = curve([[0, 0.727], [0.1, 0.742], [0.22, 0.754], [0.4, 0.763], [0.7, 0.771], [1, 0.776]]);
  /** あぶらびれ。小さな丸い山の形で、後ろの端は背から離れて浮く */
  const fatAt = (u: number) => lerp(0.72, 0.756, u);
  const fatLean = curve([[0, 0.723], [0.2, 0.735], [0.4, 0.75], [0.6, 0.766], [0.8, 0.778], [1, 0.777]]);
  const fatRise = curve([[0, 0.001], [0.2, 0.012], [0.4, 0.0205], [0.6, 0.0235], [0.8, 0.019], [1, 0.008]]);
  /** 尾びれは大きく、切れ込みが浅い */
  const tailReach = curve([[0, 0.96], [0.25, 0.965], [0.5, 0.978], [0.75, 0.992], [0.92, 1], [1, 0.987]]);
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
      base: (u) => along(0.844 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0425, -0.0445, u)),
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
  const shoulder = (u: number) => onSkin(0.206 + 0.01 * u, lerp(-0.052, -0.072, u), 0.004);
  const hip = (u: number) => onSkin(0.455 + 0.022 * u, bottom(0.462) + lerp(0.015, 0.007, u), 0.004);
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
  eye: { s: 0.066, y: 0.0055, radius: 0.0164 },
  gill: { s: 0.2, y: -0.006, above: 8, apex: 0.088, reach: 0.108, round: 0.006 },
  gillStep: 0.0024,
  lip: { start: CLEFT.start, fall: CLEFT.fall, end: CLEFT.end, line: cleft },
  // 大きく裂けた丈夫なあごで、流れてくる虫も、小魚もひと口に吸い込む。あごの縁に、細かい歯が並ぶ
  jaw: { open: 0.74, joint: [0.118, -0.05], reach: [0.003, 0.001], veil: 0.34, lift: 0.2, throat: 0.014, flare: 0.024, flesh: 0xd6aa9a, rim: 0xd9c7ac, deep: 0x3a201c, teeth: { count: 10, length: 0.0034 } },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
