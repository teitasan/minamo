import type { Vector3 } from 'three';
import { CONFIG } from '../config';

const { range, pace, every, often } = CONFIG.sound.stir;

interface Mover {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly scale: number;
}

/** 近くの生き物が水をかく音を、いつ、どの生き物から鳴らすか。数が多く、速く、近いほど、よく鳴る */
export function createStirs<T extends Mover>(random: () => number, ring: (from: T, strength: number) => void) {
  let wait = 0;
  return (dt: number, at: Vector3, movers: () => Iterable<T>) => {
    wait -= dt;
    if (wait > 0) return;
    wait = every;
    let total = 0;
    let chosen: T | null = null;
    let strength = 0;
    for (const mover of movers()) {
      const d = mover.position.distanceTo(at);
      if (d >= range) continue;
      const push = Math.min(1, mover.velocity.length() / pace) * (1 - d / range) * Math.min(1.5, Math.sqrt(mover.scale));
      const weight = push * push;
      total += weight;
      // 強く動いたものほど選ばれやすい
      if (random() * total < weight) [chosen, strength] = [mover, push];
    }
    if (chosen && random() < 1 - Math.exp(-total * often * every)) ring(chosen, Math.min(1, strength));
  };
}
