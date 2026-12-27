// Presentation and preferences for Ege.calc 1.3. Preserve the v2 data key.
const accents = [
  ['Фиолетовый','#a875ff','#7132dc'], ['Синий','#55acff','#185bd5'],
  ['Мятный','#45dfb2','#007660'], ['Оранжевый','#ffac50','#b04b05'],
  ['Розовый','#ff7aaa','#bc1762']
];
const systemTheme = matchMedia('(prefers-color-scheme: light)');
const glyph = name => `<svg class="glyph" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const subjectPaths = {
  rus:'M3 21 16 8M6 18C3 7 14 3 21 3c-1 5-2 9-5 12h-5l2 2q-3 2-7 1Z',
  math:'M5 2h14v20H5ZM8 6h8v3H8ZM9 13h.5m5 0h.5M9 17h.5m5 0h.5',
  inf:'m7 6-5 6 5 6m10-12 5 6-5 6M14 3l-4 18',
  phys:'M12 12h.1M3 3C8-2 26 16 21 21S-2 8 3 3ZM3 21C-2 16 16-2 21 3S8 26 3 21Z',
  chem:'M8 3h8m-6 0v7L4 20q0 1 1 1h14q1 0 1-1l-6-10V3M8 14h8',
  bio:'M5 2c0 11 14 9 14 20M19 2c0 11-14 9-14 20M6 5h12M9 9h6M9 15h6M6 19h12',
  soc:'M15 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 20v-2a6 5 0 0 1 12 0v2ZM5 6a3 3 0 0 0 0 6m14-6a3 3 0 0 1 0 6M2 19v-2q0-2 2-2m18 4v-2q0-2-2-2',
  hist:'M2 8 12 3l10 5ZM5 11v6m5-6v6m4-6v6m5-6v6M3 20h18',
  eng:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 2q-9 10 0 20 9-10 0-20ZM3 9h18M3 15h18',
  geo:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM17 7l-3 7-7 3 3-7Z',
  lit:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15'
};
const subjectIcon = key => `<svg class="glyph subject-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${subjectPaths[key]}"/></svg>`;
const words = (n, forms) => forms[n%100>=11 && n%100<=14 ? 2 : n%10===1 ? 0 : n%10>=2 && n%10<=4 ? 1 : 2];
const points = n => n+' '+words(n,['балл','балла','баллов']);
const targetScore = () => state.target || 90 * state.selected.length;

// Рособрнадзор, «Учебные предметы и минимальные баллы ЕГЭ», 2026.
const minimums = {rus:36, math:27, inf:40, phys:36, chem:36, bio:36,
  soc:42, hist:32, eng:22, geo:37, lit:32};
function renderThreshold(key, score) {
  const subject = SUBJECTS[key];
  const targets = [
    ['Аттестат', {rus:24, math:27}[key]],
    ['Минимум ЕГЭ', minimums[key]],
    ['Для вуза · ориентир', subject.min]
  ];
  const next = targets.find(([,limit])=>score < limit);
  const line = byId('certificate');
  line.hidden = false;
  if (next) {
    const [name, limit] = next;
    line.style.removeProperty('color');
    line.textContent = `${name} ${limit} · ещё ${points(limit-score)}`;
    return;
  }

  // Descriptive levels only. Admission depends on the program and total score.
  const [label, color] = score === 100 ? ['Максимальный результат!', 'var(--mint)']
    : score >= 90 ? ['Выдающийся результат', 'var(--mint)']
    : score >= 80 ? ['Высокий балл', 'var(--mint)']
    : score >= 60 ? ['Хороший уровень', 'var(--purple)']
    : ['Базовый уровень', 'var(--text)'];
  line.style.color = color;
  line.textContent = label;
}

function renderHome() {
  renderHomeUnis();
  renderDashboard();
  const target = targetScore(), score = getTotalUserScore();
  const pct = score >= target ? 100 : Math.min(99,Math.round(score*100/target));
  byId('goalScore').innerHTML = `${score} <small>/ ${target}</small>`;
  byId('percent').textContent = pct+'%';
  byId('goalArc').setAttribute('stroke-dasharray',pct+' 100');
  byId('goalArc').style.opacity=pct?1:0;
  byId('remaining').textContent = score >= target ? 'Цель достигнута' : 'До цели ещё '+points(target-score);
  const today = new Date();
  const midnight = Date.UTC(today.getFullYear(),today.getMonth(),today.getDate());
  const next = selectedExams().find(s => Date.parse(s.date) + (s.flexible && !s.day ? 86400000 : 0) >= midnight);
  const days = next && (Date.parse(next.date)-midnight)/86400000;
  byId('upcoming').innerHTML = glyph('date') + (next ?
    `<span><small>ЕГЭ · ${next.dateLbl}</small><b>${next.name}</b></span>
    <strong>${next.flexible && !next.day ? 'Выбери дату' : days?'Через '+days+' '+words(days,['день','дня','дней']):'Сегодня'}</strong>` : 'Расписание экзаменов');
}
function openMock(){
  if(byId('tabCalendar').classList.contains('active'))return editPlan();
  if(byId('tabMockSingle').classList.contains('active'))return quickMock(singleMockSubjKey);
  const box = byId(byId('tabMockFull').classList.contains('active') ? 'entryFull' : 'entrySingle');
  box.open = true;
  box.scrollIntoView({block:'center'});
  box.querySelector('input')?.focus({preventScroll:true});
}
function applyLook() {
  const root = document.documentElement;
  const light = state.theme==='light' || (state.theme==='system' && systemTheme.matches);
  applyUI();
  root.classList.toggle('light',light);
  root.classList.toggle('still',!state.motion);
  const [,bright,deep] = accents[state.accent];
  root.style.setProperty('--purple',light?deep:bright);
  root.style.setProperty('--deep',deep);
  root.style.setProperty('--bright',bright);
  document.querySelector('meta[name=theme-color]').content = light ? '#f5f3ff' : state.theme==='amoled'?'#000000':'#0c0b14';
  document.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.theme===state.theme));
  byId('colors').innerHTML = accents.map(([name,bright,deep],i)=>
    `<button aria-label="${name}" aria-pressed="${i===state.accent}" style="background:linear-gradient(135deg,${bright},${deep})" data-accent="${i}"></button>`).join('');
  byId('motion').checked = state.motion;
  saveState();
}
function openSettings(focusGoal=false){
  byId('goal').value = targetScore();
  byId('message').textContent='';
  settingsPage(focusGoal?'profile':'');
  byId('prefs').showModal();
  byId('prefs').scrollTop=0;
  if(focusGoal) byId('goal').select();
}
function backupData(){
  const url = URL.createObjectURL(new Blob([JSON.stringify({app:'ege.calc',version:1,state})],{type:'application/json'}));
  const a = document.createElement('a');
  a.download='Ege.calc-'+new Date().toISOString().slice(0,10)+'.json';
  a.href=url;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function validBackup(data){
  const st=data?.state;
  const dict = obj=>obj && typeof obj==='object' && !Array.isArray(obj);
  const int = (n,max=100)=>Number.isInteger(n) && n>=0 && n<=max;
  const subject = k=>typeof k==='string' && Object.hasOwn(SUBJECTS,k);
  const list = (a,test)=>Array.isArray(a) && a.every(test);
  const string = x=>typeof x==='string';
  const scores = obj=>dict(obj) && Object.entries(obj).every(([k,v])=>subject(k)&&int(v));
  const mock = m=>dict(m)&&Number.isSafeInteger(m.id)&&string(m.d)&&/^[0-9./-]+$/.test(m.d);
  const city = v=>string(v)&&/^[a-z0-9-]+$/.test(v);
  return data?.app==='ege.calc' && data.version===1 && dict(st)
    && (st.autoMenu===undefined || typeof st.autoMenu==='boolean')
    && prep.valid(st.preparation) && diary.valid(st)
    && (st.plans===undefined || list(st.plans,validPlan))
    && list(st.selected,subject) && st.selected.length>0 && st.selected.length<=5
    && scores(st.primary) && dict(st.tasks) && Object.entries(st.tasks).every(([k,a])=>subject(k)&&list(a,n=>int(n)))
    && list(st.fullMocks,m=>mock(m)&&errorBook.valid(m,true)&&scores(m.scores)&&int(m.sum,1100))
    && list(st.singleMocks,m=>mock(m)&&errorBook.valid(m,false)&&subject(m.s)&&int(m.v)&&
      (m.points===undefined || Array.isArray(m.points) && m.points.length===SUBJECTS[m.s].tasks.length &&
        m.points.every((v,i)=>int(v,SUBJECTS[m.s].tasks[i]))))
    && (st.subjectGoals===undefined || scores(st.subjectGoals)&&Object.values(st.subjectGoals).every(n=>n>0))
    && (st.applicationStages===undefined || dict(st.applicationStages)&&Object.values(st.applicationStages).every(n=>int(n,2)))
    && (st.uniBonuses===undefined || dict(st.uniBonuses)&&Object.values(st.uniBonuses).every(n=>int(n,10)))
    && (st.comparisonKeys===undefined || list(st.comparisonKeys,string)&&st.comparisonKeys.length<=5)
    && (st.studyDone===undefined || dict(st.studyDone)&&Object.entries(st.studyDone).every(([k,v])=>
      /^\d{1,6}-[a-z]+$/.test(k)&&subject(k.split('-')[1])&&string(v)))
    && list(st.ids,string)&&int(st.idPts,10)&&list(st.cities,city)
    && list(st.customUnis,u=>dict(u)&&string(u.u)&&string(u.p)&&city(u.city)&&int(u.b,10000)
      && (u.tuition===undefined || int(u.tuition,10000000)) && (u.c===null || int(u.c,10000)) && list(u.s,subject) && Object.keys(u).every(k=>['u','p','city','b','c','s','tuition'].includes(k)))
    && list(st.favs,string)&&dict(st.favPriorities)&&Object.values(st.favPriorities).every(x=>int(x,5))
    && (!st.dviResults || dict(st.dviResults)&&Object.values(st.dviResults).every(a=>list(a,x=>x===null||int(x))))
    && (st.target===undefined || int(st.target,510)&&st.target>0);
}
async function restoreData(event){
  const file=event.target.files[0];
  if(!file) return;
  event.target.value='';
  try {
    const data=JSON.parse(await file.text(),(k,v)=>['__proto__','constructor','prototype'].includes(k)?undefined:v);
    if(!validBackup(data)) throw new Error();
    if(!confirm('Заменить текущие данные и настройки содержимым резервной копии?')) return;
    if(miniLaunch){
      if(!mini || !await mini.restore(data.state)) throw Error();
    }else localStorage.setItem('egeStateV2',JSON.stringify(data.state));
    location.reload();
  } catch {
    byId('message').textContent='Не удалось восстановить данные. Проверь файл Ege.calc и свободное место.';
  }
}
function initLook(){
  byId('examMinimums').innerHTML = Object.entries(minimums).map(([key,n])=>
    `<div>${SUBJECTS[key].name} <b>${n}</b></div>`).join('');
  if(!['light','dark','system','amoled'].includes(state.theme)) state.theme='dark';
  if(!Number.isInteger(state.accent)||!accents[state.accent]) state.accent=0;
  state.motion ??= !matchMedia('(prefers-reduced-motion: reduce)').matches;
  byId('gear').onclick=()=>openSettings();
  byId('overview').onclick=e=>{
    const button=e.target.closest('[data-key]');
    if(button){ setActiveSubj(button.dataset.key); switchScreen('Calc'); }
  };
  byId('prefs').onclick=e=>{
    const b=e.target.closest('button');
    if(!b) return;
    if(b.dataset.theme) state.theme=b.dataset.theme;
    else if(b.dataset.accent!==undefined) state.accent=Number(b.dataset.accent);
    else return;
    applyLook();
  };
  byId('motion').onchange=e=>{state.motion=e.target.checked;applyLook()};
  byId('goal').onchange=e=>{
    const n=e.target.valueAsNumber;
    if(Number.isInteger(n)&&n>=1&&n<=510) state.target=n;
    else if(!e.target.value) delete state.target;
    else alert('Укажи целое число от 1 до 510.');
    e.target.value=targetScore();
    saveState();renderHome();
  };
  byId('backup').onclick=backupData;
  byId('restore').onchange=restoreData;
  systemTheme.addEventListener('change',applyLook);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){renderHome();renderTimers()}
  });
  applyLook();
}

// The dashboard replaces its rows when scores or the selected subject change.
// The settings controls stay mounted and are the source of local visibility.
const prepRows=[...document.querySelectorAll('#prepChoices [data-prep-row]')];
function applyPrepRows(){
  for(const input of prepRows){
    const row=byId(input.dataset.prepRow);
    if(row)row.hidden=!input.checked;
  }
}

function initHomeBlocks(){
  const key='ege.calc.hiddenHomeBlocks',partsKey='ege.calc.prepRows';
  const panel=byId('homePrefs');
  const switches=[...panel.querySelectorAll('[data-block]')];
  const parent=panel.querySelector('[data-block=homePrep]');
  const views=[...panel.querySelectorAll('[data-layout]')];
  const status=byId('blockStatus');
  function read(name){
    try{return JSON.parse(localStorage.getItem(name))}catch{return null}
  }
  function save(name,value){
    try{localStorage.setItem(name,JSON.stringify(value))}
    catch{status.textContent='Не удалось сохранить выбор на устройстве. Он действует до перезагрузки.'}
  }
  const hidden=read(key),prefs=read(partsKey);
  if(Array.isArray(hidden))switches.forEach(el=>el.checked=!hidden.includes(el.dataset.block));
  for(const el of prepRows){
    const value=prefs?.[el.dataset.prepRow];
    if(typeof value==='boolean')el.checked=value;
  }

  function updateBlocks(persist){
    switches.forEach(el=>byId(el.dataset.block).hidden=!el.checked);
    const off=switches.filter(el=>!el.checked).map(el=>el.dataset.block);
    byId('showBlocks').disabled=!off.length;
    byId('prepOff').hidden=parent.checked;
    byId('prepExplanation').hidden=!parent.checked;
    if(persist){
      save(key,off);
      renderHomeUnis();
    }
  }
  function updateRows(persist){
    applyPrepRows();
    byId('showPrepRows').disabled=prepRows.every(el=>el.checked);
    if(persist)save(partsKey,Object.fromEntries(prepRows.map(el=>[el.dataset.prepRow,el.checked])));
  }
  function selectView(view){
    for(const btn of views){
      const active=btn.dataset.layout===view;
      btn.setAttribute('aria-pressed',active);
      byId(btn.getAttribute('aria-controls')).hidden=!active;
    }
    byId('homeScroll').scrollTop=0;
  }
  for(const btn of views)btn.onclick=()=>selectView(btn.dataset.layout);
  panel.addEventListener('close',()=>{if(!panel.open)selectView('blocks')});
  panel.onchange=e=>{
    if(e.target.hasAttribute('data-prep-row'))updateRows(true);
    else if(e.target.hasAttribute('data-block'))updateBlocks(true);
  };
  byId('showBlocks').onclick=()=>{
    switches.forEach(el=>el.checked=true);
    updateBlocks(true);
    views[0].focus();
  };
  byId('showPrepRows').onclick=()=>{
    prepRows.forEach(el=>el.checked=true);
    updateRows(true);
    views[1].focus();
  };
  byId('enablePrep').onclick=()=>{
    parent.checked=true;
    updateBlocks(true);
    prepRows[0].focus();
  };
  updateBlocks(false);
  updateRows(false);
}
initHomeBlocks();
