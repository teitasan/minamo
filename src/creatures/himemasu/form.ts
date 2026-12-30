import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ヒメマスの形。湖で獲れた銀色の2匹の写真から測った割合で、体高は体長の約0.2。サケの仲間ではいちばん細長く、尾の付け根も細い */

const { lerp } = MathUtils;
const END = 0.872;

/** 口の線。先はゆるく、奥ほど急に下がる。肌の絵でも同じ式を使う */
export const CLEFT = { start: -0.001, fall: 0.27, sag: 1.7, end: 0.082 } as const;
const cleft = (s: number) => CLEFT.start - CLEFT.fall * s - CLEFT.sag * s * s;

const top = curve([
  [0, CLEFT.start + 0.0005], [0.004, 0.0082], [0.01, 0.0158], [0.025, 0.0268], [0.05, 0.0402], [0.075, 0.0512], [0.1, 0.0606], [0.15, 0.0758], [0.2, 0.0862],
  [0.3, 0.0968], [0.38, 0.0982], [0.45, 0.0935], [0.55, 0.0792], [0.65, 0.0602], [0.73, 0.0445], [0.79, 0.0346], [0.83, 0.0326], [END, 0.0362],
], true);
const bottom = curve([
  [0, CLEFT.start - 0.0005], [0.004, -0.0108], [0.01, -0.0194], [0.025, -0.0318], [0.05, -0.0456], [0.075, -0.0564], [0.1, -0.0654], [0.15, -0.0792], [0.2, -0.089],
  [0.3, -0.0998], [0.38, -0.1012], [0.46, -0.0968], [0.55, -0.0846], [0.65, -0.0624], [0.73, -0.0436], [0.79, -0.0342], [0.83, -0.0322], [END, -0.0356],
], true);
const width = curve([
  [0, 0], [0.004, 0.0105], [0.01, 0.0172], [0.025, 0.0258], [0.05, 0.0345], [0.075, 0.04], [0.12, 0.0466], [0.2, 0.0526], [0.3, 0.0552], [0.4, 0.0545],
  [0.5, 0.0492], [0.6, 0.0398], [0.7, 0.0278], [0.77, 0.0192], [0.82, 0.0128], [0.85, 0.0075], [END, 0.002],
], true);
const widest = curve([[0, CLEFT.start], [0.05, 0], [0.12, 0.001], [0.3, 0.001], [0.55, 0], [END, 0]], true);
/** 側線は、えらの上の角から体の真ん中を、まっすぐ通る */
const lateral = curve([[0, 0.034], [0.18, 0.029], [0.32, 0.018], [0.5, 0.009], [0.7, 0.003], [END, 0]]);

const LOW = new Color(0xb9c0bb);
const DORSAL = new Color(0x3f555c);
/** あぶらびれは、背と同じ色の皮がのびたもの */
const ADIPOSE = new Color(0x3c5560);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x75858a;
const TAIL = new Color(TAIL_ROOT);

/** 婚姻色の個体だけに見せる、曲がった上あごの先。体の形は装いで変えられないので、ひれの部品で作り、ふだんは描くときに消す */
export const KYPE = 4.2;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(0.41, 0.52, u);
  const dorsalTip = curve([[0, 0.142], [0.12, 0.172], [0.24, 0.178], [0.5, 0.152], [0.8, 0.121], [1, 0.103]]);
  const dorsalLean = curve([[0, 0.452], [0.12, 0.484], [0.24, 0.5], [0.5, 0.522], [0.8, 0.54], [1, 0.548]]);
  /** 尻びれは、サケの仲間らしく付け根が長く、後ろほど低い */
  const analAt = (u: number) => lerp(0.632, 0.752, u);
  const analTip = curve([[0, -0.122], [0.1, -0.133], [0.22, -0.13], [0.45, -0.104], [0.75, -0.077], [1, -0.061]]);
  const analLean = curve([[0, 0.683], [0.1, 0.704], [0.22, 0.717], [0.45, 0.739], [0.75, 0.761], [1, 0.774]]);
  const fatAt = (u: number) => lerp(0.735, 0.763, u);
  const fatLean = curve([[0, 0.738], [0.2, 0.75], [0.4, 0.764], [0.6, 0.779], [0.8, 0.79], [1, 0.788]]);
  const fatRise = curve([[0, 0.001], [0.2, 0.012], [0.4, 0.0205], [0.6, 0.0232], [0.8, 0.0185], [1, 0.0085]]);
  /** 尾びれは大きく、深い二股で、先が尖る */
  const tailReach = curve([[0, 0.918], [0.25, 0.93], [0.5, 0.953], [0.75, 0.981], [0.93, 1], [1, 0.99]]);
  const tailSpan = curve([[0, 0], [0.25, 0.026], [0.5, 0.056], [0.75, 0.088], [0.93, 0.112], [1, 0.1165]]);
  const hookAt = (u: number) => lerp(0.017, 0.006, u);
  return [
    {
      kind: FIN.soft, rays: 13, spines: 0, notch: 0, sweep: 0.007, thickness: 0.0024, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 15, spines: 0, notch: 0, sweep: 0.005, thickness: 0.0024, tint: LOW, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.adipose, rays: 5, spines: 0, notch: 0, sweep: 0.002, thickness: 0.0035, tint: ADIPOSE, side: 0,
      base: (u) => along(fatAt(u), top(fatAt(u)) - 0.004), tip: (u) => along(fatLean(u), top(fatLean(u)) + fatRise(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.0035, tint: TAIL, side: 0,
      base: (u) => along(0.846 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0338, -0.0332, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)));
      },
    },
    {
      kind: KYPE, rays: 3, spines: 0, notch: 0, sweep: 0.002, thickness: 0.004, tint: DORSAL, side: 0,
      base: (u) => along(hookAt(u), 0.003), tip: (u) => along(lerp(0.004, -0.0055, u), lerp(-0.019, -0.0175, u)),
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  const pectoral = fan(new Vector3(0.38 * side, -0.22, -0.9), new Vector3(0, -1, 0.05), [-0.16, 0.34],
    curve([[0, 0.118], [0.12, 0.134], [0.3, 0.13], [0.65, 0.094], [1, 0.05]]));
  const pelvic = fan(new Vector3(0.26 * side, -0.42, -0.87), new Vector3(-0.2 * side, 0.3, -1), [-0.2, 0.42],
    curve([[0, 0.084], [0.18, 0.096], [0.45, 0.086], [1, 0.05]]));
  const shoulder = (u: number) => onSkin(0.188 + 0.009 * u, lerp(-0.056, -0.073, u), 0.004);
  const hip = (u: number) => onSkin(0.465 + 0.024 * u, bottom(0.475) + lerp(0.015, 0.007, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.002, tint: DORSAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 10, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: LOW, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.95],
  eye: { s: 0.056, y: 0.0125, radius: 0.0182 },
  gill: { s: 0.184, y: 0, above: 9, apex: 0.086, reach: 0.112, round: 0.005 },
  gillStep: 0.0022,
  lip: { start: CLEFT.start, fall: CLEFT.fall, end: CLEFT.end, line: cleft },
  // プランクトンをこし取る魚だが、小魚もくわえる。歯はごく小さい
  jaw: { open: 0.66, joint: [0.1, -0.044], reach: [0.004, 0.002], veil: 0.52, lift: 0.17, throat: 0.012, flare: 0.022, flesh: 0xd2a698, rim: 0xd8d4c8, deep: 0x2a1412, teeth: { count: 8, length: 0.0022 } },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
