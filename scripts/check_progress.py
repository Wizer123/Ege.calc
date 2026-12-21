"""Smart Progress acceptance checks against localhost, with isolated storage."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
                            timezone_id='Asia/Yekaterinburg',locale='ru-RU')
    page.set_default_timeout(5000)
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto('http://localhost:8766/')
    ev = page.evaluate
    tap = page.tap
    assert ev("!document.querySelector('#profileLink,#avatars,#nickname') && awards.querySelectorAll('.award').length===5")
    tap('#homeTrend .addScore')
    page.select_option('#quickSubject','inf')
    page.fill('#quickPoints','101')
    tap('#quickForm .btn')
    assert ev('state.singleMocks.length===0')
    page.fill('#quickPoints','0')
    tap('#quickForm .btn')
    assert ev("state.singleMocks[0].v===0 && !quickDialog.open")
    tap('#navMocks')
    page.select_option('#singleMockSubjInput','inf')
    assert ev("!document.querySelector('#recommend,#insight .study-note')")
    # Include the 7th and 30th day. Older 2.2 attempts have no breakdown.
    ev("""()=>{
      const record=(n,lost)=>{
        const d=new Date();d.setDate(d.getDate()-n);
        const points=SUBJECTS.inf.tasks.map((v,i)=>v-Number(lost.includes(i+1)));
        return {id:d.getTime(),d:d.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'}),
          v:SUBJECTS.inf.scale[points.reduce((a,b)=>a+b,0)],s:'inf',points};
      };
      state.singleMocks=[record(30,[13]),record(29,[16]),record(7,[13,16]),record(6,[8,13]),record(0,[8])];
      state.fullMocks=[{id:Date.now()-400,d:'01.01',sum:210,scores:{rus:70,math:70,inf:70}},
        {id:Date.now()-200,d:'01.01',sum:182,scores:{rus:90,math:92}}];
      renderAll();
    }""")
    tap('[data-range="7"]')
    assert ev("singleMockList.children.length===3 && !analysisBody.querySelector('.study-note') && analysisBody.querySelectorAll('.skill-row').length===27")
    assert ev("analysisBody.querySelector('.skill-row b').textContent==='№1' && !!goTasks")
    assert ev('personalInsights.querySelector("strong")!==null')
    tap('[data-range="30"]')
    assert ev('singleMockList.children.length===5')
    tap('[data-range="0"]')
    assert ev('singleMockList.children.length===6')
    tap('#personalInsights button')
    page.locator('#comparePick select').first.select_option('0')
    assert '№ 8' in page.inner_text('#compareResult')
    tap('#compareDialog button')
    tap('#tabMockFull')
    tap('#teamInsights button')
    assert 'несопоставимы' in page.inner_text('#compareResult')
    assert ev('!compareResult.querySelector(".scoreShift") && compareResult.querySelectorAll(".diffLine").length===3 && !mockList.querySelector(".mock-delta-dn")')
    tap('#compareDialog button')
    tap('#tabCalendar')
    assert ev('activity.querySelectorAll("[data-heat]").length===91')
    tap('#planNew')
    page.select_option('#planSubject','inf')
    page.select_option('#leadTime','15')
    tap('#planForm .btn')
    assert 'облако' in page.inner_text('#planError')
    page.select_option('#leadTime','-1')
    tap('#planForm .btn')
    assert ev("state.plans.length===1 && validPlan(state.plans[0])")
    tap('[data-edit]')
    page.fill('#planTime','17:15')
    tap('#planForm .btn')
    assert '17:15' in page.inner_text('#scheduled')
    page.locator('#dayPlan input').first.check()
    assert ev("Object.keys(state.studyDone).length===1")
    page.reload()
    assert ev("""state.plans.length===1
      && validBackup({app:'ege.calc',version:1,state}) && !storageBlocked""")
    assert ev("!validBackup({app:'ege.calc',version:1,state:{...state,plans:[{subject:'wrong'}]}})")
    for width in [320,360,390,412]:
        page.set_viewport_size(dict(width=width,height=740))
        for theme in ['light','dark','system','amoled']:
            ev("(t)=>{state.theme=t;applyLook();switchScreen('Mocks')}",theme)
            for panel in ['single','full','calendar']:
                ev("p=>setMockMode(p)",panel)
                assert ev("document.documentElement.scrollWidth<=innerWidth"),(panel,width,theme)
            for show in ["editPlan()", "quickMock()", "openComparison(state.fullMocks,null)",
                         "openSettings();settingsPage('profile')"]:
                ev("()=>{"+show+"}")
                assert ev("()=>{const d=document.querySelector('dialog[open]');return d.scrollWidth<=d.clientWidth}"),(show,width,theme)
                ev("document.querySelector('dialog[open]').close()")
    tap('#scheduled [data-remove]')
    assert ev("state.plans[0].deleted && !scheduled.querySelector('.appointment')")
    ev("window.scrollTo(0,0)")
    page.wait_for_function("navY===0")
    ev("()=>{state.autoMenu=true;window.scrollTo(0,240)}")
    page.wait_for_function("document.querySelector('.bottom-nav').classList.contains('away')")
    ev("window.scrollTo(0,0)")
    page.wait_for_function("!document.querySelector('.bottom-nav').classList.contains('away')")
    page.evaluate("navigator.serviceWorker.ready")
    page.context.set_offline(True)
    page.reload()
    page.wait_for_function("typeof initProgress==='function'")
    assert ev("state.plans[0].deleted")
    page.context.set_offline(False)
    assert not errors,errors
    print('Periods, comparisons, plan edits, legacy awards, navigation and 112 mobile layouts OK')

