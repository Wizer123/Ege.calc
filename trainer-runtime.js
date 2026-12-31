/* Pyodide 0.27.7 (MPL-2.0), https://github.com/pyodide/pyodide/tree/0.27.7
   No code or task data goes to the CDN. Only load the pinned runtime on first run. */
const trainerRuntime=(()=>{
  const base='https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
  const hashes={
    'pyodide.js':'b4cb23a53aba19c221659b9fb40a2f18281d685691dc06647fb0afd0681baf98',
    'pyodide.asm.js':'6b4c90de5b7172873f04f21884d0e9d2274e305fe32116558fe3e4fbe3618d51',
    'pyodide.asm.wasm':'a50dd1843f805a0b7c45b61037ee0d7b26dfe85efe0e18ef95a34ad24e401f5f',
    'python_stdlib.zip':'16611534726e5d8ac2bd8f926410b2dcb8d6f49aa24913463533b457a2115c16',
    'pyodide-lock.json':'9c45b916001a750f4102fc287494f3eab215909c7535c626a20db80fd6333e2c'
  };
  let runtime;
  async function assets(signal,status){
    if(runtime)return runtime;
    let cache,complete=0;
    try{cache=await caches.open('ege-python-0.27.7')}catch{}
    async function valid(buffer,expected){
      const hash=await crypto.subtle.digest('SHA-256',buffer);
      return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')===expected;
    }
    const entries=await Promise.all(Object.entries(hashes).map(async ([name,digest])=>{
      const url=base+name;
      let bytes;
      try{bytes=await (await cache?.match(url))?.arrayBuffer()}catch{}
      if(!bytes || !await valid(bytes,digest)){
        const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!res.ok)throw Error('download');
        bytes=await res.arrayBuffer();
        if(!await valid(bytes,digest))throw Error('integrity');
        try{await cache?.put(url,new Response(bytes))}catch{}
      }
      if(!signal.aborted)status('Подготовка Python · '+(++complete)+' из 5');
      return [name,bytes];
    }));
    runtime=Object.fromEntries(entries);
    return runtime;
  }

  // This function runs only inside a dedicated worker with a fresh filesystem.
  function workerMain(){
    self.onmessage=async({data,ports:[reply]})=>{
      const {files,source,stdin,attachment}=data;
      self.onmessage=null;
      const send=reply.postMessage.bind(reply);
      const capture=new Uint8Array(32768);
      let used=0,clipped=false;
      function write(chunk){
        const n=Math.min(chunk.length,capture.length-used);
        if(n)capture.set(chunk.subarray(0,n),used);
        used+=n;
        if(n<chunk.length)clipped=true;
        return chunk.length;
      }
      // Pyodide looks up these three runtime resources via fetch. The frame's
      // inherited CSP blocks real network connections, including from user code.
      self.fetch=async url=>{
        const name=new URL(url).pathname.split('/').pop();
        if(!Object.hasOwn(files,name))throw Error('Файл недоступен');
        return new Response(files[name],{headers:{'Content-Type':name.endsWith('.wasm')?'application/wasm':'application/octet-stream'}});
      };
      let py;
      try{
        py=await loadPyodide({indexURL:'https://runtime.invalid/',fullStdLib:false});
        if(attachment)py.FS.writeFile(attachment.name,attachment.data);
        py.globals.set('_input_text',stdin);
        py.runPython('import sys, io\nsys.stdin = io.StringIO(_input_text)\ndel _input_text');
        py.setStdout({write});
        py.setStderr({write});
      }catch(e){
        send({type:'bootError',message:String(e).slice(0,600)});
        return;
      }
      send({type:'started'});
      let error='';
      try{
        py.globals.set('_source_text',source);
        py.runPython('exec(compile(_source_text, "main.py", "exec"), {"__name__":"__main__", "__file__":"main.py"})');
      }catch(e){
        const msg=String(e);
        const first=msg.indexOf('File "main.py"');
        error=(first>=0?msg.slice(first):msg.split('\n').filter(Boolean).slice(-2).join('\n')).slice(-3000);
      }
      try{py.runPython('import sys\nsys.stdout.flush()\nsys.stderr.flush()')}catch{}
      send({type:'result',output:new TextDecoder().decode(capture.subarray(0,used)),clipped,error});
    };
  }

  // A sandbox without allow-same-origin keeps the interpreter off the app's origin.
  // The host never evaluates worker messages or accepts window commands.
  function frameMain(){
    window.addEventListener('message',event=>{
      if(event.source!==parent || !event.ports.length)return;
      const {files,entry}=event.data;
      const blob=new Blob([files['pyodide.js'],'\n;',files['pyodide.asm.js'],'\n;',entry],{type:'text/javascript'});
      const worker=new Worker(URL.createObjectURL(blob));
      window.addEventListener('pagehide',()=>worker.terminate(),{once:true});
      worker.onerror=()=>parent.postMessage('python-load-failed','*');
      delete files['pyodide.js'];
      delete files['pyodide.asm.js'];
      worker.postMessage(event.data,[event.ports[0],...Object.values(files)]);
    },{once:true});
  }
  function launch(payload,status,finish){
    const controller=new AbortController();
    const channel=new MessageChannel();
    const frame=document.createElement('iframe');
    let done=false;
    const initError='Python не запустился. Открой тренажёр в современном браузере и попробуй снова.';
    let timer=setTimeout(()=>end({error:'Загрузка заняла больше минуты. Проверь интернет и повтори запуск.'}),60000);
    function failed(e){
      if(e.source===frame.contentWindow && e.data==='python-load-failed')end({error:initError});
    }
    function stop(){
      done=true;
      clearTimeout(timer);
      controller.abort();
      channel.port1.close();
      channel.port2.close();
      window.removeEventListener('message',failed);
      frame.remove();
    }
    function end(result){
      if(done)return;
      stop();
      finish(result);
    }
    channel.port1.onmessage=({data})=>{
      if(done)return;
      if(data.type==='started'){
        clearTimeout(timer);
        timer=setTimeout(()=>end({error:'Выполнение остановлено через 15 секунд. Проверь циклы и объём вычислений.'}),15000);
        status('Выполняется…');
      }else if(data.type==='result')end(data);
      else if(data.type==='bootError')end({error:initError});
    };
    (async()=>{
      await Promise.resolve();
      if(!globalThis.crypto?.subtle || !globalThis.WebAssembly)return end({error:initError});
      const files=await assets(controller.signal,status);
      if(done)return;
      status('Запуск Python…');
      frame.hidden=true;
      frame.setAttribute('sandbox','allow-scripts');
      frame.setAttribute('aria-hidden','true');
      window.addEventListener('message',failed);
      frame.onload=()=>{
        if(done)return;
        frame.contentWindow.postMessage({...payload,files,entry:'('+workerMain.toString()+')()'},'*',[channel.port2]);
      };
      frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\'; worker-src blob:; connect-src \'none\'"><script>('+frameMain.toString()+')()<\/script>';
      document.body.append(frame);
    })().catch(()=>end({error:'Не удалось загрузить Python. Проверь подключение к интернету и повтори запуск. Код сохранён в редакторе.'}));
    return stop;
  }
  return {launch,get ready(){return !!runtime}};
})();
