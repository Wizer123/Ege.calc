"""Check the path from full mocks to a particular admission threshold on a phone."""
import os
from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
                            timezone_id='Asia/Yekaterinburg',locale='ru-RU')
    page.set_default_timeout(8000)
    ev, tap = page.evaluate, page.tap
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:8766/')

    def paint():
        ev("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))")
        assert not errors, errors

    def layout():
        assert ev("""()=>[simulator,simBody,simTabs,simTrial,...simResults.children].every(
                e=>e.scrollWidth<=e.clientWidth+1) && document.documentElement.scrollWidth<=innerWidth""")

    def snapshot():
        return ev("JSON.stringify([state.primary,state.selected,state.fullMocks,state.singleMocks,state.uniBonuses,state.applicationStages])")

    def search(value):
        page.fill('#simQuery', value)
        paint()

    tap('#navMocks')
    tap('#tabMockFull')
    tap('#entryFull summary')
    for value in ['', '80.5','-1','101']:
        page.fill('#mockScore-inf',value)
        tap('#entryFull .btn')
        assert ev("!state.fullMocks.length && mockScoreError.innerText.includes('Информатика') && mockPreviewSum.innerText==='—'")
    page.fill('#mockScore-inf','0')
    tap('#entryFull .btn')
    assert ev('state.fullMocks.length===1 && state.fullMocks[0].scores.inf===0')
    ev("""()=>{
      const record=(day,scores)=>({id:new Date(2026,11,day,14,30).getTime(),d:day+'.12',
        scores,sum:Object.values(scores).reduce((a,b)=>a+b,0)});
      state.fullMocks=[record(10,{math:70,rus:70}),record(16,{rus:75,math:80,inf:75}),
        record(23,{inf:86,rus:80,math:84})];
      state.primary={rus:39,math:19,inf:19};
      state.cities=['kazan','moskva'];
      saveState();renderFullMocks();
    }""")
    original = snapshot()
    assert ev("!mockSet.hidden && mockSet.options.length===3")
    page.select_option('#mockSet','math,rus')
    assert ev("mockList.children.length===1 && !mockChart.querySelector('.target') && mockChartGoal.innerText.includes('другому')")
    page.select_option('#mockSet','inf,math,rus')
    assert ev("mockList.children.length===2 && !!mockChart.querySelector('.target') && !!mockChartLatest.querySelector('.mock-delta-up')")
    page.select_option('#mockSet','')
    assert ev("mockChart.hasAttribute('hidden')")
    tap('#teamInsights button')
    first = page.locator('#comparePick select').first
    first.select_option('0')
    assert ev("simCompare.hidden && !compareResult.querySelector('.scoreShift')")
    first.select_option('1')
    tap('#simCompare')
    page.wait_for_selector('#simBody')
    paint()
    assert ev("""simBase.textContent==='230' && simValue.value==='250' && simCaption.textContent.includes('23.12')
      && simSplit.textContent==='80 + 84 + 86' && !!simPrograms.querySelector('.simUp')""")
    assert ev("simPairPick.options.length===3")  # manual, calculator and compatible attempt
    tap('#simBack')
    page.wait_for_selector('#compareDialog[open]')
    assert ev("comparePick.querySelector('select').value==='1'")
    tap('#compareDialog button')
    tap('#mockList .mock-item:last-child .mockToSim')
    paint()
    assert ev("simTotal.max==='200' && simBase.textContent==='140' && simPairChoice.hidden && !byId('sim-inf')")
    page.select_option('#simSource','1')
    paint()
    assert ev("simTotal.max==='300' && simBase.textContent==='250' && simValue.value==='250'")
    tap('#simDetails summary')
    page.select_option('#simPairPick','2')
    paint()
    assert ev("simValue.value==='230' && simCaption.textContent.includes('16.12')")
    tap('#simReset')
    tap('#simDetails summary')
    assert ev("simValue.value==='250' && !simPairPick.value")
    search('КФУ 09.03.04')
    assert ev("simResults.children.length>0 && simPrograms.querySelector('b').textContent==='0' && simResults.innerText.includes('Не хватает')")
    search('КФУ 09.03.02')
    assert ev("""simResults.children.length===1 && simResults.innerText.includes('Не хватает 7 баллов')
        && document.querySelector('[data-view=near]').getAttribute('aria-pressed')==='true'""")
    tap('.simResult summary')
    page.wait_for_selector('.simTry')
    assert ev("""()=>['math','rus','inf'].map(k=>document.querySelector('.simTry[data-key='+k+']').dataset.mark).join(',')==='92,89,93'""")
    assert ev("simResults.querySelector('.ruleLink').href.includes('admissions.kpfu.ru')")
    for width in [320,360,390,412]:
        page.set_viewport_size({'width':width,'height':800})
        for theme in ['light','dark','amoled']:
            ev("theme=>{state.theme=theme;applyLook()}",theme)
            layout()
        tap('.simTry[data-key=inf]')
        paint()
        layout()
        assert ev("simValue.value==='257' && simTrialScore.textContent.includes('Итог 257') && !simTrial.hidden")
        assert ev("document.querySelector('[data-view=added]').getAttribute('aria-pressed')==='true'")
        tap('#simUndo')
        paint()
        assert ev("simValue.value==='250' && simTrial.hidden && !!simResults.querySelector('details[open]')")
    assert snapshot()==original
    tap('.simSave')
    assert ev("state.favs.length===1 && !!document.querySelector('.simSave:disabled')")
    tap('[data-view=saved]')
    assert ev("simResults.children.length===1 && simResults.innerText.includes('КФУ')")
    search('несуществующийвуз')
    assert ev("!simResults.children.length && simMessage.innerText.includes('запросу')")
    tap('#simClear')
    paint()
    assert ev("simResults.children.length===1")
    tap('#simBack')
    assert snapshot()==original
    page.reload()
    page.wait_for_function("state.screen==='Mocks' && !!state.favs.length")
    assert snapshot()==original
    tap('#navUnis')
    page.wait_for_function("cityCache.kazan && cityCache.moskva && supplement.kazan")
    page.fill('#uniSearch','КФУ 09.03.02')
    tap('#openSim')
    paint()
    assert ev("simQuery.value==='КФУ 09.03.02' && simSource.selectedIndex===0")
    search('КНИТУ')
    tap('#simBack')
    assert ev("uniSearch.value==='КФУ 09.03.02'")
    print('Full scores, mismatched sets, pair by key, exact targets, save, undo and search OK')

    # Equal totals can exchange programs when they count different exam sets.
    ev("""()=>{
      const record=(id,scores)=>({id,d:'12.12',scores,sum:300});
      state.fullMocks=[record(1200,{rus:80,math:80,inf:90,phys:50}),record(2400,{phys:90,math:80,inf:50,rus:80})];
      const uni=(u,b,s,extra={})=>({u,b,p:'Программа',city:'fixture',s:['math','rus',s],...extra});
      state.customUnis=[
        uni('А',240,'inf'),uni('Б',240,'phys'),uni('В',260,['phys','inf']),
        uni('Г',261,['phys','inf']),uni('Д',251,'phys'),uni('Е',200,'phys',{min:[81,81,50]}),
        uni('Ж',250,'phys',{dvi:['ДВИ']}),uni('З',0,'phys',{tuition:50000}),
        uni('И',210,'inf'),uni('К',259,'phys',{c:251}),uni('Л',230,'phys',{min:[0,0,95]})
      ];
      state.favs=state.customUnis.map(r=>identity({...r,_cid:r.city}));
      citiesList.push({id:'fixture',name:'Тест'});
      state.cities=['fixture'];cityCache.fixture=[];
      state.applicationStages={[state.favs[0]]:2};
      saveState();switchScreen('Mocks');setMockMode('full');
    }""")
    original = snapshot()
    tap('#teamInsights button')
    tap('#simCompare')
    paint()
    assert ev("""simBase.textContent==='300' && simValue.value==='300' && simDiff.hidden &&
        !simPrograms.querySelector('strong') && simPrograms.querySelector('b').textContent==='2'""")
    assert ev("simResults.querySelector('b').textContent==='Б'")
    tap('.simResult summary')
    paint()
    assert ev("simResults.innerText.includes('Физ 50') && simResults.innerText.includes('Физ 90')"),ev('simResults.innerText')
    tap('[data-view=lost]')
    assert ev("simResults.querySelector('b').textContent==='А'")
    tap('[data-view=near]')
    assert ev("Array.from(simResults.querySelectorAll('summary b'),b=>b.textContent).join('')==='ДКВ'")
    assert ev("simResults.children[0].innerText.includes('Не хватает 1 балла')")
    tap('.simResult:last-child summary')
    page.wait_for_selector('.simTry')
    assert ev("simResults.querySelector('.simTry[data-key=inf]').dataset.mark==='100'")
    tap('[data-view=saved]')
    for title in ['Е','Ж','З']:
        row = page.locator('.simResult').filter(has=page.get_by_text(title,exact=True))
        row.locator('summary').tap()
        paint()
        assert not row.locator('.simTry').count(),title
    row = page.locator('.simResult').filter(has=page.get_by_text('Л',exact=True))
    row.locator('summary').tap()
    paint()
    assert row.locator('.simTry').count()==1 and row.locator('.simTry').get_attribute('data-key')=='phys'
    tap('#simBack')
    assert snapshot()==original
    assert not errors,errors
    print('Equal total, simultaneous gains and losses, 1–10 gap, minima, alternatives and unknown scores OK')
