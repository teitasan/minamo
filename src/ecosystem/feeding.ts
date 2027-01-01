import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import { directionOf, shortestTurn } from '../core/angles';
import { biteEnds, habitOf, leadOf, peckDart, shutAt } from '../creatures/bite';
import { bedShare, grazeRate, menuOf, type Menu } from '../rules/diet';
import { arrivalOf } from '../rules/turn';
import { waterAt } from '../world/terrain';
import type { Creature } from './creature';

const B = CONFIG.feeding;
const S = B.scrape;
const [probe, reach, away, onto] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** 獲物に噛みつく動きの進み具合。時刻は、構え始めてからの秒数 */
export interface Bite {
  time: number;
  /** 獲物に届いた時刻。まだなら Infinity */
  met: number;
  /** 口を閉じ始める時刻。まだ決まらなければ Infinity */
  shut: number;
  /** くわえた獲物。まだ届いていないか、逃げられたら null */
  readonly prey: Creature | null;
  /** 構えるところから始めたか。先に体を溜めて飛び出していれば、もう溜めない */
  readonly coils: boolean;
}

/** 石の藻を削る、または水底を探る動きの進み具合 */
export interface Scrape {
  /** 口を当てる所と、そこの面から離れる向き、体の向き */
  readonly spot: Vector3;
  readonly normal: Vector3;
  readonly forward: Vector3;
  /** 描画時の補正。移動量は体長単位 */
  readonly shift: Vector3;
  readonly yaw: number;
  readonly pitch: number;
  /** 削り始めてからの秒数。着くまでは 0 */
  time: number;
  /** 着くまでに使える残り時間 */
  patience: number;
  /** 着く所までの距離と、着いて口を当てる構えに入ったか */
  gap: number;
  beside: boolean;
}

/** 身をひねる向き。個体ごとに決まっていて、アユではいつも同じ側のあごを石に当てる */
export const sideOf = ({ quirk }: Pick<Creature, 'quirk'>): 1 | -1 => (quirk > 0.5 ? 1 : -1);

/** 獲物まで gap だけ残して closing の速さで近づいている。届くころに口が開ききるように、構え始める */
export function openFor(c: Creature, gap: number, closing: number): void {
  const habit = habitOf(c.species.id);
  // もう体を溜めて飛び出していれば、口を開くところから始める
  const time = c.braced ? habit.coilTime : 0;
  if (c.bite || gap > closing * (leadOf(habit) - time)) return;
  c.bite = { time, met: Infinity, shut: Infinity, prey: null, coils: !c.braced };
}

/** 口が獲物に届いた。逃げられたら prey は null */
export function closeOn(c: Creature, prey: Creature | null): void {
  const habit = habitOf(c.species.id);
  // 構えないうちに届いたか、一度閉じてしまっていれば、口を開くところからやり直す
  const opening = c.bite?.shut === Infinity ? c.bite : null;
  const time = opening ? opening.time : habit.coilTime;
  c.bite = { time, met: time, shut: shutAt(habit, time), prey, coils: opening?.coils ?? false };
}

/** 食いついた勢いで、まっすぐ進んでいる間か。口を閉じるまでと、勢いが残っている間 */
export const coasts = ({ bite, velocity, species, speed }: Pick<Creature, 'bite' | 'velocity' | 'species' | 'speed'>): boolean =>
  bite !== null && bite.met < Infinity && (bite.time < bite.shut || velocity.length() > species.cruise * speed * B.onward);

/** 見えない餌を食べない種と大きさの好み */
export const NOTHING: Menu = {};
/** いま食べている、見えない餌の好み。食べない種と大きさなら空 */
export const tasteOf = ({ species: { life }, size }: Pick<Creature, 'species' | 'size'>): Menu =>
  life && grazeRate(life.graze, size) > 0 ? menuOf(life.graze, size, life.mature) : NOTHING;

