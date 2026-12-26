import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ギンブナの形。写真から測った割合で、体高は体長（尾びれの先まで）の約3割。体は厚く、頭のすぐ後ろから背が盛り上がる */

const { lerp } = MathUtils;
const END = 0.818;

/**
 * 鼻先の1点では、背、腹、一番太い高さ、口の線をほぼそろえる。ただし、上下の差をなくすと面がつぶれて捨てられ、口を開いたときに上唇の裏が裂ける。
 * 背は、背びれの始まりで一番高い。そこから付け根に沿って、尾までまっすぐ下りる
 */
const top = curve([
  [0, -0.0026], [0.004, 0.0072], [0.012, 0.0205], [0.028, 0.039], [0.05, 0.0575], [0.075, 0.074], [0.1, 0.089], [0.15, 0.1155], [0.2, 0.1375], [0.25, 0.152],
  [0.3, 0.161], [0.36, 0.166], [0.4, 0.161], [0.45, 0.148], [0.5, 0.131], [0.55, 0.111], [0.6, 0.09], [0.65, 0.07], [0.7, 0.058], [0.75, 0.0535], [0.79, 0.0545], [END, 0.057],
], true);
/** 腹は、胸から尻びれの前まで平たく続き、尻びれの付け根で切れ上がる */
const bottom = curve([
  [0, -0.0034], [0.004, -0.015], [0.012, -0.0255], [0.028, -0.038], [0.05, -0.0485], [0.1, -0.067], [0.15, -0.086], [0.2, -0.105], [0.25, -0.12],
  [0.3, -0.129], [0.36, -0.133], [0.42, -0.13], [0.5, -0.122], [0.55, -0.114], [0.59, -0.1], [0.65, -0.069], [0.7, -0.057], [0.75, -0.0545], [0.79, -0.057], [END, -0.06],
], true);
const width = curve([
  [0, 0], [0.004, 0.0125], [0.012, 0.021], [0.028, 0.029], [0.05, 0.0385], [0.08, 0.048], [0.12, 0.0565], [0.18, 0.0645], [0.25, 0.071], [0.33, 0.0735],
  [0.42, 0.07], [0.5, 0.0615], [0.6, 0.0455], [0.69, 0.0295], [0.75, 0.0195], [0.79, 0.012], [END, 0.002],
], true);
const widest = curve([[0, -0.003], [0.05, -0.002], [0.12, 0], [0.3, 0.004], [0.5, 0.002], [END, -0.0015]], true);
/** 側線は、えらの上の角から浅く下がり、体の真ん中を尾までほぼまっすぐ通る */
const lateral = curve([[0, 0.036], [0.19, 0.036], [0.25, 0.019], [0.33, 0.006], [0.45, 0], [0.65, -0.003], [END, -0.0015]]);

const DUSK = new Color(0x6a664c);
const PALE = new Color(0xa39b78);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa29a7c;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 背びれの付け根は、体長の約3割と長い。前が高く、縁は内へわずかに反って、後ろへ低く流れる */
  const dorsalAt = (u: number) => 0.368 + 0.292 * u;
  const dorsalLean = curve([[0, 0.446], [0.05, 0.47], [0.11, 0.493], [0.2, 0.524], [0.35, 0.561], [0.55, 0.607], [0.78, 0.657], [1, 0.698]]);
  const dorsalTip = curve([[0, 0.254], [0.05, 0.266], [0.11, 0.264], [0.2, 0.245], [0.35, 0.206], [0.55, 0.156], [0.78, 0.109], [1, 0.076]]);
  const analAt = (u: number) => 0.586 + 0.068 * u;
  /** 尻びれは付け根が短く、前の角が長い */
  const analLean = curve([[0, 0.64], [0.14, 0.664], [0.3, 0.681], [0.55, 0.695], [0.8, 0.703], [1, 0.706]]);
  const analTip = curve([[0, -0.18], [0.14, -0.196], [0.3, -0.192], [0.55, -0.16], [0.8, -0.12], [1, -0.092]]);
  /** 尾びれの二股は浅めで、上下の葉は幅広く、先が丸い */
  const tailReach = curve([[0, 0.912], [0.2, 0.923], [0.45, 0.953], [0.66, 0.984], [0.8, 0.999], [0.88, 1], [0.95, 0.99], [1, 0.965]]);
  const tailSpan = curve([[0, 0], [0.2, 0.03], [0.45, 0.07], [0.66, 0.106], [0.8, 0.131], [0.88, 0.145], [0.95, 0.154], [1, 0.155]]);
  return [
    {
      kind: FIN.soft, rays: 20, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: DUSK, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 8, spines: 0, notch: 0, sweep: 0.005, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.788 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.051, -0.0535, u)),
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
  const pectoral = fan(new Vector3(0.4 * side, -0.26, -0.88), new Vector3(0, -1, 0), [-0.18, 0.44],
    curve([[0, 0.108], [0.14, 0.136], [0.34, 0.138], [0.68, 0.11], [1, 0.06]]));
  const pelvic = fan(new Vector3(0.24 * side, -0.62, -0.75), new Vector3(-0.2 * side, 0.3, -1), [-0.26, 0.5],
    curve([[0, 0.112], [0.18, 0.138], [0.5, 0.13], [1, 0.074]]));
  const shoulder = (u: number) => onSkin(0.222 + 0.008 * u, lerp(-0.061, -0.084, u), 0.003);
  const hip = (u: number) => onSkin(0.37 + 0.022 * u, bottom(0.38) + lerp(0.015, 0.007, u), 0.003);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.0015, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.97, 0.9],
  eye: { s: 0.08, y: 0.012, radius: 0.0235 },
  gill: { s: 0.222, y: -0.004, above: 8.5, apex: 0.112, reach: 0.137, round: 0.006 },
  gillStep: 0.0028,
  // 口は小さく、鼻先の下の端からやや斜めに下りて、目のずっと手前で終わる
  lip: { start: -0.003, fall: 0.62, end: 0.0325 },
  // 底の餌を吸い込む口。上あごが、斜め下へ短い筒になって伸びる
  jaw: { open: 0.62, joint: [0.072, -0.036], reach: [0.006, 0.008], veil: 0.85, lift: 0.1, throat: 0.011, flare: 0.022, flesh: 0xc9a08c, rim: 0xcfc3a2, deep: 0x1c0d0b },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
