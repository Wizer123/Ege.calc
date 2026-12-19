const assert=require('node:assert/strict');
const read=file=>require('node:fs').readFileSync(__dirname+'/../'+file,'utf8');
const html=read('index.html'), study=read('study.js');
const state={selected:['inf'],singleMocks:[],examDays:{inf:19}};
const {SUBJECTS,taskReport,assignments,lastExam}=new Function('state',
  html.slice(html.indexOf('const SUBJECTS ='),html.indexOf('const ID_ITEMS'))+
  html.slice(html.indexOf('function selectedExams'),html.indexOf('function setExamDay'))+
  html.slice(html.indexOf('function subjectGoal('),html.indexOf('function changeGoal'))+
  study.slice(0,study.indexOf('function renderStudy'))+
  'return {SUBJECTS,taskReport,assignments,lastExam}')(state);
for(const [s,{tasks,max}] of Object.entries(SUBJECTS)){
  assert.equal(tasks.reduce((a,b)=>a+b),max);
  assert.equal(taskReport(s,[{s,v:99},{s,points:[]}]).count,0);
  const report=taskReport(s,[{s,points:tasks},{s,points:tasks.map(()=>0)}]);
  assert.equal(report.count,2);
  assert(report.items.every(t=>t.percent===50));
  assert(report.best.gain>0);
}
const points=SUBJECTS.inf.tasks.slice();
points[26]=1;
state.singleMocks.push({s:'inf',points});
const result=taskReport('inf',state.singleMocks);
assert.equal(result.items[0].number,27);
assert.equal(result.items[0].percent,50);
assert.equal(result.best.gain,2);
const exam=Date.UTC(2027,5,19)/86400000;
assert.equal(lastExam('inf'),exam);
assert.deepEqual(assignments('inf',exam),[]);
assert.match(assignments('inf',exam-2)[0],/№27/);
assert.match(assignments('inf',exam-7)[0],/пробник/);
console.log('Аналитика и календарь проверены');
