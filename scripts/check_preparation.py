"""Exercise the 3.0 student profile with synthetic data only."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROME"))
    page=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,
                         locale='ru-RU',reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda d:d.accept())
    page.set_default_timeout(5000)
    ev,tap,select=page.evaluate,page.tap,page.select_option
    page.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    ev("""()=>{
        const id=Date.now(),points=SUBJECTS.inf.tasks.map((max,i)=>i===25?1:0);
        state.singleMocks=[{id:id-1,s:'inf',d:'01.12',points,v:7},{id,s:'inf',d:'02.12',v:34}];
        state.fullMocks=[{id:id-2,d:'30.11',scores:{inf:45},sum:45}];
        state.subjectGoals={inf:81};
        saveState();
        localStorage.setItem('ege.calc.homeOrder',JSON.stringify(['homeTrend','overview','upcoming','studyPanel','homeAwards','homeUnis']));
        localStorage.setItem('ege.calc.hiddenHomeBlocks','["studyPanel"]');
    }""")
    original=ev('JSON.stringify([state.subjectGoals,state.singleMocks,state.fullMocks,state.primary,state.tasks])')
    page.reload()
    assert ev("overview.nextElementSibling===homePrep && studyPanel.hidden && !state.preparation")
    select('#homeSubject','inf')
    tap('[data-open=map]')
    tap('[data-task="26"]')
    assert ev("prepContent.innerText.includes('50%') && prepContent.innerText.includes('1 из 2 первичных')")
    tap('[data-status="3"]')
    tap('[data-task="14"]')
    tap('[data-status="2"]')
    assert ev("state.preparation['inf.26'].level===3 && state.preparation['inf.14'].level===2")
    tap('[data-mode=plan]')
    assert ev("planTarget.value==='81' && !document.getElementById('fromMock') && prepContent.innerText.includes('34 б.')")
    tap('#fromSkills')
    assert ev("state.preparation['inf.main'].points[25]===2")
    select('[data-part="26"]','1')
    tap('#prepGames')
    select('#planTarget','27')
    assert ev("""document.querySelector('.planScore strong').innerText==='27' &&
        document.querySelector('.planScore').innerText.includes('Цель достигнута')""")
    tap('#prepGames')
    tap('[data-kind=min]')
    tap('[data-pick="1"]')
    tap('[data-kind=max]')
    select('[data-part="27"]','2')
    tap('[data-kind=main]')
    assert ev("planTarget.value==='27' && state.preparation['inf.min'].points[0]===1 && state.preparation['inf.max'].points[26]===2")
    tap('#prepExit')
    page.reload()
    assert ev('JSON.stringify([state.subjectGoals,state.singleMocks,state.fullMocks,state.primary,state.tasks])')==original
    assert ev("""()=>{
      const orig=state.preparation;
      const ok=preparation=>validBackup({app:'ege.calc',version:1,state:{...state,preparation}});
      const entry=orig['inf.26'],plan=orig['inf.main'];
      if(!ok(orig)||plan.target!==27||entry.level!==3||plan.points[25]!==1)return false;
      const bad=[null,[],{'inf.28':entry},{'inf.1':{...entry,level:4}},{'inf.01':entry},{'other.main':plan},
        {'inf.max':{...plan,target:0}},{'inf.main':{...plan,points:[]}},
        {'inf.min':{...plan,points:plan.points.map(()=>3)}}];
      if(bad.some(ok))return false;
      const newer={...entry,updated:entry.updated+2,level:0};
      const other={...state,preparation:{'inf.26':newer,'inf.7':entry}};
      const merged=mergedProgress(state,other).preparation;
      if(merged['inf.26'].level!==0||!merged['inf.main']||!merged['inf.7'])return false;
      try{mergedProgress(state,{...other,preparation:{'inf.26':{...entry,level:0}}});return false}
      catch(e){return e.message==='conflict'}
    }""")
    tap('#gear')
    tap('#editHome')
    tap('[data-block=homePrep]')
    page.reload()
    assert ev("homePrep.hidden")
    tap('#navMocks')
    select('#singleMockSubjInput','inf')
    tap('#mockModeSingle .prepLinks button:last-child')
    tap('#resetPlan')
    assert ev("!state.preparation['inf.main'].points.some(Boolean) && state.preparation['inf.min'].points[0]===1")
    tap('#prepExit')
    ev("()=>{state.singleMocks.pop();renderSingleMocks()}")
    tap('#mockModeSingle .prepLinks button:last-child')
    tap('#fromMock')
    assert ev("state.preparation['inf.main'].points[25]===1")
    select('#prepSubject','rus')
    select('[data-part="27"]','17')
    assert ev("state.preparation['rus.main'].points[26]===17 && state.preparation['inf.main'].points[25]===1")
    assert ev("""()=>Object.entries(SUBJECTS).every(([key,s])=>{
      state.preparation[key+'.main']={points:s.tasks.slice(),target:100,updated:1};
      prepSubject.value=key;prepSubject.dispatchEvent(new Event('change'));
      return document.querySelector('.planScore strong').innerText==='100' &&
        prepContent.querySelectorAll('[data-pick],[data-part]').length===s.tasks.length;
    })""")
    for w in (320,360,390,412,768):
        page.set_viewport_size(dict(width=w,height=568 if w==320 else 800))
        for theme in ('dark','light','amoled'):
            ev("v=>{state.theme=v;applyLook()}",theme)
            for key in ('inf','eng','soc'):
                select('#prepSubject',key)
                for mode in ('map','plan'):
                    tap('[data-mode='+mode+']')
                    assert ev("""[prepScroll,prepContent,...prepContent.querySelectorAll('button,.prepPartial')].every(el=>
                      el.scrollWidth<=el.clientWidth+1 && el.offsetHeight>=44)"""),(w,theme,key,mode)
    assert not errors,errors
    print('Preparation, migration, statuses, partial credit, three independent strategies, merge, all subjects and 90 layouts OK')
    browser.close()
