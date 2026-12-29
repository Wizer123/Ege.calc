"""Exercise the 3.5 directory, new user flow and a returning student's device."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,
                          locale='ru-RU',reduced_motion='reduce')
    page.set_default_timeout(5500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    ev,tap,fill=page.evaluate,page.tap,page.fill
    page.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    assert ev("getTotalUserScore()===0 && state.screen==='Home'")
    tap('.fastActions [data-go=pass]')
    page.wait_for_selector('#uniCountInfo [data-go=calc]')
    assert ev("sortByPass && onlyMatch && !onlyFav && !examOptions.open")
    # The empty score hint can render before the city catalog arrives.
    page.wait_for_function("cityShort.textContent==='Казань'")
    tap('#cityOptions summary')
    assert page.is_visible('#cityInput')
    tap('#examOptions summary')
    assert not page.is_visible('#cityInput')
    assert page.is_visible('#fromCalc')
    tap('#uniCountInfo [data-go=calc]')
    assert ev("state.screen==='Calc'")
    tap('#navHome')
    tap('#overview [data-go=subjects]')
    assert ev("state.screen==='Calc' && pickBtnText.getAttribute('aria-expanded')==='true'")
    ev("""()=>{state.primary.inf=16;state.target=251;state.accent=3;
       state.subjectGoals={inf:82};applyLook();saveState()}""")
    tap('#navLearn')
    page.reload()
    assert ev("state.screen==='Learn' && state.primary.inf===16 && state.target===251 && state.accent===3")
    tap('#screenLearn [data-go=lesson]')
    page.select_option('#dFields [name=subject]','inf')
    fill('[name=minutes]','65')
    fill('.dLine [name=count]','6')
    fill('.dLine [name=right]','4')
    tap('#dSave')
    assert ev("!diaryEdit.open && diary.lessons().length===1")
    page.keyboard.press('Escape')
    page.wait_for_function("learnNumbers.textContent.includes('1 ч 5 мин') && learnNumbers.textContent.includes('4 из 6')")
    tap('#navHome')
    tap('.fastActions [data-go=record]')
    page.select_option('#quickSubject','inf')
    fill('#quickPoints','61')
    tap('#quickForm .btn')
    assert ev("overview.textContent.includes('Пробник 61') && state.primary.inf===16")
    tap('#overview [data-key=inf]')
    assert ev("state.screen==='Calc' && activeSubj==='inf'")
    page.keyboard.press('Control+k')
    assert ev("finder.open && document.activeElement===findQuery")
    fill('#findQuery','ююю')
    tap('#allTools')
    actions=ev("[...findResults.querySelectorAll('button[data-go]')].map(b=>b.dataset.go)")
    assert len(actions)==len(set(actions))==39
    for term,action in [('перевести баллы','calc'),('цель','target'),('ошибки','errors'),('куда прохожу','pass'),
                        ('план на сегодня','today'),('расписание','exams'),('кегэ','trainer'),('питон','python')]:
        fill('#findQuery',term)
        assert page.locator('#findResults button').first.get_attribute('data-go')==action,term
    page.keyboard.press('Enter')
    assert ev("!finder.open && pythonPanel.open")
    ev('pythonPanel.close()')
    # Each search result must take us to a functional destination, also from a different section.
    targets={
        'subjects':'#pickerWrap','record':'#quickDialog','pass':'#btnSortPass[aria-pressed=true]',
        'lesson':'#diaryEdit','trainer':'#trainer','python':'#pythonPanel','errors':'#mistakeBook','calc':'#screenCalc',
        'target':'#prefs #goal','tasks':'#tasksWrap','goal':'#goalRange','bonus':'#idRange','scale':'#scaleGrid',
        'today':'#studyPanel[open]','personal':'#personalSettings','week':'#diaryHub','diary':'#diaryHub','month':'#diaryHub','weekly':'#practice',
        'map':'#prep','strategy':'#prep','reviews':'#practice','stats':'#practice','library':'#practice',
        'history':'#mockModeSingle','full':'#mockModeFull','calendar':'#calendarView','exams':'#timerGrid',
        'location':'#cityInput','city':'#uniSearch','saved':'#savedList','sim':'#simulator','filters':'#advanced[open]','compare':'#screenUnis',
        'style':'[data-section=style]','layout':'#homePrefs','cloud':'#syncPanel','data':'[data-section=data]',
        'about':'[data-section=about]'
    }
    assert set(actions)==set(targets)
    for action in actions:
        tap('#openFinder')
        page.click('#findResults [data-go='+action+']')
        assert not ev('finder.open'),action
        assert not errors,(action,errors)
        page.wait_for_selector(targets[action])
        ev("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
    assert ev("state.primary.inf===16 && state.subjectGoals.inf===82 && state.singleMocks[0].v===61")
    ev("studyPanel.hidden=true")
    tap('#openFinder')
    fill('#findQuery','план на сегодня')
    page.keyboard.press('Enter')
    assert ev("studyPanel.hidden && state.screen==='Mocks' && !calendarView.hidden && selectedDay===studyToday()")
    ev("studyPanel.hidden=false")
    for w in (320,390,768,1280):
        page.set_viewport_size(dict(width=w,height=800))
        for name in ('Home','Calc','Learn','Mocks','Unis'):
            tap('#nav'+name)
            assert ev("""([w,name])=>document.documentElement.scrollWidth<=w &&
                document.querySelectorAll('.nav-btn[aria-current=page]').length===1 &&
                document.querySelector('.nav-btn[aria-current=page]').id==='nav'+name &&
                [...document.querySelectorAll('.nav-btn,.fastActions button,.screen.active>.heading button')].every(b=>{
                    const r=b.getBoundingClientRect();
                    return !r.width || (r.left>=0 && r.right<=w+1 && r.height>=44 && b.scrollWidth<=b.clientWidth+1)
                })""",[w,name]),(w,name)
        assert ev('()=>navLearn.getBoundingClientRect().top>navHome.getBoundingClientRect().top')==(w>=940)
    assert not errors,errors
    print('Navigation, weekly summary, 39 shortcuts, saved data and mobile/desktop layouts OK')
