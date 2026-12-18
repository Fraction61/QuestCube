'use strict';
// Login is optional. Until a space has been opened, all changes are guest-only.
(function () {
  const siteHosts = ['fraction61.github.io', 'questcube.cn', 'www.questcube.cn'];
  // Pages may redirect to HTTP while the domain certificate is being provisioned.
  if (location.protocol === 'http:' && siteHosts.includes(location.hostname)) {
    location.replace(location.href.replace(/^http:/, 'https:'));
    return;
  }
  if ('serviceWorker' in navigator && siteHosts.includes(location.hostname)) {
    navigator.serviceWorker.register('./offline.js').catch(() => {});
  }
  const {url, publishableKey} = window.QuestCubeConfig || {};
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
      !/^sb_publishable_[\w-]+$/.test(publishableKey) || !window.supabase || !window.QuestCloud) return;
  // Capture the outcome before the SDK consumes the URL. Never display its raw parameters.
  const callback = (() => {
    const hash = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search);
    const code = hash.get('error_code') || query.get('error_code');
    const failed = Boolean(code || hash.has('error') || query.has('error'));
    if (!failed && !hash.has('access_token')) return null;
    for (const key of ['error','error_code','error_description','error_uri']) query.delete(key);
    return {failed, expired:code === 'otp_expired', path:location.pathname + (query.size ? '?' + query : '')};
  })();
  const client = supabase.createClient(url, publishableKey, {
    auth: {detectSessionInUrl:true, storageKey:'questcube-auth-' + new URL(url).hostname},
  });
  const otpMode = window.QuestCubeConfig.emailMode === 'otp';
  let githubEnabled = false;
  async function checkGitHub() {
    if (githubEnabled) return;
    try {
      const response = await fetch(url + '/auth/v1/settings', {
        headers:{apikey:publishableKey}, cache:'no-store', signal:AbortSignal.timeout(6000)
      });
      if (!response.ok || (await response.json()).external?.github !== true) return;
      githubEnabled = true;
      const slot = $('#githubSlot');
      if (slot) slot.innerHTML = action('github','使用 GitHub 登录',true);
    } catch { /* Email and guest access remain available. */ }
  }
  const check = data => QuestCloud.validate(data, demo.map(j => j.id));
  const labels = {
    guest:'登录', first:'选择数据', loading:'正在连接', syncing:'同步中', pending:'待同步',
    ok:'已同步', conflict:'有冲突', waiting:'有新版本', offline:'离线',
    network:'连接中断', config:'服务未就绪', storage:'本机存储失败', stale:'另一标签已更新',
    invalid:'数据需检查', missing:'云端记录缺失', large:'容量超限',
  };
  const tips = {
    first:'云端还没有数据。选择后才会开始同步。',
    network:'无法连接云端，稍后自动重试。', config:'项目尚未正确配置，请联系站点管理员。',
    offline:'连接恢复后将自动同步。', storage:'本次更改未能写入本机，请立即导出备份。',
    stale:'此账号在另一标签页中已有更新。请先导出当前备份，再刷新页面；可稍后导入。',
    invalid:'无法校验数据。已停止同步，不会替换任何版本。',
    missing:'找不到原云端记录。已暂停同步，建议先导出备份。',
    large:'数据已超过 8 MB，无法上传。请导出备份并减少内容。',
    waiting:'为避免打断操作，请关闭编辑窗口并返回首页，或点击立即同步。',
    conflict:'本机和云端都有改动。同步已暂停，不会自动覆盖。',
    ok:'在另一台设备上用同一邮箱登录，即可继续使用。',
    pending:'更改正在保存到本机，联网后自动同步。',
  };
  let prompted = false;
  let user, space, active = false, state = 'guest', timer, syncTask, leaving = false;
  const guestCount = guestReadFailed ? 0 : db.jobs.length;
  let email = '', challenge = false, resendAt = 0, interval, panel = '', authBusy = false;
  const header = () => `<button data-act="account" class="accountBtn surface" data-status="${state}"
    aria-label="账号与同步：${labels[state]}" title="${labels[state]}">${icon('person',18)}<span>${labels[state]}</span><b></b></button>`;
  const ownDialog = () => dialog.open && dialog.classList.contains('accountDialog');
  function status(value) {
    state = value;
    const badge = $('.accountBtn');
    if (badge) badge.outerHTML = header();
    if (ownDialog() && panel === 'summary') summary();
    if (['storage','stale','conflict','invalid','large'].includes(value) && !dialog.open)
      notify(tips[value]);
  }
  const count = data => `${data.cubes.length} 个魔方 · ${data.jobs.length} 个正式岗位 · ${data.trash.length} 个回收项`;
  const action = (name, title, primary = false) =>
    `<button type="button" class="${primary ? 'primary' : 'surface'} text" data-cloud="${name}">${title}</button>`;
  const note = text => `<p class="cloudNote">${text}</p>`;
  function show(kind, title, html) {
    panel = kind;
    modal(title, html + '<div role="alert" id="cloudError"></div>', '', 'accountDialog');
  }
  function error(text) {
    if (ownDialog()) $('#cloudError').textContent = text;
    else notify(text);
  }
  function login() {
    clearInterval(interval);
    show('login', challenge ? (otpMode ? '输入邮箱验证码' : '在此浏览器打开登录链接') : '登录 QuestCube',
      `<div class="cloudRow authChoices"><span id="githubSlot">${githubEnabled ? action('github','使用 GitHub 登录',true) : ''}</span>${action('password','密码登录')}</div>
      <form id="cloudForm">${challenge
        ? otpMode ? `<p>已向 <strong>${esc(email)}</strong> 发送验证码。可在手机上查看邮件，在这台设备输入数字。</p>
          <label>邮箱验证码<input name="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required></label>
          <button class="primary cloudSubmit" type="submit">验证并登录</button>
          <details class="otpAlt"><summary>只收到登录链接？</summary>
            <p>先核对最新一封邮件。如果只有 Confirm 或 Sign in 链接，请在要登录的浏览器打开。手机点过的链接不能再用来登录电脑。</p>
            <p>也可以在已登录的设备设置密码，然后在这里选择「密码登录」。请勿转发登录链接。</p>
            <button class="surface cloudSubmit" type="button" data-cloud="checkLogin">检查当前浏览器的登录状态</button>
          </details>` : `<p>登录邮件已发送至 <strong>${esc(email)}</strong>。</p>
          <p class="cloudState"><strong>只有打开链接的浏览器会登录。</strong><br>在手机上确认，不会让电脑自动登录。</p>
          <p>请用当前浏览器打开最新邮件中的「Confirm」或「Sign in」链接。如果在其他设备用过这条链接，请重新发送一次。</p>
          <p class="cloudNote">邮件只有链接、没有数字验证码是正常的。请勿转发登录链接。</p>
          <button class="primary cloudSubmit" type="button" data-cloud="checkLogin">检查当前浏览器的登录状态</button>
          <details class="otpAlt"><summary>邮件里有数字验证码？</summary><label>验证码<input name="otp" inputmode="numeric" autocomplete="one-time-code"
            pattern="[0-9]{6,10}" maxlength="10" placeholder="输入邮件中的数字" required></label>
          <button class="primary cloudSubmit" type="submit">验证并登录</button></details>`
        : `<p>${otpMode?'输入账号邮箱，在这台设备上填写邮件里的数字验证码。已有账号请使用原邮箱。':'已有账号请沿用原登录方式。手机已登录时，也可先在手机「账号与同步」设置密码。'}</p>
          <label>邮箱地址<input type="email" name="email" required autocomplete="email"
            maxlength="254" placeholder="name@example.com" value="${esc(email)}"></label>`}
        ${challenge ? '' : `<button class="surface cloudSubmit" type="submit">${otpMode?'发送验证码':'发送登录链接'}</button>`}
        ${challenge ? `<div class="cloudRow">${action('change','换个邮箱')}${action('resend','重新发送')}</div>` : ''}
      </form>
      ${challenge ? '' : otpMode ? note('验证码由 Resend 代发。首次验证将创建账号。请勿把验证码转发给他人。') : note('邮件暂时仅发给项目团队成员。其他用户可以使用 GitHub 登录或继续使用游客模式。')}
      ${challenge ? '' : note('登录后，账号中的岗位（含原文、投递进度和备注）、魔方、回收站和筛选设置将同步至 Supabase。游客数据不会自动上传。共享设备用完请退出。')}`);
    checkGitHub();
    const form = $('#cloudForm');
    form.onsubmit = e => { e.preventDefault(); authenticate(form); };
    if (!challenge && matchMedia('(pointer: fine)').matches) form.querySelector('input').focus();
    const code = form.elements.otp;
    if (code) {
      code.onpaste = event => {
        const value = event.clipboardData?.getData('text')?.normalize('NFKC').replace(/\s+/g,'');
        if (!/^[0-9]{6,10}$/.test(value)) return;
        event.preventDefault();
        code.value = value;
      };
      if (otpMode && matchMedia('(pointer: fine)').matches) code.focus();
    }
    function tick() {
      const resend = form.querySelector('[data-cloud=resend]');
      if (!resend || !form.isConnected) return clearInterval(interval);
      const wait = Math.ceil((resendAt - Date.now()) / 1000);
      resend.disabled = wait > 0 || authBusy;
      resend.textContent = wait > 0 ? `${wait} 秒后重发` : '重新发送';
    }
    if (challenge) { interval = setInterval(tick, 1000); tick(); }
  }
  async function authenticate(form, resend = false) {
    if (authBusy || (resend && Date.now() < resendAt)) return;
    authBusy = true;
    const verify = challenge && !resend;
    if (!challenge) email = form.elements.email.value.trim();
    const submit = form.querySelector(resend ? '[data-cloud=resend]' : '[type=submit]');
    const text = submit.textContent;
    form.querySelectorAll('button').forEach(b => b.disabled = true);
    submit.textContent = verify ? '正在验证…' : '正在发送…';
    error('');
    try {
      const result = verify
        ? await client.auth.verifyOtp({email, token:form.elements.otp.value.trim(), type:'email'})
        : await client.auth.signInWithOtp({email, options:{shouldCreateUser:true}});
      if (result.error) throw result.error;
      if (verify) {
        if (!result.data.session) throw Error();
        location.reload();
        return;
      }
      challenge = true;
      resendAt = Date.now() + 60000;
      if (ownDialog()) login();
      else notify(otpMode ? '请查看邮箱验证码' : '请查看登录邮件');
    } catch (e) {
      error(!otpMode && e.code === 'over_email_send_rate_limit' ? '邮件发送额度已用完，当前项目每小时最多发 2 封。请稍后再试，或使用已绑定的 GitHub 或密码登录。' :
        e.status === 429 ? '当前发信或验证次数已达上限。请先查收最新邮件，若仍无法登录，请稍后再试。' :
        e.code === 'email_address_not_authorized' ? '当前发信服务只允许项目团队邮箱收信。已有账号可用密码登录。' :
        !e.status || e.status >= 500 ? '登录服务暂时无法连接，请检查网络后重试。' :
        verify ? '验证码无效、已过期或网络异常，请检查后重试。' :
        '暂时无法发送邮件，请检查邮箱或网络。若持续失败，请联系管理员检查发信配置。');
    } finally {
      authBusy = false;
      submit.textContent = text;
      form.querySelectorAll('button').forEach(b => {
        b.disabled = b.dataset.cloud === 'resend' && Date.now() < resendAt;
      });
    }
  }
  function passwordForm(setting) {
    clearInterval(interval);
    const title = setting ? '设置登录密码' : '密码登录';
    show('password', title, `<form id="passwordForm" method="post">
      ${note(setting ? '为当前 QuestCube 账号设置或更换密码，其他设备可用同一邮箱和此密码登录。请使用独立密码。'
        : '如果已在手机登录，请先在手机的「账号与同步」中设置登录密码，再回到此处登录。')}
      <label>邮箱地址<input type="email" name="email" autocomplete="username" required maxlength="254"
        value="${esc(setting ? user.email : email)}" ${setting ? 'readonly' : ''}></label>
      <label>${setting ? '新密码（至少 12 个字符）' : 'QuestCube 密码'}<input type="password" name="password" required
        autocomplete="${setting ? 'new-password' : 'current-password'}" ${setting ? 'minlength="12"' : ''}></label>
      ${setting ? '<label>再次输入新密码<input type="password" name="repeat" required autocomplete="new-password"></label>' : ''}
      <div class="cloudRow">${action(setting ? 'cancel' : 'change',setting ? '返回' : otpMode ? '用邮箱验证码登录' : '用邮箱链接登录')}
        <button class="primary text" type="submit">${setting ? '保存密码' : '登录'}</button></div>
    </form>`);
    const form = $('#passwordForm'), fields = form.elements;
    (fields.email.value ? fields.password : fields.email).focus();
    form.onsubmit = async e => {
      e.preventDefault();
      if (authBusy) return;
      if (setting && fields.password.value !== fields.repeat.value) return error('两次输入的密码不一致。');
      if (!setting) email = fields.email.value.trim();
      authBusy = true;
      const submit = form.querySelector('[type=submit]');
      const label = submit.textContent;
      submit.textContent = setting ? '正在保存…' : '正在登录…';
      form.querySelectorAll('button,input').forEach(b => b.disabled = true);
      error('');
      try {
        const result = setting
          ? await client.auth.updateUser({password:fields.password.value})
          : await client.auth.signInWithPassword({email,password:fields.password.value});
        if (result.error) throw result.error;
        if (!setting) {
          if (!result.data?.session) throw Error();
          return location.reload();
        }
        if (ownDialog() && form.isConnected) {
          show('saved', '密码已保存', `<p>在其他设备打开 QuestCube，选择「登录」→「密码登录」，输入同一邮箱和新密码即可。</p>
            <div class="cloudRow">${action('cancel','完成',true)}</div>`);
        } else notify('密码已保存');
      } catch (problem) {
        const msg = problem.status === 429 ? '操作过于频繁，请稍后重试。' :
          !problem.status || problem.status >= 500 ? '暂时无法连接登录服务，请检查网络后重试。' :
          !setting ? '登录未完成。请核对邮箱和 QuestCube 密码，或改用邮箱验证。' :
          problem.code === 'same_password' ? '新密码与当前密码相同。' :
          problem.code === 'weak_password' ? '密码强度不足，请使用更长的独立密码。' :
          '设置未完成。请重新登录并验证身份后再试。';
        if (form.isConnected && ownDialog()) error(msg);
        else notify(msg);
      } finally {
        fields.password.value = '';
        if (setting) fields.repeat.value = '';
        submit.textContent = label;
        form.querySelectorAll('button,input').forEach(b => b.disabled = false);
        authBusy = false;
      }
    };
  }
  function summary() {
    if (!user) return login();
    const last = space?.row?.confirmed;
    const badge = `<div class="accountIdentity">${icon('person',22)}<div><strong>${esc(user.email)}</strong>
      <small>${active ? '账号空间' : '仍在使用本机游客空间'} · ${labels[state]}</small></div></div>`;
    let body = '';
    if (state === 'first') {
      body = `<p>本机游客空间</p><strong>${count(db)}</strong>
        ${note('导入会将上述数据复制到账号，保留独立的游客原件。新建空库则不上传任何游客内容。')}
        <div class="cloudRow">${action('empty','新建空库')}${action('import','导入并同步',true)}</div>`;
    } else if (space?.conflict) {
      const other = JSON.parse(space.conflict.payload);
      body = `<p>本机：${count(db)}<br>云端：${count(other)}</p>
        ${note('合并以云端布局和筛选为准，保留本机不同的岗位和魔方副本。已删除内容可能重新出现。')}
        <div class="cloudRow">${action('cloud','使用云端')}${action('local','使用本机')}${action('both','合并两份',true)}</div>`;
    } else {
      body = `${active ? `<p>${count(db)}</p>${last ? note('上次云端保存：' + new Date(last).toLocaleString('zh-CN')) : ''}` : ''}
        ${active && !db.jobs.length && guestCount ? note('账号暂无正式岗位，本浏览器的游客库有 ' + guestCount + ' 条。选择「导入游客数据」并确认后才会上传。') : ''}
        <div class="cloudRow">${active ? action('guestCopy','导入游客数据') : ''}
          ${space?.blocked ? action('reload','刷新页面') : action('sync','立即同步',true)}</div>`;
    }
    show('summary','账号与同步', badge +
      `<p role="status" class="cloudState" data-status="${state}">${tips[state] || labels[state] + '…'}</p>${body}
      <div class="cloudRow cloudBottom">${action('backup','导出当前备份')}${user.email ? action('setPassword','设置登录密码') : ''}${action('logout','退出登录')}</div>`);
  }
  function apply(data) {
    active = true;
    db = data;
    if (!db.cubes.some(c => c.id === db.active)) db.active = db.cubes[0]?.id || '';
    undo = []; redo = []; clip = null; selected = detail = ''; libraryView = 'cubes';
    basis = new DOMMatrix();
    home();
  }
  function schedule(delay = 650) {
    clearTimeout(timer);
    if (!user || leaving || space?.closed || space?.blocked || space?.conflict) return;
    timer = setTimeout(sync, delay);
  }
  async function sync() {
    if (syncTask) return syncTask;
    if (!space || space.closed || space.blocked || space.conflict || leaving) return;
    if (!navigator.onLine) return status('offline');
    const start = space.edits;
    status('syncing');
    syncTask = space.sync().then(() => {
      if (leaving || space.closed) return;
      if (state === 'first') {
        if (!dialog.open && !layer) summary();
        return;
      }
      if (state === 'waiting' || space.conflict || space.blocked) return;
      status(space.row?.dirty ? 'pending' : 'ok');
      if (active && !db.jobs.length && guestCount && !dialog.open && !layer && !prompted) {
        prompted = true;
        summary();
      }
    }).catch(e => {
      if (!leaving) status(space.blocked || (tips[e.message] ? e.message : 'network'));
    }).finally(() => {
      syncTask = null;
      if (state !== 'first' && !document.hidden)
        schedule(space.edits !== start || state === 'pending' ? 450 : 20000);
    });
    return syncTask;
  }
  function saveLocal() {
    if (!active || leaving) return;
    if (space.blocked) { notify(tips[space.blocked]); return; }
    space.edit(db).catch(() => {});
    schedule();
  }
  function confirmChoice(choice) {
    const text = choice === 'cloud' ? '云端将替换本机账号数据。' : '本机将替换当前云端数据，其他设备也会收到这一版。';
    show('confirm', '确认替换', `<p>${text}请确认已保存刚才导出的备份。</p>
      <div class="cloudRow">${action('cancel','取消')}${action('use-'+choice,'确认替换',true)}</div>`);
  }
  async function logout() {
    if (leaving) return;
    leaving = true;
    clearTimeout(timer);
    try {
      await syncTask;
      const {error: problem} = await client.auth.signOut({scope:'local'});
      if (problem) throw problem;
      try { await space?.close(!space.row?.dirty && !space.blocked); } finally { location.reload(); }
    } catch {
      leaving = false;
      schedule();
      error('退出失败，请检查网络并重试。');
    }
  }
  async function handle(name) {
    if (name === 'password' && !user) {
      email = $('#cloudForm')?.elements.email?.value.trim() || email;
      return passwordForm(false);
    }
    if (name === 'setPassword' && user?.email) return passwordForm(true);
    if (name === 'github' && githubEnabled && !user) {
      const result = await client.auth.signInWithOAuth({provider:'github',
        options:{scopes:'user:email', redirectTo:location.origin + location.pathname}});
      if (result.error) error('GitHub 登录暂时无法启动，请稍后再试。');
      return;
    }
    if (name === 'checkLogin') {
      const {data, error: problem} = await client.auth.getSession();
      if (problem) return error('暂时无法检查登录状态，请检查网络后重试。');
      if (data.session?.user) return location.reload();
      return error('当前浏览器尚未登录。已使用的链接不能重复使用。可在已登录的设备设置密码，再选择「密码登录」。');
    }
    if (name === 'change') { challenge = false; login(); return; }
    if (name === 'resend') return authenticate($('#cloudForm'), true);
    if (name === 'backup') return backup();
    if (name === 'reload') return location.reload();
    if (name === 'cancel') return summary();
    if (name === 'sync') {
      if (!space) return location.reload();
      if (layer) home();
      return sync();
    }
    if (name === 'logout') {
      const pending = space?.row?.dirty || space?.blocked;
      show('logout','退出登录', `<p>退出后将返回独立的游客空间。${pending
        ? '还有未同步的修改，请先导出备份。已写入的待同步数据留在此浏览器，需用同一账号再次登录。'
        : '已同步的账号缓存将从本机移除，不影响云端和其他设备。'}</p>
        <div class="cloudRow">${action('cancel','取消')}${action('backup','导出备份')}${action('exit','确认退出',true)}</div>`);
      return;
    }
    if (name === 'exit') return logout();
    if (!space || space.busy || space.blocked || leaving) return error('请等待同步完成，或刷新后再试。');
    if (name === 'empty' || name === 'import') {
      if (state !== 'first' || active) return;
      const data = name === 'import' ? structuredClone(db) : {cubes:[], jobs:[], trash:[], active:'',
        initialized:true, cfg:{categories:[], cities:'', companies:''}};
      check(data);
      const saved = space.edit(data);
      apply(data);
      await saved;
      dialog.close();
      schedule(0);
      resumeFeed();
      return;
    }
    if (name === 'guestCopy' || name === 'mergeGuest') {
      const guest = check(JSON.parse(localStorage.getItem(dataKey)));
      if (name === 'guestCopy') {
        show('confirm','导入游客数据', `<p>本机游客空间：${count(guest)}</p>
          ${note('确认后会将岗位、跟进备注和魔方复制到当前账号并上传。本机原件保留，有差异的记录会保留副本。')}
          <label><input type="checkbox" id="guestFilters"> 同时使用游客库的筛选设置</label>
          <div class="cloudRow">${action('cancel','取消')}${action('mergeGuest','确认导入',true)}</div>`);
        return;
      }
      const next = check(QuestCloud.importGuest(db, guest));
      if ($('#guestFilters').checked) next.cfg = guest.cfg;
      dialog.close();
      change(() => { db = next; });
      notify('已导入，账号现有 ' + db.jobs.length + ' 条正式岗位。请等待「已同步」。');
      return;
    }
    if ((name === 'cloud' || name === 'local') && space.conflict)
      return backup(name === 'cloud' ? db : JSON.parse(space.conflict.payload), () => confirmChoice(name));
    if (['both','use-cloud','use-local'].includes(name) && space.conflict) {
      await space.resolve(name.replace('use-', ''));
      dialog.close();
      status(space.row.dirty ? 'pending' : 'ok');
      schedule(0);
    }
  }
  dialog.addEventListener('click', e => {
    const btn = e.target.closest('[data-cloud]');
    if (!btn) return;
    btn.disabled = true;
    handle(btn.dataset.cloud).catch(() => error('操作未完成，请先导出备份后重试。'))
      .finally(() => { btn.disabled = btn.dataset.cloud === 'resend' && Date.now() < resendAt; });
  });
  dialog.addEventListener('close', () => {
    clearInterval(interval);
    dialog.querySelectorAll('input[type=password],input[autocomplete=one-time-code]').forEach(input => input.value = '');
    if (state === 'waiting') schedule(100);
    if (active && !dialog.open) resumeFeed();
  });
  window.account = {header, open:summary, save:saveLocal, get writeBlocked() { return active && (leaving || !!space?.blocked); }, get active() { return active; }};
  commands.account = summary;
  const openHub = typeof setupHub === 'function' && setupHub(client,()=>user);
  const feedLink = new URLSearchParams(location.search).get('feed');
  const pendingFeed = 'questcube-feed-after-login';
  const validFeed = id=>typeof id==='string' && /^[a-f0-9-]{36}$/.test(id);
  if (validFeed(feedLink)) try { sessionStorage.setItem(pendingFeed,feedLink); } catch {}
  frame();
  async function start() {
    const {data} = await client.auth.getSession().finally(() => {
      if (callback) history.replaceState(null, '', callback.path);
    });
    user = data?.session?.user;
    if (callback && !user) {
      show('callback','此浏览器尚未登录', `<p class="cloudState">${callback.expired
        ? '登录链接已失效，可能已在手机或其他浏览器使用。'
        : '登录未完成。请检查网络，确认已授权并允许此网站保存数据。'}</p>
        <p>一次性链接只能使用一次。手机已登录时，可在手机「账号与同步」设置登录密码，再来这里选择「密码登录」。也可以${otpMode?'重新申请邮箱验证码，在这台设备输入。':'重新发送邮件，在此浏览器打开新链接。'}</p>
        <div class="cloudRow">${button('close','继续使用游客模式','','surface text')}${action('change','重新登录',true)}</div>`);
    } else if (callback?.failed) notify('本次验证未完成，当前仍使用已登录的账号。');
    client.auth.onAuthStateChange((event, session) => {
      if (leaving || authBusy || session?.user?.id === user?.id) return;
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') location.reload();
    });
    if (!user) {
      if(validFeed(feedLink) && openHub && !dialog.open) openHub(feedLink);
      return;
    }
    status('loading');
    const disk = await QuestCloud.cache(url + ':' + user.id);
    space = new QuestCloud.Space({disk, remote:QuestCloud.api(client, user.id), check, apply, status,
      canApply: () => (!dialog.open || (ownDialog() && panel === 'summary')) &&
        !layer && !drag && !netMotion && menu.hidden});
    const saved = await space.open();
    if (saved) {
      apply(JSON.parse(saved.payload));
      unlock();
    }
    addEventListener('online', () => schedule(0));
    addEventListener('offline', () => { if (!space.conflict && !space.blocked) status('offline'); });
    document.addEventListener('visibilitychange', () => {
      if ((!document.hidden || space.row?.dirty) && state !== 'first') schedule(0);
      else clearTimeout(timer);
    });
    await sync();
    resumeFeed();
  }
  function resumeFeed(){
    if(!openHub || !user || !active || dialog.open) return;
    let id;
    try {id=sessionStorage.getItem(pendingFeed);sessionStorage.removeItem(pendingFeed);} catch {id=feedLink;}
    if(validFeed(id)) {
      if(feedLink) history.replaceState(null,'',location.pathname);
      openHub(id);
    }
  }
  // Avoid carrying an in-progress guest edit into the account on a slow startup.
  const locked = [stage, $('#top'), $('#bottom')];
  const unlock = () => locked.forEach(node => { node.inert = false; });
  locked.forEach(node => { node.inert = true; });
  start().catch(() => { if (space) space.blocked = 'storage'; status('storage'); }).finally(unlock);
})();
