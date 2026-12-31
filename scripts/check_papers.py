"""Solve an entire paper with an isolated test profile, then exercise expiry."""
import os


def check(page,url):
    ev,tap,fill=page.evaluate,page.tap,page.fill

    def act(name):
        tap(f'#trainerBody [data-ex="{name}"]')

    def jump(n):
        act('map')
        tap(f'#trainerBody [data-ex=jump][data-n="{n}"]')

    def enter(values):
        for k, value in enumerate(values,1):
            fill(f'#paperForm input:nth-child({k})', str(value))

    def open_paper():
        tap('#trainerBody [data-action=papers]')

    page.goto(url+'?section=trainer')
    ev("(()=>{state.primary.inf=16;state.target=251;saveState()})()")
    open_paper()
    ev("(()=>{const c=byId('paperNumber');c.value='200';c.dispatchEvent(new Event('input',{bubbles:true}))})()")
    act('free')
    act('start')
    assert ev("byId('trainerTitle').innerText.includes('200')")
    enter(['27'])
    act('flag')
    jump(2)
    enter(['xx'])
    act('submit')
    assert ev("byId('trainerBody').innerText.includes('Проверь формат ответа в заданиях № 2.')")
    act('resume')
    enter(['wxyz'])
    act('submit')
    assert not ev("document.querySelector('#trainerBody [role=alert], #trainerBody [aria-invalid=true]')!==null")
    act('resume')
    enter(['xx'])
    tap('#paperForm [type=submit]')
    assert ev("byId('trainerReply').innerText.length>0")
    act('clear')
    jump(25)
    enter([123, 456])
    act('map')
    assert ev("document.querySelectorAll('.paperGrid .part').length===1")
    act('resume')
    page.reload()
    open_paper()
    assert ev("document.querySelector('#paperForm input').value==='123'")
    act('map')
    assert ev("document.querySelector('.paperGrid .done .glyph')!==null")
    tap('[data-ex=jump][data-n="1"]')
    assert ev("document.querySelector('#paperForm input').value==='27'")
    for n in range(1,28):
        assert ev("document.querySelector('.trainProblem').dataset.taskId")==f'{n}.200'
        assert not ev("!!document.querySelector('#trainer [data-action=solution],#trainHint,#trainerCode')")
        values=ev(f"infoBank.get('{n}.200').answer")
        enter(values)
        tap('#paperForm [type=submit]')
    assert ev("byId('trainerTitle').innerText.includes('Сдать') && document.querySelectorAll('.paperGrid .done').length===27")
    assert ev("state.singleMocks.length===0")
    act('finish')
    assert ev("document.querySelector('.trainScore strong').textContent==='29 из 29'")
    assert ev("state.singleMocks.length===0")
    act('log')
    assert ev("state.primary.inf===16 && state.target===251 && state.singleMocks.length===1")
    assert ev("state.singleMocks[0].v===100 && state.singleMocks[0].points.join()===SUBJECTS.inf.tasks.join()")
    tap('[data-ex=solution][data-n="25"]')
    assert ev("byId('trainerCode').innerText && document.querySelector('.trainGiven span').innerText.trim().split('\\n').length===5")
    tap('#trainerBack')
    assert not ev("!!document.querySelector('[data-ex=log]')")
    page.reload()
    open_paper()
    act('review')
    assert ev("state.singleMocks.length===1 && document.querySelector('.trainScore strong').textContent==='29 из 29'")
    act('setup')
    act('askReset')
    act('cancelReset')
    assert page.locator('[data-ex=review]').count()==1
    act('askReset')
    act('resetHistory')
    page.reload()
    open_paper()
    assert page.locator('[data-ex=review],[data-ex=askReset]').count()==0
    assert ev("state.singleMocks.length===1 && !byId('paperNumber').innerText.includes('пройден')")
    act('timed')
    act('start')
    jump(26)
    enter(ev("infoBank.get('26.1').answer.slice(0,1)"))
    jump(27)
    enter(ev("infoBank.get('27.1').answer.reverse()"))
    ev("(()=>{const now=Date.now();Date.now=()=>now+236*60000})()")
    act('map')
    assert ev("document.querySelector('.trainScore strong').textContent==='2 из 29' && byId('trainerBody').innerText.includes('Время вышло')")
    assert ev("state.singleMocks.length===1")


if __name__=='__main__':
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
                              locale='ru-RU',reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.set_default_timeout(6000)
        check(page,os.getenv('EGE_URL','http://localhost:8766/'))
        assert not errors,errors
        print('Full paper and timeout passed')
        browser.close()
