// IDs of saved attempts are epoch milliseconds. The short label alone has no year.
let periodDays=0;
function localDay(ms){
  const d=new Date(ms);
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/dayMs;
}
function inPeriod(rows,today=studyToday()){
  return rows.filter(m=>!periodDays || (localDay(m.id)>today-periodDays && localDay(m.id)<=today))
    .sort((a,b)=>a.id-b.id);
}
function choosePeriod(days){
  periodDays=days;
  document.querySelectorAll('[data-range]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.range===days));
  renderFullMocks();
  renderSingleMocks();
}
function recordScore(key,v){
  const now=new Date();
  state.singleMocks.push({id:now.getTime(),s:key,v,d:now.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})});
}
function quickMock(key=focusKey||activeSubj){
  const select=byId('quickSubject');
  select.innerHTML=byId('singleMockSubjInput').innerHTML;
  select.value=key;
  select.onchange=()=>byId('quickBreakdown').hidden=!state.selected.includes(select.value);
  select.onchange();
  byId('quickPoints').value='';
  byId('quickDialog').showModal();
}
byId('quickForm').onsubmit=e=>{
  e.preventDefault();
  const k=byId('quickSubject').value;
  recordScore(k,byId('quickPoints').valueAsNumber);
  byId('quickDialog').close();
  saveState();
  notifyUI('Пробник сохранён');
  if(state.screen==='Home'){
    if(state.selected.includes(k))focusKey=k;
    renderDashboard();
  }else{
    selectSingleMockSubj(k);
    renderRewards();
  }
};
byId('quickBreakdown').onclick=()=>{
  byId('quickDialog').close();
  setActiveSubj(byId('quickSubject').value);
  switchScreen('Calc');
  byId('tasksWrap').classList.remove('hidden');
  renderTasksPanel();
  byId('tasksToggleBtn').scrollIntoView({block:'start'});
};
function mockSaved(entry){
  byId(entry).open=false;
  notifyUI('Пробник сохранён');
  renderRewards();
  window.scrollTo({top:0,behavior:'instant'});
}
function signed(n){return n>0?'+'+n:String(n)}
function scoreOf(m){return m.sum??m.v}
function signature(m){return Object.keys(m.scores||{}).sort().join(',')}
function renderInsights(rows,key){
  const box=byId(key?'personalInsights':'teamInsights');
  const comparable=key || new Set(rows.map(signature)).size<=1;
  const estimate=comparable && forecast(rows.map(m=>({v:scoreOf(m)})),key?100:Math.max(100,Object.keys(rows[0]?.scores||{}).length*100));
  const help=!comparable?'В суммах разные наборы предметов. Сравни результаты по предмету.':
    estimate?`<details class="estimate"><summary>Ориентир на ЕГЭ <strong>${estimate.low}–${estimate.high}</strong></summary>
    Учитываем последние работы за период (${estimate.n}), их разброс и динамику. Свежие баллы имеют больший вес. Диапазон приблизительный.</details>`:
    'Для прогноза нужны три пробника за период.';
  box.innerHTML=(rows.length?`<div class="estimateBox">${help}</div>`:'')+
    (rows.length>1?`<button class="compare23">${glyph('chart')} Сравнить пробники ${glyph('next')}</button>`:'');
  if(rows.length>1)box.querySelector('button').onclick=()=>openComparison(rows,key);
  if(key)renderAdvice(rows,key);
}
function openComparison(rows,key){
  const pick=byId('comparePick'),result=byId('compareResult');
  byId('compareTitle').textContent=key?SUBJECTS[key].name:'Сумма баллов';
  const options=rows.map((m,i)=>`<option value="${i}">${safe(m.d)} · ${scoreOf(m)} б. · №${i+1}</option>`).reverse().join('');
  pick.innerHTML=['Первая работа','Вторая работа'].map((title,i)=>`<label>${title}<select>${options}</select></label>`).join('');
  const [a,b]=pick.querySelectorAll('select');
  a.value=rows.length-2;
  pick.onchange=()=>{
    if(a.value===b.value){result.textContent='Выбери две разные работы.';return}
    const x=rows[a.value], y=rows[b.value],delta=scoreOf(y)-scoreOf(x);
    const line=(name,v,w)=>`<div class="diffLine"><span>${name}</span><b>${v??'—'} → ${w??'—'}</b>
      <strong class="${w>v?'up23':w<v?'down23':''}">${v==null||w==null?'—':signed(w-v)}</strong></div>`;
    let details='';
    if(!key){
      if(signature(x)!==signature(y))details='<p>Состав предметов отличается. Суммы напрямую несопоставимы.</p>';
      details+=[...new Set([...Object.keys(x.scores),...Object.keys(y.scores)])].map(k=>line(SUBJECTS[k].name,x.scores[k],y.scores[k])).join('');
    }else if(x.points && y.points){
      details='<h3>Изменения по заданиям</h3><small>Первичные баллы</small>';
      details+=x.points.map((v,i)=>v===y.points[i]?'':line('№ '+(i+1),v,y.points[i])).join('') || '<p>По всем заданиям одинаковые баллы.</p>';
    }else details='<p>Для сравнения по номерам нужны две работы с разбивкой по заданиям.</p>';
    result.innerHTML=`<div class="scoreShift">${scoreOf(x)} → ${scoreOf(y)} <b class="${delta<0?'down23':'up23'}">${signed(delta)}</b></div>${details}`;
  };
  pick.onchange();
  byId('compareDialog').showModal();
}
const infPractice={
  8:['Комбинаторика','Выпиши ограничения на позиции и проверь их перебором.'],
  13:['IP-адреса','Повтори маски подсети. Проверь первый и последний адрес диапазона.'],
  16:['Рекурсия','Составь таблицу значений от базового случая до нужного аргумента.']
};
function renderAdvice(rows,key){
  const box=byId('recommend');
  const report=taskReport(key,rows);
  const recent=rows.filter(m=>m.points).at(-1);
  const weak=report.items.filter(t=>t.lost).sort((a,b)=>b.misses-a.misses||b.lost-a.lost).slice(0,3);
  const subject=SUBJECTS[key];
  const info=weak.map(t=>{
    const i=t.number-1;
    const topic=(key==='inf' && infPractice[t.number]) || [];
    const name=topic[0] || subject.taskLabels?.[t.number]?.split(' • ')[1] || 'Задание '+t.number;
    const missing=t.max-recent.points[i];
    const raw=recent.points.reduce((a,b)=>a+b,0);
    const gain=subject.scale[raw+missing]-subject.scale[raw];
    const tip=topic[1] || (!missing?'В последней работе уже максимум. Повтори задание через пару дней.':
      missing<t.max?'Часть баллов уже есть. Сверь решение с критериями и дополни пропущенные шаги.':
      t.misses===report.count?'Начни с разобранного примера, затем реши такой же без подсказки.':
      'Сравни решение с удачной попыткой и проверь, на каком шаге возникла ошибка.');
    return `<details><summary><span class="taskIndex">${t.number}</span><span>${name}<small>Потери в работах · ${t.misses} из ${report.count}</small></span>${glyph('next')}</summary>
      <p>${tip} ${gain>0?'Если довести это задание до максимума в работе от '+safe(recent.d)+', по шкале получится +'+points(gain)+'.':''}</p></details>`;
  }).join('');
  const title=weak.length?'Что повторить':report.count?'Все задания на максимум':'Разбор по номерам';
  box.innerHTML=`<section class="card advice23"><h3>${title}</h3>${info || '<p>'+(report.count?'Попробуй решить следующий вариант на время.':'Запиши баллы за отдельные задания, чтобы увидеть частые ошибки.')+'</p>'}
    ${state.selected.includes(key)?'<button class="textAction">Отметить задания →</button>':''}</section>`;
  if(box.querySelector('button'))box.querySelector('button').onclick=()=>byId('goTasks')?.click();
}

