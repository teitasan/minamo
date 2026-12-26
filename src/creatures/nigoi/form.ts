import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ニゴイの形。写真から測った割合で、長く尖った馬面の頭、下に開く口、短い1対の口ひげをもつ、細長い底の魚 */

const { lerp } = MathUtils;
const END = 0.858;

/** 鼻先からうなじまで、ほぼまっすぐ長く上がる。一番高いのは背びれの手前 */
const top = curve([
  [0, -0.0226], [0.003, -0.0124], [0.009, -0.0056], [0.02, 0.0016], [0.035, 0.0088], [0.055, 0.0192], [0.075, 0.0292], [0.095, 0.0388], [0.115, 0.0476], [0.145, 0.0588],
  [0.185, 0.0712], [0.235, 0.0822], [0.29, 0.0886], [0.36, 0.0906], [0.42, 0.0886], [0.48, 0.081], [0.55, 0.0695], [0.63, 0.0575], [0.7, 0.0475], [0.76, 0.0405], [0.81, 0.038], [0.84, 0.0392], [END, 0.0415],
], true);
/** 腹はほぼ平ら。鼻先が下あごにかぶさり、s = 0.013 の段が下あごの先 */
const bottom = curve([
  [0, -0.0232], [0.003, -0.0284], [0.007, -0.0314], [0.0125, -0.0343], [0.018, -0.0392], [0.026, -0.0442], [0.038, -0.0492], [0.055, -0.0535], [0.075, -0.0566], [0.1, -0.0602],
  [0.14, -0.0655], [0.18, -0.0712], [0.23, -0.0785], [0.3, -0.0845], [0.38, -0.0865], [0.46, -0.0852], [0.54, -0.0815], [0.61, -0.0752], [0.66, -0.0672], [0.71, -0.0555], [0.76, -0.0458], [0.81, -0.0405], [0.84, -0.0408], [END, -0.043],
], true);
const width = curve([
  [0, 0], [0.003, 0.0115], [0.01, 0.0192], [0.02, 0.0248], [0.035, 0.0305], [0.06, 0.0375], [0.09, 0.0445], [0.12, 0.0505], [0.17, 0.0578], [0.22, 0.0628], [0.3, 0.066],
  [0.38, 0.0655], [0.46, 0.061], [0.55, 0.0518], [0.64, 0.0405], [0.72, 0.0298], [0.79, 0.0195], [0.83, 0.0112], [END, 0.002],
], true);
const widest = curve([[0, -0.0229], [0.012, -0.0212], [0.03, -0.0186], [0.06, -0.0145], [0.1, -0.0085], [0.2, -0.001], [0.35, 0.001], [0.6, -0.002], [END, -0.001]], true);
/** 側線は、えらの後ろから浅く下がったあと、体の真ん中をまっすぐ尾まで通る */
const lateral = curve([[0, 0.018], [0.2, 0.016], [0.26, 0.009], [0.34, 0.002], [0.46, -0.002], [0.62, -0.002], [0.78, 0], [END, 0]]);

/**
 * 口の線の高さは start - fall・s + rise・exp(-s / near)。口は鼻先の下に開き、目よりずっと手前で終わる。
 * rise は、鼻先の裏の縁に沿って先が持ち上がる分。肌の絵でも同じ式を使う
 */
export const LIP = { start: -0.0294, fall: 0.275, end: 0.056, rise: 0.0065, near: 0.005 } as const;
const cleft = (s: number) => LIP.start - LIP.fall * s + LIP.rise * Math.exp(-s / LIP.near);

/** 口角の、1対だけの短いひげ。kind は腹びれと同じ動きをさせ、色だけを分けるための値 */
export const BARBEL = { kind: FIN.pelvic + 0.3, length: 0.028 } as const;

