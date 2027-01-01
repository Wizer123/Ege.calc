/* Local Python execution; remote explanation is optional for each completed run. */
// Set the full HTTPS URL ending in /explain after configuring the project's Worker.
const EXPLAIN_ENDPOINT='';

function createPythonExplanation(desk,allowed){
  const button=document.createElement('button');
  button.id='pyExplain';
  button.type='button';
  button.hidden=true;
  button.textContent='Разбор';
  button.setAttribute('aria-haspopup','dialog');
  desk.querySelector('.pyBottom').append(button);
  const dialog=document.createElement('dialog');
  dialog.id='pyExplainDialog';
  dialog.setAttribute('aria-labelledby','pyExplainTitle');
  dialog.innerHTML='<h3 id="pyExplainTitle">Разбор запуска</h3>'+
    '<p id="pyExplainLocal"></p><pre id="pyExplainSample" aria-label="Фрагмент вывода"></pre><p id="pyExplainConsent" class="trainFootnote"></p>'+
    '<button id="pyExplainSend" type="button" class="trainText" aria-describedby="pyExplainConsent">Отправить на ИИ-разбор</button>'+
    '<p id="pyExplainRemote" role="status"></p>'+
    '<button id="pyExplainClose" type="button" class="trainText">Закрыть</button>';
  desk.after(dialog);
  const local=byId('pyExplainLocal'),consent=byId('pyExplainConsent');
  const send=byId('pyExplainSend'),remote=byId('pyExplainRemote');
  let endpoint,latest,request;
  if(EXPLAIN_ENDPOINT){
    try{
      const url=new URL(EXPLAIN_ENDPOINT);
      if(url.protocol==='https:'&&!url.username&&!url.password)endpoint=url.href;
    }catch{}
  }
  function cancel(){
    request?.abort();
    request=null;
  }
  function clear(){
    latest=null;
    cancel();
    if(dialog.open)dialog.close();
    button.hidden=true;
    remote.textContent='';
    local.textContent='';
    byId('pyExplainSample').textContent='';
  }
  function completed(source,{type,output='',error='',clipped=false},problem){
    if(!allowed())return;
    let summary;
    if(type!=='result'){
      summary=error||'Среда Python не вернула результат. Попробуй запустить программу ещё раз.';
    }else if(error){
      summary=(problem.line?'Строка '+problem.line+'. ':'')+problem.text;
    }else if(clipped){
      summary='Программа завершилась. В окне вывода видны первые 32 КБ. Уменьши объём печати, чтобы увидеть результат целиком.';
    }else if(!output.trim()){
      summary='Программа завершилась без ошибки. Видимого вывода нет. Добавь print() для значения, которое хочешь проверить.';
    }else{
      const lines=output.replace(/\n$/,'').split('\n').length;
      summary='Программа завершилась без ошибки. Строк в выводе: '+lines+'. Сверь порядок значений и формат с условием задачи.';
    }
    latest={summary,sample:type==='result'&&output.trim()?output.slice(0,240):'',payload:type==='result'?{
      code:source.slice(0,6000),output:output.slice(0,2000),error:error.slice(0,1500)
    }:null};
    button.hidden=false;
  }
  button.onclick=()=>{
    if(!latest||!allowed()||dialog.open)return;
    local.textContent=latest.summary;
    byId('pyExplainSample').textContent=latest.sample;
    byId('pyExplainSample').hidden=!latest.sample;
    send.hidden=!endpoint||!latest.payload;
    send.disabled=false;
    consent.hidden=send.hidden;
    consent.textContent='Cloudflare получит начало кода (до 6000 символов), вывода (до 2000) и ошибки (до 1500). Проверь, что в них нет личных данных.';
    remote.textContent='';
    dialog.showModal();
  };
  send.onclick=async()=>{
    const run=latest;
    if(!endpoint||!run?.payload||!allowed()||!dialog.open||request||send.hidden)return;
    const controller=new AbortController();
    request=controller;
    const current=()=>request===controller&&latest===run&&allowed()&&dialog.open;
    const timeout=setTimeout(()=>controller.abort(),20000);
    send.disabled=true;
    remote.textContent='Идёт ИИ-разбор…';
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',
        body:JSON.stringify(run.payload),signal:controller.signal});
      if(!response.ok)throw Error();
      const data=await response.json();
      if(typeof data?.explanation!=='string'||!data.explanation.trim())throw Error();
      if(current())remote.textContent='ИИ-разбор\n'+data.explanation.trim().slice(0,3000);
    }catch{
      if(current())remote.textContent='ИИ-разбор сейчас недоступен. Используй разбор запуска выше.';
    }finally{
      clearTimeout(timeout);
      if(request===controller){
        request=null;
        send.disabled=false;
      }
    }
  };
  byId('pyExplainClose').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(!dialog.open)cancel()});
  return {clear,completed};
}

