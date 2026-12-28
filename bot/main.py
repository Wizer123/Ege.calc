"""Private-chat Telegram launcher. Single polling process, Python 3.11+."""
import json
from html import escape
from pathlib import Path
import secrets
import os
import sqlite3
if __package__:
    from . import cloud_api
else:
    import cloud_api
import time
import urllib.request
from datetime import datetime, timezone, timedelta
from urllib.error import HTTPError

URL = "https://wizer123.github.io/Ege.calc/"
MSK = timezone(timedelta(hours=3))
PYTHON_TASKS = frozenset(str(i) for i in range(1,28) if i not in (10,12,18,26))
SECTIONS = dict(python="Шаблоны Python",reviews="Повторения", library="Библиотека", diary="Дневник занятий", week="План недели", calc="Баллы", universities="Вузы", profile="Мой прогресс",
                compare="Сравнить", myunis="Мои вузы", mistakes="Журнал ошибок",
                simulator="Симулятор поступления", progress="Пробники", favorites="Избранное", settings="Настройки")
COMMANDS = {
    "start": "Открыть главное меню",
    "calc": "Сложить баллы ЕГЭ · /calc 67 67 69",
    "universities": "Подобрать вуз на бюджет или платное",
    "simulator": "Проверить поступление по баллам или пробнику",
    "compare": "Сравнить до пяти программ и проходные баллы",
    "myunis": "Мои вузы, приоритеты и статусы",
    "favorites": "Список поступления и статусы заявлений",
    "progress": "Сравнить пробники и подбор вузов",
    "mistakes": "Разобрать ошибки в пробниках и отметить повторение",
    "python": "Шаблоны по информатике · /python 14",
    "reviews": "Повторить задания или перенести дату",
    "library": "Условия, решения и шаблоны кода",
    "diary": "Занятия и карта активности",
    "week": "Открыть план на неделю",
    "weekly": "Показать сводку за эту неделю",
    "weekly_on": "Получать сводку по воскресеньям в 20:00 МСК",
    "weekly_off": "Отключить воскресную сводку",
    "profile": "Посмотреть баллы и цель",
    "exam": "Напомнить об экзамене за неделю и за день",
    "remind": "Создать напоминание на дату и время",
    "reminders": "Показать мои напоминания",
    "cancel": "Удалить напоминание по номеру",
    "settings": "Настроить главный экран, оформление и уведомления",
    "sync": "Код входа на сайт",
    "help": "Показать команды и примеры",
}
HELP = ("Для экзамена укажи проверенную дату, например /exam 04.06.2027 Русский язык. Напомню за неделю и за день в 10:00 МСК.\n\nЗадай дату и время по Москве, затем название события. Например,\n"
        "/remind 15.05.2027 09:00 Пробник по математике\n"
        "/reminders — список\n/cancel 1 — удалить напоминание №1")


def api(method, **payload):
    if method=="sendPhoto":
        boundary=secrets.token_hex(16)
        fields=[]
        for key,value in payload.items():
            text=value if isinstance(value,str) else json.dumps(value,ensure_ascii=False)
            fields.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{text}\r\n'.encode())
        fields.append(f'--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="banner.png"\r\nContent-Type: image/png\r\n\r\n'.encode())
        body=b"".join(fields)+Path(__file__).with_name("banner.png").read_bytes()+f"\r\n--{boundary}--\r\n".encode()
        content_type="multipart/form-data; boundary="+boundary
    else:
        body=json.dumps(payload).encode()
        content_type="application/json"
    request = urllib.request.Request("https://api.telegram.org/bot"+os.environ["BOT_TOKEN"].strip()+"/"+method,
                                     body, {"Content-Type":content_type})
    with urllib.request.urlopen(request,timeout=45) as response:
        data = json.load(response)
        if not data.get("ok"):
            raise RuntimeError("Bot API error")
        return data["result"]


def button(section):
    icons=dict(python="🐍",reviews="🔁",library="📚",diary="📖",week="📅",mistakes="📝",compare="↔️",myunis="⭐",simulator="🎯",calc="🧮",universities="🏛",favorites="⭐",progress="📈",settings="⚙️",profile="🎯")
    return {"text":icons.get(section,"🚀")+" "+SECTIONS.get(section,"Открыть Ege.calc"),
            "web_app":{"url":URL+"?section="+section}}


