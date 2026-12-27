// The bearer session stays outside exported profiles. Telegram sessions are memory-only.
const syncCloud=(()=>{
  const endpoint='https://egecalc-production.up.railway.app/v1/';
  const key='ege-cloud-21-'+(miniLaunch?'mini':'web');
  const status=byId('syncStatus');
  let account, base, token, timer, busy=false, applying=false, pending=null;
  const message=t=>{status.textContent=t};
  const profile=()=>{
    const {screen,vibrate,...data}=state;
    return JSON.parse(JSON.stringify(data));
  };
  const serialize=x=>JSON.stringify(x,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const valid=s=>validBackup({app:'ege.calc',version:1,state:s});
  function panel(){
    byId('syncLogin').hidden=!!token;
    byId('syncControls').hidden=!token;
    byId('syncChoices').hidden=!pending;
    byId('syncCode').hidden=miniLaunch;
    byId('syncHelp').hidden=miniLaunch;
    byId('syncNow').disabled=!!pending;
    byId('syncDelete').disabled=!!pending;
    if(!byId('calendarView').hidden)renderCalendar();
    byId('syncBadge').textContent=pending?'Нужен выбор':token?'Подключено':'';
  }
  async function api(path,payload={}){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    try{
      const r=await fetch(endpoint+path,{method:'POST',cache:'no-store',credentials:'omit',signal:controller.signal,
        headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        body:JSON.stringify(payload)});
      if(!r.ok)throw Error(String(r.status));
      return await r.json();
    }finally{clearTimeout(timeout)}
  }
  function remember(rev,data){
    base={uid:account,rev,data:JSON.parse(JSON.stringify(data))};
    localStorage.setItem(key,JSON.stringify({...base,token:miniLaunch?undefined:token}));
  }
  function disconnect(){
    localStorage.removeItem(key);
    localStorage.removeItem(key+'-previous');
    clearTimeout(timer);
    account=base=token=pending=null;
    panel();
  }
  function failure(e){
    if(e.message==='401'){
      disconnect();
      message(miniLaunch?'Открой приложение заново из Telegram.':'Код или сеанс истёк. Получи новый код через /sync.');
    }else if(e.message==='409'){
      message('Данные изменились. Сверяем версии…');
      schedule();
    }else if(e.message==='413')message('Копия слишком большая. Экспортируй данные в настройках.');
    else if(e.message==='invalid')message('Копии несовместимы. Данные не заменены.');
    else if(e.message==='conflict')message('Одна работа или запись журнала различается в двух копиях. Сохрани экспорт перед заменой.');
    else message('Синхронизация приостановлена. Проверь сеть и свободное место.');
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    try{await fn()}catch(e){failure(e)}finally{busy=false;panel()}
  }
  function apply(data){
    applying=true;
    try{
      for(const k of Object.keys(state))if(!['screen','vibrate'].includes(k))delete state[k];
      Object.assign(state,JSON.parse(JSON.stringify(data)));
      if(!state.selected.includes(activeSubj))activeSubj=state.selected[0];
      if(!accents[state.accent])state.accent=0;
      compared.clear();updateCompareCount();
      applyLook();renderAll();renderHome();renderStudy();
      diary.draw();
      practice.refresh();
      if(byId('savedList').open)openSavedList();
      if(citiesList.length){
        renderCityChips();
        loadSelectedCities().then(restoreComparison).then(()=>{
          if(byId('comparison').open)compareView();
        });
      }
    }finally{applying=false}
  }
  async function commit(data,rev){
    if(!valid(data))throw Error('invalid');
    const before=serialize(profile());
    const result=await api('write',{state:data,rev});
    if(before!==serialize(data)){
      if(before!==serialize(profile())){
        // A second local edit arrived while a merged profile was being uploaded.
        // Keep both copies available instead of queuing a stale whole-profile write.
        pending={rev:result.rev,state:data};
        message('Во время объединения данные изменились. Объедини копии ещё раз, чтобы сохранить новые правки.');
        return;
      }
      apply(data);
    }
    remember(result.rev,data);
    pending=null;
    message('Синхронизировано · '+new Date().toLocaleTimeString('ru-RU'));
    if(serialize(data)!==serialize(profile()))schedule();
  }
  async function check(){
    if(!token||pending)return;
    const remote=await api('read',{rev:base?.rev});
    const local=profile();
    if(!valid(local))throw Error('invalid');
    if(!remote.rev && !base)return commit(local,'');
    if(base && remote.rev===base.rev){
      if(serialize(local)!==serialize(base.data))return commit(local,base.rev);
    }else{
      if(!remote.rev){disconnect();message('Облачная копия удалена.');return}
      if(!valid(remote.state))throw Error('invalid');
      if(serialize(local)!==serialize(remote.state)){
        if(!base || serialize(local)!==serialize(base.data)){
          pending=remote;
          message('Версии различаются. При объединении добавятся пробники, занятия и избранное. Для баллов и настроек приоритет у этого устройства.');
          return;
        }
        apply(remote.state);
      }
      remember(remote.rev,remote.state);
    }
    message('Синхронизировано · '+new Date().toLocaleTimeString('ru-RU'));
  }
  function schedule(){
    if(!token||applying||pending)return;
    clearTimeout(timer);
    timer=setTimeout(()=>busy?schedule():run(check),1100);
  }
  async function connect(saved){
    if(storageBlocked)throw Error('invalid');
    message('Подключение…');
    if(miniLaunch){
      const tg=await miniReady;
      if(!tg?.initData || !mini?.available)throw Error('401');
      const session=await api('telegram',{init:tg.initData});
      if(saved && saved.uid!==session.uid){disconnect();message('Подключи текущий аккаунт Telegram.');return}
      token=session.session;account=session.uid;
    }else if(saved){
      token=saved.token;account=saved.uid;
    }else{
      const session=await api('pair',{code:byId('syncCode').value.trim().toLowerCase()});
      token=session.session;account=session.uid;
      byId('syncCode').value='';
    }
    base=saved;
    await check();
  }
  byId('syncConnect').onclick=()=>run(()=>connect(null));
  byId('syncNow').onclick=()=>run(check);
  byId('syncMerge').onclick=()=>run(async()=>{
    const {rev,state:other}=pending;
    try{await commit(mergedProgress(profile(),other),rev)}
    catch(e){if(e.message==='409')pending=null;throw e}
  });
  byId('syncPull').onclick=()=>run(async()=>{
    if(!confirm('Заменить данные на этом устройстве облачной копией?'))return;
    const before=serialize(profile());
    const latest=await api('read');
    if(!valid(latest.state))throw Error('invalid');
    if(before!==serialize(profile())){
      pending=latest;
      message('На устройстве появились изменения. Выбери, как сохранить копии.');
      return;
    }
    localStorage.setItem(key+'-previous',JSON.stringify(profile()));
    apply(latest.state);remember(latest.rev,latest.state);pending=null;
    message('Облачная копия загружена.');
  });
  byId('syncLogout').onclick=()=>run(async()=>{
    try{await api('logout')}finally{disconnect();message('Устройство отключено. Данные на нём сохранены.')}
  });
  byId('syncDelete').onclick=()=>run(async()=>{
    if(!base || !confirm('Удалить профиль и резервную копию на сервере Ege.calc и отключить все устройства? Локальные записи и хранилище Telegram сохранятся.'))return;
    await api('delete',{rev:base.rev});
    disconnect();message('Профиль удалён с сервера.');
  });
  function start(){
    panel();
    try{
      const saved=JSON.parse(localStorage.getItem(key)||'null');
      if(saved && (!miniLaunch || saved.uid===String(window.Telegram?.WebApp?.initDataUnsafe?.user?.id)))run(()=>connect(saved));
    }catch(e){failure(e)}
    setInterval(()=>{if(!document.hidden&&token&&!pending)run(check)},45000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
    window.addEventListener('online',schedule);
  }
  return {start,schedule, connected:()=>!!token && !pending,
    savedPlans:()=>base?.data?.plans || []};
})();
