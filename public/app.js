'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
const paths = {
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
let db = JSON.parse(localStorage.getItem(dataKey) || 'null') || {
  cubes: [],
  jobs: [],
  cfg: { keywords: '实习', types: [], contacts: [], names: [], followed: '', feeds: '', time: '08:00' },
  active: 'demo',
};
const mkCube = (id, name) => ({ id, name, faces: cats.map(() => []), colors: [0, 1, 2, 3, 4, 5] });
const namesFor = (c) => c.layout || cats;
const faceName = (i) => namesFor(current())[i] || '空白面';
const jobNames = (j) => j.labels || Engine.cleanNames(j.types);
const pages = (c) => Math.ceil((c.faces.length - 1) / 5);
function visibleFaces(c) {
  const start = c.page ? c.page * 5 + 1 : 0;
  return [...Array.from({ length: 5 }, (_, k) => start + k).map((i) => (i < c.faces.length ? i : -1)), 5];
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
  save();
  basis = new DOMMatrix();
  home();
}

const monthLabel = (m) => m.replace(/(\d+)-(\d+)/, (_, y, mo) => `${y} 年 ${Number(mo)} 月`);
function monthly(m) {
  let c = db.cubes.find((x) => x.id === m);
  if (!c) {
    c = mkCube(m, monthLabel(m));
    db.cubes.push(c);
  }
  return c;
}
if (!db.cubes.length) {
  const c = mkCube('demo', monthLabel(now));
  demo.forEach((j) => addTo(c, j));
  db.cubes.push(c);
}
monthly(now);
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
  undo = JSON.parse(localStorage.getItem(dataKey + '-undo') || '[]'),
  redo = JSON.parse(localStorage.getItem(dataKey + '-redo') || '[]'),
  online = false,
  status = {},
  hoverFace = -1;
const stage = $('#stage'),
  dialog = $('#dialog'),
  menu = $('#menu');
function save() {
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
  clip = null;
  save();
  pushConfig();
  if (last === db.active && layer === 1 && current().faces[face]) render();
  else home();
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
  if (layer > 0) {
    layer--;
    render();
  }
}
function frame() {
  const c = current();
  $('#top').innerHTML =
    `<div class="line brandline"><button class="brand" data-act="home"><img src="mark.svg" alt="">实习魔方</button><i></i><button class="date" data-act="library">${icon(c.custom ? 'cube' : 'calendar', 17)}${esc(c.name)}${icon('down', 15)}</button></div><div class="line topactions">${c.id === 'demo' ? '<button data-act="settings" class="demo"><b></b>示例数据</button>' : ''}${button('library', '魔方库', 'library', 'surface text')}${button('help', '使用帮助', 'help', 'plain')}</div>`;
  const hints =
    layer === 0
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
            ['pointer', layer === 2 ? '单击格子放大' : '滚动阅读详情'],
            ['back', '单击空白处返回'],
          ];
  $('#bottom').innerHTML =
    `<div class="line tools">${button('settings', '采集与筛选设置', 'gear', 'round')}${button('undo', '撤销', 'undo', 'plain', undo.length ? '' : 'disabled')}${button('redo', '重做', 'redo', 'plain', redo.length ? '' : 'disabled')}</div><div class="hints">${hints.map(([k, s]) => `<span>${icon(k, 16)}${s}</span>`).join('<i></i>')}</div>${button('expand', '切换全屏', 'expand', 'round')}`;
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
  menu.hidden = true;
  frame();
  stage.className = 'level' + layer;
  stage.innerHTML =
    (layer < 2 ? legend() : '') + (layer ? button('back', '返回上一级', 'back', 'round goBack') : '');
  if (!layer) overview();
  else if (layer === 1) board();
  else if (layer === 2) net();
  else expanded();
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
  const str = Object.values(j).join(' ').toLowerCase();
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
      ? `<button class="cell" data-id="${esc(id)}" ${j.demo && current().id !== 'demo' ? 'data-demo="true"' : ''} style="--bg:${color(face, 'main', j)}" title="${esc(j.company + ' · ' + j.city + ' · ' + j.field)}">${label(j)}</button>`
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
        return `<button class="piece ${k}" data-detail="${k}">${
          k === 'main'
            ? label(j)
            : `<b class="water">${wm[k] || ''}</b><strong>${fields[k]}</strong><div>${parts(j[k])
                .slice(0, 3)
                .map(
                  (t) =>
                    `<p>${list ? '• ' : ''}${esc(list && t.length > 11 ? t.slice(0, 10) + '…' : t)}</p>`,
                )
                .join('')}</div>`
        }${list ? icon('expand', 14) : ''}</button>`;
      })
      .join('')}</div>`,
  );
}
function expanded() {
  const j = job(selected);
  stage.insertAdjacentHTML(
    'beforeend',
    `<article class="expanded" style="--light:${color(face, 'light')};--ink:${color(face, 'ink')}">${button('back', '收起', 'close', 'plain')}<small>${esc(j.company)} · ${esc(j.field)} · ${esc(j.city)}</small><h2>${fields[detail]}</h2>${
      detail === 'main'
        ? `<h3>${esc(j.title || faceName(face) + '实习生')} · ${esc(j.pay)}</h3><p>来源 · ${esc(j.source)}</p>${/^https?:\/\//i.test(j.url) ? `<a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">打开原文或岗位链接</a>` : ''}<p>${esc(j.text || '本条为演示数据。')}</p>`
        : `<ul>${parts(j[detail])
            .map((t) => `<li>${esc(t)}</li>`)
            .join('')}</ul>`
    }</article>`,
  );
}
function modal(title, body, extra = '', cls = '') {
  dialog.className = cls;
  dialog.innerHTML = `<div class="modalTitle"><h2>${title}</h2>${extra}${button('close', '关闭', 'close', 'plain')}</div>${body}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
