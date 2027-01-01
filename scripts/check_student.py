"""Synthetic local profiles. No Telegram or sync server access."""
import os
from playwright.sync_api import sync_playwright

url=os.getenv("EGE_URL","http://localhost:8766/")
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROME"))
    p=b.new_page(viewport=dict(width=360,height=780),is_mobile=True,has_touch=True,
                 locale='ru-RU',service_workers='block',reduced_motion='reduce')
    p.set_default_timeout(4500)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('https://**/*',lambda r:r.abort())
    p.goto(url)
    ev,tap=p.evaluate,p.tap
    def profile():
        tap('#gear')
        tap('[data-page=profile]')
        p.wait_for_selector('#studentEdit')
    def edit(name):
        tap('#studentEdit')
        p.fill('#studentName',name)
        p.select_option('#studentGrade','11')
        tap('#studentSave')
        assert p.inner_text('#studentLabel')==name
    profile()
    snap=ev('JSON.stringify(state)')
    edit('Саша <b>тест</b>')
    assert ev('JSON.stringify(state)')==snap and not p.locator('#studentLabel b').count()
    assert 'Саша' not in ev("localStorage.getItem('egeStateV2')||''")
    p.reload()
    profile()
    assert p.inner_text('#studentLabel')=='Саша <b>тест</b>'
    assert '11 класс' in p.inner_text('#studentCaption')
    assert p.inner_text('#studentLevel')=='Уровень 1'
    tap('#studentEdit')
    p.fill('#studentName','Изменение')
    tap('#studentCancel')
    assert p.inner_text('#studentLabel')=='Саша <b>тест</b>'
    # Load the real client in the same browser storage partition for two mock Telegram IDs.
    for uid in [17,18,17]:
        p.unroute('https://telegram.org/js/**')
        sdk="""window.Telegram={WebApp:{initData:'mock',initDataUnsafe:{user:{id:%d}},
          ready(){},expand(){},isVersionAtLeast(){return false}}}""" % uid
        p.route('https://telegram.org/js/**',lambda r:r.fulfill(content_type='application/javascript',body=sdk))
        p.goto(url+'?test='+str(uid)+'#tgWebAppData=mock')
        p.wait_for_function('!document.body.inert')
        profile()
        if uid==17 and ev("localStorage.getItem('ege.calc.student.v1.tg.17')"):
            assert p.inner_text('#studentLabel')=='Первый'
        else:
            assert p.inner_text('#studentLabel')=='Мой профиль'
            edit('Первый' if uid==17 else 'Второй')
    p.goto(url+'?web')
    profile()
    assert p.inner_text('#studentLabel')=='Саша <b>тест</b>'
    ev("""()=>{
      const row=(id,missed)=>{
        const points=SUBJECTS.inf.tasks.map((v,i)=>v-Number(missed.includes(i+1)));
        return {id,s:'inf',d:'01.02',points,v:SUBJECTS.inf.scale[points.reduce((x,y)=>x+y)]};
      };
      state.singleMocks=[row(1,[14]),row(2,[14]),row(3,[14]),row(4,[]),row(5,[]),row(6,[])];
      studentProfile.show();
    }""")
    assert p.inner_text('#studentLevel')=='Уровень 2'
    assert p.inner_text('#studentCount')=='1 из 5'
    assert p.locator('.studentBars i').count()==6
    assert '+2 б.' in p.inner_text('#studentChart')
    p.select_option('#studentSubject','math')
    assert 'Добавь пробник' in p.inner_text('#studentChart')
    ev('()=>{state.singleMocks=[];studentProfile.show()}')
    assert p.inner_text('#studentLevel')=='Уровень 1'
    assert not errors,errors
    print('Profile isolation, cancel, reload, HTML safety and existing data OK')
    b.close()
