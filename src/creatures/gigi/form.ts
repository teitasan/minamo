import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ギギの形。標本の写真から測った割合で、背びれの前が一番高い三角の背、くびれた尾の付け根、深い二股の尾びれをもつ */

const { lerp } = MathUtils;
const END = 0.868;

/** 平たい額がまっすぐ上がり、背びれの付け根が一番高い。鼻先は下あごより前へ出る */
const top = curve([
  [0, -0.0055], [0.003, 0.0055], [0.008, 0.0135], [0.016, 0.0195], [0.03, 0.0258], [0.06, 0.0342], [0.1, 0.0425], [0.15, 0.0505], [0.2, 0.0575],
  [0.255, 0.0652], [0.31, 0.0655], [0.38, 0.061], [0.48, 0.0575], [0.58, 0.0535], [0.66, 0.0465], [0.72, 0.0395], [0.76, 0.0375], [0.8, 0.0395],
  [0.83, 0.0405], [0.85, 0.037], [0.861, 0.0305], [END, 0.0235],
], true);
const bottom = curve([
  [0, -0.0115], [0.003, -0.0178], [0.008, -0.0215], [0.014, -0.0248], [0.02, -0.0315], [0.03, -0.0405], [0.045, -0.0468], [0.07, -0.0532], [0.11, -0.0605],
  [0.16, -0.0665], [0.22, -0.0725], [0.3, -0.0785], [0.37, -0.0775], [0.44, -0.0715], [0.52, -0.0655], [0.58, -0.0565], [0.65, -0.0425], [0.71, -0.0335], [0.76, -0.0315], [0.8, -0.0345],
  [0.83, -0.036], [0.85, -0.033], [0.861, -0.0265], [END, -0.0195],
], true);
/** 頭は丸く幅があり、背びれから後ろは左右に平たくなる */
const width = curve([
  [0, 0], [0.003, 0.015], [0.008, 0.0238], [0.016, 0.0315], [0.03, 0.0402], [0.05, 0.0485], [0.08, 0.0565], [0.12, 0.0635], [0.17, 0.0675],
  [0.23, 0.067], [0.3, 0.0622], [0.38, 0.0538], [0.46, 0.0442], [0.55, 0.034], [0.65, 0.0245], [0.74, 0.0178], [0.8, 0.0135], [0.83, 0.0098], [0.85, 0.006], [END, 0.002],
], true);
const widest = curve([[0, -0.0085], [0.02, -0.0075], [0.05, -0.0075], [0.1, -0.0105], [0.2, -0.013], [0.35, -0.012], [0.5, -0.005], [0.65, 0.002], [0.76, 0.003], [END, 0.002]], true);
/** 側線は、えらの上からわずかに下がり、尾の付け根までまっすぐ続く */
const lateral = curve([[0, 0.012], [0.15, 0.021], [0.25, 0.018], [0.4, 0.0085], [0.6, 0.004], [END, 0.002]]);

const DORSAL = new Color(0x5d5238);
const ADIPOSE = new Color(0x7a6634);
const ANAL = new Color(0x6b6248);
const PECTORAL = new Color(0x5f5540);
const PELVIC = new Color(0x6f664e);
const WHISKER = new Color(0x6b5a3e);
const PALE_WHISKER = new Color(0xd9ccae);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x5c4c26;
const TAIL = new Color(TAIL_ROOT);

/** 口ひげ。ひれの部品で細い管を作るので、腹びれの仲間として小さく揺れ、色だけを塗り分ける。鼻と上あごの2対は暗く、下あごの2対は白い */
export const BARBEL = 4.2;
export const CHIN_BARBEL = 4.4;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

