'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const Engine = require('./public/engine.js');
const host = '127.0.0.1';
const port = Number(process.env.PORT || 4317);
const publicShare = process.env.QUESTCUBE_PUBLIC_SHARE === '1';
const data = path.join(process.env.INTERN_CUBE_STORE || __dirname, 'data');
const legacy = path.join(data, 'collector.json');
const store = path.join(data, 'excel.json');
const prepared = path.join(data, 'prepared.json');
const python = path.join(__dirname, 'data', 'bridge-env', 'Scripts', 'python.exe');
const maxBytes = 8 * 1024 * 1024;

function filters(cfg = {}) {
  return { categories: Engine.filters(cfg), cities: String(cfg.cities || ''), companies: String(cfg.companies || '') };
}
function extract(blob, ext) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(python)) return reject(Error('请先运行 Install-Bridge.cmd 安装表格组件'));
    const proc = spawn(python, ['-B', '-X', 'utf8', path.join(__dirname, 'bridge', 'attachments.py'), ext],
      { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    const timer = setTimeout(() => proc.kill(), 35000);
    const chunks = [];
    let length = 0;
    proc.on('error', () => reject(Error('无法启动表格组件')));
    proc.stdin.on('error', () => {});
    proc.stdout.on('data', chunk => {
      length += chunk.length;
      if (length > 32 * 1024 * 1024) proc.kill();
      else chunks.push(chunk);
    });
    proc.on('close', () => {
      clearTimeout(timer);
      try {
        const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (result.error) reject(Error(result.error));
        else resolve(result);
      } catch { reject(Error('读取未完成，请拆分工作簿后重试')); }
    });
    proc.stdin.end(blob);
  });
}
function start() {
  fs.mkdirSync(data, {recursive: true});
  // Migrate only filters and previously archived jobs. The old file is kept for rollback.
  const file = fs.existsSync(store) ? store : legacy;
  const saved = !publicShare && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const state = { cfg: filters(saved.cfg || {}), jobs: saved.jobs || [] };
  function persist() {
    fs.writeFileSync(store + '.tmp', JSON.stringify(state));
    fs.renameSync(store + '.tmp', store);
  }
  if (!publicShare && !fs.existsSync(store)) persist();
  const assets = new Set(['index.html','mark.svg','style.css','app.js','tracker.js','engine.js','demo.js','excel.js']);
  const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
  const server = http.createServer(async (req, res) => {
    function send(code, body) {
      res.writeHead(code, {'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'});
      res.end(JSON.stringify(body));
    }
    try {
      if (!publicShare && (req.headers.host !== host + ':' + port ||
          (req.headers.origin && req.headers.origin !== 'http://' + host + ':' + port))) return send(403, {});
      if (publicShare && req.headers.origin && !req.headers.origin.startsWith('https://')) return send(403, {});
      const url = new URL(req.url, 'http://' + host);
      const asset = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      if (req.method === 'GET' && assets.has(asset)) {
        res.writeHead(200, {
          'Content-Type': types[path.extname(asset)] + ';charset=utf-8', 'Cache-Control':'no-cache',
          'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
        });
        return res.end(fs.readFileSync(path.join(__dirname,'public',asset)));
      }
      if (req.method === 'GET' && url.pathname === '/api/state')
        return send(200, {...state, excel:fs.existsSync(python),
          prepared:!publicShare && fs.existsSync(prepared) ? JSON.parse(fs.readFileSync(prepared, 'utf8')) : undefined});
      if (req.method !== 'POST' || !['/api/settings', '/api/excel'].includes(url.pathname)) return send(404, {});
      const excel = url.pathname === '/api/excel';
      if (req.headers['content-type'] !== (excel ? 'application/octet-stream' : 'application/json')) return send(415, {});
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > (excel ? maxBytes : 128000)) return send(413,{error:'文件过大，请拆分后导入'});
        chunks.push(chunk);
      }
      const blob = Buffer.concat(chunks);
      if (excel) {
        const ext = url.searchParams.get('ext');
        if (!['xls','xlsx','csv'].includes(ext)) return send(400,{error:'请选择 Excel 或 CSV 文件'});
        return send(200, await extract(blob, ext));
      }
      const cfg = JSON.parse(blob.toString('utf8'));
      if (!Array.isArray(cfg.categories) || !cfg.categories.every(x => typeof x === 'string')) return send(400, {});
      if (!publicShare) { state.cfg = filters(cfg); persist(); }
      send(200, {ok:true});
    } catch (e) { send(400, {error:e.message}); }
  });
  server.listen(port, host, () => console.log(`QuestCube http://${host}:${port}`));
}
// Stage a spreadsheet supplied locally without exposing a filesystem reader over HTTP.
async function prepare(file) {
  const ext = path.extname(file).slice(1).toLowerCase();
  if (!['xlsx','xls','csv'].includes(ext) || fs.statSync(file).size > maxBytes) throw Error('不支持的表格或文件过大');
  const {cfg, jobs} = JSON.parse(fs.readFileSync(store, 'utf8'));
  const blob = fs.readFileSync(file);
  const {sheets} = await extract(blob, ext);
  const rows = sheets.flatMap(sheet => sheet.rows.map(row => ({...row,
    source:`${path.basename(file)} · ${sheet.name} · 第 ${row.line} 行`})));
  const preview = Engine.preview(rows, cfg, jobs, '');
  const selected = rows.filter((_,i) => !preview[i].reason);
  if (!selected.length) throw Error('没有符合筛选条件的新岗位');
  const id = require('node:crypto').createHash('sha256').update(blob).update(JSON.stringify(cfg)).digest('hex');
  fs.writeFileSync(prepared+'.tmp', JSON.stringify({id,rows:selected}));
  fs.renameSync(prepared+'.tmp', prepared);
  console.log(`共识别 ${rows.length} 个岗位，准备导入 ${selected.length} 个`);
}
if (require.main === module) {
  if (process.argv[2] === '--prepare') prepare(process.argv[3]).catch(err => {console.error(err.message);process.exitCode=1;});
  else start();
}
module.exports = { extract };
