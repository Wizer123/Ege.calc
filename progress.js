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
function quickMock(key=focusKey||activeSubj,review=false){
  byId('quickForm').review=review;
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
    if(e.currentTarget.review)errorBook.open(state.singleMocks.at(-1));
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
function sameSubjects(a,b){return !!signature(a) && signature(a)===signature(b)}
function filterMockSets(rows){
  const control=byId('mockSet');
  const selected=control.value;
  const groups=new Map();
  for(const row of rows){
    const set=signature(row);
    if(set)groups.set(set,(groups.get(set)||0)+1);
  }
  control.hidden=groups.size<2;
  const options=[new Option('Все наборы ЕГЭ · '+rows.length,'')];
  for(const [set,count] of groups){
    const keys=set.split(',');
    const title=Object.keys(SUBJECTS).filter(k=>keys.includes(k)).map(k=>SUBJECTS[k].short).join(' + ');
    options.push(new Option(title+' · '+count,set));
  }
  control.replaceChildren(...options);
  control.value=!control.hidden && groups.has(selected) ? selected : '';
  return control.value ? rows.filter(m=>signature(m)===control.value) : rows;
}
byId('mockSet').onchange=renderFullMocks;

function renderInsights(rows,key){
  const box=byId(key?'personalInsights':'teamInsights');
  const comparable=key || new Set(rows.map(signature)).size<=1;
  const estimate=comparable && forecast(rows.map(m=>({v:scoreOf(m)})),key?100:Math.max(100,Object.keys(rows[0]?.scores||{}).length*100));
  const help=!comparable?'Для графика выбери один набор ЕГЭ над карточкой.':
    estimate?`<details class="estimate"><summary>Ориентир на ЕГЭ <strong>${estimate.low}–${estimate.high}</strong></summary>
    Учитываем последние работы за период (${estimate.n}), их разброс и динамику. Свежие баллы имеют больший вес. Диапазон приблизительный.</details>`:
    'Для прогноза нужны три пробника за период.';
  box.innerHTML=(rows.length?`<div class="estimateBox">${help}</div>`:'')+
    (rows.length>1?`<button class="compare23">${glyph('chart')} Сравнить пробники ${glyph('next')}</button>`:'');
  if(rows.length>1)box.querySelector('button').onclick=()=>openComparison(rows,key);
}
function openComparison(rows,key){
  const pick=byId('comparePick'),result=byId('compareResult');
  byId('compareTitle').textContent=key?SUBJECTS[key].name:'Сумма баллов';
  const detailed=rows.map(m=>key && hasTaskBreakdown(key,m));
  const pairs=detailed.filter(Boolean).length;
  pick.innerHTML=['Первая работа','Вторая работа'].map(title=>`<label>${title}<select></select></label>`).join('');
  const [a,b]=pick.querySelectorAll('select');
  function options(only){
    const choices=[];
    rows.forEach((m,i)=>{
      if(only&&!detailed[i])return;
      const tag=!key?'':detailed[i]?' · задания':m.full?' · из суммы':' · итог';
      const day=diary.date(localDay(m.id),{day:'2-digit',month:'2-digit',year:'2-digit'});
      choices.push(new Option('№ '+(i+1)+' · '+day+' · '+scoreOf(m)+' б.'+tag,i));
    });
    const first=a.value,second=b.value;
    a.replaceChildren(...choices.reverse());
    b.innerHTML=a.innerHTML;
    const keep=value=>choices.some(o=>o.value===value);
    b.value=keep(second)?second:choices[0].value;
    a.value=keep(first)&&first!==b.value?first:choices.find(o=>o.value!==b.value).value;
  }
  options(false);
  if(pairs>=2&&pairs<rows.length){
    const filter=document.createElement('button');
    filter.className='detailFilter';
    filter.textContent='Только с разбивкой · '+pairs;
    filter.setAttribute('aria-pressed','false');
    filter.onclick=()=>{
      const only=filter.getAttribute('aria-pressed')!=='true';
      filter.setAttribute('aria-pressed',only);
      options(only);
      pick.onchange();
    };
    pick.prepend(filter);
  }
  pick.onchange=()=>{
    const sim=byId('simCompare');
    sim.hidden=true;
    if(a.value===b.value){result.textContent='Выбери две разные работы.';return}
    const x=rows[a.value], y=rows[b.value],delta=scoreOf(y)-scoreOf(x);
    const line=(name,v,w)=>`<div class="diffLine"><span>${name}</span><b>${v??'—'} → ${w??'—'}</b>
      <strong class="${w>v?'up23':w<v?'down23':''}">${v==null||w==null?'—':signed(w-v)}</strong></div>`;
    let details='';
    if(!key && sameSubjects(x,y) && canSimulateMock(x) && canSimulateMock(y)){
      sim.dataset.first=x.id;
      sim.dataset.second=y.id;
      sim.hidden=false;
    }
    if(!key){
      if(!sameSubjects(x,y))details='<p>Состав предметов отличается. Суммы напрямую несопоставимы.</p>';
      details+=[...new Set([...Object.keys(x.scores),...Object.keys(y.scores)])].map(k=>line(SUBJECTS[k].name,x.scores[k],y.scores[k])).join('');
    }else if(detailed[a.value] && detailed[b.value]){
      const changes=x.points.map((v,i)=>y.points[i]-v);
      const up=changes.filter(n=>n>0).length,down=changes.filter(n=>n<0).length;
      const count=changes.length;
      details=`<h3>Задания · первичные баллы</h3>
        <div class="taskDiff"><span class="up23">↑ ${up} лучше</span><span class="down23">↓ ${down} хуже</span><span>${count-up-down} без изменений</span></div>
        <div class="statModes"><button aria-pressed="true">Изменения · ${up+down}</button><button aria-pressed="false">Все · ${count}</button></div>
        <div class="taskLines">${x.points.map((v,i)=>`<div class="diffLine" ${changes[i]?'':'hidden'}>
          <span>№ ${i+1}</span><b>${v} → ${y.points[i]} <small>из ${SUBJECTS[key].tasks[i]}</small></b>
          <strong class="${changes[i]>0?'up23':changes[i]<0?'down23':''}">${signed(changes[i])}</strong></div>`).join('')}</div>
        ${up+down?'':'<p>По всем заданиям одинаковые баллы.</p>'}`;
    }else details='<p>Для сравнения по номерам нужны две работы с разбивкой по заданиям. По итоговому баллу её восстановить нельзя.</p>';
    result.innerHTML=!key&&!sameSubjects(x,y)?details:`<div class="scoreShift">${scoreOf(x)} → ${scoreOf(y)} <b class="${delta<0?'down23':delta>0?'up23':''}">${signed(delta)}</b></div>${details}`;
    const buttons=result.querySelectorAll('.statModes button');
    buttons.forEach((button,i)=>button.onclick=()=>{
      buttons.forEach(b=>b.setAttribute('aria-pressed',b===button));
      result.querySelectorAll('.diffLine').forEach((row,n)=>row.hidden=!i&&x.points[n]===y.points[n]);
      const empty=result.querySelector('p');
      if(empty)empty.hidden=!!i;
    });
  };
  pick.onchange();
  byId('compareDialog').showModal();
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
  const recent=state.singleMocks.at(-1)?.s;
  if(recent && state.selected.includes(recent))singleMockSubjKey=recent;
  else if(state.fullMocks.length && !state.singleMocks.length)setMockMode('full');
  byId('autoMenu').onchange=e=>{state.autoMenu=e.target.checked;revealNav();saveState()};
  renderRewards();
}

