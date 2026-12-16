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
  const normalizeFragment = (value) => String(value || '')
    .replace(/^\s*(?:[•·●▪-]|\d{1,2}[.、）)]|[（(]\d{1,2}[)）])\s*/, '')
    .replace(/^(?:到岗要求|到岗时间|技能要求|岗位要求|任职要求|职位要求|任职资格|专业要求|招聘要求)\s*[：:]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const uniqueFragments = (value) => {
    const seen = new Set();
    return String(value || '')
      .split(/[,，、;；\n。]+/)
      .map(normalizeFragment)
      .filter((line) => {
        const key = line.toLowerCase().replace(/[\s，。；、,.!！?？:：]+/g, '');
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  };
  const attendanceSignal = /到岗|入职|每周|每月|每个工作日|出勤|实习期|实习时长|连续|至少|不少于|不低于|可持续|长期|短期|尽快|工作日|开始时间|起止时间|时间要求|\d+\s*[个]?\s*(?:月|周|天|日)/i;
  const attendanceNoise = /院校|学校|专业(?:要求|不限|为|背景)?|学历|本科|硕士|博士|研究生|年级|工作地点|办公地点|地点|城市|驻地|远程|线下|技能|Python|SQL|Excel/i;
  const skillNoise = /实习(?:津贴|补贴|薪资)|津贴|补贴|餐补|交通补|房补|住房补|福利|工作地点|办公地点|工作城市|城市|驻地|远程|线下|简历(?:要求|投递)?|投递(?:方式|要求|邮箱)?|邮箱|招聘流程|笔试|面试|(?:专业|院校|学校)(?:要求|背景|优先|不限|为)?|学历|本科|硕士|博士|研究生|年级|到岗|每周|每月|出勤|实习期|实习时长|尽快到岗|长期实习|短期实习|(?:至少|不少于|不低于)\s*\d+\s*(?:个)?(?:月|周|天)|\d+\s*(?:个)?(?:月|周|天)|薪资|工资|报酬/i;
  function attendanceOnly(value) {
    const kept = uniqueFragments(value).filter((line) => attendanceSignal.test(line) && !attendanceNoise.test(line));
    return kept.join('\n') || '到岗要求未注明';
  }
  function skillOnly(value, city = '') {
    const location = String(city || '').trim();
    const kept = uniqueFragments(value).filter((line) => {
      if (location && location !== '城市待确认' && line.includes(location)) return false;
      return !skillNoise.test(line);
    });
    return kept.join('\n') || '技能要求未注明';
  }
  function examWithLocation(value, city = '') {
    const base = uniqueFragments(value).filter((line) => line !== '未注明');
    const location = String(city || '').trim();
    if (location && location !== '城市待确认' && !base.some((line) => line.includes(location))) {
      base.push('工作地点：' + location);
    }
    return base.join('\n') || '未注明';
  }
  function sanitize(job) {
    if (!job || typeof job !== 'object') return job;
    const copy = { ...job };
    copy.attendance = attendanceOnly(copy.attendance);
    copy.skills = skillOnly(copy.skills, copy.city);
    copy.exam = examWithLocation(copy.exam, copy.city);
    return copy;
  }
  function parse(row, cfg = {}) {
    const text = [row.title, row.text].filter(Boolean).join('\n').trim();
    const cleanLines = (value) => {
      const seen = new Set();
      return String(value || '').split(/[\n；;。]+/).map((line) => line
        .replace(/^\s*(?:[•·●▪-]|\d{1,2}[.、）)]|[（(]\d{1,2}[)）])\s*/, '')
        .replace(/\s+/g, ' ').trim()).filter((line) => {
          const key = line.toLowerCase().replace(/[\s，。；、,.!！?？:：]+/g, '');
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
    };
    const lines = cleanLines(text);
    const match = (re) => text.match(re)?.[1]?.trim() || '';
    const linesFor = (value, re) => cleanLines(value).filter((t) => re.test(t)).join('\n');
    const read = (name) => match(new RegExp('(?:^|[\\n；;【])(?:' + name + ')[】 \\t：:]+([^\\n；;。]+)'));
    const companyNoise = /^(?:公司|公司名称|公司名|公司待确认|招聘|招聘信息|招聘信息汇总|招聘详情|招聘简章|招聘公告|招聘岗位|实习招聘信息|校招信息|汇总|校招|校园招聘|实习招聘|岗位|岗位信息|职位|职位信息|岗位职责|工作职责|任职要求|岗位要求|投递方式|单位|机构|基金|证券|股份|资本|银行|投资|咨询|资管|信托|保险|债券|股票|集团)$/i;
    const companyTerms = '股份有限公司|有限责任公司|有限公司|股份|证券|基金|债券|股票|资本|银行|投资|投资管理|咨询|资管|信托|保险|集团|公司';
    const companyPattern = new RegExp('^([\\u4e00-\\u9fa5A-Za-z0-9（）()·&＆]{2,48}?(?:' + companyTerms + '))(?=$|[\\s：:|｜—–-（(])');
    const companyName = (value) => {
      let clean = String(value || '').trim()
        .replace(/^(?:公司名称?|公司名|机构|企业名称?|招聘单位|实习单位|单位)[：:\s]+/, '')
        .replace(/^(?:(?:20\d{2}(?:年|届)?\s*)?(?:校园招聘|实习招聘|校招|招聘(?:信息|详情|简章|公告|岗位|名称)?))[\s：:|｜—–-]*/i, '')
        .trim();
      const identified = clean.match(companyPattern);
      if (identified) clean = identified[1].trim();
      return clean && !companyNoise.test(clean) ? clean : '';
    };
    const companyFromText = text.split(/[\r\n]+/).map((line) => {
      const identified = companyName(line);
      return identified && companyPattern.test(identified) ? identified : '';
    }).find(Boolean);
    const company = companyName(row.company) || companyName(read('公司|公司名|机构|企业名称')) || companyFromText || '公司待确认';
    const city =
      row.city ||
      read('地点|城市|工作地点') ||
      match(
        /(北京|上海|深圳|广州|杭州|南京|成都|武汉|香港|天津|苏州|远程|重庆|长沙|厦门|合肥|西安|宁波|青岛|福州)/,
      ) ||
      '城市待确认';
    const roleNoise = /^(?:公司|公司名称|公司名|招聘|招聘信息|招聘详情|招聘简章|招聘公告|招聘岗位|校园招聘|实习招聘|岗位|岗位信息|职位|职位信息|岗位职责|工作职责|职责描述|工作内容|任职要求|岗位要求|技能要求|投递方式)$/i;
    const cleanRole = (value) => {
      let candidate = String(value || '').trim()
        .replace(/^(?:(?:20\d{2}(?:年|届)?\s*)?(?:校园招聘|实习招聘|校招|招聘(?:信息|详情|简章|公告|岗位|名称)?))[\s：:|｜—–-]+/i, '')
        .trim();
      if (company && candidate.startsWith(company)) candidate = candidate.slice(company.length).replace(/^[\s：:|｜—–-]+/, '').trim();
      if (/^(?:岗位职责|工作职责|职责描述|工作内容|任职要求|岗位要求|技能要求|职位描述|招聘详情|招聘信息)\s*[：:]/.test(candidate)) return '';
      return candidate && !roleNoise.test(candidate) ? candidate : '';
    };
    const roleLabel = text.match(/(?:^|[\n；;])\s*(?:实习岗位|岗位名称|职位名称|招聘职位|招聘岗位|实习职位|岗位|职位)(?!职责|要求|描述|信息|详情|类别|流程|条件)\s*[：:]\s*([^\n；;。]+)/i)?.[1];
    const roleSignal = /量化|研究|分析师|分析|研究员|工程师|产品|运营|开发|助理|顾问|交易|投资|实习|intern|trainee|broker/i;
    const inferredRole = lines.map(cleanRole).find((line) => line && roleSignal.test(line) && !/^(?:岗位职责|工作职责|职责描述|岗位要求|任职要求|技能要求|工作内容|职位描述)\s*[：:]/.test(line));
    const title = cleanRole(row.role) || cleanRole(roleLabel) || inferredRole || lines.map(cleanRole).find((line) => line && line !== company) || '';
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
    const sectionHeads = {
      duties: ['岗位职责与任职要求','岗位职责和任职要求','岗位职责和要求','岗位职责','工作职责','职位职责','职责描述','主要职责','核心职责','日常职责','职责','职能','实习内容','工作内容','岗位内容','岗位描述','职位描述','主要工作内容','工作任务','工作描述'],
      skills: ['岗位要求','任职要求','应聘要求','职位要求','任职资格','任职条件','技能要求','专业要求','招聘要求','技能需求','岗位需求','能力要求','资格要求','我们希望你','我们期待你','希望你','加分项','具备以下优先'],
      other: ['岗位亮点','你能收获','实习收获','我们提供','你将获得','实习福利','实习说明','录用流程','投递方式','网申通道','简历投递','申请方式','投递邮箱','命名要求','公司简介','公司介绍'],
    };
    const sectionNames = Object.values(sectionHeads).flat().sort((a, b) => b.length - a.length);
    const sectionPattern = new RegExp('(?:^|[\\n；;。])\\s*(?:(?:[（(]?\\d{1,2}[.、）)]|[一二三四五六七八九十]+[、.])\\s*)?(?:【\\s*)?(' + sectionNames.join('|') + ')(?:\\s*】)?\\s*(?:[：:]|(?=\\r?$))', 'gm');
    const readSections = (value) => {
      const source = String(value || '');
      const heads = [...source.matchAll(sectionPattern)];
      const found = {duties: [], skills: [], other: [], has: heads.length > 0};
      heads.forEach((head, index) => {
        const end = heads[index + 1]?.index ?? source.length;
        const start = head.index + head[0].length;
        const type = Object.keys(sectionHeads).find((key) => sectionHeads[key].includes(head[1]));
        if (type) found[type].push(source.slice(start, end).trim());
      });
      return found;
    };
    const parsedSources = [text, row.duties, row.skills].filter(Boolean).map(readSections);
    const hasSections = parsedSources.some((source) => source.has);
    const sections = Object.fromEntries(['duties', 'skills', 'other'].map((key) => [key,
      parsedSources.flatMap((source) => source[key]).filter(Boolean),
    ]));
    const rawDuty = row.duties && !readSections(row.duties).has ? row.duties : '';
    const rawSkills = row.skills && !readSections(row.skills).has ? row.skills : '';
    const skillSource = hasSections ? [...sections.skills, rawSkills].filter(Boolean).join('\n') : (rawSkills || text);
    const dutySource = hasSections ? [...sections.duties, rawDuty].filter(Boolean).join('\n') : (rawDuty || text);
    const experience =
      row.experience ||
      linesFor(text, /经验|院校|大学|研究生|硕士|本科|博士|专业|学历|年级|学校/) ||
      '经验及院校要求未注明';
    const attendance = attendanceOnly(
      row.attendance || linesFor(text, /到岗|每周|出勤|个月|线下|远程|实习期|长期|短期/),
    );
    const examBase =
      row.exam ||
      [...text.matchAll(/(?:无|免|无需|没有|不设|不需要)?(?:笔试|面试)/g)]
        .map((x) => x[0])
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(' / ') ||
      '未注明';
    const exam = examWithLocation(examBase, city);
    const skillSourceClean = hasSections
      ? cleanLines(skillSource).join('\n')
      : linesFor(skillSource, /技能|能力|熟悉|熟练|掌握|精通|要求|Python|SQL|Excel|Wind/i);
    const skills = skillOnly(skillSourceClean, city);
    const duties = (hasSections
      ? cleanLines(dutySource).join('\n')
      : linesFor(dutySource, /职责|职能|负责|工作内容|协助|参与|撰写|跟踪|整理/)) || '工作职责未注明';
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

    return sanitize(job);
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
    attendanceOnly,
    skillOnly,
    examWithLocation,
    sanitize,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Engine = api;
})(globalThis);
