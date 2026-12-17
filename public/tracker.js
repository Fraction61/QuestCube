'use strict';
// Each job owns one timeline, independent of how many faces reference it.
const Tracker = (() => {
  const stages = {none:'未跟进', saved:'想投', applied:'已投递', test:'笔试', interview:'面试',
    offer:'已获 Offer', rejected:'未通过', withdrawn:'已放弃'};
  const finished = stage => ['offer','rejected','withdrawn'].includes(stage);
  const day = (date = new Date()) => [date.getFullYear(),date.getMonth()+1,date.getDate()]
    .map(n => String(n).padStart(2,'0')).join('-');
  const valid = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
    const d = new Date(value + 'T12:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0,10) === value;
  };
  const stageOf = value => typeof value === 'string' && Object.hasOwn(stages,value) ? value : 'none';
  function read(job) {
    const t = job.progress || {};
    const stage = stageOf(t.stage);
    const due = stage !== 'none' && !finished(stage) && valid(t.due) ? t.due : '';
    const note = typeof t.note === 'string' ? t.note : '';
    const history = Array.isArray(t.history) ? t.history.filter(h =>
      h && valid(h.day) && stageOf(h.stage) === h.stage && h.stage !== 'none').slice(-60) : [];
    return {stage,due,note,history};
  }
  function update(job, stage, due, note, today = day()) {
    if (stageOf(stage) !== stage || !valid(today)) throw Error('stage');
    if (stage === 'none') return null;
    if (finished(stage)) due = '';
    if (due && !valid(due)) throw Error('date');
    const old = read(job);
    const history = old.history;
    if (stage !== old.stage) history.push({stage,day:today});
    return {stage,due,note:note.trim(),history:history.slice(-60)};
  }
  function rows(jobs, today = day()) {
    return jobs.filter(j => !j.demo).map(job => {
      const p = read(job);
      const urgent = Boolean(p.due && p.due <= today);
      const group = urgent ? 0 : p.due ? 1 : p.stage === 'none' ? 3 : finished(p.stage) ? 4 : 2;
      return {job,...p,group,urgent};
    }).sort((a,b) => a.group-b.group || a.due.localeCompare(b.due) ||
      (b.history.at(-1)?.day || '').localeCompare(a.history.at(-1)?.day || ''));
  }
  const filters = {all:'全部岗位', due:'今天待办', saved:'想投', pending:'投递中', offer:'已获 Offer', closed:'已结束'};
  function includes(row, filter) {
    if (filter === 'all') return true;
    if (filter === 'due') return row.urgent;
    if (filter === 'pending') return ['applied','test','interview'].includes(row.stage);
    if (filter === 'closed') return ['withdrawn','rejected'].includes(row.stage);
    return row.stage === filter;
  }
  function search(rows,filter,term) {
    const words = term.trim().toLowerCase().split(/\s+/);
    return rows.filter(row => {
      if (!includes(row,filter)) return false;
      const j = row.job;
      const text = [j.company,j.title,j.city,j.field,stages[row.stage],row.note].join(' ').toLowerCase();
      return words.every(w => text.includes(w));
    });
  }
  function footer(jobs, currentJob) {
    const today = day();
    const due = jobs.reduce((n,j) => {
      const date = j.progress?.due;
      return date && date <= today && !j.demo && read(j).due ? n+1 : n;
    },0);
    const one = currentJob && !currentJob.demo;
    const label = one ? (currentJob.progress ? stages[read(currentJob).stage] : '记录进度') : '投递跟进';
    return `<button data-act="${one ? 'trackOne' : 'tracker'}" class="surface progressButton">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="17" rx="3"/><path d="M8 2v4m8-4v4M4 9h16M9 15l2 2 4-4"/></svg>${label}${!one && due ? `<b aria-label="${due} 项待办">${due}</b>` : ''}</button>`;
  }
  return {stages,filters,finished,day,read,update,rows,search,includes,footer};
})();
if (typeof module === 'object') module.exports = Tracker;

