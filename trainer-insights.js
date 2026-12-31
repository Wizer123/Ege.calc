/* History is local. Legacy per-task flags encode only the last outcome, never an attempt count. */
const trainerInsights=(()=>{
  const count=x=>Number.isSafeInteger(x)&&x>0?x:0;
  const sum=values=>values.reduce((a,b)=>a+b,0);
  function aggregate(bank,records,papers,subject,level){
    const rows=bank.topics.map(t=>({n:t.number,title:t.title,attempts:0,right:0,timed:0,ms:0,open:0}));
    const matches=entry=>entry && (!level || entry.level===level);
    for(const [id,r] of Object.entries(records)){
      const entry=bank.lookup(id);
      if(!r || !matches(entry))continue;
      const row=rows[entry.number-1];
      row.open+=Number(r.result==='wrong');
      row.attempts+=count(r.tries);
      row.right+=Math.min(count(r.tries),count(r.wins));
      row.ms+=count(r.ms);
      row.timed+=count(r.timed);
    }
    for(const paper of papers){
      paper.score.forEach((value,i)=>{
        if(!matches(bank.lookup((i+1)+'.'+paper.v)))return;
        const row=rows[i];
        row.attempts++;
        if(value===subject.tasks[i])row.right++;
        const elapsed=count(paper.times?.[i]);
        if(elapsed){row.timed++;row.ms+=elapsed}
      });
    }
    for(const row of rows){
      row.rate=row.attempts?row.right/row.attempts:null;
      row.percent=row.rate===null?'—':Math.round(row.rate*100)+'%';
      const sec=row.timed?Math.max(1,Math.round(row.ms/row.timed/1000)):0;
      row.time=sec?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'—';
    }
    // Smooth small samples, giving unresolved errors priority over equally accurate topics.
    const risk=r=>(r.attempts-r.right+1)/(r.attempts+2)+Math.min(3,r.open)*0.1;
    const weak=rows.filter(r=>r.open || (r.attempts && r.rate<0.8))
      .sort((a,b)=>risk(b)-risk(a)||a.n-b.n);
    const scores=papers.slice(0,5).map(p=>subject.scale[sum(p.score)]);
    return {rows,weak,scores,forecast:scores.length?Math.round(sum(scores)/scores.length):null};
  }

  function build(numbers,pool,records,smart,random=Math.random){
    let game;
    const isGame=n=>n>=19 && n<=21;
    const gameNumbers=numbers.filter(isGame);
    return numbers.map(n=>{
      const choices=pool(n);
      if(isGame(n) && game)return choices.find(x=>x.variant===game);
      const rank=x=>{
        const progress=(isGame(n)?gameNumbers:[n]).map(k=>records[k+'.'+x.variant]?.result);
        if(smart && progress.includes('wrong'))return 2;
        return progress.includes('right')?0:1;
      };
      const best=Math.max(...choices.map(rank));
      const candidates=choices.filter(x=>rank(x)===best);
      const picked=candidates[Math.floor(random()*candidates.length)];
      if(isGame(n))game=picked.variant;
      return picked;
    });
  }

  // One pass through the selected numbers before repeating any number.
  function five(numbers,pool,records,previous=[],random=Math.random){
    if(!numbers.length)return [];
    const used=new Set(previous);
    const queue=[];
    const fresh=n=>pool(n).filter(row=>{
      if(n>=19 && n<=21)return ![19,20,21].some(k=>used.has(k+'.'+row.variant));
      return !used.has(row.id);
    });
    while(queue.length<5){
      const bag=[...numbers], pass=[];
      while(bag.length && queue.length+pass.length<5){
        pass.push(...bag.splice(Math.floor(random()*bag.length),1));
      }
      for(const row of build(pass,fresh,records,false,random)){
        queue.push(row);
        used.add(row.id);
      }
    }
    return queue;
  }

  function recommend({weak,rows},random=Math.random){
    const rest=rows.filter(row=>!weak.includes(row)).map(row=>({...row,random:random()}));
    rest.sort((a,b)=>a.attempts-b.attempts || a.random-b.random);
    return [...weak,...rest].slice(0,5).map(row=>row.n);
  }
  // A single visible exercise owns the clock. Charge the old slot before navigation.
  function stopwatch(){
    let slot;
    const flush=()=>{
      if(!slot)return;
      const now=performance.now();
      slot.add(Math.round(now-slot.since));
      slot.since=now;
    };
    const stop=()=>{flush();slot=null};
    const start=add=>{
      stop();
      if(!document.hidden)slot={since:performance.now(),add};
    };
    return {start,stop,flush};
  }
  return {aggregate,build,five,recommend,stopwatch};
})();
if(typeof module!=='undefined' && module.exports)module.exports=trainerInsights;
