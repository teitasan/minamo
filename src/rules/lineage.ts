import { CONFIG } from '../config';
import type { SpeciesId } from '../creatures/species';
import type { AreaId } from '../world/areas';

const F = CONFIG.family;
const H = CONFIG.heritage;

/** 食べたものから身につき、子に受け継ぐ力 */
export type Trait = keyof typeof H.effects;
export const TRAITS = Object.keys(H.effects) as Trait[];

/** 力ごとの伸び（0〜100） */
export type Levels = Readonly<Record<Trait, number>>;
/** 種ごとに、どれだけ食べてきたか。一族の名前になる */
export type Diet = Readonly<Partial<Record<SpeciesId, number>>>;

/** 血筋。世代をまたいで残るもの */
export interface Lineage {
  /** 何代目か。はじめは 1 */
  readonly generation: number;
  readonly traits: Levels;
  readonly diet: Diet;
  /** 稚魚を守る親の体長（cm）。初代にはいない */
  readonly parentSize: number | null;
  /** 生まれた水域 */
  readonly home: AreaId;
  /** 初めて大滝を越えたのは何代目か。まだなら null */
  readonly crossed: number | null;
}

/** 一代の間に、食べて変わっていく体 */
export interface Physique {
  readonly traits: Levels;
  readonly diet: Diet;
  /** 生まれてから食べた量 */
  readonly eaten: number;
}

export const FIRST: Lineage = {
  generation: 1,
  traits: { bite: 0, guard: 0, swim: 0, store: 0, leap: 0 },
  diet: {},
  parentSize: null,
  home: 'pond',
  crossed: null,
};

/** 子を残せる大きさか */
export const isGrown = (size: number): boolean => size >= F.adultSize;

/** 子を残せるか。生き物と同じで、大人になり、腹が満ちていること */
export const canCourt = (size: number, belly: number): boolean => isGrown(size) && belly >= CONFIG.life.breedAt;

export const born = ({ traits, diet }: Lineage): Physique => ({ traits, diet, eaten: 0 });

/** 食べたものを体に残す。fill は食べごたえ。食べるほど伸びにくくなり、一代で身につく量には限りがある */
export function nourish({ traits, diet, eaten }: Physique, id: SpeciesId, trait: Trait | null, fill: number): Physique {
  const learned = (amount: number) => H.lifetime * (1 - Math.exp(-amount / H.pace));
  const gain = learned(eaten + fill) - learned(eaten);
  return {
    traits: trait ? { ...traits, [trait]: Math.min(100, traits[trait] + gain) } : traits,
    diet: { ...diet, [id]: (diet[id] ?? 0) + gain },
    eaten: eaten + fill,
  };
}

const passed = <K extends string>(amounts: Readonly<Partial<Record<K, number>>>) =>
  Object.fromEntries(Object.entries<number | undefined>(amounts).map(([key, value]) => [key, (value ?? 0) * H.passed])) as Record<K, number>;

/** 親の体に残ったものを、決まった割合だけ受け継いだ次の世代。使わない力は、代を重ねるごとに薄れる */
export const inherit = (line: Lineage, { traits, diet }: Physique, parentSize: number, home = line.home): Lineage => ({
  generation: line.generation + 1,
  traits: passed(traits),
  diet: passed(diet),
  parentSize,
  home,
  crossed: line.crossed,
});

const strongest = <K extends string>(amounts: Readonly<Partial<Record<K, number>>>): K | null =>
  (Object.entries<number | undefined>(amounts) as [K, number][]).reduce<[K | null, number]>((best, [key, value]) => (value > best[1] ? [key, value] : best), [null, 0])[0];

/** 一番食べてきた生き物。まだ何も食べていなければ null */
export const stapleOf = ({ diet }: { readonly diet: Diet }): SpeciesId | null => strongest(diet);
/** 一番伸びている力 */
export const forteOf = ({ traits }: { readonly traits: Levels }): Trait | null => strongest(traits);

/** 力の効き目。伸びきったとき effects の分だけ増える（1〜1+effects） */
export const boost = ({ traits }: { readonly traits: Levels }, trait: Trait): number => 1 + (H.effects[trait] * traits[trait]) / 100;
