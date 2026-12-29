// The scenario lives only while the dialog is open. Never write it into state.
(() => {
  const dialog = byId('simulator');
  const pairPick = byId('simPairPick');
  const query = byId('simQuery');
  const total = byId('simTotal');
  const sum = values => values.reduce((a,b) => a+b, 0);
  const met = (value,cut) => cut > 0 && value.score !== null && value.score >= cut;
  const pageSize = 24;
  let session, frame;

  // Anchor at the last manual split, so dragging back restores it exactly.
  function distribute(anchor, target) {
    const next = anchor.slice();
    const diff = Math.max(0, Math.min(100 * anchor.length, Math.round(target))) - sum(next);
    const step = Math.sign(diff);
    let remaining = Math.abs(diff);
    while (remaining) {
      for (let i=0; i<next.length && remaining; i++) {
        const value = next[i] + step;
        if (value >= 0 && value <= 100) {
          next[i] = value;
          remaining--;
        }
      }
    }
    return next;
  }

  function buildEntries(rows, active, favorites) {
    const scores = new Map(session.keys.map((key,i) => [key,session.base[i]]));
    const entries = [], cache = new Map(), found = new Set();
    for (const row of rows) {
      const key = identity(row), saved = favorites.has(key);
      const included = !row.legacyGroup && active.has(row._cid) && (row.b>0 || row.c>0);
      if (!saved && !included) continue;
      const before = evaluateOffer(row,scores,cache);
      // Changing marks cannot supply an absent subject or missing requirements.
      if (!saved && (before.missing || !row.s?.length || (row.l && !row.source))) continue;
      if (saved) found.add(key);
      entries.push({row,saved,included,before,school:bonusKey(row)});
    }
    session.unavailable = [...favorites].filter(key => !found.has(key));
    return entries;
  }

  function compare() {
    const {basis,keys,marks,entries,tokens} = session;
    const original = marks.every((v,i)=>v===session.base[i]);
    const otherMatches = [];
    const scores = new Map(keys.map((key,i) => [key,marks[i]]));
    const cache = new Map(), beforeSchools = new Set(), afterSchools = new Set();
    const groups = {all:[], added:[], lost:[], saved:[], universities:[], near:[]};
    let beforeCount = 0;
    for (const entry of entries) {
      const {row,school,before,saved,included} = entry;
      const cut = row[basis];
      if (!saved && !cut) continue;
      if (tokens.length && !matchesUniQuery(row,tokens)) continue;
      // Arrays are replaced, never edited. Changing a query or switching
      // funding does not require recomputing the same exam combination.
      if (entry.evaluatedFor!==marks) {
        entry.after = original ? before : evaluateOffer(row,scores,cache);
        entry.evaluatedFor = marks;
      }
      if (saved) groups.saved.push(entry);
      if (!included) continue;
      const was = met(before,cut), now = met(entry.after,cut);
      if (was) {
        beforeCount++;
        beforeSchools.add(school);
      }
      if (now) {
        afterSchools.add(school);
        groups.all.push(entry);
        if (!was) groups.added.push(entry);
      } else {
        if (was) groups.lost.push(entry);
        if (cut>0 && entry.after.score!==null && cut-entry.after.score<=10) groups.near.push(entry);
        if (cut>0 && tokens.length) otherMatches.push(entry);
      }
    }
    const gap = entry => entry.after.score===null ? Infinity : entry.row[basis]-entry.after.score;
    groups.near.sort((a,b)=>gap(a)-gap(b));
    // Entries are sorted by cutoff, so the first match represents the school.
    const newcomers = new Set();
    for (const entry of groups.added) {
      if (!beforeSchools.has(entry.school) && !newcomers.has(entry.school)) {
        newcomers.add(entry.school);
        groups.universities.push(entry);
      }
    }
    session.groups = groups;
    metric('simPrograms',beforeCount,groups.all.length);
    metric('simSchools',beforeSchools.size,afterSchools.size);
    // A targeted search should still find a known program 11+ points away.
    // Only reached cutoffs contribute to the two counters above the list.
    session.outside = otherMatches.length;
    if (otherMatches.length) groups.all.push(...otherMatches.sort((a,b)=>gap(a)-gap(b)));
    renderList();
  }

  function metric(id, before, after) {
    if (session.noData) {
      byId(id).textContent = '—';
      return;
    }
    const change = after-before;
    byId(id).innerHTML = '<span'+(change ? '' : ' hidden')+'>'+before+'</span>' +
      (change ? ' → ' : '') + '<b>'+after+'</b>'+
      (change ? ' <strong class="'+(change>0?'simUp':'simDown')+'">'+signed(change)+'</strong>' : '');
  }

  // Keep the other test scores fixed. A one-point gap does not necessarily
  // mean that adding one point is possible on the actual conversion scale.
  function examTargets(row,cut,scores) {
    const result = [];
    if (!(cut>0) || met(evaluateOffer(row,scores,new Map()),cut)) return result;
    const trial = new Map(scores);
    for (const [key,start] of scores) {
      const {scale} = SUBJECTS[key];
      for (let primary=1; primary<scale.length; primary++) {
        const mark = scale[primary];
        if (mark<=start || mark===scale[primary-1]) continue;
        trial.set(key,mark);
        // A cached slot sum is valid for one set of exam scores only.
        const offer = evaluateOffer(row,trial,new Map());
        if (!met(offer,cut)) continue;
        result.push({key,start,primary,mark,score:offer.score});
        break;
      }
      trial.set(key,start);
    }
    return result;
  }

  function card({row,after,saved},index) {
    const cut = row[session.basis], gap = cut - after.score;
    const ok = met(after,cut);
    const status = !cut ? 'Нет проходного' : after.score===null ? after.reason :
      gap>0 ? 'Не хватает '+gap+' '+words(gap,['балла','баллов','баллов']) :
      gap===0 ? 'Ровно проходной балл' : 'Запас · '+points(-gap);
    const year = row.year || (row.l ? 2026 : null);
    const tuition = session.basis==='c' && row.tuition ? '<p>Обучение · '+safe(tuitionLabel(row))+' в год</p>' : '';
    return `<details class="simResult" data-item="${index}"><summary>
      <span class="simMeta">${saved?'★ · ':''}${safe(cleanTitle(row._cname))} · Проходной${year?' '+safe(year):' (свой)'} · ${safe(cut||'—')}</span>
      <b>${safe(cleanTitle(row.schoolName||row.u))}</b>
      <span>${safe(row.p)}</span>
      <span class="simStatus ${ok?'simUp':cut&&after.score!==null?'simDown':''}">${safe(status)}${glyph('next')}</span>
      </summary>
      <p>${safe(examLine(row))}</p>
      <div class="simBreakdown"></div>${tuition}
      ${!ok && cut>0 && !after.missing ? '<section class="simTargets"></section>' : ''}
      <div class="simLinks">
        <button class="simSave" ${saved?'disabled':''}>${saved?'★ В избранном':'☆ В избранное'}</button>
        <button class="simChoice">${compareLabel(row)}</button>
        ${admissionLink(row)}
      </div>
    </details>`;
  }

  function compareLabel(row) {
    const count=comparisonKeys().length;
    if(compared.has(identity(row)))return 'В сравнении · '+count+' →';
    return count>=5?'Открыть сравнение · 5 из 5 →':'＋ Сравнить';
  }
  function updateSelection() {
    const count=comparisonKeys().length;
    const open=byId('simShowCompare');
    open.hidden=!count;
    open.textContent='Сравнить по этим баллам · '+count+' из 5 →';
    for(const button of byId('simResults').querySelectorAll('.simChoice')){
      const item=session.list[button.closest('[data-item]').dataset.item];
      if(item)button.textContent=compareLabel(item.row);
    }
  }
  function compareScenario() {
    const scores=Object.fromEntries(session.keys.map((k,i)=>[k,session.marks[i]]));
    compareView(scores);
    byId('comparison').addEventListener('close',()=>{
      if(session && dialog.open)updateSelection();
    },{once:true});
  }
  byId('simShowCompare').onclick=compareScenario;

  function describeScore(row,result,scores) {
    if (result.score===null) return result.reason;
    const keys = [];
    bestExamSum(row.s,scores,row.min,keys);
    const parts = keys.map(k=>SUBJECTS[k].short+' '+scores.get(k));
    if (result.bonus) parts.push('ИД '+result.bonus);
    if (row.dvi?.length) parts.push('ДВИ '+result.dvi);
    return parts.join(' + ')+' = '+result.score;
  }

  // Calculate possible substitutions only when the relevant card opens.
  function explain(details) {
    const box = details.querySelector('.simBreakdown');
    if (box.childElementCount) return;
    const {row,after,before} = session.list[details.dataset.item];
    const scores = new Map(session.keys.map((k,i)=>[k,session.marks[i]]));
    const base = new Map(session.keys.map((k,i)=>[k,session.base[i]]));
    const original = describeScore(row,before,base);
    const current = describeScore(row,after,scores);
    if (original===current) {
      box.innerHTML = '<p>Расчёт · '+safe(current)+'</p>';
    } else {
      box.innerHTML = '<p>Было · '+safe(original)+'</p><p>Стало · '+safe(current)+'</p>';
    }
    const container = details.querySelector('.simTargets');
    if (!container) return;
    const targets = examTargets(row,row[session.basis],scores);
    if (!targets.length) {
      if (after.score!==null) container.innerHTML='<p>Изменения одного предмета недостаточно.</p>';
      return;
    }
    container.innerHTML = `<h3>Если изменить один предмет</h3>
      <p>Минимум по шкале 2026 года при остальных баллах без изменений. Нажми, чтобы проверить.</p>
      ${targets.map(({key,start,mark,primary,score})=>`
        <button class="simTry" data-key="${key}" data-mark="${mark}">
          <span>${subjectIcon(key)}</span><span><b>${safe(SUBJECTS[key].name)}</b>
          <small>Первичные · ${primary} из ${SUBJECTS[key].max}</small></span>
          <span><b>${start} → ${mark}</b><small>Итог · ${score}</small></span>
          ${glyph('next')}
        </button>`).join('')}`;
  }

  function clearTrial() {
    session.trial = null;
    byId('simTrial').hidden = true;
  }

  function tryMark(entry,button) {
    const {key,mark} = button.dataset;
    const index = session.keys.indexOf(key);
    const marks = session.marks.slice();
    marks[index] = Number(mark);
    const actual = evaluateOffer(entry.row,new Map(session.keys.map((k,i)=>[k,marks[i]])),new Map());
    const cut = entry.row[session.basis];
    if (!met(actual,cut)) return;
    session.trial = {
      marks:session.marks,anchor:session.anchor,view:session.view,entry,
      scroll:dialog.scrollTop,shown:session.shown
    };
    const box = byId('simTrial');
    byId('simTrialTitle').textContent = cleanTitle(entry.row.schoolName||entry.row.u)+' · '+entry.row.p;
    byId('simTrialSubject').textContent = SUBJECTS[key].name+' · '+session.marks[index]+' → '+marks[index];
    byId('simTrialScore').textContent = 'Итог '+actual.score+' · Проходной '+cut;
    box.hidden = false;
    session.anchor = marks;
    if (session.view!=='saved') session.view=null;
    byId('simDetails').open = false;
    update(marks,true);
    dialog.scrollTop = 0;
    byId('simUndo').focus({preventScroll:true});
  }

  byId('simUndo').onclick = () => {
    const previous = session.trial;
    if (!previous) return;
    session.anchor = previous.anchor;
    session.view = previous.view;
    session.restore = previous;
    update(previous.marks);
  };

  function renderList() {
    const {groups,tokens} = session;
    const unavailable = session.unavailable.filter(key=>
      tokens.every(([word])=>key.toLowerCase().replace(/ё/g,'е').includes(word)));
    const count = view => groups[view].length + (view==='saved' ? unavailable.length : 0);
    if (session.view && session.view!=='saved' && !count(session.view)) session.view = null;
    let view = session.view || 'all';
    if (!session.view) {
      if (count('added')) view='added';
      else if (count('lost')) view='lost';
      else if (count('near') && (!count('all') || count('near')===count('all'))) view='near';
    }
    for (const button of byId('simTabs').children) {
      const key = button.dataset.view;
      button.hidden = !['all','saved'].includes(key) && !count(key);
      button.setAttribute('aria-pressed',key===view);
      const suffix = key==='universities' ? ' +'+count(key) : ['added','lost','near'].includes(key) ? ' · '+count(key) : '';
      button.textContent = key==='all' && tokens.length ? 'Все · '+count('all') : button.dataset.label + suffix;
    }
    const notes = {
      universities:'Новые вузы · По одному направлению с самым высоким проходным в каждом.',
      near:'До проходного не хватает от 1 до 10 баллов. Сначала ближайшие направления.',
      lost:'В этом сценарии баллов на эти направления уже не хватает.',
      saved:'Избранное из всех городов',
      all:session.outside ? 'Показаны и варианты с недобором. В итогах выше учтены только достигнутые проходные.' : ''
    };
    if (!count('saved')) notes.saved = tokens.length ? 'По этому запросу в избранном ничего нет.' : 'Открой направление и нажми «В избранное».';
    if (!count('all')) notes.all = tokens.length ? 'Совпадений с известным проходным для выбранных ЕГЭ и основы обучения нет.' : 'Нет совпадений с известным проходным. Попробуй изменить баллы или основу обучения.';
    if (!tokens.length && !count('all') && !session.marks.some(Boolean))
      notes.all = 'Передвинь ползунок суммы или укажи баллы по предметам. Калькулятор останется без изменений.';
    if (session.noData) notes.all = 'Подключись к сети и повтори загрузку.';
    byId('simMessage').textContent = notes[view];
    session.list = groups[view];
    session.shown = 0;
    byId('simResults').replaceChildren();
    showMore();
    updateSelection();
    if (session.restore) {
      const {entry,shown,scroll} = session.restore;
      session.restore = null;
      const index = session.list.indexOf(entry);
      while (session.shown < Math.min(shown,session.list.length)) showMore();
      const details = byId('simResults').children[index];
      if (details) {
        details.open = true;
        explain(details);
        details.querySelector('summary').focus({preventScroll:true});
        dialog.scrollTop = scroll;
      }
    }
    if (view==='saved') {
      for (const key of unavailable) {
        const p = document.createElement('p');
        p.textContent = key.split('|').slice(1).join(' · ')+' · Нет данных для расчёта';
        byId('simResults').append(p);
      }
    }
  }

  function showMore() {
    const {list,shown} = session;
    const chunk = list.slice(shown,shown+pageSize);
    byId('simResults').insertAdjacentHTML('beforeend',chunk.map((entry,i)=>card(entry,shown+i)).join(''));
    session.shown += chunk.length;
    byId('simMore').hidden = session.shown >= list.length;
  }

  function paintRange(input, value) {
    input.value = value;
    input.style.setProperty('--fill', (value / input.max * 100)+'%');
  }

  function update(marks,fromTrial=false) {
    if (!fromTrial) clearTrial();
    session.marks = marks;
    const pair = session.pair;
    const atPair = pair && session.keys.every((key,i)=>marks[i]===pair.scores[key]);
    byId('simCaption').textContent = atPair ? pair.label : 'Только для расчёта';
    pairPick.value = atPair ? String(session.sources.indexOf(pair)) : '';
    const value = sum(marks), change = value-sum(session.base);
    paintRange(total,value);
    byId('simValue').value = value;
    byId('simDiff').textContent = signed(change);
    byId('simDiff').className = change>=0 ? 'simUp' : 'simDown';
    byId('simDiff').hidden = !change;
    byId('simBase').hidden = !change;
    document.querySelector('.simArrow').hidden = !change;
    byId('simSplit').textContent = marks.join(' + ');
    for (const button of dialog.querySelectorAll('[data-step]')) {
      button.disabled = Number(button.dataset.step)>0 ? value===Number(total.max) : !value;
    }
    session.keys.forEach((key,i) => {
      paintRange(byId('sim-'+key),marks[i]);
      byId('sim-mark-'+key).value = marks[i];
    });
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(compare);
  }

  function setBasis(basis) {
    session.basis = basis;
    for (const button of byId('simFunding').children) {
      button.setAttribute('aria-pressed',button.dataset.basis===basis);
    }
    session.entries.sort((a,b) => (b.row[basis]||0)-(a.row[basis]||0));
  }

  function reset() {
    session.pair = null;
    session.anchor = session.base;
    session.view = null;
    update(session.base.slice());
    dialog.scrollTop = 0;
  }

  // A comparison never mixes a missing exam with a mark from the calculator.
  function applyPair() {
    if (pairPick.value==='') {
      session.pair = null;
      return update(session.marks);
    }
    const pair = session.sources[Number(pairPick.value)];
    session.pair = pair;
    session.anchor = session.keys.map(key=>pair.scores[key]);
    session.view = null;
    update(session.anchor.slice());
  }

  function selectSource() {
    const source = session.sources[byId('simSource').selectedIndex];
    pairPick.replaceChildren(new Option('Вручную',''));
    session.sources.forEach((candidate,i)=>{
      if (source!==candidate && sameSubjects(source,candidate)) pairPick.add(new Option(candidate.title,i));
    });
    byId('simPairChoice').hidden = pairPick.options.length===1;
    session.keys = Object.keys(source.scores);
    session.base = Object.values(source.scores);
    session.entries = buildEntries(session.rows,session.active,session.favorites);
    byId('simSubjectNames').textContent = source.mock!==undefined
      ? session.keys.map(k=>SUBJECTS[k].short).join(' · ') : '';
    byId('simBase').textContent = sum(session.base);
    total.max = 100*session.keys.length;
    byId('simSubjects').innerHTML = session.keys.map((key,i) => `<label class="simSubject">
      ${subjectIcon(key)}<span>${safe(SUBJECTS[key].name)}</span>
      <span class="simPair">${session.base[i]} → <output id="sim-mark-${key}" for="sim-${key}"></output></span>
      <input id="sim-${key}" type="range" min="0" max="100" aria-label="${safe(SUBJECTS[key].name)}">
    </label>`).join('');
    byId('simDetails').open = dialog.querySelector('.simInfo').open = false;
    setBasis(session.basis);
    reset();
  }

  function prepareSources(initialId,comparisonId) {
    const sources = admissionScoreSources();
    session.sources = sources;
    const select = byId('simSource');
    select.replaceChildren(...sources.map((source,i)=>new Option(source.title,i)));
    select.selectedIndex = Math.max(0,sources.findIndex(source=>source.mock===initialId));
    byId('simOrigin').hidden = sources.length===1;
    selectSource();
    if (comparisonId!==undefined) {
      const i = sources.findIndex(source=>source.mock===comparisonId);
      pairPick.value = String(i);
      if (pairPick.selectedIndex>0) applyPair();
    }
  }

  async function loadPrograms(current) {
    byId('simRetry').hidden = true;
    byId('simLoading').textContent = 'Загружаем направления…';
    await ensureCatalog();
    if (allRussia && nationwideRequest) await nationwideRequest;
    if (session!==current || !dialog.open) return;
    const names = new Map(citiesList.map(c=>[c.id,cleanTitle(c.name)]));
    const active = new Set(allRussia ? names.keys() : state.cities);
    const favorites = new Set(state.favs.map(key=>key.replace(/^kzn\|/,'kazan|')));
    const ids = new Set([...active,...Array.from(favorites,key=>key.split('|')[0])]);
    const missing = [...ids].filter(id => !cityCache[id] && names.has(id));
    for (let i=0; i<missing.length; i+=12) {
      if (session!==current || !dialog.open) return;
      await Promise.allSettled(missing.slice(i,i+12).map(fetchOneCity));
    }
    if (session!==current || !dialog.open) return;
    current.active = active;
    current.favorites = favorites;
    current.rows = programsForCities([...ids]);
    const incomplete = !names.size || !catalogReady || [...ids].some(id=>names.has(id) && !cityCache[id]);
    current.noData = incomplete && !current.rows.some(row=>active.has(row._cid));
    byId('simLoading').textContent = current.noData ? 'Не удалось загрузить выбранные города.' :
      incomplete ? 'Часть базы недоступна. Итоги неполные.' : '';
    byId('simRetry').hidden = !incomplete;
    const scope = allRussia ? 'Вся Россия' : active.size<=2 ? Array.from(active,id=>names.get(id)||id).join(', ') : 'Городов · '+active.size;
    byId('simScope').textContent = scope+' · Проходные 2026 года';
    return true;
  }

  byId('simRetry').onclick = async()=>{
    const current = session;
    if (!await loadPrograms(current)) return;
    current.entries = buildEntries(current.rows,current.active,current.favorites);
    setBasis(current.basis);
    update(current.marks);
  };

  async function open(initialId,comparisonId) {
    const current = session = {basis:funding||'b',returnToCompare:comparisonId!==undefined};
    byId('simBody').hidden = true;
    byId('simReset').disabled = true;
    dialog.showModal();
    dialog.scrollTop = 0;
    if (!await loadPrograms(current)) return;
    query.value = initialId===undefined ? byId('uniSearch').value : '';
    current.tokens = uniTokens(query.value);
    byId('simClear').hidden = !query.value;
    prepareSources(initialId,comparisonId);
    byId('simBody').hidden = false;
    byId('simReset').disabled = false;
  }

  // Saving is explicit and one-way here. Only the main list can remove a
  // favorite along with its user's application status and priority.
  function saveProgram(entry,button) {
    const key = identity(entry.row);
    if (!state.favs.includes(key)) toggleFav(key);
    session.favorites.add(key);
    entry.saved = true;
    session.groups.saved = session.entries.filter(item=>item.saved &&
      (!session.tokens.length || matchesUniQuery(item.row,session.tokens)));
    button.disabled = true;
    button.textContent = '★ В избранном';
    button.closest('details').querySelector('.simMeta').prepend('★ · ');
  }
  byId('simResults').addEventListener('toggle',event=>{
    if (session && event.target.open && event.target.matches('.simResult')) explain(event.target);
  },true);
  byId('simResults').addEventListener('click',event=>{
    const button = event.target.closest('button');
    if (!button) return;
    const entry = session.list[button.closest('[data-item]').dataset.item];
    if (button.matches('.simChoice')) {
      if(compared.has(identity(entry.row)) || comparisonKeys().length>=5)return compareScenario();
      compareToggle(entry.row);
      updateSelection();
    }
    if (button.matches('.simSave')) saveProgram(entry,button);
    if (button.matches('.simTry')) tryMark(entry,button);
  });

  function filterResults() {
    clearTrial();
    session.tokens = uniTokens(query.value);
    if (session.view!=='saved') session.view=null;
    byId('simClear').hidden = !query.value;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(compare);
  }
  query.oninput = filterResults;
  query.onkeydown = event=>{ if (event.key==='Enter') query.blur(); };
  byId('simClear').onclick = ()=>{query.value='';filterResults();query.focus()};
  pairPick.onchange = applyPair;
  byId('simCompare').onclick = event=>{
    const {first,second} = event.currentTarget.dataset;
    byId('compareDialog').close();
    open(Number(first),Number(second));
  };
  byId('simSource').onchange = selectSource;
  byId('openSim').onclick = () => open();
  byId('mockList').addEventListener('click',event=>{
    const trigger = event.target.closest('[data-sim-mock]');
    if (trigger) open(Number(trigger.dataset.simMock));
  });
  byId('simBack').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    cancelAnimationFrame(frame);
    const restore = session?.returnToCompare && state.screen==='Mocks';
    session = null;
    byId('simResults').replaceChildren();
    if (restore) {
      byId('compareDialog').showModal();
      byId('simCompare').focus({preventScroll:true});
    }
  });
  byId('simReset').onclick = reset;
  byId('simMore').onclick = showMore;
  total.oninput = () => update(distribute(session.anchor,total.valueAsNumber));
  for (const button of dialog.querySelectorAll('[data-step]')) {
    button.onclick = () => {
      total.value = total.valueAsNumber + Number(button.dataset.step);
      total.oninput();
    };
  }
  byId('simSubjects').oninput = event => {
    const marks = session.marks.slice();
    marks[session.keys.indexOf(event.target.id.slice(4))] = event.target.valueAsNumber;
    session.anchor = marks;
    update(marks);
  };
  for (const button of byId('simFunding').children) {
    button.onclick = () => { setBasis(button.dataset.basis); update(session.marks); };
  }
  for (const button of byId('simTabs').children) {
    button.dataset.label = button.textContent;
    button.onclick = () => { session.view = button.dataset.view; renderList(); };
  }
})();
