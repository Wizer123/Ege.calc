"""Browser integration using an isolated SQLite database and fake Telegram identity."""
import sys, os, time, tempfile, json, hmac, sqlite3
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from bot.cloud_api import create_app,issue,ORIGIN

url=os.getenv('EGE_URL','http://localhost:8766/')
with tempfile.TemporaryDirectory() as root, sync_playwright() as pw:
    db=root+'/mock.db'
    app=create_app(db,'local-only')
    client=app.test_client()
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    errors=[]
    def forward(route):
        r=route.request
        assert r.method in ('OPTIONS','POST')
        response=client.open(urlsplit(r.url).path,method=r.method,data=r.post_data,
            headers={'Authorization':r.headers.get('authorization',''),'Origin':ORIGIN,'Content-Type':'application/json'})
        route.fulfill(status=response.status_code,body=response.data,headers={
            'Content-Type':'application/json','Access-Control-Allow-Origin':urlsplit(url).scheme+'://'+urlsplit(url).netloc,
            'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'content-type,authorization'})
    def device(mini=False):
        p=browser.new_page(service_workers='block',viewport={'width':360,'height':800},has_touch=True,is_mobile=True)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('dialog',lambda d:d.accept())
        p.set_default_timeout(8000)
        p.route('https://egecalc-production.up.railway.app/**',forward)
        if mini:
            raw={'auth_date':str(int(time.time())),'user':'{"id":42}'}
            secret=hmac.digest(b'WebAppData',b'local-only','sha256')
            raw['hash']=hmac.digest(secret,('auth_date='+raw['auth_date']+'\nuser='+raw['user']).encode(),'sha256').hex()
            sdk="""window.Telegram={WebApp:{initDataUnsafe:{user:{id:42}},initData:%s,ready(){},expand(){},
            isVersionAtLeast:v=>v==='6.9',CloudStorage:{
            getItem(k,cb){cb(null,localStorage.getItem(k))},
            getItems(keys,cb){cb(null,Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])))},
            setItem(k,v,cb){localStorage.setItem(k,v);cb(null,true)},
            removeItems(keys,cb){keys.forEach(k=>localStorage.removeItem(k));cb(null,true)}
            }}}"""%json.dumps(urlencode(raw))
            p.route('https://telegram.org/js/**',lambda route:route.fulfill(content_type='application/javascript',body=sdk))
        p.goto(url+('#tgWebAppData=mock' if mini else ''))
        p.locator('#gear').click()
        p.locator('[data-page="cloud"]').click()
        if not mini:
            with sqlite3.connect(db) as conn:
                code=issue(conn,42,int(time.time()))
            p.locator('#syncCode').fill(code)
        p.locator('#syncConnect').click()
        return p
    def synced(p):
        p.wait_for_function("syncStatus.textContent.startsWith('Синхронизировано') || syncStatus.textContent.includes('загружена')")
    def edit_in_flight(p,path,value):
        # Simulate editing a score after the server receives the request but before apply().
        p.evaluate("""([path,value])=>{
          const send=window.fetch;
          window.fetch=async (...args)=>{
            const result=await send(...args);
            if(String(args[0]).endsWith('/'+path) && result.ok){
              window.fetch=send;
              state.idPts=value;saveState();
            }
            return result;
          };
        }""",[path,value])
    a=device()
    synced(a)
    a.evaluate("""async()=>{
      await ensureCatalog();
      const offer=expanded('kazan',cityCache.kazan).find(r=>r.registry==='kfu');
      state.preparation={'inf.14':{level:2,updated:1},'inf.main':{target:82,points:SUBJECTS.inf.tasks.slice(),updated:2}};
      state.lessons={[crypto.randomUUID()]:{s:'inf',day:studyToday(),minutes:35,rows:[[5,3,2],[14,7,5]],note:'Занятие',updated:2}};
      state.weekTasks={[crypto.randomUUID()]:{s:'inf',day:studyToday(),n:14,done:false,note:'План',updated:2}};
      state.planRules={[studyToday()]:{active:true,minutes:120,priority:['inf'],rest:[],off:[],targets:{inf:[14]},updated:7}};
      state.planItems={[studyToday()+'-math']:{day:studyToday()+1,s:'math',n:2,minutes:30,done:false,note:'Векторы',updated:8}};
      state.taskNotes={'inf.14':{code:'print(14)',note:'Системы счисления',updated:2}};
      state.reviews={'inf.14':{day:studyToday()+3,done:false,alert:true,updated:4}};
      state.weekGoals={['inf.'+diary.week(studyToday())]:{target:30,updated:2}};
      state.cards={[crypto.randomUUID()]:{s:'inf',n:14,title:'Деление',prompt:'Задача',url:'',answer:'',code:'print(7)',updated:3}};
      state.idPts=7;state.uniBonuses={kfu:0};
      Object.assign(state,{theme:'forest',hex:'#50C9AD',corners:9,face:'serif',speed:'soft'});
      localStorage.setItem('ege.calc.hiddenHomeBlocks','["homeTrend"]');
      state.singleMocks=[{id:Date.now(),s:'inf',v:34,d:'26.12',mistakes:{
        'inf.19':{reason:'code',note:'Разобрать рекурсию',done:false,updated:1}
      }}];
      state.favs=[identity(offer)];
      compareToggle(offer);
    }""")
    a.evaluate("()=>{prefs.close();switchScreen('Mocks');setMockMode('calendar');editPlan()}")
    a.select_option('#planSubject','inf')
    a.select_option('#leadTime','60')
    a.click('#planForm .btn')
    a.wait_for_function('syncCloud.savedPlans().length===1')
    with sqlite3.connect(db) as conn:
        assert conn.execute("SELECT uid,subject,lead FROM mock_alerts").fetchall()==[(42,'inf',60)]

        assert conn.execute("SELECT uid, tasks FROM review_alerts").fetchall()==[(42,'{"inf": [14]}')]
    b=device(True)
    b.locator('#syncPull').click()
    synced(b)
    assert b.evaluate("state.hex==='#50C9AD' && state.corners===9 && state.speed==='soft' && document.documentElement.matches('[data-palette=forest][data-face=serif]') && !homeTrend.hidden")
    assert b.evaluate('state.idPts===7 && state.uniBonuses.kfu===0 && state.plans[0].lead===60')
    assert b.evaluate("state.reviews['inf.14'].alert && Object.values(state.cards)[0].code==='print(7)' && Object.values(state.weekGoals)[0].target===30")
    b.wait_for_function('compared.size===1 && state.favs[0]===state.comparisonKeys[0]')
    assert b.evaluate("state.singleMocks[0].mistakes['inf.19'].note==='Разобрать рекурсию'")
    assert b.evaluate("state.preparation['inf.main'].target===82 && state.preparation['inf.14'].level===2")
    b.evaluate("()=>{prefs.close();switchScreen('Mocks');prep.open('inf','map')}")
    b.tap('[data-task="14"]')
    b.tap('[data-status="3"]')
    b.tap('#taskDiary')
    assert '5 из 7' in b.text_content('#diaryBody')
    assert 'print(14)' in b.text_content('#diaryBody')
    b.tap('#diaryClose')
    b.tap('#prepExit')
    b.evaluate("diary.open('week')")
    assert b.evaluate("personalPlan.rule(studyToday()).minutes===120 && personalPlan.build(studyToday()+1).some(r=>r.note==='Векторы')")
    b.locator('.dDay[aria-current] .dPlan').filter(has_text='План').locator('[data-check]').tap()
    b.evaluate("()=>{state.planRules[studyToday()].minutes=90;state.planRules[studyToday()].updated=9;saveState()}")
    b.tap('#diaryClose')
    b.evaluate("()=>{errorBook.launch()}")
    b.tap('[data-review-toggle="0"]')
    b.tap('#closeBook')
    b.evaluate("()=>{openSettings();settingsPage('cloud')}")
    a.evaluate("()=>{switchScreen('Home');openSavedList()}")
    a.wait_for_selector('#savedList [data-status]')
    b.evaluate("()=>{state.applicationStages={[state.favs[0]]:2};state.primary.inf=10;saveState()}")
    b.wait_for_timeout(2000)
    a.evaluate("window.dispatchEvent(new Event('online'))")
    a.wait_for_function('state.primary.inf===10')
    a.wait_for_function("savedList.querySelector('[data-status]')?.value==='2' && compared.size===1")
    assert a.evaluate("state.singleMocks[0].mistakes['inf.19'].done && state.singleMocks[0].v===34")
    assert a.evaluate("personalPlan.rule(studyToday()).minutes===90 && personalPlan.build(studyToday()+1).some(r=>r.note==='Векторы')")
    assert a.evaluate("Object.values(state.weekTasks)[0].done && diary.lessons()[0].minutes===35")
    assert a.evaluate("state.preparation['inf.14'].level===3")
    a.reload()
    a.wait_for_function("syncBadge.textContent==='Подключено'")
    c=device()
    edit_in_flight(c,'write',6)
    c.locator('#syncMerge').click()
    c.wait_for_function("syncStatus.textContent.includes('Во время объединения')")
    assert c.evaluate("state.idPts===6 && !state.singleMocks.length && !syncChoices.hidden")
    c.locator('#syncMerge').click()
    synced(c)
    assert c.evaluate("state.idPts===6 && state.comparisonKeys.length===1 && state.favs.length===1")
    assert c.evaluate("state.singleMocks[0].mistakes['inf.19'].done")
    assert c.evaluate("state.preparation['inf.main'].points[26]===2 && state.preparation['inf.14'].level===3")
    b.evaluate("()=>{state.idPts=8;saveState()}")
    b.locator('#syncChoices').wait_for()
    edit_in_flight(b,'read',9)
    b.locator('#syncPull').click()
    b.wait_for_function("syncStatus.textContent.includes('появились изменения')")
    assert b.evaluate("state.idPts===9 && !syncChoices.hidden")
    b.locator('#syncPull').click()
    synced(b)
    assert b.evaluate("state.idPts===6")
    c.locator('#syncControls summary').click()
    c.locator('#syncDelete').click()
    c.wait_for_function("syncStatus.textContent.includes('удалён')")
    a.evaluate("window.dispatchEvent(new Event('online'))")
    a.wait_for_function("!syncBadge.textContent")
    with sqlite3.connect(db) as conn:
        assert conn.execute("SELECT count(*) FROM mock_alerts").fetchone()[0]==0
    assert not errors,errors
    print('Website ↔ Mini App, reconnect, merge, conflict, deletion and revocation OK')
