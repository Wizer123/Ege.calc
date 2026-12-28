import unittest
from unittest.mock import patch
from bot.main import database,respond,deliver,SECTIONS


class Bot(unittest.TestCase):
    def setUp(self):
        self.db=database(":memory:")
        self.addCleanup(self.db.close)

    def reply(self,text,user=1):
        return respond(self.db,dict(chat=dict(id=user),text=text,message_id=8),1800000000)

    def test_python(self):
        def link(cmd):
            return self.reply(cmd)["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"]
        self.assertIn("/python",self.reply("/help")["text"])
        self.assertIn("56", self.reply("/python")["text"])
        for n in range(1,28):
            url=link("/python@EgeCalcBot № "+str(n))
            if n in (10,12,18,26):
                self.assertTrue(url.endswith("?section=python"))
            else:
                self.assertTrue(url.endswith("?section=python&task="+str(n)))
        self.assertIn("19–21",self.reply("/python 20")["text"])
        self.assertEqual(link("/python 14&task=2"),link("/python"))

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

    def test_exam_limit_and_invalid_date(self):
        self.reply("/exam 04.06.2030 Русский язык")
        self.reply("/cancel 1")
        for i in range(13):
            respond(self.db,dict(chat=dict(id=1),text=f"/remind 01.01.2030 10:00 Тест {i}",message_id=100+i),1800000000)
        msg=dict(chat=dict(id=1),text="/exam 04.06.2030 Русский язык",message_id=50)
        self.assertIn("Напомню",respond(self.db,msg,1800000000)["text"])
        self.assertIn("Напомню",respond(self.db,msg,1800000000)["text"])
        self.assertEqual(self.reply("/reminders")["text"].count("Русский язык"),2)
        self.assertIn("Для экзамена",self.reply("/exam 01.01.0001 Тест")["text"])
        sim=self.reply("/simulator")
        self.assertIn("Рядом",sim["text"])
        self.assertTrue(sim["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"].endswith("?section=simulator"))
        self.assertIn("3.4.1",self.reply("/help")["text"])
        self.assertIn("Список поступления",self.reply("/favorites")["text"])

    def test_home_settings(self):
        message=self.reply("/settings")
        self.assertIn("«Главный экран» → «Подготовка»",message["text"])
        self.assertIn("/reminders",message["text"])
        self.assertTrue(message["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"].endswith("?section=settings"))

    def test_smart_compare(self):
        menu=self.reply('/start')['reply_markup']['inline_keyboard']
        links=[b['web_app']['url'].split('section=')[-1] for row in menu for b in row]
        for cmd in ('myunis','compare'):
            self.assertIn(cmd,links)
            self.assertIn('/'+cmd,self.reply('/help')['text'])
        self.assertIn('до пяти',self.reply('/compare')['text'])
        self.assertIn('статус',self.reply('/myunis')['text'])
        self.assertIn('приоритет',self.reply('/myunis')['text'])
        self.assertIn('пробника',self.reply('/compare')['text'])

    def test_mistakes(self):
        self.assertIn('/mistakes',self.reply('/help')['text'])
        button=self.reply('/mistakes')['reply_markup']['inline_keyboard'][0][0]
        self.assertTrue(button['web_app']['url'].endswith('?section=mistakes'))
        self.assertIn('Решил заново',self.reply('/mistakes')['text'])
        menu=self.reply('/start')['reply_markup']['inline_keyboard']
        self.assertTrue(any(button in row for row in menu))
        self.assertEqual(self.reply('/mistakes@EgeCalcBot'), self.reply('/mistakes'))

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

    @patch("bot.main.api")
    def test_commands(self,api):
        from bot.main import register_commands,COMMANDS
        items=[dict(command=k,description=v) for k,v in COMMANDS.items()]
        api.side_effect=[True,items]*3
        register_commands()
        self.assertEqual(api.call_args_list[4].kwargs,dict(commands=items,scope={"type":"all_private_chats"},language_code="ru"))
        self.assertEqual(self.reply("/"),self.reply("/help"))
        for key in COMMANDS:
            self.assertIn("/"+key+" —",self.reply("/help")["text"])

    @patch("bot.main.configure_profile")
    @patch("bot.main.register_commands")
    @patch("bot.main.database")
    @patch("bot.main.api")
    def test_menu_error_does_not_block_start(self,api,db,register,profile):
        from bot.main import run
        from urllib.error import HTTPError
        from contextlib import redirect_stdout
        from io import StringIO
        db.return_value=self.db
        update={"update_id":123,"message":{"chat":{"id":42,"type":"private"},"text":"/start"}}
        api.side_effect=[{"username":"EgeCalcBot"},
                         HTTPError("private-url",400,"private-message",{},None),
                         {"url":""},[update],True,KeyboardInterrupt()]
        log=StringIO()
        with redirect_stdout(log),self.assertRaises(KeyboardInterrupt):
            run()
        self.assertIn("setChatMenuButton: HTTP 400",log.getvalue())
        self.assertNotIn("private",log.getvalue())
        self.assertIn("Reply sent",log.getvalue())
        self.assertEqual(api.call_args_list[4].args,("sendPhoto",))
        self.assertEqual(api.call_args_list[5].kwargs["offset"],124)

    @patch("bot.main.api")
    def test_banner_fallback(self,api):
        from urllib.error import HTTPError
        from bot.main import send_reply
        msg={"chat":{"id":1},"from":{"first_name":"<Саша>"},"text":"/start"}
        data=respond(self.db,msg,0)
        self.assertIn("&lt;Саша&gt;",data["text"])
        api.side_effect=[HTTPError("",400,"",{},None),True]
        send_reply(1,data)
        self.assertEqual(api.call_args_list[-1].args,("sendMessage",))
        self.assertEqual(api.call_args_list[0].kwargs["reply_markup"],api.call_args_list[1].kwargs["reply_markup"])

    @patch("bot.main.api")
    def test_profile(self,api):
        from bot.main import configure_profile
        configure_profile()
        self.assertLessEqual(len(api.call_args_list[0].kwargs["short_description"]),120)
        self.assertLessEqual(len(api.call_args_list[1].kwargs["description"]),512)
