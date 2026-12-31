"""Run against localhost in a clean browser. PYODIDE_DIR can supply the pinned npm files."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def check(p, url):
    tap, ev = p.tap, p.evaluate
    downloads = []

    def runtime(route):
        name = route.request.url.split('/')[-1]
        downloads.append(name)
        if os.getenv('PYODIDE_DIR'):
            route.fulfill(path=Path(os.environ['PYODIDE_DIR']) / name,
                          headers={'Access-Control-Allow-Origin': '*'})
        else:
            route.continue_()

    def run(code=None):
        if code is not None:
            p.fill('#pyCode', code)
        tap('#pyRun')
        p.locator('#pyRun:not(.stopping)').wait_for(timeout=65000)
        return p.inner_text('#pyOutput').strip()

    p.route('https://cdn.jsdelivr.net/pyodide/**', runtime)
    p.goto(url + '?section=trainer&task=5&variant=1')
    tap('#trainerPython')
    assert not downloads
    p.fill('#pyCode', 'if True:')
    p.press('#pyCode', 'Enter')
    tap('#pyKeys button:last-child')
    assert p.input_value('#pyCode') == 'if True:\n    print()'
    tap('#pyInput')
    p.fill('#pyStdin', '25')
    tap('#pyInput')
    code = 'print(int(input()) + 1)'
    assert run(code) == '26'
    assert len(downloads) == 5
    tap('#pyTransfer')
    assert p.input_value('#trainerForm input') == '26'
    assert not ev("document.querySelector('#trainerForm input').readOnly")
    tap('#trainerPython')
    tap('#pyExpand')
    assert p.is_hidden('#trainerBody')
    tap('#trainerBack')
    assert p.is_hidden('#pyDesk') and p.input_value('#trainerForm input') == '26'
    tap('#trainerPython')
    assert p.input_value('#pyCode') == code
    p.press('#pyCode', 'Escape')
    assert p.is_hidden('#pyDesk')
    p.reload()
    tap('#trainerPython')
    assert p.input_value('#pyCode') == code and p.input_value('#pyStdin') == '25'
    p.context.set_offline(True)
    assert run() == '26'
    assert len(downloads) == 5
    p.context.set_offline(False)
    assert 'SyntaxError' in run('if !')
    assert p.is_hidden('#pyTransfer')
    p.fill('#pyCode', 'while True: pass')
    tap('#pyRun')
    p.get_by_text('Выполняется…', exact=True).wait_for()
    tap('#pyRun')
    assert p.inner_text('#pyOutput') == 'Остановлено'
    assert run('print(42)') == '42'
    p.set_viewport_size(dict(width=320, height=355))
    p.locator('#trainer.pyShort').wait_for()
    assert ev('pyCode.clientHeight>70 && pyHide.getBoundingClientRect().right<=320')
    tap('#pyHide')
    assert p.is_hidden('#pyDesk')
    p.set_viewport_size(dict(width=360, height=780))
    tap('[data-action=solution]')
    tap('#pyExample')
    assert p.input_value('#pyCode') != 'print(42)'
    assert p.is_hidden('#pyTransfer')
    print('Draft, keyboard, stop, syntax, transfer, offline cache OK', flush=True)

    for key in ['2.1','3.1','9.1','10.1','13.181','17.1','18.1','22.1','24.1','26.1','27.1']:
        ev('key=>trainer.open(...key.split(".").map(Number))', key)
        tap('#trainerPython')
        assert p.input_value('#pyCode') == ''
        expected = ev('key=>infoBank.get(key).answer.map(String)', key)
        output = run(ev('key=>infoBank.get(key).code', key))
        assert output.split() == expected, (key, output, expected)
        assert p.is_visible('#pyTransfer'), (key, output)
        tap('#pyTransfer')
        assert ev("Array.from(document.querySelectorAll('#trainerForm input'),x=>x.value)") == expected
        print(key, output, flush=True)

    ev('trainer.open()')
    tap('[data-action=papers]')
    tap('[data-ex=timed]')
    tap('[data-ex=start]')
    tap('[data-ex=map]')
    tap('[data-ex=jump][data-n="5"]')
    tap('#trainerPython')
    assert p.input_value('#pyCode') == '' and p.is_hidden('#pyExample')
    tap('#pyExpand')
    assert p.inner_text('#pyTime')
    assert run('print(37)') == '37'
    tap('#pyTransfer')
    assert p.input_value('#paperForm input') == '37'
    tap('[data-ex=map]')
    tap('[data-ex=jump][data-n="5"]')
    assert p.input_value('#paperForm input') == '37'
    tap('#trainerPython')
    assert p.input_value('#pyCode') == 'print(37)'
    assert len(downloads) == 5
    print('Timed exam, independent draft and transfer OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True,
                                has_touch=True, locale='ru-RU', reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(10000)
        check(page, os.getenv('EGE_URL', 'http://localhost:8766/'))
        assert not errors, errors
        browser.close()
