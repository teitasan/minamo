import { CONFIG } from '../../config';
import { FRAME, pathOf, unpack } from './outline';
import { BACKDROP, FISH, FISH_STEPS, GRAINS, SOLIDS, WATERLINE, WEEDS, WEED_STEPS } from './shaders';
import { SILHOUETTES } from './silhouettes';

type Rgb = readonly [number, number, number];
/** 水の色。底、中ほど、水面ぎわと、差し込む光 */
export interface Tint {
  readonly deep: Rgb;
  readonly mid: Rgb;
  readonly lit: Rgb;
  readonly sun: Rgb;
}
/** 現れる生き物。size は体長（cm）、count は一緒に現れる数 */
export interface Dweller {
  readonly id: keyof typeof SILHOUETTES;
  readonly size: number;
  readonly count: number;
  readonly home: 'bed' | 'water' | 'surface';
}
export interface Setting {
  readonly tint: Tint;
  /** 水の上から潜って始めるか。false なら、はじめから水底にいる */
  readonly dive: boolean;
}
/** 画面への指図。別のスレッドへもそのまま送れる */
export type Order =
  | { readonly kind: 'size'; readonly width: number; readonly height: number }
  /** 浮かび上がる目標。0 が水底、1 が水面のすぐ下 */
  | { readonly kind: 'rise'; readonly to: number }
  | { readonly kind: 'wake'; readonly dweller: Dweller }
  /** 画面の真ん中を原点に、高さを 1 とした位置 */
  | { readonly kind: 'point'; readonly x: number; readonly y: number }
  | { readonly kind: 'leave' };
/** covered は画面を覆い終えたとき、left は水面から出終えたとき */
export type Signal = 'covered' | 'left';

const { travel, eye: LOW, margin } = CONFIG.loading;
const HIGH = LOW + travel;
const SURFACE = HIGH + margin;
/** 切り口の線が画面の上か下へ出きる、水面からの目の高さ */
const CLEAR = 0.62;
/** 群れの1匹。z は奥行き */
interface Swimmer {
  readonly layer: number;
  readonly home: Dweller['home'];
  readonly size: number;
  readonly seed: number;
  x: number;
  y: number;
  z: number;
  /** 進む向き。1 が右 */
  way: 1 | -1;
  turn: number;
  speed: number;
  phase: number;
  age: number;
}
interface Grain {
  kind: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  seed: number;
}

const { min, max, sin, cos, exp, abs, sign, random, PI } = Math;
const clamp = (n: number, low: number, high: number) => min(high, max(low, n));
const smooth = (n: number, low: number, high: number) => {
  const t = clamp((n - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};
/** rate の速さで近づく割合 */
const pull = (rate: number, dt: number) => 1 - exp(-rate * dt);
const between = (low: number, high: number) => low + (high - low) * random();

/** 同じ形を並べて描く。attributes は、1つごとの値の数 */
class Batch {
  private readonly program: WebGLProgram;
  private readonly array: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private readonly spots = new Map<string, WebGLUniformLocation | null>();
  private readonly stride: number;

  constructor(private readonly gl: WebGL2RenderingContext, [vertex, fragment]: readonly [string, string], private readonly attributes: readonly number[], private readonly points = false) {
    this.program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
    }
    gl.linkProgram(this.program);
    this.array = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    this.stride = attributes.reduce((sum, n) => sum + n, 0);
    gl.bindVertexArray(this.array);
    attributes.forEach((_, i) => {
      gl.enableVertexAttribArray(i);
      if (!points) gl.vertexAttribDivisor(i, 1);
    });
  }

  /** 使えないときの理由 */
  get fault(): string | null {
    const { gl, program } = this;
    return gl.getProgramParameter(program, gl.LINK_STATUS) ? null : gl.getProgramInfoLog(program) || 'shader';
  }

  fill(values: Float32Array): void {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, values, gl.DYNAMIC_DRAW);
  }

  /** from 番目から count 個を描く */
  draw(uniforms: Readonly<Record<string, readonly number[]>>, corners: number, from: number, count: number): void {
    if (count <= 0) return;
    const { gl } = this;
    gl.useProgram(this.program);
    for (const [name, value] of Object.entries(uniforms)) {
      if (!this.spots.has(name)) this.spots.set(name, gl.getUniformLocation(this.program, name));
      const spot = this.spots.get(name)!;
      if (value.length === 4) gl.uniform4fv(spot, value);
      else gl.uniform3fv(spot, value);
    }
    gl.bindVertexArray(this.array);
    if (this.stride) gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    let at = from * this.stride * 4;
    this.attributes.forEach((size, i) => {
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, this.stride * 4, at);
      at += size * 4;
    });
    if (this.points) gl.drawArrays(gl.POINTS, 0, count);
    else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, corners, count);
  }
}

