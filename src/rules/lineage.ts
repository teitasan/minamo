import { CONFIG } from '../config';
import type { AreaId } from '../world/areas';

const F = CONFIG.family;

/** 親から子へ受け継ぐ力 */
export type Trait = keyof typeof F.traits;
export const TRAITS = Object.keys(F.traits) as Trait[];

/** 血筋。世代をまたいで残るもの */
export interface Lineage {
  /** 何代目か。はじめは 1 */
  readonly generation: number;
  /** 受け継いだ力の段階 */
  readonly traits: Readonly<Record<Trait, number>>;
  /** 稚魚を守る親の体長（cm）。初代にはいない */
  readonly parentSize: number | null;
  /** 生まれた水域 */
  readonly home: AreaId;
}

export const FIRST: Lineage = {
  generation: 1,
  traits: { swim: 0, jaw: 0, belly: 0 },
  parentSize: null,
  home: 'pond',
};

/** 子を残せる大きさか */
export const isGrown = (size: number): boolean => size >= F.adultSize;

/** 子を残せるか。生き物と同じで、大人になり、腹が満ちていること */
export const canCourt = (size: number, maxEnergy: number): boolean =>
  isGrown(size) && maxEnergy >= CONFIG.life.breedAt;

/** 相手の力を受け継いだ、次の世代 */
export function inherit(line: Lineage, gift: Trait, parentSize: number, home = line.home): Lineage {
  return {
    generation: line.generation + 1,
    traits: { ...line.traits, [gift]: Math.min(F.traitMax, line.traits[gift] + 1) },
    parentSize,
    home,
  };
}

/** まだ伸ばせる力 */
export const openTraits = (line: Lineage): Trait[] => TRAITS.filter((t) => line.traits[t] < F.traitMax);

/** 受け継いだ力による倍率 */
export const boost = (line: Lineage, trait: Trait): number => 1 + F.traits[trait] * line.traits[trait];
