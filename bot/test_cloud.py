import unittest, tempfile, time, sqlite3, json, hmac
from urllib.parse import urlencode
from bot.cloud_api import create_app, issue, ORIGIN
from bot.main import database,respond


class Cloud(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        path=self.temp.name+'/test.db'
        self.db=database(path)
        self.addCleanup(self.db.close)
        self.client=create_app(path,'test').test_client()
        self.now=int(time.time())

    def call(self,action,token='',**payload):
        return self.client.post('/v1/'+action,json=payload,headers={'Origin':ORIGIN,'Authorization':'Bearer '+token})

    def login(self,uid):
        with self.db:
            code=issue(self.db,uid,self.now)
        return self.call('pair',code=code).json['session']

    def test_release(self):
        self.assertEqual(self.client.get("/health").json, {"version":"3.4.1"})

    def test_code(self):
        with self.db:
            reply=respond(self.db,{'chat':{'id':1,'type':'private'},'text':'/sync'},self.now)
        code=reply['text'].split('<code>')[1].split('</code>')[0]
        self.assertEqual(self.call('pair',code=code).status_code,200)
        self.assertEqual(self.call('pair',code=code).status_code,401)
        with self.db:
            old=issue(self.db,1,self.now-400)
        self.assertEqual(self.call('pair',code=old).status_code,401)

    def test_pair_and_mini(self):
        web=self.login(1)
        other=self.login(2)
        data={'user':json.dumps({'id':1}),'auth_date':str(self.now)}
        key=hmac.digest(b'WebAppData',b'test','sha256')
        data['hash']=hmac.digest(key,('auth_date='+str(self.now)+'\nuser='+data['user']).encode(),'sha256').hex()
        mini=self.call('telegram',init=urlencode(data)).json['session']
        data['user']='{"id":2}'
        self.assertEqual(self.call('telegram',init=urlencode(data)).status_code,401)
        rev=self.call('write',web,state={'a':1},rev='').json['rev']
        self.assertIsNone(self.call('read',other).json['state'])
        self.assertEqual(self.call('read',mini).json['state'],{'a':1})
        self.assertEqual(self.call('write',mini,state={},rev='').status_code,409)
        self.assertEqual(self.call('write',mini,state={'a':'a'*96000},rev=rev).status_code,413)
        with self.db:
            respond(self.db,dict(chat=dict(id=1,type='private'),text='/weekly_on'),self.now)
        self.assertTrue(self.db.execute('SELECT 1 FROM weekly_reports WHERE uid=1').fetchone())
        self.assertEqual(self.call('delete',web,rev=rev).status_code,200)
        self.assertIsNone(self.db.execute('SELECT 1 FROM weekly_reports WHERE uid=1').fetchone())
        self.assertEqual(self.call('read',mini).status_code,401)

    def test_review_sync(self):
        key=self.login(17)
        day=self.now//86400+4
        state={'reviews':{'inf.5':dict(day=day,done=False,alert=True,updated=self.now)}}
        rev=self.call('write',key,state=state,rev='').json['rev']
        self.assertEqual(self.db.execute('SELECT uid,day FROM review_alerts').fetchone(),(17,day))
        self.assertEqual(self.call('write',key,state={},rev='').status_code,409)
        self.assertEqual(self.call('delete',key,rev=rev).status_code,200)
        self.assertIsNone(self.db.execute('SELECT 1 FROM review_alerts').fetchone())

    def test_logout(self):
        key=self.login(2)
        self.assertEqual(self.client.post('/v1/read',json={}).status_code,403)
        self.assertEqual(self.call('logout',key).status_code,200)
        self.assertEqual(self.call('read',key).status_code,401)
