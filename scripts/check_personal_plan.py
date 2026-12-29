"""Exercise the plan with disposable mobile profiles around a year boundary."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROME"))
    page=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,
                          locale='ru-RU',timezone_id='Asia/Yekaterinburg',reduced_motion='reduce')
    page.set_default_timeout(7000)
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('dialog',lambda d:d.accept())
    page.clock.set_fixed_time('2026-12-28T19:10:00Z')
    ev,tap,fill=page.evaluate,page.tap,page.fill
    page.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    assert ev("diary.iso(studyToday())==='2026-12-29' && !state.planRules")
    ev("""()=>{
      state.studyDone={[studyToday()-1+'-inf']:'Реши № 5'};
      state.weekTasks={[crypto.randomUUID()]:{s:'rus',day:studyToday()+8,n:27,note:'Сочинение',done:false,updated:5}};
      saveState()
    }""")
    before=ev('JSON.stringify([state.weekTasks,state.studyDone,state.primary,state.lessons])')
    tap('#todayButton')
    tap('#studyBody [data-go=personal]')
    tap('[data-budget="30"]')
    tap('#exitPersonal')
    assert ev('!state.planRules && !personalSettings.open')
    tap('#navLearn')
    tap('#planLearn button')
    fill('#planMinutes','0')
    tap('#planSave')
    assert ev("!state.planRules && !planMinutes.validity.valid")
    tap('[data-budget="120"]')
    tap('[data-rest="6"]')
    for day in ('2026-12-30','2027-01-02','2027-01-10'):
        fill('#freeDate',day)
        tap('#addFree')
    assert page.locator('[data-free]').count()==3
    tap('#planSave')
    tap('[data-priority="inf"]')
    assert 'Инф 40 мин' in page.inner_text('#planPreview')
    tap('[data-priority="inf"]')
    assert 'Инф 60 мин' in page.inner_text('#planPreview')
    tap('#chosen-inf')
    for n in [5,14,16]:
        tap(f'[data-sub=inf][data-number="{n}"]')
    tap('#planSave')
    assert ev('diaryHub.open && !personalSettings.open && personalPlan.build(studyToday())[0].n===5')
    assert 'Свободный день' in page.inner_text('#diaryBody')
    assert page.locator('[data-check]:not([disabled])').count()==3
    assert ev('JSON.stringify([state.weekTasks,state.studyDone,state.primary,state.lessons])')==before
    tap('#diaryClose')
    tap('#navHome')
    if not ev('studyPanel.open'):
        tap('#todayButton')
    tap('[data-tick="20816-inf"]')
    assert ev("todayCount.textContent==='1 из 3' && !state.lessons")
    tap('#navMocks')
    tap('#tabCalendar')
    assert page.locator('#dayPlan [data-tick="20816-inf"]').is_checked()
    tap('#dayPlan [data-tick="20816-inf"]')
    ev("diary.open('week')")
    assert ev("""document.querySelector('[data-check="20816-inf"]').getAttribute('aria-pressed')==='false'""")
    tap('[data-check="20816-inf"]')
    tap('#diaryClose')
    tap('#navHome')
    tap('#studyBody [data-change="20816-math"]')
    tap('#moveTomorrow')
    assert 'Свободный день' in page.inner_text('#dayWarning')
    tap('#moveNext')
    assert page.input_value('#dFields [name=date]')=='2026-12-31'
    page.select_option('#dFields [name=num]','11')
    fill('#dFields [name=minutes]','35')
    fill('#dFields textarea','Графики <img>')
    tap('#dSave')
    assert ev("!diaryEdit.open && personalPlan.minutes(personalPlan.build(studyToday()))===90"),ev('[personalPlan.build(20816),dProblem.textContent]')
    tap('[data-day="20818"]')
    assert page.locator('[data-change="20816-math"]').count()==1
    assert page.locator('[data-tick="20816-math"]').is_disabled()
    assert 'Графики <img>' in page.inner_text('#studyBody') and not page.locator('#studyBody img').count()
    assert ev("personalPlan.minutes(personalPlan.build(studyToday()+2))===120")
    tap('[data-day="20817"]')
    assert not page.locator('#studyBody [data-tick]').count()
    tap('#studyBody [data-add-day]')
    fill('#dFields textarea','Дополнительно')
    tap('#dSave')
    assert 'Дополнительно' in page.inner_text('#studyBody')
    tap('#studyBody [data-change]')
    tap('#dDelete')
    assert not page.locator('#studyBody [data-change]').count()
    page.reload()
    tap('#todayButton')
    assert page.locator('#studyBody [data-tick="20816-inf"]').is_checked()
    tap('#openWeek')
    tap('#diaryBody [data-go=personal]')
    assert ev("personalSettings.open && diaryHub.open")
    tap('[data-budget="90"]')
    tap('#planSave')
    assert ev("diaryHub.open && personalPlan.build(20816)[0].done && personalPlan.build(20818).find(t=>t.s==='math').minutes===35")
    tap('[data-shift="1"]')
    assert 'Сочинение' in page.inner_text('#diaryBody')
    assert ev("personalPlan.build(20824).filter(t=>t.s==='rus').length===1")
    # An old hand-written task remains accessible, even when a newer client adds a duration.
    page.locator('[data-plan]').filter(has_text='Сочинение').tap()
    fill('#dFields [name=minutes]','40')
    tap('#dSave')
    assert ev("personalPlan.build(20824).filter(t=>t.s==='rus').length===1 && personalPlan.build(20824).find(t=>t.s==='rus').minutes===40")
    tap('#diaryClose')
    assert ev("""()=>{
        const good=st=>validBackup({app:'ege.calc',version:1,state:st});
        const old=structuredClone(state),id='20816-math';
        if(!good(old))return false;
        const newer=structuredClone(old);
        newer.planItems[id]={updated:old.planItems[id].updated+5,deleted:true};
        if(!mergedProgress(newer,old).planItems[id].deleted || !mergedProgress(old,newer).planItems[id].deleted)return false;
        old.planItems[id].minutes=-1;
        return !good(old);
    }""")
    for width in [320,390,768,1280]:
        page.set_viewport_size(dict(width=width,height=740))
        ev("w=>{state.theme=w===320?'light':'amoled';applyLook()}",width)
        tap('#studyBody [data-go=personal]')
        for mode in ('time','subjects'):
            tap('[data-plan-tab='+mode+']')
            if mode=='subjects':
                tap('#chosen-inf')
            assert ev("document.documentElement.scrollWidth<=innerWidth && personalSettings.scrollWidth<=personalSettings.clientWidth && planScroll.scrollWidth<=planScroll.clientWidth && planSave.getBoundingClientRect().bottom<=innerHeight"),(width,mode)
        tap('#exitPersonal')
    tap('#studyBody [data-go=personal]')
    tap('#pausePlan')
    assert ev("!personalPlan.rule(studyToday()).active && personalPlan.build(20816).some(t=>t.done)")
    assert ev('JSON.stringify([state.weekTasks,state.studyDone,state.primary,state.lessons])')==before
    assert not errors,errors
    print("Personal plan, calendar, weekly editor, old data, rest dates, moves, sync merge and responsive controls OK")
