// Only explicit snapshots count. A total alone does not identify missed tasks.
function taskReport(key, records) {
  const {tasks,scale} = SUBJECTS[key];
  const rows = records.filter(m => m.s === key && Array.isArray(m.points) &&
    m.points.length === tasks.length && tasks.every((max,i) =>
      Number.isInteger(m.points[i]) && m.points[i]>=0 && m.points[i]<=max));
  const count = rows.length;
  if (!count) return {count, items:[]};
  const items = tasks.map((max,i) => {
    const earned = rows.reduce((n,m)=>n+m.points[i],0);
    const lost = max*count-earned;
    const misses=rows.filter(m=>m.points[i]<max).length;
    return {number:i+1, misses, lost, percent:Math.round(100*earned/(max*count)),max};
  }).sort((a,b)=>b.lost-a.lost || a.percent-b.percent);
  const latest = rows.at(-1).points;
  const raw = latest.reduce((a,b)=>a+b,0);
  const need = scale.findIndex(n=>n>=subjectGoal(key));
  const gains=items.map(({number,max})=>({
    number, gain:scale[raw+max-latest[number-1]]-scale[raw]
  })).sort((a,b)=>b.gain-a.gain);
  return {count,items,best:gains[0], gap:Math.max(0,need-raw)};
}

