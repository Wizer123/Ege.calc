"""Compare a scenario without applying any marks to the student's actual profile."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=2,
                          locale='ru-RU',is_mobile=True,has_touch=True,reduced_motion='reduce')
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    ev,tap,wait=page.evaluate,page.tap,page.wait_for_function

    def shot(name):
        if os.getenv('EGE_PREVIEW'):
            page.screenshot(path=Path(os.environ['EGE_PREVIEW'])/(name+'.png'),animations='disabled')

    def profile():
        return ev('JSON.stringify([state.primary,state.idPts,state.selected,state.fullMocks,state.favs,state.uniBonuses])')

    page.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    wait("typeof admissionScoreSources==='function'")
    ev("""()=>{
      state.cities=['moskva','sankt-peterburg'];
      state.primary={rus:46,math:26,inf:26};
      state.selected=['rus','math','inf'];
      state.theme='amoled';state.accent=4;state.idPts=3;
      const attempt=(day,scores)=>({id:new Date(2026,11,day,14).getTime(),scores,
        sum:Object.values(scores).reduce((a,b)=>a+b,0),d:day+'.12'});
      state.fullMocks=[attempt(17,{rus:90,math:85}),attempt(23,{inf:95,rus:85,math:90})];
      applyLook();switchScreen('Unis');
    }""")
    wait('cityCache.moskva && cityCache["sankt-peterburg"] && supplement.moskva')
    ev("""()=>{
      const r=expanded('moskva',cityCache.moskva).find(x=>x.registry==='hse' && x.p.startsWith('Программная инженерия'));
      state.uniBonuses={[bonusKey(r)]:0};
      uniSearch.value='вшэ 09.03.04';renderUnis(true);saveState();
    }""")
    before=profile()
    tap('#openSim')
    page.wait_for_selector('#simResults .simResult')
    page.locator('#simTotal').fill('300')
    wait("simValue.value==='300' && simResults.innerText.includes('297')")
    tap('[data-view=all]')
    for name in ('Программная инженерия (09.03.04)','Программирование и инжиниринг'):
        item=page.locator('#simResults details').filter(has_text=name).first
        item.locator('summary').tap()
        item.locator('.simChoice').tap()
        assert 'В сравнении' in item.locator('.simChoice').inner_text()
    assert ev("comparisonKeys().length===2 && !simShowCompare.hidden && !state.favs.length")
    tap('#simShowCompare')
    wait("comparison.open && compareSource.value==='scenario'")
    assert ev("shortlist.innerText.includes('300') && shortlist.innerText.includes('303')")
    assert ev("compareSubjects.innerText.includes('Инф 100') && compareSource.options.length===4")
    shot('scenario')
    page.select_option('#compareSource','calculator')
    assert ev("shortlist.innerText.includes('278') && shortlist.innerText.includes('281')")
    page.select_option('#compareSource',index=2)
    assert ev("shortlist.innerText.includes('270') && shortlist.innerText.includes('273')")
    shot('mock')
    page.select_option('#compareSource',index=3)
    assert ev("shortlist.innerText.includes('Нет баллов · Инф') && !shortlist.querySelector('.gap')")
    assert ev("!compareSubjects.innerText.includes('Инф') && !comparison.innerText.includes('ЕГЭ 270')")
    for width in (320,360,390,412,768):
        page.set_viewport_size({'width':width,'height':790})
        assert ev("[simulator,comparison,document.documentElement].every(el=>el.scrollWidth<=el.clientWidth+1)"),width
    page.select_option('#compareYear','2025')
    assert not page.locator('#compareSource').is_visible()
    assert not page.locator('#comparison .currentOnly:visible').count()
    assert not page.locator('#comparison .gap:visible').count()
    page.select_option('#compareYear','2026')
    assert page.locator('#comparison .compareBreakdown:visible').count()==2
    page.select_option('#compareSource','scenario')
    tap('[data-drop="0"]')
    assert ev("compared.size===1 && compareSource.value==='scenario' && shortlist.innerText.includes('303')")
    tap('#closeCompare')
    assert ev("simulator.open && simValue.value==='300' && simQuery.value==='вшэ 09.03.04'")
    wait("simShowCompare.textContent.includes('1 из 5')")
    tap('#simBack')
    tap('#showCompare')
    assert ev("compareSource.value==='calculator' && compareSource.options.length===3 && shortlist.innerText.includes('281')")
    assert profile()==before
    tap('#closeCompare')
    page.reload()
    wait("compared.size===1 && !comparison.open")
    tap('#showCompare')
    assert ev("compareSource.value==='calculator' && !compareSource.querySelector('[value=scenario]')")
    assert profile()==before
    assert not errors,errors
    print('Scenario, mock and calculator scores, missing subjects, per-school bonuses, 5 widths and reload OK')
    browser.close()
