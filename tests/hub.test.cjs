'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Kit=require('../docs/hub.js'),Engine=require('../docs/engine.js'),Tracker=require('../docs/tracker.js');
const job={company:'示例',title:'行业研究实习生',city:'上海',progress:{note:'private'},
  source:'private.xlsx',text:'private@example.invalid https://private.invalid',id:'private'};
test('publication has only previewed fields and explicit application contacts',()=>{
  const copy=Kit.fromJob({...job,application:'投递简历',url:'https://apply.invalid',email:'jobs@example.invalid'},Engine);
  assert.deepEqual(Object.keys(copy),['key',...Object.keys(Kit.fields)]);
  assert.equal(copy.application,'投递简历\nhttps://apply.invalid\njobs@example.invalid');
  assert.doesNotMatch(JSON.stringify(copy),/private/);
  assert.equal(Kit.fromJob(job,Engine).application,'');
  assert.equal(Kit.fromJob({...job,kind:'excel',url:'https://private.invalid'},Engine).application,'');
});
test('collection keeps feed reference with independent private identity and state',()=>{
  const feed={org:'A',title:'实习',id:crypto.randomUUID()};
  const j={...job,key:crypto.randomUUID(),demo:true};
  const a=Kit.privateCopy(feed,j,Engine),b=Kit.privateCopy(feed,j,Engine);
  assert.notEqual(a.id,b.id);
  assert.equal(a.originFeed,feed.id);assert.equal(a.originKey,j.key);
  assert.equal(a.source,'A · 实习');assert.equal(a.text,'');
  assert.equal(a.progress,undefined);assert.equal(a.demo,undefined);
  j.company='changed';assert.equal(a.company,'示例');
  assert.ok(Engine.destinations(a,Engine.categories).includes(0));
});
test('deadline includes the entire publication day in Shanghai',()=>{
  const j={until:'2026-12-16'};
  assert.ok(Kit.inDate(j,new Date('2026-12-16T15:59:59Z')));
  assert.equal(Kit.inDate(j,new Date('2026-12-16T16:00:00Z')),false);
  assert.ok(Kit.inDate({}));
});
test('weekly summary counts distinct jobs per stage, including year boundary',()=>{
  const history=[['2026-12-26','test'],['2026-12-27','applied'],['2026-12-28','applied'],
    ['2027-01-02','interview'],['2027-01-03','offer']].map(([day,stage])=>({stage,day}));
  const one={progress:{history}};
  const two={progress:Tracker.update({},'applied','','','2027-01-02')};
  assert.deepEqual(Kit.report([one,two,{...one,demo:true},{}],'2027-01-02'),
    {first:'2026-12-27',counts:{applied:2,test:0,interview:1,offer:0}});
});
test('calendar preserves Unicode, escapes punctuation and excludes private notes',()=>{
  const j={...job,id:'1',company:'示例,一;二\n三\\四'+'中文🧊'.repeat(22),
    progress:Tracker.update({},'test','2027-01-02','private','2027-01-01')};
  const ics=Kit.calendar(Tracker.rows([j,{...j,demo:true},{}]),new Date('2027-01-01T12:00:00Z'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  for(const line of ics.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length,1);
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270102'));
  assert.ok(ics.replaceAll('\r\n ','').includes('示例\\,一\\;二\\n三\\\\四'+'中文🧊'.repeat(22)));
  assert.doesNotMatch(ics,/private/);
});
