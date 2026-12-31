/* Additional self-contained tasks. The first 20 examples of each original family retain their IDs. */
const infoExtra = (() => {
  const range = n => Array.from({length:n}, (_, i) => i);
  const variants = fn => [0, 1, 2].map(t => i => fn(t, i));
  function order(n, rank) {
    const pool = range(n), result = [];
    while (pool.length) {
      const k = pool.length;
      result.push(pool.splice(rank % k, 1)[0]);
      rank = Math.floor(rank / k);
    }
    return result;
  }

  function roads(t, i) {
    const letters = 'ABCDEFG';
    const chords = [[[0,2],[0,3],[0,4]], [[0,2],[0,3],[3,5]], [[0,2],[2,4],[2,6]]][t];
    const graph = [...range(7).map(k => [k,(k + 1) % 7]), ...chords];
    const p = order(7, (392 + 199 * i + t * 791) % 5040);
    const weights = graph.map((_, k) => i<20 ? 4 + (17 * i + 7 * k + 3 * t) % 39 : 4 + (19*i + (i+3)*k + 5*t + k*k) % 83);
    const matrix = range(7).map(() => range(7).fill(0));
    graph.forEach(([a,b], k) => matrix[p[a]][p[b]] = matrix[p[b]][p[a]] = weights[k]);
    const a = i % 7, b = (a + 1) % 7, c = (a + 2) % 7;
    const edge = k => graph[k].map(x => letters[x]).join('');
    const f = weights[a], g = weights[b];
    const calc = [String(f), `${f} + ${g}`, `|${f} − ${g}|`][t];
    const answer = [f, f + g, Math.abs(f - g)][t];
    return {
      graph, table: [['П', ...range(7).map(k=>k+1)], ...matrix.map((r,k)=>[k+1,...r.map(v=>v || '·')])],
      prompt: [
        'На схеме показаны дороги между семью посёлками. В таблице эти же посёлки пронумерованы в другом порядке. Число в ячейке — длина прямой дороги в километрах, точка означает её отсутствие.',
        `Расстояния в обе стороны одинаковы.`
      ],
      question: [`Какова длина дороги ${edge(a)}?`,`Найди длину пути ${letters[a]} → ${letters[b]} → ${letters[c]}.`,
        `Найди модуль разности длин дорог ${edge(a)} и ${edge(b)}.`][t],
      answer:[answer],
      hint:'Сначала сопоставь вершины по числу соседей. Для одинаковых степеней сравни связи с уже найденными вершинами.',
      steps:[
        `На схеме степени вершин A–G равны ${range(7).map(k=>graph.filter(e=>e.includes(k)).length).join(', ')}. В таблице считаем числа в каждой строке без заголовка.`,
        `При проверке всех дорог и пустых ячеек подходит одно соответствие. ${p.map((v,k)=>letters[k]+' = '+(v+1)).join(', ')}.`,
        `Читаем таблицу по найденным номерам. Получаем ${calc} км. Ответ — ${answer}.`
      ],
      code:`from itertools import permutations
edges = ${JSON.stringify(graph)}
d = [
${matrix.map(row=>'    '+JSON.stringify(row)+',').join('\n')}
]
for p in permutations(range(7)):
    if all(d[p[u]][p[v]] for u,v in edges):
        x = d[p[${a}]][p[${b}]]
        y = d[p[${b}]][p[${c}]]
        print(${['x','x + y','abs(x - y)'][t]})
        break`
    };
  }

  function logic(t, i) {
    // The partial rows distinguish exactly one ordering, including every blank completion.
    const [formula, expr, val, rows] = [
      ['((x → y) ∧ (y → z)) ∨ (w ≡ x)', '(x <= y and y <= z) or (w == x)', 0, ['_101','1000','_010','1100']],
      ['((x ≡ y) ∨ z) ∧ (x → w) ∧ (y ∨ z)', '((x == y) or z) and (x <= w) and (y or z)', 1, ['_010','0011','0110','1011']],
      ['((x → y) ≡ (z ∨ w)) ∧ (z → x)', '((x <= y) == (z or w)) and (z <= x)', 0, ['0010','_011','0100','_111']]
    ][t];
    const p = order(4, (5*i + 7 + t) % 24);
    const fragment=i<20?rows:i>=64?[
      ['__01','1_00','1010','1100'],
      ['__10','_011','0110','1011'],
      ['001_','001_','0100','_111']
    ][t]:i>=40?[
      ['__01','_000','1010','1100'],
      ['__1_','0011','0110','1011'],
      ['001_','0_11','0100','_111']
    ][t]:[
      ['__01','1000','1010','1100'],
      ['___0','0011','0110','1011'],
      ['0010','_111','1__1','1_11']
    ][t];
    const data = order(4, i%24).map(j=>p.map(k=>fragment[j][k]).join(''));
    const word = p.map(k=>'xyzw'[k]).join('');
    return {
      table:[['1','2','3','4','F'], ...data.map(r=>[...r.replaceAll('_','?'),val])],
      prompt:[`F = ${formula}`, 'В таблице показаны разные строки, некоторые значения скрыты знаком ?. ∧ означает И, ∨ — ИЛИ, → — импликацию, ≡ — равенство значений. Каждая переменная занимает один столбец.'],
      question:'В каком порядке идут переменные? Запиши четыре латинские буквы подряд слева направо.',
      format:'letters', answer:[word],
      hint:'Получив строки с нужным F, проверь каждую перестановку четырёх букв. Знак ? подходит к любому биту.',
      steps:[
        `Перебираем 16 наборов x, y, z, w и оставляем строки с F = ${val}.`,
        'Для каждой перестановки проверяем совпадение всех известных ячеек. Одну полную строку нельзя использовать дважды.',
        `Единственное соответствие столбцов — ${p.map((k,j)=>(j+1)+' → '+'xyzw'[k]).join(', ')}. В ответ записываем ${word}.`
      ],
      code:`from itertools import product, permutations
table = ${JSON.stringify(data)}
good = []
for x,y,z,w in product((0,1), repeat=4):
    f = ${expr}
    if f == ${val}:
        good.append(f'{x}{y}{z}{w}')

def fits(row, bits, p):
    return all(a == '_' or a == bits[k]
               for a,k in zip(row,p))

for p in permutations(range(4)):
    if any(all(fits(r,b,p) for r,b in zip(table, a))
           for a in permutations(good,4)):
        print(''.join('xyzw'[k] for k in p))
        break`
    };
  }

  function codes(t, i) {
    const root = (i%2 ? '1' : '0');
    const other = root==='1'?'0':'1';
    const suffix = ((i<20?i:Math.floor(i/2)) % 4).toString(2).padStart(2, '0');
    const flip = s => s==='1'?'0':'1';
    const branch=i>=40?'1':'0';
    const key = (i<20?'':branch) + root + suffix;
    const known = [other, root+flip(suffix[0]), root+suffix[0]+flip(suffix[1])+'0', root+suffix[0]+flip(suffix[1])+'1'];
    const assignments = order(4, (i*7+3+Number(i>=64))%24).map(j=>known[j]);
    const letters=i<20?'АБВГ':'АБВГЖ';
    if(i>=20){
      assignments.push(flip(branch));
      for(let j=0;j<4;j++)assignments[j]=branch+assignments[j];
    }
    const symbols = Object.fromEntries(assignments.map((c,j)=>[letters[j],c]));
    const msg = (i<20?'':'Ж') + ['Д','А','Б','Д','В','Г','Д','А', ...(t===2?'ЕЕ':'')].join('') + range(3+i%6).map(k=>letters[(k+i)%4]).join('');
    const total = [...msg].reduce((s,ch)=>s+(symbols[ch]?.length ?? (key.length+Number(t===2))),0);
    return {
      table:[[...letters],[...assignments]],
      prompt:[`Для букв ${i<20?'':'Ж, '}${t===2?'А, Б, В, Г, Д, Е':'А, Б, В, Г, Д'} используют разные двоичные коды. Ни одно кодовое слово не может быть началом другого. Коды ${i<20?'первых четырёх букв':'букв А, Б, В, Г и Ж'} приведены в таблице.`,
        t===2?'Нужно добавить коды для Д и Е, сохранив условие Фано.':'Осталось выбрать код для Д.'],
      question: t===0?'Какое самое короткое кодовое слово можно дать букве Д? Сохрани начальные нули.':
        `Сколько бит потребуется как минимум для сообщения ${msg}?`,
      format:t===0?'bits':'integer',answer:[t===0?key:total],
      hint:'На дереве двоичных слов зачеркни выданные коды, их предков и все продолжения этих кодов.',
      steps:[
        i>=20?`Ветвь ${flip(branch)} занята буквой Ж. В ветви ${branch} остаётся свободным только поддерево с началом ${key}.`:`Ветвь ${other} занята целиком. В ветви ${root} свободным остаётся поддерево с началом ${key}.`,
        t===2?`Для двух новых букв разделяем эту ветвь. Подойдут ${key}0 и ${key}1, короче сделать ни один код нельзя.`:
          `Достаточно выдать код ${key}. ${i<20?'Все слова длины 1 или 2':'Все более короткие слова'} конфликтуют с уже выданными.`,
        t===0?`Ответ записываем как последовательность из ${key.length===3?'трёх':'четырёх'} битов — ${key}.`:
          `Складываем длины кодов всех вхождений букв сообщения. Получаем ${total} бит. Само дерево в размер сообщения не входит.`
      ],
      code:`from itertools import product
d = ${JSON.stringify(symbols)}
def free(s):
    return all(not (s.startswith(c) or c.startswith(s))
               for c in d.values())

s = next(''.join(bits) for n in range(1, 5)
         for bits in product('01', repeat=n)
         if free(''.join(bits)))
${t===0?'print(s)':(t===2?"d['Д'], d['Е'] = s+'0', s+'1'":"d['Д'] = s")+"\nprint(sum(len(d[c]) for c in '"+msg+"'))"}`
    };
  }

  function turtle(t,i) {
    const w=13+i, h=9+i%7, dx=3+i%5, dy=3+i%3, a=w-1, b=h+2;
    const both = t===1, border=t!==2;
    const x1 = both?dx:0, y1=both?dy:0, x2=both?w:w+dx-1, y2=both?h:h+dy+2;
    const grid=(x,y)=>(x+(border?1:-1))*(y+(border?1:-1));
    const answer = both?grid(w-dx,h-dy):t===0?grid(w,h)+grid(a,b)-grid(w-dx,h-dy):grid(w,h);
    return {
      prompt:[
        'Черепаха начинает в точке (0, 0), смотрит вправо, хвост опущен. Ось Y направлена вверх. Команда «Вперёд» перемещает вдоль текущего направления. С поднятым хвостом след не остаётся. Углы указаны в градусах.',
        `Повтори 2 [Вперёд ${w} Налево 90 Вперёд ${h} Налево 90]` + (t===2?'':
          `\nПоднять хвост\nВперёд ${dx} Налево 90 Вперёд ${dy} Направо 90\nОпустить хвост\nПовтори 2 [Вперёд ${a} Налево 90 Вперёд ${b} Налево 90]`)
      ],
      question:['Сколько точек с целыми координатами принадлежат хотя бы одному прямоугольнику, включая границы?',
        'Сколько точек с целыми координатами принадлежат одновременно обоим прямоугольникам, включая границы?',
        'Сколько точек с целыми координатами лежат строго внутри полученной фигуры?'][t],
      answer:[answer], hint:'Отрезок от 0 до n содержит n + 1 целую точку вместе с концами и n − 1 без них.',
      steps:[`Первая фигура занимает прямоугольник [0, ${w}] × [0, ${h}].`,
        t===2?`Исключаем крайние ряды и столбцы. Остаются ${w-1} значений x и ${h-1} значений y.`:
        `Вторая фигура начинается в (${dx}, ${dy}). В общей части x идёт от ${dx} до ${w}, y — от ${dy} до ${h}. Там ${grid(w-dx,h-dy)} точек.`,
        t===0?`Общую часть считаем один раз. ${grid(w,h)} + ${grid(a,b)} − ${grid(w-dx,h-dy)} = ${answer}.`:
        `Перемножаем количества допустимых координат. Получаем ${answer}.`],
      code:`count = 0
for x in range(${x1}, ${x2+1}):
    for y in range(${y1}, ${y2+1}):
${t===2?`        if 0 < x < ${w} and 0 < y < ${h}:`:`        a = x <= ${w} and y <= ${h}
        b = x >= ${dx} and y >= ${dy}
        if a ${both?'and':'or'} b:`}
            count += 1
print(count)`
    };
  }

  function words(t,i) {
    const vowels = 'АЕИОУ';
    if (t===0) {
      const alphabet=(i<20?'АБВГДЕ':'КЛМНОП').slice(0,4+i%3), n=5+i%2, k=1+Math.floor((i%20)/6);
      const special=alphabet[(i+2)%alphabet.length];
      const other=alphabet[(i+1)%alphabet.length];
      const choose=(a,b)=>b===0?1:choose(a-1,b-1)*a/b;
      const all=Math.round(choose(n,k))*(alphabet.length-1)**(n-k);
      const bad=Math.round(choose(n-1,k))*(alphabet.length-1)**(n-1-k);
      return {
        prompt:[`Из букв ${[...alphabet].join(', ')} составляют слова длины ${n}. Повторения разрешены. Буква ${special} должна встречаться ровно ${k} раз, а первая буква не может быть ${other}.`],
        question:'Сколько существует таких слов?', answer:[all-bad],
        hint:'Сначала посчитай слова с заданным числом специальных букв, затем исключи запрещённые начала.',
        steps:[`Выбираем ${k} позиций из ${n}. В каждой из оставшихся позиций доступно ${alphabet.length-1} букв. Получаем ${all} слов.`,
          `Закрепим ${other} в начале. Для оставшихся ${n-1} мест повторяем расчёт и получаем ${bad} запрещённых слов.`,
          `Подходит ${all} − ${bad} = ${all-bad} слов.`],
        code:`from itertools import product
ans = 0
for w in product('${alphabet}', repeat=${n}):
    if w[0] != '${other}' and w.count('${special}') == ${k}:
        ans += 1
print(ans)`
      };
    }
    if (t===1) {
      const letters='АБВГДЕИКЛМНОПРСТУФХЦЧШ';
      const alphabet=letters.slice(i%11,i%11+5+i%2);
      const radix=alphabet.length;
      const rank=i<20?372+137*i:181+119*(i-20);
      const digits=rank.toString(radix).padStart(5,'0');
      const word=[...digits].map(x=>alphabet[+x]).join('');
      return {
        prompt:[`Все пятибуквенные слова из букв ${[...alphabet].join(', ')} записаны в алфавитном порядке. Буквы разрешено повторять. Первое слово ${alphabet[0].repeat(5)} имеет номер 1.`],
        question:`Под каким номером записано слово ${word}?`, answer:[rank+1],
        hint:'Посчитай, сколько слов предшествуют данному, нумеруя сами буквы от нуля.',
        steps:[`Заменим буквы номерами от 0 до ${radix-1}. Слово ${word} кодируется цифрами ${digits}.`,
          `Считаем это число в системе с основанием ${radix}. До слова идут ${rank} записей.`,
          `Нумерация начинается с единицы, поэтому ответ равен ${rank+1}.`],
        code:`from itertools import product
for i,w in enumerate(product('${alphabet}', repeat=5), 1):
    if ''.join(w) == '${word}':
        print(i)
        break`
      };
    }
    const consonants='БВГДЖЗКЛМНПРСТФХЦЧШЩ';
    const letters = consonants.slice(i,i+1)+vowels[i%5]+consonants[(i+3)%20]+vowels[(i+2)%5]+consonants[(i+4)%20]+(i%2?consonants[(i+8)%20]:vowels[(i+3)%5]);
    const v=[...letters].filter(c=>vowels.includes(c)).length, c=6-v;
    const fact=n=>n?n*fact(n-1):1;
    const answer=fact(c)*fact(c+1)/fact(c+1-v);
    return {
      prompt:[`В слове ${letters} все буквы различны. Переставляют все шесть букв так, чтобы никакие две гласные не стояли рядом. Гласные в этом задании — А, Е, И, О, У.`],
      question:'Сколько разных перестановок удовлетворяют условию?',answer:[answer],
      hint:'Расставь согласные и посмотри, сколько мест для гласных остаётся между ними и по краям.',
      steps:[`Есть ${c} согласных и ${v} гласных. Согласные расставляем ${fact(c)} способами.`,
        `В ${c+1} промежутков помещаем ${v} разных гласных без повторного использования промежутка. Получаем ${answer/fact(c)} способов.`,
        `Умножаем на число порядков согласных. Ответ — ${answer}.`],
      code:`from itertools import permutations
v = 'АЕИОУ'
count = 0
for w in permutations('${letters}'):
    if not any(a in v and b in v
               for a,b in zip(w, w[1:])):
        count += 1
print(count)`
    };
  }

  function storage(t,i) {
    const length=41+5*i, alphabet=150+i*83, extra=7+i%9, count=1450+137*i;
    const bits=Math.ceil(Math.log2(alphabet)), size=Math.ceil(length*bits/8);
    const budget=Math.ceil((size+extra)*count/1024);
    const per=Math.floor(budget*1024/count)-extra;
    const cap=Math.floor(per*8/length);
    return {
      prompt:[
        `В каталоге ${count} изделий. Для каждого хранят код и ещё ${extra} байт служебных сведений. Все символы кода занимают одинаковое минимальное целое число бит. Каждый код отдельно округляют вверх до целого числа байт.`,
        [`Длина кода — ${length} символов, алфавит содержит ${alphabet} знаков.`,
         `Длина кода — ${length} символов. Весь каталог занимает не более ${budget} Кбайт.`,
         `В алфавите ${alphabet} знаков. На каталог выделили ${budget} Кбайт. У всех кодов одна длина.`][t]+' В 1 Кбайте 1024 байта.'
      ],
      question:['Сколько целых Кбайт нужно выделить для каталога? Округли вверх.',
        'Какое наибольшее количество символов может быть в алфавите?',
        'Чему равна максимальная длина одного кода в символах?'][t],
      answer:[[budget,2**cap,Math.floor(per*8/bits)][t]],
      hint:'Округляй до байта размер одного кода целиком. Служебные сведения уже измерены в байтах.',
      steps:t===0?[`Для ${alphabet} знаков нужно ${bits} бит на символ, так как 2^${bits-1} < ${alphabet} ≤ 2^${bits}.`,
        `Один код занимает ${length*bits} бит, или ${size} полных байт с учётом округления.`,
        `Всего нужно (${size} + ${extra}) × ${count} байт. Делим на 1024 и округляем вверх до ${budget} Кбайт.`]:
        [`На запись приходится не более ${per+extra} байт. Вычитаем ${extra} служебных байт и получаем ${per} байт на код.`,
         t===1?`На каждый из ${length} символов приходится не более ${cap} целых бит.`:`На один знак из ${alphabet} нужно ${bits} бит.`,
         t===1?`Можно различить 2^${cap} = ${2**cap} знаков.`:`Делим ${per*8} на ${bits} и отбрасываем остаток. Получаем ${Math.floor(per*8/bits)} символов.`],
      code:t===0?`bits = (${alphabet} - 1).bit_length()
size = (${length} * bits + 7) // 8
total = (size + ${extra}) * ${count}
print((total + 1023) // 1024)`:
        `size = ${budget} * 1024 // ${count} - ${extra}
${t===1?`bits = size * 8 // ${length}
print(2 ** bits)`:`bits = (${alphabet} - 1).bit_length()
print(size * 8 // bits)`}`
    };
  }

  function machine(t,i) {
    const a=114+9*i, b=61+3*i, blocks=3+i;
    const n=t===2?blocks*(a+b)+a:1201+67*i;
    const rules=[
      [['q0','1 R q1','0 R q1','□ S !'],['q1','0 R q0','1 R q0','□ S !']],
      [['q0','1 R q0','0 R q0','□ L q1'],['q1','1 S !','1 L q1','□ S !']],
      [['q0','0 R q0','1 R q1','□ S !'],['q1','1 R q0','0 R q1','□ S !']]
    ][t];
    const tape=[`сначала ${a} нулей, затем ${n-a} единиц`,`сначала ${n-b} единиц, затем ${b} нулей`,`${blocks} раз повторяется блок из ${a} единиц и ${b} нулей, за последним блоком стоят ещё ${a} единиц`][t];
    const result=[Math.ceil(a/2)+Math.floor(n/2)-Math.floor(a/2), b+1, 2*blocks+1][t];
    const init=[`'0'*${a} + '1'*${n-a}`,`'1'*${n-b} + '0'*${b}`,`('1'*${a} + '0'*${b})*${blocks} + '1'*${a}`][t];
    return {
      table:[['MT','0','1','□'],...rules],
      prompt:[`На ленте машины Тьюринга подряд записаны ${n} цифр — ${tape}. Остальные ячейки пусты (□). Головка стоит на первой цифре слева. Начальное состояние — q0.`,
        'Строка таблицы задаёт текущее состояние, столбец — прочитанный символ. Команду выполняют слева направо. Сначала записывают новый символ, затем перемещают головку и переходят в указанное состояние. R — вправо, L — влево, S — остаться на месте, ! — остановка.'],
      question:'Сколько единиц будет на ленте после остановки?',answer:[result],
      hint:['Определи, какие позиции машина изменяет, если начинать нумерацию с 1.','Проследи за лентой до первого шага влево. Как далеко вернётся головка?','Состояние хранит информацию о предыдущем прочитанном бите. Когда машина пишет единицу?'][t],
      steps:[
        ['В q0 машина меняет бит на противоположный, в q1 сохраняет. Значит, инвертируются только нечётные места.',
         `В начале возникнет ${Math.ceil(a/2)} единиц. В исходном блоке единиц останется ${Math.floor(n/2)-Math.floor(a/2)} позиций с чётным номером.`],
        ['При движении вправо машина инвертирует каждый бит. На первой пустой ячейке она поворачивает.',
         `В конце уже есть ${b} единиц. Машина проходит их влево, заменяет ближайший ноль на единицу и останавливается.`],
        ['В q0 предыдущий исходный символ считается нулём. В q1 он равен единице. Записанный символ равен единице при смене бита.',
         `Единица получится в самом начале и при каждом переходе между сериями. В каждом из ${blocks} блоков есть переход к нулям и затем обратно к единицам.`]
      ][t].concat(`Итоговое количество единиц — ${result}.`),
      code:`s = list('□' + ${init} + '□')
rules = {
${rules.map(([q,...row])=>`    '${q}': ${JSON.stringify(row)},`).join('\n')}
}
p, q = 1, 'q0'
while q != '!':
    j = '01□'.index(s[p])
    s[p], move, q = rules[q][j].split()
    p += {'L':-1, 'S':0, 'R':1}[move]
print(s.count('1'))`
    };
  }

  function parameter(t,i) {
    if (t===0) {
      const a=21+2*i, b=9+i, c=3+i%4;
      const ans=Math.floor(a/c)+b;
      return {
        prompt:['Дано логическое выражение для целых неотрицательных x и y. Знак ∨ означает ИЛИ.',
          `(${c}x > ${a}) ∨ (y > ${b}) ∨ (x + y ≤ A)`],
        question:'Найди наименьшее целое неотрицательное A, при котором выражение истинно для любых x и y.',answer:[ans],
        hint:'Первые два условия должны быть одновременно ложны. Только тогда возникает ограничение на A.',
        steps:[`Достаточно рассмотреть x ≤ ${Math.floor(a/c)} и y ≤ ${b}. Вне этих границ уже выполнено хотя бы одно из первых двух условий.`,
          `Максимум x + y достигается в правом верхнем углу области и равен ${ans}.`,
          `Значение A = ${ans} подходит. При меньшем A в этом углу выражение ложно.`],
        code:`print(max(x+y for x in range(${a+1})
          for y in range(${b+1})
          if ${c}*x <= ${a} and y <= ${b}))`
      };
    }
    if (t===1) {
      const a=12+3*i,b=16+2*i, d=range(Math.min(a,b)).map(k=>k+1).filter(x=>a%x===0&&b%x===0).pop();
      const ans=a*b/d;
      return {
        prompt:['ДЕЛ(x, n) означает, что x делится на n без остатка. ∧ — И, → — импликация.',
          `(ДЕЛ(x, ${a}) ∧ ДЕЛ(x, ${b})) → ДЕЛ(x, A)`],
        question:'При каком наибольшем натуральном A формула верна для любого натурального x?',answer:[ans],
        hint:'Какое минимальное натуральное x делает обе части условия слева истинными?',
        steps:[`Любое общее кратное ${a} и ${b} должно делиться на A.`,
          `НОД равен ${d}, поэтому наименьшее общее кратное равно ${a} × ${b} / ${d} = ${ans}.`,
          `НОК делит все общие кратные. Большее A уже не делит само число ${ans}.`],
        code:`from math import gcd
a, b = ${a}, ${b}
print(a*b // gcd(a,b))`
      };
    }
    const a=91+7*i, b=26+i*5, ans=a & ~b;
    return {
      prompt:['Операция & выполняет поразрядную конъюнкцию. → означает импликацию, ∧ — логическое И.',
        `((x & ${a} ≠ 0) ∧ (x & ${b} = 0)) → (x & A ≠ 0)`],
      question:'При каком наименьшем целом неотрицательном A выражение истинно для любого целого неотрицательного x?',answer:[ans],
      hint:'Проверь значения x с единственным единичным битом. Какие биты обязан иметь A?',
      steps:[`Записываем маски в двоичной системе. Получаем ${a.toString(2)} и ${b.toString(2)}.`,
        'Каждый разряд, в котором первая маска содержит 1, а вторая 0, должен быть в A. Иначе число с единственной единицей в нём опровергнет формулу.',
        `Этих разрядов достаточно. Берём ${ans.toString(2)} в двоичной системе, это ${ans} в десятичной.`],
      code:`for a in range(${a<256?256:a<512?512:1024}):
    if all(not (x & ${a} and not x & ${b})
           or x & a for x in range(${a<256?256:a<512?512:1024})):
        print(a)
        break`
    };
  }

  function programs(t,i) {
    const small=2+i%4, mid=12+i, stop=mid+11+i%6, skip=mid-3;
    const inc=t===1?-1:1;
    const [start,end]=t===1?[stop,small]:[small,stop];
    const moves = [x=>[x+1,x+3,x*2], x=>[x-1,x-3,Math.floor(x/2)], x=>[x+1,x*2,x*3]][t];
    const instructions=['прибавить 1, прибавить 3 или умножить на 2','вычесть 1, вычесть 3 или разделить на 2 с округлением вниз','прибавить 1, умножить на 2 или умножить на 3'][t];
    function count(a,b) {
      const counts = {[a]:1};
      for(let x=a; x!==b; x+=inc) {
        if(!counts[x])continue;
        for(const y of moves(x))if(y!==skip && (b-y)*inc>=0)
          counts[y]=(counts[y]||0)+counts[x];
      }
      return counts[b]||0;
    }
    const left=count(start,mid), right=count(mid,end);
    return {
      prompt:[`Исполнитель может ${instructions}. Каждая команда действует на текущее целое число. Программы различаются последовательностью команд.`,
        `Начальное число равно ${start}, конечное — ${end}. В ходе вычислений обязательно должно встретиться число ${mid} и ни разу не должно встретиться ${skip}.`],
      question:'Сколько разных программ удовлетворяют условиям?',answer:[left*right],
      hint:'Обязательная точка разбивает путь на два независимых участка. Считать можно и с конца.',
      steps:[`Считаем пути от ${start} до ${mid}. Запрещённой точке назначаем ноль путей, конечной — один. Для остальных чисел складываем результаты возможных ходов. Получаем ${left}.`,
        `Тем же способом для участка от ${mid} до ${end} получаем ${right}.`,
        `Каждое начало сочетается с каждым продолжением. Итог — ${left} × ${right} = ${left*right}.`],
      code:`from functools import lru_cache
@lru_cache(None)
def f(x, y):
    if x ${t===1?'<':'>'} y or x == ${skip}:
        return 0
    if x == y:
        return 1
    moves = ${['x+1, x+3, x*2','x-1, x-3, x//2','x+1, x*2, x*3'][t]}
    return sum(f(z, y) for z in moves)

print(f(${start}, ${mid}) * f(${mid}, ${end}))`
    };
  }

  function divisors(t,i) {
    const start=210000+3461*i, div=113+10*i, last=(3*i+1)%10;
    const pattern=`${1+i%7}?${i%10}*${last}`;
    const answer=[];
    if(t===0) {
      const re=new RegExp('^'+pattern.replace('?', '.').replace('*','.*')+'$');
      for(let n=div; answer.length<10 && n<=1e8; n+=div)
        if(re.test(n))answer.push(n,n/div);
    } else {
      for(let n=start+1; answer.length<10; n++) {
        const ds=[];
        for(let k=2;k*k<=n;k++)if(n%k===0){
          ds.push(k);
          if(k*k!==n)ds.push(n/k);
        }
        if(!ds.length)continue;
        const m=Math.min(...ds)+Math.max(...ds);
        if(t===1 && ds.length>=2 && m%10===last)answer.push(n,m);
        if(t===2 && ds.length===4 && Math.max(...ds)%2===1)answer.push(n,Math.max(...ds));
      }
    }
    const code=t===0?`from fnmatch import fnmatchcase
found = 0
for n in range(${div}, 10**8+1, ${div}):
    if fnmatchcase(str(n), '${pattern}'):
        print(n, n // ${div})
        found += 1
        if found == 5:
            break`:`from math import isqrt
n, found = ${start}, 0
while found < 5:
    n += 1
    d = set()
    for k in range(2, isqrt(n)+1):
        if n % k == 0:
            d.update((k, n//k))
${t===1?`    if len(d) >= 2:
        m = min(d) + max(d)
        if m % 10 == ${last}:
            print(n,m)
            found += 1`:`    if len(d) == 4 and max(d) % 2:
        print(n, max(d))
        found += 1`}`;
    return {
      prompt:t===0?[`В десятичной маске «?» заменяет ровно одну цифру, «*» — любую последовательность цифр, в том числе пустую. Рассматриваются натуральные числа без ведущих нулей до 10^8 включительно.`,
        `Нужны числа, соответствующие маске ${pattern} и кратные ${div}.`]:
        [`Рассматривают целые числа, строго большие ${start}. Делителями здесь называются все положительные делители, кроме единицы и самого числа.`,
         t===1?`Для числа с хотя бы двумя разными такими делителями M — сумма наименьшего и наибольшего из них. Нужны числа, у которых M оканчивается на ${last}.`:
          'Нужны числа, у которых ровно четыре разных таких делителя и наибольший из них нечётен.'],
      question:`Запиши пять наименьших подходящих чисел по возрастанию. Справа от каждого запиши ${['частное от его деления на '+div,'значение M','его наибольший нетривиальный делитель'][t]}.`,
      columns:['Число',['Частное','M','Делитель'][t]], answer,
      hint:t===0?'Перебирай кратные с нужным шагом. Шаблоны функции fnmatchcase используют те же символы.':'Ищи делители парами до квадратного корня. У точного квадрата корень учитывай один раз.',
      steps:[t===0?`Начинаем с ${div} и двигаемся с шагом ${div}. Проверяем маску на десятичной записи каждого числа.`:
        `Начинаем с ${start+1}. Для каждого делителя k от 2 до корня включительно добавляем в множество k и парный делитель n // k.`,
        [`Для первого совпадения проверяем деление. ${answer[0]} / ${div} = ${answer[1]}.`,
         `Не рассматриваем множества короче двух элементов. Для ${answer[0]} сумма крайних делителей равна ${answer[1]}, её последняя цифра — ${last}.`,
         `Отбираем множества из четырёх элементов с нечётным максимумом. Для ${answer[0]} он равен ${answer[1]}.`][t],
        `Останавливаемся после пятой пары. Последняя строка — ${answer[8]} и ${answer[9]}. Не меняем местами столбцы.`],
      code
    };
  }

  function repeats(i) {
    const first='АЕИОУ'[i%5],second='АЕИОУ'[(i+1)%5];
    const cons='БВГДЖЗКЛМНПРСТФХЦЧШЩ';
    const consonants=range(3+i%2+Number(i%3===2)).map(k=>cons[(i+k*3)%20]).join('');
    const word=first+first+second+consonants;
    const fact=n=>n?n*fact(n-1):1;
    const c=consonants.length, gaps=c+1;
    const allowed=range(gaps).filter(j=>i%3===0?j!==0:i%3===1?j!==c:j!==0 && j!==c).length;
    const answer=fact(c)*allowed*(allowed-1)*(allowed-2)/2;
    return {prompt:[`Переставляют все буквы набора ${word}. Одинаковые буквы неразличимы. Гласные — ${first} и ${second}. Две гласные не могут стоять рядом.`,
      ['Первая буква должна быть согласной.','Последняя буква должна быть согласной.','Первая и последняя буквы должны быть согласными.'][i%3]],
      question:'Сколько различных слов можно получить?',answer:[answer],
      hint:'Расставь согласные. Исключи запрещённые крайние промежутки. Две одинаковые гласные можно поменять местами без изменения слова.',
      steps:[`Согласные различны. Расставляем их ${c}! = ${fact(c)} способами.`,
        `Всего промежутков ${gaps}, с учётом ограничения остаётся ${allowed}. Выбираем один для ${second}, затем два из оставшихся для одинаковых букв ${first}.`,
        `Получаем ${fact(c)} × ${allowed} × ${allowed-1} × ${allowed-2} / 2 = ${answer}.`],
      code:`from itertools import permutations
vowels = '${first+second}'
words = set(permutations('${word}'))
ans = 0
for w in words:
    if ${['w[0] in vowels','w[-1] in vowels','w[0] in vowels or w[-1] in vowels'][i%3]}:
        continue
    if all(a not in vowels or b not in vowels
           for a,b in zip(w,w[1:])):
        ans += 1
print(ans)`};
  }

  function intervals(i) {
    const a=5+i,b=a+13+i%4,c=b+6+i%7,d=c+17+i%5;
    const lo=a+(i%2?2+i%6:-3),hi=d+(i%3? -1-i%5:4);
    const left=Math.max(a,lo), right=Math.min(d,hi);
    return {prompt:[`Даны отрезки P = [${a}, ${b}], Q = [${c}, ${d}], R = [${lo}, ${hi}]. A — замкнутый отрезок на числовой прямой.`,
        'Для любого действительного x истинна формула ((x ∈ P ∨ x ∈ Q) ∧ x ∈ R) → x ∈ A. Знаки ∨, ∧ и → означают ИЛИ, И и импликацию.'],
      question:'Какова наименьшая возможная длина отрезка A?',answer:[right-left],
      hint:'Определи, где посылка истинна. Отрезок A должен покрывать и крайние точки, и промежуток между ними.',
      steps:[`Пересечение P с R равно [${left}, ${b}]. Пересечение Q с R равно [${c}, ${right}].`,
        `Обе части должны входить в A. Крайние точки ${left} и ${right} входят в посылку, поэтому их исключать нельзя.`,
        `Кратчайший подходящий отрезок — [${left}, ${right}]. Его длина ${right} − ${left} = ${right-left}.`],
      code:`# Все исходные отрезки замкнуты, их границы целые.
# Достаточно проверить концы, где достигаются крайние значения.
ends = [${[a,b,c,d,lo,hi].join(', ')}]
required = [x for x in ends if
            (${a} <= x <= ${b} or ${c} <= x <= ${d})
            and ${lo} <= x <= ${hi}]
print(max(required) - min(required))`};
  }

  function consecutive(i) {
    const start=2+i%3, end=32+i, k=2+i%4;
    const ways=range(end+1).map(()=>[0,0]);
    ways[start][0]=1;
    for(let x=start;x<end;x++){
      const [sum,mul]=ways[x];
      for(const y of [x+1,x+k])if(y<=end)ways[y][0]+=sum+mul;
      if(2*x<=end)ways[2*x][1]+=sum;
    }
    const [a,b]=ways[end];
    return {prompt:[`Исполнитель может прибавить 1, прибавить ${k} или умножить число на 2. Две команды умножения подряд запрещены.`,
        'Разные последовательности команд считаются разными программами, даже если они проходят через одни и те же числа.'],
      question:`Сколько программ переводят ${start} в ${end}?`,answer:[a+b],
      hint:'Для каждого числа храни два счётчика. Второй учитывает только программы, заканчивающиеся умножением.',
      steps:[`У числа ${start} есть одна пустая программа. Она разрешает первый шаг любого вида.`,
        `Прибавить 1 или ${k} можно после любой команды. Удваивать можно только после прибавления или в самом начале.`,
        `В ${end} приходят ${a} программ с прибавлением на конце и ${b} с умножением. Их сумма равна ${a+b}.`],
      code:`from functools import cache

@cache
def count(x, doubled):
    if x >= ${end}:
        return int(x == ${end})
    s = count(x+1, False) + count(x+${k}, False)
    if not doubled:
        s += count(2*x, True)
    return s

print(count(${start}, False))`};
  }

  function fragment(t,i){
    // Each family has two independently checked fragments in x,y,z,w order.
    const [formula,expr,fragments]=[
      ['(x → y) ∧ (z → x) ∧ (w ∨ z)','(x <= y) and (z <= x) and (w or z)',
        ['1__0 1111 11_1 0101','0101 000_ 1_10 110_']],
      ['((x ≡ y) ∨ z) ∧ (w → x) ∧ (y ∨ w)','((x == y) or z) and (w <= x) and (y or w)',
        ['0__0 1111 _100 1101','1100 1110 110_ _1_0']],
      ['((x → w) ≡ (y ∨ z)) ∧ (z → x)','((x <= w) == (y or z)) and (z <= x)',
        ['1000 _100 1_01 010_','1101 _00_ 1011 _101']]
    ][t];
    const p=order(4,(11*i+3*t)%24);
    const rows=fragments[Math.floor(i/24)].split(' ').map(r=>p.map(j=>r[j]).join('').replaceAll('_','?'));
    const word=p.map(k=>'xyzw'[k]).join('');
    let blank=0;
    const table=rows.map(row=>'('+[...row].map(c=>c==='?'?'a'+(++blank):c).join(', ')+')');
    return {format:'letters',answer:[word],
      prompt:[`F = ${formula}`, 'В четырёх разных строках таблицы истинности F = 1. В трёх ячейках пропущены значения. Знаки →, ≡, ∧ и ∨ означают импликацию, равенство, И и ИЛИ.'],
      table:[['1','2','3','4','F'],...rows.map(r=>[...r,1])],
      question:'Как расположены переменные по столбцам? Запиши четыре латинские буквы подряд.',
      hint:'Подставь три бита вместо пропусков. Совпадающие полные строки отбрось до перестановки столбцов.',
      steps:['Для трёх пропусков есть 2³ = 8 заполнений. У четырёх букв 4! = 24 порядка. Всего до 192 проверок.',
        'Сначала проверяем, что получились четыре разные строки. Затем связываем каждую букву с её битом через dict(zip(p, r)). Все четыре вызова f должны дать 1.',
        `Остаётся порядок ${word}. Например, x находится в столбце ${word.indexOf('x')+1}, а w — в столбце ${word.indexOf('w')+1}.`],
      code:`from itertools import product, permutations

def f(x, y, z, w):
    return ${expr}

otv = set()
for a1, a2, a3 in product([0, 1], repeat=3):
    table = [${table.join(',\n             ')}]
    if len(table) == len(set(table)):
        for p in permutations('xywz'):
            if all(f(**dict(zip(p, r))) for r in table):
                otv.add(''.join(p))
print(*otv)`};
  }

  function prefix(t,i){
    const key=(i%2?'1':'0')+(i%16).toString(2).padStart(4,'0');
    const branches=[...key].map((c,k)=>key.slice(0,k)+(1-Number(c)));
    const split=branches.splice(Math.floor(i/16),1)[0];
    branches.push(split+'0',split+'1');
    const letters='АБВГЖЗ', codes=order(6,13*i+7*t).map(j=>branches[j]);
    const msg='АБДВГДЖЗ'+(t===2?'ЕЕД':'Д')+'А'.repeat(1+i%4);
    const extra=t===2?1:0;
    const bits=[...msg].reduce((s,c)=>s+(codes[letters.indexOf(c)]?.length??key.length+extra),0);
    return {table:[[...letters],codes],format:t?'integer':'bits',
      prompt:[`Для букв А, Б, В, Г, Ж, З и ${t===2?'ещё двух букв Д и Е':'буквы Д'} используют двоичный код. Ни одно слово не может быть началом другого. Уже выданные коды указаны в таблице.`],
      question:t?`Сколько бит нужно как минимум для сообщения ${msg}?`:'Найди кратчайший код Д. Сохрани все начальные нули.',
      answer:[t?bits:key],hint:'Сравнивай префиксы в обе стороны. Даже короткое свободное на вид слово может быть началом известного кода.',
      steps:[`Слова ${split}0 и ${split}1 занимают всё поддерево ${split}. Мысленно замени их одной занятой вершиной.`,
        `На каждом уровне доступен ровно один следующий бит. Первая свободная ветвь — ${key}.`,
        t===2?`Для двух букв нужны оба потомка ${key}0 и ${key}1. Если отдать одной букве весь префикс, для второй не останется места.`:'Для Д достаточно пяти бит.',
        t?`Складываем длины кодов букв сообщения. ${[...msg].map(c=>codes[letters.indexOf(c)]?.length??key.length+extra).join(' + ')} = ${bits}.`:`Запиши именно ${key}, без перевода в десятичную систему.`],
      code:`from itertools import product
d = dict(zip('${letters}', ${JSON.stringify(codes)}))
def free(s):
    return all(not (s.startswith(c) or c.startswith(s)) for c in d.values())

s = next(''.join(p) for n in range(1, 7)
         for p in product('01', repeat=n) if free(''.join(p)))
${t===0?'print(s)':(t===1?"d['Д'] = s":"d['Д'], d['Е'] = s+'0', s+'1'")+"\nprint(sum(len(d[c]) for c in '"+msg+"'))"}`};
  }

  function alternating(i){
    const b=6+i%9, mod=3+Math.floor(i/9);
    let count=0,example;
    for(let a=1;a<b;a++)for(let c=0;c<b;c++)for(let d=0;d<b;d++){
      if(a===d || (a+c)%2===0 || (c+d)%2===0 || (a+c+d)%mod)continue;
      count++;
      example??=[a,c,d];
    }
    return {prompt:[`В системе с основанием ${b} записывают трёхзначные числа с различными цифрами. Чётность соседних цифр должна чередоваться.`],
      question:`Сколько таких чисел имеют сумму цифр, кратную ${mod}?`,answer:[count],
      hint:'Перебирай значения цифр как числа. Тогда не придётся отдельно обрабатывать буквы алфавита.',
      steps:[`У первой цифры ${b-1} вариантов, ноль исключён. Для двух следующих допустим и ноль.`,
        `Например, значения ${example.join(', ')} различны, чётность меняется дважды, а сумма ${example.reduce((a,b)=>a+b)} делится на ${mod}.`,
        `Соседние цифры точно разные, но крайние могут совпасть. После проверки всех трёх цифр и суммы остаётся ${count}.`],
      code:`from itertools import product
k = 0
for i in product(range(${b}), repeat=3):
    if i[0] != 0 and len(set(i)) == 3:
        if i[0] % 2 != i[1] % 2 != i[2] % 2:
            if sum(i) % ${mod} == 0:
                k += 1
print(k)`};
  }

  function swaps(i){
    const start=110+i, end=start+32+i%14;
    const ways={[start]:1};
    for(let x=start;x<end;x++){
      const y=x+9*(x%10-Math.floor(x/10)%10);
      ways[x+1]=(ways[x+1]||0)+ways[x];
      if(y>x && y<=end)ways[y]=(ways[y]||0)+ways[x];
    }
    return {prompt:['Исполнитель прибавляет 1 или меняет местами две последние цифры десятичной записи. Перестановка разрешена только тогда, когда число строго увеличивается.'],
      question:`Сколько программ переводят ${start} в ${end}?`,answer:[ways[end]],
      hint:'Вычти исходное число из переставленного. Разность равна разности единиц и десятков, умноженной на 9.',
      steps:['Например, 123 переходит в 132, но обратно эта команда запрещена. Для равных цифр её тоже нельзя применять.',
        `Из ${end} в ${end} есть один пустой путь. Из чисел больше ${end} вернуться нельзя.`,
        `Складываем количества путей после каждой допустимой команды. Кэш сохраняет уже разобранные числа. Всего ${ways[end]}.`],
      code:`from functools import lru_cache

@lru_cache(None)
def F(x, y):
    if x > y:
        return 0
    if x == y:
        return 1
    ed = x % 10
    dec = x // 10 % 10
    s = F(x + 1, y)
    if dec < ed:
        s += F(x + 9*(ed-dec), y)
    return s

print(F(${start}, ${end}))`};
  }


  function constrained(i){
    const n=8+i%5, size=4+Math.floor(i/5)%4, k=2+Math.floor(i/20);
    const alphabet='АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ'.slice(i%17,i%17+size);
    const places=n-1-k, other=n-k;
    const slots=k===2?places*(places-1)/2:places*(places-1)*(places-2)/6;
    const count=slots*(size-1)**other;
    return {prompt:[`Из букв ${alphabet} составляют слова длины ${n}. Буквы разрешено повторять. Буква ${alphabet[0]} должна встретиться ровно ${k} раза, но не на краях и не два раза подряд.`],
      question:'Сколько слов можно составить?',answer:[count],
      hint:`Сначала расставь букву ${alphabet[0]} на внутренних позициях. Остальные места можно заполнить независимо.`,
      steps:[`Для буквы ${alphabet[0]} доступны позиции со 2-й по ${n-1}-ю. Чтобы учесть промежутки, сдвинь вторую выбранную позицию на один влево${k===3?', а третью — на два':''}.`,
        `После сдвига соседство допустимо. Выбираем ${k} места из ${places}. Способов — ${slots}. Обратный сдвиг вернёт обязательные промежутки.`,
        `На каждом из ${other} свободных мест можно поставить любую букву, кроме ${alphabet[0]}. Получаем ${slots} · ${size-1}^${other} = ${count}.`],
      code:`from itertools import combinations
k = 0
for p in combinations(range(2, ${n}), ${k}):
    if all(b-a > 1 for a,b in zip(p, p[1:])):
        k += ${size-1}**${other}
print(k)`};
  }

  function checkpoint(t,i){
    const a=3+i%9, c=a+8+Math.floor(i/9), b=c+9+i%6, bad=c-3;
    const start=t?b:a, end=t?a:b, d=t?-1:1;
    function paths(x,y){
      const ways={[x]:1};
      for(let n=x;n!==y;n+=d){
        const next=[n+d,n+2*d];
        if(!t)next.push(n*2);
        else if(n%2===0)next.push(n/2);
        for(const j of next)if(j!==bad)ways[j]=(ways[j]||0)+(ways[n]||0);
      }
      return ways[y];
    }
    const l=paths(start,c),r=paths(c,end);
    return {prompt:[t?'Команды исполнителя — вычесть 1, вычесть 2 и разделить чётное число на 2.':'Команды исполнителя — прибавить 1, прибавить 2 и умножить на 2.',
        `На траектории обязательно встречается число ${c}, но не должно быть числа ${bad}.`],
      question:`Сколько программ переводят число ${start} в ${end}?`,answer:[l*r],
      hint:'Раздели путь в обязательной точке. Запрещённую точку можно перепрыгнуть, но нельзя в ней оказаться.',
      steps:[`Все команды строго ${t?'уменьшают':'увеличивают'} число. Точка ${c} встретится ровно один раз.`,
        `При попадании в ${bad} или выходе за цель возвращаем 0, на самой цели — 1. В остальных случаях суммируем пути для каждой команды.`,
        `До ${c} получаем ${l} программ. Каждую можно продолжить ${r} способами. Произведение равно ${l*r}.`],
      code:`from functools import lru_cache

@lru_cache(None)
def F(x, y):
    if x ${t?'<':'>'} y or x == ${bad}:
        return 0
    if x == y:
        return 1
    return ${t?'F(x-1, y) + F(x-2, y) + (F(x//2, y) if x%2 == 0 else 0)':'F(x+1, y) + F(x+2, y) + F(2*x, y)'}

print(F(${start}, ${c}) * F(${c}, ${end}))`};
  }

  return [
    {number:1,title:'Графы и дороги',types:['Длина дороги','Путь по схеме','Разность расстояний'],build:variants(roads)},
    {number:2,fresh:{0:['Три пропуска и импликации',i=>fragment(0,i)],1:['Пропуски и равенство',i=>fragment(1,i)],2:['Пропуски в сложной формуле',i=>fragment(2,i)]},title:'Таблицы истинности',types:['Цепочка импликаций','Логические связки','Эквивалентность'],build:variants(logic)},
    {number:4,fresh:{0:['Свободная ветвь кода',i=>prefix(0,i)],1:['Кодирование с пропуском',i=>prefix(1,i)],2:['Разделение свободной ветви',i=>prefix(2,i)]},title:'Условие Фано',types:['Код буквы','Длина сообщения','Два новых кода'],build:variants(codes)},
    {number:6,title:'Черепаха',types:['Объединение фигур','Пересечение фигур','Внутренние точки'],build:variants(turtle)},
    {number:8,fresh:{1:['Чередование чётности',alternating],2:['Несоседние позиции',constrained]},title:'Комбинаторика',types:['Слова с повторами','Номер в списке','Перестановки букв'],build:variants(words),extension:[2,'Перестановки с повтором',repeats]},
    {number:11,title:'Объём памяти',types:['Размер каталога','Мощность алфавита','Длина кода'],build:variants(storage)},
    {number:12,title:'Машина Тьюринга',types:['Смена состояния','Обратный проход','Границы серий'],build:variants(machine)},
    {number:15,title:'Логика и параметр',types:['Неравенства','Делимость','Поразрядное И'],build:variants(parameter),extension:[1,'Отрезки на прямой',intervals]},
    {number:23,fresh:{0:['Обязательная точка и запрет',i=>checkpoint(0,i)],1:['Убывание с ограничениями',i=>checkpoint(1,i)],2:['Обмен цифр',swaps]},title:'Исполнитель',types:['Рост числа','Убывание числа','Маршруты с умножением'],build:variants(programs),extension:[2,'Запрет двух удвоений',consecutive]},
    {number:25,title:'Маски и делители',types:['Маска числа','Крайние делители','Четыре делителя'],build:variants(divisors)}
  ];
})();
if (typeof module !== 'undefined') module.exports = infoExtra;
