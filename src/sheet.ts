import { archOf, Trail, type Supple } from './creatures/arch';
import * as THREE from 'three';
import { CONFIG } from './config';
import { createBody, createFins } from './creatures/fish/form';
import { Mold } from './creatures/fish/mold';
import { biteAt, biteEnds, CALM, habitOf, leadOf, nibbleAt, peckAt, scrapeAt, shutAt, type BitePose } from './creatures/bite';
import { createSurroundings } from './creatures/fish/sky';
import { PLANS } from './creatures/plans';
import { LEVELS, SHUT, Shoal, type Level, type Plan } from './creatures/shoal';
import { SPECIES, type SpeciesId } from './creatures/species';
import { skyAt } from './rules/day';
import { createWorldLayout } from './world/layout';
import { createScenery } from './world/scenery';
import { floorHeight } from './world/terrain';

/**
 * 作りかけの生き物を、決まった向きと条件で撮って並べる画面。開発サーバーの /sheet.html だけで使い、公開版には入れない。
 * plans.ts に足す前の種も、置き場所の名前で見られる。
 *   of=kawamutsu   creatures/ の下の置き場所。+ でつなぐと、種ごとに並べて比べられる
 *   shots=横,頭    撮るもの（下の SHOTS の名前）。省くと、手順書で必ず見ることにしている全部
 *   dress=1        どの撮り方でも、この割合だけ装わせる
 *   cm=14          育った体長。young=4 は、若い個体の体長
 *   act=噛みつき   食べる動き（下の ACTS の名前）を、frames=12 枚のコマに分けて並べる。向きは shots で選ぶ。from=0.2 と to=0.6 で、見る所を絞れる
 *   act=動き       手足や尾の動きのひと回りを並べる。effort=0.3 で強さを選ぶ（0 は止まっている、1 は全力）
 *   act=歩く・泳ぐ カメ、イモリ、サンショウウオの、ひと歩きとひと掻き。effort=0 は水中で止まっている間
 *   habit=frog     噛みつきの時間と強さに、どの種の値（CONFIG.feeding.habits）を使うか。plans.ts に足す前の種で使う
 *   zoom=1.4       枠を広げる。shift=0.1 は、枠を前へずらす。はさみや脚が体長より外へ出る種で使う
 *   foot=0.12      「水底」の撮り方で、体の原点を水底からどれだけ上に置くか（体長に対する割合）
 */

