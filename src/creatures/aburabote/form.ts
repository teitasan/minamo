import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** アブラボテの形。写真から測った割合で、体高は体長（尾びれの先まで）の約0.29。タナゴより高く、バラタナゴより低い。頭から背びれまで、背がなだらかに上がる */

const { lerp } = MathUtils;
const END = 0.84;

const top = curve([
  [0, 0.001], [0.004, 0.012], [0.012, 0.021], [0.025, 0.031], [0.053, 0.049], [0.098, 0.074], [0.143, 0.097], [0.19, 0.115], [0.252, 0.134], [0.325, 0.149],
  [0.388, 0.1545], [0.435, 0.155], [0.48, 0.145], [0.533, 0.122], [0.587, 0.093], [0.642, 0.073], [0.705, 0.059], [0.765, 0.053], [0.81, 0.054], [END, 0.056],
], true);
const bottom = curve([
  [0, -0.008], [0.004, -0.0185], [0.012, -0.0275], [0.03, -0.043], [0.071, -0.066], [0.112, -0.084], [0.152, -0.101], [0.198, -0.117], [0.252, -0.128],
  [0.325, -0.135], [0.415, -0.132], [0.497, -0.126], [0.551, -0.112], [0.606, -0.088], [0.651, -0.069], [0.696, -0.057], [0.751, -0.051], [0.8, -0.051], [END, -0.054],
], true);
const width = curve([
  [0, 0], [0.006, 0.013], [0.02, 0.0235], [0.045, 0.034], [0.08, 0.043], [0.13, 0.05], [0.2, 0.056], [0.3, 0.059],
  [0.4, 0.056], [0.5, 0.047], [0.6, 0.035], [0.69, 0.024], [0.76, 0.016], [0.81, 0.01], [END, 0.002],
], true);
const widest = curve([[0, -0.006], [0.05, -0.006], [0.12, -0.006], [0.3, -0.004], [0.5, -0.002], [END, 0.001]], true);
/** 側線は、えらの上から緩く下がり、尾まで続く */
const lateral = curve([[0, 0.032], [0.19, 0.028], [0.3, 0.004], [0.42, -0.012], [0.55, -0.01], [0.7, 0], [0.8, 0.002], [END, 0.002]]);

/** 口は小さく下寄りで、目の前の縁より手前で終わる */
const LIP = { start: -0.0083, fall: 0.53, end: 0.037 } as const;

/** 口角のひげ。kind は腹びれと同じ動きをさせ、色だけを分けるための値 */
export const BARBEL = { kind: FIN.pelvic + 0.3, length: 0.034 } as const;

const UMBER = new Color(0x5f4e30);
const OCHRE = new Color(0x9b8350);
const THREAD = new Color(0x8f7a52);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x9a8050;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれと尻びれは、先の縁が丸くふくらむ、うちわの形 */
  const dorsalAt = (u: number) => lerp(0.426, 0.588, u);
  const dorsalLean = curve([[0, 0.458], [0.1, 0.484], [0.22, 0.52], [0.42, 0.592], [0.62, 0.658], [0.82, 0.708], [1, 0.722]]);
  const dorsalTip = curve([[0, 0.205], [0.1, 0.243], [0.22, 0.262], [0.42, 0.24], [0.62, 0.192], [0.82, 0.136], [1, 0.094]]);
  const analAt = (u: number) => lerp(0.498, 0.655, u);
  const analLean = curve([[0, 0.508], [0.1, 0.526], [0.25, 0.564], [0.45, 0.622], [0.65, 0.684], [0.85, 0.732], [1, 0.746]]);
  const analTip = curve([[0, -0.176], [0.1, -0.205], [0.25, -0.221], [0.45, -0.207], [0.65, -0.17], [0.85, -0.117], [1, -0.07]]);
  /** 尾びれの切れ込みは浅めで、葉は幅広い */
  const tailReach = curve([[0, 0.93], [0.25, 0.938], [0.5, 0.957], [0.75, 0.982], [0.9, 1], [1, 0.985]]);
  const tailSpan = curve([[0, 0], [0.25, 0.038], [0.5, 0.074], [0.75, 0.112], [0.9, 0.139], [1, 0.148]]);
  return [
    {
      kind: FIN.soft, rays: 12, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: UMBER, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 13, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: OCHRE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.812 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.052, -0.05, u)),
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
  const pectoral = fan(new Vector3(0.36 * side, -0.1, -0.93), new Vector3(0, -1, 0), [-0.16, 0.42],
    curve([[0, 0.105], [0.12, 0.128], [0.3, 0.13], [0.65, 0.1], [1, 0.054]]));
  const pelvic = fan(new Vector3(0.22 * side, -0.55, -0.8), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.5],
    curve([[0, 0.092], [0.18, 0.115], [0.5, 0.11], [1, 0.06]]));
  const shoulder = (u: number) => onSkin(0.198 + 0.008 * u, lerp(-0.062, -0.082, u), 0.003);
  const hip = (u: number) => onSkin(0.362 + 0.018 * u, bottom(0.37) + lerp(0.013, 0.006, u), 0.003);
  // ひげは、口角から斜め後ろの下へ垂れる細い管。口が開くと口角の皮は大きく下がるので、あまり動かない少し上の後ろから生やす
  const corner = onSkin(LIP.end + 0.009, LIP.start - LIP.fall * LIP.end + 0.006, 0.001);
  const hang = new Vector3(0.42 * side, -0.62, -0.66).normalize();
  const aside = new Vector3(0, 0, 1).cross(hang).normalize();
  const ahead = new Vector3().crossVectors(hang, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2 * side;
    return corner.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(ahead, Math.sin(turn) * radius).addScaledVector(hang, reach);
  };
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: OCHRE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: OCHRE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: BARBEL.kind, rays: 5, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0002, tint: THREAD, side,
      base: (u) => around(u, 0.0024, 0), tip: (u) => around(u, 0.0007, BARBEL.length),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1, 0.95],
  eye: { s: 0.077, y: 0.012, radius: 0.0275 },
  gill: { s: 0.19, y: -0.016, above: 6, apex: 0.095, reach: 0.115, round: 0.005 },
  gillStep: 0.0022,
  lip: LIP,
  jaw: { open: 0.52, joint: [0.068, -0.036], reach: [0.014, 0.008], veil: 0.82, lift: 0.1, throat: 0.008, flare: 0.018, flesh: 0xb98a72, rim: 0xb7a27a, deep: 0x1a0d0a },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
