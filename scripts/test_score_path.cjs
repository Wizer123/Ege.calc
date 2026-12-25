// Use the production scoring functions and check first attainable marks against
// every subject table. No network, UI or real student records are involved.
const assert = require('node:assert/strict');
const read = path => require('node:fs').readFileSync(__dirname+'/../'+path,'utf8');
const html = read('index.html'), admission = read('admission.js'), sim = read('simulator.js');
function section(text,begin,end) {
  const a=text.indexOf(begin), b=text.indexOf(end,a+1);
  assert(a>=0 && b>a,begin);
  return text.slice(a,b);
}
const api = new Function('bonusAt','savedDvi',[
  section(html,'const SUBJECTS =','const ID_ITEMS'),
  section(html,'function bestExamSum','function formatSubjTags'),
  section(html,'const validDvi =','const tuitionLabel'),
  section(admission,'function evaluateOffer','function breakdown'),
  section(admission,'const belowInnoMinimum=',String.fromCharCode(10)),
  section(sim,'const met =','const pageSize'),
  section(sim,'function examTargets','function card('),
  'return {SUBJECTS,bestExamSum,examTargets,evaluateOffer};'
].join('\n'))(row=>row.bonus||0,row=>row.extras||[]);

const {SUBJECTS,bestExamSum,examTargets,evaluateOffer} = api;
let tested=0;
for(const [key,subject] of Object.entries(SUBJECTS)) {
  for(let cut=1;cut<=100;cut++) {
    const initial=Math.max(0,cut-7);
    const scores=new Map([[key,initial]]);
    const targets=examTargets({s:[key],b:cut},cut,scores);
    assert.equal(targets.length,1);
    const target=targets[0];
    assert(target.mark>=cut && subject.scale[target.primary-1]<cut);
    assert.equal(subject.scale[target.primary],target.mark);
    assert.deepEqual([...scores],[[key,initial]]);
    tested++;
  }
}
const cases=[
  {s:['rus','math',['phys','inf']],b:250,c:231,bonus:5},
  {s:[['inf','phys'],'inf','rus'],b:261,c:248,min:[45,64,65]},
  {s:['rus','math','inf'],b:338,c:299,dvi:['Доп.'],dviMin:[60],extras:[60]},
  {s:['rus','math','inf'],b:300,c:240,dvi:['Доп.'],dviMin:[60],extras:[59]},
  {s:['rus','math','inf'],b:275,dvi:['Доп.']},
  {s:['rus','math','inf'],b:320},
  {s:['rus','math',['inf','phys']],b:222,official:true},
  {s:['rus','chem','inf'],b:167},
  {s:['rus','math','inf'],b:271,l:'no-source'},
  {s:['rus','inf'],b:null}
];
for(let i=0;i<45;i++) {
  const scores=new Map([['rus',70+i%31],['math',55+i],['inf',93-i],['phys',54+i]]);
  for(const row of cases) {
    const used = [];
    const best = bestExamSum(row.s,scores,row.min,used);
    if(best!==null){
      assert.equal(used.length,row.s.length);
      assert.equal(new Set(used).size,used.length);
      assert.equal(used.reduce((n,k)=>n+scores.get(k),0),best);
    }
    for(const cut of [row.b,row.c]){
      const targets=examTargets(row,cut,scores);
      const original=evaluateOffer(row,scores,new Map()).score;
      for(const [key,current] of scores){
        const variants=targets.filter(t=>t.key===key);
        let expected;
        if (cut>0 && !(original>=cut)) {
          // Scan from 100 down, without relying on the implementation's early exit.
          const candidate=new Map(scores);
          const {scale}=SUBJECTS[key];
          for(let n=scale.length-1;n>=0 && scale[n]>current;n--) {
            candidate.set(key,scale[n]);
            const {score}=evaluateOffer(row,candidate,new Map());
            if (score>=cut) expected={key,start:current,primary:n,mark:scale[n],score};
          }
        }
        assert.deepEqual(variants,expected?[expected]:[]);
        tested++;
      }
    }
  }
}
console.log('First attainable scores, minimums, DVI, zero and unknown cutoffs OK:',tested);
