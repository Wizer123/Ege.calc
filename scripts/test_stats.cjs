const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(__dirname + '/../index.html','utf8');
const {subjectHistory, mockStats} = new Function(
  html.slice(html.indexOf('function subjectHistory'), html.indexOf('function drawChart')) +
  'return {subjectHistory, mockStats}')();
const data = {
  fullMocks:[{id:2,scores:{inf:68}},{id:4,scores:{math:99}}],
  singleMocks:[{id:1,s:'inf',v:56},{id:3,s:'inf',v:76},{id:5,s:'inf',v:78},{id:6,s:'inf',v:83}]
};
const list = subjectHistory(data,'inf');
assert.deepEqual(list.map(m=>m.v),[56,68,76,78,83]);
assert.equal(list[1].full,true);
assert.deepEqual(mockStats(list.map(m=>({val:m.v})),90),
  {last:83,delta:5,best:83,mean:72.2,percent:92,gap:7});
assert.equal(mockStats([],80),null);
assert.deepEqual(mockStats([{val:0}],80),{last:0,delta:null,best:0,mean:0,percent:0,gap:80});
assert.equal(mockStats([{val:269}],270).percent,99);
assert.equal(mockStats([{val:100},{val:90}],80).delta,-10);
assert.equal(mockStats([{val:100}],80).percent,100);
