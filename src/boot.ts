import { CONFIG } from './config';
import { load } from './core/storage';
import { SPECIES } from './creatures/species';
import { RECORDS_KEY } from './rules/records';
import { createLoadingScreen } from './ui/loading/screen';
import { gatherTips } from './ui/loading/tips';

/** ローディング画面。起動のほか、水域を移るときなどにも open で使い回せる */
export const loading = createLoadingScreen();

/** 起動の準備。weight は、初めて開いたときにかかる秒数の目安 */
export const voyage = await loading.open({
  title: 'minamo',
  tips: gatherTips(load(RECORDS_KEY)),
  legs: {
    code: { label: '水を張っている', weight: 1 },
    river: { label: '川を流している', weight: 4, steps: CONFIG.loading.river + 4 },
    body: { label: '主人公を起こしている', weight: 1 },
    shapes: { label: '生き物の形をつくっている', weight: 4, steps: SPECIES.length },
    creatures: { label: '生き物が集まってくる', weight: 18, steps: SPECIES.length, counted: true, halting: true },
    scenery: { label: '水面が近い', weight: 3, steps: 4 + Math.ceil(SPECIES.length / CONFIG.loading.crowd) },
  },
});

// 重い本体は、画面を出してから読む。待つとお互いに待ち合うので、ここでは待たない
import('./main').catch((error: unknown) => {
  const reason = error instanceof Error ? error.message : String(error);
  // 描画の仕組みごと止められていると、ページを開き直しても直らない
  const message = reason.includes('WebGL')
    ? 'ブラウザが 3D の描画（WebGL）を止めています。ブラウザをいったん終了して、起動し直してください。'
    : '準備の途中で止まってしまいました。ページを開き直してください。';
  // stack に理由の文を含めないブラウザもあるので、理由は別に書く
  const stack = error instanceof Error ? error.stack : undefined;
  voyage.fail(message, [reason, stack, navigator.userAgent].filter(Boolean).join('\n\n'));
  throw error;
});
