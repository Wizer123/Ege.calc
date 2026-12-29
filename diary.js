// Local calendar days use the same numbering as the study panel.
// A lesson's minutes belong to the whole session, never to each task row.
const diary=(()=>{
  const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  const obj=x=>!!x && typeof x==='object' && !Array.isArray(x);
  const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const text=(s,n)=>typeof s==='string'&&s.length<=n;
  const subject=s=>typeof s==='string'&&Object.hasOwn(SUBJECTS,s);
  const task=(s,n)=>subject(s)&&int(n,1,SUBJECTS[s].tasks.length);
  const validSlot=k=>{
    const [s,n]=k.split('.');
    return /^[a-z]+\.[1-9]\d?$/.test(k)&&task(s,+n);
  };
  function valid(st){
    return personalPlan.valid(st) && practice.valid(st) && ['lessons','weekTasks','taskNotes'].every(type=>{
      const data=st[type];
      if(data===undefined)return true;
      return obj(data)&&Object.entries(data).every(([id,r])=>{
        if(!(type==='taskNotes'?validSlot(id):uuid.test(id)) || !obj(r) ||
            !int(r.updated,1,Number.MAX_SAFE_INTEGER))return false;
        if(r.deleted===true)return Object.keys(r).length===2;
        if(type==='taskNotes')return text(r.note,1400)&&text(r.code,4000)&&Object.keys(r).length===3;
        if(!int(r.day,10957,47481)||!subject(r.s)||!text(r.note,500))return false;
        if(type==='weekTasks')return task(r.s,r.n)&&typeof r.done==='boolean'&&Object.keys(r).length===6;
        if(!int(r.minutes,1,1440)||!Array.isArray(r.rows)||!r.rows.length||Object.keys(r).length!==6)return false;
        const seen=new Set();
        for(const row of r.rows){
          if(!Array.isArray(row)||row.length!==3)return false;
          const [n,total,right]=row;
          if(!task(r.s,n)||seen.has(n)||!int(total,1,999)||!int(right,0,total))return false;
          seen.add(n);
        }
        return true;
      });
    });
  }
  const all=type=>Object.entries(state[type]||{}).filter(([,r])=>!r.deleted)
    .map(([id,r])=>({...r,id})).sort((a,b)=>b.day-a.day||b.updated-a.updated);
  const lessons=()=>all('lessons');
  function stats(list,number){
    let total=0,right=0,minutes=0;
    for(const item of list){
      minutes+=item.minutes;
      for(const [n,count,correct] of item.rows)if(!number||n===number){total+=count;right+=correct}
    }
    return {total,right,minutes,percent:total?Math.round(100*right/total)+'%':'—'};
  }
  const duration=m=>m<60?m+' мин':Math.floor(m/60)+' ч'+(m%60?' '+m%60+' мин':'');
  const dayDate=d=>new Date(d*dayMs);
  const iso=d=>dayDate(d).toISOString().slice(0,10);
  const date=(d,format={day:'numeric',month:'short'})=>dayDate(d).toLocaleDateString('ru-RU',{timeZone:'UTC',...format}).replace(/\sг\.$/,'').replace(/\.$/,'');
  const week=d=>d-(d+3)%7;
  const names=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const days=(start,size)=>Array.from({length:size},(_,i)=>start+i);
  const selected=(a,b)=>a===b?' selected':'';
  const subjectOptions=k=>[...new Set([...state.selected,...Object.keys(SUBJECTS)])]
    .map(s=>`<option value="${s}"${selected(k,s)}>${SUBJECTS[s].name}</option>`).join('');
  const numbers=(s,n)=>SUBJECTS[s].tasks.map((_,i)=>`<option value="${i+1}"${selected(n,i+1)}>№ ${i+1}</option>`).join('');
  const hub=()=>byId('diaryHub'),editor=()=>byId('diaryEdit');
  let tab,day,filter,slot,edit,shown,visibleLimit;
  function home(){
    const today=studyToday();
    const todayTasks=personalPlan.build(today).filter(r=>!r.done);
    const history=lessons(),first=monthStart(today);
    const m=stats(history.filter(r=>r.day===today)).minutes;
    const active=new Set(history.filter(r=>r.day>=first&&r.day<=today).map(r=>r.day)).size;
    return `<button class="prepRow" id="openDiary">${glyph('book')}<span>Дневник занятий</span><b>${m?duration(m)+' сегодня':'Добавить'}</b>${glyph('next')}</button>
      <button class="prepRow" id="openWeek">${glyph('date')}<span>План недели</span><b>${todayTasks.length?'Сегодня · '+todayTasks.length:'Открыть'}</b>${glyph('next')}</button>
      <button class="prepRow" id="openActivity">${glyph('chart')}<span>Активность</span><b>${active?active+' дн. за месяц':'Календарь'}</b>${glyph('next')}</button>${practice.home()}`;
  }
  function taskSummary(s,n){
    const list=lessons().filter(r=>r.s===s&&r.rows.some(x=>x[0]===n));
    const a=stats(list,n);
    return `<button class="prepRow taskLog" id="taskDiary">${glyph('book')}Практика и заметки<b>${a.total?a.right+' из '+a.total+' · '+a.percent:'Открыть'}</b>${glyph('next')}</button>`;
  }
  function open(view='log',s='',n=0,d=studyToday()){
    tab=view;filter=s;slot=n;day=d;visibleLimit=15;
    byId('diaryMessage').textContent='';
    if(!hub().open)hub().showModal();
    draw(true);
  }
  function summary(list,label){
    const {total,right,minutes,percent}=stats(list);
    return `<section class="dSummary"><div class="dFlex"><strong>${label}</strong><span>${duration(minutes)}</span></div>
      <div class="dResult"><b>${right}</b> из ${total} верно <strong>${percent}</strong></div>
      <progress aria-label="Доля правильных решений" max="${total||1}" value="${right}"></progress></section>`;
  }
  function entry(r,n){
    const rows=r.rows.filter(row=>!n||row[0]===n);
    return `<button class="dEntry" data-lesson="${r.id}"><span class="dFlex"><strong>${n?date(r.day):SUBJECTS[r.s].name}</strong>
      <small>${n?'':duration(r.minutes)} ${glyph('next')}</small></span>
      <span class="dRows">${rows.map(([num,t,c])=>`<span>№ ${num} <b>${c}/${t}</b></span>`).join('')}</span>
      ${r.note?`<span class="dExcerpt">${safe(r.note)}</span>`:''}</button>`;
  }
  const addButton=(label,action)=>`<button class="dPrimary" data-action="${action}">${glyph('plus')}${label}</button>`;
  function logView(list){
    const start=week(studyToday());
    const current=list.filter(r=>r.day>=start&&r.day<=studyToday());
    let prev;
    return summary(current,'За эту неделю')+addButton('Записать занятие','new')+pythonTemplates.link(filter)+practice.shortcuts(filter)+
      (list.length?list.slice(0,visibleLimit).map(r=>{
        const title=r.day===prev?'':`<h3>${r.day===studyToday()?'Сегодня · ':''}${date(r.day,{day:'numeric',month:'long',year:'numeric'})}</h3>`;
        prev=r.day;
        return title+entry(r);
      }).join('')+more(list):'<p class="dHint">Запиши время и результаты по номерам. Они появятся в карте заданий.</p>');
  }
  const more=list=>list.length>visibleLimit?'<button class="dAction" data-action="more">Показать ещё</button>':'';
  function taskView(list){
    const key=filter+'.'+slot;
    const notes=state.taskNotes?.[key];
    const errors=subjectHistory(state,filter).filter(m=>m.mistakes?.[key]&&!m.mistakes[key].deleted).reverse();
    const relevant=list.filter(r=>r.rows.some(row=>row[0]===slot));
    const {total,right,percent}=stats(relevant,slot);
    return `<div class="dSummary"><strong>${SUBJECTS[filter].name} · № ${slot}</strong>
      <div class="dResult"><b>${right}</b> из ${total} верно <strong>${percent}</strong></div>
      <small>${total?'Последнее занятие · '+date(relevant[0].day,{day:'numeric',month:'long',year:'numeric'}):'Занятий пока нет'}</small></div>
      ${addButton('Записать занятие','new')}
      ${practice.shortcuts(filter,slot)}
      ${pythonTemplates.link(filter,slot)}
      <div class="dFlex"><h3>Мои заметки</h3><button class="dLink" data-action="notes">${notes&&!notes.deleted?'Изменить':'Добавить'}</button></div>
      ${notes?.note?`<p class="dNote">${safe(notes.note)}</p>`:''}
      ${notes?.code?`<pre tabindex="0"><code>${safe(notes.code)}</code></pre>`:''}
      ${!notes||notes.deleted?'<small>Здесь можно сохранить объяснение и шаблон кода.</small>':''}
      <h3>Ошибки в пробниках · ${errors.length}</h3>
      ${errors.map(m=>{
        const e=m.mistakes[key];
        return `<div class="dError"><div class="dFlex"><b>${errorBook.reasonText(e.reason)}</b><small>${date(localDay(m.id))}</small></div>
          ${e.note?`<p class="dNote">${safe(e.note)}</p>`:''}<small>${e.done?'Решено повторно':'К повторению'}</small></div>`;
      }).join('')||'<small>В журнале нет ошибок по этому номеру.</small>'}
      <h3>Практика · ${relevant.length}</h3>${relevant.slice(0,visibleLimit).map(r=>entry(r,slot)).join('')}${more(relevant)}`;
  }
  function nav(label,disable){
    return `<div class="dNav"><button aria-label="Назад по календарю" data-shift="-1">‹</button><b>${label}</b>
      <button aria-label="Вперёд по календарю" data-shift="1" ${disable?'disabled':''}>›</button></div>`;
  }
  function weekView(){
    const start=week(day),today=studyToday();
    const list=[...shown.values()].filter(t=>!filter||filter===t.s);
    const done=list.filter(r=>r.done).length;
    const weekDays=days(start,7);
    const split=Math.max(0,weekDays.indexOf(today));
    const row=d=>{
      const i=d-start;
      const rows=list.filter(t=>t.day===d);
      const rule=personalPlan.rule(d),why=personalPlan.reason(d,rule),m=personalPlan.minutes(rows);
      const dayInfo=[why,m?duration(m):''].filter(Boolean).join(' · ');
      return `<section class="dDay" ${d===today?`aria-current="date"`:``}><button class="dNewDay" data-plan-day="${d}" aria-label="Добавить задание на ${date(d)}">
          <b>${names[i]}, ${date(d)}${d===today?' · сегодня':''}${dayInfo?'<small class="dayInfo">'+dayInfo+'</small>':''}</b>${glyph('plus')}</button>
          ${rows.map(r=>`<div class="dPlan">
            <button class="dCheck" aria-label="Выполнено, ${SUBJECTS[r.s].name} № ${r.n}" aria-pressed="${r.done}" data-check="${r.id}" ${r.day>today?'disabled':''}><span>${r.done?'✓':''}</span></button>
            <button data-plan="${r.id}"><span><b>${SUBJECTS[r.s].name} · № ${r.n}</b>${r.minutes?`<small> · ${duration(r.minutes)}</small>`:''}${r.note?`<span class="dExcerpt">${safe(r.note)}</span>`:''}</span>${glyph('next')}</button></div>`).join('')}</section>`
    };
    return planUI.link()+nav(date(start)+' – '+date(start+6)+' '+dayDate(start+6).getUTCFullYear())+
      `${practice.goals(start,filter)}
      <div class="dFlex"><small>Выполнено · ${done} из ${list.length}</small><button class="dLink" data-action="today">Сегодня</button></div>
      ${weekDays.slice(split).map(row).join('')}
      ${split?`<details id="dEarlier" ${byId('dEarlier')?.open?'open':''}><summary>Прошедшие дни · ${split}</summary>${weekDays.slice(0,split).map(row).join('')}</details>`:''}
      <small>Нажми «+», чтобы добавить задание. Открой запись, чтобы изменить дату. Отметить выполнение можно со дня занятия.</small>`;
  }
  function monthStart(d,offset=0){
    const dt=dayDate(d);
    return Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+offset,1)/dayMs;
  }
  function monthView(list){
    const first=monthStart(day),end=monthStart(day,1),today=studyToday();
    const month=list.filter(r=>r.day>=first&&r.day<end&&r.day<=today);
    const minutes=new Map();
    for(const r of month)minutes.set(r.day,(minutes.get(r.day)||0)+r.minutes);
    const picked=month.filter(r=>r.day===day);
    return nav(date(day,{month:'long',year:'numeric'}),end>today)+
      `<div class="dCalendar">${names.map(n=>`<span>${n}</span>`).join('')}
       ${days(first,end-first).map(d=>{
          const m=minutes.get(d)||0;
          return `<button aria-label="${date(d)}, ${duration(m)}" aria-pressed="${day===d}" data-date="${d}" data-heat31="${m>=90?4:m>=60?3:m>=30?2:m?1:0}" ${d===first?'style="grid-column:'+((d+3)%7+1)+'"':''} ${d>today?'disabled':''}>${dayDate(d).getUTCDate()}</button>`;
       }).join('')}</div>
       <div class="dKey">${['1–29','30–59','60–89','90+ мин'].map((x,i)=>`<span><i data-heat31="${i+1}"></i>${x}</span>`).join('')}</div>
       ${summary(month,'Дней с занятиями · '+minutes.size)}
       ${activityStreaks(filter,today)}
       <small>Серии за всё время учитывают занятия и выполненные пункты плана.</small>
       <div class="dFlex"><h3>${date(day,{day:'numeric',month:'long'})}</h3><button class="dLink" data-action="daylog">+ Занятие</button></div>
       ${picked.map(r=>entry(r)).join('')||'<small>Нет занятий за этот день.</small>'}`;
  }
  function draw(reset=false){
    if(!hub().open)return;
    const list=lessons().filter(r=>!filter||r.s===filter);
    byId('diaryTitle').textContent=slot?'Задание № '+slot:'Мои занятия';
    byId('diarySwitch').hidden=!!slot;
    byId('diaryFilter').innerHTML='<option value="">Все предметы</option>'+subjectOptions(filter);
    for(const b of hub().querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===tab);
    if(tab==='week'&&!slot)shown=new Map(personalPlan.range(week(day),7).map(r=>[r.id,r]));
    const content=slot?taskView(list):tab==='week'?weekView():tab==='month'?monthView(list):logView(list);
    byId('diaryBody').innerHTML=content;
    if(reset&&byId('dEarlier'))byId('dEarlier').open=day<studyToday();
    byId('dReports').hidden=!!slot||tab!=='log';
    if(reset)byId('diaryScroll').scrollTop=0;
  }
  const form=()=>byId('diaryForm');
  const input=(name)=>form().elements.namedItem(name);
  const field=(title,html)=>`<label>${title}${html}</label>`;
  function addRow(s,n,t='',c=''){
    byId('dLines').insertAdjacentHTML('beforeend',`<div class="dLine">
      ${field('Задание',`<select name="num">${numbers(s,n)}</select>`)}
      ${field('Решено',`<input name="count" required type="number" inputmode="numeric" min="1" max="999" value="${t}">`)}
      ${field('Верно',`<input name="right" required type="number" inputmode="numeric" min="0" max="999" value="${c}">`)}
      <button type="button" aria-label="Убрать номер" data-remove-row>×</button></div>`);
  }
  function editTask(row,d=studyToday()){
    const timed=!!row?.minutes||personalPlan.rule(d)?.active;
    startEdit(timed?'planItems':'weekTasks',row?.id,d,row);
  }
  function startEdit(type,id,d=studyToday(),row){
    const old=state[type]?.[id],r=row||(old&&!old.deleted?old:null);
    const fromWeek=hub().open && tab==='week';
    const timed=type==='planItems',note=type==='taskNotes',plan=type==='weekTasks'||timed;
    const s=r?.s||(plan&&!fromWeek?'':filter)||focusKey||state.selected[0];
    edit={type,id,stamp:old?.updated,dirty:false,row,fromWeek,day:d,rule:personalPlan.rule(d)?.updated};
    byId('dEditTitle').textContent=note?'Заметки · № '+slot:plan?(r?'Изменить занятие':'Добавить в план'):r?'Изменить занятие':'Новое занятие';
    byId('dFields').innerHTML=(note?'':field('Предмет',`<select name="subject">${subjectOptions(s)}</select>`)+
      `<div class="dPair">${field('Дата',`<span class="dDate"><input type="date" required name="date" lang="ru" min="2000-01-01" max="${plan?'2099-12-31':iso(studyToday())}" value="${iso(r?.day??d)}"><span aria-hidden="true"><span id="dDateLabel">${iso(r?.day??d).split('-').reverse().join('.')}</span>${glyph('date')}</span></span>`)}
      ${plan?field('Задание',`<select name="num">${numbers(s,r?.n||1)}</select>`):
        field('Время, мин',`<input type="number" inputmode="numeric" name="minutes" required min="1" max="1440" value="${r?.minutes??''}">`)}</div>`+
      (timed?field('Время, мин',`<input type="number" required name="minutes" inputmode="numeric" min="1" max="720" value="${r?.minutes??Math.min(30,personalPlan.rule(d)?.minutes||30)}">`)+
        '<div id="moveOptions"><button type="button" class="dLink" id="moveTomorrow">На завтра</button><button type="button" class="dLink" id="moveNext">Следующий учебный день</button></div><small id="dayWarning"></small>':'')+
      (plan?'':'<div id="dLines"></div><button type="button" id="dMoreRow" class="dAction">+ Ещё номер</button>'))+
      field(plan?'Что сделать':note?'Моя заметка':'Заметка (необязательно)',`<textarea name="note" maxlength="${note?1400:500}" rows="${note?4:2}">${safe(r?.note)}</textarea>`)+
      (note?field('Шаблон кода',`<textarea name="code" spellcheck="false" autocapitalize="off" rows="7" maxlength="4000">${safe(r?.code)}</textarea>`):'');
    if(type==='lessons')for(const row of r?.rows||[[slot||1]])addRow(s,...row);
    if(slot&&!note&&!plan)input('subject').disabled=true;
    if(timed)planUI.moveControls(d,r);
    byId('dDelete').hidden=!r;
    byId('dDelete').textContent=note?'Удалить заметки':plan?'Удалить задание':'Удалить занятие';
    byId('dProblem').textContent='';
    byId('dSave').textContent=plan&&r?'Сохранить изменения':'Сохранить';
    editor().showModal();
    byId('dEditScroll').scrollTop=0;
  }
  function persist(type,id,data,stamp){
    const old=state[type]?.[id];
    if(old?.updated!==stamp)return 'Запись изменилась на другом устройстве. Скопируй свои правки и открой запись заново.';
    if(storageBlocked || (miniLaunch&&!mini?.available))return 'Хранилище недоступно. Проверь настройки приложения.';
    const previous=type==='planItems'?personalPlan.record(id)?.updated:stamp;
    const next={...data,updated:Math.max(Date.now(),(previous||0)+1)};
    const before=state[type];
    const changes={...before,[id]:next};
    if(!valid({[type]:changes}))return 'Проверь дату, номера и значения.';
    const size=JSON.stringify({...state,[type]:changes}).length;
    if((syncCloud.connected()||miniLaunch)&&size>94500&&size>=JSON.stringify(state).length)
      return 'Недостаточно места в облаке. Сохрани резервную копию и сократи заметки.';
    state[type]=changes;
    saveState();
    if(!miniLaunch&&!byId('storageNotice').hidden){
      if(before)state[type]=before;else delete state[type];
      return 'Не удалось записать данные. Проверь свободное место.';
    }
    renderDashboard();renderCalendar();
    if(['planRules','planItems','weekTasks'].includes(type)){renderStudy();appTools.refresh()}
    return '';
  }
  function commit(remove=false){
    const {type,stamp}=edit;
    const id=edit.id||crypto.randomUUID();
    const problem=byId('dProblem');
    const plan=type==='planItems'||type==='weekTasks';
    if(plan && (edit.row?.updated!==personalPlan.record(id)?.updated || edit.rule!==personalPlan.rule(edit.day)?.updated)){
      problem.textContent='План изменился. Открой задание заново.';
      return;
    }
    let item;
    if(remove){
      if(!confirm('Удалить запись? Это действие нельзя отменить.'))return;
      item={deleted:true};
    }else if(type==='taskNotes'){
      item={note:input('note').value.trim(),code:input('code').value};
      if(!item.note&&!item.code.trim()){problem.textContent='Добавь заметку или шаблон кода.';return}
    }else{
      item={day:Date.parse(input('date').value)/dayMs,s:input('subject').value,note:input('note').value.trim()};
      if(plan){
        if(type==='planItems')item.minutes=+input('minutes').value;
        item.n=+input('num').value;
        item.done=!!edit.row?.done&&item.day<=studyToday();
      }else{
        item.minutes=+input('minutes').value;
        item.rows=[];
        for(const line of form().querySelectorAll('.dLine')){
          const [num,count,right]=line.querySelectorAll('select,input');
          if(+right.value>+count.value){right.setCustomValidity('Верных решений больше, чем решённых задач.');right.reportValidity();return}
          if(item.rows.some(row=>row[0]===+num.value)){num.setCustomValidity('Этот номер уже есть. Сложи результаты в одной строке.');num.reportValidity();return}
          item.rows.push([+num.value,+count.value,+right.value]);
        }
      }
    }
    const reason=persist(type,id,item,stamp);
    if(reason){problem.textContent=reason;return}
    if(!remove&&type!=='taskNotes'&&(!plan||edit.fromWeek)){
      day=item.day;
      if(filter&&filter!==item.s)filter=item.s;
    }
    if(plan&&!edit.fromWeek){
      const msg=remove?'Задание убрано':item.day!==edit.day?'Занятие перенесено на '+date(item.day):'План сохранён';
      notifyUI(msg);
    }
    editor().close();edit=null;
    draw(true);
    byId('diaryMessage').textContent=remove?'Запись удалена':miniLaunch?'Обновлено в приложении':'Сохранено';
  }
  function toggleTask(row){
    if(!row || row.day>studyToday())return 'Пока рано отмечать это занятие.';
    const {id,updated,...data}=row;
    if(updated!==personalPlan.record(id)?.updated)return 'Задание изменилось. Открой план заново.';
    return persist(row.minutes?'planItems':'weekTasks',id,{...data,done:!row.done},updated);
  }
  function cancel(){
    if(!edit?.dirty||confirm('Закрыть без сохранения изменений?')){edit=null;editor().close()}
  }
  function init(){
    byId('diaryClose').onclick=()=>hub().close();
    byId('dEditClose').onclick=cancel;
    editor().oncancel=e=>{e.preventDefault();cancel()};
    byId('diaryFilter').onchange=e=>{filter=e.target.value;visibleLimit=15;draw()};
    byId('dDelete').onclick=()=>commit(true);
    form().onsubmit=e=>{e.preventDefault();commit()};
    form().oninput=e=>{
      if(e?.target.name==='date')byId('dDateLabel').textContent=e.target.value.split('-').reverse().join('.')||'Выбери дату';
      edit.dirty=true;
      byId('dProblem').textContent='';
      for(const f of form().querySelectorAll('.dLine select,.dLine input'))f.setCustomValidity('');
    };
    form().onchange=e=>{
      if(e.target.name!=='subject')return;
      for(const el of form().querySelectorAll('[name=num]'))el.innerHTML=numbers(e.target.value,+el.value);
    };
    form().onclick=e=>{
      if(e.target.name==='date'&&e.target.showPicker&&e.isTrusted){
        try{e.target.showPicker()}catch{} // Native control remains available in embedded browsers.
        return;
      }
      const remove=e.target.closest('[data-remove-row]');
      if(remove){remove.closest('.dLine').remove();form().oninput();return}
      if(e.target.id!=='dMoreRow')return;
      const s=input('subject').value;
      const used=Array.from(form().querySelectorAll('[name=num]'),el=>+el.value);
      const last=used.at(-1);
      const n=days(1,SUBJECTS[s].tasks.length).find(i=>i>last&&!used.includes(i))||
        days(1,SUBJECTS[s].tasks.length).find(i=>!used.includes(i));
      if(!n){byId('dProblem').textContent='Все номера уже добавлены.';return}
      addRow(s,n);form().oninput();
      form().querySelector('.dLine:last-child select').focus();
    };
    hub().onclick=e=>{
      const b=e.target.closest('button');
      if(!b||b.id==='diaryClose')return;
      const {action,view,shift,date:pick,planDay,plan,lesson,check}=b.dataset;
      byId('diaryMessage').textContent='';
      if(b.dataset.go)return;
      if(b.dataset.practice)return practice.open(b.dataset.practice,filter,slot,week(day));
      if(view){tab=view;day=studyToday();draw(true);return}
      if(lesson)return startEdit('lessons',lesson);
      if(plan)return editTask(shown.get(plan),shown.get(plan).day);
      if(planDay)return editTask(null,+planDay);
      if(action==='notes')return startEdit('taskNotes',filter+'.'+slot);
      if(action==='new'||action==='daylog')return startEdit('lessons',null,action==='daylog'?day:studyToday());
      if(check){
        const reason=toggleTask(shown.get(check));
        byId('diaryMessage').textContent=reason;
      }else if(shift){
        const next=tab==='month'?monthStart(day,+shift):day+7*Number(shift);
        if(next>=10957&&next<=47481)day=next;
      }else if(pick)day=+pick;
      else if(action==='today'){day=studyToday();draw(true);return}
      else if(action==='more')visibleLimit+=15;
      draw();
      if(shift&&byId('dEarlier'))byId('dEarlier').open=false;
      if(check)hub().querySelector(`[data-check="${check}"]`)?.focus({preventScroll:true});
      if(pick)hub().querySelector(`[data-date="${pick}"]`)?.focus({preventScroll:true});
      if(shift)hub().querySelector(`[data-shift="${shift}"]`)?.focus({preventScroll:true});
    };
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!editor().open)draw()});
  }
  return {persist,editTask,toggleTask,duration,stats,week,date,iso,subjectOptions,numbers,valid,init,home,open,draw,cancel,lessons,taskSummary};
})();
