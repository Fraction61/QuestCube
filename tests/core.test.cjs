const test = require('node:test'),
  assert = require('node:assert/strict');
const Engine = require('../public/engine.js');
const { size, snap, parse } = Engine;
const { preview, destinations, layout } = Engine;
const { collectionWindow, dateOnly } = Engine;
const range = collectionWindow(new Date(2026, 11, 12));
test('application contacts work for earlier imports, merged instructions and pasted posts', () => {
  const url = 'https://example.org/apply?role=quant&source=campus';
  const email = 'hr+intern@example.org';
  const both = [{kind:'url', value:url}, {kind:'email', value:email}];
  for (const engine of [Engine, require('../docs/engine.js')]) {
    const contacts = engine.applicationContacts;
    assert.deepEqual(contacts({url, email}), both);
    assert.deepEqual(contacts({application:`网申：${url}，或发至${email}（备注学校）`, url, email}), both);
    assert.deepEqual(contacts(engine.parse({text:`投递链接：${url}。\n邮箱：${email}`})), both);
    assert.deepEqual(contacts({application:`发至${email}`, kind:'excel', text:`其他内容\n${url}`, url}), both.slice(1));
    assert.deepEqual(contacts({application:'公众号内投递', url:'javascript:alert(1)'}), []);
    assert.deepEqual(contacts({application:'邮件投递：mailto:intern@example.org?subject=resume'}),
      [{kind:'email',value:'intern@example.org'}]);
    assert.deepEqual(contacts({}), []);
  }
});

test('Pages keeps physical rows aligned for merged applications and embedded mail links', async () => {
  const vm = require('node:vm'), fs = require('node:fs');
  const matrix = [['公司','岗位','投递链接'],[],['甲公司','量化实习','申请入口'],[],['乙公司','行研实习','发简历']];
  const sheet = {'!ref':'B3:D7', '!merges':[{s:{r:4,c:3},e:{r:5,c:3}}],
    D5:{l:{Target:'https://example.org/apply'}}, D7:{l:{Target:'mailto:hr@example.org?subject=CV'}}};
  const XLSX = {
    read: () => ({Workbook:{Sheets:[{name:'实习'}]}, Sheets:{实习:sheet}}),
    utils: {
      decode_range: () => ({s:{r:2,c:1}}), encode_cell: ({r,c}) => String.fromCharCode(65+c)+(r+1),
      sheet_to_json: (ws, options) => options.blankrows ? matrix : matrix.filter(row => row.length),
    },
  };
  const context = vm.createContext({window:{XLSX}, XLSX, Engine});
  vm.runInContext(fs.readFileSync(require.resolve('../docs/pages-sheet.js'), 'utf8'), context);
  const {sheets} = await context.parsePagesWorkbook({arrayBuffer: () => new ArrayBuffer(0)});
  const rows = Array.from(sheets[0].rows);
  assert.deepEqual(rows.map(r => r.line), [5,7]);
  assert.deepEqual(rows.map(r => Engine.applicationContacts(Engine.parse(r))), [
    [{kind:'url', value:'https://example.org/apply'}], [{kind:'email', value:'hr@example.org'}],
  ]);
});

