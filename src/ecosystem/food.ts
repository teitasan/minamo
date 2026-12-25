import type { Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Species } from '../creatures/species';
import type { Area } from '../world/areas';

const P = CONFIG.life.pasture;

/** 藻やプランクトンのように、水域のどこにでも生えて、食べた場所だけ減る餌 */
export class Pasture {
  private readonly columns: number;
  private readonly rows: number;
  private readonly stock: Float64Array;

  /** rate は1区画が毎秒増える量 */
  constructor(private readonly rate: number, private readonly area: Area) {
    this.columns = Math.ceil(area.width / P.cell);
    this.rows = Math.ceil(area.depth / P.cell);
    this.stock = new Float64Array(this.columns * this.rows).fill(P.stock);
  }

  private cellOf(x: number, z: number): number {
    const { area, columns, rows } = this;
    const [u, v] = area.share(x, z);
    const column = Math.min(columns - 1, Math.max(0, Math.floor(((u + 0.5) * area.width) / P.cell)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(((v + 0.5) * area.depth) / P.cell)));
    return row * columns + column;
  }

  step(dt: number): void {
    for (let i = 0; i < this.stock.length; i++) this.stock[i] = Math.min(P.stock, this.stock[i]! + this.rate * dt);
  }

  /** その場所に残っている量（0〜1） */
  at(x: number, z: number): number {
    return this.stock[this.cellOf(x, z)]! / P.stock;
  }

  /** その場所で want だけ食べようとし、食べられた量を返す */
  graze(x: number, z: number, want: number): number {
    const i = this.cellOf(x, z);
    const got = Math.min(want, this.stock[i]!);
    this.stock[i]! -= got;
    return got;
  }
}

/** 餓死か、産んで力尽きた生き物の死骸。水底へ沈み、エビの餌になる */
export interface Carcass {
  readonly species: Species;
  readonly quirk: number;
  readonly position: Vector3;
  readonly yaw: number;
  /** 体長 / 10cm */
  readonly scale: number;
  /** 残っている栄養 */
  food: number;
  /** 消えるまでの秒数 */
  time: number;
}
