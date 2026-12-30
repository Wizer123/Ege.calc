// Student-set mastery stays independent from the scores recorded in mock exams.
const prep=(()=>{
  const labels=['Не начато','Изучаю','Закрепляю','Освоено'];
  const names={min:'Минимум',main:'Основная',max:'Максимум'};
  const dict=o=>o && typeof o==='object' && !Array.isArray(o);
  const integer=(v,max)=>Number.isInteger(v) && v>=0 && v<=max;
  function valid(data){
    return data===undefined || !!dict(data) && Object.entries(data).every(([slot,x])=>{
      const [key,id]=slot.split('.');
      if(!/^[a-z]+\.(?:[1-9]\d?|min|main|max)$/.test(slot) || !Object.hasOwn(SUBJECTS,key) ||
          !dict(x) || !Number.isSafeInteger(x.updated) || x.updated<0)return false;
      const tasks=SUBJECTS[key].tasks;
      if(!Object.hasOwn(names,id))return +id<=tasks.length && integer(x.level,3) && Object.keys(x).length===2;
      return integer(x.target,100) && x.target>0 && Array.isArray(x.points) && x.points.length===tasks.length &&
        x.points.every((n,i)=>integer(n,tasks[i])) && Object.keys(x).length===3;
    });
  }
  const get=(k,id)=>state.preparation?.[k+'.'+id];
  const levels=k=>SUBJECTS[k].tasks.map((_,i)=>get(k,i+1)?.level||0);
  const total=a=>a.reduce((v,n)=>v+n,0);
  const signed=v=>v>0?'+'+v:String(v);
  const profile=(k,id)=>get(k,id)||{target:subjectGoal(k),points:SUBJECTS[k].tasks.map(()=>0)};
  const pending=k=>subjectHistory(state,k).reduce((n,m)=>n+Object.entries(m.mistakes||{})
    .filter(([slot,e])=>slot.startsWith(k+'.')&&!e.deleted&&!e.done).length,0);
  const options=(keys,k)=>keys.map(s=>`<option value="${s}" ${s===k?'selected':''}>${SUBJECTS[s].name}</option>`).join('');
  function meter(k){
    const a=levels(k);
    return `<div class="prepMeter" aria-hidden="true">${a.map(v=>`<i data-level="${v}"></i>`).join('')}</div>`;
  }
  function home(k){
    const exceeded=state.selected.some(s=>getSec(s)>subjectGoal(s));
    byId('overview').innerHTML=`<div class="subjectHeader"><h2>Мои предметы</h2><button data-go="subjects">Изменить</button></div>
      <div class="scoreLegend"><span>Открыть калькулятор</span><span>${exceeded?'Баллы':'Балл / цель'}</span></div>`+state.selected.map(s=>{
      const score=getSec(s), goal=subjectGoal(s), rows=subjectHistory(state,s), last=rows.at(-1)?.v;
      const limit=score>goal?100:goal;
      const delta=rows.length>1?last-rows.at(-2).v:null;
      return `<button data-key="${s}" aria-label="${SUBJECTS[s].name}, калькулятор ${score}, цель ${goal}">
        <span>${subjectIcon(s)} ${SUBJECTS[s].name}</span>
        <b>${score} <small>/ ${limit}</small></b>
        <span class="meter"><i style="width:${score*100/limit}%"></i></span>
        ${score>goal?`<small>Цель — ${goal} · превышена на ${score-goal}</small>`:''}
        ${last==null?'':`<small>Пробник ${last}${delta? ` <em class="${delta>0?'rise':'fall'}">${signed(delta)}</em>`:''}</small>`}
      </button>`;
    }).join('');
    const a=levels(k), learned=a.filter(v=>v===3).length, count=pending(k);
    const plan=Object.values(state.plans||{}).filter(p=>!p.deleted && p.at>Date.now()).sort((a,b)=>a.at-b.at)[0];
    const box=byId('homePrep');
    box.innerHTML=`<div class="prepLine"><h2>Подготовка</h2><select aria-label="Предмет на главной" id="homeSubject">${options(state.selected,k)}</select></div>
      <div id="homeMastery"><div class="prepLine prepCount"><span data-level="3"><i aria-hidden="true"></i>Освоено заданий</span><strong>${learned} из ${a.length}</strong></div>
      ${meter(k)}
      ${a.some(v=>v===1 || v===2) ? `<div class="prepLegend">${[1,2].filter(v=>a.includes(v)).map(v=>
        `<span data-level="${v}"><i></i>${labels[v]} · ${a.filter(x=>x===v).length}</span>`).join('')}</div>` : ''}
      </div>
      <div class="prepLinks"><button data-open="map">${glyph('list')}Карта заданий</button><button data-open="plan">${glyph('target')}Стратегии</button></div>
      ${diary.home()}
      ${count?`<button class="prepRow" id="homeRepeat">${glyph('restore')}<span>К повторению</span><b>${count}</b>${glyph('next')}</button>`:''}
      ${plan?`<button class="prepRow" id="homeNext">${glyph('list')}<span>Пробник · ${SUBJECTS[plan.subject].short}</span><b>${new Date(plan.at).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</b>${glyph('next')}</button>`:''}`;
    applyPrepRows();
    byId('homeSubject').onchange=e=>{focusKey=e.target.value;renderDashboard()};
    box.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.id==='openReviews')return practice.open('reviews');
      if(b.id==='openDiary')return diary.open();
      if(b.id==='openWeek')return diary.open('week');
      if(b.id==='openActivity')return diary.open('month');
      if(b.dataset.open)return open(k,b.dataset.open);
      switchScreen('Mocks');
      if(b.id==='homeNext'){
        setMockMode('calendar');
        byId('scheduled').querySelector('[data-plan="'+plan.id+'"]')?.scrollIntoView({block:'center'});
        return;
      }
      setMockMode('single');choosePeriod(0);selectSingleMockSubj(k);errorBook.open();
    };
    if(byId('prep').open)render();
  }

  let key,mode,num,kind,shown;
  function write(id,data){
    const old=get(key,id);
    if(shown!==old && JSON.stringify(shown)!==JSON.stringify(old)){
      render();
      alert('Запись обновилась на другом устройстве. Проверь её и повтори действие.');
      return;
    }
    state.preparation??={};
    state.preparation[key+'.'+id]={...data,updated:Math.max(Date.now(),(old?.updated||0)+1)};
    saveState();
    render();
    byId('prepWarning').hidden=true;
    if(storageBlocked || !byId('storageNotice').hidden){
      byId('prepWarning').hidden=false;
      byId('prepWarning').textContent='Данные не сохранены. Проверь хранилище в настройках.';
    }
  }
  function open(k,tab){
    key=k;mode=tab;kind='main';num=1;
    byId('prepSubject').innerHTML=options([...new Set([...state.selected,...Object.keys(SUBJECTS)])],k);
    byId('prepWarning').hidden=true;
    byId('prep').showModal();
    render(true);
  }
  function taskName(n){return SUBJECTS[key].taskLabels?.[n]||'Задание № '+n}
  function mapView(){
    const a=levels(key), l=a[num-1], max=SUBJECTS[key].tasks[num-1];
    const report=taskReport(key,state.singleMocks);
    const info=report.items.find(x=>x.number===num);
    const counts=labels.map((_,i)=>a.filter(v=>v===i).length);
    shown=get(key,num);
    return `<div class="prepLine prepCount"><strong>Освоено · ${counts[3]} из ${a.length}</strong><span>${Math.round(100*counts[3]/a.length)}%</span></div>
      ${meter(key)}
      <div class="prepLegend">${labels.map((x,i)=>`<span data-level="${i}"><i></i>${x} · ${counts[i]}</span>`).join('')}</div>
      <div class="prepGrid">${a.map((v,i)=>`<button data-task="${i+1}" data-level="${v}" aria-pressed="${num===i+1}" aria-label="${taskName(i+1)}, ${labels[v]}">${i+1}</button>`).join('')}</div>
      <div class="prepDetail">
        <div class="prepLine"><strong>${taskName(num)}</strong><span>До ${max} перв.</span></div>
        <div class="prepLevels">${labels.map((name,i)=>`<button data-status="${i}" data-level="${i}" aria-pressed="${i===l}"><i></i>${name}</button>`).join('')}</div>
        ${key==='inf' && trainer.supports(num) ? `<button class="prepRow trainerTask" id="taskTrainer">${glyph('play')}Решать № ${num} в тренажёре${glyph('next')}</button>` : ''}
        ${diary.taskSummary(key,num)}
        ${info?`<div class="prepLine"><span>Набрано за всё время</span><strong>${info.percent}%</strong></div>
          <small>${max*report.count-info.lost} из ${max*report.count} первичных · работ с разбивкой ${report.count}</small>`:
          '<small>Пока нет пробников с баллами по заданиям.</small>'}
      </div>`;
  }
  function planView(){
    const {tasks,scale,max}=SUBJECTS[key],plan=profile(key,kind),values=plan.points;
    const raw=total(values),score=scale[raw],gap=scale.findIndex(v=>v>=plan.target)-raw;
    const latest=subjectHistory(state,key).at(-1);
    shown=get(key,kind);
    const learned=levels(key).some(x=>x===3);
    const actual=latest?.points;
    const comparison=latest && (score===latest.v?'Баллы совпадают':(score>latest.v?'Стратегия выше':'Стратегия ниже')+' на '+points(Math.abs(score-latest.v)));
    return `<div class="prepTabs variants">${Object.entries(names).map(([id,name])=>{
      const p=get(key,id);
      return `<button data-kind="${id}" aria-pressed="${kind===id}">${name}<b>${kind===id?score:p?scale[total(p.points)]:'—'}</b></button>`;
    }).join('')}</div>
    <div class="planScore">
      <div class="prepLine"><div><strong>${score}</strong> ${words(score,['балл','балла','баллов'])}</div>
      <label>Цель <select id="planTarget" aria-label="Цель стратегии">${Array.from({length:100},(_,i)=>`<option ${i+1===plan.target?'selected':''}>${i+1}</option>`).join('')}</select></label></div>
      <div class="prepLine"><span>${raw} из ${max} первичных</span><b>${gap>0?'До цели ещё '+gap+' перв.':'Цель достигнута'}</b></div>
    </div>
    <div class="prepLine compareMock"><span>Последний пробник${latest?' · '+safe(latest.d):''}</span><strong>${latest?latest.v+' б.':'—'}</strong></div>
    ${latest && raw?`<small>${comparison}</small>`:''}
    <div class="prepTools"><button id="fromSkills" ${learned?'':'disabled'}>Из освоенных</button>
      ${actual?'<button id="fromMock">Из пробника</button>':''}<button id="resetPlan" ${raw?'':'disabled'}>Сбросить</button></div>
    <div class="prepGrid planGrid">${tasks.map((limit,i)=>{
      const n=i+1,v=values[i];
      if(limit===1)return `<button data-pick="${n}" aria-pressed="${!!v}" aria-label="${taskName(n)}">${n}</button>`;
      return `<label class="prepPartial" data-on="${!!v}">${n}<small>${v}/${limit} ▾</small>
        <select aria-label="${taskName(n)}, первичные баллы" data-part="${n}">${Array.from({length:limit+1},(_,j)=>`<option value="${j}" ${j===v?'selected':''}>${j} из ${limit}</option>`).join('')}</select></label>`;
    }).join('')}
    ${key==='inf'?'<button id="prepGames" class="prepWide">'+(values.slice(18,21).every(Boolean)?'Убрать':'Выбрать')+' № 19–21</button>':''}</div>
    <small>Шкала ЕГЭ 2026 · Калькулятор не меняется</small>`;
  }
  function title(){
    const card=byId('prepScroll').querySelector('.planScore');
    const outside=card && card.getBoundingClientRect().bottom<=byId('prepScroll').getBoundingClientRect().top;
    const label=outside?names[kind]+' · '+card.querySelector('strong').textContent+' б.':'Моя подготовка';
    if(byId('prepTitle').textContent!==label)byId('prepTitle').textContent=label;
  }
  function render(reset=false){
    const sc=byId('prepScroll'),top=sc.scrollTop;
    const active=document.activeElement;
    const attr=['task','status','kind','part','pick'].find(a=>active?.hasAttribute('data-'+a));
    const focus=attr?`[data-${attr}="${active.dataset[attr]}"]`:active?.id==='planTarget'?'#planTarget':null;
    for(const b of byId('prepModes').children)b.setAttribute('aria-pressed',b.dataset.mode===mode);
    byId('prepContent').innerHTML=mode==='map'?mapView():planView();
    if(!reset && focus)byId('prepContent').querySelector(focus)?.focus({preventScroll:true});
    sc.scrollTop=reset?0:top;
    title();
  }
  function init(){
    const dialog=byId('prep');
    byId('prepScroll').onscroll=title;
    byId('prepExit').onclick=()=>dialog.close();
    dialog.onclose=()=>{
      if(state.screen==='Home'){
        if(state.selected.includes(key))focusKey=key;
        renderDashboard();
      }
    };
    byId('prepSubject').onchange=e=>{key=e.target.value;num=1;render(true)};
    byId('prepModes').onclick=e=>{
      if(e.target.dataset.mode){mode=e.target.dataset.mode;render(true)}
    };
    byId('prepContent').onchange=e=>{
      const plan=profile(key,kind),a=plan.points.slice();
      if(e.target.id==='planTarget')return write(kind,{points:a,target:+e.target.value});
      if(e.target.dataset.part){
        a[+e.target.dataset.part-1]=+e.target.value;
        write(kind,{points:a,target:plan.target});
      }
    };
    byId('prepContent').onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.id==='taskTrainer')return trainer.open(num);
      if(b.id==='taskDiary')return diary.open('task',key,num);
      const {task,status,pick}=b.dataset;
      if(task){
        num=+task;render();
        const sc=byId('prepScroll'),detail=sc.querySelector('.prepDetail');
        if(detail.getBoundingClientRect().bottom>sc.getBoundingClientRect().bottom)detail.scrollIntoView({block:'nearest'});
        return;
      }
      if(status!==undefined){
        if(get(key,num)?.level!==+status)write(num,{level:+status});
        return;
      }
      if(b.dataset.kind){kind=b.dataset.kind;render();return}
      const plan=profile(key,kind),a=plan.points.slice();
      if(pick)a[+pick-1]=1-a[+pick-1];
      else if(b.id==='prepGames')a.fill(a.slice(18,21).every(Boolean)?0:1,18,21);
      else{
        if(total(a) && !confirm('Заменить выбранные задания в стратегии «'+names[kind]+'»?'))return;
        if(b.id==='fromSkills')levels(key).forEach((l,i)=>a[i]=l===3?SUBJECTS[key].tasks[i]:0);
        else if(b.id==='fromMock')return write(kind,{points:subjectHistory(state,key).at(-1).points.slice(),target:plan.target});
        else if(b.id==='resetPlan')a.fill(0);
        else return;
      }
      write(kind,{points:a,target:plan.target});
    };
  }
  return {init,open,home,valid};
})();
