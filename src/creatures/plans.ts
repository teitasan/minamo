import { AYU } from './ayu/skin';
import { BLUEGILL } from './bluegill/skin';
import { HASU } from './hasu/skin';
import { KAMURUCHI } from './kamuruchi/skin';
import { KAWAMUTSU } from './kawamutsu/skin';
import { OIKAWA } from './oikawa/skin';
import type { Plan } from './shoal';
import type { SpeciesId } from './species';
import { TENAGAEBI } from './tenagaebi/skin';
import { TONOSAMABATTA } from './tonosamabatta/skin';

/** 種ごとの見た目。作り方は docs/fish-modeling.md */
export const PLANS: Readonly<Record<SpeciesId, Plan>> = {
  insect: TONOSAMABATTA,
  shrimp: TENAGAEBI,
  minnow: OIKAWA,
  dace: KAWAMUTSU,
  sweetfish: AYU,
  hunter: BLUEGILL,
  bass: HASU,
  apex: KAMURUCHI,
};
