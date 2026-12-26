import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** コイの形。写真から測った割合で、体高は体長（尾びれの先まで）の約0.26。フナより低く、丸太のように厚い。頭が大きく、口先が長い */

const { lerp } = MathUtils;
const END = 0.835;

/**
 * 背は、頭からうなじまでゆるい弓なりに上がり、背びれの始まりの少し前から平らになって、付け根に沿って長く下りる。
 * 鼻先の1点（s = 0）では、背、腹、一番太い高さ、口の線の値をほぼそろえる。ずれると、口の前の端で唇が合わさらない
 */
const top = curve([
  [0, -0.0056], [0.004, 0.0065], [0.012, 0.0178], [0.025, 0.0295], [0.04, 0.0405], [0.06, 0.0535], [0.08, 0.067], [0.1, 0.0795], [0.13, 0.0965], [0.16, 0.1105], [0.2, 0.1245],
  [0.25, 0.1355], [0.3, 0.1415], [0.36, 0.144], [0.4, 0.1425], [0.45, 0.1365], [0.5, 0.1275], [0.55, 0.1155], [0.6, 0.1005], [0.65, 0.0835], [0.7, 0.0675], [0.74, 0.0575], [0.78, 0.053], [0.81, 0.0535], [END, 0.057],
], true);
/** 頭の下は平たい。腹は、胸から腹びれまでゆるく下がり、尻びれの付け根で切れ上がる */
const bottom = curve([
  [0, -0.0064], [0.004, -0.0185], [0.012, -0.0285], [0.025, -0.0365], [0.04, -0.0445], [0.06, -0.0505], [0.1, -0.0595], [0.15, -0.0735], [0.2, -0.0885],
  [0.25, -0.1015], [0.3, -0.1115], [0.36, -0.1185], [0.42, -0.1205], [0.5, -0.1175], [0.56, -0.1105], [0.62, -0.0965], [0.66, -0.0805], [0.7, -0.0655], [0.74, -0.0555], [0.78, -0.0515], [0.81, -0.0525], [END, -0.056],
], true);
/** 頭から肩まで幅が広く、輪切りは丸い */
const width = curve([
  [0, 0], [0.004, 0.0135], [0.012, 0.0225], [0.025, 0.0305], [0.045, 0.0385], [0.08, 0.0515], [0.12, 0.0625], [0.16, 0.0685], [0.22, 0.0735], [0.3, 0.0785],
  [0.4, 0.0785], [0.5, 0.0695], [0.6, 0.0535], [0.7, 0.0365], [0.76, 0.0255], [0.8, 0.0155], [END, 0.002],
], true);
const widest = curve([[0, -0.006], [0.05, -0.004], [0.12, 0], [0.3, 0.008], [0.5, 0.006], [END, 0]], true);
/** 側線は、えらの上の角から浅く下がり、体の真ん中を尾までほぼまっすぐ通る */
const lateral = curve([[0, 0.042], [0.21, 0.042], [0.27, 0.029], [0.36, 0.017], [0.5, 0.0085], [0.65, 0.003], [END, 0.0005]]);

const DUSK = new Color(0x5d5236);
const RUST = new Color(0xa86f3c);
const TAN = new Color(0x9c8357);
const LIP = new Color(0xb98a5e);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x86703f;
const TAIL = new Color(TAIL_ROOT);