function progressList(view = {filter:'all',term:'',scroll:0}) {
  const today = Tracker.day();
  const rows = Tracker.rows(db.jobs,today);
  const count = k => rows.filter(r=>Tracker.includes(r,k)).length;
  const tabs = Object.entries(Tracker.filters).map(([k,label]) =>
    `<button data-scope="${k}" aria-pressed="${view.filter===k}">${label} <b>${count(k)}</b></button>`).join('');
  const reminder = count('due') ? `今天和之前有 ${count('due')} 项待办，已按跟进日期排序。` :
    '点选岗位记录投递进度，安排下一次跟进。';
  modal('投递跟进', rows.length ? `
    <div class="progressBar"><span>${reminder}</span><small>${window.account?.active ? '账号空间' : '本机游客空间'}</small></div>
    <div class="progressTabs">${tabs}</div>
    <div class="progressSearch">${icon('search',18)}<input type="search" id="trackSearch" aria-label="搜索投递记录" placeholder="公司、岗位、城市或备注" value="${esc(view.term)}"><span id="trackCount" role="status"></span></div>
    <div id="trackList"></div>` :
    `<div class="progressEmpty">${icon('calendar',36)}<h3>从第一份想投的岗位开始</h3>
      <p>导入表格或粘贴岗位，就能标记想投、记录面试和查看待办。示例岗位不计入统计。</p>
      <div>${button('manual','粘贴岗位','plus','surface text')}${button('excel','导入 Excel','sheet','primary text')}</div></div>`,
    '', 'progressDialog');
  if (!rows.length) return;
  const list = $('#trackList'), field = $('#trackSearch');
  function draw() {
    const result = Tracker.search(rows,view.filter,view.term);
    $('#trackCount').textContent = result.length + ' 条';
    list.innerHTML = result.map(r => {
      const j = r.job;
      const label = r.due.slice(0,4) === today.slice(0,4) ? r.due.slice(5).replace('-','/') : r.due;
      const due = !r.due ? '' : r.due === today ? '今天' : (r.urgent ? '已逾期 · ' : '') + label;
      return `<button class="progressItem" data-job-key="${esc(j.id)}">
        <span class="progressLead"><strong>${esc(j.company || '公司待确认')}</strong>
        <small>${esc([j.title || j.field, j.city].filter(Boolean).join(' · '))}</small>
        ${r.note ? `<small class="progressMemo">${esc(r.note)}</small>` : ''}</span>
        <span class="progressState"><b data-step="${r.stage}">${Tracker.stages[r.stage]}</b>
        ${due ? `<small class="${r.urgent ? 'urgent' : ''}" title="${r.due}">${due}</small>` : ''}</span>${icon('right',16)}</button>`;
    }).join('') || `<div class="progressEmpty"><h3>${view.term ? '没有匹配的岗位' : view.filter === 'due' ? '今天的待办都处理好了' : '这个阶段还没有岗位'}</h3><button class="surface" id="allRecords">查看全部岗位</button></div>`;
    if ($('#allRecords')) $('#allRecords').onclick = () => progressList();
    list.scrollTop = view.scroll;
  }
  field.oninput = () => { view.term = field.value; view.scroll = 0; draw(); };
  $('.progressTabs').onclick = e => {
    const tab = e.target.closest('[data-scope]');
    if (!tab) return;
    view.filter = tab.dataset.scope;
    view.scroll = 0;
    for (const b of $$('[data-scope]')) b.setAttribute('aria-pressed',String(b===tab));
    draw();
  };
  list.onclick = e => {
    const row = e.target.closest('[data-job-key]');
    if (!row) return;
    view.scroll = list.scrollTop;
    progressEdit(row.dataset.jobKey,view);
  };
  draw();
}

