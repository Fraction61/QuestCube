const test = require('node:test'),
  assert = require('node:assert/strict');
const { enrich, keepPending, key } = require('../bridge.cjs');
const { collectionWindow } = require('../public/engine.js');
const { processRows, article } = require('../server.cjs');
const msg = (text, source = '实习群') => ({ kind: 'contact', source, text, messageDate: collectionWindow().end });
test('only selected chats can resolve links, article authors must be followed', async () => {
  const cfg = { contacts: ['实习群'], followed: '实习资讯' };
  const urls = [];
  const reader = async (url) => {
    urls.push(url);
    return Buffer.from(
      `<h1 id="activity-name">行研实习</h1><span id="js_name">${url.endsWith('one') ? '实习资讯' : '未关注'}</span><div id="js_content">星辰证券 上海</div>`,
    );
  };
  const p = 'https://mp.weixin.qq.com/s/';
  const r = await enrich(
    [msg(p + 'one'), msg(p + 'one'), msg(p + 'two'), msg(p + 'three', '其他群')],
    cfg,
    article,
    reader,
  );
  assert.deepEqual(urls, [p + 'one', p + 'two']);
  assert.deepEqual(
    r.rows.filter((j) => j.kind === 'public').map((j) => j.source),
    ['实习资讯'],
  );
});
test('hosted sheet links survive for manual export, resolved links stay closed', async () => {
  const cfg = { contacts: ['实习群'] };
  const url = 'https://docs.qq.com/sheet/test';
  const r = await enrich([msg(url)], cfg, article, () => assert.fail());
  const state = {};
  keepPending(state, r.pending, cfg);
  assert.equal(state.pendingLinks[0].url, url);
  state.pendingLinks = [];
  state.resolved = [key(url)];
  keepPending(state, r.pending, cfg);
  assert.equal(state.pendingLinks.length, 0);
});

test('skip stale links before download and reject old articles forwarded today', async () => {
  const range = collectionWindow(new Date(2026, 11, 12));
  const cfg = { contacts: ['实习群'], followed: '实习资讯' };
  const urls = [];
  const rows = ['2026-11-11', '2026-12-12', '2026-12-10'].map((messageDate, i) => ({
    ...msg('行研实习 https://mp.weixin.qq.com/s/' + i), messageDate,
  }));
  const result = await enrich(rows, cfg, article, async url => {
    urls.push(url);
    const date = url.endsWith('1') ? '2026年11月11日' : '2026年11月12日';
    return Buffer.from(`<span id="js_name">实习资讯</span><em id="publish_time">${date} 11:00</em><div id="js_content">行研实习</div>`);
  }, range);
  assert.deepEqual(urls.map(u => u.slice(-1)), ['1', '2']);
  const jobs = processRows(result.rows, cfg, new Set(), range, result.dates);
  assert.deepEqual(jobs.map(j => j.date), [range.start]);
  assert.equal(result.dates.outside, 2);
});

test('batch of article URLs only returns posts from selected publishers', async () => {
  const { articles } = require('../bridge.cjs');
  const prefix = 'https://mp.weixin.qq.com/s/';
  const input = [prefix+'a', prefix+'a', prefix+'b', prefix+'c', 'https://example.org/book.xlsx'].join('\n');
  const batch = await articles(input, { followed: '已关注' }, article, async url => {
    if (url.endsWith('c')) throw Error('no article');
    return Buffer.from(`<span id="js_name">${url.endsWith('a') ? '已关注' : '清单外'}</span><em id="publish_time">2026年12月1日</em><div id="js_content">行研实习</div>`);
  });
  assert.equal(batch.total, 3);
  assert.equal(batch.failed, 1);
  assert.equal(batch.excluded, 1);
  assert.deepEqual(batch.rows.map(r => r.source), ['已关注']);
});

test('article links deduplicate share fragments and flag account homepages', () => {
  const { articleURLs } = require('../public/engine.js');
  const base = 'https://mp.weixin.qq.com';
  const input = [`${base}/s/foo#rd`, `${base}/s/foo`, `${base}/s?__biz=X&mid=42`, `${base}/mp/profile_ext`];
  const parsed = articleURLs(input.join('\n'));
  assert.deepEqual(parsed.urls, input.slice(1, 3));
  assert.deepEqual(parsed.invalid, input.slice(3));
});

test('workbook instructions are not vacancies, but real listings can also mention a group', async () => {
  const { articles } = require('../bridge.cjs');
  const range = collectionWindow(new Date(2026, 11, 12));
  const cfg = { followed: '已关注', keywords: '实习' };
  const html = extra => Buffer.from(`<h1 id="activity-name">实习汇总表</h1><span id="js_name">已关注</span>
    <em id="publish_time">2026年12月11日 14:07</em>
    <div id="js_content"><p>回复：招聘</p><p>进群领取表格</p>${extra}</div>`);
  const input = 'https://mp.weixin.qq.com/s/guide\nhttps://mp.weixin.qq.com/s/vacancy';
  const batch = await articles(input, cfg, article, async url => html(url.endsWith('guide') ? '' :
    '<p>示例证券 行研实习</p><p>岗位职责：撰写研究报告</p>'));
  assert.match(batch.rows[0].guide, /「招聘」/);
  assert.equal(batch.rows[1].guide, undefined);
  const jobs = processRows(batch.rows, cfg, new Set(), range);
  assert.equal(jobs.length, 1);
  assert.match(jobs[0].url, /vacancy$/);
});
