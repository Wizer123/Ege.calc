/* Exam progress stays on the device. Only a deliberate save creates a mock in the profile. */
function createInfoExam({toolbar, problem, fields, answerLabel, draw, review, mark, active, warn, levelPicker, editionPicker, level}) {
  const count=infoBank.topics.length;
  const limit=235*60000;
  const ids=Array.from({length:count},(_,i)=>i+1);
  const total=a=>a.reduce((s,x)=>s+x,0);
  const points=SUBJECTS.inf.tasks;
  const clock=ms=>{
    const s=Math.max(0,Math.ceil(ms/1000));
    return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');
  };
  let key, current, stateName='setup', selected=1, timed=true, item, timer;
  let lastWrite=null;
  let saved={running:null,history:{}};
  const timerByTask=trainerInsights.stopwatch();
  const attempts=()=>[...Object.values(saved.history),...(saved.earlier||[])].sort((a,b)=>b.end-a.end);
  const stamp=s=>new Date(s.end).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  function track(){
    timerByTask.stop();
    if(!active() || stateName!=='question' || !current || current.end)return;
    const paper=current, i=paper.pos-1;
    timerByTask.start(ms=>{
      paper.times??=ids.map(()=>0);
      paper.times[i]+=ms;
    });
  }
  const validId=v=>Number.isInteger(v) && v>0 && v<=infoBank.length;
  const expired=()=>current?.timed && !current.end && Date.now()>=current.start+limit;
  function valid(s, done) {
    return s && validId(s.v) && ids.includes(s.pos) && Number.isSafeInteger(s.start) &&
      (s.times===undefined || (Array.isArray(s.times)&&s.times.length===count&&s.times.every(x=>Number.isSafeInteger(x)&&x>=0))) &&
      typeof s.timed==='boolean' && Array.isArray(s.flags) && s.flags.every(n=>ids.includes(n)) &&
      Array.isArray(s.a) && s.a.length===count && s.a.every(row=>Array.isArray(row) &&
        row.length<=10 && row.every(x=>typeof x==='string' && x.length<=180)) &&
      (done ? Number.isSafeInteger(s.end) && Array.isArray(s.score) && s.score.length===count &&
        s.score.every((v,i)=>Number.isInteger(v) && v>=0 && v<=points[i]) : !s.end);
  }

  function attach(storageKey) {
    if(!storageKey)return;
    key=storageKey+'.papers';
    try {
      const raw=localStorage.getItem(key);
      lastWrite=raw;
      if(!raw)return;
      const data=JSON.parse(raw);
      if (!data || (data.running!==null && !valid(data.running,false)) ||
        (data.earlier!==undefined && (!Array.isArray(data.earlier) || !data.earlier.every(s=>valid(s,true)))) ||
        !data.history || typeof data.history!=='object' || Array.isArray(data.history) ||
        !Object.entries(data.history).every(([v,s])=>valid(s,true) && String(s.v)===v)) throw Error();
      saved=data;
    } catch {
      key=null;
      warn('Не удалось прочитать историю вариантов. Новые ответы сохранятся только до перезагрузки.');
    }
  }

  function write(next){
    const raw=JSON.stringify(next);
    if(localStorage.getItem(key)!==lastWrite)throw Error('History changed in another tab');
    localStorage.setItem(key,raw);
    lastWrite=raw;
  }

  function persist() {
    if (!key)return;
    try {
      timerByTask.flush();
      write(saved);
    } catch {
      key=null;
      warn('Не удалось сохранить вариант на устройстве. Не перезагружай страницу до завершения.');
    }
  }

  function setPage(name) {
    if(stateName==='question' && name!=='question')timerByTask.stop();
    stateName=name;
    draw();
  }
  let onlyNew=false;
  const choicesForLevel=()=>infoBank.papersFor(level()).filter(v=>!onlyNew || v>200);
  function open(resetEdition=false) {
    if(resetEdition)onlyNew=false;
    current=saved.running;
    if(current){
      stateName='question';
      if(expired())finish(true);
    }else{
      const choices=choicesForLevel();
      selected=choices.find(v=>!saved.history[v]) || choices[0];
      stateName='setup';
    }
  }
  function start() {
    if(saved.running)return;
    current={v:selected,start:Date.now(),timed,pos:1,flags:[],a:ids.map(()=>[])};
    saved.running=current;
    persist();
    setPage('question');
  }
  const read=n=>infoBank.get(n+'.'+current.v);
  const filled=n=>{
    const a=current.a[n-1];
    if(!a.some(x=>x.trim()))return 'blank';
    const length=n===25?10:[17,18,20,26,27].includes(n)?2:1;
    return a.length===length && a.every(x=>x.trim())?'done':'part';
  };
  const doneCount=()=>ids.filter(n=>filled(n)==='done').length;
  function setup() {
    toolbar('Полный вариант');
    const recent=attempts();
    const unique=Object.keys(saved.history).length;
    const remaining=new Map();
    for(const s of recent)remaining.set(s.v,(remaining.get(s.v)||0)+1);
    const choices=choicesForLevel();
    const label=infoBank.levels[infoBank.paperLevel(selected)];
    return `${levelPicker()}<section class="paperHero"><small>ИНФОРМАТИКА · ЕГЭ 2027</small>
      <h3>27 заданий</h3><p>До 29 первичных баллов · 9 файлов</p>
      ${editionPicker(onlyNew,infoBank.papersFor(level()).length,infoBank.papersFor(level()).filter(v=>v>200).length)}
      <div class="paperChoice"><label for="paperNumber">Вариант</label>
        <select id="paperNumber" aria-label="Выбери вариант">${choices.map(v=>
          `<option value="${v}" ${selected===v?'selected':''}>№ ${v}${saved.history[v]?' · пройден':''}</option>`).join('')}</select></div>
      <p class="paperDifficulty">${infoBank.paperLevel(selected)?label+' уровень':'Смешанный вариант'}</p>
      <div class="paperModes" role="group" aria-label="Время">
        <button data-ex="timed" aria-pressed="${timed}">3 ч 55 мин</button>
        <button data-ex="free" aria-pressed="${!timed}">Без лимита</button>
      </div>
      <button class="trainPrimary" data-ex="start">${glyph('play')}Начать вариант № ${selected}</button>
      <button class="trainText" data-ex="zip">${glyph('book')}Все файлы варианта · ZIP</button>
      <span id="paperDownload" role="status"></span>
    </section>
    <section class="paperRules"><h3>Как решать</h3>
      <p>№ 1–60, 121–140 и 201–240 — смешанные, № 61–80, 141–160 и 241–260 — базовые, № 81–100, 161–180 и 261–280 — средние, № 101–120, 181–200 и 281–300 — сложные. Уровни определены внутри каждого номера.</p>
      <p>Переходи между номерами в любом порядке. Отметь флажком то, к чему хочешь вернуться. Проверка и разборы откроются после сдачи.</p>
      <p>${timed?'Таймер идёт и при закрытой странице. Когда время истечёт, работа завершится автоматически.':'Время решения не ограничено.'} ${key?'Черновик сохраняется на этом устройстве.':'Черновик доступен до перезагрузки страницы.'}</p>
      <p>Для таблиц и документов подойдёт LibreOffice. В № 26 и 27 можно получить по одному баллу за частичный ответ.</p>
      ${saved.history[selected]?'<p>Каждая сдача сохраняется отдельно. После проверки увидишь сравнение с прошлой попыткой.</p>':''}
    </section>
    ${recent.length?`<div class="paperHistoryHead">
        <h3>Результаты <span>· ${unique} из ${infoBank.length}</span></h3>
        <button data-ex="askReset" aria-haspopup="dialog">Сбросить</button>
      </div>
      <dialog id="paperReset" aria-labelledby="resetTitle" aria-describedby="resetDetails">
        <h3 id="resetTitle">Сбросить результаты?</h3>
        <p id="resetDetails">Пройдено вариантов — ${unique} из ${infoBank.length}. С этого устройства удалятся ответы и результаты по всем уровням. Дневник и прогресс по заданиям сохранятся. Отменить сброс нельзя.</p>
        <p role="alert" hidden></p>
        <div><button data-ex="cancelReset" autofocus>Отмена</button>
          <button data-ex="resetHistory">Сбросить</button></div>
      </dialog>
      <div class="trainList">${recent.map((s,i)=>{
        const attempt=remaining.get(s.v);
        remaining.set(s.v,attempt-1);
        return `<button data-ex="review" data-v="${s.v}" data-attempt="${i}">
          <span><b>Вариант № ${s.v} · попытка ${attempt}</b>
          <small>${stamp(s)} · ${total(s.score)} из 29</small></span>${glyph('next')}</button>`;
      }).join('')}</div>`:''}`;
  }

  function resetHistory(dialog) {
    if(!dialog.open || saved.running)return;
    const one=stateName==='result';
    if(!one && stateName!=='setup')return;
    const next={...saved,history:{},earlier:[]};
    if(one){
      // Dropping the newest attempt promotes its predecessor to the legacy index.
      for(const paper of attempts()){
        if(paper===current)continue;
        if(next.history[paper.v])next.earlier.push(paper);
        else next.history[paper.v]=paper;
      }
    }
    try {
      if(key)write(next);
      else if(lastWrite!==null)throw Error();
    } catch {
      const error=dialog.querySelector('[role=alert]');
      error.textContent='Не удалось сбросить результаты. Обнови страницу и попробуй снова.';
      error.hidden=false;
      return;
    }
    dialog.close();
    saved=next;
    open();
    draw();
  }

  function zip() {
    const v=saved.running?.v || selected;
    const status=byId('paperDownload');
    try{
      const inputs=infoBank.fileNumbers.map(n=>infoFiles.build(infoBank.get(n+'.'+v).source));
      infoFiles.download({name:`Ege-calc-${v}.zip`,type:'application/zip',data:infoFiles.zip(inputs)});
      status.textContent='Архив готов. Внутри 9 файлов варианта № '+v+'.';
    }catch{
      status.textContent='Скачай файлы по отдельности в соответствующих заданиях.';
    }
  }

  function bar() {
    return `<div class="paperBar"><button data-ex="${stateName==='question'?'map':'resume'}" aria-label="${stateName==='question'?'К списку номеров':'Вернуться к заданию'}">${glyph('list')}<span id="paperCount">${doneCount()} из ${count}</span></button>
      <span class="paperTime" id="paperClock" aria-label="${current.timed?'Времени осталось':'Прошло времени'}"></span></div>`;
  }
  const flagIcon='<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 21V3h14l-3 5 3 5H5"/></svg>';
  function question() {
    const n=current.pos;
    item=read(n);
    toolbar(`Вариант № ${current.v}`);
    const flag=current.flags.includes(n);
    return bar()+`<div class="paperProgress"><i style="width:${100*doneCount()/count}%"></i></div>
      <div class="paperNumber"><h3>Задание № ${n}</h3>
        <button data-ex="flag" aria-pressed="${flag}">${flagIcon}${flag?'Отмечено':'Отметить'}</button></div>
      ${problem(item)}
      <form id="paperForm" novalidate>
        <div class="trainLabel"><span id="trainAnswerLabel">${answerLabel(item)}</span>
          <button type="button" data-ex="clear">Очистить</button></div>
        ${fields(item,current.a[n-1])}
        <div id="trainerReply" class="retry" role="status"></div>
        <div class="paperActions">
          <button type="button" data-ex="${n===1?'map':'prev'}">${glyph('back')}${n===1?'К номерам':'Назад'}</button>
          <button type="submit" class="trainPrimary">${n===count?'К сдаче':'Дальше'}${glyph('next')}</button>
        </div>
      </form>
      <button class="trainText" data-ex="submit">Завершить вариант</button>`;
  }

  function map() {
    toolbar(stateName==='confirm'?'Сдать вариант?':'Задания');
    const blank=ids.filter(n=>filled(n)==='blank').length;
    const partial=count-blank-doneCount();
    // The map lets users leave a question without pressing Next. Check format only.
    const invalid=stateName==='confirm' ? ids.filter(n=>filled(n)!=='blank' &&
      infoBank.issue(read(n),current.a[n-1],true)) : [];
    return bar()+`<section class="paperIndex">
      <div class="paperLegend"><span>Без ответа · ${blank}</span><span>Частично · ${partial}</span>
      <span>${flagIcon} ${current.flags.length}</span></div>
      <div class="paperGrid">${ids.map(n=>`<button data-ex="jump" data-n="${n}" class="${filled(n)}"
        aria-current="${n===current.pos}" aria-label="Задание ${n}, ${{done:'заполнено',part:'неполное',blank:'без ответа'}[filled(n)]}${current.flags.includes(n)?', отмечено':''}">
        ${n}${current.flags.includes(n)?flagIcon:''}</button>`).join('')}</div>
      </section>
      ${invalid.length?`<p class="paperNotice retry" role="alert">Проверь формат ответа в заданиях № ${invalid.join(', ')}. Открой задание и попробуй перейти к следующему, чтобы увидеть причину.</p>`:''}
      ${stateName==='confirm'?`<p class="paperNotice">После сдачи изменить ответы нельзя. ${partial?'Неполных ответов — '+partial+'. ':''}${blank?'Пустых заданий — '+blank+'. За них будет 0 баллов.':''} Нажми на номер, чтобы вернуться к заданию.</p>
        <button class="trainPrimary" data-ex="finish">Сдать и проверить</button>`:
       `<button class="trainPrimary" data-ex="submit">Завершить вариант</button>
        <button class="trainText" data-ex="zip">${glyph('book')}Скачать 9 файлов · ZIP</button><span id="paperDownload" role="status"></span>`}
      <button class="trainText" data-ex="resume">Вернуться к № ${current.pos}</button>`;
  }

  function finish(timeout=false) {
    if(!current || current.end)return;
    timerByTask.stop();
    current.end=timeout?current.start+limit:Math.max(Date.now(),current.start);
    current.timeout=timeout;
    const results={};
    current.score=ids.map(n=>{
      const task=read(n);
      const earned=infoBank.grade(task,current.a[n-1]);
      if(filled(n)!=='blank')results[task.id]={result:earned===points[n-1]?'right':'wrong'};
      return earned;
    });
    saved.running=null;
    const old=saved.history[current.v];
    if(old)(saved.earlier??=[]).unshift(old);
    saved.history[current.v]=current;
    persist();
    mark(results);
    stateName='result';
  }

  function resultPage() {
    toolbar(`Итог № ${current.v}`);
    const sum=total(current.score);
    const secondary=SUBJECTS.inf.scale[sum];
    const right=ids.filter(n=>current.score[n-1]===points[n-1]).length;
    const blanks=ids.filter(n=>filled(n)==='blank').length;
    const same=attempts().filter(s=>s.v===current.v);
    const index=same.indexOf(current);
    const previous=same[index+1];
    const delta=previous?sum-total(previous.score):0;
    const changed=previous?ids.filter(n=>current.score[n-1]!==previous.score[n-1]):[];
    const recorded=state.singleMocks.some(m=>m.s==='inf' && m.id===current.end);
    return `<section class="trainScore">
        <strong>${sum} из 29</strong>
        <p>Первичные баллы · ≈ ${secondary} из 100</p><small>По шкале Ege.calc</small>
        <p>${current.timeout?'Время вышло':'Затрачено'} · ${clock(current.end-current.start)}</p>
      </section>
      <div class="paperFacts"><span>Верно <b>${right}</b></span><span>С ошибками <b>${count-right-blanks}</b></span><span>Пропуски <b>${blanks}</b></span></div>
      <section class="attemptCompare">
        <b>Попытка ${same.length-index} · ${stamp(current)}</b>
        ${previous?`<p>Было ${total(previous.score)} из 29 · ${delta===0?'без изменений':(delta>0?'+':'')+delta+' к прошлой попытке'}</p>
          ${changed.length?`<div>${changed.map(n=>`<span>№ ${n} · ${previous.score[n-1]} → ${current.score[n-1]}</span>`).join('')}</div>`:''}`:''}
      </section>
      ${recorded?'<p class="trainLogged">Результат добавлен в «Пробники»</p>':
        '<button class="trainPrimary" data-ex="log">Добавить в «Пробники»</button><span id="mockInfo" class="retry" role="status"></span>'}
      <button class="trainText" data-ex="setup">Выбрать другой вариант</button>
      <button class="trainText" data-ex="askReset" aria-haspopup="dialog">Удалить попытку</button>
      <dialog id="paperReset" aria-labelledby="resetTitle" aria-describedby="resetDetails">
        <h3 id="resetTitle">Удалить попытку?</h3>
        <p id="resetDetails">Вариант № ${current.v} · ${stamp(current)} · ${sum} из 29. Остальные попытки, дневник и сохранённые пробники останутся. Отменить удаление нельзя.</p>
        <p role="alert" hidden></p>
        <div><button data-ex="cancelReset" autofocus>Отмена</button>
          <button data-ex="resetHistory">Удалить</button></div>
      </dialog>
      <h3 class="trainByNumber">Ответы и разборы</h3>
      <div class="trainList paperResults">${infoBank.paper(current.v).map((e,k)=>{
        const correct=current.score[k]===points[k];
        const given=current.a[k].map(x=>x.trim()||'—').join(' ');
        return `<button data-ex="solution" data-n="${e.number}">
          <span><b>№ ${e.number} · ${e.title}</b>
            <small>${filled(e.number)==='blank'?'Нет ответа':'Твой ответ · '+safe(given)}</small></span>
          <b class="${correct?'good':'retry'}">${current.score[k]}/${points[k]}</b>${glyph('next')}</button>`;
      }).join('')}</div>`;
  }

  function saveMock() {
    const error=byId('mockInfo');
    if(state.singleMocks.some(m=>m.id===current.end))return;
    if(storageBlocked || (miniLaunch && !mini?.available)){
      error.textContent='Хранилище профиля недоступно.';
      return;
    }
    const entry={id:current.end,s:'inf',v:SUBJECTS.inf.scale[total(current.score)],points:current.score.slice(),
      d:new Date(current.end).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})};
    const next=state.singleMocks.concat(entry);
    if((syncCloud.connected()||miniLaunch) && JSON.stringify({...state,singleMocks:next}).length>94500){
      error.textContent='Недостаточно места в облаке.';
      return;
    }
    const before=state.singleMocks;
    state.singleMocks=next;
    saveState();
    if(!miniLaunch && !byId('storageNotice').hidden){
      state.singleMocks=before;
      error.textContent='Пробник не сохранён. Проверь свободное место.';
      return;
    }
    renderDashboard();
    renderSingleMocks();
    renderRewards();
    appTools.refresh();
    draw(true);
  }

  function updateTimer() {
    const el=byId('paperClock');
    if(!el || !active() || !current || current.end)return;
    if(expired()){
      finish(true);
      draw();
      return;
    }
    const elapsed=Date.now()-current.start;
    el.textContent=clock(current.timed?limit-elapsed:Math.max(0,elapsed));
    el.classList.toggle('retry',current.timed && limit-elapsed<300000);
  }
  function stop(){clearInterval(timer);timerByTask.stop()}
  function pause(){
    timerByTask.stop();
    if(saved.running && active())persist();
  }
  function syncTimer() {
    stop();
    if(!active() || !byId('paperClock'))return;
    track();
    timer=setInterval(updateTimer,1000);
    updateTimer();
  }

  function screen() {
    if(stateName==='setup')return setup();
    if(stateName==='result')return resultPage();
    if(stateName==='question')return question();
    return map();
  }
  function back() {
    if(stateName==='map' || stateName==='confirm'){
      setPage('question');
      return true;
    }
    if(stateName==='result'){
      if(!choicesForLevel().includes(current.v))open();
      else selected=current.v;
      setPage('setup');
      return true;
    }
    return false;
  }
  function input(e) {
    if(e.target.id==='paperNumber'){
      selected=Number(e.target.value);
      draw(true);
      return;
    }
    if(e.target.name!=='answer' || stateName!=='question')return;
    if(expired())return updateTimer();
    current.a[current.pos-1]=[...byId('paperForm').querySelectorAll('input')].map(f=>f.value);
    byId('trainerReply').textContent='';
    byId('paperCount').textContent=doneCount()+' из '+count;
    byId('trainerBody').querySelector('.paperProgress i').style.width=100*doneCount()/count+'%';
    persist();
  }
  function move(n) {
    if(!ids.includes(n))return;
    timerByTask.stop();
    current.pos=n;
    persist();
    setPage('question');
  }
  function next() {
    if(expired())return updateTimer();
    const bad=infoBank.issue(item,current.a[current.pos-1],true);
    if(bad){
      byId('trainerReply').textContent=bad.message;
      byId('paperForm').querySelectorAll('input')[bad.i].focus();
      return;
    }
    if(current.pos===count)setPage('confirm');
    else move(current.pos+1);
  }
  function click(button) {
    const {ex, n, v, edition}=button.dataset;
    if(edition && stateName==='setup'){
      onlyNew=edition==='new';
      open();
      draw(true);
      byId('trainerBody').querySelector('[data-edition][aria-pressed=true]').focus({preventScroll:true});
      return;
    }
    if(stateName!=='setup' && expired())return updateTimer();
    switch(ex) {
      case 'timed': case 'free':
        timed=ex==='timed';
        draw(true);
        break;
      case 'askReset':document.getElementById('paperReset').showModal();break;
      case 'cancelReset':button.closest('dialog').close();break;
      case 'resetHistory':resetHistory(button.closest('dialog'));break;
      case 'zip':zip();break;
      case 'start':start();break;
      case 'map':setPage('map');break;
      case 'jump':move(+n);break;
      case 'prev':move(current.pos-1);break;
      case 'resume':setPage('question');break;
      case 'submit':setPage('confirm');break;
      case 'finish':finish();draw();break;
      case 'setup':open();draw();break;
      case 'review':current=attempts()[Number(button.dataset.attempt)];setPage('result');break;
      case 'solution':review(read(+n),current.a[n-1]);break;
      case 'log':saveMock();break;
      case 'clear':
        current.a[current.pos-1]=[];
        persist();
        draw(true);
        byId('paperForm').querySelector('input').focus();
        break;
      case 'flag':
        if(current.flags.includes(current.pos))current.flags=current.flags.filter(x=>x!==current.pos);
        else current.flags.push(current.pos);
        persist();
        draw(true);
        break;
    }
  }
  const description=()=>saved.running ? `Продолжить № ${saved.running.v} · ${saved.running.timed?'таймер идёт':'без лимита'}`:
    `${infoBank.papersFor(level()).length} вариантов · 27 заданий`;
  const action=()=>saved.running?'К варианту № '+saved.running.v:'Полный вариант';
  return {attempts,track,pause,attach,open,screen,click,input,back,next,syncTimer,stop,description,action,currentItem:()=>item};
}
