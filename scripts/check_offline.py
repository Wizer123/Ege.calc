"""Test the PWA with the HTTP origin really stopped, including its service worker."""
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright


class Site(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=Path(__file__).resolve().parents[1],**kwargs)

    def log_message(self,*args):
        pass


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
    page.set_default_timeout(9000)
    errors = []
    page.on('pageerror',lambda error:errors.append(str(error)))
    with ThreadingHTTPServer(('127.0.0.1',0),Site) as server:
        thread = threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        url = f'http://127.0.0.1:{server.server_port}/'
        try:
            # With no archive, a failed city must not be reported as zero matches.
            # Retrying after reconnecting preserves the temporary scenario.
            trial = browser.new_page(service_workers='block',viewport={'width':320,'height':720},is_mobile=True,has_touch=True)
            trial.on('pageerror',lambda error:errors.append(str(error)))
            trial.route('**/data/kazan.json',lambda route:route.abort())
            trial.goto(url)
            trial.tap('#navUnis')
            trial.tap('#openSim')
            trial.wait_for_selector('#simRetry')
            trial.wait_for_function("simPrograms.textContent==='—'")
            trial.locator('#simTotal').fill('245')
            trial.unroute('**/data/kazan.json')
            trial.tap('#simRetry')
            trial.wait_for_function("simLoading.textContent==='' && !!simPrograms.querySelector('b')")
            assert trial.evaluate("simValue.value==='245' && simRetry.hidden && Number(simPrograms.querySelector('b').textContent)>0")
            trial.close()
            # A previous version cached catalog snapshots in the same cache as the UI.
            page.goto(url+'manifest.json')
            page.evaluate('''async()=>{
              const old=await caches.open('ege-calc-v27');
              await old.addAll(['./data/perm.json','./data/cities.json','./index.html']);
              const current=await caches.open('ege-calc-catalog-2026');
              await current.put('./data/cities.json',new Response('newer'));
            }''')
            page.goto(url)
            page.wait_for_function('!!navigator.serviceWorker.controller')
            assert page.evaluate('''async()=>{
              const current=await caches.open('ege-calc-catalog-2026');
              const saved=await current.match('./data/perm.json');
              return !await caches.has('ege-calc-v27') && (await saved.json()).length>0 &&
                !await current.match('./index.html') && (await (await current.match('./data/cities.json')).text())==='newer';
            }''')
            page.tap('#navUnis')
            page.wait_for_function('cityCache.kazan && supplement.kazan')
            page.tap('#cityOptions summary')
            page.tap('#btnAllRussia')
            page.wait_for_function('allRussia&&!allRussiaLoading&&cityCache.moskva',timeout=40000)
            page.wait_for_function("""async()=>!!await caches.match('./data/russia.json.gz') &&
              !!await caches.match('./data/cities.json') && !!await caches.match('./data/paid.json')""")
            assert not page.evaluate("async()=>!!await caches.match('./data/moskva.json')")
            expected=page.evaluate("""()=>{
                state.cities=['moskva'];
                state.favs=[identity(expanded('kazan',cityCache.kazan).find(r=>!!r.b))];
                state.primary={math:17,rus:41,inf:19};saveState();
                const rows=expanded('moskva',cityCache.moskva).filter(r=>!r.legacyGroup && r.b>0);
                const scores=new Map(state.selected.map(k=>[k,getSec(k)]));
                return rows.filter(r=>evaluateOffer(r,scores,new Map()).score>=r.b).length;
            }""")
            assert expected > 0
        finally:
            server.shutdown()
            thread.join()
    page.goto(url+'?offline=true')
    page.wait_for_function('citiesList.length && supplement.kazan')
    assert page.evaluate("async()=>(await (await fetch('./data/perm.json')).json()).length>0")
    page.tap('#openSim')
    page.wait_for_selector('#simBody')
    page.wait_for_function("!!simPrograms.querySelector('b')")
    actual=page.evaluate("[!!cityCache.moskva,simLoading.innerText,Number(simPrograms.querySelector('b').textContent)]")
    assert actual==[True,'',expected],(expected,actual)
    page.locator('#simTotal').fill('250')
    page.wait_for_function("Number(simPrograms.querySelector('b').textContent)>"+str(expected))
    page.tap('[data-view=saved]')
    assert page.evaluate("simResults.innerText.includes('Казань')")
    page.evaluate("()=>{simulator.close();switchScreen('Home')}")
    page.wait_for_selector('#homeUnis .savedRow')
    page.select_option('#homeSubject','inf')
    page.tap('[data-open=map]')
    page.tap('[data-task="14"]')
    page.tap('[data-status="3"]')
    page.tap('[data-mode=plan]')
    page.tap('#fromSkills')
    page.tap('#prepGames')
    page.tap('#prepExit')
    page.tap('#gear')
    page.tap('#editHome')
    page.tap('[data-layout=prep]')
    page.tap('[data-prep-row=openActivity]')
    page.tap('[data-prep-row=openWeek]')
    page.reload()
    page.wait_for_selector('#homeUnis .savedRow')
    assert page.evaluate("openWeek.hidden && !openActivity.hidden")
    page.tap('#openActivity')
    assert page.is_visible('#diaryHub [data-view=month][aria-pressed=true]')
    page.tap('#diaryClose')
    # A new task must still be readable after restarting without an origin.
    page.tap('#openDiary')
    page.tap('[data-practice=library]')
    page.tap('[data-do=newCard]')
    page.fill('#pForm [name=title]','Без сети')
    page.tap('#pForm [type=submit]')
    page.wait_for_selector('[data-card]')
    page.reload()
    page.tap('#openDiary')
    page.tap('[data-practice=library]')
    assert 'Без сети' in page.inner_text('[data-card]')
    page.tap('#practiceBack')
    page.tap('#diaryClose')
    assert page.evaluate("state.preparation['inf.14'].level===3 && state.preparation['inf.main'].points.reduce((x,y)=>x+y)===4")
    page.tap('#allSaved')
    page.tap('#savedList [data-add]')
    page.tap('#savedCompare')
    page.wait_for_selector('#shortlist [data-jump]')
    assert page.evaluate('shortlist.innerText.includes("Казань")')
    page.tap('#closeCompare')
    page.tap('#closeSaved')
    page.tap('#navMocks')
    page.select_option('#singleMockSubjInput','inf')
    page.evaluate("()=>{recordScore('inf',34);saveState();renderSingleMocks()}")
    page.focus('#openMockDiary')
    page.keyboard.press('Enter')
    assert page.evaluate("diaryFilter.value==='inf' && diaryHub.open")
    page.focus('#diaryHub [data-action=new]')
    page.keyboard.press('Enter')
    page.select_option('#dFields [name=num]','14')
    page.fill('#dFields [name=minutes]','35')
    page.fill('#dFields [name=count]','7')
    page.fill('#dFields [name=right]','6')
    page.focus('#dSave')
    page.keyboard.press('Enter')
    page.wait_for_selector('[data-lesson]')
    page.keyboard.press('Escape')
    assert page.evaluate('!diaryHub.open && !diaryEdit.open')
    page.tap('#openBook')
    page.tap('#newMistake')
    page.tap('#pickGames')
    page.select_option('#mistakeReason','code')
    page.tap('#saveMistake')
    page.reload()
    page.tap('#openBook')
    assert page.evaluate("bookRatio.textContent==='0 из 3' && bookSubject.value==='inf'")
    assert page.evaluate("diary.lessons()[0].minutes===35 && diary.lessons()[0].rows[0][2]===6")
    page.goto(url+'?section=trainer&task=27&variant=120')
    page.wait_for_selector('#trainer [data-action=file]')
    assert page.evaluate("document.querySelector('.trainProblem').dataset.taskId==='27.120'")
    page.tap('#trainerBack')
    page.tap('#trainer [data-action=papers]')
    page.tap('#trainer [data-ex=start]')
    assert page.is_visible('#paperForm')
    assert not errors,errors
    print('Offline reload with origin stopped, bundled city, other-city favorite and score changes OK')
