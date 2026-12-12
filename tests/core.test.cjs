const test = require('node:test'),
  assert = require('node:assert/strict');
const { size, snap, parse } = require('../public/engine.js');
const { decode, processRows, due } = require('../server.cjs');
const { collectionWindow, dateOnly } = require('../public/engine.js');
const range = collectionWindow(new Date(2026, 11, 12));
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
test('screening, multiple categories, source selection and repeat imports', () => {
  const sample = {
    source: '投研交流',
    kind: 'contact',
    date: '2026-11-30',
    text: '星海证券 半导体行研与量化实习\n上海 每周到岗3天，至少4个月\n200元/天，需面试\n熟悉 Python',
  };
  const cfg = {
    contacts: ['投研交流'],
    cities: '上海，深圳',
    companies: '星海',
    types: [1],
    keywords: '芯片',
  };
  const rows = decode(
    JSON.stringify([sample, { ...sample, source: '其他群' }, { ...sample, kind: 'public' }]),
  );
  const known = new Set(),
    a = processRows(rows, cfg, known, range);
  assert.equal(a.length, 1);
  assert.equal(a[0].month, '2026-11');
  assert.equal(a[0].pay, '200/天');
  assert.deepEqual(a[0].types, [0, 1]);
  assert.equal(processRows(rows, cfg, known, range).length, 0);
  assert.equal(parse(rows[1], cfg), null);
  assert.equal(parse(rows[2], cfg), null);
  assert.equal(parse(rows[0], { ...cfg, cities: '北京' }), null);
});
test('RSS and Atom feeds, unclassified rows', () => {
  const rss =
    '<rss><channel><title>实习速递</title><item><pubDate>Fri, 20 Nov 2026 09:00:00 +0800</pubDate><title>宏观策略实习</title><description><![CDATA[<p>青山资本</p><br>北京]]></description></item></channel></rss>';
  const atom =
    '<feed><title>招聘播报</title><entry><published>2026-11-15</published><title>人力资源实习</title><content>上海</content></entry></feed>';
  const [x, y] = processRows(
    [...decode(rss), ...decode(atom)],
    { keywords: '实习', followed: '实习速递\n招聘播报' },
    new Set(),
    range,
  );
  assert.equal(x.company, '青山资本');
  assert.equal(x.source, '实习速递');
  assert.deepEqual(x.types, [2]);
  assert.deepEqual(y.types, []);
});
test('run once per local day, catch up after a missed start', () => {
  assert.equal(due(new Date(2026, 11, 12, 7, 59), '08:00'), false);
  assert.equal(due(new Date(2026, 11, 12, 8, 0), '08:00'), true);
  assert.equal(due(new Date(2026, 11, 12, 18), '08:00', '2026-12-12'), false);
  assert.equal(due(new Date(2026, 11, 13, 19), '08:00', '2026-12-12'), true);
});
test('public article extracts nested content and fails explicitly on a landing page', () => {
  const { article } = require('../server.cjs');
  const [post] = article(
    '<h1 id="activity-name">策略实习</h1><span id="js_name">招聘号</span><div id="js_content"><div><p>上海</p></div><p>青山证券</p></div><div>相关推荐</div>',
    'https://mp.weixin.qq.com/s/sample',
  );
  assert.equal(post.source, '招聘号');
  assert.equal(post.title, '策略实习');
  assert.match(post.text, /青山证券/);
  assert.doesNotMatch(post.text, /相关推荐/);
  assert.throws(() => article('<html>访问异常</html>'));
});
test('only exact followed accounts are admitted; unknown accounts and empty lists are excluded', () => {
  const record = { kind: 'public', source: '实习速递', text: '青山证券 行研实习' };
  assert.equal(parse(record, {}), null);
  const cfg = { followed: '其他号\n实习速递', keywords: '实习' };
  assert.equal(parse(record, cfg).company, '青山证券');
  for (const source of ['实习速递精选', '实习', '', undefined])
    assert.equal(parse({ ...record, source }, cfg), null);
  assert.equal(parse({ ...record, kind: 'contact' }, cfg), null);
  assert.equal(parse(record, { ...cfg, keywords: '投行' }), null);
  const [missing] = decode('[{"text":"行研实习"}]', '实习速递');
  assert.equal(parse(missing, cfg), null);
});
test('removing a followed account disables network requests to its addresses', () => {
  const { subscriptions } = require('../public/engine.js');
  const cfg = {
    followed: '实习速递',
    links: { 实习速递: 'https://a.example/feed\nhttps://a.example/2', 其他号: 'https://b.example' },
  };
  assert.deepEqual(
    subscriptions(cfg).map((x) => x.url),
    ['https://a.example/feed', 'https://a.example/2'],
  );
  assert.deepEqual(subscriptions({ ...cfg, followed: '' }), []);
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
test('plain text contacts stay separate from public accounts, honour selection and deduplicate', () => {
  const rows = decode(
    '甲方科技 商分实习\r\n发布时间：2026年11月12日\r\n上海\r\n---\r\n乙方科技 数据科学实习\r\n发布日期：2026-12-05\r\n北京',
    '联系人.招聘群.txt',
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].source, '招聘群');
  assert.equal(processRows(rows, { followed: '招聘群' }, new Set()).length, 0);
  const known = new Set();
  const cfg = { contacts: ['招聘群'], categories: ['数据分析', '商业分析'], cities: '上海' };
  const hits = processRows(rows, cfg, known, range);
  assert.equal(hits.length, 1);
  assert.deepEqual(hits[0].labels, ['商业分析']);
  assert.equal(processRows(rows, cfg, known, range).length, 0);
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
test('inclusive bounds, dates from messages, no inference from deadlines or update dates', () => {
  const row = { kind: 'contact', source: '测试群', text: '实习，投递截止日期：2026-12-10' };
  const dates = {};
  const hits = processRows([
    row,
    ...['2026-11-11', range.start, range.end, '2026-12-13'].map(date => ({ ...row, date })),
    { ...row, messageDate: range.end, date: '2026-11-01' },
    { ...row, messageDate: range.end, text: '实习\n发布日期：2026-10-01' },
    { ...row, messageDate: '2026-11-19' },
    ...decode('<feed><title>招聘</title><entry><title>实习</title><updated>2026-12-12</updated></entry></feed>'),
  ], { contacts: ['测试群'], followed: '招聘' }, new Set(), range, dates);
  assert.deepEqual(hits.map(j => j.date), [range.start, range.end, '2026-11-19']);
  assert.deepEqual(dates, { undated: 2, outside: 4 });
});
