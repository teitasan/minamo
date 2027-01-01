import { Euler, MathUtils, Vector3, type Scene, type Texture, type WebGLRenderer } from 'three';
import { CONFIG } from '../config';
import { directionOf, shortestTurn } from '../core/angles';
import { STEP } from '../core/loop';
import { biteAt, CALM, habitOf, nibbleAt, peckAt, rootAt, scrapeAt, swallowAt, uncoilAt, type BitePose } from '../creatures/bite';
import type { WaterLight } from '../creatures/fish/light';
import { PLANS } from '../creatures/plans';
import { SHUT, Shoal, type Gape, type Stance } from '../creatures/shoal';
import { gaitOf } from '../creatures/limbs';
import type { Species, SpeciesId } from '../creatures/species';
import { AREAS, stockOf } from '../world/areas';
import { floorHeight, leanOnFloor } from '../world/terrain';
import { archOf, courseOnFloor, NECK, REACH, spineOf, STIFF, Trail, type Arch, type Supple } from '../creatures/arch';
import { footing, type Creature } from './creature';
import { liftAtStone, pecks, scrapeEnds, sideOf } from './feeding';
import type { Carcass } from './food';
import type { Sight } from './sight';

/** 生まれた子が、元の大きさで見えるようになるまでの秒数 */
const HATCH_TIME = 0.8;
/** 大きく曲がる間に、胸びれを広げる度合い */
const SPREAD = 0.6;
const SUPPORT_POINTS = [0.5, 0.35, 0.15, 0, -0.2, -0.4, -0.5];
/** 死骸が、消える前に砂へ沈みきるまでの秒数 */
const FADE_TIME = 3;

/** 同時に描く最大の数。産んで増える分と、死骸、ルアーの分を見込む */
function capacityOf(species: Species): number {
  // 一度に動くのは、隣り合う三つの水域まで
  const most = AREAS.map((area) => stockOf(area, species)).map((s) => Math.max(s.population, s.crowd)).sort((a, b) => b - a).slice(0, 3).reduce((n, m) => n + m, 0);
  return Math.ceil(most * 1.5) + 8;
}

/** 種の描き手。図鑑の絵にも使う */
export const createShoal = (renderer: WebGLRenderer, species: Species, surroundings: Texture, light: WaterLight): Shoal =>
  new Shoal(renderer, PLANS[species.id], surroundings, light, capacityOf(species));

