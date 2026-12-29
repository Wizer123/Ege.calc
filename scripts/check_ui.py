"""Mobile UI 2.2 regression tests. Run with the same server as check_mobile.py."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    page = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page.set_default_timeout(3500)
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(os.getenv("EGE_URL","http://localhost:8766/"))
    ev = page.evaluate
    tap = page.tap
    ev("()=>{switchScreen('Home');state.primary.inf=21;saveState()}")
    tap('#gear')
    tap('#editHome')
    tap('[data-block=studyPanel]')
    tap('[data-id=upcoming] .grip')
    tap('#positions button[data-at=overview]')
    assert ev('upcoming.nextElementSibling===overview')
    page.locator('[data-id=homeAwards] .grip').scroll_into_view_if_needed()
    source = page.locator('[data-id=homeAwards] .grip').bounding_box()
    dest = page.locator('[data-id=upcoming] .grip').bounding_box()
    cdp = page.context.new_cdp_session(page)
    for event, box in [('touchStart',source),('touchMove',dest),('touchEnd',None)]:
        pts = [dict(x=box['x']+16,y=box['y']+22)] if box else []
        cdp.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=pts))
    page.wait_for_function('homeAwards.nextElementSibling===upcoming')
    cdp.detach()
    tap = page.click
    page.reload()
    page.wait_for_function("document.getAnimations().every(a=>a.playState!=='running')")
    assert ev('homeAwards.nextElementSibling===upcoming && studyPanel.hidden && state.primary.inf===21')
    tap('#gear')
    tap('#editHome')
    tap('#showBlocks')
    tap('#homePrefs .square')
    tap('[data-page=style]')
    assert ev("document.documentElement.classList.contains('useRing')")
    tap('[data-score-mode=pair]')
    tap('[data-density=normal]')
    tap('[data-theme=amoled]')
    page.reload()
    page.wait_for_function("document.getAnimations().every(a=>a.playState!=='running')")
    assert ev("document.documentElement.matches('.amoled.roomy')&&!studyPanel.hidden")
    assert ev("state.scoreMode==='pair' && !document.documentElement.classList.contains('useRing')")
    tap('.hero')
    assert page.locator('#goal').is_visible()
    tap('#chooseSubjects')
    assert page.locator('#subjGrid').is_visible()
    tap('#pickBtnText')
    ev("()=>{setActiveSubj('inf');state.target=getTotalUserScore()-getSec('inf')+100;onSliderInput(29)}")
    assert page.locator('#feedback').is_visible()
    assert ev("ringVal.textContent==='100' && pbLabel.textContent.startsWith('29')")
    tap('#gear')
    tap('[data-page=style]')
    tap('[data-score-mode=ring]')
    tap('#prefs .square')
    tap('#prefs .square')
    assert ev("state.primary.inf===29 && ringVal.textContent==='100' && scoreArc.style.strokeDashoffset==='0'")
    tap('#tasksToggleBtn')
    tap('#tasksGrid button:first-child')
    assert ev("state.primary.inf===1")
    for w in [320,360,390,412]:
        page.set_viewport_size(dict(width=w,height=760))
        for theme in ['light','dark','system','amoled']:
            for density in ['normal','compact']:
                ev("([theme,density])=>{Object.assign(state,{theme,density});applyLook();openSettings()}",[theme,density])
                for section in ['','style','profile','data','about','cloud']:
                    assert ev("key=>{settingsPage(key);return prefs.scrollWidth<=prefs.clientWidth}",section),(w,theme,density,section)
                ev("()=>{prefs.close();homePrefs.showModal()}")
                assert ev("homePrefs.scrollWidth<=homePrefs.clientWidth")
                ev("homePrefs.close()")
                for screen in ['Calc','Home','Unis','Mocks']:
                    assert ev("s=>{switchScreen(s);return document.documentElement.scrollWidth<=innerWidth}",screen),(w,theme,density,screen)
    assert not errors,errors
    print('Touch reorder, persistence, profile, calculator and 128 screen layouts OK')
