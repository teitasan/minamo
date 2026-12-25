import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ブルーギルの形。写真から測った割合で、体高は体長（尾びれの先まで）の4割を超え、左右に平たい */

const { lerp } = MathUtils;
const END = 0.848;

const top = curve([
  [0, 0.004], [0.008, 0.026], [0.02, 0.042], [0.05, 0.071], [0.095, 0.103], [0.13, 0.135], [0.165, 0.165], [0.217, 0.198], [0.285, 0.221],
  [0.352, 0.226], [0.42, 0.221], [0.488, 0.207], [0.555, 0.182], [0.623, 0.143], [0.685, 0.096], [0.745, 0.067], [0.795, 0.057], [0.825, 0.059], [END, 0.062],
], true);
const bottom = curve([
  [0, -0.004], [0.008, -0.022], [0.02, -0.035], [0.05, -0.066], [0.095, -0.098], [0.13, -0.124], [0.165, -0.15], [0.217, -0.178], [0.285, -0.197],
  [0.352, -0.203], [0.42, -0.202], [0.488, -0.199], [0.555, -0.182], [0.623, -0.143], [0.685, -0.095], [0.745, -0.068], [0.795, -0.06], [0.825, -0.062], [END, -0.064],
], true);
const width = curve([
  [0, 0], [0.008, 0.024], [0.02, 0.036], [0.05, 0.049], [0.095, 0.058], [0.15, 0.067], [0.217, 0.073], [0.3, 0.077],
  [0.4, 0.074], [0.5, 0.064], [0.6, 0.048], [0.69, 0.032], [0.76, 0.021], [0.81, 0.012], [END, 0.002],
], true);
const widest = curve([[0, 0], [0.1, -0.004], [0.25, -0.012], [0.45, -0.02], [0.65, -0.006], [END, -0.001]], true);
/** 側線は背に沿って高く弧を描き、尾の付け根で中ほどへ下りる */
const lateral = curve([[0, 0.05], [0.2, 0.09], [0.28, 0.116], [0.38, 0.134], [0.47, 0.13], [0.56, 0.106], [0.66, 0.058], [0.74, 0.02], [0.8, 0.005], [END, 0]]);

/**
 * えらぶたの後ろへ張り出す、耳のような黒い皮。だ円で、肌にも同じ形を描いて、体から浮いた所と一続きに見せる。
 * kind は腹びれと同じく、速く泳ぐと体に添う動きをさせ、色だけを分けるための値。from と to は、だ円の中心から見た、浮く皮を張る範囲。
 * 付け根の幅 root は、だ円からはみ出さないように狭くする
 */
export const EAR = { s: 0.266, y: 0.05, long: 0.03, tall: 0.033, kind: FIN.pelvic + 0.4, from: -0.8, to: 1.12, root: 0.68, tip: 1.5 } as const;

