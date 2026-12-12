'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  crypto = require('node:crypto');
const Engine = require('./public/engine.js');
const bridge = require('./bridge.cjs');
const dir = process.env.INTERN_CUBE_STORE || __dirname,
  inbox = path.join(dir, 'inbox'),
  store = path.join(dir, 'data'),
  file = path.join(store, 'collector.json');
const port = Number(process.env.PORT || 4317),
  host = '127.0.0.1';
const defaults = {
  keywords: '实习',
  contacts: [],
  names: [],
  types: [],
  time: '08:00',
  cities: '',
  companies: '',
  feeds: '',
  followed: '',
  articleLinks: '',
};
function text(html) {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/<\/?(?:br|p|li|div|h\d)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/\n\s*\n/g, '\n')
    .trim();
}
function article(html, url) {
  const byId = (id) =>
    text(
      html.match(new RegExp('<[^>]+\\bid=["\\x27]' + id + '["\\x27][^>]*>([\\s\\S]*?)</', 'i'))?.[1] || '',
    );
  const title = byId('activity-name') || text(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const body = html.split(/<div\b[^>]*\bid=["']js_content["'][^>]*>/i)[1];
  if (!body) throw Error('未读取到文章正文');
  let end = body.length,
    level = 1;
  for (const x of body.matchAll(/<\/?div\b[^>]*>/gi)) {
    level += x[0][1] === '/' ? -1 : 1;
    if (!level) {
      end = x.index;
      break;
    }
  }
  const content = text(body.slice(0, end).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ''));
  if (!content) throw Error('正文为空');
  const source = byId('js_name');
  if (!source) throw Error('无法识别公众号');
  const date = Engine.dateOnly(byId('publish_time')) || Engine.dateOnly(
    html.match(/\b(?:var\s+ct|create_time|publish_time|oriCreateTime)["']?\s*[:=]\s*["']?(\d{10}(?:\d{3})?)\b/)?.[1],
  );
  // A guide to obtaining a separate workbook is not itself a vacancy.
  const guide = /汇总表|岗位表|招聘表/.test(title + content) &&
    /(?:进群|加群|入群).{0,12}(?:领取|查看|获取)|(?:领取|获取).{0,12}(?:进群|加群|入群)/.test(content) &&
    !/岗位职责|任职要求|岗位要求|实习职责|工作职责|每周.{0,6}[天日]|(?:岗位|职位|公司名)[：:]/.test(content);
  if (guide) {
    const keyword = content.match(/回复[：:\s「“]+([\u3400-\u9fffA-Za-z0-9]{1,12})(?=[\s」”。，]|$)/)?.[1];
    const hint = keyword ? `文中提示回复「${keyword}」后进群领取表格` : '文中提示进群获取表格';
    return [{ source, kind: 'public', title, date, url, guide: hint }];
  }
  return content
    .split(/\n(?:[-—]{3,}\n|(?=(?:公司名称|公司名|公司)[：:]))/)
    .filter((v) => v.trim())
    .map((v) => ({ source, kind: 'public', text: v.trim(), title, date, url }));
}
function decode(raw, source) {
  const chatFile = source?.match(/^联系人[.](.+)[.]txt$/i);
  if (chatFile) return Engine.contactRows(chatFile[1].trim(), raw);
  const input = raw.replace(/^\uFEFF/, '').trim();
  if (input.startsWith('<')) {
    const tag = (str, name) =>
      text(str.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'))?.[1] || '');
    if (!/<(rss|feed|rdf:RDF)\b/i.test(input)) throw Error('需要 RSS 或 Atom');
    const name = tag(input.split(/<(?:item|entry)\b/i)[0], 'title');
    return Array.from(input.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi), ([, , part]) => {
      const published = tag(part, 'pubDate') || tag(part, 'published') || tag(part, 'dc:date');
      return {
        source: name,
        kind: 'public',
        date: published,
        title: tag(part, 'title'),
        text:
          tag(part, 'content:encoded') ||
          tag(part, 'content') ||
          tag(part, 'description') ||
          tag(part, 'summary'),
      };
    });
  }
  if (/^[\[{]/.test(input)) {
    const obj = JSON.parse(input),
      arr = Array.isArray(obj) ? obj : obj.items || [obj];
    return arr.map((r) => {
      if (!r || typeof r !== 'object' || Array.isArray(r)) throw Error('记录格式错误');
      const clean = {};
      for (const k of [
        'company',
        'source',
        'city',
        'title',
        'role',
        'text',
        'field',
        'pay',
        'experience',
        'attendance',
        'exam',
        'skills',
        'duties',
        'date',
      ])
        if (r[k] != null) clean[k] = Array.isArray(r[k]) ? r[k].join('\n') : String(r[k]);
      return {
        ...clean,
        types: r.types,
        source: clean.source?.trim() || '',
        kind: r.kind === 'contact' ? 'contact' : 'public',
      };
    });
  }
  return input
    .split(/^\s*---+\s*$/m)
    .map((t) => ({ text: t.trim(), source: source.replace(/\.txt$/i, ''), kind: 'public' }));
}
function processRows(rows, cfg, known, range = Engine.collectionWindow(), skipped = {}) {
  const added = [];
  for (const row of rows) {
    if (row.guide || (!row.title && !row.text && !row.company)) continue;
    if (
      !row.company &&
      !row.role &&
      !row.types?.length &&
      !/实习|招聘|招募|岗位|投递|intern/i.test(row.title + ' ' + row.text)
    )
      continue;
    if (!Engine.permitted(row, cfg)) continue;
    const issue = Engine.dateIssue(row, range);
    if (issue) {
      skipped[issue] = (skipped[issue] || 0) + 1;
      continue;
    }
    const j = Engine.parse(row, cfg);
    if (!j) continue;
    if (row.url) j.url = row.url;
    const key = [
      row.title,
      row.text,
      row.company,
      row.field,
      row.city,
      row.role,
      row.pay,
      row.duties,
      j.date,
    ]
      .join('|')
      .replace(/\s/g, '');
    const id = 'j' + crypto.createHash('sha256').update(key).digest('hex').slice(0, 28);
    if (!known.has(id)) {
      added.push({ ...j, id });
      known.add(id);
    }
  }
  return added;
}
const { day } = Engine;
function due(d, time, previous) {
  return (
    previous !== day(d) &&
    [d.getHours(), d.getMinutes()].map((x) => String(x).padStart(2, '0')).join(':') >= time
  );
}
function start() {
  fs.mkdirSync(inbox, { recursive: true });
  fs.mkdirSync(store, { recursive: true });
  const state = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : { cfg: null, jobs: [], status: { errors: [], sources: [], added: 0, files: 0 } };
  state.status.bridgeInstalled = bridge.available();
  let scanning = null;
  async function receive(input, cfg, range = Engine.collectionWindow()) {
    const result = await bridge.enrich(input, cfg, article, undefined, range);
    if (cfg !== state.cfg) throw Error('设置已变更');
    const before = result.dates.undated + result.dates.outside;
    const candidates = processRows(result.rows, cfg, new Set(), range, result.dates);
    const known = new Set(state.jobs.map((j) => j.id));
    const added = candidates.filter((j) => !known.has(j.id));
    state.jobs.unshift(...added);
    bridge.keepPending(state, result.pending, cfg);
    Object.assign(state.status, { layout: Engine.layout(cfg), month: Engine.month() });
    persist();
    return {
      added: added.length,
      duplicates: candidates.length - added.length,
      dates: result.dates,
      skipped: Math.max(0, result.rows.length - candidates.length + before - result.dates.undated - result.dates.outside),
      pending: result.pending.length,
    };
  }
  async function readArticles(cfg, range) {
    if (!cfg.articleLinks || !Engine.followedNames(cfg).length) return null;
    const batch = await bridge.articles(cfg.articleLinks, cfg, article);
    if (cfg !== state.cfg) throw Error('设置已变更');
    const known = new Set(state.jobs.map(j => j.id));
    const details = Engine.articleURLs(cfg.articleLinks).urls.map((url, i) => {
      const rows = batch.rows.filter(row => row.url === url);
      if (!rows.length) return batch.details[i];
      if (rows[0].guide && !Engine.dateIssue(rows[0], range)) {
        const { source, title, date, guide } = rows[0];
        return `${source} · ${date} · ${title} · ${guide}，暂无可直接导入的岗位明细`;
      }
      const dates = {};
      const matches = processRows(rows, cfg, new Set(), range, dates);
      if (matches.some(j => !known.has(j.id))) return '已读取，有匹配岗位';
      if (matches.length) return '岗位已入库';
      if (rows[0].guide) return Engine.dateIssue(rows[0], range) === 'outside' ? '超出最近一个月' : '无法确认发布日期';
      if (dates.outside) return '超出最近一个月';
      if (dates.undated) return '无法确认发布日期';
      return '已读取，未匹配招聘内容或筛选条件';
    });
    const guides = batch.rows.filter(row => row.guide && !Engine.dateIssue(row, range)).length;
    const stats = await receive(batch.rows.filter(row => !row.guide), cfg, range);
    if (cfg !== state.cfg) throw Error('设置已变更');
    state.status.articleReport = {
      ...stats, guides, total: batch.total, excluded: batch.excluded, failed: batch.failed, details,
      last: new Date().toLocaleString('zh-CN', { hour12: false }),
    };
    persist();
    return state.status.articleReport;
  }
  async function scan() {
    const cfg = state.cfg;
    if (!cfg?.autoWeixin || !bridge.available()) return;
    const accounts = cfg.accountWindows ? Engine.followedNames(cfg).filter(n => !cfg.contacts.includes(n)) : [];
    if (!cfg.contacts.length && !accounts.length) return;
    const stamp = () => new Date().toLocaleString('zh-CN', { hour12: false });
    try {
      const range = Engine.collectionWindow();
      const response = await bridge.worker({
        op: 'scan',
        range,
        contacts: cfg.contacts,
        accounts,
        anchors: state.anchors || {},
        scrollWindow: cfg.scrollWindow !== false,
        switchChats: cfg.switchChats === true,
        windowOCR: cfg.windowOCR !== false,
      });
      if (cfg !== state.cfg) return;
      const results = Object.entries(response.sources).filter(([source]) =>
        cfg.contacts.includes(source) || accounts.includes(source));
      // The index contains digests only. Forget it when filters change.
      const prior = new Set(state.checkedMessages || []);
      const records = [];
      for (const [source, r] of results)
        for (const { text, messageDate } of r.messages) {
          const kind = accounts.includes(source) ? 'public' : 'contact';
          const key = crypto
            .createHash('sha256')
            .update(JSON.stringify([source, text, messageDate, kind]))
            .digest('hex');
          if (!prior.has(key)) records.push({ source, kind, text, messageDate });
          prior.add(key);
        }
      const stats = records.length ? await receive(records, cfg, range) : { added: 0 };
      if (state.cfg !== cfg) return;
      state.checkedMessages = [...prior].slice(-10000);
      const anchors = new Map(Object.entries(state.anchors || {}));
      for (const [name, r] of results) if (r.anchors.length) anchors.set(name, r.anchors);
      state.anchors = Object.fromEntries(anchors);
      const previous = state.status.reader;
      const last = stamp();
      const lastBatch = records.length ? { last, checked: records.length, ...stats } :
        previous?.lastBatch || (previous?.checked ? {
          last: previous.last, checked: previous.checked, added: previous.added, skipped: previous.skipped,
          dates: previous.dates, duplicates: previous.duplicates,
        } : undefined);
      state.status.reader = {
        last, lastBatch,
        state: response.state,
        issues: response.issues,
        checked: records.length,
        skipped: stats.skipped,
        duplicates: stats.duplicates,
        added: stats.added,
        dates: stats.dates,
        details: results.map(([source, r]) => ({
          source, mode: r.mode, kind: accounts.includes(source) ? 'public' : 'contact',
          candidates: r.messages.length, cards: r.cards || 0,
        })),
      };
      if (results.length) state.status.lastReadable = stamp();
    } catch {
      if (cfg === state.cfg) state.status.reader = { last: stamp(), state: 'error', details: [], lastBatch: state.status.reader?.lastBatch };
    }
    persist();
  }
  function readWeixin() {
    if (!scanning) scanning = scan().finally(() => (scanning = null));
    return scanning;
  }
  function persist() {
    fs.writeFileSync(file + '.tmp', JSON.stringify(state));
    fs.renameSync(file + '.tmp', file);
  }
  function files() {
    return fs
      .readdirSync(inbox, { withFileTypes: true })
      .filter(
        (x) => x.isFile() && (/\.(json|xml|txt|rss|atom)$/i.test(x.name) || bridge.supported.test(x.name)),
      )
      .map((x) => x.name);
  }
  let running;
  async function collect() {
    const range = Engine.collectionWindow();
    const cfg = state.cfg || defaults,
      errors = [],
      sources = new Set(),
      names = files(),
      rows = [];
    for (const name of names) {
      try {
        const p = path.join(inbox, name);
        if (fs.statSync(p).size > 8388608) throw Error('文件超过 8 MB');
        if (bridge.supported.test(name)) {
          const src = name.match(/^联系人\.(.+?)(?:--.*?)?\.[^.]+$/)?.[1];
          if (!src) {
            errors.push('附件需要以「联系人.来源名--」开头');
            continue;
          }
          sources.add(src);
          if (cfg.contacts.includes(src))
            rows.push(...(await bridge.extract(src, path.extname(name).slice(1), fs.readFileSync(p))));
        } else rows.push(...decode(fs.readFileSync(p, 'utf8'), name));
      } catch (e) {
        errors.push(name + ' 读取失败');
      }
    }
    const urls = Engine.subscriptions(cfg);
    const results = await Promise.allSettled(
      urls.map(async ({ url: u, name }) => {
        const url = new URL(u);
        if (!['http:', 'https:'].includes(url.protocol)) throw Error('地址格式错误');
        const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw Error('HTTP ' + r.status);
        let n = 0;
        const buf = [];
        for await (const c of r.body) {
          n += c.length;
          if (n > 8388608) throw Error('内容太长');
          buf.push(c);
        }
        const body = Buffer.concat(buf).toString('utf8');
        const list = (url.hostname === 'mp.weixin.qq.com' ? article(body, url.href) : decode(body, '')).map(
          (r) => ({ ...r, kind: 'public' }),
        );
        if (list.length && !list.some((r) => r.source === name)) throw Error('账号名称不符');
        return list.filter((r) => r.source === name);
      }),
    );
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') rows.push(...r.value);
      else
        errors.push(
          `${urls[i].name} 的第 ${i + 1} 条地址${r.reason?.message === '账号名称不符' ? '与公众号名称不符' : '读取失败'}`,
        );
    });
    for (const r of rows) if (r.kind === 'contact') sources.add(r.source);
    if (cfg !== (state.cfg || defaults)) return state;
    const report = await readArticles(cfg, range);
    const enriched = await bridge.enrich(rows, cfg, article, undefined, range);
    const latest = state.cfg || defaults;
    if (state.cfg && state.cfg !== cfg) return state;
    bridge.keepPending(state, enriched.pending, latest);
    const excluded = rows.filter((r) => r.kind === 'public' && !Engine.permitted(r, latest)).length;
    const added = processRows(enriched.rows, latest, new Set(state.jobs.map((j) => j.id)), range, enriched.dates);
    state.jobs.unshift(...added);
    const d = new Date();
    state.status = {
      ...state.status,
      layout: Engine.layout(latest),
      month: Engine.month(d),
      last: d.toLocaleString('zh-CN', { hour12: false }),
      added: added.length + (report?.added || 0),
      files: names.length,
      excluded,
      dates: enriched.dates,
      errors,
      sources: [...sources],
    };
    persist();
    return state;
  }
  function run() {
    if (!running) running = collect().finally(() => (running = null));
    return running;
  }
  async function tick() {
    const d = new Date();
    if (!running && due(d, state.cfg?.time || defaults.time, state.lastDay)) {
      try {
        await run();
        state.lastDay = day(d);
        persist();
      } catch (e) {
        console.error('Daily import:', e.message);
      }
    }
  }
  function publicState() {
    return {
      cfg: state.cfg,
      jobs: state.jobs,
      pendingLinks: state.pendingLinks || [],
      status: { ...state.status, files: files().length },
    };
  }
  const assets = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/app.js': 'app.js',
    '/style.css': 'style.css',
    '/mark.svg': 'mark.svg',
    '/demo.js': 'demo.js',
    '/engine.js': 'engine.js',
  };
  const types = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.svg': 'image/svg+xml',
  };
  const server = http.createServer(async (req, res) => {
    function send(code, json) {
      res.writeHead(code, {
        'Content-Type': 'application/json;charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(json));
    }
    try {
      if (
        req.headers.host !== host + ':' + port ||
        (req.headers.origin && req.headers.origin !== 'http://' + host + ':' + port)
      )
        return send(403, {});
      const url = req.url.split('?')[0];
      if (req.method === 'GET' && Object.hasOwn(assets, url)) {
        const name = assets[url];
        res.writeHead(200, {
          'Content-Type': types[path.extname(name)] + ';charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Security-Policy':
            "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
        });
        res.end(fs.readFileSync(path.join(__dirname, 'public', name)));
        return;
      }
      if (req.method === 'GET' && url === '/api/state') return send(200, publicState());
      if (req.method === 'POST' && req.headers['content-type'] === 'application/json') {
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > (url === '/api/attachment' ? 11500000 : 128000)) return send(413, {});
        }
        if (url === '/api/windows') {
          if (!bridge.available()) return send(200, { choices: [] });
          return send(200, await bridge.worker({ op: 'choices' }));
        }
        if (url === '/api/articles') {
          const { text } = JSON.parse(body);
          const cfg = state.cfg;
          if (typeof text !== 'string' || !cfg || !Engine.followedNames(cfg).length) return send(400, {});
          const { urls, invalid } = Engine.articleURLs(text);
          if (!urls.length || urls.length > 30 || invalid.length) return send(400, {});
          if (cfg.articleLinks !== urls.join('\n')) {
            // Older pages send this endpoint directly without saving the link field first.
            state.cfg = { ...cfg, articleLinks: urls.join('\n') };
            delete state.status.articleReport;
            persist();
          }
          return send(200, await readArticles(state.cfg, Engine.collectionWindow()));
        }
        if (url === '/api/probe') {
          if (!bridge.available()) return send(200, { installed: false });
          const result = await bridge.worker({ op: 'probe' });
          return send(200, {
            installed: true,
            ocr: result.ocr,
            excel: result.excel,
            windows: result.windows.length,
            lists: result.windows.some((x) => x.lists.length),
          });
        }
        if (url === '/api/scan') {
          await readWeixin();
          return send(200, state.status.reader || {});
        }
        if (url === '/api/resolve') {
          const { link } = JSON.parse(body);
          state.resolved = [...new Set([...(state.resolved || []), bridge.key(link)])].slice(-2000);
          state.pendingLinks = (state.pendingLinks || []).filter((x) => x.url !== link);
          persist();
          return send(200, { ok: true });
        }
        if (url === '/api/attachment') {
          const { source, ext, data, messageDate } = JSON.parse(body);
          const cfg = state.cfg;
          if (!cfg?.contacts.includes(source) || typeof data !== 'string') return send(400, {});
          const rows = await bridge.extract(source, ext, Buffer.from(data, 'base64'));
          return send(200, await receive(rows.map((r) => ({ ...r, messageDate })), cfg));
        }
        if (url === '/api/settings') {
          const cfg = { ...defaults, articleLinks: state.cfg?.articleLinks || '', ...JSON.parse(body) };
          if (typeof cfg.articleLinks !== 'string') return send(400, {});
          const { urls, invalid } = Engine.articleURLs(cfg.articleLinks);
          if (invalid.length || urls.length > 30) return send(400, {});
          cfg.articleLinks = urls.join('\n');
          if (
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(cfg.time) ||
            !['contacts', 'names', 'types'].every((k) => Array.isArray(cfg[k])) ||
            (cfg.categories !== undefined &&
              (!Array.isArray(cfg.categories) || cfg.categories.some((x) => typeof x !== 'string'))) ||
            typeof cfg.feeds !== 'string' ||
            typeof cfg.followed !== 'string'
          )
            return send(400, {});
          if (!cfg.contacts.every((s) => typeof s === 'string' && s.trim())) return send(400, {});
          if (!cfg.autoWeixin || cfg.accountWindows !== state.cfg?.accountWindows ||
              cfg.followed !== state.cfg?.followed || JSON.stringify(cfg.contacts) !== JSON.stringify(state.cfg?.contacts))
            delete state.status.reader;
          const signature = (x) =>
            JSON.stringify([x?.categories, x?.cities, x?.companies, x?.contacts, x?.keywords, x?.followed, x?.accountWindows]);
          if (state.cfg?.articleLinks !== cfg.articleLinks || signature(state.cfg) !== signature(cfg))
            delete state.status.articleReport;
          if (signature(state.cfg) !== signature(cfg)) {
            state.checkedMessages = [];
            state.anchors = {};
            delete state.status.reader;
          }
          state.cfg = cfg;
          bridge.keepPending(state, [], cfg);
          state.anchors = Object.fromEntries(
            Object.entries(state.anchors || {}).filter(([k]) => cfg.contacts.includes(k) || (cfg.accountWindows && Engine.followedNames(cfg).includes(k))),
          );
          persist();
          return send(200, { ok: true });
        }
        if (url === '/api/contact') {
          const { source, text, messageDate } = JSON.parse(body);
          const cfg = state.cfg || defaults;
          if (typeof source !== 'string' || !cfg.contacts.includes(source) || typeof text !== 'string')
            return send(400, {});
          const rows = Engine.contactRows(source, text);
          return send(200, await receive(rows.map((r) => ({ ...r, messageDate })), cfg));
        }
        if (url === '/api/collect') {
          await run();
          await readWeixin();
          return send(200, publicState());
        }
      }
      send(404, {});
    } catch (e) {
      console.error(e.message);
      send(500, { error: '读取失败' });
    }
  });
  server.listen(port, host, () => {
    console.log(`InternCube http://${host}:${port}`);
    tick();
    setInterval(tick, 30000);
    readWeixin();
    setInterval(readWeixin, 60000);
  });
}
if (require.main === module) start();
module.exports = { decode, processRows, due, article };
