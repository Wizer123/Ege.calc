"""Offline reload and matching order in an isolated browser context."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width': 320,'height': 720},is_mobile=True,has_touch=True)
    errors = []
    page.on('pageerror',lambda exc: errors.append(str(exc)))
    page.goto('http://localhost:8766/')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.tap('#navUnis')
    page.wait_for_function('cityCache.kazan && supplement.kazan')
    page.evaluate("""()=>{
      state.primary={math:17,rus:43,inf:29};
      renderUnis(true);
    }""")
    page.tap('#btnSortPass')
    for mode in ['', 'b', 'c']:
        page.tap(f'[data-fund="{mode}"]')
        values = page.evaluate("""()=>{
          const scores=new Map(state.selected.map(k=>[k,getSec(k)]));
          return displayed.map(r=>{
            const score=evaluateOffer(r,scores,new Map()).score;
            const cuts=funding?[r[funding]]:[r.b,r.c];
            return Math.max(0,...cuts.filter(x=>x && x<=score))
          })
        }""")
        assert values==sorted(values,reverse=True) and values[0]>0
    page.tap('#gear')
    assert page.evaluate("""()=>[...document.querySelectorAll('#settingsMenu .tile')].every(t=>{
      const a=t.getBoundingClientRect(),b=t.firstElementChild.getBoundingClientRect();
      return Math.abs(a.left+a.right-b.left-b.right)<1 && Math.abs(a.top+a.bottom-b.top-b.bottom)<1
    })""")
    page.context.set_offline(True)
    page.goto('http://localhost:8766/?offline=1')
    page.wait_for_function("typeof renderUnis==='function' && cityCache.kazan && supplement.kazan",timeout=6000)
    assert '2.4.1' in page.title() and not errors,errors
    print('Offline navigation, catalog, icons and sorting OK')
