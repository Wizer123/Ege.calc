// The directory and the study screen share the same names, descriptions and actions.
const appTools=(()=>{
  const finder=byId('finder'), input=byId('findQuery'), results=byId('findResults');
  const subject=()=>state.selected.includes(focusKey)?focusKey:state.selected[0];
  const openScreen=name=>()=>switchScreen(name);
  const action=id=>()=>byId(id).click();
  const see=el=>{
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'center',behavior:'instant'});
  };
  function pass(){
    switchScreen('Unis');
    if(!onlyMatch)byId('fromCalc').click();
    if(onlyFav)byId('btnOnlyFav').click();
    if(!sortByPass)byId('btnSortPass').click();
  }
  function mocks(view='single'){
    switchScreen('Mocks');
    setMockMode(view);
  }
  function calcPart(id){
    switchScreen('Calc');
    const head=byId(id).closest('.card').querySelector('.section-head');
    if(head.getAttribute('aria-expanded')!=='true')head.click();
    see(head);
  }
  function settings(page){
    openSettings();
    settingsPage(page);
    byId('prefs').querySelector('.square').focus();
  }
  function record(){
    const k=state.screen==='Calc'?activeSubj:state.screen==='Mocks'?singleMockSubjKey:subject();
    if(state.screen!=='Home')mocks();
    quickMock(k);
  }
  function newLesson(){
    diary.open();
    byId('diaryBody').querySelector('[data-action=new]').click();
  }
  const tools={
    subjects:['list','Мои предметы','Выбери до пяти экзаменов','изменить добавить убрать профиль',()=>{
      switchScreen('Calc');
      if(byId('pickerWrap').classList.contains('hidden'))togglePicker();
      see(byId('pickBtnText'));
    }],
    target:['target','Цель на ЕГЭ','Задай общую сумму баллов','профиль настроить',()=>openSettings(true)],
    calc:['calc','Калькулятор баллов','Переведи первичные баллы в тестовые','перевод перевести егэ посчитать сумма',openScreen('Calc')],
    tasks:['list','Баллы за задания','Посчитай результат по решённым номерам','отметить разбалловка пробник',()=>{
      switchScreen('Calc');
      if(byId('tasksWrap').classList.contains('hidden'))toggleTasksWrap();
      see(byId('tasksToggleBtn'));
    }],
    goal:['target','Калькулятор цели','Сколько первичных баллов нужно по предмету','потерять минимум',()=>{
      switchScreen('Calc');byId('subjectGoal').open=true;see(byId('goalRange'));
    }],
    bonus:['medal','Дополнительные баллы','Учти медаль, ГТО и другие достижения','ид индивидуальные',()=>calcPart('idRange')],
    scale:['chart','Таблица перевода','Шкалы и минимальные баллы ЕГЭ','пороги аттестат егэ',()=>calcPart('scaleGrid')],
    lesson:['plus','Записать занятие','Укажи время и решённые задания','добавить дневник учёба',newLesson],
    today:['list','План на сегодня','Посмотри задания на день и отметь выполненные','сделать чеклист',()=>{
      if(byId('studyPanel').hidden){
        selectedDay=studyToday();
        mocks('calendar');
        see(byId('jumpToday'));
      }else{
        studyDay=studyToday();
        switchScreen('Home');
        byId('studyPanel').open=true;
        see(byId('todayButton'));
      }
    }],
    personal:['filter','Персональный план','Время, выходные, предметы и номера','приоритеты расписание отдых свободные дни настроить',()=>planUI.open()],
    week:['date','План недели','Распредели задания по дням','расписание сегодня задачи',()=>diary.open('week')],
    diary:['book','Дневник занятий','История занятий и заметки','уроки практика время учёба',()=>diary.open()],
    month:['date','Активность','Календарь занятий за месяц','дни учебы серия занятий за месяц',()=>diary.open('month')],
    weekly:['target','Цели на неделю','Сколько задач хочешь решить','план недели',()=>practice.open('goal')],
    map:['list','Карта заданий','Отметь, какие номера уже освоил','уровни освоение прогресс',()=>prep.open(subject(),'map')],
    strategy:['target','Стратегии','Подбери задания для нужного балла','стратегия конструктор план',()=>prep.open(subject(),'plan')],
    reviews:['restore','Повторения','Вернись к отложенным заданиям','напоминания повторить',()=>practice.open('reviews')],
    stats:['chart','Точность по номерам','Посмотри долю верных решений','статистика аналитика',()=>practice.open('stats')],
    library:['book','Библиотека заданий','Сохраняй задачи и свои решения','база условия ссылки',()=>practice.open('library')],
    trainer:['play','Тренажёр по информатике','120 вариантов и задания № 1–27','кегэ база заданий информатика решения тренировка игры полный вариант экзамен',()=>trainer.open()],
    python:['code','Шаблоны Python','Примеры кода по номерам ЕГЭ','информатика программы питон пайтон шпаргалка алгоритмы',()=>pythonTemplates.open()],
    record:['plus','Добавить пробник','Запиши балл по одному предмету','ввести результат записать',record],
    history:['chart','Динамика пробников','Результаты по одному предмету','история сравнение график аналитика стабильность средний балл',()=>mocks()],
    full:['list','Сумма за пробник','Сохрани баллы по нескольким предметам','пробники сравнить общий полный',()=>mocks('full')],
    errors:['book','Журнал ошибок','Разбери ошибки из пробников','ошибки повторить причины исправить',()=>{mocks();errorBook.launch()}],
    calendar:['date','Календарь пробников','Карта занятий и план пробников','тепловая карта активности серия расписание дата время телеграм напоминание',()=>mocks('calendar')],
    exams:['date','Расписание ЕГЭ','Даты экзаменов и оставшиеся дни','сколько до егэ таймер 2027 отсчет',()=>{
      switchScreen('Mocks');see(byId('timerGrid').closest('.card').querySelector('a'));
    }],
    pass:['uni','Куда прохожу','Сравни свои баллы с проходными','вузы бюджет платное баллам подбери поступление',pass],
    location:['uni','Выбор городов','Добавь город или ищи по всей России','города рф сменить поменять удалить',()=>{
      switchScreen('Unis');
      byId('cityOptions').open=true;
      see(byId('cityInput'));
    }],
    city:['search','Поиск вузов','Найди вуз или направление по названию и коду','вузы специальности',()=>{switchScreen('Unis');see(byId('uniSearch'))}],
    saved:['star','Мои вузы','Избранное, приоритеты и подача документов','сохраненные поступление статусы',()=>openSavedList()],
    sim:['chart','Симулятор поступления','Проверь, что изменится с другими баллами','вузы сценарии если',async()=>{
      switchScreen('Unis');
      await ensureCatalog();
      if(state.screen!=='Unis'||document.querySelector('dialog[open]'))return;
      if(byId('openSim').disabled)notifyUI('База загружается. Затем открой симулятор.');
      else byId('openSim').click();
    }],
    filters:['filter','Фильтры вузов','Укажи стоимость, места и форму обучения','бюджет платно цены общежитие сортировка',()=>{switchScreen('Unis');byId('advanced').open=true;see(byId('advanced').querySelector('summary'))}],
    compare:['list','Сравнение направлений','Сопоставь до пяти программ','вузы сравнить поступление',async()=>{
      switchScreen('Unis');
      await ensureCatalog();
      if(state.screen!=='Unis'||document.querySelector('dialog[open]'))return;
      if(comparisonKeys().length)compareView();
      else notifyUI('Нажми «Сравнить» в карточках направлений');
    }],
    style:['filter','Оформление','Тема, цвет, шрифт и вид калькулятора','настройки тёмная светлая компактный кольцо hex скругление анимации',()=>settings('style')],
    layout:['home','Главный экран','Выбери блоки и их порядок','настройки скрыть план на сегодня закрепить кнопки размер виджеты раскладка',action('editHome')],
    cloud:['restore','Облако','Синхронизация с Telegram','настройки телеграм бот подключить',()=>settings('cloud')],
    data:['share','Резервная копия','Экспорт и перенос данных','импорт скачать восстановить настройки',()=>settings('data')],
    about:['gear','О приложении','Версия и обновления','настройки обновить',()=>settings('about')]
  };
  const groups=[
    ['Баллы',['calc','subjects','target','tasks','goal','bonus','scale']],
    ['Учёба',['lesson','trainer','today','personal','week','diary','month','weekly','map','strategy','reviews','stats','library','python']],
    ['Пробники',['record','history','full','errors','calendar','exams']],
    ['Вузы',['pass','city','location','saved','sim','filters','compare']],
    ['Настройки',['style','layout','cloud','data','about']]
  ];
  const study=[
    ['Занятия',['diary','reviews','month','weekly']],
    ['Материалы',['python','library']],
    ['Работа с заданиями',['map','strategy','errors','stats']]
  ];
  function group(title,ids){
    if(!ids.length)return '';
    return '<section><h2>'+title+'</h2><div class="toolList">'+ids.map(id=>{
      const [icon,name,hint]=tools[id];
      return `<button data-go="${id}"><span class="toolIcon">${glyph(icon)}</span>
        <span>${name}<small>${hint}</small></span>${glyph('next')}</button>`;
    }).join('')+'</div></section>';
  }
  byId('learnTools').innerHTML=study.map(([title,ids])=>group(title,ids)).join('');
  function refresh(){
    if(state.screen!=='Learn')return;
    byId('planLearn').innerHTML=planUI.link();
    const today=studyToday(),start=diary.week(today);
    const {minutes,total,right}=diary.stats(diary.lessons().filter(row=>row.day>=start&&row.day<=today));
    const time=minutes<60?minutes+' мин':Math.floor(minutes/60)+' ч'+(minutes%60?' '+minutes%60+' мин':'');
    byId('learnNumbers').innerHTML=total?
      `<b>${time}</b><span>Верно <strong>${right} из ${total}</strong></span>`:
      'Добавь первое занятие, чтобы отслеживать время и точность.';
  }
  byId('diaryHub').addEventListener('close',refresh);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});

  const clean=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
  function find(){
    const q=clean(input.value);
    let count=0, html='';
    if(q){
      const words=q.split(' ').filter(w=>!['и','на','как','мне','в','где','для'].includes(w));
      // A named action should win over a passing mention in a description.
      const matches=[];
      for(const [title,ids] of groups){
        for(const id of ids){
          const [,name,hint,tags]=tools[id];
          const has=s=>words.every(w=>clean(s).includes(w));
          if(has([title,name,hint,tags].join(' '))){
            const rank=clean(name)===q?0:has(name)?1:has(tags)?2:3;
            matches.push({id,rank});
          }
        }
      }
      count=matches.length;
      html=group('Результаты · '+count,matches.sort((a,b)=>a.rank-b.rank).map(m=>m.id));
    }else{
      const quick=['subjects','record','pass','lesson','python','errors'];
      html=group('Быстрый доступ',quick);
      html+=groups.map(([title,ids])=>group(title,ids.filter(id=>!quick.includes(id)))).join('');
    }
    byId('findStatus').textContent=q?'Найдено функций · '+count:'Все функции';
    results.innerHTML=html||'<p>Ничего не нашлось. Попробуй «цель», «вуз» или «дневник».</p><button id="allTools">Показать все функции</button>';
    results.scrollTop=0;
  }
  byId('openFinder').onclick=()=>{
    input.value='';
    find();
    finder.showModal();
    input.focus();
  };
  byId('closeFinder').onclick=()=>finder.close();
  finder.addEventListener('close',()=>{if(!finder.open)results.replaceChildren()});
  input.oninput=find;
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='ArrowDown'||(e.key==='Enter'&&input.value.trim())){
      e.preventDefault();
      const first=results.querySelector('button');
      if(e.key==='Enter'&&first?.dataset.go)first.click();
      else first?.focus();
    }
  };
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&(e.code==='KeyK'||e.key.toLowerCase()==='k')&&!document.querySelector('dialog[open]')){
      e.preventDefault();byId('openFinder').click();
    }
  });
  document.addEventListener('click',e=>{
    if(e.target.id==='allTools'){input.value='';find();input.focus();return}
    const button=e.target.closest('button[data-go]');
    if(!button||!Object.hasOwn(tools,button.dataset.go))return;
    if(finder.open)finder.close();
    tools[button.dataset.go][4]();
  });
  // The home editor uses the exact same labels and destinations as search.
  const shortcuts=groups.map(([title,ids])=>[title,ids.map(id=>({id,icon:tools[id][0],name:tools[id][1]}))]);
  return {refresh,shortcuts};
})();
