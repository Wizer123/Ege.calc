"""Serve fake release metadata to test checking, deferral and a same-origin upgrade."""
import os
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p=b.new_page(viewport=dict(width=360,height=800),is_mobile=True,has_touch=True,service_workers='block')
    p.set_default_timeout(6000)
    p.on('dialog',lambda d:d.accept())
    errors=[]
    p.on('pageerror',lambda error:errors.append(str(error)))
    url=os.getenv('EGE_URL','http://localhost:8766/')
    response={'version':'3.9.6','changes':[]}
    p.route('**/release.json*',lambda r:r.fulfill(json=response))
    p.goto(url)
    p.tap('#gear')
    p.tap('[data-page=about]')
    p.tap('#checkRelease')
    p.wait_for_function("releaseStatus.innerText.includes('последняя')")
    assert not p.is_visible('#updateNotice')
    response.update(version='3.10',changes=['<b>Новый выпуск</b>'])
    p.tap('#checkRelease')
    p.wait_for_selector('#updateNotice')
    assert not p.is_visible('#prefs') and not p.locator('#newFeatures b').count()
    p.tap('#deferRelease')
    p.reload()
    assert not p.is_visible('#updateNotice')
    p.tap('#gear')
    p.tap('[data-page=about]')
    p.tap('#checkRelease')
    p.tap('#installRelease')
    p.wait_for_function("updateError.innerText.includes('позже')")
    p.evaluate("()=>{state.primary.inf=16;saveState()}")
    body=(Path(__file__).resolve().parents[1]/'index.html').read_text().replace('Ege.calc <small>3.9.6','Ege.calc <small>3.10')
    p.route('**/?release=3.10',lambda r:r.fulfill(content_type='text/html',body=body))
    with p.expect_navigation():
        p.tap('#installRelease')
    assert p.locator('.brand small').inner_text()=='3.10' and p.evaluate('state.primary.inf===16')
    assert not p.is_visible('#updateNotice')
    p.context.set_offline(True)
    p.unroute('**/release.json*')
    p.tap('#gear')
    p.tap('[data-page=about]')
    p.tap('#checkRelease')
    p.wait_for_function("releaseStatus.innerText.includes('Не удалось')")
    assert not errors,errors
    print('Release comparisons, unsafe text, deferred check, stale server, reload, offline OK')
    b.close()
