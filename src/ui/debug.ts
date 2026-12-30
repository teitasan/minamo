import type { WebGLRenderer } from 'three';
import { createDebugLog, downloadDebugLog } from './debugLog';
import { frameStats } from './frameStats';

/** 文字を書き直す間隔（ミリ秒）。速すぎると読めず、書くこと自体も負荷になる */
const REFRESH = 500;
/** グラフに残すコマの数と、目盛りの上端（ミリ秒） */
const HISTORY = 180;
const TALLEST = 50;
/** 60fps と 30fps に当たる1コマの長さ */
const [SMOOTH, ROUGH] = [1000 / 60, 1000 / 30];

interface TimerQuery {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

/** GPU がかけた時間。結果は数コマ遅れて届く。測れない環境では null のまま */
function createGpuTimer(gl: WebGL2RenderingContext) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQuery | null;
  const waiting: WebGLQuery[] = [];
  const spent: number[] = [];
  let open = false;
  return {
    start() {
      // 結果が溜まりすぎたら、届くまで待つ
      if (!ext || waiting.length > 8) return;
      const query = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      waiting.push(query);
      open = true;
    },
    end() {
      if (!ext) return;
      if (open) gl.endQuery(ext.TIME_ELAPSED_EXT);
      open = false;
      const broken = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
      while (waiting.length > 0 && gl.getQueryParameter(waiting[0]!, gl.QUERY_RESULT_AVAILABLE)) {
        const query = waiting.shift()!;
        if (!broken) spent.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(query);
      }
    },
    /** 前に聞いてからの平均（ミリ秒） */
    take(): number | null {
      const all = spent.splice(0);
      return all.length > 0 ? all.reduce((a, b) => a + b, 0) / all.length : null;
    },
  };
}

export interface Debug {
  readonly on: boolean;
  /** 1コマの始めと終わりに呼ぶ。creatures は、いま生きている数 */
  start(now: number): void;
  end(creatures: number): void;
  /** ゲームを進める計算にかかった時間を、描画と分けて数える */
  timed<T>(work: () => T): T;
}

/** 調べもの用の表示。F3 で切り替わり、出している間だけ測る */
export function createDebug(renderer: WebGLRenderer, changed: (on: boolean) => void): Debug {
  const panel = document.querySelector<HTMLElement>('#debug')!;
  const text = panel.querySelector('pre')!;
  const graph = panel.querySelector('canvas')!;
  const pen = graph.getContext('2d')!;
  const { info } = renderer;
  let gpu: ReturnType<typeof createGpuTimer> | null = null;
  const log = createDebugLog(3600000 / REFRESH);
  let session = 0;
  let started = 0;
  let on = false;
  let last: number | null = null;
  let written = 0;
  let began = 0;
  let update = 0;
  let gaps: number[] = [];
  let works: { update: number; draw: number }[] = [];
  const history: number[] = [];

  const drawGraph = () => {
    const { width, height } = graph;
    const y = (ms: number) => height - (Math.min(ms, TALLEST) / TALLEST) * height;
    pen.clearRect(0, 0, width, height);
    const bar = width / HISTORY;
    history.forEach((ms, i) => {
      pen.fillStyle = ms < SMOOTH * 1.2 ? '#bdf06a' : ms < ROUGH * 1.1 ? '#ffc861' : '#ff6a55';
      pen.fillRect((HISTORY - history.length + i) * bar, y(ms), Math.max(1, bar - 0.5), height);
    });
    pen.fillStyle = '#f2fbf866';
    for (const ms of [SMOOTH, ROUGH]) pen.fillRect(0, y(ms), width, 1);
  };

  const write = (creatures: number) => {
    const { fps, mean, worst } = frameStats(gaps);
    const average = (of: (w: { update: number; draw: number }) => number) => works.reduce((a, w) => a + of(w), 0) / Math.max(1, works.length);
    const spent = gpu?.take() ?? null;
    const heap = (performance as Performance & { readonly memory?: { readonly usedJSHeapSize: number } }).memory;
    const ms = (n: number) => `${n.toFixed(1)} ms`;
    const count = (n: number) => n.toLocaleString('ja-JP');
    const { width, height } = renderer.domElement;
    const updateMs = average(w => w.update);
    const drawMs = average(w => w.draw);
    const heapMiB = heap ? heap.usedJSHeapSize / 2 ** 20 : null;
    log.add({
      session, elapsed_s: (written - started) / 1000, fps, mean_ms: mean, worst_ms: worst,
      update_ms: updateMs, draw_ms: drawMs, gpu_ms: spent, js_heap_MiB: heapMiB,
      creatures, geometries: info.memory.geometries, textures: info.memory.textures,
      calls: info.render.calls, triangles: info.render.triangles, width, height,
    });
    text.textContent = [
      `${fps.toFixed(0)} fps　腹は減らない　M の地図で移動できる`,
      `1コマ　平均 ${ms(mean)}　最長 ${ms(worst)}`,
      `CPU　進行 ${ms(updateMs)}　描画 ${ms(drawMs)}`,
      `GPU　${spent === null ? 'この環境では測れない' : ms(spent)}`,
      `描画 ${count(info.render.calls)} 回　三角形 ${count(info.render.triangles)}`,
      `解像度 ${width}×${height}（${renderer.getPixelRatio().toFixed(2)}倍）　生き物 ${count(creatures)}`,
      `形 ${count(info.memory.geometries)}　絵 ${count(info.memory.textures)}${heapMiB === null ? '' : `　JSヒープ ${heapMiB.toFixed(0)} MiB`}`,
      `ログ ${count(log.size)} 件　L で CSV 保存`,
    ].join('\n');
    gaps = [];
    works = [];
  };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (on && e.code === 'KeyL' && !e.repeat && !e.isComposing) downloadDebugLog(log.csv());
    if (e.code !== 'F3') return;
    // ブラウザの「次を検索」を開かせない
    e.preventDefault();
    if (e.repeat) return;
    on = !on;
    panel.hidden = !on;
    gpu ??= createGpuTimer(renderer.getContext() as WebGL2RenderingContext);
    // 1コマの間に、影、波の絵、本番と何度も描く。まとめて数えるため、自分で0に戻す
    info.autoReset = !on;
    last = null;
    written = performance.now();
    if (on) {
      session++;
      started = written;
    }
    gaps = [];
    works = [];
    history.length = 0;
    text.textContent = '測っている…';
    changed(on);
  });

  return {
    get on() {
      return on;
    },
    start(now) {
      if (!on) return;
      if (last !== null) {
        gaps.push(now - last);
        history.push(now - last);
        if (history.length > HISTORY) history.shift();
      }
      last = now;
      info.reset();
      update = 0;
      began = performance.now();
      gpu?.start();
    },
    timed(work) {
      if (!on) return work();
      const from = performance.now();
      const result = work();
      update += performance.now() - from;
      return result;
    },
    end(creatures) {
      if (!on) return;
      gpu?.end();
      const now = performance.now();
      works.push({ update, draw: now - began - update });
      drawGraph();
      if (now - written < REFRESH) return;
      written = now;
      write(creatures);
    },
  };
}
