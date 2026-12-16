"""Recognize merged internship digests whose right-hand detail column has no header."""
import re
from datetime import date


DATE = re.compile(r'(?<!\d)(20\d{2})\s*[-年./]\s*(\d{1,2})\s*[-月./]\s*(\d{1,2})(?!\d)')
URL = re.compile(r'''https?://[^\s<>"'“”【】（），。；、\u3400-\u9fff]+''', re.I)
EMAIL = re.compile(r'[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}', re.I)


def digest_date(title):
    found = DATE.search(title)
    if found and re.search('汇总|合集|实习|招聘|岗位', title) and not re.search('截止|到岗', title[:found.start()]):
        try:
            return date(*map(int, found.groups())).isoformat()
        except ValueError:
            pass
    return ''


COMPANY_TERMS = r'股份有限公司|有限责任公司|有限公司|股份|证券|基金|债券|股票|资本|银行|投资|咨询|资管|信托|保险|集团|公司'
COMPANY_PATTERN = re.compile(r'^([\u4e00-\u9fffA-Za-z0-9（）()·&＆]{2,48}?(?:' + COMPANY_TERMS + r'))(?=$|[\s：:|｜—–-])')
COMPANY_NOISE = re.compile(r'^(?:公司|公司名称|公司名|公司待确认|招聘|招聘信息|招聘信息汇总|招聘详情|招聘简章|招聘公告|招聘岗位|实习招聘信息|校招信息|汇总|校招|校园招聘|实习招聘|岗位|岗位信息|职位|职位信息|岗位职责|工作职责|任职要求|岗位要求|投递方式|单位|机构|基金|证券|股份|资本|银行|投资|咨询|资管|信托|保险|债券|股票|集团)$', re.I)
COMPANY_LABEL = re.compile(r'^(?:公司名称?|公司名|机构|企业名称?|招聘单位|实习单位|单位)[：:]\s*')
RECRUIT_PREFIX = re.compile(r'^(?:(?:20\d{2}(?:年|届)?\s*)?(?:校园招聘|实习招聘|校招|招聘(?:信息|详情|简章|公告|岗位|名称)?))[\s：:|｜—–-]*', re.I)


def clean_company(value):
    value = COMPANY_LABEL.sub('', str(value or '').strip())
    value = RECRUIT_PREFIX.sub('', value).strip()
    match = COMPANY_PATTERN.match(value)
    if match:
        value = match.group(1).strip()
    if not value or COMPANY_NOISE.fullmatch(value):
        return ''
    return value


def split_company_line(line):
    value = COMPANY_LABEL.sub('', str(line or '').strip())
    value = RECRUIT_PREFIX.sub('', value).strip()
    match = COMPANY_PATTERN.match(value)
    if not match:
        return '', ''
    company = clean_company(match.group(1))
    remainder = value[match.end():].strip(' \t：:|｜—–-')
    return company, remainder


def company_from_line(line):
    return split_company_line(line)[0]


def unique_lines(values):
    result, seen = [], set()
    for raw in values:
        for item in re.split(r'\r?\n+', str(raw or '')):
            item = re.sub(r'\s+', ' ', item).strip(' \t-•·')
            key = re.sub(r'[\s，。；、,.!！?？:：]+', '', item).lower()
            if item and key and key not in seen:
                seen.add(key)
                result.append(item)
    return '\n'.join(result)


