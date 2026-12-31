"""Mobile trainer. Start a local site on port 8766, then run this file."""
import os


def check(page, url):
    ev, tap, fill = page.evaluate, page.tap, page.fill
    first = '#trainerForm input:first-child'
    def enter(values):
        for k, value in enumerate(values, 1):
            fill(f'#trainerForm input:nth-child({k})', str(value))

    second = '#trainerForm input:nth-child(2)'
    task = "document.querySelector('.trainProblem').dataset.taskId"
    back = '#trainerBack'
    solution = '#trainerBody [data-action=solution]'
    page.goto(url)
    ev("(()=>{state.primary.inf=11;state.target=243;saveState()})()")
    tap('#navLearn')
    tap('#screenLearn [data-go=trainer]')
    assert ev("byId('trainer').open && document.querySelectorAll('#trainer [data-topic]').length===27")
    tap('#trainer [data-topic="5"]')
    assert ev(task) == '5.1'
    tap('#trainerStar')
    tap('#trainerBody [data-action=hint]')
    assert ev("!byId('trainHint').hidden")
    for value in ('', 'x', '1.5', '-15'):
        fill(first, value)
        tap('#trainerCheck')
        assert ev("byId('trainerReply').innerText && !JSON.parse(localStorage['ege.calc.trainer.v1'])['5.1'].result")
    fill(first, '25')
    tap('#trainerCheck')
    assert ev("byId('trainerReply').innerText.includes('неверно')")
    page.reload()
    tap('#screenLearn [data-go=trainer]')
    assert ev("document.querySelector('#trainer [data-list=starred] b').textContent==='1'")
    tap('#trainer [data-list=wrong]')
    tap('#trainer [data-pick="5.1"]')
    fill(first, '26')
    tap('#trainerCheck')
    assert ev("!byId('trainerNext').hidden && byId('trainerCheck').hidden")
    tap(solution)
    assert ev("byId('trainerCode').textContent===infoBank.get('5.1').code")
    tap(back)
    assert ev("byId('trainerForm').elements.answer.value==='26' && byId('trainHint').hidden")
    tap('#trainerNext')
    assert ev("byId('trainerBody').innerText.includes('Ошибок пока нет')")
    tap(back)
    tap('#trainer [data-topic="5"]')
    assert ev(task) == '5.2'
    tap('#trainer [data-action=variants]')
    assert ev("document.querySelectorAll('#trainer [data-variant]').length===300")
    tap('#trainer [data-variant="5.31"]')
    assert ev(task) == '5.31'
    tap(back)
    tap('#trainer [data-topic="19"]')
    tap('#trainer [data-game="20"]')
    assert ev(task) == '20.1'
    fill(first, '17')
    tap('#trainerCheck')
    assert ev("byId('trainerReply').textContent.includes('оба')")
    fill(second, '10')
    tap('#trainerCheck')
    assert ev("byId('trainerReply').textContent.includes('возрастанию')")
    fill(first, '10')
    fill(second, '17')
    tap('#trainerCheck')
    assert ev("!byId('trainerNext').hidden")
    tap('#trainer [data-game="21"]')
    assert ev(task) == '21.1'
    tap(back)

    # Retry one mistake, read one solution first and solve the other three unaided.
    tap('#trainer [data-action=mix]')
    tap('[data-action=startMix]')
    pause = ev(task)
    tap(back)
    tap('#mixStay')
    assert ev(task) == pause
    numbers = set()
    for i in range(5):
        current = ev(task)
        numbers.add(int(current.split('.')[0]))
        answer = ev(f"infoBank.get({task}).answer")
        if i == 0:
            if isinstance(answer[0], str):
                value = answer[0]
                enter([value[::-1] if value.isalpha() else '0'+value])
            else:
                enter([v+1 for v in answer])
            tap('#trainerCheck')
            assert ev("!byId('trainerNext').hidden && !byId('trainerCheck').hidden")
        if i == 1:
            tap(solution)
            tap(back)
        enter(answer)
        tap('#trainerCheck')
        assert ev("byId('trainerReply').textContent.startsWith('Верно')")
        tap('#trainerNext')
    assert len(numbers) == 5
    assert ev("document.querySelector('.trainScore strong').textContent==='3 из 5' && diary.lessons().length===0")
    fill('#trainLog input', '23')
    tap('#trainer [data-review-id]')
    tap(back)
    tap('#trainLog button')
    assert ev("diary.lessons().length===1 && !byId('trainLog')")
    tap('#trainer [data-review-id]')
    tap(back)
    assert ev("!byId('trainLog')")
    page.goto(url + '?section=trainer&task=13&variant=28')
    assert ev(task) == '13.28'
    assert ev("state.primary.inf===11 && state.target===243 && diary.valid(state)")
    lesson = ev("diary.lessons()[0]")
    assert lesson['s'] == 'inf' and lesson['minutes'] == 23
    assert {n for n, count, right in lesson['rows']} == numbers
    assert [row[2] for row in lesson['rows']] == [0, 0, 1, 1, 1]
    fill(first, '0')
    tap('#trainerCheck')
    assert ev("byId('trainerReply').textContent.includes('Верно')")
    tap(back)
    tap('#trainerClose')
    tap('#openFinder')
    fill('#findQuery', 'кегэ')
    tap('#findResults [data-go=trainer]')
    assert ev("!byId('finder').open && byId('trainer').open")
    tap('#trainerClose')
    tap('#navHome')
    ev("(()=>{homeSubject.value='inf';homeSubject.dispatchEvent(new Event('change'))})()")
    tap('#homePrep [data-open=map]')
    tap('#prep [data-task="16"]')
    tap('#taskTrainer')
    assert ev(task).startswith('16.')
    tap(back)
    tap('#trainerClose')
    assert ev("byId('prep').open && !byId('trainer').open")
    tap('#prepExit')
    # Target mistakes without marking all fields as incorrect.
    ev("trainer.open(25,1)")
    values = ev("infoBank.get('25.1').answer")
    values[7] = 0
    enter(values)
    tap('#trainerCheck')
    assert ev("document.querySelectorAll('#trainer input[aria-invalid=true]').length===1")
    assert ev("document.activeElement===document.querySelector('#trainerForm input:nth-child(8)')")
    assert ev("byId('trainerReply').innerText.includes('строку 4')")
    fill('#trainerForm input:nth-child(8)', str(ev("infoBank.get('25.1').answer[7]")))
    tap('#trainerCheck')
    assert ev("byId('trainerReply').innerText.startsWith('Верно')")
    for n,v,attempt,phrase in [(3,1,'20','партии'), (10,1,'40','части слов')]:
        ev(f"trainer.open({n},{v})")
        enter([attempt])
        tap('#trainerCheck')
        assert phrase in ev("byId('trainerReply').innerText")
        tap(solution)
        assert phrase in ev("document.querySelector('.trainSolution').innerText")
        assert ev("byId('trainerBody').scrollWidth<=byId('trainerBody').clientWidth+1")
    ev("trainer.open(17,2)")
    enter([78,'−9626'])
    tap('#trainerCheck')
    assert ev("byId('trainerReply').innerText.startsWith('Верно')")
    ev("(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}})()")
    ev("trainer.open(14,2)")
    tap('#trainerStar')
    assert ev("byId('trainerWarning').textContent.includes('перезагрузки')")


if __name__ == '__main__':
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True,
                                has_touch=True, locale='ru-RU', reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_default_timeout(6000)
        check(page, os.getenv('EGE_URL', 'http://localhost:8766/'))
        assert not errors, errors
        print('Answers, retry, variants, game links, five-task results, diary and navigation OK')
        browser.close()