/** 影絵を、赤に外形、緑に明るい所、青にいちばん明るい所を入れて絵にする */
function paint(id: keyof typeof SILHOUETTES, width: number, height: number): OffscreenCanvas | HTMLCanvasElement {
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  pen.fillRect(0, 0, width, height);
  pen.scale(width / FRAME.width, height / FRAME.height);
  pen.globalCompositeOperation = 'lighter';
  unpack(SILHOUETTES[id]).forEach((lines, i) => {
    pen.fillStyle = ['#f00', '#0f0', '#00f'][i]!;
    pen.fill(pathOf(lines), 'evenodd');
  });
  return canvas;
}

/** 影絵を重ねて入れておく絵 */
class Album {
  private readonly texture: WebGLTexture;
  constructor(private readonly gl: WebGL2RenderingContext, private readonly width: number, private readonly height: number, count: number) {
    this.texture = gl.createTexture();
    this.bind();
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, gl.RGBA8, width, height, count);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  bind(): void {
    this.gl.bindTexture(this.gl.TEXTURE_2D_ARRAY, this.texture);
  }
  add(id: keyof typeof SILHOUETTES, layer: number): void {
    const { gl, width, height } = this;
    this.bind();
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, paint(id, width, height));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
}

const KIND = { dust: 0, mote: 1, bubble: 2, ring: 3, drop: 4 } as const;
/** 手前から奥へ分ける境目。間に、主人公と粒を挟む */
const SLICES = [Infinity, 2, 1, 0] as const;
/** 一度に漂わせる粒の上限 */
const MOST_GRAINS = 600;
const ROOM = Object.keys(SILHOUETTES).length;

/**
 * 水底から水面へ浮かび上がる、ローディング画面の絵。
 * document を使わないので、別のスレッドでも動く。準備の間に本体が固まっても、こちらは動き続ける。
 */