const SLATE = new Color(0x4f4b3e);
const AMBER = new Color(0x94784a);
const THREAD = new Color(0xc99a5a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x77705a;
const TAIL = new Color(TAIL_ROOT);

/** 背びれは腹びれより前から始まる */
export const DORSAL_BASE = [0.408, 0.506] as const;
export const PELVIC_START = 0.442;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 背びれは、前の縁が角までまっすぐな三角の帆。縁は内へ反る。1本目の条を角まで伸ばすと、条をまたいで粗く張る遠くの細かさでも角が残る */
  const dorsalTip = curve([[0, 0.187], [0.1, 0.193], [0.22, 0.188], [0.42, 0.164], [0.7, 0.132], [1, 0.108]]);
  const dorsalLean = curve([[0, 0.487], [0.1, 0.497], [0.22, 0.507], [0.42, 0.518], [0.7, 0.532], [1, 0.543]]);
  const analAt = (u: number) => 0.654 + 0.056 * u;
  const analTip = curve([[0, -0.137], [0.14, -0.144], [0.3, -0.143], [0.55, -0.127], [0.8, -0.104], [1, -0.086]]);
  const analLean = curve([[0, 0.728], [0.14, 0.738], [0.3, 0.747], [0.55, 0.754], [0.8, 0.758], [1, 0.758]]);
  /** 尾びれは深い二股で、上下の葉は幅広く、先が尖る */
  const tailReach = curve([[0, 0.922], [0.2, 0.93], [0.45, 0.954], [0.7, 0.982], [0.9, 1], [0.96, 0.998], [1, 0.984]]);
  const tailSpan = curve([[0, 0], [0.2, 0.022], [0.45, 0.054], [0.7, 0.085], [0.9, 0.11], [0.96, 0.116], [1, 0.118]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: SLATE, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: SLATE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.83 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0382, -0.0402, u)),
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
  /** 胸びれは腹のすぐ上から、水底に沿って横へ開く */
  const pectoral = fan(new Vector3(0.52 * side, -0.24, -0.84), new Vector3(0, -1, -0.1), [-0.2, 0.42],
    curve([[0, 0.112], [0.12, 0.136], [0.3, 0.138], [0.65, 0.108], [1, 0.06]]));
  const pelvic = fan(new Vector3(0.3 * side, -0.44, -0.85), new Vector3(-0.2 * side, 0.3, -1), [-0.26, 0.46],
    curve([[0, 0.088], [0.18, 0.106], [0.45, 0.101], [1, 0.058]]));
  const shoulder = (u: number) => onSkin(0.24 + 0.009 * u, lerp(-0.046, -0.063, u), 0.003);
  const hip = (u: number) => onSkin(PELVIC_START + 0.021 * u, bottom(0.45) + lerp(0.013, 0.006, u), 0.003);
  // 口角の皮は口が開くと下がるので、あまり動かない少し上の後ろから生やす
  const corner = onSkin(LIP.end + 0.006, cleft(LIP.end) + 0.0045, 0.0015);
  const hang = new Vector3(0.36 * side, -0.78, -0.5).normalize();
  const aside = new Vector3(0, 0, 1).cross(hang).normalize();
  const ahead = new Vector3().crossVectors(hang, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2 * side;
    return corner.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(ahead, Math.sin(turn) * radius).addScaledVector(hang, reach);
  };
  return [
    {
      kind: FIN.pectoral, rays: 16, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: AMBER, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: BARBEL.kind, rays: 3, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0002, tint: THREAD, side,
      base: (u) => around(u, 0.0018, 0), tip: (u) => around(u, 0.0006, BARBEL.length),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.97, 0.9],
  /** 目は長い鼻面の後ろ、頭の高い所にある */
  eye: { s: 0.108, y: 0.0135, radius: 0.0188 },
  gill: { s: 0.238, y: -0.012, above: 11, apex: 0.15, reach: 0.108, round: 0.006 },
  gillStep: 0.0026,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP.end, line: cleft },
  // 砂の中の虫を吸う口。上あごが前より下へ長く伸びる
  jaw: { open: 0.52, joint: [0.1, -0.044], reach: [0.005, 0.013], veil: 0.8, lift: 0.08, throat: 0.01, flare: 0.02, flesh: 0xd3a594, rim: 0xe2cfc0, deep: 0x1f0f0c },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