const actions = (saveLabel, act, cancel = 'close') =>
  `<div class="actions">${button(cancel, '取消', '', 'text surface')}${button(act, saveLabel, '', 'text primary')}</div>`;
function library() {
  modal(
    '库',
    `<div class="shelves">${[...db.cubes]
      .sort((a, b) => (a.id === 'demo' ? 1 : b.id === 'demo' ? -1 : b.id.localeCompare(a.id)))
      .map(
        (c) =>
          `<button class="book ${c === current() ? 'chosen' : ''}" data-load="${esc(c.id)}"><div class="mini">${[0, 1, 2].map((f) => `<span style="background:${color(f, 'base', null, c)};transform:${rotations[f]} translateZ(23px)"></span>`).join('')}</div><strong>${esc(c.name)}</strong><small>${c.id === 'demo' ? '示例数据' : c.custom ? '自定义' : '月度'} · ${new Set(c.faces.flat()).size} 个岗位</small></button>`,
      )
      .join('')}</div>`,
    button('create', '新建魔方', 'plus', 'smallPlus'),
    'libraryDialog',
  );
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
  menu.innerHTML = `<div class="menuTitle">${esc(faceName(f))} · 更换面颜色</div><div class="colors">${palette.map(([name, h, s, l], i) => `<button aria-label="${name}" title="${name}" data-color="${i}" style="background:hsl(${h} ${s}% ${l}%)">${current().colors[f] === i ? icon('check', 14) : ''}</button>`).join('')}</div><hr>${id ? button('copy', '复制', 'copy', 'text') + button('cut', '剪切', 'cut', 'text') : ''}${button('paste', '粘贴', 'paste', 'text', clip ? '' : 'disabled')}${button('import', '导入岗位', 'plus', 'text')}${id ? button('delete', '从本面删除', 'delete', 'text danger') : ''}`;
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
    `<div class="guide"><h3>翻转与展开</h3><p>拖动、滚轮或四个箭头翻面。点击色面或左侧分类，搜索本面全部岗位。超过 25 个岗位时，拖动底部滑块，松开后按列对齐。</p><p>点击岗位展开六格，再点某一格放大。点击中间的公司格可以查看来源和原文。单击空白处或按 Esc 逐层返回。</p><h3>整理岗位</h3><p>双击空白处打开魔方库，点加号创建魔方。右键色面换色，右键岗位可以复制、剪切、粘贴或从当前面移除。灰格可导入全站岗位。撤销和重做支持 Ctrl + Z 与 Ctrl + Y。</p><h3>录入与采集</h3><p>齿轮中可以粘贴招聘原文、配置订阅和筛选。示例魔方只用于体验。实际数据按月份建立新魔方，识别不到类别的条目会留在待分类中。</p></div>`,
  );
}
const checks = (a, checked, cls) =>
  `<div class="options">${a.map((s, i) => `<label><input type="checkbox" class="${cls}" value="${esc(cls === 'contact' ? s : i)}" ${checked.includes(cls === 'contact' ? s : i) ? 'checked' : ''}>${esc(s)}</label>`).join('')}</div>`;
const checked = (cls) =>
  $$('.' + cls + ':checked').map((el) => (cls === 'contact' ? el.value : Number(el.value)));
