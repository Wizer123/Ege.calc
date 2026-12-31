"""Practice, generated sets, repeated papers and deletion on an isolated browser profile."""
import os
from playwright.sync_api import sync_playwright

def check(page, url):
    page.goto(url)
    page.set_default_timeout(6000)
    ev, tap = page.evaluate, page.tap
    def action(a):
        tap(f'#trainer [data-action="{a}"]')
    def exam(a):
        tap(f'#trainer [data-ex="{a}"]')
    def answer():
        item=page.locator('.trainProblem').get_attribute('data-task-id')
        answers=ev("id=>infoBank.get(id).answer.map(String)",item)
        for i,value in enumerate(answers):
            page.locator('#trainerForm input').nth(i).fill(value)
        tap('#trainerCheck')
        tap('#trainerNext')
        return item
    def back():
        tap('#trainerBack')
    def history():
        return ev("JSON.parse(localStorage['ege.calc.trainer.v1.papers'])")
    def record():
        page.select_option('#paperNumber','1')
        exam('free')
        exam('start')
        page.fill('#paperForm input',ev("String(infoBank.get('1.1').answer[0])"))
        exam('submit')
        exam('finish')
    action('analytics')
    assert not page.locator('.forecastCard strong').count()
    back()
    tap('[data-topic="5"]')
    page.fill('#trainerForm input','9999')
    tap('#trainerCheck')
    back()
    action('analytics')
    assert page.locator('.weakNumbers button').first.inner_text()=='№ 5'
    action('smart')
    assert answer()=='5.1'
    back()
    action('smart')
    for _ in range(4):
        answer()
    assert page.locator('.trainScore strong').inner_text()=='5 из 5'
    back()
    row=page.locator('.insightRows button').nth(4)
    assert '50%' in row.inner_text() and ':' in row.inner_text()
    back()
    action('builder')
    tap('[data-difficulty="3"]')
    action('selectAll')
    assert page.locator('[data-number][aria-pressed=true]').count()==27
    action('selectAll')
    assert page.locator('[data-action=generate]').is_disabled()
    for n in [19,20,21,26]:
        tap(f'[data-number="{n}"]')
    action('generate')
    game=answer().split('.')[1]
    back()
    back()
    action('builder')
    action('resumeCustom')
    assert answer()=='20.'+game and answer()=='21.'+game
    assert ev("infoBank.get(document.querySelector('.trainProblem').dataset.taskId).level")==3
    assert answer().startswith('26.')
    assert page.locator('.trainScore strong').inner_text()=='4 из 4'
    action('again')
    assert page.locator('.trainProblem').get_attribute('data-task-id').startswith('19.')
    back()
    back()
    tap('[data-difficulty="0"]')
    action('papers')
    record()
    exam('setup')
    page.select_option('#paperNumber','1')
    exam('start')
    exam('submit')
    exam('finish')
    assert '1 → 0' in page.locator('.attemptCompare').inner_text()
    page.reload()
    action('papers')
    assert page.locator('[data-ex=review]').count()==2
    assert history()['earlier'][0]['times'][0]>0
    tap('[data-attempt="0"]')
    exam('askReset')
    exam('cancelReset')
    assert len(history()['earlier'])==1
    exam('askReset')
    exam('resetHistory')
    assert history()['history']['1']['score'][0]==1 and history()['earlier']==[]
    back()
    action('analytics')
    assert page.locator('.forecastCard strong').inner_text().startswith('7 ')
    back()
    action('papers')
    record()
    exam('setup')
    tap('[data-attempt="1"]')
    exam('askReset')
    exam('resetHistory')
    assert history()['earlier']==[]
    exam('askReset')
    exam('resetHistory')
    assert history()['history']=={} and history()['earlier']==[]
    assert ev("JSON.parse(localStorage['ege.calc.trainer.v1'])['5.1'].tries")==2

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page=browser.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True,reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        check(page,os.getenv('EGE_URL','http://localhost:8766/')+'?section=trainer')
        assert not errors,errors
        print('Adaptive round, custom games, timing, comparisons, delete and forecast OK')
        browser.close()
