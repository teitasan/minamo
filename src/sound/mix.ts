import { CONFIG } from '../config';
import type { Zone } from '../world/areas';
import type { Loop } from './tracks';

const S = CONFIG.sound;

/** 音を決めるのに要る、主人公のまわりの様子 */
export interface Scene {
  readonly zone: Zone;
  /** 水面からの深さ。水の外では負 */
  readonly depth: number;
  /** 空の明るさ（昼が 1、夜が 0） */
  readonly light: number;
  readonly dashing: boolean;
  /** 針に掛かり、釣り人に巻かれている */
  readonly reeling: boolean;
  /** 川の浅瀬らしさ。瀬が 1、淵が 0 */
  readonly riffle: number;
  /** 滝の音の届き具合（0〜1） */
  readonly fall: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (low: number, high: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** 水面の近さ。水面と水の外が 1、水の上の音が聞こえなくなる深さで 0 */
export const nearness = ({ zone, depth }: Pick<Scene, 'zone' | 'depth'>): number => Math.min(1, Math.max(0, 1 - depth / S.reach[zone])) ** 1.5;

/** 水の上の音で、これより高い所を削る（Hz）。深いほどこもる */
export function muffleAt(scene: Scene): number {
  const { air, surface, deep } = S.muffle;
  return scene.depth < 0 ? air : deep * (surface / deep) ** nearness(scene);
}

/** 昼・朝夕・夜の割合。入れ替わる間も、全体の大きさは変わらない */
export function hoursOf(light: number): { day: number; twilight: number; night: number } {
  const day = smooth(0.5, 0.85, light);
  const night = 1 - smooth(0.15, 0.5, light);
  return { day: Math.sqrt(day), twilight: Math.sqrt(1 - day - night), night: Math.sqrt(night) };
}

/** 鳴り続ける音の、それぞれの大きさ */
export function mixOf(scene: Scene): Record<Loop, number> {
  const { zone, dashing, reeling, riffle, fall, depth } = scene;
  const out = depth < 0;
  const near = nearness(scene);
  const ravine = zone === 'ravine', pond = zone === 'pond' || zone === 'lake' || zone === 'basin', mid = zone === 'midstream' || zone === 'upstream' || zone === 'brook';
  // 田んぼと沼は流れが止まり、カエルがよく鳴く
  const still = zone === 'farm' || zone === 'marsh', low = zone === 'downstream' || zone === 'estuary';
  const hours = hoursOf(scene.light);
  const land = low ? 0 : near;
  // 川の音は、深く潜っても少し残る
  const stream = mix(S.deepStream, 1, near);
  // カジカガエルは夕方から明け方に鳴くので、渓流の昼は、カエルの入っていない a に替える。流れの大きさは、入れ替わっても変えない
  const calm = S.loops.mountain_stream_kajika / S.loops.river_stream_a;
  const levels: Record<Loop, number> = {
    // 渓流では、浅いほど川の音に場所を譲る
    underwater_ambience: out ? 0 : mix(1, ravine ? 0.35 : 0.65, near),
    underwater_bubbles_amb: dashing && !out ? 1 : 0,
    mountain_stream_kajika: ravine ? Math.sqrt(1 - hours.day ** 2) * stream : 0,
    waterfall_1: ravine ? fall * mix(0.45, 1, near) : 0,
    pond_kingfisher: pond ? near : 0,
    frog_pond_b: still ? 1.25 * near : pond ? near : 0,
    // 低く厚い c を土台にし、浅い瀬では明るい a を重ねる。下流はほとんど c だけ
    river_stream_a: ravine ? hours.day * calm * stream : mid || low ? riffle * stream : 0,
    river_stream_c: mid || low ? (1 - 0.25 * riffle) * stream * (low ? 0.7 : 1) : 0,
    summer_day_cicada: hours.day * land,
    summer_evening_higurashi: hours.twilight * land,
    summer_night_insects: hours.night * land,
    fishing_reel: reeling ? 1 : 0,
  };
  for (const name of Object.keys(levels) as Loop[]) levels[name] *= S.loops[name];
  return levels;
}
