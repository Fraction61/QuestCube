'use strict';
// Public copies use a strict field list. Never serialize the source job or its private tracking data.
const FeedKit = (() => {
  const fields={company:'公司',title:'岗位',city:'城市',pay:'薪资',field:'方向',skills:'技能要求',
    duties:'岗位职责',experience:'经验与院校',attendance:'到岗要求',exam:'招聘流程',application:'投递方式',date:'发布日期',until:'截止日期'};
  function copy(raw, key = crypto.randomUUID()) {
    const out={key};
    for(const name of Object.keys(fields)) out[name]=String(raw[name] ?? '').trim();
    if (!out.title) out.title=out.field;
    return out;
  }
  function fromJob(j,engine) {
    const out=copy(j);
    out.until='';
    out.application=[...new Set([out.application,...engine.applicationContacts({
      application:out.application, email:j.email,
      url:j.kind==='excel' && j.url && String(j.text||'').includes(j.url) ? '' : j.url
    }).map(x=>x.value)])]
      .filter(Boolean).filter((x,i)=>!i||!out.application.includes(x)).join('\n');
    return out;
  }
  function privateCopy(feed,post,engine) {
    const base=copy(post,post.key);
    const {types,labels}=engine.parse({...base,role:base.title,text:base.duties});
    return {types,labels,...base,id:crypto.randomUUID(),text:'',kind:'subscription',
      month:engine.month(),source:feed.org+' · '+feed.title,originFeed:feed.id,originKey:post.key};
  }
  function inDate(post,now=new Date()) {
    const day=new Date(now.getTime()+8*3600000).toISOString().slice(0,10);
    return !post.until || post.until>=day;
  }
  function report(jobs,today) {
    const start=new Date(today+'T12:00:00Z');
    start.setUTCDate(start.getUTCDate()-6);
    const first=start.toISOString().slice(0,10);
    const counts={applied:0,test:0,interview:0,offer:0};
    for(const job of jobs) {
      if (job.demo || !Array.isArray(job.progress?.history)) continue;
      const done=new Set(job.progress.history.filter(h=>h && h.day>=first && h.day<=today).map(h=>h.stage));
      for(const k of Object.keys(counts)) if(done.has(k)) counts[k]++;
    }
    return {first,counts};
  }
  function calendar(rows,now) {
    const stamp=now.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
    function escape(s) {return String(s).replace(/\\/g,'\\\\').replace(/[\r\n]+/g,'\\n').replace(/[,;]/g,'\\$&');}
    function fold(line) {
      let result='',len=0;
      for(const ch of line) {
        const n=new TextEncoder().encode(ch).length;
        if(len+n>75){result+='\r\n ';len=1;}
        result+=ch;len+=n;
      }
      return result;
    }
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//QuestCube//Follow Up//ZH'];
    for(const row of rows) if(row.due) {
      const j=row.job;
      lines.push('BEGIN:VEVENT','UID:'+escape(j.id)+'@questcube.local','DTSTAMP:'+stamp,
        'DTSTART;VALUE=DATE:'+row.due.replaceAll('-',''),'SUMMARY:'+escape('跟进 · '+j.company+' · '+j.title),
        'CLASS:PRIVATE','END:VEVENT');
    }
    return lines.concat('END:VCALENDAR','').map(fold).join('\r\n');
  }
  return {fields,copy,fromJob,privateCopy,inDate,report,calendar};
})();
if (typeof module==='object') module.exports=FeedKit;

