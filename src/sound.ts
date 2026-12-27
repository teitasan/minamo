import { CONFIG } from './config';
import { load, save } from './core/storage';
import { mixOf, muffleAt, type Scene } from './sound/mix';
import { LEVEL, LOOP_NAMES, LOOPS, SHOTS, STIR_TIME, STIRS, type Loop, type Shot, type Track } from './sound/tracks';

const S = CONFIG.sound;
const MUTED_KEY = 'minamo.muted';
const VOLUME_KEY = 'minamo.volume';
/** 長い録音を開いたときの大きさを抑えるため、少し粗く読む */
const RATE = 32000;
/** 止めたあと、音が消えきるまで待ってから休ませる（ミリ秒） */
const REST = 2500;

export interface Voice {
  /** 大きさの倍率 */
  readonly volume?: number;
  /** 高さの倍率 */
  readonly rate?: number;
  /** 聞こえる向き。-1 が左、1 が右 */
  readonly pan?: number;
}
/** 向きのある、鳴り続ける音 */
export type Sides = Partial<Record<Loop, number>>;

/** 保存した音量（%）。なければ初めの値 */
function savedVolume(): number {
  const saved = load(VOLUME_KEY);
  const value = saved === null ? NaN : Number(saved);
  return value >= 0 && value <= 100 ? value : S.volume.initial;
}

