"""Admission 2.4, Playwright and a static server on localhost:8766."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='ru-RU')
    page.set_default_timeout(10000)
    ev, tap = page.evaluate, page.tap
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://localhost:8766/')
    tap('#navUnis')
    page.wait_for_function('cityCache.kazan && supplement.kazan')
    ev("""async()=>{
      state.cities=['kazan','moskva','sankt-peterburg'];
      state.selected=['rus','math','inf','phys'];
      state.primary={rus:50,math:32,inf:29,phys:40};
      state.idPts=5;
      saveState();renderCityChips();await loadSelectedCities();
    }""")

    def search(query):
        ev('q=>{uniSearch.value=q;renderUnis(true)}',query)

    def verify_size(selector):
        assert ev('s=>{const el=byId(s); return el.scrollWidth<=el.clientWidth+1}',selector),selector
        assert ev('document.documentElement.scrollWidth<=innerWidth')

    def shot(name):
        if os.getenv('EGE_PREVIEW'):
            page.screenshot(path=Path(os.environ['EGE_PREVIEW']) / (name+'.png'))

    search('кфу 09.03.04')
    assert ev("displayed.filter(r=>r.registry==='kfu').length===6")
    assert ev("displayed.find(r=>r.registry==='kfu'&&r.p.includes('видеоигр')).c===195")
    ev("advanced.open=true")
    page.check('#exactSet')
    assert ev('!displayed.length')
    page.uncheck('#exactSet')
    page.check('#hasHistory')
    assert ev('!displayed.length')
    search('вшэ программная инженерия')
    assert ev("displayed.some(r=>r.p.includes('Разработка игр'))")
    page.select_option('#studyArea','38')
    assert ev('!displayed.length')
    page.select_option('#studyArea','01,02,09,10')
    assert ev('displayed.length>0')
    page.select_option('#level','05')
    assert ev('!displayed.length')
    tap('#clearOffers')
    ev('advanced.open=false')
    search('вшэ москва 09.03.04')
    assert ev("displayed.length===4 && displayed.every(r=>r.registry==='hse')")
    assert ev("""()=>{
        const r=displayed.find(r=>r.p.startsWith('Программная инженерия'));
        const value=(inf)=>evaluateOffer(r,new Map([['inf',inf],['math',100],['rus',100]]),new Map()).score;
        return value(69)===null && value(70)===275 &&
          bestExamSum([['inf','phys'],'inf'],new Map([['inf',90],['phys',70]]))===160
    }""")
    ev('advanced.open=true')
    page.check('#meetsBudget')
    assert ev("displayed.length===1 && displayed[0].b===297")
    tap('#clearOffers')
    ev('advanced.open=false')
    search('вшэ москва 09.03.04')
    tap('.uni-card .uni-foot button')
    assert ev("program.innerText.includes('800 000') && program.innerText.includes('980 000')")
    page.select_option('#uniBonus','0')
    assert ev("prediction.innerText.endsWith('300') && displayed.every(r=>bonusAt(r)===0) && getIdPts()===5")
    shot('program')
    tap('#dismiss')
    tap('.compare-choice')
    search('итмо 09.03.04')
    assert ev('displayed[0].history[2024][0]===310 && bonusAt(displayed[0])===5')
    tap('.compare-choice')
    tap('#showCompare')
    page.select_option('#compareTerm','5')
    assert ev("comparison.innerText.includes('4 900 000') && comparison.innerText.includes('ИД 0') && comparison.innerText.includes('ИД 5')")
    page.select_option('#compareYear','2025')
    assert ev("shortlist.innerText.includes('800 000') && !shortlist.innerText.includes('980 000')")
    page.select_option('#compareYear','2026')
    assert ev("shortlist.innerText.includes('980 000')")
    shot('comparison')
    for w in [320,360,390,412]:
        page.set_viewport_size({'width':w,'height':844})
        for theme in ['light','dark']:
            ev('t=>{state.theme=t;applyLook()}',theme)
            verify_size('comparison')
            tap('#closeCompare')
            ev('advanced.open=true')
            verify_size('advanced')
            ev('advanced.open=false')
            tap('.uni-foot button')
            verify_size('program')
            tap('#dismiss')
            tap('#showCompare')
    tap('#closeCompare')
    search('спбпу 09.03.04')
    assert ev('displayed[0].history[2025][0]===284 && displayed[0].c===211')
    page.reload()
    page.wait_for_function('compared.size===2')
    assert ev('bonusAt([...compared.values()][0])===0')
    search('вшэ москва 09.03.04')
    tap('.uni-foot button')
    page.select_option('#uniBonus','')
    assert ev("prediction.innerText.endsWith('305')")
    tap('#dismiss')
    assert ev("""()=>{
      const r=intake26.hse.find(r=>r.dvi?.length===1);
      const scores=new Map([['lit',100],['rus',100]]);
      const test=n=>evaluateOffer(r,scores,new Map(),[n]).score;
      return test(59)===null && test(null)===null && test(60)===265 &&
        !validBackup({app:'ege.calc',version:1,state:{...state,uniBonuses:{test:11}}})
    }""")
    search('')
    tap('#cityOptions summary')
    tap('#btnAllRussia')
    page.wait_for_function('allRussia && !allRussiaLoading && cityCache.moskva',timeout=30000)
    assert ev('citiesList.every(c=>cityCache[c.id])')
    counts=ev("""()=>{
      const rows=citiesList.flatMap(c=>expanded(c.id,cityCache[c.id])).filter(r=>!r.legacyGroup);
      return [rows.length,rows.filter(r=>r.registry).length,rows.filter(r=>Object.keys(r.history||{}).length).length]
    }""")
    print(counts)
    assert counts[1:]==[574+94+197,476], counts
    assert ev('''()=>{
      const rows=expanded('sankt-peterburg',cityCache['sankt-peterburg']);
      const physics=rows.filter(r=>r.l==='itmo' && courseCode(r)==='03.03.02' && r.registry);
      return physics.length===1 && physics[0].p==='Физика (03.03.02)' &&
        intake26.hse.every(r=>r.s.length===r.min.length && r.s.flat().every(s=>Object.hasOwn(SUBJECTS,s))) &&
        intake26.hse.filter(r=>r.history?.[2025]?.[2]).length===57
    }''')
    tap('#showCompare')
    tap('[data-drop="0"]')
    assert ev("compared.size===1 && comparison.open")
    tap('[data-drop="0"]')
    assert ev("compared.size===0 && !comparison.open")
    assert not errors,errors
    print('Profiles, scores, thresholds, history, cost, persistence, nationwide search and mobile layouts OK')
