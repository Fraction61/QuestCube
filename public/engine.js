// Shared by the browser and local collector. Incomplete posts keep explicit unknowns.
(function (root) {
  const categories = ['行业研究', '量化研究', '策略研究', '投资银行', '资产管理', '跨类岗位'];
  const rules = [
    /行业研究|行研|行业分析|产业研究|产业分析|证券研究|基本面研究/,
    /量化|高频交易|因子研究|算法交易|quant/i,
    /策略研究|策略分析|宏观|战略研究|资产配置|策略实习/,
    /投资银行|投行|并购|IPO|股权融资|债券承销/i,
    /资产管理|资管|基金研究|投资助理|投资研究|固收|风控|投研|基金经理|私募股权/,
  ];
  const split = (s) =>
    String(s || '')
      .split(/[,，、;；\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);
  const hit = (s, a) => !a.length || a.some((x) => String(s).toLowerCase().includes(x.toLowerCase()));
  const month = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const size = (n) => Math.max(1, Math.min(5, Math.ceil(Math.sqrt(n))));
  const snap = (start, v, max) =>
    Math.min(max, Math.max(0, start + Math.sign(v) * Math.ceil(Math.abs(v) - 0.5)));
  function classify(s) {
    return rules.flatMap((r, i) => (r.test(s) ? [i] : []));
  }
  function followedNames(cfg) {
    return String(cfg.followed || '')
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  function subscriptions(cfg) {
    const followed = new Set(followedNames(cfg));
    return Object.entries(cfg.links || {})
      .filter(([name, text]) => followed.has(name) && typeof text === 'string')
      .flatMap(([name, text]) =>
        text
          .split(/\r?\n/)
          .map((url) => ({ name, url: url.trim() }))
          .filter((x) => x.url),
      );
  }
  function permitted(row, cfg) {
    if (row.kind === 'contact') return !!row.source && (cfg.contacts || []).includes(row.source);
    if (row.kind === 'public') return !!row.source && followedNames(cfg).includes(row.source.trim());
    return row.kind === 'manual' || !row.kind;
  }
  function parse(row, cfg = {}) {
    if (!permitted(row, cfg)) return null;
    const text = [row.title, row.text].filter(Boolean).join('\n').trim();
    const lines = text
      .split(/[\n；;。]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const match = (re) => text.match(re)?.[1]?.trim() || '';
    const linesFor = (re) => lines.filter((t) => re.test(t)).join('\n');
    const read = (name) => match(new RegExp('(?:^|[\\n；;【])(?:' + name + ')[】 \\t：:]+([^\\n；;。]+)'));
    const company =
      row.company ||
      read('公司|公司名|机构|企业名称') ||
      match(/([\u4e00-\u9fa5A-Za-z0-9]{2,14}(?:证券|基金|资本|银行|投资|咨询|资管|信托|保险))/) ||
      '公司待确认';
    const city =
      row.city ||
      read('地点|城市|工作地点') ||
      match(
        /(北京|上海|深圳|广州|杭州|南京|成都|武汉|香港|天津|苏州|远程|重庆|长沙|厦门|合肥|西安|宁波|青岛|福州)/,
      ) ||
      '城市待确认';
    const title = row.role || read('岗位|职位|实习岗位') || lines[0] || '';
    const explicit = Array.isArray(row.types)
      ? row.types
          .map((x) => (typeof x === 'number' ? x : categories.indexOf(x)))
          .filter((x) => Number.isInteger(x) && x >= 0 && x < 5)
      : [];
    let types = [...new Set(explicit.length ? explicit : classify(title))];
    if (!types.length) types = classify(text);
    const field =
      row.field ||
      read('方向|细分领域') ||
      match(
        /(半导体|新能源|新消费|人工智能|AI|TMT|医药|电子|汽车|消费|传媒|计算机|互联网|机械|有色|化工|军工|食品饮料|多因子|高频|机器学习|期权|宏观|固收|债券|并购|风控|基金|策略|投研)/i,
      ) ||
      '综合';
    const pay = String(
      row.pay ||
        read('薪资|薪酬|日薪|实习补贴') ||
        match(/(\d{2,5}(?:\s*[-~到至–]\s*\d{2,5})?\s*(?:元|块|RMB)?\s*(?:\/|每)(?:天|日|月|小时))/i) ||
        '未注明',
    ).replace(/元\s*\//, '/');
    const experience =
      row.experience ||
      linesFor(/经验|院校|大学|研究生|硕士|本科|博士|专业|学历|年级|学校/) ||
      '经验及院校要求未注明';
    const attendance =
      row.attendance || linesFor(/到岗|每周|出勤|个月|线下|远程|实习期/) || '到岗要求未注明';
    const exam =
      row.exam ||
      [...text.matchAll(/(?:无|免|无需|没有|不设|不需要)?(?:笔试|面试)/g)]
        .map((x) => x[0])
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(' / ') ||
      '未注明';
    const skills =
      row.skills ||
      linesFor(/技能|能力|熟悉|熟练|掌握|精通|要求|Python|SQL|Excel|Wind/i) ||
      '技能要求未注明';
    const duties =
      row.duties || linesFor(/职责|职能|负责|工作内容|协助|参与|撰写|跟踪|整理/) || '工作职责未注明';
    const date = String(row.date || '').slice(0, 7);
    const job = {
      company,
      city,
      field,
      pay,
      experience,
      attendance,
      exam,
      skills,
      duties,
      types,
      title,
      text,
      month: /^\d{4}-(0[1-9]|1[0-2])$/.test(date) ? date : month(),
      source: row.source || '手动录入',
      kind: row.kind || 'manual',
    };
    const all = JSON.stringify({ ...job, source: '', kind: '' });

    if (job.kind === 'public' && !hit(all, split(cfg.keywords))) return null;
    if (!hit(city, split(cfg.cities)) || !hit(company, split(cfg.companies))) return null;
    if (cfg.types?.length && !types.some((t) => cfg.types.includes(t))) return null;
    return job;
  }
  const api = {
    categories,
    month,
    size,
    snap,
    split,
    parse,
    classify,
    permitted,
    followedNames,
    subscriptions,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Engine = api;
})(globalThis);
