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
  function clock(m){
    return new Date(m.id).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  }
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
    const list=rows.flatMap(m=>entries(m,singleMockSubjKey));
    const count=list.filter(e=>!e.done).length;
    byId('bookHint').textContent=list.length ? (count?'К повторению · '+count:'Всё решено повторно') :
      rows.length?'Отметить задания и причины':'Добавь первый пробник';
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
    byId('bookPeriod').textContent=periodDays?periodDays+' дней':'Всё время';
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
    const empty=!rows.length?(periodDays?'За этот период нет пробников.':'Сначала сохрани пробник по этому предмету.') :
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
    const available=rows.some(m=>allSlots(m,key).length);
    const practice=byId('practiceStart');
    practice.hidden=solved || !visible.length;
    add.disabled=!!rows.length && !available;
    add.hidden=add.disabled && !practice.hidden;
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
  function toggle(entry){
    const {m,slot,reason,note,done}=entry;
    const record=findRecord(m);
    if(!record||record.mistakes?.[slot]?.updated!==entry.updated){renderBook();return false}
    write(record,slot,{reason,note,done:!done});
    changed('Задание № '+entry.n+(done?' возвращено к повторению':' решено повторно'));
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
    editor.record=editor.records[editor.rows.indexOf(m)];
    editor.before=JSON.stringify(editor.record?.mistakes);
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
    editor={key,rows,entry,records:rows.map(findRecord)};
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
    const {key,record,before,picked,entry}=editor;
    if(!picked.size)return;
    // A cloud restore can replace this mock while the editor is open.
    if(!record || findRecord(currentAttempt())!==record || key!==singleMockSubjKey ||
      JSON.stringify(record.mistakes)!==before){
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
    byId('bookScope').onclick=()=>{scoped='';showTab(false)};
    byId('bookPending').onclick=()=>showTab(false);
    byId('bookDone').onclick=()=>showTab(true);
    byId('bookReason').onchange=()=>{byId('bookNumber').value='';renderBook()};
    byId('bookNumber').onchange=renderBook;
    byId('bookRows').onclick=e=>{
      const button=e.target.closest('button');
      if(!button)return;
      if(button.hasAttribute('data-review-edit'))edit(visible[button.dataset.reviewEdit]);
      if(button.hasAttribute('data-review-toggle'))toggle(visible[button.dataset.reviewToggle]);
    };
    byId('newMistake').onclick=()=>{
      if(subjectRows().length)return edit();
      byId('mistakeBook').close();
      quickMock(singleMockSubjKey,true);
    };
    byId('mistakeAttempt').onchange=pickAttempt;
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
  return {init,refresh,label,open,launch,valid,cancel,clock};
})();
