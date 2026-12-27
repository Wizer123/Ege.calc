// Practice uses diary day numbers and the same per-record versioning as lessons.
const practice=(()=>{
  const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  const object=x=>x && typeof x==='object' && !Array.isArray(x);
  const integer=(n,max=47481)=>Number.isSafeInteger(n)&&n>0&&n<=max;
  const subject=s=>typeof s==='string'&&Object.hasOwn(SUBJECTS,s);
  const task=(s,n)=>subject(s)&&integer(n,SUBJECTS[s].tasks.length);
  function linkOK(value){
    if(value==='')return true;
    if(typeof value!=='string'||value.length>1200||!/^https?:\/\/[^\s\\]+$/i.test(value))return false;
    try{
      const u=new URL(value);
      return !!u.hostname&&!u.username&&!u.password;
    }catch{return false}
  }
  function valid(st){
    for(const group of ['cards','reviews','weekGoals']){
      const rows=st[group];
      if(rows===undefined)continue;
      if(!object(rows))return false;
      for(const [id,r] of Object.entries(rows)){
        if(!object(r)||!integer(r.updated,Number.MAX_SAFE_INTEGER))return false;
        const [s,num]=id.split('.'),n=Number(num);
        if(group==='cards'){
          if(!uuid.test(id))return false;
        }else if(!subject(s)||id!==s+'.'+n||!integer(n)||
          (group==='reviews'?!task(s,n):n<10953||(n+3)%7!==0))return false;
        const count=Object.keys(r).length;
        if(r.deleted===true){if(count!==2)return false;continue}
        if(group==='weekGoals'){
          if(count!==2||!integer(r.target,9999))return false;
        }else if(group==='reviews'){
          if(count!==4||!integer(r.day)||r.day<10957||typeof r.done!=='boolean'||typeof r.alert!=='boolean')return false;
        }else{
          const text=(v,max)=>typeof v==='string'&&v.length<=max;
          if(count!==8||!task(r.s,r.n)||!text(r.title,90)||!r.title.trim()||
            !text(r.prompt,2400)||!text(r.answer,3000)||!text(r.code,4000)||!linkOK(r.url))return false;
        }
      }
    }
    return true;
  }

  const dialog=()=>byId('practice');
  const value=(key,id)=>state[key]?.[id]?.deleted?null:state[key]?.[id];
  const records=key=>Object.entries(state[key]||{}).filter(([,r])=>!r.deleted);
  const slot=(s,n)=>s+'.'+n;
  const when=d=>diary.date(d,{day:'numeric',month:'short',...(new Date(d*dayMs).getUTCFullYear()!==new Date(studyToday()*dayMs).getUTCFullYear()?{year:'numeric'}:{})});
  const name=(s,n)=>SUBJECTS[s].name+' · № '+n;
  const active=(s,n)=>records('reviews').map(([id,r])=>{
    const [key,num]=id.split('.');
    return {...r,s:key,n:+num,id};
  }).filter(r=>(!s||r.s===s)&&(!n||r.n===n)).sort((a,b)=>a.day-b.day||a.n-b.n);
  const due=list=>list.filter(r=>!r.done&&r.day<=studyToday()).length;
  function home(){
    const list=active().filter(r=>!r.done);
    if(!list.length)return '';
    const count=due(list);
    return `<button class="prepRow" id="openReviews">${glyph('restore')}<span>Повторения</span><b>${count?'На сегодня · '+count:when(list[0].day)}</b>${glyph('next')}</button>`;
  }
  function shortcuts(s,n){
    const count=due(active(s,n));
    return `<div class="pLinks">
      <button data-practice="library">${glyph('book')}Библиотека</button>
      <button data-practice="reviews">${glyph('restore')}Повторения${count?' · '+count:''}</button>
      <button data-practice="stats">${glyph('chart')}${n?'Точность по № '+n:'Точность по номерам'}${glyph('next')}</button>
    </div>`;
  }
  function goals(start,s){
    const items=records('weekGoals').filter(([id])=>id.endsWith('.'+start)&&(!s||id===slot(s,start)));
    const lessons=diary.lessons().filter(r=>r.day>=start&&r.day<start+7&&r.day<=studyToday());
    return `<section class="pGoals"><div class="dFlex"><h3>Цели на неделю</h3>
      <button class="dLink" data-practice="goal">${items.length?'Настроить':'+ Цель'}</button></div>${items.map(([id,r])=>{
        const key=id.split('.')[0];
        const a=diary.stats(lessons.filter(l=>l.s===key));
        return `<div class="dSummary"><div class="dFlex"><b>${SUBJECTS[key].name}</b><span>${a.total} из ${r.target} · ${Math.min(100,Math.floor(a.total*100/r.target))}%</span></div>
          <progress value="${Math.min(a.total,r.target)}" max="${r.target}" aria-label="${SUBJECTS[key].name}, решено за неделю"></progress></div>`;
      }).join('')}</section>`;
  }

  // A date without attempts is missing data, never a zero score.
  function series(s,n,period){
    const today=studyToday();
    const data=diary.lessons().filter(r=>r.s===s&&r.day<=today&&r.rows.some(x=>x[0]===n));
    const start=period?today-period+1:(data.at(-1)?.day??today);
    const width=Math.ceil((today-start+1)/7);
    const buckets=[];
    for(let d=start;d<=today;d+=width)buckets.push({start:d,end:Math.min(d+width-1,today),total:0,right:0});
    const rows=data.filter(r=>r.day>=start);
    for(const r of rows){
      const [,total,right]=r.rows.find(x=>x[0]===n);
      const item=buckets[Math.floor((r.day-start)/width)];
      item.total+=total;item.right+=right;
    }
    return {...diary.stats(rows,n),buckets,start,today};
  }
  function chart(s,n,period){
    const a=series(s,n,period);
    const label=b=>when(b.start)+(b.start===b.end?'':' – '+when(b.end));
    return `<div class="prepTabs pPeriods" role="group" aria-label="Период">
      ${[7,30,0].map((v,i)=>`<button data-period="${v}" aria-pressed="${v===period}">${['7 дней','30 дней','Всё время'][i]}</button>`).join('')}</div>
      <section class="dSummary"><small>${when(a.start)} – ${when(a.today)}</small>
      <div class="dResult"><b>${a.right}</b> из ${a.total} верно <strong>${a.percent}</strong></div></section>
      ${a.total?`<div class="pChart" role="list" aria-label="Доля верных решений">
        ${a.buckets.map(b=>{
          const p=b.total?Math.round(b.right*100/b.total):null;
          return `<div role="listitem" aria-label="${label(b)}, ${b.total?b.right+' из '+b.total+', '+p+'%':'нет занятий'}">
            <b>${p===null?'—':p+'%'}</b><div class="pBar">${p!==null?`<i style="--accuracy:${p}%;height:var(--accuracy)"></i>`:''}</div>
            <small>${diary.date(b.start,{day:'2-digit',month:'2-digit'})}</small></div>`;
        }).join('')}</div>
        <small>${period===7?'По дням':'Под столбцом указано начало периода'}. Прочерк — нет попыток.</small>
        <details class="pDetails"><summary>Результаты по датам</summary>${a.buckets.filter(b=>b.total).map(b=>`<div class="dFlex"><small>${label(b)}</small><b>${b.right} из ${b.total}</b></div>`).join('')}</details>`:
        '<p class="dHint">За этот период нет решений по номеру. Добавь занятие в дневник или выбери другой период.</p>'}`;
  }
  let view,stack=[],dirty=false;
  const setStatus=msg=>{byId('practiceStatus').textContent=msg};
  const btn=(action,label,cls='dAction')=>`<button type="button" class="${cls}" data-do="${action}">${label}</button>`;
  const field=(label,html)=>`<label>${label}${html}</label>`;
  const pick=(s,n,any=false,disabled=false)=>`<div class="pPair">
      ${field('Предмет',`<select name="subject" ${disabled?'disabled':''}>${any?'<option value="">Все предметы</option>':''}${diary.subjectOptions(s)}</select>`)}
      ${field('Задание',`<select name="num" ${disabled||!s?'disabled':''}>${any?'<option value="0">Все</option>':''}${s?diary.numbers(s,n):''}</select>`)}
    </div>`;
  const empty=msg=>`<p class="dHint">${msg}</p>`;
  function libraryItems(){
    const {s,n,query=''}=view;
    const term=query.trim().toLowerCase();
    const items=records('cards').filter(([,r])=>(!s||r.s===s)&&(!n||r.n===n)&&
      [r.title,r.prompt,r.answer,r.code,r.url,name(r.s,r.n)].some(x=>x.toLowerCase().includes(term)))
      .sort((a,b)=>b[1].updated-a[1].updated);
    return items.map(([id,r])=>`<button class="dEntry" data-card="${id}">
      <span class="dFlex"><small>${name(r.s,r.n)}</small>${glyph('next')}</span>
      <b>${safe(r.title)}</b>${r.prompt?`<span class="dExcerpt">${safe(r.prompt)}</span>`:''}</button>`).join('')||
      empty(records('cards').length?'По этим фильтрам ничего не найдено.':'Сохраняй здесь условия, решения, ссылки и шаблоны кода. Для одного номера можно добавить несколько задач.');
  }
  function library(){
    return pick(view.s,view.n,true)+`<input id="pSearch" type="search" aria-label="Поиск по библиотеке" placeholder="Поиск по записям" value="${safe(view.query)}">
      ${btn('newCard','+ Добавить задание','dPrimary')}${pythonTemplates.link(view.s,view.n)}<div id="pItems">${libraryItems()}</div>`;
  }
  function card(){
    const r=value('cards',view.id);
    if(!r)return empty('Запись удалена на другом устройстве.');
    return `<div class="dFlex"><small>${name(r.s,r.n)}</small>${btn('editCard','Изменить','dLink')}</div>
      <h3 class="pTitle">${safe(r.title)}</h3><p class="dNote">${safe(r.prompt)}</p>
      ${r.url?`<a class="pSource" href="${safe(r.url)}" rel="noreferrer noopener" target="_blank">${safe(new URL(r.url).hostname)} ↗</a>`:''}
      ${r.answer?`<details class="pDetails"><summary>Решение</summary><p class="dNote">${safe(r.answer)}</p></details>`:''}
      ${r.code?`<details class="pDetails"><summary>Шаблон кода</summary><pre tabindex="0"><code>${safe(r.code)}</code></pre>${btn('copy','Копировать код','dLink')}</details>`:''}
      ${btn('repeatCard','Повторить № '+r.n,'dPrimary')}${btn('cardStats','Точность по номеру')}`;
  }
  function cardForm(){
    const r=value('cards',view.id)||{};
    const area=(key,label,len,rows)=>field(label,`<textarea name="${key}" maxlength="${len}" rows="${rows}" ${key==='code'?'spellcheck="false" autocapitalize="off"':''}>${safe(r[key])}</textarea>`);
    return pick(r.s||view.s,r.n||view.n)+
      field('Название',`<input name="title" maxlength="90" required placeholder="Например, игры с двумя кучами" value="${safe(r.title)}">`)+
      area('prompt','Условие',2400,3)+field('Ссылка',`<input name="url" type="url" placeholder="https://" maxlength="1200" value="${safe(r.url)}">`)+
      area('answer','Решение',3000,3)+area('code','Шаблон кода',4000,4);
  }

  function reviews(){
    const list=active(view.s,view.n);
    const todo=list.filter(r=>!r.done),done=list.filter(r=>r.done).reverse();
    const today=studyToday();
    const row=r=>{
      const label=r.done?'Выполнено':r.day===today?'Сегодня':r.day===today+1?'Завтра':r.day<today?'Срок прошёл':'По плану';
      return `<div class="pReview"><button data-review="${r.id}" class="pPlan">
        <small>${when(r.day)} · ${label}${r.alert&&!r.done?' · Telegram':''}</small>
        <b>${name(r.s,r.n)}</b></button>
        ${r.done?`<button class="dLink" data-review="${r.id}">Снова</button>`:
          `<button class="dLink" data-review="${r.id}">Перенести</button>`}
        <div>${r.done?'':`<button data-finish="${r.id}">Готово</button>`}
        <button data-material="${r.id}">Материалы</button></div></div>`;
    };
    return pick(view.s,view.n,true)+btn('newReview','+ Назначить повторение','dPrimary')+
      (todo.length?`<h3>В плане · ${todo.length}</h3>${todo.map(row).join('')}`:empty('В плане пока нет повторений. Выбери номер и дату.'))+
      (done.length?`<details class="pDetails"><summary>Выполнено · ${done.length}</summary>${done.map(row).join('')}</details>`:'');
  }
  function reviewForm(){
    const {s,n}=view;
    const old=value('reviews',slot(s,n)),today=studyToday();
    const d=old&&!old.done&&old.day>=today?old.day:today+1;
    const hint=old&&!old.done?'Уже в плане на '+when(old.day)+'. Новая дата заменит прежнюю.':'Одна дата на каждый номер. Срок считается от сегодняшнего дня.';
    return pick(s,n,false,view.locked)+empty(hint)+
      `<div class="pIntervals" role="group" aria-label="Повторить через">
        ${[1,3,7,14].map(x=>`<button type="button" data-after="${x}" aria-pressed="${d===today+x}">${x===1?'Завтра':'+ '+x+' дн.'}</button>`).join('')}</div>
        ${field('Дата повторения',`<span class="dDate"><input name="date" type="date" lang="ru" required min="${diary.iso(today)}" max="2099-12-31" value="${diary.iso(d)}"><span aria-hidden="true"><span id="reviewDate">${diary.iso(d).split('-').reverse().join('.')}</span>${glyph('date')}</span></span>`)}
        <label class="pAlert"><input type="checkbox" name="alert" ${old?.alert?'checked':''}>Напомнить в Telegram</label>
        <small>В 10:00 МСК в выбранный день. ${syncCloud.connected()?'Напоминание появится после синхронизации.':'Сначала подключи облако в настройках.'}</small>`;
  }
  const titles={library:'Библиотека',card:'Моё задание',edit:'Задание',reviews:'Повторения',review:'Дата повторения',goal:'Цель на неделю',stats:'Точность'};
  const groups={edit:'cards',review:'reviews',goal:'weekGoals'};
  const isForm=()=>Object.hasOwn(groups,view.page);
  function editor(){
    const {page,s,n,start}=view;
    const type=groups[page];
    if(page==='review')view.id=slot(s,n);
    if(page==='goal')view.id=slot(s,start);
    const old=value(type,view.id);
    view.stamp=state[type]?.[view.id]?.updated;
    let fields;
    if(page==='edit')fields=cardForm();
    if(page==='review')fields=reviewForm();
    if(page==='goal')fields=`<strong>${when(start)} – ${when(start+6)}</strong>
      ${field('Предмет',`<select name="subject">${diary.subjectOptions(s)}</select>`)}
      ${field('Сколько заданий решить',`<input name="target" required type="number" min="1" max="9999" inputmode="numeric" placeholder="Например, 30" value="${old?.target??''}">`)}
      <small>Считаем все попытки в дневнике с понедельника по воскресенье. Правильность решений видна в разделе «Точность».</small>`;
    return `<form id="pForm">${fields}<p role="alert" id="pProblem"></p>
      <button type="submit" class="dPrimary">${page==='review'&&old?.done?'Запланировать снова':'Сохранить'}</button>
      ${old?btn('delete',page==='goal'?'Удалить цель':page==='review'?'Убрать повторение':'Удалить задание','dDelete'):''}</form>`;
  }
  function draw(msg=''){
    if(!dialog().open)return;
    byId('practiceHeading').textContent=titles[view.page];
    const pages={library,card,reviews,stats:()=>pick(view.s,view.n)+chart(view.s,view.n,view.period)};
    byId('practiceBody').innerHTML=isForm()?editor():pages[view.page]();
    setStatus(msg);
    byId('practiceScroll').scrollTop=0;
  }
  function show(page,opts={}){
    if(view)stack.push(view);
    const multiple=['reviews','library'].includes(page);
    view={page,s:multiple?'':focusKey||state.selected[0],n:multiple?0:1,period:7,...opts};
    if(!multiple){
      if(!subject(view.s))view.s=focusKey||state.selected[0];
      if(!task(view.s,view.n))view.n=1;
    }
    dirty=false;
    if(!dialog().open)dialog().showModal();
    draw();
    byId('practiceBack').focus({preventScroll:true});
  }
  function open(page,s='',n=0,start=diary.week(studyToday())){
    stack=[];view=null;
    if(page==='goal'&&!s){
      const goal=records('weekGoals').find(([id])=>id.endsWith('.'+start));
      if(goal)s=goal[0].split('.')[0];
    }
    show(page,{s,n,start});
  }
  function back(msg=''){
    if(dirty&&!confirm('Закрыть без сохранения изменений?'))return;
    dirty=false;
    view=stack.pop();
    if(!view){dialog().close();return}
    draw(msg);
  }
  function save(type,id,item,stamp){
    const error=diary.persist(type,id,item,stamp);
    if(error){
      const box=byId('pProblem')||byId('practiceStatus');
      box.textContent=error;
      box.scrollIntoView({block:'nearest'});
      return false;
    }
    diary.draw();
    return true;
  }
  function commit(remove=false){
    const {page,stamp}=view;
    const type=groups[page],id=view.id||crypto.randomUUID();
    const fields=byId('pForm').elements;
    const str=k=>fields.namedItem(k).value.trim();
    const fail=msg=>{
      byId('pProblem').textContent=msg;
      byId('pProblem').scrollIntoView({block:'nearest'});
    };
    let data;
    if(remove){
      if(!confirm('Удалить запись?'))return;
      data={deleted:true};
    }else if(page==='edit'){
      data={s:str('subject'),n:+str('num'),title:str('title'),prompt:str('prompt'),url:str('url'),
            answer:str('answer'),code:fields.namedItem('code').value};
      if(!data.title)return fail('Введи название задания.');
      if(!linkOK(data.url))return fail('Укажи ссылку http или https без логина и пароля.');
    }else if(page==='goal')data={target:+str('target')};
    else{
      const day=Date.parse(str('date'))/dayMs;
      const alert=fields.namedItem('alert').checked;
      const old=value('reviews',id);
      if(day<studyToday())return fail('Дата уже прошла.');
      if(alert&&(!old?.alert||old.done||old.day!==day)){
        if(!syncCloud.connected())return fail('Подключи облако или отключи напоминание в Telegram.');
        if(day*dayMs+7*3600000<=Date.now())return fail('10:00 МСК уже прошло. Выбери другой день или отключи напоминание.');
      }
      data={day,alert,done:false};
    }
    if(!save(type,id,data,stamp))return;
    if(page==='goal'&&!remove&&byId('diaryHub').open){
      const filter=byId('diaryFilter');
      if(filter.value&&filter.value!==view.s){
        filter.value=view.s;
        filter.dispatchEvent(new Event('change'));
      }
    }
    dirty=false;
    if(page==='edit'&&stack.at(-1)?.page==='card'&&remove)stack.pop();
    if(!remove&&stack.at(-1)?.page===(page==='edit'?'library':'reviews')){
      const prev=stack.at(-1);
      if(prev.s&&prev.s!==(data.s||view.s)){prev.s='';prev.n=0}
      if(prev.n&&prev.n!==(data.n||view.n))prev.n=0;
      prev.query='';
    }
    const msg=remove?'Запись удалена':page==='review'?'Повторение · '+when(data.day):'Сохранено';
    if(stack.length)back(msg);
    else{
      dialog().close();view=null;
      if(byId('diaryHub').open)byId('diaryMessage').textContent=msg;
    }
  }
  function change(e){
    const el=e.target;
    if(el.name==='date'){
      byId('reviewDate').textContent=el.value.split('-').reverse().join('.')||'Выбери дату';
      for(const b of dialog().querySelectorAll('[data-after]'))
        b.setAttribute('aria-pressed',el.value===diary.iso(studyToday()+Number(b.dataset.after)));
      return;
    }
    if(!['subject','num'].includes(el.name))return;
    if(view.page==='edit'){
      if(el.name==='subject')byId('pForm').elements.namedItem('num').innerHTML=diary.numbers(el.value,1);
      return;
    }
    if(isForm()&&dirty){
      if(!confirm('Сменить выбор без сохранения изменений?')){
        el.value=el.name==='subject'?view.s:view.n;
        return;
      }
      dirty=false;
    }
    if(el.name==='subject'){view.s=el.value;view.n=['library','reviews'].includes(view.page)?0:1}
    else view.n=+el.value;
    draw();
    dialog().querySelector(`[name="${el.name}"]`)?.focus({preventScroll:true});
  }
  async function click(e){
    const b=e.target.closest('button');
    if(e.target.name==='date'&&e.target.showPicker&&e.isTrusted){
      try{e.target.showPicker()}catch{} // Native date entry is still available.
      return;
    }
    if(!b||(b.form&&b.type==='submit'))return;
    if(b.id==='practiceBack')return back();
    const {card:id,review,material,finish,after,period,do:op}=b.dataset;
    const {s,n}=view;
    if(id)return show('card',{id});
    if(review||material){
      const [k,num]=(review||material).split('.');
      return show(review?'review':'library',{s:k,n:+num,locked:true});
    }
    if(finish){
      const old=value('reviews',finish);
      if(old&&save('reviews',finish,{...old,done:true},old.updated))draw('Повторение выполнено');
      return;
    }
    if(period!==undefined){
      view.period=+period;draw();
      dialog().querySelector(`[data-period="${period}"]`).focus({preventScroll:true});
      return;
    }
    if(after){
      const date=byId('pForm').elements.namedItem('date');
      date.value=diary.iso(studyToday()+Number(after));
      dirty=true;change({target:date});
      return;
    }
    if(op==='delete')return commit(true);
    if(op==='newCard')return show('edit',{s,n});
    if(op==='newReview')return show('review',{s,n});
    const r=value('cards',view.id);
    if(!r)return;
    if(op==='editCard')return show('edit',{id:view.id});
    if(op==='repeatCard'||op==='cardStats')return show(op==='repeatCard'?'review':'stats',{s:r.s,n:r.n,locked:true});
    if(op==='copy'){
      try{await navigator.clipboard.writeText(r.code);b.textContent='Скопировано'}
      catch{b.textContent='Выдели код и скопируй вручную'}
    }
  }
  function init(){
    dialog().onclick=click;
    dialog().onchange=change;
    dialog().oninput=e=>{
      if(e.target.name==='date')change(e);
      if(e.target.id==='pSearch'){view.query=e.target.value;byId('pItems').innerHTML=libraryItems()}
      if(isForm()){
        if(view.page==='edit'||!['subject','num'].includes(e.target.name))dirty=true;
        byId('pProblem').textContent='';
      }
    };
    dialog().onsubmit=e=>{e.preventDefault();commit()};
    dialog().oncancel=e=>{e.preventDefault();back()};
  }
  function refresh(){if(dialog().open&&!isForm())draw()}
  return {valid,init,home,open,back,refresh,shortcuts,goals,series};
})();
