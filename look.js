// Presentation and preferences for Ege.calc 1.3. Preserve the v2 data key.
const accents = [
  ['Фиолетовый','#a875ff','#7132dc'], ['Синий','#55acff','#185bd5'],
  ['Мятный','#45dfb2','#007660'], ['Оранжевый','#ffac50','#b04b05'],
  ['Розовый','#ff7aaa','#bc1762']
];
const systemTheme = matchMedia('(prefers-color-scheme: light)');
const glyph = name => `<svg class="glyph" aria-hidden="true"><use href="#i-${name}"/></svg>`;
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
  const target = targetScore(), score = getTotalUserScore();
  const pct = score >= target ? 100 : Math.min(99,Math.round(score*100/target));
  byId('goalScore').innerHTML = `${score} <small>/ ${target}</small>`;
  byId('percent').textContent = pct+'%';
  byId('progress').style.width = pct+'%';
  byId('remaining').hidden = score >= target;
  byId('remaining').textContent = score >= target ? '' : 'До цели ещё '+points(target-score);
  const today = new Date();
  const midnight = Date.UTC(today.getFullYear(),today.getMonth(),today.getDate());
  const next = state.selected.map(k=>SUBJECTS[k]).filter(s=>Date.parse(s.date)>=midnight)
    .sort((a,b)=>a.date.localeCompare(b.date))[0];
  const days = next && (Date.parse(next.date)-midnight)/86400000;
  byId('upcoming').innerHTML = glyph('date') + (next ?
    `<span><small>Ближайший экзамен · ${next.dateLbl}</small><b>${next.name}</b></span>
    <strong>${days?'Через '+days+' '+words(days,['день','дня','дней']):'Сегодня'}</strong>` : 'Расписание экзаменов');
  byId('overview').innerHTML = state.selected.map(key=>{
    const item = SUBJECTS[key], value = getSec(key);
    return `<button data-key="${key}"><i style="background:${item.color}"></i>
      <span>${item.name}<span class="meter"><i style="width:${value}%"></i></span></span>
      <b>${value}</b>${glyph('next')}</button>`;
  }).join('');
}
function openMock(){
  const box = byId(byId('tabMockFull').classList.contains('active') ? 'entryFull' : 'entrySingle');
  box.open = true;
  box.scrollIntoView({block:'center'});
  box.querySelector('input')?.focus({preventScroll:true});
}
function applyLook() {
  const root = document.documentElement;
  const light = state.theme==='light' || (state.theme==='system' && systemTheme.matches);
  root.classList.toggle('light',light);
  root.classList.toggle('still',!state.motion);
  const [,bright,deep] = accents[state.accent];
  root.style.setProperty('--purple',light?deep:bright);
  root.style.setProperty('--deep',deep);
  root.style.setProperty('--bright',bright);
  document.querySelector('meta[name=theme-color]').content = light ? '#f5f3ff' : '#0c0b14';
  document.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.theme===state.theme));
  byId('colors').innerHTML = accents.map(([name,bright,deep],i)=>
    `<button aria-label="${name}" aria-pressed="${i===state.accent}" style="background:linear-gradient(135deg,${bright},${deep})" data-accent="${i}"></button>`).join('');
  byId('motion').checked = state.motion;
  saveState();
}
function openSettings(focusGoal=false){
  byId('goal').value = targetScore();
  byId('message').textContent='';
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
    && list(st.selected,subject) && st.selected.length>0 && st.selected.length<=5
    && scores(st.primary) && dict(st.tasks) && Object.entries(st.tasks).every(([k,a])=>subject(k)&&list(a,n=>int(n)))
    && list(st.fullMocks,m=>mock(m)&&scores(m.scores)&&int(m.sum,1100))
    && list(st.singleMocks,m=>mock(m)&&subject(m.s)&&int(m.v))
    && list(st.ids,string)&&int(st.idPts,10)&&list(st.cities,city)
    && list(st.customUnis,u=>dict(u)&&string(u.u)&&string(u.p)&&city(u.city)&&int(u.b,10000)
      && (u.c===null || int(u.c,10000)) && list(u.s,subject) && Object.keys(u).every(k=>['u','p','city','b','c','s'].includes(k)))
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
    localStorage.setItem('egeStateV2',JSON.stringify(data.state));
    location.reload();
  } catch {
    byId('message').textContent='Не удалось восстановить данные. Проверь файл Ege.calc и свободное место.';
  }
}
function initLook(){
  byId('examMinimums').innerHTML = Object.entries(minimums).map(([key,n])=>
    `<div>${SUBJECTS[key].name} <b>${n}</b></div>`).join('');
  if(!['light','dark','system'].includes(state.theme)) state.theme='dark';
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
