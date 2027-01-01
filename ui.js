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
  if(page==='style')previewScore();
  if(page==='profile')studentProfile.show();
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

// Surface conflicts even when the cloud panel is closed.
new MutationObserver(()=>{
  const badge=byId('syncBadge').textContent;
  document.querySelector('[data-page=cloud] small').textContent=badge || 'Telegram и синхронизация';
}).observe(byId('syncBadge'),{childList:true});
