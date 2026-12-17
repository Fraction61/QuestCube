'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
const paths = {
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  sheet: 'M4 3h16v18H4zM4 9h16M4 15h16M10 9v12',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  library: 'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.25Q12 12.5 12 14m0 3v.1',
  gear: 'M9 3l.8-1h4.4l.8 2.6 2.3 1.3 2.6-.6L22 9l-1.8 2v2l1.8 2-2.1 3.7-2.6-.6-2.3 1.3-.8 2.6H9.8L9 19.4l-2.3-1.3-2.6.6L2 15l1.8-2v-2L2 9l2.1-3.7 2.6.6L9 4.6Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  undo: 'M9 5 3 11l6 6M4 11h10q7 0 7 8',
  redo: 'M15 5l6 6-6 6m5-6H10q-7 0-7 8',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  drag: 'M9 5v7-8a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v5-3a1.5 1.5 0 0 1 3 0v6q0 6-6 6h-3q-3 0-5-3l-4-6q0-3 3-2l3 3',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4',
  pointer: 'M5 3l15 9-7 1 4 7-3 1.5-4-7L5 20Z',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M6 18 18 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  back: 'M10 5l-7 7 7 7M4 12h17',
  check: 'm4 12 5 5L20 6',
  pen: 'm4 16 12-12q2-2 4 0t0 4L8 20l-6 2Z M14 6l4 4',
  flip: 'M3 10V5l6-2v18l-6-2v-4M15 3l6 2v5m0 5v4l-6 2M5 13h14m-3-3 3 3-3 3',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  external: 'M9 5H4v15h15v-5M12 12l9-9m-7 0h7v7',
  copy: 'M8 8h13v13H8zm8-4V3H3v13h1',
  cut: 'M10 7a4 4 0 1 0-8 0 4 4 0 1 0 8 0m0 10a4 4 0 1 0-8 0 4 4 0 1 0 8 0M9 9l12 12M9 15 21 3',
  paste: 'M8 5H4v16h16V5h-4M8 3h8v5H8z',
  delete: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  cube: 'M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5M12 12v10',
  refresh: 'M21 4v6h-6M3 20v-6h6M21 10A9 9 0 0 0 4 7m-1 7a9 9 0 0 0 17 3',
};
function icon(k, w = 19) {
  return `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
}
const button = (action, label, ico, cls = '', more = '') =>
  `<button class="${cls}" data-act="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${more}>${ico ? icon(ico) : ''}${cls.includes('text') ? esc(label) : ''}</button>`;
const palette = [
  ['雾蓝', 220, 49, 66],
  ['青瓷', 168, 33, 58],
  ['杏橙', 27, 70, 72],
  ['藤紫', 258, 38, 69],
  ['玫瑰', 348, 44, 70],
  ['麦黄', 44, 61, 64],
  ['湖蓝', 193, 43, 57],
  ['橄榄', 91, 24, 55],
  ['石墨', 214, 14, 52],
];
const cats = Engine.categories,
  dataKey = 'interncube-store-v1',
  demo = samples(),
  now = Engine.month();
let guestReadFailed = false;
function readGuest(suffix = '') {
  try {
    const value = JSON.parse(localStorage.getItem(dataKey + suffix) || 'null');
    if (suffix) return Array.isArray(value) ? value : [];
    if (value !== null && (!Array.isArray(value.cubes) || !Array.isArray(value.jobs) || !value.cfg))
      throw Error('invalid');
    return value;
  } catch {
    if (!suffix) guestReadFailed = true;
    return suffix ? [] : null;
  }
}
let db = readGuest() || {
  cubes: [],
  jobs: [],
  cfg: { categories: [], cities: '', companies: '' },
  active: 'demo',
};
function cleanConfig(cfg) {
  return { categories: Engine.filters(cfg), cities: cfg.cities || '', companies: cfg.companies || '' };
}
db.cfg = cleanConfig(db.cfg);
// Opening a library or switching browsers must not rewrite fields confirmed by the user.
if (Engine.sanitize && !db.recordsVersion) db.jobs = db.jobs.map(job => {
  const cleaned = Engine.sanitize(job);
  if (job.exam != null) cleaned.exam = job.exam;
  return cleaned;
});
db.recordsVersion = 1;
const mkCube = (id, name) => ({ id, name, faces: cats.map(() => []), colors: [0, 1, 2, 3, 4, 5] });
const namesFor = (c) => c.layout || cats;
const faceName = (i) => namesFor(current())[i] || '空白面';
const jobNames = (j) => j.labels || Engine.cleanNames(j.types);
const pages = (c) => Math.ceil((c.faces.length - 1) / 5);
function visibleFaces(c) {
  const start = c.page ? c.page * 5 + 1 : 0;
  return [...Array.from({ length: 5 }, (_, k) => start + k).map((i) => (i < c.faces.length ? i : -1)), 5];
}
function monthLayout(month, cfg, incoming = []) {
  if (Engine.filters(cfg).length) return Engine.layout(cfg);
  const saved = db.jobs.filter(j => j.month === month);
  const labels = [...saved, ...incoming].flatMap(jobNames);
  return Engine.layout({ categories: [...cats, ...labels] });
}
function addTo(c, j) {
  const dest = Engine.destinations(j, namesFor(c));
  for (const f of dest) if (!c.faces[f].includes(j.id)) c.faces[f].push(j.id);
  return dest;
}
// Keep manual moves and removals with the category, even when its position changes.
function arrange(c, names) {
  if (c.custom || c.id === 'demo' || !names || JSON.stringify(namesFor(c)) === JSON.stringify(names))
    return false;
  const old = namesFor(c),
    stash = new Map(c.stash || []);
  const key = (arr, i) => (i === 5 ? JSON.stringify(arr.filter(Boolean).sort()) : arr[i] || '空白面' + i);
  const existing = db.jobs.filter((j) => j.month === c.id);
  const placements = existing.map((j) => ({
    id: j.id,
    old: Engine.destinations(j, old),
    next: Engine.destinations(j, names),
  }));
  old.forEach((name, i) =>
    stash.set(key(old, i), {
      ids: c.faces[i],
      color: c.colors[i],
      removed: placements.filter((p) => p.old.includes(i) && !c.faces[i].includes(p.id)).map((p) => p.id),
    }),
  );
  const stored = names.map((_, i) => stash.get(key(names, i)));
  const byFace = names.map(() => []);
  for (const p of placements) for (const i of p.next) byFace[i].push(p.id);
  c.faces = names.map((_, i) => [
    ...new Set([...(stored[i]?.ids || []), ...byFace[i].filter((id) => !stored[i]?.removed?.includes(id))]),
  ]);
  c.colors = names.map((_, i) => stored[i]?.color ?? i % palette.length);
  c.layout = names.slice();
  c.page = 0;
  names.forEach((_, i) => stash.delete(key(names, i)));
  c.stash = [...stash];
  return true;
}
function changePage(delta) {
  const c = current();
  c.page = ((c.page || 0) + delta + pages(c)) % pages(c);
  save(false);
  basis = new DOMMatrix();
  home();
}

const monthLabel = (m) => m.replace(/(\d+)-(\d+)/, (_, y, mo) => `${y} 年 ${Number(mo)} 月`);
function monthly(m) {
  let c = db.cubes.find((x) => x.id === m);
  if (!c) {
    const trashed = db.trash?.some((x) => x.id === m);
    c = mkCube(trashed ? crypto.randomUUID() : m, monthLabel(m));
    if (trashed) c.custom = true;
    db.cubes.push(c);
  }
  return c;
}
if (!Array.isArray(db.trash)) db.trash = [];
if (!db.cubes.length && !db.initialized) {
  const c = mkCube('demo', monthLabel(now));
  demo.forEach((j) => addTo(c, j));
  db.cubes.push(c);
}
db.initialized = true;
if (db.cubes.length && !db.cubes.some((c) => c.id === now) && !db.trash.some((c) => c.id === now)) monthly(now);
if (!db.cubes.some((c) => c.id === db.active)) db.active = db.cubes[0]?.id || '';
const current = () => db.cubes.find((c) => c.id === db.active) || db.cubes[0];
const jobs = () => [...db.jobs, ...demo],
  job = (id) => db.jobs.find((j) => j.id === id) || demo.find((j) => j.id === id);
let layer = 0,
  face = 0,
  selected = '',
  detail = '',
  query = '',
  offset = 0,
  clip = null,
  undo = readGuest('-undo'),
  redo = readGuest('-redo'),
  online = false,
  excelReady = false,
  hoverFace = -1,
  libraryView = 'cubes';
const stage = $('#stage'),
  dialog = $('#dialog'),
  menu = $('#menu');
function save(content = true) {
  if (window.account?.active) {
    if (content) window.account.save();
    return;
  }
  if (guestReadFailed) return notify('无法读取游客库，未覆盖原数据。当前修改仅在本页有效，请导出备份。');
  try {
    localStorage.removeItem(dataKey + '-undo');
    localStorage.removeItem(dataKey + '-redo');
    localStorage.setItem(dataKey, JSON.stringify(db));
    if (JSON.stringify([undo, redo]).length < 1200000) {
      localStorage.setItem(dataKey + '-undo', JSON.stringify(undo));
      localStorage.setItem(dataKey + '-redo', JSON.stringify(redo));
    }
  } catch {
    notify('浏览器空间不足，请导出备份');
  }
}
function checkpoint() {
  undo.push(JSON.stringify(db));
  if (undo.length > 30) undo.shift();
  redo = [];
}
function change(fn) {
  checkpoint();
  fn();
  save();
  render();
}
function travel(from, to) {
  if (!from.length) return;
  const last = db.active;
  to.push(JSON.stringify(db));
  db = JSON.parse(from.pop());
  db.cfg = cleanConfig(db.cfg);
  clip = null;
  save();
  pushConfig();
  if (last === db.active && layer === 1 && current()?.faces[face]) render();
  else home();
  if (dialog.open && dialog.classList.contains('libraryDialog')) library();
  notify(from === undo ? '已撤销' : '已重做');
}
let timer;
function notify(s) {
  clearTimeout(timer);
  $('#toast').textContent = s;
  $('#toast').classList.add('show');
  timer = setTimeout(() => $('#toast').classList.remove('show'), 3000);
}
function color(f, mode = 'base', j, c = current()) {
  const [, h, s, l] = palette[c.colors[f]],
    v = j ? [...String(j.field)].reduce((n, k) => (n * 37 + k.charCodeAt(0)) % 6, 0) : 0;
  if (mode === 'main')
    return `hsl(${h} ${Math.min(40, s)}% ${[42, 37, 43, 39, 42, 40, 37, 36, 37][c.colors[f]] + v * 1.4}%)`;
  if (mode === 'light') return `hsl(${h} ${Math.min(55, s + 6)}% 86%)`;
  if (mode === 'ink') return `hsl(${h} ${Math.min(45, s)}% 23%)`;
  return `hsl(${h} ${s}% ${l + (mode === 'tile' ? v * 1.45 - 2 : 0)}%)`;
}
function home() {
  layer = 0;
  query = '';
  offset = 0;
  render();
}
function openFace(f) {
  face = f;
  layer = 1;
  query = '';
  offset = 0;
  render();
}
function goBack() {
  if (netMotion) return netMotion.back();
  if (layer === 2) return transitionJob();
  if (layer === 3 && detail === 'apply') return flipApplication(true);
  if (layer > 0) {
    layer--;
    render();
  }
}
function frame() {
  const c = current();
  $('#top').innerHTML =
    `<div class="line brandline"><button class="brand" data-act="home"><img src="mark.svg" alt="">QuestCube</button><i></i><button class="date" data-act="library">${icon(c ? (c.custom ? 'cube' : 'calendar') : 'library', 17)}${esc(c?.name || '魔方库为空')}${c ? icon('down', 15) : ''}</button></div><div class="line topactions">${c?.id === 'demo' ? '<button data-act="settings" class="demo"><b></b>示例数据</button>' : ''}${button('excel', '导入 Excel', 'sheet', 'primary text importExcel')}${button('library', '魔方库', 'library', 'surface text')}${button('help', '使用帮助', 'help', 'plain')}${window.account?.header() || ''}</div>`;
  const hints =
    !c
      ? [['library', '魔方库为空，可创建或恢复魔方']]
      : layer === 0
      ? [
          ['drag', '拖动左右翻面'],
          ['mouse', '滚轮上下翻面'],
          ['pointer', '单击查看岗位'],
        ]
      : layer === 1
        ? [
            ['pointer', '单击查看详情'],
            ['mouse', '右键管理格子'],
          ]
        : [
            ['pointer', layer === 2 ? '单击格子放大' : detail === 'apply' ? '长按地址复制' : '滚动阅读详情'],
            ['back', '单击空白处返回'],
          ];
  $('#bottom').innerHTML =
    `<div class="line tools">${button('settings', '导入与筛选设置', 'gear', 'round')}${button('undo', '撤销', 'undo', 'plain', undo.length ? '' : 'disabled')}${button('redo', '重做', 'redo', 'plain', redo.length ? '' : 'disabled')}</div><div class="hints">${hints.map(([k, s]) => `<span>${icon(k, 16)}${s}</span>`).join('<i></i>')}</div><div class="line followTools">${Tracker.footer(db.jobs, layer >= 2 ? job(selected) : null)}${button('expand', '切换全屏', 'expand', 'round')}</div>`;
}
function legend() {
  const c = current();
  const controls =
    pages(c) > 1
      ? `<div class="groups">${button('prevGroup', '上一组', 'left')}<span>${(c.page || 0) + 1} / ${pages(c)}</span>${button('nextGroup', '下一组', 'right')}</div>`
      : '';
  return `<aside><div class="legendTitle">岗位分类</div>${visibleFaces(c)
    .filter((i) => i !== -1 && (namesFor(c)[i] || c.faces[i].length))
    .map(
      (i) =>
        `<button title="${esc(faceName(i))}" data-face="${i}" class="leg ${layer && face === i ? 'active' : ''}"><b style="--sw:${color(i)}"></b><span>${esc(faceName(i))}</span><small>${c.faces[i].length}</small></button>`,
    )
    .join('')}${controls}</aside>`;
}
function render() {
  netMotion?.cancel();
  menu.hidden = true;
  frame();
  stage.className = 'level' + layer;
  stage.innerHTML =
    (current() && layer < 2 ? legend() : '') + (layer ? button('back', '返回上一级', 'back', 'round goBack') : '');
  if (!current()) {
    stage.insertAdjacentHTML('beforeend', `<section class="emptyLibrary"><div class="emptyCube">${icon('cube', 32)}</div><h2>魔方库为空</h2><p>创建一个魔方，或从回收站恢复已有魔方。</p><div>${button('library', '打开魔方库', 'library', 'surface text')}${button('create', '新建魔方', 'plus', 'primary text')}</div></section>`);
  } else if (!layer) overview();
  else if (layer === 1) board();
  else if (layer === 2 || detail === 'apply') {
    net();
    if (layer === 3) showApplication();
  } else expanded();
}
const rotations = [
  'rotateY(0deg)',
  'rotateY(90deg)',
  'rotateX(90deg)',
  'rotateY(180deg)',
  'rotateY(-90deg)',
  'rotateX(-90deg)',
];
let basis = new DOMMatrix(),
  drag = null,
  busy = false;
const turnMatrix = (x, y) => new DOMMatrix().rotateSelf(x, y, 0).multiply(basis);
function overview() {
  const c = current(),
    nMax = Math.max(...visibleFaces(c).map((i) => Engine.size(c.faces[i]?.length || 0)));
  stage.insertAdjacentHTML(
    'beforeend',
    `<div class="orbit" style="--factor:${nMax < 4 ? 0.46 : nMax === 4 ? 0.49 : 0.51}"><div class="shadow"></div><div class="view"><div class="solid" style="transform:${basis}">${visibleFaces(
      c,
    )
      .map((f, slot) => {
        const a = c.faces[f] || [],
          n = Engine.size(a.length);
        return `<button class="side side${f}" ${f === -1 ? 'data-act="nextGroup"' : `data-face="${f}"`} aria-label="${esc(faceName(f))}，${a.length} 个岗位" style="transform:${rotations[slot]} translateZ(calc(var(--side) / 2));--n:${n}">${Array.from({ length: n * n }, (_, i) => `<span style="--tile:${a[i] ? color(f, 'tile', job(a[i])) : '#ced4df'}"></span>`).join('')}</button>`;
      })
      .join(
        '',
      )}</div></div>${['up', 'left', 'right', 'down'].map((d, i) => button(d, ['向上翻面', '向左翻面', '向右翻面', '向下翻面'][i], d, 'arrow round ' + d)).join('')}</div>`,
  );
  $('.solid').onpointerdown = (e) => {
    if (e.button || busy) return;
    drag = { x: e.clientX, y: e.clientY, target: e.target.closest('.side'), id: e.pointerId };
    drag.target.setPointerCapture(e.pointerId);
  };
}
function turn(x, y) {
  if (layer || busy) return;
  const solid = $('.solid');
  if (!solid) return;
  busy = true;
  basis = turnMatrix(x, y);
  solid.style.transition = 'transform .52s cubic-bezier(.22,.74,.19,1)';
  solid.style.transform = String(basis);
  setTimeout(() => {
    busy = false;
  }, 530);
}
const directions = { left: [0, -90], right: [0, 90], up: [90, 0], down: [-90, 0] };
let blockClick = 0;
window.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId || layer) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) < 5 && !drag.axis) return;
  drag.axis ??= Math.abs(dx) > Math.abs(dy) ? 'y' : 'x';
  drag.val = Math.max(-100, Math.min(100, (drag.axis === 'y' ? dx : -dy) * 0.55));
  const solid = $('.solid');
  solid.style.transition = 'none';
  solid.style.transform = String(
    turnMatrix(drag.axis === 'x' ? drag.val : 0, drag.axis === 'y' ? drag.val : 0),
  );
});
function release(e) {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.axis) {
    blockClick = Date.now() + 180;
    const v = Math.abs(d.val) > 16 ? Math.sign(d.val) * 90 : 0;
    turn(d.axis === 'x' ? v : 0, d.axis === 'y' ? v : 0);
  }
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
let wheelTime = 0;
window.addEventListener(
  'wheel',
  (e) => {
    if (dialog.open || layer || Math.abs(e.deltaY) < 3 || e.ctrlKey) return;
    e.preventDefault();
    if (!busy && Date.now() - wheelTime > 130) turn(e.deltaY > 0 ? -90 : 90, 0);
    wheelTime = Date.now();
  },
  { passive: false },
);
function matches(j, q) {
  const progress = Tracker.read(j);
  const str = [...Object.values(j), Tracker.stages[progress.stage], progress.note].join(' ').toLowerCase();
  return q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((s) => str.includes(s));
}
function label(j) {
  return `<strong>${esc(j.company)}</strong><span>${esc(j.field)}</span><em>${esc(j.pay)}</em>`;
}
function board() {
  stage.insertAdjacentHTML(
    'beforeend',
    `<div class="board"><div class="find">${icon('search')}<input id="search" placeholder="搜索${esc(faceName(face))}的公司、技能、到岗要求…" value="${esc(query)}" autocomplete="off"><button data-act="clear" title="清空搜索">${icon('close', 16)}</button><span id="amount"></span></div><div class="window"><div class="strip"></div></div><div id="slider"></div></div>`,
  );
  $('#search').oninput = (e) => {
    query = e.target.value;
    offset = 0;
    grid();
  };
  grid();
}
function grid() {
  const ids = current().faces[face].filter((id) => job(id) && matches(job(id), query));
  const n = Engine.size(ids.length),
    cols = Math.max(n, Math.ceil(ids.length / n)),
    max = cols - n;
  offset = Math.min(offset, max);
  $('#amount').textContent = `${ids.length} 个岗位`;
  $('.find button').hidden = !query;
  const side = Math.max(
    ...ids.map((id) =>
      Math.min(
        168,
        42 +
          Math.max(
            ...[job(id).company, job(id).field, job(id).pay].map((s) =>
              [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 15 : 8), 0),
            ),
          ),
      ),
    ),
    109,
  );
  $('.board').style.cssText =
    `--n:${n};--ideal:${n < 4 ? Math.max(310, 151 * n) : side * n}px;--cols:${cols}`;
  $('.strip').innerHTML = Array.from({ length: cols * n }, (_, i) => {
    const id = ids[i],
      j = job(id);
    return j
      ? `<button class="cell" data-id="${esc(id)}" ${j.demo && current().id !== 'demo' ? 'data-demo="true"' : ''} style="--bg:${color(face, 'main', j)}" title="${esc(j.company + ' · ' + j.city + ' · ' + j.field + (j.progress ? ' · ' + Tracker.stages[Tracker.read(j).stage] : ''))}">${j.progress ? `<b class="cellStatus" aria-label="${Tracker.stages[Tracker.read(j).stage]}"></b>` : ''}${label(j)}</button>`
      : `<button class="cell empty" aria-label="空格，右键导入" data-empty="${i}"></button>`;
  }).join('');
  const s = $('#slider');
  s.innerHTML = max
    ? `<div class="rail" role="slider" tabindex="0" aria-label="浏览更多列" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${offset}"><div class="thumb" style="width:${(100 * n) / cols}%;--sw:${color(face)}"><b></b></div></div><small></small>`
    : !ids.length
      ? `<span>${query ? '未找到匹配岗位' : '右键空格导入岗位，或点击此处添加'}</span>`
      : '';
  if (!ids.length && !query) s.onclick = () => importer();
  else s.onclick = null;
  const rail = $('.rail');
  let sliding;
  function place(x, animate = true) {
    const strip = $('.strip');
    strip.style.transition = animate ? 'transform .33s cubic-bezier(.22,.75,.28,1)' : 'none';
    strip.style.transform = `translate3d(${(-100 * x) / cols}%,0,0)`;
    if (rail) {
      $('.thumb').style.transition = strip.style.transition;
      $('.thumb').style.transform = `translateX(${(100 * x) / n}%)`;
      rail.setAttribute('aria-valuenow', Math.round(x));
      $('#slider small').textContent = `${Math.round(x) + 1}–${Math.round(x) + n} / ${cols} 列`;
    }
  }
  place(offset, false);
  if (!rail) return;
  rail.onpointerdown = (e) => {
    if (e.button) return;
    rail.setPointerCapture(e.pointerId);
    const r = rail.getBoundingClientRect();
    sliding = { x: e.clientX, scale: cols / r.width, v: 0 };
    if (!e.target.closest('.thumb')) {
      sliding.v = (e.clientX - r.left) * sliding.scale - n / 2 - offset;
      place(Math.min(max, Math.max(0, offset + sliding.v)), false);
    }
    sliding.initial = sliding.v;
  };
  rail.onpointermove = (e) => {
    if (!sliding) return;
    sliding.v = sliding.initial + (e.clientX - sliding.x) * sliding.scale;
    place(Math.min(max, Math.max(0, offset + sliding.v)), false);
  };
  rail.onpointerup = rail.onpointercancel = () => {
    if (!sliding) return;
    offset = Engine.snap(offset, sliding.v, max);
    sliding = null;
    place(offset);
  };
  rail.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      offset = Engine.snap(offset, e.key === 'ArrowLeft' ? -1 : 1, max);
      place(offset);
    }
  };
}
const fields = {
  experience: '经验与院校',
  attendance: '到岗要求',
  exam: '招聘流程',
  skills: '技能要求',
  duties: '岗位职责',
  main: '岗位信息',
};
function parts(v) {
  return (Array.isArray(v) ? v : String(v).split(/[\n；。]+/))
    .map((t) =>
      String(t)
        .trim()
        .replace(/^[-•·\s]+/, ''),
    )
    .filter(Boolean);
}
function net() {
  const j = job(selected);
  stage.insertAdjacentHTML(
    'beforeend',
    `<div class="net" style="--light:${color(face, 'light')};--ink:${color(face, 'ink')};--bg:${color(face, 'main', j)}">${[
      'experience',
      'attendance',
      'main',
      'exam',
      'skills',
      'duties',
    ]
      .map((k) => {
        const list = ['skills', 'duties'].includes(k),
          wm = { experience: '!', attendance: '¥', exam: icon('pen', 112) };
        const content =
          k === 'main'
            ? label(j)
            : `<b class="water">${wm[k] || ''}</b><strong>${fields[k]}</strong><div>${parts(j[k])
                .slice(0, 3)
                .map(
                  (t) =>
                    `<p>${list ? '• ' : ''}${esc(list && t.length > 11 ? t.slice(0, 10) + '…' : t)}</p>`,
                )
                .join('')}</div>`;
        if (k === 'exam') return `<div class="piece exam">
          <button class="examBody" data-detail="exam">${content}</button>
          <button class="examApply" data-detail="apply" title="翻面查看投递方式">${icon('flip', 16)}投递方式</button>
        </div>`;
        return `<button class="piece ${k}" data-detail="${k}">${content}${list ? icon('expand', 14) : ''}</button>`;
      })
      .join('')}</div>`,
  );
}
// Each panel pivots about the edge it shares with its parent in the flat net.
const folds = [
  ['main'],
  ['attendance', 'center bottom', 'rotateX', 90, 0.32],
  ['experience', 'right center', 'rotateY', -90, 0.36],
  ['exam', 'center top', 'rotateX', -90, 0.39],
  ['skills', 'left center', 'rotateY', 90, 0.32],
  ['duties', 'left center', 'rotateY', 90, 0.46],
];
let netMotion = null;
function transitionJob(cell) {
  const opening = Boolean(cell);
  layer = opening ? 2 : 1;
  if (!stage.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return render();
  // Keep both layouts in place until the moving face meets its destination.
  stage.className = 'level1 unfolding';
  if (opening) net();
  else {
    stage.insertAdjacentHTML('afterbegin', legend());
    board();
    cell = $$('.cell[data-id]').find(el => el.dataset.id === selected);
    if (!cell) return render();
  }
  const sheet = $('.net'), grid = $('.board'), aside = $('aside');
  grid.style.animation = sheet.style.animation = 'none';
  const front = sheet.querySelector('.main');
  const start = cell.getBoundingClientRect(), end = front.getBoundingClientRect();
  const dx = start.left - end.left + (start.width - end.width) / 2;
  const dy = start.top - end.top + (start.height - end.height) / 2;
  const side = sheet.getBoundingClientRect().width / 4;
  if (!side || !end.width || !start.width) return render();
  cell.style.visibility = 'hidden';
  grid.inert = aside.inert = sheet.inert = true;
  const timing = {duration: opening ? 880 : 660, direction: opening ? 'normal' : 'reverse', fill: 'both'};
  const animations = [];
  function play(el, keys) {
    const motion = el.animate(keys, timing);
    animations.push(motion);
    return motion;
  }
  const ease = 'cubic-bezier(.28,.72,.24,1)';
  const lift = 'cubic-bezier(.32,.12,.2,1)';
  const scale = start.width / end.width;
  // Match the grid's type size and line positions before lifting the front face.
  [...front.children].forEach((line, i) => {
    const source = cell.children[i];
    const a = source.getBoundingClientRect(), b = line.getBoundingClientRect();
    const y = (a.top + a.height / 2 - start.top) / scale - (b.top + b.height / 2 - end.top);
    const size = parseFloat(getComputedStyle(source).fontSize) / parseFloat(getComputedStyle(line).fontSize) / scale;
    play(line, [
      {transform: `translateY(${y}px) scale(${size})`, easing: lift},
      {transform: 'none', offset: .34},
    ]);
  });
  const pose = (x, y, scale, pitch, yaw) =>
    `translate3d(${x}px,${y}px,0) perspective(1150px) scale3d(${scale},${scale},${scale}) rotateX(${pitch}deg) rotateY(${yaw}deg)`;
  // The front panel is half a square left of the net's centre. Centre the entire tilted cube first.
  const flight = play(sheet, [
    {transform: pose(dx, dy, scale, 0, 0), easing: lift},
    {transform: pose(side * .22, side * .17, 1.12, -24, -35), offset: .34, easing: 'cubic-bezier(.4,0,.18,1)'},
    {transform: pose(0, 0, 1, 0, 0), offset: .78},
  ]);
  for (const el of [grid, aside]) play(el, [{opacity: 1}, {opacity: 0, offset: .25}, {opacity: 0}]);
  const shadow = document.createElement('div');
  shadow.className = 'foldShadow';
  shadow.style.width = `${1.75 * side}px`;
  shadow.style.top = `calc(50% + ${side * .66}px)`;
  stage.append(shadow);
  play(shadow, [{opacity: 0}, {opacity: 1, offset: .31}, {opacity: 0, offset: .7}, {opacity: 0}]);
  const pieces = [...sheet.children];
  const panels = {};
  for (const [name, origin, axis, degrees, delay] of folds) {
    const panel = panels[name] = document.createElement('div');
    panel.className = 'foldPanel';
    const piece = sheet.querySelector('.' + name);
    // The back is hinged to the right wall, so it follows that wall's rotation as well as its own.
    if (name === 'duties') panels.skills.append(panel);
    else {
      panel.style.gridArea = name;
      sheet.append(panel);
    }
    panel.append(piece);
    if (!axis) continue;
    panel.style.transformOrigin = origin;
    const folded = `${axis}(${degrees}deg)`;
    play(panel, [
      {transform: folded}, {transform: folded, offset: delay, easing: ease},
      {transform: `${axis}(0deg)`, offset: name === 'duties' ? 1 : .93},
    ]);
    const light = name === 'attendance' ? 1.09 : name === 'skills' ? .81 : .72;
    play(piece, [
      {filter: `brightness(${light})`},
      {filter: `brightness(${light})`, offset: delay},
      {filter: 'brightness(1)', offset: .94},
    ]);
  }
  function cancel() {
    flight.onfinish = null;
    for (const motion of animations) motion.cancel();
    netMotion = null;
  }
  function finish() {
    cancel();
    shadow.remove();
    stage.className = 'level' + layer;
    if (layer === 2) {
      grid.remove();
      aside.remove();
      sheet.replaceChildren(...pieces);
      sheet.inert = false;
    } else {
      sheet.remove();
      cell.style.visibility = '';
      grid.inert = aside.inert = false;
      cell.focus({preventScroll: true});
    }
    frame();
  }
  netMotion = {
    cancel,
    finish,
    back() {
      if (layer !== 2) return;
      layer = 1;
      for (const motion of animations) motion.updatePlaybackRate(-1);
    },
  };
  flight.onfinish = finish;
}
window.addEventListener('resize', () => netMotion?.finish());
function contactLink({kind, value}, card = false) {
  const mail = kind === 'email';
  const attrs = mail ? `href="mailto:${esc(value)}"` : `href="${esc(value)}" target="_blank" rel="noopener noreferrer"`;
  const label = card ? `${icon(mail ? 'mail' : 'external', 21)}<span><b>${mail ? '投递邮箱' : '投递链接'}</b>${esc(value)}</span>`
    : mail ? esc(value) : '打开岗位链接';
  return `<a ${attrs} data-address="${esc(value)}" draggable="false">${label}</a>`;
}
function applicationInfo(j) {
  const actions = Engine.applicationContacts(j).map(item => contactLink(item));
  return `<p>${j.date ? `${esc(j.dateSource || '发布日期')} ${esc(j.date)}<br>` : ''}${esc(j.source)}</p>` +
    (j.highlight ? `<mark>${esc(j.highlight)}</mark>` : '') +
    (actions.length ? `<p class="applyLinks">${actions.join('<br>')}</p>` : '') +
    (j.application && j.application !== j.url && j.application !== j.email ? `<p>${esc(j.application)}</p>` : '');
}
function showApplication() {
  const j = job(selected), contacts = Engine.applicationContacts(j);
  const note = String(j.application || '').trim();
  const instructions = note && note !== contacts.map(c => c.value).join('\n');
  const links = contacts.map(item => `<div class="addressRow">${contactLink(item, true)}
    <button class="plain copyAddress" title="复制地址" aria-label="复制${item.kind === 'email' ? '投递邮箱' : '投递链接'}">${icon('copy', 17)}</button></div>`).join('');
  const net = $('.net');
  net.style.animation = 'none';
  net.inert = true;
  stage.insertAdjacentHTML('beforeend', `<div class="applicationCard" style="--light:${color(face, 'light')};--ink:${color(face, 'ink')}">
    <article class="expanded applicationBack" aria-labelledby="applyTitle" tabindex="-1">
      ${button('back', '翻回招聘流程', 'close', 'plain')}
      <div class="addressContent">
        <small>${esc(j.company)} · ${esc(j.title || j.field)}</small>
        <h2 id="applyTitle">投递方式</h2>
        <p class="applyLocation"><b>工作地点</b>${esc(j.city || '城市待确认')}</p>
        ${links || '<p>该岗位未提供投递链接或邮箱。</p>'}
        ${contacts.length ? '<div class="addressHint">轻点打开，长按复制</div>' : ''}
        ${j.demo ? '<div class="addressHint">示例地址，仅供体验，请勿投递</div>' : ''}
        ${instructions ? `<details ${contacts.length ? '' : 'open'}><summary>投递说明</summary><p>${esc(note)}</p></details>` : ''}
      </div>
    </article></div>`);
  const front = net.querySelector('.exam').cloneNode(true);
  front.classList.add('applicationFront');
  front.inert = true;
  $('.applicationCard').prepend(front);
  bindAddresses();
  flipApplication(false);
}
function flipApplication(closing) {
  const card = $('.applicationCard'), net = $('.net');
  if (card.classList.contains('closing')) return;
  const source = net.querySelector('.exam').getBoundingClientRect();
  const size = card.offsetWidth, scale = source.width / size;
  const x = source.left + source.width / 2 - stage.clientWidth / 2;
  const y = source.top + source.height / 2 - stage.clientHeight / 2;
  // Fit an exact copy of the small front to the back, then move both as one 3D tile.
  const front = card.querySelector('.applicationFront');
  front.style.width = front.style.height = `${source.width}px`;
  front.style.transform = `scale(${1 / scale})`;
  card.classList.toggle('closing', closing);
  net.classList.toggle('away', !closing);
  const finish = () => {
    if (!card.isConnected) return;
    if (closing) {
      layer = 2;
      stage.className = 'level2';
      card.remove();
      net.inert = false;
      frame();
      net.querySelector('.examApply').focus({preventScroll: true});
    } else card.querySelector('article').focus({preventScroll: true});
  };
  if (!card.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  const opening = card.getAnimations()[0];
  if (closing && opening?.playState === 'running') {
    opening.onfinish = finish;
    opening.reverse();
    return;
  }
  const motion = card.animate([
    {transform: `translate(${x}px, ${y}px) perspective(1300px) scale(${scale}) rotateY(0deg)`},
    {transform: 'translate(0px, 0px) perspective(1300px) scale(1) rotateY(180deg)'},
  ], {duration: closing ? 430 : 570, direction: closing ? 'reverse' : 'normal', fill: 'both', easing: 'cubic-bezier(.36,.09,.22,1)'});
  motion.onfinish = finish;
}
async function copyAddress(value) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const field = document.createElement('textarea');
    field.value = value;
    field.readOnly = true;
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    const focus = document.activeElement;
    document.body.append(field);
    field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {} finally {
      field.remove();
      focus?.focus({preventScroll: true});
    }
    if (!copied) return window.prompt('浏览器未允许自动复制，请手动复制地址', value);
  }
  notify('已复制到剪贴板');
}
function bindAddresses() {
  for (const link of $$('a[data-address]')) {
    const copy = () => copyAddress(link.dataset.address);
    const button = link.parentElement.querySelector('.copyAddress');
    if (button) button.onclick = copy;
    let hold, suppressClick = false;
    link.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      suppressClick = false;
      link.setPointerCapture(e.pointerId);
      hold = setTimeout(() => {
        if (!link.isConnected || link.closest('.closing') || !document.hasFocus()) return;
        suppressClick = true;
        copy();
      }, 550);
      link.onpointermove = move => {
        if (move.pointerId === e.pointerId && Math.hypot(move.clientX - e.clientX, move.clientY - e.clientY) > 10) {
          suppressClick = true;
          clearTimeout(hold);
        }
      };
    };
    link.onlostpointercapture = link.onpointercancel = link.onpointerup = () => {
      clearTimeout(hold);
      link.onpointermove = null;
    };
    link.oncontextmenu = e => { if (e.pointerType === 'touch' || suppressClick) e.preventDefault(); };
    link.onclick = e => { if (suppressClick && e.detail) e.preventDefault(); };
  }
}
function expanded() {
  const j = job(selected);
  stage.insertAdjacentHTML(
    'beforeend',
    `<article class="expanded" style="--light:${color(face, 'light')};--ink:${color(face, 'ink')}">${button('back', '收起', 'close', 'plain')}<small>${esc(j.company)} · ${esc(j.field)} · ${esc(j.city)}</small>${
      detail === 'main'
        ? `<div class="mainExpanded"><h2 class="mainJobTitle">${esc(j.title || faceName(face) + '实习生')}</h2><p class="mainSalary"><span>薪资详情</span>${esc(j.pay)}</p></div>`
        : `<h2>${fields[detail]}</h2><ul>${parts(j[detail])
            .map((t) => `<li>${esc(t)}</li>`)
            .join('')}</ul>`
    }</article>`,
  );
  if (detail === 'main') bindAddresses();
}
function modal(title, body, extra = '', cls = '') {
  dialog.className = cls;
  dialog.innerHTML = `<div class="modalTitle"><h2>${title}</h2>${extra}${button('close', '关闭', 'close', 'plain')}</div>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
const actions = (saveLabel, act, cancel = 'close') =>
  `<div class="actions">${button(cancel, '取消', '', 'text surface')}${button(act, saveLabel, '', 'text primary')}</div>`;
function cubeMini(c, small = false) {
  const depth = small ? 18.5 : 23;
  return `<div class="mini${small ? ' miniSmall' : ''}">${[0, 1, 2].map((f) => `<span style="background:${color(f, 'base', null, c)};transform:${rotations[f]} translateZ(${depth}px)"></span>`).join('')}</div>`;
}
function library() {
  const trashed = [...(db.trash || [])].sort((a, b) => String(b.deletedAt || '').localeCompare(String(a.deletedAt || '')));
  const content = libraryView === 'cubes'
    ? `<p class="libraryHint">长按魔方可移入回收站。</p><div class="shelves">${[...db.cubes]
        .sort((a, b) => (a.id === 'demo' ? 1 : b.id === 'demo' ? -1 : b.id.localeCompare(a.id)))
        .map((c) => `<button class="book ${c === current() ? 'chosen' : ''}" data-load="${esc(c.id)}">${cubeMini(c)}<strong>${esc(c.name)}</strong><small>${c.id === 'demo' ? '示例数据' : c.custom ? '自定义' : '月度'} · ${new Set(c.faces.flat()).size} 个岗位</small></button>`)
        .join('') || '<p class="libraryEmpty">还没有魔方，点右上角加号创建一个。</p>'}</div>`
    : `<div class="trashList">${trashed.map((c) => {
        const deletedAt = c.deletedAt ? new Date(c.deletedAt).toLocaleString() : '删除时间未知';
        const binId = c.trashId || c.id;
        return `<article class="trashItem">${cubeMini(c, true)}<div class="trashMeta"><strong>${esc(c.name)}</strong><small>删除于 ${esc(deletedAt)}</small></div>${button('restoreCube', '恢复', 'refresh', 'surface text', `data-bin-id="${esc(binId)}"`)}</article>`;
      }).join('') || '<p class="libraryEmpty">回收站是空的。</p>'}</div>`;
  modal(
    libraryView === 'cubes' ? '魔方库' : '回收站',
    `<div class="libraryTabs">${button('showCubes', `魔方库 (${db.cubes.length})`, 'library', libraryView === 'cubes' ? 'selected' : 'surface')}${commands.hub ? button('hub','魔方订阅','cube','surface text') : ''}${button('showTrash', `回收站 (${trashed.length})`, 'delete', libraryView === 'trash' ? 'selected' : 'surface')}${undo.length ? button('undo', '撤销上一步', 'undo', 'surface text') : ''}</div>${content}`,
    button('create', '新建魔方', 'plus', 'smallPlus'),
    'libraryDialog',
  );
}
function deleteCube(id) {
  const cube = db.cubes.find((c) => c.id === id);
  if (!cube) return;
  change(() => {
    db.cubes = db.cubes.filter((c) => c.id !== id);
    db.trash.unshift({ ...cube, trashId: crypto.randomUUID(), deletedAt: new Date().toISOString() });
    if (db.active === id) {
      db.active = db.cubes[0]?.id || '';
      layer = 0;
      query = '';
      offset = 0;
      basis = new DOMMatrix();
    }
  });
  library();
  notify('已移入回收站，可从回收站恢复或撤销');
}
function restoreCube(binId) {
  const index = db.trash.findIndex((c) => (c.trashId || c.id) === binId);
  if (index < 0) return;
  libraryView = 'cubes';
  change(() => {
    const [item] = db.trash.splice(index, 1);
    const cube = { ...item };
    delete cube.trashId;
    delete cube.deletedAt;
    if (db.cubes.some((c) => c.id === cube.id)) {
      cube.id = crypto.randomUUID();
      cube.custom = true;
    }
    db.cubes.unshift(cube);
    db.active = cube.id;
    layer = 0;
    query = '';
    offset = 0;
    basis = new DOMMatrix();
  });
  library();
  notify('已从回收站恢复魔方');
}
function create() {
  modal(
    '新建魔方',
    `<label>魔方名称<input id="name" maxlength="32" placeholder="如 暑期重点投递"></label>${actions('创建', 'createSave', 'library')}`,
  );
  $('#name').focus();
  $('#name').onkeydown = (e) => {
    if (e.key === 'Enter') createSave();
  };
}
function createSave() {
  const name = $('#name').value.trim();
  if (!name) {
    $('#name').focus();
    return;
  }
  const c = mkCube(crypto.randomUUID(), name);
  libraryView = 'cubes';
  arrange(c, Engine.layout(db.cfg));
  c.custom = true;
  dialog.close();
  layer = 0;
  basis = new DOMMatrix();
  change(() => {
    db.cubes.unshift(c);
    db.active = c.id;
  });
  notify('已创建，点击一个面后右键导入岗位');
}
function importer() {
  menu.hidden = true;
  const picked = new Set(),
    existing = new Set(current().faces[face]);
  modal(
    '导入岗位',
    `<div class="filterline">${icon('search')}<input id="importQuery" type="search" placeholder="搜索全站岗位、城市、技能…"></div><div id="results"></div>${actions('添加', 'insert')}`,
  );
  function list() {
    const arr = jobs().filter((j) => matches(j, $('#importQuery').value));
    $('#results').innerHTML =
      arr
        .map(
          (j) =>
            `<label class="result"><input type="checkbox" value="${esc(j.id)}" ${existing.has(j.id) ? 'checked disabled' : picked.has(j.id) ? 'checked' : ''}><span>${esc(j.company)} · ${esc(j.field)} ${j.demo ? '<small>示例</small>' : ''}<small>${esc(j.city)}　${esc(j.pay)}　${esc(jobNames(j).join(' / ') || '待分类')}</small></span></label>`,
        )
        .join('') || '<p>未找到相关岗位</p>';
  }
  $('#importQuery').oninput = list;
  $('#results').onchange = (e) => {
    const el = e.target;
    if (el.checked) picked.add(el.value);
    else picked.delete(el.value);
    $('[data-act=insert]').textContent = `添加 (${picked.size})`;
  };
  list();
  $('#importQuery').focus();
  $('[data-act=insert]').onclick = () => {
    if (!picked.size) return notice('请先选择岗位');
    dialog.close();
    query = '';
    change(() => current().faces[face].push(...picked));
    notify(`已添加 ${picked.size} 个岗位`);
  };
}
let context;
function showMenu(e) {
  if (dialog.open) return;
  const tile = e.target.closest('.cell,.piece'),
    side = e.target.closest('[data-face]');
  if (!tile && !side) return;
  e.preventDefault();
  const f = side ? Number(side.dataset.face) : face,
    id = tile ? (layer === 2 ? selected : tile.dataset.id) : null;
  context = { f, id };
  menu.innerHTML = `<div class="menuTitle">${esc(faceName(f))} · 更换面颜色</div><div class="colors">${palette.map(([name, h, s, l], i) => `<button aria-label="${name}" title="${name}" data-color="${i}" style="background:hsl(${h} ${s}% ${l}%)">${current().colors[f] === i ? icon('check', 14) : ''}</button>`).join('')}</div><hr>${id && !job(id)?.demo ? button('trackMenu','记录进度','calendar','text') : ''}${id ? button('copy', '复制', 'copy', 'text') + button('cut', '剪切', 'cut', 'text') : ''}${button('paste', '粘贴', 'paste', 'text', clip ? '' : 'disabled')}${button('import', '导入岗位', 'plus', 'text')}${id ? button('delete', '从本面删除', 'delete', 'text danger') : ''}`;
  menu.hidden = false;
  menu.style.left = Math.max(6, Math.min(e.clientX, innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = Math.max(6, Math.min(e.clientY, innerHeight - menu.offsetHeight - 8)) + 'px';
}
function removeFrom(c, f, id) {
  c.faces[f] = c.faces[f].filter((x) => x !== id);
}
function paste() {
  if (!clip) return;
  const { id, cut, from, f } = clip,
    c = current(),
    dest = context.f;
  if (c.faces[dest].includes(id)) return notify('该面已有此岗位');
  if (layer === 1) query = '';
  change(() => {
    c.faces[dest].push(id);
    if (cut) {
      removeFrom(
        db.cubes.find((a) => a.id === from),
        f,
        id,
      );
      clip = null;
    }
  });
  notify('已粘贴到' + faceName(dest));
}
function help() {
  modal(
    '使用帮助',
    `<div class="guide"><h3>账号与同步</h3><p>点击右上角头像，可使用 GitHub 登录，已有账号也可以使用密码登录。首次使用请选择导入本机游客数据或新建空库。换设备时用同一邮箱登录，等待显示「已同步」。若出现冲突，请点头像选择保留版本。有未同步的更改时，请勿清除浏览器数据。</p><h3>魔方订阅</h3><p>打开魔方库 → 魔方订阅。登录后可发现公开魔方、使用机构邀请码加入私密魔方。收藏后进入私人库，订阅者的跟进记录对发布者不可见。机构发布与求职季体验可在「体验权益」中凭码开通。</p><h3>投递跟进</h3><p>右下角的「投递跟进」汇总所有正式岗位。选择岗位记录阶段、日期和备注，今天到期和逾期的事项会排在前面。正在查看某个岗位时，从右下角直接更新进度。进度可撤销，跟进日期只在站内提醒。</p><h3>翻转与展开</h3><p>拖动、滚轮或四个箭头翻面。点击色面或左侧分类，搜索本面全部岗位。超过 25 个岗位时，拖动底部滑块，松开后按列对齐。</p><p>点击岗位展开六格，再点某一格放大。点击中间格查看岗位名称和薪资。「招聘流程」格虚线上方查看流程，下方翻面查看投递方式。轻点地址打开网页或邮件客户端，长按约半秒复制。单击空白处或按 Esc 逐层返回。</p><h3>整理魔方与岗位</h3><p>双击空白处打开魔方库，长按魔方可移入回收站，在回收站可以恢复，也可点撤销返回上一步。点加号创建魔方。右键色面换色，右键岗位可以复制、剪切、粘贴或从当前面移除。灰格可导入全站岗位。撤销和重做支持 Ctrl + Z 与 Ctrl + Y。</p><h3>表格导入</h3><p>点右上角「导入 Excel」或把表格拖到页面。支持合并单元格的实习汇总表。优先使用岗位发布日期，缺少时采用表头汇总日期。齿轮中可以设置筛选条件。示例魔方只用于体验。实际数据按月份建立新魔方，识别不到类别的条目会留在待分类中。</p></div>`,
  );
}
const checks = (a, checked, cls) =>
  `<div class="options">${a.map((s, i) => `<label><input type="checkbox" class="${cls}" value="${esc(i)}" ${checked.includes(i) ? 'checked' : ''}>${esc(s)}</label>`).join('')}</div>`;
const checked = (cls) =>
  $$('.' + cls + ':checked').map((el) => (Number(el.value)));
const fieldInput = (name, title, value, placeholder = '', type = 'text') =>
  `<label>${title}<input id="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
function categoryEditor() {
  const el = $('#categories');
  const update = () => {
    const chosen = Engine.cleanNames(el.value);
    $('#catPicks').innerHTML = Engine.suggestions
      .map(
        (n) =>
          `<button type="button" aria-pressed="${chosen.includes(n)}" data-pick="${esc(n)}">${esc(n)}</button>`,
      )
      .join('');
    $('#catInfo').textContent = chosen.length
      ? `已选 ${chosen.length} 类 · ${Math.ceil(chosen.length / 5)} 组，跨类岗位单独汇总`
      : '留空使用默认分类。开始整理后，月度魔方按输入顺序排面。';
  };
  el.oninput = update;
  $('#catPicks').onclick = (e) => {
    const n = e.target.closest('button')?.dataset.pick;
    if (!n) return;
    const groups = Engine.cleanNames(el.value);
    el.value = (groups.includes(n) ? groups.filter((g) => g !== n) : [...groups, n]).join('，');
    update();
  };
  update();
}
function filterControls(cfg) {
  return `<label>岗位大类<span class="sub">多个条件用逗号分隔</span><input id="categories" value="${esc(Engine.filters(cfg).join('，'))}" placeholder="留空识别全部类型"></label><p id="catInfo"></p><div id="catPicks"></div>
    <div class="pair">${fieldInput('cities', '实习城市', cfg.cities, '留空不限')}${fieldInput('companies', '公司名', cfg.companies, '留空不限')}</div>`;
}
function formConfig() {
  return cleanConfig({categories: Engine.cleanNames($('#categories').value), cities: $('#cities').value.trim(), companies: $('#companies').value.trim()});
}
function settings() {
  const count = db.jobs.filter((j) => !jobNames(j).length).length;
  modal('导入与筛选', `<div class="toolbar">${button('excel', '导入 Excel', 'sheet', 'surface text')}${button('manual','粘贴岗位','plus','surface text')}${button('pending',`待分类 ${count}`,'library','surface text')}</div>
    ${filterControls(db.cfg)}<p class="note">保存后用于表格预览和月度魔方分类。已有岗位会保留。</p>
    <div class="toolbar">${window.account ? button('account','账号与同步','person','surface text') : ''}${button('tracker','投递跟进','calendar','surface text')}${button('backup','导出备份','','surface text')}${button('restore','恢复备份','','surface text')}${button('pasteRestore','粘贴恢复','','surface text')}</div>
    ${actions('保存设置','saveCfg','close')}`);
  categoryEditor();
}
async function saveCfg() {
  const cfg = formConfig();
  dialog.close();
  change(() => {
    db.cfg = cfg;
    arrange(monthly(Engine.month()), monthLayout(Engine.month(), cfg));
    layer = 0;
  });
  if (await pushConfig()) notify('已保存筛选设置');
}
function manual() {
  modal(
    '录入岗位',
    `<label>招聘原文<textarea rows="8" id="raw" placeholder="粘贴一份岗位信息。支持公司、岗位、方向、城市、薪资等分行填写。"></textarea></label><p>下一步可以核对和修改自动提取的内容。手动录入不受自动筛选限制。</p>${actions('提取信息', 'extract', 'settings')}`,
  );
  $('#raw').focus();
}
function review(j) {
  const available = monthLayout(j.month, db.cfg).filter((name, i) => i !== 5 && name);
  const matched = Engine.labelsFor(j, available).map((t) => available.indexOf(t));
  modal(
    '核对岗位',
    `<label>岗位大类<span class="sub">多选时自动加入跨类面</span></label>${checks(available, matched, 'jobtype')}<div class="pair">${[
      ['company', '公司名'],
      ['city', '实习城市'],
      ['field', '细分方向'],
      ['pay', '薪资'],
      ['month', '归档月份'],
      ['source', '来源'],
    ]
      .map(([k, t]) => fieldInput(k, t, j[k], '', k === 'month' ? 'month' : 'text'))
      .join('')}</div>${Object.keys(fields)
      .slice(0, 5)
      .map((k) => `<label>${fields[k]}<textarea rows="2" id="${k}">${esc(j[k])}</textarea></label>`)
      .join('')}${actions('加入月度魔方', 'commitJob', 'settings')}`,
  );
  $('[data-act=commitJob]').onclick = () => {
    const labels = checked('jobtype').map((i) => available[i]);
    const record = {
      ...j,
      id: j.id || crypto.randomUUID(),
      manualClasses: true,
      labels,
      types: labels.map((t) => cats.indexOf(t)).filter((i) => i >= 0),
    };
    if (!labels.length) return notice('请至少选择一个岗位大类');
    for (const key of [
      'company',
      'city',
      'field',
      'pay',
      'month',
      'source',
      ...Object.keys(fields).slice(0, 5),
    ])
      record[key] = $('#' + key).value.trim() || j[key];
    dialog.close();
    layer = 1;
    query = '';
    offset = 0;

    change(() => {
      db.jobs = db.jobs.filter((x) => x.id !== record.id);
      db.jobs.unshift(record);
      const c = monthly(record.month);
      arrange(c, monthLayout(record.month, db.cfg));
      face = addTo(c, record)[0];
      c.page = face < 5 ? 0 : Math.floor((face - 1) / 5);
      db.active = record.month;
    });
    notify('已加入月度魔方');
  };
}
function pending() {
  modal(
    '待分类',
    `<div class="pending">${
      db.jobs
        .filter((j) => !jobNames(j).length)
        .map(
          (j) =>
            `<button data-review="${esc(j.id)}">${esc(j.company)} · ${esc(j.title.slice(0, 40))}</button>`,
        )
        .join('') || '<p>当前没有待分类岗位</p>'
    }</div>${button('settings', '返回设置', 'back', 'text surface')}`,
  );
}
function backup(snapshot = db, next = null) {
  // A browser download event is not evidence the user can find the file.
  // Always leave a direct link and a text fallback in the dialog.
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], {type:'application/json;charset=utf-8'});
  const date = new Date().toISOString().replace(/[-:]/g,'').slice(0,15).replace('T','-');
  const filename = `QuestCube-${date}Z-${snapshot.jobs.length}jobs.json`;
  const link = document.createElement('a');
  link.download = filename;
  link.textContent = '重新下载';
  link.className = 'surface backupLink';
  try { link.href = URL.createObjectURL(blob); } catch { /* text export still works */ }
  const revoke = () => { if (link.href) URL.revokeObjectURL(link.href); };
  const fromAccount = dialog.classList.contains('accountDialog');
  const saveAs = typeof window.showSaveFilePicker === 'function';
  modal('导出备份', `<div class="backupPanel">
    <p><strong>${snapshot.cubes.length} 个魔方 · ${snapshot.jobs.length} 个正式岗位 · ${snapshot.trash?.length || 0} 个回收项</strong></p>
    <p class="backupInfo"><strong>${filename}</strong><br>${Math.ceil(blob.size / 1024)} KB · JSON · ${next ? '即将被替换的版本' : window.account?.active ? '账号空间' : '本机游客空间'}</p>
    <p id="backupFeedback" role="status" aria-live="polite"></p>
    <div id="backupActions">${saveAs ? '<button type="button" class="primary" id="saveAsFile">另存为…</button>' : ''}
      <button type="button" class="surface" id="copyJson">复制备份</button></div>
    <details id="backupDetails"><summary>无法下载？展开查看备份文本</summary>
      <textarea aria-label="备份 JSON" rows="5" readonly spellcheck="false"></textarea></details>
    <p>备份含岗位原文、投递信息和跟进备注，不含登录凭据。请妥善保存，不要发到聊天或公开网页。</p>
    <div class="actions">${button(fromAccount ? 'account' : 'settings','返回','','surface text')}${next ? button('savedBackup','已保存，继续','','primary text') : button('close','完成','','primary text')}</div>
    </div>`, '', 'backupDialog');
  const feedback = $('#backupFeedback'), details = $('#backupDetails');
  if (next) $('[data-act=savedBackup]').onclick = next;
  const area = details.querySelector('textarea');
  area.value = json;
  const manual = () => { details.open = true; area.focus(); area.select(); };
  const hint = '请到浏览器的下载记录或系统「下载」文件夹查找。若没有文件，可用下方其他方式保存。';
  if (link.href) {
    $('#backupActions').prepend(link);
    link.onclick = () => { feedback.textContent = '已请求下载。' + hint; };
    try { link.click(); } catch { feedback.textContent = '下载被阻止。请另存为文件，或复制备份。'; }
  } else feedback.textContent = '此浏览器不支持直接下载，请复制备份或选择另存为。';
  // Do not release a blob while a slow system download dialog is open.
  const cleanup = () => {
    dialog.removeEventListener('close', cleanup);
    observer.disconnect();
    setTimeout(revoke, 60000);
  };
  const observer = new MutationObserver(() => { if (!details.isConnected) cleanup(); });
  observer.observe(dialog, {childList:true});
  dialog.addEventListener('close', cleanup);
  if (saveAs) $('#saveAsFile').onclick = async () => {
    try {
      const handle = await window.showSaveFilePicker({suggestedName:filename,
        types:[{description:'QuestCube 备份',accept:{'application/json':['.json']}}]});
      const file = await handle.createWritable();
      await file.write(blob);
      await file.close();
      if ((await handle.getFile()).size !== blob.size) throw Error('size');
      feedback.textContent = '已保存并核对文件大小：' + handle.name;
    } catch (e) {
      feedback.textContent = e.name === 'AbortError' ? '已取消另存为。' : '此浏览器无法另存为，请尝试重新下载或复制备份。';
    }
  };
  $('#copyJson').onclick = async () => {
    try {
      await navigator.clipboard.writeText(json);
      feedback.textContent = '已复制。请保存到私密文档，或在另一台设备的设置中选择「粘贴恢复」。';
    } catch {
      manual();
      feedback.textContent = '已选中备份文本。请按 Ctrl+C 或长按复制。';
    }
  };
}
function pasteRestore() {
  modal('粘贴恢复', `<label>备份 JSON<textarea rows="7" spellcheck="false" autocomplete="off" id="pastedBackup" placeholder="在这里粘贴完整的 QuestCube 备份"></textarea></label>
    <p>只在本机解析，确认前不会更改数据。</p>${actions('检查备份', 'checkBackup', 'settings')}`);
  $('#pastedBackup').focus();
  $('[data-act=checkBackup]').onclick = () => restoreText($('#pastedBackup').value);
}
function notice(s) {
  if (!dialog.open) return notify(s);
  let msg = $('.modalNotice');
  if (!msg) {
    msg = document.createElement('div');
    msg.className = 'modalNotice';
    dialog.append(msg);
  }
  msg.textContent = s;
  clearTimeout(msg.timeout);
  msg.timeout = setTimeout(() => msg.remove(), 3200);
}
async function api(route, body) {
  const r = await fetch(
    '/api/' + route,
    body === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } },
  );
  if (!r.ok) throw Error('服务未响应');
  return r.json();
}
async function pushConfig() {
  if (window.account?.active || location.hostname.endsWith('github.io')) return true;
  if (!online) return false;
  try {
    await api('settings', db.cfg);
    return true;
  } catch {
    notify('设置已保存到浏览器，未同步至服务');
    return false;
  }
}
async function pull() {
  // Pages uses the browser importer, never the local Python service.
  if (typeof parsePagesWorkbook === 'function' || location.hostname.endsWith('github.io')) {
    online = false;
    excelReady = true;
    return;
  }
  if (!location.protocol.startsWith('http')) return;
  try {
    const data = await api('state');
    online = true;
    excelReady = data.excel;
    if (data.cfg) db.cfg = cleanConfig(data.cfg);
    const seen = new Set(db.jobs.map(j => j.id));
    for (const raw of data.jobs.filter(j => !seen.has(j.id))) {
      const j = Engine.sanitize ? Engine.sanitize(raw) : raw;
      db.jobs.push(j);
      addTo(monthly(j.month), j);
    }
    save();
    if (!dialog.open) render();
    return data.prepared;
  } catch { online = false; }
}
const commands = {
  tracker: () => progressList(),
  trackOne: () => progressEdit(selected),
  trackMenu: () => progressEdit(context.id),
  prevGroup: () => changePage(-1),
  nextGroup: () => changePage(1),
  home,
  back: goBack,
  library,
  showCubes: () => { libraryView = 'cubes'; library(); },
  showTrash: () => { libraryView = 'trash'; library(); },
  create,
  createSave,
  help,
  settings,
  manual,
  pending,
  backup,
  restore,
  pasteRestore,
  excel: () => openExcel(),
  close: () => dialog.close(),
  saveCfg,
  extract: () => {
    const text = $('#raw').value.trim();
    if (text) review(Engine.parse({ text }));
    else notice('请粘贴一份招聘原文');
  },
  clear: () => {
    query = '';
    offset = 0;
    $('#search').value = '';
    grid();
    $('#search').focus();
  },
  expand: async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notify('可按 F11 切换全屏');
    }
  },
  undo: () => travel(undo, redo),
  redo: () => travel(redo, undo),
  import: () => {
    if (layer !== 1 || face !== context.f) openFace(context.f);
    importer();
  },
  paste,
  delete: () => {
    if (layer > 1) layer = 1;
    change(() => removeFrom(current(), context.f, context.id));
    notify('已从本面移除，可撤销');
  },
};
for (const act of ['cut', 'copy'])
  commands[act] = () => {
    clip = { ...context, from: db.active, cut: act === 'cut' };
    notify(act === 'cut' ? '粘贴后将移出原面' : '已复制，右键其他面可粘贴');
  };
