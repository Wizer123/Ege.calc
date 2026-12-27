// A task belongs to a particular subject in a particular saved attempt.
// Scores, task points and the calculator stay unchanged during review.
const errorBook=(()=>{
  const reasons={
    attention:'Невнимательность', code:'Ошибка в коде', calculation:'Ошибка в расчёте',
    topic:'Не знаю тему', time:'Не хватило времени', other:'Другое'
  };
  const isObject=o=>o && typeof o==='object' && !Array.isArray(o);
  function valid(m,full){
    if(!isObject(m))return false;
    if(m.mistakes===undefined)return true;
    if(!isObject(m.mistakes))return false;
    return Object.entries(m.mistakes).every(([slot,item])=>{
      if(!/^[a-z]+\.[1-9]\d?$/.test(slot) || !isObject(item) ||
        !Number.isSafeInteger(item.updated) || item.updated<0)return false;
      const [subject,num]=slot.split('.');
      if(!Object.hasOwn(SUBJECTS,subject) || +num>SUBJECTS[subject].tasks.length ||
        (full?!isObject(m.scores)||!Object.hasOwn(m.scores,subject):m.s!==subject))return false;
      if(item.deleted===true)return Object.keys(item).length===2;
      return typeof item.reason==='string' && Object.hasOwn(reasons,item.reason) &&
        typeof item.note==='string' && item.note.length<=180 && typeof item.done==='boolean' &&
        Object.keys(item).length===4;
    });
  }
  const ref=m=>(m.full?'f':'s')+m.id;
  function entries(m,key){
    return Object.entries(m.mistakes||{}).filter(([slot,e])=>slot.startsWith(key+'.')&&!e.deleted)
      .map(([slot,e])=>({m,slot,n:Number(slot.split('.')[1]),...e}))
      .sort((a,b)=>a.n-b.n);
  }
  function label(m,key){
    const total=entries(m,key).length;
    return total?'Журнал · '+total:'Разобрать';
  }
  const findRecord=m=>(m.full?state.fullMocks:state.singleMocks).find(row=>row.id===m.id);
  // Keep deletions as small, text-free markers when combining two backups.
  function write(record,slot,data){
    record.mistakes ||= {};
    const updated=Math.max(Date.now(),(record.mistakes[slot]?.updated||0)+1);
    record.mistakes[slot]={...data,updated};
  }
  function subjectRows(){
    return inPeriod(subjectHistory(state,singleMockSubjKey)).reverse();
  }
  // Show seconds only where minute precision would make attempts indistinguishable.
  const times=new Map();
  const minuteLabel=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'});
  function indexTimes(rows){
    times.clear();
    const groups=new Map();
    for(const m of rows){
      const instant=new Date(m.id);
      if(!Number.isFinite(instant.getTime()))continue;
      const key=m.d+' '+minuteLabel.format(instant);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(m);
    }
    for(const group of groups.values()){
      group.forEach((m,i)=>{
        const date=new Date(m.id);
        let time=minuteLabel.format(date);
        if(group.length>1){
          time+=':'+String(date.getSeconds()).padStart(2,'0');
          const same=other=>other && new Date(other.id).getSeconds()===date.getSeconds();
          if(same(group[i-1])||same(group[i+1]))time+=' · '+(i+1);
        }
        times.set(ref(m),time);
      });
    }
  }
  function clock(m){return times.get(ref(m))||'—'}
  function stamp(m){
    return m.d+' · '+clock(m)+' · '+m.v+' б.'+(m.full?' · Из суммы':'');
  }
  function pointLabel(m,key,n){
    return m.points?m.points[n-1]+' из '+SUBJECTS[key].tasks[n-1]+' перв.':'';
  }
  function allSlots(m,key){
    return SUBJECTS[key].tasks.flatMap((max,i)=>{
      const item=m.mistakes?.[key+'.'+(i+1)];
      return (item && !item.deleted) || (m.points && m.points[i]>=max)?[]:[i+1];
    });
  }
  let solved=false, scoped='', visible=[], editor;
  function refresh(rows){
    indexTimes(rows);
    const list=rows.flatMap(m=>entries(m,singleMockSubjKey));
    const count=list.filter(e=>!e.done).length;
    byId('bookHint').textContent=list.length ? (count?'К повторению · '+count:'Всё решено повторно') :
      !rows.length?'Добавь первый пробник':rows.some(m=>allSlots(m,singleMockSubjKey).length)?
        'Отметить задания и причины':'Все задания на максимум';
    if(byId('mistakeBook').open)renderBook();
  }
  function setFilter(control,options){
    const old=control.value;
    control.replaceChildren(...options);
    if(options.some(o=>o.value===old))control.value=old;
  }
  function clearFilters(){
    byId('bookReason').value=byId('bookNumber').value='';
  }
  function renderBook(){
    const key=singleMockSubjKey, all=subjectRows();
    if(scoped && !all.some(m=>ref(m)===scoped))scoped='';
    const rows=scoped?all.filter(m=>ref(m)===scoped):all;
    const list=rows.flatMap(m=>entries(m,key)), done=list.filter(e=>e.done).length;
    const pending=list.length-done;
    byId('bookSubject').value=key;
    byId('bookPeriod').value=String(periodDays);
    byId('bookScope').hidden=!scoped;
    byId('bookScope').textContent=scoped?stamp(rows[0])+'  ×':'';
    byId('bookProgress').textContent='Решено повторно';
    byId('bookProgress').closest('.bookStats').hidden=!list.length;
    byId('bookPending').parentElement.hidden=!list.length;
    byId('bookRatio').textContent=done+' из '+list.length;
    byId('bookBar').max=list.length||1;
    byId('bookBar').value=done;
    byId('bookPending').setAttribute('aria-pressed',String(!solved));
    byId('bookDone').setAttribute('aria-pressed',String(solved));
    byId('bookPending').textContent='Повторить · '+pending;
    byId('bookDone').textContent='Решено · '+done;
    const active=list.filter(e=>e.done===solved);
    const reason=byId('bookReason'), number=byId('bookNumber');
    const counts=new Map(), numbers=new Map();
    for(const e of active)counts.set(e.reason,(counts.get(e.reason)||0)+1);
    setFilter(reason,[new Option('Все причины',''),...Array.from(counts,([r,count])=>new Option(reasons[r]+' · '+count,r))]);
    const group=active.filter(e=>!reason.value||e.reason===reason.value);
    for(const e of group)numbers.set(e.n,(numbers.get(e.n)||0)+1);
    setFilter(number,[new Option('Все номера',''),...[...numbers.keys()].sort((a,b)=>a-b).map(n=>new Option('№ '+n+' · '+numbers.get(n),n))]);
    byId('bookFilters').hidden=active.length<2;
    visible=group.filter(e=>!number.value||e.n===Number(number.value));
    const available=rows.some(m=>allSlots(m,key).length);
    const empty=!rows.length?(periodDays?'За этот период нет пробников.':'Сначала сохрани пробник по этому предмету.') :
      !list.length && !available?'Все задания выполнены на максимум. Потерь баллов нет.':
      !list.length?'Отметь номера, которые хочешь решить ещё раз.':
      solved?'Здесь появятся задания, которые ты решил заново.':'Все отмеченные задания решены повторно.';
    byId('bookRows').innerHTML=visible.map((e,i)=>{
      const detail=pointLabel(e.m,key,e.n);
      return `<article class="bookRow">
        <button data-review-edit="${i}" aria-label="Изменить запись о задании ${e.n}">
          <span class="bookBadge">${e.n}</span>
          <span><b>${reasons[e.reason]}</b><small>${safe(stamp(e.m))}</small></span>
          ${glyph('next')}
        </button>
        ${e.note?'<div class="bookNote">'+safe(e.note)+'</div>':''}
        <footer><small>${detail}</small><button data-review-toggle="${i}">${solved?'↶ Вернуть':'✓ Решил заново'}</button></footer>
      </article>`;
    }).join('') || '<p class="bookEmpty">'+empty+'</p>';
    const add=byId('newMistake');
    const practice=byId('practiceStart');
    practice.hidden=solved || !visible.length;
    add.disabled=!!rows.length && !available;
    add.hidden=add.disabled && (!practice.hidden || !list.length);
    add.textContent=!rows.length?'＋ Добавить пробник':available?(practice.hidden?'＋ Добавить ошибку':'＋ Ошибка'):'Нет заданий для добавления';
  }
  function open(attempt){
    const key=singleMockSubjKey;
    scoped=attempt?ref(attempt):'';
    const list=(attempt?[attempt]:subjectRows()).flatMap(m=>entries(m,key));
    solved=!!list.length && list.every(e=>e.done);
    clearFilters();
    byId('bookMessage').textContent='';
    renderBook();
    const book=byId('mistakeBook');
    if(!book.open)book.showModal();
    byId('bookScroll').scrollTop=0;
    if(attempt && !list.length && allSlots(attempt,key).length)edit();
  }
  function showTab(done){
    solved=done;
    clearFilters();
    byId('bookMessage').textContent='';
    renderBook();
  }
  function changed(message){
    saveState();
    renderSingleMocks();
    byId('bookMessage').textContent=message;
  }
  function sameEntry(a,b){
    return a?.updated===b?.updated && a?.deleted===b?.deleted &&
      a?.note===b?.note && a?.reason===b?.reason && a?.done===b?.done;
  }
  function toggle(entry,offerUndo=false){
    const {m,slot,reason,note,done}=entry;
    const record=findRecord(m);
    if(!record || !sameEntry(record.mistakes?.[slot],entry)){
      renderBook();
      byId('bookMessage').textContent='Эта запись изменилась. Проверь её ещё раз.';
      return false;
    }
    write(record,slot,{reason,note,done:!done});
    changed('№ '+entry.n+(done?' · к повторению':' · решено'));
    if(offerUndo){
      const after={...entry,...record.mistakes[slot]};
      const undo=document.createElement('button');
      undo.textContent='Отменить';
      undo.id='undoReview';
      undo.onclick=()=>toggle(after);
      byId('bookMessage').append(undo);
    }
    return true;
  }

  // Freeze the filtered list for one pass. A skipped task remains open.
  let practice;
  function startPractice(){
    if(solved || !visible.length)return;
    practice={key:singleMockSubjKey,queue:visible.slice(),index:0,completed:0};
    renderPractice();
    byId('practiceBook').showModal();
  }
  function renderPractice(){
    const {key,queue,index,completed}=practice;
    const entry=queue[index], box=byId('practiceContent');
    byId('practiceReveal').hidden=!entry;
    byId('practiceFinish').hidden=!!entry;
    byId('practiceDecide').hidden=true;
    if(entry){
      box.innerHTML=`<p>${safe(SUBJECTS[key].name)} · ${index+1} из ${queue.length}</p>
        <div class="practiceCard"><strong>№ ${entry.n}</strong><span>${safe(stamp(entry.m))}</span></div>
        <p id="practiceHint">Открой исходный пробник и реши это задание. Затем сверься со своей записью.</p>`;
    }else{
      box.innerHTML=`<div class="practiceCard"><strong>${completed} из ${queue.length}</strong>
        <span>Решено повторно</span></div><p>Осталось в этой подборке · ${queue.length-completed}</p>`;
    }
    byId('practiceBook').scrollTop=0;
  }
  function revealEntry(){
    const entry=practice.queue[practice.index];
    if(!entry)return;
    byId('practiceHint').remove();
    const box=byId('practiceContent');
    const cause=document.createElement('b');
    cause.textContent=reasons[entry.reason];
    box.append(cause);
    if(entry.note){
      const note=document.createElement('div');
      note.className='bookNote';
      note.textContent=entry.note;
      box.append(note);
    }
    byId('practiceReveal').hidden=true;
    byId('practiceDecide').hidden=false;
    byId('practiceSolved').focus({preventScroll:true});
  }
  function nextPractice(success){
    const entry=practice.queue[practice.index];
    if(!entry || byId('practiceDecide').hidden)return;
    if(success){
      if(singleMockSubjKey!==practice.key || !toggle(entry)){
        byId('practiceBook').close();
        byId('bookMessage').textContent='Пробник изменился. Открой самопроверку заново.';
        return;
      }
      practice.completed++;
    }
    practice.index++;
    renderPractice();
    byId(practice.index===practice.queue.length?'practiceFinish':'practiceReveal').focus({preventScroll:true});
  }

  function currentAttempt(){
    return editor.rows.find(m=>ref(m)===byId('mistakeAttempt').value);
  }
  function updateChoices(){
    const picked=editor.picked;
    byId('mistakeTasks').querySelectorAll('button').forEach(b=>{
      b.setAttribute('aria-pressed',String(picked.has(Number(b.dataset.num))));
    });
    const games=byId('pickGames');
    games.setAttribute('aria-pressed',String(editor.games.every(n=>picked.has(n))));
    byId('saveMistake').disabled=!picked.size;
    byId('saveMistake').textContent=editor.entry?'Сохранить':picked.size?'Добавить · '+picked.size:'Выбери задание';
  }
  function pickAttempt(){
    const m=currentAttempt(), key=editor.key, entry=editor.entry;
    const slots=entry?[entry.n]:allSlots(m,key);
    editor.attempt=ref(m);
    editor.before=m.mistakes;
    editor.picked=new Set(entry?[entry.n]:[]);
    editor.games=key==='inf'&&!entry?slots.filter(n=>n>=19 && n<=21):[];
    byId('pickGames').hidden=editor.games.length<2;
    byId('pickGames').textContent='№ '+editor.games.join(', ');
    byId('taskHint').textContent=entry?pointLabel(m,key,entry.n):m.points?
      'Только задания с потерями. Под номером — первичные баллы.':
      'У работы нет разбивки. Выбери один или несколько номеров.';
    byId('mistakeTasks').innerHTML=entry?'':slots.map(n=>{
      const title=SUBJECTS[key].taskLabels?.[n]||'Задание '+n;
      const detail=pointLabel(m,key,n);
      return `<button type="button" data-num="${n}" aria-label="${safe(title+' '+detail)}">${n}${
        m.points?'<small>'+m.points[n-1]+'/'+SUBJECTS[key].tasks[n-1]+'</small>':''}</button>`;
    }).join('');
    byId('mistakeWarning').textContent='';
    updateChoices();
  }
  function edit(entry){
    const key=singleMockSubjKey;
    const rows=entry?[entry.m]:subjectRows().filter(m=>(!scoped||ref(m)===scoped) && allSlots(m,key).length);
    if(!rows.length)return;
    // Snapshot the draft's inputs only. Sync may replace every object, including unchanged attempts.
    editor={key,entry,rows:rows.map(({id,full,d,v,points,mistakes})=>({
      id,full,d,v,points:points?.slice(),
      mistakes:Object.fromEntries(Object.entries(mistakes||{}).filter(([slot])=>slot.startsWith(key+'.'))
        .map(([slot,item])=>[slot,{...item}]))
    }))};
    byId('mistakeTitle').textContent=entry?'Задание № '+entry.n:'Новая ошибка';
    byId('attemptLabel').firstChild.textContent=SUBJECTS[key].name+' · пробник';
    const picker=byId('mistakeAttempt');
    picker.replaceChildren(...rows.map((m,i)=>new Option(stamp(m)+(rows.length>1?' · №'+(rows.length-i):''),ref(m))));
    picker.disabled=rows.length===1;
    byId('mistakeReason').replaceChildren(new Option('Выбери причину',''),
      ...Object.entries(reasons).filter(([r])=>r!=='code'||key==='inf'||entry?.reason===r).map(([r,label])=>new Option(label,r)));
    byId('mistakeReason').value=entry?.reason||'';
    byId('mistakeNote').value=entry?.note||'';
    byId('removeMistake').hidden=!entry;
    byId('taskPicker').hidden=!!entry;
    pickAttempt();
    byId('mistakeEditor').showModal();
    byId('mistakeEditor').scrollTop=0;
  }
  function cancel(){
    const {entry,picked}=editor;
    const dirty=(!entry && picked.size) || byId('mistakeNote').value!==(entry?.note||'') ||
      byId('mistakeReason').value!==(entry?.reason||'');
    if(!dirty || confirm('Закрыть без сохранения записи?'))byId('mistakeEditor').close();
  }
  function commit(remove=false){
    const {key,before,picked,entry}=editor;
    if(!picked.size)return;
    // Re-resolve the current record and check the entire selection before any writes.
    const m=currentAttempt(), record=findRecord(m);
    const score=m.full?record?.scores?.[key]:record?.s===key?record.v:null;
    if(!record || key!==singleMockSubjKey || score!==m.v || record.d!==m.d ||
      JSON.stringify(m.points)!==JSON.stringify(record.points) || [...picked].some(n=>{
        const slot=key+'.'+n;
        return !sameEntry(before?.[slot],record.mistakes?.[slot]);
      })){
      byId('mistakeWarning').textContent='Пробник изменился на другом устройстве. Скопируй заметку и открой работу заново.';
      return;
    }
    if(remove && (!entry || !confirm('Удалить эту запись из журнала? Балл пробника сохранится.')))return;
    const reason=byId('mistakeReason').value, note=byId('mistakeNote').value.trim();
    if(!remove && (!Object.hasOwn(reasons,reason)||note.length>180))return;
    for(const n of picked)write(record,key+'.'+n,remove?{deleted:true}:{reason,note,done:entry?.done||false});
    if(!entry)solved=false;
    clearFilters();
    byId('mistakeEditor').close();
    changed(remove?'Запись удалена':entry?'Изменения сохранены':'Добавлено заданий · '+picked.size);
    byId('bookScroll').scrollTop=0;
  }
  function launch(){
    const candidates=Object.keys(SUBJECTS).flatMap(key=>
      subjectHistory(state,key).map(m=>({key,m,items:entries(m,key)}))).sort((a,b)=>b.m.id-a.m.id);
    const recent=candidates.find(r=>r.items.some(e=>!e.done))||candidates.find(r=>r.items.length)||candidates[0];
    setMockMode('single');
    choosePeriod(0);
    if(recent)selectSingleMockSubj(recent.key);
    open();
  }
  function init(){
    byId('openBook').onclick=()=>open();
    byId('practiceStart').onclick=startPractice;
    byId('practiceReveal').onclick=revealEntry;
    byId('practiceSolved').onclick=()=>nextPractice(true);
    byId('practiceLater').onclick=()=>nextPractice(false);
    byId('practiceFinish').onclick=byId('leavePractice').onclick=()=>byId('practiceBook').close();
    byId('practiceBook').onclose=()=>{if(!byId('practiceBook').open)practice=null};
    byId('closeBook').onclick=()=>byId('mistakeBook').close();
    byId('bookSubject').replaceChildren(...Object.entries(SUBJECTS).map(([key,s])=>new Option(s.name,key)));
    byId('bookSubject').onchange=e=>{
      scoped='';solved=false;clearFilters();byId('bookMessage').textContent='';
      selectSingleMockSubj(e.target.value);
    };
    byId('bookPeriod').onchange=e=>{
      scoped='';solved=false;clearFilters();
      byId('bookMessage').textContent='';
      choosePeriod(Number(e.target.value));
      byId('bookScroll').scrollTop=0;
    };
    byId('bookScope').onclick=()=>{scoped='';showTab(false)};
    byId('bookPending').onclick=()=>showTab(false);
    byId('bookDone').onclick=()=>showTab(true);
    byId('bookReason').onchange=byId('bookNumber').onchange=e=>{
      if(e.target.id==='bookReason')byId('bookNumber').value='';
      byId('bookMessage').textContent='';
      renderBook();
    };
    byId('bookRows').onclick=e=>{
      const button=e.target.closest('button');
      if(!button)return;
      if(button.hasAttribute('data-review-edit'))edit(visible[button.dataset.reviewEdit]);
      if(button.hasAttribute('data-review-toggle'))toggle(visible[button.dataset.reviewToggle],true);
    };
    byId('newMistake').onclick=()=>{
      if(subjectRows().length)return edit();
      byId('mistakeBook').close();
      quickMock(singleMockSubjKey,true);
    };
    byId('mistakeAttempt').onchange=e=>{
      if(editor.picked.size && !confirm('Сменить пробник? Выбранные номера сбросятся. Заметка и причина останутся.')){
        e.target.value=editor.attempt;
        return;
      }
      pickAttempt();
    };
    byId('mistakeTasks').onclick=e=>{
      const b=e.target.closest('[data-num]');
      if(!b)return;
      const n=Number(b.dataset.num), picked=editor.picked;
      if(picked.has(n))picked.delete(n);else picked.add(n);
      updateChoices();
    };
    byId('pickGames').onclick=()=>{
      const {games,picked}=editor;
      const all=games.every(n=>picked.has(n));
      games.forEach(n=>all?picked.delete(n):picked.add(n));
      updateChoices();
    };
    byId('mistakeForm').onsubmit=e=>{e.preventDefault();commit()};
    byId('removeMistake').onclick=()=>commit(true);
    byId('cancelMistake').onclick=cancel;
    byId('mistakeEditor').oncancel=e=>{e.preventDefault();cancel()};
    byId('mistakeEditor').onclose=()=>{if(!byId('mistakeEditor').open)editor=null};
  }
  return {init,refresh,label,open,launch,valid,cancel,clock,reasonText:key=>reasons[key]};
})();
