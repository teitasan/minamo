import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** アカザの形。写真から測った割合で、平たく幅の広い頭のあとは、太さがほとんど変わらないまま左右に平たくなり、低い脂びれが丸い尾びれに続く */

const { lerp } = MathUtils;
const END = 0.874;

/** 背は、うなじから尾びれまでほぼまっすぐ。体の端は、尾びれの上に丸く終わる */
const top = curve([
  [0, -0.0185], [0.003, -0.0095], [0.008, -0.002], [0.016, 0.0062], [0.028, 0.0145], [0.045, 0.0235], [0.07, 0.0335], [0.1, 0.0425], [0.14, 0.0505],
  [0.19, 0.0568], [0.25, 0.0598], [0.35, 0.061], [0.5, 0.0605], [0.62, 0.0598], [0.72, 0.0585], [0.78, 0.0565], [0.82, 0.0525], [0.845, 0.0475], [0.86, 0.0405], [0.869, 0.0335], [END, 0.0275],
], true);
const bottom = curve([
  [0, -0.0235], [0.003, -0.0305], [0.008, -0.0372], [0.016, -0.0445], [0.028, -0.0508], [0.045, -0.0565], [0.07, -0.0612], [0.1, -0.0642], [0.15, -0.068],
  [0.21, -0.0712], [0.27, -0.071], [0.35, -0.0668], [0.43, -0.0612], [0.52, -0.0562], [0.62, -0.0535], [0.72, -0.0525], [0.78, -0.051], [0.82, -0.047], [0.845, -0.042], [0.86, -0.035], [0.869, -0.028], [END, -0.022],
], true);
/** 口先は、上から見ると横いっぱいに丸い。ほおが一番広い */
const width = curve([
  [0, 0], [0.003, 0.0205], [0.008, 0.031], [0.016, 0.0395], [0.03, 0.0478], [0.05, 0.0545], [0.08, 0.0605], [0.115, 0.0635], [0.16, 0.063],
  [0.22, 0.0602], [0.3, 0.0552], [0.4, 0.0478], [0.5, 0.04], [0.6, 0.0315], [0.7, 0.0225], [0.77, 0.0155], [0.82, 0.0098], [0.85, 0.0055], [END, 0.002],
], true);
const widest = curve([[0, -0.021], [0.016, -0.0185], [0.05, -0.0165], [0.1, -0.0135], [0.2, -0.01], [0.4, -0.002], [0.6, 0.0035], [END, 0.0025]], true);
/** 側線は、胸びれの上にだけある。その後ろは、体の真ん中を通る暗い筋になる */
const lateral = curve([[0, 0.002], [0.1, 0.011], [0.2, 0.012], [0.4, 0.006], [0.6, 0.004], [END, 0.0025]]);

const DORSAL = new Color(0x9a5020);
const ANAL = new Color(0xa9743c);
const ADIPOSE = new Color(0xe0661a);
const PECTORAL = new Color(0xb8702f);
const PELVIC = new Color(0xb98a4e);
const WHISKER = new Color(0xb0602a);
const PALE_WHISKER = new Color(0xe29a52);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xc87a38;
const TAIL = new Color(TAIL_ROOT);

/** 口ひげ。ひれの部品で細い管を作るので、腹びれの仲間として小さく揺れ、色だけを塗り分ける。鼻と上あごの2対は暗く、下あごの2対は淡い */
export const BARBEL = 4.2;
export const CHIN_BARBEL = 4.4;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

export const DORSAL_BASE = [0.213, 0.297] as const;
export const ADIPOSE_BASE = [0.47, 0.738] as const;
export const ANAL_BASE = [0.53, 0.686] as const;
/** 尾びれの付け根は、体の端だけでなく、背と腹の縁を前へ回り込む */
export const TAIL_FRONT = 0.757;

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 背びれは前寄りにある、丸い小さなうちわ。前の縁の下半分に棘が隠れる */
  const dorsalTip = curve([[0, 0.092], [0.2, 0.1145], [0.45, 0.122], [0.7, 0.112], [0.9, 0.093], [1, 0.078]]);
  const dorsalLean = curve([[0, 0.255], [0.2, 0.29], [0.45, 0.313], [0.7, 0.329], [0.9, 0.33], [1, 0.32]]);
  const adiposeAt = (u: number) => lerp(...ADIPOSE_BASE, u);
  const adiposeTall = curve([[0, 0.001], [0.2, 0.006], [0.5, 0.0145], [0.75, 0.0205], [0.92, 0.0195], [1, 0.012]]);
  const adiposeLean = curve([[0, 0], [0.7, 0.004], [1, 0.012]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  /** 水底に伏せるので、写真より浅く畳んだ姿にする */
  const analTip = curve([[0, -0.062], [0.2, -0.0755], [0.45, -0.0845], [0.7, -0.083], [0.9, -0.0715], [1, -0.0605]]);
  const analLean = curve([[0, 0.551], [0.2, 0.594], [0.45, 0.644], [0.7, 0.688], [0.9, 0.713], [1, 0.711]]);
  /** 尾びれは、縦にも広い丸いうちわ */
  const tailRoot = curve([[0, 0], [0.4, 0.0205], [0.7, 0.0375], [0.88, 0.0475], [1, 0.0535]]);
  const tailReach = curve([[0, 1], [0.25, 0.9965], [0.5, 0.981], [0.7, 0.951], [0.86, 0.902], [0.95, 0.85], [1, 0.8]]);
  const tailSpan = curve([[0, 0], [0.25, 0.029], [0.5, 0.0545], [0.7, 0.0705], [0.86, 0.0775], [0.95, 0.0755], [1, 0.0685]]);
  return [
    {
      kind: FIN.soft, rays: 7, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.adipose, rays: 12, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: ADIPOSE, side: 0,
      base: (u) => along(adiposeAt(u), top(adiposeAt(u)) - 0.004), tip: (u) => along(adiposeAt(u) + adiposeLean(u), top(adiposeAt(u)) + adiposeTall(u)),
    },
    {
      kind: FIN.anal, rays: 16, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: ANAL, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 25, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => {
        const p = 1 - 2 * u;
        return along(0.856 - (0.856 - TAIL_FRONT) * Math.abs(p) ** 2.6, Math.sign(p) * tailRoot(Math.abs(p)) + 0.0025);
      },
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.0025);
      },
    },
  ];
}

