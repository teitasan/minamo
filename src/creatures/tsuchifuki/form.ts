import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ツチフキの形。写真から測った割合で、丸く短い鼻先、目の前のくぼみ、太い尾の付け根をもち、平たい腹で泥に伏せる */

const { lerp } = MathUtils;
const END = 0.83;

/** 鼻先は丸くふくらみ、鼻の穴の所で一度くぼんでから、額が急に立ち上がる */
const top = curve([
  [0, -0.0205], [0.003, -0.0045], [0.009, 0.0075], [0.018, 0.0155], [0.028, 0.0192], [0.036, 0.0186], [0.044, 0.0215], [0.056, 0.0345], [0.075, 0.049], [0.098, 0.0575],
  [0.13, 0.065], [0.172, 0.072], [0.238, 0.0775], [0.303, 0.0825], [0.36, 0.085], [0.42, 0.0765], [0.48, 0.0645], [0.564, 0.0535], [0.657, 0.0475], [0.74, 0.0465], [0.79, 0.0485], [END, 0.0505],
], true);
/** あごから腹までは水底に付けられるように平らで、尾へ向かって上がる */
const bottom = curve([
  [0, -0.0225], [0.003, -0.0335], [0.009, -0.0425], [0.023, -0.0512], [0.051, -0.0588], [0.098, -0.0645], [0.163, -0.0688], [0.284, -0.07], [0.42, -0.067],
  [0.517, -0.059], [0.638, -0.0465], [0.704, -0.037], [0.76, -0.0305], [0.8, -0.0305], [END, -0.0325],
], true);
/** 上から見ると、口先は幅が広くて丸い */
const width = curve([
  [0, 0], [0.003, 0.0165], [0.009, 0.0265], [0.02, 0.0345], [0.036, 0.0395], [0.055, 0.0465], [0.08, 0.055], [0.11, 0.0615], [0.16, 0.0675], [0.215, 0.0685],
  [0.27, 0.0665], [0.36, 0.0645], [0.47, 0.055], [0.57, 0.0445], [0.67, 0.032], [0.75, 0.0205], [0.795, 0.0125], [END, 0.002],
], true);
/** 腹側が張り、背側が細い */
const widest = curve([[0, -0.0215], [0.012, -0.021], [0.04, -0.0205], [0.08, -0.018], [0.14, -0.0165], [0.25, -0.0145], [0.4, -0.012], [0.56, -0.002], [0.7, 0.005], [END, 0.009]], true);
/** 側線は、えらの後ろからほぼまっすぐ、体の真ん中を尾まで通る */
const lateral = curve([[0, 0.012], [0.2, 0.013], [0.28, 0.009], [0.4, 0.005], [0.56, 0.0045], [0.7, 0.0075], [END, 0.009]]);

/** 口は鼻先の裏に開き、目よりずっと手前で終わる。高さは start - fall・s + rise・exp(-s / near) */
const LIP = { start: -0.037, fall: 0.3, end: 0.04, rise: 0.015, near: 0.005 } as const;
const underSnout = (s: number) => LIP.start - LIP.fall * s + LIP.rise * Math.exp(-s / LIP.near);
/** 前の端だけは、丸い口先の面に沿わせる。輪切りの中での高さの割合を、口先までそろえる */
const LIP_FRONT = LIP.end * 0.1;
const low = (widest(LIP_FRONT) - underSnout(LIP_FRONT)) / (widest(LIP_FRONT) - bottom(LIP_FRONT));
const TIP = lerp(widest(0), bottom(0), low);
const cleft = (s: number) => (s < LIP_FRONT ? lerp(TIP, underSnout(LIP_FRONT), s / LIP_FRONT) : underSnout(s));

/** 口角のひげ。kind は腹びれと同じ動きをさせ、色だけを分けるための値 */
export const BARBEL = { kind: FIN.pelvic + 0.3, length: 0.024 } as const;
/** 胸びれ。伏せている間は羽ばたかずに広げたままなので、腹びれの仲間として小さく動かす */
export const PECTORAL = FIN.pelvic - 0.4;
/** 伏せたときの、原点から水底まで */
export const STANCE = 0.071;

const CLEAR = new Color(0xb9a97c);
const AMBER = new Color(0xb98a4a);
const THREAD = new Color(0xe0c898);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x9c8658;
const TAIL = new Color(TAIL_ROOT);

