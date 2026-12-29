// Telegram owns the account-specific storage. Never use client profile data as a credential.
const head = 'ege_v15';
function cloudStore(api, status) {
  const call=(method,...args)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('timeout')),6500);
    api[method](...args,(err,result)=>{
      clearTimeout(timer);
      if(err || result===false)reject(Error('storage'));
      else resolve(result);
    });
  });
  const keys=rev=>{
    if(!rev)return [];
    if(!/^[a-f0-9]{32}_[1-9][0-9]?$/.test(rev))throw Error('revision');
    return Array.from({length:Number(rev.split('_')[1])},(_,i)=>'ege_'+rev+'_'+i);
  };
  let rev='', last='', timer, pending=Promise.resolve();
  const label=text=>{status.textContent=text};
  async function load(){
    rev=await call('getItem',head)||'';
    if(rev){
      const ids=keys(rev), values=await call('getItems',ids);
      if(ids.some(k=>!values[k]))throw Error('incomplete');
      const data=JSON.parse(ids.map(k=>values[k]).join(''),(k,v)=>
        ['__proto__','prototype','constructor'].includes(k)?undefined:v);
      if(!validBackup(data))throw Error('invalid');
      Object.assign(state,data.state);
      activeSubj=scaleSubjKey=singleMockSubjKey=state.selected[0];
      last=JSON.stringify(data);
    }
    label('Облако Telegram подключено');
  }
  async function write(raw){
    if(last===raw){label('Синхронизировано');return true}
    const parts=raw.match(/[\s\S]{1,1000}/gu);
    if(parts.length>99){label('Копия слишком большая. Экспортируй данные.');return false}
    const next=crypto.randomUUID().replaceAll('-','')+'_'+parts.length;
    const ids=keys(next), previous=keys(rev);
    if((await call('getItem',head)||'')!==rev)throw Error('conflict');
    for(let i=0;i<ids.length;i++)await call('setItem',ids[i],parts[i]);
    if((await call('getItem',head)||'')!==rev){
      await call('removeItems',ids);
      throw Error('conflict');
    }
    await call('setItem',head,next);
    rev=next;last=raw;
    label('Синхронизировано');
    if(previous.length)await call('removeItems',previous).catch(()=>{});
    return true;
  }
  function flush(st){
    clearTimeout(timer);timer=null;
    const raw=JSON.stringify({app:'ege.calc',version:1,state:st});
    pending=pending.then(()=>write(raw)).catch(err=>{
      label(err.message==='conflict'?'Облако изменилось на другом устройстве. Экспортируй данные и открой приложение заново.':'Не сохранено. Проверь соединение и повтори.');
      return false;
    });
    return pending;
  }
  function save(){
    clearTimeout(timer);
    label('Сохранение…');
    timer=setTimeout(()=>flush(state),500);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer)flush(state)});
  return {load,save,restore:flush};
}

