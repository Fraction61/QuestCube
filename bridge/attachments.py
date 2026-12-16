"""Parse actual attachment bytes only. No macros, remote formulas or external workbook links."""
import sys
import json
from datetime import date, datetime, timedelta
import io
import re
import csv
import zipfile
import posixpath
from itertools import zip_longest
from defusedxml import ElementTree
from digest import digest_date, unfold, unique_lines


COLUMNS = {
    'combined': '公司及岗位名称 公司及岗位 公司和岗位 公司与岗位 公司/岗位 公司名称及岗位名称 公司及职位名称 企业及岗位名称',
    'summary': '招聘详情 招聘信息 岗位详情 职位详情 招聘简章 实习详情',
    'company': '公司 公司名称 公司名 机构 企业 企业名称 招聘公司 单位 招聘单位 实习单位 公司简称 所属公司 公司/机构 机构名称 企业全称 用人单位 企业简称 公司全称 company employer',
    'role': '实习岗位 岗位 职位方向 招聘职位名称 岗位/职位 招聘岗位名称 实习岗位名称 招聘方向 岗位名称 招聘岗位 职位 职位名称 招聘职位 实习职位 position role title',
    'category': '领域分类 大类 职能类别 岗位大类 岗位类别 岗位类型 职位类别 职位类型 实习类型 职位大类 category',
    'city': '工作城市 工作地点 地点 城市 实习地点 实习城市 地区 所在城市 可选城市 工作地 实习地 城市/地区 city location',
    'field': '细分方向 研究方向 方向 领域 细分领域 field',
    'pay': '薪资待遇 实习待遇 实习薪资 薪资范围 实习日薪 薪资水平 薪酬待遇 待遇 工资 实习工资 日薪 薪资 薪酬 薪水 实习补贴 补贴 pay salary',
    'attendance': '出勤 实习时间 到岗要求 实习时长 实习周期 每周出勤 到岗时间 每周到岗 每周天数 实习期限 每周工作天数 远程 是否远程 每周实习天数 实习月数 attendance',
    'experience': '学历 学历要求 经验 院校 专业要求 学校要求 专业 经验要求 院校要求 年级要求 毕业时间 专业限制 工作经验 experience',
    'skills': '岗位要求 招聘要求 职位要求 任职要求 任职资格 技能要求 技能 任职条件 要求 岗位需求 skills requirements',
    'duties': '工作职责 岗位职责 职位描述 职责 实习内容 工作内容 岗位描述 工作描述 主要职责 工作职责描述 职责描述 duties description',
    'exam': '面试 笔试 考核方式 面试流程 招聘流程 笔试面试 exam',
    'date': '日期 信息发布日 招聘发布日期 发布日期时间 发布日 发布时间 发布日期 信息日期 岗位发布日期 date published',
    'apply': '投递链接 网申地址 网申链接 报名链接 职位链接 岗位链接 投递地址 申请链接 申请地址 投递方式 招聘链接 详情链接 原文链接 链接 url',
    'email': '投递邮箱 简历投递邮箱 简历邮箱 招聘邮箱 邮箱 email e-mail',
}
HEADER = {x: k for k, values in COLUMNS.items() for x in values.split()}


def identify(s):
    return HEADER.get(re.sub(r'[（(【].*?[】)）]|[\s:：*]', '', s).lower())


def display(value, key, epoch):
    if value is None:
        return ''
    if key == 'date':
        if isinstance(value, (date, datetime)):
            return value.strftime('%Y-%m-%d')
        if isinstance(value, (float, int)) and 20000 <= value < 90000:
            return (epoch + timedelta(days=int(value))).isoformat()
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()[:5000]


def records(rows, name, epoch, links=None, styled=False):
    date_hint, yellow_legend, blocks = '', False, 0
    keys, headings, result = [], [], []
    for index, values in enumerate(rows, 1):
        if index > 10000:
            raise ValueError('每张工作表最多读取 10000 行')
        cells = values[:100]
        values = [c.value for c in cells] if styled else cells
        if not any(v is not None and str(v).strip() for v in values):
            continue
        if not keys or any(identify(str(v)) in ('role', 'company', 'combined') for v in values if v):
            candidate = [identify(str(x)) if x else None for x in values]
            if len(set(candidate) - {None}) >= 2 and set(candidate).intersection(('role','company','combined')):
                keys = candidate
                headings = [str(v or '').strip()[:100] for v in values]
                continue
        if not keys:
            title = ' '.join(str(x) for x in values if x)
            date_hint = digest_date(title) or date_hint
            yellow_legend |= '黄' in title and ('转正' in title or '全职' in title)
            continue
        row, details, extras = {}, [], []
        combined = 'combined' in keys
        row_links = links.get(index, {}) if links else {}
        for col, (heading, key, value) in enumerate(zip_longest(headings, keys, values)):
            val = display(value, key, epoch)
            if key in ('apply', 'email') and col in row_links:
                target = row_links[col]
                if target.lower().startswith('mailto:'):
                    target = target[7:].split('?')[0]
                else:
                    row.setdefault('url', target)
                if target not in val:
                    val = (val + '\n' + target).strip()
            if combined and not heading and val:
                extras.append(val)
            if not val or not heading:
                continue
            if key == 'date':
                if key not in row or heading != '日期':
                    row[key] = val
            elif key == 'apply':
                row['application'] = (row.get('application', '') + '\n' + val).strip()
                if re.match('^https?://', val, re.I):
                    row.setdefault('url', val)
            elif key:
                if key in ('attendance', 'experience', 'exam'):
                    val = heading + '：' + val
                row[key] = unique_lines([row.get(key, ''), val])
            details.append(heading + '：' + display(value, key, epoch))
        if not row.get('company') and not row.get('role') and not row.get('combined'):
            continue
        if len(row_links) == 1 and not (row.get('application') or row.get('email')):
            target = next(iter(row_links.values()))
            if target.lower().startswith('mailto:'):
                row['email'] = target[7:].split('?')[0]
            else:
                row.setdefault('url', target)
        if row.get('category'):
            row['types'] = re.split(r'[,，、；;/\n]+', row.pop('category'))
        row.update(text=unique_lines(details), sheet=name, line=index)
        blocks += 1
        if row.get('combined'):
            highlight = yellow_legend and styled and any(is_yellow(cell) for cell in cells if cell.value is not None)
            result.extend(unfold(row, extras, highlight, date_hint))
        else:
            result.append(row)
    return {'name': name, 'columns': [h for h,k in zip(headings,keys) if k], 'rows': result,
            'blocks':blocks, 'digestDate':date_hint if 'combined' in keys else ''}


