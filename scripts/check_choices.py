"""Mobile selection, nested dialogs and keyboard interaction on a local server."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    for width, height in ((320,720), (390,720), (390,844)):
        page = browser.new_page(viewport=dict(width=width,height=height),is_mobile=True,has_touch=True)
        page.set_default_timeout(6500)
        errors = []
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto("http://localhost:8766/")
        ev = page.evaluate
        tap = page.tap
        sheet = page.locator('#choiceSheet')
        rows = sheet.locator('[aria-pressed]')

        def show(selector):
            tap(selector)
            sheet.wait_for(state="visible")
            assert ev("""()=>{
              const d=choiceSheet, box=d.getBoundingClientRect();
              return d.matches(':modal') && d.scrollWidth<=d.clientWidth+1 &&
                box.left>=0 && box.right<=innerWidth+1 && box.height<=innerHeight*.73 &&
                d.querySelectorAll('[aria-pressed=true]').length===1 &&
                [...d.querySelectorAll('[aria-pressed]')].every(row=>row.offsetHeight>=44)
            }""")

        def pick(name):
            sheet.get_by_role('button',name=name,exact=True).tap()
            sheet.wait_for(state="hidden")

        ev("""()=>{
          window.actions=[];
          for (const key of ['input','change']) document.addEventListener(key,e=>{
            if(e.target.id==='homeSubject')actions.push(key)
          },true)
        }""")
        show('#homeSubject')
        pick('Информатика')
        assert ev("homeSubject.value==='inf' && actions.join()==='input,change'")
        show('#homeSubject')
        pick('Информатика')
        assert ev("actions.length===2")
        tap('#navMocks')
        tap('#tabMockSingle')
        show('#singleMockSubjInput')
        assert rows.count()>=11
        pick('Литература')
        assert ev("singleMockSubjInput.value==='lit'")
        show('#singleMockSubjInput')
        if height==844:
            assert ev("choiceSheet.lastElementChild.scrollHeight<=choiceSheet.lastElementChild.clientHeight")
        else:
            assert ev("choiceSheet.lastElementChild.scrollTop>0")
        page.touchscreen.tap(10,30)
        assert not sheet.is_visible()
        show('#timerGrid select')
        pick('19 июня')
        assert ev("state.examDays.inf===19")
        tap('#openBook')
        show('#bookPeriod')
        pick('7 дней')
        assert ev("bookPeriod.value==='7' && bookPeriod.closest('dialog').open")
        show('#bookPeriod')
        page.keyboard.press("Escape")
        sheet.wait_for(state="hidden")
        assert ev("bookPeriod.closest('dialog').open && bookPeriod.value==='7'")
        tap('#closeBook')
        page.reload()
        page.wait_for_function("state.examDays.inf===19")
        tap('#navHome')
        ev("document.documentElement.classList.add('light')")
        page.locator('#homeSubject').focus()
        page.keyboard.press('Enter')
        page.keyboard.press('Home')
        page.keyboard.press('Enter')
        assert ev("!choiceSheet.open && homeSubject.selectedIndex===0")
        assert not errors,errors
        print(width,height, "Home, date, journal, all subjects, overlay, scroll, persistence, keyboard OK")
        page.close()

    page = browser.new_page()
    page.goto("http://localhost:8766/")
    page.click('#homeSubject')
    page.locator('#choiceSheet[open]').wait_for(timeout=5000)
    page.click('#choiceSheet header button')
    assert not page.is_visible('#choiceSheet')
    browser.close()
