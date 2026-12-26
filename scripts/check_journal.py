"""Exercise the mistake journal with synthetic scores and no real user profile."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
                          locale='ru-RU',timezone_id='Asia/Yekaterinburg',reduced_motion='reduce')
    page.set_default_timeout(6000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    ev,tap,wait,select=page.evaluate,page.tap,page.wait_for_function,page.select_option
    def shot(name):
        if os.getenv('EGE_PREVIEW'):
            page.screenshot(path=Path(os.environ['EGE_PREVIEW'])/('journal-'+name+'.png'),animations='disabled')
    def profile():
        return ev("""JSON.stringify([state.primary,state.tasks,state.selected,
            state.singleMocks.map(({mistakes,...row})=>row),state.fullMocks.map(({mistakes,...row})=>row)])""")
    def layout():
        return ev("""[...document.querySelectorAll('dialog[open]'),document.documentElement].every(e=>
          e.scrollWidth<=e.clientWidth+1 && (!e.open || e.getBoundingClientRect().bottom<=innerHeight+1))""")
    def save(reason,note):
        select('#mistakeReason',reason)
        page.fill('#mistakeNote',note)
        tap('#saveMistake')
        wait('!mistakeEditor.open && mistakeBook.open')

    page.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    tap('#navMocks')
    select('#singleMockSubjInput','inf')
    tap('#openBook')
    assert ev("bookRows.innerText.includes('Сначала сохрани') && !newMistake.disabled")
    tap('#newMistake')
    assert ev("quickDialog.open && quickSubject.value==='inf'")
    page.fill('#quickPoints','34')
    tap('#quickForm .btn')
    wait("mistakeEditor.open && mistakeBook.open && mistakeAttempt.value==='s'+state.singleMocks[0].id")
    tap('#cancelMistake')
    tap('#closeBook')
    ev("""()=>{
      const date=new Date();date.setHours(17,35,40,500);
      const id=date.getTime(),d=date.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'});
      const points=SUBJECTS.inf.tasks.map((v,i)=>[1,19,20,21,26].includes(i+1)?v-1:v);
      const v=SUBJECTS.inf.scale[points.reduce((a,b)=>a+b,0)];
      const saved={id,d,v,s:'inf',points};
      state.singleMocks=[{id:id-40*86400000,d:'01.01',s:'inf',v:25},{id:id-30000,d,s:'inf',v},saved];
      state.fullMocks=[{id:id-300,d,sum:203,scores:{inf:61,rus:70,math:72}}];
      state.theme='amoled';state.accent=4;applyLook();saveState();renderSingleMocks();
    }""")
    initial=profile()
    assert ev("singleMockList.textContent.includes('17:35:40') && singleMockList.textContent.includes('17:35:10')")
    assert ev("""[...singleMockList.querySelectorAll('button')].every(b=>b.offsetHeight>=44 && b.offsetWidth>=44)""")
    assert ev("new Set([...singleMockList.querySelectorAll('small')].map(e=>e.innerText.split(' · Из суммы')[0])).size===4")
    assert ev("!state.singleMocks[2].mistakes && validBackup({app:'ege.calc',version:1,state})")
    tap('#singleMockList [data-review="3"]')
    assert ev("mistakeEditor.open && mistakeTasks.children.length===5 && !mistakeTasks.querySelector('[data-num=\"2\"]')")
    assert ev("mistakeTasks.querySelector('[data-num=\"26\"] small').textContent==='1/2'")
    tap('#pickGames')
    assert ev("mistakeTasks.querySelectorAll('[aria-pressed=true]').length===3")
    tap('#pickGames')
    assert ev("saveMistake.disabled")
    tap('#pickGames')
    select('#mistakeReason','code')
    page.fill('#mistakeNote','Забыл f перед скобкой в рекурсивном вызове.')
    ev('mistakeNote.blur()')
    shot('editor')
    tap('#saveMistake')
    wait('!mistakeEditor.open && mistakeBook.open')
    assert ev("bookRows.children.length===3 && !state.singleMocks[1].mistakes && !state.fullMocks[0].mistakes")
    tap('#newMistake')
    assert ev('mistakeTasks.children.length===2 && pickGames.hidden')
    tap('#mistakeTasks [data-num="1"]')
    save('attention','Перепутал цифры при переносе ответа.')
    assert ev("bookRatio.innerText==='0 из 4' && bookScope.textContent.includes('17:35')")
    shot('all')
    select('#bookReason','code')
    assert ev('bookRows.children.length===3 && bookNumber.options.length===4')
    tap('#practiceStart')
    assert ev("practiceContent.innerText.includes('№ 19') && !practiceContent.textContent.includes('Забыл')")
    assert layout()
    shot('practice')
    tap('#practiceReveal')
    assert ev("practiceContent.innerText.includes('Забыл') && !practiceDecide.hidden")
    tap('#practiceSolved')
    assert ev("practiceContent.innerText.includes('№ 20') && practiceDecide.hidden")
    for _ in range(2):
        tap('#practiceReveal')
        tap('#practiceLater')
    assert ev("practiceContent.innerText.includes('1 из 3') && !practiceFinish.hidden")
    tap('#practiceFinish')
    assert ev("bookRows.children.length===2 && bookRatio.innerText==='1 из 4'")
    tap('#bookDone')
    tap('[data-review-toggle="0"]')
    tap('#bookPending')
    select('#bookReason','code')
    select('#bookNumber','21')
    assert ev("bookRows.children.length===1 && bookRows.innerText.includes('21')")
    tap('[data-review-toggle="0"]')
    assert ev("bookRatio.innerText==='1 из 4' && bookRows.children.length===2")
    tap('#undoReview')
    assert ev("bookRatio.innerText==='0 из 4' && bookRows.children.length===3")
    select('#bookNumber','21')
    tap('[data-review-toggle="0"]')
    tap('#bookDone')
    assert ev("bookRows.children.length===1 && bookRows.innerText.includes('21')")
    tap('[data-review-toggle="0"]')
    assert ev("bookRatio.innerText==='0 из 4'")
    tap('#bookPending')
    tap('[data-review-edit="0"]')
    save('attention','<b>56 вместо 65</b> & проверка разметки')
    assert ev("!bookRows.querySelector('.bookNote b') && bookRows.innerText.includes('<b>56')")
    assert ev("!buildShareText().includes('56 вместо 65') && !buildShareText().includes('скобкой')")
    tap('#closeBook')
    tap('#singleMockList [data-review="1"]')
    assert ev("mistakeTasks.children.length===27 && !mistakeTasks.querySelector('small')")
    tap('[data-num="1"]')
    save('attention','Отдельная запись')
    tap('#bookScope')
    assert ev("bookRatio.innerText==='0 из 5'")
    select('#bookNumber','1')
    assert ev("bookRows.children.length===2 && bookRows.innerText.includes('Отдельная запись')")
    tap('#closeBook')
    tap('#singleMockList [data-review="2"]')
    tap('[data-num="10"]')
    save('time','На этот номер не хватило времени')
    assert ev("state.fullMocks[0].mistakes['inf.10'].reason==='time'")
    tap('#bookScope')
    select('#bookSubject','rus')
    assert ev("bookRatio.innerText==='0 из 0'")
    tap('#newMistake')
    tap('[data-num="10"]')
    save('calculation','Отдельный предмет')
    assert ev("Object.keys(state.fullMocks[0].mistakes).length===2")
    select('#bookSubject','inf')
    assert ev("bookRatio.innerText==='0 из 6'")
    assert initial==profile()
    for w in (320,360,390,412,768):
        page.set_viewport_size({'width':w,'height':720})
        for theme in ('amoled','light','dark'):
            ev("theme=>{state.theme=theme;applyLook()}",theme)
            assert layout(),(w,theme,'book')
            assert ev("bookActions.getBoundingClientRect().top >= bookScroll.getBoundingClientRect().bottom-1")
            tap('#practiceStart')
            assert layout(),(w,theme,'practice')
            tap('#leavePractice')
            tap('#newMistake')
            assert layout(),(w,theme,'editor')
            assert ev("""Array.from(mistakeTasks.children).every(b=>b.offsetHeight>=44 && b.offsetWidth>=44)""")
            tap('#cancelMistake')
        if w==320:shot('small')
    tap('#closeBook')
    page.reload()
    select('#singleMockSubjInput','inf')
    assert ev("validBackup({app:'ege.calc',version:1,state}) && !storageBlocked")
    assert ev("""()=>{
        const copy=structuredClone(state), m=copy.singleMocks[2];
        const bad=mistakes=>{m.mistakes=mistakes;return !validBackup({app:'ege.calc',version:1,state:copy})};
        const entry={reason:'code',note:'',done:false,updated:5};
        return bad({'inf.99':entry}) && bad({'rus.10':entry}) && bad({'inf.5':{...entry,reason:'x'}}) &&
          bad({'inf.1':{...entry,note:'1'.repeat(181)}}) && bad({'inf.1':{deleted:true,updated:2,note:'hi'}}) &&
          bad({'inf.4':{...entry,done:1}}) && bad([]) && bad(null);
    }""")
    tap('#openBook')
    assert ev("bookRatio.innerText==='0 из 6'")
    tap('#newMistake')
    select('#mistakeAttempt',index=3)
    tap('[data-num="9"]')
    save('topic','Старая работа')
    assert ev("bookRatio.innerText==='0 из 7'")
    tap('#closeBook')
    tap('[data-range="7"]')
    tap('#openBook')
    assert ev("bookRatio.innerText==='0 из 6' && bookPeriod.value==='7'")
    select('#bookPeriod','0')
    assert ev("bookRatio.innerText==='0 из 7' && document.querySelector('[data-range=\"0\"]').ariaPressed==='true'")
    select('#bookPeriod','30')
    assert ev("bookRatio.innerText==='0 из 6' && periodDays===30")
    select('#bookPeriod','7')
    tap('[data-review-edit="0"]')
    tap('#removeMistake')
    assert ev("bookRatio.innerText==='0 из 5' && state.singleMocks[2].mistakes['inf.1'].deleted")
    assert ev("!JSON.stringify(state).includes('56 вместо 65')")
    # A fresh object graph and edits to other slots must not invalidate a draft.
    tap('[data-review-edit="0"]')
    page.fill('#mistakeNote','Сохранённый текст')
    ev("""()=>{
        state.singleMocks=structuredClone(state.singleMocks);
        const other=state.singleMocks[2].mistakes['inf.20'];
        other.note='Заметка со второго устройства';other.updated++;renderAll();
    }""")
    tap('#saveMistake')
    assert ev("""!mistakeEditor.open && state.singleMocks[2].mistakes['inf.19'].note==='Сохранённый текст' &&
        state.singleMocks[2].mistakes['inf.20'].note==='Заметка со второго устройства'""")
    # An actual change to the same slot must leave the local text available.
    tap('[data-review-edit="0"]')
    page.fill('#mistakeNote','Черновик')
    ev("""()=>{
        state.singleMocks=structuredClone(state.singleMocks);
        const item=state.singleMocks[2].mistakes['inf.19'];
        item.note='Новая версия';item.updated++;renderAll();
    }""")
    tap('#saveMistake')
    assert ev("mistakeEditor.open && mistakeWarning.innerText && mistakeNote.value==='Черновик' && !JSON.stringify(state).includes('Черновик')")
    tap('#cancelMistake')
    tap('#closeBook')
    assert initial==profile()
    ev("delSingleMock(state.singleMocks[2].id)")
    tap('#openBook')
    assert ev("bookRatio.innerText==='0 из 2'")
    # A concurrent change to one selected number must cancel the *entire* group.
    tap('#newMistake')
    select('#mistakeAttempt',index=1)
    tap('#pickGames')
    select('#mistakeReason','code')
    ev("""()=>{
        state.singleMocks[1].mistakes['inf.20']={reason:'topic',note:'Другая запись',updated:9,done:false};
    }""")
    tap('#saveMistake')
    assert ev("""mistakeWarning.innerText && state.singleMocks[1].mistakes['inf.20'].note==='Другая запись'
      && !state.singleMocks[1].mistakes['inf.19'] && !state.singleMocks[1].mistakes['inf.21']""")
    tap('#cancelMistake')
    tap('#closeBook')
    ev("""()=>{
        const points=SUBJECTS.inf.tasks.slice();
        state.singleMocks=[{id:Date.now(),s:'inf',d:'26.12',points,v:100}];
        state.fullMocks=[];renderSingleMocks();
    }""")
    tap('#singleMockList [data-review]')
    assert ev("bookRows.innerText.includes('на максимум') && newMistake.hidden && !mistakeEditor.open")
    assert not errors,errors
    print('Journal, manual and partial marks, 19–21, same-minute work, full sets, filters, undo, deletion, stale edits and five widths OK')
    browser.close()
