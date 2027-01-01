const trainer = (() => {
  const panel = byId('trainer');
  const body = byId('trainerBody');
  const heading = byId('trainerTitle');
  const star = byId('trainerStar');
  const warning = byId('trainerWarning');
  const {topics} = infoBank;
  const numbers = new Set(topics.map(t=>t.number));
  let view, history = [];
  let storageKey, records = {};
  let level=0;
  const quickRound=q=>q?.page==='question' && q.mix && !q.kind;
  const matches=row=>!level || row.level===level;
  const availableFor=n=>infoBank.forNumber(n).filter(matches);
  function selectLevel(next, persist=true) {
    if(!Number.isInteger(next) || !infoBank.levels[next] || level===next)return;
    level=next;
    if(storageKey && persist){
      try{localStorage.setItem(storageKey+'.level',String(level))}catch{}
    }
  }
  function editionPicker(onlyNew,allCount,newCount){
    return `<div class="paperModes trainEdition" role="group" aria-label="Набор вариантов">
      <button data-edition="all" aria-pressed="${!onlyNew}">Все · ${allCount}</button>
      <button data-edition="new" aria-pressed="${!!onlyNew}">Новые · ${newCount}</button>
    </div>`;
  }
  function levelPicker(){
    return `<div class="trainLevels" role="group" aria-label="Сложность">
      ${infoBank.levels.map((name,i)=>`<button data-difficulty="${i}" aria-pressed="${i===level}">${name}</button>`).join('')}
    </div>`;
  }
  const solved = item => records[item.id]?.result === 'right';
  const missed = item => records[item.id]?.result === 'wrong';
  const saved = item => !!records[item.id]?.starred;
  const pad = number => String(number).padStart(2, '0');
  const listTitles = {starred: 'Избранное', wrong: 'Ошибки'};
  const filtered = name => infoBank.entries.filter(matches).filter(name === 'wrong' ? missed : saved);

  // This small, device-local index stays out of synced exam profiles and backups.
  function unavailable() {
    storageKey = null;
    warning.textContent = 'Прогресс тренажёра доступен только до перезагрузки страницы.';
  }

  function load() {
    if (!storageKey) return;
    try {
      const raw = localStorage.getItem(storageKey);
      const data = raw === null ? {} : JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return unavailable();
      records = data;
    } catch {
      unavailable();
    }
  }

  function mark(id, changes) { markAll({[id]:changes}); }
  function markAll(updates) {
    load();
    for (const [id, changes] of Object.entries(updates)) records[id] = {...records[id], ...changes};
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
    } catch {
      unavailable();
    }
  }

  function toolbar(title, item) {
    const home = view.page === 'home';
    byId('trainerBack').hidden = home;
    byId('trainerLogo').hidden = !home;
    byId('trainerClose').hidden = !home;
    heading.textContent = title;
    star.hidden = !item;
    if (item) {
      star.setAttribute('aria-pressed', saved(item));
      star.setAttribute('aria-label', saved(item) ? 'Убрать из избранного' : 'Добавить в избранное');
    }
  }

  const exam=createInfoExam({
    toolbar, problem, fields, answerLabel, draw, mark:markAll,
    levelPicker, editionPicker, level:()=>level,
    review:(item,given)=>push({page:'solution', item, given, summary:true}),
    active:()=>panel.open && view?.page==='exam',
    warn:message=>{warning.textContent=message}
  });

  const stats=()=>trainerInsights.aggregate(infoBank,records,exam.attempts(),SUBJECTS.inf,level);
  // Summarize only stored attempts, never build the full catalogue for the dashboard.
  let weakCache;
  function routeIssues(){
    if(!storageKey)return [];
    if(!weakCache){
      load();
      weakCache=trainerInsights.aggregate(infoBank,records,exam.attempts(),SUBJECTS.inf,0).weak;
    }
    return weakCache;
  }
  function refreshRoute(){
    weakCache=null;
    if(state.screen==='Home'&&!panel.open)studentProfile.route();
  }
  const sessions=new Map();
  const sessionKey=kind=>kind+':'+level;
  const practiceClock=trainerInsights.stopwatch();
  function trackQuestion(){
    practiceClock.stop();
    const q=view;
    if(panel.open && !byId('mixExit').open && q?.page==='question' && !q.correct && !q.revealed){
      practiceClock.start(ms=>q.elapsed=(q.elapsed||0)+ms);
    }
  }
  function recordAnswer(q,right){
    practiceClock.stop();
    load();
    const old=records[q.item.id]||{};
    const plus=(key,value)=>((Number.isSafeInteger(old[key]) && old[key]>0)?old[key]:0)+value;
    mark(q.item.id,{
      tries:plus('tries',1),wins:plus('wins',Number(right)),
      ms:plus('ms',q.elapsed||0),timed:plus('timed',Number(!!q.elapsed)),
      result:right?'right':'wrong'
    });
    q.elapsed=0;
    trackQuestion();
  }

  function analytics(){
    toolbar('Статистика');
    const {rows,weak,scores,forecast}=stats();
    const smart=sessions.get(sessionKey('smart'));
    const numbers=weak.slice(0,5).map(r=>r.n);
    return `<section class="forecastCard">
      <b>${glyph('chart')} Прогноз ЕГЭ</b>
      ${scores.length?`<strong>${forecast} <small>/ 100</small></strong>
        <p>Последние полные варианты · ${scores.length} из 5</p>
        <div class="forecastMarks">${scores.slice().reverse().map(v=>`<span>${v}</span>`).join('')}</div>
        <p>Средний балл по шкале Ege.calc. Учтены все уровни, сложность вариантов различается.</p>`:
        '<p>Сдай полный вариант, чтобы увидеть прогноз. Учитываются до пяти последних сдач всех уровней.</p>'}
    </section>
    ${levelPicker()}
    <section class="weakCard">
      <h3>${numbers.length?'Что подтянуть':'Умная тренировка'}</h3>
      ${numbers.length?`<div class="weakNumbers">${numbers.map(n=>`<button data-topic="${n}">№ ${n}</button>`).join('')}</div>`:''}
      <p>${numbers.length?'Сначала разберём ошибки и номера с точностью ниже 80%.':'Начнём с тех номеров, которые ты решал реже.'}</p>
      <button class="trainPrimary" data-action="smart">${glyph('play')}${smart?'Продолжить · '+(smart.index+1)+' из 5':'Умная тренировка · 5 задач'}</button>
    </section>
    <h3 class="trainByNumber">По номерам</h3>
    <div class="insightRows"><div><span>№</span><span>Верно</span><span>Точность</span><span>Ср. время</span></div>
      ${rows.map(r=>`<button data-topic="${r.n}" aria-label="№ ${r.n}, ${r.title}. Верно ${r.right} из ${r.attempts}. Точность ${r.percent}. Среднее время ${r.time}">
        <b>${r.n}</b><span>${r.attempts?r.right+' / '+r.attempts:'—'}</span><span class="${r.rate===null?'':r.rate<0.8?'retry':'good'}">${r.percent}</span><span>${r.time}</span>
      </button>`).join('')}
    </div>
    <p class="trainFootnote">Верные ответы / попытки. Учитываем проверки без открытого разбора и все задания сданных вариантов, включая пропуски. За частичный ответ точность не растёт. Время в минутах и секундах считаем только при открытом задании с версии 3.9.3. Старые одиночные ответы помогают найти ошибки, но число попыток по ним неизвестно.</p>`;
  }

  function numberGrid(chosen){
    return `<div class="paperGrid pickTasks">${topics.map(t=>`<button data-number="${t.number}" aria-label="№ ${t.number} · ${t.title}" aria-pressed="${chosen.has(t.number)}">${t.number}</button>`).join('')}</div>`;
  }

  function mixSetup(){
    toolbar('5 случайных задач');
    const chosen=view.chosen;
    const count=chosen.size;
    const description=!count?'Выбери номера или нажми «Начать тренировку», чтобы получить пять случайных номеров.':
      count===1?'Пять разных заданий одного номера.':
      count<5?'Каждый номер встретится хотя бы раз. Задания не повторятся.':
      count===5?'По одному заданию на каждый выбранный номер.':
      'Пять разных номеров из выбранных.';
    const label=count===1?'№ '+[...chosen][0]+' · '+topics.find(t=>chosen.has(t.number)).title:
      count?'Выбрано номеров · '+count:'Любые номера';
    return `${levelPicker()}
      <div class="paperHistoryHead"><h3>Номера заданий</h3>
        <button data-action="clearMix" ${count?'':'hidden'}>Сбросить</button></div>
      ${numberGrid(chosen)}
      <section class="weakCard mixSummary" role="status"><b>${safe(label)}</b><p>${description}</p></section>
      <button class="trainPrimary" data-action="startMix">${glyph('play')}Начать тренировку</button>`;
  }

  function builder(){
    toolbar('Свой вариант');
    const ongoing=sessions.get(sessionKey('custom'));
    const chosen=view.chosen;
    return `${levelPicker()}
      ${ongoing?`<button class="trainQuick" data-action="resumeCustom">${glyph('play')}Продолжить · ${ongoing.index+1} из ${ongoing.queue.length}${glyph('next')}</button>`:''}
      <div class="paperHistoryHead"><h3>Номера заданий</h3><button data-action="selectAll">${chosen.size===topics.length?'Снять всё':'Выбрать все'}</button></div>
      ${numberGrid(chosen)}
      <button class="trainPrimary" data-action="generate" ${chosen.size?'':'disabled'}>${glyph('play')}${ongoing?'Заменить вариант':'Собрать вариант'} · ${chosen.size} из 27</button>
      <p class="trainFootnote">По задаче на каждый выбранный номер. У № 19–21 общая игра. Ответы проверяются сразу, результат можно записать в дневник. Эта тренировка не меняет прогноз ЕГЭ.</p>`;
  }

  function tailored(kind,resume=false){
    const key=sessionKey(kind);
    if(resume && sessions.has(key)){
      const pending=sessions.get(key);
      if(kind==='custom')view.chosen=new Set(pending.queue.map(t=>t.number));
      return push(pending);
    }
    const numbers=kind==='smart'?trainerInsights.recommend(stats()):[...view.chosen].sort((a,b)=>a-b);
    if(!numbers.length)return;
    const queue=trainerInsights.build(numbers,availableFor,records,kind==='smart');
    const question=makeQuestion(queue,0,{mix:true,kind,answers:[],started:Date.now()});
    sessions.set(key,question);
    push(question);
  }

  const python=createPythonDesk({panel,body,storage:()=>storageKey,clock:()=>byId('paperClock')?.textContent});

  function home() {
    toolbar('Тренажёр');
    // Each question has the same number of tasks at every difficulty.
    const size=level?infoBank.length/(infoBank.levels.length-1):infoBank.length;
    const counts=Array(topics.length+1).fill(0);
    let total=0,starred=0,wrong=0;
    for(const id of Object.keys(records)){
      const row=infoBank.lookup(id);
      if(!row || !matches(row))continue;
      if(solved(row)){counts[row.number]++;total++}
      if(saved(row))starred++;
      if(missed(row))wrong++;
    }
    return `${levelPicker()}<section class="trainBanner">
      <div class="trainArt" aria-hidden="true">${byId('trainerArt').innerHTML}</div>
      <h3>Информатика</h3>
      <p>${exam.description()}</p>
      <button class="trainStart" data-action="papers">${glyph('play')}${exam.action()}</button>
    </section>
    <div class="trainCollections insightLinks">
      <button data-action="analytics" aria-label="Статистика и умная тренировка">${glyph('chart')}Статистика</button>
      <button data-action="builder">${glyph('filter')}Свой вариант</button>
    </div>
    <button class="trainQuick" data-action="mix">${glyph('play')}5 случайных задач${glyph('next')}</button>
    <div class="trainCollections">
      <button data-list="starred">${glyph('star')}Избранное <b>${starred}</b></button>
      <button data-list="wrong">${glyph('restore')}Ошибки <b>${wrong}</b></button>
    </div>
    <div class="trainByNumber trainIndexTitle"><h3>По номерам</h3><span>Решено ${total} из ${size*topics.length}</span></div>
    <div class="trainGrid">${topics.map(topic => {
      const count = counts[topic.number];
      return `<button data-topic="${topic.number}" aria-label="№ ${topic.number}, ${topic.title}. Решено ${count} из ${size}">
        <span class="trainTop"><b>№ ${topic.number}</b>${glyph('next')}</span>
        <strong>${topic.title}</strong>
        <span class="trainTrack"><i><i style="width:${100 * count / size}%"></i></i>${count}/${size}</span>
      </button>`;
    }).join('')}</div>
    <p class="trainFootnote">Авторские задачи в формате ЕГЭ. Уровень показывает сложность внутри каждого номера по оценке Ege.calc.${storageKey ? ' Прогресс и избранное сохраняются на этом устройстве.' : ''}</p>`;
  }

  function collection() {
    toolbar(listTitles[view.filter]);
    const list = filtered(view.filter);
    if (!list.length) {
      const message = view.filter === 'wrong' ?
        'Ошибок пока нет. Если ответишь неверно, задание появится здесь до верного решения.' :
        'Нажми звезду в задании, чтобы вернуться к нему позже.';
      return `<p class="trainNote">${level?'На этом уровне список пуст. Выбери «Все», чтобы проверить остальные уровни.':message}</p><button class="trainPrimary" data-action="back">К номерам</button>`;
    }
    return `<div class="trainList">${list.map(row => `<button data-pick="${row.id}">
      <span><b>№ ${row.number} · ${row.title}</b><small>№ ${row.variant} · ${infoBank.levels[row.level]}${solved(row) ? ' · Решено' : ''}</small></span>
      ${glyph('next')}</button>`).join('')}</div>`;
  }

  function variants() {
    const topic = topics.find(t => t.number === view.item.number);
    toolbar(`Варианты № ${topic.number}`);
    const all=availableFor(topic.number);
    const fresh=all.filter(t=>t.variant>200);
    const pool=view.onlyNew?fresh:all;
    const themes=new Map();
    for(const {title} of pool)themes.set(title,(themes.get(title)||0)+1);
    if(!themes.has(view.theme))view.theme='';
    const rows=view.theme?pool.filter(t=>t.title===view.theme):pool;
    view.rows=rows;
    const select=`<label class="trainTheme">Тема задания
      <select id="trainTheme">
        <option value="">Все темы · ${pool.length}</option>
        ${[...themes].map(([title,count])=>`<option value="${safe(title)}" ${view.theme===title?'selected':''}>${safe(title)} · ${count}</option>`).join('')}
      </select></label>`;
    return editionPicker(view.onlyNew,all.length,fresh.length)+select+`<div class="trainLegend"><span>${glyph('check')} Решено</span><span>${glyph('close')} Ошибка</span></div>` +
      [...new Set(rows.map(row=>row.title))].map(type=>{
        const family=rows.filter(row=>row.title===type);
        return `<section class="trainFamily"><h3>${type} <small>${infoBank.levels[family[0].level]}</small></h3><div>${family.map(row => {
        const result = solved(row) ? 'right' : missed(row) ? 'wrong' : '';
        const status = {right: 'решено', wrong: 'ошибка', '': 'без ответа'}[result];
        return `<button data-variant="${row.id}" data-result="${result}" aria-current="${row.id === view.item.id}"
             aria-label="Вариант ${row.variant}, ${status}">${pad(row.variant)}${result ? glyph(result === 'right' ? 'check' : 'close') : ''}</button>`;
      }).join('')}</div></section>`;
      }).join('');
  }

  function promptText(text) {
    return safe(text).replace(/(\d+)\^(\d+)/g, '$1<sup>$2</sup>')
      .replace(/\b\d\?\d\*\d\b/g,'<span style="white-space:nowrap">$&</span>');
  }

  function renderTable(rows, head=true) {
    return `<div class="trainTable" tabindex="0"><table>${rows.map((row,i)=>{
      const tag=head && i===0?'th':'td';
      return '<tr>'+row.map(val=>`<${tag}>${safe(val)}</${tag}>`).join('')+'</tr>';
    }).join('')}</table></div>`;
  }

  function networkPicture(edges) {
    const coords=Array.from('ABCDEFG', (_,k)=>{
      const angle=2*Math.PI*k/7-Math.PI/2;
      return [142+105*Math.cos(angle),124+103*Math.sin(angle)];
    });
    const line=([a,b])=>`<path d="M${coords[a].join(' ')} L${coords[b].join(' ')}"/>`;
    const label=([x,y],i)=>`<circle cx="${x}" cy="${y}" r="15"/><text x="${x}" y="${y+5}">${'ABCDEFG'[i]}</text>`;
    const desc=edges.map(([i,j])=>'ABCDEFG'[i]+'ABCDEFG'[j]).join(', ');
    return `<svg class="trainDiagram" role="img" aria-label="Дороги ${desc}" viewBox="0 0 284 242">
      ${edges.map(line).join('')}${coords.map(label).join('')}</svg>`;
  }

  function filePanel(source) {
    const preview=source.sheets ? source.sheets.map(([name,rows])=>
      `<b>${safe(name)} · ${rows.length} стр.</b>${renderTable(rows.slice(0,6),['3.ods','22.ods'].includes(source.name))}`).join('') :
      `<pre>${safe(source.text.split('\n',8).join('\n').slice(0,360))}…</pre>`;
    return `<aside class="trainFile"><button data-action="file">${glyph('book')}Скачать ${source.name}${glyph('next')}</button>
      <details><summary>Посмотреть начало файла</summary>${preview}</details>
      <span role="status"></span></aside>`;
  }

  function problem(item) {
    return `<article class="trainProblem" data-task-id="${item.id}">
      <div class="trainDifficulty">${infoBank.levels[item.level]} уровень</div>
      <h3>${item.title}</h3>
      ${item.prompt.map(p=>`<p>${promptText(p)}</p>`).join('')}
      ${item.graph?networkPicture(item.graph):''}
      ${item.table?renderTable(item.table):''}
      ${item.source?filePanel(item.source):''}
      <p class="trainAsk">${promptText(item.question)}</p>
    </article>`;
  }

  function answerLabel(item) {
    if(item.number===20)return 'Два числа по возрастанию';
    if(item.number===25)return 'Пять пар чисел';
    if(item.answer.length===2)return 'Два числа по порядку';
    if(item.format==='letters')return 'Порядок букв';
    if(item.format==='bits')return 'Двоичный код';
    return 'Твой ответ';
  }

  function fields(item,values) {
    const letters=item.format==='letters', bits=item.format==='bits';
    const count=item.answer.length;
    const titles=item.columns || (count===2?['Первое','Второе']:null);
    const grid=count>2;
    const label=i=>titles?titles[i%2]:letters?'xyzw':bits?'Нули и единицы':'Введи число';
    return `${grid?`<div class="trainColHead"><b>${titles[0]}</b><b>${titles[1]}</b></div>`:''}
      <div class="trainFields${grid?' trainMatrix':''}" role="group" aria-labelledby="trainAnswerLabel">
        ${item.answer.map((_,i)=>`<input type="text" inputmode="${letters||(item.signed&&i===1)?'text':'numeric'}" autocomplete="off"
          autocapitalize="off" spellcheck="false" maxlength="${grid?180:count>1?48:20}" name="answer"
          aria-label="${grid?'Строка '+(1+Math.floor(i/2))+', ':''}${titles?label(i):answerLabel(item)}"
          aria-describedby="trainerReply" enterkeyhint="${i<count-1?'next':'done'}"
          placeholder="${grid?'—':label(i)}" value="${safe(values[i])}">`).join('')}
      </div>`;
  }

  function formatValues(item, values) {
    const v=item.answer.map((_,i)=>safe(values[i]?.toString().trim()||'—'));
    if(v.length<=2)return v.join('  ');
    return v.map((x,i)=>i%2?'':x+'   '+v[i+1]).filter(Boolean).join('\n');
  }

  function question() {
    const {item, mix, queue, index} = view;
    toolbar(`Задание № ${item.number}`, item);
    const ordinal = mix ? `Задача ${index + 1} из ${queue.length}` : `Вариант ${item.variant} из ${infoBank.length}`;
    const selector = mix || view.filter ? `<span>${ordinal}</span>` :
      `<button class="trainSelector" data-action="variants">${ordinal}${glyph('next')}</button>`;
    const game = !mix && !view.filter && item.number >= 19 && item.number <= 21;
    return `<div class="trainMeta">
        ${selector}${quickRound(view)?`<small>Вариант ${item.variant}</small>`:''}
        ${mix && queue.length<=5 ? `<span class="trainDots" aria-hidden="true">${queue.map((_, k) =>
          `<i class="${k === index ? 'current' : k < index ? 'past' : ''}"></i>`).join('')}</span>` :
          '<span id="trainStatus"></span>'}
      </div>
      ${view.theme||view.onlyNew?`<div class="trainSubset">${view.theme?'По теме':'Новые'} · ${index+1} из ${queue.length}</div>`:''}
      ${problem(item)}
      <form id="trainerForm" novalidate>
        <div class="trainLabel">
          <span id="trainAnswerLabel">${answerLabel(item)}</span>
          <button type="button" data-action="hint" aria-expanded="${view.hint}" aria-controls="trainHint">${glyph('hint')}Подсказка</button>
        </div>
        <p id="trainHint" ${view.hint ? '' : 'hidden'}>${safe(item.hint)}</p>
        ${fields(item, view.values)}
        <div id="trainerReply" role="status"></div>
        <button type="submit" class="trainPrimary" id="trainerCheck">Проверить</button>
        <button type="button" class="trainPrimary" data-action="next" id="trainerNext" hidden>${nextLabel()}${glyph('next')}</button>
      </form>
      <div class="trainLinks">
        <button data-action="solution">${glyph('book')}Разбор и Python</button>
        ${quickRound(view)?'<button data-action="exitMix" aria-haspopup="dialog">Выйти</button>':mix ? '' : `<button data-action="next" id="trainerSkip">Дальше${glyph('next')}</button>`}
      </div>
      ${game ? `<div class="trainRelated"><span>Та же игра</span>${[19, 20, 21].map(n =>
        `<button data-game="${n}" aria-current="${n === item.number}">№ ${n}</button>`).join('')}</div>` : ''}`;
  }

  function nextLabel() {
    if (view.mix && view.index + 1 === view.queue.length) return 'Показать итог';
    if (view.filter && view.index + 1 === view.queue.length) return 'К списку';
    return 'Следующая задача';
  }

  function solution() {
    const {item} = view;
    toolbar(`Разбор № ${item.number}`, item);
    const note=view.given?.some(v=>v.trim()) && !infoBank.issue(item,view.given,true)
      ? infoBank.feedback(item,view.given).message : '';
    return `<div class="trainMeta"><span>${item.title}</span><span>Вариант ${item.variant}</span></div>
      ${view.summary?`<details class="trainRecap"><summary>Показать условие</summary>${problem(item)}</details>`:''}
      <section class="trainSolution">
        ${view.given?`<p class="trainGiven">Твой ответ <span>${formatValues(item,view.given)}</span></p>`:''}
        ${note?`<p class="trainGiven">${safe(note)}</p>`:''}
        <h3>Ответ <span>${formatValues(item,item.answer)}</span></h3>
        <ol>${item.steps.map(s => `<li>${promptText(s)}</li>`).join('')}</ol>
      </section>
      <div class="trainCode">
        <div><h3>${glyph('code')}Python</h3>
          <button data-action="copy" aria-live="polite">Копировать</button></div>
        <pre tabindex="0"><code id="trainerCode">${safe(item.code)}</code></pre>
      </div>
      <button id="pyExample" class="trainText" data-action="python">${glyph('play')}Открыть пример в Python</button>
      <button class="trainPrimary" data-action="back">${view.summary ? 'К итогам' : 'К заданию'}</button>`;
  }

  async function copy(button) {
    const code = byId('trainerCode');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Скопировано';
    } catch {
      if (!code.isConnected) return;
      const range = document.createRange();
      range.selectNodeContents(code);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      button.textContent = 'Код выделен';
    }
  }

  function result() {
    toolbar('Итог тренировки');
    const {answers} = view;
    const total = answers.filter(a => a.correct).length;
    const rows = answers.map(({item, correct, reason}) => `<button data-review-id="${item.id}">
        <span class="trainGrade ${correct ? 'good' : 'retry'}">${glyph(correct ? 'check' : 'restore')}</span>
        <span><b>№ ${item.number} · ${item.title}</b><small>${reason}</small></span>${glyph('next')}
      </button>`).join('');
    return `<section class="trainScore"><strong>${total} из ${answers.length}</strong>
        <p>Верно с первой попытки без разбора</p></section>
      <div class="trainList">${rows}</div>
      ${view.logged ? '<p class="trainLogged" role="status">Занятие добавлено в дневник</p>' :
        `<form id="trainLog">
          <label>Минуты <input type="number" min="1" max="1440" step="1" required inputmode="numeric" value="${safe(view.minutes)}"></label>
          <button type="submit">В дневник</button>
          <p id="trainLogStatus" role="alert"></p>
        </form>`}
      <button class="trainPrimary" data-action="again">${glyph('play')}${view.kind==='custom'?'Ещё раз по тем же номерам':'Ещё 5 задач'}</button>
      <button class="trainText" data-action="back">${view.kind==='smart'?'К статистике':'К выбору номеров'}</button>`;
  }

  function logSession() {
    if (view.logged) return;
    const message = byId('trainLogStatus');
    const minutes = byId('trainLog').querySelector('input').valueAsNumber;
    const totals=new Map();
    for(const {item,correct} of view.answers){
      const row=totals.get(item.number)||[item.number,0,0];
      row[1]++;
      row[2]+=Number(correct);
      totals.set(item.number,row);
    }
    const lesson = {
      s: 'inf', day: studyToday(), minutes,
      rows: [...totals.values()],
      note: 'Тренажёр · первая попытка без разбора. Варианты ' +
        view.answers.map(a => `№ ${a.item.number} (${a.item.variant})`).join(', ')
    };
    if (!crypto.randomUUID) {
      message.textContent = 'Для записи в дневник открой приложение по защищённому соединению в современном браузере.';
      return;
    }
    view.lessonId ??= crypto.randomUUID();
    const error = diary.persist('lessons', view.lessonId, lesson);
    if (error) {
      message.textContent = error;
      return;
    }
    view.logged = true;
    appTools.refresh();
    diary.draw();
    draw(true);
  }

  function showFeedback() {
    const box = byId('trainerReply');
    const {error, correct, mix, revealed} = view;
    const status=byId('trainStatus');
    if(status)status.innerHTML=solved(view.item)?glyph('check')+' Решено':missed(view.item)?'Повторение':'';
    const ready = correct || (mix && (view.first || revealed));
    const inputs = body.querySelectorAll('#trainerForm input');
    box.className = correct ? 'good' : 'retry';
    box.textContent = correct ? view.item.answer.length>2 ? 'Верно! Все пять пар совпали.' : 'Верно! ' + view.item.answer.join(' ') : error;
    for (const [i,input] of inputs.entries()) {
      input.readOnly = correct;
      input.setAttribute('aria-invalid', String(!!error && view.invalid.includes(i)));
    }
    if(correct)byId('pyTransfer').hidden=true;
    byId('trainerCheck').hidden = correct;
    byId('trainerNext').hidden = !ready;
    if (!mix) byId('trainerSkip').hidden = correct;
  }

  function check() {
    if (view.correct) return;
    const fields = [...body.querySelectorAll('#trainerForm input')];
    const values = fields.map(input => input.value.trim());
    const bad = infoBank.issue(view.item,values);
    if (bad) {
      view.invalid = [bad.i];
      view.error = bad.message;
      showFeedback();
      fields[bad.i].focus();
      return;
    }
    const earned = infoBank.grade(view.item, values);
    const correct = earned === SUBJECTS.inf.tasks[view.item.number-1];
    view.correct = correct;
    const feedback = infoBank.feedback(view.item, values);
    view.invalid = feedback.indices;
    view.error = correct ? '' : feedback.message || 'Пока неверно. Попробуй ещё раз или открой подсказку.';
    if (!view.first) {
      view.first = {item: view.item, correct: correct && !view.revealed,
        reason: view.revealed ? 'С разбором' : correct ? 'С первой попытки' : 'Ошибка в первой попытке'};
    }
    if(!view.revealed)recordAnswer(view,correct);
    else mark(view.item.id, {result: correct ? 'right' : 'wrong'});
    showFeedback();
    if (correct) {
      pulse(true);
      byId('trainerNext').focus({preventScroll: true});
    } else {
      const field = fields[view.invalid[0] ?? 0];
      field.focus({preventScroll: true});
      field.select();
    }
    byId('trainerForm').scrollIntoView({block: 'nearest', behavior: 'instant'});
  }

  const pages = {home, analytics, builder, mixSetup, question, variants, collection, solution, result, exam:exam.screen};
  function draw(restore = false) {
    const top = restore ? view.top ?? body.scrollTop : 0;
    if(quickRound(view)||history.some(quickRound))window.addEventListener('beforeunload',warnOnLeave);
    else window.removeEventListener('beforeunload',warnOnLeave);
    body.innerHTML = pages[view.page]();
    if(view.page==='solution')python.bind(view.item,'example');
    else if(view.page==='question')python.bind(view.item,'task');
    else if(view.page==='exam' && byId('paperForm'))python.bind(exam.currentItem(),'exam');
    else python.bind(null,null);
    if (view.page === 'question') showFeedback();
    body.scrollTop = top;
    const focus = restore && view.focus ? body.querySelector(view.focus) : null;
    (focus || heading).focus({preventScroll: true});
    trackQuestion();
    exam.syncTimer();
  }

  function push(next) {
    view.top = body.scrollTop;
    const button = document.activeElement?.closest('#trainerBody button');
    const attr = button?.getAttributeNames().find(key => key.startsWith('data-'));
    view.focus = attr ? `[${attr}="${button.getAttribute(attr)}"]` : '';
    history.push(view);
    view = next;
    draw();
  }

  function back() {
    if(byId('mixExit').open)return byId('mixExit').close();
    if(python.hide())return;
    if(quickRound(view))return askExit();
    if(view.page==='exam' && exam.back())return;
    if (!history.length) {
      panel.close();
      return;
    }
    popPage();
  }

  function popPage(){
    view = history.pop();
    draw(true);
  }

  function makeQuestion(queue, index, options = {}) {
    return {
      page: 'question', item: infoBank.get(queue[index].id), index, queue, values: [],
      hint: false, correct: false, revealed: false, error: '', ...options
    };
  }

  function startTopic(number, variant) {
    const direct=infoBank.lookup(number+'.'+variant);
    if(direct && !matches(direct))selectLevel(0,false);
    const queue = availableFor(number);
    const index = variant ? queue.findIndex(row => row.variant === variant) :
      queue.findIndex(row => !solved(row));
    push(makeQuestion(queue, Math.max(index, 0)));
  }

  // Keep the filter and last draw, never the unfinished round or its score.
  let lastMix={numbers:[],ids:[]};
  function openMix(){
    try{
      const data=storageKey && JSON.parse(localStorage.getItem(storageKey+'.mix'));
      if(storageKey && Array.isArray(data?.numbers) && Array.isArray(data.ids)){
        lastMix={numbers:data.numbers.filter(n=>numbers.has(n)),ids:data.ids.filter(id=>infoBank.lookup(id)).slice(0,5)};
      }
    }catch{}
    push({page:'mixSetup',chosen:new Set(lastMix.numbers)});
  }

  function startRound(){
    const numbers=[...view.chosen];
    const pool=numbers.length?numbers:topics.map(t=>t.number);
    const queue=trainerInsights.five(pool,availableFor,records,lastMix.ids);
    lastMix={numbers,ids:queue.map(t=>t.id)};
    try{if(storageKey)localStorage.setItem(storageKey+'.mix',JSON.stringify(lastMix))}catch{}
    push(makeQuestion(queue,0,{mix:true,answers:[],started:Date.now()}));
  }

  function warnOnLeave(e){
    e.preventDefault();
    e.returnValue=true;
  }

  function askExit(){
    practiceClock.stop();
    byId('mixExit').showModal();
  }

  function nextQuestion() {
    const {queue, index, mix, filter, kind} = view;
    if (mix) {
      const answers = [...view.answers, view.first || {item: view.item, correct: false, reason: 'С разбором'}];
      if (index + 1 === queue.length) {
        const minutes = Math.min(1440, Math.max(1, Math.round((Date.now() - view.started) / 60000)));
        view = {page: 'result', answers, minutes, kind};
        if(kind)sessions.delete(sessionKey(kind));
      } else {
        view = makeQuestion(queue, index + 1, {mix, answers, kind, started: view.started});
        if(kind)sessions.set(sessionKey(kind),view);
      }
    } else {
      if (filter && index + 1 === queue.length) return back();
      view = makeQuestion(queue, (index + 1) % queue.length, {filter,theme:view.theme,onlyNew:view.onlyNew});
    }
    draw();
  }

  function click(event) {
    const button = event.target.closest('button');
    if (!button) return;
    const {action, topic, list, pick, variant, game, reviewId} = button.dataset;
    if (button.dataset.difficulty!==undefined) {
      selectLevel(Number(button.dataset.difficulty));
      if(view.page==='exam')exam.open();
      draw();
      body.querySelector('[data-difficulty][aria-pressed=true]')?.focus({preventScroll:true});
      return;
    }
    if(action==='mix')return openMix();
    if(action==='startMix')return startRound();
    if(action==='exitMix')return askExit();
    if(action==='analytics')return push({page:'analytics'});
    if(action==='builder')return push({page:'builder',chosen:new Set()});
    if(action==='smart')return tailored('smart',true);
    if(action==='resumeCustom')return tailored('custom',true);
    if(action==='generate')return tailored('custom');
    if(action==='selectAll' || action==='clearMix' || button.dataset.number){
      const n=Number(button.dataset.number);
      if(action==='clearMix')view.chosen.clear();
      else if(action==='selectAll')view.chosen=new Set(view.chosen.size===topics.length?[]:topics.map(t=>t.number));
      else if(view.chosen.has(n))view.chosen.delete(n);
      else view.chosen.add(n);
      const top=body.scrollTop;
      draw();
      body.scrollTop=top;
      body.querySelector(n?'[data-number="'+n+'"]':action==='clearMix'?'[data-number]':'[data-action=selectAll]').focus({preventScroll:true});
      return;
    }
    if(button.dataset.edition && view.page==='variants'){
      view.onlyNew=button.dataset.edition==='new';
      draw();
      body.querySelector('[data-edition][aria-pressed=true]').focus({preventScroll:true});
      return;
    }
    if (action === 'papers') {
      exam.open(true);
      return push({page:'exam'});
    }
    if (action === 'file') {
      const source=(view.page==='exam'?exam.currentItem():view.item).source;
      try {
        infoFiles.download(infoFiles.build(source));
      } catch {
        button.parentElement.querySelector('[role=status]').textContent='Не удалось скачать. Открой тренажёр в браузере.';
      }
      return;
    }
    if (view.page==='exam') return exam.click(button);
    if (topic) return startTopic(+topic);
    if (list) return push({page: 'collection', filter: list});
    if (pick) {
      const queue = filtered(view.filter);
      const index = queue.findIndex(item => item.id === pick);
      if (index < 0) return draw();
      return push(makeQuestion(queue, index, {filter: view.filter}));
    }
    if (game && +game !== view.item.number) {
      const queue=availableFor(+game);
      view = makeQuestion(queue,queue.findIndex(e=>e.variant===view.item.variant));
      return draw();
    }
    if (variant) {
      const prev = history.pop();
      const {rows,theme,onlyNew}=view;
      const index=rows.findIndex(e=>e.id===variant);
      view=variant===prev.item.id ? {...prev,queue:rows,index,theme,onlyNew} :
        makeQuestion(rows,index,{theme,onlyNew});
      return draw();
    }
    if (reviewId) return push({page: 'solution', item: infoBank.get(reviewId), summary: true});
    if (action === 'variants') return push({page: 'variants', item: view.item, theme:view.theme, onlyNew:view.onlyNew});
    if (action === 'hint') {
      view.hint = !view.hint;
      byId('trainHint').hidden = !view.hint;
      button.setAttribute('aria-expanded', view.hint);
      if (view.hint) byId('trainHint').scrollIntoView({block: 'nearest'});
    }
    if (action === 'solution') {
      view.revealed = true;
      push({page: 'solution', item: view.item, given:view.values.some(v=>v.trim())?view.values:null});
    }
    if (action === 'python')return python.show();
    if (action === 'copy') copy(button);
    if (action === 'next') nextQuestion();
    if (action === 'back') back();
    if (action === 'again') {
      const {kind}=view;
      back();
      if(kind)tailored(kind);
      else startRound();
    }
  }

  function open(number, variant) {
    load();
    history = [];
    view = {page: 'home'};
    if (!panel.open) panel.showModal();
    draw();
    if (numbers.has(number)) startTopic(number, variant);
  }

  function init() {
    const user = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (!miniLaunch) storageKey = 'ege.calc.trainer.v1';
    else if (Number.isSafeInteger(user)) storageKey = `ege.calc.trainer.v1.tg.${user}`;
    else unavailable();

    if(storageKey){
      try{selectLevel(Number(localStorage.getItem(storageKey+'.level')),false)}catch{}
    }
    exam.attach(storageKey);
    panel.addEventListener('close',refreshRoute);
    panel.addEventListener('close',()=>{if(!panel.open){practiceClock.stop();exam.stop()}});
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){practiceClock.stop();exam.pause()}
      else if(panel.open){trackQuestion();exam.track()}
    });
    window.addEventListener('pagehide',()=>{practiceClock.stop();exam.pause()});
    panel.oncancel = e => {e.preventDefault(); back()};
    byId('trainerBack').onclick = back;
    byId('trainerClose').onclick = back;
    const exit=byId('mixExit');
    byId('mixStay').onclick=()=>exit.close();
    exit.onclose=()=>{if(quickRound(view))trackQuestion()};
    byId('mixLeave').onclick=()=>{
      exit.close();
      history.pop(); // Skip the number picker and return to the trainer home.
      popPage();
    };
    panel.addEventListener('close',()=>window.removeEventListener('beforeunload',warnOnLeave));
    star.onclick = () => {
      mark(view.item.id, {starred: !saved(view.item)});
      toolbar(heading.textContent, view.item);
    };
    body.onclick = click;
    body.onchange = e => {
      if(e.target.id!=='trainTheme')return;
      view.theme=e.target.value;
      draw();
      byId('trainTheme').focus({preventScroll:true});
    };
    body.onsubmit = e => {
      e.preventDefault();
      if (e.target.id === 'trainerForm') check();
      if (e.target.id === 'paperForm') exam.next();
      if (e.target.id === 'trainLog') logSession();
    };
    body.oninput = e => {
      if(view.page==='exam')return exam.input(e);
      if (e.target.name === 'answer') {
        view.values = [...body.querySelectorAll('#trainerForm input')].map(field => field.value);
        if (view.error) {
          view.error = '';
          showFeedback();
        }
      }
      if (e.target.closest('#trainLog')) view.minutes = e.target.value;
    };
    body.onkeydown = e => {
      if (e.key === 'Enter' && e.target.getAttribute('enterkeyhint') === 'next') {
        e.preventDefault();
        const inputs=[...body.querySelectorAll('input[name=answer]')];
        inputs[inputs.indexOf(e.target)+1]?.focus();
      }
    };
    body.onpaste = e => {
      if (e.target.name !== 'answer' || view.correct) return;
      const inputs = [...body.querySelectorAll('input[name=answer]')];
      if(inputs.length<2)return;
      const pasted = e.clipboardData?.getData('text').trim().replaceAll('−','-').split(/[\s,;]+/);
      if(!pasted || !pasted.every(v=>/^-?\d{1,18}$/.test(v)))return;
      const start=pasted.length===inputs.length?0:inputs.indexOf(e.target);
      if(pasted.length<2 || pasted.length+start>inputs.length)return;
      e.preventDefault();
      pasted.forEach((v,k)=>inputs[start+k].value=v);
      const last=inputs[start+pasted.length-1];
      last.dispatchEvent(new Event('input',{bubbles:true}));
      last.focus();
    };
    window.addEventListener('storage', e => {
      if (!storageKey || (e.key && e.key !== storageKey)) return;
      refreshRoute();
      load();
      if (!panel.open) return;
      if(view.page==='analytics')return draw(true);
      if (view.item && !star.hidden) toolbar(heading.textContent, view.item);
      else if (['home', 'collection', 'variants'].includes(view.page)) draw(true);
    });
    const params = new URLSearchParams(location.search);
    if (params.get('section') === 'trainer') {
      switchScreen('Learn');
      open(Number(params.get('task')), Number(params.get('variant')));
    }
  }
  return {init, open, back, routeIssues, supports: number => numbers.has(number)};
})();
