"""Upgrade a disposable mobile profile through the actual 3.9.9 and 4.0 releases."""
import json
import os
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
from bench_399 import Server, Static


ROOT = Path(__file__).resolve().parents[1]
SAVED = ("print('сохранено', input())", "17\n23")
TASK = ("print('задача', input())\n# мой черновик", "42\n51")
EDIT = ("print('правка', input())", "71\n82")
EXAMPLE = ("print('мой вариант примера', input())", "15\n61")
EXAM = ("print('пробник', input())", "24\n39")


def fill_editor(page, values):
    code, stdin = values
    page.fill('#pyCode', code)
    page.tap('#pyInput')
    page.fill('#pyStdin', stdin)
    page.tap('#pyInput')


def check_editor(page, values):
    assert (page.input_value('#pyCode'), page.input_value('#pyStdin')) == values


def layout(page):
    return page.evaluate("""() => ({
        blocks: [...screenHome.querySelectorAll(':scope > [data-size]')]
            .map(el => [el.id, el.hidden, el.dataset.size]),
        pins: [...homePins.children].map(el => el.dataset.go),
        diaryHidden: openDiary.hidden
    })""")


def profile(page):
    return page.evaluate("""() => {
        const {primary, target, singleMocks, theme, preparation, taskNotes,
               favs, favPriorities, applicationStages} = state;
        return {primary, target, singleMocks, theme, preparation, taskNotes,
                favs, favPriorities, applicationStages};
    }""")


