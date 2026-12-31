const assert=require('node:assert/strict');
const bank=require('../informatics.js');
const {aggregate,build,recommend,five}=require('../trainer-insights.js');
const subject={tasks:Array.from({length:27},(_,i)=>i>=25?2:1),scale:Array.from({length:30},(_,i)=>i*3)};
// A single complete attempt should not create 300 variants per number.
const sparse=Object.fromEntries(bank.topics.map(t=>[t.number+'.1',{tries:1,wins:1}]));
const originals=bank.topics.map(t=>t.types);
let reads=0;
for(const t of bank.topics){
  t.types=new Proxy(t.types,{get(target,key){
    if(['0','1','2'].includes(key))reads++;
    return target[key];
  }});
}
const attempt=aggregate(bank,sparse,[],subject,0);
bank.topics.forEach((t,i)=>{t.types=originals[i]});
assert.ok(attempt.rows.every(r=>r.attempts===1 && r.right===1));
assert.equal(reads,bank.topics.length);
const flags={'8.3':{result:'wrong'},'5.1':{tries:3,wins:2,timed:2,ms:24000}};
const old=aggregate(bank,flags,[],subject,0);
assert.equal(old.rows[7].attempts,0);
assert.equal(old.rows[4].percent,'67%');
assert.equal(old.rows[4].time,'0:12');
assert.equal(old.forecast,null);
assert.ok(recommend(old).includes(8));
const papers=[1,2,3,4,5,6].map(v=>({v,score:subject.tasks.map((_,i)=>Number(i<v))}));
const stats=aggregate(bank,flags,papers,subject,0);
assert.equal(stats.forecast,9);
assert.equal(stats.rows[4].attempts,9);
assert.equal(stats.rows[4].right,4);
assert.equal(stats.rows[4].time,'0:12');
assert.equal(stats.rows[26].time,'—');
for(const level of [0,1,2,3]){
  const pool=n=>bank.entries.filter(t=>t.number===n && (!level||level===t.level));
  for(const numbers of [[5],[2,8],[19,20,21],[1,2,3,4],[1,3,17,26,27],bank.topics.map(t=>t.number)]){
    // Identical random draws must still produce five new tasks, even after solving everything.
    for(const rand of [()=>0,()=>0.99999]){
      const prev=five(numbers,pool,flags,[],rand).map(row=>row.id);
      const solved=Object.fromEntries(numbers.flatMap(n=>pool(n).map(row=>[row.id,{result:'right'}])));
      const next=five(numbers,pool,solved,prev,rand);
      assert.equal(next.length,5);
      assert.equal(new Set(next.map(row=>row.id)).size,5);
      assert.equal(new Set(next.map(row=>row.number)).size,Math.min(5,numbers.length));
      assert.ok(next.every(row=>numbers.includes(row.number) && !prev.includes(row.id) && (!level||level===row.level)));
      if(numbers[0]===19){
        assert.equal(new Set(next.slice(0,3).map(row=>row.variant)).size,1);
        assert.notEqual(next[0].variant,next[3].variant);
      }
    }
  }
  const rows=aggregate(bank,flags,papers,subject,level);
  assert.equal(rows.rows[0].attempts,level?2:6);
  assert.equal(rows.forecast,9);
  for(const smart of [true,false]){
    const q=build(bank.topics.map(t=>t.number),pool,flags,smart);
    assert.ok(q.every((t,i)=>t.number===i+1 && (!level||t.level===level)));
    assert.equal(new Set(q.slice(18,21).map(t=>t.variant)).size,1);
    if(smart&&(!level||level===bank.get('8.3').level))assert.equal(q[7].id,'8.3');
  }
  assert.equal(new Set(recommend(rows)).size,5);
}
console.log('Forecast, timing, legacy flags, priorities, all levels and linked games OK');
