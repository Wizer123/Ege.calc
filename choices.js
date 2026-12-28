// Keep select as the form control. One shared dialog also covers fields created after startup.
(() => {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  const sheet = document.createElement('dialog');
  sheet.id = 'choiceSheet';
  sheet.setAttribute('aria-labelledby','choiceHeading');
  sheet.innerHTML = `<header><h2 id="choiceHeading"></h2>
    <button type="button" aria-label="Закрыть список"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18L18 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
    </header><div role="group" aria-labelledby="choiceHeading"></div>`;
  document.body.append(sheet);
  const list = sheet.lastElementChild;
  const names = {
    homeSubject:'Предмет', bookPeriod:'Период', bookSubject:'Предмет',
    singleMockSubjInput:'Предмет', uniBonus:'Индивидуальные достижения',
    studyForm:'Форма обучения', offerSort:'Сортировка', prepSubject:'Предмет',
    planTarget:'Цель в баллах', studyArea:'Направление', level:'Уровень образования'
  };
  function title(field) {
    const label = field.labels?.[0]?.cloneNode(true);
    label?.querySelectorAll('select,svg').forEach(node=>node.remove());
    return names[field.id] || field.getAttribute('aria-label') || label?.textContent.trim() || 'Выбор';
  }

  function control(event) {
    const field = event.target;
    return field instanceof HTMLSelectElement && !field.multiple && field.size <= 1 &&
      !field.matches(':disabled') && !sheet.open && field;
  }
  function show(field) {
    if (!field.isConnected || sheet.open) return;
    const choices = Array.from(field.options).filter(o=>!o.hidden && !o.closest('optgroup[hidden]'));
    if (!choices.length) return;
    field.focus({preventScroll:true});
    sheet.querySelector('h2').textContent = title(field);
    list.replaceChildren();
    for (const option of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = option.label;
      button.disabled = option.matches(':disabled');
      button.setAttribute('aria-pressed', String(option.selected));
      button.onclick = () => {
        sheet.close();
        if (!field.isConnected || !field.contains(option) || field.matches(':disabled') ||
            option.matches(':disabled') || option.selected) return;
        field.selectedIndex = option.index;
        field.dispatchEvent(new Event('input', {bubbles:true}));
        field.dispatchEvent(new Event('change', {bubbles:true}));
        // A change handler may rebuild the entire row.
        if (!field.isConnected && field.id) document.getElementById(field.id)?.focus({preventScroll:true});
      };
      list.append(button);
    }
    sheet.showModal();
    const active = list.querySelector('[aria-pressed="true"]:enabled') || list.querySelector(':enabled');
    active?.focus({preventScroll:true});
    if (active) list.scrollTop = active.offsetTop - (list.clientHeight-active.offsetHeight)/2;
  }

  sheet.querySelector('header button').onclick = () => sheet.close();
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    if (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) sheet.close();
  });
  list.addEventListener('keydown', e => {
    if (!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const buttons = Array.from(list.querySelectorAll('button:enabled'));
    const next = buttons.indexOf(e.target) + (e.key==='ArrowDown'?1:-1);
    buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(next+buttons.length)%buttons.length]?.focus();
  });

  // Android WebView can present the OS picker before click. Cancel only an actual tap, never a scroll.
  let tap;
  document.addEventListener('touchstart', e => {
    const field = control(e);
    tap = field && e.touches.length===1 ? {field,x:e.touches[0].clientX,y:e.touches[0].clientY} : null;
  }, {capture:true,passive:true});
  document.addEventListener('touchcancel', () => { tap=null; }, true);
  document.addEventListener('touchend', e => {
    const start=tap;
    tap=null;
    if (!start || start.field!==control(e) || !e.cancelable || e.touches.length) return;
    const end=e.changedTouches[0];
    if (Math.hypot(end.clientX-start.x,end.clientY-start.y)>10) return;
    e.preventDefault();
    show(start.field);
  }, {capture:true,passive:false});
  document.addEventListener('mousedown', e => {
    if (e.button===0 && control(e)) e.preventDefault();
  }, true);
  document.addEventListener('click', e => {
    const field = control(e);
    if (!field) return;
    e.preventDefault();
    show(field);
  }, true);
  document.addEventListener('keydown', e => {
    const field = control(e);
    if (!field || !['Enter',' ','ArrowDown','ArrowUp','F4'].includes(e.key)) return;
    e.preventDefault();
    if (!e.repeat) show(field);
  }, true);
})();