for (const [dir, xy] of Object.entries(directions)) commands[dir] = () => turn(...xy);
document.addEventListener('contextmenu', showMenu);
document.addEventListener('pointerdown', (e) => {
  if (!menu.contains(e.target)) menu.hidden = true;
});
let cubeHold = null,
  suppressLibraryClick = false;
document.addEventListener('pointerdown', (e) => {
  const book = e.target.closest('.book[data-load]');
  if (!book || !dialog.open || !dialog.classList.contains('libraryDialog') || !e.isPrimary || e.button !== 0) return;
  if (cubeHold) clearTimeout(cubeHold.timer);
  const hold = { book, id: book.dataset.load, pointerId: e.pointerId, x: e.clientX, y: e.clientY, fired: false };
  cubeHold = hold;
  book.classList.add('hold-pending');
  hold.timer = setTimeout(() => {
    if (cubeHold !== hold || !book.isConnected) return;
    hold.fired = true;
    suppressLibraryClick = true;
    book.classList.remove('hold-pending');
    deleteCube(hold.id);
  }, 650);
}, true);
document.addEventListener('pointermove', (e) => {
  if (!cubeHold || e.pointerId !== cubeHold.pointerId || cubeHold.fired) return;
  if (Math.hypot(e.clientX - cubeHold.x, e.clientY - cubeHold.y) > 10) {
    clearTimeout(cubeHold.timer);
    cubeHold.book.classList.remove('hold-pending');
    cubeHold = null;
  }
}, true);
function finishCubeHold(e) {
  if (!cubeHold || e.pointerId !== cubeHold.pointerId) return;
  const hold = cubeHold;
  clearTimeout(hold.timer);
  hold.book.classList.remove('hold-pending');
  cubeHold = null;
  if (hold.fired) setTimeout(() => { suppressLibraryClick = false; }, 120);
}
document.addEventListener('pointerup', finishCubeHold, true);
document.addEventListener('pointercancel', finishCubeHold, true);
document.addEventListener('contextmenu', (e) => {
  if (e.target.closest('.book[data-load]')) e.preventDefault();
});
document.addEventListener('click', (e) => {
  if (suppressLibraryClick) {
    suppressLibraryClick = false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  if (Date.now() < blockClick) return;
  if (netMotion && e.target === stage) return;
  const b = e.target.closest('button');
  menu.hidden = true;
  if (!b) {
    if (dialog.open) {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          dialog.close();
      }
      return;
    }
    if (!e.target.closest('.find,.board,aside,article,#menu,header,footer')) goBack();
    return;
  }
  const { act, face: f, id, detail: k, color: p, load, review: r, empty, binId } = b.dataset;
  if (act === 'restoreCube') restoreCube(binId);
  else if (act) commands[act]?.();
  else if (f != null) openFace(+f);
  else if (id) {
    selected = id;
    transitionJob(b);
  } else if (empty != null) importer();
  else if (k) {
    detail = k;
    layer = 3;
    if (k === 'apply') {
      stage.className = 'level3';
      frame();
      showApplication();
    } else render();
  } else if (p != null) change(() => (current().colors[context.f] = +p));
  else if (load) {
    db.active = load;
    save(false);
    dialog.close();
    basis = new DOMMatrix();
    home();
  } else if (r) review(job(r));
});
document.addEventListener('dblclick', (e) => {
  if (!netMotion && !dialog.open && !e.target.closest('button,header,footer,aside,.board,article,#menu')) library();
});
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.isComposing) return;
  if (e.key === 'Escape') {
    if (!menu.hidden) menu.hidden = true;
    else goBack();
    return;
  }
  if (e.target.matches('input,textarea')) return;
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase();
    if (['z', 'y'].includes(key)) {
      e.preventDefault();
      commands[key === 'y' || e.shiftKey ? 'redo' : 'undo']();
    }
    return;
  }
  if (!layer && e.key.startsWith('Arrow')) commands[e.key.slice(5).toLowerCase()]?.();
});
stage.addEventListener('mouseover', (e) => {
  const el = e.target.closest('[data-face]');
  const f = el ? Number(el.dataset.face) : -1;
  if (hoverFace !== f) {
    hoverFace = f;
    $$('.side,.leg').forEach((k) => k.classList.toggle('highlight', +k.dataset.face === f));
  }
});
save();
render();
const startup = pull();
// Refresh dates after midnight without interrupting a form or resetting the cube.
let shownDay = Tracker.day();
function refreshFollowDay() {
  if (document.hidden || shownDay === Tracker.day()) return;
  shownDay = Tracker.day();
  frame();
  if (dialog.open && dialog.classList.contains('progressDialog') && $('#trackSearch')) {
    const field = $('#trackSearch'), focused = document.activeElement === field;
    progressList({filter:$('.progressTabs [aria-pressed=true]').dataset.scope, term:field.value, scroll:0});
    if (focused) $('#trackSearch').focus();
  }
}
document.addEventListener('visibilitychange', refreshFollowDay);
setInterval(refreshFollowDay, 60000);

