// These examples are static text. They never enter a profile or run in the browser.
const pythonTemplates=(()=>{
  const examples=[
    {n:2,title:'Таблица истинности',task:'Вывести все строки, где F = 0.',hint:'Подставь свою формулу. Импликация в Python записывается через <=, эквивалентность через ==.',
    output:"0 1 0 1\n1 0 0 0\n1 0 1 0\n1 1 0 0",
    code:`from itertools import product

for x, y, z, w in product([0,1], repeat=4):
    f = ((x <= y) and (y <= z)) or (w == x)
    if f == 0:
        print(x, y, z, w)`},
    {n:2,title:'Автокод для таблицы с пропусками',task:'Восстановить порядок столбцов. Во всех трёх строках F = 0, пропуски обозначены a1, a2, a3.',hint:'Замени формулу и строки table. Число переменных a1, a2, … и repeat должно совпадать с числом пустых клеток. Пиши имена в permutations без пробелов.',
    output:"yxwz",
    code:`from itertools import product, permutations

def f(x, y, z, w):
    return ((x <= y) and (y <= z)) or (w == x)

for a1, a2, a3 in product([0, 1], repeat=3):
    table = [(a1, 0, 1, 0),
             (0, a2, 0, 0),
             (1, 1, a3, 0)]
    if len(table) == len(set(table)):
        for p in permutations('xywz'):
            if all(f(**dict(zip(p, r))) == 0
                   for r in table):
                print(''.join(p))`},
    {n:5,title:'Двоичная запись и биты чётности',task:'Дважды дописать справа остаток от деления числа единиц на 2. Найти минимальное N, при котором R > 500.',hint:'Внутри цикла замени правило дописывания. При поиске минимального N можно остановиться на первом совпадении. Для минимального R собери все подходящие результаты.',
    output:"126",
    code:`for n in range(1, 1000):
    s = bin(n)[2:]
    for i in range(2):
        s += str(s.count('1') % 2)
    r = int(s, 2)
    if r > 500:
        print(n)
        break`},
    {n:5,title:'Перевод через f(x) и отбор R',task:'К четверичной записи N приписать слева N % 2, справа N % 3. Найти наибольшее двузначное десятичное R.',hint:'Для другого основания замени 4 в функции и в int. При N ≥ 25 даже без левой цифры R ≥ 100, поэтому перебора до 100 достаточно.',
    output:"96",
    code:`from string import printable

def f(x):
    if x == 0:
        return '0'
    s = ''
    while x > 0:
        s = printable[x % 4] + s
        x //= 4
    return s

otv = []
for n in range(1, 100):
    s = str(n % 2) + f(n) + str(n % 3)
    r = int(s, 4)
    if 10 <= r <= 99:
        otv.append(r)
print(max(otv))`},
    {n:7,title:'Звук и время передачи',task:'Стереозапись длится 75 мин 45 с. Частота 96 кГц, глубина 24 бита. К файлу добавляют 8192 блока по 256 байт. Найти целое число секунд, достаточное для передачи при 209 715 200 бит/с.',hint:'Приведи частоту к герцам, время к секундам и заголовок к битам. Для моно поставь k = 1. Округляй вверх только если этого требует условие.',
    output:"100",
    code:`from math import ceil

f = 96000
i = 24
t = 75 * 60 + 45
k = 2
v = 209715200
header = 8192 * 256 * 8
I = f * i * t * k + header
print(ceil(I / v))`},
    {n:7,title:'Объём изображения',task:'Сколько Кбайт занимает несжатое изображение 1024 × 768 с палитрой из 256 цветов без заголовка?',hint:'Глубина цвета i — минимальное число бит, при котором 2**i покрывает всю палитру. Здесь 1 Кбайт = 1024 байт.',
    output:"768.0",
    code:`w, h = 1024, 768
colors = 256
i = 0
while 2 ** i < colors:
    i += 1
I = w * h * i
print(I / 8 / 1024)`},
    {n:8,title:'Номер слова в алфавитном списке',task:'Найти последний нечётный номер пятибуквенного слова из букв АКЦЕНТ. Буквы могут повторяться. В слове есть А, нет Ц, первая буква не Н и не Т.',hint:'Для номера слова увеличивай k перед if. Для «ровно одна А» замени проверку вхождения на s.count("а") == 1.',
    output:"3625",
    code:`from itertools import product

k = 0
otv = []
for i in product(sorted('акцент'), repeat=5):
    k += 1
    s = ''.join(i)
    if (k % 2 != 0 and 'ц' not in s
            and s[0] not in 'нт' and 'а' in s):
        otv.append(k)
print(max(otv))`},
    {n:8,title:'Количество слов по условию',task:'Сколько четырёхбуквенных слов можно составить из К, О, Д, если К встречается ровно один раз, а остальные буквы могут повторяться?',hint:'Счётчик внутри if учитывает только подходящие слова. Для перестановок разных букв без повторений используй permutations.',
    output:"32",
    code:`from itertools import product

k = 0
for i in product('код', repeat=4):
    s = ''.join(i)
    if s.count('к') == 1:
        k += 1
print(k)`},
    {n:13,title:'Маска без ipaddress',task:'Найти последний байт самой длинной маски для подсети с 30 узлами. Адрес сети и широковещательный адрес зарезервированы.',hint:'n — количество бит для узлов. Этот короткий вариант подходит, когда все биты узлов помещаются в последнем байте.',
    output:"224",
    code:`for n in range(9):
    if 2 ** n - 2 >= 30:
        print(256 - 2 ** n)
        break`},
    {n:14,title:'Неизвестная цифра через printable',task:'Найти наибольшую цифру x, при которой 2x7 в системе счисления с основанием 19 делится на 5. Вывести значение x в десятичной системе и частное.',hint:'printable[:19] даёт цифры от 0 до i. Перебор с конца находит наибольшую. Для наименьшей убери reversed. Основание для int — от 2 до 36.',
    output:"14 199",
    code:`from string import printable

abc = printable[:19]
for x in reversed(abc):
    a = int('2' + x + '7', 19)
    if a % 5 == 0:
        print(abc.index(x), a // 5)
        break`},
    {n:14,title:'Подсчёт цифр в другой системе',task:'Сколько четвёрок в пятеричной записи числа 5²⁰²⁶ + 5¹⁴ − 1?',hint:'Остаток от деления даёт последнюю цифру. Целочисленное деление убирает её. Замени выражение, основание и искомую цифру.',
    output:"14",
    code:`x = 5 ** 2026 + 5 ** 14 - 1
k = 0
while x > 0:
    if x % 5 == 4:
        k += 1
    x //= 5
print(k)`},
    {n:16,title:'Рекурсия с кэшем',task:'F(1) = 1. Для n > 1 задано F(n) = n + F(n − 1). Вычислить F(2027) − F(2025).',hint:'Заполни кэш от меньших аргументов к большим, если функция обращается к меньшим n. Для рекурсии в сторону больших аргументов начни с базового случая и иди вниз.',
    output:"4053",
    code:`from functools import lru_cache

@lru_cache(None)
def f(n):
    if n == 1:
        return 1
    return n + f(n - 1)

for n in range(1, 2028):
    f(n)
print(f(2027) - f(2025))`},
    {n:19,title:'Теория игр · одна куча',task:'В куче S камней. Можно прибавить 1 или удвоить количество. Победа при 68 и более камнях.',hint:'Для другого условия замени порог, ходы и границы range.',
    output:"19 [33]\n20 [32]\n21 [31]",
    code:`def f(s, m):
    if s >= 68:
        return m % 2 == 0
    if m == 0:
        return 0
    h = [f(s + 1, m - 1), f(s * 2, m - 1)]
    return any(h) if m % 2 else all(h)

r = range(1, 68)
print(19, [s for s in r if f(s, 2)])
print(20, [s for s in r
           if not f(s, 1) and f(s, 3)])
print(21, [s for s in r
           if not f(s, 2) and f(s, 4)])`},
    {n:19,title:'Теория игр · две кучи',task:'В кучах 8 и S камней. За ход можно прибавить 1 к одной куче или удвоить её. Победа при сумме от 117.',hint:'В строке «19 (ошибка)» ищем минимальное S после неудачного хода Пети. Здесь достаточно одного такого хода. Параметр bad=True действует только на первом ходе. В остальных строках стратегия должна сработать при любом ответе соперника.',
    output:"19 [54]\n19 (ошибка) 28\n20 [27, 50, 53]\n21 [49]",
    code:`def f(a, b, m, bad=False):
    if a + b >= 117:
        return m % 2 == 0
    if m == 0:
        return 0
    h = [f(a + 1, b, m - 1),
         f(a * 2, b, m - 1),
         f(a, b + 1, m - 1),
         f(a, b * 2, m - 1)]
    if bad:
        return any(h)
    return any(h) if m % 2 else all(h)

a = 8
r = range(1, 117 - a)
print(19, [s for s in r if f(a, s, 2)])
bad = [s for s in r if f(a, s, 2, True)]
print('19 (ошибка)', min(bad))
print(20, [s for s in r
           if not f(a, s, 1)
           and f(a, s, 3)])
print(21, [s for s in r
           if not f(a, s, 2)
           and f(a, s, 4)])`}
  ];

  const number=n=>n===20||n===21?19:n;
  const label=n=>n===19?'№ 19–21':'№ '+n;
  const numbers=[...new Set(examples.map(x=>x.n))];
  const panel=()=>byId('pythonPanel');
  const body=()=>byId('pythonBody');
  let active=null,lastOffset=0,selected=0;
  function link(s,n){
    if((s&&s!=='inf')||(n&&!numbers.includes(number(n))))return '';
    return `<button type="button" class="pyLaunch" data-python="${n||0}" aria-haspopup="dialog">
      <span aria-hidden="true">&lt;/&gt;</span>Шаблоны Python ${n?label(number(n)):''}${glyph('next')}</button>`;
  }
  function list(){
    active=null;
    byId('pythonTitle').textContent='Шаблоны Python';
    byId('pythonBack').setAttribute('aria-label','Закрыть шаблоны');
    body().innerHTML=`<label class="pyFilter">Информатика
      <select id="pythonNumber" aria-label="Номер задания"><option value="0">Все задания</option>
      ${numbers.map(n=>`<option value="${n}" ${n===selected?'selected':''}>${label(n)}</option>`).join('')}</select></label>
      ${examples.map((r,i)=>selected&&r.n!==selected?'':`<button class="pyEntry" data-example="${i}">
      <span>${label(r.n)}</span><b>${safe(r.title)}</b>${glyph('next')}</button>`).join('')}`;
    body().scrollTop=0;
    byId('pythonNumber').onchange=e=>{
      selected=+e.target.value;list();byId('pythonNumber').focus({preventScroll:true});
    };
  }
  function show(i){
    const r=examples[i];
    lastOffset=body().scrollTop;
    active=i;
    byId('pythonBack').setAttribute('aria-label','К списку шаблонов');
    byId('pythonTitle').textContent=label(r.n)+' · Python';
    body().innerHTML=`<h3>${safe(r.title)}</h3><p>${safe(r.task)}</p>
      ${r.n===19?'<p class="pyHint">№ 19 — Ваня выигрывает первым ходом после любого хода Пети. № 20 — Петя гарантирует победу своим вторым ходом, но не первым. № 21 — Ваня гарантирует победу за один или два своих хода, но не гарантирует победу за один.</p>':''}
      <button class="dAction" id="pythonCopy" aria-live="polite">Копировать код</button>
      <pre tabindex="0"><code id="pythonCode">${safe(r.code)}</code></pre>
      <details><summary>Проверить вывод</summary><pre>${safe(r.output)}</pre></details>
      <h3>Как адаптировать</h3><p class="pyHint">${safe(r.hint)}</p>
      ${r.n===19?'<p class="pyHint">m — сколько ходов осталось у обоих игроков вместе. На своём ходе достаточно одного выигрышного варианта (any). На ходе соперника нужно выдержать все ответы (all).</p>':''}`;
    body().scrollTop=0;
    byId('pythonBack').focus({preventScroll:true});
    byId('pythonCopy').onclick=async e=>{
      const b=e.currentTarget;
      try{
        await navigator.clipboard.writeText(r.code);
        b.textContent='Скопировано';
      }catch{
        if(!b.isConnected||!panel().open)return;
        const range=document.createRange();
        range.selectNodeContents(byId('pythonCode'));
        const sel=window.getSelection();
        sel.removeAllRanges();sel.addRange(range);
        b.textContent='Код выделен. Скопируй вручную';
      }
    };
  }
  function back(){
    if(active===null){panel().close();return}
    const id=active;
    list();body().scrollTop=lastOffset;
    body().querySelector(`[data-example="${id}"]`).focus({preventScroll:true});
  }
  function open(n){
    selected=numbers.includes(number(n))?number(n):0;
    list();panel().showModal();
  }
  function init(){
    byId('pythonBack').onclick=back;
    panel().onkeydown=e=>{
      if(e.key==='Escape'&&active!==null){e.preventDefault();back()}
    };
    panel().oncancel=e=>{e.preventDefault();back()};
    document.addEventListener('click',e=>{
      const b=e.target.closest('button[data-python],button[data-example]');
      if(!b)return;
      if(b.hasAttribute('data-python'))open(+b.dataset.python);
      else if(panel().contains(b))show(+b.dataset.example);
    });
    const params=new URLSearchParams(location.search);
    if(params.get('section')==='python')open(+params.get('task'));
  }
  return {init,link,back};
})();
