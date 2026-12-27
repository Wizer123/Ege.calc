// Planned times are absolute instants. Study-day keys are local calendar dates.
function activityDays(today){
  const counts=new Map();
  function add(day){
    if(day<=today)counts.set(day,(counts.get(day)||0)+1);
  }
  for(const r of diary.lessons())add(r.day);
  for(const key of Object.keys(state.studyDone||{}))add(+key.split('-')[0]);
  for(const m of [...state.singleMocks,...state.fullMocks])add(localDay(m.id));
  return counts;
}
function dateLabel(day){
  return new Date(day*dayMs).toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
}
let selectedDay=studyToday();
function drawActivity(today){
  const counts=activityDays(today);
  const start=today-(today+3)%7-12*7;
  selectedDay=Math.min(today,Math.max(start,selectedDay));
  let active=0,marks='';
  for(let day=start;day<start+91;day++){
    const count=counts.get(day)||0;
    if(count)active++;
    marks+=`<button data-heat="${day}" data-count="${Math.min(count,4)}" aria-pressed="${selectedDay===day}"
      aria-label="${dateLabel(day)}, записей ${count}" ${day>today?'disabled':''}></button>`;
  }
  const {current}=streaks(studyActivity(),today);
  byId('activity').innerHTML=`<div class="heatHeader"><span>Активных дней<b>${active}</b></span><span>Серия занятий<b>${current} ${words(current,['день','дня','дней'])}</b></span></div>
    <div class="heatDates">${dateLabel(start)} — ${dateLabel(today)}</div>
    <div class="heatLayout"><div class="heatLabels"><span>Пн</span><span>Ср</span><span>Пт</span><span>Вс</span></div>
      <div class="heatMatrix">${marks}</div></div>
    <div class="heatKey">Меньше <i></i><i data-count="1"></i><i data-count="2"></i><i data-count="3"></i><i data-count="4"></i> Больше</div>
    <small>Цвет показывает число занятий и пробников за день. Нажми на дату, чтобы открыть записи.</small>`;
}
function drawDay(){
  const day=selectedDay;
  const mocks=[...state.singleMocks,...state.fullMocks].filter(m=>localDay(m.id)===day);
  const keys=new Set([...state.selected,...Object.keys(state.studyDone||{}).filter(k=>k.startsWith(day+'-')).map(k=>k.split('-')[1])]);
  let body=mocks.map(m=>`<p class="dailyScore">${m.s?SUBJECTS[m.s].name:'Сумма'} · ${scoreOf(m)} б.</p>`).join('');
  for(const r of diary.lessons().filter(item=>item.day===day))
    body+=`<p class="dailyScore">${SUBJECTS[r.s].name} · ${r.minutes} мин · № ${r.rows.map(row=>row[0]).join(', ')}</p>`;
  for(const key of keys){
    if(!Object.hasOwn(SUBJECTS,key))continue;
    const id=day+'-'+key;
    const done=state.studyDone?.[id];
    const task=done??assignments(key,day)[0];
    if(task===undefined)continue;
    body+=`<label class="study-job"><input type="checkbox" data-mark="${id}" data-task="${safe(task)}" ${done!==undefined?'checked':''}>
      <span><b>${SUBJECTS[key].name}</b><br>${safe(task)}</span></label>`;
  }
  byId('dayPlan').innerHTML=`<div class="progressHead"><h3>${dateLabel(day)}</h3><button class="textAction" id="jumpToday">Сегодня</button></div>${body||'<p>На этот день нет занятий.</p>'}`;
  byId('jumpToday').onclick=()=>{selectedDay=studyToday();renderCalendar()};
}
byId('activity').onclick=e=>{
  if(!e.target.dataset.heat)return;
  selectedDay=+e.target.dataset.heat;
  renderCalendar();
  byId('dayPlan').scrollIntoView({block:'center'});
};
byId('dayPlan').onchange=e=>{
  const {mark,task}=e.target.dataset;
  if(!mark || selectedDay>studyToday())return;
  state.studyDone={...state.studyDone};
  if(e.target.checked)state.studyDone[mark]=task;
  else delete state.studyDone[mark];
  saveState();renderRewards();renderStudy();renderCalendar();
};
function renderCalendar(){
  if(byId('calendarView').hidden)return;
  drawActivity(studyToday());
  drawDay();
  drawPlans();
}
function drawPlans(){
  const plans=(state.plans||[]).filter(p=>validPlan(p)&&!p.deleted).sort((a,b)=>a.at-b.at);
  const box=byId('scheduled');
  box.innerHTML=plans.map(p=>{
    const d=new Date(p.at);
    const time=d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
    const saved=syncCloud.connected() && syncCloud.savedPlans().some(x=>x.id===p.id && x.updated===p.updated);
    const reminder=p.lead<0?'':`<small>Telegram · ${p.lead===1440?'за сутки':p.lead===60?'за час':'за 15 мин'}${saved?'':' · нет подтверждения синхронизации'}</small>`;
    return `<div class="appointment" data-plan="${p.id}">
      <div><b>${SUBJECTS[p.subject].name}</b><span>${dateLabel(localDay(p.at))}, ${time}${p.at<=Date.now()?' · прошёл':''}</span>${reminder}</div>
      <button data-edit aria-label="Изменить пробник">${glyph('gear')}</button><button data-remove aria-label="Удалить из плана">×</button></div>`;
  }).join('') || '<p>Выбери предмет и время следующего пробника.</p>';
}
byId('scheduled').onclick=e=>{
  const row=e.target.closest('[data-plan]');
  if(!row)return;
  const plan=state.plans.find(p=>p.id===row.dataset.plan);
  if(e.target.closest('[data-edit]'))editPlan(plan);
  if(e.target.closest('[data-remove]') && confirm('Убрать пробник из плана? Для отмены напоминания дождись синхронизации с Telegram.')){
    plan.deleted=true;
    plan.updated=Date.now();
    saveState();drawPlans();
    notifyUI(plan.lead<0?'Пробник убран из плана':'Проверь синхронизацию в разделе «Облако»');
  }
};
let editingPlan;
function editPlan(plan){
  editingPlan=plan?.id;
  byId('planTitle').textContent=plan?'Изменить пробник':'Запланировать пробник';
  const d=plan?new Date(plan.at):new Date();
  if(!plan){d.setDate(d.getDate()+1);d.setHours(16,0,0,0)}
  byId('planSubject').value=plan?.subject||singleMockSubjKey;
  byId('planDate').min=new Date(studyToday()*dayMs).toISOString().slice(0,10);
  byId('planDate').value=new Date(localDay(d.getTime())*dayMs).toISOString().slice(0,10);
  byId('planTime').value=[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
  byId('leadTime').value=plan?.lead??-1;
  const showTime=()=>{
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    const at=new Date(byId('planDate').value+'T'+byId('planTime').value);
    const date=Number.isFinite(+at)?at.toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+' · ':'';
    byId('zone23').textContent=date+(zone==='Asia/Yekaterinburg'?'Екатеринбург':zone);
  };
  byId('planDate').oninput=byId('planTime').oninput=showTime;
  showTime();
  byId('reminderHint').textContent=syncCloud.connected()?'Напоминание придёт в личный чат после синхронизации. Убедись, что бот запущен.':'Для напоминаний подключи Telegram в настройках облака. Без подключения можно сохранить план на устройстве.';
  byId('planError').textContent='';
  byId('planDialog').showModal();
}
byId('planForm').onsubmit=e=>{
  e.preventDefault();
  const fail=text=>{byId('planError').textContent=text};
  const subject=byId('planSubject').value;
  const lead=+byId('leadTime').value;
  const when=byId('planDate').value+'T'+byId('planTime').value;
  const date=new Date(when);
  const at=date.getTime(), now=Date.now();
  if(editingPlan && !state.plans?.some(p=>p.id===editingPlan && !p.deleted))return fail('Пробник уже удалён на другом устройстве.');
  if(!Number.isFinite(at)||at<=now||date.getFullYear()>9999 ||
    new Date(at-date.getTimezoneOffset()*60000).toISOString().slice(0,16)!==when)return fail('Укажи существующие дату и время в будущем.');
  if(lead!==-1 && !syncCloud.connected())return fail('Подключи облако или выбери «Не напоминать».');
  if(lead!==-1 && at-lead*60000<=now)return fail('Время напоминания уже прошло. Выбери другой интервал.');
  const plans=(state.plans||[]).filter(p=>p.id!==editingPlan && (!p.deleted || now-p.updated<30*dayMs));
  const active=plans.filter(p=>!p.deleted && p.at>now);
  if(active.some(p=>p.at===at && p.subject===subject))return fail('Такой пробник уже есть в плане.');
  if(lead>=0 && active.filter(p=>p.lead>=0).length>=15)return fail('Можно запланировать до 15 напоминаний.');
  state.plans=[...plans,{id:editingPlan||crypto.randomUUID(),subject,at,lead,updated:now}];
  saveState();byId('planDialog').close();renderCalendar();
  notifyUI(lead<0?'Пробник в календаре':'Пробник добавлен. Дождись синхронизации.');
};

