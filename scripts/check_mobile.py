"""Run against a local static server with Playwright. All data are temporary."""
import os
from playwright.sync_api import sync_playwright

url = os.getenv("EGE_URL", "http://localhost:8766/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    page = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page.set_default_timeout(20000)
    errors, requests = [], []
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("request",lambda r:requests.append(r.url))
    page.on("dialog",lambda d:d.accept())
    page.goto(url)
    ev=page.evaluate
    assert '3.9.8' in page.title()
    assert page.locator('.brand small').inner_text() == '3.9.8'
    assert '3.9.8' in page.request.get(page.url.rsplit('/', 1)[0]+'/manifest.json').json()['name']
    assert not any('paid.json' in r for r in requests)
    # A low goal must not look like a clipped three-digit score.
    for width in [320,360,390,412]:
        page.set_viewport_size({'width':width,'height':844})
        for score,goal in [(83,1),(83,100),(100,100),(80,80),(80,90)]:
            assert ev("""([score,goal])=>{
                state.primary.inf=SUBJECTS.inf.scale.indexOf(score);
                state.subjectGoals={inf:goal};
                renderDashboard();
                const row=document.querySelector('#overview [data-key=inf]');
                const value=row.querySelector('b');
                return value.innerText===score+' / '+(score>goal?100:goal) &&
                    value.scrollWidth<=value.clientWidth && row.scrollWidth<=row.clientWidth &&
                    row.clientWidth>0 && subjectGoal('inf')===goal &&
                    row.innerText.includes('превышена')===(score>goal);
            }""",[score,goal])
    page.reload()
    ev("""()=>{state.singleMocks=[{s:'inf',id:1,v:56,d:'01.12'}];state.fullMocks=[{id:2,scores:{inf:65},sum:65,d:'02.12'}];state.idPts=5;saveState()}""")
    page.reload()
    ev("()=>{switchScreen('Calc');setActiveSubj('inf');toggleTasksWrap();fillAllTasks(true);tapTask(4);stepBigTask(26,-1)}")
    page.locator('#recordTasks').click()
    assert ev("taskReport('inf',state.singleMocks).count===1 && state.singleMocks[1].points[26]===1")
    assert ev("buildShareText().includes('/ 310')")
    ev("""()=>{state.singleMocks[1].mistakes={'inf.26':{reason:'attention',done:false,note:'Проверить 26',updated:1}};saveState()}""")
    ev("()=>{switchScreen('Home');studyPanel.open=true;renderStudy()}")
    page.locator('[data-job]').first.check()
    page.locator('#navUnis').click()
    page.wait_for_function('cityCache.kazan && Object.keys(supplement).length>0')
    ev("()=>{strategyBox.open=true;renderUnis(true)}")
    assert ev("Array.from(tier.options).some(o=>/· [1-9]/.test(o.textContent))")
    ev("()=>{tier.selectedIndex=1;renderUnis(true)}")
    assert ev("displayed.every(r=>r.b)")
    ev("()=>{tier.selectedIndex=0;renderUnis(true)}")
    page.locator('.compare-choice').first.click()
    page.reload()
    page.wait_for_function('compared.size===1')
    assert ev("state.fullMocks.length===1&&state.singleMocks.length===2&&Object.keys(state.studyDone).length===1")
    ev("()=>{selectSingleMockSubj('inf');setMockMode('single');analysisPanel.open=true;studyPanel.open=true}")
    for w in [320,360,390,412]:
        page.set_viewport_size({'width':w,'height':844})
        for theme in ['dark','light']:
            for accent in range(5):
                for screen in ['Home','Calc','Learn','Mocks','Unis']:
                    width=ev("""([theme,accent,screen])=>{Object.assign(state,{theme,accent});applyLook();switchScreen(screen);return document.documentElement.scrollWidth}""",[theme,accent,screen])
                    assert width<=w,(screen,w,theme,accent,width)
                    if w==320 and accent==0 and screen=="Home" and os.getenv("EGE_PREVIEW"):
                        page.wait_for_timeout(400)
                        page.screenshot(path=os.path.join(os.environ["EGE_PREVIEW"],theme+".png"))
        print('OK',w)
    ev("()=>{switchScreen('Home');openSettings()}")
    page.locator('[data-page="data"]').click()
    with page.expect_download() as download:
        page.locator('#backup').click()
    backup=download.value.path()
    ev("()=>{state.singleMocks=[];saveState()}")
    page.locator('#restore').set_input_files({'name':'test.json','mimeType':'application/json','buffer':backup.read_bytes()})
    page.wait_for_function('typeof state!=="undefined" && state.singleMocks.length===2')
    assert ev("state.singleMocks[1].points[26]===1 && state.idPts===5")
    assert ev("state.singleMocks[1].mistakes['inf.26'].note==='Проверить 26'")
    ev("()=>{state.singleMocks.push({id:3,s:'inf',v:75,d:'03.12'});saveState();openSettings()}")
    with page.expect_navigation():
        page.locator('#mergeFile').set_input_files({'name':'test.json','mimeType':'application/json','buffer':backup.read_bytes()})
    assert ev("state.singleMocks.length===3")
    ev("()=>{switchScreen('Home');studyPanel.open=false;focusKey='inf';renderDashboard()}")
    assert ev("recentForm.querySelectorAll('circle').length===4")
    if os.getenv("EGE_PREVIEW"):
        page.locator('#focusTabs').evaluate("e=>e.parentElement.scrollIntoView({block:'start',behavior:'instant'})")
        page.wait_for_timeout(450)
        page.screenshot(path=os.path.join(os.environ['EGE_PREVIEW'],'summary.png'))
    ev("localStorage.setItem('egeStateV2','broken')")
    page.reload()
    assert ev("localStorage.getItem('egeStateV2')==='broken' && !byId('storageNotice').hidden")
    assert not errors,errors
    print('Backup round trip, data protection and report OK')
    page.context.clear_cookies()
    page.evaluate("localStorage.clear()")
    page.reload()
    page.evaluate("()=>{Storage.prototype.setItem=()=>{throw Error('quota')};saveState()}")
    assert page.locator('#storageNotice').is_visible()
    assert ev("!validBackup({app:'ege.calc',version:1,state:{...state,studyDone:{bad:5}}})")
    if url.startswith('http://localhost'):
        tg=browser.new_page(service_workers='block',viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
        tg.on('pageerror',lambda e:errors.append(str(e)))
        tg.route('https://telegram.org/js/**',lambda route:route.fulfill(content_type='application/javascript',body="""
            const store=localStorage;
            window.Telegram={WebApp:{initData:'mock',ready(){},expand(){},
              isVersionAtLeast:v=>['6.1','6.9'].includes(v),
              HapticFeedback:{selectionChanged(){}},
              BackButton:{onClick(fn){window.miniBack=fn},hide(){},show(){}},
              CloudStorage:{
                getItem(k,cb){cb(null,store.getItem(k))},
                setItem(k,v,cb){store.setItem(k,v);cb(null,true)},
                getItems(keys,cb){cb(null,Object.fromEntries(keys.map(k=>[k,store.getItem(k)])))},
                removeItems(keys,cb){keys.forEach(k=>store.removeItem(k));cb(null,true)}
              }}};
        """))
        tg.goto(url+'?section=python&task=20#tgWebAppData=mock')
        tg.wait_for_selector('#pythonNumber')
        assert tg.input_value('#pythonNumber')=='19'
        tg.tap('#pythonNumber')
        tg.wait_for_selector('#choiceSheet[open]')
        tg.evaluate('miniBack()')
        assert tg.evaluate('!choiceSheet.open && pythonPanel.open')
        assert tg.locator('.pyEntry').count()==4
        tg.evaluate('miniBack()')
        assert tg.evaluate('!pythonPanel.open')
        tg.goto(url+'?section=progress#tgWebAppData=mock')
        tg.wait_for_function("state.screen==='Mocks' && !!mini")
        assert '3.9.8' in tg.locator('#prefs center').inner_text()
        tg.goto(url+'?section=settings#tgWebAppData=mock')
        tg.wait_for_selector('#prefs[open] #editHome')
        tg.tap('#editHome')
        tg.tap('[data-layout=prep]')
        tg.tap('[data-prep-row=openActivity]')
        tg.evaluate('miniBack()')
        assert tg.evaluate('prefs.open && !homePrefs.open')
        tg.evaluate('miniBack()')
        assert tg.evaluate("!prefs.open && state.screen==='Home' && !openActivity.hidden")
        tg.tap('#openActivity')
        assert tg.is_visible('#diaryHub [data-view=month][aria-pressed=true]')
        tg.evaluate('miniBack()')
        assert tg.evaluate('!diaryHub.open')
        assert tg.evaluate("()=>{state.subjectGoals={inf:94};state.preparation={'inf.5':{level:3,updated:1},'inf.min':{points:SUBJECTS.inf.tasks.slice(),updated:1,target:78}};return mini.restore(state)}")
        tg.reload()
        tg.wait_for_function("!!mini")
        assert tg.evaluate("!openActivity.hidden")
        assert tg.evaluate("state.subjectGoals.inf===94 && state.preparation['inf.5'].level===3 && state.preparation['inf.min'].target===78")
        assert not errors,errors
        tg.evaluate("""()=>{state.singleMocks=[{s:'inf',v:34,d:'26.12',id:Date.now()}];return mini.restore(state)}""")
        for route in ('reviews','library'):
            tg.goto(url+'?section='+route+'#tgWebAppData=mock')
            tg.wait_for_selector('#practice[open]')
            tg.evaluate('miniBack()')
            assert tg.evaluate("!byId('practice').open && state.screen==='Home'")
        tg.goto(url+'?section=diary#tgWebAppData=mock')
        tg.wait_for_selector('#diaryHub [data-action=new]')
        tg.tap('[data-python]')
        tg.tap('[data-example="0"]')
        tg.evaluate('miniBack()')
        assert tg.is_visible('#pythonNumber')
        tg.evaluate('miniBack()')
        assert tg.evaluate('diaryHub.open && !pythonPanel.open')
        tg.tap('[data-action=new]')
        tg.evaluate('miniBack()')
        assert tg.evaluate('diaryHub.open && !diaryEdit.open')
        tg.evaluate('miniBack()')
        assert tg.evaluate('!diaryHub.open')
        tg.goto(url+'?section=week#tgWebAppData=mock')
        tg.wait_for_selector('#diaryHub .dDay')
        tg.tap('.dDay[aria-current] .dNewDay')
        tg.fill('#dFields textarea','Проверка на телефоне')
        tg.tap('#dSave')
        assert tg.evaluate('()=>mini.restore(state)')
        tg.reload()
        tg.wait_for_selector('[data-plan]')
        assert 'Проверка на телефоне' in tg.inner_text('#diaryBody')
        tg.evaluate('miniBack()')
        tg.goto(url+'?section=mistakes#tgWebAppData=mock')
        tg.wait_for_selector('#mistakeBook[open]')
        assert tg.evaluate("state.screen==='Mocks' && bookSubject.value==='inf'")
        tg.tap('#newMistake')
        tg.tap('#pickGames')
        tg.select_option('#mistakeReason','code')
        tg.fill('#mistakeNote','Проверить вызов функции')
        tg.tap('#saveMistake')
        assert tg.evaluate("bookRatio.textContent==='0 из 3'")
        tg.evaluate("()=>mini.restore(state)")
        tg.reload()
        tg.wait_for_selector('#mistakeBook[open] .bookNote')
        assert tg.evaluate("bookRows.textContent.includes('Проверить вызов функции')")
        tg.tap('#practiceStart')
        tg.evaluate('miniBack()')
        assert tg.evaluate('!practiceBook.open && mistakeBook.open')
        tg.tap('[data-review-edit="0"]')
        tg.evaluate('miniBack()')
        assert tg.evaluate('!mistakeEditor.open && mistakeBook.open')
        tg.evaluate('miniBack()')
        assert tg.evaluate("!mistakeBook.open && state.screen==='Mocks'")
        tg.tap('#navUnis')
        tg.wait_for_function('cityCache.kazan && supplement.kazan')
        original=tg.evaluate("JSON.stringify(state.primary)")
        tg.tap('#openSim')
        tg.locator('#simTotal').fill('240')
        tg.wait_for_function("simValue.value==='240' && !!simResults.children.length")
        tg.evaluate("miniBack()")
        assert tg.evaluate("!simulator.open && state.screen==='Unis' && JSON.stringify(state.primary)") == original
        assert not errors,errors
        tg.goto(url+'?section=simulator#tgWebAppData=mock')
        tg.wait_for_function("state.screen==='Unis' && simulator.open && !simBody.hidden")
        assert tg.evaluate("simValue.value==='0' && simMessage.textContent.includes('ползунок')"), tg.inner_text('#simMessage')
        tg.fill('#simTotal','240')
        tg.wait_for_function("simValue.value==='240' && !!simResults.children.length")
        tg.evaluate("miniBack()")
        assert tg.evaluate("!simulator.open && state.screen==='Unis'")
        assert not errors,errors
        tg.goto(url+'?section=compare#tgWebAppData=mock')
        tg.wait_for_selector('#pickOffers')
        tg.tap('#pickOffers')
        tg.tap('.fav-btn')
        tg.tap('.compare-choice')
        tg.evaluate('()=>mini.restore(state)')
        tg.goto(url+'?section=myunis#tgWebAppData=mock')
        tg.wait_for_selector('#savedList [data-saved]')
        assert tg.evaluate("state.screen==='Home' && compared.size===1")
        tg.tap('#savedCompare')
        tg.wait_for_selector('#shortlist')
        tg.evaluate('miniBack()')
        assert tg.evaluate('savedList.open && !comparison.open')
        tg.tap('#savedList [data-saved]')
        tg.evaluate('miniBack()')
        assert tg.evaluate('savedList.open && !program.open')
        tg.evaluate('miniBack()')
        assert tg.evaluate("!savedList.open && state.screen==='Home'")
        tg.goto(url+'?section=compare#tgWebAppData=mock')
        tg.wait_for_selector('#shortlist [data-jump]')
        assert tg.evaluate('compared.size===1 && onlyDifferences.parentElement.hidden')
        tg.evaluate('miniBack()')
        assert tg.evaluate("!comparison.open && state.screen==='Unis'")
        assert not errors,errors
        print('Telegram mock round trip, /myunis, empty and saved /compare, modal back and simulator OK')
