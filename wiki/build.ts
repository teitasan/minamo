import { readFileSync, writeFileSync } from 'node:fs';
import { CONFIG } from '../src/config';
import { KINDS, SPECIES, type Kind, type Species } from '../src/creatures/species';
import { gainOf } from '../src/family/words';
import { FOODS, type Food, type Menu } from '../src/rules/diet';
import { AREAS, stockOf } from '../src/world/areas';

/**
 * 生き物の図鑑 docs/wiki/index.html を作る。`npm run wiki` で動かす。
 * 数字はゲームのデータから、実物の暮らしと出典は docs の表から写す。図鑑の側には、事実を手で書き足さない。
 * 1つの事実を1行に置き、種ごとの区切りに id を振る。`grep -A 40 'id="sweetfish"' docs/wiki/index.html` で1種ぶんが読める。
 */

const FOOD_WORDS: Readonly<Record<Food, string>> = { algae: '付着藻類', plankton: 'プランクトン', benthos: '底生小動物', detritus: '有機物' };
const HOURS = { day: '昼', twilight: '朝夕の薄暗い時間', night: '夜' } as const;
const SWALLOW = CONFIG.size.swallowRatio;
const START = CONFIG.size.playerStart;

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** 表の中の、太字、改行、リンク、符号だけを移す */
const inline = (text: string) =>
  escape(text)
    .replace(/&lt;br&gt;/g, '、')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, to: string) => {
      const href = /^https?:/.test(to) ? to : to.startsWith('../') ? `../${to}` : `../${to}`;
      return `<a href="${href}">${label}</a>`;
    });

