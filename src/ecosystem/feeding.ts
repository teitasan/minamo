import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import { directionOf } from '../core/angles';
import { biteEnds, habitOf, leadOf, peckAt, peckDart, shutAt } from '../creatures/bite';
import { waterAt } from '../world/terrain';
import type { Creature } from './creature';

const B = CONFIG.feeding;
const S = B.scrape;
const [probe, away, onto] = [new Vector3(), new Vector3(), new Vector3()];

/** 獲物に噛みつく動きの進み具合。時刻は、構え始めてからの秒数 */
export interface Bite {
  time: number;
  /** 獲物に届いた時刻。まだなら Infinity */
  met: number;
  /** 口を閉じ始める時刻。まだ決まらなければ Infinity */
  shut: number;
  /** くわえた獲物。まだ届いていないか、逃げられたら null */
  readonly prey: Creature | null;
}

/** 石の藻を削る動きの進み具合 */
export interface Scrape {
  /** 口を当てる所と、そこの面から離れる向き、体の向き */
  readonly spot: Vector3;
  readonly forward: Vector3;
  /** 削り始めてからの秒数。着くまでは 0 */
  time: number;
  /** 着くまでに使える残り時間 */
  patience: number;
}

/** 身をひねる向き。個体ごとに決まっていて、アユではいつも同じ側のあごを石に当てる */
export const sideOf = ({ quirk }: Pick<Creature, 'quirk'>): 1 | -1 => (quirk > 0.5 ? 1 : -1);

/** 獲物まで gap だけ残して closing の速さで近づいている。届くころに口が開ききるように、構え始める */
export function openFor(c: Creature, gap: number, closing: number): void {
  if (c.bite || gap > closing * leadOf(habitOf(c.species.id))) return;
  c.bite = { time: 0, met: Infinity, shut: Infinity, prey: null };
}

/** 口が獲物に届いた。逃げられたら prey は null */
export function closeOn(c: Creature, prey: Creature | null): void {
  const habit = habitOf(c.species.id);
  // 構えないうちに届いたか、一度閉じてしまっていれば、口を開くところからやり直す
  const time = c.bite && c.bite.shut === Infinity ? c.bite.time : habit.coilTime;
  c.bite = { time, met: time, shut: shutAt(habit, time), prey };
}

/** 食べたあとは、身を翻した先へ泳ぎ抜ける。狩りの前に目指していた所は、たいてい後ろにある */
export function carryOn(c: Creature): void {
  directionOf(c.yaw + habitOf(c.species.id).veer * sideOf(c), 0, probe);
  c.goal.copy(c.position).addScaledVector(probe, 3 + 5 * c.scale);
  c.goalTime = B.onward;
}

/** 泳ぎながら、小さな餌をついばむ種と大きさか。石の藻を削る種は、育つとついばまない */
export const pecks = ({ species: { life, scrapes, motion }, mode, size, bite, scrape }: Creature): boolean =>
  motion === 'swim' && mode === 'wander' && !bite && !scrape && life !== null && size <= life.graze.until && !(scrapes && size > life.mature * 0.6);

/** ついばむ勢いで、前へ出る */
export function stepPeck(c: Creature, dt: number): void {
  if (!pecks(c)) return;
  c.peckClock += dt;
  const dart = peckDart(c.peckClock, c.quirk);
  // 休んでいる間は、口だけを動かす
  if (dart === 0 || c.restTime > 0 || c.airTime > 0) return;
  const { yaw, pitch } = peckAt(c.peckClock, c.quirk);
  c.position.addScaledVector(directionOf(c.yaw + yaw, c.pitch + pitch, probe), dart * c.scale * dt);
}

