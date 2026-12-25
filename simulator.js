// The scenario lives only while the dialog is open. Never write it into state.
(() => {
  const dialog = byId('simulator');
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
      entries.push({row, saved, included, before, school:bonusKey(row)});
    }
    session.unavailable = [...favorites].filter(key => !found.has(key));
    return entries;
  }

  function compare() {
    const {basis,keys,marks,entries} = session;
    const scores = new Map(keys.map((key,i) => [key,marks[i]]));
    const cache = new Map(), beforeSchools = new Set(), afterSchools = new Set();
    const groups = {all:[], added:[], lost:[], saved:[], universities:[]};
    let beforeCount = 0;
    for (const entry of entries) {
      const {row,school,before,saved,included} = entry;
      const cut = row[basis];
      if (!saved && !cut) continue;
      entry.after = evaluateOffer(row,scores,cache);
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
      } else if (was) groups.lost.push(entry);
    }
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
    renderList();
  }

  function metric(id, before, after) {
    const change = after-before;
    byId(id).innerHTML = '<span>'+before+'</span> → <b>'+after+'</b>'+
      (change ? ' <strong class="'+(change>0?'simUp':'simDown')+'">'+signed(change)+'</strong>' : '');
  }

  function card({row,before,after,saved}) {
    const cut = row[session.basis], gap = cut - after.score;
    const ok = met(after,cut);
    const status = !cut ? 'Нет проходного' : after.score===null ? after.reason :
      gap>0 ? 'Не хватает '+points(gap) : gap===0 ? 'Ровно проходной балл' : 'Запас '+points(-gap);
    const year = row.year || (row.l ? 2026 : null);
    const tuition = session.basis==='c' && row.tuition ? '<p>Обучение · '+safe(tuitionLabel(row))+' в год</p>' : '';
    return `<details class="simResult"><summary>
      <span class="simMeta">${saved?'★ · ':''}${safe(cleanTitle(row._cname))} · Проходной${year?' '+safe(year):' (свой)'} · ${safe(cut||'—')}</span>
      <b>${safe(cleanTitle(row.u))}</b>
      <span>${safe(row.p)}</span>
      <span class="simStatus ${ok?'simUp':cut&&after.score!==null?'simDown':''}">${safe(status)}${glyph('next')}</span>
      </summary>
      <p>${safe(examLine(row))}</p>
      <p>Сейчас · ${safe(breakdown(before))}</p>
      <p>Сценарий · ${safe(breakdown(after))}</p>${tuition}
    </details>`;
  }

  function renderList() {
    const {groups,unavailable} = session;
    const count = view => groups[view].length + (view==='saved' ? unavailable.length : 0);
    if (session.view && session.view!=='saved' && !count(session.view)) session.view = null;
    const view = session.view || (count('added')?'added':count('lost')?'lost':'all');
    for (const button of byId('simTabs').children) {
      const key = button.dataset.view;
      button.hidden = !['all','saved'].includes(key) && !count(key);
      button.setAttribute('aria-pressed',key===view);
      const suffix = key==='universities' ? ' +'+count(key) : ['added','lost'].includes(key) ? ' · '+count(key) : '';
      button.textContent = button.dataset.label + suffix;
    }
    const message = view==='saved'
      ? count(view) ? 'Избранное из всех городов' : 'Отметь направления звёздочкой в разделе «Вузы».'
      : view==='universities' ? 'Новые вузы · По одному направлению с самым высоким проходным в каждом.'
      : view==='lost' ? 'В этом сценарии баллов на эти направления уже не хватает.'
      : !count(view) ? 'Нет совпадений с известным проходным. Попробуй изменить баллы или основу обучения.' : '';
    byId('simMessage').textContent = message;
    session.list = groups[view];
    session.shown = 0;
    byId('simResults').replaceChildren();
    showMore();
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
    byId('simResults').insertAdjacentHTML('beforeend',chunk.map(card).join(''));
    session.shown += chunk.length;
    byId('simMore').hidden = session.shown >= list.length;
  }

  function paintRange(input, value) {
    input.value = value;
    input.style.setProperty('--fill', (value / input.max * 100)+'%');
  }

  function update(marks) {
    session.marks = marks;
    const value = sum(marks), change = value-sum(session.base);
    paintRange(total,value);
    byId('simValue').value = value;
    byId('simDiff').textContent = signed(change);
    byId('simDiff').className = change>=0 ? 'simUp' : 'simDown';
    byId('simDiff').hidden = !change;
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
    session.anchor = session.base;
    session.view = null;
    update(session.base.slice());
    dialog.scrollTop = 0;
  }

  async function open() {
    const current = session = {};
    byId('simBody').hidden = true;
    byId('simReset').disabled = true;
    byId('simLoading').textContent = 'Загружаем направления…';
    dialog.showModal();
    dialog.scrollTop = 0;
    await ensureCatalog();
    if (session!==current) return;
    const names = new Map(citiesList.map(c=>[c.id,cleanTitle(c.name)]));
    const active = new Set(allRussia ? names.keys() : state.cities);
    const favorites = new Set(state.favs.map(key=>key.replace(/^kzn\|/,'kazan|')));
    const ids = new Set([...active,...Array.from(favorites,key=>key.split('|')[0])]);
    const missing = [...ids].filter(id => !cityCache[id] && names.has(id));
    await Promise.allSettled(missing.map(fetchOneCity));
    if (session!==current) return;
    current.keys = state.selected.slice();
    current.base = current.keys.map(getSec);
    current.entries = buildEntries(programsForCities([...ids]),active,favorites);
    const incomplete = !names.size || [...active].some(id=>!cityCache[id]) || !catalogReady;
    byId('simLoading').textContent = incomplete ? 'Часть базы недоступна. Итоги неполные.' : '';
    const scope = allRussia ? 'Вся Россия' : active.size<=2 ? Array.from(active,id=>names.get(id)||id).join(', ') : 'Городов · '+active.size;
    byId('simScope').textContent = scope+' · Без фильтров каталога';
    byId('simBase').textContent = sum(current.base);
    total.max = 100*current.keys.length;
    byId('simSubjects').innerHTML = current.keys.map((key,i) => `<label class="simSubject">
      ${subjectIcon(key)}<span>${safe(SUBJECTS[key].name)}</span>
      <span class="simPair">${current.base[i]} → <output id="sim-mark-${key}" for="sim-${key}"></output></span>
      <input id="sim-${key}" type="range" min="0" max="100" aria-label="${safe(SUBJECTS[key].name)}">
    </label>`).join('');
    byId('simDetails').open = dialog.querySelector('.simInfo').open = false;
    byId('simBody').hidden = false;
    byId('simReset').disabled = false;
    setBasis(funding||'b');
    reset();
  }

  byId('openSim').onclick = open;
  byId('simBack').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    cancelAnimationFrame(frame);
    session = null;
    byId('simResults').replaceChildren();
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