def database(path):
    db=sqlite3.connect(path)
    db.execute("CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, chat INTEGER, due INTEGER, note TEXT, msg INTEGER, UNIQUE(chat,msg))")
    db.execute("CREATE TABLE IF NOT EXISTS cursor (id INTEGER PRIMARY KEY, value INTEGER)")
    cloud_api.setup(db)
    return db


def week_summary(body, now):
    """Only include aggregate counts. Cloud data may come from an older client."""
    state=json.loads(body)
    today=(now+10800)//86400
    start=today-(today+3)%7
    monday=datetime.fromtimestamp(start*86400,MSK)
    days=set()
    total=right=minutes=mastered=0

    def records(key):
        group=state.get(key) if isinstance(state,dict) else None
        if isinstance(group,dict):
            for k,r in group.items():
                if isinstance(r,dict) and not r.get('deleted'):
                    yield k,r

    for _,r in records('lessons'):
        d,m,rows,s=(r.get(k) for k in ('day','minutes','rows','s'))
        if not (type(d) is int and start<=d<=today and type(m) is int and 1<=m<=1440
                and isinstance(s,str) and s in cloud_api.SUBJECT_NAMES and isinstance(rows,list) and rows):
            continue
        seen=set()
        for row in rows:
            if not (isinstance(row,list) and len(row)==3 and all(type(a) is int for a in row)
                    and 1<=row[0]<=99 and row[0] not in seen and 0<=row[2]<=row[1]<=999 and row[1]):
                break
            seen.add(row[0])
        else:
            days.add(d)
            minutes+=m
            total+=sum(row[1] for row in rows)
            right+=sum(row[2] for row in rows)
    for key,r in records('preparation'):
        subject,_,num=key.partition('.')
        stamp=r.get('updated')
        if (subject in cloud_api.SUBJECT_NAMES and num.isdecimal() and 1<=len(num)<=2
                and r.get('level')==3 and type(stamp) is int and (start*86400-10800)*1000<=stamp<(now+1)*1000):
            mastered+=1
    percent=f" · {(200*right+total)//(2*total)}%" if total else ""
    return (f"Неделя подготовки · {monday:%d.%m} – {datetime.fromtimestamp(now,MSK):%d.%m}\n\n"
            f"Дней с занятиями · {len(days)}\nВремя · {minutes//60} ч {minutes%60} мин\n"
            f"Верно · {right} из {total}{percent}\nОтмечено «Освоено» за неделю · {mastered}\n\n"
            "По последней синхронизации. Отключить рассылку — /weekly_off.")


def weekly_command(db, uid, cmd, now):
    if cmd=="weekly_off":
        db.execute("UPDATE weekly_reports SET enabled=0 WHERE uid=?",(uid,))
        return {"text":"Воскресная рассылка выключена. Посмотреть сводку — /weekly."}
    row=db.execute("SELECT body FROM profiles WHERE uid=?",(uid,)).fetchone()
    if not row:
        return {"text":"Сначала подключи облако в настройках Ege.calc и дождись синхронизации.",
                "reply_markup":{"inline_keyboard":[[button("settings")]]}}
    if cmd=="weekly_on":
        db.execute("""INSERT INTO weekly_reports(uid,enabled) VALUES (?,1)
                      ON CONFLICT(uid) DO UPDATE SET enabled=1""",(uid,))
        return {"text":"Сводка по воскресеньям в 20:00 МСК включена. Отключить — /weekly_off."}
    return {"text":week_summary(row[0],now),"reply_markup":{"inline_keyboard":[[button("diary"),button("week")]]}}


def deliver_weekly(db, now):
    current=datetime.fromtimestamp(now,MSK)
    if current.weekday()!=6 or current.hour<20:
        return
    sunday=(now+10800)//86400
    users=db.execute("""SELECT uid FROM weekly_reports
                        WHERE enabled=1 AND sent_week<>? AND retry_after<=? LIMIT 20""",(sunday,now)).fetchall()
    for (uid,) in users:
        with db:
            claimed=db.execute("""UPDATE weekly_reports SET sent_week=?,retry_after=0
                 WHERE uid=? AND enabled=1 AND sent_week<>? AND retry_after<=?""",(sunday,uid,sunday,now))
            if not claimed.rowcount:
                continue
            row=db.execute("SELECT body FROM profiles WHERE uid=?",(uid,)).fetchone()
        if not row:
            continue
        try:
            api("sendMessage",chat_id=uid,text=week_summary(row[0],now),
                reply_markup={"inline_keyboard":[[button("diary"),button("week")]]})
        except (OSError,RuntimeError,ValueError) as exc:
            report("Weekly report",exc)
            with db:
                if isinstance(exc,HTTPError) and exc.code in (400,403):
                    db.execute("UPDATE weekly_reports SET enabled=0 WHERE uid=?",(uid,))
                else:
                    db.execute("UPDATE weekly_reports SET sent_week=-1,retry_after=? WHERE uid=? AND sent_week=?",
                               (now+120,uid,sunday))