export async function connect(tg){
  const supported=v=>tg?.isVersionAtLeast(v);
  const css=document.createElement('style');
  css.textContent=`
    :root{--insetTop:calc(var(--tg-safe-area-inset-top,0px) + var(--tg-content-safe-area-inset-top,0px));
      --insetBottom:max(env(safe-area-inset-bottom),calc(var(--tg-safe-area-inset-bottom,0px) + var(--tg-content-safe-area-inset-bottom,0px)))}
    body{padding-top:calc(16px + var(--insetTop));padding-bottom:calc(95px + var(--insetBottom))}
    .bottom-nav{padding-bottom:calc(6px + var(--insetBottom))}
    dialog#prefs,dialog#program,dialog#comparison,dialog#savedList{max-height:calc(95dvh - var(--insetTop) - var(--insetBottom));margin-top:calc(2dvh + var(--insetTop))}
    #hello{color:var(--purple);overflow-wrap:anywhere;font-weight:600;margin:8px 0}
    #tgStatus{font-size:.84rem;color:var(--muted);margin:8px 0 12px}
  `;
  document.head.append(css);
  const version=document.querySelector('.brand small').textContent;
  document.querySelector('#prefs center').textContent=`Ege.calc ${version} · Telegram Edition`;
  const card=document.createElement('section');
  card.className='card';
  card.dataset.section='cloud';card.hidden=true;
  card.innerHTML='<h3>Telegram</h3><p role="status" id="tgStatus">Проверка облака…</p>';
  byId('prefs').querySelector('.heading').after(card);
  const status=byId('tgStatus');
  const hello=document.createElement('div');
  hello.id='hello';
  hello.textContent=tg?.initDataUnsafe?.user?.first_name?'Привет, '+tg.initDataUnsafe.user.first_name+'!':'Ege.calc · Telegram';
  byId('screenHome').prepend(hello);
  tg?.ready();
  tg?.expand();
  function button(text,fn){
    const b=document.createElement('button');
    b.textContent=text;b.onclick=fn;card.append(b);return b;
  }
  if(supported('8.0')){
    const full=button('',()=>tg.isFullscreen?tg.exitFullscreen():tg.requestFullscreen());
    const update=()=>full.textContent=tg.isFullscreen?'Выйти из полного экрана':'На весь экран';
    update();tg.onEvent('fullscreenChanged',update);
  }
  if(supported('6.1')){
    card.insertAdjacentHTML('beforeend','<label>Виброотклик<input type="checkbox" role="switch" id="vibrate"></label>');
    document.addEventListener('click',e=>{
      if(state.vibrate!==false&&e.target.closest('button,.task-pill'))tg.HapticFeedback.selectionChanged();
    });
    tg.BackButton.onClick(()=>{
      const modal=document.activeElement?.closest('dialog[open]') || document.querySelector('dialog[open]');
      if(byId('choiceSheet')?.open)byId('choiceSheet').close();
      else if(byId('trainer').open)trainer.back();
      else if(byId('personalSettings').open)planUI.cancel();
      else if(byId('pythonPanel').open)pythonTemplates.back();
      else if(byId('practice').open)practice.back();
      else if(byId('diaryEdit').open)diary.cancel();
      else if(byId('diaryHub').open)byId('diaryHub').close();
      else if(byId('mistakeEditor').open)errorBook.cancel();
      else if(byId('practiceBook').open)byId('practiceBook').close();
      else if(modal===byId('prefs'))backSettings();
      else if(modal)modal.close();
      else switchScreen('Home');
    });
    const back=()=>state.screen==='Home'&&!document.querySelector('dialog[open]')?tg.BackButton.hide():tg.BackButton.show();
    new MutationObserver(back).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','class']});
    tg.SettingsButton?.onClick(()=>{if(!document.querySelector('dialog[open]'))openSettings()});
    if(supported('7.0'))tg.SettingsButton?.show();
  }
  const hint=document.createElement('p');
  hint.className='muted';
  hint.textContent='Чтобы получать напоминания, отправь боту /exam, дату ДД.ММ.ГГГГ и предмет. Проверь дату по своему расписанию.';
  card.append(hint);
  let cloud;
  if(tg?.initData && supported('6.9')){
    try{
      const store=cloudStore(tg.CloudStorage,status);
      await store.load();
      cloud=store;
      button('Сохранить сейчас',()=>cloud.restore(state));
    }catch{}
  }
  if(!cloud){
    status.textContent='Облако недоступно. Сеанс без сохранения.';
    byId('restore').parentElement.querySelector('button[onclick]').disabled=true;
    const notice=status.cloneNode(true);notice.removeAttribute('id');
    document.querySelector('.brand').after(notice);
  }
  return {
    available:!!cloud,save:()=>cloud?.save(),restore:data=>cloud?.restore(data),
    async start(ensureCatalog){
      if(byId('vibrate')){
        byId('vibrate').checked=state.vibrate!==false;
        byId('vibrate').onchange=e=>{state.vibrate=e.target.checked;saveState()};
      }
      const route=new URLSearchParams(location.search).get('section');
      const screens={reviews:'Home',library:'Home',settings:'Home',diary:'Home',week:'Home',calc:'Calc',universities:'Unis',simulator:'Unis',compare:'Unis',myunis:'Home',favorites:'Unis',progress:'Mocks',mistakes:'Mocks',profile:'Home'};
      if(Object.hasOwn(screens,route))switchScreen(screens[route]);
      if(route==='diary'||route==='week')diary.open(route==='week'?'week':'log');
      if(route==='simulator')byId('openSim').click();
      if(route==='myunis')openSavedList();
      if(route==='mistakes')errorBook.launch();
      if(route==='compare'){
        await ensureCatalog();
        if(state.screen==='Unis' && !document.querySelector('dialog[open]'))compareView();
      }
      if(route==='favorites'){
        await ensureCatalog();
        if(state.screen!=='Unis')return;
        onlyMatch=false;
        if(!onlyFav)byId('btnOnlyFav').click();
        if(!allRussia)byId('btnAllRussia').click();
      }
      if(route==='settings')openSettings();
      if(route==='reviews'||route==='library')practice.open(route);
    }
  };
}
