import { CONFIG } from '../config';

const F = CONFIG.life.forage;

/** 餌を探す行き先としての良さ。food は餌の多さ（0〜1）。同じくらいなら近い所がよい */
export const worth = (food: number, distance: number): number => food - distance / F.farthest;

/** うろつく速さの割合。満ち足りていればゆっくり漂い、腹が減るほど速く探し回る */
export const roamingPace = (eagerness: number): number => F.idlePace + (F.searchPace - F.idlePace) * eagerness;
