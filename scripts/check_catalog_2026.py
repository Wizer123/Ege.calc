"""Local admissions regression checks. Run with a static server on port 8766."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width': 360, 'height': 820}, is_mobile=True, has_touch=True, locale='ru-RU')
    page.set_default_timeout(12000)
    ev, tap = page.evaluate, page.tap
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://localhost:8766/')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    tap('#navUnis')
    page.wait_for_function('cityCache.kazan && supplement.kazan')
    ev("""async()=>{
      state.cities=['ufa','birsk','sterlitamak','kumertau','ishimbay','sibay','neftekamsk','kazan','moskva'];
      state.selected=['rus','math','inf'];
      state.primary={rus:50,math:32,inf:29};
      state.idPts=0;
      saveState();renderCityChips();await loadSelectedCities();
    }""")
    assert ev("""()=>{
      const rows=programsForCities(state.cities).filter(r=>r.registry==='uust');
      return rows.length===282 && new Set(rows.map(identity)).size===282 &&
        rows.filter(r=>r.s.length).length===270 && rows.every(r=>{
          if(!r.s.length)return evaluateOffer(r,new Map(),new Map()).score===null;
          return !examLine(r).match(/undefined|object Object/) && r.s.length+(r.dvi?.length||0)===3 &&
            r.s.every((s,i)=>[s].flat().every(k=>Object.hasOwn(SUBJECTS,k) &&
              Number.isInteger(Array.isArray(s)?r.min[i][k]:r.min[i])));
        });
    }""")
    def search(query):
        ev('q=>{uniSearch.value=q;renderUnis(true)}', query)

    search('УУНиТ Уфа 09.03.04')
    assert ev("""()=>{
        const r=displayed[0];
        const value=(inf,phys)=>evaluateOffer(r,new Map([['inf',inf],['math',90],['rus',90],['phys',phys]]),new Map()).score;
        return displayed.length===1 && r.b===266 && r.c===211 && r.tuition===179300 &&
          r.places===59 && r.paidSeats===15 && r.history[2025][0]===253 &&
          value(45,40)===null && value(45,41)===221 && value(46,41)===226;
    }""")
    tap('.uni-foot button')
    assert ev("program.innerText.includes('≥ 46') && program.querySelectorAll('.intakeSources a').length===5")
    for w in [320,360,390,412]:
        page.set_viewport_size({'width': w,'height': 820})
        assert ev("program.scrollWidth<=program.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth")
    tap('#dismiss')
    tap('.fav-btn')
    search('КФУ 09.03.03')
    assert ev("displayed.length===1 && displayed[0].b===253 && displayed[0].c===140 && !displayed[0].s.flat().includes('soc')")
    search('КФУ 10.03.01')
    assert ev("displayed.length===2 && displayed.map(r=>r.b).sort().join(',')==='232,263'")
    search('ПОЛИТЕХ 09.03.03')
    assert ev("""displayed.some(r=>r.b===241 && r.history[2025][0]===224 && !r.format)
        && displayed.some(r=>r.format===2 && r.b===282 && r.history[2025][0]===280)""")
    search('МИСИС 09.00.00')
    assert ev("displayed.length===1 && displayed[0].b===289 && displayed[0].history[2024][0]===287")
    search('УУНиТ Ишимбай 09.03.03')
    assert ev("displayed.some(r=>r.b===144 && r.format===0 && r.c===161)")
    page.context.set_offline(True)
    page.reload()
    page.wait_for_function('cityCache.ufa && cityCache.birsk && supplement.ufa')
    tap('#btnOnlyFav')
    assert ev("displayed.length===1 && displayed[0].b===266 && displayed[0]._cid==='ufa'")
    assert not errors,errors
    print('Official scores, campus, form, alternative minima, source links, mobile and offline favorites OK')
    browser.close()