function progressEdit(id, view) {
  const j = db.jobs.find(j => j.id === id);
  if (!j || j.demo) return progressList();
  const info = Tracker.read(j);
  const selection = info.stage === 'none' ? 'saved' : info.stage;
  const steps = Object.entries(Tracker.stages).filter(([key]) => key !== 'none').map(([key,name]) =>
    `<option value="${key}" ${key===selection ? 'selected' : ''}>${name}</option>`).join('');
  const history = info.history.slice().reverse().map(h =>
    `<li><time>${h.day}</time>${Tracker.stages[h.stage]}</li>`).join('');
  const links = Engine.applicationContacts(j).map(item=>contactLink(item)).join('<br>');
  const details = [j.pay, j.attendance, j.duties, j.skills].filter(Boolean).map(esc).join('\n');
  modal('记录进度', `<div class="progressIdentity"><strong>${esc(j.company)}</strong>
    <p>${esc([j.title || j.field,j.city].filter(Boolean).join(' · '))}</p>
    ${links ? `<div class="progressContact">${links}</div>` : ''}
    ${details ? `<details><summary>岗位详情</summary><p style="white-space:pre-line">${details}</p></details>` : ''}</div>
    <form id="progressForm">
      <label>当前阶段<select name="stage">${steps}</select></label>
      <div id="followBox"><label>下次跟进日期<input name="due" type="date" min="1000-01-01" max="9999-12-31" value="${info.due}"></label>
      <div class="dateShortcuts"><button type="button" data-days="0">今天</button><button type="button" data-days="1">明天</button><button type="button" data-days="7">一周后</button><button type="button" data-days="">清除日期</button></div></div>
      <label>跟进备注<textarea rows="3" name="note" maxlength="1500" placeholder="例如，周五前补交作品集">${esc(info.note)}</textarea></label>
      <p class="progressHint">${window.account?.active ? '进度和备注会同步到你的账号。' : '进度和备注保存在当前浏览器。'}待办仅在站内显示。记录阶段不会替你投递。</p>
      ${history ? `<details><summary>阶段记录 · ${info.history.length}</summary><ol class="progressHistory">${history}</ol></details>` : ''}
      ${j.progress ? '<details class="forgetProgress"><summary>清除跟进记录</summary><p>清除本岗位的进度、日期、备注和阶段记录，保留岗位。</p><button type="button" class="surface" id="clearTrack">确认清除</button></details>' : ''}
      <div class="actions"><button type="button" id="returnList" class="surface">${view ? '返回列表' : '全部岗位'}</button><button type="submit" class="primary">保存进度</button></div>
    </form>`,'','progressEditor');
  const form = $('#progressForm'), fields = form.elements;
  function toggleDue() {
    $('#followBox').hidden = Tracker.finished(fields.stage.value);
    fields.due.disabled = $('#followBox').hidden;
  }
  fields.stage.onchange = toggleDue;
  toggleDue();
  $('.dateShortcuts').onclick = e => {
    const days = e.target.dataset.days;
    if (days === undefined) return;
    const date = new Date();
    date.setDate(date.getDate()+Number(days));
    fields.due.value = days === '' ? '' : Tracker.day(date);
  };
  $('#returnList').onclick = () => progressList(view);
  function commit(next) {
    if (!db.jobs.includes(j)) return notice('岗位已更新，请重新打开后操作。');
    if (next && JSON.stringify(next) === JSON.stringify(info)) return finish();
    if (window.account?.writeBlocked || (!window.account?.active && guestReadFailed))
      return notice('当前页面无法保存，请先复制备注，再检查同步状态或刷新页面。');
    change(() => { if (next) j.progress = next; else delete j.progress; });
    finish();
  }
  function finish() {
    if (view) progressList(view);
    else dialog.close();
  }
  if ($('#clearTrack')) $('#clearTrack').onclick = () => commit(null);
  form.onsubmit = e => {
    e.preventDefault();
    const next = Tracker.update(j,fields.stage.value,fields.due.value,fields.note.value);
    commit(next);
  };
}
