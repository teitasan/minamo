import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** タモロコの形。写真から測った割合で、丸い口先から、ずんぐりした胴が太い尾の付け根まで続く */

const { lerp } = MathUtils;
const END = 0.835;

const top = curve([
  [0, 0.002], [0.004, 0.0132], [0.012, 0.0225], [0.025, 0.0315], [0.05, 0.0455], [0.08, 0.059], [0.12, 0.0725], [0.16, 0.0838], [0.2, 0.0925],
  [0.26, 0.101], [0.32, 0.105], [0.4, 0.1035], [0.46, 0.0935], [0.52, 0.0815], [0.6, 0.0685], [0.68, 0.0575], [0.75, 0.05], [0.8, 0.0475], [END, 0.048],
], true);
const bottom = curve([
  [0, -0.007], [0.005, -0.0195], [0.018, -0.0305], [0.045, -0.0445], [0.08, -0.056], [0.12, -0.0665], [0.16, -0.0745], [0.22, -0.084],
  [0.3, -0.091], [0.4, -0.091], [0.5, -0.084], [0.58, -0.0725], [0.64, -0.0605], [0.7, -0.0525], [0.76, -0.0485], [0.81, -0.049], [END, -0.0505],
], true);
const width = curve([
  [0, 0], [0.004, 0.0138], [0.012, 0.0225], [0.03, 0.0325], [0.055, 0.041], [0.09, 0.0485], [0.14, 0.0565], [0.21, 0.064],
  [0.3, 0.0675], [0.4, 0.0645], [0.52, 0.0545], [0.63, 0.0425], [0.73, 0.0285], [0.795, 0.0145], [END, 0.002],
], true);
const widest = curve([[0, -0.004], [0.1, 0], [0.3, 0.004], [0.5, 0.004], [END, -0.001]], true);
/** 側線は、えらの後ろでわずかに下がり、あとは体の真ん中を尾まで通る */
const lateral = curve([[0, 0.02], [0.2, 0.017], [0.3, 0.007], [0.42, 0.003], [0.6, 0.001], [END, -0.001]]);

/** 口は小さく、ほぼ水平に開いて、目の前の縁の手前で終わる */
const LIP = { start: -0.0036, fall: 0.44, end: 0.037 } as const;
/** 口の線の前の端だけは、丸い口先の面に沿わせる */
const LIP_FRONT = 0.0037;
const cleft = (s: number) => (s < LIP_FRONT ? lerp(-0.0044, LIP.start - LIP.fall * LIP_FRONT, s / LIP_FRONT) : LIP.start - LIP.fall * s);

/** 口角の短いひげ。kind は腹びれと同じ動きをさせ、色だけを分けるための値 */
export const BARBEL = { kind: FIN.pelvic + 0.3, length: 0.0215 } as const;

const PALE = new Color(0xb5a673);
const DORSAL = new Color(0x6d6540);
const THREAD = new Color(0xcdbf98);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xb3a468;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => 0.398 + 0.106 * u;
  /** 背びれは、先の丸い大きな三角 */
  const dorsalTip = curve([[0, 0.166], [0.1, 0.216], [0.25, 0.24], [0.5, 0.211], [0.75, 0.164], [1, 0.115]]);
  const dorsalLean = curve([[0, 0.422], [0.1, 0.448], [0.25, 0.48], [0.5, 0.524], [0.75, 0.553], [1, 0.565]]);
  const analAt = (u: number) => 0.6 + 0.07 * u;
  const analTip = curve([[0, -0.118], [0.12, -0.15], [0.3, -0.163], [0.6, -0.139], [0.82, -0.112], [1, -0.088]]);
  const analLean = curve([[0, 0.627], [0.12, 0.651], [0.3, 0.675], [0.6, 0.702], [0.82, 0.719], [1, 0.724]]);
  /** 尾びれは浅めの二股で、上下の葉は幅広く、先が丸い */
  const tailReach = curve([[0, 0.921], [0.25, 0.934], [0.5, 0.96], [0.72, 0.985], [0.86, 0.998], [0.94, 1], [1, 0.978]]);
  const tailSpan = curve([[0, 0], [0.25, 0.03], [0.5, 0.062], [0.72, 0.093], [0.86, 0.113], [0.94, 0.123], [1, 0.125]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.007, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.807 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0445, -0.0465, u)),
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
  const pectoral = fan(new Vector3(0.44 * side, -0.2, -0.88), new Vector3(0, -1, 0), [-0.2, 0.42],
    curve([[0, 0.108], [0.12, 0.13], [0.3, 0.134], [0.65, 0.11], [1, 0.062]]));
  const pelvic = fan(new Vector3(0.27 * side, -0.5, -0.82), new Vector3(-0.2 * side, 0.3, -1), [-0.24, 0.48],
    curve([[0, 0.098], [0.18, 0.12], [0.45, 0.116], [1, 0.066]]));
  const shoulder = (u: number) => onSkin(0.212 + 0.008 * u, lerp(-0.044, -0.064, u), 0.003);
  const hip = (u: number) => onSkin(0.4 + 0.02 * u, bottom(0.41) + lerp(0.013, 0.006, u), 0.003);
  // ひげは、口角の後ろから斜め下へ垂れる細い管。口が開くと口角の皮は大きく下がるので、あまり動かない少し上から生やす
  const corner = onSkin(LIP.end + 0.009, LIP.start - LIP.fall * LIP.end + 0.004, 0.001);
  const hang = new Vector3(0.6 * side, -0.62, -0.5).normalize();
  const aside = new Vector3(0, 0, 1).cross(hang).normalize();
  const ahead = new Vector3().crossVectors(hang, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2 * side;
    return corner.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(ahead, Math.sin(turn) * radius).addScaledVector(hang, reach);
  };
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: BARBEL.kind, rays: 3, spines: 0, notch: 0, sweep: 0.002, thickness: 0.0002, tint: THREAD, side,
      base: (u) => around(u, 0.0018, 0), tip: (u) => around(u, 0.0005, BARBEL.length),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.95, 0.93],
  eye: { s: 0.071, y: 0.0125, radius: 0.0245 },
  gill: { s: 0.204, y: 0, above: 8, apex: 0.112, reach: 0.108, round: 0.005 },
  gillStep: 0.0022,
  lip: { ...LIP, line: cleft },
  // 底の虫を吸う口。上あごが斜め下へ短く突き出す
  jaw: { open: 0.62, joint: [0.066, -0.036], reach: [0.01, 0.005], veil: 0.74, lift: 0.1, throat: 0.009, flare: 0.02, flesh: 0xc79a86, rim: 0xcabb98, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
