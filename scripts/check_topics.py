"""Per-number topic selection, next question and persistence of a legacy task ID."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p=b.new_page(viewport=dict(width=360,height=800),is_mobile=True,has_touch=True,locale='ru-RU')
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    ev,tap=p.evaluate,p.tap
    url=os.getenv('EGE_URL','http://localhost:8766/')
    p.goto(url+'?section=trainer&task=5&variant=200')
    tap('#trainerStar')
    tap('#trainerPython')
    p.fill('#pyCode','print(397)')
    tap('#pyHide')
    tap('[data-action=variants]')
    assert p.is_visible('#trainTheme'), 'Missing topic selector'
    tap('#trainerBack')
    for n in range(1,28):
        ev('n=>trainer.open(n,1)',n)
        tap('[data-action=variants]')
        assert p.locator('#trainTheme option').count()>=4
        assert p.locator('[data-variant]').count()==300
        tap('[data-edition=new]')
        assert p.locator('[data-variant]').count()==100
        p.select_option('#trainTheme',index=1)
        assert p.locator('.trainFamily').count()==1
        subset=ev("Array.from(document.querySelectorAll('[data-variant]'),b=>b.dataset.variant)")
        assert len(subset)>=2
        p.tap('[data-variant="'+subset[0]+'"]')
        tap('#trainerSkip')
        assert p.locator('.trainProblem').get_attribute('data-task-id')==subset[1]
        tap('[data-action=variants]')
        assert p.locator('[data-variant]').count()==len(subset)
        p.select_option('#trainTheme',index=0)
        assert p.locator('[data-variant]').count()==100
    p.goto(url+'?section=trainer&task=5&variant=200')
    assert p.get_attribute('#trainerStar','aria-pressed')=='true'
    tap('#trainerPython')
    assert p.input_value('#pyCode')=='print(397)'
    assert not errors,errors
    print('27 topic filters, edition, next task, favorites and code OK')
    b.close()
