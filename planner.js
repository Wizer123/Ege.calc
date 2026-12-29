// Planned times are absolute instants. Study-day keys are local calendar dates.
function activityDays(today,subject){
  const days=new Map();
  function get(day){
    if(!days.has(day))days.set(day,{records:0,minutes:0,total:0,right:0});
    return days.get(day);
  }
  const matches=s=>!subject||subject===s;
  for(const r of diary.lessons()){
    if(r.day>today||!matches(r.s))continue;
    const d=get(r.day),stats=diary.stats([r]);
    d.records++;
    d.minutes+=stats.minutes;
    d.total+=stats.total;
    d.right+=stats.right;
  }
  for(const r of personalPlan.saved())if(r.done&&r.day<=today&&matches(r.s))get(r.day).records++;
  for(const key of Object.keys(state.studyDone||{})){
    const [day,s]=key.split('-');
    if(+day<=today&&matches(s))get(+day).records++;
  }
  for(const m of [...state.singleMocks,...state.fullMocks]){
    const day=localDay(m.id);
    if(day<=today&&(matches(m.s)||Number.isFinite(m.scores?.[subject])))get(day).records++;
  }
  return days;
}
function dateLabel(day){
  return new Date(day*dayMs).toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
}
let selectedDay=studyToday(),activitySubject='',activityMetric='minutes';
const heatScales={
  minutes:{name:'Время',steps:[1,30,60,90],unit:'мин'},
  total:{name:'Задачи',steps:[1,5,10,20],unit:'задач'},
  records:{name:'Записи',steps:[1,2,3,4],unit:'записи'}
};
function drawActivity(today){
  const days=activityDays(today,activitySubject);
  const start=diary.week(today)-12*7;
  selectedDay=Math.min(today,Math.max(start,selectedDay));
  const scale=heatScales[activityMetric];
  const label=d=>diary.date(d,{month:'short'});
  let marks='',months='',active=0;
  for(let day=start;day<start+91;day++){
    const value=days.get(day)?.[activityMetric]||0;
    if(value)active++;
    if((day-start)%7===0&&(day===start||label(day)!==label(day-7))){
      const col=(day-start)/7+1;
      if(col!==1||label(day)===label(day+7))months+=`<span style="grid-column:${col};${col===13?'justify-self:end':''}">${label(day)}</span>`;
    }
    const level=scale.steps.filter(cut=>value>=cut).length;
    marks+=`<button data-heat="${day}" data-count="${level}" aria-pressed="${selectedDay===day}"
      aria-label="${dateLabel(day)}, ${scale.name.toLowerCase()} — ${value}${activityMetric==='minutes'?' мин':''}" ${day>today?'disabled':''}></button>`;
  }
  const month=diary.iso(selectedDay).slice(0,7);
  let minutes=0,total=0,right=0;
  for(const [day,d] of days)if(d.minutes&&diary.iso(day).startsWith(month)){
    minutes+=d.minutes;total+=d.total;right+=d.right;
  }
  const selected=days.get(selectedDay);
  const detail=activityMetric==='records'?'Записей · '+(selected?.records||0):
    selected?.minutes?diary.duration(selected.minutes)+' · верно '+selected.right+' из '+selected.total:'В дневнике пусто';
  const modes=Object.entries(heatScales).map(([key,item])=>
    `<button data-metric="${key}" aria-pressed="${activityMetric===key}">${item.name}</button>`).join('');
  const legend=scale.steps.map((n,i)=>`<i data-count="${i+1}"></i>${n}+`).join(' ');
  byId('activity').innerHTML=`<div class="progressHead"><h2>Активность</h2>
      <button class="textAction" id="heatMonth">По месяцам →</button></div>
    <select id="heatSubject" aria-label="Предмет на карте"><option value="">Все предметы</option>${diary.subjectOptions(activitySubject)}</select>
    <div class="statModes" role="group" aria-label="Показатель активности">${modes}</div>
    <div class="heatLayout"><div class="heatMonths">${months}</div>
      <div class="heatLabels"><span>Пн</span><span>Ср</span><span>Пт</span><span>Вс</span></div>
      <div class="heatMatrix">${marks}</div></div>
    <div class="heatKey"><span>${active} ${words(active,['день','дня','дней'])}</span>${legend} ${scale.unit}</div>
    <button class="heatPicked" aria-controls="dayPlan"><b>${dateLabel(selectedDay)}</b><span>${detail}</span>${glyph('next')}</button>
    <h3 class="heatPeriod">Дневник · ${diary.date(selectedDay,{month:'long',year:'numeric'})}</h3>
    <div class="heatTotals"><span>Время<b>${diary.duration(minutes)}</b></span><span>Задач<b>${total}</b></span><span>Верно<b>${right}</b></span></div>
    ${activityStreaks(activitySubject,today)}
    <small>${activityMetric==='records'?'Записи включают занятия, выполненные пункты плана и пробники.':'Время и задачи берём из дневника.'} Серия учитывает занятия и выполненные пункты плана за всё время.</small>`;
  byId('heatMonth').onclick=()=>diary.open('month',activitySubject,0,selectedDay);
  byId('heatSubject').onchange=e=>{
    activitySubject=e.target.value;
    renderCalendar();
    byId('heatSubject').focus({preventScroll:true});
  };
}
function drawDay(){
  const day=selectedDay;
  const mocks=[...state.singleMocks,...state.fullMocks].filter(m=>localDay(m.id)===day&&(!activitySubject||m.s===activitySubject||Number.isFinite(m.scores?.[activitySubject])));
  let body=mocks.map(m=>`<p class="dailyScore">${activitySubject?SUBJECTS[activitySubject].name:m.s?SUBJECTS[m.s].name:'Сумма'} · ${m.scores?.[activitySubject]??scoreOf(m)} б.</p>`).join('');
  for(const r of diary.lessons().filter(item=>item.day===day&&(!activitySubject||item.s===activitySubject)))
    body+=`<p class="dailyScore">${SUBJECTS[r.s].name} · ${r.minutes} мин · № ${r.rows.map(row=>row[0]).join(', ')}</p>`;
  if(activitySubject)body+=(body?'':'<p>Нет записей по предмету.</p>')+'<h3>План по всем предметам</h3>';
  body+=planUI.checklist(day,true);
  byId('dayPlan').innerHTML=`<div class="progressHead"><h3>${dateLabel(day)}</h3><button class="textAction" id="jumpToday">Сегодня</button></div>${body||'<p>На этот день нет занятий.</p>'}`;
  planUI.bind(byId('dayPlan'),day);
  byId('jumpToday').onclick=()=>{selectedDay=studyToday();renderCalendar()};
}
byId('activity').onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const {heat,metric}=button.dataset;
  if(button.matches('.heatPicked'))return byId('dayPlan').scrollIntoView({block:'center'});
  if(metric){
    activityMetric=metric;
    drawActivity(studyToday());
    byId('activity').querySelector('[data-metric="'+metric+'"]').focus({preventScroll:true});
  }else if(heat){
    selectedDay=+heat;
    renderCalendar();
    byId('activity').querySelector('[data-heat="'+heat+'"]').focus({preventScroll:true});
  }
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

