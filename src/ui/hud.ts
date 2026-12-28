import { CONFIG } from '../config';
import { TRAIT_WORDS } from '../family/words';
import { TRAITS, type Lineage, type Physique } from '../rules/lineage';
import type { Vitals } from '../rules/vitals';
import { edibilityColor } from './edibility';
import { GaugeGrowth } from './gaugeGrowth';
import { unpack } from './loading/outline';
import { SILHOUETTES } from './loading/silhouettes';

const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;

/** 狙っている相手に重ねる枠。大きさは相手によらず同じ */
export interface Frame {
  readonly x: number;
  readonly y: number;
  /** 噛みついたら食べられる確率。枠の色になる */
  readonly chance: number | null;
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

/** 主人公の下に出すスタミナ */
export interface Breath {
  /** 魚の真ん中 */
  readonly x: number;
  readonly y: number;
  /** 弧の半径（px） */
  readonly radius: number;
  readonly stamina: number;
  readonly exhausted: boolean;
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
  const health = find('#health');
  const healthLeft = find('#health path + path');
  const belly = find('#belly');
  const full = find('#belly-full');
  const gain = find('#belly-gain');
  const stamina = find('#stamina');
  const staminaLeft = find('#stamina path + path');
  /** 遊びが変わるたびに作り直す */
  let growth: GaugeGrowth | null = null;
  let starved = false;
  const self = find('#self');
  const fish = find('#self-fish');
  const size = find('#size');
  const feed = find('#feed');
  const weeds = find('#weeds');
  const danger = find('#danger');
  const flash = find('#flash');
  const sense = find('#sense');
  const dawn = find('#dawn');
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
  /** 弧を、from から to（0〜100）まで塗る。長さがないときは、線の丸い端も残さない */
  const fill = (arc: HTMLElement, to: number, from = 0) => {
    arc.style.strokeDasharray = `0 ${from.toFixed(2)} ${(to - from).toFixed(2)} 200`;
    arc.style.visibility = to - from > 0.05 ? 'visible' : 'hidden';
  };
  self.addEventListener('animationend', (e) => {
    if ((e as AnimationEvent).animationName === 'strike') self.classList.remove('struck');
  });
  // 外形と、明るい所だけを重ねる
  for (const lines of unpack(SILHOUETTES.player).slice(0, 2)) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', lines.map((line) => `M${line.join(' ')}Z`).join(''));
    fish.append(path);
  }
  return {
    /** ready は、子を残せる体か */
    update(vitals: Vitals, cm: number, ready: boolean, hidden: boolean, dt: number) {
      fill(healthLeft, vitals.health);
      health.classList.toggle('failing', vitals.health < 25 && vitals.health > 0);
      growth ??= new GaugeGrowth(vitals.belly);
      growth.update(vitals.belly, dt);
      fill(full, growth.shown);
      fill(gain, growth.shown, growth.from);
      gain.style.opacity = growth.glow.toFixed(2);
      belly.classList.toggle('starving', vitals.belly < 25);
      belly.classList.toggle('empty', vitals.belly <= 0 && vitals.health > 0);
      fish.classList.toggle('ready', ready);
      const starving = vitals.belly <= 0 && vitals.health > 0;
      if (starving && !starved) this.say('腹が空っぽだ　体力が減っていく', 'bad');
      starved = starving;
      self.classList.toggle('starved', starved);
      // 40 と出たら必ず大人になっているよう、切り捨てる
      const whole = String(Math.floor(cm));
      if (size.textContent !== whole) size.textContent = whole;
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
      // 続けて噛まれたら、初めから光らせ直す
      self.classList.remove('struck');
      self.getBoundingClientRect();
      self.classList.add('struck');
      flash.getAnimations().forEach((a) => a.cancel());
      flash.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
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
    /** スタミナを魚の下に出す。満タンのときは消える */
    breath(at: Breath | null) {
      const { cap } = CONFIG.energy;
      stamina.classList.toggle('used', !!at && at.stamina < cap);
      if (!at) return;
      const share = (at.stamina / cap) * 100;
      // 弧の半径は、index.html の絵の中では 60
      stamina.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) scale(${(at.radius / 60).toFixed(3)})`;
      staminaLeft.style.strokeDasharray = `${share.toFixed(1)} 200`;
      // 空のときに、線の丸い端だけが残らないようにする
      staminaLeft.style.visibility = share > 0 ? 'visible' : 'hidden';
      stamina.classList.toggle('low', share < 30);
      stamina.classList.toggle('exhausted', at.exhausted);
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
      lock.style.setProperty('--line', at.chance === null ? '#d9fff7' : edibilityColor(at.chance));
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
      starved = false;
      self.classList.remove('struck');
      feed.replaceChildren();
      this.warn(0, 0);
      this.frame(null);
      this.name(null);
      this.tug(null);
      this.breath(null);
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

export function createScreens(on: { start(switchMode: boolean): Promise<boolean>; dex(): void; fullscreen(): void }) {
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
    if (document.body.dataset.screen === 'over' && !target.closest('#start, #switch-mode')) return;
    note.textContent = '';
    if (!(await on.start(!!target.closest('#switch-mode')))) note.textContent = 'マウスを固定できませんでした。少し待って、もう一度クリックしてください。';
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
    /** 身についた力を、一時停止と結果の画面に出す */
    physique({ traits }: Physique, line: Lineage, title: string, feat: string) {
      const heading = document.createElement('h2');
      heading.textContent = title;
      if (feat) heading.append(document.createElement('br'), feat);
      find('#physique').replaceChildren(heading, ...TRAITS.map((trait) => {
        const item = document.createElement('div');
        const name = document.createElement('p');
        name.textContent = TRAIT_WORDS[trait].name;
        const bar = document.createElement('div');
        for (const level of [traits[trait], line.traits[trait]]) {
          const part = document.createElement('i');
          part.style.width = `${level}%`;
          bar.append(part);
        }
        item.append(name, bar);
        return item;
      }));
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
