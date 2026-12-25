import type { SpeciesId } from '../creatures/species';

export interface Entry {
  readonly count: number;
  /** 食べた中で最大の体長（cm） */
  readonly largest: number;
}

/** 遊び終わっても残る記録。図鑑に使う */
export interface Records {
  readonly eaten: Partial<Record<SpeciesId, Entry>>;
  readonly bestSize: number;
  /** 一番長くつないだ血筋の世代数。1代目で終わったときも数える */
  readonly bestGeneration: number;
  /** 糸を切って奪ったルアーの数。どの生き物に似せたものかで分ける */
  readonly lures: Partial<Record<SpeciesId, number>>;
}

/** 記録をしまう名前 */
export const RECORDS_KEY = 'minamo.records';

export const emptyRecords = (): Records => ({ eaten: {}, bestSize: 0, bestGeneration: 0, lures: {} });

export function addCatch(records: Records, id: SpeciesId, preySize: number): Records {
  const before = records.eaten[id];
  const entry: Entry = {
    count: (before?.count ?? 0) + 1,
    largest: Math.max(before?.largest ?? 0, preySize),
  };
  return { ...records, eaten: { ...records.eaten, [id]: entry } };
}

export const addLure = (records: Records, id: SpeciesId): Records => ({
  ...records,
  lures: { ...records.lures, [id]: (records.lures[id] ?? 0) + 1 },
});

export const reach = (records: Records, size: number): Records =>
  size > records.bestSize ? { ...records, bestSize: size } : records;

export const reachGeneration = (records: Records, generation: number): Records =>
  generation > records.bestGeneration ? { ...records, bestGeneration: generation } : records;

const isAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** 保存した文字列から戻す。壊れている部分は捨てる */
export function parseRecords(text: string | null, known: readonly SpeciesId[]): Records {
  try {
    const data = JSON.parse(text ?? 'null');
    const eaten: Partial<Record<SpeciesId, Entry>> = {};
    for (const id of known) {
      const entry = data?.eaten?.[id];
      if (isAmount(entry?.count) && isAmount(entry?.largest)) eaten[id] = { count: entry.count, largest: entry.largest };
    }
    const lures: Partial<Record<SpeciesId, number>> = {};
    for (const id of known) {
      const count = data?.lures?.[id];
      if (isAmount(count) && count > 0) lures[id] = count;
    }
    return {
      eaten,
      bestSize: isAmount(data?.bestSize) ? data.bestSize : 0,
      bestGeneration: isAmount(data?.bestGeneration) ? data.bestGeneration : 0,
      lures,
    };
  } catch {
    return emptyRecords();
  }
}
