import io
import sys
import unittest
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'bridge'))
from attachments import spreadsheet


class ExcelImport(unittest.TestCase):
    def test_application_email_and_link(self):
        from attachments import records
        from datetime import date
        rows = [['公司', '岗位', '投递链接', '投递邮箱'], ['示例证券', '研究实习', '网申', '发简历']]
        links = {2: {2: 'https://example.org/jobs', 3: 'mailto:hr@example.org?subject=CV'}}
        row, = records(rows, '实习', date(1899, 12, 30), links)['rows']
        self.assertEqual(row['url'], 'https://example.org/jobs')
        self.assertIn('hr@example.org', row['email'])
        self.assertNotIn('subject', row['email'])

    def test_embedded_links(self):
        template = (ROOT / 'tests/empty.xlsx').read_bytes()
        sheet, = spreadsheet(template, 'xlsx')
        self.assertEqual(len(sheet['columns']), 13)
        self.assertFalse(sheet['rows'])
        # Simulate a published workbook with links on both the company and the application button.
        data = io.BytesIO()
        path = 'xl/worksheets/sheet1.xml'
        rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
        with ZipFile(io.BytesIO(template)) as source, ZipFile(data, 'w') as dest:
            for entry in source.namelist():
                if entry != path:
                    dest.writestr(entry, source.read(entry))
            xml = source.read(path).decode('utf-8')
            first = xml.index('<x:row r="5"')
            xml = xml[:first] + '''<x:row r="5"><x:c r="B5"><x:v>46023</x:v></x:c>
              <x:c r="C5" t="str"><x:v>测试公司</x:v></x:c><x:c r="D5" t="str"><x:v>量化实习</x:v></x:c>
              <x:c r="N5" t="str"><x:v>点击投递</x:v></x:c></x:row>''' + xml[xml.index('</x:sheetData>'):]
            dest.writestr(path, xml.replace('</x:worksheet>', f'''<x:hyperlinks xmlns:r="{rel}">
              <x:hyperlink ref="C5" r:id="home"/><x:hyperlink ref="N5" r:id="job"/>
              </x:hyperlinks></x:worksheet>'''))
            dest.writestr('xl/worksheets/_rels/sheet1.xml.rels', f'''<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
              <Relationship Id="home" Type="{rel}/hyperlink" Target="https://example.org/" TargetMode="External"/>
              <Relationship Id="job" Type="{rel}/hyperlink" Target="https://example.org/apply" TargetMode="External"/>
              </Relationships>''')
        result, = spreadsheet(data.getvalue(), 'xlsx')
        row, = result['rows']
        self.assertEqual(row['date'], '2026-01-01')
        self.assertEqual(row['url'], 'https://example.org/apply')
        self.assertEqual(row['line'], 5)

    def test_digest(self):
        from attachments import records
        from datetime import date
        rows = [['2026.12.10 实习汇总表'], [], ['公司及岗位名称', None, '实习地点', None, '招聘详情', None, '投递链接'], [],
                ['示例资本\n两个方向', None, '北京/上海', None, '本科以上', None,
                 '简历发送至 hr@example.org，网申 https://example.org/jobs，截止日另计', None,
                 '示例资本-消费实习生\n岗位职责\n开展行业研究\n任职要求\n每周4天，实习6个月\n'
                 '示例资本-AI实习生\n岗位职责\n训练模型\n任职要求\n每周3天，需Python，日薪200元/天'], [], []]
        sheet = records(rows, 'Sheet1', date(1899, 12, 30))
        self.assertEqual(sheet['blocks'], 1)
        a, b = sheet['rows']
        self.assertEqual((a['line'], a['company'], a['digestDate']), (5, '示例资本', '2026-12-10'))
        self.assertEqual(a['email'], 'hr@example.org')
        self.assertEqual(b['url'], 'https://example.org/jobs')
        self.assertEqual(a['duties'], '开展行业研究')
        self.assertNotIn('Python', a['skills'])
        self.assertNotIn('每周4天', b['attendance'])
        self.assertEqual(b['pay'], '200/天')

    def test_csv(self):
        text = '汇总表\n公司名,岗位,城市,发布时间,岗位类型\n测试公司,分析实习,上海,2026-01-01,行研、策略'
        for codec in ['utf-8-sig', 'gb18030']:
            sheet, = spreadsheet(text.encode(codec), 'csv')
            row, = sheet['rows']
            self.assertEqual(row['types'], ['行研', '策略'])
            self.assertEqual(row['company'], '测试公司')
            self.assertEqual(row['line'], 3)


if __name__ == '__main__':
    unittest.main()
