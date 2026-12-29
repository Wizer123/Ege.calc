const assert = require('node:assert/strict');
const bank = require('../informatics.js');
const files = require('../informatics-files.js');

assert.equal(bank.length, 60);
assert.throws(()=>bank.paper(61), RangeError);
assert.throws(()=>bank.paper(0), RangeError);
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
console.log('60 papers, file sets, text, leading zeros, ordered and partial scores OK');
