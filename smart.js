// Weighted recent form with a bounded trend adjustment. This is not a confidence interval.
function forecast(history,maximum=100){
  const values=history.slice(-6).map(m=>m.v);
  const n=values.length;
  if(n<3)return null;
  const mean=values.reduce((s,v)=>s+v,0)/n;
  const spread=Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/n);
  const weighted=values.reduce((s,v,i)=>s+(i+1)*v,0)/(n*(n+1)/2);
  const trend=(values[n-1]-values[0])/(n-1);
  const center=Math.min(maximum,Math.max(0,weighted+Math.max(-4,Math.min(4,trend))));
  const width=Math.max(3,spread);
  return {low:Math.max(0,Math.round(center-width)),high:Math.min(maximum,Math.round(center+width)),n};
}

function streaks(done,today){
  const days=[...new Set(Object.keys(done).map(k=>Number(k.split('-')[0])).filter(d=>d<=today))].sort((a,b)=>a-b);
  let best=0,run=0,prev;
  for(const d of days){
    run=prev===d-1?run+1:1;
    best=Math.max(run,best);
    prev=d;
  }
  return {best,current:prev>=today-1?run:0};
}

function studyActivity(subject=''){
  const days={};
  for(const key of Object.keys(state.studyDone||{}))if(!subject||key.endsWith('-'+subject))days[key]=true;
  for(const r of personalPlan.saved())if(r.done&&(!subject||r.s===subject))days[r.day+'-week']=true;
  for(const r of diary.lessons())if(!subject||r.s===subject)days[r.day+'-diary']=true;
  return days;
}
function activityStreaks(subject,today){
  const {current,best}=streaks(studyActivity(subject),today);
  const length=n=>n+' '+words(n,['день','дня','дней']);
  return `<div class="heatRuns"><span>Серия сейчас<b>${length(current)}</b></span>
    <span>Рекорд<b>${length(best)}</b></span></div>`;
}
function renderRewards(){
  const today=studyToday();
  const {best,current}=streaks(studyActivity(),today);
  const summary=planUI.summary(today);
  const {jobs,done,why,total:planned}=summary;
  if(state.screen==='Home')studentProfile.route(summary);
  byId('todayCount').textContent=jobs?done+' из '+jobs:why||'Нет занятий';
  byId('runCount').textContent=(planned?diary.duration(planned)+' · ':'')+current+' '+words(current,['день','дня','дней'])+' подряд';
  const total=state.singleMocks.length+state.fullMocks.length;
  const badges=[
    ['Первый пробник',total,1],
    ['Пять пробников',total,5],
    ['Разбор по заданиям',state.singleMocks.filter(m=>m.points).length,1],
    ['Неделя занятий',best,7],
    ['Цель по предмету',Object.keys(SUBJECTS).some(k=>subjectHistory(state,k).some(m=>m.v>=subjectGoal(k)))?1:0,1]
  ];
  byId('awardCount').textContent=badges.filter(([,v,n])=>v>=n).length+' / '+badges.length;
  byId('awards').innerHTML=`<p>Лучшая серия · ${best} ${words(best,['день','дня','дней'])}</p>`+
    badges.map(([name,v,n])=>`<div class="award ${v>=n?'won':''}"><span>${name}</span><b>${v>=n?'✓':v+' / '+n}</b></div>`).join('');
}

let focusKey;
function renderDashboard(){
  if(!state.selected.includes(focusKey)){
    focusKey=state.selected.slice().sort((a,b)=>(subjectHistory(state,b).at(-1)?.id||0)-(subjectHistory(state,a).at(-1)?.id||0))[0];
  }
  prep.home(focusKey);
  const k=focusKey;
  const history=subjectHistory(state,k);
  const last=history.at(-1)?.v;
  const best=history.reduce((v,m)=>Math.max(v,m.v),0);
  const estimate=forecast(history);
  const target=subjectGoal(k);
  const report=taskReport(k,state.singleMocks);
  byId('focusTabs').innerHTML=state.selected.map(id=>`<button aria-label="${SUBJECTS[id].name}" aria-pressed="${id===k}" data-focus="${id}">${SUBJECTS[id].short}</button>`).join('');
  byId('insight').innerHTML=`<div class="form-stats">
    <span>Последний<b>${last??'—'}</b></span><span>Рекорд<b>${history.length?best:'—'}</b></span><span>Прогноз<b>${estimate?estimate.low+'–'+estimate.high:'—'}</b></span></div>
    ${history.length>1?'<svg class="chart" id="recentForm" role="img" aria-label="Последние пробники и цель" viewBox="0 0 320 140"></svg>':''}
    ${history.length?`<div class="goal-line"><span>Цель · ${target}</span><b>${last>=target?'Достигнута':'Ещё '+points(target-last)}</b></div>
    <progress max="${target}" value="${Math.min(last,target)}" aria-label="До цели"></progress>`:''}
    ${estimate?`<details class="muted"><summary>Как рассчитан прогноз</summary>Ориентир по последним ${estimate.n} пробникам. Свежие результаты имеют больший вес. Учитываем разброс и изменение баллов. Это приблизительная оценка текущей формы.</details>`:
    `<p class="muted">Для прогноза нужно три пробника. Записано · ${history.length} из 3.</p>`}`;
  if(history.length>1)drawSeries(byId('recentForm'),history.slice(-6).map(m=>({val:m.v,d:m.d})),100,target);
  byId('focusAction').textContent=report.count?'Смотреть разбор':'Отметить задания';
  byId('focusAction').onclick=()=>{
    if(!report.count){
      setActiveSubj(k);switchScreen('Calc');
      byId('tasksWrap').classList.remove('hidden');renderTasksPanel();
      byId('tasksToggleBtn').scrollIntoView({block:'start'});
    }else{
      choosePeriod(0);selectSingleMockSubj(k);setMockMode('single');switchScreen('Mocks');
      byId('analysisPanel').open=true;byId('analysisPanel').scrollIntoView({block:'start'});
    }
  };
  renderRewards();
}
byId('focusTabs').onclick=e=>{
  if(e.target.dataset.focus){focusKey=e.target.dataset.focus;renderDashboard()}
};
function strategy(row,score,mode){
  const cut=mode==='c'?row.c:row.b;
  if(!cut || !Number.isFinite(score))return '';
  const gap=score-cut;
  return gap>=20?'Запасные':gap>=0?'Реалистичные':'Амбициозные';
}
function strategyCounts(rows,evaluations){
  const totals=new Map();
  const selected=byId('tier').value;
  for(const row of rows){
    const category=strategy(row,evaluations.get(row).score,funding);
    if(category)totals.set(category,(totals.get(category)||0)+1);
  }
  for(const o of byId('tier').options){
    if(o.value)o.textContent=o.value+' · '+(totals.get(o.value)||0);
  }
  byId('basis').textContent=funding==='c'?'Платное обучение':'Бюджет';
  return selected?rows.filter(r=>strategy(r,evaluations.get(r).score,funding)===selected):rows;
}

