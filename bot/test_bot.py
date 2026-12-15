import unittest
from unittest.mock import patch
from bot.main import database,respond,deliver,SECTIONS


class Bot(unittest.TestCase):
    def setUp(self):
        self.db=database(":memory:")
        self.addCleanup(self.db.close)

    def reply(self,text,user=1):
        return respond(self.db,dict(chat=dict(id=user),text=text,message_id=8),1800000000)

    def test_calc(self):
        self.assertIn("222",self.reply("/calc 72 86 64")["text"])
        self.assertIn("до пяти",self.reply("/calc 101")["text"])

    def test_exam(self):
        for _ in range(2):
            self.reply("/exam 04.06.2030 Русский язык")
        listing=self.reply("/reminders")["text"]
        self.assertEqual(listing.count("Русский язык"),2)
        self.assertIn("28.05.2030",listing)
        self.assertIn("03.06.2030",listing)

    def test_sections(self):
        for section in SECTIONS:
            self.assertTrue(self.reply("/"+section)["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"].endswith("="+section))

    @patch("bot.main.api")
    def test_reminders(self,api):
        for _ in range(2):
            self.reply("/remind 01.01.2030 10:00 Мой экзамен")
        self.assertNotIn("Мой экзамен",self.reply("/reminders",2)["text"])
        self.reply("/cancel 1",2)
        self.assertIn("Мой экзамен",self.reply("/reminders")["text"])
        deliver(self.db,2000000000)
        deliver(self.db,2000000000)
        api.assert_called_once_with("sendMessage",chat_id=1,text="Напоминание · Мой экзамен")