/** 泳ぎながら、小さな餌をついばむか。石や水底でだけ食べる種は、ついばまない */
export const pecks = (c: Creature): boolean => {
  const { species: { life, hugs, motion }, mode, size, bite, scrape } = c;
  if (motion !== 'swim' || mode !== 'wander' || bite || scrape || !life || size > life.graze.until) return false;
  const { plankton = 0, benthos = 0 } = tasteOf(c);
  return hugs === true || plankton + benthos > 0;
};

/** 時々、石や水底へ口を下ろして食べるか。水底で暮らす種と休む種は、そのままで届く */
export const grubs = (c: Creature): boolean => !c.species.hugs && !c.species.rests && bedShare(tasteOf(c)) > 0;

/** 水底や石の上の餌に、口が届いているか */
export const atBed = ({ species: { motion, hugs, rests }, restTime, scrape }: Creature): boolean =>
  motion === 'bottom' || hugs === true || (scrape !== null && scrape.time > 0) || (rests?.at === 'bed' && restTime > 0);

/** ついばむ勢いで、向いているほうへ前に出る。大きな魚ほど、ゆっくりついばむ */
export function stepPeck(c: Creature, dt: number): void {
  if (!pecks(c)) return;
  const pace = c.scale ** -0.5;
  c.peckClock += dt * pace;
  const dart = peckDart(c.peckClock, c.quirk);
  // 休んでいる間は、口だけを動かす
  if (dart === 0 || c.restTime > 0 || c.airTime > 0) return;
  c.position.addScaledVector(directionOf(c.yaw, c.pitch, probe), dart * pace * c.scale * dt);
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
}

/** 面までの距離と、面から離れる向きだけを使う */
export interface Surfaces {
  distance(x: number, y: number, z: number): number;
  solidDistance(x: number, y: number, z: number): number;
  normal(p: Vector3, out: Vector3): Vector3;
}

/** 近くの面のうち、口を当てやすい所を選ぶ。藻を好む種は岩を、ほかは水底を好む。なければ null */
export function findStone(c: Creature, surfaces: Surfaces): Scrape | null {
  let best: { spot: Vector3; normal: Vector3; cost: number } | null = null;
  const { algae = 0, benthos = 0, detritus = 0 } = tasteOf(c);
  const stony = algae > Math.max(benthos, detritus);
  // 今の勢いで滑り着く先から選ぶ。通り過ぎる真下を選ぶと、急に止まって見える
  reach.copy(c.velocity).setY(0).divideScalar(arrivalOf(1, c.scale, true)).add(c.position);
  for (let i = 0; i < S.looks; i++) {
    // 口先の真下と、周りの何か所かから、一番近い面へ下りていく
    const turn = (i / (S.looks - 1)) * Math.PI * 2 + c.yaw;
    // 真下を選ぶと、口を当てるために後ずさりする
    const out = (i === 0 ? MOUTH : S.around) * c.scale;
    probe.set(reach.x + Math.sin(turn) * out, reach.y, reach.z + Math.cos(turn) * out);
    let gap = Infinity;
    for (let k = 0; k < 10 && gap > 0.03; k++) {
      gap = surfaces.distance(probe.x, probe.y, probe.z);
      probe.addScaledVector(surfaces.normal(probe, away), -gap);
    }
    // 張り出しの下や、水面に近すぎる所では削れない
    if (gap > 0.1 || away.y < 0.3 || probe.y > waterAt(probe.x, probe.z) - c.scale) continue;
    const isRock = surfaces.solidDistance(probe.x, probe.y, probe.z) < 0.1;
    const cost = probe.distanceTo(reach) + (isRock === stony ? 0 : S.prefer);
    if (cost < S.range && (!best || cost < best.cost)) best = { spot: probe.clone(), normal: away.clone(), cost };
  }
  if (!best) return null;
  const { spot, normal } = best;
  // 流れに頭を向ける。流れがなければ、近づいていく向きのまま口を当てる
  if (c.flow.lengthSq() > 0.04) onto.copy(c.flow).negate();
  else if (Math.hypot(spot.x - c.position.x, spot.z - c.position.z) > 0.2 * c.scale) onto.subVectors(spot, c.position).setY(0);
  else directionOf(c.yaw, 0, onto);
  onto.addScaledVector(normal, -onto.dot(normal)).normalize();
  const forward = onto.clone().multiplyScalar(Math.cos(S.lean)).addScaledVector(normal, -Math.sin(S.lean));
  // 移動経路はそのままに、描画用の角度と口を支点にした移動量を一度だけ決める。
  let clearance = Infinity;
  const pose = forward.clone();
  for (let lean: number = S.lean; lean <= 1.2; lean += 0.15) {
    axis.copy(onto).multiplyScalar(Math.cos(lean)).addScaledVector(normal, -Math.sin(lean));
    const lift = liftNeeded(c, surfaces, spot, axis);
    if (lift < clearance) {
      pose.copy(axis);
      clearance = lift;
    }
    if (lift === 0) break;
  }
  const shift = forward.clone().sub(pose).multiplyScalar(MOUTH).addScaledVector(normal, clearance / c.scale);
  const yaw = shortestTurn(Math.atan2(forward.x, forward.z), Math.atan2(pose.x, pose.z));
  const pitch = Math.asin(MathUtils.clamp(pose.y, -1, 1)) - Math.asin(MathUtils.clamp(forward.y, -1, 1));
  return { spot, normal, forward, shift, yaw, pitch, time: 0, patience: S.patience, gap: Infinity, beside: false };
}

