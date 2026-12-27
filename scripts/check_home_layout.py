"""Check device-only home layout controls with synthetic data and mobile Chromium."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    page = browser.new_page(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True,
                            reduced_motion="reduce", locale="ru-RU", timezone_id="Asia/Yekaterinburg")
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(5000)
    page.clock.set_fixed_time("2026-12-27T11:00:00Z")
    page.goto(os.getenv("EGE_URL", "http://localhost:8766/"))
    ev, tap = page.evaluate, page.tap

    def settings():
        tap('#gear')
        tap('#editHome')
        assert page.is_visible('#layoutBlocks')

    def leave():
        tap('#homePrefs .square')
        tap('#prefs .square')

    def profile():
        return ev("""JSON.stringify([state.primary,state.preparation,state.lessons,state.singleMocks,
                                     state.weekTasks,state.plans,state.selected])""")

    ev("""()=>{
        const id=Date.now(),today=studyToday();
        state.preparation={'inf.14':{level:3,updated:id}};
        state.singleMocks=[{id,s:'inf',d:'27.12',v:54,mistakes:{
            'inf.14':{reason:'code',note:'Пример',done:false,updated:id}}}];
        state.plans=[{id:crypto.randomUUID(),subject:'math',at:id+86400000,updated:id,lead:-1}];
        state.weekTasks={[crypto.randomUUID()]:{day:today,s:'inf',n:5,note:'',done:false,updated:id}};
        state.lessons={};
        for(const ago of [0,0,1,27])state.lessons[crypto.randomUUID()]={
          s:'inf',day:today-ago,rows:[[14,2,1]],minutes:30,note:'',updated:id};
        if(!validBackup({app:'ege.calc',version:1,state}))throw Error('Invalid test fixture');
        saveState();
        localStorage.setItem('ege.calc.homeOrder','["homePrep","overview","studyPanel"]');
        localStorage.setItem('ege.calc.hiddenHomeBlocks','["studyPanel"]');
    }""")
    original = profile()
    page.reload()
    page.select_option('#homeSubject','inf')
    assert ev("homePrep.nextElementSibling===overview && studyPanel.hidden && !openWeek.hidden")
    assert ev("openActivity.hidden && !homeRepeat.hidden && !homeNext.hidden && !homeMastery.hidden")
    settings()
    tap('[data-layout=prep]')
    assert page.get_by_role("switch", name="Активность").count() == 1
    page.press('[data-prep-row=openActivity]', 'Space')
    for key in ('homeMastery','openDiary','openWeek','homeRepeat','homeNext'):
        tap(f'[data-prep-row={key}]')
    leave()
    assert ev("openActivity.innerText.includes('2 дн.') && !openActivity.hidden")
    tap('#openActivity')
    assert page.is_visible('#diaryHub [data-view=month][aria-pressed=true]')
    tap('#diaryClose')
    page.reload()
    for subject in ('math','inf'):
        page.select_option('#homeSubject', subject)
        assert ev("homeMastery.hidden && openDiary.hidden && openWeek.hidden && homeNext.hidden")
    assert ev("homeRepeat.hidden && !openActivity.hidden && studyPanel.hidden")
    assert profile() == original
    settings()
    tap('[data-block=homePrep]')
    tap('[data-layout=prep]')
    assert page.is_visible('#enablePrep')
    tap('#enablePrep')
    assert ev("!homePrep.hidden && openWeek.hidden && !openActivity.hidden")
    tap('#showPrepRows')
    assert ev("!homeMastery.hidden && !openDiary.hidden && !openWeek.hidden && !homeRepeat.hidden && !homeNext.hidden")
    assert ev("studyPanel.hidden && !openActivity.hidden")
    tap('[data-prep-row=openDiary]')
    tap('[data-layout=blocks]')
    tap('#showBlocks')
    page.press('[data-id=homePrep] .grip','ArrowDown')
    page.keyboard.press('Escape')
    assert page.is_visible('#prefs') and not page.is_visible('#homePrefs')
    tap('#prefs .square')
    page.reload()
    assert ev("overview.nextElementSibling===homePrep && openDiary.hidden && !studyPanel.hidden")
    assert profile() == original
    ev("switchScreen('Mocks')")
    ev("openMockDiary.click()")
    assert page.is_visible('#diaryHub [data-view=log][aria-pressed=true]')
    tap('#diaryClose')
    ev("""()=>{
        switchScreen('Home');
        localStorage.setItem('ege.calc.prepRows','{');
    }""")
    page.reload()
    assert ev("openActivity.hidden && !openDiary.hidden")
    ev("""()=>{
        const original=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(k==='ege.calc.prepRows')throw new DOMException('Storage full','QuotaExceededError');
          return original.call(this,k,v);
        }
    }""")
    settings()
    tap('[data-layout=prep]')
    tap('[data-prep-row=openWeek]')
    ev("renderDashboard()")
    assert ev("openWeek.hidden && blockStatus.innerText.includes('до перезагрузки')")
    page.reload()
    assert ev("!openWeek.hidden") and profile() == original

    settings()
    cases = 0
    for i, width in enumerate((320,360,375,390,412)):
        page.set_viewport_size(dict(width=width, height=640 if width==320 else 820))
        for theme in ('light','dark','amoled','system'):
            for density in ('normal','compact'):
                for zoom in (100,200):
                    failure = ev("""([theme,accent,density,zoom])=>{
                        Object.assign(state,{theme,accent,density});
                        applyLook();
                        document.documentElement.style.fontSize=zoom+'%';
                        for(const tab of homeViews.querySelectorAll('button')){
                            tab.click();
                            const bad=[homePrefs,...homePrefs.querySelectorAll('*')].find(el=>
                              el.clientWidth>0 && el.scrollWidth>el.clientWidth+1);
                            if(bad)return bad.id||bad.tagName;
                            if(homeScroll.clientHeight<96)return 'scroll area';
                            for(const input of homeScroll.querySelectorAll('input')){
                                if(!input.offsetWidth)continue;
                                const box=input.getBoundingClientRect();
                                if(box.right>homeScroll.getBoundingClientRect().right ||
                                   input.closest('label').clientHeight<44)return input.outerHTML;
                            }
                        }
                    }""", [theme,i,density,zoom])
                    assert not failure, (width,theme,density,zoom,failure)
                    cases += 1
    assert not errors, errors
    print('Home blocks, study shortcuts, storage failure and', cases, 'mobile layouts OK')
    browser.close()
