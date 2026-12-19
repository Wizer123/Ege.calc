const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(__dirname + '/../index.html','utf8');
const fields = {};
const document = {getElementById(id) { return fields[id] ??= {}; }};
const subjects = new Function(html.slice(html.indexOf('const SUBJECTS ='), html.indexOf('const ID_ITEMS')) + 'return SUBJECTS')();
for (const [key,s] of Object.entries(subjects)) {
  const change = new Function('document','SUBJECTS','activeSubj','primaryScore',
    'const state={};function saveState(){}'+html.slice(html.indexOf('function subjectGoal'),html.indexOf('function renderRingCard'))+'return changeGoal')(document,subjects,key,()=>0);
  for(let target=1;target<=100;target++) {
    document.getElementById('goalRange').value = target;
    change(0);
    const n = Number(fields.goalMinimum.textContent.split(' ')[0]);
    assert(s.scale[n]>=target && s.scale[n-1]<target,key);
    assert.equal(fields.goalLoss.textContent, s.max - n);
    assert(fields.goalExample.textContent,key+' '+target);
  }
}
console.log('Проверено целей:',Object.keys(subjects).length*100);
