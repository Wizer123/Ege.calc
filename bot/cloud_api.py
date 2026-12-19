"""Opt-in Ege.calc sync. Keep profiles and login credentials out of logs."""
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
    CREATE TABLE IF NOT EXISTS profiles(uid INTEGER PRIMARY KEY, rev TEXT, body TEXT, previous TEXT);
    """)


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
        return {'version':'2.1'}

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
            return {'rev':rev}
    return app


def start(path):
    from waitress import create_server
    from threading import Thread
    app=create_app(path,os.environ['BOT_TOKEN'].strip())
    server=create_server(app,host='0.0.0.0',port=8080,threads=3,max_request_body_size=524288,channel_timeout=30)
    Thread(target=server.run,daemon=True).start()
