'use strict';
async function parsePagesWorkbook(file) {
  if (!window.XLSX) throw Error('表格组件加载失败，请刷新页面后重试');
  const bytes = await file.arrayBuffer();
  const book = XLSX.read(bytes, { type: 'array', cellDates: true });
  const aliases = {
    company: ['公司', '公司名称', '公司名', '企业', '机构', '单位', '招聘单位', 'company', 'employer'],
    role: ['岗位', '职位', '岗位名称', '职位名称', '实习岗位', '招聘岗位', '招聘职位', 'position', 'role', 'title'],
    category: ['领域分类', '职能类别', '岗位类别', '岗位类型', '职位类别', '职位类型', '分类', 'category'],
    field: ['细分方向', '研究方向', '方向', '领域', 'field'],
    city: ['工作城市', '工作地点', '地点', '城市', '实习地点', '地区', 'city', 'location'],
    pay: ['薪资待遇', '实习薪资', '薪资范围', '日薪', '薪资', '薪酬', '待遇', 'pay', 'salary'],
    attendance: ['出勤', '实习时间', '到岗要求', '实习时长', '每周出勤', 'attendance'],
    experience: ['学历要求', '专业要求', '经验要求', '院校要求', '年级要求', 'experience'],
    skills: ['岗位要求', '招聘要求', '职位要求', '任职要求', '技能要求', 'requirements'],
    duties: ['工作职责', '岗位职责', '职位描述', '工作内容', '岗位描述', 'description'],
    exam: ['面试', '笔试', '招聘流程', 'exam'],
    date: ['发布日期', '发布时间', '信息发布日', '日期', 'date', 'published'],
    application: ['投递方式', '投递链接', '网申链接', '报名链接', '申请链接', '投递地址', 'application'],
    url: ['岗位链接', '职位链接', '详情链接', '原文链接', 'url'],
  };
  const normalize = value => String(value ?? '').replace(/[（(【].*?[】)）]|[\s:：*]/g, '').toLowerCase();
  const fields = Object.keys(aliases);
  const lookup = new Map(fields.flatMap(key => aliases[key].map(name => [normalize(name), key])));
  const sheets = [];
  for (const sheet of book.Workbook.Sheets || []) {
    if (sheet.Hidden) continue;
    const ws = book.Sheets[sheet.name];
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false });
    const headerIndex = matrix.findIndex(row => {
      const found = row.map(v => lookup.get(normalize(v))).filter(Boolean);
      return found.includes('company') && found.includes('role');
    });
    if (headerIndex < 0) {
      sheets.push({ name: sheet.name, columns: [], rows: [], blocks: 0, digestDate: '' });
      continue;
    }
    const headers = matrix[headerIndex].map(v => lookup.get(normalize(v)) || null);
    const columns = matrix[headerIndex].filter(v => lookup.has(normalize(v))).map(String);
    const rows = [];
    let lastCompany = '';
    for (let i = headerIndex + 1; i < matrix.length && rows.length < 10000; i++) {
      const cells = matrix[i];
      if (!cells.some(v => String(v).trim())) continue;
      const row = {};
      headers.forEach((key, col) => {
        const value = String(cells[col] ?? '').trim();
        if (!key || !value) return;
        row[key] = row[key] ? row[key] + '\n' + value : value;
      });
      if (row.company) lastCompany = row.company;
      else if (row.role) row.company = lastCompany;
      if (!row.company || !row.role) continue;
      if (row.category) row.types = row.category.split(/[,，、；;/\n]+/).filter(Boolean);
      delete row.category;
      row.text = Object.entries(row).filter(([key, value]) => key !== 'text' && value && key !== 'types').map(([key, value]) => `${key}：${value}`).join('\n');
      row.sheet = sheet.name;
      row.line = i + 1;
      rows.push(row);
    }
    sheets.push({ name: sheet.name, columns, rows, blocks: rows.length, digestDate: '' });
  }
  return { sheets };
}
