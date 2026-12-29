"""2.8 mobile comparison, real regional data and saved programmes. Use a local test profile."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('EGE_URL','http://localhost:8766/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width':390,'height':844},device_scale_factor=2,
                            locale='ru-RU',has_touch=True,is_mobile=True,reduced_motion='reduce')
    page.set_default_timeout(6000)
    errors, requests = [], []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: requests.append(r.url))
    ev, tap, wait = page.evaluate, page.tap, page.wait_for_function

    def shot(name):
        if os.getenv('EGE_PREVIEW'):
            page.screenshot(path=Path(os.environ['EGE_PREVIEW']) / ('ege-2.8-'+name+'.png'),animations='disabled')

    page.goto(url)
    ev("""()=>{
      localStorage.setItem('ege.calc.homeOrder',JSON.stringify(['upcoming','overview','studyPanel','homeTrend','homeAwards']));
      Object.assign(state,{screen:'Home',theme:'amoled',accent:4,target:300,
        selected:['rus','math','inf'],primary:{rus:46,math:26,inf:26},idPts:6});
      saveState();
    }""")
    page.reload()
    assert ev('upcoming.nextElementSibling===overview && homeAwards.nextElementSibling===homeUnis')
    assert not any('paid.json' in r for r in requests)
    ev("""async()=>{
      await ensureCatalog();
      const cities=['sankt-peterburg','moskva','perm','nizhniy-novgorod'];
      await Promise.all(cities.map(fetchOneCity));
      const rows=programsForCities(cities);
      const find=(reg,p)=>rows.find(r=>r.registry===reg && r.p.startsWith(p));
      const entries=[find('hseSpb','Программирование'),find('hse','Программная инженерия'),
        find('hseNn','Компьютерные науки и технологии (09'),find('hsePerm','Разработка информационных систем для бизнеса (09'),
        find('itmo','Программная инженерия')];
      const keys=entries.map(identity);
      state.favs=keys.slice().reverse();
      state.favPriorities=Object.fromEntries(keys.map((k,i)=>[k,i+1]));
      state.applicationStages={[keys[0]]:1,[keys[1]]:2};
      entries.slice(0,3).forEach(compareToggle);
      saveState();
      await renderHomeUnis();
    }""")
    assert ev("""()=>{
      const rows=programsForCities(Object.keys(regionalHse)).filter(r=>r.registry?.startsWith('hse'));
      const game=rows.find(r=>r.p.startsWith('Программирование'));
      return rows.length===45 && new Set(rows.map(identity)).size===45 &&
        rows.every(r=>r.min.length===r.s.length && r.s.flat().every(s=>Object.hasOwn(SUBJECTS,s))
          && r.min.every(n=>n>0 && n<=100) && r.source.startsWith('https://') && !r.legacyGroup) &&
        game.b===286 && game.c===250 && game.history[2025][0]===284 && game.tuition===510000 &&
        game.paidSeats===40 && game.places===20 && game.dorm &&
        evaluateOffer(game,new Map([['inf',69],['math',100],['rus',100]]),new Map()).score===null &&
        homeUnis.querySelectorAll('.savedRow').length===3 && !homeUnis.innerText.includes('Пермь');
    }"""),errors
    assert ev("""()=>{
      const graph=scoreHistory({2024:[190,140],2026:[285,null]});
      return !graph.includes('<line ') && graph.match(/<circle /g).length===2 &&
        !scoreHistory({2025:[null,210],2026:[233,null]}) &&
        scoreGap(null,240)==='—' && scoreGap(280,null)==='—' && scoreGap(240,240).includes('>0<');
    }""")
    tap('#gear')
    tap('#editHome')
    tap('[data-id=homeUnis] .grip')
    tap('#positions button[data-at=upcoming]')
    shot('06-settings')
    tap('#homePrefs .square')
    ev("()=>{prefs.close();scrollTo(0,0)}")
    page.reload()
    wait('compared.size===3 && !!homeUnis.firstElementChild')
    assert ev('homeUnis.nextElementSibling===upcoming')
    shot('01-home')
    tap('#allSaved')
    wait('savedList.querySelectorAll("[data-saved]").length===5')
    shot('02-saved')
    page.select_option('#savedList [data-status="1"]','1')
    assert ev('stageOf(savedKeys()[1])===1')
    tap('#savedList [data-add="3"]')
    tap('#savedList [data-add="4"]')
    assert ev('compared.size===5')
    tap('#savedCompare')
    assert ev("shortlist.querySelectorAll('[data-jump]').length===5 && shortlist.innerText.includes('510 000')")
    shot('03-compare')
    page.select_option('#compareTerm','5')
    assert ev("shortlist.innerText.includes('2 550 000') && shortlist.innerText.includes('4 900 000')")
    tap('#onlyDifferences')
    assert ev("!shortlist.innerText.includes('Мой балл') && shortlist.innerText.includes('Бюджет')")
    tap('#onlyDifferences')
    assert ev("shortlist.innerText.includes('Мой балл')")
    page.select_option('#compareTerm','4')
    # Simulate a real touch pan separately from the step buttons.
    cdp = page.context.new_cdp_session(page)
    rect = page.locator('#shortlist').bounding_box()
    for i in range(9):
        point = {'x':rect['x']+rect['width']-20-i*18,'y':rect['y']+155}
        cdp.send('Input.dispatchTouchEvent',{'type':'touchMove' if i else 'touchStart','touchPoints':[point]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    cdp.detach()
    wait('shortlist.scrollLeft>60')
    ev('''async()=>{await new Promise(resolve=>{
      let old=-1,frames=0;
      function stable(){
        frames=shortlist.scrollLeft===old?frames+1:0;
        old=shortlist.scrollLeft;
        if(frames>=4)resolve();else requestAnimationFrame(stable);
      }
      stable();
    })}''')
    ev("shortlist.scrollTo({left:0,behavior:'instant'})")
    wait('shortlist.scrollLeft<2')
    tap('#matrixNav button:last-child')
    wait('shortlist.scrollLeft>60')
    assert ev('shortlist.querySelector("th").getBoundingClientRect().left<55')
    tap('#matrixNav button:first-child')
    wait('shortlist.scrollLeft<2')
    page.select_option('#compareYear','2025')
    assert ev("!shortlist.innerText.includes('510 000') && !shortlist.querySelector('.gap') && shortlist.innerText.includes('284')")
    assert not page.locator('#compareTerm').is_visible()
    wait('shortlist.scrollLeft<2')
    shot('04-archive')
    page.select_option('#compareYear','2024')
    assert ev("shortlist.innerText.includes('296') && !shortlist.innerText.includes('510 000')")
    page.select_option('#compareYear','2026')
    tap('#shortlist [data-jump="0"]')
    assert ev('comparison.scrollTop>160')
    tap('#closeCompare')
    tap('#savedList [data-saved="0"]')
    assert ev('program.querySelectorAll(".historyPlot line").length===2')
    shot('05-history')
    tap('#dismiss')
    tap('#savedList [data-saved="2"]')
    assert ev('program.querySelectorAll(".historyPlot line").length===3')
    shot('08-three-years')
    tap('#dismiss')
    tap('#savedCompare')
    ev("()=>{state.theme='light';applyLook()}")
    tap('#onlyDifferences')
    shot('07-differences')
    tap('#onlyDifferences')
    for w in [320,360,390,412,768]:
        page.set_viewport_size({'width':w,'height':780})
        for theme in ['light','dark','amoled']:
            ev('theme=>{state.theme=theme;applyLook()}',theme)
            assert ev("""[comparison,savedList,homeUnis,document.documentElement].every(el=>el.scrollWidth<=el.clientWidth+1)
              && shortlist.scrollWidth>shortlist.clientWidth"""),(w,theme,errors)
    tap('#closeCompare')
    tap('#closeSaved')
    ev("()=>{homePrefs.showModal()}")
    tap('[data-block=homeUnis]')
    assert ev('homeUnis.hidden')
    requests.clear()
    page.reload()
    assert ev("homeUnis.hidden && state.favs.length===5 && stageOf(savedKeys()[1])===1")
    assert not any('paid.json' in r for r in requests)
    ev("()=>{homePrefs.showModal()}")
    tap('[data-block=homeUnis]')
    wait('!homeUnis.hidden && !!homeUnis.firstElementChild')
    assert not any('russia.json' in r for r in requests)
    ev('homePrefs.close()')
    tap('#homeUnis [data-saved="0"]')
    page.wait_for_selector('#program[open]')
    page.select_option('#uniBonus','10')
    tap('#dismiss')
    wait('homeUnis.querySelector(".gap").textContent==="+2"')
    ev('''()=>{
      const u={city:'kazan',u:'<i>Свой университет</i>',p:'Мой профиль',b:240,c:180,s:['math','inf','rus']};
      state.customUnis.push(u);
      const old='kzn|'+u.u+'|'+u.p;
      state.favs=[old];
      state.applicationStages={[old]:2};
      saveState();
    }''')
    page.reload()
    wait('homeUnis.querySelector(".savedRow")')
    assert ev('homeUnis.textContent.includes("<i>") && !homeUnis.querySelector("i") && stageOf(savedKeys()[0])===2')
    ev('toggleFav(savedKeys()[0])')
    page.reload()
    assert ev('state.favs.length===0 && homeUnis.childElementCount===0')
    # Keep temporarily unavailable choices when changing a different programme.
    other=browser.new_page(viewport={'width':360,'height':800},has_touch=True,is_mobile=True,service_workers='block')
    other.on('pageerror',lambda e: errors.append(str(e)))
    other.set_default_timeout(6000)
    other.goto(url)
    other.evaluate('''async()=>{
        await ensureCatalog();await fetchOneCity('perm');
        const p=expanded('perm',cityCache.perm).find(r=>r.registry==='hsePerm');
        const q=expanded('kazan',cityCache.kazan).find(r=>r.registry==='kfu');
        state.comparisonKeys=[identity(p),identity(q)];
        state.screen='Unis'; saveState();
    }''')
    other.route('**/data/perm.json',lambda route:route.abort())
    other.reload()
    other.wait_for_function('compared.size===1')
    other.tap('#showCompare')
    other.wait_for_selector('#retryCompare')
    other.tap('[data-drop]')
    assert other.evaluate("state.comparisonKeys.length===1 && state.comparisonKeys[0].startsWith('perm|')")
    other.unroute('**/data/perm.json')
    other.tap('#retryCompare')
    other.wait_for_selector('#shortlist [data-jump]')
    assert other.evaluate('compared.size===1 && shortlist.innerText.includes("Пермь")')
    other.close()
    assert not errors,errors
    print('Regional data, chart gaps, saved list, order migration, 5-way comparison, themes and widths OK')
    browser.close()
