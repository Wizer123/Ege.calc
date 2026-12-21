"""Application list and mock comparisons in an isolated browser."""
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
    ev("()=>{uniSearch.value='кфу 09.03.04';renderUnis(true)}")
    assert ev("displayed.length===5 && uniList.querySelector('.ruleLink').href.includes('admissions.kpfu.ru')")
    tap('.fav-btn')
    tap('#btnOnlyFav')
    assert ev("document.querySelector('[data-stage]').value==='0'")
    for stage in ['1','2']:
        page.select_option('[data-stage]',stage)
        assert not ev('program.open')
    page.reload()
    page.wait_for_function('cityCache.kazan && supplement.kazan')
    tap('#btnOnlyFav')
    assert ev("document.querySelector('[data-stage]').value==='2'")
    page.select_option('#stageFilter','1')
    assert ev('!displayed.length')
    page.select_option('#stageFilter','2')
    assert ev('displayed.length===1')
    for w in [320,360,390,412]:
        page.set_viewport_size({'width':w,'height':844})
        assert ev('document.documentElement.scrollWidth<=innerWidth')
    tap('.fav-btn')
    assert ev('!Object.keys(state.applicationStages).length')
    ev("""()=>{
      const a={id:1,d:'01.01',scores:{rus:60,math:70},sum:130};
      const b={id:2,d:'02.01',scores:{rus:61,math:71,inf:80},sum:212};
      state.fullMocks=[a,b];renderFullMocks();openComparison([a,b],null);
    }""")
    assert ev("""!compareResult.querySelector('.scoreShift') && !mockList.querySelector('.mock-delta-up') &&
      !mockChartLatest.querySelector('.mock-delta-up') && !buildShareText().includes('+82') &&
      compareResult.querySelectorAll('.diffLine .up23').length===2""")
    ev("""()=>{compareDialog.close();state.fullMocks[1]={id:2,d:'02.01',scores:{math:71,rus:61},sum:132};
      renderFullMocks();openComparison(state.fullMocks,null)}""")
    assert ev("compareResult.querySelector('.scoreShift').innerText.includes('+2') && mockList.querySelector('.mock-delta-up').innerText==='+2'")
    assert not errors,errors
    print('Statuses, filtering, persistence, mixed and identical exam sets OK')
