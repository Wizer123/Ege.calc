// One catalogue of valid score sets for both dialogs. Missing subjects stay missing.
function admissionScoreSources(scenario){
  const scores = Object.fromEntries(state.selected.map(key=>[key,getSec(key)]));
  const sources = [{id:'calculator',label:'Калькулятор',scores}];
  const attempts = state.fullMocks.filter(canSimulateMock).sort((a,b)=>b.id-a.id);
  const dates = attempts.map(mock=>new Date(mock.id).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'2-digit'}));
  const repeated = new Set(dates.filter((stamp,i)=>i>0 && stamp===dates[i-1]));
  attempts.forEach((mock,i)=>{
    const date = new Date(mock.id);
    const time = repeated.has(dates[i]) ? ' '+date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}) : '';
    sources.push({id:'mock-'+mock.id,label:'Пробник '+dates[i]+time,scores:{...mock.scores},mock:mock.id});
  });
  if(scenario)sources.unshift({id:'scenario',label:'Сценарий',scores:scenario});
  for (const source of sources) source.title = source.label+' · '+Object.values(source.scores).reduce((a,b)=>a+b,0)+' б.';
  return sources;
}

// Compare each programme with its own eligible exam sum, bonuses and DVI.
const shortSchool=r=>({hse:'НИУ ВШЭ',hseSpb:'ВШЭ СПб',hseNn:'ВШЭ НН',hsePerm:'ВШЭ Пермь',
  itmo:'ИТМО',kfu:'КФУ',spbpu:'СПбПУ'}[r.registry] || r.schoolName || r.u);
