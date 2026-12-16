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
  const bullet = /^(?:[-–—*•·●▪○◆●]\s*|(?:\d{1,2}|[一二三四五六七八九十]{1,3})[、.)）]\s*|[（(]\d{1,2}[)）]\s*)/u;
  const clean = value => String(value ?? '').trim().replace(bullet, '').trim();
  const compact = value => clean(value).replace(/[ \t\u3000]+/g, ' ');
  // Keep list punctuation and sentence meaning in the display; normalize only the duplicate key.
  const fragmentKey = value => value.normalize('NFKC').toLowerCase()
    .replace(/[\s，。；、,.!！?？:：]+$/g, '').replace(/\s+(?=[\p{Script=Han}])|(?<=[\p{Script=Han}])\s+/gu, '')
    .replace(/\s*([,;:、])\s*/g, '$1');
  const unknown = /^(?:未注明|未知|待确认|暂无|N\/?A|无数据|(?:到岗要求|技能要求|经验及院校要求|工作职责)未注明)$/i;
  function uniqueFragments(values) {
    const seen = new Set();
    return values.map(compact).filter(line => {
      const key = fragmentKey(line);
      if (!key || unknown.test(line) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const headNames = {
    mixed: ['岗位职责与任职要求','岗位职责和任职要求','岗位职责及任职要求','岗位职责和要求','岗位职责及要求','工作内容及要求','Responsibilities and Requirements'],
    duties: ['岗位职责','工作职责','职位职责','职责描述','主要职责','核心职责','日常职责','职责','职能','实习内容','岗位内容','工作内容','主要工作内容','岗位描述','职位描述','工作任务','工作描述','你将负责','Responsibilities','Job Responsibilities','Duties'],
    skills: ['岗位要求','任职要求','应聘要求','职位要求','任职资格','任职条件','技能要求','技能','要求','招聘要求','技能需求','岗位需求','能力要求','资格要求','我们希望你','我们期待你','希望你','加分项','具备以下优先','Requirements','Qualifications','Preferred Qualifications','Skills'],
    experience: ['学历要求','院校要求','学校要求','专业要求','经验要求','学历','院校','经验','专业','年级要求','毕业时间','学历及专业'],
    attendance: ['到岗要求','到岗时间','到岗日期','出勤要求','每周出勤','出勤','实习时长','实习时间','实习周期','实习期限','时间要求','工作时间','Availability'],
    city: ['工作地点','办公地点','实习地点','工作城市','实习城市','办公地址','工作地址','实习地址','地点','城市','Base','Location'],
    pay: ['薪资待遇','实习待遇','实习薪资','实习日薪','薪资','工资','薪酬','薪酬待遇','工资待遇','日薪','月薪','实习津贴','实习补贴','津贴','Salary','Compensation','Pay'],
    benefits: ['福利待遇','福利','实习福利','实习收获','岗位亮点','我们提供','我们可以提供','你能收获','你将获得','餐补','交通补贴','住房补贴','Benefits','Perks'],
    exam: ['招聘流程','录用流程','面试流程','考核方式','面试安排','笔试安排','招聘环节','选拔流程','Interview Process','Hiring Process'],
    application: ['申请方式','申请时间','投递方式','应聘方式','简历投递','投递流程','网申通道','网申链接','投递邮箱','简历邮箱','邮箱','投递链接','申请链接','命名要求','投递截止','投递截止时间','截止时间','How to Apply'],
    company: ['公司名称','公司名','公司','企业','机构','招聘单位','招聘公司','实习单位','企业名称','单位','机构名称','用人单位','公司全称','Employer','Company'],
    combined: ['公司及岗位名称','公司及岗位','公司和岗位','公司与岗位','公司/岗位','公司名称及岗位名称','公司及职位名称','企业及岗位名称'],
    role: ['实习岗位','岗位名称','职位名称','招聘职位','招聘岗位','实习职位','岗位','职位','Job Title','Position'],
    field: ['细分领域','细分方向','研究方向','方向'],
    prose: ['完整说明','岗位详情','招聘详情','招聘信息','招聘简章','职位详情','实习详情'],
    other: ['公司简介','公司介绍','关于我们','团队介绍','实习说明','发布日期','发布时间','发布于','岗位发布日期','信息发布日期','备注','About Us'],
  };
  const headType = new Map(Object.entries(headNames).flatMap(([type, names]) => names.map(name => [name.toLowerCase(), type])));
  const headAlt = [...headType.keys()].sort((a, b) => b.length - a.length).join('|');
  // Recognize headings after a list/sentence separator, and bracketed headings even when pasted inline.
  const heading = new RegExp('(?:^|[\\r\\n;；。!！?？，,•●▪*]|[ \\t])([ \\t]*(?:(?:[-–—*•·●▪○]|(?:\\d{1,2}|[一二三四五六七八九十]{1,3})[、.)）]|[（(]\\d{1,2}[)）])[ \\t]*)?)(?:(' + headAlt + ')[ \\t]*[：:]|(' + headAlt + ')[ \\t]*(?=\\r?$))|[【\\[［](?:[ \\t]*)(' + headAlt + ')[ \\t]*[】\\]］][ \\t]*[：:]?', 'gim');
  // Some spreadsheet exports concatenate paragraphs without a separator.
  const jammedHeading = /(?<=[\p{Script=Han}\d）)])(?<![和与及])(?=(?:岗位职责(?:与任职要求|和任职要求|及任职要求|和要求|及要求)?|工作职责|工作内容|任职要求|任职资格|岗位要求|技能要求|到岗要求|工作地点|岗位亮点|实习福利|招聘流程|投递方式|投递邮箱|网申通道|加分项|申请(?:方式|时间))\s*[：:])/gu;
  function segments(value, defaultType = 'prose') {
    const text = String(value ?? '').replace(jammedHeading, '\n');
    const result = [];
    let start = 0, type = defaultType, label = '';
    for (const m of text.matchAll(heading)) {
      result.push({type, label, text: text.slice(start, m.index)});
      start = m.index + m[0].length;
      label = m[2] || m[3] || m[4];
      type = headType.get(label.toLowerCase());
    }
    result.push({type, label, text: text.slice(start)});
    return result;
  }
  const items = value => String(value ?? '').split(/[\r\n;；。！？•●▪]+|(?<=[\s：:])(?=(?:\d{1,2}[、.)）]|[（(]\d{1,2}[)）]))/u).map(compact).filter(Boolean);
  const dutySignal = /^(?:主要|具体|日常)?(?:负责|协助|参与|支持|执行|跟踪|整理|撰写|开展|处理|完成|收集|进行|深入|对接|维护|搭建|开发|优化)(?!能力|意识|精神|经验|相关经验|技能|优先)|^(?:assist (?:with|in)|responsible for|support (?:the|our)|conduct|prepare)\b/i;
  const toolSignal = /(?<![\w+])(?:Python|Pandas|NumPy|SQL|Excel|Power ?Point|PPT|Wind|Bloomberg|MATLAB|Stata|SAS|SPSS|Git|VBA|Java(?:Script)?|TypeScript|C\+\+|C#|R语言|R(?=\s*[,，、/]|$))(?!\w)/i;
  const skillSignal = /^(?:要求\s*)?(?:熟悉|熟练(?:掌握|使用)?|掌握|精通|擅长|了解|善于|能(?:够)?(?:熟练|熟悉|使用|独立)|可(?:以)?(?:熟练|使用|运用)|能(?:够)?运用|英语(?:可|能|流利)|英语(?:四|六|专四|专八)级)|(?:能力|技能|代码功底|统计功底|数学功底|团队合作|逻辑思维|英语流利|责任心)|\b(?:proficient|proficiency|fluency|familiar(?:ity)?|knowledge of|ability to)\b/i;
  const experienceSignal = /高等院校|院校|高校|大学|毕业|学历|博士|硕士|研究生|本科|大[一二三四]|在[读校]|\d{4}\s*届|年级|相关专业|(?:理工科|文科|金融|计算机|统计|经济|数学|会计|经管)专业|专业(?:要求|背景|优先|不限|为|出身|院校)|(?:经验|经历|背景)(?:者|优先|不限|要求|加分|[\s)）]*$)|(?:具有|具备|有|拥有)[^，,。]{0,42}(?:经验|经历)|\b(?:degree|bachelor|master'?s|phd|undergrad|years? of experience)\b/i;
  const attendanceSignal = /到岗|入职(?:日期|时间|不晚于|需|安排)|(?:可|尽快|能|立即|随时|月|日|号)入职|(?:每|一)周\s*(?:工作|实习|有|可|能|出勤|至少|不少于|保证|[\d一二三四五六七半])|\b(?:per week|start date|onboarding date)\b|出勤|工作日(?:为|是)|实习(?:期[限]?(?!间)|时长|周期|持续|至少|不少于)|(?:实习|至少|不少于|不低于|连续|持续|保证|稳定|满)\s*(?:至少|不少于)?\s*[\d一二三四五六七八九十两半]+(?:\s*[-–~至到]\s*[\d一二三四五六七八九十两]+)?\s*个?\s*(?:月|周|天|日)|(?:长期|短期|全勤)实习|(?:实习|出勤)\s*(?:长期|短期|全勤)/i;
  const availabilityValue = /^(?:(?:预计|最快|最迟|最晚|尽快|随时|即刻|立即|面议|长期|短期|工作日|(?:本|下|下下|这)周)|(?:周[一二三四五六日天])|[\d一二三四五六七八九十两半]+\s*(?:[-–~至到\/]|个?\s*(?:月|周|天|日|号)|$))/i;
  const payAmount = /(?:[¥￥$]\s*)?\d+(?:\.\d+)?\s*(?:[kKwW万千])?(?:\s*[-–—~～至到]\s*\d+(?:\.\d+)?\s*(?:[kKwW万千])?)?\s*(?:(?:元|块|RMB|CNY)\s*(?:[/／每]\s*(?:个?月|天|日|小时))?|[/／]\s*(?:月|天|日|小时)|(?:[kKwW万千])\b)/gi;
  const paySignal = /^(?:(?:实习|基本|实发)?(?:薪资|薪酬|工资|日薪|月薪|实习津贴|实习补贴|报酬))(?!策略|体系|数据|分析|研究)/i;
  const benefitSignal = /^(?:享受|提供|另有|含)?\s*(?:餐补|餐费补贴|交通补贴|通勤补贴|午餐补贴|房补|住房补贴|带薪|免费午餐|免费班车|实习证明|福利|团建|转正机会)|(?:餐补|交通补贴|住房补贴|实习证明|转正机会)\s*(?:另计|另算|可提供|\+|$)/i;
  const applicationSignal = /^(?:请|欢迎|有意者(?:可|请)?|应聘者(?:可|请)?)?\s*(?:投递|网申|申请链接|应聘方式|简历(?:请|发|投|命名|提交)|邮箱|邮件|https?:\/\/)|邮件(?:主题|标题)|简历命名|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
  const examSignal = /^(?:(?:流程|需要|安排|组织|通过|先|将|进行|线上|线下|不设|不需要|没有|无需|有无|有|无|免|含|一轮|两轮|三轮|\d+\s*轮|[①②③④])\s*)*(?:笔试|面试|线上测评|在线测评|测评|初试|复试)(?!题库|辅导|题|经验)|(?:[一二两三四五\d]\s*轮(?:线上|线下)?(?:面试|笔试)|\b(?:interview|written test|online assessment)\b)/i;
  const cityNames = '北京|上海|深圳|广州|杭州|南京|成都|武汉|香港|天津|苏州|远程|重庆|长沙|厦门|合肥|西安|宁波|青岛|福州|无锡|郑州|东莞|佛山|大连|济南|珠海|昆明|南宁|南昌|海口|澳门|新加坡';
  const cityOnly = new RegExp('^(?:' + cityNames + ')(?:市)?(?:\\s*[/／、+和及，,或]\\s*(?:' + cityNames + ')(?:市)?)*$');
  const locationSignal = /^(?:(?:可|支持|接受|必须|需|仅限)?(?:全程)?远程(?:办公|实习|工作)?|(?:纯|全)?线下(?:办公|工作|实习)|工作地点|办公地点|办公地址|base\b)/i;
  function kindOf(line) {
    if (applicationSignal.test(line)) return 'application';
    if (examSignal.test(line)) return 'exam';
    // A concrete task takes precedence over incidental mentions of tools, places, or experience.
    if (dutySignal.test(line)) return 'duties';
    if (benefitSignal.test(line)) return 'benefits';
    if (paySignal.test(line) || [...line.matchAll(payAmount)].length) return 'pay';
    if (/^(?:base\b|工作地点|办公地点|办公地址)/i.test(line)) return 'city';
    if (attendanceSignal.test(line)) return 'attendance';
    if (cityOnly.test(line) || locationSignal.test(line)) return 'city';
    if (experienceSignal.test(line)) return 'experience';
    if (skillSignal.test(line) || toolSignal.test(line)) return 'skills';
    return '';
  }
  // Split commas only at an actual change of category, or before a new skill predicate.
  // In particular, keep tool lists, project descriptions, and parenthesized examples intact.
  function clauses(line, type) {
    if (!['prose','mixed','skills','attendance','experience','pay','city','benefits','exam'].includes(type) || applicationSignal.test(line)) return [line];
    const parts = [];
    let start = 0, depth = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if ('（([{【'.includes(ch)) depth++;
      else if ('）)]}】'.includes(ch)) depth = Math.max(0, depth - 1);
      if (depth || !'，,'.includes(ch) || /\d,\d/.test(line.slice(i - 1, i + 2))) continue;
      const left = line.slice(start, i).trim();
      const right = line.slice(i + 1, i + 241).split(/[，,]/, 1)[0].trim();
      const a = kindOf(left), b = kindOf(right);
      if (b && ((a || type !== 'prose') && a !== b || b === 'attendance' || b === 'skills' && skillSignal.test(right))) {
        if (left) parts.push(left);
        start = i + 1;
      }
    }
    parts.push(line.slice(start).trim());
    return parts.filter(Boolean);
  }
  const companySuffix = '股份有限公司|有限责任公司|有限公司|集团公司|投资管理|基金管理|证券|基金|股份|债券|股票|资本|银行|投资|咨询|资管|信托|保险|集团|公司|Capital|Securities|Corporation|Limited|Ltd\\.?|Inc\\.?|LLC';
  const brand = new RegExp('^([\\p{Script=Han}A-Za-z0-9][\\p{Script=Han}A-Za-z0-9 .·&＆（）()\\-]{0,70}?(?:' + companySuffix + ')(?:[ \\t]*[（(][A-Za-z][A-Za-z0-9 .&\\-]{1,44}[)）])?)(?=$|[\\s：:|｜—–（(]|-(?=\\p{Script=Han})|(?:20\\d{2}(?:年|届)?)?(?:校园招聘|社会招聘|暑期实习招聘|实习招聘|校招|社招|招聘|诚聘|招募))', 'iu');
  const recruit = '(?:20\\d{2}(?:年|届)?[ \\t]*)?(?:校园招聘|社会招聘|暑期实习招聘|实习招聘|校招|社招|招聘(?:信息汇总|信息|详情|简章|公告|启事|岗位|专场|汇总|合集)?)';
  const recruitHeading = new RegExp('^' + recruit + '(?=$|[\\s：:|｜—–-])', 'i');
  const recruitTail = new RegExp('[ \\t]*' + recruit + '$', 'i');
  const combinedTail = /(?:岗位|职位|部门|事业部|团队|方向|实习生|实习岗|研究员|分析师|研究岗|招聘|策略组|研究部)/i;
  const vagueCompany = /^(?:公司待确认|某|本|我|贵|该|招聘(?:信息|详情|岗位|启事|公告|汇总)?|招聘信息汇总|实习招聘信息|校招信息|校园招聘|实习招聘|社会招聘|校招|社招|岗位|职位|汇总|合集|单位|机构|企业|(?:某|本|我|贵|该)?(?:公司|企业|机构|基金|证券|股份|债券|股票|资本|银行|投资|咨询|资管|信托|保险|集团)|(?:公募|私募|头部|知名|某知名|某头部|大型|某大型)(?:公募|私募)?(?:公司|企业|机构|基金|证券|券商|银行|资本|咨询|集团)?|固收债券|固定收益债券|可转债券|城投债券|信用债券|海外股票|行业股票|研究股票)$/i;
  function employerName(value, infer = false) {
    let name = compact(value).replace(/^[【\[]\s*|\s*[】\]]$/g, '')
      .replace(/^(?:公司名称?|公司名|机构(?:名称)?|企业名称?|招聘单位|招聘公司|实习单位|用人单位|单位|company|employer)\s*[：:]\s*/i, '');
    if (!name || vagueCompany.test(name) || unknown.test(name)) return '';
    // A recruitment prefix is stripped only when separated, and only a branded candidate may follow it.
    if (recruitHeading.test(name)) { name = name.replace(recruitHeading, '').replace(/^[\s：:|｜—–-]+/, ''); infer = true; }
    if (/^(?:招聘|校招|社招|实习招聘|校园招聘|诚聘|招募)/.test(name) || /^(?:负责|协助|参与|支持|研究|分析|行业|具备|熟悉|了解|有意|欢迎|应聘|投递|请)/.test(name) && infer) return '';
    const hit = name.match(brand);
    const rest = hit ? name.slice(hit[0].length) : '';
    if (hit && (!rest || /^[\s：:|｜—–-]|^(?:20\d{2}|招聘|校招|社招|校园招聘|实习招聘|诚聘|招募)/.test(rest))) {
      const candidate = hit[1].trim();
      if (!vagueCompany.test(candidate)) return candidate;
    }
    if (infer) return '';
    name = name.replace(recruitTail, '').split(/\s*[|｜—]\s*|\s+-\s+/)[0].trim();
    if (!name || name.length > 75 || vagueCompany.test(name) || unknown.test(name) || /[：:，,。；;!?！？@/]/.test(name) ||
      /^(?:\d+\s*(?:月|日)|(?:实习)?招聘|校招|社招|应聘|投递|实习生|(?:岗位|职位|工作|任职)(?:要求|职责|描述|内容))/.test(name) ||
      /(?:实习生|实习岗|研究员|分析师|研究岗|实习详情|招聘信息|招聘简章|招聘公告)$/.test(name)) return '';
    return name;
  }
  function identifyCompany(row) {
    const parts = segments([row.title, row.text].filter(Boolean).join('\n'));
    const explicit = parts.filter(s => s.type === 'company').flatMap(s => items(s.text)).map(v => employerName(v)).find(Boolean);
    const combined = [row.combined, ...parts.filter(s => s.type === 'combined').map(s => s.text)];
    const inCombined = combined.flatMap(v => String(v || '').split(/[\r\n]+/, 1)).map(v => employerName(v)).find(Boolean);
    // Unlabeled employer inference is restricted to the title and top of the posting.
    const top = parts[0]?.type === 'prose' && !parts[0].label ? items(parts[0].text).slice(0, 4) : [];
    return employerName(row.company) || explicit || inCombined || [row.title, ...top].map(v => employerName(v, true)).find(Boolean) || '';
  }
  function collectDetails(row) {
    const out = Object.fromEntries(Object.keys(headNames).map(type => [type, []]));
    const body = String(row.text || '').trim();
    const hasBody = Boolean(body);
    const namedRole = compact(row.role);
    const sourceDuties = segments(body).filter(s => s.type === 'duties').flatMap(s => items(s.text));
    const dutyKeySet = lines => new Set(lines.flatMap(line => {
      const key = fragmentKey(line);
      const commas = [...key.matchAll(/[,]/g)].map(m => m.index);
      return [key, ...commas.map(i => key.slice(i + 1))];
    }));
    const sourceDutyKeys = dutyKeySet(sourceDuties);
    // Explicit sheet columns take priority over inference, but an embedded heading still changes the field.
    for (const field of ['duties','skills','experience','attendance','exam','pay','city','text']) {
      for (const part of segments(row[field], field === 'text' ? 'prose' : field)) {
        if (!out[part.type]) continue;
        const lines = items(part.text);
        if ((part.type === 'prose' || part.type === 'skills') && !lines.length) continue;
        for (const line of lines) {
          if (unknown.test(line) || (part.type === 'prose' && namedRole && (line === namedRole || line.endsWith(namedRole)))) continue;
          if (['company','combined','role','field','other','application'].includes(part.type)) {
            out[part.type].push(line);
            // A newer heading can reset an application or metadata block; otherwise only its own field may use it.
            continue;
          }
          if (part.type === 'duties') {
            if (!['application','city','benefits','pay','exam','attendance'].includes(kindOf(line))) out.duties.push(line);
            continue;
          }
          if (part.type === 'city' || part.type === 'exam') { out[part.type].push(line); continue; }
          for (const clause of clauses(line, part.type)) {
            const kind = kindOf(clause);
            if (part.type === 'pay' || part.type === 'benefits') {
              if (kind === 'pay' || kind === 'benefits' || (!kind && (part.type === 'pay' || /^(?:福利|福利待遇|实习福利|餐补|交通补贴|住房补贴|Benefits|Perks)$/i.test(part.label)))) {
                out[kind || part.type].push({text: clause, label: part.label});
              }
              continue;
            }
            if (part.type === 'skills' && !kind && !combinedTail.test(clause)) { out.skills.push(clause); continue; }
            if (part.type === 'skills' && (kind === 'duties' || sourceDutyKeys.has(fragmentKey(clause)))) continue;
            if (part.type === 'experience' && !kind) { out.experience.push(clause); continue; }
            if (part.type === 'attendance' && !kind && availabilityValue.test(clause)) {
              out.attendance.push(part.label && !/^(?:到岗要求|出勤要求|时间要求|Availability)$/i.test(part.label) ? part.label + '：' + clause : clause);
              continue;
            }
            if (kind === 'skills' && part.type === 'prose' && (!skillSignal.test(clause) && !/^[A-Za-z][A-Za-z#+./0-9,，、 /-]{0,70}$/.test(clause))) continue;
            if (kind === 'duties' && part.type === 'prose' && field !== 'text' && hasBody) continue;
            if (kind === 'pay' || kind === 'benefits') out[kind].push({text: clause, label: ''});
            else if (kind === 'attendance') {
              const timing = clause.match(/(?:实习(?:持续|期|时长)?|每周|一周|连续|至少|不少于|不低于)\s*(?:至少|不少于)?\s*[\d一二三四五六七八九十两半]+.*$/)?.[0];
              out.attendance.push(timing && !attendanceSignal.test(clause.slice(0, clause.indexOf(timing))) && /而负责$/.test(clause.slice(0, clause.indexOf(timing))) ? timing : clause);
            } else if (kind) out[kind].push(clause);
          }
        }
      }
    }
    const dutyKeys = dutyKeySet(out.duties);
    out.skills = out.skills.filter(s => !dutyKeys.has(fragmentKey(s)));
    // Synthesized workbook fields sometimes repeat a whole clause as well as its individual lines.
    for (const field of ['attendance', 'experience']) {
      const fragments = uniqueFragments(out[field]);
      const keys = new Set(fragments.map(fragmentKey));
      out[field] = fragments.filter(line => {
        const split = line.split(/[，,](?!\d)/).map(v => v.trim()).filter(Boolean);
        return split.length < 2 || !split.every(v => keys.has(fragmentKey(v)));
      });
    }
    return out;
  }
  const explainPay = ({text, label}) => {
    if (!label || headType.get(label.toLowerCase()) === 'pay' && !/^(?:日薪|月薪|实习日薪|实习津贴|实习补贴|津贴)$/.test(label)) return text;
    if (/^\d+(?:\.\d+)?(?:\s*[-–~～至到]\s*\d+(?:\.\d+)?)?(?:\s*元)?$/.test(text) && /^(?:实习日薪|日薪|月薪)$/.test(label)) return text.replace(/元$/, '') + (label === '月薪' ? '/月' : '/天');
    return label + '：' + text;
  };
  const display = (lines, fallback) => uniqueFragments(lines).join('\n') || fallback;
  function attendanceOnly(value) {
    const detail = collectDetails({attendance: value});
    return display(detail.attendance, '到岗要求未注明');
  }
  function skillOnly(value, city = '') {
    const detail = collectDetails({skills: value});
    return display(detail.skills.filter(line => fragmentKey(line) !== fragmentKey(String(city || ''))), '技能要求未注明');
  }
  function examWithLocation(value, city = '') {
    const location = compact(city);
    const base = items(value);
    if (location && location !== '城市待确认') {
      return display([...base.filter(line => !/^工作地点\s*[：:]/.test(line)), '工作地点：' + location], '未注明');
    }
    return display(base, '未注明');
  }
  function sanitize(job) {
    if (!job || typeof job !== 'object') return job;
    const copy = { ...job };
    copy.attendance = attendanceOnly(copy.attendance);
    const detail = collectDetails({skills: copy.skills, duties: copy.duties});
    copy.skills = display(detail.skills.filter(line => fragmentKey(line) !== fragmentKey(copy.city || '')), '技能要求未注明');
    copy.duties = display(detail.duties, '工作职责未注明');
    copy.exam = examWithLocation(copy.exam, copy.city);
    return copy;
  }
  function parse(row, cfg = {}) {
    const text = [row.title, row.text].filter(Boolean).join('\n').trim();
    const detail = collectDetails(row);
    const parts = segments(text);
    const match = (re) => text.match(re)?.[1]?.trim() || '';
    const read = (key) => detail[key]?.[0] || '';
    const company = identifyCompany(row) || '公司待确认';
    const explicitCity = String(row.city || '').trim();
    const city = (explicitCity && explicitCity !== '城市待确认' ? explicitCity.replace(/[\r\n]+/g, '/') : '') ||
      uniqueFragments(detail.city).join(' / ') ||
      [row.title, row.role, ...(parts[0]?.type === 'prose' ? items(parts[0].text).slice(0, 3) : [])]
        .flatMap(line => [...String(line || '').matchAll(new RegExp('[【（(](' + cityNames + ')[】）)]', 'g'))].map(m => m[1])).join(' / ') ||
      '城市待确认';
    const lines = [...items(row.title), ...parts.filter((p, i) => p.type === 'combined' || (i === 0 && p.type === 'prose')).flatMap(p => items(p.text).slice(0, 4))];
    const roleNoise = /^(?:公司|公司名称|公司名|招聘|招聘信息|招聘详情|招聘简章|招聘公告|招聘岗位|校园招聘|实习招聘|岗位|岗位信息|职位|职位信息|岗位职责|工作职责|职责描述|工作内容|任职要求|岗位要求|技能要求|投递方式)$/i;
    const cleanRole = (value) => {
      let candidate = String(value || '').trim()
        .replace(/^(?:(?:20\d{2}(?:年|届)?\s*)?(?:校园招聘|实习招聘|校招|招聘(?:信息|详情|简章|公告|岗位|名称)?))[\s：:|｜—–-]+/i, '')
        .trim();
      if (company && candidate.startsWith(company)) candidate = candidate.slice(company.length).replace(/^[\s：:|｜—–-]+/, '').trim();
      if (recruitHeading.test(candidate) && candidate.replace(recruitHeading, '').trim() === '') return '';
      if (/^(?:20\d{2}(?:年|届)?)?(?:校园招聘|社会招聘|实习招聘|校招|社招)$/.test(candidate)) return '';
      if (/^(?:岗位职责|工作职责|职责描述|工作内容|任职要求|岗位要求|技能要求|职位描述|招聘详情|招聘信息)\s*[：:]/.test(candidate)) return '';
      return candidate && !roleNoise.test(candidate) ? candidate : '';
    };
    const roleLabel = read('role');
    const roleSignal = /量化|研究|分析师|分析|研究员|工程师|产品|运营|开发|助理|顾问|交易|投资|实习|intern|trainee|broker/i;
    const inferredRole = lines.map(cleanRole).find((line) => line && roleSignal.test(line) && !kindOf(line) && !/^(?:岗位职责|工作职责|职责描述|岗位要求|任职要求|技能要求|工作内容|职位描述)\s*[：:]/.test(line));
    const title = cleanRole(row.role) || cleanRole(roleLabel) || inferredRole || lines.map(cleanRole).find((line) => line && line !== company && !kindOf(line)) || '';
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
      read('field') ||
      match(
        /(半导体|新能源|新消费|人工智能|AI|TMT|医药|电子|汽车|消费|传媒|计算机|互联网|机械|有色|化工|军工|食品饮料|多因子|高频|机器学习|期权|宏观|固收|债券|并购|风控|基金|策略|投研)/i,
      ) ||
      '综合';
    const benefits = detail.benefits.filter(({text}) => /餐补|(?:餐费|午餐|住房|通勤|交通)补贴|房补|\d\s*(?:元|块)/.test(text));
    const normalizePay = line => line.replace(/元\s*[/／]\s*/g, '/');
    const entries = [...detail.pay, ...benefits].filter(({text: value, label}) => {
      // An amount-only summary is redundant if another line explains who receives each rate.
      if (label || !/^[\d\s、，,./／元天日月小时–~至到-]+$/.test(value)) return true;
      const amounts = [...value.matchAll(payAmount)].map(m => normalizePay(m[0]));
      return !amounts.length || !amounts.every(amount => detail.pay.some(item => item.text !== value && /本科|研究生|硕士|博士/.test(item.text) && [...item.text.matchAll(payAmount)].some(m => normalizePay(m[0]) === amount)));
    });
    const pay = display(entries.map(explainPay).map(normalizePay), '未注明');
    const experience = display(detail.experience, '经验及院校要求未注明');
    const attendance = display(detail.attendance, '到岗要求未注明');
    const exam = examWithLocation(detail.exam.join('\n'), city);
    const skills = display(detail.skills.filter(line => fragmentKey(line) !== fragmentKey(city)), '技能要求未注明');
    const duties = display(detail.duties, '工作职责未注明');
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
    identifyCompany,
    skillOnly,
    examWithLocation,
    sanitize,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Engine = api;
})(globalThis);
