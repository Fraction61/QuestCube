const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const read = (dir, name) => fs.readFileSync(path.join(__dirname, '..', dir, name), 'utf8');

function restore(dir, text, filters = false) {
  const src = read(dir, 'app.js');
  const Engine = require('../' + dir + '/engine.js');
  const demo = vm.runInNewContext(read(dir, 'demo.js') + ';samples()', {Engine});
  const db = {jobs:[], cfg:{categories:[],cities:'原筛选',companies:''}};
  const QuestCloud = dir === 'docs' ? require('../docs/cloud-store.js') : undefined;
  const controls = {'#restoreFilters':{checked:filters},'[data-act=confirmRestore]':{}};
  let preview, failure;
  const ctx = {online:false,Engine, demo, db, QuestCloud, window:{QuestCloud}, palette:Array(9).fill(true),
    $:id=>controls[id], modal:(_, html)=>preview=html, notice:s=>failure=s, actions:()=>'', notify(){},
    change:fn=>fn(), layer:0, clip:null, dialog:{close(){}}, monthly(){}};
  vm.runInNewContext(src.slice(src.indexOf('function cleanConfig'),src.indexOf('db.cfg = cleanConfig')) +
    src.slice(src.indexOf('function restoreText(')), ctx);
  ctx.restoreText(text);
  assert.equal(db.jobs.length, 0);
  return {preview,failure,db,confirm:controls['[data-act=confirmRestore]'].onclick};
}

function sample() {
  return {active:'one',cfg:{categories:['A'],cities:'上海',companies:''},trash:[],
    jobs:[{id:'role',title:'研究实习生',types:[0]}],
    cubes:[{id:'one',name:'一月',colors:[0,1,2,3,4,5],faces:[['role'],[],[],[],[],[]]}]};
}
for (const dir of ['docs','public']) {
  test(dir + ' file and pasted backups preview counts before mutation, with optional filters',()=>{
    for (const selected of [true,false]) {
      const input = sample();
      input.jobs[0].progress = {stage:'test',due:'2026-12-21',note:'准备笔试',history:[{stage:'test',day:'2026-12-17'}]};
      const result = restore(dir, '\uFEFF' + JSON.stringify(input), selected);
      assert.match(result.preview,/1 条正式岗位/);
      result.confirm();
      assert.equal(JSON.stringify(result.db.jobs), JSON.stringify(input.jobs));
      assert.equal(result.db.cubes[0].faces[0][0], 'role');
      assert.equal(result.db.cfg.cities,selected?'上海':'原筛选');
    }
  });
  test(dir + ' rejects broken JSON, duplicate IDs and orphaned references in the recycle bin',()=>{
    const input = sample();
    for (const bad of ['{','{}', JSON.stringify({...input,jobs:[]}),
      JSON.stringify({...input,jobs:input.jobs.concat(input.jobs)}),
      JSON.stringify({...input,trash:[{...input.cubes[0],id:'bin',faces:[['X'],[],[],[],[],[]]}]})]) {
      const result = restore(dir,bad);
      assert.match(result.failure,/未替换/);
      assert.equal(result.confirm,undefined);
    }
  });
  test(dir + ' earlier manual records without a title can still be restored',()=>{
    const data = sample();
    delete data.jobs[0].title;
    const result = restore(dir, JSON.stringify(data));
    result.confirm();
    assert.equal(result.db.jobs[0].title,'');
  });
  test(dir + ' guest storage failures do not replace a saved library',()=>{
    const src = read(dir,'app.js');
    for (const getItem of [()=>'{',()=>{throw new Error('storage disabled');}]) {
      let writes=0;
      const ctx={localStorage:{getItem,setItem(){writes++},removeItem(){writes++}},dataKey:'db',window:{},notify(){}};
      vm.runInNewContext(src.slice(src.indexOf('let guestReadFailed'),src.indexOf('let db = readGuest')) +
        src.slice(src.indexOf('function save('),src.indexOf('function checkpoint(')) +
        ';readGuest();save()',ctx);
      assert.equal(writes,0);
    }
  });
}
test('production HTTP upgrades before auth and preserves the shared link',()=>{
  for (const hostname of ['questcube.cn','www.questcube.cn','fraction61.github.io']) {
    const href = 'http://' + hostname + '/?feed=example#test';
    const calls = [];
    const location = {hostname,protocol:'http:',href,replace:target=>calls.push(target)};
    vm.runInNewContext(read('docs','account.js'), {location});
    assert.deepEqual(calls, ['https://' + hostname + '/?feed=example#test']);
  }
});
test('offline shell registration stays scoped to the deployed QuestCube sites',()=>{
  for (const hostname of ['fraction61.github.io','questcube.cn','www.questcube.cn','auth.questcube.cn','localhost']) {
    const calls = [];
    const serviceWorker = {async register(path) { calls.push(path); }};
    vm.runInNewContext(read('docs','account.js'), {navigator:{serviceWorker},location:{hostname},window:{}});
    const expected = hostname === 'auth.questcube.cn' || hostname === 'localhost' ? [] : ['./offline.js'];
    assert.deepEqual(calls, expected, hostname);
  }
});
test('offline version matches every local script and stylesheet',()=>{
  const index = read('docs','index.html'), sw = read('docs','offline.js');
  for (const [,asset] of index.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (!asset.startsWith('https://')) assert.ok(sw.includes("'" + asset + "'"),asset);
  }
});
