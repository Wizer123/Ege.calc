// A fee is evidence of paid study, never a passing score.
const formats = ['Очная','Очно-заочная','Заочная'];
const catalogRoot = 'https://www.postupashkin.ru/catalog/';
let supplement = {}, funding = '';
let expandedCities = new WeakMap();
const compared = new Map();
const identity = r => [r._cid,r.u,r.p].join('|');
const paidAvailable = r => !!(r.tuition || r.c || r.paidSeats);
const budgetAvailable = r => !!(r.b || r.places);
async function loadPaid(){
  byId('paidNotice').textContent='Загрузка платных мест и результатов зачисления…';
  try {
    const res=await fetch('./data/paid.json',{cache:'no-store'});
    if(!res.ok) throw Error();
    supplement=await res.json();
    expandedCities=new WeakMap();
    byId('paidNotice').textContent='';
    if(citiesList.length) renderUnis(true);
    return true;
  } catch {
    byId('paidNotice').textContent='Дополнительные данные не загрузились. Доступны базовые цены. Обнови страницу для повтора.';
  }
}
// Profile-level entries checked against the HSE 2026 admissions handbook.
// Tuition in thousands, paid seats in 2026 and the separate 2025 threshold.
const hseGuide='https://www.hse.ru/mirror/pubs/share/1132535527.pdf';
const hseProfiles={
  moskva:{
    '01.03.01':[['Математика',560,25,250],['Совместная программа с ЦПМ',560,15,230]],
    '01.03.02':[['Прикладная математика и информатика',1000,220,260],['Прикладной анализ данных',1000,220,220],['Компьютерные науки и анализ данных (онлайн)',640,150,200]],
    '09.03.04':[['Программная инженерия',980,125,260],['Дизайн и разработка информационных продуктов',950,90,241],['Разработка игр и цифровых продуктов',900,50,217],['Проектирование интеллектуальных робототехнических систем',950,35,null]]
  },
  'sankt-peterburg':{'01.03.02':[['Прикладная математика и информатика',550,30,244],['Прикладной анализ данных и искусственный интеллект',610,30,249]]},
  'nizhniy-novgorod':{'09.03.04':[['Компьютерные науки и технологии',440,50,220],['Технологии искусственного и дополненного интеллекта',590,50,229]]},
  perm:{'09.03.04':[['Разработка информационных систем для бизнеса',240,40,184],['Программные системы и автоматизация процессов разработки (онлайн)',490,110,169]]}
};
function expanded(id,base){
  if(expandedCities.has(base)) return expandedCities.get(base);
  const rows=base.map(r=>({...r,format:0}));
  const index=new Map(rows.map(r=>[r.l+'|'+r.p,r]));
  const city=citiesList.find(c=>c.id===id);
  const extras=supplement[id] || {};
  for(const r of rows){
    const info=extras[r.l];
    if(info){r.gov=info.gov;r.dorm=info.dorm}
  }
  for(const [slug,info] of Object.entries(extras)){
    for(const [name,format,fees,orders,slots] of info.rows){
      const p=name+(format?' · '+formats[format]:'');
      let r=index.get(slug+'|'+p);
      if(!r){
        r={p,format,u:info.u,l:slug,gov:info.gov,dorm:info.dorm,s:[],year:2026,_cid:id,_cname:city.name};
        rows.push(r);
      }
      if(slots && !r.source && fees.length){
        r.s=slots;
        r.source=catalogRoot+slug+'/program/'+fees[0][2];
      }
      r.fees=fees;
      if(fees.length){
        const costs=fees.map(x=>x[0]);
        r.tuition=Math.min(...costs);
        r.tuitionMax=Math.max(...costs)>r.tuition?Math.max(...costs):null;
      }
      r.orders=orders.slice().sort((a,b)=>a[0]-b[0]);
      if(!format && info.u.includes('НИУ ВШЭ') && /^(Математика|Прикладная математика и информатика|Программная инженерия) \(/.test(name)){
        r.profiles=hseProfiles[id]?.[name.slice(-9,-1)];
        if(r.profiles){
          const costs=r.profiles.map(x=>x[1]*1000);
          r.tuition=Math.min(...costs);
          r.tuitionMax=Math.max(...costs)>r.tuition?Math.max(...costs):null;
        }
      }
      r.c=r.orders[0]?.[0];
      r.paidSeats=r.orders.length?r.orders[0][1]:r.profiles?null:fees.length===1?fees[0][1]:null;
    }
  }
  expandedCities.set(base,rows);
  return rows;
}
const numeric=id=>Math.max(0,Number(byId(id).value)||0);
function paidGroup(r,seats,cap){
  if(!r.orders?.length || !(seats||cap))return r;
  const match=r.orders.find(([c,n])=>(!cap||c<=cap)&&(!seats||n>=seats));
  return match?{...r,c:match[0],paidSeats:match[1]}:r;
}
function admissionFilter(){
  const form=byId('studyForm').value, seats=numeric('paidSeats'), cap=numeric('paidLimit');
  const [known,above,gov,dorm]=['known','above','gov','dorm'].map(id=>byId(id).checked);
  return (r,score)=>{
    if(form!=='' && r.format!==Number(form) || gov&&!r.gov || dorm&&!r.dorm) return false;
    if(funding==='b'&&!budgetAvailable(r) || funding==='c'&&!paidAvailable(r)) return false;
    if(known && !(funding?r[funding]:r.b||r.c)) return false;
    if(above && score===null) return false;
    if(cap||above||seats){
      const groups=r.orders?.length?r.orders:[[r.c,r.paidSeats]];
      if(!groups.some(([c,n])=>(!cap||c&&c<=cap)&&(!above||c&&score>=c)&&(!seats||n>=seats))) return false;
    }
    return true;
  };
}
function delta(score,cut){
  if(!cut||score===null) return '';
  const d=score-cut;
  const tier=d>=20?['ok','Запас']:d>=-5?['near','Близко']:d>=-15?['risk','Риск']:['low','Не хватает'];
  return `<small class="gap ${tier[0]}">${tier[1]} · ${d>0?'+':''}${d}</small>`;
}
function summary(r,score){
  return `<div class="fund-grid">${[['Бюджет',r.b,r.places],['Платное',r.c,r.paidSeats]].map(([label,cut,seats])=>
    `<div><small>${label}${r.l?' · 2026':''}</small><b>${cut||'—'}</b><small>Мест · ${seats??'—'}</small>${delta(score,cut)}</div>`).join('')}</div>
    <div class="fee-line">${r.l?formats[r.format]:'Свой вуз'} · ${tuitionLabel(r)}${r.tuition?' / год':''}</div>`;
}
function facts(r){
  if(r.official) return '<p>Приём 2026 · минимум 60 за каждый экзамен. Проходные баллы и стоимость не указаны.</p>';
  const root=catalogRoot+r.l;
  return `<p class="muted">${[r.gov?'Государственный':'',r.dorm?'Есть общежитие':''].filter(Boolean).join(' · ')}</p>
    ${r.l?'<p class="muted">Приём 2026. Показан минимальный известный балл по выбранным группам. Цена и балл могут относиться к разным профилям. Прочерк означает отсутствие данных. Сверь минимумы ЕГЭ и ДВИ с вузом.</p>':''}
    ${r.profiles?`<details><summary>Профили · справочник ВШЭ</summary>${r.profiles.map(([name,fee,n,cut])=>`<p>${name} · ${amount(fee*1000)} ₽/год · мест в 2026 году — ${n} · балл 2025 года — ${cut||'—'}</p>`).join('')}<a class="uni-source" href="${hseGuide}" target="_blank" rel="noopener">Источник ВШЭ ↗</a></details>`:''}
    ${r.orders?.length?'<b>Зачисление на платное · 2026</b>'+r.orders.map(([c,n,id,name])=>`<p><a class="uni-source" target="_blank" rel="noopener" href="${root}/priem-2026/list/${id}">${safe(name||'Группа №'+id)} ↗</a> · ${c} балл. · мест ${n??'—'}</p>`).join(''):''}
    ${r.tuition?`<label>Срок обучения, лет<input id="duration" type="number" min="1" max="10" step="0.5" placeholder="Например, 4"></label>
    <p id="costResult"></p><p class="muted">По цене 2026/27 без индексации. В месяц — средний расход, график оплаты уточни в вузе.</p>`:''}`;
}
function wireCost(r){
  const input=byId('duration');
  if(!input)return;
  input.oninput=()=>{
    const n=input.valueAsNumber;
    const price=k=>tuitionLabel({tuition:Math.round(r.tuition*k),tuitionMax:Math.round(r.tuitionMax*k)});
    byId('costResult').textContent=!input.value?'':input.validity.valid?`За весь срок · ${price(n)}. В месяц · ${price(1/12)}`:'Укажи от 1 до 10 лет с шагом 0,5.';
  };
}
function chooseFunding(key){
  funding=key;
  document.querySelectorAll('[data-fund]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fund===key)));
}
byId('funding').onclick=e=>{
  if(e.target.dataset.fund===undefined)return;
  chooseFunding(e.target.dataset.fund);
  renderUnis(true);
};
function compareToggle(r){
  const k=identity(r);
  if(compared.has(k))compared.delete(k);
  else if(compared.size<5)compared.set(k,r);
  else return;
  state.comparisonKeys=[...compared.keys()];
  saveState();
  updateCompareCount();
  renderUnis();
}
function updateCompareCount(){
  byId('showCompare').hidden=!compared.size;
  byId('showCompare').textContent=`Сравнить · ${compared.size} из 5`;
}
function compareView(){
  const dialog=byId('comparison');
  const scores=new Map(state.selected.map(k=>[k,getSec(k)]));
  const bonus=getIdPts();
  dialog.innerHTML='<div class="sheet-head"><b>Сравнение</b><button id="closeCompare">Закрыть ×</button></div>'+
    `<p>Достижения · +${bonus} из 10</p><p class="muted">Запас рассчитан по известным проходным баллам. Результаты прошлых лет не гарантируют поступление.</p>`+
    [...compared.values()].map((r,i)=>{
      const sum=r.s?.length && (!r.l||r.source)?bestExamSum(r.s,scores):null;
      const d=savedDvi(r);
      const total=sum===null||Math.max(r.b||0,r.c||0)>((r.s?.length||0)+(r.dvi?.length||0))*100+10||r.dvi?.length&&!(d.length===r.dvi.length&&d.every(validDvi))?null:sum+getIdPts()+d.reduce((a,b)=>a+b,0);
      return `<section><b>${safe(r.u)} · ${safe(r._cname)}</b><p>${safe(r.p)}</p><p>${total===null?'Недостаточно данных для расчёта':`ЕГЭ ${sum} + ИД ${bonus}${d.length?' + ДВИ '+d.reduce((a,b)=>a+b,0):''} = <b>${total}</b>`}</p>
        ${r.official?'<p>Минимум 60 за каждый ЕГЭ</p>':''}
        ${summary(r,total)}
        ${total!==null && bonus && (r.b||r.c)?`<p class="muted">Без достижений · ${total-bonus} б. ${[r.b,r.c].some(c=>c&&total>=c&&total-bonus<c)?'Достижения помогают достичь порога.':''}</p>`:''}<button class="btn-sec" data-drop="${i}">Убрать</button></section>`;
    }).join('');
  byId('closeCompare').onclick=()=>dialog.close();
  dialog.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{
    compareToggle([...compared.values()][Number(b.dataset.drop)]);
    if(compared.size)compareView();else dialog.close();
  });
  if(!dialog.open)dialog.showModal();
}
byId('showCompare').onclick=compareView;

async function restoreComparison(){
  if(!Array.isArray(state.comparisonKeys))return;
  const keys=state.comparisonKeys.filter(k=>typeof k==='string').slice(0,5);
  const ids=[...new Set(keys.map(k=>k.split('|')[0]))].filter(id=>citiesList.some(c=>c.id===id));
  await Promise.allSettled(ids.map(id=>fetchOneCity(id)));
  if(compared.size)return;
  for(const k of keys){
    const id=k.split('|')[0];
    if(!ids.includes(id)||!cityCache[id])continue;
    const custom=state.customUnis.filter(r=>r.city===id).map(r=>({...r,_cid:id,_cname:citiesList.find(c=>c.id===id).name}));
    const row=custom.find(r=>identity(r)===k)||expanded(id,cityCache[id]).find(r=>identity(r)===k);
    if(row)compared.set(k,row);
  }
  updateCompareCount();
}

const belowInnoMinimum=scores=>[scores.get('math'),scores.get('rus'),Math.max(scores.get('inf')||0,scores.get('phys')||0)].some(n=>!(n>=60));
const innopolisRows=[
  'Инженерия информационных систем',
  'Анализ данных и искусственный интеллект',
  'Математические основы искусственного интеллекта',
  'AI360: Инженерия данных',
  'Робототехника'
].map((name,i)=>({
  _cid:'innopolis',_cname:'Иннополис',u:'Университет Иннополис',l:'innopolis',official:true,
  p:name+(i===4?' (15.03.06)':' (09.03.01)'),year:2026,s:['math',['inf','phys'],'rus'],
  source:'https://innopolis.university/upload/iblock/509/kee7pdyxhb1e2tqijmrbvikq14nb00fi/%D0%9F%D1%80%D0%B0%D0%B2%D0%B8%D0%BB%D0%B0_%D0%BF%D1%80%D0%B8%D0%B5%D0%BC%D0%B0_%D0%92%D0%9E_%D0%BD%D0%BE%D0%B2%D0%B0%D1%8F_%D1%80%D0%B5%D0%B4%D0%B0%D0%BA%D1%86%D0%B8%D1%8F.pdf#page=49'
}));