const fieldInput = (name, title, value, placeholder = '', type = 'text') =>
  `<label>${title}<input id="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
function getLinks() {
  return Object.fromEntries($$('.feedURL').map((el) => [el.dataset.source, el.value.trim()]));
}
function linkEditors(links) {
  const listed = [...new Set(Engine.followedNames({ followed: $('#followed').value }))];
  $('#accountCount').textContent = `已识别 ${listed.length} 个 · 每行一个全名`;
  $('#sources').innerHTML =
    listed
      .map(
        (name) =>
          `<label>${esc(name)}<textarea class="feedURL" data-source="${esc(name)}" rows="2" placeholder="每行一条该账号的微信文章、RSS、Atom 或 JSON 地址">${esc(Object.hasOwn(links, name) ? links[name] : '')}</textarea></label>`,
      )
      .join('') || '<p>尚未填写关注清单，公众号采集已暂停。</p>';
}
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
let pendingLinks = [];
function dateSummary(dates) {
  return (dates?.outside ? ` · 超出范围 ${dates.outside} 条` : '') +
    (dates?.undated ? ` · 日期不明 ${dates.undated} 条` : '');
}
function connectionInfo(cfg) {
  const range = Engine.collectionWindow();
  const count = new Set(Engine.followedNames(cfg)).size;
  const feeds = Engine.subscriptions(cfg);
  const single = Engine.articleURLs(cfg.articleLinks).urls;
  const addresses = new Set([...feeds.map(entry => entry.url), ...single]);
  const contacts = cfg.contacts || [];
  const read = (status.reader?.details || []).filter(x => x.kind !== 'public' && contacts.includes(x.source));
  const accounts = (status.reader?.details || []).filter(x => x.kind === 'public');
  const chats = !contacts.length ? '未勾选聊天' : !cfg.autoWeixin ? '聊天补读已暂停' :
    !status.reader ? `已勾选 ${contacts.length} 个聊天，等待检查` : `聊天可读 ${read.length} / ${contacts.length}`;
  const articleState = count ? `关注清单 ${count} 个 · 已保存 ${addresses.size} 条来源地址（含批量文章 ${single.length} 条）` +
    (cfg.accountWindows ? ` · 可读公众号窗口 ${accounts.length} 个` : '') : '公众号清单为空';
  const last = status.last ? `上次整理 ${esc(status.last)} · 新增 ${status.added} 条` + dateSummary(status.dates) +
    (status.excluded ? ` · 来源未匹配 ${status.excluded} 条` : '') +
    (status.errors?.length ? ' · ' + esc(status.errors.join('，')) : '') : '';
  return [online ? `<b>本地服务运行中</b> · ${chats}` : '<b>离线浏览模式</b> · 启动本地服务后可定时整理',
    articleState + (status.files ? ` · 本地文件 ${status.files} 个` : ''), online && last,
    `仅采集最近一个月 · ${range.start} 至 ${range.end}（含当天）`,
    '日期不明的内容会跳过，已归档岗位保留。'].filter(Boolean).join('<br>');
}
function readerInfo(cfg = db.cfg) {
  const r = status.reader;
  if (!online) return '需要打开本地服务';
  if (!status.bridgeInstalled) return '请运行 Install-Bridge.cmd 安装组件';
  if (!cfg.contacts.length && !cfg.accountWindows) return '组件已安装，等待勾选联系人';
  if (!cfg.autoWeixin) return '已暂停自动读取';
  if (!r) return '已保存，等待下一次检查';
  const modes = {
    ocrPages: '已识别多屏', ocrAnchor: '已识别到上次位置', visible: '仅当前画面',
    cutoff: '已回查到一个月前', loaded: '仅已加载消息', history: '已回查到上次位置或列表开头',
  };
  const issues = {
    missing: '未匹配窗口，点下方「选择微信窗口」核对名称', minimized: '请还原最小化的窗口',
    duplicate: '有多个同名窗口，请只保留一个', disabled: '独立窗口识别已关闭',
    unreadable: '窗口已匹配，未读到文字', failed: '窗口识别失败，请重试',
  };
  const info = [esc(r.last) + (r.state === 'offline' ? ' · 等待微信登录' : r.state === 'error' ?
    ' · 读取失败，下次自动重试' : r.checked ? ' · 已完成检查' : ' · 本次没有新候选')];
  const batch = r.lastBatch || (r.checked ? r : null);
  if (batch) info.push(`最近一批 ${esc(batch.last)} · 检查 ${batch.checked} 条 · 新增 ${batch.added} 条` +
    dateSummary(batch.dates) + (batch.skipped ? ` · 未匹配 ${batch.skipped} 条` : '') +
    (batch.duplicates ? ` · 重复 ${batch.duplicates} 条` : '') + (batch.pending ? ` · 待补录 ${batch.pending} 条` : ''));
  const names = [...cfg.contacts, ...(r.details || []).filter(d => d.kind === 'public').map(d => d.source)];
  for (const name of new Set(names)) {
    const item = r.details?.find(d => d.source === name);
    const reason = issues[r.issues?.[name]] || (r.state === 'error' ? '检查失败' : '未读到窗口');
    const detail = item ? `${modes[item.mode] || '可读'} · 候选 ${item.candidates ?? 0} 条` +
      (item.cards ? ` · 画面有 ${item.cards} 张文件卡片，需导入原文件` : '') : reason;
    info.push(`<b>${esc(name)}</b> · ${esc(detail)}`);
  }
  return info.join('<br>');
}
function refreshStatus(cfg = db.cfg) {
  if (!dialog.open || !$('#connectionInfo')) return;
  $('#connectionInfo').innerHTML = connectionInfo(cfg);
  $('#readerInfo').innerHTML = readerInfo(cfg);
  showArticleReport(cfg);
}
async function refreshConnection() {
  const box = $('#connectionInfo');
  try {
    const data = await api('state');
    if (!box?.isConnected) return;
    online = true;
    status = data.status;
    refreshStatus(data.cfg || db.cfg);
  } catch {
    if (box?.isConnected) box.textContent = '暂时无法连接本地服务';
  }
}
async function probeBridge() {
  const label = $('#probeInfo');
  label.textContent = '正在检查微信窗口…';
  try {
    const data = await api('probe', {});
    label.textContent = !data.installed ? '请运行 Install-Bridge.cmd' :
      (data.windows ? (data.lists ? '可访问微信列表' : '使用独立窗口识别') : '等待微信登录') +
      ' · ' + (data.ocr ? '中文识别可用' : '未安装中文识别') + ' · Excel 可用';
    await pull();
  } catch {
    label.textContent = '无法连接读取组件';
  }
}
async function chooseWindows() {
  const box = $('#windowChoices');
  box.textContent = '正在获取微信窗口标题…';
  try {
    const { choices } = await api('windows', {});
    if (!box.isConnected) return;
    const existing = $$('.contact').map(el => el.value);
    const accounts = Engine.followedNames({ followed: $('#followed').value });
    const available = choices.filter(x => !accounts.includes(x.name));
    if (!available.length) {
      box.textContent = '没有找到独立聊天窗口。请在微信里双击目标聊天，再点「选择微信窗口」。';
      return;
    }
    box.innerHTML = '<p>以下为当前窗口标题。勾选需要的聊天，取消旧名称的勾选，再点「保存并立即整理」。</p>';
    for (const { name, duplicate, minimized } of available) {
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = checked('contact').includes(name);
      check.disabled = !!duplicate;
      check.onchange = () => {
        const current = $$('.contact').find(el => el.value === name);
        if (current) current.checked = check.checked;
        else if (check.checked) appendContact(name);
      };
      label.append(check, name + (duplicate ? ' · 同名窗口，请只保留一个' : minimized ? ' · 已最小化' :
        existing.includes(name) ? ' · 已在名单中' : ''));
      box.append(label);
    }
    $('#names').onchange = () => { box.replaceChildren(); };
  } catch {
    box.textContent = '暂时无法获取窗口，请检查本地服务。';
  }
}
function showArticleReport(cfg) {
  const box = $('#articleResult');
  if (!box || box.dataset.busy) return;
  const parsed = Engine.articleURLs($('#articleLinks').value);
  const saved = cfg.articleLinks || '';
  if (parsed.invalid.length || parsed.urls.length > 30) {
    box.textContent = '请使用微信文章内「复制链接」得到的地址，每行一条，最多 30 条。公众号主页不能作为文章导入。';
    return;
  }
  if (parsed.urls.join('\n') !== saved) {
    box.textContent = `已识别 ${parsed.urls.length} 条文章链接，尚未保存。`;
    return;
  }
  const r = status.articleReport;
  if (!r || !saved) {
    box.textContent = saved ? `已保存 ${parsed.urls.length} 条文章链接，等待整理。` : '';
    return;
  }
  box.textContent = `${r.last} · 共 ${r.total} 篇 · 新增 ${r.added} 条岗位 · 重复 ${r.duplicates} 条 · 未匹配 ${r.skipped} 条` +
    dateSummary(r.dates) + (r.guides ? ` · 需另领表格 ${r.guides} 篇` : '') + ` · 清单外 ${r.excluded} 篇 · 读取失败 ${r.failed} 篇`;
  for (const [i, reason] of r.details.entries()) {
    const item = document.createElement('div');
    const link = document.createElement('a');
    link.href = parsed.urls[i];
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = `第 ${i+1} 条原文`;
    item.append(link, ` · ${reason}`);
    box.append(item);
  }
}
async function importArticles() {
  const label = $('#articleResult');
  const button = $('[data-act="importArticles"]');
  if (!$('#articleLinks').value.trim()) return notice('请粘贴微信文章链接');
  if (!await saveCfg(false, false, true)) return;
  const text = db.cfg.articleLinks;
  button.disabled = true;
  label.dataset.busy = '1';
  label.textContent = '链接已保存，正在核对署名和发布日期…';
  try {
    const r = await api('articles', { text });
    status.articleReport = r;
    delete label.dataset.busy;
    if (label.isConnected) showArticleReport(db.cfg);
    await pull();
  } catch {
    delete label.dataset.busy;
    label.textContent = '链接已保存，暂时无法整理，请重试。';
  } finally { button.disabled = false; }
}
async function resolveLink(i) {
  const link = pendingLinks[i]?.url;
  if (!link) return;
  await api('resolve', { link });
  pendingLinks.splice(i, 1);
  $('#pendingLinks').innerHTML = linkList();
}
function linkList() {
  return pendingLinks.length
    ? '<strong>待补录链接</strong>' +
        pendingLinks
          .map(
            (p, i) =>
              `<div><a href="${esc(p.url)}" rel="noopener noreferrer" target="_blank">${esc(p.source)} · ${esc(new URL(p.url).hostname)}</a><button data-resolve="${i}">已处理</button></div><small>${esc(p.reason)}</small>`,
          )
          .join('')
    : '';
}
function settings() {
  const cfg = db.cfg,
    count = db.jobs.filter((j) => !jobNames(j).length).length;
  const names = [...new Set([...cfg.names, ...(status.sources || [])])];
  modal(
    '采集与筛选',
    `<div class="toolbar">${button('manual', '粘贴岗位', 'plus', 'surface text')}${button('pending', `待分类 ${count}`, 'library', 'surface text')}${button('backup', '导出备份', '', 'text surface')}${button('restore', '恢复备份', '', 'text surface')}</div><div id="connectionInfo" class="status" aria-live="polite">${connectionInfo(cfg)}</div>
 <label>我关注的公众号<span class="sub" id="accountCount"></span><textarea id="followed" rows="3" placeholder="每行一个全名，名称中的空格会保留">${esc(cfg.followed)}</textarea></label>
 <p class="note">仅整理清单内账号。持续获取新文章需在下方「每日整理时间与数据源」填写订阅地址。也可导入文章链接或识别独立窗口。</p>
 <details ${cfg.articleLinks ? 'open' : ''}><summary>批量导入公众号文章</summary><textarea id="articleLinks" rows="3" placeholder="在微信文章里复制链接，每行一条，最多 30 条">${esc(cfg.articleLinks)}</textarea><p>保存后每天复查这些文章。单篇链接只对应这篇文章，不能自动发现后续推送。清空链接并保存可停止复查。</p>${button('importArticles','保存设置并筛选文章','plus','surface text',online ? '' : 'disabled')}<div id="articleResult" class="note" role="status"></div></details>
 ${fieldInput('keywords', '公众号搜索关键词', cfg.keywords, '多个词用逗号分隔，留空匹配全部')}
 <label>岗位大类<span class="sub">可直接输入，用逗号分隔</span><input id="categories" value="${esc(Engine.filters(cfg).join('，'))}" placeholder="例如 买方研究，一级市场，咨询"></label><p id="catInfo"></p><div id="catPicks"></div>
 <div class="pair">${fieldInput('cities', '实习城市', cfg.cities, '如 上海，北京')}${fieldInput('companies', '公司名', cfg.companies, '多个公司用逗号分隔')}</div>
 <label>微信联系人 / 群聊<span class="sub">只整理已勾选来源</span></label><div id="names">${checks(names, cfg.contacts, 'contact')}</div><div class="inline"><input id="newContact" placeholder="填写与导入记录一致的来源名">${button('addName', '添加', '', 'text surface')}</div>
 <section class="autoPanel"><label><input type="checkbox" id="autoWeixin" ${cfg.autoWeixin !== false ? 'checked' : ''}> 微信登录后自动尝试补读</label>
 <div id="readerInfo">${readerInfo()}</div>
 ${button('chooseWindows', '选择微信窗口', 'plus', 'text surface', online && status.bridgeInstalled ? '' : 'disabled')}
 <div id="windowChoices"></div>
 <label><input type="checkbox" id="accountWindows" ${cfg.accountWindows ? 'checked' : ''}> 尝试识别与关注清单同名的公众号独立窗口</label>
 <p>只识别窗口中可见的文字。同名窗口可能混淆，只有标题的文章卡片请使用上方的链接导入。</p>
 <label><input type="checkbox" id="windowOCR" ${cfg.windowOCR !== false ? 'checked' : ''}> 识别独立窗口画面</label>
 <label><input type="checkbox" id="scrollWindow" ${cfg.scrollWindow !== false ? 'checked' : ''}> 独立窗口处于后台时尝试向上翻页</label>
 <label><input type="checkbox" id="switchChats" ${cfg.switchChats ? 'checked' : ''}> 允许在微信后台切换聊天，可能标为已读</label>
 <p>服务每分钟检查一次。微信未提供会话列表时，可双击目标聊天打开独立窗口，保持窗口未最小化。画面识别可能遗漏消息，翻页会影响窗口位置。</p>
 ${button('probeBridge', '检测连接', 'refresh', 'text surface', online ? '' : 'disabled')}<div id="probeInfo" role="status"></div></section>
 <div id="pendingLinks">${linkList()}</div>
 <div class="contactActions">${button('pasteChats', '粘贴消息或导入文件', 'paste', 'text surface', online ? '' : 'disabled')}<small>先添加并勾选联系人或群聊</small></div><p class="note">也可把消息存为 inbox 下的「联系人.群名.txt」，同一文件内的岗位用单独一行 --- 分隔。每日仅整理已勾选的来源。</p>
 <details ${Engine.subscriptions(cfg).length ? 'open' : ''}><summary>每日整理时间与数据源</summary>${fieldInput('time', '每日运行时间', cfg.time, '', 'time')}<div id="sources"></div><p>仅整理能匹配关注清单的来源。文章链接仅采集该篇，订阅地址可发现更新。联系人和群聊支持 TXT 和 JSON 文件。服务运行时每日读取文件和订阅。</p></details>
 <div class="actions">${button('sync', '保存并立即整理', 'refresh', 'surface text', online ? '' : 'disabled')}${button('saveCfg', '保存设置', '', 'primary text')}</div>`,
  );
  $('#pendingLinks').onclick = (e) => {
    const ix = e.target.dataset.resolve;
    if (ix !== undefined) resolveLink(+ix);
  };
  categoryEditor();
  $('#articleLinks').oninput = () => showArticleReport(db.cfg);
  showArticleReport(cfg);
  if (online) refreshConnection();
  const links = { ...cfg.links };
  linkEditors(links);
  $('#followed').oninput = () => {
    Object.assign(links, getLinks());
    linkEditors(links);
  };
}
function addName() {
  const el = $('#newContact'),
    name = el.value.trim();
  if (!name) return;
  appendContact(name);
  el.value = '';
}
function appendContact(name) {
  const prev = $$('.contact').map((e) => e.value);
  $('#names').innerHTML = checks([...new Set([...prev, name])], [...checked('contact'), name], 'contact');
}
async function saveCfg(sync, chat = false, stay = false) {
  addName();
  const cfg = {
    contacts: checked('contact'),
    autoWeixin: $('#autoWeixin').checked,
    scrollWindow: $('#scrollWindow').checked,
    switchChats: $('#switchChats').checked,
    windowOCR: $('#windowOCR').checked,
    accountWindows: $('#accountWindows').checked,
    names: $$('.contact').map((x) => x.value),
    types: [],
    categories: Engine.cleanNames($('#categories').value),
  };
  for (const k of ['keywords', 'cities', 'companies', 'time', 'followed']) cfg[k] = $('#' + k).value.trim();
  cfg.time ||= '08:00';
  const articles = Engine.articleURLs($('#articleLinks').value);
  if (articles.invalid.length || articles.urls.length > 30)
    return notice('请检查文章链接，每行一条，最多 30 条。公众号主页不能作为文章导入。');
  if (articles.urls.length && !Engine.followedNames(cfg).length) {
    if (stay || articles.urls.join('\n') !== db.cfg.articleLinks) return notice('请先填写关注的公众号全名');
  }
  cfg.articleLinks = articles.urls.join('\n');
  cfg.links = getLinks();
  cfg.feeds = '';
  if (Engine.subscriptions(cfg).some((x) => !/^https?:\/\//i.test(x.url)))
    return notice('请填写有效的 HTTP 或 HTTPS 订阅地址');
  if (chat && !cfg.contacts.length) return notice('请先添加并勾选联系人或群聊');
  if (stay && !online) return notice('本地服务未连接');
  change(() => (db.cfg = cfg));
  if (online && !(await pushConfig())) return;
  if (stay) {
    $('#articleLinks').value = cfg.articleLinks;
    delete status.articleReport;
    refreshStatus(cfg);
    return true;
  }
  dialog.close();
  if (chat) {
    chatForm();
    return;
  }
  if (sync) {
    notify('正在整理…');
    await pull(true);
  } else {
    notify(articles.urls.length ? `已保存 ${articles.urls.length} 条文章链接，等待整理` : '已保存设置');
    if (online && cfg.autoWeixin && (cfg.contacts.length || cfg.accountWindows)) {
      try {
        await api('scan', {});
        await pull();
      } catch {
        notify('微信读取未完成，稍后自动重试');
      }
    }
  }
}
function chatForm() {
  const range = Engine.collectionWindow();
  modal(
    '粘贴消息或导入文件',
    `<label>消息来自<select id="chatSource">${db.cfg.contacts.map((n) => `<option>${esc(n)}</option>`).join('')}</select></label>
 <label>消息日期<span class="sub">仅为缺少日期的消息、表格行和海报补充</span><input type="date" id="messageDate" min="${range.start}" max="${range.end}"></label>
 <label>Excel / CSV / 招聘海报<input type="file" id="attachment" accept=".xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,.bmp" multiple></label>
 <label>招聘消息或链接<textarea id="chatText" rows="8" placeholder="粘贴一份招聘消息&#10;---&#10;再粘贴下一份招聘消息"></textarea></label>
 <p>一行 --- 分隔多个岗位，可逐条写明发布日期。只收最近一个月，日期不明会跳过。公众号文章按原文日期筛选。在线表格可导出后上传，每个文件最多 8 MB。</p>${actions('筛选并入库', 'saveChats', 'settings')}`,
  );
  $('#chatText').focus();
}
async function saveChats() {
  const source = $('#chatSource').value,
    text = $('#chatText').value.trim();
  const files = [...$('#attachment').files];
  const messageDate = $('#messageDate').value;
  if (!$('#messageDate').reportValidity()) return;
  if (!text && !files.length) return notice('请粘贴消息或选择文件');
  if (files.some((f) => f.size > 8388608)) return notice('单个文件不能超过 8 MB');
  if (new TextEncoder().encode(text).length > 115000) return notice('本次内容过长，请分批导入');
  const btn = $('[data-act="saveChats"]');
  btn.disabled = true;
  try {
    const r = text
      ? await api('contact', { source, text, messageDate })
      : { added: 0, duplicates: 0, skipped: 0, pending: 0, dates: { outside: 0, undated: 0 } };
    let failures = [];
    for (const file of files) {
      try {
        btn.textContent = '正在读取…';
        const data = await new Promise((ok, fail) => {
          const reader = new FileReader();
          reader.onload = () => ok(reader.result.split(',')[1]);
          reader.onerror = fail;
          reader.readAsDataURL(file);
        });
        const result = await api('attachment', {
          source,
          messageDate,
          ext: file.name.split('.').pop().toLowerCase(),
          data,
        });
        for (const k of ['outside', 'undated']) r.dates[k] += result.dates[k];
        for (const k of ['added', 'duplicates', 'skipped', 'pending']) r[k] += result[k] || 0;
      } catch {
        failures.push(file.name);
      }
    }
    if (failures.length) {
      btn.disabled = false;
      btn.textContent = '重试';
      await pull();
      return notice(
        '已新增 ' + r.added + ' 条，以下文件未读到内容，请检查表头或清晰度：' + failures.join('、'),
      );
    }
    dialog.close();
    await pull();
    notify(
      `新增 ${r.added} 条 · 重复 ${r.duplicates} 条 · 未匹配 ${r.skipped} 条` + dateSummary(r.dates) +
        (r.pending ? ` · ${r.pending} 个链接待补录` : ''),
    );
  } catch {
    btn.disabled = false;
    notice('未能保存，请检查本地服务和联系人勾选状态');
  }
}
function manual() {
  modal(
    '录入岗位',
    `<label>招聘原文<textarea rows="8" id="raw" placeholder="粘贴公众号或聊天中的一份岗位信息。支持公司、岗位、方向、城市、薪资等分行填写。"></textarea></label><p>下一步可以核对和修改自动提取的内容。手动录入不受自动筛选限制。</p>${actions('提取信息', 'extract', 'settings')}`,
  );
  $('#raw').focus();
}
function review(j) {
  const available = Engine.layout(db.cfg).filter((name, i) => i !== 5 && name);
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
      arrange(c, Engine.layout(db.cfg));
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
function backup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }));
  a.download = 'InternCube-' + Engine.month() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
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
  if (!online) return false;
  try {
    await api('settings', db.cfg);
    return true;
  } catch {
    notify('设置已保存到浏览器，未同步至服务');
    return false;
  }
}
async function pull(run = false) {
  if (!location.protocol.startsWith('http')) return;
  try {
    const data = await api(run ? 'collect' : 'state', run ? {} : undefined);
    online = true;
    status = data.status;
    pendingLinks = data.pendingLinks || [];
    if (data.cfg && !dialog.open) db.cfg = data.cfg;
    refreshStatus(data.cfg || db.cfg);
    const seen = new Set(db.jobs.map((j) => j.id));
    const fresh = data.jobs.filter((j) => !seen.has(j.id));
    const groupNames = status.layout || Engine.layout(db.cfg);
    const target = status.month || Engine.month();
    let rearranged = false;
    if (status.layout && (db.lastLayout !== JSON.stringify([target, groupNames]) || run)) {
      rearranged = arrange(monthly(target), groupNames);
      db.lastLayout = JSON.stringify([target, groupNames]);
    }
    for (const j of fresh) {
      const c = monthly(j.month);
      if (!c.layout && !c.faces.flat().length) arrange(c, groupNames);
      if (!Engine.destinations(j, namesFor(c)).length && jobNames(j).length) {
        const missing = jobNames(j).filter((t) => !namesFor(c).includes(t));
        if (missing.length) arrange(c, Engine.layout({ categories: [...namesFor(c), ...missing] }));
      }
      db.jobs.push(j);
      addTo(c, j);
    }
    if (fresh.length) {
      undo = [];
      redo = [];
    }
    const opening = fresh.find((j) => jobNames(j).length);
    if (current().id === 'demo' && (opening || (run && Engine.filters(db.cfg).length))) {
      db.active = opening?.month || target;
      layer = 0;
      rearranged = true;
    }
    if (rearranged) {
      clip = null;
      layer = 0;
      basis = new DOMMatrix();
    }
    if (
      !dialog.open &&
      (fresh.length || rearranged) &&
      (!layer || (layer === 1 && document.activeElement !== $('#search')))
    )
      render();
    monthly(Engine.month());
    save();
    if (run || fresh.length)
      notify(
        `新增 ${fresh.length} 条岗位` + (run && status.articleReport ? ` · 已检查 ${status.articleReport.total} 篇文章，详情见批量导入` : '') +
          (run &&
          status.reader &&
          db.cfg.autoWeixin &&
          ['limited', 'offline', 'error', 'partial'].includes(status.reader.state)
            ? '，微信仍有未读取的聊天，请查看设置'
            : status.errors.length
              ? '，有来源读取失败，请查看设置'
              : !Engine.followedNames(db.cfg).length
                ? db.cfg.contacts?.length
                  ? ''
                  : '，公众号清单为空，已暂停公众号采集'
                : status.excluded
                  ? '，已跳过清单外或未知来源 ' + status.excluded + ' 条'
                  : status.files || db.cfg.articleLinks || Engine.subscriptions(db.cfg).length || db.cfg.contacts.length || db.cfg.accountWindows
                    ? ''
                    : '，请添加订阅地址或导入文章链接'),
      );
  } catch {
    online = false;
    refreshStatus();
    if (run) notify('整理失败，请检查本地服务');
  }
}
const commands = {
  prevGroup: () => changePage(-1),
  nextGroup: () => changePage(1),
  home,
  back: goBack,
  library,
  create,
  createSave,
  help,
  settings,
  manual,
  pending,
  backup,
  restore,
  addName,
  saveChats,
  pasteChats: () => saveCfg(false, true),
  probeBridge,
  chooseWindows,
  importArticles,
  close: () => dialog.close(),
  saveCfg: () => saveCfg(false),
  sync: () => saveCfg(true),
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
document.addEventListener('click', (e) => {
  if (Date.now() < blockClick) return;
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
  const { act, face: f, id, detail: k, color: p, load, review: r, empty } = b.dataset;
  if (act) commands[act]?.();
  else if (f != null) openFace(+f);
  else if (id) {
    selected = id;
    layer = 2;
    render();
  } else if (empty != null) importer();
  else if (k) {
    detail = k;
    layer = 3;
    render();
  } else if (p != null) change(() => (current().colors[context.f] = +p));
  else if (load) {
    db.active = load;
    save();
    dialog.close();
    basis = new DOMMatrix();
    home();
  } else if (r) review(job(r));
});
document.addEventListener('dblclick', (e) => {
  if (!dialog.open && !e.target.closest('button,header,footer,aside,.board,article,#menu')) library();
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
pull();
setInterval(() => {
  if ((!dialog.open || $('#connectionInfo')) && !document.hidden) pull();
}, 60000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) pull();
});

function restore() {
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.onchange = async () => {
    try {
      const backup = JSON.parse(await picker.files[0].text());
      const ids = new Set([...demo, ...backup.jobs].map((j) => j.id));
      if (
        !backup.cubes.length ||
        !backup.cubes.some((c) => c.id === backup.active) ||
        !backup.cubes.every(
          (c) =>
            c.faces.length >= 6 &&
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
            typeof j.id === 'string',
        )
      )
        throw Error();
      modal(
        '恢复魔方备份',
        `<p>将当前浏览器中的魔方和岗位替换为备份中的 ${backup.cubes.length} 个魔方和 ${backup.jobs.length} 条正式岗位。当前采集设置会保留，本地服务已有的岗位会在下次同步时合并。</p>${actions('恢复备份', 'confirmRestore', 'settings')}`,
      );
      $('[data-act=confirmRestore]').onclick = () => {
        dialog.close();
        layer = 0;
        clip = null;
        change(() => {
          db.cubes = backup.cubes;
          db.jobs = backup.jobs;
          db.active = backup.active;
          monthly(Engine.month());
        });
        notify('已恢复，可撤销');
      };
    } catch {
      notice('无法识别这份魔方备份');
    }
  };
  picker.click();
}
