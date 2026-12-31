/* A read-only mirror keeps native selection, IME, paste and soft wrapping in the textarea. */
function createCodeSurface(code,insert){
  const paint=byId('pyPaint');
  const keywords=new Set('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield'.split(' '));
  const builtins=new Set('abs all any bin bool chr dict divmod enumerate filter float format hex input int len list map max min next oct open ord pow print range reversed round set sorted str sum tuple type zip'.split(' '));
  const tokens=/#.*|(?:[rRbBuUfF]{0,2})(?:"""(?:\\[\s\S]|(?!""")[^\\])*?(?:"""|$)|'''(?:\\[\s\S]|(?!''')[^\\])*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|[\p{L}_][\p{L}\p{N}_]*|0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|[\d_]+(?:\.[\d_]*)?(?:[eE][+-]?[\d_]+)?/gu;
  function color(token){
    if(token[0]==='#')return 'Comment';
    if(/["']/.test(token))return 'String';
    if(/^\d/.test(token))return 'Number';
    if(keywords.has(token))return 'Keyword';
    if(builtins.has(token))return 'Builtin';
    return '';
  }
  function sync(){
    paint.scrollTop=code.scrollTop;
    paint.scrollLeft=code.scrollLeft;
  }
  code.addEventListener('scroll',sync);
  // Soft wrapping and visible height can both change when a mobile keyboard opens.
  new ResizeObserver(()=>{
    if(!code.clientHeight)return;
    const bad=paint.querySelector('.pyBad');
    if(bad)mark(Number(bad.dataset.line));
    else sync();
  }).observe(code);
  function draw(){
    const rows=[''];
    function append(text,kind){
      text.split('\n').forEach((part,i)=>{
        if(i)rows.push('');
        if(part)rows[rows.length-1]+=kind?'<span class="py'+kind+'">'+safe(part)+'</span>':safe(part);
      });
    }
    let offset=0;
    const source=code.value;
    for(const match of source.matchAll(tokens)){
      append(source.slice(offset,match.index));
      append(match[0],color(match[0]));
      offset=match.index+match[0].length;
    }
    append(source.slice(offset));
    paint.parentElement.style.setProperty('--digits',String(rows.length).length+'ch');
    paint.innerHTML=rows.map((html,i)=>'<span class="pyLine" data-line="'+(i+1)+'">'+html+'</span>').join('');
    sync();
  }
  function reveal(){
    // setRangeText doesn't scroll the native field to the new line on mobile.
    const index=code.value.slice(0,code.selectionEnd).split('\n').length-1;
    const row=paint.children[index];
    if(!row)return;
    const bottom=row.offsetTop+row.offsetHeight+10;
    if(row.offsetTop<code.scrollTop)code.scrollTop=row.offsetTop-10;
    else if(bottom>code.scrollTop+code.clientHeight)code.scrollTop=bottom-code.clientHeight;
    sync();
  }
  function mark(n,focus=false){
    paint.querySelector('.pyBad')?.classList.remove('pyBad');
    const row=paint.children[n-1];
    if(!row)return;
    row.classList.add('pyBad');
    if(focus){
      const lines=code.value.split('\n');
      const start=lines.slice(0,n-1).reduce((s,line)=>s+line.length+1,0);
      code.focus({preventScroll:true});
      code.setSelectionRange(start,start+lines[n-1].length);
    }
    code.scrollTop=row.offsetTop-code.clientHeight/3;
    sync();
  }
  const pairs={'(':')','[':']','{':'}','"':'"',"'":"'"};
  code.addEventListener('beforeinput',e=>{
    if(code.readOnly||e.isComposing||!e.cancelable)return;
    const {selectionStart:a,selectionEnd:b,value}=code;
    const left=value[a-1],right=value[b];
    const key=e.data;
    if(e.inputType==='insertLineBreak'||e.inputType==='insertParagraph'){
      const line=value.slice(0,a).split('\n').pop();
      const indent=line.match(/^\s*/)[0]+(/:\s*(?:#.*)?$/.test(line)?'    ':'');
      if(indent){e.preventDefault();insert('\n'+indent)}
    }else if(e.inputType==='deleteContentBackward' && a===b && pairs[left] && pairs[left]===right){
      e.preventDefault();
      code.setSelectionRange(a-1,b+1);
      insert('');
    }else if(e.inputType==='insertText' && key?.length===1){
      if(a===b && right===key && Object.values(pairs).includes(key)){
        e.preventDefault();
        code.setSelectionRange(b+1,b+1);
      }else if(pairs[key] && (a!==b||!right||/[\s)\]},:;]/.test(right))){
        e.preventDefault();
        insert(key+value.slice(a,b)+pairs[key],1);
      }
    }
  });
  return {draw,mark,sync,reveal};
}

function pythonProblem(error){
  const line=Number([...error.matchAll(/File "main\.py", line (\d+)/g)].at(-1)?.[1]);
  const detail=error.trim().split('\n').at(-1);
  const type=detail.split(':')[0];
  const tips={
    SyntaxError:detail.includes("expected ':'")?'Добавь двоеточие в конце строки.':'Проверь скобки, кавычки и знаки в строке.',
    IndentationError:'Проверь отступы внутри блока.',
    TabError:'Используй одинаковые отступы во всём блоке.',
    ZeroDivisionError:'Делитель равен нулю. Проверь его перед делением.',
    NameError:'Имя не определено. Проверь написание и объявление переменной.',
    TypeError:'Проверь типы данных и аргументы функции.',
    ValueError:'Проверь формат значения и входные данные.',
    IndexError:'Индекс за пределами последовательности.',
    KeyError:'Такого ключа нет в словаре.',
    FileNotFoundError:'Сверь имя файла с условием задания.',
    EOFError:'Добавь недостающие строки в «Ввод».',
    ModuleNotFoundError:'Модуль недоступен. Проверь его название.',
    RecursionError:'Проверь условие выхода из рекурсии.'
  };
  if(!line)return {text:error};
  return {line,text:(tips[type]?tips[type]+'\n':'')+detail};
}

/* Named snapshots and editing drafts have separate keys. Never write to a template. */
function createSolutionShelf(storage,openSolution){
  const dialog=byId('pyLibrary'), name=byId('pyName'), message=byId('pyLibraryStatus');
  const list=byId('pySaved'), store=byId('pyStore');
  let current,task,entries;
  const key=()=>storage()+'.solutions.v1';
  function read(){
    if(!storage())throw Error();
    const rows=JSON.parse(localStorage.getItem(key())??'[]');
    if(!Array.isArray(rows)||!rows.every(r=>r && typeof r.name==='string' &&
      typeof r.id==='string' && typeof r.code==='string' && typeof r.stdin==='string' &&
      typeof r.task==='string' && r.code.length<=32000 && r.stdin.length<=16000))throw Error();
    return rows;
  }
  function render(){
    list.replaceChildren();
    byId('pyCount').textContent=entries.length;
    if(!entries.length)list.textContent='Здесь появятся твои сохранённые программы.';
    entries.forEach((row,i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.dataset.solution=i;
      const [number,variant]=row.task.split('.');
      button.innerHTML=glyph('code')+'<span><b>'+safe(row.name)+'</b><small>№ '+safe(number)+
        ' · Вариант '+safe(variant)+'</small></span>'+glyph('next');
      button.onclick=()=>{
        dialog.close();
        openSolution(row);
      };
      list.append(button);
    });
  }
  function show(draft,item){
    current=draft;
    task=item;
    message.textContent='';
    name.value=current.saved?.name||'№ '+item.number+' · Вариант '+item.variant;
    store.textContent=current.saved?'Сохранить изменения':'Сохранить решение';
    store.disabled=!current.code.trim();
    if(store.disabled)message.textContent='Напиши код, чтобы сохранить решение.';
    try{
      entries=read();
      render();
    }catch{
      store.disabled=true;
      list.replaceChildren();
      byId('pyCount').textContent='';
      message.textContent='Библиотека недоступна. Проверь хранилище браузера.';
    }
    dialog.showModal();
    dialog.scrollTop=0;
  }
  byId('pyLibraryClose').onclick=()=>dialog.close();
  byId('pySaveForm').onsubmit=e=>{
    e.preventDefault();
    if(store.disabled)return;
    const title=name.value.trim();
    if(!title){message.textContent='Введи название решения.';name.focus();return}
    try{
      const rows=read();
      const old=current.saved;
      if(old && !rows.some(r=>r.id===old.id && r.updated===old.updated)){
        message.textContent='Решение изменилось в другой вкладке. Обнови страницу перед сохранением.';
        return;
      }
      const row={id:old?.id||crypto.randomUUID(),task:old?.task||task.id,
        name:title,code:current.code,stdin:current.stdin,updated:Date.now()};
      const next=[row,...rows.filter(r=>r.id!==row.id)];
      localStorage.setItem(key(),JSON.stringify(next));
      if(old){
        current.saved=row;
        byId('pyEditing').textContent=title;
      }
      entries=next;
      render();
      message.textContent='Сохранено на этом устройстве.';
      store.disabled=true;
      name.blur();
    }catch{
      message.textContent='Не удалось сохранить. Проверь свободное место и доступ к хранилищу.';
    }
  };
  function close(){
    if(!dialog.open)return false;
    dialog.close();
    return true;
  }
  return {show,close};
}
