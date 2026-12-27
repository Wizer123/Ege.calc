"""Practice Edition. Only synthetic profiles on a local server."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    page=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,
                          locale='ru-RU',timezone_id='Asia/Yekaterinburg',reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.dismiss() if d.message.startswith('Сменить выбор') else d.accept())
    page.set_default_timeout(6000)
    ev,tap,sel,fill=page.evaluate,page.tap,page.select_option,page.fill
    page.clock.set_fixed_time('2026-12-27T12:00:00Z')
    page.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    assert ev("""new Set(Array.from(document.querySelectorAll("[id]"),x=>x.id)).size===document.querySelectorAll("[id]").length""")
    for size in (320,360,390,412,768):
        page.set_viewport_size(dict(width=size,height=760))
        for zoom in (100,200):
            issue=ev("""([size,zoom])=>{
                document.documentElement.style.fontSize=zoom+'%';
                state.theme=size===320?'light':size===390?'amoled':'dark';
                state.density=size===412?'normal':'compact';applyLook();
                const check=()=>{
                    const bad=[...byId('practice').querySelectorAll('*')].filter(el=>
                        el.clientWidth && el.clientHeight && el.scrollWidth>el.clientWidth+2 && !['INPUT','TEXTAREA'].includes(el.tagName));
                    return bad.map(el=>[el.id||el.tagName,el.className,el.clientWidth,el.scrollWidth]).slice(0,4)
                };
                const result={};
                for(const tab of ['library','reviews','stats','goal']){
                    practice.open(tab,'inf',14);
                    const a=check();if(a.length)result[tab]=a;
                    const add=byId('practice').querySelector('[data-do^=new]');
                    if(add){
                        add.click();const b=check();if(b.length)result[tab+'Form']=b;
                        practice.back();
                    }
                    practice.back();
                }
                return result;
            }""",[size,zoom])
            assert not issue,(size,zoom,issue)
    ev("document.documentElement.style.fontSize='100%'")
    page.set_viewport_size(dict(width=390,height=844))
    ev("""()=>{
       state.lessons={};
       for(const [ago,count,right] of [[0,10,8],[0,1,0],[1,5,0],[6,4,4],[7,6,5],[29,3,3],[30,3,1]]){
         state.lessons[crypto.randomUUID()]={s:'inf',day:studyToday()-ago,minutes:25,
             note:'',rows:[[14,count,right],[5,1,1]],updated:Date.now()};
       }
       focusKey='inf';saveState();renderDashboard();
    }""")
    assert ev("""()=>{
      const a=practice.series('inf',14,7),b=practice.series('inf',14,30),c=practice.series('inf',14,0);
      return a.total===20 && a.percent==='60%' && a.buckets[5].right===0 && !a.buckets[4].total &&
             b.total===29 && c.total===32 && c.right===21 && practice.series('math',14,7).percent==='—'
    }""")
    tap('#openDiary')
    sel('#diaryFilter','inf')
    tap('[data-practice=stats]')
    assert page.inner_text('#practiceHeading')=='Точность'
    sel('#practice [name=num]','14')
    assert '60%' in page.inner_text('#practice .dResult')
    assert '0%' in page.inner_text('.pChart') and '—' in page.inner_text('.pChart')
    tap('[data-period="30"]')
    assert 'из 29' in page.inner_text('#practice .dResult')
    tap('[data-period="0"]')
    assert 'из 32' in page.inner_text('#practice .dResult')
    tap('#practiceBack')
    tap('[data-practice=library]')
    tap('[data-do=newCard]')
    sel('#pForm [name=num]','14')
    fill('#pForm [name=title]','Неизвестная цифра')
    fill('#pForm [name=prompt]','<img src=x onerror=alert(1)>')
    fill('#pForm [name=url]','javascript:alert(1)')
    fill('#pForm [name=answer]','Перебрать все цифры')
    fill('#pForm [name=code]','print("</code>")')
    tap('#pForm [type=submit]')
    assert page.inner_text('#pProblem') and ev('!state.cards')
    fill('#pForm [name=url]','https://example.org/14')
    tap('#pForm [type=submit]')
    assert page.locator('[data-card]').count()==1
    fill('#pSearch','физика')
    assert page.locator('[data-card]').count()==0
    fill('#pSearch','ПЕРЕБРАТЬ')
    tap('[data-card]')
    assert not page.locator('#practice img').count()
    assert page.locator('#practice code').text_content()=='print("</code>")'
    tap('[data-do=repeatCard]')
    tap('[data-after="7"]')
    assert page.input_value('#pForm [name=date]')=='2027-01-03'
    tap('#pForm [name=alert]')
    tap('#pForm [type=submit]')
    assert 'облако' in page.inner_text('#pProblem')
    tap('#pForm [name=alert]')
    tap('#pForm [type=submit]')
    assert ev("state.reviews['inf.14'].day===studyToday()+7")
    tap('#practiceBack')
    tap('#practiceBack')
    tap('[data-view=week]')
    tap('[data-practice=goal]')
    fill('#pForm [name=target]','30')
    sel('#pForm [name=subject]','math')
    assert page.input_value('#pForm [name=subject]')=='inf'
    assert page.input_value('#pForm [name=target]')=='30'
    tap('#pForm [type=submit]')
    assert '24 из 30 · 80%' in page.inner_text('.pGoals')
    tap('[data-shift="1"]')
    assert 'из 30' not in page.inner_text('.pGoals')
    tap('#diaryClose')
    page.reload()
    tap('#openReviews')
    tap('.pReview .dLink')
    tap('[data-after="3"]')
    tap('#pForm [type=submit]')
    assert ev("state.reviews['inf.14'].day===studyToday()+3")
    tap('[data-finish]')
    assert ev("state.reviews['inf.14'].done && !byId('openReviews')")
    tap('#practiceBack')
    tap('#openDiary')
    tap('[data-practice=library]')
    tap('[data-card]')
    tap('[data-do=editCard]')
    fill('#pForm [name=title]','Новая карточка')
    ev('Object.values(state.cards)[0].updated+=1')
    tap('#pForm [type=submit]')
    assert 'изменилась' in page.inner_text('#pProblem')
    tap('#practiceBack')
    tap('[data-do=editCard]')
    tap('[data-do=delete]')
    assert not page.locator('[data-card]').count()
    assert ev("""()=>{
      const profile=JSON.parse(JSON.stringify(state)),key=Object.keys(profile.cards)[0];
      if(!validBackup({app:'ege.calc',version:1,state:profile}))return false;
      const local=structuredClone(profile);
      local.cards[key]={s:'inf',n:1,title:'Старая',prompt:'',answer:'',url:'',code:'',updated:1};
      const merged=mergedProgress(local,profile);
      return merged.cards[key].deleted && !practice.valid({reviews:{'inf.99':{deleted:true,updated:1}}}) &&
        !practice.valid({cards:{[key]:{...local.cards[key],url:'javascript:alert(1)'}}})
    }""")
    assert not errors,errors
    print('Library, links, escaping, merge, goals, periods, intervals, postponement and storage OK')
    browser.close()
