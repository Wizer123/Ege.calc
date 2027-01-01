// Read-only projection of existing results. Never add a second counter to the saved profile.
const studentProgress=(()=>{
  function subject(data,key,goal){
    const history=subjectHistory(data,key);
    const last=history.at(-1)?.v ?? null;
    const mean=rows=>rows.reduce((sum,m)=>sum+m.v,0)/rows.length;
    const comparison=history.length<6?null:{
      previous:mean(history.slice(-6,-3)), recent:mean(history.slice(-3))
    };
    // A score without a breakdown is useful for the trend, never for diagnosing a task.
    const details=history.filter(m=>hasTaskBreakdown(key,m));
    const recovered=[], weak=[];
    SUBJECTS[key].tasks.forEach((max,i)=>{
      let missedAt=null, corrected=false, misses=0;
      for(const m of details){
        if(m.points[i]<max){
          missedAt=m.id;
          misses++;
        }else if(missedAt!==null && m.id>missedAt)corrected=true;
      }
      if(corrected)recovered.push(i+1);
      if(misses && details.at(-1).points[i]<max){
        weak.push({n:i+1,misses,total:details.length});
      }
    });
    weak.sort((a,b)=>b.misses-a.misses || a.n-b.n);
    return {key,goal,last,gap:last===null?null:Math.max(0,goal-last),comparison,recovered,weak};
  }

  // planUI.summary is the authority on attendance, manual changes and days off.
  function next(plan,subjects,trainerWeak=[]){
    const fixed=plan.items.find(row=>!row.done);
    if(fixed)return {source:'plan',key:fixed.s,n:fixed.n,minutes:fixed.minutes,id:fixed.id};
    if(plan.why || plan.r?.active)return null;
    const pending=new Set(plan.old.filter(row=>!row.done).map(row=>row.s));
    const candidates=subjects.filter(s=>pending.has(s.key)).map(s=>{
      const issue=s.weak[0];
      const training=s.key==='inf' && trainerWeak[0];
      const reason=issue?{source:'mock',...issue}:s.review?{source:'journal',...s.review}:training?
        {source:'trainer',n:training.n,open:training.open,attempts:training.attempts,right:training.right}:
        {source:'schedule'};
      return {key:s.key,gap:s.gap,...reason};
    });
    candidates.sort((a,b)=>Number(b.source!=='schedule')-Number(a.source!=='schedule') ||
      (b.gap??0)-(a.gap??0));
    return candidates[0]??null;
  }
  return {subject,next};
})();
