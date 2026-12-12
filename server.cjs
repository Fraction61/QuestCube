'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  crypto = require('node:crypto');
const Engine = require('./public/engine.js');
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
  const date = byId('publish_time').match(/\d{4}-\d{2}-\d{2}/)?.[0];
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
      const d = new Date(tag(part, 'pubDate') || tag(part, 'published') || tag(part, 'updated'));
      return {
        source: name,
        kind: 'public',
        date: isNaN(d) ? '' : Engine.month(d),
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
function processRows(rows, cfg, known) {
  const added = [];
  for (const row of rows) {
    if (!row.title && !row.text && !row.company) continue;
    if (
      !row.company &&
      !row.role &&
      !row.types?.length &&
      !/实习|招聘|招募|岗位|投递|intern/i.test(row.title + ' ' + row.text)
    )
      continue;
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
      row.date,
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
const day = (d) => Engine.month(d) + '-' + String(d.getDate()).padStart(2, '0');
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
  function persist() {
    fs.writeFileSync(file + '.tmp', JSON.stringify(state));
    fs.renameSync(file + '.tmp', file);
  }
  function files() {
    return fs
      .readdirSync(inbox, { withFileTypes: true })
      .filter((x) => x.isFile() && /\.(json|xml|txt|rss|atom)$/i.test(x.name))
      .map((x) => x.name);
  }
  let running;
  async function collect() {
    const cfg = state.cfg || defaults,
      errors = [],
      sources = new Set(),
      names = files(),
      rows = [];
    for (const name of names) {
      try {
        const p = path.join(inbox, name);
        if (fs.statSync(p).size > 8388608) throw Error('文件超过 8 MB');
        rows.push(...decode(fs.readFileSync(p, 'utf8'), name));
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
    const latest = state.cfg || defaults;
    const excluded = rows.filter((r) => r.kind === 'public' && !Engine.permitted(r, latest)).length;
    const added = processRows(rows, latest, new Set(state.jobs.map((j) => j.id)));
    state.jobs.unshift(...added);
    const d = new Date();
    state.status = {
      layout: Engine.layout(latest),
      month: Engine.month(d),
      last: d.toLocaleString('zh-CN', { hour12: false }),
      added: added.length,
      files: names.length,
      excluded,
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
      if (req.method === 'GET' && url === '/api/state')
        return send(200, { ...state, status: { ...state.status, files: files().length } });
      if (req.method === 'POST' && req.headers['content-type'] === 'application/json') {
        let body = '';
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 128000) return send(413, {});
        }
        if (url === '/api/settings') {
          const cfg = { ...defaults, ...JSON.parse(body) };
          if (
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(cfg.time) ||
            !['contacts', 'names', 'types'].every((k) => Array.isArray(cfg[k])) ||
            (cfg.categories !== undefined &&
              (!Array.isArray(cfg.categories) || cfg.categories.some((x) => typeof x !== 'string'))) ||
            typeof cfg.feeds !== 'string' ||
            typeof cfg.followed !== 'string'
          )
            return send(400, {});
          state.cfg = cfg;
          persist();
          return send(200, { ok: true });
        }
        if (url === '/api/contact') {
          const { source, text } = JSON.parse(body);
          const cfg = state.cfg || defaults;
          if (typeof source !== 'string' || !cfg.contacts.includes(source) || typeof text !== 'string')
            return send(400, {});
          const rows = Engine.contactRows(source, text);
          const candidates = processRows(rows, cfg, new Set());
          const known = new Set(state.jobs.map((j) => j.id));
          const added = candidates.filter((j) => !known.has(j.id));
          state.jobs.unshift(...added);
          state.status = { ...state.status, layout: Engine.layout(cfg), month: Engine.month() };
          persist();
          return send(200, {
            added: added.length,
            duplicates: candidates.length - added.length,
            skipped: rows.length - candidates.length,
          });
        }
        if (url === '/api/collect') return send(200, await run());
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
  });
}
if (require.main === module) start();
module.exports = { decode, processRows, due, article };