export class LoadingScene {
  private readonly gl: WebGL2RenderingContext;
  private readonly batches: Readonly<Record<'backdrop' | 'weeds' | 'solids' | 'fish' | 'grains' | 'line', Batch>>;
  private readonly album: Album;
  private readonly hero: Album;
  private readonly weeds: readonly (readonly number[])[];
  private readonly solids: readonly (readonly number[])[];
  private readonly swimmers: Swimmer[] = [];
  private readonly layers = new Map<string, number>();
  private grains: Grain[] = [];
  private aspect = 1.6;
  private pixel = 1 / 800;
  private time = between(0, 50);
  private last: number | null = null;
  private goal = 0;
  private shown = 0;
  private eye: number;
  private sway = 0;
  private covered: boolean;
  /** 水面から出始めてからの秒数。まだなら null */
  private leaving: number | null = null;
  private leaping: number | null = null;
  private done = false;
  private pointer: { x: number; y: number } | null = null;
  /** 主人公。x と y は画面の中の位置、泳ぎ出すまでは左の下に隠れている */
  private readonly me = { x: -0.95, y: -0.3, vx: 0.5, vy: 0.1, turn: PI, tilt: 0, phase: 0, age: 0, gulp: 0 };
  private breath = 1.5;
  private spring = 0;

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, private readonly setting: Setting, private readonly signal: (signal: Signal) => void) {
    const gl = (canvas as HTMLCanvasElement).getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 が使えない');
    this.gl = gl;
    this.batches = {
      backdrop: new Batch(gl, BACKDROP, []),
      weeds: new Batch(gl, WEEDS, [4, 4]),
      solids: new Batch(gl, SOLIDS, [4, 4]),
      fish: new Batch(gl, FISH, [4, 4, 4]),
      grains: new Batch(gl, GRAINS, [4, 2], true),
      line: new Batch(gl, WATERLINE, []),
    };
    for (const batch of Object.values(this.batches)) if (batch.fault) throw new Error(batch.fault);
    this.album = new Album(gl, 512, 256, ROOM);
    this.hero = new Album(gl, 1024, 512, 1);
    this.hero.add('player', 0);
    this.covered = !setting.dive;
    this.eye = setting.dive ? SURFACE + CLEAR : LOW;
    this.weeds = plantWeeds();
    this.solids = placeSolids();
    for (const [name, list] of [['weeds', this.weeds], ['solids', this.solids]] as const) this.batches[name].fill(new Float32Array(list.flat()));
    for (let i = 0; i < 150; i++) this.grains.push(this.drift(KIND.dust, true));
    for (let i = 0; i < CONFIG.loading.motes; i++) this.grains.push(this.drift(KIND.mote, true));
  }

  obey(order: Order): void {
    if (order.kind === 'size') {
      const { canvas } = this.gl;
      [canvas.width, canvas.height] = [order.width, order.height];
      this.aspect = order.width / order.height;
      this.pixel = 1 / order.height;
      this.gl.viewport(0, 0, order.width, order.height);
    } else if (order.kind === 'rise') this.goal = max(this.goal, order.to);
    else if (order.kind === 'point') this.pointer = { x: order.x, y: order.y };
    else if (order.kind === 'wake') this.wake(order.dweller);
    else {
      this.goal = 1;
      this.leaving ??= 0;
    }
  }

  /** 漂う粒を置く。始め以外は、目の届く範囲のすぐ外から入れる */
  private drift(kind: number, anywhere: boolean): Grain {
    const mote = kind === KIND.mote;
    const z = mote ? between(0.95, 1.2) : between(0.6, 2.6);
    return {
      kind, z, x: between(-0.6, 0.6) * this.aspect * z, y: this.eye + between(anywhere ? -0.6 : 0.5, anywhere ? 0.6 : 0.75) * z,
      vx: between(-0.01, 0.01), vy: mote ? between(-0.008, 0.008) : between(-0.022, -0.006), size: mote ? between(0.05, 0.085) : between(0.004, 0.012), age: anywhere ? 1 : 0, life: Infinity, seed: random() * 100,
    };
  }

  private puff(kind: number, x: number, y: number, z: number, size: number, life: number, vx = 0, vy = 0): void {
    if (this.grains.length < MOST_GRAINS) this.grains.push({ kind, x, y, z, vx, vy, size, life, age: 0, seed: random() * 100 });
  }

  /** 生き物が姿を現す。すむ所に合わせて、いま見えている範囲に置く */
  private wake({ id, size, count, home }: Dweller): void {
    if (!this.layers.has(id)) {
      this.layers.set(id, this.layers.size);
      this.album.add(id, this.layers.get(id)!);
    }
    const layer = this.layers.get(id)!;
    const grown = (0.1 + 0.036 * Math.sqrt(size)) * (home === 'water' ? 1 : 1.35);
    const [centre, eye] = [between(-0.4, 0.4), this.eye + 0.1];
    const way = random() < 0.5 ? 1 : -1;
    for (let i = 0; i < count; i++) {
      const [spread, part] = [count > 1 ? 0.13 : 0, i / max(1, count - 1)];
      const across = clamp(centre + between(-spread, spread) * 1.6, -0.46, 0.46) * this.aspect;
      let [y, z] = [0, 0];
      if (home === 'bed') {
        z = clamp(eye / between(0.22, 0.42), 1.2, 4);
        y = grown * 0.16;
      } else if (home === 'surface') {
        z = clamp((SURFACE - eye) / between(0.16, 0.42), 1.15, 4);
        y = SURFACE;
      } else {
        z = between(1.25, 2.5);
        y = min(SURFACE - grown * 0.3, eye + between(-0.3, 0.34) * z + between(-spread, spread) * 0.5);
      }
      this.swimmers.push({
        layer, home, size: grown * between(0.88, 1.1), seed: random() * 100, x: across * z, y, z, way, turn: way > 0 ? PI : 0,
        speed: home === 'water' ? between(0.035, 0.075) : 0.012, phase: random() * 6, age: -part * 0.35,
      });
    }
    const first = this.swimmers[this.swimmers.length - count]!;
    this.puff(KIND.ring, first.x, first.y, first.z, grown * 1.25, 0.9);
    this.swimmers.sort((a, b) => b.z - a.z);
  }

  private swimAbout(dt: number): void {
    for (const s of this.swimmers) {
      s.age += dt;
      const calm = s.home !== 'water';
      // 這うものと浮くものは、時々止まる
      const drive = calm ? max(0, sin(this.time * 0.5 + s.seed)) : 0.8 + 0.4 * sin(this.time * 0.7 + s.seed);
      s.x += s.way * s.speed * s.z * drive * dt;
      s.phase += dt * (calm ? 3 : 3.4 + 60 * s.speed) * (0.4 + 0.6 * drive);
      if (abs(s.x - this.sway) > (0.56 * this.aspect + 0.1) * s.z && sign(s.x - this.sway) === s.way) s.way = s.way > 0 ? -1 : 1;
      s.turn += ((s.way > 0 ? PI : 0) - s.turn) * pull(3, dt);
    }
  }

  private swimMe(dt: number): void {
    const { me, time } = this;
    me.age += dt;
    const leap = this.leaping;
    // マウスを動かすまでは、ひとりでに泳ぐ
    let [x, y] = this.pointer ? [clamp(this.pointer.x, -0.44 * this.aspect, 0.44 * this.aspect), clamp(this.pointer.y, -0.4, 0.4)] : [0.26 * this.aspect * sin(time * 0.42), 0.02 + 0.1 * sin(time * 0.77)];
    if (leap === null && this.leaving !== null) [x, y] = [me.x * 0.6, -0.12];
    if (leap === null) {
      const near = Math.hypot(x - me.x, y - me.y);
      const eager = this.pointer ? 5.5 : 2;
      // 口が相手に届けば止まる。体の真ん中ではなく頭を向ける
      me.vx += (clamp((x - me.x) * eager, -1.5, 1.5) * smooth(near, 0.02, 0.2) - me.vx) * pull(3.4, dt);
      me.vy += (clamp((y - me.y) * eager, -1, 1) - me.vy) * pull(3.4, dt);
      me.y += me.vy * dt;
    } else {
      // 水面を蹴って跳び、弧を描いて戻る。位置は世界の座標で決める
      const t = leap - 0.12;
      const high = SURFACE - 0.42 + 2.35 * max(0, t) - 2.3 * max(0, t) ** 2;
      me.vy = (high - this.eye - me.y) / max(1e-3, dt);
      me.y = high - this.eye;
      me.vx += (0.42 * (me.turn > PI / 2 ? 1 : -1) - me.vx) * pull(4, dt);
    }
    me.x += me.vx * dt;
    const pace = Math.hypot(me.vx, me.vy);
    if (abs(me.vx) > 0.05) me.turn += ((me.vx > 0 ? PI : 0) - me.turn) * pull(6, dt);
    const rising = leap === null ? me.vy : 2.35 - 4.6 * max(0, leap - 0.12);
    const tilt = leap === null ? clamp(Math.atan2(me.vy, abs(me.vx) + 0.25), -0.6, 0.6) : clamp(rising * 0.62, -1.1, 1.15);
    me.tilt += (tilt - me.tilt) * pull(leap === null ? 5 : 10, dt);
    me.phase += dt * (3.6 + 11 * min(1.6, pace) + (leap !== null ? 14 : 0));
    me.gulp = max(0, me.gulp - dt * 2.4);

    const head = this.mouth();
    this.breath -= dt * (1 + pace * 2.5);
    if (this.breath < 0 && head.y < SURFACE - 0.1) {
      this.breath = between(0.25, 1.9);
      this.puff(KIND.bubble, head.x, head.y, 1, between(0.008, 0.021), 9, me.vx * 0.3, 0.1);
    }
  }

  /** 口のある所 */
  private mouth(): { x: number; y: number } {
    const { me } = this;
    const reach = CONFIG.loading.hero * 0.5;
    return { x: this.sway + me.x - cos(me.turn) * reach * cos(me.tilt), y: this.eye + me.y + reach * sin(me.tilt) };
  }

  private stir(dt: number): void {
    const { time, eye, me } = this;
    const head = this.mouth();
    this.spring -= dt;
    if (this.spring < 0 && eye < 1.9) {
      this.spring = between(0.08, 0.6);
      const z = 1.7;
      this.puff(KIND.bubble, -0.27 * this.aspect * z + between(-0.02, 0.02), 0.02, z, between(0.012, 0.03), 14, 0, 0.12);
    }
    const next: Grain[] = [];
    for (const g of this.grains) {
      g.age += dt;
      const { kind, z } = g;
      if (kind === KIND.bubble) {
        g.vy += (0.3 - g.vy) * pull(1.6, dt);
        g.vx += (0.05 * sin(time * 5 + g.seed) - g.vx) * pull(3, dt);
      } else if (kind === KIND.drop) g.vy -= 2.6 * dt;
      else if (kind === KIND.dust || kind === KIND.mote) {
        const down = (g.y - eye) / z;
        if (down < -0.72 || g.y > SURFACE || g.y < 0) {
          if (g.life === Infinity && !(this.leaving !== null && kind === KIND.mote)) next.push(this.drift(kind, false));
          continue;
        }
        g.vx += (0.012 * sin(time * 0.6 + g.seed) - g.vx) * pull(kind === KIND.mote ? 1.4 : 0.5, dt);
        // 食べたときに散る光（寿命のあるもの）は、食べられない。また食べると、際限なく増える
        if (kind === KIND.mote && g.life === Infinity) {
          const [dx, dy] = [head.x - g.x, head.y - g.y];
          const gap = Math.hypot(dx, dy);
          // 口のそばまで来た虫は、水ごと吸い込まれる
          if (gap < 0.13 && me.age > 1) {
            g.vx += (dx / gap) * dt * 5;
            g.vy += (dy / gap) * dt * 5;
          }
          if (gap < 0.045 && me.age > 1) {
            me.gulp = 1;
            this.puff(KIND.ring, g.x, g.y, 1, 0.12, 0.5);
            for (let i = 0; i < 5; i++) this.puff(KIND.mote, g.x, g.y, 1, 0.022, between(0.3, 0.6), between(-0.25, 0.25), between(-0.25, 0.25));
            next.push(this.drift(kind, false));
            continue;
          }
        }
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      if (g.age > g.life) continue;
      if (kind === KIND.bubble && g.y > SURFACE) {
        this.puffLater(next, g);
        continue;
      }
      if (kind === KIND.drop && g.vy < 0 && g.y < SURFACE) continue;
      next.push(g);
    }
    this.grains = next;
  }

  /** 水面に着いた泡は、小さな輪になって消える */
  private puffLater(into: Grain[], { x, z }: Grain): void {
    into.push({ kind: KIND.ring, x, y: SURFACE, z, vx: 0, vy: 0, size: 0.04, age: 0, life: 0.35, seed: 0 });
  }

  private advance(dt: number): void {
    this.time += dt;
    // 一度に大きく進んでも、なめらかに追いかける
    const quick = this.leaving !== null;
    this.shown += clamp((this.goal - this.shown) * pull(quick ? 8 : 1.7, dt), 0, (quick ? 3.5 : 0.4) * dt);
    if (!this.covered) {
      // 水に潜る。初めは速く、水底に近づくほど緩やかに
      this.eye += clamp((LOW - this.eye) * pull(2.6, dt), -4.5 * dt, 0);
      if (this.eye < SURFACE - CLEAR) {
        this.covered = true;
        this.signal('covered');
      }
    } else if (this.leaping === null) {
      const at = LOW + travel * this.shown ** CONFIG.loading.ease;
      this.eye += (at - this.eye) * pull(8, dt);
    }
    if (this.leaving !== null) {
      this.leaving += dt;
      if (this.leaping === null && this.shown > 0.985) this.leaping = 0;
    }
    if (this.leaping !== null) {
      const before = this.leaping;
      this.leaping += dt;
      const t = this.leaping / CONFIG.loading.leap;
      this.eye = HIGH + (margin + CLEAR) * smooth(t, 0, 1);
      if (before < 0.31 && this.leaping >= 0.31) this.splash();
      if (t >= 1 && !this.done) {
        this.done = true;
        this.signal('left');
      }
    }
    this.sway += ((this.pointer ? this.pointer.x * 0.07 : 0.05 * sin(this.time * 0.2)) - this.sway) * pull(1.2, dt);
    this.swimMe(dt);
    this.swimAbout(dt);
    this.stir(dt);
  }

  private splash(): void {
    const x = this.sway + this.me.x;
    for (let i = 0; i < 70; i++) {
      const spread = between(-1, 1);
      this.puff(KIND.drop, x + spread * 0.09, SURFACE + 0.01, between(0.85, 1.15), between(0.006, 0.026) * (1 - abs(spread) * 0.4), 1.4, spread * between(0.15, 0.75), between(0.5, 1.75) * (1 - abs(spread) * 0.45));
    }
  }

  /** 1コマ進めて描く。now はミリ秒 */
  frame(now: number): void {
    // 描けない間があっても大きく飛ばさず、続きから動かす
    const dt = clamp((now - (this.last ?? now)) / 1000, 0, 1 / 15);
    const first = this.last === null;
    this.last = now;
    this.advance(dt);
    this.draw();
    // 潜らずに始めるときは、最初の1コマで覆い終えている
    if (first && this.covered) this.signal('covered');
  }

  private draw(): void {
    const { gl, batches, setting, me, eye } = this;
    const light = 0.86 + 0.26 * smooth(this.shown, 0, 1);
    const wild = this.leaping === null ? (this.covered ? 0.12 : 0.8) : smooth(this.leaping, 0.05, 0.35);
    const shared = {
      uView: [this.aspect, this.sway, eye, SURFACE], uFlow: [this.time, light, wild, this.pixel],
      uDeep: setting.tint.deep, uMid: setting.tint.mid, uLit: setting.tint.lit, uSun: setting.tint.sun,
    };
    const fish = this.swimmers.map((s) => {
      const seen = smooth(s.age, 0, 0.7);
      const bob = s.home === 'bed' ? 0 : 0.012 * sin(this.time * 1.1 + s.seed);
      return [
        s.x, s.y + bob, s.z, s.size * (0.72 + 0.28 * seen), s.turn, s.home === 'water' ? 0.09 * sin(this.time * 0.8 + s.seed) : 0, s.phase, s.home === 'water' ? 0.75 : 0.12,
        s.layer, seen, 0.75 * exp(-max(0, s.age) * 2.6) * smooth(s.age, 0, 0.12), clamp((s.z - 1.2) * 0.9, 0, 2),
      ];
    });
    const mine = [me.x + this.sway, eye + me.y, 1, CONFIG.loading.hero * (1 + 0.05 * sin(me.gulp * PI)), me.turn, me.tilt, me.phase, min(1.25, 0.55 + 0.6 * Math.hypot(me.vx, me.vy)), 0, smooth(me.age, 0, 1.1), 0, 0];
    batches.fish.fill(new Float32Array([...fish.flat(), ...mine]));
    const grains = [...this.grains].sort((a, b) => b.z - a.z);
    batches.grains.fill(new Float32Array(grains.flatMap((g) => {
      const part = g.life === Infinity ? 0 : g.age / g.life;
      const grown = g.kind === KIND.ring ? 0.25 + 0.75 * (1 - (1 - part) ** 3) : 1;
      const twinkle = g.kind === KIND.mote && g.life === Infinity ? 0.62 + 0.38 * sin(this.time * 2.1 + g.seed) : 1;
      return [g.x, g.y, g.z, g.size * grown, g.kind, min(1, g.age * 3 + (g.life === Infinity ? 0 : 1)) * (1 - part ** 2) * twinkle];
    })));

    gl.disable(gl.BLEND);
    batches.backdrop.draw(shared, 4, 0, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const range = (zs: readonly number[], from: number, to: number) => [zs.filter((z) => z >= from).length, zs.filter((z) => z >= to && z < from).length] as const;
    const depths = { weeds: this.weeds.map((w) => w[2]!), solids: this.solids.map((s) => s[2]!), fish: this.swimmers.map((s) => s.z), grains: grains.map((g) => g.z) };
    for (let i = 1; i < SLICES.length; i++) {
      const [from, to] = [SLICES[i - 1]!, SLICES[i]!];
      batches.solids.draw(shared, 4, ...range(depths.solids, from, to));
      batches.weeds.draw(shared, (WEED_STEPS + 1) * 2, ...range(depths.weeds, from, to));
      this.album.bind();
      batches.fish.draw(shared, (FISH_STEPS + 1) * 2, ...range(depths.fish, from, to));
      if (to === 1 && this.leaping === null) this.drawMe(shared, fish.length);
      batches.grains.draw(shared, 0, ...range(depths.grains, from, to));
    }
    if (eye + 0.6 > SURFACE) {
      // 水面より上は、色も濃さも消して後ろを見せる
      gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA);
      batches.line.draw(shared, 4, 0, 1);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    if (this.leaping !== null) {
      this.drawMe(shared, fish.length);
      const drops = grains.flatMap((g, i) => (g.kind === KIND.drop ? [i] : []));
      for (const i of drops) batches.grains.draw(shared, 0, i, 1);
    }
  }

  private drawMe(shared: Readonly<Record<string, readonly number[]>>, at: number): void {
    this.hero.bind();
    this.batches.fish.draw(shared, (FISH_STEPS + 1) * 2, at, 1);
  }
}

/** 番号ごとに決まった 0〜1 の数。景色はいつも同じ形にする */
const fixed = (n: number, salt: number) => {
  const x = sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const byDepth = (list: number[][]) => list.sort((a, b) => b[2]! - a[2]!);

/** 茂みごとにまとめて生やす。画面の真ん中は空け、手前の影で左右を縁取る */
function plantWeeds(): readonly (readonly number[])[] {
  const list: number[][] = [];
  const clumps: readonly (readonly [x: number, z: number, count: number, height: number, kind: 0 | 1])[] = [
    [-0.66, 1.15, 9, 1.5, 1], [0.78, 1.25, 8, 2.1, 1], [-1.35, 1.8, 10, 2.5, 0], [1.5, 1.9, 9, 1.6, 0], [0.5, 2.6, 9, 1.2, 0], [-0.55, 2.9, 8, 2.8, 1],
    [2.1, 2.7, 8, 2.9, 1], [-2.6, 2.6, 9, 2, 0], [0.95, 3.4, 10, 2.4, 0], [-1.6, 3.6, 9, 2.9, 0],
  ];
  clumps.forEach(([x, z, count, height, kind], c) => {
    for (let i = 0; i < count; i++) {
      const [a, b, d, e] = [0, 1, 2, 3].map((salt) => fixed(c * 31 + i, salt)) as [number, number, number, number];
      const tall = height * (0.45 + 0.6 * b);
      list.push([x + (a - 0.5) * 0.5, -0.02, z + (d - 0.5) * 0.3, kind, tall, kind ? 0.052 + 0.02 * e : 0.011 + 0.01 * e, e * 6.28 + c, (a - 0.5) * 0.34]);
    }
  });
  for (let i = 0; i < 7; i++) {
    const [a, b, d] = [0, 1, 2].map((salt) => fixed(500 + i, salt)) as [number, number, number];
    const side = i % 2 ? 1 : -1;
    list.push([side * (0.62 + 0.2 * a), -0.1 + (i > 4 ? 1.5 : 0), 0.62 + 0.2 * b, 1, 0.9 + 1.2 * d, 0.05 + 0.03 * a, a * 6.28, -side * 0.12 * b]);
  }
  // 浮き葉の茎
  for (const [x, z] of PADS) list.push([x, -0.02, z, 2, SURFACE + 0.02, 0.0045, x * 9, 0]);
  return byDepth(list);
}

const PADS: readonly (readonly [x: number, z: number, radius: number])[] = [
  [-0.62, 1.3, 0.17], [-0.34, 1.62, 0.13], [0.52, 1.45, 0.16], [0.85, 1.75, 0.2], [-1.05, 1.9, 0.2], [0.16, 2.2, 0.17], [1.25, 2.4, 0.2], [-0.5, 2.6, 0.22],
];

function placeSolids(): readonly (readonly number[])[] {
  const list: number[][] = PADS.map(([x, z, r]) => [x, SURFACE, z, 1, r, r, x * 7, 0]);
  const stones: readonly (readonly [x: number, z: number, wide: number, tall: number])[] = [
    [-0.46, 1.08, 0.17, 0.085], [-0.63, 1.2, 0.26, 0.17], [0.62, 1.12, 0.21, 0.1], [0.42, 1.3, 0.11, 0.05], [0.95, 1.4, 0.3, 0.24], [-0.1, 1.6, 0.13, 0.055],
    [-1.3, 2, 0.5, 0.4], [1.1, 2.3, 0.42, 0.2], [0.15, 2.7, 0.3, 0.13], [-0.9, 3.1, 0.55, 0.3], [2.2, 3.2, 0.8, 0.6],
  ];
  stones.forEach(([x, z, wide, tall], i) => list.push([x, -tall * 0.2, z, 0, wide, tall, i * 3.7, 0]));
  return byDepth(list);
}
