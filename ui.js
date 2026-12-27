// Device-level layout is independent of the synced exam profile.
function applyUI(){
  const pair=state.scoreMode==='pair';
  document.documentElement.classList.toggle('useRing',!pair);
  document.querySelectorAll('[data-score-mode]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.scoreMode===(pair?'pair':'ring')));
  });
  document.documentElement.classList.toggle('amoled',state.theme==='amoled');
  document.documentElement.classList.toggle('roomy',state.density==='normal');
  document.querySelectorAll('[data-density]').forEach(b=>{
    b.setAttribute('aria-pressed',String((state.density==='normal'?'normal':'compact')===b.dataset.density));
  });
  byId('autoMenu').checked=state.autoMenu===true; if(!state.autoMenu)revealNav();
  byId('buzzRow').hidden=miniLaunch || !navigator.vibrate;
  byId('buzz').checked=state.vibrate===true;
}
function settingsPage(page){
  const menu=byId('settingsMenu');
  const current=[...menu.children].find(button=>button.dataset.page===page);
  menu.hidden=!!current;
  byId('settingsTitle').textContent=current?.querySelector('b').textContent||'Настройки';
  byId('goal').value=targetScore();
  document.querySelectorAll('#prefs [data-section]').forEach(section=>section.hidden=section.dataset.section!==page);
  byId('prefs').scrollTop=0;
}
function backSettings(){
  if(!byId('settingsMenu').hidden) return byId('prefs').close();
  const page=document.querySelector('#prefs [data-section]:not([hidden])')?.dataset.section;
  settingsPage('');
  byId('settingsMenu').querySelector('[data-page="'+page+'"]')?.focus();
}
byId('prefs').addEventListener('cancel',e=>{
  if(byId('settingsMenu').hidden){e.preventDefault();backSettings()}
});
byId('settingsMenu').onclick=e=>{
  const button=e.target.closest('[data-page]');
  if(!button)return;
  if(button.dataset.page==='home')return byId('homePrefs').showModal();
  settingsPage(button.dataset.page);
  byId('prefs').querySelector('.square').focus();
};
byId('chooseSubjects').onclick=()=>{
  byId('prefs').close();
  switchScreen('Calc');
  if(byId('pickerWrap').classList.contains('hidden')) togglePicker();
  byId('pickBtnText').focus();
};
byId('scoreMode').onclick=e=>{
  const choice=e.target.closest('[data-score-mode]');
  if(!choice)return;
  state.scoreMode=choice.dataset.scoreMode;
  applyUI();
  saveState();
};
byId('density').onclick=e=>{
  if(!e.target.dataset.density)return;
  state.density=e.target.dataset.density;
  applyLook();
};
byId('buzz').onchange=e=>{state.vibrate=e.target.checked;saveState();pulse(false)};
let feedbackTimer,lastPulse=0;
function notifyUI(message){
  const note=byId('feedback');
  note.textContent=message;
  note.hidden=false;
  clearTimeout(feedbackTimer);
  feedbackTimer=setTimeout(()=>note.hidden=true,2200);
}
function pulse(success){
  if(!success && performance.now()-lastPulse<80)return;
  lastPulse=performance.now();
  try{
    if(miniLaunch && state.vibrate!==false){
      const h=window.Telegram?.WebApp?.HapticFeedback;
      if(success)h?.notificationOccurred('success');
      else h?.selectionChanged();
    }else if(state.vibrate===true)navigator.vibrate?.(success?[20,50,20]:9);
  }catch{} // Haptics may be unavailable in an embedded browser.
}
function scoreFeedback(previous){
  const reached=previous<targetScore() && getTotalUserScore()>=targetScore();
  if(reached)notifyUI('Цель на ЕГЭ достигнута!');
  if(reached || (!miniLaunch || document.activeElement===byId('activeRange')) && previous!==getTotalUserScore())pulse(reached);
}

