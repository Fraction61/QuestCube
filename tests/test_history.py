import sys
from datetime import date
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'bridge'))
from reader import walk_pages, digest, separator, messages

BOUNDS = date(2026, 12, 12), date(2026, 11, 12)


class WindowHistory(unittest.TestCase):
    def test_overlap_stop_and_restore(self):
        old=['明远证券 数据分析实习', '每周出勤三天，接受远程实习', '招聘详情详见原文']
        new=[old[-1], '海山基金 量化实习生', '上海，每天实习补贴300元']
        pages=[new,['昨天 12:30', *old]]
        position=[0]
        def read():
            return [(1,i*22,18,v) for i,v in enumerate(pages[position[0]])]
        def move(n):
            position[0]+=n
            return True
        r=walk_pages(read,move,[digest('\n'.join(old[:2]))],BOUNDS)
        self.assertEqual(r['mode'],'ocrAnchor')
        self.assertEqual(position[0],0)
        texts=''.join(m['text'] for m in r['messages'])
        self.assertIn('海山基金',texts)
        self.assertEqual(r['messages'][-1]['messageDate'], '2026-12-11')
        self.assertEqual(texts.count(old[-1]),1)

    def test_later_time_does_not_date_an_earlier_job(self):
        job = '测试证券 数据分析实习岗位'
        desc = '每周线下出勤三天'
        pages = [[job, desc, '今天 10:30'], ['昨天 12:30', job, desc]]
        position = [0]
        def read():
            return [(1,i*22,18,v) for i,v in enumerate(pages[position[0]])]
        def move(n):
            position[0] += n
            return True
        r=walk_pages(read,move,[digest(job+'\n'+desc)],BOUNDS,limit=2)
        self.assertEqual(position[0], 0)
        self.assertEqual(r['messages'][0]['messageDate'], '2026-12-11')

    def test_limit_stops_scroll_and_discards_old_groups(self):
        moves=[]
        lines=['2026年11月11日 20:00', '历史实习', '11月12日 08:30', '边界实习', '今天 10:30', '新实习']
        r=walk_pages(lambda: [(0,i*20,15,t) for i,t in enumerate(lines)], moves.append, [], BOUNDS)
        self.assertEqual(moves, [])
        self.assertEqual(r['mode'], 'cutoff')
        self.assertEqual(r['messages'], [
            {'text': '边界实习', 'messageDate': '2026-11-12'},
            {'text': '新实习', 'messageDate': '2026-12-12'},
        ])

    def test_weixin_separators(self):
        today = BOUNDS[0]
        self.assertEqual(separator('12月31日 18:00',date(2027,1,1)), date(2026,12,31))
        self.assertEqual(separator('星期五 16:10',today), date(2026,12,11))
        self.assertEqual(separator('2026-11-12 9:00',today), date(2026,11,12))
        self.assertEqual(separator('昨天上午9：30',today), date(2026,12,11))
        self.assertEqual(separator('09:30',today), today)
        self.assertEqual(separator('1 9：0 2',today), today)
        self.assertEqual(separator('1 1月1 2日1 8：3 0',today), date(2026,11,12))
        self.assertIsNone(separator('截止日期 2026年12月10日',today))
        self.assertEqual(messages(['实习招聘 1月1日到岗'], BOUNDS)[0]['messageDate'], '')

    def test_failed_page_is_not_complete(self):
        self.assertIsNone(walk_pages(lambda:[],lambda n:False,[],BOUNDS))
        self.assertEqual(walk_pages(lambda:[(1,1,15,'群聊普通消息')],lambda n:False,[],BOUNDS)['messages'],[])


if __name__ == '__main__':unittest.main()
