import { CONFIG } from '../../config';
import type { Species } from '../../creatures/species';
import { climbOf, progressOf, type Stage } from './progress';
import { LoadingScene, type Dweller, type Order, type Setting, type Signal, type Tint } from './scene';
import type { Tip } from './tips';

/** 時刻や水域に合わせて選ぶ、水の色 */
export const TINTS = {
  day: tint(0x063a40, 0x2a9390, 0xc4f5e2, 0xfff0bf),
  dusk: tint(0x1b2444, 0x745b80, 0xffc08c, 0xff9a5a),
  night: tint(0x041327, 0x1d4a73, 0x8db9dd, 0xe6f0ff),
} as const;

function tint(...colors: readonly [deep: number, mid: number, lit: number, sun: number]): Tint {
  const [deep, mid, lit, sun] = colors.map((hex) => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255] as const) as [Tint['deep'], Tint['mid'], Tint['lit'], Tint['sun']];
  return { deep, mid, lit, sun };
}

/**
 * label は、その段階の間に見せる言葉。counted なら、済んだ数を添える。
 * halting は、GPU を占めて絵まで止める仕事が続く段階。一つごとに間を空け、絵が動く時間を残す
 */
export interface Leg extends Stage {
  readonly label: string;
  readonly counted?: boolean;
  readonly halting?: boolean;
}
/** 1回分のローディング。どんな準備を、どの順で見せるか */
export interface Route<K extends string> {
  readonly title: string;
  readonly legs: Readonly<Record<K, Leg>>;
  readonly tips: readonly Tip[];
  readonly tint?: keyof typeof TINTS;
  /** いまの画面から水に潜って始めるか。起動のときのように、まだ何も映っていなければ false */
  readonly dive?: boolean;
}
export interface Voyage<K extends string> {
  /** 仕事を一つ済ませる。画面が動く合間を空けてから始め、終われば進み具合を足す */
  step<T>(leg: K, work: () => T | Promise<T>): Promise<T>;
  /** 用意のできた生き物を、画面に登場させる */
  wake(species: Species): void;
  /** 水面を破って出る。後ろの画面が見え、触れるようになったら終わる */
  finish(): Promise<void>;
  /** 準備が続けられなくなったことを伝える。detail は、写して人に渡せるエラーの中身 */
  fail(message: string, detail: string): void;
}

/** 絵の細かさの上限（画素） */
const FINEST = 3.2e6;
/** 仕事の合間に画面を動かさずに続けてよい時間（ミリ秒） */
const HOLD = 12;
/** halting の段階で、次の仕事まで空ける時間の上限と、直前の仕事にかかった時間に対する割合 */
const BREATH = { most: 90, share: 0.5 } as const;

/** 次のコマまで待つ。画面が隠れているとコマは来ないので、時間でも進む */
const nextFrame = () =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 60);
    requestAnimationFrame(() => setTimeout(() => (clearTimeout(timer), resolve()), 0));
  });
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 種ごとの規則から、影絵が現れる所と数を決める */
export const dwellerOf = ({ id, size: [small, large], motion, hugs, schools }: Species): Dweller => ({
  id,
  size: (small + large) / 2,
  count: schools > 0 ? 9 : large < 5 && motion !== 'surface' ? 3 : motion === 'swim' && large < 20 ? 2 : 1,
  home: motion === 'surface' ? 'surface' : motion === 'bottom' || hugs ? 'bed' : 'water',
});

/** 水底のものから水面のものへ。浮かび上がるのに合わせて、この順に用意する */
export function byDepth(species: readonly Species[]): Species[] {
  const rank = (s: Species) => ({ bed: 0, water: 100, surface: 200 })[dwellerOf(s).home] + s.height[0] + s.height[1];
  return [...species].sort((a, b) => rank(a) - rank(b));
}

/** 絵を描く相手。できれば別のスレッド、だめなら同じスレッド、それも無理なら背景だけにする */
function startScene(host: HTMLElement, setting: Setting, onSignal: (signal: Signal) => void): { obey(order: Order): void; stop(): void } {
  const place = () => {
    host.querySelector('canvas')?.remove();
    const canvas = document.createElement('canvas');
    host.prepend(canvas);
    return canvas;
  };
  const sizeOf = (): Order => {
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(FINEST / Math.max(1, innerWidth * innerHeight)));
    return { kind: 'size', width: Math.max(1, Math.round(innerWidth * ratio)), height: Math.max(1, Math.round(innerHeight * ratio)) };
  };
  /** 作り直したときのために、送ったものを覚えておく */
  const sent: Order[] = [];
  let send: (order: Order) => void = () => undefined;
  let halt = () => undefined as void;

  function here() {
    try {
      const scene = new LoadingScene(place(), setting, onSignal);
      let ticket = 0;
      const tick = (now: number) => {
        scene.frame(now);
        ticket = requestAnimationFrame(tick);
      };
      send = (order) => scene.obey(order);
      halt = () => cancelAnimationFrame(ticket);
      [sizeOf(), ...sent].forEach(send);
      ticket = requestAnimationFrame(tick);
    } catch {
      host.querySelector('canvas')?.remove();
      send = (order) => void (order.kind === 'leave' && onSignal('left'));
      halt = () => undefined;
      onSignal('covered');
    }
  }

  const canvas = place();
  if (typeof Worker === 'function' && 'transferControlToOffscreen' in canvas) {
    const worker = new Worker(new URL('./scene.worker.ts', import.meta.url), { type: 'module' });
    const away = canvas.transferControlToOffscreen();
    const retreat = () => {
      worker.terminate();
      here();
    };
    worker.addEventListener('message', ({ data }: MessageEvent<Signal | 'failed'>) => (data === 'failed' ? retreat() : onSignal(data)));
    worker.addEventListener('error', retreat, { once: true });
    send = (order) => worker.postMessage(order);
    halt = () => worker.terminate();
    worker.postMessage({ canvas: away, setting }, [away]);
    send(sizeOf());
  } else here();

  const resize = () => send(sizeOf());
  addEventListener('resize', resize);
  return {
    obey(order) {
      if (order.kind !== 'point') sent.push(order);
      send(order);
    },
    stop() {
      removeEventListener('resize', resize);
      halt();
      host.querySelector('canvas')?.remove();
    },
  };
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...inside: (Node | string)[]) => {
  const element = Object.assign(document.createElement(tag), { className });
  element.append(...inside);
  return element;
};

