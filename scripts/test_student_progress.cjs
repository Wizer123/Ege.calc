const assert=require('node:assert/strict');
const read=file=>require('node:fs').readFileSync(__dirname+'/../'+file,'utf8');
const html=read('index.html'), study=read('study.js');
const fragment=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const {SUBJECTS,studentProgress:p}=Function(
  fragment('const SUBJECTS =','const ID_ITEMS')+
  fragment('function subjectHistory','function mockStats')+
  study.slice(0,study.indexOf('function taskReport'))+
  read('student-progress.js')+';return {SUBJECTS,studentProgress}')();
const row=(id,errors=[])=>{
  const points=SUBJECTS.inf.tasks.map((v,i)=>v-Number(errors.includes(i+1)));
  return {id,s:'inf',points,v:SUBJECTS.inf.scale[points.reduce((a,b)=>a+b)]};
};
const empty={singleMocks:[],fullMocks:[]};
const mock=(singleMocks,fullMocks=[])=>p.subject({singleMocks,fullMocks},'inf',90);
const plan={items:[],old:[{s:'inf',done:false},{s:'rus',done:false}]};
const blank=mock([]);
assert.deepEqual(blank,{key:'inf',goal:90,last:null,gap:null,comparison:null,recovered:[],weak:[]});
assert.equal(mock([{id:1,s:'inf',v:0}]).gap,90);
assert.equal(mock([row(1)]).gap,0);
assert.deepEqual(mock([row(1,[5]),row(1)]).recovered,[]);
const data={singleMocks:[row(5,[14]),row(3),row(2,[14,26]),row(4,[14,26]),row(1,[14,26])],
  fullMocks:[{id:6,scores:{inf:83,rus:53},sum:136},{id:7,scores:{math:100}}]};
const before=JSON.stringify(data);
const inf=p.subject(data,'inf',90),rus=p.subject(data,'rus',80);
assert.equal(inf.last,83);
assert.equal(inf.gap,7);
assert.deepEqual(inf.recovered,[14,26]); // regained #26 twice, #14 slipped again
assert.deepEqual(inf.weak,[{n:14,misses:4,total:5}]);
assert.equal(rus.comparison,null);
assert.equal(rus.last,53);
assert.deepEqual(inf.comparison,{previous:(2*row(1,[14,26]).v+100)/3,
  recent:(row(4,[14,26]).v+row(5,[14]).v+83)/3});
assert.equal(JSON.stringify(data),before);
assert.deepEqual(mock([{s:'inf',id:1,v:48,points:[]}]).weak,[]);
const subjects=[rus,inf];
assert.equal(p.next(plan,subjects).n,14);
assert.equal(p.next({...plan,why:'Выходной'},subjects),null);
assert.equal(p.next({...plan,r:{active:true}},subjects),null);
assert.equal(p.next({...plan,old:[]},subjects),null);
assert.equal(p.next({...plan,old:[{s:'inf',done:true}]},subjects),null);
const fixed={id:'manual',s:'rus',n:8,minutes:20};
assert.deepEqual(p.next({...plan,items:[fixed]},subjects),
  {source:'plan',key:'rus',n:8,minutes:20,id:'manual'});
const weak=[{n:7,open:1,attempts:3,right:2}];
assert.equal(p.next(plan,[blank],weak).source,'trainer');
assert.equal(p.next(plan,[rus],weak).source,'schedule');
assert.equal(p.next(plan,[blank]).source,'schedule');
assert.equal(p.next(plan,[inf,{...rus,weak:[{n:4,misses:2,total:2}]}]).key,'rus');
assert.equal(p.next(plan,[inf],weak).source,'mock');
assert.deepEqual(plan.old,[{s:'inf',done:false},{s:'rus',done:false}]);
console.log('Student progress, trends, corrections, evidence and schedule constraints OK');
