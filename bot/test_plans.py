"""Scheduled mock exams. All Telegram calls are fakes, with a temporary local database."""
import unittest
from unittest.mock import patch
from uuid import uuid4

from bot import cloud_api, main


class Alerts(unittest.TestCase):
    def setUp(self):
        self.db = main.database(':memory:')
        self.addCleanup(self.db.close)
        self.now = 1800000000
        self.plan = dict(id=str(uuid4()), subject='inf', at=(self.now+7200)*1000, lead=60)
        mock = patch.object(main, 'api')
        self.api = mock.start()
        self.addCleanup(mock.stop)

    def sync(self, *plans, uid=81, delay=0):
        with self.db:
            cloud_api.update_alerts(self.db, uid, dict(plans=list(plans)), self.now+delay)

    def deliver(self, delta):
        main.deliver_plans(self.db, self.now+delta)

    def test_once_and_only_to_owner(self):
        self.sync(dict(self.plan, uid=82, chat=82))
        self.deliver(3599)
        self.api.assert_not_called()
        self.sync(self.plan, delay=3601)
        self.deliver(3602)
        self.api.assert_called_once_with("sendMessage", chat_id=81, text="Пробник · Информатика\nДо начала 60 мин.")
        self.sync(self.plan, delay=3610)
        self.deliver(3620)
        self.api.assert_called_once()

    def test_edit_and_cancel(self):
        self.sync(self.plan)
        self.sync(dict(self.plan, lead=15))
        self.deliver(3600)
        self.sync(dict(self.plan, deleted=True))
        self.deliver(6400)
        self.api.assert_not_called()

    def test_skip_invalid_and_expired(self):
        self.sync(None,{},dict(self.plan,subject='x'),dict(self.plan,lead=-1),dict(self.plan,lead=True))
        self.deliver(3620)
        self.sync(self.plan)
        self.deliver(7300)
        self.api.assert_not_called()

    def test_accounts_and_limit(self):
        self.sync(self.plan, uid=90)
        self.sync(*(dict(self.plan,id=str(uuid4())) for n in range(20)))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM mock_alerts").fetchone()[0],16)
        self.sync()
        self.deliver(3700)
        self.api.assert_called_once()
        self.assertEqual(self.api.call_args.kwargs['chat_id'],90)

    def test_retry(self):
        self.sync(self.plan)
        self.api.side_effect=[OSError(),True]
        with self.assertRaises(OSError):
            self.deliver(3600)
        self.deliver(3620)
        self.deliver(3630)
        self.assertEqual(self.api.call_count,2)

