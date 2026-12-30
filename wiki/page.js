// なくても全部読める。絞り込み、並べ替え、名前での検索だけを足す
const $$ = (selector) => [...document.querySelectorAll(selector)];

const filter = document.querySelector('.filter');
filter.hidden = false;
function show(kind) {
  for (const button of filter.children) button.setAttribute('aria-pressed', button.dataset.show === kind);
  for (const item of $$('[data-kind]:not(article)')) item.toggleAttribute('data-off', kind !== 'all' && item.dataset.kind !== kind);
}
filter.addEventListener('click', ({ target }) => target.dataset.show && show(target.dataset.show));
show('fish');

for (const head of $$('th[data-sort]')) {
  head.tabIndex = 0;
  const sort = () => {
    const down = head.getAttribute('aria-sort') !== 'descending';
    for (const other of head.parentElement.children) other.removeAttribute('aria-sort');
    head.setAttribute('aria-sort', down ? 'descending' : 'ascending');
    const body = head.closest('table').tBodies[0];
    const value = (row) => Number(row.cells[head.cellIndex].dataset.value);
    body.append(...[...body.rows].sort((a, b) => (down ? value(b) - value(a) : value(a) - value(b))));
  };
  head.addEventListener('click', sort);
  head.addEventListener('keydown', ({ key }) => key === 'Enter' && sort());
}

const search = document.querySelector('nav input');
search.hidden = false;
// ひらがなで打っても、カタカナの名前に当たるようにする
const katakana = (text) => text.trim().replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96));
search.addEventListener('input', () => {
  const word = katakana(search.value);
  for (const list of $$('nav .names')) {
    for (const item of list.children) item.toggleAttribute('data-off', !item.textContent.includes(word));
    const none = [...list.children].every((item) => item.hasAttribute('data-off'));
    list.previousElementSibling.toggleAttribute('data-off', none);
  }
});
search.addEventListener('keydown', ({ key }) => {
  if (key === 'Enter') document.querySelector('nav .names li:not([data-off]) a')?.click();
});
if (matchMedia('(max-width: 820px)').matches) document.querySelector('nav details').open = false;