export const DORSAL_BASE = [0.272, 0.392] as const;
export const ADIPOSE_BASE = [0.575, 0.708] as const;
export const ANAL_BASE = [0.525, 0.7] as const;
/** 尾びれの上下の先と、真ん中の切れ込みの奥 */
export const FORK = { tip: 1, notch: 0.902 } as const;

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 背びれは、太い棘が前に立つ、高くとがった三角の帆 */
  const dorsalTip = curve([[0, 0.166], [0.14, 0.185], [0.3, 0.174], [0.5, 0.148], [0.72, 0.119], [0.88, 0.0985], [1, 0.0845]]);
  const dorsalLean = curve([[0, 0.348], [0.14, 0.37], [0.3, 0.387], [0.5, 0.403], [0.72, 0.4155], [0.88, 0.419], [1, 0.416]]);
  const adiposeAt = (u: number) => lerp(...ADIPOSE_BASE, u);
  const adiposeTall = curve([[0, 0.001], [0.2, 0.0085], [0.45, 0.02], [0.68, 0.0305], [0.85, 0.033], [0.95, 0.0265], [1, 0.0155]]);
  const adiposeLean = curve([[0, 0], [0.5, 0.004], [0.85, 0.016], [1, 0.026]]);
  const analAt = (u: number) => lerp(...ANAL_BASE, u);
  /** 水底に伏せるので、写真より浅く畳んだ姿にする */
  const analTip = curve([[0, -0.079], [0.15, -0.1005], [0.35, -0.1135], [0.55, -0.1095], [0.75, -0.0895], [0.9, -0.0665], [1, -0.0495]]);
  const analLean = curve([[0, 0.545], [0.15, 0.575], [0.35, 0.621], [0.55, 0.667], [0.75, 0.705], [0.9, 0.7275], [1, 0.7315]]);
  /** 尾びれは真ん中が深く切れ込み、上下の葉の先は丸い */
  const tailReach = curve([[0, FORK.notch], [0.12, 0.908], [0.3, 0.934], [0.5, 0.967], [0.7, 0.988], [0.84, FORK.tip], [0.94, 0.99], [1, 0.96]]);
  const tailSpan = curve([[0, 0], [0.12, 0.0135], [0.3, 0.034], [0.5, 0.056], [0.7, 0.0775], [0.84, 0.0925], [0.94, 0.1005], [1, 0.1005]]);
  const tailRoot = curve([[0, 0], [0.5, 0.0205], [0.8, 0.0325], [1, 0.0365]]);
  return [
    {
      kind: FIN.soft, rays: 8, spines: 1, notch: 0.1, sweep: 0.006, thickness: 0.003, tint: DORSAL, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.adipose, rays: 8, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: ADIPOSE, side: 0,
      base: (u) => along(adiposeAt(u), top(adiposeAt(u)) - 0.004), tip: (u) => along(adiposeAt(u) + adiposeLean(u), top(adiposeAt(u)) + adiposeTall(u)),
    },
    {
      kind: FIN.anal, rays: 18, spines: 0, notch: 0, sweep: 0.006, thickness: 0.003, tint: ANAL, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.0035, tint: TAIL, side: 0,
      base: (u) => {
        const p = 1 - 2 * u;
        return along(0.852 - 0.034 * Math.abs(p) ** 2.4, Math.sign(p) * tailRoot(Math.abs(p)) + 0.002);
      },
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.001);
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
 * 口ひげは4対。鼻の1対は立ち、上あごの1対は胸びれまで届き、下あごに2対の白いひげがある。
 * 共通の部品では、ひれは下あごと一緒に動かせない。下あごの2対は、口を開いても動かない、あごの関節の後ろに置く
 */
const WHISKERS: readonly Whisker[] = [
  { kind: BARBEL, tint: WHISKER, root: [0.034, 0.021, 0.004], to: [0.3, 0.92, -0.05], long: 0.09, bow: 0.016, thick: [0.0021, 0.0006] },
  { kind: BARBEL, tint: WHISKER, root: [0.026, -0.0195, 0.005], to: [0.5, -0.1, -0.84], long: 0.262, bow: 0.052, thick: [0.003, 0.0006] },
  { kind: CHIN_BARBEL, tint: PALE_WHISKER, root: [0.083, -0.044, 0.005], to: [0.7, -0.48, 0.36], long: 0.108, bow: 0.024, thick: [0.0023, 0.0006] },
  { kind: CHIN_BARBEL, tint: PALE_WHISKER, root: [0.082, -0.0515, 0.003], to: [0.3, -0.6, 0.74], long: 0.082, bow: 0.012, thick: [0.002, 0.0006] },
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
    kind, rays: 3, spines: 0, notch: 0, sweep: bow, thickness: 0.0002, tint, side,
    base: (u) => around(u, thick[0], 0), tip: (u) => around(u, thick[1], long),
  };
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは、前の縁に太い棘をもつ、とがったうちわ。水底に沿って張り出す */
  const pectoral = fan(new Vector3(0.7 * side, -0.24, -0.68), new Vector3(-0.2 * side, -0.4, -0.9), [-0.3, 0.6],
    curve([[0, 0.118], [0.14, 0.13], [0.35, 0.117], [0.65, 0.086], [1, 0.05]]));
  const pelvic = fan(new Vector3(0.42 * side, -0.36, -0.83), new Vector3(-0.4 * side, 0.1, -1), [-0.35, 0.45],
    curve([[0, 0.066], [0.25, 0.0815], [0.6, 0.075], [1, 0.047]]));
  const shoulder = (u: number) => onSkin(0.196 + 0.014 * u, lerp(-0.037, -0.053, u), 0.005);
  const hip = (u: number) => onSkin(0.428 + 0.024 * u, bottom(0.44) + lerp(0.0125, 0.0075, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 8, spines: 1, notch: 0.06, sweep: 0.004, thickness: 0.003, tint: PECTORAL, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 0, notch: 0, sweep: 0.003, thickness: 0.002, tint: PELVIC, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    ...WHISKERS.map((one) => whisker(surface, side, one)),
  ];
}

/** 口は鼻先の下側に開き、目の手前で終わる。前では、張り出した鼻先の裏側を通る */
const LIP = { start: -0.0155, fall: 0.35, end: 0.047 } as const;
const under = (s: number) => Math.max(LIP.start - LIP.fall * s, lerp(widest(s), bottom(s), 0.86));
/** 前の端だけは、丸い鼻先の面に沿わせる。輪切りの中での高さの割合を、鼻先までそろえる */
const LIP_FRONT = LIP.end * 0.1;
const low = (widest(LIP_FRONT) - under(LIP_FRONT)) / (widest(LIP_FRONT) - bottom(LIP_FRONT));
const cleft = (s: number) => (s < LIP_FRONT ? lerp(widest(s), bottom(s), low) : under(s));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.94, 0.84],
  eye: { s: 0.066, y: 0.0135, radius: 0.0128 },
  gill: { s: 0.198, y: -0.016, above: 8, apex: 0.112, reach: 0.1, round: 0.015 },
  gillStep: 0.0028,
  lip: { ...LIP, line: cleft },
  // 鼻先の下に開く、横に広い口。水底の虫や小魚を吸い込む
  jaw: { open: 0.74, joint: [0.0565, -0.036], reach: [0.004, 0.003], veil: 0.42, lift: 0.18, throat: 0.009, flare: 0.02, flesh: 0xd9a596, rim: 0xe2cdb0, deep: 0x431c18 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