function createPythonDesk({panel,body,storage,clock}){
  const opener=byId('trainerPython');
  const desk=byId('pyDesk');
  const code=byId('pyCode'),stdin=byId('pyStdin'),output=byId('pyOutput');
  const run=byId('pyRun'),transfer=byId('pyTransfer'),expand=byId('pyExpand');
  const drafts=new Map();
  const surface=createCodeSurface(code,insert);
  const jump=byId('pyJump');
  const shelf=createSolutionShelf(storage,row=>switchDraft(row));
  let item,mode,draft,cancel=null,values=[],lastTop=0;
  let timer;
  const inputs=()=>[...body.querySelectorAll('input[name=answer]')];
  const visible=()=>!desk.hidden;
  const explanation=createPythonExplanation(desk,()=>panel.open && visible() && (mode==='task'||mode==='example'));
  function toggleLayout(name,on){
    if(panel.classList.contains(name)===on)return;
    if(body.clientHeight)lastTop=body.scrollTop;
    panel.classList.toggle(name,on);
    if(body.clientHeight)body.scrollTop=lastTop;
  }
  function fit(){
    if(!visible())return;
    const viewport=window.visualViewport;
    const h=Math.round(viewport?.height||innerHeight);
    panel.style.setProperty('--pyHeight',h+'px');
    panel.style.setProperty('--pyTop',Math.round(viewport?.offsetTop||0)+'px');
    toggleLayout('pyShort',h<530);
  }
  function size(full){
    toggleLayout('pyFull',full);
    expand.setAttribute('aria-pressed',String(full));
    expand.setAttribute('aria-label',full?'Показать условие':'Развернуть редактор');
    expand.title=expand.getAttribute('aria-label');
    expand.querySelector('path').setAttribute('d',full?
      'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6':
      'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6');
  }
  function tick(){
    const time=clock();
    byId('pyTime').textContent=time||'';
  }
  function loadDraft(key,saved){
    const cached=drafts.get(key);
    // Never replace edits that only exist in this tab.
    if(cached?.warning)return cached;
    const value={code:saved?.code??(mode==='example'?item.code:''),stdin:saved?.stdin??'',key,saved};
    try{
      if(!storage())throw Error();
      const raw=localStorage.getItem(storage()+'.py.'+key);
      if(cached && raw===cached.stored && saved?.updated===cached.saved?.updated)return cached;
      if(raw!==null){
        const data=JSON.parse(raw);
        if(typeof data?.code!=='string' || typeof data.stdin!=='string' ||
           data.code.length>32000 || data.stdin.length>16000)throw Error();
        value.code=data.code;
        value.stdin=data.stdin;
      }
      value.stored=raw;
    }catch{
      if(cached)return cached;
      value.warning='Не удалось прочитать черновик. Изменения не сохраняются.';
    }
    drafts.set(key,value);
    return value;
  }
  function save(){
    draft.code=code.value;
    draft.stdin=stdin.value;
    try{
      if(!storage())throw Error();
      const key=storage()+'.py.'+draft.key;
      if(draft.stored===undefined)return;
      const next=!draft.saved && !draft.code && !draft.stdin && mode!=='example'
        ? null : JSON.stringify({code:draft.code,stdin:draft.stdin});
      const current=localStorage.getItem(key);
      if(current!==draft.stored && current!==next){
        draft.warning='Изменено в другой вкладке. Скопируй свой код до перезагрузки.';
      }else{
        if(next===null)localStorage.removeItem(key);
        else localStorage.setItem(key,next);
        draft.stored=next;
        draft.warning='';
      }
    }catch{
      draft.warning='Черновик доступен до перезагрузки.';
    }
    showNotice();
  }
  function showNotice(){
    byId('pyNotice').textContent=draft.warning || (item.source?'Файл · '+item.source.name:mode==='example'?'Пример':'№ '+item.number+' · '+item.variant);
  }
  function display(text,error=false){
    output.textContent=text;
    output.classList.toggle('retry',error);
    output.scrollTop=0;
  }
  function problemLine(n){
    jump.hidden=!n;
    jump.innerHTML=n?glyph('pen')+'Строка '+n+' · Перейти':'';
    surface.mark(n);
  }
  function result(){
    const {text,error,raw}=draft;
    display(text||(trainerRuntime.ready?'Здесь появится вывод программы.':'Первый запуск загрузит Python · около 14 МБ'),error);
    problemLine(draft.line);
    const fields=inputs();
    values=raw?.trim().split(/\s+/)||[];
    transfer.hidden=mode==='example'||!raw||!fields.length||fields.some(f=>f.readOnly)
      ||values.length!==fields.length||values.some((v,i)=>v.length>fields[i].maxLength)
      ||!!infoBank.issue(item,values);
  }
  function allowRun(){
    cancel=null;
    run.innerHTML=glyph('play')+'Запустить';
    run.classList.remove('stopping');
    code.readOnly=stdin.readOnly=false;
    byId('pyShelf').disabled=byId('pyOriginal').disabled=false;
  }
  function stop(){
    if(!cancel)return;
    cancel();
    allowRun();
    draft.text='Остановлено';
    draft.error=false;
    result();
  }
  function show(){
    if(!item || visible())return;
    lastTop=body.scrollTop;
    desk.hidden=false;
    opener.setAttribute('aria-expanded','true');
    panel.classList.add('pyOpen');
    size(false);
    fit();
    tick();
    if(mode==='exam')timer=setInterval(tick,500);
    switchDraft();
    body.scrollTop=lastTop;
  }
  function switchDraft(saved){
    explanation.clear();
    draft=loadDraft(saved?'edit.'+saved.id:mode+'.'+item.id,saved);
    // A saved program can run against different files in different tasks.
    if(saved)Object.assign(draft,{text:'',raw:'',line:null,error:false});
    byId('pyOriginal').hidden=!saved;
    byId('pyEditing').textContent=draft.saved?.name||'';
    code.value=draft.code;
    stdin.value=draft.stdin;
    code.placeholder=item.source?"# Файл уже подключён: "+item.source.name+"\n":'print(2 ** 10)';
    showNotice();
    byId('pyInput').setAttribute('aria-pressed','false');
    byId('pyInput').textContent='Ввод';
    stdin.hidden=true;
    byId('pyEditor').hidden=false;
    code.scrollTop=code.scrollLeft=0;
    surface.draw();
    result();
  }
  function hide(focus=true){
    if(shelf.close() && focus)return true;
    if(!visible())return false;
    explanation.clear();
    stop();
    clearInterval(timer);
    const top=body.clientHeight?body.scrollTop:lastTop;
    desk.hidden=true;
    panel.classList.remove('pyOpen','pyFull','pyShort');
    opener.setAttribute('aria-expanded','false');
    body.scrollTop=top;
    if(focus && panel.open)opener.focus({preventScroll:true});
    return true;
  }
  function bind(next,kind){
    if(next?.id!==item?.id || kind!==mode)hide(false);
    item=next;
    mode=kind;
    opener.hidden=!next;
    if(visible()&&!cancel)result();
  }
  function execute(){
    if(cancel)return stop();
    if(!code.value.trim()){
      display('Напиши код перед запуском.',true);
      return code.focus();
    }
    explanation.clear();
    const attachment=item.source?infoFiles.build(item.source):null;
    const payload={attachment,source:code.value,stdin:stdin.value};
    draft.raw='';
    draft.line=null;
    problemLine(null);
    byId('pyShelf').disabled=byId('pyOriginal').disabled=true;
    transfer.hidden=true;
    run.textContent='Стоп';
    run.classList.add('stopping');
    code.readOnly=stdin.readOnly=true;
    display('Подготовка Python…');
    cancel=trainerRuntime.launch(payload,display,execution=>{
      const {output='',error='',clipped=false}=execution;
      allowRun();
      draft.raw=error||clipped?'':output;
      draft.error=!!error;
      const problem=pythonProblem(error);
      explanation.completed(payload.source,execution,problem);
      draft.line=problem.line;
      draft.text=[problem.text,output.trimEnd(),clipped?'Вывод ограничен 32 КБ.':''].filter(Boolean).join('\n')||'Готово. Для вывода используй print().';
      result();
    });
  }
  function change(){
    explanation.clear();
    save();
    if(stdin.hidden)surface.draw();
    if(draft.text){
      draft.line=null;
      draft.raw='';
      draft.text='Код или ввод изменён. Запусти ещё раз.';
      draft.error=false;
      result();
    }
  }
  function insert(text,back=0){
    if(cancel)return;
    const field=stdin.hidden?code:stdin;
    if(field.value.length-(field.selectionEnd-field.selectionStart)+text.length>field.maxLength)return;
    field.setRangeText(text,field.selectionStart,field.selectionEnd,'end');
    if(back)field.setSelectionRange(field.selectionEnd-back,field.selectionEnd-back);
    field.focus({preventScroll:true});
    change();
    if(field===code)surface.reveal();
  }
  function useAnswer(){
    if(transfer.hidden||inputs().some(f=>f.readOnly))return;
    const fields=inputs();
    if(fields.some((f,i)=>f.value.trim() && f.value.trim()!==values[i]) &&
        !confirm('Заменить введённый ответ результатом программы?'))return;
    fields.forEach((f,i)=>f.value=values[i]);
    fields[0].dispatchEvent(new Event('input',{bubbles:true}));
    hide(false);
    fields[0].scrollIntoView({block:'center'});
  }
  code.oninput=stdin.oninput=change;
  desk.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();hide();return}
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){
      e.preventDefault();
      if(!cancel)execute();
      return;
    }
    if(e.target!==code||e.isComposing)return;
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();insert('    ')}
  });
  byId('pyKeys').onclick=e=>{
    const button=e.target.closest('button');
    if(button)insert(button.dataset.key,Number(button.dataset.back||0));
  };
  byId('pyKeys').onpointerdown=e=>{if(e.target.closest('button'))e.preventDefault()};
  byId('pyInput').onclick=()=>{
    const input=stdin.hidden;
    byId('pyEditor').hidden=input;
    stdin.hidden=!input;
    byId('pyInput').setAttribute('aria-pressed',String(input));
    byId('pyInput').textContent=input?'Код':'Ввод';
    (input?stdin:code).focus({preventScroll:true});
    if(!input)surface.sync();
  };
  byId('pyShelf').onclick=()=>shelf.show(draft,item);
  byId('pyOriginal').onclick=()=>switchDraft();
  jump.onclick=()=>{
    if(!stdin.hidden)byId('pyInput').click();
    surface.mark(draft.line,true);
  };
  expand.onclick=()=>size(!panel.classList.contains('pyFull'));
  run.onclick=execute;
  transfer.onclick=useAnswer;
  byId('pyHide').onclick=()=>hide();
  opener.onclick=()=>visible()?hide():show();
  panel.addEventListener('close',()=>hide(false));
  window.visualViewport?.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('scroll',fit);
  window.addEventListener('resize',fit);
  return {bind,show,hide};
}
