// Shared by the browser and local server. Incomplete posts keep explicit unknowns.
(function (root) {
  const categories = ['行业研究', '量化研究', '策略研究', '投资银行', '资产管理', '跨类岗位'];
  const rules = [
    /行业研究|(?<!进)行研|行业分析|行业趋势跟踪|产业研究|产业分析|证券研究|基本面研究|行业研究岗|行业研究部|消费行业|消费研究|行业跟踪|industry research/i,
    /量化|高频交易|因子研究|算法交易|quantitative?|systematic trading/i,
    /策略组|量化策略|策略研究|策略分析|宏观|战略研究|资产配置|策略实习|investment strategy|multi.asset/i,
    /投资银行|投行|并购|IPO|股权融资|债券承销|财务顾问|\bFA\b|ECM|DCM|corporate finance|investment banking/i,
    /资产管理|资管|基金研究|投资助理|投资研究|固收|风控|投研|基金经理|私募股权|多资产|portfolio management/i,
  ];
  const split = (s) =>
    String(s || '')
      .split(/[,，、;；\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);
  const hit = (s, a) => !a.length || a.some((x) => String(s).toLowerCase().includes(x.toLowerCase()));
  const month = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const day = (d) => month(d) + '-' + String(d.getDate()).padStart(2, '0');
  function collectionWindow(now = new Date()) {
    const y = now.getFullYear(), m = now.getMonth();
    const last = new Date(y, m, 0).getDate();
    return { start: day(new Date(y, m - 1, Math.min(now.getDate(), last))), end: day(now) };
  }
  function dateOnly(input) {
    const raw = String(input ?? '').trim();
    if (!raw) return '';
    if (/^\d{10}(?:\d{3})?$/.test(raw)) return day(new Date(Number(raw) * (raw.length === 10 ? 1000 : 1)));
    // Only parse complete dates. Date.parse alone normalizes impossible days and guesses missing years.
    const parts = raw.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})日?(?=$|[T\s])/)
      || raw.match(/^(\d{4})(\d\d)(\d\d)$/);
    if (parts) {
      const [, y, m, d] = parts.map(Number);
      const local = new Date(y, m - 1, d);
      if (local.getFullYear() !== y || local.getMonth() !== m - 1 || local.getDate() !== d) return '';
      if (!/[T ]\d{1,2}:.*(?:Z|[+-]\d\d:?\d\d)$/i.test(raw)) return day(local);
    } else if (!/^(?:[A-Za-z]{3},?\s+)?\d{1,2}\s+[A-Za-z]{3}\s+\d{4}\b/.test(raw)) return '';
    const instant = new Date(raw);
    return Number.isNaN(+instant) ? '' : day(instant);
  }
  function publicationDate(row) {
    const label = row.text?.match(/(?:^|[\n；;【\s])(?:岗位发布日期|发布日期|发布时间|发布于|信息日期|消息时间|发送时间)[】 \t：:]*([^\n；;，,]+)/)?.[1];
    return dateOnly(row.date || label || row.digestDate || row.fallbackDate);
  }
  function dateIssue(row, range) {
    return '';
  }
  const size = (n) => Math.max(1, Math.min(5, Math.ceil(Math.sqrt(n))));
  const snap = (start, v, max) =>
    Math.min(max, Math.max(0, start + Math.sign(v) * Math.ceil(Math.abs(v) - 0.5)));
  function classify(s) {
    return rules.flatMap((r, i) => (r.test(s) ? [i] : []));
  }
  const extraRules = new Map([
    ['买方研究', /买方研究|买方投研|买方行研|买方分析/],
    ['一级市场', /一级市场|风险投资|创业投资|股权投资|私募股权|产业投资|投资实习|投资方向|投资分析|投资助理|投资团队|美元组|USD group|investment intern|investment analyst|\b(?:VC|PE|FA)\b|venture capital|private equity/i],
    ['咨询', /管理咨询|战略咨询|咨询顾问|咨询实习|咨询分析|商业咨询|咨询岗|management consulting|strategy consulting/i],
    ['商业分析', /商业分析|商分|经营分析|商业策略|business analys|business intelligence/i],
    ['数据分析', /数据分析|数据科学|数据.{1,3}分析报告|data analys|data science/i],
    ['产品经理', /产品经理|产品实习|产品助理|产品策划/],
    ['风险管理', /风险管理|风险控制|风控|信用风险/],
    ['固定收益', /固定收益|固收|债券研究|债券团队|债券|利率研究|信用研究|fixed income|rates research/i],
    ['AI与算法', /人工智能|\bAI\b|算法工程|算法研究|机器学习|深度学习|强化学习|大模型|生成式AI|\b(?:LLM|NLP|CV)\b|machine learning|deep learning|reinforcement learning|large language model/i],
    ['衍生品与交易', /衍生品|derivatives?|trainee broker|broker|销售交易|交易员|做市|期权|期货|swap|trading desk/i],
    ['金融市场', /金融市场|资本市场|金融产品|corporate solution|sales.?and.?trading/i],
    ['多资产配置', /多资产|资产配置|multi.asset|portfolio construction|portfolio allocation/i],
    ['海外市场与出海', /出海|海外市场|海外业务|国际业务|overseas|global markets/i],
    ['市场营销', /市场营销|品牌营销|市场推广|营销实习/],
    ['财务审计', /财务|审计|会计/],
  ]);
  const suggestions = [...categories.slice(0, 5), ...extraRules.keys()];
  const aliases = new Map([
    ['行研', 0],
    ['量化', 1],
    ['策略', 2],
    ['投行', 3],
    ['资管', 4],
  ]);
  function cleanNames(input) {
    const values = Array.isArray(input) ? input : split(input);
    return [
      ...new Set(
        values
          .map((x) => (typeof x === 'number' ? categories[x] : String(x).trim()))
          .map((x) => (aliases.has(x) ? categories[aliases.get(x)] : x))
          .filter((x) => x && x !== categories[5]),
      ),
    ];
  }
  function filters(cfg) {
    return cleanNames(cfg.categories ?? cfg.types ?? []);
  }
  function layout(cfg) {
    const arr = filters(cfg);
    if (!arr.length) return [...categories];
    const out = arr.slice();
    while (out.length < 5) out.push('');
    out.splice(5, 0, categories[5]);
    return out;
  }
  function matchesType(name, s) {
    const i = categories.indexOf(name);
    if (i >= 0 && i < 5) return rules[i].test(s) || s.includes(name);
    return hit(s, [name]) || !!extraRules.get(name)?.test(s);
  }
  function labelsFor(row, names) {
    const known = cleanNames(row.labels || row.types || []);
    if (row.roleContext) return names.filter(n => n && (known.includes(n) || matchesType(n, row.roleContext)));
    const title = [row.title, row.role, row.field].filter(Boolean).join(' ');
    const found = names.filter((n) => n && (known.includes(n) || matchesType(n, title)));
    return found.length ? found : names.filter((n) => n && matchesType(n, row.text || ''));
  }
  function destinations(j, names) {
    const chosen = names.filter((n, i) => i !== 5 && n);
    const recognized = cleanNames([...(j.labels || []), ...(j.types || [])]);
    const tags = chosen.filter((n) => recognized.includes(n));
    if (!j.manualClasses && !j.demo) {
      for (const t of labelsFor(j, chosen))
        if (!tags.includes(t) && (!categories.includes(t) || !j.types?.length)) tags.push(t);
    }
    if (tags.length > 1) tags.push(categories[5]);
    return tags.map((t) => names.indexOf(t));
  }
  // Resolve on display so saved posts and pasted text work without a migration.
  function applicationContacts(job) {
    const contacts = new Map();
    function collect(text) {
      const pattern = /https?:\/\/[^\s<>"'“”【】（），。；、\u3400-\u9fff]+|[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/gi;
      for (const [raw] of String(text || '').matchAll(pattern)) {
        let value = raw.replace(/[.,;!]+$/, '');
        const kind = /^https?:/i.test(value) ? 'url' : 'email';
        if (kind === 'url') {
          if (!value.includes('(')) value = value.replace(/\)$/, '');
          try { new URL(value); } catch { continue; }
        }
        const key = kind === 'email' ? value.toLowerCase() : value;
        if (!contacts.has(key)) contacts.set(key, {kind, value});
      }
    }
    collect(job.application);
    // Earlier Pages imports inferred links from text that could include a neighbouring merged cell.
    const inferred = job.kind === 'excel' && contacts.size && job.url && String(job.text || '').includes(job.url)
      && !String(job.application).includes(job.url);
    if (!inferred) collect(job.url);
    collect(job.email);
    if (!contacts.size || (!job.application && !job.email)) collect([job.exam, job.text].join('\n'));
    return [...contacts.values()];
  }
  function parse(row, cfg = {}) {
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
    if (row.roleContext) types = [...new Set([...explicit, ...classify(row.roleContext)])];
    else if (!types.length) types = classify(text);
    const selected = filters(cfg);
    const labels = selected.length ? labelsFor({ ...row, title, text }, selected) : cleanNames(types);
    if (!selected.length && row.kind === 'excel') {
      const typed = cleanNames(row.types || []);
      const inferred = labelsFor(row, suggestions);
      for (const name of [...typed, ...inferred]) if (!labels.includes(name)) labels.push(name);
    }
    if (selected.length && !labels.length) return null;
    const direction = /半导体|新能源|人工智能|(?<![a-z])AI(?![a-z])|医药|医疗|消费|科技|配送|多资产|固收|固定收益|债券|策略|衍生品|Derivatives|FA(?![a-z])/i;
    const focus = row.roleContext && (title.match(direction)?.[0] || row.roleContext.match(direction)?.[0]?.replace(/^策略$/, '综合') || '综合');
    const shorthand = { 人工智能:'AI', 固定收益:'固收', Derivatives:'衍生品' };
    const field =
      row.field || shorthand[focus] || focus ||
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
    const date = publicationDate(row);
    const job = {
      ...(row.roleContext ? {roleContext:row.roleContext} : {}),
      ...(row.email ? {email:row.email} : {}),
      ...(row.application ? {application:row.application} : {}),
      ...(row.highlight ? {highlight:row.highlight} : {}),
      ...(date && !row.date && !publicationDate({...row, digestDate:'',fallbackDate:''}) ?
        {dateSource:row.digestDate ? '汇总日期' : '补填日期'} : {}),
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
      labels,
      title,
      text,
      date,
      month: date ? date.slice(0, 7) : month(),
      source: row.source || '手动录入',
      kind: row.kind || 'manual',
      ...(/^https?:\/\//i.test(row.url) ? { url: row.url } : {}),
    };
    if (!hit(city, split(cfg.cities)) || !hit(company, split(cfg.companies))) return null;

    return job;
  }
  function excelKey(job) {
    return [job.company, job.title, job.city, job.field, job.date, job.pay, job.duties, job.skills, job.attendance]
      .map(value => String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '')).join('|');
  }
  function preview(rows, cfg, existing, fallbackDate, range = collectionWindow()) {
    const known = new Set(existing.map(excelKey));
    const categories = filters(cfg);
    return rows.map(raw => {
      const row = { ...raw, kind: 'excel', fallbackDate };
      const job = parse(row);
      let reason = '';
      if (!hit(job.city, split(cfg.cities))) reason = '城市不符';
      else if (!hit(job.company, split(cfg.companies))) reason = '公司不符';
      const filtered = !reason && categories.length ? parse(row, cfg) : job;
      if (!filtered) reason = '大类不符';
      const match = filtered || job;
      const key = excelKey(match);
      if (!reason && known.has(key)) reason = '重复岗位';
      if (!reason) known.add(key);
      return { job: match, reason, line: row.line };
    });
  }
  const api = {
    applicationContacts,
    preview,
    categories,
    suggestions,
    layout,
    filters,
    cleanNames,
    labelsFor,
    destinations,
    month,
    day,
    collectionWindow,
    dateOnly,
    publicationDate,
    dateIssue,
    size,
    snap,
    split,
    parse,
    classify,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Engine = api;
})(globalThis);