/** 背びれは腹びれより前から始まる */
export const DORSAL_BASE = [0.361, 0.48] as const;
const PELVIC_START = 0.435;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 背びれは、縁が丸くふくらむ大きなうちわ。繁殖期の雄の大きさで作り、ふだんは肌の側で先を消して低く見せる */
  const dorsalTip = curve([[0, 0.221], [0.1, 0.24], [0.25, 0.247], [0.45, 0.229], [0.7, 0.182], [0.88, 0.142], [1, 0.112]]);
  const dorsalLean = curve([[0, 0.4], [0.1, 0.422], [0.25, 0.455], [0.45, 0.498], [0.7, 0.541], [0.88, 0.56], [1, 0.561]]);
  const analAt = (u: number) => 0.638 + 0.056 * u;
  /** 尻びれは、水底に付かないように後ろへ寝かせる */
  const analTip = curve([[0, -0.066], [0.2, -0.0745], [0.45, -0.074], [0.75, -0.066], [1, -0.053]]);
  const analLean = curve([[0, 0.704], [0.2, 0.73], [0.45, 0.751], [0.75, 0.759], [1, 0.755]]);
  /** 尾びれの切れ込みは浅く、上下の葉は幅が広くて先が丸い。下の葉は水底に合わせて短い */
  const tailReach = curve([[0, 0.948], [0.2, 0.956], [0.45, 0.976], [0.7, 0.993], [0.85, 1], [0.95, 0.994], [1, 0.978]]);
  const tailSpan = curve([[0, 0], [0.2, 0.022], [0.45, 0.054], [0.7, 0.083], [0.85, 0.1], [0.95, 0.11], [1, 0.112]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: CLEAR, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: CLEAR, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.8 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0475, -0.0285, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), 0.009 + p / Math.max(1e-6, Math.abs(p)) * tailSpan(Math.abs(p)) * (p > 0 ? 1 : 0.74));
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは大きな丸いうちわ。前の縁が真横近くまで出て、水底に沿って水平に開く */
  const pectoral = fan(new Vector3(0.72 * side, -0.13, -0.68), new Vector3(-side, 0, -1), [-0.5, 0.6],
    curve([[0, 0.13], [0.12, 0.155], [0.3, 0.166], [0.55, 0.156], [0.8, 0.126], [1, 0.088]]));
  const pelvic = fan(new Vector3(0.6 * side, -0.09, -0.8), new Vector3(-side, 0, -1), [-0.5, 0.42],
    curve([[0, 0.092], [0.15, 0.108], [0.4, 0.106], [0.75, 0.084], [1, 0.06]]));
  const shoulder = (u: number) => onSkin(0.222 + 0.022 * u, lerp(-0.036, -0.0455, u), 0.003);
  const hip = (u: number) => onSkin(PELVIC_START + 0.026 * u, -0.055, 0.003);
  // 口角の皮は口が開くと下がるので、あまり動かない少し上の後ろから生やす
  const corner = onSkin(LIP.end + 0.005, cleft(LIP.end) + 0.004, 0.0015);
  const hang = new Vector3(0.45 * side, -0.62, -0.62).normalize();
  const aside = new Vector3(0, 0, 1).cross(hang).normalize();
  const ahead = new Vector3().crossVectors(hang, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2 * side;
    return corner.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(ahead, Math.sin(turn) * radius).addScaledVector(hang, reach);
  };
  return [
    {
      kind: PECTORAL, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: BARBEL.kind, rays: 3, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0002, tint: THREAD, side,
      base: (u) => around(u, 0.0034, 0), tip: (u) => around(u, 0.0012, BARBEL.length),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 腹は板のように平たい
  round: [0.94, 0.72],
  /** 目は大きく、短い鼻先のすぐ後ろの高い所にある */
  eye: { s: 0.098, y: 0.0325, radius: 0.0245 },
  gill: { s: 0.216, y: -0.012, above: 9, apex: 0.16, reach: 0.118, round: 0.01 },
  gillStep: 0.0026,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP.end, line: cleft },
  // 泥ごと餌を吸う小さな口。上あごが下へ短く伸びる
  jaw: { open: 0.5, joint: [0.074, -0.047], reach: [0.002, 0.013], veil: 0.9, lift: 0.05, throat: 0.01, flare: 0.022, flesh: 0xcfa692, rim: 0xc4a88c, deep: 0x1f100c },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