const decoder = () => new OfflineAudioContext(2, 1, RATE);
/** 素材を読む。なければ、その音だけ鳴らさない */
async function read(name: string): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`);
    if (!response.ok) throw new Error(String(response.status));
    return await decoder().decodeAudioData(await response.arrayBuffer());
  } catch (error) {
    console.warn(`音を読めない：${name}`, error);
    return null;
  }
}

/** 尾に頭を重ねて、つなぎ目の分からない繰り返しにする。繰り返す範囲（秒）を返す */
function join(buffer: AudioBuffer, { span: [from, to], seam }: Track): readonly [start: number, end: number] {
  const rate = buffer.sampleRate;
  const first = Math.round(from * rate);
  const last = Math.round((to < 0 ? buffer.duration + to : to) * rate);
  const length = Math.min(Math.round(seam * rate), Math.floor((last - first) / 3));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const wave = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) {
      const turn = (i / length) * (Math.PI / 2);
      const at = last - length + i;
      wave[at] = wave[at]! * Math.cos(turn) + wave[first + i]! * Math.sin(turn);
    }
  }
  return [(first + length) / rate, last / rate];
}

function createMixer(ctx: AudioContext, volume: number) {
  const gain = (value: number, to: AudioNode) => {
    const node = new GainNode(ctx, { gain: value });
    node.connect(to);
    return node;
  };
  const filter = (type: BiquadFilterType, frequency: number, to: AudioNode) => {
    const node = new BiquadFilterNode(ctx, { type, frequency, Q: 0.5 });
    node.connect(to);
    return node;
  };
  // 重なって大きくなりすぎたときだけ抑える
  const limit = new DynamicsCompressorNode(ctx, { threshold: -8, knee: 6, ratio: 10, attack: 0.004, release: 0.2 });
  // 遊ぶ人の決める音量は、抑えたあとに掛ける。前に掛けると、大きな音だけ下がり方が鈍る
  const output = gain(volume / 100, ctx.destination);
  limit.connect(output);
  const master = gain(0, limit);
  const outside = filter('lowpass', S.muffle.surface, master);
  const routes: Record<Track['route'], AudioNode> = { under: master, direct: master, outside };

  /** 初めて要るときに読み込み、あとは音量だけを変えて鳴らし続ける */
  const loops = new Map<Loop, { readonly level: GainNode; readonly side: StereoPannerNode }>();
  const open = (name: Loop) => {
    const track: Track = LOOPS[name];
    const side = new StereoPannerNode(ctx);
    side.connect(routes[track.route]);
    const level = gain(0, side);
    const voice = { level, side };
    loops.set(name, voice);
    void read(name).then((buffer) => {
      if (!buffer) return;
      const [loopStart, loopEnd] = join(buffer, track);
      const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart, loopEnd });
      let into: AudioNode = track.cut ? filter('highpass', track.cut, level) : level;
      const soften = (S.soften.by as Partial<Record<Loop, number>>)[name];
      if (soften) {
        const shelf = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: S.soften.from, gain: soften });
        shelf.connect(into);
        into = shelf;
      }
      source.connect(gain(10 ** ((LEVEL - track.lufs) / 20), into));
      // 毎回同じ所から始まらないようにする
      source.start(0, loopStart + Math.random() * (loopEnd - loopStart));
    });
    return voice;
  };
  // 急に要る音は、先に用意しておく
  open('underwater_bubbles_amb');
  open('fishing_reel');

  const shots = new Map<Shot, AudioBuffer>();
  for (const name of Object.keys(SHOTS) as Shot[]) void read(SHOTS[name]).then((buffer) => buffer && shots.set(name, buffer));
  const ringing = new Map<Shot, GainNode>();

  let nextMix = 0;
  return {
    play(name: Shot, { volume = 1, rate = 1, pan = 0 }: Voice = {}) {
      const buffer = shots.get(name);
      if (!buffer) return;
      const now = ctx.currentTime;
      const [low, high] = S.wobble;
      const playbackRate = rate * (low + Math.random() * (high - low));
      const side = new StereoPannerNode(ctx, { pan });
      side.connect(master);
      const level = gain(S.shots[name] * volume, side);
      const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate });
      source.connect(level);
      if (name === 'stir') {
        source.start(now, STIRS[Math.floor(Math.random() * STIRS.length)]!, STIR_TIME);
        return;
      }
      // 続けて鳴らすときは、前の音の尾を引っ込める
      ringing.get(name)?.gain.setTargetAtTime(0, now, 0.05);
      ringing.set(name, level);
      source.start(now);
    },
    active(on: boolean) {
      // 釣り上げられたときの音が途切れないように、消えるときはゆっくり
      master.gain.setTargetAtTime(on ? S.master : 0, ctx.currentTime, on ? 0.12 : 0.25);
    },
    volume(percent: number) {
      output.gain.setTargetAtTime(percent / 100, ctx.currentTime, 0.03);
    },
    update(scene: Scene, sides: Sides) {
      const now = ctx.currentTime;
      if (now < nextMix) return;
      nextMix = now + 0.04;
      const levels = mixOf(scene);
      for (const name of LOOP_NAMES) {
        const voice = loops.get(name) ?? (levels[name] > 0.001 ? open(name) : undefined);
        if (!voice) continue;
        voice.level.gain.setTargetAtTime(levels[name], now, LOOPS[name].fade);
        const pan = sides[name];
        if (pan !== undefined) voice.side.pan.setTargetAtTime(pan, now, 0.1);
      }
      outside.frequency.setTargetAtTime(muffleAt(scene), now, 0.06);
    },
  };
}

/**
 * ゲームの音。ゲームの状態を受け取って鳴らすだけで、ゲームの側は音を知らない。
 * hear は、泳いでいない間に音量を変えたとき、いまの様子を update で渡してもらうために呼ぶ
 */
export function createSound(hear: () => void) {
  const usable = 'AudioContext' in window;
  let ctx: AudioContext | undefined;
  let mixer: ReturnType<typeof createMixer> | undefined;
  let playing = false;
  let muted = load(MUTED_KEY) === '1';
  let volume = savedVolume();
  /** 音量を合わせるために、泳いでいない間も聞かせている */
  let hearing = false;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let hush: ReturnType<typeof setTimeout> | undefined;
  const button = document.querySelector<HTMLButtonElement>('#sound')!;
  const slider = document.querySelector<HTMLInputElement>('#volume')!;
  const readout = document.querySelector<HTMLOutputElement>('#volume-value')!;
  slider.step = String(S.volume.step);
  const silent = () => muted || volume === 0;
  const active = () => (playing || hearing) && !silent() && !document.hidden;
  /** ブラウザは、押した操作の中でしか音を鳴らし始められない。音を待たずにゲームは始める */
  const unlock = () => {
    if (silent() || !usable) return;
    ctx ??= new AudioContext();
    mixer ??= createMixer(ctx, volume);
    void ctx.resume().catch(() => {});
  };
  const refresh = () => {
    button.textContent = usable ? (silent() ? '音 OFF' : '音 ON') : '音声利用不可';
    button.disabled = slider.disabled = !usable;
    button.setAttribute('aria-pressed', String(!silent()));
    slider.value = String(volume);
    slider.classList.toggle('silent', silent());
    readout.textContent = `${volume}%`;
    mixer?.active(active());
    clearTimeout(rest);
    // 一時停止や消音の間は、鳴り続ける音ごと止める
    if (active()) void ctx?.resume().catch(() => {});
    else rest = setTimeout(() => void ctx?.suspend().catch(() => {}), REST);
  };
  const set = (off: boolean, percent = volume) => {
    muted = off;
    volume = percent;
    save(MUTED_KEY, muted ? '1' : '0');
    save(VOLUME_KEY, String(volume));
    mixer?.volume(volume);
    refresh();
  };
  button.addEventListener('click', () => {
    // バーを0にして消していたら、初めの値に戻して鳴らす
    if (silent()) set(false, volume || S.volume.initial);
    else set(true);
  });
  slider.addEventListener('input', () => {
    // 消しているときに動かしたら、鳴らし始める
    set(false, slider.valueAsNumber);
    if (playing) return;
    hearing = true;
    clearTimeout(hush);
    hush = setTimeout(() => {
      hearing = false;
      refresh();
    }, S.volume.hear);
    unlock();
    refresh();
    hear();
  });
  document.addEventListener('visibilitychange', refresh);
  refresh();
  return {
    unlock,
    setPlaying(on: boolean) {
      playing = on;
      refresh();
    },
    update(scene: Scene, sides: Sides = {}) {
      if (active()) mixer?.update(scene, sides);
    },
    play(name: Shot, voice?: Voice) {
      if (active()) mixer?.play(name, voice);
    },
  };
}