def respond(db, msg, now):
    chat=msg["chat"]["id"]
    parts=msg.get("text","").strip().split(maxsplit=1)
    cmd=parts[0].split("@")[0].removeprefix("/") if parts else ""
    arg=parts[1] if len(parts)>1 else ""
    if cmd in ("weekly","weekly_on","weekly_off") and msg["chat"].get("type")=="private":
        return weekly_command(db,chat,cmd,now)
    if cmd=="sync" and msg["chat"].get("type")=="private":
        code=cloud_api.issue(db,chat,now)
        return {"text":f"Код входа в Ege.calc на 5 минут\n<code>{code}</code>\nВведи его только на https://wizer123.github.io/Ege.calc/ в настройках. Никому не передавай код.",
                "parse_mode":"HTML","protect_content":True}
    if cmd=="help" or parts==["/"]:
        commands="\n".join(f"/{name} — {label}" for name,label in COMMANDS.items())
        return {"text":f"Команды Ege.calc {cloud_api.VERSION}\n\n"+commands+"\n\n"+HELP,
                "reply_markup":{"inline_keyboard":[[button("home")]]}}
    if cmd=="calc" and arg:
        scores=arg.split()
        if 1<=len(scores)<=5 and all(s.isdecimal() and len(s)<=3 and int(s)<=100 for s in scores):
            numbers=list(map(int,scores))
            total=sum(numbers)
            avg=total/len(numbers)
            bars=round(avg/10)
            scale="▰"*bars+"▱"*(10-bars)
            text=(f"🧮 <b>Баллы ЕГЭ</b>\n\n{' + '.join(map(str,numbers))}\n"
                  f"<b>{total} из {100*len(numbers)}</b>\n"
                  f"<code>{scale}</code>  {avg:.1f}%\n\nСредний балл · {avg:.1f}").replace(".",",")
            return {"text":text,"parse_mode":"HTML","reply_markup":{"inline_keyboard":[[button("calc"),button("universities")]]}}
        return {"text":"Введи до пяти тестовых баллов от 0 до 100. Например, /calc 72 86 64"}
    if cmd=="exam":
        try:
            day,subject=arg.split(maxsplit=1)
            exam=datetime.strptime(day,"%d.%m.%Y").replace(hour=10,tzinfo=MSK)
            if exam.year<1971 or len(subject)>120:
                raise ValueError()
        except ValueError:
            return {"text":HELP}
        times=[int((exam-timedelta(days=d)).timestamp()) for d in (7,1)]
        times=[t for t in times if t>now]
        if not times:
            return {"text":"Срок напоминаний уже прошёл. Выбери время через /remind."}
        note=f"ЕГЭ · {subject} · {day}"
        existing={row[0] for row in db.execute("SELECT due FROM reminders WHERE chat=? AND note=?",(chat,note))}
        if db.execute("SELECT count(*) FROM reminders WHERE chat=?",(chat,)).fetchone()[0]+len(set(times)-existing)>15:
            return {"text":"Лимит — 15 напоминаний. Проверь /reminders."}
        for due in times:
            db.execute("INSERT OR IGNORE INTO reminders(chat,due,note,msg) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM reminders WHERE chat=? AND due=? AND note=?)",
                       (chat,due,note,-(msg['message_id']*2+times.index(due)),chat,due,note))
        dates=', '.join(datetime.fromtimestamp(t,MSK).strftime('%d.%m.%Y') for t in times)
        return {"text":f"{note}\nНапомню {dates} в 10:00 МСК. Управление — /reminders."}
    if cmd=="remind":
        try:
            date,hour,note=arg.split(maxsplit=2)
            due=int(datetime.strptime(date+" "+hour,"%d.%m.%Y %H:%M").replace(tzinfo=MSK).timestamp())
            if due<=now or len(note)>200:
                raise ValueError()
        except ValueError:
            return {"text":"Нужны будущая дата и текст до 200 знаков. "+HELP}
        if db.execute("SELECT count(*) FROM reminders WHERE chat=?",(chat,)).fetchone()[0]>=15:
            return {"text":"Уже есть 15 напоминаний. Удали лишнее через /cancel."}
        db.execute("INSERT OR IGNORE INTO reminders(chat,due,note,msg) VALUES (?,?,?,?)",(chat,due,note,msg["message_id"]))
        return {"text":f"Напомню {date} в {hour} по Москве. {note}"}
    if cmd=="reminders":
        rows=db.execute("SELECT id,due,note FROM reminders WHERE chat=? ORDER BY due",(chat,))
        return {"text":"\n".join(f"№{i} · {datetime.fromtimestamp(d,MSK):%d.%m.%Y %H:%M} МСК · {t}" for i,d,t in rows) or "Напоминаний нет. Создать — /remind или /exam."}
    if cmd=="cancel":
        if not arg.isdecimal() or len(arg)>18:
            return {"text":HELP}
        deleted=db.execute("DELETE FROM reminders WHERE chat=? AND id=?",(chat,int(arg))).rowcount
        return {"text":"Напоминание удалено." if deleted else "Такого напоминания нет."}
    if cmd=="python":
        link=button("python")
        task=arg.removeprefix("№").strip()
        if not arg:
            text="56 шаблонов по информатике. Для перехода к номеру отправь /python 14. Задания 19–21 собраны вместе."
        elif task in PYTHON_TASKS:
            label="19–21" if task in ("19","20","21") else task
            link["web_app"]["url"]+="&task="+task
            link["text"]="🐍 Открыть № "+label
            text="Информатика · № "+label+". Выбери пример, чтобы посмотреть код, пояснение и результат."
        else:
            text="Доступны номера 1–9, 11, 13–17, 19–25 и 27. Например, /python 14."
        return {"text":text,"reply_markup":{"inline_keyboard":[[link]]}}
    if cmd in SECTIONS:
        note={"reviews":"Назначь повторение через 1, 3, 7 или 14 дней. С подключённым облаком можно включить напоминание на 10:00 МСК. Измени дату в разделе «Повторения», чтобы перенести его.",
              "library":"Сохраняй условия, ссылки, решения и шаблоны кода по номерам. Поиск работает по тексту записей.",
              "diary":"Запиши время и результаты по номерам. Отчёт за неделю — /weekly, подписка — /weekly_on, отключение — /weekly_off.",
              "week":"Нажми «+» у нужной даты, чтобы добавить задание. Чтобы перенести его, открой запись и измени дату.",
              "mistakes":"Выбери пробник и номера заданий. Запиши причину ошибки. После повторного решения нажми «Решил заново». Исходный балл сохранится.",
              "compare":"Сравни до пяти программ по баллам калькулятора, пробника или симулятора. Листай таблицу вбок. Нажми на название для подробностей. Прошлые баллы не гарантируют поступление.",
              "myunis":"Ищи сохранённые программы по вузу, городу или коду. Фильтруй по статусу. Нажми на № рядом с программой, чтобы изменить приоритет.",
              "simulator":"Выбери баллы из калькулятора или пробника. В разделе «Рядом» — программы, до которых не хватает от 1 до 10 баллов. Проходные 2026 года не гарантируют зачисление.",
              "progress":"Открой «Сумма» → «Сравнить пробники». Для работ с одинаковыми предметами доступно сравнение вузов.",
              "favorites":"Список поступления · выбери статус в избранном. Отметка «Подал документы» сохраняется для тебя и не отправляет заявление в вуз.",
              "settings":("Открой «Главный экран» → «Подготовка». Там можно скрыть дневник или план недели и включить «Активность» для быстрого перехода к календарю. "
                          "Настройки главной сохраняются на этом устройстве. Если скрыть дневник, все записи сохранятся.\n\n"+HELP),
              "calc":"Быстрая сумма в чате — /calc 72 86 64"}.get(cmd,"Открой нужный раздел в Ege.calc.")
        return {"text":note,"reply_markup":{"inline_keyboard":[[button(cmd)]]}}
    name=" ".join(msg.get("from",{}).get("first_name","").split())[:48]
    greeting="Привет"+(", "+escape(name) if name else "")+"! 👋"
    return {"text":f"<b>{greeting}</b>\n\nЗдесь можно посчитать баллы ЕГЭ, подобрать вузы и следить за результатами пробников.\n\nМои вузы — /myunis · Сравнить — /compare\nСимулятор поступления — /simulator\nЖурнал ошибок — /mistakes\nШаблоны Python — /python\nБыстрый расчёт в чате — <code>/calc 67 67 69</code>\nВсе команды — /help",
            "parse_mode":"HTML","banner":cmd=="start",
            "reply_markup":{"inline_keyboard":[[button("home")],[button("calc"),button("universities")],
            [button("simulator")],[button("compare"),button("myunis")],[button("progress"),button("mistakes")],[button("diary"),button("week")],[button("reviews"),button("library")],[button("favorites")],[button("profile"),button("settings")]]}}


