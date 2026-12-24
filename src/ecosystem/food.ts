import type { Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Species } from '../creatures/species';

const { width, depth } = CONFIG.world;
const P = CONFIG.life.pasture;
const COLUMNS = Math.ceil(width / P.cell);
const ROWS = Math.ceil(depth / P.cell);

function cellOf(x: number, z: number): number {
  const column = Math.min(COLUMNS - 1, Math.max(0, Math.floor((x + width / 2) / P.cell)));
  const row = Math.min(ROWS - 1, Math.max(0, Math.floor((z + depth / 2) / P.cell)));
  return row * COLUMNS + column;
}

/** 藻やプランクトンのように、水域のどこにでも生えて、食べた場所だけ減る餌 */
export class Pasture {
  private readonly stock = new Float64Array(COLUMNS * ROWS).fill(P.stock);

  /** rate は1区画が毎秒増える量 */
  constructor(private readonly rate: number) {}

  step(dt: number): void {
    for (let i = 0; i < this.stock.length; i++) this.stock[i] = Math.min(P.stock, this.stock[i]! + this.rate * dt);
  }

  /** その場所に残っている量（0〜1） */
  at(x: number, z: number): number {
    return this.stock[cellOf(x, z)]! / P.stock;
  }

  /** その場所で want だけ食べようとし、食べられた量を返す */
  graze(x: number, z: number, want: number): number {
    const i = cellOf(x, z);
    const got = Math.min(want, this.stock[i]!);
    this.stock[i]! -= got;
    return got;
  }
}

/** 餓死か、産んで力尽きた生き物の死骸。水底へ沈み、エビの餌になる */
export interface Carcass {
  readonly species: Species;
  readonly position: Vector3;
  readonly yaw: number;
  /** 体長 / 10cm */
  readonly scale: number;
  /** 残っている栄養 */
  food: number;
  /** 消えるまでの秒数 */
  time: number;
}
