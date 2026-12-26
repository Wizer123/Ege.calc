"""Long multi-city shortlists, priority order, legacy IDs, and scoped filters."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=2,
                          locale='ru-RU',has_touch=True,is_mobile=True,reduced_motion='reduce')
    page.set_default_timeout(12000)
    ev,tap,wait=page.evaluate,page.tap,page.wait_for_function
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))

    def shot(name):
        if os.getenv('EGE_PREVIEW'):
            page.screenshot(path=Path(os.environ['EGE_PREVIEW'])/(name+'.png'),animations='disabled')

    page.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    ev("""async()=>{
      await ensureCatalog();
      const cities=['moskva','sankt-peterburg','perm'];
      await Promise.all(cities.map(fetchOneCity));
      const rows=programsForCities(cities);
      const entry=(reg,p)=>rows.find(r=>r.registry===reg && r.p.startsWith(p));
      const a=entry('hse','Программная инженерия'), b=entry('itmo','Программная инженерия');
      const chosen=[a,b,entry('hseSpb','Программирование'),entry('hsePerm','Разработка информационных')];
      const favs=[...new Set([...chosen,...rows.filter(r=>r.registry==='hse' || r.registry==='itmo').slice(0,30)].map(identity))];
      Object.assign(state,{screen:'Home',theme:'amoled',accent:4,favs,
        primary:{rus:46,math:26,inf:26},selected:['rus','math','inf'],
        applicationStages:{[favs[0]]:1,[favs[2]]:2},favPriorities:{[favs[0]]:2,[favs[2]]:3}});
      applyLook();chosen.slice(0,2).forEach(compareToggle);saveState();
      await renderHomeUnis();
      uniSearch.value='остальной каталог';stageFilter=1;
    }""")
    expected=ev('state.favs.slice()')
    assert len(expected)>20
    tap('#allSaved')
    wait("!!savedList.querySelector('[data-rank]')")
    assert ev("savedResults.children.length===state.favs.length && savedBody.scrollHeight>savedBody.clientHeight")
    page.fill('#savedQuery','ПРОГРАММНАЯ 09.03.04')
    page.select_option('#savedStage','1')
    assert ev("savedCount.textContent==='1 из '+state.favs.length")
    assert page.locator('.savedItem:visible .savedRow').inner_text().startswith('НИУ ВШЭ')
    page.select_option('.savedItem:visible [data-status]','2')
    assert page.locator('#savedEmpty').is_visible()
    tap('#resetSaved')
    assert ev("savedQuery.value==='' && savedStage.value==='' && savedEmpty.hidden")
    page.fill('#savedQuery','Пермь 09.03.04')
    assert page.locator('.savedItem:visible').count()==1
    page.select_option('.savedItem:visible [data-rank]','1')
    assert ev("state.favPriorities[state.favs[3]]===1 && savedKeys()[0]===state.favs[3]")
    tap('.savedItem:visible [data-add]')
    assert ev('comparisonKeys()[2]===state.favs[3]')
    page.fill('#savedQuery','')
    assert ev("savedResults.querySelector('.savedRow').textContent.includes('Пермь')")
    tap('.savedItem:first-child .savedRow')
    wait('program.open && programTitle.innerText.includes("Разработка информационных систем")')
    tap('#dismiss')
    assert ev("savedResults.querySelector('.savedRow').textContent.includes('Пермь')")
    shot('priorities')
    page.fill('#savedQuery','программная')
    for width in (320,360,390,412,768):
        page.set_viewport_size({'width':width,'height':710})
        for theme in ('light','amoled','dark'):
            ev('theme=>{state.theme=theme;applyLook()}',theme)
            assert ev("""[savedList,savedTools,savedBody,document.documentElement].every(el=>el.scrollWidth<=el.clientWidth+1)
              && savedCompare.getBoundingClientRect().bottom<=innerHeight
              && savedStage.offsetHeight>=44 && savedBody.clientHeight>=200 && savedTools.getBoundingClientRect().bottom<=savedBody.getBoundingClientRect().top+1
              && Array.from(savedResults.querySelectorAll('.savedItem:not([hidden]) select')).every(el=>el.offsetHeight>=44)"""),width
        if width==320:shot('saved-small')
    tap('#savedCompare')
    assert ev("shortlist.querySelectorAll('[data-jump]').length===3")
    tap('#closeCompare')
    assert ev("savedQuery.value==='программная'")
    tap('#closeSaved')
    wait("homeUnis.querySelector('.savedRow').textContent.includes('Пермь')")
    assert ev("uniSearch.value==='остальной каталог' && stageFilter===1 && state.cities.join()==='kazan'")
    assert expected==ev('state.favs')
    page.reload()
    wait("compared.size===3 && homeUnis.querySelector('.savedRow')")
    assert ev("savedKeys()[0]===state.favs[3] && stageOf(state.favs[0])===2")
    tap('#allSaved')
    wait("!!savedList.querySelector('[data-rank]')")
    assert ev("savedQuery.value==='' && savedStage.value===''")
    tap('#closeSaved')
    ev("""()=>{
      const r={city:'kazan',u:'Свой вуз',p:'Учёт и анализ',b:211,s:['math','rus','inf']};
      const key='kzn|'+r.u+'|'+r.p;
      Object.assign(state,{customUnis:[r],favs:[key],applicationStages:{[key]:2},favPriorities:{[key]:3}});
      saveState();
    }""")
    page.reload()
    wait("homeUnis.querySelector('.savedRow')?.textContent.includes('№3')")
    tap('#allSaved')
    page.select_option('[data-rank="0"]','0')
    tap('#closeSaved')
    page.reload()
    wait('!!homeUnis.querySelector(".savedRow")')
    assert ev("savedKeys().length===1 && !Object.values(state.favPriorities).length && stageOf(savedKeys()[0])===2")
    tap('#navUnis')
    tap('#btnOnlyFav')
    assert ev("favPlanPanel.innerText.includes('Подал документы · 1 из 1') && stageFilter===''")
    assert not errors,errors
    print('Long saved list, city and code search, scoped stages, priorities, Kazan aliases and mobile layouts OK')
    browser.close()
