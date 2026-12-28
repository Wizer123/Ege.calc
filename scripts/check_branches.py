from playwright.sync_api import sync_playwright
from branches import load
import os

data = load()
rows = [r for c in data.values() for r in c["rows"]]
assert len(data) == 21 and len(rows) == len({r["source"] for r in rows}) == 94
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    for width in (320, 390):
        page = browser.new_page(viewport={"width":width,"height":800}, is_mobile=True, has_touch=True)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto("http://localhost:8766/")
        page.tap("#navUnis")
        page.wait_for_function("cityCache.kazan && supplement.kazan")
        ev = page.evaluate
        assert ev("""()=>{
          const records=Object.keys(branches26).flatMap(id=>expanded(id,cityCache[id]));
          const archive=Object.keys(archive26).flatMap(id=>expanded(id,cityCache[id]));
          return citiesList.length>=250 && new Set(citiesList.map(c=>c.name.toLowerCase().replaceAll('ё','е'))).size===citiesList.length &&
            archive.length===197 && new Set(archive.map(identity)).size===197 &&
            archive.every(r=>!r.b && !r.c && (r.places||r.paidSeats) && r.s.flat().every(s=>Object.hasOwn(SUBJECTS,s))
              && admissionLink(r).includes('prohodnoi.ru') && facts(r).includes('не подтверждён')) &&
            records.filter(r=>r.dvi).length===14 && records.length===94 && new Set(records.map(identity)).size===94 &&
            records.every(r=>r.s.flat().every(s=>Object.hasOwn(SUBJECTS,s)) &&
              !admissionLink(r).includes('postupashkin') && facts(r).includes('28.12.2026'))
        }""")
        ev("""async()=>{
          state.cities=['elabuga','leninogorsk','ahtubinsk'];
          state.selected=['rus','math','inf'];state.primary={rus:50,math:32,inf:29};
          saveState();renderCityChips();await loadSelectedCities();
          uniSearch.value='09.03.03';renderUnis(true)
        }""")
        page.tap("#btnSortPass")
        assert ev("displayed.some(r=>r.b===173&&r.tuition===211704&&r.places===20)")
        ev("openProgram(displayed.findIndex(r=>r.b===173))")
        assert ev("program.innerText.includes('28.12.2026') && program.querySelectorAll('a[href*=kpfu]').length>=2")
        assert ev("program.scrollWidth<=program.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth")
        assert ev("""()=>{
          const d=expanded('ishim',cityCache.ishim)[0];
          const p=expanded('elabuga',cityCache.elabuga).find(r=>r.b===173);
          const scores=new Map([['rus',90],['math',90],['inf',45],['soc',90]]);
          return evaluateOffer(d,scores,new Map(),[]).score===null &&
            evaluateOffer(p,scores,new Map()).score===null &&
            evaluateOffer(p,scores.set('inf',46),new Map()).score===226
        }""")
        ev("""()=>{
          program.close();
          state.cities=['archive-2066'];
          uniSearch.value='';renderCityChips();renderUnis(true)
        }""")
        assert ev("displayed.some(r=>r.places===9) && displayed.every(r=>!r.b && !r.c)")
        assert 'Проходной не подтверждён' in page.inner_text('#uniList')
        assert ev("document.documentElement.scrollWidth<=innerWidth")
        ev("""async()=>{
          state.cities=['ekaterinburg'];renderCityChips();await loadSelectedCities();
          uniSearch.value='УрФУ 09.03.04';renderUnis(true)
        }""")
        assert ev("""()=>{
          const rows=expanded('ekaterinburg',cityCache.ekaterinburg).filter(plan2027);
          return rows.length===4 && rows.every(r=>!plan2027({...r,format:1}) && !plan2027({...r,l:'other'}))
        }""")
        ev("openProgram(displayed.findIndex(r=>plan2027(r)))")
        assert ev("program.innerText.includes('приём 2027') && program.innerText.includes('272') && program.innerText.includes('130')")
        assert ev("program.scrollWidth<=program.clientWidth+1")
        assert not errors,errors
        page.close()
    browser.close()
    print("291 new records, subject choices, minimum scores, DVI, sources, 320/390 px OK")
