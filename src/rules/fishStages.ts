import { CONFIG } from '../config';
import type { Species, SpeciesId } from '../creatures/species';

export type FishStage = 'fry' | 'juvenile' | 'adult';

/** 餌の切替と同じ成熟体長比。大きく生まれる種は稚魚期を飛ばす。 */
export function fishStage(s: Species, cm: number): FishStage {
  if (s.kind !== 'fish' || !s.life || cm >= s.life.mature) return 'adult';
  return cm < s.life.mature * CONFIG.life.forage.fry ? 'fry' : 'juvenile';
}

// 捕食者の体長に対する、丸のみできる相手の体長の上限。実測値ではなくゲーム用の仮値。
// 同じ体長でもエビは細く、フナ類は体高がある。昆虫の脚やミミズの長さは魚の体高と区別する。
const gape: Partial<Record<SpeciesId, number>> = {
  dace: 0.32, hunter: 0.4, bass: 0.5, apex: 0.6, barbel: 0.27,
  char: 0.43, rainbowtrout: 0.46, eel: 0.28, catfish: 0.56, taimen: 0.58,
  minnow: 0.28, fatminnow: 0.28, redfin: 0.33, goby: 0.38, cherrysalmon: 0.39, amago: 0.39,
  seabass: 0.42, akame: 0.55, blackbream: 0.34, mahaze: 0.34, puffer: 0.3,
  mosquitofish: 0.28, stickleback: 0.3, higai: 0.26, cobaltgoby: 0.38, sculpin: 0.42, torrentcatfish: 0.32, pikegudgeon: 0.26, eyespotperch: 0.42,
  sleeper: 0.5, gigi: 0.36, dollyvarden: 0.39, kokanee: 0.36, swampeel: 0.3, lakecatfish: 0.5,
};

/** 種の食性リストに入っている相手を、今の体格でも狩れるか。魚以外には従来の判定を使う。 */
export function fitsMouth(s: Species, cm: number, prey: Species, length: number): boolean {
  if (s.kind !== 'fish') return true;
  const stage = fishStage(s, cm);
  if (stage === 'fry') return prey.kind === 'bug' && length <= cm * 0.5;
  if (stage === 'juvenile') {
    if (prey.kind === 'fish' && (s.id === 'dace' || s.id === 'barbel' || s.id === 'eel' || s.id === 'swampeel' || s.id === 'gigi')) return false;
    if (prey.kind === 'herp' && prey.id !== 'tadpole') return false;
  }
  const ratio = (gape[s.id] ?? 0.3) * (stage === 'juvenile' ? 0.9 : 1);
  if (prey.kind === 'bug') return length <= cm * Math.min(0.8, ratio * 2);
  if (prey.kind === 'crustacean') return length <= cm * ratio * 1.2;
  const deep = prey.id === 'crucian' || prey.id === 'whitecrucian' || prey.id === 'hunter' || prey.id === 'blackbream' || prey.id === 'rosybitterling' || prey.id === 'ponyfish';
  return length <= cm * ratio * (deep ? 0.8 : 1);
}