function mergedProgress(local,remote){
  const out={...local};
  const canonical=m=>JSON.stringify(m,(_,v)=>v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
  for(const key of ['singleMocks','fullMocks']){
    const records=new Map(local[key].map(m=>[m.id,m]));
    for(const m of remote[key]){
      const old=records.get(m.id);
      if(!old){records.set(m.id,m);continue}
      // A journal edit is independent of the immutable score snapshot.
      const {mistakes:left,...before}=old, {mistakes:right,...after}=m;
      if(canonical(before)!==canonical(after))throw Error('conflict');
      if(!left && !right)continue;
      const mistakes={...left};
      for(const [slot,entry] of Object.entries(right||{})){
        const saved=mistakes[slot];
        if(!saved || saved.updated<entry.updated)mistakes[slot]=entry;
        else if(saved.updated===entry.updated && canonical(saved)!==canonical(entry))throw Error('conflict');
      }
      records.set(m.id,{...before,mistakes});
    }
    out[key]=[...records.values()].sort((a,b)=>a.id-b.id);
  }
  for(const field of ['lessons','weekTasks','taskNotes','cards','reviews','weekGoals','planRules','planItems']){
    if(!local[field]&&!remote[field])continue;
    out[field]={...local[field]};
    for(const [id,row] of Object.entries(remote[field]||{})){
      const old=out[field][id];
      if(!old||row.updated>old.updated)out[field][id]=row;
      else if(row.updated===old.updated&&canonical(row)!==canonical(old))throw Error('conflict');
    }
  }
  if(local.preparation || remote.preparation){
    out.preparation={...local.preparation};
    for(const [slot,item] of Object.entries(remote.preparation||{})){
      const old=out.preparation[slot];
      if(!old || item.updated>old.updated)out.preparation[slot]=item;
      else if(item.updated===old.updated && canonical(old)!==canonical(item))throw Error('conflict');
    }
  }
  if(local.plans || remote.plans){
    const plans=new Map();
    for(const plan of [...(remote.plans||[]),...(local.plans||[])]){
      if(!plans.has(plan.id) || plans.get(plan.id).updated<=plan.updated)plans.set(plan.id,plan);
    }
    out.plans=[...plans.values()];
  }
  out.studyDone={...remote.studyDone,...local.studyDone};
  out.subjectGoals={...remote.subjectGoals,...local.subjectGoals};
  out.target=local.target??remote.target;
  out.favs=[...new Set([...local.favs,...remote.favs])];
  if(local.applicationStages||remote.applicationStages)out.applicationStages={...remote.applicationStages,...local.applicationStages};
  if(local.comparisonKeys || remote.comparisonKeys){
    const keys=[...(local.comparisonKeys||[]),...(remote.comparisonKeys||[])];
    out.comparisonKeys=[...new Set(keys)].slice(0,5);
  }
  out.favPriorities={...remote.favPriorities,...local.favPriorities};
  if(local.uniBonuses||remote.uniBonuses)out.uniBonuses={...remote.uniBonuses,...local.uniBonuses};
  out.customUnis=[...local.customUnis];
  for(const u of remote.customUnis){
    if(!out.customUnis.some(v=>v.city===u.city&&v.u===u.u&&v.p===u.p))out.customUnis.push(u);
  }
  return out;
}
byId('mergeButton').onclick=()=>byId('mergeFile').click();
byId('mergeFile').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  const message=byId('message');
  try{
    const data=JSON.parse(await file.text(),(k,v)=>['__proto__','constructor','prototype'].includes(k)?undefined:v);
    if(!validBackup(data))throw Error();
    const next=mergedProgress(state,data.state);
    const added=next.singleMocks.length+next.fullMocks.length-state.singleMocks.length-state.fullMocks.length;
    if(!confirm('Добавить пробников: '+added+'. Объединить журнал ошибок, занятия, цели и избранное? При совпадениях останутся местные цели.'))return;
    if(miniLaunch){
      if(!mini || !await mini.restore(next))throw Error();
    }else{
      if(storageBlocked)throw Error();
      localStorage.setItem('egeStateV2',JSON.stringify(next));
    }
    location.reload();
  }catch(err){
    message.textContent=err.message==='conflict'?'Обнаружены разные результаты с одним идентификатором. Объединение отменено.':'Не удалось объединить данные. Проверь копию и доступность хранилища.';
  }
};