/** 口ひげの種類の値。ひれの部品で細い管を作るので、腹びれの仲間として小さく揺れ、色だけを塗り分ける */
export const BARBEL = 4.2;
/** 背びれの付け根の範囲 */
export const DORSAL = { from: 0.385, to: 0.715 } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれの付け根は、体長の約3分の1とフナより長い。前だけが帆のように立ち、後ろは低い帯になって続く */
  const dorsalAt = (u: number) => lerp(DORSAL.from, DORSAL.to, u);
  const dorsalLean = curve([[0, 0.436], [0.05, 0.458], [0.11, 0.479], [0.2, 0.507], [0.32, 0.543], [0.5, 0.599], [0.7, 0.661], [0.88, 0.713], [1, 0.741]]);
  const dorsalTip = curve([[0, 0.224], [0.05, 0.241], [0.11, 0.2395], [0.2, 0.217], [0.32, 0.188], [0.5, 0.1575], [0.7, 0.127], [0.88, 0.0985], [1, 0.0755]]);
  const analAt = (u: number) => 0.636 + 0.062 * u;
  const analLean = curve([[0, 0.69], [0.14, 0.706], [0.3, 0.718], [0.55, 0.728], [0.8, 0.733], [1, 0.734]]);
  const analTip = curve([[0, -0.166], [0.14, -0.179], [0.3, -0.176], [0.55, -0.154], [0.8, -0.124], [1, -0.096]]);
  /** 尾びれは大きく、二股は中ほどの深さ。上下の葉は幅広く、先はわずかに丸い */
  const tailReach = curve([[0, 0.897], [0.2, 0.907], [0.45, 0.938], [0.68, 0.973], [0.84, 0.996], [0.93, 1], [1, 0.982]]);
  const tailSpan = curve([[0, 0], [0.2, 0.031], [0.45, 0.073], [0.68, 0.11], [0.84, 0.133], [0.93, 0.144], [1, 0.149]]);
  return [
    {
      kind: FIN.soft, rays: 21, spines: 1, notch: 0.05, sweep: 0.006, thickness: 0.0022, tint: DUSK, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 8, spines: 1, notch: 0.05, sweep: 0.005, thickness: 0.0022, tint: RUST, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.804 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0505, -0.0495, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) + 0.001);
      },
    },
  ];
}

interface Whisker {
  /** 付け根。鼻先からの位置、高さ、皮の下へ沈める深さ */
  readonly root: readonly [s: number, y: number, sink: number];
  readonly to: readonly [x: number, y: number, z: number];
  readonly long: number;
  readonly thick: readonly [root: number, tip: number];
}
/**
 * 口ひげは2対。上唇の後ろに短い1対、口角に太く長い1対。
 * 共通の部品では、ひげは下あごと一緒に動かない。口が開くと口角の皮が下がるので、あまり動かない少し上と後ろから生やす
 */
export const WHISKERS: readonly Whisker[] = [
  { root: [0.029, -0.0145, 0.003], to: [0.62, -0.78, 0.1], long: 0.028, thick: [0.0025, 0.0008] },
  { root: [0.047, -0.0315, 0.003], to: [0.5, -0.84, -0.22], long: 0.047, thick: [0.0036, 0.001] },
];

function barbels(surface: Surface, side: number): FinPlan[] {
  return WHISKERS.map(({ root: [s, y, sink], to, long, thick }) => {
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
      kind: BARBEL, rays: 4, spines: 0, notch: 0, sweep: long * 0.08, thickness: 0.0002, tint: LIP, side,
      base: (u) => around(u, thick[0], 0), tip: (u) => around(u, thick[1], long),
    };
  });
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは低い所から生え、大きく丸い。先は腹びれの手前まで届く */
  const pectoral = fan(new Vector3(0.44 * side, -0.3, -0.85), new Vector3(0, -1, 0), [-0.2, 0.5],
    curve([[0, 0.118], [0.13, 0.144], [0.34, 0.147], [0.68, 0.12], [1, 0.068]]));
  const pelvic = fan(new Vector3(0.28 * side, -0.6, -0.75), new Vector3(-0.2 * side, 0.3, -1), [-0.26, 0.52],
    curve([[0, 0.102], [0.18, 0.122], [0.5, 0.116], [1, 0.068]]));
  const shoulder = (u: number) => onSkin(0.222 + 0.01 * u, lerp(-0.045, -0.069, u), 0.003);
  const hip = (u: number) => onSkin(0.4 + 0.024 * u, bottom(0.41) + lerp(0.016, 0.0075, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: TAN, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: RUST, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    ...barbels(surface, side),
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.97, 0.88],
  /** 目は小さく、頭の高い所にある */
  eye: { s: 0.079, y: 0.036, radius: 0.0165 },
  gill: { s: 0.216, y: -0.002, above: 5.5, apex: 0.122, reach: 0.131, round: 0.006 },
  gillStep: 0.0028,
  // 口は、鼻先の下の端から斜めに下りて、目のずっと手前で終わる。唇は厚い
  lip: { start: -0.006, fall: 0.72, end: 0.042 },
  // 上あごが斜め下へ長く突き出し、底の餌を吸い込む筒になる
  jaw: { open: 0.56, joint: [0.074, -0.034], reach: [0.006, 0.014], veil: 0.98, lift: 0.1, throat: 0.012, flare: 0.023, flesh: 0xc98f78, rim: 0xd9a582, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
