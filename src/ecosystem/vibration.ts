import type { Vector3 } from 'three';
import { SPECIES, speciesOf, type Species } from '../creatures/species';
import type { Area } from '../world/areas';
import { waterAt } from '../world/terrain';
import type { Creature } from './creature';

// 距離は10cm単位、時間は秒。種類ごとの到達距離で振動の強さを近似する。
// 小魚や中型魚が獲物を追うたびに周りが逃げ出さないよう、突進を伝えるのは体長25cmから。
const rushSize = 25;
const radius = { splash: 24, flutter: 7, bite: 15, rush: 12 };
type Signal = keyof typeof radius;
interface Pulse {
  kind: Signal;
  at: number;
  position: Vector3;
  source: Creature;
  size: number;
}

export const surfaceFeeders: ReadonlySet<Species> = new Set(SPECIES.filter(s => s.diet.some(id => speciesOf(id).motion === 'surface')));
type Habitat = (species: Species, scale: number, point: Vector3) => number;

/** 同じ水域内で生じた短い振動。音量設定や描画の波紋からは独立している。 */
export class Vibrations {
  private time = 0;
  private readonly pulses: Pulse[] = [];
  private readonly attention = new WeakMap<Creature, { point: Vector3; until: number; next: number }>();
  // 満腹時の着水への反応は索餌と分ける。危険音や次の狩りを妨げない。
  private readonly glances = new WeakMap<Creature, { point: Vector3; until: number; next: number }>();
  private readonly charging = new WeakSet<Creature>();

  constructor(private readonly area: Area, private readonly habitat: Habitat) {}

  step(dt: number): void {
    this.time += dt;
    while (this.pulses.length && this.time - this.pulses[0]!.at > 1 / 3) this.pulses.shift();
  }

  clear(): void {
    this.pulses.length = 0;
  }

  emit(source: Creature, kind: Signal): void {
    this.pulses.push({ kind, at: this.time, source, position: source.position.clone(), size: source.size });
  }

  /** 構え・忍び寄りでは鳴らさず、ひと追いにつき一度だけ。 */
  beginChase(c: Creature): void {
    this.charging.delete(c);
    const memory = this.attention.get(c);
    if (memory) memory.until = this.time;
  }

  rush(c: Creature): void {
    if (c.size < rushSize || c.species.kind !== 'fish' || this.charging.has(c)) return;
    this.charging.add(c);
    this.emit(c, 'rush');
  }

  /** 視覚で目標を決められなかったときだけ、最も強い手掛かりを一つ選ぶ。 */
  listen(c: Creature): void {
    const { species, energy, position } = c;
    if (!this.pulses.length || species.kind !== 'fish' || c.mode !== 'wander' || c.aloft ||
        c.buryTime > 0 || energy.exhausted || c.restTime > 0 || c.scrape || c.airTime > 0) return;
    const previous = this.attention.get(c);
    if (previous && previous.next > this.time) return;
    const { hunt } = species;
    const hungry = hunt && energy.belly < Math.min(95, hunt.from) && c.hungerTime <= 0 && energy.stamina >= 60;
    const glance = energy.belly >= 95 && surfaceFeeders.has(species) && (this.glances.get(c)?.next ?? 0) <= this.time;
    let nearest = 16;
    let splash: Pulse | undefined;
    let best = 0, alarm = false;
    let heard: Pulse | undefined;
    for (const pulse of this.pulses) {
      if (pulse.source === c || this.time - pulse.at < 0.03) continue;
      const { kind, position: origin, size } = pulse;
      const insect = kind === 'splash' || kind === 'flutter';
      // 大きさは聞き手に対する相対値。振動源の魚種や現在位置は参照しない。
      const danger = !insect && size > c.size * 1.75;
      let range = radius[kind];
      if (glance && kind === 'splash') {
        const d = position.distanceTo(origin);
        if (d < nearest && this.area.linked(position.x, position.z, origin.x, origin.z) &&
            (d <= 10 || this.habitat(species, c.scale, origin) >= 0.15)) {
          nearest = d;
          splash = pulse;
        }
        continue;
      }
      if (!danger) {
        if (!hungry) continue;
        if (insect) {
          if (!surfaceFeeders.has(species) || (kind === 'flutter' && energy.belly > hunt.full)) continue;
        } else if (species.damage <= 0 || c.size <= size * 1.25) continue;
        const appetite = Math.min(1, (hunt.from + 6 - energy.belly) / (hunt.from + 6 - hunt.full));
        range *= 0.6 + 0.4 * appetite;
      }
      const d = position.distanceTo(origin);
      if (d >= range || !this.area.linked(position.x, position.z, origin.x, origin.z)) continue;
      if (!danger && species.id === 'apex' && waterAt(origin.x, origin.z) - origin.y > 10) continue;
      if (insect && d > 10 && this.habitat(species, c.scale, origin) < 0.15) continue;
      const power = (1 - d / range) * (danger ? 2 : 1);
      if (power > best) {
        best = power;
        alarm = danger;
        heard = pulse;
      }
    }
    if (!heard) {
      if (splash) this.glances.set(c, { point: splash.position, until: this.time + 0.35, next: this.time + 4 });
      return;
    }
    this.glances.delete(c);
    const point = heard.position.clone();
    point.x += Math.sin(c.swimPhase) * 0.85;
    point.z += Math.cos(c.swimPhase) * 0.85;
    if (alarm) {
      c.mode = 'flee';
      c.threat.copy(point);
      c.fleeTime = 0.35;
      c.target = null;
    }
    const duration = alarm ? 0 : heard.kind === 'splash' ? 1.8 : 0.8;
    this.attention.set(c, { point, until: this.time + duration, next: this.time + 4 });
  }

  focus(c: Creature): Vector3 | undefined {
    const memory = this.attention.get(c);
    if (!memory || memory.until <= this.time) return;
    if (c.mode !== 'wander' || c.energy.exhausted || c.hungerTime > 0 || !c.species.hunt ||
        c.energy.belly >= Math.min(95, c.species.hunt.from)) {
      memory.until = this.time;
      return;
    }
    return memory.point;
  }

  approach(c: Creature, desired: Vector3): boolean {
    const glance = this.glances.get(c);
    if (glance && glance.until > this.time && c.mode === 'wander' && !c.energy.exhausted) {
      // 水面へ浮上せず、普段の旋回速度で音の方を向く。
      desired.subVectors(glance.point, c.position).setY(0).setLength(c.species.cruise * c.speed * 0.4);
      return true;
    }
    const point = this.focus(c);
    if (!point || point.distanceToSquared(c.position) <= 1) return false;
    const speed = Math.min(c.species.burst * 0.65, c.species.cruise * 2) * c.speed;
    desired.subVectors(point, c.position).setLength(speed);
    return true;
  }
}