function restore() {
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.onchange = async () => {
    if (!picker.files?.length) return;
    try { restoreText(await picker.files[0].text()); }
    catch { notice('读取文件失败，请尝试粘贴恢复'); }
  };
  picker.click();
}
function restoreText(text) {
  try {
    const backup = JSON.parse(text.replace(/^\uFEFF/, '').trim());
    if (!Array.isArray(backup?.jobs) || !Array.isArray(backup.cubes) ||
        (backup.trash != null && !Array.isArray(backup.trash))) throw Error();
    // Earlier manual-entry exports may not have a separate title field.
    for (const job of backup.jobs) if (job && job.title == null) job.title = '';
    if (window.QuestCloud) QuestCloud.validate({...backup, trash:backup.trash || [], cfg:db.cfg}, demo.map(j => j.id));
    const ids = new Set([...demo, ...backup.jobs].map((j) => j.id));
    if (ids.size !== demo.length + backup.jobs.length ||
        new Set(backup.cubes.map(c => c.id)).size !== backup.cubes.length) throw Error();
    if (
      (!backup.cubes.length && !(backup.trash || []).length && !backup.initialized) ||
      (backup.cubes.length && !backup.cubes.some((c) => c.id === backup.active)) ||
      ![...backup.cubes, ...(backup.trash || [])].every(
        (c) =>
          typeof c.id === 'string' && c.id && typeof c.name === 'string' &&
          Array.isArray(c.faces) && c.faces.length >= 6 &&
          (!c.layout ||
            (c.layout.length === c.faces.length && c.layout.every((n) => typeof n === 'string'))) &&
          c.faces.every((a) => Array.isArray(a) && a.every((id) => ids.has(id))) &&
          c.colors.length === c.faces.length &&
          c.colors.every((p) => Number.isInteger(p) && palette[p]),
      )
    )
      throw Error();
    if (
      !backup.jobs.every(
        (j) =>
          Array.isArray(j.types) &&
          j.types.every((t) => Number.isInteger(t) && t >= 0 && t < 5) &&
          typeof j.id === 'string' && j.id && typeof j.title === 'string',
      )
    )
      throw Error();
    const cfg = backup.cfg;
    const hasFilters = Array.isArray(cfg?.categories) && cfg.categories.every(n => typeof n === 'string') &&
      typeof cfg.cities === 'string' && typeof cfg.companies === 'string';
    modal(
      '恢复魔方备份',
      `<p>${window.account?.active ? '将替换账号数据并同步到其他设备。' : ''}将当前浏览器中的魔方和岗位替换为备份中的 ${backup.cubes.length} 个在库魔方、${backup.trash?.length || 0} 个回收站魔方和 ${backup.jobs.length} 条正式岗位。默认保留当前筛选设置。</p>${hasFilters ? '<label><input id="restoreFilters" type="checkbox"> 同时恢复备份中的筛选设置</label>' : ''}${actions('恢复备份', 'confirmRestore', 'settings')}`,
    );
    $('[data-act=confirmRestore]').onclick = () => {
      const includeFilters = hasFilters && $('#restoreFilters').checked;
      dialog.close();
      layer = 0;
      clip = null;
      change(() => {
        db.cubes = backup.cubes;
        db.jobs = backup.jobs;
        db.recordsVersion = 1;
        if (includeFilters) db.cfg = cleanConfig(cfg);
        db.trash = Array.isArray(backup.trash) ? backup.trash : [];
        db.active = backup.active;
        db.initialized = true;
        if (db.cubes.length && !db.cubes.some((c) => c.id === Engine.month()) && !db.trash.some((c) => c.id === Engine.month())) monthly(Engine.month());
      });
      if (includeFilters && online) pushConfig();
      notify('已恢复，可撤销');
    };
  } catch {
    notice('无法识别备份。请确认是完整的 QuestCube JSON，当前数据未替换。');
  }
}
