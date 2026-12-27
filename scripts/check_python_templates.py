"""Check only bundled Python examples on a local development server."""
import os
import re
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

src=(Path(__file__).resolve().parents[1]/'python-templates.js').read_text()
examples=re.findall(r'code:`([^`]+)`',src)
assert len(examples)==14
url='http://localhost:8766/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p=b.new_page(viewport=dict(width=360,height=800),has_touch=True,is_mobile=True,locale='ru-RU')
    p.set_default_timeout(7000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    tap,ev=p.tap,p.evaluate
    p.goto(url)
    p.wait_for_function('!!navigator.serviceWorker.controller')
    ev("""()=>{
        state.taskNotes={'inf.14':{note:'Моя запись',code:'print(42)',updated:1}};
        saveState();
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async code=>window.copied=code}});
    }""")
    tap('#openDiary')
    p.select_option('#diaryFilter','math')
    assert not p.locator('[data-python]').count()
    p.select_option('#diaryFilter','inf')
    tap('[data-python]')
    assert p.locator('[data-example]').count()==len(examples)
    for i,code in enumerate(examples):
        tap(f'[data-example="{i}"]')
        assert p.text_content('#pythonCode')==code
        output=subprocess.check_output([sys.executable,'-I','-S','-c',code],text=True,timeout=5)
        assert p.text_content('#pythonBody details pre')==output.strip(),(i,output)
        tap('#pythonCopy')
        assert ev('window.copied')==code
        p.keyboard.press('Escape')
    for w in (320,390,412):
        p.set_viewport_size(dict(width=w,height=800))
        for zoom in (100,200):
            ev("z=>document.documentElement.style.fontSize=z+'%'",zoom)
            assert ev("""()=>{
              const fits=()=>pythonBody.scrollWidth<=pythonBody.clientWidth+1;
              for(let i=0;i<14;i++){
                if(!fits())return false;
                pythonBody.querySelectorAll('[data-example]')[i].click();
                if(!fits())return false;
                pythonBack.click();
              }
              return fits();
            }"""),(w,zoom)
    ev("document.documentElement.style.fontSize='100%'")
    tap('#pythonBack')
    if ev("typeof practice!=='undefined'"):
        tap('[data-practice=library]')
        tap('#practice [data-python]')
        tap('#pythonBack')
        tap('#practiceBack')
    tap('#diaryClose')
    ev("diary.open('log','inf',21)")
    tap('[data-python="21"]')
    assert p.input_value('#pythonNumber')=='19' and p.locator('[data-example]').count()==2
    tap('#pythonBack')
    tap('#diaryClose')
    p.context.set_offline(True)
    p.goto(url+'?section=python&task=14')
    tap('[data-example="9"]')
    assert 'printable[:19]' in p.text_content('#pythonCode')
    assert ev("state.taskNotes['inf.14'].code==='print(42)' && !state.cards")
    assert not errors,errors
    print('14 Python examples, reference outputs, copy, mobile, notes, offline deep link OK')
    b.close()