function recordTasks(){
  const s=SUBJECTS[activeSubj], points=getTaskScores(activeSubj).slice();
  if(!s.tasks.every((max,i)=>Number.isInteger(points[i])&&points[i]>=0&&points[i]<=max)){
    alert('Проверь баллы за задания.');
    return;
  }
  const raw=points.reduce((a,b)=>a+b,0);
  if(!confirm(s.name+' · '+raw+' из '+s.max+' первичных. Неотмеченные задания получат 0. Сохранить пробник?')) return;
  const now=new Date();
  state.singleMocks.push({id:now.getTime(),d:now.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'}),s:activeSubj,v:s.scale[raw],points});
  saveState();
  choosePeriod(0);
  selectSingleMockSubj(activeSubj);
  setMockMode('single');
  switchScreen('Mocks');
  notifyUI('Пробник сохранён');
  renderRewards();
  byId('analysisPanel').open=true;
  byId('analysisPanel').scrollIntoView({block:'center'});
}

function showAnalysis(key,records=state.singleMocks){
  const {count,items,gap,best}=taskReport(key,records);
  const target=byId('analysisBody');
  const focus=items.filter(t=>t.lost).slice(0,3);
  const advice=focus.length?'Сначала разбери '+focus.map(t=>'№'+t.number).join(', ')+'. Здесь ты потерял больше всего первичных баллов.':'Все задания выполнены на максимум.';
  target.innerHTML=(count?`
    <div class="study-note">${advice}
    ${best.gain ? `<p>Если в последнем пробнике довести №${best.number} до максимума, прирост по шкале 2026 года составит +${best.gain}.</p>` : '<br>'}${gap?'По последнему разбору до цели не хватает первичных баллов: '+gap:'В последнем разборе цель достигнута.'}</div>
    <p class="muted">Пробников с разбивкой · ${count}. Справа — доля набранных баллов и число работ с потерями из общего количества.</p>
    ${items.map(t=>`<div class="skill-row"><b>№${t.number}</b><progress value="${t.percent}" max="100"></progress><span>${t.percent}%</span><small>${t.misses} / ${count}</small></div>`).join('')}`:
    '<p>Отметь баллы за каждое задание в калькуляторе и сохрани пробник. Общие оценки останутся в истории.</p>')+
    (state.selected.includes(key)?'<button class="btn-sec" id="goTasks">К заданиям</button>':'<p>Добавь предмет в калькулятор, чтобы записать разбор.</p>');
  if(byId('goTasks')) byId('goTasks').onclick=()=>{
    setActiveSubj(key);
    switchScreen('Calc');
    byId('tasksWrap').classList.remove('hidden');
    renderTasksPanel();
    byId('tasksToggleBtn').scrollIntoView({block:'start'});
  };
}

// UTC day numbers represent local calendar dates, independent of DST.
const dayMs=86400000;
function studyToday(){
  const d=new Date();
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/dayMs;
}
let studyDay=studyToday(), lastToday=studyDay;
function lastExam(key){
  return Math.max(...selectedExams().filter(e=>e.key===key).map(e=>Date.parse(e.date)/dayMs));
}
function assignments(key,day){
  const remaining=lastExam(key)-day;
  if(remaining<=0 || selectedExams().some(e=>e.key===key && Date.parse(e.date)/dayMs===day)) return [];
  const report=taskReport(key,state.singleMocks);
  const weak=report.items.filter(t=>t.lost);
  const pool=weak.length?weak.map(t=>t.number):SUBJECTS[key].tasks.map((_,i)=>i+1);
  const practiceIndex=remaining-Math.floor(remaining/7)-1;
  const n=pool[practiceIndex%Math.min(pool.length,weak.length?6:pool.length)];
  if(remaining===1) return ['Повтори конспект и проверь документы'];
  if(remaining%7===0) return ['Реши пробник и отметь баллы по заданиям'];
  return [(weak.length?'Разбери ошибки в №':'Реши два варианта №')+n];
}
function renderStudy(){
  const today=studyToday();
  if(studyDay===lastToday)studyDay=today;
  lastToday=today;
  const firstDay=Object.keys(state.studyDone||{}).reduce((min,id)=>{
    const day=Number(id.split('-')[0]);
    return Number.isInteger(day)&&day>0 ? Math.min(min,day) : min;
  },today);
  const finalDay=Math.max(...state.selected.map(lastExam))-1;
  const box=byId('studyBody');
  if(finalDay<today){box.textContent='Все выбранные экзамены завершены.';return}
  studyDay=Math.min(finalDay,Math.max(firstDay,studyDay));
  const start=studyDay-(studyDay+3)%7;
  const date=d=>new Date(d*dayMs).toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
  const days=Array.from({length:7},(_,i)=>start+i);
  const jobs=state.selected.flatMap(k=>assignments(k,studyDay).map(task=>{
    const id=studyDay+'-'+k;
    const saved=state.studyDone?.[id];
    const done=typeof saved==='string';
    return `<label class="study-job"><input type="checkbox" data-job="${id}" data-text="${safe(task)}" ${done?'checked':''} ${studyDay>today?'disabled':''}><span><b>${SUBJECTS[k].name}</b><br>${safe(done?saved:task)}</span></label>`;
  }));
  box.innerHTML=`<div class="study-nav"><button aria-label="Предыдущая неделя" data-day="${Math.max(firstDay,start-7)}" ${start<=firstDay?'disabled':''}>‹</button>
    <button data-day="${today}">Сегодня</button><b>${date(studyDay)}</b>
    <button aria-label="Следующая неделя" data-day="${start+7}" ${start+7>finalDay?'disabled':''}>›</button></div>
    <div class="study-week">${days.map((d,i)=>`<button data-day="${d}" aria-pressed="${d===studyDay}" ${d<firstDay||d>finalDay?'disabled':''}>${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][i]}<br><b>${new Date(d*dayMs).getUTCDate()}</b></button>`).join('')}</div>
    ${jobs.join('')}<small class="muted" id="studyTotal"></small>`;
  const update=()=>byId('studyTotal').textContent='Выполнено за день · '+box.querySelectorAll(':checked').length+' из '+jobs.length;
  update();
  box.onclick=e=>{
    const b=e.target.closest('[data-day]');
    if(b){studyDay=Number(b.dataset.day);renderStudy()}
  };
  box.onchange=e=>{
    const {job,text}=e.target.dataset;
    if(!job || studyDay>studyToday())return;
    state.studyDone={...state.studyDone};
    if(e.target.checked)state.studyDone[job]=text;else delete state.studyDone[job];
    saveState();update();renderRewards();renderCalendar();
  };
}

document.addEventListener('visibilitychange',()=>{
  if(!document.hidden && byId('studyPanel').open) renderStudy();
});