function initOrder(){
  const key='ege.calc.homeOrder';
  const list=byId('layoutBlocks').querySelector('.card');
  const rows=new Map();
  let dragged;
  function arrange(save){
    const order=[...list.children].map(row=>row.dataset.id);
    for(const id of order)byId('screenHome').append(byId(id));
    if(!save)return;
    try{localStorage.setItem(key,JSON.stringify(order))}
    catch{byId('blockStatus').textContent='Порядок сохранится только до перезагрузки'}
  }
  for(const label of [...list.querySelectorAll('label')]){
    const id=label.querySelector('input').dataset.block;
    const row=document.createElement('div');
    rows.set(id,row);
    row.dataset.id=id;
    row.className='orderRow';
    const handle=document.createElement('button');
    handle.type='button';
    handle.className='grip';
    handle.setAttribute('aria-label','Переместить блок «'+label.textContent+'»');
    handle.innerHTML='<svg width="16" height="22" aria-hidden="true" viewBox="0 0 16 22">'+[5,11,17].map(y=>'<circle cx="5" cy="'+y+'" r="1.6"/><circle cx="11" cy="'+y+'" r="1.6"/>').join('')+'</svg>';
    label.replaceWith(row);
    row.append(handle,label);
    handle.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0)return;
      handle.setPointerCapture(e.pointerId);
      dragged={row,y:e.clientY,moved:false};
    };
    handle.onpointermove=e=>{
      if(dragged?.row!==row || !handle.hasPointerCapture(e.pointerId))return;
      if(!dragged.moved && Math.abs(e.clientY-dragged.y)<6)return;
      dragged.moved=true;
      row.classList.add('moving');
      const other=[...list.children].find(el=>{
        const box=el.getBoundingClientRect();
        return el!==row && e.clientY>=box.top && e.clientY<=box.bottom;
      });
      if(!other)return;
      // Move siblings so the handle keeps pointer capture.
      if(other.offsetTop<row.offsetTop){
        while(row.previousElementSibling!==other)row.after(row.previousElementSibling);
        row.after(other);
      }else{
        while(row.nextElementSibling!==other)row.before(row.nextElementSibling);
        row.before(other);
      }
    };
    handle.onlostpointercapture=()=>{
      row.classList.remove('moving');
      if(dragged?.moved)arrange(true);
    };
    const move=up=>{
      const neighbor=up?row.previousElementSibling:row.nextElementSibling;
      if(!neighbor)return;
      if(up)neighbor.before(row);else neighbor.after(row);
      arrange(true);
      handle.focus();
    };
    handle.onkeydown=e=>{
      if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(e.key==='ArrowUp')}
    };
    handle.onclick=e=>{
      if(e.detail && dragged?.moved)return;
      const dialog=byId('moveBlock');
      byId('moveTitle').textContent=label.textContent;
      const choices=byId('positions');
      choices.replaceChildren();
      [...list.children].forEach((item,index)=>{
        const b=document.createElement('button');
        b.textContent=(index+1)+' · '+item.querySelector('label').textContent;
        b.disabled=row===item;
        b.onclick=()=>{
          if(item.offsetTop<row.offsetTop)item.before(row);else item.after(row);
          arrange(true);dialog.close();handle.focus();
        };
        choices.append(b);
      });
      dialog.showModal();
    };
  }
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(saved) && saved.every(id=>rows.has(id))){
      // Preserve the relative order of every existing block on upgrade.
      if(!saved.includes('homePrep') && saved.includes('overview'))saved.splice(saved.indexOf('overview')+1,0,'homePrep');
      for(const id of new Set([...saved,...rows.keys()]))list.append(rows.get(id));
    }
  }catch{}
  arrange(false);
}
initOrder();

// Surface conflicts even when the cloud panel is closed.
new MutationObserver(()=>{
  const badge=byId('syncBadge').textContent;
  document.querySelector('[data-page=cloud] small').textContent=badge || 'Telegram и синхронизация';
}).observe(byId('syncBadge'),{childList:true});