def send_reply(chat,reply):
    if reply.pop("banner",False):
        try:
            return api("sendPhoto",chat_id=chat,caption=reply["text"],parse_mode="HTML",reply_markup=reply["reply_markup"])
        except HTTPError as exc:
            if exc.code!=400:
                raise
            report("Banner",exc)
        except (FileNotFoundError,RuntimeError) as exc:
            report("Banner",exc)
    return api("sendMessage",chat_id=chat,**reply)


def configure_profile():
    fields=[
        ("setMyShortDescription","short_description","🎓 Калькулятор ЕГЭ, подбор вузов и трекер пробников. Бюджет и платное обучение в одном приложении."),
        ("setMyDescription","description","🎓 Ege.calc помогает подготовиться к ЕГЭ и выбрать вуз.\n\n🧮 Переводи первичные баллы в тестовые.\n🏛 Сравнивай направления, проходные баллы и стоимость обучения.\n📈 Отслеживай прогресс по пробникам.\n🔔 Создавай напоминания об экзаменах.\n\nНажми «Старт», чтобы открыть меню.")
    ]
    for method,key,value in fields:
        try:
            api(method,**{key:value})
        except (OSError,RuntimeError,ValueError) as exc:
            report(method,exc)


def deliver(db, now):
    for i,chat,note in db.execute("SELECT id,chat,note FROM reminders WHERE due<=? ORDER BY due LIMIT 20",(now,)).fetchall():
        try:
            api("sendMessage",chat_id=chat,text="Напоминание · "+note)
        except HTTPError as err:
            if err.code not in (400,403):
                raise
        with db:
            db.execute("DELETE FROM reminders WHERE id=?",(i,))


