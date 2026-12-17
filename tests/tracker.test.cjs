const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const T = require('../docs/tracker.js');
const today = '2026-12-17';
test('local and hosted pages use the same tracker, loaded before the app',()=>{
  const read = name => fs.readFileSync(require.resolve('../'+name),'utf8');
  assert.equal(read('public/tracker.js'),read('docs/tracker.js'));
  for (const dir of ['public','docs']) assert.match(read(dir+'/index.html'),/tracker\.js[^]*app\.js/);
});
test('due list prioritizes late reminders, ignores demos and excludes completed outcomes',()=>{
  const data = [
    {id:'i',progress:{stage:'interview',due:'2026-12-19'}},
    {id:'b',progress:{stage:'test',due:today,note:'准备 Python',history:[]},city:'上海'},
    {id:'a',progress:{stage:'saved',due:'2026-12-16'}},
    {id:'d',demo:true,progress:{stage:'applied',due:today}},
    {id:'o',progress:{stage:'offer',due:today}}, {id:'n'}
  ];
  const rows = T.rows(data,today);
  assert.deepEqual(rows.map(r=>r.job.id),['a','b','i','n','o']);
  assert.deepEqual(T.search(rows,'due','').map(r=>r.job.id),['a','b']);
  assert.deepEqual(T.search(rows,'pending','python 上海').map(r=>r.job.id),['b']);
  assert.equal(T.search(rows,'offer','').length,1);
  assert.equal(T.search(T.rows(data,'2026-12-19'),'due','').length,3);
});
test('editing notes does not create a stage change, closing a job removes its due date',()=>{
  const j = {};
  j.progress=T.update(j,'saved',today,'  第一版 ',today);
  assert.equal(j.progress.note,'第一版');
  j.progress=T.update(j,'saved',today,'第二版',today);
  assert.equal(j.progress.history.length,1);
  j.progress=T.update(j,'offer',today,'第二版','2026-12-18');
  assert.equal(j.progress.due,'');
  assert.deepEqual(j.progress.history.map(h=>h.stage),['saved','offer']);
  assert.equal(T.update(j,'none','',''),null);
});
test('invalid stages and dates are ignored on read and rejected on entry',()=>{
  const bad=T.read({progress:{stage:'__proto__',note:1,due:'2026-02-31',history:[null,{stage:'<i>',day:today}]}});
  assert.deepEqual(bad,{stage:'none',note:'',due:'',history:[]});
  assert.throws(()=>T.update({},'other',today,''),/stage/);
  assert.throws(()=>T.update({},'test','2027-02-29',''),/date/);
  assert.equal(T.day(new Date(2028,1,29,0,5)),'2028-02-29');
});
