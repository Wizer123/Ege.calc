"""Exercise the real dashboard from a disposable local profile."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
                 locale='ru-RU',reduced_motion='reduce',service_workers='block')
    p.set_default_timeout(7000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:(errors.append(d.message),d.dismiss()))
    p.clock.set_fixed_time('2027-01-27T12:00:00Z')
    p.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    ev,tap=p.evaluate,p.tap
    ev("""()=>{
      Object.assign(state,{theme:'amoled',accent:4,selected:['rus','math','inf'],subjectGoals:{inf:90,rus:70,math:90},target:250,idPts:0,fullMocks:[],motion:false});
      Object.assign(state.primary,{rus:37,math:21,inf:22});
      const errors=[[14,17,20,22,23,24,25,26],[14,15,17,18,20,22,24,25,26],[14,17,20,22,24,25,26]];
      state.singleMocks=[70,75,72,80,78,83].map((v,i)=>{
        const m={s:'inf',id:Date.now()-(5-i)*86400000*7,v};
        m.d=new Date(m.id).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'});
        if(i>=3)m.points=SUBJECTS.inf.tasks.map((t,j)=>t-Number(errors[i-3].includes(j+1)));
        return m;
      });
      saveState();
      localStorage.setItem('ege.calc.homeOrder',JSON.stringify(['homeGoal','homePins','studyPanel','overview']));
      localStorage.setItem('ege.calc.student.v1',JSON.stringify({name:'Саша',grade:'11'}));
    }""")
    p.reload()
    assert ev("validBackup({app:'ege.calc',version:1,state})")
    assert '№ 14' in p.inner_text('#routeTitle') and '3 из 3' in p.inner_text('#routeWhy')
    def layout(sel):
        for w in [320,360,412,390]:
            p.set_viewport_size({'width':w,'height':844})
            assert ev("""s=>document.documentElement.scrollWidth<=innerWidth &&
              [...document.querySelectorAll(s)].every(n=>n.scrollWidth<=n.clientWidth+1)""",sel), w
    def shot(label):
        if os.getenv('EGE_SHOTS'):
            p.screenshot(path=str(Path(os.environ['EGE_SHOTS'])/(label+'.png')))
    layout('#studyPanel,#todayButton,#routeGo,#dailyRoute')
    shot('Home')
    tap('#gear')
    tap('[data-page=profile]')
    assert ev("studentLevel.innerText==='Уровень 2' && studentCount.innerText==='3 из 5'")
    assert '+8 б.' in p.inner_text('#studentChart')
    layout('#prefs,#student,#studentChart,.studentBars,#studentSubject')
    shot('Profile')
    ev('prefs.close()')
    tap('#routeGo')
    assert p.inner_text('#trainerTitle')=='Задание № 14'
    assert ev('!studyPanel.open')
    ev("()=>{byId('trainer').close();state.singleMocks=[];state.fullMocks=[{id:5,d:'01.01',scores:{rus:60},sum:60,mistakes:{'rus.27':{reason:'topic',done:false,note:'',updated:3}}}];renderHome()}")
    assert 'журнала' in p.inner_text('#routeWhy')
    tap('#routeGo')
    assert ev("byId('prep').open && !!document.querySelector('.prepGrid [data-task=\"27\"][aria-pressed=true]')")
    ev("""()=>{
      byId('prep').close();
      state.fullMocks=[];
      state.planRules={[studyToday()]:{active:true,minutes:50,rest:[],off:[studyToday()],targets:{},priority:[],updated:1}};
      renderHome();
    }""")
    assert p.is_hidden('#dailyRoute')
    ev("""()=>{state.weekTasks={[crypto.randomUUID()]:{s:'inf',day:studyToday(),n:7,note:'',done:false,updated:1}};renderHome()}""")
    assert '№ 7' in p.inner_text('#routeTitle')
    ev("""()=>{Object.values(state.weekTasks)[0].done=true;renderHome()}""")
    assert p.is_hidden('#dailyRoute')
    ev("""()=>{
      delete state.weekTasks; delete state.planRules;saveState();
      localStorage.setItem('ege.calc.trainer.v1',JSON.stringify({'5.12':{result:'wrong',tries:1,wins:0}}));
    }""")
    p.reload()
    assert '№ 5' in p.inner_text('#routeTitle') and 'тренажёре' in p.inner_text('#routeWhy')
    assert not errors,errors
    print('Route, journal, schedule, trainer history, levels, charts and 4 widths OK')
    b.close()
