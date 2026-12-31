const assert=require('node:assert/strict');
const bank=require('../informatics.js');
const {aggregate,build,recommend}=require('../trainer-insights.js');
const subject={tasks:Array.from({length:27},(_,i)=>i>=25?2:1),scale:Array.from({length:30},(_,i)=>i*3)};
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
