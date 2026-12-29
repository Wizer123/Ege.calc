"""3.7 layout and appearance checks using a disposable browser profile."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
                 reduced_motion='no-preference',locale='ru-RU',timezone_id='Asia/Yekaterinburg')
    p.set_default_timeout(7000)
    errors=[]
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.on('dialog',lambda d:d.accept())
    p.goto(os.getenv('EGE_URL','http://localhost:8766/'))
    ev,tap=p.evaluate,p.tap
    def home():
        tap('#gear')
        tap('#editHome')
    def leave():
        tap('#homePrefs .square')
        tap('#prefs .square')
    def layout():
        return ev("""()=>[
          [...screenHome.querySelectorAll(':scope>[data-size]')].map(b=>[b.id,b.hidden,b.dataset.size]),
          [...homePins.children].map(b=>b.dataset.go)]""")
    ev("""()=>{
        Object.assign(state,{primary:{inf:17,rus:40,math:15},target:250,accent:3,theme:'amoled'});
        saveState();
        localStorage.setItem('ege.calc.homeOrder','["upcoming","overview","homePrep"]');
        localStorage.setItem('ege.calc.hiddenHomeBlocks','["studyPanel"]');
    }""")
    p.reload()
    initial=layout()
    assert [r[0] for r in initial[0][:4]]==['homeGoal','homePins','upcoming','overview']
    assert len(initial[0])==9 and ev('studyPanel.hidden')
    home()
    for name in ('minimal','admission','study'):
        tap('[data-preset='+name+']')
        assert ev("document.querySelectorAll('[data-preset][aria-pressed=true]').length===1")
        if name=='admission':
            assert layout()[1]==['pass','saved','sim','compare'] and not ev('homeUnis.hidden')
    assert ev('!studyPanel.hidden && homeGoal.nextElementSibling===studyPanel')
    p.reload()
    home()
    tap('#undoLayout')
    assert layout()==initial
    tap('select[data-home-size=overview]')
    p.get_by_role('button',name='Крупный',exact=True).tap()
    assert ev("overview.dataset.size==='large'")
    tap('[data-layout=pins]')
    assert ev('pinOptions.querySelectorAll("button").length===39')
    tap('#myPins [data-pin=record]')
    for key in ('python','week','personal'):
        tap('#pinOptions [data-pin='+key+']')
    assert p.is_disabled('#pinOptions [data-pin=calc]')
    assert layout()[1]==['pass','python','week','personal']
    leave()
    tap('#homePins [data-go=python]')
    assert ev('pythonPanel.open')
    ev('pythonPanel.close()')
    updated=layout()
    p.reload()
    assert layout()==updated
    home()
    tap('[data-layout=pins]')
    for i in range(4):
        p.locator('#myPins button').first.tap()
    assert ev('homePins.hidden && !homePins.children.length')
    tap('#pinOptions [data-pin=map]')
    assert ev('!homePins.hidden')
    tap('[data-layout=blocks]')
    ev("blockList.querySelectorAll('input:checked').forEach(el=>el.click())")
    leave()
    tap('#emptyHome')
    tap('#showBlocks')
    tap('#homePrefs .square')
    tap('#gear')
    tap('[data-page=style]')
    tap('[data-theme=ocean]')
    def color(value):
        p.fill('#customHex',value)
        tap('#colorForm button')
    color('xzzz')
    assert ev("!state.hex && customHex.getAttribute('aria-invalid')==='true'")
    color('4dB')
    assert ev("state.hex==='#44DDBB'")
    color('#45aaff')
    tap('[data-face=serif]')
    p.press('#roundness','Home')
    assert ev("state.corners===0 && getComputedStyle(overview).borderRadius==='0px'")
    p.press('#roundness','End')
    tap('#motion')
    assert ev('motionModes.hidden && !state.motion && !motionEnabled()')
    tap('#motion')
    tap('[data-speed=soft]')
    assert ev("motionDuration(100)===165")
    p.reload()
    assert ev("""state.theme==='ocean' && state.hex==='#45AAFF' && state.face==='serif' &&
       state.corners===28 && state.speed==='soft' && state.motion && state.primary.inf===17 &&
       state.target===250 && validBackup({app:'ege.calc',version:1,state})""")
    assert ev("""[{hex:'bad'},{hex:'#0000000'},{corners:29},{face:'url'},{speed:1}]
        .every(x=>!validBackup({app:'ege.calc',version:1,state:{...state,...x}}))""")
    p.emulate_media(reduced_motion='reduce')
    p.wait_for_function("document.documentElement.classList.contains('still') && !motionEnabled()")
    tap('#gear')
    tap('[data-page=style]')
    tap('[data-accent="2"]')
    assert ev('state.hex===undefined && state.accent===2')
    tap('#resetStyle')
    assert ev("state.theme==='dark' && state.corners===undefined && state.primary.inf===17 && state.target===250")
    tap('#prefs .square')
    tap('#prefs .square')
    # Verify actual computed contrast on the tinted surface and the action button.
    assert ev("""()=>{
      function l(hex){
        const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
        const [r,g,b]=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
        return .2126*r+.7152*g+.0722*b;
      }
      for(const c of ['#000000','#ffffff','#ffe500','#ff6990','#0000ff','#353535','#00ff00']){
        const [bright,deep]=accentPair(c);
        if((l(bright)+.05)/(l('#1b342b')+.05)<4.5||1.05/(l(deep)+.05)<4.5||
          (l('#f2ecfc')+.05)/(l(deep)+.05)<4.5)return false;
      }
      return true;
    }""")
    cases=0
    for width in (320,360,390,768):
        p.set_viewport_size({'width':width,'height':720})
        for theme in ('amoled','ocean','forest','lilac','sand'):
            for face in ('system','sans','serif'):
                bad=ev("""([theme,face])=>{
                  Object.assign(state,{theme,face,corners:26,hex:'#154367'});
                  applyLook();openSettings();settingsPage('style');
                  if(prefs.scrollWidth>prefs.clientWidth+1)return 'style';
                  prefs.close();
                  for(const btn of presets.querySelectorAll('button')){
                    btn.click();
                    if(document.documentElement.scrollWidth>innerWidth)return btn.dataset.preset;
                  }
                }""",[theme,face])
                assert not bad,(width,theme,face,bad)
                cases+=1
    assert not errors,errors
    print('Home presets, undo, pins, sizes, contrast, data and',cases,'responsive style combinations OK')
    b.close()