interface Whisker {
  readonly kind: number;
  readonly tint: Color;
  /** 付け根。鼻先からの位置、高さ、皮の下へ沈める深さ */
  readonly root: readonly [s: number, y: number, sink: number];
  readonly to: readonly [x: number, y: number, z: number];
  readonly long: number;
  /** 途中が前へふくらむ量 */
  readonly bow: number;
  readonly thick: readonly [root: number, tip: number];
}
/**
 * 口ひげは4対。鼻の穴の後ろ、上あごの角、下あごに2対。付け根が太く、先へ細くなる。
 * 共通の部品では、ひれは下あごと一緒に動かせない。下あごの2対は、口を開いても動かない、あごの関節の後ろに置く。
 * 水底に伏せるので、下あごのひげは下へ垂らさず、前と横へ広げる
 */
const WHISKERS: readonly Whisker[] = [
  { kind: BARBEL, tint: WHISKER, root: [0.034, 0.0125, 0.006], to: [0.42, 0.88, 0.05], long: 0.086, bow: 0.022, thick: [0.0035, 0.0007] },
  { kind: BARBEL, tint: WHISKER, root: [0.021, -0.021, 0.0085], to: [0.86, 0.05, -0.38], long: 0.128, bow: 0.042, thick: [0.0042, 0.0008] },
  { kind: CHIN_BARBEL, tint: PALE_WHISKER, root: [0.077, -0.05, 0.007], to: [0.84, -0.22, 0.12], long: 0.096, bow: 0.03, thick: [0.0037, 0.0007] },
  { kind: CHIN_BARBEL, tint: PALE_WHISKER, root: [0.076, -0.0575, 0.003], to: [0.46, -0.24, 0.84], long: 0.072, bow: 0.006, thick: [0.0031, 0.0006] },
];

/** 先の細い管 */
function whisker(surface: Surface, side: number, { kind, tint, root: [s, y, sink], to, long, bow, thick }: Whisker): FinPlan {
  const root = surface.at(s, surface.angleAt(s, y));
  root.x -= sink;
  const out = new Vector3(...to).normalize();
  const aside = new Vector3(0, 0, 1).addScaledVector(out, -out.z).normalize();
  const over = new Vector3().crossVectors(out, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2;
    const at = root.clone().addScaledVector(out, reach).addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(over, Math.sin(turn) * radius);
    return at.setX(at.x * side);
  };
  return {
    kind, rays: 4, spines: 0, notch: 0, sweep: bow, thickness: 0.0002, tint, side,
    base: (u) => around(u, thick[0], 0), tip: (u) => around(u, thick[1], long),
  };
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは、前の縁に毒の棘をもつ丸いうちわ。水底に沿って横へ張り出す */
  const pectoral = fan(new Vector3(0.8 * side, -0.14, -0.58), new Vector3(-0.1 * side, -0.5, -0.86), [-0.34, 0.66],
    curve([[0, 0.088], [0.14, 0.111], [0.35, 0.121], [0.65, 0.108], [0.88, 0.08], [1, 0.058]]));
  const pelvic = fan(new Vector3(0.5 * side, -0.24, -0.83), new Vector3(-0.4 * side, 0.1, -1), [-0.4, 0.5],
    curve([[0, 0.051], [0.25, 0.066], [0.6, 0.065], [1, 0.043]]));
  const shoulder = (u: number) => onSkin(0.166 + 0.014 * u, lerp(-0.034, -0.05, u), 0.004);
  const hip = (u: number) => onSkin(0.372 + 0.022 * u, bottom(0.382) + lerp(0.0115, 0.007, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0025, tint: PECTORAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 7, spines: 0, notch: 0, sweep: 0.002, thickness: 0.0015, tint: PELVIC, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    ...WHISKERS.map((one) => whisker(surface, side, one)),
  ];
}

/** 口は口先のすぐ下に横へ裂け、目の手前で終わる */
const LIP = { start: -0.0265, fall: 0.26, end: 0.044 } as const;
/** 前の端だけは、丸い口先の面に沿わせる。輪切りの中での高さの割合を、口先までそろえる */
const LIP_FRONT = LIP.end * 0.1;
const straight = (s: number) => LIP.start - LIP.fall * s;
const low = (widest(LIP_FRONT) - straight(LIP_FRONT)) / (widest(LIP_FRONT) - bottom(LIP_FRONT));
const cleft = (s: number) => (s < LIP_FRONT ? lerp(widest(s), bottom(s), low) : straight(s));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.9, 0.8],
  /** 目はごく小さく、平たい頭の上寄りにある */
  eye: { s: 0.058, y: 0.0085, radius: 0.0078 },
  gill: { s: 0.17, y: -0.012, above: 9, apex: 0.104, reach: 0.092, round: 0.014 },
  gillStep: 0.0022,
  lip: { ...LIP, line: cleft },
  // 横に広い、小さな口。石の間の虫を吸い込む
  jaw: { open: 0.74, joint: [0.0515, -0.037], reach: [0.003, 0.002], veil: 0.36, lift: 0.14, throat: 0.007, flare: 0.014, flesh: 0xd88a74, rim: 0xdca070, deep: 0x4a1510 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