const read = (path: string) => readFileSync(path, 'utf8');
const habitats = read('docs/fish-habitats.md');
const feeding = read('docs/feeding-ecology.md');
const cells = (line: string) => line.replace(/^\| | \|$/g, '').split(' | ');
/** 見出しの下の、本文 */
function under(text: string, heading: string): string {
  const parts = text.split(`\n${heading}\n`);
  if (parts.length !== 2) throw new Error(`見出し「${heading}」が1つに決まらない`);
  return parts[1]!.split(/\n## /)[0]!;
}
/** 「**名前**<br>`id`」で始まる表の行を、id で引けるようにする */
const byId = (text: string) =>
  new Map([...text.matchAll(/^\| \*\*.+?\*\*<br>`(\w+)` \| .+ \|$/gm)].map((m) => [m[1]!, cells(m[0]).slice(1)]));
const sizes = byId(under(habitats, '## 実物の大きさ'));
const spots = byId(under(habitats, '## ゲームで集まる所'));
/** 生息域、よく使う場所、行動・条件、出典 */
const homes = new Map(
  ['## 渓流と上流', '## 瀬と淵、川と湖', '## 岸辺、水路、池や沼', '## 川底と湖底の周辺', '## 大型の捕食魚', '## 河口と汽水'].flatMap((h) => [...byId(under(habitats, h))]),
);
/** 種の名前から引く、食性の根拠。1行に「ヤマメ、アマゴ」と並ぶこともある */
const grounds = new Map(
  ['## 魚', '## 水底の生き物'].flatMap((h) =>
    under(feeding, h).split('\n').filter((l) => /^\| (?!種 |---)/.test(l)).flatMap((l) => {
      const row = cells(l);
      return row[0]!.split('、').map((name) => [name, row.at(-1)!] as const);
    }),
  ),
);

/** 名前の同じ水域をまとめる。川は、いくつもの区間に分かれている */
const WATERS = ['渓流', '上流', '中流', '池', '下流', '河口', '湖', '湖から出る川', '小川', '田んぼ', '沼', '池の入り江'].map((name) => {
  const areas = AREAS.filter((a) => a.name === name);
  if (!areas.length) throw new Error(`水域「${name}」がない`);
  return { name, areas };
});
if (WATERS.flatMap((w) => w.areas).length !== AREAS.length) throw new Error('図鑑に載せていない水域がある');

/** その水域での、1区間あたりの始めの数。いなければ null */
function stockIn({ areas }: (typeof WATERS)[number], species: Species) {
  const lived = areas.map((a) => stockOf(a, species)).filter((s) => s.population > 0);
  if (!lived.length) return null;
  const { population, crowd } = lived[0]!;
  return { population, crowd, part: lived.length < areas.length ? `${areas.length}区間のうち${lived.length}区間` : '' };
}

const cm = (value: number) => String(+value.toFixed(1));
const range = ([a, b]: readonly [number, number]) => `${cm(a)}〜${cm(b)}`;
const link = (s: Species) => `<a href="#${s.id}">${s.name}</a>`;
const biggest = (s: Species) => s.giant ?? s.size[1];
const eatersOf = (s: Species) => SPECIES.filter((p) => p.diet.includes(s.id));
/** プレイヤーを追う種か。オイカワを食べる種の中から選ぶ（ecosystem.ts と同じ条件） */
const chases = (s: Species) => s.damage > 0 && s.diet.includes('minnow') && biggest(s) >= START * SWALLOW;

/** 食べ方の一言 */
function habitOf(s: Species): string {
  const graze = s.life?.graze;
  const hunts = s.diet.length > 0;
  if (!graze) return '何も食べない';
  if (!hunts) return '見えない餌';
  const prey = s.diet.every((id) => SPECIES.find((p) => p.id === id)!.motion === 'surface') ? '水面の虫' : '狩り';
  if (Number.isFinite(graze.until)) return `${cm(graze.until)}cmから狩り`;
  return graze.rate < 0.5 ? prey : `見えない餌と${prey}`;
}

const bar = (menu: Menu) => {
  const parts = FOODS.filter((f) => menu[f]);
  return `<span class="bar" aria-hidden="true">${parts.map((f) => `<i class="${f}" style="flex:${menu[f]}" title="${FOOD_WORDS[f]} ${Math.round(menu[f]! * 100)}%"></i>`).join('')}</span>
<span class="shares">${parts.map((f) => `<span class="key ${f}">${FOOD_WORDS[f]} ${Math.round(menu[f]! * 100)}%</span>`).join(' ')}</span>`;
};

/** ふだんいる高さ。水底が 2、水面が 30 */
function layerOf({ height: [low, high], motion }: Species): string {
  if (motion === 'surface') return '水面に浮く';
  if (motion === 'sink') return '水面から水底へ沈む';
  if (motion === 'bottom') return '水底を歩く';
  const names = [['水底の近く', 2, 11], ['中ほど', 11, 21], ['水面の近く', 21, 30]] as const;
  const met = names.filter(([, from, to]) => Math.min(high, to) - Math.max(low, from) > 2).map(([name]) => name);
  return met.length === 3 ? '水底の近くから水面の近くまで' : met.join('と');
}

const row = (name: string, value: string) => (value ? `<div><dt>${name}</dt><dd>${value}</dd></div>\n` : '');

function article(s: Species): string {
  const { life } = s;
  const [size, home, ground] = [sizes.get(s.id), homes.get(s.id), grounds.get(s.name)];
  const spot = spots.get(s.id)?.[0];
  if (s.kind === 'fish' && !(size && home && ground && spot)) throw new Error(`${s.name}の行が、docs の表に足りない`);
  const eaters = eatersOf(s);
  const waters = WATERS.map((w) => ({ name: w.name, stock: stockIn(w, s) })).filter((w) => w.stock);
  const adult = s.size.map((v) => v * SWALLOW) as [number, number];
  const fear = chases(s)
    ? `襲ってくる。自分の${SWALLOW}倍以上ある個体だけ。ふつうの大人（${range(s.size)}cm）は、自分が${cm(s.size[1] / SWALLOW)}cmを超えると襲わなくなる${s.giant ? `。最大の大物は、${s.giant / SWALLOW > CONFIG.growth.playerLimit ? '自分が育ちきっても襲う' : `${cm(s.giant / SWALLOW)}cmになるまで襲う`}` : ''}`
    : s.damage > 0 ? '襲ってこない。噛みつくと、噛み返される' : '襲ってこない';
  return `<article id="${s.id}" data-kind="${s.kind}">
<header>
<img src="photos/${s.id}.webp" alt="${s.name}の姿" width="640" height="320" loading="lazy">
<div>
<h3>${s.name} <code>${s.id}</code></h3>
<p>${escape(s.note)}</p>
</div>
</header>
<section>
<h4>大きさ</h4>
<dl>
${row('ゲームでの大人', `${range(s.size)}cm${s.giant ? `。まれに${s.giant}cmまで育つ` : ''}`)}${size ? row('実物', `${inline(size[0]!)}<span class="source">出典：${inline(size[1]!)}</span>`) : ''}${life ? row('生まれたとき', `${cm(life.birth)}cm`) + row('子を残せる大きさ', life.larva ? '' : life.brood ? `${cm(life.mature)}cmから` : `${cm(life.mature)}cmでカエルになる`) : ''}</dl>
</section>
<section>
<h4>暮らす場所</h4>
<dl>
${home ? row('実物の生息域', inline(home[0]!)) + row('実物がよく使う場所', inline(home[1]!)) + row('実物の行動', `${inline(home[2]!)}<span class="source">出典：${inline(home[3]!)}</span>`) : ''}${row('ゲームで集まる所', spot ? inline(spot) : '')}${row('ゲームでの高さ', layerOf(s))}${row('ゲームの水域', waters.map(({ name, stock }) => `<span class="water">${name} ${stock!.population}匹${stock!.part ? `<small>（${stock!.part}）</small>` : ''}</span>`).join(' '))}${row('落ちてくる時間', s.hours ? HOURS[s.hours] : '')}${row('水面で息をする', s.breath ? `約${s.breath}秒ごと` : '')}</dl>
</section>
<section>
<h4>食べるもの</h4>
<dl>
${row('食べ方', habitOf(s))}${life ? row(`見えない餌${Number.isFinite(life.graze.until) ? `<small>（${cm(life.graze.until)}cmまで。${life.graze.later ? '後は少しだけ' : '後は食べない'}）</small>` : ''}`, bar(life.graze.eats)) + row(`稚魚のとき<small>（${cm(life.mature * CONFIG.life.forage.fry)}cmまで）</small>`, life.graze.fry ? bar(life.graze.fry) : '') : ''}${row('獲物', s.diet.map((id) => link(SPECIES.find((p) => p.id === id)!)).join('、'))}${row('実物の食性', ground ? inline(ground) : '')}</dl>
</section>
<section>
<h4>食べられる相手と、プレイヤーとの関係</h4>
<dl>
${row('天敵', eaters.length ? eaters.map(link).join('、') : 'いない')}${row('プレイヤーを', fear)}${row('一口で食べられる', adult[0] > CONFIG.growth.playerLimit ? `ふつうの大人は、自分が育ちきっても（${CONFIG.growth.playerLimit}cm）一口では食べられない` : `自分が${range(adult)}cm以上のとき（相手がふつうの大人の場合）`)}${row('食べたとき', escape(gainOf(s)))}</dl>
</section>
</article>`;
}

const kinds = Object.keys(KINDS) as Kind[];
const members = (kind: Kind) => SPECIES.filter((s) => s.kind === kind);
const listing = SPECIES.toSorted((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));

const overview = listing.map((s) => {
  const main = WATERS.filter((w) => stockIn(w, s)).map((w) => w.name);
  return `<tr data-kind="${s.kind}" data-waters="${main.join(' ')}"><th scope="row"><a href="#${s.id}"><img src="photos/${s.id}.webp" alt="" width="96" height="48" loading="lazy">${s.name}</a></th><td class="number" data-value="${s.size[1]}">${range(s.size)}</td><td class="number" data-value="${s.giant ?? 0}">${s.giant ?? ''}</td><td>${sizes.get(s.id) ? inline(sizes.get(s.id)![0]!) : ''}</td><td>${habitOf(s)}</td><td>${spots.get(s.id)?.[0] ?? layerOf(s)}</td><td>${chases(s) ? '襲う' : ''}</td></tr>`;
}).join('\n');

const matrix = listing.map((s) => `<tr data-kind="${s.kind}"><th scope="row"><a href="#${s.id}">${s.name}</a></th>${WATERS.map((w) => {
  const stock = stockIn(w, s);
  if (!stock) return '<td></td>';
  const { population, part } = stock;
  const step = population >= 40 ? 4 : population >= 15 ? 3 : population >= 6 ? 2 : 1;
  return `<td class="s${step}" title="${s.name}・${w.name}：${population}匹${part ? `（${part}）` : ''}">${population}${part ? '<sup>*</sup>' : ''}</td>`;
}).join('')}</tr>`).join('\n');

const LONGEST = Math.max(...SPECIES.map(biggest));
const at = (value: number) => ((value / LONGEST) * 100).toFixed(2);
const scale = listing.toSorted((a, b) => biggest(b) - biggest(a)).map((s) => {
  const [low, high] = s.size;
  const label = `${s.name}：ふつうの大人 ${range(s.size)}cm${s.giant ? `、大物 ${s.giant}cm` : ''}`;
  return `<li data-kind="${s.kind}" title="${label}"><a href="#${s.id}">${s.name}</a><span class="track"><i class="grown" style="left:${at(low)}%;width:${at(high - low)}%"></i>${s.giant ? `<i class="giant" style="left:${at(high)}%;width:${at(s.giant - high)}%"></i>` : ''}</span><span class="value">${s.giant ?? cm(high)}cm</span></li>`;
}).join('\n');

const foods = under(feeding, '## 4つの餌').split('\n').filter((l) => /^\| [^餌-]/.test(l)).map((l) => {
  const [name, what, rich, poor] = cells(l);
  const id = /`(\w+)`/.exec(name!)![1] as Food;
  const lovers = SPECIES.filter((s) => (s.life?.graze.eats[id] ?? 0) >= 0.5 && s.life!.graze.rate >= 0.5 && s.life!.graze.until === Infinity);
  return `<tr><th scope="row"><span class="key ${id}">${FOOD_WORDS[id]}</span></th><td>${inline(what!)}</td><td>${inline(rich!)}</td><td>${inline(poor!)}</td><td>${lovers.map(link).join('、')}</td></tr>`;
}).join('\n');
const doubts = under(feeding, '## わからなかったこと').trim().split('\n').map((l) => `<li>${inline(l.replace(/^- /, ''))}</li>`).join('\n');

const filter = `<p class="filter" hidden>${[['fish', '魚'], ...kinds.filter((k) => k !== 'fish').map((k) => [k, KINDS[k]]), ['all', 'すべて']].map(([k, name]) => `<button type="button" data-show="${k}">${name}</button>`).join('')}</p>`;

const page = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>minamo 生き物図鑑</title>
<!-- 自動で作ったページ。直接は書き換えず、元のデータを直して npm run wiki を動かす。作り方は wiki/build.ts -->
<style>
${read('wiki/style.css')}</style>
</head>
<body>
<nav aria-label="目次">
<a class="title" href="#top">minamo 生き物図鑑</a>
<input type="search" placeholder="名前で探す" aria-label="生き物を名前で探す" hidden>
<details open>
<summary>目次</summary>
<ul>
<li><a href="#list">一覧</a></li>
<li><a href="#waters">水域ごとの数</a></li>
<li><a href="#sizes">大きさくらべ</a></li>
<li><a href="#foods">見えない餌</a></li>
<li><a href="#doubts">わからなかったこと</a></li>
</ul>
${kinds.map((k) => `<h2>${KINDS[k]}</h2>\n<ul class="names">\n${members(k).map((s) => `<li><a href="#${s.id}">${s.name}</a></li>`).join('\n')}\n</ul>`).join('\n')}
</details>
</nav>
<main id="top">
<h1>minamo 生き物図鑑</h1>
<p class="lead">ゲームに出てくる${SPECIES.length}種の、暮らす場所、食べるもの、大きさ。魚${members('fish').length}種には、実物の生態と出典も載せた。</p>
<p>「実物」と書いた行は資料の要約、それ以外はゲームの設定。餌の割合は、資料の「主に」「よく」をゲーム用に置き換えた目安で、測った値ではない。魚以外の実物の生息域と大きさは、出典付きで調べていない。</p>
<div class="tables">
${filter}
<section id="list">
<h2>一覧</h2>
<p>見出しを押すと並べ替わる。体長の単位は cm。</p>
<div class="scroll"><table class="overview">
<thead><tr><th scope="col">名前</th><th scope="col" data-sort>ふつうの大人</th><th scope="col" data-sort>大物</th><th scope="col">実物の大きさ</th><th scope="col">食べ方</th><th scope="col">ゲームで集まる所</th><th scope="col">襲うか</th></tr></thead>
<tbody>
${overview}
</tbody>
</table></div>
</section>
<section id="waters">
<h2>水域ごとの数</h2>
<p>始めの数。川の水域はいくつかの区間に分かれ、数は1区間あたり。* は、一部の区間だけにいる種。左から、川の上流から河口への順で、その右は本流の外。</p>
<div class="scroll"><table class="matrix">
<thead><tr><th scope="col">名前</th>${WATERS.map((w) => `<th scope="col">${w.name}</th>`).join('')}</tr></thead>
<tbody>
${matrix}
</tbody>
</table></div>
</section>
<section id="sizes">
<h2>大きさくらべ</h2>
<p>ゲームでの体長を、同じ物差しに並べた。<span class="key grown">ふつうの大人</span> <span class="key giant">まれに育つ大物</span></p>
<ol class="scale">
${scale}
</ol>
</section>
</div>
<section id="foods">
<h2>見えない餌</h2>
<p>画面には出ない4つの餌。場所ごとに量が違い、魚はこれを追って集まる。プレイヤーは食べられない。</p>
<div class="scroll"><table>
<thead><tr><th scope="col">餌</th><th scope="col">中身</th><th scope="col">多い所</th><th scope="col">少ない所</th><th scope="col">大人になっても、半分以上をこれに頼る種</th></tr></thead>
<tbody>
${foods}
</tbody>
</table></div>
</section>
${kinds.map((k) => `<section class="kind" id="kind-${k}">\n<h2>${KINDS[k]}</h2>\n${members(k).map(article).join('\n')}\n</section>`).join('\n')}
<section id="doubts">
<h2>わからなかったこと</h2>
<ul>
${doubts}
</ul>
<p>元の資料：<a href="../fish-habitats.md">魚の生息域と大きさ</a>、<a href="../feeding-ecology.md">餌と食べ分け</a>、<a href="../../src/creatures/species.ts">種のデータ</a></p>
</section>
</main>
<script>
${read('wiki/page.js')}</script>
</body>
</html>
`;
writeFileSync('docs/wiki/index.html', page);
console.log(`docs/wiki/index.html に${SPECIES.length}種を書いた（${Math.round(page.length / 1000)}千字）`);