def is_yellow(cell):
    fill = cell.fill
    color = fill.fgColor
    return fill.patternType == 'solid' and ((color.type == 'rgb' and color.rgb[-6:].upper() == 'FFFF00')
                                            or (color.type == 'indexed' and color.indexed in (5, 13)))


def xlsx_links(archive, sheet_path):
    # Read link targets without visiting them or evaluating workbook formulas.
    from openpyxl.utils.cell import coordinate_to_tuple
    folder, filename = posixpath.split(sheet_path)
    rels = posixpath.join(folder, '_rels', filename + '.rels')
    if rels not in archive.namelist():
        return {}
    targets = {el.get('Id'): el.get('Target') for el in ElementTree.fromstring(archive.read(rels))
               if el.get('Type', '').endswith('/hyperlink') and re.match('^(https?://|mailto:)', el.get('Target', ''), re.I)}
    links = {}
    if targets:
        with archive.open(sheet_path) as stream:
            for _, el in ElementTree.iterparse(stream):
                if el.tag.endswith('}hyperlink'):
                    ref = el.get('ref', '').split(':')[0]
                    target = next((targets.get(v) for k,v in el.attrib.items() if k.endswith('}id')), None)
                    if target and re.fullmatch(r'[A-Z]{1,3}\d+', ref):
                        row, col = coordinate_to_tuple(ref)
                        if col <= 100:
                            links.setdefault(row, {})[col-1] = target
                el.clear()
    return links


def spreadsheet(blob, ext):
    epoch = date(1899, 12, 30)
    if blob.startswith(b'PK'):
        from openpyxl import load_workbook
        with zipfile.ZipFile(io.BytesIO(blob)) as archive:
            if sum(f.file_size for f in archive.infolist()) > 64000000:
                raise ValueError('工作簿解压后超过 64 MB，请分表导入')
        book = load_workbook(io.BytesIO(blob), read_only=True, data_only=True, keep_links=False)
        try:
            for sheet in book.worksheets:
                if sheet.sheet_state == 'visible':
                    sheet.reset_dimensions()
                    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
                        links = xlsx_links(archive, sheet._worksheet_path)
                    yield records(sheet.iter_rows(max_col=100), sheet.title, book.epoch.date(), links, styled=True)
        finally:
            book.close()
    elif blob.startswith(bytes.fromhex('D0CF11E0')):
        import xlrd
        book = xlrd.open_workbook(file_contents=blob, on_demand=True)
        try:
            for sheet in book.sheets():
                if sheet.visibility:
                    continue
                links = {}
                for (r, c), h in sheet.hyperlink_map.items():
                    if c < 100 and re.match('^(https?://|mailto:)', h.url_or_path or '', re.I):
                        links.setdefault(r+1, {})[c] = h.url_or_path
                values = ([xlrd.xldate_as_datetime(c.value, book.datemode) if c.ctype == xlrd.XL_CELL_DATE else c.value
                           for c in sheet.row(i)] for i in range(sheet.nrows))
                yield records(values, sheet.name, date(1904, 1, 1) if book.datemode else epoch, links)
        finally:
            book.release_resources()
    elif ext == 'csv':
        try:
            raw = blob.decode('utf-8-sig')
        except UnicodeDecodeError:
            raw = blob.decode('gb18030')
        delim = '\t' if raw.count('\t') > raw.count(',') else ','
        yield records(csv.reader(io.StringIO(raw), delimiter=delim), 'CSV', epoch)
    else:
        raise ValueError('请使用未加密的 Excel 或 CSV 文件')


if __name__ == '__main__':
    try:
        output = {'sheets': list(spreadsheet(sys.stdin.buffer.read(), sys.argv[1]))}
    except ValueError as exc:
        output = {'error': str(exc) if str(exc).startswith(('请使用', '每张', '工作簿')) else '无法识别表格，请检查文件格式'}
    except Exception:
        output = {'error': '无法打开表格，请检查文件是否损坏或加密'}
    sys.stdout.buffer.write(json.dumps(output, ensure_ascii=False).encode('utf-8'))
