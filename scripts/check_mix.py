"""Five-task picker, exit confirmation and new draws in a clean mobile profile."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def check(p):
    p.goto(os.getenv('EGE_URL','http://localhost:8766/')+'?section=trainer')
    tap,ev=p.tap,p.evaluate
    ev("state.theme='amoled';state.hex='#ff699e';applyLook()")

    def shot(name):
        folder=os.getenv('MIX_PREVIEW')
        if not folder:
            return
        for width in [320,390]:
            p.set_viewport_size(dict(width=width,height=844))
            ev('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
            assert ev('trainerBody.scrollWidth<=trainerBody.clientWidth')
            p.screenshot(path=Path(folder)/f'Ege-calc-396-{width}-{name}.png')

    def action(name):
        tap(f'#trainerBody [data-action="{name}"]')

    def task():
        return p.locator('.trainProblem').get_attribute('data-task-id')

    def queue():
        return ev("JSON.parse(localStorage['ege.calc.trainer.v1.mix']).ids")

    def solve():
        for i,v in enumerate(ev('id=>infoBank.get(id).answer',task())):
            p.locator('#trainerForm input').nth(i).fill(str(v))
        tap('#trainerCheck')
        assert p.inner_text('#trainerReply').startswith('Верно')
        tap('#trainerNext')

    action('mix')
    assert p.locator('[data-number]').count()==27
    for n in [2,5,8,14,17]:
        tap(f'[data-number="{n}"]')
    shot('choose')
    action('startMix')
    first=queue()
    assert sorted(int(i.split('.')[0]) for i in first)==[2,5,8,14,17]
    assert task()==first[0]
    solve()
    second=task()
    p.locator('#trainerForm input').first.fill('12')
    tap('#trainerPython')
    tap('#trainerBack')
    assert p.is_hidden('#pyDesk') and p.is_hidden('#mixExit')
    action('solution')
    tap('#trainerBack')
    assert task()==second and p.is_hidden('#mixExit')
    tap('#trainerBack')
    assert p.is_visible('#mixExit')
    shot('exit')
    tap('#mixStay')
    assert task()==second and p.locator('#trainerForm input').first.input_value()=='12'
    assert p.locator('.trainDots i.past').count()==1
    p.keyboard.press('Escape')
    assert p.is_visible('#mixExit')
    p.keyboard.press('Escape')
    assert p.is_hidden('#mixExit') and task()==second
    ev('trainer.back()')
    assert p.is_visible('#mixExit')
    ev('trainer.back()')
    assert p.is_hidden('#mixExit') and task()==second
    action('exitMix')
    tap('#mixLeave')
    assert p.inner_text('#trainerTitle')=='Тренажёр'
    assert ev("id=>JSON.parse(localStorage['ege.calc.trainer.v1'])[id].wins",first[0])==1
    action('mix')
    assert p.locator('[data-number][aria-pressed=true]').count()==5
    action('startMix')
    assert set(first).isdisjoint(queue())
    assert p.locator('.trainDots i.past').count()==0
    assert p.locator('#trainerForm input').first.input_value()==''
    tap('#trainerBack')
    tap('#mixLeave')
    action('mix')
    action('clearMix')
    tap('[data-number="5"]')
    shot('single')
    action('startMix')
    single=queue()
    assert len(set(single))==5 and all(i.startswith('5.') for i in single)
    shot('task')
    for i in single:
        assert task()==i
        solve()
    assert p.inner_text('.trainScore strong')=='5 из 5'
    tap('#trainLog button')
    assert ev('diary.valid(state) && diary.lessons().length===1')
    assert ev('diary.lessons()[0].rows')==[[5,5,5]]
    action('again')
    assert set(single).isdisjoint(queue())
    assert all(i.startswith('5.') for i in queue())
    prev=queue()
    tap('#trainerBack')
    tap('#mixLeave')
    p.reload()
    action('mix')
    action('startMix')
    assert queue()[0].startswith('5.') and set(prev).isdisjoint(queue())
    tap('#trainerBack')
    tap('#mixLeave')
    print('Picker, stay, exit, reset, no repeats, retry, reload and statistics OK')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,
                              has_touch=True,locale='ru-RU',reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.set_default_timeout(5000)
        check(page)
        assert not errors,errors
        browser.close()