def split_roles(name, full):
    lines = [s.strip().strip('【】') for s in str(name or '').splitlines() if s.strip()]
    if len(lines) == 1:
        lines = re.split(r'\s*[|｜—]\s*|\s+-\s+', lines[0], maxsplit=1)
    company = ''
    company_index = 0
    first_role = ''
    for index, line in enumerate(lines):
        found, remainder = split_company_line(line)
        if found:
            company = found
            company_index = index
            first_role = remainder
            break
    if not company:
        company = clean_company(lines[0]) if lines else ''
        company_index = 0
    role_parts = ([first_role] if first_role else []) + lines[company_index + 1:]
    role = ' · '.join(part for part in role_parts if part and not COMPANY_NOISE.fullmatch(part))
    # A single merged entry can contain several complete descriptions headed by the same employer.
    titles = list(re.finditer(r'(?m)^\s*' + re.escape(company) + r'\s*[-—｜|]\s*([^\n]{1,75}(?:实习生|实习岗|研究员|分析师)[^\n]{0,28})$', full)) if company else []
    if len(titles) > 1:
        for i, heading in enumerate(titles):
            end = titles[i + 1].start() if i + 1 < len(titles) else len(full)
            yield company, heading[1].strip(), full[heading.start():end].strip()
        return
    actual = re.search(r'(?:招聘岗位|岗位名称|实习岗位)[：:]\s*([^\n；。]{2,60})', full)
    if actual and (not role or re.search('校园招聘|校招|提前批', role)):
        role = actual[1].strip()
    role = RECRUIT_PREFIX.sub('', role).strip()
    if COMPANY_NOISE.fullmatch(role):
        role = ''
    yield company or '公司待确认', role or name, full

DUTY = '岗位职责与任职要求|岗位职责和任职要求|岗位职责和要求|主要工作内容|岗位职责|工作职责|职位职责|职责描述|职责|职能|实习内容|工作内容|岗位描述|职位描述|主要职责|工作任务'
REQUIRE = '岗位要求|任职要求|应聘要求|职位要求|任职资格|任职条件|技能要求|专业要求|资格要求|我们希望你|我们期待你|希望你|加分项|具备以下优先'
OTHER = '岗位亮点|你能收获|实习收获|我们提供|我们可以提供|你将获得|实习福利|实习说明|实习地点|办公地点|实习津贴|薪酬补贴|录用流程|投递方式|网申通道|简历投递|申请方式|投递邮箱|命名要求|公司简介|公司介绍'
SECTION = re.compile(r'(?:^\s*(?:[一二三四五六七八九]+、)?|【|(?<=[^\n])(?=[^\n：:]{2,8}[：:]))('
                     + DUTY + '|' + REQUIRE + '|' + OTHER + r')(?:】|[：:]|(?=\s*$|\d[.、]))', re.M)


def sections(text):
    parts = {'duties': [], 'skills': []}
    heads = list(SECTION.finditer(text))
    for index, head in enumerate(heads):
        end = heads[index+1].start() if index+1 < len(heads) else len(text)
        segment = text[head.end():end].strip(' \t\n-')
        if not segment or re.fullmatch(OTHER, head[1]):
            continue
        target = 'duties' if re.fullmatch(DUTY, head[1]) else 'skills'
        for item in re.split(r'\n|；|;|(?<=[。])(?=\d[、.）])', segment):
            item = re.sub(r'^\s*(?:[•·-]|[（(]?\d{1,2}[、.）)])\s*', '', item).strip()
            if not item or re.match(r'---|base|投递|邮件|简历|团队氛围', item, re.I) or EMAIL.search(item):
                continue
            parts[target].append(item)
    return {key: unique_lines(values) for key, values in parts.items() if values}


def terms(text):
    return unique_lines(re.split(r'[；;。\n，]|【[^】]{2,8}】', text))


