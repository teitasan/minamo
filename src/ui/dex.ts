import { LURES, type Lure } from '../angler/lures';
import type { Portrait } from '../creatures/portraits';
import { gainOf } from '../family/words';
import { KINDS, SPECIES, type Kind, type Species, type SpeciesId } from '../creatures/species';
import type { Records } from '../rules/records';

/** 食べた生き物の一覧。まだの種は影絵だけを見せる */
export function createDex(portraits: ReadonlyMap<SpeciesId, Portrait>, lurePortraits: ReadonlyMap<SpeciesId, Portrait>, records: () => Records) {
  const dialog = document.querySelector<HTMLDialogElement>('#dex')!;
  const species = dialog.querySelector('#dex-species')!;
  const lures = dialog.querySelector('#dex-lures')!;
  const total = dialog.querySelector<HTMLElement>('#dex-total')!;

  /** count がなければ、まだ見つけていないものとして影絵だけを見せる */
  function card(portrait: Portrait, name: string, note: string, missing: string, count: string | null, gain = ''): HTMLLIElement {
    const item = document.createElement('li');
    const image = document.createElement('img');
    image.src = count ? portrait.color : portrait.shadow;
    image.alt = '';
    const title = document.createElement('h4');
    title.textContent = count ? name : '？？？';
    const text = document.createElement('p');
    text.textContent = count ? note : missing;
    item.append(image, title, text);
    if (count) {
      const line = document.createElement('p');
      line.className = 'count';
      line.textContent = count;
      item.append(line);
    }
    if (count && gain) {
      const line = document.createElement('p');
      line.className = 'gain';
      line.textContent = gain;
      item.append(line);
    }
    return item;
  }

  function speciesCard(species: Species): HTMLLIElement {
    const { id, name, note } = species;
    const entry = records().eaten[id];
    return card(portraits.get(id)!, name, note, 'まだ食べていない', entry ? `${entry.count}匹　最大 ${entry.largest.toFixed(1)} cm` : null, gainOf(species));
  }

  function lureCard({ id, name, note }: Lure): HTMLLIElement {
    const count = records().lures[id];
    // 奪うまでは、似せた生き物の影絵にする
    const { shadow } = portraits.get(id)!;
    return card({ color: lurePortraits.get(id)!.color, shadow }, name, note, 'まだ奪っていない', count ? `${count}個` : null);
  }

  /** 仲間ごとの見出しと、その仲間の一覧 */
  function section(kind: Kind): readonly HTMLElement[] {
    const members = SPECIES.filter((s) => s.kind === kind);
    const title = document.createElement('h3');
    const progress = document.createElement('span');
    progress.textContent = `${members.filter(({ id }) => records().eaten[id]).length} / ${members.length}`;
    title.append(KINDS[kind], progress);
    const list = document.createElement('ul');
    list.append(...members.map(speciesCard));
    return [title, list];
  }

  dialog.querySelector('button')!.addEventListener('click', () => dialog.close());
  return {
    open() {
      const { eaten, bestSize } = records();
      total.textContent =
        `${Object.keys(eaten).length} / ${SPECIES.length} 種` +
        (bestSize > 0 ? `　最高記録 ${bestSize.toFixed(1)} cm` : '');
      species.replaceChildren(...(Object.keys(KINDS) as Kind[]).flatMap(section));
      lures.replaceChildren(...LURES.map(lureCard));
      dialog.showModal();
    },
  };
}
