/* The preview, the exported file and the answer all use the same deterministic rows. */
const infoData = (() => {
  const seq = (n, f) => Array.from({length:n}, (_, i) => f(i));
  function random(n,t,i) {
    let seed=100003*n+1009*t+7919*i;
    return limit => {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return Math.floor(seed/4294967296*limit);
    };
  }
  const variants = fn => [0,1,2].map(t=>i=>fn(t,i));
  const txt = (n,rows) => ({name:n+'.txt',text:rows.join('\n')+'\n'});
  const ods = (n,sheets) => ({name:n+'.ods',sheets});
  // Sheets use explicit cells, one paragraph per cell.
  const readSheets = n => `from zipfile import ZipFile
from xml.etree import ElementTree as ET

with ZipFile('${n}.ods') as z:
    root = ET.fromstring(z.read('content.xml'))
tables = []
for sheet in root.iterfind('.//{*}table'):
    rows = []
    for row in sheet.findall('{*}table-row'):
        rows.append([''.join(c.itertext())
                     for c in row])
    tables.append(rows)
`;

  function database(t,i) {
    const rand=random(3,t,i);
    const areas=['Север','Юг','Восток','Запад'];
    const kinds=['Бумага','Маркер','Кисть','Карандаш','Альбом'];
    const area=areas[i%4], kind=kinds[Math.floor(i/4)%kinds.length];
    const shops=seq(20,j=>[101+j,areas[(j*3+i)%4]]);
    const products=seq(40,j=>[301+j,kinds[(j*7+t)%5],20+rand(240)]);
    const start=1+i%11, end=start+12;
    const rows=seq(1700+i,()=>[1+rand(30),101+rand(20),301+rand(40),rand(3)?'Продажа':'Приход',1+rand(45)]);
    const matching=rows.filter(([day,s,p])=>start<=day && day<=end &&
      shops[s-101][1]===area && products[p-301][1]===kind);
    const units=op=>matching.reduce((s,row)=>s+(row[3]===op?row[4]:0),0);
    const sold=units('Продажа'), incoming=units('Приход');
    const money=matching.reduce((s,[,,p,op,k])=>s+(op==='Продажа'?products[p-301][2]*k:0),0);
    const base=1500+i*17;
    const answer=[sold,money,base+incoming-sold][t];
    const shopIds=shops.filter(s=>s[1]===area).map(s=>s[0]);
    const productIds=products.filter(p=>p[1]===kind).map(p=>p[0]);
    const sale=matching.find(row=>row[3]==='Продажа');
    const [day,shop,product,,qty]=sale;
    const price=products[product-301][2];
    const sales=matching.filter(row=>row[3]==='Продажа').length;
    return {
      source:ods(3,[
        ['Магазины',[['Магазин','Район'],...shops]],
        ['Товары',[['Товар','Вид','Цена'],...products]],
        ['Операции',[['День','Магазин','Товар','Операция','Количество'],...rows]]
      ]),
      prompt:['В файле три листа с данными сети канцтоваров за апрель. Магазины и товары связаны с операциями по числовым кодам. Цена указана в рублях за штуку. Каждая строка операции относится к одной партии.',
        `Выбери район «${area}», вид товара «${kind}» и дни с ${start} по ${end} апреля включительно.`+
         (t===2?` К началу этого периода в магазинах района было ${base} единиц этого вида товара. Других перемещений не было.`:'')],
      question:['Сколько единиц такого товара продано за период?','Какова суммарная выручка от продажи выбранного товара в рублях?','Сколько единиц выбранного товара осталось в районе к концу периода?'][t],
      answer:[answer],hint:'В таблице операций сначала восстанови район и вид товара по двум справочникам. Приход и продажа имеют разный смысл.',
      mistakes:[
        [t===0?sales:sold,['Похоже, ты посчитал партии. Сложи количества в столбце E.','Проверь единицы. Для выручки умножай количество на цену с листа «Товары».','Похоже, учтены только продажи. Проверь начальный запас и приход.'][t]],
        [sold+incoming,'Проверь столбец D. Приход пополняет запас, продажа уменьшает его.']
      ],
      steps:[`На листе «Магазины» для района «${area}» получаем коды ${shopIds.join(', ')}. На листе «Товары» для вида «${kind}» подходят ${productIds.join(', ')}.`,
        `На листе «Операции» включаем автофильтр. В A оставляем дни с ${start} по ${end} включительно, в B — коды магазинов, в C — коды товаров. После отбора строк — ${matching.length}. ${t===2?'В D разделяем продажи и приход.':'В D выбираем «Продажа». Число партий — '+sales+'.'}`,
        `Проверим строку ${rows.indexOf(sale)+2}. ${day} апреля магазин ${shop} продал товар ${product} в количестве ${qty} шт. ${t===1?'При цене '+price+' руб. эта строка даёт '+qty+' × '+price+' = '+qty*price+' руб.':t===2?'Из запаса вычитаем '+qty+' шт.':'К сумме прибавляем '+qty+', а не единицу.'}`,
        [`Сумма количеств в строках «Продажа» равна ${sold}.`,`Для каждой продажи умножаем объём партии на цену её товара. Сумма произведений — ${money} руб.`,`К начальному запасу прибавляем приход и вычитаем продажи. ${base} + ${incoming} − ${sold} = ${answer}.`][t]],
      code:readSheets(3)+`
shops, items, log = tables
area = dict(shops[1:])
goods = {p:(k,int(v)) for p,k,v in items[1:]}
ans = ${t===2?base:0}
for d,s,p,op,q in log[1:]:
    if not ${start} <= int(d) <= ${end}:
        continue
    kind, price = goods[p]
    if area[s] != '${area}' or kind != '${kind}':
        continue
${t===2?`    ans += int(q) if op == 'Приход' else -int(q)`:`    if op == 'Продажа':
        ans += int(q)${t===1?' * price':''}`}
print(ans)`
    };
  }

  function spreadsheet(t,i) {
    const rand=random(9,t,i), n=1250+19*i;
    const rows=seq(n,()=>seq([6,5,7][t],()=>1+rand(25+i)));
    const mod=3+i%5;
    const valid=r=>{
      const counts=r.map(a=>r.filter(b=>b===a).length);
      const repeated=r.filter((_,j)=>counts[j]>1), single=r.filter((_,j)=>counts[j]===1);
      const sum=a=>a.reduce((s,x)=>s+x,0);
      if (t===0) return single.length===4 && 2*sum(repeated)>sum(single);
      if (t===1) return single.length===5 && 2*Math.max(...r)<sum(r) && sum(r)%mod===0;
      return single.length===3 && counts.filter(c=>c===2).length===4 && sum(repeated)<2*sum(single);
    };
    const ok=rows.filter(valid);
    const example=ok[0];
    const repeated=example.filter(x=>example.indexOf(x)!==example.lastIndexOf(x));
    const sum=a=>a.reduce((s,x)=>s+x,0);
    const x=sum(repeated), y=sum(example)-x, max=Math.max(...example);
    const check=[
      `Средние равны ${x}/2 и ${y}/4. После умножения на 4 получаем ${2*x} > ${y}.`,
      `Максимум ${max} меньше суммы остальных ${y-max}. Сумма ${y} делится на ${mod} без остатка.`,
      `Повторяющиеся элементы дают ${repeated.join(' + ')} = ${x}. Удвоенная сумма остальных равна ${2*y}. Значит, ${x} < ${2*y}.`
    ][t];
    return {
      source:ods(9,[['Числа',rows]]),
      prompt:[`В каждой из ${n} строк электронной таблицы записано по ${rows[0].length} натуральных чисел. Заголовка нет. Проверь одновременно оба условия.`,
        ['Одно число встречается дважды, остальные четыре различны и встречаются по одному разу.\nСреднее двух повторяющихся элементов больше среднего четырёх остальных.',
         `Все числа различны.\nНаибольшее число меньше суммы остальных, а сумма всей строки делится на ${mod}.`,
         'Два разных числа встречаются по два раза, остальные три — по одному.\nСумма четырёх повторяющихся элементов меньше удвоенной суммы трёх остальных.'][t]],
      question:'Сколько строк подходят?',answer:[ok.length],
      hint:'Считай частоту каждого значения только внутри его строки. В сумму повторяющихся элементов включай все вхождения.',
      steps:[['Ищем набор частот 1, 1, 1, 1, 2. Для сравнения средних удваиваем сумму двух повторяющихся элементов.',
        `Проверяем пять разных значений. Удвоенный максимум должен быть меньше общей суммы, остаток суммы при делении на ${mod} — ноль.`,
        'Ищем набор частот 1, 1, 1, 2, 2. Два повторяющихся значения вносят в сумму по два слагаемых.'][t],
        `Первая подходящая строка имеет номер ${rows.indexOf(ok[0])+1}. Её значения — ${example.join(', ')}. ${check}`,
        `Считаем каждую подходящую строку один раз. Всего их ${ok.length}.`],
      code:readSheets(9)+`
from collections import Counter
ans = 0
for row in tables[0]:
    a = list(map(int, row))
    c = Counter(a)
    if sorted(c.values()) != ${['[1,1,1,1,2]','[1,1,1,1,1]','[1,1,1,2,2]'][t]}:
        continue
${t===1?`    if 2*max(a) < sum(a) and sum(a)%${mod} == 0:`:`    x = sum(k for k in a if c[k] == 2)
    y = sum(a) - x
    if ${t===0?'2*x > y':'x < 2*y'}:`}
        ans += 1
print(ans)`
    };
  }

  function documentTask(t,i) {
    const rand=random(10,t,i);
    const weather=['Под утро с воды поднялся туман.','Вечером на рейде показалась лодка.','Порывы ветра срывали с воды пену.','Старая рация молчала до полудня.','Похолодало.','После дождя тропа стала скользкой.','На мокрых камнях темнели следы выдры.','В бухту вошёл парусник.','В каюте штурман разложил карты.','Вдали стучал мотор.'];
    const notes=['Маяк медленно исчезал за кормой.','Сквозь дождь я различил свет.','Впереди показался лес, а за ним — скалы.','Отсюда виден весь лес.','Свет в окне погас.','За поворотом мы увидели маяк.','Смотритель маяка подал сигнал.','Лес стоял безмолвный.','Из просвета в облаках хлынул свет.','На берегу горел второй маяк.','По воде скользила светлая полоса.','По лесной дороге шли двое.','Белый маяк, тёмный лес и пустынная бухта остались на снимке.','На леске дрожала капля.','Свет фонаря выхватил лестницу.','Всплеск за бортом разбудил вахтенного.','«Маяк!» — крикнул юнга.','За лесом уже светало.','Аня осветила компас карманным фонарём.','Маяки здесь строили из кирпича.'];
    const end=['Я отметил время.','Мы сверили записи.','Капитан кивнул.','Вахта закончилась тихо.','Удалось сделать несколько снимков.','Группа вернулась на судно.','Пора было менять курс.','До дома оставалось две мили.'];
    const pick=a=>a[rand(a.length)];
    const lines=seq(63+i,j=>`Запись ${j+1}. ${pick(weather)} ${pick(notes)} ${pick(notes)} ${pick(end)}`);
    const word=['маяк','свет','лес'][i%3];
    const text=lines.join('\n');
    const tokens=text.split(/[^А-Яа-яёЁ]+/u);
    const exact=tokens.filter(s=>s===word).length;
    const full=tokens.filter(s=>s.toLowerCase()===word).length;
    const all=text.toLowerCase().split(word).length-1;
    const answer=[full,exact,all][t];
    const capital=word[0].toUpperCase()+word.slice(1);
    const inside=tokens.find(s=>s.length>word.length && s.toLowerCase().includes(word));
    const sample=lines.find(line=>line.split(/[^А-Яа-яёЁ]+/u).includes(word));
    const example=sample.split('. ')[0].toLowerCase();
    const settings=[
      'Включаем «Только слова целиком», снимаем «Учитывать регистр».',
      'Включаем и «Только слова целиком», и «Учитывать регистр».',
      'Снимаем и «Только слова целиком», и «Учитывать регистр».'
    ];
    return {
      source:{name:'10.odt',text},
      prompt:[`Число записей в судовом журнале — ${lines.length}. Используй поиск в текстовом редакторе. Словом считается максимальная непрерывная последовательность русских букв.`],
      question:[`Сколько раз встречается отдельное слово «${word}» без учёта регистра?`,
        `Сколько раз встречается отдельное слово «${word}», написанное только строчными буквами?`,
        `Сколько раз встречается сочетание «${word}», в том числе внутри слов? Регистр не учитывай.`][t],
      answer:[answer],hint:'Проверь параметры «Только слова целиком» и «Учитывать регистр». После поиска можно выделить все совпадения.',
      mistakes:[
        [full,t===1?'Проверь регистр. Слово с прописной буквы не подходит.':'Проверь, учитываются ли совпадения внутри слов.'],
        [exact,t===2?'Проверь оба параметра поиска. Нужны и части слов, и все варианты регистра.':'Проверь слова с прописной буквы.'],
        [all,t===1?'Учитывай только целые слова со строчной буквы.':'Похоже, поиск захватил и части слов. Включи «Только слова целиком».']
      ],
      steps:[`В LibreOffice Writer открываем «Найти и заменить» (Ctrl + H). Вводим «${word}» без кавычек. ${settings[t]} Нажимаем «Найти всё».`,
        `В журнале есть отдельное слово «${word}» (${example}). «${capital}» ${t===1?'не подходит из-за регистра':'тоже подходит'}. В слове «${inside}» сочетание ${t===2?'учитываем':'пропускаем'}.`,
        `Полных слов со строчной буквы — ${exact}, с прописной — ${full-exact}. Внутри других слов ещё ${all-full} совпадений. ${['Складываем '+exact+' + '+(full-exact)+' = '+full+'.','Оставляем только первую группу. Ответ — '+exact+'.','Складываем '+exact+' + '+(full-exact)+' + '+(all-full)+' = '+all+'.'][t]}`],
      code:`from zipfile import ZipFile
from xml.etree import ElementTree as ET
import re
with ZipFile('10.odt') as z:
    root = ET.fromstring(z.read('content.xml'))
s = ' '.join(''.join(p.itertext())
             for p in root.iterfind('.//{*}p'))
${t===2?`print(s.lower().count('${word}'))`:`words = re.findall('[А-Яа-яЁё]+', s${t===0?'.lower()':''})
print(words.count('${word}'))`}`
    };
  }

  function sequence(t,i) {
    const rand=random(17,t,i), n=4100+101*i;
    const a=seq(n,()=>rand(19999)-9999);
    const m=7+i%9, d=i%10, k=t===0?2:3;
    const threshold=t===0?Math.max(...a.filter(x=>x%m===0)):Math.min(...a.filter(x=>Math.abs(x)%10===d));
    const scores=[];
    let example;
    for (let j=0;j<=a.length-k;j++) {
      const row=a.slice(j,j+k);
      const sum=row.reduce((s,x)=>s+x);
      const ok=t===0?row.filter(x=>x%m===0).length===1 && sum<threshold:
        t===1?row.filter(x=>Math.abs(x)%10===d).length===2 && sum>threshold:
          row.filter(x=>Math.abs(x)>=1000).length===2 && sum% m===0;
      if(ok) {
        const score=t===2?Math.max(...row)-Math.min(...row):sum;
        if(!example)example=`Строки ${j+1}–${j+k} дают группу (${row.join(', ')}). Сумма равна ${sum}`+
          [` < ${threshold}.`,` > ${threshold}.`,` и делится на ${m}. Размах равен ${score}.`][t];
        scores.push(score);
      }
    }
    const result=t===1?Math.min(...scores):Math.max(...scores);
    const rule=[`Ровно одно число пары делится на ${m}. Сумма пары меньше наибольшего элемента всего файла, кратного ${m}.`,
      `Модули ровно двух элементов тройки оканчиваются на ${d}. Сумма тройки больше наименьшего числа во всём файле, модуль которого оканчивается на ${d}. При сравнении и сложении знаки сохраняй.`,
      `Модули ровно двух элементов тройки лежат в диапазоне от 1000 до 9999 включительно. Сумма тройки делится на ${m}.`][t];
    return {
      source:txt(17,a), columns:['Количество',['Макс. сумма','Мин. сумма','Макс. размах'][t]],
      prompt:[`В файле ${n} целых чисел от −9999 до 9999, по одному в строке. Рассматриваются все ${k===2?'пары':'тройки'} подряд идущих элементов. Они могут пересекаться.`,rule],
      question:`Укажи количество подходящих групп, затем ${['наибольшую из их сумм','наименьшую из их сумм','максимальную разность между наибольшим и наименьшим числами одной такой тройки'][t]}.`,
      answer:[scores.length,result],signed:t===1,
      hint:'Последнюю цифру отрицательного числа ищи у его модуля. Сдвигай начало группы каждый раз на одну позицию.',
      steps:[t===2?`Проверяем модуль каждого элемента. Четырёхзначные значения лежат в диапазоне от 1000 до 9999 по модулю.`:`Сначала находим порог по всему файлу. Он равен ${threshold}.`,
        example,
        `В файле ${n-k+1} групп. Подсчитываем элементы с нужным признаком и проверяем сумму. Подходят ${scores.length}.`,
        `Для каждой подходящей группы записываем ${t===2?'разность максимума и минимума':'сумму'}. Берём ${t===1?'минимум':'максимум'} и получаем ${result}.`],
      code:`with open('17.txt') as f:
    a = list(map(int, f))
${[`bound = max(x for x in a if x % ${m} == 0)`,`bound = min(x for x in a if abs(x)%10 == ${d})`,''][t]}
ans = []
for j in range(len(a)-${k-1}):
    r = a[j:j+${k}]
    count = sum(${[`x % ${m} == 0`,`abs(x)%10 == ${d}`,'abs(x) >= 1000'][t]} for x in r)
    if count == ${t===0?1:2} and ${['sum(r) < bound','sum(r) > bound',`sum(r) % ${m} == 0`][t]}:
        ans.append(${t===2?'max(r)-min(r)':'sum(r)'})
print(len(ans), ${t===1?'min':'max'}(ans))`
    };
  }

  function robot(t,i) {
    const rand=random(18,t,i), n=15+i, m=19+i%5;
    const board=seq(n,r=>seq(m,c=>t===1 && r>0 && c<m-1 && rand(6)===0?'X':1+rand(99)));
    function best(cmp) {
      const dp=board.map(r=>r.map(()=>null));
      for(let r=0;r<n;r++)for(let c=0;c<m;c++) {
        if(board[r][c]==='X')continue;
        const prev=[dp[r-1]?.[c],dp[r][c-1]];
        if(t===2)prev.push(dp[r-1]?.[c-1]);
        const nums=prev.filter(Number.isFinite);
        if(nums.length || !(r+c))dp[r][c]=board[r][c]+(nums.length?cmp(...nums):0);
      }
      return dp[n-1][m-1];
    }
    const answer=[best(Math.max),best(Math.min)];
    return {
      source:ods(18,[['Поле',board]]),columns:['Максимум','Минимум'],
      prompt:[`Робот идёт из левой верхней клетки поля ${n} × ${m} в правую нижнюю. Он собирает монеты во всех посещённых клетках, включая начальную и конечную. Числа в таблице задают количество монет.`,
        `За один шаг можно перейти на соседнюю клетку вправо или вниз${t===2?', а также по диагонали вправо вниз':''}.${t===1?' Клетки с отметкой X непроходимы.':''} Выходить за границы нельзя.`],
      question:'Запиши сначала наибольшую, затем наименьшую возможную сумму монет.',answer,
      hint:'Веди две таблицы. Для каждого направления бери только уже вычисленные достижимые клетки.',
      steps:[`В начальной клетке обе суммы равны ${board[0][0]}. Первую строку и первый столбец заполняем по единственному пути, пока он доступен.`,
        `К значению клетки прибавляем максимум или минимум из соседей сверху и слева${t===2?' и по диагонали слева сверху':''}. Пропускаем недостижимые клетки.`,
        `В правой нижней клетке получаем максимум ${answer[0]} и минимум ${answer[1]}.`],
      code:readSheets(18)+`
a = tables[0]
def solve(pick):
    dp = {}
    for i,row in enumerate(a):
        for j,x in enumerate(row):
            if x == 'X':
                continue
            prev = [(i-1,j),(i,j-1)${t===2?',(i-1,j-1)':''}]
            v = [dp[p] for p in prev if p in dp]
            if i+j == 0:
                v = [0]
            if v:
                dp[i,j] = int(x) + pick(v)
    return dp[len(a)-1,len(a[0])-1]

print(solve(max), solve(min))`
    };
  }

  function processes(t,i) {
    const rand=random(22,t,i), rows=[], times=[];
    const n=21+i, cutoff=3+i%3;
    for(let id=1;id<=n;id++){
      const deps=[];
      if(id>6) {
        deps.push(1+rand(id-1));
        if(rand(3))deps.push(1+rand(id-1));
      }
      const need=[...new Set(deps)];
      const start=Math.max(0,...need.map(x=>times[x-1][1]));
      const length=2+rand(15);
      rows.push([id,length,need.join(';')||'0']);
      times.push([start,start+length]);
    }
    const total=Math.max(...times.map(r=>r[1]));
    const load=seq(total,k=>times.filter(([s,e])=>s<=k && k<e).length);
    const peak=Math.max(...load), busy=load.filter(x=>x>=cutoff).length;
    const answer=[total,peak,busy][t];
    return {
      source:ods(22,[['Процессы',[['ID','Время, мс','Предшественники'],...rows]]]),
      prompt:[`Для ${n} процессов известны длительности и номера обязательных предшественников. Ноль означает отсутствие зависимостей. Несколько номеров разделены точкой с запятой.`,
        'Число процессоров не ограничено. Независимые процессы стартуют в момент 0, каждый следующий — сразу после завершения всех его предшественников. Прерываний нет. В момент завершения процесс уже не считается работающим, а запущенный в этот момент — считается.'],
      question:['Сколько миллисекунд пройдёт до завершения всех процессов?',
        'Какое наибольшее число процессов выполняется одновременно?',
        `Сколько всего миллисекунд одновременно работают не менее ${cutoff} процессов?`][t],
      answer:[answer],hint:'Отмечай занятые миллисекунды в полуинтервале от старта включительно до финиша исключительно.',
      steps:[`Обрабатываем процессы по ID. К максимальному времени завершения предшественников прибавляем длительность. Например, процесс 7 занимает интервал [${times[6].join(', ')}).`,
        `Последний финиш наступает через ${total} мс. Для каждого целого k от 0 до ${total-1} считаем активные процессы на интервале [k, k + 1).`,
        [`Искомый максимум времени завершения — ${total} мс.`,`Наибольшая загрузка — ${peak} процессов, впервые с момента ${load.indexOf(peak)} мс.`,`Загрузка достигает ${cutoff} или выше в течение ${busy} мс суммарно.`][t]],
      code:readSheets(22)+`
from collections import Counter
finish = {0:0}
load = Counter()
for pid,dt,raw in tables[0][1:]:
    deps = map(int, raw.split(';'))
    start = max(finish[k] for k in deps)
    end = start + int(dt)
    finish[int(pid)] = end
    load.update(range(start,end))
print(${['max(finish.values())','max(load.values())',`sum(x >= ${cutoff} for x in load.values())`][t]})`
    };
  }

  function stringTask(t,i) {
    const rand=random(24,t,i), alphabet=t===2?'000123456789**++':'ABCDXYZ';
    const n=41000+503*i;
    const s=seq(n,()=>alphabet[rand(alphabet.length)]).join('');
    const k=15+i, word=t===0?'AB':'XYZ';
    const pos=[];
    let result=0, start=0;
    if (t===2) {
      const re=/(?:[1-9][0-9]*|0)(?:[+*](?:[1-9][0-9]*|0))*/g;
      for(const found of s.matchAll(re))if(found[0].length>result) {
        result=found[0].length;
        start=found.index;
      }
    } else {
      for(let j=0;j<n;j++)if(s.startsWith(word,j))pos.push(j);
      if(t===0) {
        for(let j=0;j<=pos.length-k;j++){
          const a=j===0?0:pos[j-1]+1;
          const b=j+k===pos.length?n:pos[j+k]+word.length-1;
          if(b-a>result){result=b-a;start=a}
        }
      } else {
        result=n;
        for(let j=k-1;j<pos.length;j++){
          const span=pos[j]+word.length-pos[j-k+1];
          if(span<result){result=span;start=pos[j-k+1]}
        }
      }
    }
    return {
      source:txt(24,[s]),prompt:[`В единственной строке файла ${n} символов. Алфавит — ${t===2?'цифры от 0 до 9 и знаки + и *':alphabet}. Перевод строки в конце файла не учитывай.`,
        t===2?'Искомый фрагмент — выражение из целых неотрицательных чисел со знаками сложения и умножения. Допускается одно число. Ведущие нули запрещены, число 0 разрешено. Между числами стоит ровно один знак.':
        `Учитывай только вхождения ${word}, которые полностью находятся внутри непрерывного фрагмента.`],
      question:[`Какова максимальная длина фрагмента, содержащего не более ${k} вхождений AB?`,
        `Какова минимальная длина фрагмента, содержащего ровно ${k} вхождений XYZ?`,
        'Чему равна максимальная длина такого выражения в символах?'][t],
      answer:[result],hint:['Сдвигай левую границу сразу за начало лишней пары. Одиночная A на правой границе не образует пару.',
        'Для минимума достаточно взять от начала первого слова до конца последнего.',
        'Собери шаблон одного числа, затем повторяй блок из знака и следующего числа.'][t],
      steps:[t===2?'Число — либо отдельный ноль, либо ненулевая цифра с последующими цифрами. Склеиваем такие числа, разделяя их знаками операций.':
        `Записываем индексы начала каждого ${word}. Всего найдено ${pos.length} вхождений.`,
        [`Расширяем окно до появления лишней пары, затем отсекаем первую букву самой левой пары. Храним наибольшую длину.`,
         `Для каждой группы из ${k} вхождений берём разность крайних индексов плюс 3, затем ищем минимум.`,
         'Ведущий ноль может быть отдельным числом. Если после него снова идёт цифра, ищем новое выражение с этой цифры.'][t],
        `Один из оптимальных фрагментов занимает позиции с ${start+1} по ${start+result} при нумерации с единицы. Длина — ${result}.`],
      code:`with open('24.txt') as f:
    s = f.readline().strip()
${[`left = count = ans = 0
for j in range(len(s)):
    if j and s[j-1:j+1] == 'AB':
        count += 1
    while count > ${k}:
        count -= s[left:left+2] == 'AB'
        left += 1
    ans = max(ans, j-left+1)
print(ans)`,`p = [j for j in range(len(s))
     if s.startswith('XYZ', j)]
k = ${k}
print(min(p[j+k-1]-p[j]+3
          for j in range(len(p)-k+1)))`,`import re
num = r'(?:0|[1-9][0-9]*)'
rule = num + r'(?:[+*]' + num + r')*'
print(max(map(len, re.findall(rule,s))))`][t]}`
    };
  }

  function processing(t,i) {
    const rand=random(26,t,i), n=1100+31*i;
    const question='В первой строке файла записано количество записей N. ';
    if(t===0) {
      const capacity=62500+575*i;
      const values=seq(n,()=>10+rand(925));
      const sorted=[...values].sort((a,b)=>a-b);
      let left=capacity, count=0;
      while(sorted[count]<=left)left-=sorted[count++];
      const limit=left+sorted[count-1];
      const last=sorted.filter(v=>v<=limit).pop();
      return {
        source:txt(26,[capacity+' '+n,...values]),columns:['Количество','Размер'],
        prompt:[`В хранилище доступно ${capacity} Мбайт. Нужно разместить как можно больше файлов целиком. Каждый файл выбирают не более одного раза, размеры могут совпадать.`,
          `Первая строка содержит вместимость и число файлов N. Затем идут ${n} строк с размерами в Мбайтах.`],
        question:'Определи максимальное число файлов и наибольший возможный размер одного из них при таком количестве.',
        answer:[count,last],hint:'Оставь в наборе все минимальные файлы, кроме последнего. Какой файл поместится на его место?',
        steps:[`Сортируем размеры. Самые маленькие ${count} файлов занимают ${capacity-left} Мбайт. Следующий файл уже не помещается.`,
          `У первых ${count-1} файлов минимальная суммарная нагрузка. Для замены последнего остаётся ${limit} Мбайт.`,
          `Самый большой доступный файл в этом пределе занимает ${last} Мбайт. Ответ — ${count} и ${last}.`],
        code:`with open('26.txt') as f:
    space, n = map(int, f.readline().split())
    a = sorted(map(int, f))
k = 0
for x in a:
    if x > space:
        break
    k += 1
    space -= x
limit = space + a[k-1]
print(k, max(x for x in a if x <= limit))`
      };
    }
    if(t===1) {
      const delta=4+i%9;
      const values=seq(n,()=>15+rand(3900));
      const selected=[];
      for(const v of values.slice().sort((a,b)=>b-a))
        if(!selected.length || selected.at(-1)-v>=delta)selected.push(v);
      return {
        source:txt(26,[n,...values]),columns:['Коробок','Мин. сторона'],
        prompt:[`Нужно составить самую длинную цепочку вложенных квадратных коробок. Каждая следующая коробка помещается в предыдущую, если сторона у неё хотя бы на ${delta} мм меньше. Каждую коробку можно использовать не более одного раза.`,
          question+`Далее указаны длины сторон ${n} коробок в миллиметрах, по одной в строке.`],
        question:'Укажи максимальное количество коробок, затем максимально возможную сторону самой маленькой коробки такой цепочки.',
        answer:[selected.length,selected.at(-1)],hint:'Иди по убыванию сторон. Выгодно каждый раз оставлять как можно больше места следующей коробке.',
        steps:[`Берём самую большую сторону ${selected[0]} мм. Для второй коробки верхняя граница равна ${selected[0]-delta} мм.`,
          `На каждом шаге выбираем наибольшую допустимую коробку. Замена её меньшей только ограничит дальнейший выбор. Начало цепочки — ${selected.slice(0,4).join(', ')}.`,
          `Получаем ${selected.length} коробок. Последняя сторона ${selected.at(-1)} мм максимальна при такой длине цепочки.`],
        code:`with open('26.txt') as f:
    n = int(f.readline())
    a = sorted(map(int, f), reverse=True)
chain = []
for x in a:
    if not chain or chain[-1] - x >= ${delta}:
        chain.append(x)
print(len(chain),chain[-1])`
      };
    }
    const cutoff=550+i*15;
    const rows=seq(n,()=>[1+rand(1440),301+rand(53),50+rand(1200)]);
    const map=new Map();
    for(const [time,id,v] of rows)if(time<=cutoff) {
      if(!map.has(id))map.set(id,[]);
      map.get(id).push(v);
    }
    const sum=a=>a.reduce((s,x)=>s+x,0);
    const ids=[...map.keys()].sort((a,b)=>sum(map.get(b))-sum(map.get(a))||a-b);
    const best=ids[0], amounts=map.get(best).slice().sort((a,b)=>b-a);
    return {
      source:txt(26,[n,...rows.map(r=>r.join(' '))]),columns:['ID','Сумма'],
      prompt:[question+`Затем идут ${n} строк с тремя числами через пробел — минута суток от 1 до 1440, ID станции и размер отправленного пакета в Кбайтах.`,
        `Учитывай отправки до конца минуты ${cutoff} включительно. Выбери станцию с максимальным суммарным объёмом, при равенстве — с меньшим ID. Она отправила не меньше двух пакетов за это время.`],
      question:'Запиши ID станции и сумму размеров двух её самых больших учтённых пакетов.',
      answer:[best,amounts[0]+amounts[1]],hint:'Сгруппируй пакеты по ID после фильтра времени. Два максимума нужны только у победителя.',
      steps:[`Оставляем строки с первым числом не больше ${cutoff}. Складываем объёмы отдельно для каждой станции.`,
        `Наибольшая сумма — ${sum(amounts)} Кбайт. По правилу выбора получаем ID ${best}.`,
        `Два крупнейших пакета этой станции весят ${amounts[0]} и ${amounts[1]} Кбайт. Их сумма равна ${amounts[0]+amounts[1]}.`],
      code:`from collections import defaultdict
d = defaultdict(list)
with open('26.txt') as f:
    n = int(f.readline())
    for line in f:
        time, k, v = map(int, line.split())
        if time <= ${cutoff}:
            d[k].append(v)
k = min(d, key=lambda i: (-sum(d[i]),i))
print(k, sum(sorted(d[k])[-2:]))`
    };
  }

  function cluster(t,i) {
    const rand=random(27,t,i);
    const groups=[];
    const n=3+i%2;
    for(let k=0;k<n;k++) {
      const points=[];
      const used=new Set();
      while(points.length<101+10*k+2*i) {
        const r=points.length;
        const x=100+rand(231)+(t===0?900*k:rand(150));
        const y=120+rand(259)+(t===1?900*k:rand(150));
        if(used.has(x+','+y))continue;
        used.add(x+','+y);
        // Odd sample sizes and strictly increasing energies within each group.
        points.push(t===2?[x,y,2,40+(i<40?500:700)*k+2*r+rand(2)]:[x,y]);
      }
      groups.push(points);
    }
    const rows=groups.flat();
    if(t===1)for(let j=0;j<7+i;j++)rows.push([2001+rand(399),100+rand(3010)]);
    for (let j=rows.length-1;j>0;j--){
      const k=rand(j+1);
      [rows[j],rows[k]]=[rows[k],rows[j]];
    }
    const distance=([x,y],[a,b])=>Math.hypot(x-a,y-b);
    const centres=groups.map(g=>{
      if(t===2)return g[(g.length-1)/2];
      const sums=g.map(p=>g.reduce((s,q)=>s+distance(p,q),0));
      const min=Math.min(...sums);
      if(sums.filter(v=>Math.abs(v-min)<1e-7).length!==1)throw Error('Ambiguous medoid');
      return g[sums.indexOf(min)];
    });
    const dec=x=>(x/100).toFixed(2).replace('.',',');
    const source=txt(27,rows.map(([x,y,m,v])=>[dec(x),dec(y),...(t===2?[m,v]:[])].join(' ')));
    const axis=t===0?'x':'y';
    const counts=groups.map(g=>g.length);
    const base=`В файле ${rows.length} строк без заголовка. В каждой строке через пробел даны координаты x, y с десятичной запятой${t===2?', затем целые масса m и скорость v':''}.`;
    const prompt=t===2?[base,
      `Энергия частицы E = mv² / 2. Отсортируй частицы по энергии и разрежь ряд в местах наибольших скачков энергии между соседями. Число разрезов — ${n-1}. Центр группы — частица с минимальной суммой модулей разностей энергий до всех частиц группы.`,
      'Для каждого центра найди евклидовы расстояния до остальных частиц своей группы на плоскости.']:
      [base, (t===1?'Удали помехи с x > 20. ':'')+
       `Число скоплений точек на плоскости — ${n}. При сортировке по ${axis} соседние значения внутри одного скопления отличаются не более чем на 3, а на границе разных скоплений — более чем на 3.`,
       'Центр скопления — одна из его точек с наименьшей суммой евклидовых расстояний до всех его точек. Для каждого скопления центр единственный.'];
    const lo=centres[0],hi=centres[n-1];
    const radii=groups.map((g,j)=>Math.max(...g.map(p=>distance(p,centres[j]))));
    const answer=t===0?[0,1].map(k=>Math.floor(centres.reduce((s,c)=>s+c[k],0)*100/n)):
      t===1?[Math.floor(100*distance(lo,hi)),groups[n-1].filter(p=>distance(p,hi)<=100).length]:
        [Math.floor(100*Math.max(...radii)),Math.floor(100*Math.min(...radii))];
    return {
      source,prompt,answer,
      columns:[['X','Y'],['Расстояние','Количество'],['Максимум','Минимум']][t],
      question:['Найди средние арифметические координат всех центров. Сначала запиши целую часть средней абсциссы, умноженной на 10 000, затем так же обработай среднюю ординату. Не округляй средние до умножения.',
        'Укажи целую часть расстояния между центрами нижнего и верхнего скоплений после умножения на 10 000. Затем укажи число точек верхнего скопления на расстоянии не более 1 от его центра, включая центр.',
        'Радиус группы — наибольшее из найденных для неё расстояний. Запиши сначала максимальный, затем минимальный радиус среди групп. Каждый радиус умножь на 10 000 и отбрось дробную часть.'][t],
      hint:t===2?'Упорядочи энергии. Сумму абсолютных отклонений минимизирует медиана. Для радиусов нужны координаты, а не энергия.':
        'Построй точечную диаграмму. Для поиска центра сравни суммы расстояний от каждой точки до остальных. Средняя точка может не входить в скопление.',
      steps:[`После сортировки и разбиения размеры групп — ${counts.join(', ')}. Для точности храним координаты в сотых долях единицы.`,
        (t===2?'В каждой группе нечётное число различных энергий. Берём среднюю по порядку частицу.':'Перебираем точки своей группы и находим минимум суммы расстояний.')+
          ` Центры — ${centres.map(([x,y])=>`(${dec(x)}; ${dec(y)})`).join(', ')}.`,
        ['Суммы координат в сотых умножаем на 100 и делим на число центров нацело.',
         'Для расстояния в сотых множитель равен 100. Единичный радиус в том же масштабе равен 100.',
         'Для каждого центра находим максимальное расстояние внутри группы. В сотых долях единицы остаётся умножить на 100 и взять целую часть.'][t]+
         ` Получаем ${answer.join(' и ')}.`],
      code:`from math import dist, isqrt
a = []
with open('27.txt') as f:
    for line in f:
        v = line.replace(',', '.').split()
        x,y = [round(float(c)*100) for c in v[:2]]
${t===2?`        m,s = map(int,v[2:])
        a.append((m*s*s, (x,y)))`:t===1?`        if x <= 2000:
            a.append((y,(x,y)))`:`        a.append((x,(x,y)))`}

a.sort()
${t===2?`gaps = [(a[j][0]-a[j-1][0],j)
        for j in range(1,len(a))]
cuts = sorted(j for _,j in sorted(gaps)[-${n-1}:])`:`cuts = [j for j in range(1,len(a))
        if a[j][0]-a[j-1][0] > 300]`}
groups = [[p for _,p in a[l:r]]
          for l,r in zip([0]+cuts,cuts+[len(a)])]
${t===2?`c = [g[len(g)//2] for g in groups]`:`def centre(g):
    def score(p):
        return sum(dist(p,q) for q in g)
    return min(g, key=score)
c = [centre(g) for g in groups]`}
${t===0?`print(*(sum(v)*100//len(c) for v in zip(*c)))`:`
def sq(p,q):
    return (p[0]-q[0])**2 + (p[1]-q[1])**2

${t===1?`print(isqrt(10000*sq(c[0],c[-1])),
      sum(sq(p,c[-1])<=10000 for p in groups[-1]))`:`r = [max(sq(p,q) for q in g)
     for p,g in zip(c,groups)]
print(isqrt(10000*max(r)), isqrt(10000*min(r)))`}`}`
    };
  }

  function journal(i) {
    const source=documentTask(1,i+20).source;
    const a=['маяк','свет','лес'][i%3], b=['лес','маяк','свет'][i%3];
    const lines=source.text.split('\n');
    const matches=[];
    lines.forEach((line,j)=>{
      const words=line.toLowerCase().split(/[^а-яё]+/u);
      if(words.includes(a) && words.includes(b))matches.push(j+1);
    });
    return {source,prompt:[`В файле судовой журнал из ${lines.length} записей. Каждая запись занимает один абзац. Найди записи, где есть и «${a}», и «${b}» как отдельные слова, независимо от регистра и порядка.`,
      'Слово — максимальная непрерывная последовательность русских букв. Абзац с несколькими совпадениями учитывается один раз.'],
      question:'Сколько записей удовлетворяют условию?',answer:[matches.length],
      hint:'Найди целые слова по отдельности и сравни номера записей. Нужны номера, попавшие в оба списка.',
      steps:[`Включаем поиск целых слов без учёта регистра. Выписываем номера записей со словом «${a}».`,
        `При поиске слова «${b}» оставляем только номера из первого списка. Первое совпадение — запись ${matches[0]}.`,
        `Подходящие записи — ${matches.join(', ')}. Их количество — ${matches.length}.`],
      code:`from zipfile import ZipFile
from xml.etree import ElementTree as ET
import re
with ZipFile('10.odt') as z:
    doc = ET.fromstring(z.read('content.xml'))
count = 0
for p in doc.iterfind('.//{*}p'):
    s = ''.join(p.itertext()).lower()
    words = set(re.findall('[а-яё]+', s))
    if {'${a}', '${b}'} <= words:
        count += 1
print(count)`};
  }

  function windowTask(i) {
    const rand=random(24,3,i), n=52000+509*i, k=17+i, m=8+i%7;
    const s=seq(n,()=>'ABCDE'[rand(5)]).join('');
    let start=0,best=0,left=0,ab=0,cd=0;
    for(let r=1;r<n;r++){
      const pair=s.slice(r-1,r+1);
      ab+=Number(pair==='AB');
      cd+=Number(pair==='CD');
      while(ab>k){
        ab-=Number(s.startsWith('AB',left));
        cd-=Number(s.startsWith('CD',left++));
      }
      if(cd>=m && r-left+1>best){start=left;best=r-left+1}
    }
    return {source:txt(24,[s]),prompt:[`В файле одна строка из ${n} букв A, B, C, D, E. Конечный перевод строки учитывать не нужно.`,
      `В непрерывном фрагменте должно быть не более ${k} пар AB и не менее ${m} пар CD. Считай только пары, обе буквы которых входят во фрагмент.`],
      question:'Какова максимальная длина подходящего фрагмента?',answer:[best],
      hint:'Сдвигай левую границу, когда пар AB слишком много. При нехватке CD расширь фрагмент вправо.',
      steps:[`При добавлении символа проверяем новую пару на правом краю. Если AB больше ${k}, удаляем символы слева до выполнения верхней границы.`,
        `Теперь это самый длинный фрагмент с данным правым концом и допустимым числом AB. Если CD меньше ${m}, более короткий фрагмент тоже не подойдёт.`,
        `Один из оптимальных отрезков при нумерации с единицы — от ${start+1} до ${start+best}. Длина — ${best}.`],
      code:`from collections import deque
with open('24.txt') as f:
    s = f.readline().strip()
a, c = deque(), deque()
left = ans = 0
for j in range(len(s)-1):
    pair = s[j:j+2]
    if pair == 'AB':
        a.append(j)
    if pair == 'CD':
        c.append(j)
    if len(a) > ${k}:
        left = a.popleft()+1
    while c and c[0] < left:
        c.popleft()
    if len(c) >= ${m}:
        ans = max(ans, j+2-left)
print(ans)`};
  }

  function meetings(i) {
    const rand=random(26,3,i), n=1600+35*i,gap=2+i%9;
    const rows=seq(n,()=>{const start=rand(1351);return [start,start+8+rand(82)]});
    const chosen=[];
    let next=0;
    for(const [s,e] of [...rows].sort((a,b)=>a[1]-b[1] || a[0]-b[0])){
      if(s<next)continue;
      chosen.push([s,e]); next=e+gap;
    }
    const threshold=chosen.at(-2)[1]+gap;
    const last=Math.max(...rows.filter(r=>r[0]>=threshold).map(r=>r[0]));
    return {source:txt(26,[n,...rows.map(r=>r.join(' '))]),columns:['Встреч','Начало'],
      prompt:[`В первой строке файла указано число заявок на переговорную — ${n}. Ниже в каждой строке через пробел записаны начало и конец одной встречи в минутах от начала суток.`,
        `Встречи проходят целиком и не пересекаются. Между концом одной и началом следующей нужно не менее ${gap} минут. Порядок строк произвольный.`],
      question:'Запиши максимальное количество встреч и самое позднее возможное время начала последней встречи при таком количестве.',
      answer:[chosen.length,last],hint:'Сначала получи самое раннее окончание предпоследней встречи. Для последней отдельно максимизируй время начала.',
      steps:[`Сортируем заявки по окончанию. Первая выбранная встреча идёт с ${chosen[0][0]} до ${chosen[0][1]}. Более позднее окончание не оставит больше места для остальных.`,
        `Каждый раз пропускаем неподходящие заявки. Выбираем ${chosen.length} встреч. После предпоследней свободное время с учётом перерыва начинается в ${threshold}.`,
        `Среди заявок со стартом не раньше ${threshold} выбираем самую позднюю. Она начинается в ${last}.`],
      code:`with open('26.txt') as f:
    n = int(f.readline())
    rows = [tuple(map(int,line.split())) for line in f]
end = [0]
for s,e in sorted(rows, key=lambda row: row[1]):
    if s >= end[-1]:
        end.append(e+${gap})
print(len(end)-1, max(s for s,e in rows if s >= end[-2]))`};
  }

  function cityBlocks(i) {
    const rand=random(27,3,i), n=3+i%2;
    const groups=seq(n,j=>seq(91+2*i+8*j,k=>[100+800*j+k+rand(75), 150+rand(360)]));
    const rows=groups.flat();
    for(let j=rows.length-1;j>0;j--){
      const k=rand(j+1);
      [rows[j],rows[k]]=[rows[k],rows[j]];
    }
    const med=a=>a.sort((a,b)=>a-b)[(a.length-1)/2];
    const centres=groups.map(g=>[0,1].map(axis=>med(g.map(p=>p[axis]))));
    const answer=[0,1].map(k=>Math.floor(centres.reduce((s,c)=>s+c[k],0)*100/n));
    const dec=x=>(x/100).toFixed(2).replace('.',',');
    return {source:txt(27,rows.map(r=>r.map(dec).join(' '))),columns:['X','Y'],
      prompt:[`В файле ${rows.length} строк без заголовка. В каждой через пробел записаны координаты x и y с десятичной запятой. После сортировки по x разрыв больше 3 отделяет один район от следующего. Всего районов ${n}.`,
        'Расстояние между точками равно |x₁ − x₂| + |y₁ − y₂|. Центр района — точка плоскости, для которой сумма таких расстояний до точек района минимальна. Центр может отсутствовать в файле. В каждом районе нечётное число точек.'],
      question:'Найди средние координаты центров. Умножь каждую среднюю на 10 000 и отбрось дробную часть. Запиши сначала результат для x, затем для y.',
      answer,hint:'Сумма расстояний разделяется на две независимые суммы. Сумма модулей отклонений минимальна на медиане.',
      steps:[`После разделения по разрывам получаем группы размеров ${groups.map(g=>g.length).join(', ')}.`,
        `Для каждой оси отдельно берём среднее по порядку число. Любой сдвиг от него увеличивает сумму отклонений. Центры — ${centres.map(r=>'('+r.map(dec).join('; ')+')').join(', ')}.`,
        `Координаты в сотых суммируем, умножаем на 100 и делим на ${n} нацело. Получаем ${answer.join(' и ')}.`],
      code:`from statistics import median
with open('27.txt') as f:
    points = sorted(tuple(int(v.replace(',', '')) for v in line.split()) for line in f)
groups = [[]]
for x,y in points:
    if groups[-1] and x-groups[-1][-1][0] > 300:
        groups.append([])
    groups[-1].append((x,y))
centres = [tuple(map(median,zip(*g))) for g in groups]
print(*(sum(axis)*100//len(groups) for axis in zip(*centres)))`};
  }


  function squares(i){
    const rand=random(17,3,i), tail=12+i;
    const a=seq(5000+i*13,()=>rand(19999)-9999);
    a[rand(a.length)]=7000+tail;
    const four=x=>Math.abs(x)>=1000;
    const mx=Math.max(...a.filter(x=>four(x)&&Math.abs(x)%100===tail));
    const sums=[];
    for(let j=1;j<a.length;j++){
      const x=a[j-1], y=a[j];
      if(four(x)!==four(y) && x*x+y*y<=mx*mx)sums.push(x+y);
    }
    const best=Math.max(...sums);
    return {source:txt(17,a),columns:['Количество','Макс. сумма'],signed:true,
      prompt:[`В файле ${a.length} целых чисел от −9999 до 9999, по одному в строке. M — наибольшее четырёхзначное число последовательности, запись модуля которого оканчивается на ${tail}. Знак при подсчёте цифр не учитывается.`,
        'В паре соседних чисел ровно одно должно быть четырёхзначным. Сумма квадратов обоих чисел не превышает M². Пары могут пересекаться.'],
      question:'Укажи количество таких пар и наибольшую сумму самих чисел в паре.',answer:[sums.length,best],
      hint:'Применяй модуль для проверки цифр. Сравнивай и складывай числа с исходными знаками.',
      steps:[`Среди четырёхзначных с окончанием ${tail} максимум M = ${mx}. Значит, порог равен ${mx*mx}.`,
        'Условие «ровно одно» означает, что результаты двух проверок на четырёхзначность различаются.',
        `Проверяем ${a.length-1} соседних пар. Квадраты нужны только для отбора. Для ${sums.length} подходящих пар считаем обычные суммы, максимум — ${best}.`],
      code:`with open('17.txt') as f:
    a = [int(x) for x in f]
mx = max(x for x in a if 1000 <= abs(x) <= 9999 and abs(x)%100 == ${tail})
otv = []
for i in range(len(a)-1):
    x, y = a[i:i+2]
    if (1000 <= abs(x) <= 9999) + (1000 <= abs(y) <= 9999) == 1:
        if x**2 + y**2 <= mx**2:
            otv.append(x+y)
print(len(otv), max(otv))`};
  }

  function boundary(i){
    const rand=random(24,3,i), k=12+i;
    const s=seq(24000+31*i,()=>'ABCDE'[rand(5)]).join('');
    const cuts=[0];
    for(let j=1;j<s.length;j++)if(s[j-1]==='B' && s[j]==='C')cuts.push(j);
    cuts.push(s.length);
    let best=0, start=0;
    for(let j=k+1;j<cuts.length;j++){
      const n=cuts[j]-cuts[j-k-1];
      if(n>best){best=n; start=cuts[j-k-1];}
    }
    return {source:txt(24,[s]),prompt:[`В файле одна строка из ${s.length} латинских букв A, B, C, D и E. Перевод строки в конце не учитывай.`],
      question:`Найди максимальную длину непрерывного фрагмента, в котором сочетание BC встречается ровно ${k} раз.`,answer:[best],
      hint:'Вставь разделитель между B и C в каждом вхождении. Ни одну букву удалять не нужно.',
      steps:[`Получаем ${cuts.length-1} частей. Внутри каждой нет BC, а каждая граница даёт одно вхождение.`,
        `Поэтому объединяем ${k+1} соседних частей. Укоротив крайнюю часть, увеличить длину нельзя.`,
        `Один из лучших фрагментов занимает позиции от ${start+1} до ${start+best} включительно при нумерации с 1. Длина равна ${best}.`],
      code:`with open('24.txt') as f:
    s = f.readline().strip()
a = s.replace('BC', 'B C').split()
k = ${k}
print(max(sum(map(len, a[i:i+k+1])) for i in range(len(a)-k)))`};
  }

  return [
    {number:3,title:'Базы данных',types:['Продажи','Выручка','Остаток на складе'],build:variants(database)},
    {number:9,title:'Электронные таблицы',types:['Повтор и средние','Отбор строк','Две пары чисел'],build:variants(spreadsheet)},
    {number:10,title:'Поиск в тексте',types:['Слово целиком','Точный регистр','Часть слова'],build:variants(documentTask),extension:[1,'Два слова в абзаце',journal]},
    {number:17,fresh:{2:['Пары и сумма квадратов',squares]},title:'Последовательности',types:['Соседние пары','Тройки и порог','Размах тройки'],build:variants(sequence)},
    {number:18,title:'Робот',types:['Суммы на поле','Препятствия','Диагональный ход'],build:variants(robot)},
    {number:22,title:'Процессы',types:['Общее время','Пик загрузки','Время под нагрузкой'],build:variants(processes)},
    {number:24,fresh:{0:['Разбиение по сочетаниям',boundary]},title:'Обработка строк',types:['Максимум с лимитом','Кратчайшая строка','Арифметические выражения'],build:variants(stringTask),extension:[2,'Два ограничения',windowTask]},
    {number:26,title:'Обработка данных',types:['Выбор файлов','Вложенные коробки','Журнал передач'],build:variants(processing),extension:[2,'Расписание встреч',meetings]},
    {number:27,title:'Кластеризация',types:['Центры на плоскости','Скопления и помехи','Энергия частиц'],build:variants(cluster),extension:[0,'Городские кварталы',cityBlocks]}
  ];
})();
if(typeof module !== 'undefined') module.exports=infoData;