def requirements(summary, full, city):
    full = re.sub(r'(?<=至)\n(?=少)|(?<=行)\n(?=业)|(?<=课题)\n(?=研究)', '', full)
    result = sections(summary + '\n' + full)
    if not result.get('duties') and '岗位职责和要求' in full:
        tasks = [x.strip() for x in full.split('•') if re.search('支持团队|负责|协助', x)]
        if tasks:
            result['duties'] = '\n'.join(tasks)
    context = summary + '\n' + re.split(r'【?(?:申请方式|网申通道|投递邮箱)|命名要求|简历及邮件主题|邮件标题', full)[0]
    context = re.sub(r'加分项[：:]|【录用流程】|【网申通道】', '。', context)
    context = re.sub(r'实习期(?=\d+\s*[-~]\s*\d+\s*个月)', '实习', context)
    fragments = terms(context)
    attendance = []
    if '远程' in city:
        attendance.append('可远程' if '/' in city else city)
    for piece in fragments:
        if re.search('命名|实习经历|经验|证明|邮件|邮箱|简历|笔试|面试|补贴|餐补|姓名|_', piece):
            continue
        when = re.search(r'(?:每周|一周|到岗|工作日为|线上线下|远程|线下实习|时长\s*\d|(?:实习[期满]?|时长|持续|连续|不少于|至少|稳定)\s*(?:不少于|至少)?\s*[\d一二三四五六七八九十]+(?:\s*[-~至]\s*\d+)?\s*个?月)', piece)
        if when:
            value = re.split(r'加分项|岗位亮点', piece)[0]
            if len(value) > 55 or when.start() > 8 or '实习生' in value[:when.start()]:
                value = value[when.start():when.start()+45]
            value = re.sub(r'^\d+[.、）]\s*', '', value)
            if value and not any(value in x or x in value for x in attendance):
                attendance.append(value)
    experience = [s for s in fragments if re.search('学历|学校|高校|院校|大学|硕[士博]|研究生|本科|专业|在读|年级|届|毕业|实习经[历验]|项目经验|大[三四]|保研|有效证件', s)
                  and not re.search('命名|面试|笔试|邮箱|简历|投递|offer|我们提供', s)]
    if experience:
        result['experience'] = '\n'.join(re.sub(r'^\d+[.、）]\s*', '', x) for x in experience if len(x)<105) or experience[0]
    result['attendance'] = '\n'.join(attendance) or '到岗要求未注明'
    result.setdefault('experience','经验及院校要求未注明')
    if not result.get('skills'):
        result['skills'] = summary if not SECTION.search(summary + '\n' + full) else '技能要求未注明'
    if not result.get('duties'):
        result['duties'] = '\n'.join(x for x in terms(summary) if re.search('实习生支持|协助|负责|研究方向|参与|从事',x)) or '工作职责未注明'
    amounts = list(dict.fromkeys(re.findall(r'\d{2,5}(?:\s*[-~至]\s*\d+)?\s*元?\s*/\s*(?:天|日|小时|月)', context)))
    if amounts:
        result['pay'] = '、'.join(x.replace('元','') for x in amounts)
    return result


def unfold(raw, extra, highlighted, date_hint):
    name = raw['combined']
    summary = raw.get('summary', '')
    application = raw.get('application', '')
    full = unique_lines(extra)
    links = URL.findall(application)
    email = EMAIL.search(application)
    if not links and not email and not raw.get('url') and URL.fullmatch(full):
        links = [full]
    if links and (not raw.get('url') or raw.get('url') == application):
        raw['url'] = links[0].rstrip('.;,')
    if email:
        raw['email'] = email[0]
    if not raw.get('date') and date_hint:
        raw['digestDate'] = date_hint
    if highlighted:
        raw['highlight'] = '转正 / 应届全职'
    city = re.sub(r'[\r\n]+', '/', raw.get('city',''))
    for company, role, body in split_roles(name, full):
        row = {**requirements(summary, body, city), **raw, 'city':city, 'company':company, 'role':role}
        if body and body != row.get('url'):
            row['text'] = unique_lines([row.get('text', ''), '完整说明：' + body])
        if body != full:
            row['text'] = '岗位：' + role + '\n' + row['text']
        row['roleContext'] = role + '\n' + row.get('duties','')
        if row['duties'] == '工作职责未注明' and not body:
            row['roleContext'] = unique_lines([row.get('roleContext', ''), '\n'.join(x for x in terms(summary) if not re.search('经验|经历|能力|熟悉|熟练|掌握',x))])
        if re.search('行业研究|行业基本面|消费行业|行业趋势跟踪', body) and '研究部' in role:
            row['roleContext'] += '\n行业研究'
        yield row
