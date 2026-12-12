"""Parse actual attachment bytes only. No macros, remote formulas or external workbook links."""
import base64
import io
import re
import csv
import zipfile


COLUMNS = {
    'company': '公司 公司名称 公司名 机构 企业 企业名称 招聘公司 单位 招聘单位 实习单位 公司简称 company',
    'role': '实习岗位 岗位 岗位名称 招聘岗位 职位 职位名称 招聘职位 实习职位 岗位类别 岗位类型 position role title',
    'city': '工作城市 工作地点 地点 城市 实习地点 实习城市 地区 所在城市 city',
    'field': '细分方向 研究方向 方向 领域 细分领域 field',
    'pay': '薪资待遇 薪酬待遇 待遇 工资 实习工资 日薪 薪资 薪酬 薪水 实习补贴 补贴 pay salary',
    'attendance': '出勤 实习时间 到岗要求 实习时长 实习周期 每周出勤 到岗时间 attendance',
    'experience': '学历 学历要求 经验 院校 专业要求 学校要求 专业 经验要求 experience',
    'skills': '岗位要求 招聘要求 职位要求 任职要求 任职资格 技能要求 技能 skills',
    'duties': '工作职责 岗位职责 职位描述 职责 实习内容 工作内容 岗位描述 duties',
    'exam': '面试 招聘流程 笔试面试 exam',
    'date': '日期 发布时间 发布日期 信息日期 岗位发布日期 消息时间 发送时间 date published',
    'apply': '投递链接 申请链接 申请地址 投递方式 招聘链接 详情链接 原文链接 链接 url',
}
HEADER = {x: k for k, values in COLUMNS.items() for x in values.split()}


def identify(s):
    return HEADER.get(re.sub(r'[（(【].*?[】)）]|[\s:：*]', '', s).lower())


def records(rows):
    keys = None
    headings = []
    for index, values in enumerate(rows):
        if index > 5000: raise ValueError('too many rows')
        values = ['' if x is None else str(x).strip()[:5000] for x in values[:80]]
        if not any(values): continue
        if keys is None:
            if index > 25: break
            candidate = [identify(x) for x in values]
            if len(set(candidate)-{None}) >= 2 and ('role' in candidate or 'company' in candidate):
                keys, headings = candidate, values
            continue
        record = {}
        detail = []
        for heading, key, val in zip(headings, keys, values):
            if not val or not heading: continue
            if key: record[key] = (record.get(key, '')+' '+val).strip()
            detail.append(heading+'：'+val)
        if not (record.get('role') or record.get('company')): continue
        if record.get('role') and identify(record['role']) == 'role': continue
        if record.get('apply','').startswith(('https://','http://')): record['url']=record.pop('apply')
        record['text']='\n'.join(detail)
        if 'role' in record:record['title']=record['role']
        yield record


def spreadsheet(blob, ext):
    if blob.startswith(b'PK'):
        from openpyxl import load_workbook
        with zipfile.ZipFile(io.BytesIO(blob)) as archive:
            if sum(f.file_size for f in archive.infolist())>64000000:raise ValueError('too large')
        workbook=load_workbook(io.BytesIO(blob),read_only=True,data_only=True,keep_links=False)
        try:
            for sheet in workbook.worksheets:
                if sheet.sheet_state=='visible':yield from records(sheet.iter_rows(values_only=True,max_col=80))
        finally:workbook.close()
    elif blob.startswith(bytes.fromhex('D0CF11E0')):
        import xlrd
        book=xlrd.open_workbook(file_contents=blob,on_demand=True)
        try:
            for sheet in book.sheets():
                if not sheet.visibility:
                    yield from records([
                        xlrd.xldate_as_datetime(c.value, book.datemode) if c.ctype == xlrd.XL_CELL_DATE else c.value
                        for c in sheet.row(i)
                    ] for i in range(sheet.nrows))
        finally:book.release_resources()
    elif ext=='csv':
        try:raw=blob.decode('utf-8-sig')
        except UnicodeDecodeError:raw=blob.decode('gb18030')
        yield from records(csv.reader(io.StringIO(raw)))
    else:raise ValueError('not a workbook')


async def recognize(image):
    from winrt.windows.media.ocr import OcrEngine
    from winrt.windows.graphics.imaging import BitmapDecoder
    from winrt.windows.storage.streams import InMemoryRandomAccessStream,DataWriter
    langs=[x for x in OcrEngine.available_recognizer_languages if x.language_tag.startswith('zh')]
    if not langs:raise RuntimeError('Chinese OCR unavailable')
    engine=OcrEngine.try_create_from_language(langs[0])
    image.thumbnail((5000,8000))
    stream=InMemoryRandomAccessStream()
    writer=DataWriter(stream)
    buf=io.BytesIO()
    image.convert('RGB').save(buf,format='PNG')
    writer.write_bytes(buf.getvalue())
    await writer.store_async()
    writer.detach_stream()
    stream.seek(0)
    decoder=await BitmapDecoder.create_async(stream)
    bitmap=await decoder.get_software_bitmap_async()
    try:
        result=await engine.recognize_async(bitmap)
        lines=[]
        for line in result.lines:
            if not line.words:continue
            text=re.sub(r'(?<=[\u3400-\u9fff])\s+|\s+(?=[\u3400-\u9fff])','',line.text)
            text=re.sub(r'\s*([：:/.-])\s*',r'\1',text)
            r=line.words[0].bounding_rect
            lines.append((round(r.x),round(r.y),round(r.height),text))
        return lines
    finally:
        bitmap.close();stream.close()


def extract(request):
    import asyncio
    from PIL import Image,ImageOps
    blob=base64.b64decode(request['data'],validate=True)
    if len(blob)>8388608:raise ValueError('too large')
    ext=request['ext'].lower()
    if ext in ('png','jpg','jpeg','webp','bmp'):
        with Image.open(io.BytesIO(blob)) as image:
            if image.width*image.height>32000000:raise ValueError('image too large')
            lines=asyncio.run(recognize(ImageOps.exif_transpose(image)))
        body='\n'.join(line[3] for line in lines)
        return {'rows':[{'text':body}] if body else []}
    return {'rows':list(spreadsheet(blob,ext))}
