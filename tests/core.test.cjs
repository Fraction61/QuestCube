const test = require('node:test'),
  assert = require('node:assert/strict');
const { size, snap, parse } = require('../public/engine.js');
const { decode, processRows, due } = require('../server.cjs');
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
    a = processRows(rows, cfg, known);
  assert.equal(a.length, 1);
  assert.equal(a[0].month, '2026-11');
  assert.equal(a[0].pay, '200/天');
  assert.deepEqual(a[0].types, [0, 1]);
  assert.equal(processRows(rows, cfg, known).length, 0);
  assert.equal(parse(rows[1], cfg), null);
  assert.equal(parse(rows[2], cfg), null);
  assert.equal(parse(rows[0], { ...cfg, cities: '北京' }), null);
});
test('RSS and Atom feeds, unclassified rows', () => {
  const rss =
    '<rss><channel><title>实习速递</title><item><title>宏观策略实习</title><description><![CDATA[<p>青山资本</p><br>北京]]></description></item></channel></rss>';
  const atom =
    '<feed><title>招聘播报</title><entry><title>人力资源实习</title><content>上海</content></entry></feed>';
  const [x, y] = processRows(
    [...decode(rss), ...decode(atom)],
    { keywords: '实习', followed: '实习速递\n招聘播报' },
    new Set(),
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
