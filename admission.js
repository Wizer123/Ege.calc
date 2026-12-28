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
    // Selections made before paid.json arrived still point to the base rows.
    for(const [key,old] of compared){
      if(!old.l || !cityCache[old._cid])continue;
      const fresh=expanded(old._cid,cityCache[old._cid]).find(r=>identity(r)===key);
      if(fresh)compared.set(key,fresh);
    }
    if(byId('comparison').open)compareView();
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
// The group-level catalog remains available to restore existing saved entries.
const hseSlug='gosudarstvennyy-universitet-vysshaya-shkola-ekonomiki';
const regionalHse={
  'sankt-peterburg':'hseSpb','nizhniy-novgorod':'hseNn',perm:'hsePerm'
};
function campusSources(host,path,exams,seats,fees,results){
  const root='https://'+host+'.hse.ru/';
  const page=root+path+'/';
  return [['Испытания',page+exams],['Места',page+seats],['Цена 2026',page+fees],
    ['Общежития',root+'dormitory/'],['Справочник ВШЭ',hseGuide],
    ...results.map(([label,slug])=>[label,page+slug])];
}
const uustRoot='https://uust.ru/admission/bachelor-and-specialist/';
const profileSources={
  politeh:[
    ['Бюджет 2026','https://mospolytech.ru/upload/iblock/8a7/yzt1mwrx208lhvkb7iqqsz7gyw1gsxtp/Otchet_priemnoy_komissii_B_S_10092026.pdf'],
    ['Бюджет 2025','https://mospolytech.ru/upload/iblock/eda/xej45gxxhmlfqfdpkkh903x1mxlltpnd/Otchet-priemnoy-komissii-Moskovskogo-Politekha-za-2025-god-_bakalavriat_-spetsialitet_.pdf']
  ],
  misis:[
    ['Испытания и минимумы','https://misis.ru/applicants/admission/baccalaureate-and-specialty/list/perechen_vstupitel_nyhispytanii/'],
    ['Проходные баллы','https://misis.ru/applicants/admission/baccalaureate-and-specialty/list/prohodnyebally/']
  ],
  uust:[
    ['Испытания и минимумы',uustRoot+'entrance-tests/2026/'],
    ['Бюджет',uustRoot+'passing-scores/2026/?funding=budget'],
    ['Платное',uustRoot+'passing-scores/2026/?funding=contract'],
    ['Места',uustRoot+'adm-plan/2026/'],['Цена 2026',uustRoot+'tuition-fees/2026/']
  ],
  hseSpb:campusSources('spb','ba','minimum','kolbak','fee',
    [2024,2025,2026].map(y=>['Баллы '+y,'statistics'+y])),
  hseNn:campusSources('nnov','bacnn','minpoints','numbs','commbak',[['Итоги приёма','statist']]),
  hsePerm:campusSources('perm','bacalavr','minball','br','forms_of_contracts',[['Бюджет 2026','oldballs']]),
  hse:[
    ['Испытания','https://ba.hse.ru/minkrit'],['Места','https://ba.hse.ru/kolmest'],
    ['ИД','https://ba.hse.ru/dost'],['Цена 2026','https://ba.hse.ru/price'],
    ['Цена 2025','https://ba.hse.ru/mirror/pubs/share/1046357165.pdf'],
    ...[2024,2025,2026].map(y=>['Баллы '+y,'https://ba.hse.ru/result'+y])
  ],
  kfu:[
    ['План и экзамены','https://admissions.kpfu.ru/wp-content/uploads/2026/06/plan_priema_2026_2027-bakalavriat-speczialitet-1.pdf'],
    ['Цена 2026','https://admissions.kpfu.ru/wp-content/uploads/2026/11/15.05.2026_01-03_487_safin-l.r._urazova-a.r_compressed.pdf'],
    ['ИТИС КФУ','https://kpfu.ru/itis/admissions'],['Итоги КФУ','https://admissions.kpfu.ru/wp-content/uploads/2026/10/itogi-priema-kazan.pdf']],
  spbpu:[2025,2026].map(y=>['СПбПУ '+y,'https://www.spbstu.ru/upload/sveden/competition'+y+'.pdf']),
  itmo:[['Итоги ИТМО','https://abit.itmo.ru/ru/bachelor']]
};
const courseCode=r=>r.groupCode||r.p.match(/\b\d{2}\.0[35]\.\d{2}\b/)?.[0]||'';
// The catalog has no city file for some branches. An empty base lets the
// existing loader, offline cache and saved-list resolver use the same path.
function addUniversityCities(){
  const additions={...(typeof archive26==="undefined"?{}:archive26),...(typeof uust26==='undefined'?{}:uust26),
    ...(typeof branches26==='undefined'?{}:branches26)};
  for(const [id,campus] of Object.entries(additions)){
    if(citiesList.some(c=>c.id===id))continue;
    citiesList.push({id,name:campus.name,count:campus.rows.length});
    cityCache[id]=[];
  }
}
function enrichUust(city,rows){
  const campus=uust26[city.id];
  const slug=city.id==='ufa'?'fgbou-vo-ufimskiy-universitet-nauki-i-tehnologiy':
    city.id==='kumertau'?'filial-fgbou-vpo-ugatu-v-g-kumertau':'uust-'+city.id;
  const school=rows.filter(r=>r.l===slug);
  const old=new Map(school.map(r=>[r.p,r]));
  const covered=new Set();
  for(const entry of campus.rows){
    const p=entry.p+(entry.format?' · '+formats[entry.format]:'');
    const previous=old.get(p);
    const aliases=school.filter(r=>r.format===entry.format && courseCode(r)===courseCode(entry) && r.p!==p);
    const fresh={...entry,p,l:slug,_cid:city.id,_cname:city.name,registry:'uust',
      u:previous?.u||school[0]?.u||'УУНиТ · '+city.name,gov:true,dorm:school[0]?.dorm,
      source:profileSources.uust[0][1],year:2026};
    // Keep the old u in the storage key, use the current campus name for search.
    if(city.id==='kumertau')fresh.schoolName='УУНиТ · филиал в Кумертау';
    if(aliases.length)fresh.direction=aliases.map(r=>r.p).join(' ');
    covered.add(entry.format+'|'+courseCode(entry));
    if(previous)rows[rows.indexOf(previous)]=fresh;
    else rows.push(fresh);
  }
  // Old profile titles are used as keys in saved lists. Keep them resolvable.
  for(const r of school)if(covered.has(r.format+'|'+courseCode(r)))r.legacyGroup=true;
}
function enrichPrograms(city,rows){
  const archive=typeof archive26!=='undefined' && Object.hasOwn(archive26,city.id) && archive26[city.id];
  if(archive){
    for(const entry of archive.rows){
      const source='https://prohodnoi.ru/universities/'+entry.archiveId+'/prohodnye-bally/2026';
      rows.push({...entry,l:'archive-'+entry.archiveId,year:2026,registry:'archive26',
        _cid:city.id,_cname:city.name,checked:archive.checked,source});
    }
  }
  const branch=typeof branches26!=='undefined' && Object.hasOwn(branches26,city.id) && branches26[city.id];
  if(branch){
    const u=branch.school+' · '+city.name;
    for(const entry of branch.rows){
      if(rows.some(r=>r.u===u && r.p===entry.p))continue;
      rows.push({...entry,u,l:'branch-'+city.id,year:2026,registry:'branch26',
        _cid:city.id,_cname:city.name,checked:branch.checked});
    }
  }
  if(typeof uust26!=='undefined' && Object.hasOwn(uust26,city.id))enrichUust(city,rows);
  if(typeof intake26==='undefined')return;
  if(city.id==='moskva'){
    for(const r of rows){
      if(!['misis','politeh'].includes(r.l) || r.year && r.year!==2026)continue;
      const record=intake26[r.l][r.p];
      if(!record || !Object.hasOwn(intake26[r.l],r.p))continue;
      if(record.c && r.c!==record.c){
        delete r.orders;
        delete r.paidSeats;
      }
      Object.assign(r,record,{registry:r.l,year:2026});
      if(r.l==='misis'){
        if(record.s)r.source=profileSources.misis[0][1];
        const group=r.p.match(/\d{2}\.00\.00/)?.[0];
        if(group)r.groupCode=group;
      }
    }
  }
  if(city.id==='sankt-peterburg'){
    for(const r of rows){
      if(r.format || !['itmo','spbpu'].includes(r.l))continue;
      const record=Object.hasOwn(intake26[r.l],r.p)?intake26[r.l][r.p]:null;
      if(!record || r.year && r.year!==2026)continue;
      Object.assign(r,record,{registry:r.l});
      if(record.s){r.source=profileSources.itmo[0][1];r.year=2026}
      // Independent official figures must not be mixed with other paid groups.
      if(r.l==='spbpu' && r.orders?.length){delete r.orders;delete r.paidSeats}
    }
  }
  const campus=regionalHse[city.id];
  const registry=campus || (city.id==='moskva'?'hse':city.id==='kazan'?'kfu':null);
  if(!registry)return;
  const slug=campus?rows.find(r=>r.u.includes('филиал НИУ ВШЭ'))?.l:registry==='hse'?hseSlug:'kfu';
  if(!slug)return;
  const base=rows.filter(r=>r.l===slug && !r.format);
  const codes=new Set(intake26[registry].map(courseCode));
  for(const r of base)if(codes.has(courseCode(r)))r.legacyGroup=true;
  for(const entry of intake26[registry]){
    const parent=base.find(r=>courseCode(r)===courseCode(entry));
    const profile={...entry,_cid:city.id,_cname:city.name,registry,format:0,year:2026,l:slug,
      u:parent?.u || base[0]?.u || (registry==='hse'?'НИУ ВШЭ (Вышка)':'КФУ'),direction:parent?.p,
      gov:campus?true:parent?.gov,dorm:campus?!entry.p.includes('(онлайн)'):parent?.dorm,source:profileSources[registry][0][1]};
    const i=rows.findIndex(r=>r.l===slug && r.p===entry.p);
    if(i<0)rows.push(profile);
    else rows[i]=profile;
  }
}
function yearTable(r){
  if(!r.history || !Object.keys(r.history).length)return '';
  const years={...r.history,2026:[r.b,r.c,r.tuition]};
  return scoreHistory(years)+`<table class="intakeYears"><caption>Проходные баллы и цена за год</caption>
    <thead><tr><th>Год</th><th>Бюджет</th><th>Платное</th><th>₽ / год</th></tr></thead>
    <tbody>${Object.entries(years).reverse().map(([year,[b,c,fee]])=>
      `<tr><th scope="row">${year}</th><td>${b??'—'}</td><td>${c??'—'}</td><td>${fee?(year==='2026'&&r.tuitionMax?'от ':'')+amount(fee):'—'}</td></tr>`).join('')}</tbody></table>`;
}
// Institute figures and the university-wide catalog can describe different competitions.
const irit27={
  "09.03.04": {
    "url": "https://priem-rtf.urfu.ru/program/programmnaya-inzheneriya/",
    "cut2026": 272,
    "budget": 130,
    "paid": 100,
    "cap": 390000
  },
  "09.03.01": {
    "url": "https://priem-rtf.urfu.ru/program/informatics-and-computers/",
    "cut2026": 251,
    "budget": 140,
    "paid": 20,
    "cap": 300000
  },
  "09.03.03": {
    "url": "https://priem-rtf.urfu.ru/program/applied-informatics/",
    "cut2026": 258,
    "budget": 130,
    "paid": 80,
    "cap": 300000
  },
  "11.03.02": {
    "url": "https://priem-rtf.urfu.ru/program/infocommunication-technologies-communication-systems/",
    "cut2026": 240,
    "budget": 66,
    "paid": 10,
    "cap": 275000
  }
};
function plan2027(r){
  return r._cid==='ekaterinburg' && r.l==='urfu' && r.format===0 && irit27[courseCode(r)];
}
function iritDetails(r){
  const plan=plan2027(r);
  if(!plan)return '';
  const total=courseCode(r)==='09.03.04'?' Минимальная сумма — 160.':'';
  return `<section class="uni-estimate"><b>ИРИТ-РТФ УрФУ · приём 2027</b>
    <p>Бюджетных мест — ${plan.budget}, платных — ${plan.paid}. Стоимость до ${amount(plan.cap)} ₽.</p>
    <p>Минимумы ЕГЭ по данным института. Математика — 40, русский — 40, информатика — 46, физика — 41.${total}</p>
    <p>Проходной ИРИТ-РТФ в 2026 году — ${plan.cut2026}. ${r.b && r.b!==plan.cut2026?'В подборе учтён балл сводной карточки УрФУ ('+r.b+'). Конкурсные группы могут различаться.':''}</p>
    <a class="uni-source" href="${plan.url}" target="_blank" rel="noopener">ИРИТ-РТФ · проверено 28.12.2026 ↗</a></section>`;
}
function sourceLinks(r){
  if(r.registry==='archive26'){
    return r.archiveId==='2521'?'<a class="uni-source ruleLink" target="_blank" rel="noopener" href="https://pstu.ru/enrollee/admission/2026/%D0%9F%D1%80%D0%B0%D0%B2%D0%B8%D0%BB%D0%B0%20%D0%BF%D1%80%D0%B8%D0%B5%D0%BC%D0%B0.pdf#page=40">Экзамены ПНИПУ ↗</a>':'';
  }
  if(r.registry==='branch26'){
    const links=[];
    if(r._cid==='elabuga')links.push(...profileSources.kfu.slice(0,2));
    if(r.source.startsWith('https://vuzradar.ru/vuzy/mai/')){
      links.push(['Экзамены МАИ','https://priem.mai.ru/orders/programs/'],
        ['Стоимость МАИ','https://priem.mai.ru/base/tuition-fees/']);
      if(r.places)links.push(['План приёма МАИ','https://priem.mai.ru/orders/plan/common/']);
    }
    return links.map(([name,url])=>`<a class="uni-source ruleLink" href="${safe(url)}" target="_blank" rel="noopener">${name} ↗</a>`).join(' ');
  }
  if(!r.registry)return '';
  return '<details class="intakeSources"><summary>Источники вуза</summary><div class="intakeLinks">'+profileSources[r.registry].map(([label,url])=>
    `<a class="uni-source" href="${url}" target="_blank" rel="noopener">${label} ↗</a>`).join('')+'</div></details>';
}
const bonusKey=r=>JSON.stringify([r._cid,r.l||r.u]);
const bonusAt=r=>state.uniBonuses?.[bonusKey(r)]??getIdPts();
function bonusField(r){
  const n=state.uniBonuses?.[bonusKey(r)];
  return `<label class="bonusField">Достижения в этом вузе
    <select id="uniBonus"><option value="">Как в калькуляторе (+${getIdPts()})</option>
    ${Array.from({length:11},(_,i)=>`<option value="${i}" ${n===i?'selected':''}>+${i}</option>`).join('')}</select></label>
    <small class="muted">Укажи сумму по правилам вуза. Выбор сохраняется для всех его программ в этом городе.</small>`;
}
function examLine(r){
  if(!r.s?.length || r.l&&!r.source)return 'Уточни экзамены в вузе';
  const slots=r.s.map((s,i)=>{
    const limit=r.min?.[i];
    if(Array.isArray(s) && limit && typeof limit==='object')
      return '('+s.map(k=>formatSubjTags([k])+' ≥ '+limit[k]).join(' или ')+')';
    return formatSubjTags([s])+(limit!=null?' ≥ '+limit:'');
  });
  return (r.archiveId && r.archiveId!=='2521'?'Примерный набор ЕГЭ 2026 · ':r.l?'ЕГЭ 2026 · ':'ЕГЭ · ')+slots.join(' + ')+(r.dvi?.length?' · ДВИ · '+r.dvi.map((x,i)=>x+(r.dviMin?' ≥ '+r.dviMin[i]:'')).join(', '):'');
}
// A null score is never eligible for a threshold, ranking or strategy tier.
function evaluateOffer(r,scores,cache,results){
  const slots=r.l&&!r.source?[]:r.s||[];
  if(!slots.length)return {score:null,reason:'Предметы не указаны'};
  const signature=JSON.stringify(slots);
  if(!cache.has(signature))cache.set(signature,bestExamSum(slots,scores));
  let sum=cache.get(signature);
  if(sum===null)return {score:null,reason:'Не хватает выбранных ЕГЭ',missing:true};
  if(r.min)sum=bestExamSum(slots,scores,r.min);
  if(sum===null || r.official && belowInnoMinimum(scores))
    return {score:null,reason:'Ниже минимума ЕГЭ'};
  const extra=r.dvi?.length||0, bonus=bonusAt(r);
  if(extra)results??=savedDvi(r);
  if(Math.max(r.b||0,r.c||0)>(slots.length+extra)*100+10)
    return {score:null,reason:'Уточни состав испытаний в вузе'};
  if(extra && (results.length!==extra || !results.every(validDvi)))
    return {score:null,reason:`ЕГЭ и достижения · ${sum+bonus}. Нужны баллы ДВИ`};
  if(r.dviMin?.some((min,i)=>results[i]<min))return {score:null,reason:'Ниже минимума ДВИ'};
  const dvi=extra?results.reduce((a,b)=>a+b,0):0;
  return {score:sum+bonus+dvi,sum,bonus,dvi};
}
function breakdown(v){
  return v.score===null?v.reason:`ЕГЭ ${v.sum} + ИД ${v.bonus}${v.dvi?' + ДВИ '+v.dvi:''} = ${v.score}`;
}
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
  enrichPrograms(city,rows);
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
  const budget=byId('meetsBudget').checked, history=byId('hasHistory').checked;
  const level=byId('level').value, area=byId('studyArea').value;
  return (r,score)=>{
    if(budget && !(r.b && score!==null && score>=r.b))return false;
    if(history && !Object.keys(r.history||{}).length)return false;
    if(level || area){
      const code=courseCode(r);
      if(!code || level && code.slice(3,5)!==level || area && !area.split(',').includes(code.slice(0,2)))return false;
    }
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
  const tier=d>=0?['ok',d===0?'Совпадает':'Выше']:['low','Ниже'];
  return `<small class="gap ${tier[0]}">${tier[1]}${d?' на '+Math.abs(d):''}</small>`;
}
function admissionLink(r){
  if(!r.l)return '';
  const rules={
    [hseSlug]:'https://ba.hse.ru/docs',
    mgu:'https://cpk.msu.ru/files/2026/rules.pdf',
    kfu:'https://admissions.kpfu.ru/bakalavriat-specialitet/informaciya-o-priyome/pravila-priyoma/',
    itmo:'https://abit.itmo.ru/page/66'
  };
  const url=r.registry==='uust'?uustRoot+'rules/2026/':r.registry?.startsWith('hse')?rules[hseSlug]:Object.hasOwn(rules,r.l)?rules[r.l]:null;
  const href=url||r.source||profileSources[r.registry]?.[0][1]||catalogRoot+r.l;
  if(!/^https:\/\//.test(href))return '';
  const label=r.registry==='archive26'?'Архив «Проходной» · 2026':r.registry==='branch26'?'Вузрадар · конкурс 2026':url?(r.l==='mgu'?'Правила приёма · 2026':'Правила приёма вуза'):r.source?'Источник требований':r.registry?'Источник вуза':'Карточка в каталоге';
  return `<a class="uni-source ruleLink" href="${safe(href)}" target="_blank" rel="noopener">${label} ↗</a>`;
}
function summary(r,score){
  return `<div class="fund-grid">${[['Бюджет',r.b,r.places],['Платное',r.c,r.paidSeats]].map(([label,cut,seats])=>
    `<div><small>${label}${r.l?' · 2026':''}</small><b>${cut||'—'}</b><small>Мест${r.l?' в 2026':''} · ${seats??'—'}</small>${delta(score,cut)}</div>`).join('')}</div>
    <div class="fee-line">${r.l?formats[r.format]:'Свой вуз'} · ${tuitionLabel(r)}${r.tuition?(r.l?' / год · 2026/27':' / год'):''}</div>`;
}
function facts(r){
  if(r.official) return '<p>Приём 2026 · минимум 60 за каждый экзамен. Проходные баллы и стоимость не указаны.</p>';
  const root=catalogRoot+r.l;
  const note=r.registry==='archive26'?
    'Проверено '+safe(r.checked.split('-').reverse().join('.'))+'. '+(r.places?'Показаны только основные бюджетные места.':'Цена и платные места по архиву.')+
    ' Итоговый проходной не подтверждён. '+(r.archiveId==='2521'?'Экзамены по правилам ПНИПУ.':'Набор ЕГЭ примерный, уточни его в вузе.'):
    r.registry==='branch26'?
    'Проверено '+safe(r.checked.split('-').reverse().join('.'))+'. Балл по общему конкурсу на бюджет может учитывать допнабор.'+
      (r.places?' Бюджетные места по плану, включая квоты.':'')+
      (r.tuition?' Цена за первый курс.':''):
    r.registry==='politeh'?'По отчёту Московского Политеха. Для сводного направления показан наименьший проходной на бюджет по этой форме и план мест соответствующей группы.':
    r.registry==='misis'?'Сверь минимумы по каждому экзамену на сайте МИСИС. Для бюджета и платного обучения требования различаются.':
    r.registry==='uust'?'УУНиТ · сводка по направлению и форме обучения. Бюджетные места указаны по общему конкурсу. У отдельных профилей баллы могут отличаться.':
    r.registry==='kfu'?'Цена первого курса для граждан РФ. Бюджетные места включают квоты. Если данные ИТИС и сводки КФУ расходятся, балл скрыт.':
    r.registry?.startsWith('hse')?'Места по плану приёма, включая квоты. Балл на бюджет не указан, если места заняты по приоритетному зачислению или бюджета нет.':
    'Цена и балл могут относиться к разным профилям. Сверь минимумы ЕГЭ и ДВИ с вузом.';
  return `<p class="muted">${[r.gov?'Государственный':'',r.dorm?'Есть общежитие':''].filter(Boolean).join(' · ')}</p>
    ${r.l?'<p class="muted">Приём 2026. ' + note + ' Прочерк — нет подтверждённого значения.</p>':''}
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
function comparisonKeys(){
  const raw=Array.isArray(state.comparisonKeys)?state.comparisonKeys:[];
  return [...new Set(raw.filter(k=>typeof k==='string').map(k=>k.replace(/^kzn\|/,'kazan|')))].slice(0,5);
}
function removeComparison(key){
  compared.delete(key);
  state.comparisonKeys=comparisonKeys().filter(k=>k!==key);
  saveState();
  updateCompareCount();
  renderUnis();
}
function compareToggle(r){
  const k=identity(r), keys=comparisonKeys();
  if(compared.has(k))return removeComparison(k);
  if(!keys.includes(k) && keys.length>=5)return;
  compared.set(k,r);
  if(!keys.includes(k))keys.push(k);
  state.comparisonKeys=keys;
  saveState();
  updateCompareCount();
  renderUnis();
}
function updateCompareCount(){
  const count=comparisonKeys().length;
  byId('showCompare').hidden=!count;
  byId('showCompare').textContent=`Сравнить · ${count} из 5`;
}
function showUnavailable(dialog,keys){
  if(!keys.length)return;
  const panel=document.createElement('div');
  panel.className='missingPrograms';
  panel.innerHTML='<p>Часть программ не загрузилась. Они остались в сравнении.</p>'+
    keys.map((k,i)=>`<div><span>${safe(k.split('|').slice(1).join(' · '))}</span><button data-unavailable="${i}">Убрать</button></div>`).join('')+
    '<button class="btn-sec" id="retryCompare">Повторить загрузку</button>';
  dialog.querySelector('.sheet-head').after(panel);
  panel.onclick=async e=>{
    if(e.target.id==='retryCompare'){
      e.target.disabled=true;
      await ensureCatalog();
      await restoreComparison();
    }else if(e.target.hasAttribute('data-unavailable')){
      removeComparison(keys[e.target.dataset.unavailable]);
    }else return;
    if(dialog.open)compareView();
  };
}
function compareView(scenario=null){
  const dialog=byId('comparison');
  dialog.matrixObserver?.disconnect();
  dialog.classList.remove('archive');
  if(!dialog.open)dialog.scenario=scenario;
  const sources=admissionScoreSources(dialog.scenario);
  const selected=dialog.open?byId('compareSource')?.value:null;
  const keys=comparisonKeys();
  const rows=keys.map(k=>compared.get(k)).filter(Boolean);
  const missing=keys.filter(k=>!compared.has(k));
  if(!rows.length){
    dialog.innerHTML='<div class="sheet-head"><b>Сравнение</b><button id="closeCompare">Закрыть ×</button></div>'+
      '<p>В разделе «Вузы» нажми «＋ Сравнить» на карточках программ. Можно выбрать до пяти.</p><button class="btn" id="pickOffers">Выбрать программы</button>';
    showUnavailable(dialog,missing);
    byId('pickOffers').onclick=byId('closeCompare').onclick=()=>dialog.close();
    if(!dialog.open)dialog.showModal();
    return;
  }
  const values=[];
  const duration=byId('compareTerm')?.value || '4';
  const differences=rows.length>1 && byId('onlyDifferences')?.checked;
  const years=['2026','2025','2024'].filter(y=>y==='2026'||rows.some(r=>r.history?.[y]));
  const year=dialog.open?byId('compareYear')?.value:'2026';
  dialog.innerHTML='<div class="sheet-head"><b>Сравнение · '+rows.length+'</b><button id="closeCompare">Закрыть ×</button></div>'+
    `<div id="matrixOrigin" ${sources.length===1?'hidden':''}>
      <label for="compareSource">Баллы</label><select id="compareSource" aria-describedby="compareSubjects"></select>
      <small id="compareSubjects"></small>
    </div>
    <div class="matrixTools"><label class="bonusField">Приём
      <select id="compareYear">${years.map(y=>`<option ${year===y?'selected':''}>${y}</option>`).join('')}</select></label>
      <div id="matrixNav"><button aria-label="Предыдущая программа">‹</button><button aria-label="Следующая программа">›</button></div>
    </div>
    <div id="shortlist" role="region" aria-label="Сравнение программ" tabindex="0"></div>
    <p class="matrixNote" id="allSame" hidden>За этот год показатели совпадают.</p>
    <div class="matrixOptions">
    <label ${rows.length<2?'hidden':''}><input type="checkbox" id="onlyDifferences" ${differences?'checked':''}> Только отличия</label>
    <label class="bonusField">Срок
      <select id="compareTerm">${[3,3.5,4,4.5,5,5.5,6].map(n=>`<option value="${n}">${String(n).replace('.',',')} г.</option>`).join('')}</select></label>
    </div>
    <p class="matrixNote" id="matrixNote"></p>
    <p class="muted"><span class="currentOnly">Расчёт по цене 2026/27 без индексации. </span>Баллы прошлых лет не гарантируют поступление.</p>`+
    rows.map((r,i)=>{
      return `<section><b>${safe(r.schoolName||r.u)} · ${safe(r._cname)}</b><p>${safe(r.p)}</p>
        <p class="muted currentOnly">${safe(examLine(r))}</p>
        <div class="compareBreakdown currentOnly"></div>
        <strong class="comparePrice currentOnly"></strong>
        ${yearTable(r)}${admissionLink(r)}${sourceLinks(r)}
        <button class="btn-sec" data-drop="${i}">Убрать из сравнения</button></section>`;
    }).join('');
  showUnavailable(dialog,missing);
  const picker=byId('compareYear');
  const list=byId('shortlist');
  const source=byId('compareSource');
  source.replaceChildren(...sources.map(item=>new Option(item.title,item.id)));
  if(sources.some(item=>item.id===selected))source.value=selected;
  setupMatrix(list,picker,rows,values);
  source.onchange=()=>{
    const active=sources[source.selectedIndex];
    const pairs=Object.entries(active.scores);
    const scores=new Map(pairs),cache=new Map();
    byId('compareSubjects').textContent=pairs.map(([k,n])=>SUBJECTS[k].short+' '+n).join(' · ');
    dialog.querySelectorAll('.compareBreakdown').forEach((box,i)=>{
      const r=rows[i], v=evaluateOffer(r,scores,cache);
      if(v.missing){
        const missingSlots=r.s.filter(slot=>![slot].flat().some(k=>scores.has(k)));
        v.reason=missingSlots.length?'Нет баллов · '+formatSubjTags(missingSlots):'Нужны разные ЕГЭ для каждого предмета';
      }
      values[i]=v;
      box.innerHTML='<p>'+safe(breakdown(v))+'</p>'+summary(r,v.score);
    });
    picker.onchange();
  };
  list.onclick=e=>{
    const button=e.target.closest('[data-jump]');
    if(button)dialog.querySelectorAll('section')[Number(button.dataset.jump)].scrollIntoView({block:'start'});
  };
  const term=byId('compareTerm');
  term.value=duration;
  term.onchange=()=>{
    if(values.length)picker.onchange();
    dialog.querySelectorAll('.comparePrice').forEach((el,i)=>{
      const r=rows[i], n=Number(term.value);
      el.textContent=r.tuition?'За '+term.selectedOptions[0].textContent+' · '+tuitionLabel({tuition:Math.round(r.tuition*n),tuitionMax:Math.round(r.tuitionMax*n)}):'';
    });
  };
  byId('closeCompare').onclick=()=>dialog.close();
  dialog.querySelectorAll('[data-drop]').forEach(b=>b.onclick=()=>{
    compareToggle(rows[Number(b.dataset.drop)]);
    if(comparisonKeys().length)compareView();else dialog.close();
  });
  if(!dialog.open)dialog.showModal();
  term.onchange();
  source.onchange();
  dialog.scrollTop=0;
}
byId('showCompare').onclick=()=>compareView();
byId('comparison').addEventListener('close',()=>{
  if(!byId('comparison').open)delete byId('comparison').scenario;
});

// Cache only requested cities. Replacing the paid supplement invalidates the expanded rows.
const offerIndexes=new WeakMap();
async function findPrograms(keys){
  const ids=new Set(keys.map(k=>k.split('|')[0]));
  const cities=citiesList.filter(c=>ids.has(c.id));
  const names=new Map(cities.map(c=>[c.id,cleanTitle(c.name)]));
  const custom=new Map();
  for(const u of state.customUnis){
    if(!ids.has(u.city))continue;
    const r={...u,_cid:u.city,_cname:names.get(u.city)||u.city};
    custom.set(identity(r),r);
  }
  const required=new Set(keys.filter(k=>!custom.has(k)).map(k=>k.split('|')[0]));
  const targets=cities.filter(c=>required.has(c.id));
  for(let i=0;i<targets.length;i+=6){
    await Promise.allSettled(targets.slice(i,i+6).map(c=>fetchOneCity(c.id)));
  }
  return keys.map(k=>{
    if(custom.has(k))return custom.get(k);
    const id=k.split('|')[0];
    if(!names.has(id)||!cityCache[id])return;
    const rows=expanded(id,cityCache[id]);
    if(!offerIndexes.has(rows))offerIndexes.set(rows,new Map(rows.map(r=>[identity(r),r])));
    return offerIndexes.get(rows).get(k);
  }).filter(Boolean);
}
async function restoreComparison(){
  const before=state.comparisonKeys;
  if(!Array.isArray(before))return;
  const rows=await findPrograms(comparisonKeys());
  if(before!==state.comparisonKeys)return;
  for(const row of rows)compared.set(identity(row),row);
  updateCompareCount();
  if(state.screen==='Unis' && rows.length)renderUnis();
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
