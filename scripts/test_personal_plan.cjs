// Pure checks. No browser, saved profile or network needed.
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(__dirname+'/../personal-plan.js','utf8');
const start=20816; // Tuesday 29 Dec 2026, local calendar day number.
const subjects={rus:27,math:19,inf:27,phys:26,chem:34};
const defs=Object.fromEntries(Object.entries(subjects).map(([s,n])=>[s,{tasks:Array(n)}]));
const state={selected:['rus','math','inf']};
const exams=()=>state.selected.map((key,i)=>({key,date:'2027-06-'+[4,7,19,10,1][i].toString().padStart(2,'0')}));
const last=s=>Date.parse(exams().find(x=>x.key===s).date)/86400000;
const p=Function('SUBJECTS','state','selectedExams','lastExam','dayMs',src+';return personalPlan')(defs,state,exams,last,86400000);
const r={active:true,minutes:120,priority:['inf'],rest:[6],off:[start+4],targets:{inf:[5,14,16]},updated:1};
state.planRules={[start]:r};
assert(p.valid(state));
assert.equal(p.rule(start-1),null);
assert.equal(p.build(start-1).length,0);
assert.deepEqual(p.build(start).map(t=>[t.s,t.minutes]),[['inf',60],['rus',30],['math',30]]);
assert.deepEqual(p.build(start+4),[]);
assert.deepEqual(p.build(start+5),[]);
assert.equal(p.nextDay(start+3,'inf'),start+6);
assert.equal(p.build(start+6)[0].n,14);
for(const exam of exams())assert.equal(p.build(last(exam.key)).length,0);
assert(p.build(last('rus')+1).every(row=>row.s!=='rus'));
assert.equal(p.build(last('inf')+1).length,0);
for(const change of [{off:[-1]},{rest:[0,1,2,3,4,5,6]},{minutes:0},{minutes:121.5},{targets:{math:[20]}},{targets:{abc:[]}},{priority:['inf','inf']},{active:1}]){
  assert(!p.valid({planRules:{[start]:{...r,...change}}}));
}
const original=p.build(start)[0];
const {id,...data}=original;
state.planItems={[id]:{...data,day:start+1,updated:2}};
assert(p.valid(state));
assert.equal(p.minutes(p.build(start)),60);
assert.equal(p.minutes(p.build(start+1)),120);
assert.equal(p.range(start,7).filter(t=>t.id===id).length,1);
state.planItems[id]={updated:3,deleted:true};
assert(p.valid(state));
assert(!p.range(start,7).some(t=>t.id===id));
assert(p.build(start+1).some(t=>t.s==='inf'&&t.n===14));
delete state.planItems;
let checked=0;
for(let count=1;count<=5;count++){
 state.selected=Object.keys(subjects).slice(0,count);
 for(const minutes of [10,15,25,30,45,61,90,100,120,141,720]){
  for(let mask=0;mask<2**count;mask++){
   const priority=state.selected.filter((_,i)=>mask & 1<<i);
   const cfg={...r,start,minutes,priority,rest:[],off:[],targets:Object.fromEntries(state.selected.map(s=>[s,[1,2]]))};
   const seen=new Set();
   for(let d=start;d<start+20;d++){
    const rows=p.build(d,cfg);
    assert.equal(p.minutes(rows),minutes);
    assert(rows.every(t=>t.minutes>0 && Number.isInteger(t.minutes) && [1,2].includes(t.n)));
    assert.equal(new Set(rows.map(t=>t.s)).size,rows.length);
    rows.forEach(t=>seen.add(t.s+t.n));
    checked++;
   }
   assert.equal(seen.size,count*2);
  }
 }
}
console.log(checked,'daily allocations, rest days, exams, rotation, validation and transfers OK');