const DUSK = new Color(0x4e5230);
const OLIVE = new Color(0x5f6238);
const AMBER = new Color(0x94804a);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x6c6a42;
const TAIL = new Color(TAIL_ROOT);
const JET = new Color(0x0b0f14);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const spinyAt = (u: number) => 0.298 + 0.212 * u;
  const spiny = curve([[0, 0.032], [0.12, 0.052], [0.3, 0.068], [0.6, 0.074], [1, 0.078]]);
  /** 軟条は後ろへ大きく倒れ、丸い旗のように尾の付け根の上まで広がる */
  const softAt = (u: number) => 0.506 + 0.186 * u;
  const softLean = curve([[0, 0.54], [0.2, 0.612], [0.4, 0.684], [0.6, 0.738], [0.75, 0.76], [0.88, 0.755], [1, 0.728]]);
  const softTip = curve([[0, 0.279], [0.2, 0.283], [0.4, 0.268], [0.6, 0.23], [0.75, 0.188], [0.88, 0.144], [1, 0.106]]);
  const analAt = (u: number) => 0.52 + 0.178 * u;
  /** 前の3本は硬い棘で、後ろほど長い */
  const analLean = curve([[0, 0.543], [0.08, 0.558], [0.16, 0.577], [0.3, 0.632], [0.5, 0.7], [0.68, 0.74], [0.84, 0.748], [1, 0.728]]);
  const analTip = curve([[0, -0.222], [0.08, -0.243], [0.16, -0.262], [0.3, -0.287], [0.5, -0.272], [0.68, -0.228], [0.84, -0.17], [1, -0.112]]);
  /** 尾びれは中ほどが浅く切れ込み、上下の角は丸い */
  const tailReach = curve([[0, 0.966], [0.25, 0.97], [0.5, 0.982], [0.72, 0.997], [0.82, 1], [0.92, 0.978], [1, 0.918]]);
  const tailSpan = curve([[0, 0], [0.25, 0.034], [0.5, 0.07], [0.72, 0.1], [0.82, 0.115], [0.92, 0.124], [1, 0.117]]);
  return [
    {
      kind: FIN.spiny, rays: 10, spines: 10, notch: 0.24, sweep: 0.004, thickness: 0.0022, tint: DUSK, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.005), tip: (u) => along(spinyAt(u) + 0.016 + 0.018 * u, top(spinyAt(u)) + spiny(u)),
    },
    {
      kind: FIN.soft, rays: 12, spines: 0, notch: 0, sweep: 0.012, thickness: 0.003, tint: OLIVE, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.005), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 14, spines: 3, notch: 0.2, sweep: 0.012, thickness: 0.003, tint: OLIVE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: TAIL, side: 0,
      base: (u) => along(0.814 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.058, -0.06, u)),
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
  /** 胸びれは長く、上寄りの条が伸びて先が尖る */
  const pectoral = fan(new Vector3(0.34 * side, -0.06, -0.94), new Vector3(0, -1, 0), [-0.1, 0.6],
    curve([[0, 0.21], [0.08, 0.255], [0.18, 0.265], [0.35, 0.215], [0.6, 0.14], [1, 0.06]]));
  const pelvic = fan(new Vector3(0.2 * side, -0.5, -0.86), new Vector3(-0.2 * side, 0.4, -1), [-0.16, 0.42],
    curve([[0, 0.115], [0.2, 0.185], [0.45, 0.158], [0.75, 0.115], [1, 0.07]]));
  const shoulder = (u: number) => onSkin(0.268 + 0.008 * u, lerp(-0.05, -0.092, u), 0.003);
  const hip = (u: number) => onSkin(0.3 + 0.022 * u, bottom(0.31) + lerp(0.014, 0.007, u), 0.004);
  const lobe = (u: number, v: number) => {
    const up = (1 - 2 * u) * lerp(EAR.root, EAR.tip, v);
    const at = onSkin(EAR.s + EAR.long * lerp(EAR.from, EAR.to, v), EAR.y, -0.0015 - 0.0062 * v);
    // 体の丸みに合わせ、上ほど内へ傾ける
    return at.add(new Vector3(-0.0033 * up * side, EAR.tall * up, 0));
  };
  return [
    {
      kind: FIN.pectoral, rays: 13, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.1, sweep: 0.006, thickness: 0.0024, tint: OLIVE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      // 条を1本にすると、ひれの筋が出ず、なめらかな皮になる
      kind: EAR.kind, rays: 1, spines: 0, notch: 0, sweep: 0, thickness: 0.002, tint: JET, side,
      base: (u) => lobe(u, 0), tip: (u) => lobe(u, 1),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [1.1, 0.95],
  eye: { s: 0.1, y: 0.043, radius: 0.0335 },
  // 耳より上の縁は見えないが、急に前へ曲げると、段が面の粗さを越えて指のような筋になる
  gill: { s: 0.276, y: 0.045, above: 4.5, apex: 0.115, reach: 0.255, round: 0.007 },
  gillStep: 0.0038,
  lip: { start: 0.006, fall: 0.52, end: 0.056 },
  // 上あごが長く突き出し、口が丸い筒になって水ごと吸い込む
  jaw: { open: 0.56, joint: [0.092, -0.05], reach: [0.026, 0.008], veil: 0.9, lift: 0.12, throat: 0.016, flare: 0.032, flesh: 0x9c6f60, rim: 0xb7a888, deep: 0x130907 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
