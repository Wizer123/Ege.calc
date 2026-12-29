// Shared presentation for the home checklist, calendar and weekly editor.
const planUI=(()=>{
  const panel=byId('personalSettings');
  const days=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const {rule,reason,build,minutes}=personalPlan;
  const {duration,iso,date}=diary;
  const fmt=d=>date(d,{day:'numeric',month:'long'});
  const names=n=>n.length?'№ '+n.join(', '):'Все номера';
  const tabs=panel.querySelectorAll('[data-plan-tab]');
  let draft,initial,today,dirty;
  function link(){
    const r=rule(studyToday());
    const info=r?.active?duration(r.minutes)+' в день · '+(7-r.rest.length)+' '+words(7-r.rest.length,['день','дня','дней'])+' в неделю':'Время, выходные и задания';
    return `<button class="personalLink" data-go="personal" aria-haspopup="dialog"><span>${glyph('filter')}</span><span>Персональный план<small>${info}</small></span>${glyph('next')}</button>`;
  }
  function legacy(day,r){
    const keys=new Set([...state.selected,...Object.keys(state.studyDone||{}).filter(k=>k.startsWith(day+'-')).map(k=>k.split('-')[1])]);
    return [...keys].flatMap(s=>{
      if(!Object.hasOwn(SUBJECTS,s))return [];
      const id=day+'-'+s,done=state.studyDone?.[id];
      const text=done??(!r?.active && state.selected.includes(s) && !state.planItems?.[id]?assignments(s,day)[0]:null);
      return text?[{id,s,text,done:done!==undefined}]:[];
    });
  }
  function summary(day){
    const r=rule(day),items=build(day,r),old=legacy(day,r),rows=[...items,...old];
    return {r,items,old,jobs:rows.length,done:rows.filter(t=>t.done).length,total:minutes(items),why:reason(day,r)};
  }
  function checklist(day,calendar=false){
    const {r,items,old,jobs,done,total,why}=summary(day);
    const future=day>studyToday()?'disabled':'';
    const note=why?why+(items.length?' · Только сохранённые занятия':''):
      r?.active&&total>r.minutes?'Сверх плана на '+duration(total-r.minutes):'';
    return `<div class="planList" data-list-day="${day}">
      ${note?`<div class="planNote">${note}</div>`:''}
      ${r?.active&&jobs?`<div class="timeHeading"><b>${total?duration(total):'Занятия'}</b><span>${done} из ${jobs} выполнено</span></div>
        <progress aria-label="Выполнено занятий" max="${jobs}" value="${done}"></progress>`:''}
      ${items.map(row=>`<div class="planLine">
        <label><input type="checkbox" data-tick="${row.id}" aria-label="Выполнено, ${SUBJECTS[row.s].name} № ${row.n}" ${row.done?'checked':''} ${future}></label>
        <button data-change="${row.id}" aria-haspopup="dialog"><span><b>${SUBJECTS[row.s].name}</b>
          <small>№ ${row.n}${row.note?' · '+safe(row.note):''}</small></span>
          ${row.minutes?`<strong>${row.minutes} мин</strong>`:''}${glyph('next')}</button>
      </div>`).join('')}
      ${old.map(t=>`<label class="study-job"><input type="checkbox" ${calendar?'data-mark':'data-job'}="${t.id}" data-task="${safe(t.text)}" ${t.done?'checked':''} ${future}>
        <span><b>${SUBJECTS[t.s].name}</b><br>${safe(t.text)}</span></label>`).join('')}
      ${!jobs&&!note?'<p class="muted">На этот день заданий нет.</p>':''}
      ${!r?.active&&jobs?`<small class="muted" id="${calendar?'calendarTotal':'studyTotal'}">Выполнено за день · ${done} из ${jobs}</small>`:''}
      <div class="planActions"><button data-add-day="${day}">${glyph('plus')}Добавить</button>
       <button data-go="personal">${glyph('filter')}${r?.active?'Настроить':'Свой план'}</button></div>
    </div>`;
  }
  function bind(box,day){
    const list=box.querySelector('.planList');
    const rows=new Map(build(day).map(r=>[r.id,r]));
    list.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.change)diary.editTask(rows.get(b.dataset.change),day);
      if(b.dataset.addDay)diary.editTask(null,day);
    };
    list.onchange=e=>{
      const {tick,job,mark,task}=e.target.dataset;
      if(day>studyToday())return;
      if(tick){
        const error=diary.toggleTask(rows.get(tick));
        if(error){notifyUI(error);renderStudy();renderCalendar()}
        else box.querySelector(`[data-tick="${tick}"]`)?.focus({preventScroll:true});
      }else if(job||mark){
        state.studyDone={...state.studyDone};
        if(e.target.checked)state.studyDone[job||mark]=task;else delete state.studyDone[job||mark];
        saveState();renderRewards();renderStudy();renderCalendar();
      }
    };
  }
  function moveControls(day,row){
    const fields=byId('diaryForm').elements;
    const dateInput=fields.namedItem('date'),time=fields.namedItem('minutes'),subject=fields.namedItem('subject');
    const tomorrow=studyToday()+1;
    let next;
    function warn(){
      next=personalPlan.nextDay(Math.max(studyToday(),day),subject.value);
      byId('moveNext').hidden=!next||next===tomorrow;
      byId('moveTomorrow').hidden=tomorrow===day;
      const d=Date.parse(dateInput.value)/dayMs,r=rule(d);
      const message=byId('dayWarning');
      message.textContent='';
      if(!Number.isInteger(d))return;
      const other=personalPlan.saved().filter(t=>t.id!==row?.id&&t.day===d);
      const excess=minutes(other)+Number(time.value)-(r?.minutes||0);
      const why=reason(d,r);
      const warnings=[];
      if(why)warnings.push(why+'. Добавленное вручную занятие останется в плане.');
      else if(r?.active&&excess>0)warnings.push('Сверх плана на '+duration(excess)+'.');
      if(row?.done&&d>studyToday())warnings.push('При переносе в будущее отметка выполнения снимется.');
      message.textContent=warnings.join(' ');
    }
    function move(d){
      dateInput.value=iso(d);
      dateInput.dispatchEvent(new Event('input',{bubbles:true}));
    }
    byId('moveNext').onclick=()=>move(next);
    byId('moveTomorrow').onclick=()=>move(tomorrow);
    for(const el of [dateInput,time,subject])el.addEventListener('input',warn);
    warn();
  }

  function preview(){
    const box=byId('planPreview'),m=draft.minutes;
    for(const button of panel.querySelectorAll('[data-budget]'))button.setAttribute('aria-pressed',+button.dataset.budget===m);
    if(!Number.isInteger(m)||m<10||m>720){
      box.textContent='Укажи от 10 до 720 минут.';return;
    }
    const last=Math.max(...state.selected.map(lastExam));
    let day=today;
    while(day<last && reason(day,draft))day++;
    if(day>=last){box.textContent='До последнего экзамена свободных учебных дней нет.';return}
    const rows=build(day,draft),total=minutes(rows);
    const split=Object.entries(rows.reduce((bySubject,t)=>{
      bySubject[t.s]=(bySubject[t.s]||0)+(t.minutes||0);return bySubject;
    },{}));
    box.innerHTML=`<div class="timeHeading"><b>${day===today?'Сегодня':'Ближайший день'} · ${fmt(day)}</b><span>${duration(total)}</span></div>
      <div class="timeRail">${split.map(([s,m])=>`<i style="flex:${m}"></i>`).join('')}</div>
      <div class="timeKey">${split.map(([s,m])=>`<span>${SUBJECTS[s].short} ${m?m+' мин':'без времени'}</span>`).join('')}</div>
      ${total>m?'<small>Вручную добавлено больше запланированного.</small>':''}
      ${!rows.length?'<small>Задания дня уже перенесены, выполнены или убраны.</small>':''}`;
  }
  function tab(name){
    for(const b of tabs)b.setAttribute('aria-pressed',name===b.dataset.planTab);
    byId('timeRules').hidden=name!=='time';
    byId('subjectRules').hidden=name!=='subjects';
    byId('planSave').textContent=name==='time'&&!initial?.active?'Далее · Предметы':'Сохранить план';
    byId('planScroll').scrollTop=0;
  }
  function paintDays(){
    byId('restDays').innerHTML=days.map((name,i)=>`<button data-rest="${i}" aria-pressed="${draft.rest.includes(i)}">${name}</button>`).join('');
    byId('freeList').innerHTML=draft.off.map(d=>`<button data-free="${d}" aria-label="Убрать свободный день ${fmt(d)}">${date(d)} ×</button>`).join('');
  }
  function paintSubjects(){
    byId('targetSubjects').innerHTML=state.selected.map(s=>{
      const targets=draft.targets[s]||[];
      return `<section class="targetSubject"><div><b>${subjectIcon(s)}${SUBJECTS[s].name}</b>
        <button data-priority="${s}" aria-label="Приоритет, ${SUBJECTS[s].name}" aria-pressed="${draft.priority.includes(s)}">${glyph('star')}</button></div>
        <details><summary><span id="chosen-${s}">${names(targets)}</span>${glyph('next')}</summary>
        <div class="numGrid">${SUBJECTS[s].tasks.map((_,i)=>`<button data-sub="${s}" data-number="${i+1}" aria-label="${SUBJECTS[s].name}, задание ${i+1}" aria-pressed="${targets.includes(i+1)}">${i+1}</button>`).join('')}</div>
        <button class="dLink" data-reset-numbers="${s}">Выбрать все номера</button></details></section>`;
    }).join('');
  }
  function open(){
    today=studyToday();
    initial=rule(today);
    dirty=false;
    const base=initial||{minutes:120,priority:state.selected.includes('inf')?['inf']:[],targets:{},off:[],rest:[]};
    draft={...JSON.parse(JSON.stringify(base)),off:base.off.filter(d=>d>=today),start:today,active:true};
    byId('planMinutes').value=draft.minutes;
    byId('freeDate').min=iso(today);
    byId('freeDate').value='';
    byId('offDateLabel').textContent='Выбери дату';
    byId('pausePlan').hidden=!initial?.active;
    byId('planIssue').textContent='';
    tab('time');paintDays();paintSubjects();preview();
    panel.showModal();
    byId('planScroll').scrollTop=0;
  }
  function cancel(){
    if(!dirty||confirm('Закрыть без сохранения настроек?'))panel.close();
  }
  function save(active){
    const problem=byId('planIssue');
    if(today!==studyToday()||rule(today)?.updated!==initial?.updated){
      problem.textContent='План или дата изменились. Открой настройки заново.';return;
    }
    if(active){
      if(!byId('planMinutes').checkValidity()){
        tab('time');byId('planMinutes').reportValidity();return;
      }
      if(byId('freeDate').value){
        tab('time');problem.textContent='Добавь выбранную дату или очисти поле.';byId('freeDate').focus();return;
      }
      if(!initial?.active&&!byId('timeRules').hidden){tab('subjects');return}
    }else if(!confirm('Вернуть обычный план на сегодня? Твои записи и выполненные занятия сохранятся.'))return;
    const {start,updated,...settings}=active?draft:initial;
    const error=diary.persist('planRules',String(today),{...settings,active},state.planRules?.[today]?.updated);
    if(error){problem.textContent=error;return}
    panel.close();
    diary.draw();
    if(state.screen==='Home'&&!byId('studyPanel').hidden){
      studyDay=today;byId('studyPanel').open=true;renderStudy();
    }
    if(!byId('diaryHub').open && state.screen==='Learn')diary.open('week');
    else if(!byId('diaryHub').open)notifyUI(active?'План сохранён':'Обычный план включён');
  }
  function toggle(arr,x){
    if(arr.includes(x))arr.splice(arr.indexOf(x),1);else arr.push(x);
    return arr.includes(x);
  }
  panel.oncancel=e=>{e.preventDefault();cancel()};
  panel.oninput=e=>{
    dirty=true;byId('planIssue').textContent='';
    if(e.target.id==='freeDate')byId('offDateLabel').textContent=e.target.value.split('-').reverse().join('.')||'Выбери дату';
    if(e.target.id==='planMinutes'){draft.minutes=e.target.valueAsNumber;preview()}
  };
  panel.onclick=e=>{
    if(e.target.id==='freeDate'&&e.target.showPicker&&e.isTrusted){
      try{e.target.showPicker()}catch{}
      return;
    }
    const b=e.target.closest('button');
    if(!b)return;
    const {budget,rest,free,priority,number,sub,resetNumbers,planTab}=b.dataset;
    const issue=byId('planIssue');
    issue.textContent='';
    if(planTab)return tab(planTab);
    if(b.id==='exitPersonal')return cancel();
    if(b.id==='planSave')return save(true);
    if(b.id==='pausePlan')return save(false);
    if(budget){
      draft.minutes=+budget;byId('planMinutes').value=budget;
    }else if(rest!==undefined){
      if(draft.rest.length===6&&!draft.rest.includes(+rest)){
        issue.textContent='Оставь хотя бы один учебный день в неделю.';return;
      }
      b.setAttribute('aria-pressed',toggle(draft.rest,+rest));
    }else if(free||b.id==='addFree'){
      const f=byId('freeDate'),d=free?+free:Date.parse(f.value)/dayMs;
      if(!free){
        if(!f.value||!f.checkValidity()){issue.textContent='Выбери дату, начиная с сегодняшней.';return}
        if(!draft.off.includes(d))draft.off.push(d);
        draft.off.sort((a,b)=>a-b);f.value='';byId('offDateLabel').textContent='Выбери дату';
      }else toggle(draft.off,d);
      paintDays();
    }else if(priority)b.setAttribute('aria-pressed',toggle(draft.priority,priority));
    else if(sub||resetNumbers){
      const key=sub||resetNumbers;
      const a=draft.targets[key]??=[];
      if(resetNumbers){
        a.length=0;
        for(const btn of panel.querySelectorAll('[data-sub="'+key+'"]'))btn.setAttribute('aria-pressed',false);
      }else{
        b.setAttribute('aria-pressed',toggle(a,+number));
        a.sort((x,y)=>x-y);
      }
      byId('chosen-'+key).textContent=names(a);
    }else return;
    dirty=true;preview();
  };
  return {open,cancel,link,summary,checklist,bind,moveControls};
})();
