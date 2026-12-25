import { TRAITS, type Lineage, type Trait } from '../rules/lineage';

/** 力の呼び名と、相手を見たときの印象 */
export const TRAIT_WORDS: Readonly<Record<Trait, { readonly name: string; readonly look: string }>> = {
  swim: { name: '速い泳ぎ', look: '泳ぎが速そう' },
  jaw: { name: '大きな口', look: '口が大きい' },
  belly: { name: '腹持ちの良さ', look: '腹持ちが良さそう' },
};

/** 血筋の様子を一行で表す */
export function describe({ generation, traits }: Lineage): string {
  const gifts = TRAITS.filter((t) => traits[t] > 0).map((t) => `${TRAIT_WORDS[t].name}${traits[t]}`);
  return [`${generation}代目`, ...gifts].join('　');
}
