const assert = require('node:assert/strict');
const bank = require('../informatics.js');
const files = require('../informatics-files.js');

assert.equal(bank.length,300);
assert.equal(bank.entries.length,8100);
assert.equal(bank.papersFor(0).length,300);
for(const level of [1,2,3]){
  const papers=bank.papersFor(level);
  assert.equal(papers.length,60);
  for(const v of papers)assert.ok(bank.paper(v).every(t=>t.level===level));
  assert.equal(bank.entries.filter(t=>t.level===level).length,2700);
  for(const topic of bank.topics)
    assert.ok(100===(bank.entries.filter(t=>t.number===topic.number && t.level===level).length));
}
assert.throws(()=>bank.paper(301), RangeError);
for(let v=121;v<=240;v++){
  if(v>140 && v<=200)continue;
  const paper=bank.paper(v);
  for(const level of [1,2,3])assert.equal(paper.filter(t=>t.level===level).length,9);
  assert.equal(new Set(paper.slice(18,21).map(t=>t.type)).size,1);
}
assert.throws(()=>bank.paper(0), RangeError);
assert.ok(new Set(bank.entries.map(e=>e.number+':'+e.title)).size>=110);
const letters=bank.get('2.1');
assert.equal(bank.grade(letters, [letters.answer[0].toUpperCase()]), 1);
assert.ok(bank.issue(letters, ['yyyx']));
assert.equal(bank.grade(bank.get('4.1'), ['0'.repeat(4)]), 0);
assert.equal(bank.grade(bank.get('4.1'), ['0']), 0);
assert.equal(bank.grade(bank.get('13.28'), ['0']), 1);
assert.equal(bank.grade(bank.get('13.28'), ['']), 0);
assert.ok(bank.issue(bank.get('20.1'), ['17', '10']));
assert.ok(bank.issue(bank.get('5.1'), ['26.0']));
assert.ok(bank.issue(bank.get('17.2'), ['1','-27'])===null);
const neg=bank.get('17.2');
assert.equal(bank.grade(neg,['78','−9626']),1);
assert.equal(bank.issue(neg,['78','−9626']),null);
assert.ok(bank.issue(neg,['−78','−9626']));
assert.ok(bank.issue(neg,['78','9−626']));
assert.equal(bank.grade(bank.get('16.2'),['1 031 106']),1);
assert.ok(bank.issue(bank.get('16.2'),['10 31 106']));
assert.equal(bank.grade(bank.get('4.1'),['0 00']),0);
const multi=bank.get('25.1');
const typo=multi.answer.map(String);
typo[7]='0';
assert.deepEqual(bank.feedback(multi,typo).indices,[7]);
assert.match(bank.feedback(multi,typo).message,/4/);
assert.match(bank.feedback(bank.get('26.1'),['614','379']).message,/поряд/);
assert.match(bank.feedback(bank.get('4.1'),['0']).message,/нул/);
for (let v=1;v<=bank.length;v++) {
  const rows=bank.paper(v);
  assert.deepEqual(rows.map(t=>t.number),Array.from({length:27},(_,i)=>i+1));
  assert.ok(rows.every(t=>t.variant===v));
  const paper=rows.map(t=>bank.get(t.id));
  assert.deepEqual(paper.filter(t=>t.source).map(t=>t.number),bank.fileNumbers);
  let sum=0;
  for(const task of paper){
    const got=task.answer.map(String);
    const id=task.id;
    assert.equal(bank.grade(task,[]),0,id);
    assert.equal(bank.issue(task,got),null,id);
    assert.ok(bank.issue(task,[]),id);
    assert.equal(bank.issue(task,[],true),null,id);
    assert.deepEqual(bank.feedback(task,got),{indices:[],message:''},id);
    sum+=bank.grade(task,got);
    if(task.number>=26) {
      assert.equal(bank.grade(task,[got[0],'']),1,id);
      assert.equal(bank.grade(task,['',got[1]]),1,id);
      assert.equal(bank.grade(task,got.slice().reverse()),got[0]===got[1]?2:1,id);
    }
    if(task.number===25){
      assert.equal(bank.grade(task,got.slice(0,9)),0,id);
      assert.equal(bank.grade(task,got.slice().reverse()),0,id);
    }
    if(task.source && v===1){
      const a=files.build(task.source).data;
      const b=files.build(bank.get(id).source).data;
      assert.deepEqual(a,b);
    }
  }
  assert.equal(sum,29);
}
console.log('300 papers, file sets, text, leading zeros, ordered and partial scores OK');
