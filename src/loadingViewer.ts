import { SPECIES } from './creatures/species';
import { batches } from './ui/loading/progress';
import { byDepth, createLoadingScreen, TINTS } from './ui/loading/screen';
import { gatherTips } from './ui/loading/tips';

/**
 * ローディング画面だけを見る画面。開発サーバーの /loading.html だけで使い、公開版には入れない。
 *   seconds=12   準備にかかる時間
 *   tint=dusk    水の色（day、dusk、night）
 *   dive=1       いまの画面から潜って始める
 *   title=中流   題
 *   hold=0.4     この割合まで進んだら止めておく
 *   speed=0.3    水面から出るところだけを遅回しにする。別のスレッドを使わずに描くので、使えない環境での動きも見られる（speed=1 で普通の速さ）
 */
const params = new URLSearchParams(location.search);
const seconds = Number(params.get('seconds') ?? 12);
const hold = Number(params.get('hold') ?? 2);
const speed = params.get('speed');
if (speed) {
  Reflect.deleteProperty(window, 'Worker');
  const real = requestAnimationFrame.bind(window);
  let [last, time] = [performance.now(), 0];
  window.requestAnimationFrame = (call) =>
    real((now) => {
      time += (now - last) * (document.querySelector<HTMLElement>('#loading')!.dataset.state === 'leaving' ? Number(speed) : 1);
      last = now;
      call(time);
    });
}
const loading = createLoadingScreen();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function show() {
  const cast = byDepth(SPECIES);
  const voyage = await loading.open({
    title: params.get('title') ?? 'minamo',
    tips: gatherTips(null),
    tint: (params.get('tint') ?? 'day') as keyof typeof TINTS,
    dive: params.has('dive'),
    legs: {
      shapes: { label: '生き物の形をつくっている', weight: 1 },
      creatures: { label: '生き物が集まってくる', weight: 4, steps: cast.length, counted: true },
    },
  });
  await voyage.step('shapes', () => pause(seconds * 200));
  for (const crowd of batches(cast, 6)) {
    for (const species of crowd) {
      if (0.2 + (0.8 * cast.indexOf(species)) / cast.length > hold) return;
      await voyage.step('creatures', () => pause((seconds * 800) / cast.length));
      voyage.wake(species);
    }
  }
  await voyage.finish();
}
document.querySelector('button')!.addEventListener('click', () => void show());
await show();
