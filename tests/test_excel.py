import io
import sys
import unittest
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'bridge'))
from attachments import spreadsheet


class ExcelImport(unittest.TestCase):
    def test_template_and_embedded_links(self):
        template = (ROOT / 'public/template.xlsx').read_bytes()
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
