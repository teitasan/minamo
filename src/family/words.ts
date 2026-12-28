import { speciesOf, type Species } from '../creatures/species';
import { stapleOf, type Lineage, type Trait } from '../rules/lineage';

/** 力の呼び名と、図鑑での言い方 */
export const TRAIT_WORDS: Readonly<Record<Trait, { readonly name: string; readonly gain: string }>> = {
  bite: { name: '噛む力', gain: '食べると、噛む力がつく' },
  guard: { name: '丈夫さ', gain: '食べると、体が丈夫になる' },
  swim: { name: '泳ぎ', gain: '食べると、泳ぎが速くなる' },
  store: { name: '蓄え', gain: '食べると、蓄えが増える' },
  leap: { name: '跳ぶ力', gain: '食べると、高く跳べるようになる' },
};

export const gainOf = ({ gives }: Species): string => (gives === 'poison' ? '毒がある。食べると、体が痺れる' : TRAIT_WORDS[gives].gain);

/** 一族がなしとげたこと。まだなければ空 */
export const featOf = (crossed: number | null): string => (crossed === null ? '' : `${crossed}代目が大滝を越えた`);

/** 何代目で、何を食べてきた一族か。初代にはまだ呼び名がない */
export function describe(line: Lineage): string {
  const staple = stapleOf(line);
  return `${line.generation}代目${staple ? `　${speciesOf(staple).name}食いの一族` : ''}`;
}