def deliver_reviews(db, now):
    today,seconds=divmod(now+10800,86400)
    if seconds<10*3600:
        return
    rows=db.execute("""SELECT uid,tasks FROM review_alerts
                       WHERE day=? AND sent=0 AND retry_after<=? ORDER BY retry_after LIMIT 20""",
                    (today,now)).fetchall()
    for uid,raw in rows:
        with db:
            claimed=db.execute("""UPDATE review_alerts SET sent=1
                WHERE day=? AND uid=? AND tasks=? AND sent=0 AND retry_after<=?""",(today,uid,raw,now))
            if not claimed.rowcount:
                continue
        lines=["Повторения на сегодня"]
        for subject,numbers in json.loads(raw).items():
            lines.append(cloud_api.SUBJECT_NAMES[subject]+" · № "+", ".join(map(str,sorted(numbers))))
        action=button("reviews")
        action["text"]="Отметить или перенести"
        try:
            api("sendMessage",chat_id=uid,text="\n".join(lines),reply_markup={"inline_keyboard":[[action]]})
        except (OSError,RuntimeError,ValueError) as exc:
            report("Review alert",exc)
            if isinstance(exc,HTTPError) and exc.code in (400,403):
                continue
            with db:
                db.execute("UPDATE review_alerts SET sent=0,retry_after=? WHERE uid=? AND day=?",
                           (now+120,uid,today))
                latest=db.execute("SELECT body FROM profiles WHERE uid=?",(uid,)).fetchone()
                if latest:
                    cloud_api.update_reviews(db,uid,json.loads(latest[0]),now)


def deliver_plans(db, now):
    alerts = db.execute("SELECT uid,event,due,subject,lead FROM mock_alerts WHERE sent=0 AND due<=? ORDER BY due LIMIT 20",
                        (now,)).fetchall()
    for uid,event,due,subject,lead in alerts:
        key = (uid,event,due)
        with db:
            if not db.execute("UPDATE mock_alerts SET sent=1 WHERE uid=? AND event=? AND due=? AND sent=0 AND subject=? AND lead=?",(*key,subject,lead)).rowcount:
                continue
        start = due + lead*60
        if start <= now:
            continue
        minutes = (start-now+59)//60
        text = f"Пробник · {cloud_api.SUBJECT_NAMES[subject]}\nДо начала " + ("24 часа" if minutes==1440 else f"{minutes} мин.")
        try:
            api("sendMessage",chat_id=uid,text=text)
        except HTTPError as exc:
            if exc.code in (400,403):
                continue
            with db:
                db.execute("UPDATE mock_alerts SET sent=0 WHERE uid=? AND event=? AND due=?",key)
            raise
        except (OSError,RuntimeError,ValueError):
            with db:
                db.execute("UPDATE mock_alerts SET sent=0 WHERE uid=? AND event=? AND due=?",key)
            raise


