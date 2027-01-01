// Optional identity is device-only. Never add it to state, backups or sync.
const studentProfile=(()=>{
  function localKey(){
    const prefix='ege.calc.student.v1';
    if(!miniLaunch)return prefix;
    const uid=window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    return Number.isSafeInteger(uid)&&uid>0?prefix+'.tg.'+uid:null;
  }
  const name=byId('studentName'),grade=byId('studentGrade'),form=byId('studentForm');
  const edit=byId('studentEdit'),notice=byId('studentNotice');
  function identity(){
    const key=localKey();
    let data;
    try{data=key&&JSON.parse(localStorage.getItem(key))}catch{}
    const label=typeof data?.name==='string'?data.name.trim().slice(0,32):'';
    name.value=label;
    grade.value=typeof data?.grade==='string'?data.grade:'';
    if(grade.selectedIndex<0)grade.value='';
    byId('studentAvatar').textContent=Array.from(label)[0]?.toUpperCase()||'Е';
    byId('studentLabel').textContent=label||'Мой профиль';
    byId('studentCaption').textContent=grade.value?grade.selectedOptions[0].text:'Подготовка к ЕГЭ';
    edit.disabled=!key;
    notice.textContent=key?'':'В этой сессии Telegram нельзя сохранить имя и класс.';
    form.hidden=true;
    edit.setAttribute('aria-expanded','false');
  }
  edit.onclick=()=>{
    if(!form.hidden)return byId('studentCancel').click();
    form.hidden=false;
    edit.setAttribute('aria-expanded','true');
    name.focus();
  };
  byId('studentCancel').onclick=()=>{identity();edit.focus()};
  form.onsubmit=e=>{
    e.preventDefault();
    const key=localKey();
    if(!key)return;
    const data={name:name.value.trim(),grade:grade.value};
    try{
      if(!data.name&&!data.grade)localStorage.removeItem(key);
      else localStorage.setItem(key,JSON.stringify(data));
    }catch{
      notice.textContent='Не удалось сохранить профиль. Проверь доступ к хранилищу.';
      return;
    }
    identity();
    notice.textContent='Сохранено на этом устройстве';
    edit.focus();
  };
  function statistics(rows){
    const select=byId('studentSubject');
    const selected=rows.filter(r=>state.selected.includes(r.key));
    const newest=key=>subjectHistory(state,key).at(-1)?.id||0;
    const recent=selected.slice().sort((a,b)=>newest(b.key)-newest(a.key))[0];
    select.replaceChildren(...selected.map(r=>new Option(SUBJECTS[r.key].name,r.key)));
    if(!recent)return;
    select.value=recent.key;
    const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:1});
    function draw(){
      const s=selected.find(row=>row.key===select.value);
      const scores=subjectHistory(state,s.key).filter(m=>Number.isInteger(m.v)&&m.v>=0&&m.v<=100).slice(-6);
      const stats=byId('studentChart');
      if(!scores.length){
        stats.innerHTML='<p>Добавь пробник по этому предмету, чтобы увидеть динамику.</p>';
        return;
      }
      const c=s.comparison;
      const delta=c?c.recent-c.previous:null;
      const change=c?(delta>0?'+':'')+fmt(delta)+' б.':'';
      const comparison=c?'Средний балл за первые три работы — '+fmt(c.previous)+', за последние три — '+fmt(c.recent)+'.':
        'Для сравнения двух серий по три работы нужно ещё '+(6-scores.length)+'.';
      const bars=scores.map(m=>`<span aria-label="${safe(m.d)}, ${points(m.v)}">${m.v}<i style="--score:${m.v}%"></i></span>`).join('');
      const gap=s.gap?'До цели ещё '+points(s.gap):'Цель достигнута';
      stats.innerHTML=`<div class="studentLine"><strong>${c?'Последние 6 пробников':'Результаты пробников'}</strong><b>${change}</b></div>
        <div class="studentBars" role="img" aria-label="Баллы по порядку от ранних к поздним. ${scores.map(m=>m.v).join(', ')}">${bars}</div>
        <p>${comparison}</p><p>Последний результат — ${s.last} из 100. ${gap}.</p>`;
    }
    select.onchange=draw;
    draw();
  }
  function show(){
    identity();
    const rows=Object.keys(SUBJECTS).map(key=>studentProgress.subject(state,key,subjectGoal(key)));
    statistics(rows);
    const count=rows.reduce((n,s)=>n+s.recovered.length,0);
    const thresholds=[1,5,10,20,40];
    const next=thresholds.find(n=>count<n);
    const level=1+thresholds.filter(n=>n<=count).length;
    byId('studentLevel').textContent='Уровень '+level;
    byId('studentCount').textContent=next?count+' из '+next:'Исправлено '+count;
    byId('studentMeter').max=next||count;
    byId('studentMeter').value=count;
    const left=next-count;
    byId('studentHint').textContent=!next?'Достигнут высший уровень.':!count?
      'Запиши баллы по заданиям. Первое исправление в новом пробнике откроет уровень 2.':
      'До уровня '+(level+1)+' осталось исправить '+left+' '+words(left,['номер','номера','номеров'])+'.';
    const award=(icon,title,note)=>`<div>${glyph(icon)}<span><b>${title}</b><small>${note}</small></span></div>`;
    const wins=rows.filter(s=>s.recovered.length).map(s=>SUBJECTS[s.key].name+' № '+s.recovered.join(', '));
    const total=state.singleMocks.length+state.fullMocks.length;
    const goals=rows.filter(s=>s.last!==null&&s.last>=s.goal).map(s=>SUBJECTS[s.key].name);
    byId('studentAwards').innerHTML=(count?award('medal','Работа над ошибками',wins.join('<br>')):'')+
      (goals.length?award('target','Цель достигнута в последней работе',goals.join(', ')):'')+
      (total?award('check',total>=5?'Пять пробников':'Первый пробник','Всего работ — '+total):
        '<p>Добавь первый пробник, чтобы увидеть достижение.</p>');
  }
  function route(plan=planUI.summary(studyToday())){
    const container=byId('dailyRoute');
    const today=studyToday();
    const button=byId('routeGo');
    container.hidden=true;
    button.onclick=null;
    if(!plan.jobs||plan.done===plan.jobs)return;
    const candidates=state.selected.filter(key=>{
      const days=lastExam(key)-today;
      // Keep the existing mock days and the day-before-exam checklist.
      return days>1&&days%7!==0&&plan.old.some(t=>t.s===key&&!t.done);
    }).map(key=>{
      const s=studentProgress.subject(state,key,subjectGoal(key));
      for(const m of subjectHistory(state,key).reverse()){
        for(const [slot,item] of Object.entries(m.mistakes||{})){
          const [subject,n]=slot.split('.');
          if(subject===key&&item?.done===false&&!item.deleted&&Number.isInteger(+n)&&
              +n>0&&+n<=SUBJECTS[key].tasks.length){
            s.review={n:+n,reason:item.reason};
            return s;
          }
        }
      }
      return s;
    });
    const needsTrainer=candidates.some(s=>s.key==='inf'&&!s.review&&!s.weak.length);
    const task=studentProgress.next(plan,candidates,needsTrainer?trainer.routeIssues():[]);
    if(!task?.n)return;
    const {key,n}=task;
    const practice=key==='inf'&&trainer.supports(n);
    const topic=practice?infoBank.topics[n-1].title:SUBJECTS[key].name;
    let why;
    if(task.source==='plan')why=task.minutes?'По твоему плану на сегодня — '+task.minutes+' мин.':'Из твоего плана на сегодня.';
    if(task.source==='mock')why=task.total===1?'В последнем пробнике с разбором здесь потеряны баллы.':
      'Ошибка в '+task.misses+' из '+task.total+' работ.';
    if(task.source==='journal')why='Из журнала ошибок. '+(errorBook.reasonText(task.reason)||'Нужно повторить')+'.';
    if(task.source==='trainer')why=task.open?'В тренажёре остались ошибки по этому номеру.':
      'Верных попыток в тренажёре — '+task.right+' из '+task.attempts+'.';
    byId('routeTitle').textContent='№ '+n+'. '+topic;
    if(practice)why='Информатика. '+why;
    byId('routeWhy').textContent=why;
    button.textContent=(practice?'Решить задание № ':'Открыть на карте № ')+n;
    button.onclick=e=>{
      e.stopPropagation();
      e.preventDefault();
      if(practice)return trainer.open(n);
      prep.open(key,'map');
      byId('prepContent').querySelector('[data-task="'+n+'"]').click();
    };
    container.hidden=false;
  }
  return {show,route};
})();