interface Shot {
  /** 被写体から見たカメラの向き */
  readonly from: readonly [x: number, y: number, z: number];
  /** 画面に収める幅と高さ（体長に対する割合） */
  readonly span: readonly [wide: number, tall: number];
  /** 見る所。鼻先からの距離と高さ */
  readonly at?: readonly [s: number, y: number];
  readonly dress?: number;
  readonly young?: boolean;
  readonly hour?: number;
  readonly level?: Level;
  readonly effort?: number;
  readonly bend?: number;
  readonly crowd?: number;
  /** 水面の高さか、水底に置く。省けば中ほど */
  readonly place?: 'surface' | 'bed';
  readonly pose?: BitePose;
  readonly phase?: number;
}
const SIDE: Shot = { from: [1, 0, 0], span: [1.1, 0.5] };
const OPEN: BitePose = { ...CALM, mouth: 1, throat: 1 };
const SHOTS: Readonly<Record<string, Shot>> = {
  横: SIDE,
  装い: { ...SIDE, dress: 1 },
  斜め前: { from: [0.85, 0.18, 0.5], span: [1.25, 0.5] },
  装い斜め前: { from: [0.85, 0.18, 0.5], span: [1.25, 0.5], dress: 1 },
  正面: { from: [0.08, 0.05, 1], span: [0.6, 0.5] },
  後ろ: { from: [0.3, 0.25, -1], span: [0.7, 0.55] },
  上: { from: [0, 1, 0], span: [1.1, 0.45] },
  下: { from: [0, -1, 0], span: [1.1, 0.45] },
  頭: { ...SIDE, span: [0.36, 0.26], at: [0.14, 0] },
  頭の下: { from: [0.35, -1, 0.25], span: [0.4, 0.3], at: [0.14, 0] },
  胴: { ...SIDE, span: [0.4, 0.3], at: [0.42, 0] },
  尾: { ...SIDE, span: [0.36, 0.3], at: [0.85, 0] },
  若い: { ...SIDE, young: true },
  夜: { from: [0.85, 0.18, 0.5], span: [1.25, 0.5], hour: 23 },
  全力: { from: [0.6, 0.8, 0], span: [1.1, 0.5], effort: 1 },
  曲がり: { from: [0.2, 1, 0], span: [1.1, 0.5], effort: 0.5, bend: 1 },
  中ほど: { ...SIDE, level: 'mid' },
  遠く: { ...SIDE, level: 'far' },
  群れ: { from: [1, 0.25, -0.5], span: [6, 4], crowd: 14 },
  水面: { from: [0.7, -0.6, 0.3], span: [1.7, 0.7], place: 'surface' },
  水面の横: { from: [1, 0.02, 0.2], span: [1.7, 0.7], place: 'surface' },
  水底: { from: [0.8, 0.25, 0.5], span: [1.5, 0.7], place: 'bed' },
  開口: { ...SIDE, span: [0.36, 0.26], at: [0.12, 0], pose: OPEN },
  開口斜め前: { from: [0.75, 0.12, 0.8], span: [0.36, 0.26], at: [0.08, 0], pose: OPEN },
  開口正面: { from: [0.05, 0, 1], span: [0.36, 0.26], at: [0, 0], pose: OPEN },
  開口の下: { from: [0.45, -1, 0.35], span: [0.4, 0.3], at: [0.13, 0], pose: OPEN },
  口元: { from: [0.45, 0.4, 1], span: [0.9, 0.42], at: [0.05, -0.06] },
  排水: { from: [0.8, 0.1, -0.45], span: [0.45, 0.32], at: [0.2, 0], pose: { ...CALM, mouth: 0.15, throat: 0.5, gill: 1 } },
};
/** shots で名前を挙げたときだけ撮るもの */
const OPTIONAL = ['水面', '水面の横', '水底', '開口', '開口斜め前', '開口正面', '開口の下', '口元', '排水'];

/** 食べる動き。part（0〜1）のときの姿勢を返す */
const ACTS: Readonly<Record<string, (part: number, folder: string) => BitePose>> = {
  噛みつき(part, folder) {
    const known = SPECIES.find((s) => PLANS[s.id].key === planKeys.get(folder));
    const habit = habitOf((params.get('habit') as SpeciesId | null) ?? known!.id);
    const shut = shutAt(habit, leadOf(habit));
    return biteAt(habit, part * biteEnds(habit, shut), shut, 1);
  },
  ついばみ: (part) => {
    const { peckEvery } = CONFIG.feeding;
    return peckAt((3 + part) * peckEvery, 0.2);
  },
  石削り: (part) => scrapeAt(part, 1),
  // 脚は泳ぐ位相でも動くので、phase を 2 秒ぶん進める
  藻を拾う: (part) => ({ ...CALM, ...nibbleAt(part * 2, 0.3, 0) }),
  死骸を食べる: (part) => ({ ...CALM, ...nibbleAt(part * 2, 0.3, 1) }),
  動き: () => CALM,
  歩く: () => CALM,
  泳ぐ: () => ({ ...CALM, brake: 1 }),
  // しなやかさは supple= で変えられる
  潜る: (part) => ({ ...CALM, pitch: courseAt.潜る(part) }),
  曲がる: (part) => ({ ...CALM, yaw: courseAt.曲がる(part) }),
};
/** 潜って水平に戻るまでと、左へ直角に曲がるまでの、頭の向き */
const courseAt = {
  潜る: (part: number) => -0.75 * THREE.MathUtils.smoothstep(part, 0.05, 0.3) * (1 - THREE.MathUtils.smoothstep(part, 0.5, 0.72)),
  曲がる: (part: number) => (Math.PI / 2) * THREE.MathUtils.smoothstep(part, 0.1, 0.45),
};
function archDuring(act: keyof typeof courseAt, part: number, supple: Supple) {
  const [turning, level] = [new Trail(0), new Trail(0).follow(0, 0, 0)];
  let course = level;
  // 全体で、体長の2倍を進む
  for (let t = 0; t < part; t += 0.01) course = turning.follow(courseAt[act](t), 0.02, 0.03);
  return act === '潜る' ? archOf(level, course, supple) : archOf(course, level, supple);
}
const planKeys = new Map<string, string>();

