'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs'),
  path = require('node:path'),
  dns = require('node:dns').promises,
  https = require('node:https');
const Engine = require('./public/engine.js');
const python = path.join(__dirname, 'data', 'bridge-env', 'Scripts', 'python.exe');
const available = () => fs.existsSync(python);
const supported = /\.(xlsx?|csv|png|jpe?g|webp|bmp)$/i;
function worker(request) {
  return new Promise((resolve, reject) => {
    if (!available()) return reject(Error('本地组件尚未安装'));
    const child = spawn(python, ['-X', 'utf8', '-B', path.join(__dirname, 'bridge', 'worker.py')], {
      cwd: path.join(__dirname, 'data'),
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const timeout = setTimeout(() => child.kill(), request.op === 'scan' ? 90000 : 30000);
    const output = [];
    let bytes = 0;
    child.on('error', reject);
    child.stdin.on('error', () => {});
    child.stdout.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > 16 * 1024 * 1024) child.kill();
      else output.push(chunk);
    });
    child.on('close', () => {
      clearTimeout(timeout);
      try {
        const data = JSON.parse(Buffer.concat(output).toString().trim().split('\n').at(-1));
        if (data.error) throw Error(data.error);
        resolve(data);
      } catch {
        reject(Error('组件未能读取内容'));
      }
    });
    child.stdin.end(JSON.stringify(request));
  });
}
async function extract(source, ext, blob) {
  if (!supported.test('.' + ext) || blob.length > 8388608)
    throw Error('请使用 8 MB 内的 Excel、CSV 或图片');
  const { rows } = await worker({ op: 'extract', ext, data: blob.toString('base64') });
  if (!rows.length) throw Error('未识别出表头或海报文字');
  return rows.map((row) => ({ ...row, source, kind: 'contact' }));
}
function discover(text) {
  const links = [];
  for (const match of String(text || '').matchAll(/https:\/\/[^\s<>"'，。；【】（）「」]+/gi)) {
    try {
      const u = new URL(match[0].replace(/[),;.!]+$/, ''));
      if (u.username || u.password || u.port || u.href.length > 4096) continue;
      const ext = u.pathname.match(supported)?.[1].toLowerCase();
      const type =
        u.hostname === 'mp.weixin.qq.com'
          ? 'article'
          : ext ||
            (/^(docs\.qq\.com|[^.]+\.feishu\.cn|(?:www\.)?kdocs\.cn|docs\.google\.com|shimo\.im|onedrive\.live\.com)$/i.test(
              u.hostname,
            )
              ? 'sheet'
              : '');
      if (type) links.push({ url: u.href, type });
    } catch {}
  }
  return links;
}
// Only retrieve public HTTPS files. Follow neither local addresses nor redirects to arbitrary pages.
async function download(link) {
  const u = new URL(link);
  const records = await dns.lookup(u.hostname, { family: 4, all: true });
  const ip = records.find(
    ({ address }) =>
      !/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|198\.1[89]|2(?:2[4-9]|[3-5]\d))\./.test(
        address,
      ),
  );
  if (!ip) throw Error('地址不可用');
  return new Promise((resolve, reject) => {
    const r = https.get(
      u,
      {
        family: 4,
        agent: false,
        lookup: (_, opts, cb) => opts.all ? cb(null, [ip]) : cb(null, ip.address, 4),
        signal: AbortSignal.timeout(12000),
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          return reject(Error('页面需手动打开'));
        }
        const buf = [];
        let n = 0;
        res.on('error', reject);
        res.on('data', (chunk) => {
          n += chunk.length;
          if (n > 8388608) {
            res.destroy();
            reject(Error('超过大小限制'));
          } else buf.push(chunk);
        });
        res.on('end', () => resolve(Buffer.concat(buf)));
      },
    );
    r.on('error', reject);
  });
}
// Render public articles in a fresh, signed-out browser. Never use a personal browser profile.
async function articleBrowser() {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    ({ chromium } = require(path.resolve(path.dirname(process.execPath), '../node_modules/playwright')));
  }
  return chromium.launch({ channel: 'msedge', headless: true, timeout: 12000 });
}
async function renderArticle(browser, url, article) {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  try {
    await page.route('**/*', route => {
      const request = route.request();
      const u = new URL(request.url());
      const allowed = u.protocol === 'https:' && !u.port && request.method() === 'GET' &&
        (u.hostname === 'mp.weixin.qq.com' ||
          (u.hostname === 'res.wx.qq.com' && ['script','stylesheet'].includes(request.resourceType())));
      return allowed && !['image','media','font'].includes(request.resourceType()) ? route.continue() : route.abort();
    });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    if (new URL(page.url()).pathname.includes('captcha')) throw Error('微信要求手动验证');
    const html = await page.content();
    if (Buffer.byteLength(html) > 8388608) throw Error('超过大小限制');
    return article(html, url);
  } finally {
    await page.close().catch(() => {});
  }
}
async function articles(text, cfg, article, fetchBytes = download) {
  const { urls } = Engine.articleURLs(text);
  const result = { rows: [], total: urls.length, failed: 0, excluded: 0, details: [] };
  if (urls.length > 30 || !Engine.followedNames(cfg).length) return result;
  const browser = fetchBytes === download ? await articleBrowser().catch(() => null) : null;
  try {
    for (let i = 0; i < urls.length; i += 4) {
      const chunk = await Promise.allSettled(urls.slice(i, i + 4).map(async url =>
        browser ? renderArticle(browser, url, article) : article((await fetchBytes(url)).toString('utf8'), url)));
      for (const entry of chunk) {
        if (entry.status === 'rejected' || !entry.value.length) {
          result.failed++;
          const reason = entry.reason?.message;
          result.details.push(['微信要求手动验证', '未读取到文章正文', '正文为空', '无法识别公众号', '页面需手动打开', '超过大小限制'].includes(reason)
            ? reason : '读取失败，请检查链接或网络');
        } else if (!Engine.permitted(entry.value[0], cfg)) {
          result.excluded++;
          result.details.push('署名不在关注清单中');
        } else {
          result.rows.push(...entry.value);
          result.details.push('已读取');
        }
      }
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  return result;
}
async function enrich(rows, cfg, article, fetchBytes = download, range = Engine.collectionWindow()) {
  const dates = { outside: 0, undated: 0 };
  const output = [],
    pending = [],
    done = new Set();
  for (const r of rows) {
    if (r.kind !== 'contact' || !Engine.permitted(r, cfg)) {
      output.push(r);
      continue;
    }
    const date = Engine.publicationDate(r);
    if (Engine.dateIssue(r, range) === 'outside' ||
        (r.messageDate && Engine.dateIssue({ date: r.messageDate }, range) === 'outside')) {
      dates.outside++;
      continue;
    }
    const links = discover(r.text);
    // A link preview must not reintroduce an old article as a fresh chat posting.
    const preview = links.some(({ type }) => type === 'article');
    const hasJobText = /实习|招聘|招募|岗位|投递|intern/i.test(r.text?.replace(/https?:\/\/\S+/g, ''));
    if (!links.length || r.company || r.role || (!preview && hasJobText && /薪资|日薪|到岗|职责|工作地点/.test(r.text)))
      output.push(r);
    for (const { url, type } of links) {
      if (done.has(url)) continue;
      done.add(url);
      const defer = (reason) => {
        if (date) pending.push({ source: r.source, url, reason, date });
        else dates.undated++;
      };
      if (type === 'sheet') {
        defer('在线表格，打开后导出文件');
        continue;
      }
      if (type === 'article' && !Engine.followedNames(cfg).length) continue;
      if (done.size > 30) {
        defer('本次链接较多，待补录');
        continue;
      }
      try {
        const body = await fetchBytes(url);
        if (type === 'article') {
          const parts = article(body.toString('utf8'), url);
          output.push(...parts.filter((p) => Engine.permitted(p, cfg)));
        } else {
          const items = await extract(r.source, type, body);
          output.push(...items.map((x) => ({ ...x, messageDate: date, url: x.url || url })));
        }
      } catch {
        defer('无法直接读取，请打开原文或导入文件');
      }
    }
  }
  return { rows: output, pending, dates };
}
function key(link) {
  return require('node:crypto').createHash('sha256').update(String(link)).digest('hex');
}
function keepPending(state, pending, cfg) {
  const items = new Map((state.pendingLinks || []).map((x) => [x.url, x]));
  for (const item of pending)
    if (!(state.resolved || []).includes(key(item.url))) items.set(item.url, item);
  const range = Engine.collectionWindow();
  state.pendingLinks = [...items.values()]
    .filter((x) => cfg.contacts.includes(x.source) && !Engine.dateIssue(x, range))
    .slice(-150);
}
module.exports = { articles, key, worker, available, extract, supported, discover, enrich, keepPending };