/** 生き物と死骸を、種ごとにまとめて描く */
export function createEcosystemView(
  scene: Scene,
  shoals: ReadonlyMap<SpeciesId, Shoal>,
  { eye, presence }: Sight,
): (creatures: Iterable<Creature>, carcasses: Iterable<Carcass>, alpha: number, dt: number) => void {
  for (const shoal of shoals.values()) scene.add(shoal.group);
  const position = new Vector3();
  /** 砂に沈んでいる割合。見た目だけを滑らかにする */
  const buried = new WeakMap<Creature, number>();
  /** 曲がる側へ体がしなる量。同じく滑らかにする */
  const bends = new WeakMap<Creature, number>();
  /** 死骸を食べている割合。滑らかにする */
  const feasts = new WeakMap<Creature, number>();
  /** 飛び出す前に体を溜めた深さと、飛び出してからの秒数、いまの曲がり */
  const coils = new WeakMap<Creature, { depth: number; since: number; now: number }>();
  /** 背骨のしなる種の、頭の通った向き。左右と上下 */
  const trails = new WeakMap<Creature, readonly [Trail, Trail]>();
  const draw = (id: SpeciesId, stance: Stance, size: number, quirk: number, bend: number, gape?: Gape, arch?: Arch) => {
    const shoal = shoals.get(id)!;
    shoal.add(stance, { ...shoal.look(size, quirk), bend, arch }, gape);
  };
  /** エビやザリガニが、餌をつまむ間合いを決める時計 */
  let clock = 0;
  const [mouthAt, preyAt, facing] = [new Vector3(), new Vector3(), new Vector3()];
  const ease = (from: WeakMap<Creature, number>, c: Creature, goal: number, rate: number, dt: number) => {
    const now = from.get(c) ?? goal;
    if (now === goal && from.has(c)) return goal;
    const next = Math.abs(now - goal) < 1e-3 ? goal : MathUtils.damp(now, goal, rate, dt);
    from.set(c, next);
    return next;
  };
  /** 体を溜めている深さ（0〜1）。飛び出すと、うねりが尾へ抜けるにつれて収まる */
  const coilOf = (c: Creature, dt: number): number => {
    const bracing = c.mode === 'chase' && c.windTime > 0;
    let coil = coils.get(c);
    if (!coil) {
      if (!bracing) return 0;
      coils.set(c, (coil = { depth: 0, since: 0, now: 0 }));
    }
    if (bracing) {
      coil.since = 0;
      // 溜め直すときは、いまの曲がりから続ける
      return (coil.now = coil.depth = MathUtils.damp(coil.now, MathUtils.lerp(0.3, 1, habitOf(c.species.id).coil), 5, dt));
    }
    coil.since += dt;
    if (coil.since > 1) coils.delete(c);
    // 飛び出さずにやめたときは、静かにほどく
    return (coil.now = coil.depth * (c.bite || (c.mode === 'chase' && c.braced) ? uncoilAt(coil.since, c.scale) : Math.exp(-6 * coil.since)));
  };
  /** 食べる動き。何もしていなければ、ふだんのまま */
  const feedingOf = (c: Creature, dt: number): BitePose => {
    const { species: { id, motion }, bite, scrape } = c;
    const habit = habitOf(id);
    if (motion === 'surface' || motion === 'sink') return CALM;
    if (motion === 'bottom') {
      const feast = ease(feasts, c, c.feast ? 1 : 0, 5, dt);
      return c.mode === 'wander' && c.velocity.lengthSq() < 0.04 ? { ...CALM, ...nibbleAt(clock, c.quirk, feast) } : CALM;
    }
    const coil = coilOf(c, dt);
    if (bite) {
      // 外したときは、くわえていないので、噛みも首振りもしない
      const pose = biteAt(bite.met < Infinity ? habit : { ...habit, chews: 0, shakes: 0 }, bite.time, bite.shut, sideOf(c));
      return { ...pose, coil: (bite.coils ? pose.coil : 0) + coil * sideOf(c) };
    }
    const { strokeTime } = CONFIG.feeding.scrape;
    if (scrape) {
      if (scrape.time === 0) return CALM;
      const part = (scrape.time / strokeTime) % 1;
      return c.species.scrapes ? scrapeAt(part, sideOf(c)) : rootAt(part);
    }
    // 溜める間は、ひれを張って止まる。飛び出したら、すぐにたたむ
    if (coil !== 0) return { ...CALM, coil: coil * sideOf(c), brake: c.windTime > 0 ? coil * 0.6 : 0 };
    return pecks(c) ? peckAt(c.peckClock, c.quirk) : CALM;
  };
  /** くわえた獲物が、吸い込まれて口の奥へ消えるまで */
  const drawPrey = (c: Creature, at: Vector3, yaw: number, pitch: number) => {
    const { bite } = c;
    if (!bite?.prey) return;
    const { prey } = bite;
    const { drawn, sunk } = swallowAt(habitOf(c.species.id), bite.time - bite.met, prey.size / c.size);
    if (sunk >= 1) return;
    directionOf(yaw, pitch, facing);
    // 吸い込まれるときは頭か尾の、口に近いほうから入る
    const flip = Math.cos(prey.yaw - yaw) < 0 ? Math.PI : 0;
    const scale = prey.scale * (1 - 0.65 * sunk);
    mouthAt.copy(at).addScaledVector(facing, c.scale * 0.43 + scale * 0.36 * (1 - sunk) - c.scale * 0.24 * sunk);
    mouthAt.y -= c.scale * 0.03;
    draw(prey.species.id, {
      position: preyAt.lerpVectors(prey.position, mouthAt, drawn),
      yaw: prey.yaw + shortestTurn(prey.yaw, yaw + flip) * drawn,
      pitch: MathUtils.lerp(prey.pitch, flip ? -pitch : pitch, drawn), roll: 0,
      scale, swimPhase: prey.swing.phase + bite.time * 12, swimEffort: 0.6 * (1 - sunk), finPhase: prey.swing.fin,
    }, prey.size, prey.quirk, 0, prey.limbs ? { ...SHUT, brake: 1 } : undefined);
  };
  /** 見えない間は動きを追わない。次に映るときは、そのときの姿から始める */
  const tracked = new WeakSet<Creature>();
  const forget = (c: Creature) => {
    if (!tracked.delete(c)) return;
    for (const from of [buried, bends, feasts, coils, trails]) from.delete(c);
  };
  const bendOf = (c: Creature, dt: number) => {
    // 横に歩く種では、体の右と左のどちらへ進むかを渡す
    if (c.species.sideways) return -sideOf(c);
    // カメは、首だけを先に行き先へ向ける
    if (c.limbs) return c.limbs.gaze;
    const goal = MathUtils.clamp(((c.yaw - c.previousYaw) / STEP) * 0.3, -1, 1);
    const bend = MathUtils.damp(bends.get(c) ?? goal, goal, 7, dt);
    bends.set(c, bend);
    return bend;
  };
  const [spot, base, turn] = [new Vector3(), new Vector3(), new Euler(0, 0, 0, 'YXZ')];
  /** 体の真ん中から見た、背骨の上の点。頭の向きに合わせて置く */
  const onSpine = (arch: Arch, along: number, yaw: number, pitch: number) =>
    spineOf(arch, along, spot).sub(spineOf(arch, 0, base)).applyEuler(turn.set(-pitch, yaw, 0));
  /** 胴と尾の曲がりと、頭の上下の向き。水底の近くでは、起伏に沿わせる */
  const layOut = (c: Creature, at: Vector3, yaw: number, pitch: number, supple: Supple, dt: number): readonly [arch: Arch, pitch: number] => {
    let trail = trails.get(c);
    if (!trail) trails.set(c, (trail = [new Trail(yaw), new Trail(pitch)]));
    const swum = (c.velocity.length() * dt) / c.scale;
    const [side, rise] = [trail[0].follow(yaw, swum, dt), trail[1].follow(pitch, swum, dt)];
    // 沖を泳いで底で休む魚も、着底時には頭と尾を斜面に沿わせる。
    const restsOnBed = !c.species.hugs && c.species.rests?.at === 'bed';
    if (!c.species.hugs && !restsOnBed) return [archOf(side, rise, supple), pitch];
    const above = at.y - floorHeight(at.x, at.z) - footing(c);
    const low = 1 - MathUtils.smoothstep(above, 0.08 * c.scale, 0.35 * c.scale);
    if (low === 0 && (!restsOnBed || above > 0.7 * c.scale)) return [archOf(side, rise, supple), pitch];
    if (low === 0) return support(archOf(side, rise, supple), pitch);
    const flat = archOf(side, { head: 0, mid: 0, tail: 0 }, supple);
    const under = (along: number) => {
      const { x, z } = onSpine(flat, along, yaw, 0);
      return floorHeight(at.x + x * c.scale, at.z + z * c.scale) / c.scale;
    };
    const laid = courseOnFloor([under(0.5), under(0.5 - NECK), under(0.5 - NECK - REACH / 2), under(-0.5)], supple[1]);
    const head = MathUtils.lerp(rise.head, laid.head, low);
    const arch = archOf(side, { head, mid: MathUtils.lerp(rise.mid, laid.mid, low), tail: MathUtils.lerp(rise.tail, laid.tail, low) }, supple);
    return restsOnBed ? support(arch, head) : [arch, head];

    // 斜面の変わり目や潜降中は、曲げた後の背骨でも確認する。補正は描画位置だけに加える。
    function support(curve: Arch, tilt: number): readonly [Arch, number] {
      const belly = footing(c);
      for (const along of SUPPORT_POINTS) {
        const { x, y, z } = onSpine(curve, along, yaw, tilt);
        const ground = floorHeight(at.x + x * c.scale, at.z + z * c.scale);
        at.y = Math.max(at.y, ground + belly - y * c.scale);
      }
      return [curve, tilt];
    }
  };
  return (creatures, carcasses, alpha, dt) => {
    clock += dt;
    for (const shoal of shoals.values()) shoal.begin(eye);
    for (const c of creatures) {
      if (!c.alive) continue;
      const share = presence(c.position, c.scale);
      if (share === 0) {
        forget(c);
        continue;
      }
      tracked.add(c);
      const goal = c.buryTime > 0 ? 1 : 0;
      // 初めて描くときに潜っていれば、砂の中から始める
      const depth = buried.get(c) ?? goal;
      const sink = MathUtils.damp(depth, goal, 7, dt);
      if (c.species.motion === 'bottom') buried.set(c, sink);
      if (sink > 0.97) continue;
      position.lerpVectors(c.previousPosition, c.position, alpha).setY(position.y - sink * c.scale * 0.35);
      const { yaw, pitch, roll, bend, kick, brake, ...jaws } = feedingOf(c, dt);
      // 大きく曲がる間は、胸びれを広げて水を受ける
      const gape = { ...jaws, brake: Math.max(brake, c.species.kind === 'fish' ? SPREAD * MathUtils.smoothstep(Math.abs(c.spin) * c.scale ** 0.4, 1.5, 4) : 0) };
      let turned = MathUtils.lerp(c.previousYaw, c.yaw, alpha) + yaw;
      let [tilted, tipped] = [MathUtils.lerp(c.previousPitch, c.pitch, alpha) + pitch, roll];
      if (c.scrape && c.scrape.time > 0) {
        const press = MathUtils.smoothstep(Math.min(c.scrape.time, scrapeEnds(c) - c.scrape.time), 0, 0.2);
        turned += c.scrape.yaw * press;
        tilted += c.scrape.pitch * press;
        position.addScaledVector(c.scrape.shift, c.scale * press);
      }
      if (c.species.motion === 'bottom' || (c.limbs && shoals.get(c.species.id)!.supple === STIFF)) {
        // 水底に立つ間は坂に沿い、跳ねて離れるほど、進む向きに戻る
        const standing = (1 - (c.limbs?.afloat ?? 0)) * (1 - MathUtils.smoothstep(position.y - floorHeight(position.x, position.z), 0.25 * c.scale, 0.8 * c.scale));
        const [lean, tip, height] = leanOnFloor(position.x, position.z, turned, c.scale * 0.3);
        tilted = MathUtils.lerp(tilted, lean, standing);
        tipped += tip * standing;
        position.y += (height - 1) * footing(c) * standing;
      }
      const gait = c.limbs && gaitOf(c.limbs);
      const { supple } = shoals.get(c.species.id)!;
      let arch: Arch | undefined;
      if (supple !== STIFF) {
        [arch, tilted] = layOut(c, position, turned, tilted, supple, dt);
        // 曲げても、体の真ん中は元の場所に置く
        spineOf(arch, 0, base);
        position.sub(base.applyEuler(turn.set(-tilted, turned, 0)).multiplyScalar(c.scale));
      }
      if (c.scrape) {
        liftAtStone(c.scrape, c.scale, position, directionOf(turned, tilted, facing));
      }
      drawPrey(c, position, turned, tilted);
      draw(c.species.id, {
        position, yaw: turned, pitch: tilted, roll: tipped,
        scale: c.scale * share * MathUtils.smoothstep(c.age, -0.2, HATCH_TIME),
        swimPhase: c.swing.phase, swimEffort: c.swimEffort,
        // 噛みつくときの蹴りは swing がしている。ついばみや石削りの小さな蹴りだけを足す
        swimDepth: c.bite || kick === 0 ? c.swing.depth : Math.max(c.swing.depth, kick), finPhase: c.swing.fin,
        ...gait?.stance,
      }, c.size, c.quirk, MathUtils.clamp(bendOf(c, dt) * (1 - supple[0]) + bend, -1.2, 1.2), gait ? { ...gape, brake: gait.brake } : gape, arch);
    }
    for (const { species, position: at, yaw, scale, time, quirk } of carcasses) {
      const share = presence(at, scale);
      if (share === 0) continue;
      const depth = 1 - MathUtils.clamp(time / FADE_TIME, 0, 1);
      // 腹を上に向けて沈む
      draw(species.id, {
        position: position.copy(at).setY(at.y - depth * scale * 0.4),
        yaw, pitch: 0, roll: Math.PI, scale: scale * share, swimPhase: 0, swimEffort: 0,
      }, scale * 10, quirk, 0);
    }
    for (const shoal of shoals.values()) shoal.end();
  };
}