const params = new URLSearchParams(location.search);
const folders = (params.get('of') ?? 'oikawa').split(/[ +]/);
const act = params.get('act');
const frames = Number(params.get('frames') ?? 12);
const names = params.get('shots')?.split(',') ?? (act ? ['斜め前'] : null) ?? Object.keys(SHOTS).filter((name) => !OPTIONAL.includes(name));
const header = document.querySelector('header')!;
const main = document.querySelector('main')!;
const complain = (text: string) => main.before(Object.assign(document.createElement('pre'), { textContent: text }));

// ほかの種のファイルが保存されても、撮り直さない。見直すときは、この画面を読み込み直す
import.meta.hot?.on('vite:beforeFullReload', (payload) => void (payload.path = '/none.html'));
addEventListener('error', (e) => complain(e.message));
addEventListener('unhandledrejection', (e) => complain(String(e.reason)));

const drafts = import.meta.glob<Record<string, Plan>>('./creatures/*/skin.ts');
async function planOf(folder: string): Promise<Plan> {
  const load = drafts[`./creatures/${folder}/skin.ts`];
  if (!load) throw new Error(`creatures/${folder}/skin.ts がない。あるのは ${Object.keys(drafts).join(' ')}`);
  const plan = Object.values(await load()).find((made) => typeof made === 'object' && 'key' in made && 'look' in made);
  if (!plan) throw new Error(`creatures/${folder}/skin.ts から、FishPlan か ShellPlan を export していない`);
  return plan;
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
  complain([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n'));
  for (const shader of [vertex, fragment]) {
    const line = Number(/ERROR: \d+:(\d+)/.exec(gl.getShaderInfoLog(shader) ?? '')?.[1]);
    if (line) complain(gl.getShaderSource(shader)!.split('\n').slice(line - 4, line + 3).map((text, i) => `${line - 3 + i}: ${text}`).join('\n'));
  }
};
const scene = new THREE.Scene();
const scenery = await createScenery(renderer, scene, createWorldLayout());
const surroundings = createSurroundings(renderer);
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 250);

const total = names.length * folders.length * (act ? frames : 1);
const [width, height] = [innerWidth, innerHeight - 22];
const columns = folders.length > 1 && names.length > 1 ? folders.length : Math.max(1, Math.round(Math.sqrt((total * width) / height / 1.7)));
const rows = Math.ceil(total / columns);
main.style.gridTemplateColumns = `repeat(${columns}, 1fr)`;
main.style.gridAutoRows = `${Math.floor((height - 2 * (rows - 1)) / rows)}px`;
const tile = [Math.floor(width / columns) - 2, Math.floor((height - 2 * (rows - 1)) / rows)] as const;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(...tile);
camera.aspect = tile[0] / tile[1];
camera.updateProjectionMatrix();

/** 群れの中での位置や個体差に使う、番号ごとに決まった 0〜1 の数 */
const scatter = (n: number, salt: number) => {
  const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function shoot(shoal: Shoal, shot: Shot & { readonly part?: number }): HTMLCanvasElement {
  const { kick, yaw, pitch, roll, bend: lean, ...gape } = shot.pose ?? { ...CALM, ...SHUT };
  const { from, span, at = [0.5, 0], dress = Number(params.get('dress') ?? 0), young, hour = 12, level = 'near', effort = Number(params.get('effort') ?? 0.15), bend = 0, crowd = 1, place, phase = 1 } = shot;
  const grown = Number(params.get('cm') ?? 10);
  const size = young ? Number(params.get('young') ?? grown * 0.35) : grown;
  const scale = size / 10;
  const { waterLevel } = CONFIG.world;
  const heights = { surface: waterLevel, bed: floorHeight(0, 0) + Number(params.get('foot') ?? 0.12) * scale };
  const centre = new THREE.Vector3(0, place ? heights[place] : waterLevel * 0.55, 0);
  const away = new THREE.Vector3(...from).normalize();
  const zoom = Number(params.get('zoom') ?? 1);
  const reach = (zoom * Math.max(span[0] / camera.aspect, span[1])) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const target = centre.clone().add(new THREE.Vector3(0, at[1], crowd > 1 ? 0 : 0.5 - at[0] + Number(params.get('shift') ?? 0)).multiplyScalar(scale));
  camera.position.copy(target).addScaledVector(away, reach * scale);
  // 真上と真下からは、ほかと同じく頭が左に来るように見る
  camera.up.set(Math.abs(away.y) > 0.99 ? -Math.sign(away.y) : 0, Math.abs(away.y) > 0.99 ? 0 : 1, 0);
  camera.lookAt(target);
  const arch = act === '潜る' || act === '曲がる' ? archDuring(act, shot.part ?? 0, params.has('supple') ? [Number(params.get('supple')), Number(params.get('supple'))] : shoal.supple) : undefined;
  shoal.only = crowd > 1 ? null : level;
  shoal.begin(camera.position);
  for (let n = 0; n < crowd; n++) {
    const [a, b, c, d] = [0, 1, 2, 3].map((salt) => scatter(n, salt)) as [number, number, number, number];
    const alone = crowd === 1;
    const its = alone ? size : size * (0.65 + 0.35 * d);
    const position = alone ? centre : centre.clone().add(new THREE.Vector3((a - 0.5) * 4, (b - 0.5) * 2.6, (c - 0.5) * 5).multiplyScalar(scale));
    shoal.add(
      {
        position: position.clone(), yaw: alone ? yaw : (a - 0.5) * 0.8, pitch, roll,
        scale: its / 10, swimPhase: phase + n * 1.7, swimEffort: Math.max(effort, kick),
        ...(act === '歩く' || act === '泳ぐ' ? { swimEffort: Number(params.get('effort') ?? 1), swimDepth: 1, finPhase: shot.part } : {}),
      },
      { ...(alone ? { dress, tone: 1 } : shoal.look(its, scatter(n, 4))), bend: bend + lean, arch }, gape,
    );
  }
  shoal.end();
  scenery.setSky(hour / 24, skyAt(hour / 24));
  scenery.setCamera(camera.position);
  renderer.render(scene, camera);
  const picture = document.createElement('canvas');
  picture.width = renderer.domElement.width;
  picture.height = renderer.domElement.height;
  picture.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  return picture;
}

const facesOf = (plan: Plan, level: Level) => {
  const count = (geometry: THREE.BufferGeometry) => geometry.index!.count / 3;
  if ('shape' in plan) return count(createBody(plan.shape, plan.details[level])) + count(createFins(plan.shape, plan.details[level]));
  const mold = new Mold();
  plan.build(mold, level);
  return count(mold.cast());
};

const shoals: { readonly folder: string; readonly shoal: Shoal }[] = [];
for (const folder of folders) {
  const plan = await planOf(folder);
  planKeys.set(folder, plan.key);
  const start = performance.now();
  const shoal = new Shoal(renderer, plan, surroundings, scenery.light, 16);
  const spent = performance.now() - start;
  scene.add(shoal.group);
  shoals.push({ folder, shoal });
  header.append(`${folder}：近く/中ほど/遠く ${LEVELS.map((level) => facesOf(plan, level)).join('/')}面　準備 ${spent.toFixed(0)}ms　`);
}
for (const name of names) {
  const shot = SHOTS[name];
  if (!shot) throw new Error(`撮り方「${name}」はない。あるのは ${Object.keys(SHOTS).join(' ')}`);
  if (act && !ACTS[act]) throw new Error(`動き「${act}」はない。あるのは ${Object.keys(ACTS).join(' ')}`);
  const [begin, end] = [Number(params.get('from') ?? 0), Number(params.get('to') ?? 1)];
  for (const { folder, shoal } of shoals) {
    for (const other of shoals) other.shoal.group.visible = other.shoal === shoal;
    for (let i = 0; i < (act ? frames : 1); i++) {
      const part = begin + ((end - begin) * i) / Math.max(1, frames - 1);
      const figure = document.createElement('figure');
      const label = [...(folders.length > 1 ? [folder] : []), act ? part.toFixed(2) : name].join(' ');
      figure.append(shoot(shoal, act ? { ...shot, part, pose: ACTS[act]!(part, folder), phase: act === '動き' || act === '泳ぐ' ? part * Math.PI * 2 : 1 + part * 10 } : shot), Object.assign(document.createElement('figcaption'), { textContent: label }));
      main.append(figure);
    }
  }
}
document.title = '撮影済み';