const shortProgram=r=>r.l?r.p.replace(/ \(\d{2}\.0[35]\.\d{2}\)$/,''):r.p;
function scoreGap(score,cut){
  if(score===null || !cut)return '—';
  const d=score-cut;
  return `<b class="gap ${d>=0?'ok':'low'}">${d<0?'−'+Math.abs(d):signed(d)}</b>`;
}
function comparisonTable(rows,year,values,term){
  const current=year==='2026';
  const data=rows.map((r,i)=>{
    const [b,c,fee]=current?[r.b,r.c,r.tuition]:(r.history?.[year]||[]);
    return {r,b,c,fee,v:values[i]};
  });
  const metric=(label,cell)=>{
    const cells=data.map(x=>cell(x)??'—');
    const same=new Set(cells).size===1;
    return `<tr${same?' class="same"':''}><th scope="row">${label}</th>${cells.map(v=>`<td>${v}</td>`).join('')}</tr>`;
  };
  const cut=(key,label)=>metric(label,x=>x[key]?
    `<b>${x[key]}</b>${current && x.v.score!==null?' '+scoreGap(x.v.score,x[key]):''}`:'—');
  const compact=r=>shortProgram(r)
    .replace('Программирование и инжиниринг компьютерных игр','Инжиниринг игр');
  const columns=rows.map((r,i)=>`<th scope="col"><button data-jump="${i}" aria-label="Подробнее · ${safe((r.schoolName||r.u)+' · '+r.p)}">
    <strong>${safe(shortSchool(r))}</strong><span>${safe(compact(r))}</span>
    <small>${safe(courseCode(r)||r._cname)}</small></button></th>`);
  return `<table class="matrix" style="--programs:${rows.length}">
    <thead><tr><th scope="col">Программа<br><b>${year}</b></th>${columns.join('')}</tr></thead>
    <tbody>${metric('Город',x=>safe(x.r._cname))}
    ${current?metric('Мой балл',x=>x.v.score===null?`<small>${safe(x.v.reason)}</small>`:`<strong>${x.v.score}</strong>`):''}
    ${cut('b','Бюджет')}${cut('c','Платное')}
    ${metric('₽ за год',x=>x.fee?((current&&x.r.tuitionMax?'от ':'')+amount(x.fee)):'—')}
    ${current?metric('За '+term.replace('.',',')+' г., ₽',x=>x.fee?((x.r.tuitionMax?'от ':'')+amount(Math.round(x.fee*Number(term)))):'—')+
      metric('Бюдж. мест',x=>x.r.places)+metric('Плат. мест',x=>x.r.paidSeats)+
      metric('Общежитие',x=>x.r.dorm?'Есть':'—')+metric('Форма',x=>x.r.l?formats[x.r.format]:'Свой вуз'):''}
    </tbody></table>`;
}
function setupMatrix(list,picker,rows,values){
  const nav=byId('matrixNav'), [prev,next]=nav.children;
  const differences=byId('onlyDifferences');
  const duration=byId('compareTerm');
  function update(){
    const end=list.scrollWidth-list.clientWidth;
    nav.hidden=end<=1;
    prev.disabled=list.scrollLeft<=1;
    next.disabled=list.scrollLeft>=end-1;
  }
  const step=dir=>list.scrollBy({left:dir*list.querySelector('[data-jump]').parentNode.offsetWidth,
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  prev.onclick=()=>step(-1);
  next.onclick=()=>step(1);
  list.onscroll=update;
  const observer=new ResizeObserver(update);
  observer.observe(list);
  byId('comparison').matrixObserver=observer;
  byId('comparison').onclose=()=>observer.disconnect();
  differences.onchange=()=>{
    list.classList.toggle('different',differences.checked);
    const allSame=!list.querySelector('tbody tr:not(.same)');
    byId('allSame').hidden=!(differences.checked && allSame);
  };
  picker.onchange=()=>{
    const width=list.querySelector('[data-jump]')?.parentNode.getBoundingClientRect().width;
    const column=width?Math.round(list.scrollLeft/width):0;
    list.innerHTML=comparisonTable(rows,picker.value,values,duration.value);
    differences.onchange();
    const inArchive=picker.value!=='2026';
    byId('comparison').classList.toggle('archive',inArchive);
    duration.parentElement.hidden=inArchive;
    byId('matrixOrigin').hidden=picker.value!=='2026'||byId('compareSource').options.length<2;
    const newWidth=list.querySelector('[data-jump]').parentNode.getBoundingClientRect().width;
    list.scrollTo({left:column*newWidth,behavior:'instant'});
    byId('matrixNote').textContent=(picker.value==='2026'?
      '± Разница с проходным. ':'Архив за '+picker.value+' год. ')+
      'Прочерк — нет данных. Нажми на название, чтобы открыть подробности.';
    update();
  };
}

// The numeric table is also the accessible equivalent of the trend lines.
function scoreHistory(years){
  const labels=years[2024]?[2024,2025,2026]:[2025,2026];
  const series=[0,1].map(i=>labels.map(y=>years[y]?.[i]||null));
  const usable=series.map(a=>a.filter(Boolean).length>=2);
  if(!usable.some(Boolean))return '';
  const shown=series.filter((a,i)=>usable[i]).flat().filter(Boolean);
  const lo=Math.max(0,Math.floor((Math.min(...shown)-3)/10)*10);
  const hi=Math.ceil((Math.max(...shown)+3)/10)*10;
  const x=i=>48+216*i/(labels.length-1), y=v=>Math.round(96-80*(v-lo)/(hi-lo));
  const plots=series.map((a,i)=>!usable[i]?'':`<g class="track${i}">${a.map((v,j)=>{
    if(!v)return '';
    const segment=a[j-1]?`<line x1="${x(j-1)}" y1="${y(a[j-1])}" x2="${x(j)}" y2="${y(v)}"/>`:'';
    const marker=i?`<rect x="${x(j)-3.5}" y="${y(v)-3.5}" width="7" height="7" transform="rotate(45 ${x(j)} ${y(v)})"/>`:
      `<circle cx="${x(j)}" cy="${y(v)}" r="4"/>`;
    return segment+marker;
  }).join('')}</g>`).join('');
  return `<div class="historyPlot" aria-hidden="true">
    <div>${['Бюджет','Платное'].map((t,i)=>usable[i]?`<span class="track${i}">${t}</span>`:'').join('')}</div>
    <svg viewBox="0 0 300 124">
      ${[hi,(hi+lo)/2,lo].map(v=>`<text x="0" y="${y(v)+4}">${v}</text><path d="M32 ${y(v)}H296"/>`).join('')}
      ${labels.map((v,i)=>`<text text-anchor="middle" x="${x(i)}" y="117">${v}</text>`).join('')}
      ${plots}
    </svg></div>`;
}

function savedKeys(){
  // Retain original keys in storage, including any older Kazan alias.
  return [...new Set(state.favs.filter(k=>typeof k==='string').map(k=>k.replace(/^kzn\|/,'kazan|')))]
    .sort((a,b)=>(state.favPriorities[a]||99)-(state.favPriorities[b]||99));
}
async function resolveSaved(keys){
  await ensureCatalog();
  return findPrograms(keys);
}
function savedRow(r,i,scores,cache,home=true){
  const v=evaluateOffer(r,scores,cache), key=identity(r), priority=Number(state.favPriorities[key]);
  const label=r.b?'Бюджет':r.c?'Платное':'';
  const line=r.legacyGroup?'Сохранённая сводка':v.score===null?safe(v.reason):label?`${label} · ${r.b||r.c}${r.l?' в 2026':''}`:'Проходной неизвестен';
  return `<button type="button" class="savedRow" data-saved="${i}">
    <span><b>${home && priority?'№'+priority+' · ':''}${safe(shortSchool(r))}</b>
    <span>${safe(shortProgram(r))}</span><small>${line}</small></span>
    ${r.legacyGroup?'':scoreGap(v.score,r.b||r.c)}${glyph('next')}</button>`;
}
let homeRequest=0;
async function renderHomeUnis(){
  const slot=byId('homeUnis'), request=++homeRequest;
  if(!state.favs.length || slot.hidden){slot.replaceChildren();return}
  if(state.screen!=='Home')return;
  const keys=savedKeys();
  if(!keys.length){slot.replaceChildren();return}
  if(!slot.firstElementChild)slot.innerHTML='<div class="sheet-head"><b>Мои вузы</b><small class="muted">Загрузка…</small></div>';
  const rows=await resolveSaved(keys.slice(0,3));
  if(request!==homeRequest || state.screen!=='Home' || slot.hidden)return;
  const scores=new Map(state.selected.map(k=>[k,getSec(k)])), cache=new Map();
  slot.innerHTML=`<div class="sheet-head"><b>Мои вузы</b><button id="allSaved">Все · ${keys.length} →</button></div>`+
    rows.map((r,i)=>savedRow(r,i,scores,cache)).join('')+
    (rows.length?'':'<p class="muted">Не удалось загрузить направления. Открой список для повтора.</p>');
  slot.onclick=e=>{
    const button=e.target.closest('[data-saved]');
    if(button){
      showProgram(rows[button.dataset.saved]);
      byId('program').addEventListener('close',renderHomeUnis,{once:true});
    }else if(e.target.closest('#allSaved'))openSavedList();
  };
}
let listRequest=0;
function rankField(r,i){
  const rank=state.favPriorities[identity(r)]||0;
  return `<label class="savedRank"><span aria-hidden="true">№${rank||'–'}</span>
    <select data-rank="${i}" aria-label="Приоритет · ${safe(shortSchool(r)+' · '+r.p)}">
    ${[0,1,2,3,4,5].map(n=>`<option value="${n}" ${rank===n?'selected':''}>${n?'Приоритет '+n:'Без приоритета'}</option>`).join('')}
    </select></label>`;
}
async function openSavedList(){
  const dialog=byId('savedList'), request=++listRequest, keys=savedKeys();
  const previous=dialog.open?{query:byId('savedQuery')?.value,stage:byId('savedStage')?.value}:null;
  dialog.innerHTML=`<div class="sheet-head"><b>Мои вузы · <span id="savedCount" aria-live="polite">${keys.length}</span></b><button id="closeSaved">Закрыть ×</button></div>
    <div id="savedTools" hidden>
      <input type="search" id="savedQuery" aria-label="Поиск по вузу, городу, направлению или коду" placeholder="Вуз, город, код" autocomplete="off" maxlength="180">
      <label class="savedStatus"><span aria-hidden="true"></span><select id="savedStage" aria-label="Фильтр по статусу"><option value="">Все статусы</option>${stageOptions('')}</select></label>
    </div>
    <div id="savedBody">Загрузка…</div>
    <button class="btn" id="savedCompare" hidden></button>`;
  byId('closeSaved').onclick=()=>dialog.close();
  const query=byId('savedQuery'), filter=byId('savedStage');
  query.value=previous?.query||'';
  filter.value=previous?.stage||'';
  if(!dialog.open)dialog.showModal();
  dialog.onclose=()=>{renderHomeUnis();renderUnis()};
  const rows=keys.length?await resolveSaved(keys):[];
  if(!dialog.open||request!==listRequest)return;
  const body=byId('savedBody'), action=byId('savedCompare');
  const scores=new Map(state.selected.map(k=>[k,getSec(k)])), cache=new Map();
  const missing=keys.length-rows.length;
  byId('savedTools').hidden=!rows.length;
  body.innerHTML=(!keys.length?'<p>Нажми на звезду в карточке вуза, чтобы добавить первое направление.</p>':'')+
    (missing?`<p>Недоступно направлений · ${missing}. Список сохранён.</p><button class="btn-sec" id="retrySaved">Повторить загрузку</button>`:'')+
    '<div id="savedResults"></div><div id="savedEmpty" hidden><p>В загруженных направлениях совпадений нет.</p><button class="btn-sec" id="resetSaved">Сбросить фильтры</button></div>'+
    '<button class="btn-sec" id="findSaved">Перейти к подбору вузов</button>';
  const results=byId('savedResults');
  results.innerHTML=rows.map((r,i)=>`<div class="savedItem">
    <div class="savedTop">${rankField(r,i)}${savedRow(r,i,scores,cache,false)}</div>
    <div><label class="savedStatus"><span aria-hidden="true">${stages[stageOf(identity(r))]}</span>
    <select aria-label="Статус · ${safe(shortSchool(r)+' · '+r.p)}" data-status="${i}">${stageOptions(stageOf(identity(r)))}</select></label>
    <button data-add="${i}"></button></div></div>`).join('');
  const items=Array.from(results.children);
  function applyFilters(){
    const tokens=uniTokens(query.value), stage=filter.value;
    filter.previousElementSibling.textContent=filter.selectedOptions[0].textContent;
    let count=0;
    rows.forEach((r,i)=>{
      const visible=(!stage||stageOf(identity(r))===Number(stage)) &&
        (!tokens.length||matchesUniQuery(r,tokens));
      items[i].hidden=!visible;
      if(visible)count++;
    });
    byId('savedCount').textContent=(stage||tokens.length)?count+' из '+keys.length:keys.length;
    byId('savedEmpty').hidden=!rows.length || !!count;
    body.scrollTop=0;
  }
  filter.onchange=query.oninput=applyFilters;
  byId('resetSaved').onclick=()=>{query.value='';filter.value='';applyFilters()};
  applyFilters();
  function selection(){
    const keys=new Set(comparisonKeys());
    body.querySelectorAll('[data-add]').forEach(button=>{
      const added=keys.has(identity(rows[button.dataset.add]));
      button.setAttribute('aria-pressed',String(added));
      button.disabled=!added && keys.size>=5;
      button.textContent=added?'✓ Добавлено':'＋ Сравнить';
    });
    action.hidden=!keys.size;
    action.textContent='Сравнить · '+keys.size+' из 5';
  }
  selection();
  action.onclick=()=>{
    compareView();
    byId('comparison').addEventListener('close',selection,{once:true});
  };
  body.onchange=e=>{
    const select=e.target;
    if(select.matches('[data-rank]')){
      const i=Number(select.dataset.rank), n=Number(select.value);
      if((state.favPriorities[identity(rows[i])]||0)===n)return;
      setFavPriority(identity(rows[i]),n);
      select.previousElementSibling.textContent='№'+(n||'–');
      // Keep the original row indices stable when reordering filtered or partial results.
      const order=new Map(savedKeys().map((key,j)=>[key,j]));
      const sorted=rows.map((r,k)=>[order.get(identity(r)),items[k]]).sort((a,b)=>a[0]-b[0]);
      results.replaceChildren(...sorted.map(pair=>pair[1]));
      select.focus({preventScroll:true});
      items[i].scrollIntoView({block:'nearest',behavior:'instant'});
      return;
    }
    if(!select.matches('[data-status]'))return;
    select.previousElementSibling.textContent=select.selectedOptions[0].textContent;
    state.applicationStages ||= {};
    state.applicationStages[identity(rows[select.dataset.status])]=Number(select.value);
    saveState();
    if(filter.value)applyFilters();
  };
  body.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.id==='retrySaved')return openSavedList();
    if(button.id==='findSaved'){dialog.close();switchScreen('Unis');return}
    if(button.hasAttribute('data-add')){compareToggle(rows[button.dataset.add]);selection();return}
    if(button.hasAttribute('data-saved')){
      showProgram(rows[button.dataset.saved]);
      byId('program').addEventListener('close',()=>{
        if(dialog.open && request===listRequest)items.forEach((item,i)=>{
          item.querySelector('[data-saved]').outerHTML=savedRow(rows[i],i,scores,cache,false);
        });
      },{once:true});
    }
  };
}