// 体長を単位に、口から頭・腹・尾の付け根までの距離と各部の半径を近似する。
const MOUTH = 0.43;
const HEAD = 0.27;
const TAIL = -0.35;
const HEAD_RADIUS = 0.08;
const TAIL_RADIUS = 0.07;
const [axis, sample] = [new Vector3(), new Vector3()];
function liftNeeded({ scale, species }: Creature, surfaces: Surfaces, spot: Vector3, forward: Vector3): number {
  const depth = (back: number, radius: number) => {
    sample.copy(spot).addScaledVector(forward, -back * scale);
    return radius * scale - surfaces.distance(sample.x, sample.y, sample.z);
  };
  return Math.max(0, depth(MOUTH - HEAD, HEAD_RADIUS), depth(MOUTH, species.stance ?? 0.17), depth(MOUTH - TAIL, TAIL_RADIUS));
}

/** 口を石に押し当てるときの、体の真ん中の位置 */
export const besideStone = ({ spot, forward }: Scrape, scale: number, out: Vector3): Vector3 => out.copy(spot).addScaledVector(forward, -MOUTH * scale);

/** ついばむときの首振りや接近中の傾きで口や尾が面に入る分だけ、描画位置を浮かせる。 */
export function liftAtStone({ spot, normal, time }: Scrape, scale: number, position: Vector3, forward: Vector3): void {
  const slope = forward.dot(normal);
  sample.subVectors(position, spot);
  const height = sample.dot(normal);
  const needed = Math.max(-MOUTH * slope, HEAD_RADIUS - HEAD * slope, 0.17, TAIL_RADIUS - TAIL * slope) * scale;
  if (height >= needed) return;
  // 接近中は体長1つ分から徐々に効かせ、採餌開始の範囲 (0.43 + 0.18) では完全に支える。
  const weight = time > 0 ? 1 : 1 - MathUtils.smoothstep(sample.lengthSq() / (scale * scale), 0.62 ** 2, 1);
  position.addScaledVector(normal, (needed - height) * weight);
}

/** 削り終える時刻。削る回数は、個体ごとに少し違う */
export const scrapeEnds = ({ quirk }: Creature): number => S.strokeTime * (S.strokes + Math.floor(quirk * 3));

/** 次に削るまでの時間 */
export const scrapeRest = ({ quirk, swimPhase }: Creature): number => S.every * MathUtils.lerp(0.6, 1.4, (quirk * 31 + swimPhase * 7) % 1);
