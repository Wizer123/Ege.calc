// A schedule is computed for the requested local date. Only explicit changes are saved.
// A generated row keeps its source day and subject in its id even after a move.
const personalPlan=(()=>{
  const obj=v=>!!v && typeof v==='object' && !Array.isArray(v);
  const int=(v,l,r)=>Number.isSafeInteger(v)&&v>=l&&v<=r;
  const date=v=>int(v,10957,47481);
  const subject=s=>typeof s==='string'&&Object.hasOwn(SUBJECTS,s);
  const task=(s,n)=>subject(s)&&int(n,1,SUBJECTS[s].tasks.length);
  const list=(a,test)=>Array.isArray(a)&&a.every(test)&&new Set(a).size===a.length;
  const source=id=>/^\d{5}-[a-z]+$/.test(id)&&date(+id.split('-')[0])&&subject(id.split('-')[1]);
  const stamp=r=>obj(r)&&int(r.updated,1,Number.MAX_SAFE_INTEGER);
  function valid(st){
    if(st.planRules!==undefined && (!obj(st.planRules)||!Object.entries(st.planRules).every(([id,r])=>
      /^\d{5}$/.test(id)&&date(+id)&&stamp(r)&&Object.keys(r).length===7&&
      typeof r.active==='boolean'&&int(r.minutes,10,720)&&list(r.priority,subject)&&
      list(r.rest,n=>int(n,0,6))&&r.rest.length<7&&list(r.off,date)&&
      obj(r.targets)&&Object.entries(r.targets).every(([s,a])=>subject(s)&&list(a,n=>task(s,n)))
    )))return false;
    return st.planItems===undefined || obj(st.planItems)&&Object.entries(st.planItems).every(([id,r])=>
      (source(id)||/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))&&stamp(r)&&
      (r.deleted===true?Object.keys(r).length===2:
        Object.keys(r).length===7&&date(r.day)&&task(r.s,r.n)&&typeof r.done==='boolean'&&
        int(r.minutes,1,720)&&typeof r.note==='string'&&r.note.length<=500));
  }
  function rule(day){
    const start=Math.max(...Object.keys(state.planRules||{}).map(Number).filter(n=>n<=day));
    const current=state.planRules?.[start];
    return current?{...current,start}:null;
  }
  function reason(day,r){
    if(!r?.active)return '';
    if(selectedExams().some(x=>day===Date.parse(x.date)/dayMs))return 'День ЕГЭ';
    if(r.off.includes(day))return 'Свободный день';
    if(r.rest.includes((day+3)%7))return 'Выходной';
    if(state.selected.every(s=>lastExam(s)<=day))return 'Экзамены завершены';
    return '';
  }
  // Count study days, so e.g. studying on Mondays only still rotates the numbers.
  function ordinal(day,r){
    const span=day-r.start;
    let n=Math.floor(span/7)*(7-r.rest.length);
    for(let d=day-span%7;d<day;d++)if(!r.rest.includes((d+3)%7))n++;
    for(const d of new Set([...r.off,...selectedExams().map(x=>Date.parse(x.date)/dayMs)])){
      if(d>=r.start&&d<day&&!r.rest.includes((d+3)%7))n--;
    }
    return n;
  }
  // Timed edits live outside the legacy weekTasks map, so a 3.5 client
  // can still validate a backup. Use the newest version of each shared UUID.
  function record(id){
    const old=state.weekTasks?.[id],fixed=state.planItems?.[id];
    return old&&(!fixed||old.updated>fixed.updated)?old:fixed;
  }
  function saved(){
    const ids=new Set([...Object.keys(state.weekTasks||{}),...Object.keys(state.planItems||{})]);
    return [...ids].map(id=>({id,...record(id)})).filter(row=>!row.deleted);
  }
  const minutes=rows=>rows.reduce((total,row)=>total+(row.minutes||0),0);
  function build(day,r=rule(day),entries=saved()){
    const fixed=entries.filter(row=>row.day===day);
    const why=reason(day,r);
    if(!r?.active || why)return fixed;
    const index=ordinal(day,r);
    const weight=s=>r.priority.includes(s)?2:1;
    const subjects=state.selected.filter(s=>lastExam(s)>day).sort((a,b)=>weight(b)-weight(a));
    // Keep short days useful. Rotate the leading subject in a weighted cycle.
    const slots=Math.min(subjects.length,Math.floor(r.minutes/10));
    let keys=subjects;
    let turn=()=>index;
    if(slots<subjects.length){
      const cycle=subjects.concat(subjects.filter(s=>weight(s)===2));
      const i=index%cycle.length;
      const schedule=cycle.map((_,j)=>[...new Set(cycle.slice(j).concat(cycle.slice(0,j)))].slice(0,slots));
      keys=schedule[i];
      // Rotate by appearances, not elapsed days: otherwise a 2-day cycle
      // with 2 target numbers would always pick the very same number.
      turn=s=>Math.floor(index/cycle.length)*schedule.filter(row=>row.includes(s)).length+
        schedule.slice(0,i).filter(row=>row.includes(s)).length;
    }
    const candidates=keys.filter(s=>!state.planItems?.[day+'-'+s] && !fixed.some(t=>t.s===s)
      && !state.studyDone?.[day+'-'+s]);
    // Moving/deleting a session frees its share. Other subjects should not
    // silently get longer. Explicit entries have first claim on the budget.
    const shares=keys.reduce((v,s)=>v+weight(s),0);
    const free=keys.filter(s=>!candidates.includes(s)&&!fixed.some(t=>t.s===s))
      .reduce((v,s)=>v+weight(s),0);
    let budget=Math.round(r.minutes*(shares-free)/shares)-minutes(fixed);
    let units=candidates.reduce((v,s)=>v+weight(s),0);
    const auto=[];
    for(const s of candidates){
      if(budget<1)break;
      const size=units===weight(s)?budget:Math.round(budget*weight(s)/units);
      const pool=r.targets[s]?.length?r.targets[s]:SUBJECTS[s].tasks.map((_,i)=>i+1);
      if(size>0)auto.push({id:day+'-'+s,day,s,n:pool[turn(s)%pool.length],minutes:size,note:'',done:false});
      units-=weight(s);
      budget-=size;
    }
    return fixed.concat(auto).sort((a,b)=>weight(b.s)-weight(a.s)||state.selected.indexOf(a.s)-state.selected.indexOf(b.s)||a.id.localeCompare(b.id));
  }
  function range(start,count){
    const rows=saved();
    return Array.from({length:count},(_,i)=>build(start+i,rule(start+i),rows)).flat();
  }
  function nextDay(day,s){
    for(let d=day+1;d<=Math.min(47481,day+366);d++){
      if(state.selected.includes(s)&&lastExam(s)<=d)return null;
      if(!reason(d,rule(d)))return d;
    }
    return null;
  }
  return {valid,rule,reason,record,saved,minutes,build,range,nextDay};
})();