def check(p, server):
    root = f'http://127.0.0.1:{server.server_port}/'
    errors = []
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda dialog:dialog.accept())
    p.set_default_timeout(15000)
    p.goto(root)
    ev,tap = p.evaluate,p.tap
    assert p.locator('.brand small').inner_text() == '3.9.9'
    p.wait_for_function('!!navigator.serviceWorker.controller')
    cache_keys = ev('caches.keys()')
    assert 'ege-calc-v39901' in cache_keys and 'ege-calc-v40001' not in cache_keys
    ev("""async () => {
      await ensureCatalog();
      const rows = await fetchOneCity('kazan');
      const favorite = identity(expanded('kazan', rows).find(row => row.registry === 'kfu'));
      state.favs = [favorite];
      state.favPriorities = {[favorite]: 3};
      state.applicationStages = {[favorite]: 2};
      state.preparation = {'inf.14': {level: 2, updated: 1}};
      state.taskNotes = {'inf.14': {note: 'Свой шаблон', code: 'print(14)', updated: 2}};
      state.primary.inf=16;
      state.target=251;
      state.singleMocks=[{s:'inf',id:1,v:56,d:'01.12'}];
      state.theme='amoled';
      saveState();
    }""")
    tap('#gear')
    tap('#editHome')
    tap('[data-preset=study]')
    tap('[data-layout=prep]')
    tap('[data-prep-row=openDiary]')
    tap('#homePrefs .square')
    tap('#prefs .square')
    old_layout = layout(p)
    assert old_layout['pins'] == ['lesson', 'week', 'python', 'errors']
    assert old_layout['diaryHidden'] and ['studyPanel', False, 'large'] in old_layout['blocks']
    old_profile = profile(p)
    ev('trainer.open(5,200)')
    tap('#trainerStar')
    p.fill('#trainerForm input',ev("String(infoBank.get('5.200').answer[0])"))
    tap('#trainerCheck')
    tap('#trainerPython')
    fill_editor(p, SAVED)
    tap('#pyShelf')
    p.fill('#pyName', 'Моё сохранённое решение')
    tap('#pyStore')
    tap('#pyLibraryClose')
    fill_editor(p, TASK)
    tap('#pyShelf')
    tap('[data-solution]')
    check_editor(p, SAVED)
    fill_editor(p, EDIT)
    tap('#pyOriginal')
    check_editor(p, TASK)
    tap('#pyHide')
    tap('[data-action=solution]')
    tap('#pyExample')
    fill_editor(p, EXAMPLE)
    tap('#pyHide')
    ev('trainer.open()')
    tap('[data-action=papers]')
    p.select_option('#paperNumber','199')
    tap('[data-ex=free]')
    tap('[data-ex=start]')
    p.fill('#paperForm input','77')
    tap('[data-ex=submit]')
    tap('[data-ex=finish]')
    tap('[data-ex=setup]')
    p.select_option('#paperNumber','300')
    tap('[data-ex=free]')
    tap('[data-ex=start]')
    p.fill('#paperForm input','12345')
    tap('[data-ex=flag]')
    tap('#trainerPython')
    fill_editor(p, EXAM)
    tap('#pyHide')
    tap('#trainerBack')
    tap('#trainerClose')
    snapshot = "()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('ege.calc.trainer.')))"
    before = ev(snapshot)
    assert ev("JSON.parse(localStorage['ege.calc.trainer.v1'])['5.200'].tries===1")
    assert ev("!!JSON.parse(localStorage['ege.calc.trainer.v1.papers']).history['199']")
    base = 'ege.calc.trainer.v1'
    solution, = json.loads(before[base + '.solutions.v1'])
    assert (solution['code'], solution['stdin']) == SAVED
    assert solution['name'] == 'Моё сохранённое решение'
    for key, values in [('task.5.200', TASK), ('edit.' + solution['id'], EDIT),
                        ('example.5.200', EXAMPLE), ('exam.1.300', EXAM)]:
        assert json.loads(before[base + '.py.' + key]) == {'code': values[0], 'stdin': values[1]}, key

    server.directory = ROOT
    tap('#gear')
    tap('[data-page=about]')
    tap('#checkRelease')
    p.wait_for_selector('#updateNotice')
    assert p.inner_text('#newVersion').strip() == 'Доступна версия 4.0'
    with p.expect_navigation():
        tap('#installRelease')
    assert p.locator('.brand small').inner_text() == '4.0'
    p.wait_for_function("""async()=> (await caches.keys()).includes('ege-calc-v40001')
        && !(await caches.keys()).includes('ege-calc-v39901')""")
    p.context.set_offline(True)
    p.reload()
    assert p.locator('.brand small').inner_text() == '4.0'
    assert before==ev(snapshot)
    assert profile(p) == old_profile
    new_layout = layout(p)
    # 4.0 can introduce additional blocks among the existing ones.
    old_ids = {row[0] for row in old_layout['blocks']}
    new_layout['blocks'] = [row for row in new_layout['blocks'] if row[0] in old_ids]
    assert new_layout == old_layout
    ev('openSavedList()')
    p.wait_for_selector('#savedList [data-status]')
    assert p.input_value('#savedList [data-status]') == '2'
    assert p.input_value('#savedList [data-rank]') == '3'
    tap('#closeSaved')
    ev('trainer.open()')
    tap('[data-action=papers]')
    assert p.get_attribute('.trainProblem','data-task-id')=='1.300'
    assert p.input_value('#paperForm input')=='12345'
    assert ev("JSON.parse(localStorage['ege.calc.trainer.v1.papers']).running.flags.includes(1)")
    tap('#trainerPython')
    check_editor(p, EXAM)
    # The updated trainer stylesheet must also be available after an offline reload.
    assert ev("getComputedStyle(document.getElementById('pyExplainClose')).minHeight === '44px'")
    p.goto(root+'?section=trainer&task=5&variant=200')
    assert p.get_attribute('#trainerStar','aria-pressed')=='true'
    tap('#trainerPython')
    check_editor(p, TASK)
    tap('#pyShelf')
    tap('[data-solution]')
    check_editor(p, EDIT)
    tap('#pyOriginal')
    check_editor(p, TASK)
    tap('#pyHide')
    tap('[data-action=solution]')
    tap('#pyExample')
    check_editor(p, EXAMPLE)
    assert not errors,errors
    print('3.9.9 -> 4.0 via update UI: offline cache, layout, favorites, profile, exam, saved solution and four Python drafts OK')


if __name__=='__main__':
    previous = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / 'Ege.calc-399'
    previous = previous.resolve(strict=True)
    for directory, version in [(previous, '3.9.9'), (ROOT, '4.0')]:
        actual = json.loads((directory / 'release.json').read_text(encoding='utf-8'))['version']
        assert actual == version, f'{directory}: expected {version}, got {actual}'
    with Server(('127.0.0.1',0),Static) as server, sync_playwright() as pw:
        server.directory = previous
        server.loads = []
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        try:
            check(browser.new_page(viewport=dict(width=360,height=800),is_mobile=True,has_touch=True,locale='ru-RU',reduced_motion='reduce'),server)
        finally:
            browser.close()
            server.shutdown()
