const test = require('node:test');
const assert = require('node:assert/strict');
const {Space, validate, combine, importGuest} = require('../docs/cloud-store.js');

function sample(name = '甲') {
  return {cfg:{cities:'上海', companies:'', categories:[]},active:'c1',
    jobs:[{id:'a', title:name, types:[0]}],trash:[],
    cubes:[{id:'c1',name:'研究',colors:[0,1,2,3,4,5],faces:[['a'],[],[],[],[],[]],
      stash:[['行研',{ids:['a'],removed:['a'],color:1}]]}]};
}
test('guest import opens the populated month and preserves customized account cubes',()=>{
  const guest = sample();
  guest.cubes[0].id = guest.active = '2026-12';
  const account = {...sample(),active:'demo',jobs:[],cubes:[
    {id:'demo',name:'示例',colors:[0,1,2,3,4,5],faces:[[],[],[],[],[],[]]},
    {id:'2026-12',name:'2026 年 12 月',colors:[0,1,2,3,4,5],faces:[[],[],[],[],[],[]]}]};
  const next = validate(importGuest(account,guest));
  assert.equal(next.active,guest.active);
  assert.equal(next.cubes.length,2);
  assert.deepEqual(next.cubes[1],guest.cubes[0]);
  assert.deepEqual(importGuest(next,guest),next);
  assert.equal(account.jobs.length,0);
  account.cubes[1].colors[0]=3;
  const kept = validate(importGuest(account,guest));
  assert.equal(kept.cubes.length,3);
  assert.equal(kept.cubes[1].colors[0],3);
  assert.equal(kept.cubes[2].custom,true);
});
function cloud() {
  return {
    row:null, commits:0,
    async read(full) {
      return !this.row || full ? this.row : {version:this.row.version};
    },
    async write(base,version,payload) {
      if ((this.row?.version || null) !== base) return null;
      this.row = {version, payload, updated_at:'2026-12-17'};
      this.commits++;
      return this.row;
    }
  };
}
function disk() {
  return {
    async read(){return this.value;},
    async write(stamp,row) {
      if (stamp !== this.value?.stamp) throw Error('stale');
      this.value = row;
    },
    close(){}
  };
}
async function device(remote, store = disk()) {
  const s = new Space({disk:store,remote,check:validate,apply:data=>s.current=data,
    canApply:()=>!s.editing,status:state=>s.state=state});
  await s.open();
  return s;
}
test('no automatic guest upload; first write and clean pull include settings and trash', async () => {
  const remote = cloud(), a = await device(remote), b = await device(remote);
  await a.sync();
  assert.equal(a.state,'first');
  assert.equal(remote.commits,0);
  const data = sample();
  data.trash.push({...data.cubes.pop(),trashId:'bin'});
  data.active='';
  await a.edit(data); await a.sync(); await b.sync();
  assert.deepEqual(b.current,data);
  assert.equal(a.row.dirty,false);
  await b.sync();assert.equal(remote.commits,1);
});
test('follow-up note, stage history and removal sync both ways, without duplicating old guest jobs',async()=>{
  const remote=cloud(), a=await device(remote), b=await device(remote);
  const data=sample(), guest=sample();
  const tracker=require('../docs/tracker.js');
  data.jobs[0].progress=tracker.update(data.jobs[0],'interview','2026-12-21','准备作品集','2026-12-17');
  await a.edit(data); await a.sync(); await b.sync();
  assert.deepEqual(b.current,data);
  assert.deepEqual(importGuest(b.current,guest),data);
  const edited=structuredClone(data);
  edited.jobs[0].progress.note='另一份笔记';
  assert.equal(importGuest(data,edited).jobs.length,2);
  delete b.current.jobs[0].progress;
  await b.edit(b.current);await b.sync();await a.sync();
  assert.deepEqual(a.current,guest);
});