def report(stage, exc):
    # Never log exception messages, request URLs or update payloads.
    reason = type(exc).__name__
    if isinstance(exc, HTTPError):
        hint = {401:"check BOT_TOKEN", 404:"check BOT_TOKEN format",
                409:"check webhook or duplicate polling instances",
                429:"rate limited", 403:"access forbidden"}.get(exc.code, "request rejected")
        reason = f"HTTP {exc.code} ({hint})"
    elif isinstance(exc, sqlite3.Error):
        reason = getattr(exc, "sqlite_errorname", "SQLite error") + " (check /data write permissions)"
    print(f"{stage}: {reason}", flush=True)


def register_commands():
    commands=[{"command":k,"description":v} for k,v in COMMANDS.items()]
    for scope,lang in [("default",""),("all_private_chats",""),("all_private_chats","ru")]:
        params={"scope":{"type":scope},"language_code":lang}
        label=f"Commands {scope}/{lang or 'all'}"
        try:
            api("setMyCommands",commands=commands,**params)
            saved=api("getMyCommands",**params)
            print(label+(" verified" if saved==commands else " mismatch"),flush=True)
        except (OSError,RuntimeError,ValueError) as exc:
            report(label,exc)


def run():
    print(f"Ege.calc {cloud_api.VERSION} bot starting", flush=True)
    try:
        db=database(os.getenv("BOT_DB","reminders.sqlite3"))
    except sqlite3.Error as exc:
        report("Database",exc)
        raise SystemExit(1) from None
    try:
        account=api("getMe")
    except Exception as exc:
        report("getMe",exc)
        raise SystemExit(1) from None
    if account["username"].lower()!="egecalcbot":
        raise SystemExit("Wrong BOT_TOKEN: expected @EgeCalcBot")
    print("Authenticated as @EgeCalcBot",flush=True)
    if os.getenv("BOT_DB") and __name__=="__main__":
        cloud_api.start(os.environ["BOT_DB"])
    register_commands()
    configure_profile()
    for method,params in [
        ("setChatMenuButton",dict(menu_button={"type":"web_app",**button("home")})),
        ("getWebhookInfo",{})
    ]:
        try:
            result=api(method,**params)
            if method=="getWebhookInfo" and result.get("url"):
                raise SystemExit("Webhook active: polling unavailable. Check existing integration.")
        except (OSError,RuntimeError,ValueError) as exc:
            report(method,exc)
    print("Polling started",flush=True)
    connected=False
    while True:
        try:
            stage="reminders"
            deliver(db,int(time.time()))
            deliver_plans(db,int(time.time()))
            deliver_reviews(db,int(time.time()))
            deliver_weekly(db,int(time.time()))
            offset=db.execute("SELECT value FROM cursor WHERE id=1").fetchone()
            stage="getUpdates"
            updates=api("getUpdates",offset=offset[0] if offset else 0,timeout=20,allowed_updates=["message"])
            if not connected:
                print("Polling connected",flush=True)
                connected=True
            for update in updates:
                stage="handle update"
                msg=update.get("message",{})
                with db:
                    if msg.get("chat",{}).get("type")=="private":
                        try:
                            stage="sendMessage"
                            send_reply(msg["chat"]["id"],respond(db,msg,int(time.time())))
                            print("Reply sent",flush=True)
                        except HTTPError as err:
                            report(stage,err)
                            if err.code not in (400,403):
                                raise
                    db.execute("INSERT OR REPLACE INTO cursor VALUES (1,?)",(update["update_id"]+1,))
        except (OSError,RuntimeError,ValueError,sqlite3.Error) as exc:
            report(stage,exc)
            connected=False
            print("Polling interrupted. Retrying shortly.",flush=True)
            time.sleep(10)


if __name__=="__main__":
    if not os.getenv("BOT_TOKEN","").strip():
        raise SystemExit("Set BOT_TOKEN in the private runtime environment.")
    try:
        run()
    except Exception as exc:
        report("Fatal",exc)
        raise SystemExit(1) from None
