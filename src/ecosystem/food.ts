import { Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Species } from '../creatures/species';
import { bountyOf } from '../rules/bounty';
import { FOODS, type Food, type Menu } from '../rules/diet';
import type { Area } from '../world/areas';
import { surfaceFlow } from '../world/current';
import { groundAt } from '../world/look/floor';
import type { Obstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';

const P = CONFIG.life.pasture;
const flow = new Vector3();

/** 藻や小さな虫のように、個体として描かない餌。区画ごとに、環境に合った量まで増え、食べた分だけ減る */
export class Larder {
  private readonly columns: number;
  private readonly rows: number;
  /** 餌ごとの、区画に残っている量と、環境に合った豊かさ */
  private readonly stock: Record<Food, Float64Array>;
  private readonly bounty: Record<Food, Float64Array>;
  /** 見て回った所の数と、区画ごとの内訳。すべて見終えるまでは、どこも同じだけ採れる */
  private seen = 0;
  private readonly samples: Uint16Array;
  private wait = 0;

  constructor(
    private readonly area: Area,
    private readonly obstacles: Obstacles,
    private readonly hidden: (x: number, y: number, z: number) => boolean,
  ) {
    this.columns = Math.ceil(area.width / P.cell);
    this.rows = Math.ceil(area.depth / P.cell);
    const cells = this.columns * this.rows;
    const each = (value: number) => Object.fromEntries(FOODS.map((food) => [food, new Float64Array(cells).fill(value)])) as Record<Food, Float64Array>;
    this.stock = each(P.stock / 2);
    this.bounty = each(0);
    this.samples = new Uint16Array(cells);
  }

  /** 水域を少しずつ見て回り、区画ごとの豊かさを決める。陸は 0 のまま。一度に見ると画面が止まるので、分けて進める。見終えていれば true */
  private survey(): boolean {
    const { samples, bounty } = this;
    const [across, along] = [this.columns * P.looks + 1, this.rows * P.looks];
    if (this.seen >= across * along) return true;
    const until = Math.min(across * along, this.seen + P.pace);
    for (; this.seen < until; this.seen++) {
      const [x, z] = this.area.place((this.seen % across) / (across - 1) - 0.5, (Math.floor(this.seen / across) + 0.5) / along - 0.5);
      const floor = floorHeight(x, z);
      const depth = waterAt(x, z) - floor;
      if (depth < 0.5) continue;
      const cell = this.cellOf(x, z);
      samples[cell]!++;
      const found = bountyOf({
        ...groundAt(x, z, floor), depth, speed: surfaceFlow(x, z, flow).length(),
        weed: Number(this.hidden(x, floor + 1, z)), beside: Math.min(1, Math.max(0, 1.5 - this.obstacles.solidDistance(x, floor + 0.5, z) / 2)),
      });
      for (const food of FOODS) bounty[food][cell]! += found[food];
    }
    if (this.seen < across * along) return false;
    for (const food of FOODS) {
      for (let i = 0; i < samples.length; i++) {
        if (samples[i]! > 0) bounty[food][i]! /= samples[i]!;
        this.stock[food][i] = P.stock * bounty[food][i]!;
      }
    }
    return true;
  }

  /** その場所の区画の番号 */
  cellOf(x: number, z: number): number {
    const { area, columns, rows } = this;
    const [u, v] = area.share(x, z);
    const column = Math.min(columns - 1, Math.max(0, Math.floor(((u + 0.5) * area.width) / P.cell)));
    const row = Math.min(rows - 1, Math.max(0, Math.floor(((v + 0.5) * area.depth) / P.cell)));
    return row * columns + column;
  }

  step(dt: number): void {
    if (!this.survey()) return;
    // ゆっくりとしか増えないので、まとめて増やす
    this.wait += dt;
    if (this.wait < P.every) return;
    for (const food of FOODS) {
      const [stock, bounty, growth] = [this.stock[food], this.bounty[food], P.growth[food] * this.wait];
      for (let i = 0; i < stock.length; i++) stock[i] = Math.min(P.stock * bounty[i]!, stock[i]! + growth * bounty[i]!);
    }
    this.wait = 0;
  }

  /** その区画に残っている量。1 が、よく採れる所の目安 */
  at(food: Food, cell: number): number {
    return this.stock[food][cell]! / P.stock;
  }

  /** その場所の、menu の好みから見た餌の多さ。よく採れる所で 1 ほど */
  taste(menu: Menu, x: number, z: number): number {
    const cell = this.cellOf(x, z);
    let sum = 0;
    for (const food of FOODS) if (menu[food]) sum += menu[food] * this.at(food, cell);
    return sum * CONFIG.life.forage.relish;
  }

  /** その区画で want だけ食べようとし、食べられた量を返す */
  graze(food: Food, cell: number, want: number): number {
    const stock = this.stock[food];
    const got = Math.min(want, stock[cell]!);
    stock[cell]! -= got;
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
