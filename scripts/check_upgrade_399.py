"""Exercise the built-in updater from a clean 3.9.8 checkout supplied as argv[1]."""
import os
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from bench_399 import Server, Static


def check(p, server):
    root = f'http://127.0.0.1:{server.server_port}/'
    errors = []
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda dialog:dialog.accept())
    p.set_default_timeout(15000)
    p.goto(root)
    ev,tap = p.evaluate,p.tap
    assert '3.9.8' in p.title()
    p.wait_for_function('!!navigator.serviceWorker.controller')
    ev("""()=>{
      state.primary.inf=16;
      state.target=251;
      state.singleMocks=[{s:'inf',id:1,v:56,d:'01.12'}];
      state.theme='amoled';
      saveState();
      trainer.open(5,200);
    }""")
    tap('#trainerStar')
    p.fill('#trainerForm input',ev("String(infoBank.get('5.200').answer[0])"))
    tap('#trainerCheck')
    tap('#trainerPython')
    p.fill('#pyCode','print(398)')
    tap('#pyShelf')
    tap('#pyStore')
    tap('#pyLibraryClose')
    p.fill('#pyCode','print(399)')
    tap('#pyHide')
    tap('#trainerBack')
    tap('[data-action=papers]')
    p.select_option('#paperNumber','199')
    tap('[data-ex=free]')
    tap('[data-ex=start]')
    p.fill('#paperForm input','77')
    tap('[data-ex=submit]')
    tap('[data-ex=finish]')
    tap('[data-ex=setup]')
    p.select_option('#paperNumber','300')
    tap('[data-ex=free]')
    tap('[data-ex=start]')
    p.fill('#paperForm input','12345')
    tap('[data-ex=flag]')
    tap('#trainerBack')
    tap('#trainerClose')
    snapshot = "()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('ege.calc.trainer.')))"
    before = ev(snapshot)
    assert ev("JSON.parse(localStorage['ege.calc.trainer.v1'])['5.200'].tries===1")
    assert ev("!!JSON.parse(localStorage['ege.calc.trainer.v1.papers']).history['199']")
    assert ev("JSON.parse(localStorage['ege.calc.trainer.v1.solutions.v1'])[0].code==='print(398)'")

    server.directory = Path(__file__).resolve().parents[1]
    tap('#gear')
    tap('[data-page=about]')
    tap('#checkRelease')
    p.wait_for_selector('#updateNotice')
    with p.expect_navigation():
        tap('#installRelease')
    assert '3.9.9' in p.title()
    p.wait_for_function("""async()=> (await caches.keys()).includes('ege-calc-v39901')
        && !(await caches.keys()).includes('ege-calc-v39801')""")
    p.context.set_offline(True)
    p.reload()
    assert '3.9.9' in p.title()
    assert before==ev(snapshot)
    assert ev("state.primary.inf===16 && state.target===251 && state.singleMocks[0].v===56 && state.theme==='amoled'")
    ev('trainer.open()')
    tap('[data-action=papers]')
    assert p.get_attribute('.trainProblem','data-task-id')=='1.300'
    assert p.input_value('#paperForm input')=='12345'
    assert ev("JSON.parse(localStorage['ege.calc.trainer.v1.papers']).running.flags.includes(1)")
    p.goto(root+'?section=trainer&task=5&variant=200')
    assert p.get_attribute('#trainerStar','aria-pressed')=='true'
    tap('#trainerPython')
    assert p.input_value('#pyCode')=='print(399)'
    tap('#pyShelf')
    tap('[data-solution]')
    assert p.input_value('#pyCode')=='print(398)'
    assert not errors,errors
    print('3.9.8 -> 3.9.9 via update UI, new offline cache, scores, attempts, theme, star, exam and Python data OK')


if __name__=='__main__':
    with Server(('127.0.0.1',0),Static) as server, sync_playwright() as pw:
        server.directory = Path(sys.argv[1]).resolve(strict=True)
        server.loads = []
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        try:
            check(browser.new_page(viewport=dict(width=360,height=800),is_mobile=True,has_touch=True),server)
        finally:
            browser.close()
            server.shutdown()
