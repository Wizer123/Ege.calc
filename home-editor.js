// Layout belongs to this device, independent of the synced exam profile.
function initHomeBlocks(){
  const panel=byId('homePrefs'),list=byId('blockList'),scroll=byId('homeScroll');
  const switches=[...list.querySelectorAll('[data-block]')];
  const ids=switches.map(el=>el.dataset.block);
  const rows=new Map(), views=[...panel.querySelectorAll('[data-layout]')];
  const status=byId('blockStatus');
  const pins=byId('homePins'), pinSwitch=list.querySelector('[data-block=homePins]');
  const actions=new Map(appTools.shortcuts.flatMap(([,items])=>items.map(a=>[a.id,a])));
  const defaults=['record','pass'];
  const sizes={small:'Компактный',normal:'Обычный',large:'Крупный'};
  function preset(first,buttons,custom){
    return {order:[...first,...ids.filter(id=>!first.includes(id))],hidden:ids.filter(id=>!first.includes(id)),
      buttons,sizes:ids.map(id=>custom[id]||'normal')};
  }
  const presets={
    minimal:preset(['homeGoal','homePins','overview','upcoming'],defaults,
      {homeGoal:'small',overview:'small',upcoming:'small'}),
    study:preset(['homeGoal','studyPanel','homePins','homePrep','overview','homeTrend','upcoming'],
      ['lesson','week','python','errors'],{homeGoal:'small',studyPanel:'large',overview:'small'}),
    admission:preset(['homeGoal','homePins','homeUnis','overview','upcoming'],
      ['pass','saved','sim','compare'],{homeUnis:'large',overview:'small'})
  };
  function read(key){
    try{return JSON.parse(localStorage.getItem('ege.calc.'+key))}catch{return null}
  }
  function save(key,data){
    try{localStorage.setItem('ege.calc.'+key,JSON.stringify(data))}
    catch{status.textContent='Не удалось сохранить выбор на устройстве. Он действует до перезагрузки.'}
  }
  function allowed(a,valid){
    return Array.isArray(a)&&a.every(valid)&&new Set(a).size===a.length;
  }
  const validPins=a=>allowed(a,id=>actions.has(id))&&a.length<=4;
  const validBlocks=a=>allowed(a,id=>ids.includes(id));
  const validSizes=a=>Array.isArray(a)&&a.length===ids.length&&a.every(x=>typeof x==='string'&&Object.hasOwn(sizes,x));
  const saved=read('homeOrder'),hidden=read('hiddenHomeBlocks'),prefs=read('prepRows');
  const options=read('homeCards');
  let buttons=validPins(options?.buttons)?options.buttons:defaults.slice();
  let undo=read('layoutUndo');
  if(!validBlocks(undo?.order)||undo.order.length!==ids.length||!validBlocks(undo.hidden)||
      !validPins(undo.buttons)||!validSizes(undo.sizes))undo=null;
  for(const el of prepRows){
    const value=prefs?.[el.dataset.prepRow];
    if(typeof value==='boolean')el.checked=value;
  }
  function order(){return [...list.children].map(row=>row.dataset.id)}
  function snapshot(){
    return {order:order(),hidden:switches.filter(el=>!el.checked).map(el=>el.dataset.block),
      buttons:[...buttons],sizes:ids.map(id=>byId(id).dataset.size)};
  }
  function updateLayout(persist=true){
    const layout=snapshot();
    for(const id of layout.order){
      const block=byId(id);
      if(block.hidden!==layout.hidden.includes(id))block.hidden=!block.hidden;
    }
    byId('showBlocks').disabled=!layout.hidden.length;
    byId('prepOff').hidden=!byId('homePrep').hidden;
    byId('prepExplanation').hidden=byId('homePrep').hidden;
    byId('undoLayout').hidden=!undo;
    for(const b of panel.querySelectorAll('[data-preset]')){
      b.setAttribute('aria-pressed',JSON.stringify(layout)===JSON.stringify(presets[b.dataset.preset]));
    }
    if(persist){
      save('homeOrder',layout.order);
      save('hiddenHomeBlocks',layout.hidden);
      save('homeCards',{buttons,sizes:layout.sizes});
      renderHomeUnis();
    }
  }
  function arrange(){
    for(const id of order())byId('screenHome').append(byId(id));
  }
  function updateRows(persist){
    applyPrepRows();
    byId('showPrepRows').disabled=prepRows.every(el=>el.checked);
    if(persist)save('prepRows',Object.fromEntries(prepRows.map(el=>[el.dataset.prepRow,el.checked])));
  }

  // Only static directory entries are used as markup, never stored strings.
  const iconTitle=a=>glyph(a.icon)+'<span>'+a.name+'</span>';
  byId('pinOptions').innerHTML=appTools.shortcuts.map(([title,items])=>
    '<h3>'+title+'</h3><div class="card">'+items.map(a=>
      '<button data-pin="'+a.id+'">'+iconTitle(a)+'<i></i></button>').join('')+'</div>').join('');
  function drawPins(){
    pins.innerHTML=buttons.map(id=>'<button data-go="'+id+'">'+iconTitle(actions.get(id))+'</button>').join('');
    byId('pinCount').textContent=buttons.length+' из 4';
    byId('myPins').innerHTML=buttons.map(id=>'<button data-pin="'+id+'" aria-label="Открепить «'+actions.get(id).name+'»">'+
      iconTitle(actions.get(id))+glyph('close')+'</button>').join('');
    const full=buttons.length===4;
    byId('pinHint').textContent=!pinSwitch.checked?'Блок скрыт. Выбери функцию, чтобы показать его на главной.':
      full?'Чтобы добавить другую кнопку, сначала убери одну из выбранных.':
      'Выбери до четырёх функций. Кнопки появятся в порядке выбора.';
    for(const b of byId('pinOptions').querySelectorAll('[data-pin]')){
      const i=buttons.indexOf(b.dataset.pin);
      b.setAttribute('aria-pressed',i!==-1);
      b.disabled=full&&i===-1;
      b.querySelector('i').textContent=i===-1?'＋':i+1;
    }
  }
  byId('layoutPins').onclick=e=>{
    const btn=e.target.closest('[data-pin]');
    if(!btn)return;
    const id=btn.dataset.pin;
    if(buttons.includes(id))buttons=buttons.filter(k=>k!==id);
    else if(buttons.length<4)buttons.push(id);
    pinSwitch.checked=!!buttons.length;
    drawPins();updateLayout();
    if(!btn.isConnected)byId('pinOptions').querySelector('[data-pin="'+id+'"]').focus({preventScroll:true});
  };
  function sizeBlock(id,value){
    const row=rows.get(id);
    row.querySelector('select').value=value;
    row.querySelector('small span').textContent=sizes[value];
    byId(id).dataset.size=value;
  }
  function load(layout,persist){
    buttons=[...layout.buttons];
    for(const id of layout.order)list.append(rows.get(id));
    switches.forEach((el,i)=>{
      el.checked=!layout.hidden.includes(el.dataset.block);
      sizeBlock(el.dataset.block,layout.sizes[i]);
    });
    arrange();drawPins();updateLayout(persist);
  }
  byId('presets').onclick=e=>{
    const b=e.target.closest('[data-preset]');
    if(!b||b.getAttribute('aria-pressed')==='true')return;
    if(!undo){undo=snapshot();save('layoutUndo',undo)}
    load(presets[b.dataset.preset],true);
    pulse(false);
  };
  byId('undoLayout').onclick=()=>{
    if(!undo)return;
    const original=undo;
    undo=null;save('layoutUndo',null);
    load(original,true);
    byId('presets').querySelector('button').focus();
  };

  function selectView(view){
    for(const btn of views){
      const active=btn.dataset.layout===view;
      btn.setAttribute('aria-pressed',active);
      byId(btn.getAttribute('aria-controls')).hidden=!active;
    }
    scroll.scrollTop=0;
  }
  for(const btn of views)btn.onclick=()=>selectView(btn.dataset.layout);
  panel.addEventListener('close',()=>{if(!panel.open)selectView('blocks')});
  panel.onchange=e=>{
    const field=e.target;
    if(field.hasAttribute('data-prep-row'))return updateRows(true);
    if(field.dataset.block){
      if(field===pinSwitch){
        if(field.checked&&!buttons.length)buttons=defaults.slice();
        drawPins();
      }
    }else if(field.dataset.homeSize)sizeBlock(field.dataset.homeSize,field.value);
    else return;
    updateLayout();
  };
  byId('showBlocks').onclick=()=>{
    switches.forEach(el=>el.checked=true);
    if(!buttons.length)buttons=defaults.slice();
    drawPins();updateLayout();views[0].focus();
  };
  byId('showPrepRows').onclick=()=>{
    prepRows.forEach(el=>el.checked=true);
    updateRows(true);views.find(b=>b.dataset.layout==='prep').focus();
  };
  byId('enablePrep').onclick=()=>{
    list.querySelector('[data-block=homePrep]').checked=true;
    updateLayout();prepRows[0].focus();
  };

  // Move only the siblings, keeping pointer capture on the handle even while scrolling.
  let drag,frame;
  function shift(){
    const {row,y}=drag;
    const box=scroll.getBoundingClientRect();
    const edge=Math.min(48,box.height/4);
    const dy=y<box.top+edge?-9:y>box.bottom-edge?9:0;
    const old=scroll.scrollTop;
    if(dy)scroll.scrollTop+=dy;
    const pos=el=>{const r=el.getBoundingClientRect();return r.top+r.height/2};
    while(row.previousElementSibling&&y<pos(row.previousElementSibling))row.after(row.previousElementSibling);
    while(row.nextElementSibling&&y>pos(row.nextElementSibling))row.before(row.nextElementSibling);
    frame=old!==scroll.scrollTop?requestAnimationFrame(shift):null;
  }
  function finish(cancel=false){
    if(!drag)return;
    cancelAnimationFrame(frame);
    const {row,moved,original}=drag;
    drag=null;
    row.classList.remove('moving');
    if(!moved)return;
    if(cancel){for(const id of original)list.append(rows.get(id));return}
    arrange();updateLayout();pulse(false);
  }
  panel.addEventListener('close',()=>finish(true));
  for(const input of switches){
    const label=input.closest('label'),id=input.dataset.block;
    const name=label.textContent;
    const row=document.createElement('div');
    rows.set(id,row);
    row.dataset.id=id;row.className='orderRow';
    row.innerHTML='<button class="grip" aria-label="Переместить блок «'+name+'»">'+
      '<svg width="16" height="22" aria-hidden="true" viewBox="0 0 16 22">'+
      [5,11,17].map(y=>'<circle cx="5" cy="'+y+'" r="1.6"/><circle cx="11" cy="'+y+'" r="1.6"/>').join('')+
      '</svg></button><div class="sizeField">'+label.querySelector('svg').outerHTML+
      '<div>'+name+'<small><span></span>'+glyph('next')+'</small></div>'+
      '<select data-home-size="'+id+'" aria-label="Размер · '+name+'">'+
      Object.entries(sizes).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></div>';
    input.setAttribute('aria-label',name);
    label.replaceWith(row);
    label.replaceChildren(input);row.append(label);
    const handle=row.querySelector('.grip');
    let moved=false;
    handle.onpointerdown=e=>{
      if(drag||!e.isPrimary||e.button!==0)return;
      handle.setPointerCapture(e.pointerId);
      moved=false;
      drag={row,y:e.clientY,moved:false,original:order()};
    };
    handle.onpointermove=e=>{
      if(drag?.row!==row||!handle.hasPointerCapture(e.pointerId))return;
      if(!moved&&Math.abs(e.clientY-drag.y)<5)return;
      drag.moved=moved=true;
      drag.y=e.clientY;
      row.classList.add('moving');
      cancelAnimationFrame(frame);shift();
    };
    handle.onpointercancel=()=>finish(true);
    handle.onlostpointercapture=()=>finish();
    handle.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();
      const up=e.key==='ArrowUp';
      const neighbor=up?row.previousElementSibling:row.nextElementSibling;
      if(!neighbor)return;
      if(up)neighbor.before(row);else neighbor.after(row);
      arrange();updateLayout();handle.focus();
    };
    handle.onclick=e=>{
      if(e.detail&&moved)return;
      const dialog=byId('moveBlock'),choices=byId('positions');
      byId('moveTitle').textContent=name;
      choices.replaceChildren();
      [...list.children].forEach((item,index)=>{
        const b=document.createElement('button');
        b.dataset.at=item.dataset.id;
        b.textContent=(index+1)+' · '+item.querySelector('input').getAttribute('aria-label');
        b.disabled=row===item;
        b.onclick=()=>{
          if(item.offsetTop<row.offsetTop)item.before(row);else item.after(row);
          arrange();updateLayout();dialog.close();handle.focus();
        };
        choices.append(b);
      });
      dialog.showModal();
    };
  }
  // 3.6 kept the goal and shortcuts above the saved list. Preserve that order.
  const initial=validBlocks(saved)?saved.slice():[];
  if(!initial.includes('homePrep')&&initial.includes('overview'))initial.splice(initial.indexOf('overview')+1,0,'homePrep');
  if(!initial.includes('homeGoal')&&!initial.includes('homePins'))initial.unshift('homeGoal','homePins');
  load({order:[...new Set([...initial,...ids])],hidden:validBlocks(hidden)?hidden:[],buttons,
    sizes:validSizes(options?.sizes)?options.sizes:ids.map(()=>'normal')},false);
  updateRows(false);
}
initHomeBlocks();
