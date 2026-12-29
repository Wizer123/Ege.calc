"""Admission scenarios in an isolated mobile browser. Serve the project on port 8766."""
import os
from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, locale='ru-RU')
    page.set_default_timeout(10000)
    ev, tap = page.evaluate, page.tap
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:8766/')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    tap('#navUnis')
    page.wait_for_function('cityCache.kazan && supplement.kazan')
    ev("async()=>{await ensureCatalog();state.primary={math:17,rus:41,inf:19};saveState();renderUnis(true)}")

    def paint():
        ev('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
        assert not errors, errors

    def slide(key, value):
        page.locator('#'+key).fill(str(value))
        paint()

    def start():
        tap('#openSim')
        page.wait_for_selector('#simBody')
        paint()

    def metrics():
        return ev("""()=>[simPrograms,simSchools].map(node=>
          [Number(node.querySelector('span').textContent),Number(node.querySelector('b').textContent)])""")

    def snapshot():
        return ev("JSON.stringify([state,localStorage.getItem('egeStateV2'),funding,uniSearch.value,allRussia])")

    # A fresh comparison against the same full catalog, independent of the dialog lists.
    def reference(basis):
        return ev("""basis=>{
          const marks=state.selected.map(key=>byId('sim-'+key).valueAsNumber);
          const rows=programsForCities(allRussia?citiesList.map(c=>c.id):state.cities);
          return [state.selected.map(getSec),marks].map(values=>{
            const scores=new Map(state.selected.map((key,i)=>[key,values[i]])), cache=new Map();
            const hits=rows.filter(r=>!r.legacyGroup && r[basis]>0 &&
              evaluateOffer(r,scores,cache).score>=r[basis]);
            return [hits.length,new Set(hits.map(bonusKey)).size];
          });
        }""", basis)

    def verify(basis):
        expect = reference(basis)
        assert metrics() == [list(pair) for pair in zip(*expect)], (metrics(),expect)

    before = snapshot()
    start()
    assert ev('simTotal.valueAsNumber===230 && simSplit.textContent==="75 + 80 + 75"')
    verify('b')
    # Exercise the actual touch track and thumb, in addition to exact numeric inputs.
    box = page.locator('#simTotal').bounding_box()
    cdp = page.context.new_cdp_session(page)
    for name, pos in [('touchStart',.75),('touchMove',.6),('touchMove',.45),('touchEnd',None)]:
        pts = [] if pos is None else [dict(x=box['x']+box['width']*pos,y=box['y']+box['height']/2)]
        cdp.send('Input.dispatchTouchEvent',dict(type=name,touchPoints=pts))
    cdp.detach()
    paint()
    assert ev('120<simTotal.valueAsNumber && simTotal.valueAsNumber<150')
    tap('#simReset')
    tap('[data-step="1"]')
    assert ev('simTotal.valueAsNumber===231')
    tap('[data-step="-1"]')
    slide('simTotal',250)
    verify('b')
    assert metrics()[0][1] > metrics()[0][0]
    assert ev("document.querySelector('[data-view=added]').getAttribute('aria-pressed')==='true'")
    tap('[data-view=all]')
    assert ev('simResults.children.length===24')
    tap('#simMore')
    assert ev('simResults.children.length===48')
    tap('[data-view=saved]')
    assert ev("simMessage.innerText.includes('В избранное')")
    tap('[data-basis=c]')
    paint()
    verify('c')
    tap('[data-basis=b]')
    tap('#simDetails summary')
    slide('sim-inf',100)
    assert ev("simSplit.textContent==='82 + 87 + 100'")
    for mark in [0,1,100,299,300,269]:
        slide('simTotal',mark)
        assert ev("v=>[...simSubjects.querySelectorAll('input')].reduce((s,i)=>s+i.valueAsNumber,0)===v",mark)
    assert ev("simSplit.textContent==='82 + 87 + 100'")
    tap('#simReset')
    paint()
    assert ev("simSplit.textContent==='75 + 80 + 75'")
    slide('simTotal',170)
    verify('b')
    assert ev("document.querySelector('[data-view=lost]').getAttribute('aria-pressed')==='true'")
    tap('#simBack')
    assert snapshot()==before
    start()
    assert ev('simTotal.valueAsNumber===230 && !simDetails.open')
    page.keyboard.press('Escape')
    assert snapshot()==before
    print('Totals, manual split, caps, reset, paid/budget, losses, pagination and isolation OK')

    # Known small catalog. Include a second city solely via saved programs.
    ev("""()=>{
      citiesList.push({id:'fixture',name:'Тест'});
      state.cities=['fixture'];
      state.selected=['rus','math','inf','phys'];
      state.primary.phys=0;
      const r=(u,p,b,opt={})=>({city:'fixture',_cid:'fixture',u,p,b,s:['rus','math',['inf','phys']],...opt});
      const extra=r('Д','ДВИ',300,{dvi:['Рисунок'],dviMin:[60]});
      state.customUnis=[
        r('А','Уже подходит',230,{c:190}), r('А','Минимум',240,{min:[60,60,90]}),
        r('Б','Граница',245,{c:260}), r('Б','Другой профиль',244),
        r('В','Не хватает предмета',210,{s:['rus','math','lit']}),
        r('Г','Только стоимость',0,{tuition:100000}),
        extra, r('Е','ДВИ не сдан',150,{dvi:['Рисунок']}),
        r('Ж','Без повторного зачёта',241,{s:['rus','inf',['inf','phys']]}),
        r('З','Достижения',255),
        r('И','Из другого города',150,{city:'moskva',_cid:'moskva'})
      ];
      state.dviResults={[dviKey(extra)]:[60]};
      state.uniBonuses={[bonusKey(state.customUnis[9])]:10};
      state.favs=state.customUnis.map(identity);
      cityCache.fixture=[];
      saveState();
    }""")
    before = snapshot()
    start()
    assert metrics()==[[1,1],[1,1]],metrics()
    tap('#simDetails summary')
    slide('sim-inf',90)
    assert metrics()==[[1,6],[1,4]],metrics()
    tap('#simDetails summary')
    tap('[data-view=universities]')
    assert ev("simResults.children.length===3 && simResults.innerText.includes('Граница')")
    tap('[data-view=saved]')
    assert ev("""()=>['Не хватает выбранных ЕГЭ','Нет проходного','Нужны баллы ДВИ','Из другого города',
        'Не хватает 76 баллов','Ровно проходной балл'].every(m=>simResults.innerText.includes(m))"""),ev("simResults.innerText")
    tap('[data-basis=c]')
    paint()
    assert metrics()==[[1,1],[1,1]],metrics()
    assert ev("simResults.innerText.includes('Не хватает 15 баллов')")
    tap('[data-basis=b]')
    tap('#simDetails summary')
    slide('sim-inf',89)
    assert ev("simResults.innerText.includes('Ниже минимума ЕГЭ')")
    slide('sim-phys',100)
    assert metrics()==[[1,7],[1,5]],metrics()
    tap('#simBack')
    assert snapshot()==before
    print('Exact thresholds, alternatives, unique subjects, minimums, bonuses, DVI, saved cities and new schools OK')

    ev("()=>{localStorage.clear()}")
    page.reload()
    tap('#navUnis')
    page.wait_for_function('cityCache.kazan && supplement.kazan')
    ev("""()=>{state.primary={math:17,rus:41,inf:19,phys:0,chem:0};
       state.selected=Object.keys(state.primary);saveState();renderUnis(true)}""")
    tap('#cityOptions summary')
    tap('#btnAllRussia')
    page.wait_for_function("allRussia && !allRussiaLoading && citiesList.every(c=>cityCache[c.id])",timeout=30000)
    start()
    for basis in ['b','c']:
        tap('[data-basis='+basis+']')
        slide('simTotal',345 if basis=='b' else 370)
        verify(basis)
    tap('#simDetails summary')
    for width in [320,360,390,412]:
        page.set_viewport_size({'width':width,'height':800})
        for theme in ['light','dark','amoled']:
            ev("theme=>{state.theme=theme;applyLook()}",theme)
            assert ev("""()=>[simulator,simBody,simTabs,simSubjects,...simResults.children].every(
                e=>e.scrollWidth<=e.clientWidth+1)"""),(width,theme)
    tap('#simBack')
    page.context.set_offline(True)
    page.goto('http://localhost:8766/?offline=simulator')
    page.wait_for_function("typeof renderUnis==='function' && cityCache.kazan && supplement.kazan")
    start()
    slide('simTotal',260)
    verify('b')
    assert not errors, errors
    print('Nationwide catalog, five subjects, 12 mobile layouts and offline reopening OK')
