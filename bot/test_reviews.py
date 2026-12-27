"""Local queue, no real Telegram calls or user data."""
import unittest
from unittest.mock import patch
from bot import main, cloud_api


class Reviews(unittest.TestCase):
    def setUp(self):
        self.db=main.database(':memory:')
        self.addCleanup(self.db.close)
        self.day=20814
        self.time=self.day*86400+7*3600
        self.row=dict(day=self.day,done=False,alert=True,updated=123)
        call=patch.object(main,'api')
        self.api=call.start()
        self.addCleanup(call.stop)

    def write(self,reviews,user=12):
        with self.db:
            cloud_api.update_reviews(self.db,user,{'reviews':reviews},self.time-1)

    def test_once_per_day(self):
        items={'inf.21':self.row,'inf.19':self.row,'inf.20':self.row,'rus.1':self.row}
        self.write(items)
        self.write({'math.2':self.row},user=14)
        main.deliver_reviews(self.db,self.time-1)
        self.api.assert_not_called()
        main.deliver_reviews(self.db,self.time)
        self.write(items)
        main.deliver_reviews(self.db,self.time+1)
        self.assertEqual(self.api.call_count,2)
        sent={c.kwargs['chat_id']:c.kwargs for c in self.api.call_args_list}
        self.assertIn("№ 19, 20, 21",sent[12]['text'])
        self.assertNotIn('Информатика',sent[14]['text'])
        self.assertTrue(sent[12]['reply_markup']['inline_keyboard'][0][0]['web_app']['url'].endswith('?section=reviews'))

    def test_invalid_and_cancelled(self):
        self.write({'inf.1':self.row})
        self.write({'inf.1':dict(self.row,done=True),'math.20':self.row,'rus.4':dict(self.row,alert=1),
                    'inf.-1':self.row,'inf.5':dict(self.row,deleted=True),'inf.6':None,'test.7':self.row})
        main.deliver_reviews(self.db,self.time)
        self.api.assert_not_called()

    def test_postpone_and_retry(self):
        self.write({'inf.14':self.row})
        self.write({'inf.14':dict(self.row,day=self.day+1)})
        main.deliver_reviews(self.db,self.time)
        self.api.assert_not_called()
        self.api.side_effect=[OSError(),True]
        for seconds in (0,10,120,150):
            main.deliver_reviews(self.db,self.time+86400+seconds)
        self.assertEqual(self.api.call_count,2)

    def test_commands(self):
        for cmd in ('library','reviews'):
            result=main.respond(self.db,{'chat':{'id':12,'type':'private'},'text':'/'+cmd},self.time)
            self.assertTrue(result['reply_markup']['inline_keyboard'][0][0]['web_app']['url'].endswith('?section='+cmd))