test('square limits and exact half-column release', () => {
  assert.deepEqual(
    [0, 1, 3, 4, 5, 9, 10, 16, 17, 25, 26, 50].map(size),
    [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5],
  );
  assert.deepEqual(
    [0.5, 0.51, -0.5, -0.51, 1.5, 12, -20].map((v) => snap(2, v, 5)),
    [2, 3, 2, 1, 3, 5, 0],
  );
});
test('active categories reorder faces and retain the shared cross-category face across groups', () => {
  const { layout, destinations, filters } = require('../public/engine.js');
  const cfg = { categories: ['量化', '行研', '咨询', '一级市场', '买方研究', '游戏策划', '行研'] };
  assert.deepEqual(filters(cfg), ['量化研究', '行业研究', '咨询', '一级市场', '买方研究', '游戏策划']);
  const j = parse({ text: '云海证券 游戏策划与量化实习' }, cfg);
  assert.deepEqual(destinations(j, layout(cfg)), [0, 6, 5]);
  assert.equal(parse({ text: '某公司 产品实习生' }, cfg), null);
  assert.deepEqual(destinations(j, layout({ categories: ['游戏策划'] })), [0]);
  assert.deepEqual(destinations(j, layout({})), [1]);
  assert.deepEqual(
    destinations(
      parse({ text: '产品实习生', types: ['产品经理'] }, { categories: ['产品经理'] }),
      layout({ categories: ['咨询', '产品经理'] }),
    ),
    [1],
  );
});
test('calendar month clamps the start at the preceding month end and crosses years', () => {
  assert.deepEqual(range, { start: '2026-11-12', end: '2026-12-12' });
  assert.equal(collectionWindow(new Date(2024, 2, 31)).start, '2024-02-29');
  assert.equal(collectionWindow(new Date(2025, 2, 31)).start, '2025-02-28');
  assert.equal(collectionWindow(new Date(2026, 0, 1)).start, '2025-12-01');
  assert.equal(dateOnly('2026-02-29'), '');
  assert.equal(dateOnly('2026-11'), '');
  assert.equal(dateOnly('2026/11/9 10:00'), '2026-11-09');
});
test('workbook rows accept any publication date while respecting filters and prior imports', () => {
  const cfg = {categories:['行研','量化','商业分析'],cities:'上海，北京', companies:'测试'};
  const row = {company:'测试证券',role:'半导体行研及量化实习',city:'上海',pay:'200元/天',date:range.start,url:'https://example.org/jobs'};
  const candidates = [row, {...row, source:'另一个文件'}, {...row,date:'2026-11-11'},
    {...row,date:'2026-12-13'}, {...row,city:'杭州'}, {...row,company:'其他公司'},
    {...row,role:'运营助理'}, {...row,date:''}, {...row,date:'错误日期'}];
  const result = preview(candidates,cfg,[],range.end,range);
  assert.deepEqual(result.map(r=>r.reason),['','重复岗位','','','城市不符','公司不符','大类不符','','']);
  const j = result[0].job;
  assert.equal(j.month,'2026-11');
  assert.equal(j.pay,'200/天');
  assert.equal(j.url,row.url);
  assert.deepEqual(destinations(j,layout(cfg)),[0,1,5]);
  assert.equal(preview([row],cfg,[j],'',range)[0].reason,'重复岗位');
  assert.equal(preview([{...row,date:'',text:'投递截止日期：2026-11-19'}],cfg,[],'',range)[0].reason,'');
});
test('custom category and unclassified rows survive without a preset filter',()=>{
  const rows = preview([{role:'业务实习',types:['文创']},{role:'实习生'}],{},[],range.end,range);
  assert.deepEqual(rows.map(r=>r.job.labels),[['文创'],[]]);
  assert.ok(rows.every(r=>!r.reason));
});

test('digest date is a fallback and category matching ignores eligibility and application text', () => {
  const cfg = {categories: ['行研', '策略', '量化', '数据分析']};
  const base = {company:'示例公司',role:'量化策略实习生',digestDate:range.start,
    roleContext:'量化策略实习生\n进行研究，构建量化模型',text:'要求具有数据分析能力，行研经历优先。投递截止时间：2027年1月1日'};
  const [a,b,c] = preview([base, {...base,date:'2026-11-01'}, {...base,text:'发布日期：2026-12-01'}],cfg,[],range.end,range);
  assert.equal(a.job.date, range.start);
  assert.equal(a.job.dateSource, '汇总日期');
  assert.deepEqual(a.job.labels, ['策略研究','量化研究']);
  assert.deepEqual(destinations(a.job,layout(cfg)), [1,2,5]);
  assert.equal(b.reason,'');
  assert.equal(c.job.date,'2026-12-01');
  assert.equal(c.job.dateSource,undefined);
});

test('suggested job types recognize roles from the December internship digest', () => {
  const examples = [
    ['Trainee Broker, Derivatives', ['衍生品与交易']],
    ['量化策略实习生', ['量化研究', '策略研究']],
    ['AI算法实习生', ['AI与算法']],
    ['行业研究岗（2028届）', ['行业研究']],
    ['人工智能方向实习生', ['AI与算法']],
    ['外企咨询实习｜工作组直招', ['咨询']],
    ['医疗赛道FA日常实习生', ['一级市场', '投资银行']],
    ['商分实习 · 中东配送商业分析实习生', ['商业分析']],
    ['PE 科技投资团队实习生', ['一级市场']],
    ['投资实习生', ['一级市场']],
    ['日常实习生分析师（科技/出海/AI方向）', ['AI与算法', '海外市场与出海']],
    ['管理咨询实习生', ['咨询']],
    ['固定收益事业部 金融市场部 实习生', ['固定收益', '金融市场']],
    ['消费产业投资方向实习生', ['一级市场']],
    ['固定收益部日常实习生', ['固定收益']],
    ['债券团队实习生', ['固定收益']],
    ['实习分析师FA', ['一级市场', '投资银行']],
    ['研究部实习生（消费行业）', ['行业研究']],
    ['研究部AI实习生', ['AI与算法']],
    ['策略组实习生', ['策略研究']],
    ['Off-cycle Intern（美元组）', ['一级市场']],
    ['固收 Corporate Solution Team实习生', ['固定收益', '金融市场']],
    ['资管部 多资产研究实习生', ['资产管理', '多资产配置']],
  ];
  for (const [role, expected] of examples) {
    const result = Engine.parse({ role, roleContext: role, kind: 'excel' });
    for (const type of expected) {
      assert.ok(Engine.suggestions.includes(type), `missing selectable type: ${type}`);
      assert.ok(result.labels.includes(type), `${role} should match ${type}`);
    }
  }
});

