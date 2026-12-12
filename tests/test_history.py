import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'bridge'))
from reader import walk_pages, digest


class WindowHistory(unittest.TestCase):
    def test_overlap_stop_and_restore(self):
        old=['明远证券 数据分析实习', '每周出勤三天，接受远程实习', '招聘详情详见原文']
        new=[old[-1], '海山基金 量化实习生', '上海，每天实习补贴300元']
        pages=[new,old]
        position=[0]
        def read():
            return [(1,i*22,18,v) for i,v in enumerate(pages[position[0]])]
        def move(n):
            position[0]+=n
            return True
        r=walk_pages(read,move,[digest('\n'.join(old[:2]))])
        self.assertEqual(r['mode'],'ocrAnchor')
        self.assertEqual(position[0],0)
        self.assertIn('海山基金',''.join(r['texts']))
        self.assertEqual(''.join(r['texts']).count(old[-1]),1)

    def test_failed_page_is_not_complete(self):
        self.assertIsNone(walk_pages(lambda:[],lambda n:False,[]))
        self.assertEqual(walk_pages(lambda:[(1,1,15,'群聊普通消息')],lambda n:False,[])['texts'],[])


if __name__ == '__main__':unittest.main()
