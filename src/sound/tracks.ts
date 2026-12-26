/**
 * 音の素材（public/audio/）の扱い方。出典と使用条件は public/audio/README.md。
 * 録音ごとに元の音量が違うので、測った値（lufs）で揃えてから、config.ts の大きさを掛ける
 */

/** 揃える先の音量（LUFS） */
export const LEVEL = -24;

export interface Track {
  /** 素材の平均の音量（LUFS、ffmpeg の ebur128 で測った値） */
  readonly lufs: number;
  /** 繰り返しに使う範囲（秒）。頭と尾の無音や、だんだん大きくなる所を外す。負なら終わりから測る */
  readonly span: readonly [from: number, to: number];
  /** つなぎ目で、尾と頭を重ねる長さ（秒） */
  readonly seam: number;
  /** 音量が変わるときの、なめらかさ（秒） */
  readonly fade: number;
  /** 通り道。under は水中で録った音、outside は水の上の音、direct はこもらせない音 */
  readonly route: 'under' | 'outside' | 'direct';
  /** これより低い、録音の雑音を削る（Hz） */
  readonly cut?: number;
}

const outside = (lufs: number, more: Partial<Track> = {}): Track => ({ lufs, span: [0.15, -0.15], seam: 2, fade: 0.5, route: 'outside', ...more });

/** 鳴り続ける音 */
export const LOOPS = {
  underwater_ambience: { lufs: -29.2, span: [0.1, -0.1], seam: 2, fade: 0.1, route: 'under' },
  underwater_bubbles_amb: { lufs: -16.1, span: [0.3, -0.4], seam: 1, fade: 0.12, route: 'under' },
  mountain_stream_kajika: outside(-19.4),
  waterfall_1: outside(-19.5, { fade: 0.3 }),
  pond_kingfisher: outside(-30.5),
  // 元がとても小さく、低い雑音が目立つ
  frog_pond_b: outside(-62.2, { cut: 250 }),
  river_stream_a: outside(-21.9),
  river_stream_c: outside(-19.6),
  summer_day_cicada: outside(-23.5),
  summer_evening_higurashi: outside(-29.2),
  summer_night_insects: outside(-25.6),
  fishing_reel: { lufs: -24.2, span: [1.2, -1.6], seam: 0.4, fade: 0.05, route: 'direct', cut: 120 },
} as const satisfies Record<string, Track>;
export type Loop = keyof typeof LOOPS;
export const LOOP_NAMES = Object.keys(LOOPS) as Loop[];

/** 一度だけ鳴る音の、素材の名前 */
export const SHOTS = {
  strike: 'underwater_gulp_gobo',
  leap: 'water_splash_1',
  plunge: 'dive_underwater',
  landed: 'fish_rampage_surface',
  stir: 'underwater_movement',
} as const;
export type Shot = keyof typeof SHOTS;

/** underwater_movement は、約3秒おきに16回の水音が入った録音。一つずつ切り出して使う。始まりの秒数 */
export const STIRS = [0.15, 3.2, 6.05, 9.1, 12, 15.15, 18.2, 21, 24.15, 27.3, 30.05, 33.05, 36, 39, 42.15, 45] as const;
export const STIR_TIME = 1.1;
