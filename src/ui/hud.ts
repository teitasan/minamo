import { CONFIG } from '../config';
import type { Energy } from '../rules/energy';
import { edibilityColor } from './edibility';
import { GaugeGrowth } from './gaugeGrowth';

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;

/** 狙っている相手に重ねる枠。大きさは相手によらず同じ */
export interface Frame {
  readonly x: number;
  readonly y: number;
  /** 噛みついたら食べられる確率。枠の色になる */
  readonly chance: number;
  /** 今噛みつけば届くか。届かないうちは薄くする */
  readonly reachable: boolean;
  /** 噛んだことのある相手の、残りの活力（0〜1）。まだ噛んでいなければ null */
  readonly gauge: number | null;
}

/** 見ている方の生き物の名前。x と y は、文字の下の真ん中 */
export interface NameTag {
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

/** 同じ種の相手に添える札 */
export interface KinLabel {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  /** 寄り添いの進み具合（0〜1） */
  readonly progress: number;
}

/** 釣り人との引き合いの様子 */
export interface Tug {
  readonly x: number;
  readonly y: number;
  /** 糸に引かれる向き。上が 0、右回り */
  readonly angle: number;
  readonly reeling: boolean;
  /** もうすぐ引き始める */
  readonly warning: boolean;
  readonly rubbing: boolean;
  readonly exhausted: boolean;
  /** 糸の傷み（0〜1） */
  readonly wear: number;
  /** 釣り上げられるまでの距離（m） */
  readonly left: number;
}

function advise({ reeling, warning, rubbing, exhausted }: Tug): string {
  if (rubbing && reeling) return '糸が岩にこすれている';
  if (warning) return '引かれるぞ';
  if (!reeling) return '糸が緩んだ　息を整える';
  return exhausted ? '息切れ　A / D を交互に押して首を振る' : '矢印と逆へ Shift';
}

export type Tone = 'good' | 'plain' | 'bad';

export function createHud() {
  const gauge = find('#gauge');
  const max = find('#gauge-max');
  const gain = find('#gauge-gain');
  const current = find('#gauge-current');
  /** 遊びが変わるたびに作り直す */
  let growth: GaugeGrowth | null = null;
  const size = find('#size');
  const feed = find('#feed');
  const weeds = find('#weeds');
  const danger = find('#danger');
  const flash = find('#flash');
  const sense = find('#sense');
  const dawn = find('#dawn');
  const family = find('#family');
  const name = find('#name');
  const nameText = find('#name p');
  const kin = find('#kin');
  const kinText = find('#kin p');
  const kinBar = find('#kin > div');
  const kinProgress = find('#kin > div > div');
  const lock = find('#lock');
  const lockGauge = find('#lock > div');
  const lockLeft = find('#lock > div > div');
  const banner = find('#banner');
  const fight = find('#fight');
  const pull = find('#pull');
  const tip = find('#fight-tip');
  const line = find('#line div');
  const shore = find('#shore');
  const percent = (value: number) => `${(value / CONFIG.energy.cap) * 100}%`;
  find('#gauge-fed').style.left = percent(CONFIG.growth.fedAt);
  return {
    update(energy: Energy, cm: number, hidden: boolean, dt: number) {
      growth ??= new GaugeGrowth(energy.max);
      growth.update(energy.max, dt);
      max.style.width = percent(growth.shown);
      gain.style.left = percent(growth.from);
      gain.style.width = percent(growth.shown - growth.from);
      gain.style.opacity = growth.glow.toFixed(2);
      current.style.width = percent(Math.min(energy.current, growth.shown));
      gauge.classList.toggle('exhausted', energy.exhausted && energy.max > 0);
      gauge.classList.toggle('starving', energy.max < 25);
      size.textContent = `${cm.toFixed(1)} cm`;
      size.classList.toggle('growing', energy.max > CONFIG.growth.fedAt);
      weeds.style.opacity = hidden ? '1' : '0';
    },
    /** 短い知らせを出す。しばらくすると消える */
    say(text: string, tone: Tone = 'plain') {
      const line = document.createElement('p');
      line.textContent = text;
      line.dataset.tone = tone;
      line.addEventListener('animationend', () => line.remove());
      feed.append(line);
      while (feed.children.length > 3) feed.firstElementChild!.remove();
    },
    /** 追ってくる相手のいる側の画面の縁を暗くする。angle は上が 0、右回り */
    warn(strength: number, angle: number) {
      danger.style.opacity = strength.toFixed(2);
      if (strength > 0) danger.style.setProperty('--angle', `${angle.toFixed(3)}rad`);
    },
    hurt() {
      flash.getAnimations().forEach((a) => a.cancel());
      flash.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
    },
    /** 血筋の様子を、体長の上に出す */
    family(text: string) {
      family.textContent = text;
    },
    /** 同じ種の相手が跳ねた側の縁を光らせる。angle は上が 0、右回り */
    sense(angle: number) {
      sense.style.setProperty('--angle', `${angle.toFixed(3)}rad`);
      sense.getAnimations().forEach((a) => a.cancel());
      sense.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], 1800);
    },
    /** 世代が替わる間の暗さ（0〜1） */
    dawn(darkness: number) {
      dawn.style.opacity = darkness.toFixed(2);
    },
    kin(at: KinLabel | null) {
      kin.hidden = !at;
      if (!at) return;
      kin.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
      if (kinText.textContent !== at.text) kinText.textContent = at.text;
      kinBar.style.visibility = at.progress > 0 ? 'visible' : 'hidden';
      kinProgress.style.width = `${at.progress * 100}%`;
    },
    /** 見ている方の生き物の名前を、体の上に出す */
    name(at: NameTag | null) {
      const fresh = name.hidden && !!at;
      name.hidden = !at;
      if (!at) return;
      name.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
      if (!fresh && nameText.textContent === at.text) return;
      nameText.textContent = at.text;
      nameText.getAnimations().forEach((a) => a.cancel());
      nameText.animate([{ opacity: 0 }, { opacity: 1 }], 160);
    },
    frame(at: Frame | null) {
      lock.hidden = !at;
      if (!at) return;
      lock.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
      lock.style.setProperty('--line', edibilityColor(at.chance));
      lock.classList.toggle('reachable', at.reachable);
      lockGauge.hidden = at.gauge === null;
      if (at.gauge !== null) lockLeft.style.width = percent(at.gauge * 100);
    },
    /** 引き合いの間だけ、糸の残りと引かれる向きを出す */
    tug(t: Tug | null) {
      fight.hidden = pull.hidden = !t;
      if (!t) return;
      const text = advise(t);
      if (tip.textContent !== text) tip.textContent = text;
      line.style.width = `${Math.max(0, 1 - t.wear) * 100}%`;
      shore.textContent = `岸まで ${t.left.toFixed(1)} m`;
      shore.classList.toggle('near', t.left < 1);
      fight.classList.toggle('reeling', t.reeling);
      pull.classList.toggle('reeling', t.reeling);
      pull.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px) rotate(${t.angle.toFixed(3)}rad)`;
    },
    /** 大事な知らせを、画面の上に長めに出す */
    announce(text: string) {
      banner.textContent = text;
      banner.getAnimations().forEach((a) => a.cancel());
      banner.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], 6000);
    },
    clear() {
      growth = null;
      feed.replaceChildren();
      this.warn(0, 0);
      this.frame(null);
      this.name(null);
      this.tug(null);
      this.kin(null);
      banner.getAnimations().forEach((a) => a.cancel());
    },
  };
}

export type Screen = 'start' | 'pause' | 'map' | 'playing' | 'over';

const START_LABEL: Record<Screen, string> = {
  start: 'クリックして開始',
  pause: 'クリックして続ける',
  map: '',
  playing: '',
  over: 'もう一度',
};

export function createScreens(on: { start(): Promise<boolean>; dex(): void; fullscreen(): void }) {
  const overlay = find('#overlay');
  const button = find('#start');
  const note = find('#note');
  /** 押し始めたのが、下に並ぶボタンや音量バーか */
  let gripped = false;
  overlay.addEventListener('pointerdown', (e) => (gripped = !!(e.target as Element).closest('#extras')));
  overlay.addEventListener('click', async (e) => {
    const target = e.target as Element;
    // 音量バーを引いたまま外で離しても、泳ぎ始めない（detail が 0 なら、キーで押した）
    if (gripped && e.detail > 0 && !target.closest('#extras')) return;
    if (target.closest('#open-dex')) return on.dex();
    if (target.closest('#fullscreen')) return on.fullscreen();
    // ボタンの間を押し損ねても、泳ぎ始めない
    if (target.closest('#extras')) return;
    // 結果を読んでいる間の誤クリックで始めないよう、終わった後はボタンだけで始める
    if (document.body.dataset.screen === 'over' && !target.closest('#start')) return;
    note.textContent = '';
    if (!(await on.start())) note.textContent = 'マウスを固定できませんでした。少し待って、もう一度クリックしてください。';
  });
  return {
    show(screen: Screen) {
      document.body.dataset.screen = screen;
      button.textContent = START_LABEL[screen];
      if (screen === 'playing') note.textContent = '';
    },
    /** フルスクリーンにできる環境でだけ、ボタンと説明を出す */
    offerFullscreen() {
      for (const el of document.querySelectorAll<HTMLElement>('.wide')) el.hidden = false;
    },
    fullscreen(full: boolean) {
      find('#fullscreen').textContent = full ? '元の大きさに戻す' : 'フルスクリーン';
    },
    result(cause: string, size: number, catches: number, best: boolean, crowned: boolean, line: string) {
      find('#cause').textContent = cause;
      find('#final-size').textContent = `${size.toFixed(1)} cm`;
      find('#final-line').textContent = line;
      find('#final-catches').textContent = `${catches}匹`;
      find('#best').hidden = !best;
      find('#crown').hidden = !crowned;
    },
  };
}