test('concurrent first writes and conflicting copies keep both job references',async()=>{
  const remote=cloud(), a=await device(remote), b=await device(remote);
  await a.edit(sample('甲'));await b.edit(sample('乙'));
  await a.sync();await b.sync();
  assert.equal(b.state,'conflict');
  assert.equal(remote.commits,1);
  await b.resolve('both');await b.sync();await a.sync();
  const {jobs,cubes}=a.current;
  assert.deepEqual(jobs.map(j=>j.title),['甲','乙']);
  assert.equal(cubes.length,2);
  assert.notEqual(cubes[0].id,cubes[1].id);
  assert.deepEqual(cubes[1].faces[0],[jobs[1].id]);
  assert.deepEqual(cubes[1].stash[0][1].removed,[jobs[1].id]);
});
test('offline edits survive restart and edits made in flight remain dirty',async()=>{
  const remote=cloud(), store=disk();
  const a=await device(remote,store);
  await a.edit(sample());await a.close();
  const b=await device(remote,store);
  assert.ok(b.row.dirty);
  const send=remote.write.bind(remote);
  remote.write=async(...args)=>{await b.edit(sample('更新'));return send(...args);};
  await b.sync();assert.ok(b.row.dirty);
  remote.write=send;await b.sync();
  assert.equal(JSON.parse(remote.row.payload).jobs[0].title,'更新');
  assert.equal(b.row.dirty,false);
});
test('lost acknowledgement is recovered without duplicating a commit',async()=>{
  const remote=cloud(), store=disk(), a=await device(remote,store);
  await a.edit(sample());
  const send=remote.write.bind(remote);
  remote.write=async(...args)=>{await send(...args);throw Error('timeout');};
  await assert.rejects(a.sync(),/timeout/);
  const b=await device(remote,store);
  await b.sync();
  assert.equal(remote.commits,1);
  assert.equal(b.row.dirty,false);
});
test('stale tabs cannot clobber offline data; clean signout erases cache',async()=>{
  const remote=cloud(), store=disk(), a=await device(remote,store), b=await device(remote,store);
  await a.edit(sample());
  await assert.rejects(b.edit(sample('乙')),/stale/);
  assert.equal(b.blocked,'stale');
  await b.sync();assert.equal(remote.commits,0);
  await a.sync();await a.close(true);
  assert.equal(await store.read(),null);
});
test('incoming updates wait for active edits; resolving to cloud cannot overwrite newer remote',async()=>{
  const remote=cloud(), a=await device(remote), b=await device(remote);
  await a.edit(sample());await a.sync();await b.sync();
  b.editing=true;
  await a.edit(sample('云端'));await a.sync();await b.sync();
  assert.equal(b.state,'waiting');assert.deepEqual(b.current,sample());
  await b.edit(sample('本机'));await b.sync();assert.equal(b.state,'conflict');
  await a.edit(sample('云端2'));await a.sync();
  await b.resolve('local');await b.sync();
  assert.ok(b.conflict);assert.deepEqual(JSON.parse(remote.row.payload),sample('云端2'));
  await b.resolve('cloud');assert.deepEqual(b.current,sample('云端2'));
  assert.equal(b.row.dirty,false);
});
test('invalid data is rejected, and merging identical libraries is idempotent',()=>{
  assert.deepEqual(combine(sample(),sample()),sample());
  const bad=sample();
  bad.cubes[0].faces[0]=['missing-job'];
  assert.throws(()=>validate(bad),/invalid/);
  assert.throws(()=>validate({...sample(),jobs:[]}),/invalid/);
});
test('corrupt incoming data and disappeared remote never reset a valid local copy',async()=>{
  const remote=cloud(), a=await device(remote);
  await a.edit(sample());await a.sync();
  remote.row={version:'new',payload:'{}'};
  await assert.rejects(a.sync(),/invalid/);
  remote.row=null;
  await assert.rejects(a.sync(),/missing/);
  assert.deepEqual(JSON.parse(a.row.payload),sample());
});