const avatars=['medal','book','target','chart','calc','uni'];
const avatarNames=['Медаль','Книга','Цель','График','Калькулятор','Университет'];
function levelInfo(){
  const mocks=state.singleMocks.length+state.fullMocks.length;
  const jobs=Object.keys(state.studyDone||{}).filter(k=>+k.split('-')[0]<=studyToday()).length;
  const xp=mocks*25+jobs*10;
  return {xp,level:1+Math.floor(xp/100),jobs,mocks};
}
function refreshPlayer(){
  const {xp,level,jobs,mocks}=levelInfo();
  const index=Number.isInteger(state.avatar)&&avatars[state.avatar]?state.avatar:0;
  const icon=glyph(avatars[index]);
  byId('profileLink').innerHTML=icon;
  byId('player').innerHTML=`<div class="playerTop"><div>${icon}</div><span>${safe(state.playerName||'Мой профиль')}<small>Уровень ${level} · ${xp} XP</small></span></div>
    <div class="xpLine"><i style="width:${xp%100}%"></i></div><small>До следующего уровня · ${100-xp%100} XP</small>
    <div class="profileStats"><span>Пробники <b>${mocks}</b></span><span>Занятия <b>${jobs}</b></span></div>`;
  if(document.activeElement!==byId('nickname'))byId('nickname').value=state.playerName||'';
  if(!byId('avatars').children.length)byId('avatars').innerHTML=avatars.map((id,i)=>`<button data-avatar="${i}" aria-label="${avatarNames[i]}" aria-pressed="${index===i}">${glyph(id)}</button>`).join('');
  for(const button of byId('avatars').children)button.setAttribute('aria-pressed',+button.dataset.avatar===index);
  byId('autoMenu').checked=state.autoMenu===true;
  if(!state.autoMenu)revealNav();
}
let rewardBaseline;
function updateLevel(badges){
  const {level,xp}=levelInfo();
  const earned=badges.filter(([,v,n])=>v>=n).map(([name])=>name);
  byId('awards').insertAdjacentHTML('afterbegin',`<p class="xpSummary">Уровень ${level} · ${xp} XP</p><small>+25 XP за пробник, +10 XP за занятие. Опыт считается по сохранённой истории.</small>`);
  if(rewardBaseline){
    const fresh=earned.find(name=>!rewardBaseline.includes(name));
    if(fresh){
      notifyUI('Награда · '+fresh);
      if(state.motion)byId('feedback').animate([{opacity:0,transform:'translateY(12px) scale(.8)'},{opacity:1,transform:'scale(1.05)'},{transform:'scale(1)'}],{duration:440});
    }
  }
  rewardBaseline=earned;
  refreshPlayer();
}
const nav23=document.querySelector('.bottom-nav');
let navY=0;
function revealNav(){
  nav23.classList.remove('away');
  navY=window.scrollY;
}
window.addEventListener('scroll',()=>{
  const y=window.scrollY;
  if(!state.autoMenu || y<68 || y+innerHeight>=document.documentElement.scrollHeight-4)return revealNav();
  if(Math.abs(y-navY)<18)return;
  nav23.classList.toggle('away',y>navY);
  navY=y;
},{passive:true});
nav23.addEventListener('focusin',revealNav);
function initProgress(){
  const options=Object.entries(SUBJECTS).map(([k,s])=>`<option value="${k}">${s.name}</option>`).join('');
  byId('singleMockSubjInput').innerHTML=options;
  byId('planSubject').innerHTML=options;
  byId('timeWindow').onclick=e=>{if(e.target.dataset.range)choosePeriod(+e.target.dataset.range)};
  byId('nickname').onchange=e=>{state.playerName=e.target.value.trim();refreshPlayer();saveState()};
  byId('avatars').onclick=e=>{
    const b=e.target.closest('button');
    if(b){state.avatar=+b.dataset.avatar;refreshPlayer();saveState()}
  };
  const recent=state.singleMocks.at(-1)?.s;
  if(recent && state.selected.includes(recent))singleMockSubjKey=recent;
  else if(state.fullMocks.length && !state.singleMocks.length)setMockMode('full');
  byId('autoMenu').onchange=e=>{state.autoMenu=e.target.checked;revealNav();saveState()};
  renderRewards();
}

