"""Mobile regression for level selection, old IDs and drafts on upgrade."""
import os
from playwright.sync_api import sync_playwright

URL = os.getenv('EGE_URL', 'http://localhost:8766/')+'?section=trainer'


def check(page, url=URL):
    page.goto(url)
    tap, ev = page.tap, page.evaluate
    page.set_default_timeout(5000)
    def level(i):
        tap(f'#trainerBody [data-difficulty="{i}"]')
        assert page.locator(f'[data-difficulty="{i}"]').get_attribute('aria-pressed')=='true'

    def topic(n):
        tap(f'#trainerBody [data-topic="{n}"]')

    def task():
        return ev("document.querySelector('.trainProblem').dataset.taskId")

    def back():
        tap('#trainerBack')

    def papers():
        tap('#trainer [data-action=papers]')

    def mix():
        tap('#trainer [data-action=mix]')
        tap('[data-action=startMix]')

    def leave():
        back()
        tap('#mixLeave')

    level(3)
    page.reload()
    assert page.locator('[data-difficulty="3"]').get_attribute('aria-pressed')=='true'
    assert page.locator('#trainer .trainIndexTitle').inner_text().endswith('2700')
    topic(8)
    tap('#trainer [data-action=variants]')
    assert page.locator('#trainer [data-variant]').count()==100
    tap('[data-edition=new]')
    assert page.locator('#trainer [data-variant]').count()==33
    tap('[data-edition=all]')
    tap('#trainer [data-variant="8.200"]')
    assert task()=='8.200'
    tap('#trainerStar')
    tap('#trainerSkip')
    assert task()=='8.203'
    back()
    level(1)
    assert page.locator('[data-list=starred] b').inner_text()=='0'
    level(3)
    assert page.locator('[data-list=starred] b').inner_text()=='1'
    topic(19)
    tap('#trainer [data-action=variants]')
    tap('#trainer [data-variant="19.112"]')
    tap('#trainer [data-game="21"]')
    assert task()=='21.112'
    back()
    mix()
    saved = task()
    assert ev(f"infoBank.get('{saved}').level===3")
    leave()
    level(2)
    mix()
    assert ev(f"infoBank.get('{task()}').level===2")
    leave()
    level(3)
    mix()
    assert ev(f"infoBank.get('{task()}').level===3")
    leave()
    papers()
    for i, first in [(1,61),(2,81),(3,101),(0,1)]:
        level(i)
        values=ev("Array.from(byId('paperNumber').options,o=>+o.value)")
        expected=list(range(first,first+20))+list(range(first+80,first+100))+list(range(first+180,first+200)) if i else list(range(1,301))
        assert values==expected
    tap('[data-edition=new]')
    assert ev("Array.from(paperNumber.options,o=>+o.value)")==list(range(201,301))
    level(3)
    assert ev("Array.from(paperNumber.options,o=>+o.value)")==list(range(281,301))
    assert page.input_value('#paperNumber')=='281'
    level(0)
    tap('[data-edition=all]')
    page.select_option('#paperNumber','60')
    tap('[data-ex=free]')
    tap('[data-ex=start]')
    page.fill('#paperForm input','123')
    back()
    level(1)
    page.reload()
    papers()
    assert task()=='1.60'
    assert page.input_value('#paperForm input')=='123'
    tap('[data-ex=submit]')
    tap('[data-ex=finish]')
    tap('[data-ex=setup]')
    assert page.input_value('#paperNumber')=='61'
    tap('[data-ex=review]')
    back()
    assert page.input_value('#paperNumber')=='61'
    page.goto(url+'&task=8&variant=200')
    assert task()=='8.200'


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROME'))
        page=browser.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        check(page)
        assert not errors,errors
        print('Filters, old draft, game links, saved topics, resume, direct links OK')
        browser.close()
