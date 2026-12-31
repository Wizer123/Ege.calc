"""Cold trainer entry and a sparse legacy profile should not enumerate the whole bank."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p = browser.new_page(viewport=dict(width=320,height=720),is_mobile=True,has_touch=True)
    p.set_default_timeout(6000)
    p.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    p.evaluate("""()=>{
      localStorage.setItem('ege.calc.trainer.v1',JSON.stringify({
        '1.1':{result:'right',starred:true,tries:1,wins:1},
        '1.300':{result:'wrong',starred:true},
        '27.299':{result:'right'},
        '01.1':{result:'right'}, '1.301':{result:'right'}, 'x.y':{starred:true}
      }));
      const get=Object.getOwnPropertyDescriptor(infoBank,'entries').get;
      window.scans=0;
      Object.defineProperty(infoBank,'entries',{get(){scans++;return get.call(infoBank)}});
      trainer.open();
    }""")
    assert p.evaluate('scans')==0, 'Trainer home read the full catalog'
    assert '2 из 8100' in p.inner_text('.trainIndexTitle')
    assert p.inner_text('[data-list=starred] b')=='2'
    assert p.inner_text('[data-list=wrong] b')=='1'
    p.tap('[data-difficulty="3"]')
    assert '1 из 2700' in p.inner_text('.trainIndexTitle')
    assert p.inner_text('[data-list=starred] b')=='1'
    p.tap('[data-topic="1"]')
    p.tap('[data-action=variants]')
    assert p.locator('[data-variant]').count()==100
    assert p.evaluate('scans')==0
    p.tap('#trainerBack')
    p.tap('#trainerBack')
    p.tap('[data-action=analytics]')
    assert p.evaluate('scans')==0
    browser.close()
    print('Selective loading, legacy scores, unknown IDs, difficulty and analytics OK')