/**
 * 水底から水面へ浮かび上がる、ローディング画面。
 * 起動のほか、水域を移るときなどにも、open を呼ぶたびに使える。使い方は docs/design.md の「ローディング画面」。
 */
export function createLoadingScreen(host = document.querySelector<HTMLElement>('#loading')!) {
  async function open<K extends string>({ title, legs, tips, tint = 'day', dive = false }: Route<K>): Promise<Voyage<K>> {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stage = make('p', 'stage');
    const [tipTitle, tipText] = [make('h3', ''), make('p', '')];
    const tip = make('div', 'tip', tipTitle, tipText);
    const depth = make('span', 'depth');
    const gauge = make('div', 'gauge', make('div', 'mark', depth));
    gauge.role = 'progressbar';
    gauge.ariaLabel = `${title}の準備`;
    gauge.ariaValueMin = '0';
    gauge.ariaValueMax = '100';
    host.replaceChildren(make('div', 'words', make('h2', '', title), stage, tip), gauge);
    host.dataset.tint = tint;
    host.dataset.state = dive && !calm ? 'diving' : 'open';
    const others = [...document.body.children].filter((e): e is HTMLElement => e instanceof HTMLElement && e !== host && !e.inert);
    for (const other of others) other.inert = true;

    const signals = new Map<Signal, () => void>();
    const heard = (signal: Signal, most: number) => Promise.race([new Promise<void>((resolve) => signals.set(signal, resolve)), wait(most)]);
    const covering = heard('covered', 3000);
    const scene = startScene(host, { tint: TINTS[tint], dive: dive && !calm }, (signal) => signals.get(signal)?.());
    const point = (e: PointerEvent) => scene.obey({ kind: 'point', x: (e.clientX - innerWidth / 2) / innerHeight, y: (innerHeight / 2 - e.clientY) / innerHeight });
    addEventListener('pointermove', point);
    addEventListener('pointerdown', point);

    const done = new Map<K, number>();
    function show(leg?: K) {
      const progress = progressOf(legs, done);
      const climb = climbOf(progress, CONFIG.loading.ease);
      gauge.ariaValueNow = String(Math.round(progress * 100));
      gauge.style.setProperty('--climb', climb.toFixed(4));
      depth.textContent = `${((1 - climb) * CONFIG.loading.depth).toFixed(1)} m`;
      scene.obey({ kind: 'rise', to: progress });
      if (!leg) return;
      const { label, counted, steps = 1 } = legs[leg];
      stage.textContent = counted ? `${label}　${Math.min(steps, done.get(leg) ?? 0)} / ${steps}` : label;
    }
    show(Object.keys(legs)[0] as K | undefined);

    let turn = 0;
    const tell = () => {
      const next = tips[turn++ % Math.max(1, tips.length)];
      if (!next) return;
      [tipTitle.textContent, tipText.textContent] = [next.title, next.text];
      tip.classList.remove('fresh');
      void tip.offsetWidth;
      tip.classList.add('fresh');
    };
    tell();
    const telling = setInterval(tell, CONFIG.loading.tipEvery * 1000);

    await covering;
    if (host.dataset.state === 'diving') host.dataset.state = 'open';
    let rested = -Infinity;
    return {
      async step(leg, work) {
        show(leg);
        if (performance.now() - rested > HOLD) {
          await nextFrame();
          rested = performance.now();
        }
        const start = performance.now();
        const made = await work();
        const spent = performance.now() - start;
        done.set(leg, (done.get(leg) ?? 0) + 1);
        show(leg);
        if (legs[leg].halting && spent > HOLD * 2 && !document.hidden) await wait(Math.min(BREATH.most, spent * BREATH.share));
        return made;
      },
      wake: (species) => scene.obey({ kind: 'wake', dweller: dwellerOf(species) }),
      fail(message, detail) {
        clearInterval(telling);
        tip.hidden = true;
        stage.role = 'alert';
        stage.textContent = message;
        const report = make('pre', 'report', detail);
        const copy = make('button', 'copy', 'エラーをコピー');
        copy.type = 'button';
        copy.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(detail);
            copy.textContent = 'コピーしました';
          } catch {
            // クリップボードを使わせてもらえないときは、選んで古い方式で写す。それも断られたら、手で写してもらう
            getSelection()?.selectAllChildren(report);
            copy.textContent = document.execCommand('copy') ? 'コピーしました' : '選択しました。⌘C か Ctrl+C でコピーできます';
          }
        });
        stage.after(report, copy);
      },
      async finish() {
        clearInterval(telling);
        for (const key of Object.keys(legs) as K[]) done.set(key, legs[key].steps ?? 1);
        show();
        host.dataset.state = calm ? 'fading' : 'leaving';
        for (const other of others) other.inert = false;
        if (calm) await wait(500);
        else if (!document.hidden) {
          const left = heard('left', 4000);
          scene.obey({ kind: 'leave' });
          await left;
        }
        removeEventListener('pointermove', point);
        removeEventListener('pointerdown', point);
        scene.stop();
        host.dataset.state = 'closed';
        host.replaceChildren();
      },
    };
  }
  return { open };
}
