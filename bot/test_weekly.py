"""Study Edition. No connection to Telegram or production data."""
import json
import unittest
from datetime import datetime
from unittest.mock import patch
from urllib.error import HTTPError

from bot import main


class Weekly(unittest.TestCase):
    def setUp(self):
        self.db=main.database(':memory:')
        self.addCleanup(self.db.close)
        self.now=int(datetime(2026,12,27,20,tzinfo=main.MSK).timestamp())
        day=(self.now+10800)//86400
        lesson=dict(day=day,minutes=45,s="inf",rows=[[19,5,4],[20,4,2],[21,1,1]],note='private')
        state=dict(lessons=dict(a=lesson,b={**lesson,'day':day-6,'rows':[[7,6,3]]},
                                c={**lesson,'day':day-7},d={**lesson,'day':day+1},
                                e={'deleted':True},f={**lesson,'rows':[[1,0,3]]},g=None),
                   preparation={'inf.14':dict(level=3,updated=self.now*1000),
                                'math.2':dict(level=3,updated=(self.now-604800)*1000),
                                'inf.5':dict(level=1,updated=self.now*1000)},
                   taskNotes={'inf.14':{'code':'private'}})
        with self.db:
            self.db.execute("INSERT INTO profiles VALUES (1,'v',?,NULL)",(json.dumps(state),))
            self.db.execute("INSERT INTO profiles VALUES (2,'v','{}',NULL)")

    def reply(self,cmd,uid=1,kind='private'):
        with self.db:
            return main.respond(self.db,{'chat':dict(id=uid,type=kind),'text':'/'+cmd},self.now)['text']

    def test_summary(self):
        text=self.reply('weekly')
        self.assertIn("21.12 – 27.12",text)
        for item in ("10 из 16 · 63%","1 ч 30 мин","Дней с занятиями · 2","Освоено» за неделю · 1"):
            self.assertIn(item,text)
        self.assertNotIn('private',text)
        self.assertNotIn('из 16',self.reply('weekly',2))
        self.assertNotIn('из 16',self.reply('weekly',kind='group'))
        self.assertIn('подключи',self.reply('weekly_on',3))
        self.assertIn('выключена',self.reply('weekly_off',3))
        self.assertIn("0 из 0",main.week_summary('{"lessons":[null],"preparation":{"x":4}}',self.now))

    @patch('bot.main.api')
    def test_opt_in(self,api):
        self.reply('weekly')
        self.reply('weekly_on',kind='group')
        main.deliver_weekly(self.db,self.now)
        api.assert_not_called()
        for _ in range(2):
            self.reply('weekly_on')
        for t in (self.now-86400,self.now-1,self.now+14400):
            main.deliver_weekly(self.db,t)
        api.assert_not_called()
        main.deliver_weekly(self.db,self.now)
        self.reply('weekly_off')
        self.reply('weekly_on')
        main.deliver_weekly(self.db,self.now+40)
        self.assertEqual(api.call_count,1)
        self.assertEqual(api.call_args.kwargs['chat_id'],1)
        self.assertEqual(api.call_args.kwargs['text'],self.reply('weekly'))
        main.deliver_weekly(self.db,self.now+604800)
        self.assertEqual(api.call_count,2)
        self.reply('weekly_off')
        main.deliver_weekly(self.db,self.now+2*604800)
        self.assertEqual(api.call_count,2)

    @patch('bot.main.api')
    def test_failure_isolation(self,api):
        self.reply('weekly_on')
        self.reply('weekly_on',2)
        api.side_effect=[HTTPError('',403,'',{},None),OSError(),True,True]
        main.deliver_weekly(self.db,self.now)
        main.deliver_weekly(self.db,self.now+20)
        self.assertEqual(api.call_count,2)
        main.deliver_weekly(self.db,self.now+120)
        main.deliver_weekly(self.db,self.now+604800)
        self.assertEqual([x.kwargs['chat_id'] for x in api.call_args_list],[1,2,2,2])
