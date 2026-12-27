// Only release metadata is read remotely. Navigation stays on this origin.
const updates=(()=>{
  const current=()=>document.querySelector('.brand small').textContent.trim();
  let latest,waiting,last=0;
  function newer(a,b){
    const x=a.split('.').map(Number),y=b.split('.').map(Number);
    for(let i=0;i<3;i++)if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0);
    return false;
  }
  async function read(){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),9000);
    try{
      const r=await fetch('./release.json?t='+Date.now(),{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!r.ok)throw Error();
      const data=await r.json();
      if(typeof data?.version!=='string'||!/^\d{1,4}\.\d{1,4}(\.\d{1,4})?$/.test(data.version)
        ||!Array.isArray(data.changes)||!data.changes.every(x=>typeof x==='string'))throw Error();
      return data;
    }finally{clearTimeout(timeout)}
  }
  async function check(manual){
    const status=byId('releaseStatus');
    if(manual)status.textContent='Проверяем версию…';
    last=Date.now();
    try{
      waiting??=read().finally(()=>{waiting=null});
      const data=await waiting;
      if(!newer(data.version,current())){
        status.textContent='Установлена последняя версия · '+current();
        byId('updateNotice').hidden=true;
        return;
      }
      latest=data.version;
      if(!manual){
        try{if(sessionStorage.getItem('ege.later')===latest)return}catch{}
      }
      byId('newVersion').textContent='Доступна версия '+latest;
      byId('newFeatures').replaceChildren(...data.changes.slice(0,6).map(text=>{
        const li=document.createElement('li');li.textContent=text;return li;
      }));
      byId('updateNotice').hidden=false;
      status.textContent='Доступна версия '+latest;
      if(manual&&byId('prefs').open){
        byId('prefs').close();
        byId('installRelease').focus();
        byId('updateNotice').scrollIntoView({block:'center'});
      }
    }catch{
      if(manual)status.textContent='Не удалось проверить версию. Проверь соединение и попробуй снова.';
    }
  }
  async function install(){
    const error=byId('updateError');
    const button=byId('installRelease');
    if(!byId('storageNotice').hidden){error.textContent='Сначала сохрани резервную копию в настройках.';return}
    if(!confirm('Перезагрузить приложение? Несохранённый ввод будет потерян.'))return;
    button.disabled=true;
    error.textContent='Проверяем доступность обновления…';
    try{
      const url=new URL(location.href);
      url.searchParams.set('release',latest);
      const page=new URL(url);page.hash='';
      const source=await fetch(page,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(12000)});
      if(!source.ok||!(await source.text()).includes('Ege.calc <small>'+latest+'</small>'))throw Error();
      if(!miniLaunch&&'serviceWorker' in navigator){
        const reg=await navigator.serviceWorker.getRegistration();
        await reg?.update();
      }
      if(location.href!==url.href)return location.replace(url.href);
      location.reload();
    }catch{
      error.textContent='Обновление пока недоступно. Попробуй позже.';
      button.disabled=false;
    }
  }
  function init(){
    byId('checkRelease').onclick=()=>check(true);
    byId('deferRelease').onclick=()=>{
      try{sessionStorage.setItem('ege.later',latest)}catch{}
      byId('updateNotice').hidden=true;
    };
    byId('installRelease').onclick=install;
    check(false);
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden&&Date.now()-last>3600000)check(false);
    });
  }
  return {init};
})();