export function stepBite(c: Creature, dt: number): void {
  const { bite, velocity } = c;
  if (!bite) return;
  const habit = habitOf(c.species.id);
  bite.time += dt;
  // 届かなければ、口を閉じて追い直す
  if (bite.shut === Infinity && bite.time > leadOf(habit) + B.missTime) bite.shut = bite.time;
  if (bite.time > biteEnds(habit, bite.shut)) c.bite = null;
  const since = bite.time - bite.met;
  if (!(since >= 0)) return;
  // その場に踏ん張る。水に対して止まるのではなく、流れに押し戻されないように泳ぐ
  if (since < B.brakeTime) velocity.add(c.flow).multiplyScalar(Math.exp(-B.brakeDrag * habit.brake * dt)).sub(c.flow);
  // くわえたまま身を翻す
  const turning = bite.time - bite.shut;
  if (turning > 0 && turning < B.veerTime && c.mode === 'wander') {
    const angle = (habit.veer / B.veerTime) * dt * sideOf(c);
    const { x, z } = velocity;
    velocity.x = x * Math.cos(angle) + z * Math.sin(angle);
    velocity.z = z * Math.cos(angle) - x * Math.sin(angle);
  }
}

/** 面までの距離と、面から離れる向きだけを使う */
export interface Surfaces {
  distance(x: number, y: number, z: number): number;
  solidDistance(x: number, y: number, z: number): number;
  normal(p: Vector3, out: Vector3): Vector3;
}

/** 近くの面のうち、削りやすい所を選ぶ。水底より、岩を好む。なければ null */
export function findStone(c: Creature, surfaces: Surfaces): Scrape | null {
  let best: { spot: Vector3; normal: Vector3; cost: number } | null = null;
  for (let i = 0; i < S.looks; i++) {
    // 自分の真下と、周りの何か所かから、一番近い面へ下りていく
    const turn = (i / (S.looks - 1)) * Math.PI * 2 + c.yaw;
    const out = i === 0 ? 0 : S.around * c.scale;
    probe.set(c.position.x + Math.sin(turn) * out, c.position.y, c.position.z + Math.cos(turn) * out);
    let gap = Infinity;
    for (let k = 0; k < 10 && gap > 0.03; k++) {
      gap = surfaces.distance(probe.x, probe.y, probe.z);
      probe.addScaledVector(surfaces.normal(probe, away), -gap);
    }
    // 張り出しの下や、水面に近すぎる所では削れない
    if (gap > 0.1 || away.y < 0.3 || probe.y > waterAt(probe.x, probe.z) - c.scale) continue;
    const isRock = surfaces.solidDistance(probe.x, probe.y, probe.z) < 0.1;
    const cost = probe.distanceTo(c.position) + (isRock ? 0 : S.preferRock);
    if (cost < S.range && (!best || cost < best.cost)) best = { spot: probe.clone(), normal: away.clone(), cost };
  }
  if (!best) return null;
  const { spot, normal } = best;
  // 流れに頭を向ける。流れがなければ、今の向きのまま
  if (c.flow.lengthSq() > 0.04) onto.copy(c.flow).negate();
  else directionOf(c.yaw, 0, onto);
  onto.addScaledVector(normal, -onto.dot(normal)).normalize();
  const forward = onto.clone().multiplyScalar(Math.cos(S.lean)).addScaledVector(normal, -Math.sin(S.lean));
  return { spot, forward, time: 0, patience: S.patience };
}

/** 口を石に押し当てるときの、体の真ん中の位置 */
export const besideStone = ({ spot, forward }: Scrape, scale: number, out: Vector3): Vector3 => out.copy(spot).addScaledVector(forward, -0.43 * scale);

/** 削り終える時刻。削る回数は、個体ごとに少し違う */
export const scrapeEnds = ({ quirk }: Creature): number => S.strokeTime * (S.strokes + Math.floor(quirk * 3));

/** 次に削るまでの時間 */
export const scrapeRest = ({ quirk, swimPhase }: Creature): number => S.every * MathUtils.lerp(0.6, 1.4, (quirk * 31 + swimPhase * 7) % 1);
