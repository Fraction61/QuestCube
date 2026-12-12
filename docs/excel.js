'use strict';
async function openExcel(dropped = []) {
  await startup;
  const range = Engine.collectionWindow();
  const initial = dialog.open && $('#categories') ? formConfig() : db.cfg;
  const warning = location.hostname.endsWith('github.io') ? '' : !online ? '请用 Start.cmd 打开本地网站以读取表格。' :
    !excelReady ? '请运行 Install-Bridge.cmd 安装表格组件，再刷新网页。' : '';
  modal('导入 Excel', `
    <button id="dropFile" ${warning ? 'disabled' : ''}>${icon('sheet',30)}<strong>选择表格或拖到这里</strong>
      <span>支持多个 .xlsx、.xls 或 .csv 文件，每个不超过 8 MB</span></button>
    <input type="file" id="workbooks" hidden multiple accept=".xlsx,.xls,.csv">
    <div class="importNote">发布版在浏览器本地读取表格，不会上传文件。请使用带有公司、岗位、城市等表头的表格。</div>
    <div id="fileInfo" role="status">${warning}</div>
    <div class="dateLine"><div><b>最近一个月</b><small>${range.start} 至 ${range.end}</small></div>
    <label>补填空缺的发布日期<input type="date" id="fallbackDate" min="${range.start}" max="${range.end}"></label></div>
    <details class="excelFilters"><summary id="activeFilters"></summary>${filterControls(initial)}</details>
    <div id="previewStats" role="status"></div><div id="previewTable"></div>
    <div class="actions">${button('close','取消','','surface text')}<button id="commitExcel" class="primary text" disabled>确认导入</button></div>`, '', 'excelDialog');
  categoryEditor();
  const picker = $('#workbooks'), box = $('#dropFile'), info = $('#fileInfo'), summary = $('#previewStats'),
    table = $('#previewTable'), confirm = $('#commitExcel'), fallback = $('#fallbackDate');
  const excluded = new Set();
  let rows = [], preview = [], page = 0, loading = false;
  const pageSize = 50;
  function selectedJobs() {
    return preview.filter((r,i) => !r.reason && !excluded.has(i)).map(r => r.job);
  }
  function stats() {
    const count = selectedJobs().length;
    const reasons = new Map();
    for (const { reason } of preview) if (reason) reasons.set(reason,(reasons.get(reason)||0)+1);
    summary.textContent = rows.length ? [`识别 ${rows.length} 个岗位`,`已选 ${count} 条`,
      ...[...reasons].map(([name,n])=>`${name} ${n}`)].join(' · ') : '';
    confirm.disabled = !count || loading || !fallback.validity.valid;
    confirm.textContent = count ? `导入 ${count} 条岗位` : '确认导入';
  }
  function draw() {
    stats();
    if (!rows.length) { table.innerHTML = ''; return; }
    const begin = page * pageSize, end = Math.min(begin + pageSize, preview.length);
    const pages = Math.ceil(preview.length / pageSize);
    table.innerHTML = `<div class="excelScroll"><table><thead><tr><th><input id="allRows" type="checkbox" aria-label="全选可导入岗位"></th><th>公司 / 岗位</th><th>城市 / 薪资</th><th>日期</th><th>分类 / 跳过原因</th></tr></thead><tbody>${preview.slice(begin,end).map(({job:j,reason,line},i)=>
      `<tr class="${reason ? 'skipped' : ''}"><td><input type="checkbox" aria-label="选择第 ${line} 行" data-row="${begin+i}" ${reason ? 'disabled' : excluded.has(begin+i) ? '' : 'checked'}></td>
        <td><b>${esc(j.company)}</b>${j.highlight ? ` <mark>${esc(j.highlight)}</mark>` : ''}<small>${esc(j.title)}</small><small>${esc(j.source)}</small></td>
        <td>${esc(j.city)}<small>${esc(j.pay)}</small></td><td>${esc(j.date || '缺少日期')}<small>${esc(j.dateSource || (j.date ? '发布日期' : ''))}</small></td>
        <td>${esc(reason || j.labels.join('、') || '待分类')}</td></tr>`).join('')}</tbody></table></div>` +
      (pages>1 ? `<div class="pageBar"><button id="pagePrev" ${page===0?'disabled':''}>上一页</button>${page+1} / ${pages}<button id="pageNext" ${page+1>=pages?'disabled':''}>下一页</button></div>` : '');
    const all = $('#allRows');
    const updateAll = () => {
      const count = selectedJobs().length, total = preview.filter(r => !r.reason).length;
      all.disabled = !total;
      all.checked = !!total && total === count;
      all.indeterminate = !!count && count !== total;
    };
    updateAll();
    all.onchange = () => {
      preview.forEach((r,i) => { if (!r.reason) all.checked ? excluded.delete(i) : excluded.add(i); });
      draw();
    };
    for (const input of $$('[data-row]')) input.onchange = () => {
      input.checked ? excluded.delete(+input.dataset.row) : excluded.add(+input.dataset.row);
      stats(); updateAll();
    };
    if (pages>1) {
      $('#pagePrev').onclick = () => { page--; draw(); };
      $('#pageNext').onclick = () => { page++; draw(); };
    }
  }
  function refresh() {
    const cfg = formConfig();
    $('#activeFilters').textContent = '筛选条件 · ' + [cfg.categories.join('、'), cfg.cities, cfg.companies].filter(Boolean).join(' / ');
    if (!cfg.categories.length && !cfg.cities && !cfg.companies) $('#activeFilters').textContent = '筛选条件 · 全部岗位';
    preview = Engine.preview(rows,cfg,db.jobs,fallback.value,range);
    page = 0;
    draw();
  }
  async function load(files) {
    if (!files.length || warning || loading) return;
    loading = true;
    box.disabled = true;
    rows = [];
    excluded.clear();
    refresh();
    const notes = [];
    for (const file of files) {
      if (!box.isConnected) return;
      info.textContent = `正在识别 ${file.name}…`;
      const ext = file.name.split('.').pop().toLowerCase();
      try {
        if (!['xlsx','xls','csv'].includes(ext)) throw Error('格式不支持');
        if (file.size>8388608) throw Error('文件超过 8 MB，请拆分后导入');
        const result = location.hostname.endsWith('github.io')
          ? await parsePagesWorkbook(file)
          : await (async () => { const res = await fetch('/api/excel?ext='+ext, {method:'POST', headers:{'Content-Type':'application/octet-stream'}, body:file}); const data = await res.json(); if (!res.ok) throw Error(data.error || '读取失败'); return data; })();
        for (const sheet of result.sheets) {
          const name = file.name+' · '+sheet.name;
          const detail = !sheet.columns.length ? '未识别到公司或岗位列，请核对表头' : !sheet.rows.length ? '未找到数据行' : `${sheet.blocks || sheet.rows.length} 条记录 · ${sheet.rows.length} 个岗位${sheet.digestDate ? ' · 汇总日期 ' + sheet.digestDate : ''}`;
          notes.push(`${name}　${detail}`);
          for (const r of sheet.rows) rows.push({...r, source:`${name} · 第 ${r.line} 行`});
        }
        if (!result.sheets.length) notes.push(file.name+' · 没有可见工作表');
      } catch (e) { notes.push(file.name+' · '+e.message); }
    }
    if (!box.isConnected) return;
    loading = false;
    box.disabled = false;
    info.textContent = notes.join('\n');
    refresh();
  }
  confirm.onclick = async () => {
    if (loading || !fallback.reportValidity()) return;
    const cfg = formConfig();
    preview = Engine.preview(rows,cfg,db.jobs,fallback.value);
    const jobs = selectedJobs();
    if (!jobs.length) return refresh();
    if (importJobs(jobs, cfg)) await pushConfig();
  };
  picker.onchange = () => { load([...picker.files]); picker.value=''; };
  box.onclick = () => picker.click();
  box.ondragover = event => { event.preventDefault(); box.classList.add('dragging'); };
  box.ondragleave = () => box.classList.remove('dragging');
  dialog.ondrop = event => {
    event.preventDefault(); box.classList.remove('dragging');
    if (box.isConnected) load([...event.dataTransfer.files]);
  };
  dialog.addEventListener('close',()=>{dialog.ondrop=null;},{once:true});
  for (const el of [fallback,$('#categories'),$('#cities'),$('#companies')]) el.addEventListener('input',refresh);
  $('#catPicks').addEventListener('click',refresh);
  refresh();
  if (dropped.length) await load(dropped);
}
document.addEventListener('dragover',event=>{if(event.dataTransfer.types.includes('Files')) event.preventDefault();});
document.addEventListener('drop',event=>{
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  if (!dialog.open) openExcel([...event.dataTransfer.files]);
});

