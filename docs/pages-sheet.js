'use strict';
async function parsePagesWorkbook(file) {
  if (!window.XLSX) throw Error('表格组件加载失败，请刷新页面后重试');
  const bytes = await file.arrayBuffer();
  const book = XLSX.read(bytes, { type: 'array', cellDates: true });
  const aliases = {
    combined: ['公司及岗位名称', '公司及岗位', '公司和岗位', '公司与岗位', '公司/岗位', '公司名称及岗位名称', '公司及职位名称', '企业及岗位名称'],
    summary: ['招聘详情', '招聘信息', '岗位详情', '职位详情', '招聘简章', '实习详情'],
    company: ['公司', '公司名称', '公司名', '机构', '企业', '企业名称', '招聘公司', '单位', '招聘单位', '实习单位', '公司简称', '所属公司', '公司/机构', '机构名称', '企业全称', '用人单位', '企业简称', '公司全称', 'company', 'employer'],
    role: ['实习岗位', '岗位', '职位方向', '招聘职位名称', '岗位/职位', '招聘岗位名称', '实习岗位名称', '招聘方向', '岗位名称', '招聘岗位', '职位', '职位名称', '招聘职位', '实习职位', 'position', 'role', 'title'],
    category: ['领域分类', '大类', '职能类别', '岗位大类', '岗位类别', '岗位类型', '职位类别', '职位类型', '实习类型', '职位大类', 'category'],
    city: ['工作城市', '工作地点', '地点', '城市', '实习地点', '实习城市', '地区', '所在城市', '可选城市', '工作地', '实习地', '城市/地区', 'city', 'location'],
    field: ['细分方向', '研究方向', '方向', '领域', '细分领域', 'field'],
    pay: ['薪资待遇', '实习待遇', '实习薪资', '薪资范围', '实习日薪', '薪资水平', '薪酬待遇', '待遇', '工资', '实习工资', '日薪', '薪资', '薪酬', '薪水', '实习补贴', '补贴', 'pay', 'salary'],
    attendance: ['出勤', '实习时间', '到岗要求', '实习时长', '实习周期', '每周出勤', '到岗时间', '每周到岗', '每周天数', '实习期限', '每周工作天数', '远程', '是否远程', '每周实习天数', '实习月数', 'attendance'],
    experience: ['学历', '学历要求', '经验', '院校', '专业要求', '学校要求', '专业', '经验要求', '院校要求', '年级要求', '毕业时间', '专业限制', '工作经验', 'experience'],
    skills: ['岗位要求', '招聘要求', '职位要求', '任职要求', '任职资格', '技能要求', '技能', '任职条件', '要求', '岗位需求', 'skills', 'requirements'],
    duties: ['工作职责', '岗位职责', '职位描述', '职责', '实习内容', '工作内容', '岗位描述', '工作描述', '主要职责', '工作职责描述', '职责描述', 'duties', 'description'],
    exam: ['面试', '笔试', '考核方式', '面试流程', '招聘流程', '笔试面试', 'exam'],
    date: ['日期', '信息发布日', '招聘发布日期', '发布日期时间', '发布日', '发布时间', '发布日期', '信息日期', '岗位发布日期', 'date', 'published'],
    application: ['投递链接', '网申地址', '网申链接', '报名链接', '职位链接', '岗位链接', '投递地址', '申请链接', '申请地址', '投递方式', '招聘链接', '详情链接', '原文链接', '链接', 'url'],
    email: ['投递邮箱', '简历投递邮箱', '简历邮箱', '招聘邮箱', '邮箱', 'email', 'e-mail'],
  };
  const normalize = value => String(value ?? '').replace(/[（(【].*?[】)）]|[\s:：*]/g, '').toLowerCase();
  const fields = Object.keys(aliases);
  const lookup = new Map(fields.flatMap(key => aliases[key].map(name => [normalize(name), key])));
  const labeled = /(?:发布日期|发布时间|发布于|公司名称?|岗位名称?|职位名称?|工作地点|实习地点|城市|薪资|投递方式|岗位职责|任职要求)[：:\s]/;
  const roleSignal = /量化|quant|研究岗|研究实习|实习|intern|招聘|分析师|研究员|工程师|产品经理|运营|开发|助理|顾问|实习生/i;
  function parseCombined(value, extra, mapped = {}) {
    const text = [value, ...extra, mapped.summary, mapped.duties, mapped.skills, mapped.experience, mapped.attendance].filter(Boolean).join('\n');
    const lines = String(value || '').split(/[\r\n]+/).map(x => x.trim()).filter(Boolean);
    const explicit = (name) => text.match(new RegExp('(?:^|[\\n；;])\\s*(?:' + name + ')[：:]\\s*([^\\n；;]+)', 'i'))?.[1]?.trim() || '';
    const companyNoise = /^(?:公司|公司名称|公司名|公司待确认|招聘|招聘信息|招聘信息汇总|招聘详情|招聘简章|招聘公告|招聘岗位|实习招聘信息|校招信息|汇总|校招|校园招聘|实习招聘|岗位|岗位信息|职位|职位信息|岗位职责|工作职责|任职要求|岗位要求|投递方式|单位|机构|基金|证券|股份|资本|银行|投资|咨询|资管|信托|保险|债券|股票|集团)$/i;
    const companyTerms = '股份有限公司|有限责任公司|有限公司|股份|证券|基金|债券|股票|资本|银行|投资|咨询|资管|信托|保险|集团|公司';
    const companyPattern = new RegExp('^([\\u4e00-\\u9fffA-Za-z0-9（）()·&＆]{2,48}?(?:' + companyTerms + '))(?=$|[\\s：:|｜—–-])');
    const companyName = value => {
      let clean = String(value || '').trim()
        .replace(/^(?:公司名称?|公司名|机构|企业名称?|招聘单位|实习单位|单位)[：:\s]+/, '')
        .replace(/^(?:(?:20\d{2}(?:年|届)?\s*)?(?:校园招聘|实习招聘|校招|招聘(?:信息|详情|简章|公告|岗位|名称)?))[\s：:|｜—–-]*/i, '')
        .trim();
      const identified = clean.match(companyPattern);
      if (identified) clean = identified[1].trim();
      return clean && !companyNoise.test(clean) && !/^(?:岗位职责|工作职责|职责描述|工作内容|任职要求|岗位要求|技能要求|招聘详情|招聘信息)\s*[：:]/.test(clean) ? clean : '';
    };
    const companyFromText = text.split(/[\r\n]+/).map(line => {
      const identified = companyName(line);
      return identified && companyPattern.test(identified) ? identified : '';
    }).find(Boolean);
    let company = companyName(mapped.company) || companyName(explicit('公司|机构|企业|单位')) || companyFromText || '';
    if (!company) company = lines.map(companyName).find(Boolean) || '';
    const roleNoise = /^(?:公司|公司名称|公司名|招聘|招聘信息|招聘详情|招聘简章|招聘公告|招聘岗位|校园招聘|实习招聘|岗位|岗位信息|职位|职位信息|岗位职责|工作职责|职责描述|工作内容|任职要求|岗位要求|技能要求|投递方式)$/i;
    const cleanRole = value => {
      let candidate = String(value || '').trim().replace(/^(?:(?:20\d{2}(?:年|届)?\s*)?(?:校园招聘|实习招聘|校招|招聘(?:信息|详情|简章|公告|岗位|名称)?))[\s：:|｜—–-]+/i, '').trim();
      if (company && candidate.startsWith(company)) candidate = candidate.slice(company.length).replace(/^[\s：:|｜—–-]+/, '').trim();
      if (/^(?:岗位职责|工作职责|职责描述|工作内容|任职要求|岗位要求|技能要求|职位描述|招聘详情|招聘信息)\s*[：:]/.test(candidate)) return '';
      return candidate && !roleNoise.test(candidate) ? candidate : '';
    };
    let role = cleanRole(mapped.role) || cleanRole(explicit('实习岗位|招聘岗位|岗位名称|职位名称|岗位|职位'));
    if (!role) role = lines.map(cleanRole).find(x => x && roleSignal.test(x) && !roleNoise.test(x)) || '';
    if (!role) role = lines.map(cleanRole).find(x => x && x !== company && !labeled.test(x) && x.length < 100) || '';
    if (company.includes('｜') || company.includes('|') || company.includes('—') || company.includes(' - ')) {
      const parts = company.split(/\s*[｜|—–-]\s*/);
      if (parts.length > 1) { company = parts[0]; role ||= parts.slice(1).join(' '); }
    }
    const read = key => mapped[key] || explicit(({city:'工作城市|工作地点|实习地点|地点|城市',field:'细分方向|研究方向|方向',pay:'薪资待遇|实习薪资|薪资|薪酬|日薪|待遇',date:'发布日期|发布时间|信息发布日|日期',application:'投递方式|投递链接|网申链接|申请链接',category:'岗位类别|岗位类型|领域分类|大类'})[key] || '(?!)');
    const out = { ...mapped, company: company || '公司待确认', role: role || lines.map(cleanRole).find(x => x && x !== company) || '实习岗位待确认', city: read('city'), field: read('field'), pay: read('pay'), date: read('date'), application: mapped.application, text, roleContext: [role, mapped.duties].filter(Boolean).join('\n') };
    const contacts = Engine.applicationContacts(out);
    out.url = contacts.find(item => item.kind === 'url')?.value;
    if (!out.application && !out.email) out.application = contacts.map(item => item.value).join('\n') || read('application');
    if (read('category')) out.types = read('category').split(/[,，、；;/\n]+/).filter(Boolean);
    for (const key of ['summary','category','url']) if (key === 'summary' || !out[key]) delete out[key];
    return out;
  }
  const sheets = [];
  for (const sheet of book.Workbook.Sheets || []) {
    if (sheet.Hidden) continue;
    const ws = book.Sheets[sheet.name];
    if (!ws['!ref']) continue;
    const range = XLSX.utils.decode_range(ws['!ref']);
    // Keep physical row numbers aligned with merged ranges and hyperlink targets.
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: true });
    const targets = new Map();
    for (const [ref, cell] of Object.entries(ws)) {
      const target = cell.l?.Target;
      if (/^(https?:\/\/|mailto:)/i.test(target)) targets.set(ref, target);
    }
    const address = (r, c) => XLSX.utils.encode_cell({r: r + range.s.r, c: c + range.s.c});
    for (const merge of ws['!merges'] || []) {
      const col = merge.s.c - range.s.c, start = merge.s.r - range.s.r;
      const value = matrix[start]?.[col], target = targets.get(address(start, col));
      // Only carry a shared value down to another populated row, never duplicate the whole block.
      for (let r = start + 1; r <= Math.min(matrix.length - 1, merge.e.r - range.s.r); r++) {
        if (!matrix[r].some(v => String(v).trim())) continue;
        if (value && !matrix[r][col]) matrix[r][col] = value;
        if (target) targets.set(address(r, col), target);
      }
    }
    function withLinks(cells, index, headers = []) {
      return cells.map((v, col) => {
        const target = targets.get(address(index, col));
        if (!target || (headers[col] && !['application','email'].includes(headers[col]))) return v;
        const link = target.replace(/^mailto:([^?]+).*$/i, '$1');
        return String(v).includes(link) ? v : [v, link].filter(Boolean).join('\n');
      });
    }
    const headerIndex = matrix.findIndex(row => {
      const found = [...new Set(row.map(v => lookup.get(normalize(v))).filter(Boolean))];
      return found.length >= 2 && found.some(k => ['company','role','combined'].includes(k));
    });
    const rows = [];
    let headers = [], columns = [];
    if (headerIndex >= 0) {
      headers = matrix[headerIndex].map(v => lookup.get(normalize(v)) || null);
      columns = matrix[headerIndex].filter(v => lookup.has(normalize(v))).map(String);
      for (let i = headerIndex + 1; i < matrix.length && rows.length < 10000; i++) {
        const cells = withLinks(matrix[i], i, headers); if (!cells.some(v => String(v).trim())) continue;
        const mapped = {};
        headers.forEach((key, col) => { const value=String(cells[col] ?? '').trim(); if (key && value) mapped[key]=mapped[key] ? mapped[key]+'\n'+value : value; });
        const extras = cells.filter((v,col) => !headers[col] && String(v).trim()).map(String);
        const row = parseCombined(mapped.combined || '', extras, mapped);
        if (!row.company || !row.role || row.role === '实习岗位待确认') continue;
        row.sheet=sheet.name; row.line=i+range.s.r+1;
        // A merged block may describe several roles with one shared application cell.
        const full = extras.join('\n');
        const employer = mapped.combined?.split(/[\r\n]/)[0].trim();
        const titles = employer ? [...full.matchAll(/^\s*([^\n]+?)\s*[-—｜|]\s*([^\n]{1,75}(?:实习生|实习岗|研究员|分析师)[^\n]{0,28})$/gm)]
          .filter(match => match[1].trim() === employer) : [];
        if (titles.length < 2) rows.push(row);
        else titles.forEach((match, index) => {
          const body = full.slice(match.index, titles[index + 1]?.index).trim();
          const role = match[2].trim();
          rows.push({...parseCombined(employer, [body], {...mapped, company: employer, role}), sheet: row.sheet, line: row.line});
        });
      }
    } else {
      // Headerless sheets are read as content: infer postings from job-like rows instead of rejecting the sheet.
      for (let i=0; i<matrix.length && rows.length<10000; i++) {
        const cells=withLinks(matrix[i], i).map(v=>String(v??'').trim()).filter(Boolean);
        if (!cells.length) continue;
        const combined=cells.join('\n');
        if (!roleSignal.test(combined) || /表头|招聘汇总|实习汇总表|发布日期说明/.test(combined)) continue;
        const row=parseCombined(combined,[]);
        row.sheet=sheet.name; row.line=i+range.s.r+1; rows.push(row);
      }
    }
    sheets.push({name:sheet.name,columns,rows,blocks:rows.length,digestDate:''});
  }
  return {sheets};
}
