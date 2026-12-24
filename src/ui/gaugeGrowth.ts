import { CONFIG } from '../config';

const G = CONFIG.gauge;

/** 食べて最大値が増えたとき、一拍おいてから伸ばして見せる。減るときは遅らせない */
export class GaugeGrowth {
  /** 見せている最大値 */
  shown: number;
  /** 伸びた分の始まり。ここから shown までを光らせる */
  from: number;
  /** 伸びた分の光り具合（0〜1） */
  glow = 0;
  private wait = 0;
  private growing = false;

  constructor(max: number) {
    this.shown = this.from = max;
  }

  update(max: number, dt: number): void {
    if (max > this.shown) {
      if (!this.growing) {
        this.growing = true;
        this.wait = G.hold;
        // 前の光が残っていれば、続きとしてつなげる
        if (this.glow <= 0) this.from = this.shown;
      }
      this.wait -= dt;
      if (this.wait > 0) return;
      this.glow = 1;
      // 勢いよく伸び始め、終わりでゆるめる
      this.shown = Math.min(max, this.shown + (G.growSpeed + (max - this.shown) * G.growEase) * dt);
      return;
    }
    this.growing = false;
    this.shown = max;
    this.from = Math.min(this.from, max);
    this.glow = Math.max(0, this.glow - dt / G.fade);
  }
}