function importJobs(jobs, cfg) {
  const snapshot = JSON.stringify(db);
  const groups = new Map();
  for (const j of jobs) {
    j.id = crypto.randomUUID();
    if (!groups.has(j.month)) groups.set(j.month, []);
    groups.get(j.month).push(j);
  }
  for (const [month, batch] of groups) {
    const cube = monthly(month);
    arrange(cube, monthLayout(month, cfg, batch));
    for (const j of batch) addTo(cube,j);
  }
  db.jobs = [...jobs,...db.jobs];
  db.cfg = cfg;
  db.active = [...groups.keys()].sort().at(-1);
  current().page = 0;
  // Avoid committing a batch that cannot be saved in this browser.
  try {
    localStorage.removeItem(dataKey+'-undo');
    localStorage.removeItem(dataKey+'-redo');
    localStorage.setItem(dataKey,JSON.stringify(db));
  } catch {
    db = JSON.parse(snapshot);
    return notice('浏览器空间不足，请先导出备份或减少本次勾选的岗位');
  }
  undo.push(snapshot);
  if (undo.length > 30) undo.shift();
  redo = [];
  if (dialog.open) dialog.close();
  layer = 0; clip = null; query = ''; offset = 0; basis = new DOMMatrix();
  save(); render();
  const pending = jobs.filter(j=>!j.labels.length).length;
  notify(`已导入 ${jobs.length} 条 · ${groups.size} 个月度魔方`+(pending?` · ${pending} 条待分类`:'')+' · 可撤销');
  return true;
}

// Apply a locally prepared batch once per browser, including across reloads after Undo.
startup.then(batch => {
  if (!batch?.id || !batch.rows?.length) return;
  const key = dataKey + '-import-' + batch.id;
  if (localStorage.getItem(key)) return;
  const jobs = Engine.preview(batch.rows, db.cfg, db.jobs, '').filter(r => !r.reason).map(r => r.job);
  if (!jobs.length || importJobs(jobs, db.cfg)) localStorage.setItem(key, '1');
});