function setupHub(client, who) {
  const captions={open:'公开',invite:'邀请码可见',paused:'已下架'};
  const sectionNames={mine:'我的订阅',open:'发现魔方',manage:'机构发布',passes:'体验权益'};
  let section='mine', snapshot, generation=0, draft, search='', lock=false;
  const err={
    invalid_code:'邀请码或激活码无效、已使用或过期，请核对类型。',
    stale_feed:'内容已被更新。请返回机构发布，重新打开最新版本。',
    unavailable:'魔方已下架、权限已变更或你尚未加入。',
    invalid_feed:'请核对发布内容，每个魔方最多 200 个岗位、1 MB。',
    invalid_job:'请检查公司、岗位和截止日期，每个字段最多 6000 字。',
  };
  const btn=(cmd,label,cls='surface',attr='')=>`<button type="button" class="${cls}" data-hub="${cmd}" ${attr}>${esc(label)}</button>`;
  const hint=text=>`<p class="hubHint">${esc(text)}</p>`;
  const open=()=>dialog.open && dialog.classList.contains('hubDialog');
  function show(title,html) {
    generation++;
    modal(title,html+'<p id="hubAlert" role="status"></p>','','libraryDialog hubDialog');
  }
  const message=text=>{ if(open()) $('#hubAlert').textContent=text; };
  async function run(fn) {
    if(lock) return;
    lock=true;
    try {await fn();}
    catch(e) {
      if(!open() || e.message==='cancelled')return;
      const reason=err[e.message]||'连接失败，请检查网络后再试。若刚才提交过，请先刷新列表。';
      if(e.message==='unavailable'||$('#hubLoading')) {
        feed=null;
        show('魔方订阅',hint(reason)+btn('refresh','刷新列表'));
      } else message(reason);
    } finally {lock=false;}
  }
  async function rpc(op,args={}) {
    const g=generation,uid=who()?.id;
    let response;
    try {
      response=await client.rpc('qc_hub',{op,args}).abortSignal(AbortSignal.timeout(18000));
    } finally {
      if(!open() || generation!==g || !uid || who()?.id!==uid) throw Error('cancelled');
    }
    const {data,error}=response;
    if(error) throw Error(error.message);
    return data;
  }
  const share=id=>location.origin+location.pathname+'?feed='+encodeURIComponent(id);
  const shareBox=(text,caption)=>`<div class="shareBox"><input aria-label="${caption}" readonly value="${esc(text)}"><button type="button" class="surface" data-hub="copy">复制${caption}</button></div>`;
  const mark=id=>`data-feed="${esc(id)}"`;
  function tabs() {
    return `<div class="libraryTabs">${button('library','私人魔方','','surface text')}${Object.entries(sectionNames)
      .filter(([id])=>id!=='manage'||snapshot.publisher)
      .map(([id,label])=>btn('tab',label,id===section?'selected':'surface',`data-page="${id}"`)).join('')}</div>`;
  }
  function list(next) {
    section=next;
    draft=null;
    const rows=snapshot.feeds.filter(f=>section==='mine'?f.subscribed:section==='open'?f.mode==='open':f.own);
    const cards=rows.map(f=>`<button class="feedCard" data-hub="read" ${mark(f.id)}>
      <span class="feedIcon">${icon('cube',23)}</span>
      <span><strong>${esc(f.title)}</strong><small>${esc(f.org)} · ${captions[f.mode]} · ${f.count} 个在招岗位</small>
      ${f.own?`<small>${f.followers} 人订阅 · 近 7 天 ${f.views} 次查看</small>`:''}</span>
      ${f.unread ? '<b>有更新</b>':f.own?'<small>我发布的</small>':f.subscribed?'<small>已订阅</small>':''}${icon('right',16)}</button>`).join('');
    const join=`<form id="joinFeed" class="shareBox"><input aria-label="魔方邀请码" autocomplete="off" required maxlength="48" placeholder="粘贴机构提供的魔方邀请码"><button class="primary">加入订阅</button></form>`;
    const empty=section==='mine'?'还没有订阅，去发现魔方或输入邀请码。':section==='open'?'暂无公开魔方。收到邀请码后，可在「我的订阅」加入。':'还没有发布记录。可从已导入的岗位中选取内容。';
    show('魔方订阅',tabs()+(section==='passes' ? passes() : `
      ${section==='mine'?join:''}
      <div class="hubRow"><strong>${sectionNames[section]} · ${rows.length}</strong>
      ${section==='manage'?btn('new','新建发布','primary'):btn('refresh','刷新列表')}</div>
      ${cards || `<div class="hubEmpty">${icon('cube',32)}<p>${empty}</p>${section==='mine'?btn('tab','发现魔方','surface','data-page="open"'):''}</div>`}
      ${hint(section==='manage'?'发布前逐条检查。订阅数据仅展示人数与查看次数。':'订阅不共享私人库。发布者只能看到订阅总数和查看次数。请核实岗位来源，警惕付费保录。')}`));
    const form=$('#joinFeed');
    if(form) form.onsubmit=e=>{e.preventDefault();run(async()=>{
      const joined=await rpc('join',{code:form.querySelector('input').value.trim()});
      await read(joined.id);
    });};
  }
  function passes(){
    const until=snapshot.vip?new Date(snapshot.vipUntil).toLocaleDateString('zh-CN'):'';
    return `<div class="hubBanner"><strong>${snapshot.vip?'求职季体验 · 至 '+until:'学生免费版'}</strong>
      <p>${snapshot.vip?'试用期间可查看近七天的进展，并导出待办到日历。':'基础功能继续免费。求职季体验码可开通 90 天周报和日历导出。'}不收费，不自动续期。</p>
      ${snapshot.vip?btn('report','查看周报与日历','primary'):''}</div>
      <div class="hubRow"><strong>兑换激活码</strong></div>
      <select id="passKind" aria-label="激活码类型"><option value="vip">求职季体验 · 90 天</option><option value="publisher">机构发布权限</option></select>
      <div class="shareBox"><input placeholder="粘贴一次性激活码" aria-label="激活码" id="passInput" maxlength="48" autocomplete="off">${btn('redeem','确认兑换','primary')}</div>
      ${hint('魔方邀请码请到「我的订阅」使用。发布权限不会授予查看学生私人数据的权限。')}
      ${snapshot.operator?`<details><summary>站主管理 · 发放权限</summary>${hint('激活码七天内有效，单次兑换。机构发布码可长期发布公开内容，仅交给审核过的合作方。')}
        <div class="toolbar">${btn('issueVip','生成 90 天体验码')}${btn('issueOrg','生成机构发布码')}</div></details>`:''}`;
  }
  async function load(next,id) {
    show('魔方订阅','<p id="hubLoading" class="hubHint">正在获取最新发布和订阅…</p>');
    snapshot=await rpc('list');
    if(id) {section='open';await read(id);return;}
    list(next==='manage'&&!snapshot.publisher?'mine':next);
  }
  function entry(id) {
    if(!who()) {
      show('魔方订阅',`<div class="hubEmpty">${icon('cube',32)}<h3>登录后查看机构岗位</h3>
        <p>用邀请码订阅或浏览公开魔方。只有主动收藏的岗位才会进入私人库。</p>
        ${button('account','登录 QuestCube','person','primary text')}</div>`);
      return;
    }
    run(()=>load('mine',id));
  }
  let feed;
  async function read(id) {
    search='';
    feed=await rpc('read',{id});
    feedScreen();
  }
  function feedScreen(){
    const f=feed;
    show(esc(f.title),`<div class="hubRow">${btn('back','返回列表')}<small>${esc(f.org)} · ${captions[f.mode]}</small>
      ${f.own?btn('edit','编辑发布','primary'):f.subscribed?btn('leave','取消订阅'):btn('subscribe','订阅魔方','primary')}</div>
      ${f.about?`<p class="hubDesc">${esc(f.about)}</p>`:''}
      ${f.mode==='open'?shareBox(share(f.id),'分享链接'):f.code?shareBox(f.code,'邀请码')+btn('rotate','管理邀请码'):''}
      ${hint('以下为发布者提供的岗位。已收藏的副本会保留在私人库，后续变化以这里的最新发布为准。')}
      <input id="feedSearch" type="search" aria-label="搜索机构岗位" placeholder="搜索公司、岗位、城市、技能" value="${esc(search)}">
      <div class="hubRow"><strong id="feedCount"></strong>${btn('reloadFeed','检查更新')}</div><div id="feedPosts"></div>`);
    const draw=()=>{
      const rows=f.jobs.map((j,i)=>({j,i})).filter(({j})=>Object.values(j).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
      $('#feedCount').textContent=rows.length+' 个岗位';
      $('#feedPosts').innerHTML=rows.map(({j,i})=>`<button class="feedCard" data-hub="post" data-index="${i}">
        <span><strong>${esc(j.company)} · ${esc(j.title)}</strong><small>${esc([j.city,j.pay,j.until?'截止 '+j.until:''].filter(Boolean).join(' · '))}</small></span>
        ${saved(j)?'<small>已收藏</small>':''}${icon('right',16)}</button>`).join('') || hint('暂无匹配的岗位。');
    };
    $('#feedSearch').oninput=e=>{search=e.target.value;draw();};draw();
  }
  const saved=j=>db.jobs.find(x=>x.originFeed===feed.id && x.originKey===j.key);
  function details(j) {
    return Object.entries(FeedKit.fields).filter(([k])=>j[k]).map(([k,label])=>
      `<div class="postField"><strong>${label}</strong><span>${esc(j[k])}</span></div>`).join('');
  }
  function post(i) {
    const j=feed.jobs[i];
    const links=Engine.applicationContacts(j).map(item=>contactLink(item)).join('<br>');
    show('岗位详情',`<div class="hubRow">${btn('feed','返回魔方')}<small>${esc(feed.org)}</small></div>
      ${details(j)}${links?`<p class="progressContact">${links}</p>`:''}
      <div class="actions">${saved(j)?btn('track','查看私人进度','surface',`data-index="${i}"`):btn('save','收藏到私人魔方','primary',`data-index="${i}"`)}</div>`);
  }
  async function collect(i) {
    if (!window.account.active || window.account.writeBlocked) return message('请先在「账号与同步」完成初始化或处理存储异常。');
    const j=feed.jobs[i];
    if(saved(j)) return post(i);
    // Check access and revision without registering another feed view.
    const latest=(await rpc('list')).feeds.find(row=>row.id===feed.id);
    if(!latest)throw Error('unavailable');
    if(!window.account.active || window.account.writeBlocked) return message('账号状态已改变，请重新打开魔方。');
    if(saved(j)) return post(i);
    if(latest.revision!==feed.revision || (!feed.own && !FeedKit.inDate(j))){
      await read(feed.id);message('发布内容已变化或岗位已截止，请重新选择。');return;
    }
    const doc=FeedKit.privateCopy(feed,j,Engine);
    let c=db.cubes.find(c=>c.fromFeed===feed.id);
    dialog.close();
    change(()=>{
      if(!c){
        c={...mkCube(crypto.randomUUID(),feed.title),custom:true,fromFeed:feed.id};
        c.layout=['全部收藏','行业研究','量化研究','投资银行','资产管理','其他方向'];
        db.cubes.push(c);
      }
      db.jobs.unshift(doc);
      c.faces[0].push(doc.id);
      const dest=Engine.destinations(doc,Engine.categories).filter(n=>[0,1,3,4].includes(n));
      for(const n of dest) c.faces[{0:1,1:2,3:3,4:4}[n]].push(doc.id);
      if(!dest.length) c.faces[5].push(doc.id);
      db.active=c.id;layer=0;basis=new DOMMatrix();clip=null;
    });
    notify('已收藏到私人魔方，可撤销');
  }
  function edit(){
    const d=draft;
    show(d.id?'编辑发布':'新建发布',`<form id="publication">
      <div class="pair"><label>机构名称<input name="org" required maxlength="48" value="${esc(d.org)}"></label>
        <label>魔方名称<input name="title" required maxlength="60" value="${esc(d.title)}"></label></div>
      <label>机构简介与岗位来源<textarea name="about" rows="2" maxlength="300">${esc(d.about)}</textarea></label>
      <label>可见范围<select name="mode">${Object.entries(captions).map(([key,title])=>
        `<option value="${key}" ${key===d.mode?'selected':''}>${title}${key==='open'?' · 所有登录用户':key==='invite'?' · 凭码加入':' · 仅自己'}</option>`).join('')}</select></label>
      <div class="hubRow"><strong>发布清单 · ${d.jobs.length} / 200</strong>${btn('choose','从私人库选取')}${btn('add','手动新增')}</div>
      <p class="hubHint">批量发布可先用首页「导入 Excel」整理岗位，然后在此勾选。填写截止日期后，次日零点（北京时间）向学生隐藏。</p>
      ${d.jobs.map((j,i)=>`<div class="feedCard"><span><strong>${esc(j.company)} · ${esc(j.title)}</strong><small>${esc(j.until?'截止 '+j.until:j.city)}</small></span>
        ${btn('adjust','编辑','surface',`data-index="${i}"`)}${btn('remove','移出','surface',`data-index="${i}"`)}</div>`).join('')}
      <div class="actions">${btn('discard','取消')}<button class="primary">预览发布</button></div></form>`);
    const form=$('#publication');
    form.oninput=()=>Object.assign(d,Object.fromEntries(new FormData(form)));
    form.onsubmit=e=>{
      e.preventDefault();form.oninput();
      if(!d.org.trim()||!d.title.trim()) return message('请填写机构与魔方名称。');
      if(!d.jobs.length && d.mode!=='paused') return message('请添加岗位或选择下架。');
      if(new Blob([JSON.stringify(d.jobs)]).size>1000000) return message('内容过长，请拆分成多个魔方。');
      preview();
    };
  }
  function choose(){
    if(!window.account.active || window.account.writeBlocked)return message('请先在「账号与同步」完成初始化或处理存储异常。');
    const jobs=db.jobs.filter(j=>!j.demo && !j.originFeed);
    show('从私人库选取',`${hint('仅选择有权分发的岗位。原始文本、文件名、投递进度和私人备注不会复制。请核对投递地址。')}
      <input id="chooseSearch" type="search" placeholder="按公司、岗位或城市筛选" aria-label="筛选可发布岗位">
      <div id="chooseList">${jobs.map((j,i)=>`<label><input type="checkbox" value="${i}"><span>${esc(j.company)} · ${esc(j.title||j.field)} · ${esc(j.city)}</span></label>`).join('')||hint('没有可发布岗位。可返回手动新增，或先导入表格。')}</div>
      <div class="actions">${btn('editBack','返回')}${btn('picked','加入清单','primary')}</div>`);
    const boxes=$$('#chooseList input');
    $('#chooseSearch').oninput=e=>{for(const x of boxes)x.parentNode.hidden=!x.parentNode.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase());};
    for(const x of boxes)x.onchange=()=>{$('[data-hub=picked]').textContent='加入清单 · '+boxes.filter(b=>b.checked).length;};
    $('[data-hub=picked]').onclick=()=>{
      if(!window.account.active || window.account.writeBlocked)return message('账号状态已改变，请重新打开魔方。');
      const selected=boxes.filter(x=>x.checked).map(x=>FeedKit.fromJob(jobs[+x.value],Engine));
      const key=j=>JSON.stringify(Object.keys(FeedKit.fields).map(k=>j[k]||''));
      const seen=new Set(draft.jobs.map(key));
      const fresh=selected.filter(j=>{if(seen.has(key(j)))return false;seen.add(key(j));return true;});
      if(!fresh.length)return message('请勾选尚未加入的岗位。');
      if(draft.jobs.length+fresh.length>200)return message('每个魔方最多发布 200 个岗位。');
      draft.jobs.push(...fresh);edit();
      message('已加入 '+fresh.length+' 条，跳过 '+(selected.length-fresh.length)+' 条重复岗位。');
    };
  }
  function adjust(index){
    const j=draft.jobs[index]||FeedKit.copy({});
    show('编辑岗位',`<form id="adjustPost">${Object.entries(FeedKit.fields).map(([k,label])=>
      `<label>${label}${['skills','duties','experience','exam','attendance','application'].includes(k)?
        `<textarea name="${k}" rows="2" maxlength="6000">${esc(j[k])}</textarea>`:
        `<input name="${k}" type="${k==='until'||k==='date'?'date':'text'}" maxlength="6000" value="${esc(j[k])}" ${k==='title'||k==='company'?'required':''}>`}</label>`).join('')}
      <div class="actions">${btn('editBack','返回')}<button class="primary">保存到清单</button></div></form>`);
    $('#adjustPost').onsubmit=e=>{
      e.preventDefault();
      const item=FeedKit.copy(Object.fromEntries(new FormData(e.target)),j.key);
      if(!item.title||!item.company)return message('请填写公司名称和岗位。');
      draft.jobs[index]=item;edit();
    };
  }
  function preview(){
    const d=draft;
    const reset=feed && d.id && d.mode!==feed.mode && (d.mode==='open'||feed.mode==='open');
    show('确认发布范围',`<div class="hubBanner"><strong>${esc(d.org)} · ${esc(d.title)}</strong>
      <p>${esc(d.about)}</p><b>${captions[d.mode]} · ${d.jobs.length} 条</b></div>
      ${hint(d.mode==='open'?'所有已登录用户均可浏览和收藏。':d.mode==='invite'?'持有邀请码的人可加入。切换范围将作废旧码。':'下架后订阅者无法再浏览。')}
      ${reset?hint('此次切换会清空原订阅关系，需要重新加入。'):''}
      ${hint('已收藏的副本不会随下架删除。展开下方各项查看全部发布字段。')}
      ${d.jobs.map(j=>`<details><summary>${esc(j.company)} · ${esc(j.title)}</summary>${details(j)}</details>`).join('')}
      <label class="hubConsent"><input type="checkbox" id="publishConsent"> 我已核对内容、有权分发，且未包含私人信息</label>
      <div class="actions">${btn('editBack','返回编辑')}${btn('publish',d.mode==='paused'?'确认下架':'确认发布','primary')}</div>`);
  }
  async function report() {
    if(!window.account.active)return message('请先在「账号与同步」完成初始化。');
    if(!(await rpc('check')).vip) return load('passes');
    const today=Tracker.day(),r=FeedKit.report(db.jobs,today);
    const due=Tracker.rows(db.jobs,today).filter(row=>row.due && row.due>=today);
    show('七天求职周报',`<p>${r.first} 至 ${today} · 每个岗位在同一阶段只计一次</p>
      <div class="hubStats">${Object.entries(r.counts).map(([key,value])=>`<div><b>${value}</b>${Tracker.stages[key]}</div>`).join('')}</div>
      ${hint('按你记录的阶段变更统计，直接跳过的阶段不推算。')}
      <h3>日历待办 · ${due.length}</h3>${hint('导出今天及之后的跟进日期、公司和岗位名，不包含备注。导入个人日历后不会自动更新。')}
      ${due.length?'<details><summary>无法下载？复制日历内容</summary><p>将全文保存为 UTF-8 编码的 .ics 文件，再导入日历。请妥善保管。</p><textarea id="calendarText" readonly rows="5" aria-label="日历文件内容"></textarea></details>':''}
      <div class="actions">${btn('back','返回')}${due.length?btn('calendar','下载 .ics 日历','primary'):''}</div>`);
    if(!due.length)return;
    const calendar=FeedKit.calendar(due,new Date());
    $('#calendarText').value=calendar;
    $('#calendarText').onclick=e=>e.target.select();
    $('[data-hub=calendar]').onclick=()=>{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([calendar],{type:'text/calendar;charset=utf-8'}));
      a.download='QuestCube-'+today+'.ics';dialog.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);message('已请求下载，请查看系统下载目录。未收到文件可展开上方选项复制内容。');
    };
  }
  async function handle(b){
    const {hub:cmd,index,page}=b.dataset;
    if(cmd==='tab')return list(page);
    if(cmd==='refresh'||cmd==='back'||cmd==='discard')return load(section);
    if(cmd==='read')return read(b.dataset.feed);
    if(cmd==='reloadFeed')return read(feed.id);
    if(cmd==='feed')return feedScreen();
    if(cmd==='post')return post(+index);
    if(cmd==='track')return progressEdit(saved(feed.jobs[+index]).id);
    if(cmd==='save')return collect(+index);
    if(cmd==='subscribe'){await rpc('subscribe',{id:feed.id});return load('mine');}
    if(cmd==='leave'){
      show('取消订阅',hint('已收藏的私人副本会保留。私密魔方退出后需凭有效邀请码重新加入。')+
        `<div class="actions">${btn('feed','返回')}${btn('confirmLeave','确认退订','primary')}</div>`);return;
    }
    if(cmd==='confirmLeave'){await rpc('leave',{id:feed.id});return load('mine');}
    if(cmd==='rotate'){
      show('管理邀请码',hint('更换后旧码失效。可额外移除所有现有订阅者，他们需要用新码重新加入。已收藏的副本不会被移除。')+
        `<label><input id="revokeAll" type="checkbox"> 同时移除所有订阅者</label><div class="actions">${btn('feed','取消')}${btn('confirmRotate','确认更换','primary')}</div>`);return;
    }
    if(cmd==='confirmRotate'){
      await rpc('rotate',{id:feed.id,revision:feed.revision,remove:$('#revokeAll').checked?'yes':'no'});
      return read(feed.id);
    }
    if(cmd==='copy'){
      const input=b.previousElementSibling;
      try{await navigator.clipboard.writeText(input.value);message('已复制，请只分享给预期接收者。');}
      catch{input.select();message('已选中，请手动复制。');}return;
    }
    if(cmd==='new'||cmd==='edit'){
      draft=cmd==='new'?{org:'',title:'',about:'',mode:'invite',jobs:[]}:
        {id:feed.id,revision:feed.revision,org:feed.org,title:feed.title,about:feed.about,mode:feed.mode,jobs:structuredClone(feed.jobs)};
      return edit();
    }
    if(cmd==='editBack')return edit();
    if(cmd==='choose')return choose();
    if(cmd==='adjust')return adjust(+index);
    if(cmd==='remove'){draft.jobs.splice(+index,1);return edit();}
    if(cmd==='add')return draft.jobs.length<200?adjust(draft.jobs.length):message('已达 200 条上限。');
    if(cmd==='publish'){
      if(!$('#publishConsent').checked)return message('请先勾选发布确认。');
      const result=await rpc('publish',draft);draft=null;section='manage';
      show('魔方订阅','<p id="hubLoading">已保存，正在读取发布内容…</p>');
      await read(result.id);message('已更新发布内容。');return;
    }
    if(cmd==='redeem'){
      const code=$('#passInput').value.trim(),kind=$('#passKind').value;
      if(!code)return message('请先填写激活码。');
      await rpc('redeem',{kind,code});await load(kind==='vip'?'passes':'manage');message('已激活。');return;
    }
    if(cmd==='issueVip'||cmd==='issueOrg'){
      const kind=cmd==='issueVip'?'vip':'publisher';
      const result=await rpc('issue',{kind});
      show(kind==='vip'?'90 天体验码':'机构发布码',hint('仅本次显示，七天内有效，只能兑换一次。请妥善保存。')+shareBox(result.code,'激活码')+
        `<div class="actions">${btn('back','完成','primary')}</div>`);return;
    }
    if(cmd==='report')return report();
  }
  dialog.addEventListener('click',event=>{
    const b=event.target.closest('[data-hub]');
    if(!b||!open()||['calendar','picked'].includes(b.dataset.hub))return;
    run(async()=>{b.disabled=true;message('');try{await handle(b);}finally{b.disabled=false;}});
  });
  dialog.addEventListener('close',()=>{if(!dialog.open){generation++;feed=null;draft=null;snapshot=null;}});
  commands.hub=()=>entry();
  return entry;
}
