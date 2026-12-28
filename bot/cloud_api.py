"""Opt-in Ege.calc sync. Keep profiles and login credentials out of logs."""
VERSION = '3.3.1'

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
from contextlib import closing
from urllib.parse import parse_qsl
from flask import Flask, request, abort

ORIGIN = 'https://wizer123.github.io'
TTL = 30 * 86400


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def setup(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS links(code TEXT PRIMARY KEY, uid INTEGER UNIQUE, expires INTEGER);
    CREATE TABLE IF NOT EXISTS mock_alerts(
        uid INTEGER, event TEXT, due INTEGER, subject TEXT, lead INTEGER, sent INTEGER DEFAULT 0,
        PRIMARY KEY(uid,event,due));
    CREATE INDEX IF NOT EXISTS mock_due ON mock_alerts(sent,due);
    CREATE TABLE IF NOT EXISTS review_alerts(
        uid INTEGER, day INTEGER, tasks TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0,
        retry_after INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(uid,day));
    CREATE INDEX IF NOT EXISTS review_due ON review_alerts(day,sent,retry_after);
    CREATE TABLE IF NOT EXISTS weekly_reports(
        uid INTEGER PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0,
        sent_week INTEGER NOT NULL DEFAULT -1, retry_after INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS profiles(uid INTEGER PRIMARY KEY, rev TEXT, body TEXT, previous TEXT);
    """)


SUBJECT_NAMES = dict(rus="Русский язык", math="Математика", inf="Информатика", phys="Физика",
                     chem="Химия", bio="Биология", soc="Обществознание", hist="История",
                     eng="Английский", geo="География", lit="Литература")


TASK_COUNTS = dict(rus=27,math=19,inf=27,phys=26,chem=34,bio=28,soc=25,hist=21,eng=42,geo=29,lit=11)


def update_reviews(db, uid, state, now):
    """Only keep the date and validated task numbers. One batch per Moscow day."""
    today=(now+10800)//86400
    db.execute("DELETE FROM review_alerts WHERE uid=? AND day<?",(uid,today))
    reviews=state.get('reviews')
    batches={}
    if isinstance(reviews,dict):
        for slot,r in reviews.items():
            if not isinstance(slot,str) or not isinstance(r,dict) or r.get('deleted'):
                continue
            subject,_,number=slot.partition('.')
            day=r.get('day')
            if (subject not in TASK_COUNTS or not 1<=len(number)<=2 or not number.isascii()
                    or not number.isdecimal() or number.startswith('0') or int(number)>TASK_COUNTS[subject]
                    or type(day) is not int or not today<=day<=47481
                    or r.get('alert') is not True or r.get('done') is not False):
                continue
            batches.setdefault(day,{}).setdefault(subject,[]).append(int(number))
    for day, in db.execute("SELECT day FROM review_alerts WHERE uid=? AND sent=0",(uid,)).fetchall():
        if day not in batches:
            db.execute("DELETE FROM review_alerts WHERE uid=? AND day=?",(uid,day))
    for day,group in batches.items():
        db.execute("""INSERT INTO review_alerts(uid,day,tasks) VALUES (?,?,?)
                      ON CONFLICT(uid,day) DO UPDATE SET tasks=excluded.tasks WHERE sent=0""",
                   (uid,day,json.dumps(group,sort_keys=True)))


def update_alerts(db, uid, state, now):
    """Replace this account's pending alerts in the same transaction as the profile."""
    pending = set(db.execute('SELECT event,due FROM mock_alerts WHERE uid=? AND sent=0',(uid,)))
    db.execute('DELETE FROM mock_alerts WHERE uid=? AND (sent=0 OR due<?)', (uid, now-86400))
    plans = state.get('plans')
    if not isinstance(plans, list):
        return
    scheduled = set()
    for plan in plans:
        if not isinstance(plan, dict) or plan.get('deleted'):
            continue
        key, subject = plan.get('id'), plan.get('subject')
        at, lead = plan.get('at'), plan.get('lead')
        if not (isinstance(key, str) and len(key)==36 and isinstance(subject, str)
                and subject in SUBJECT_NAMES and type(lead) is int and lead in (15,60,1440)
                and type(at) is int and 0 < at < 8640000000000000):
            continue
        due = at//1000 - lead*60
        if key in scheduled or at//1000 <= now or (due <= now and (key,due) not in pending):
            continue
        db.execute('INSERT OR IGNORE INTO mock_alerts(uid,event,due,subject,lead) VALUES (?,?,?,?,?)',
                   (uid,key,due,subject,lead))
        scheduled.add(key)
        if len(scheduled) >= 15:
            break


def issue(db, uid, now):
    code = secrets.token_hex(10)
    db.execute('INSERT OR REPLACE INTO links VALUES (?,?,?)', (digest(code), uid, now+300))
    return code


def telegram_user(raw, token, now):
    try:
        data = dict(parse_qsl(raw, strict_parsing=True, max_num_fields=40))
        signature = data.pop('hash')
        message = '\n'.join(f'{k}={data[k]}' for k in sorted(data))
        key = hmac.digest(b'WebAppData', token.encode(), 'sha256')
        expected = hmac.new(key, message.encode(), 'sha256').hexdigest()
        if not hmac.compare_digest(expected, signature) or not -30 <= now-int(data['auth_date']) <= 600:
            return None
        uid = json.loads(data['user'])['id']
        return uid if type(uid) is int and 0 < uid < 2**53 else None
    except (ValueError, KeyError, TypeError, OverflowError):
        return None


def create_app(path, token):
    app = Flask(__name__)
    app.config['MAX_CONTENT_LENGTH'] = 512*1024
    with closing(sqlite3.connect(path)) as db:
        setup(db)

    @app.after_request
    def headers(response):
        response.headers.update({'Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN,
            'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST, OPTIONS'})
        return response

    @app.get('/health')
    def health():
        return {'version':VERSION}

    @app.post('/v1/<action>')
    def sync(action):
        if request.headers.get('Origin') != ORIGIN:
            abort(403)
        data = request.get_json()
        if not isinstance(data, dict):
            abort(400)
        now = int(time.time())
        with closing(sqlite3.connect(path, timeout=5)) as db, db:
            if action in ('pair','telegram'):
                if action=='pair':
                    code=digest(str(data.get('code','')))
                    row=db.execute('DELETE FROM links WHERE code=? AND expires>? RETURNING uid',(code,now)).fetchone()
                    uid=row[0] if row else None
                else:
                    uid=telegram_user(data.get('init') or '',token,now)
                if not uid:
                    abort(401)
                db.execute('DELETE FROM sessions WHERE expires<=?',(now,))
                db.execute('DELETE FROM links WHERE expires<=?',(now,))
                session=secrets.token_urlsafe(32)
                db.execute('INSERT INTO sessions VALUES (?,?,?)',(digest(session),uid,now+TTL))
                return {'session':session,'uid':str(uid)}
            auth=request.headers.get('Authorization','')
            if not auth.startswith('Bearer '):
                abort(401)
            key=digest(auth[7:])
            if action!='read':
                db.execute('BEGIN IMMEDIATE')
            row=db.execute('SELECT uid FROM sessions WHERE token=? AND expires>?',(key,now)).fetchone()
            if not row:
                abort(401)
            uid=row[0]
            if action=='logout':
                db.execute('DELETE FROM sessions WHERE token=?',(key,))
                return {'ok':True}
            row=db.execute('SELECT rev, body FROM profiles WHERE uid=?',(uid,)).fetchone()
            rev,body=row or ('',None)
            if action=='read':
                return {'rev':rev,'state':json.loads(body) if body and data.get('rev')!=rev else None}
            if data.get('rev')!=rev:
                abort(409)
            if action=='delete':
                db.execute('DELETE FROM mock_alerts WHERE uid=?',(uid,))
                db.execute('DELETE FROM review_alerts WHERE uid=?',(uid,))
                db.execute('DELETE FROM weekly_reports WHERE uid=?',(uid,))
                db.execute('DELETE FROM profiles WHERE uid=?',(uid,))
                db.execute('DELETE FROM sessions WHERE uid=?',(uid,))
                db.execute('DELETE FROM links WHERE uid=?',(uid,))
                return {'ok':True}
            if action!='write' or not isinstance(data.get('state'),dict):
                abort(400)
            payload=json.dumps(data['state'],ensure_ascii=False,allow_nan=False,separators=(',',':'))
            if len(payload)>95000:
                abort(413)
            rev=secrets.token_hex(16)
            db.execute('INSERT OR REPLACE INTO profiles VALUES (?,?,?,?)',(uid,rev,payload,body))
            update_alerts(db,uid,data['state'],now)
            update_reviews(db,uid,data['state'],now)
            return {'rev':rev}
    return app


def start(path):
    from waitress import create_server
    from threading import Thread
    app=create_app(path,os.environ['BOT_TOKEN'].strip())
    server=create_server(app,host='0.0.0.0',port=8080,threads=3,max_request_body_size=524288,channel_timeout=30)
    Thread(target=server.run,daemon=True).start()