test('pasted bracketed and inline headings separate responsibilities from eligibility, logistics and application', () => {
  const text = '【招聘单位】晨星债券（中国）股份有限公司\n【岗位名称】量化实习生\n' +
    '岗位职责：熟悉 Wind 并协助研究任职要求：本科及以上，熟悉 Python、SQL，实习至少 3 个月，每周出勤 4 天。' +
    '熟悉　Python、SQL！工作地点：上海市浦东新区【日薪】150–200【福利】餐补 30元/天' +
    '【招聘流程】简历筛选 → 一轮面试 → Offer【投递方式】简历请发至 jobs@example.org';
  const expected = {
    company: '晨星债券（中国）股份有限公司', title: '量化实习生', duties: '熟悉 Wind 并协助研究',
    skills: '熟悉 Python、SQL', experience: '本科及以上', attendance: '实习至少 3 个月\n每周出勤 4 天',
    city: '上海市浦东新区', pay: '150–200/天\n福利：餐补 30/天',
    exam: '简历筛选 → 一轮面试 → Offer\n工作地点：上海市浦东新区',
  };
  for (const engine of [Engine, require('../docs/engine.js')]) {
    const parsed = engine.parse({text});
    for (const [key, value] of Object.entries(expected)) assert.equal(parsed[key], value, key);
    assert.deepEqual(engine.applicationContacts(parsed), [{kind:'email', value:'jobs@example.org'}]);
    assert.deepEqual(engine.sanitize(parsed), parsed);
  }
});

test('combined headings route clear requirements and plain sheet columns preserve skills', () => {
  const j = parse({
    company:'博裕投资(Boyu Capital)', role:'研究实习生',
    text:'【岗位职责及任职要求】1. 负责使用 SQL 清洗数据；2. 英语可以作为工作语言。3. 精通统计建模。\n【到岗时间】下周一',
    skills:'• Tableau\n2、Power BI\n3. Tableau!\n专业不限，有行业研究实习经验优先，每周至少 3 天，协助使用 Python',
    attendance:'专业不限，需本科在读\n每周至少 3 天',
  });
  assert.equal(j.company, '博裕投资(Boyu Capital)');
  assert.equal(j.duties, '负责使用 SQL 清洗数据');
  assert.equal(j.skills, 'Tableau\nPower BI\n英语可以作为工作语言\n精通统计建模');
  assert.equal(j.attendance, '每周至少 3 天\n到岗时间：下周一');
  assert.match(j.experience, /专业不限/);
  assert.match(j.experience, /本科在读/);
});

test('company names require evidence and retain financial terms and legal suffixes', () => {
  for (const [text, company] of [
    ['聚宽投资2027年校园招聘\n量化研究实习生', '聚宽投资'],
    ['招商基金管理有限公司 | 行业研究实习生', '招商基金管理有限公司'],
    ['招聘公告：晨星股票股份有限公司｜研究实习生', '晨星股票股份有限公司'],
    ['【公司】山海债券\n【岗位】投资实习生', '山海债券'],
    ['招聘信息汇总\n招聘岗位：债券研究实习生\n工作内容：分析股票', '公司待确认'],
    ['【岗位】债券研究实习生\n公司简介：某证券公司', '公司待确认'],
    ['负责覆盖金融行业\n行业股票', '公司待确认'],
  ]) assert.equal(parse({text}).company, company, text);
  assert.equal(parse({company:'招聘专场', role:'分析实习生'}).company, '公司待确认');
  assert.equal(parse({company:'美团Keeta', role:'商业分析实习生'}).company, '美团Keeta');
});

test('a saved job is cleaned without replacing other stored fields', () => {
  const j = Engine.sanitize({id:'saved-1', title:'行研', city:'杭州', duties:'熟悉 Wind 并协助研究',
    skills:'熟悉 Wind 并协助研究\n技能要求：会用 Excel\n会用　Excel。\n餐补 20 元\n杭州\n邮箱：jobs@example.org',
    exam:'一轮面试\n工作地点：杭州\n工作地点：杭州', attendance:'本科在读，每周出勤 4 天\n每周出勤 4 天'});
  assert.deepEqual(j, {id:'saved-1', title:'行研', city:'杭州', duties:'熟悉 Wind 并协助研究',
    skills:'会用 Excel', exam:'一轮面试\n工作地点：杭州', attendance:'每周出勤 4 天'});
});
