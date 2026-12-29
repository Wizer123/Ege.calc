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
           and f(a, s, 4)])`},
    {n:1,title:"Граф и таблица дорог",task:"Вывести буквы вершин в порядке номеров 1–8. В строках table перечислены номера соседей.",hint:"В graph укажи все рёбра парами. Для двузначных номеров задай соседей списками чисел вместо строк.",
    output:"H C G D A B F E",
    code:`from itertools import permutations

table = '567 348 278 27 168 15 134 235'.split()
graph = 'AB BH AH AE HF FG EG EC GC CD FD'.split()
edges = {frozenset(e) for e in graph}

for p in permutations('ABCDEFGH'):
    if all((str(j+1) in table[i]) ==
           (frozenset((p[i], p[j])) in edges)
           for i in range(8)
           for j in range(i+1, 8)):
        print(*p)`},
    {n:2,title:"Автокод · пять пустых клеток",task:"Найти порядок переменных, если F равна единице во всех трёх строках.",hint:"Число пропусков равно repeat. Список справа перепиши из столбца F сверху вниз. Имена в permutations пиши без пробелов.",
    output:"zwyx",
    code:`from itertools import product, permutations

def F(w, x, y, z):
    return not ((x <= w) <= (w == z)) and y

for a1,a2,a3,a4,a5 in product([0,1], repeat=5):
    table = [(a1, 0, 1, 0), (0, a2, a3, 0),
             (a4, 1, 1, a5)]
    if len(set(table)) != len(table):
        continue
    for i in permutations('wxyz'):
        if [F(**dict(zip(i, r)))
            for r in table] == [1, 1, 1]:
            print(*i, sep='')`},
    {n:3,title:"Остаток товара и выручка",task:"В таблице заданы операция, число упаковок, вес одной в кг и цена за упаковку. Найти прирост в упаковках, в кг и выручку.",hint:"Вместо rows подставь данные после фильтра по магазину, товару и датам. Если цена за килограмм, умножай выручку ещё на вес упаковки.",
    output:"12 27 730",
    code:`rows = [('приход', 20, 2, 80),
        ('продажа', 5, 2, 110),
        ('продажа', 3, 1, 60)]
packs = kg = money = 0
for op, n, w, price in rows:
    sign = 1 if op == 'приход' else -1
    packs += sign * n
    kg += sign * n * w
    if op == 'продажа':
        money += n * price
print(packs, kg, money)`},
    {n:4,title:"Условие Фано · свободный код",task:"Добавить к кодам 0, 100, 101 одно кратчайшее слово. При равной длине выбрать наименьшее двоичное значение.",hint:"Проверяй префиксы в обе стороны. Если добавляешь несколько слов, проверяй их совместимость. Уточни, требуется сумма длин или произведение.",
    output:"11",
    code:`from itertools import product

def find(words):
    for n in range(1, max(map(len, words))+1):
        for p in product('01', repeat=n):
            s = ''.join(p)
            if all(not s.startswith(w) and
                   not w.startswith(s)
                   for w in words):
                return s

print(find(['0', '100', '101']))`},
    {n:5,title:"Троичная запись · две ветки",task:"Если N кратно 3, добавить слева 1 и справа 02. Иначе дописать троичную запись числа (N % 3) × 5. Найти минимальное N при R ≥ 177.",hint:"Вопрос про исходное число, поэтому выводим n. Для последних трёх разрядов используй r[-3:], для замены двух первых — '10' + r[2:].",
    output:"8",
    code:`def F(x):
    if x == 0:
        return '0'
    s = ''
    while x > 0:
        s = str(x % 3) + s
        x //= 3
    return s

for n in range(1, 1000):
    r = F(n)
    if n % 3 == 0:
        r = '1' + r + '02'
    else:
        r += F(n % 3 * 5)
    if int(r, 3) >= 177:
        print(n)
        break`},
    {n:6,title:"Черепаха · рисунок и сетка",task:"Построить две фигуры и подсчитать целочисленные точки в пересечении с границей.",hint:"Для окна в PyCharm поставь draw = True. В примере прямоугольники занимают x от 0 до 38, y от 0 до 32 и x от 17 до 35, y от −22 до 7. При изменении команд пересчитай границы в print.",
    output:"152",
    code:`draw = False
if draw:
    from turtle import *
    tracer(0)
    k = 6
    lt(90)
    for i in range(3):
        fd(32*k); rt(90)
        fd(38*k); rt(90)
    up()
    fd(25*k); rt(90); fd(21*k); lt(90)
    down()
    for i in range(3):
        fd(29*k); rt(90)
        back(18*k); rt(90)
    up()
    for x in range(-1, 41):
        for y in range(-23, 34):
            goto(x*k, y*k)
            dot(2, 'red')
    update()
    done()

print((35 - 17 + 1) * (7 - 0 + 1))`},
    {n:8,title:"Шестнадцатеричные числа",task:"Сколько трёхзначных чисел в системе с основанием 16 имеют разные цифры и чередующуюся чётность?",hint:"Цифры уже представлены числами. Чётность проверяй у соседей. Не допускай ведущего нуля.",
    output:"840",
    code:`from itertools import product

k = 0
for i in product(range(16), repeat=3):
    if i[0] != 0 and len(set(i)) == 3:
        if i[0] % 2 != i[1] % 2 != i[2] % 2:
            k += 1
print(k)`},
    {n:9,title:"Строки таблицы · четыре вида ответа",task:"Из семи чисел одно встречается трижды, остальные по разу. Среднее одиночных больше повторяющегося. Найти номера, количество, суммы строк и общее среднее.",hint:"Для файла замени rows на open(\"9.txt\"). Оставь нужный print. Нумерация начинается с 1.",
    output:"[1, 3]\n2\n[24, 17]\n2.9285714285714284",
    code:`rows = ['2 2 2 3 4 5 6', '9 9 9 1 2 3 4',
        '1 2 3 4 5 1 1']
nums, sums, otv = [], [], []
for n, row in enumerate(rows, 1):
    a = list(map(int, row.split()))
    p3 = [x for x in a if a.count(x) == 3]
    p1 = [x for x in a if a.count(x) == 1]
    if len(p3) == 3 and len(p1) == 4:
        if sum(p1) > 4 * p3[0]:
            nums.append(n)
            sums.append(sum(a))
            otv.extend(a)
print(nums)
print(len(nums))
print(sums)
if otv:
    print(sum(otv) / len(otv))`},
    {n:11,title:"Минимальная длина кода",task:"Алфавит из 72 символов. Для 5 895 222 идентификаторов требуется больше 23 Мбайт. Найти минимальную длину.",hint:"Округли биты на один символ вверх. При выделении целого числа байт на одну запись округли её объём до умножения на количество.",
    output:"5",
    code:`from math import ceil, log2

alf = 10 + 62
i = ceil(log2(alf))
for dlina in range(1, 1000):
    V = ceil(dlina * i / 8)
    if 5895222 * V > 23 * 1024**2:
        print(dlina)
        break`},
    {n:11,title:"Минимальная мощность алфавита",task:"356 984 записи по 172 символа занимают не менее 54 Мбайт. Найти минимальное число символов алфавита.",hint:"Для «не менее» ставь >=. Каждая запись занимает целое число байт.",
    output:"129",
    code:`from math import ceil, log2

for alf in range(2, 1000):
    bit = ceil(log2(alf))
    V = ceil(172 * bit / 8)
    if 356984 * V >= 54 * 1024**2:
        print(alf)
        break`},
    {n:13,title:"Подсеть · единицы в адресе",task:"Сколько адресов в указанной сети имеют число единиц, кратное 11? Учитываются все адреса.",hint:"Для доступных компьютерам адресов обычной подсети используй net.hosts(). Формат 032b сохраняет ведущие нули.",
    output:"3003",
    code:`from ipaddress import ip_network

net = ip_network('112.208.0.0/255.255.128.0')
k = 0
for ip in net:
    s = f'{int(ip):032b}'
    if s.count('1') % 11 == 0:
        k += 1
print(k)`},
    {n:13,title:"Первый и последний компьютер",task:"По адресу узла и маске найти крайние адреса компьютеров в обычной IPv4-подсети с двумя зарезервированными адресами.",hint:"strict=False позволяет передать адрес узла. Для /31 и /32 правила другие.",
    output:"191.128.0.1\n191.191.255.254",
    code:`from ipaddress import ip_network

net = ip_network('191.128.66.83/255.192.0.0',
                 strict=False)
print(net[1])
print(net[-2])`},
    {n:13,title:"Все маски по адресу сети",task:"Узел 192.75.64.98 принадлежит сети 192.75.64.0. Вывести все возможные маски.",hint:"Перебор идёт от короткого префикса к длинному. Для количества единиц выводи mask.",
    output:"255.255.192.0\n255.255.224.0\n255.255.240.0\n255.255.248.0\n255.255.252.0\n255.255.254.0\n255.255.255.0\n255.255.255.128",
    code:`from ipaddress import ip_network

for mask in range(33):
    net = ip_network(f'192.75.64.98/{mask}',
                     strict=False)
    if str(net.network_address) == '192.75.64.0':
        print(net.netmask)`},
    {n:14,title:"Количество и сумма цифр",task:"Найти количество и сумму цифр больше 10 в записи выражения по основанию 25.",hint:"Для количества прибавляй единицу, для суммы — саму цифру. Способ работает и при основании больше 36.",
    output:"1 20",
    code:`x = 4 * 3125**2019 + 3 * 625**2020
k = sm = 0
while x > 0:
    n = x % 25
    if n > 10:
        k += 1
        sm += n
    x //= 25
print(k, sm)`},
    {n:14,title:"Подбор x · 70 нулей",task:"Найти наименьшее x от 1 до 2030, при котором в семеричной записи выражения ровно 70 нулей.",hint:"Обнуляй счётчик для каждого x. Для максимального x перебирай в обратном порядке.",
    output:"7",
    code:`for x in range(1, 2031):
    s = 7**91 + 7**160 - x
    k = 0
    while s > 0:
        if s % 7 == 0:
            k += 1
        s //= 7
    if k == 70:
        print(x)
        break`},
    {n:14,title:"Общая цифра в двух операндах",task:"В основании 27 одна и та же цифра x входит в оба числа. Найти все x, при которых сумма кратна 26, и частные.",hint:"Для минимальной цифры добавь break после print. Для её десятичного значения используй printable.index(x). Выше основания 36 считай по разрядам.",
    output:"8 1212477\nl 1213206",
    code:`from string import printable

for x in printable[:27]:
    s = int('123' + x + '24', 27)
    s += int('135' + x + '78', 27)
    if s % 26 == 0:
        print(x, s // 26)`},
    {n:15,title:"Делимость · максимальное A",task:"Найти наибольшее натуральное A, для которого формула истинна при любом натуральном x.",hint:"Формула ложна только когда x делится на 28 и 49, но не на A. Все общие кратные делятся на НОК, поэтому достаточно проверить значения до него включительно.",
    output:"196",
    code:`from math import lcm

def F(A, x):
    return (not (x % A == 0)) <= (
        (x % 28 == 0) <= (x % 49 != 0))

m = lcm(28, 49)
print(max(A for A in range(1, m+1)
          if all(F(A, x) for x in range(1, m+1))))`},
    {n:15,title:"Две переменные и all",task:"Найти максимальное целое неотрицательное A, чтобы формула выполнялась для любых неотрицательных целых x, y.",hint:"Когда обе последние части ложны, y ≥ x ≥ 30. Минимум x + 2y достигается при x = y = 30. В другом условии обоснуй свои границы.",
    output:"89",
    code:`def F(A, x, y):
    return x + 2*y > A or y < x or x < 30

for A in range(90, -1, -1):
    if all(F(A, x, y) for x in range(31)
           for y in range(31)):
        print(A)
        break`},
    {n:15,title:"Поразрядная конъюнкция",task:"Найти минимальное целое неотрицательное A для формулы с масками 39 и 11.",hint:"Обе константы помещаются в шесть бит. Для A до 63 хватит всех шестибитных x.",
    output:"36",
    code:`def F(A, x):
    return (x & 39 == 0) or (
        (x & 11 == 0) <= (x & A != 0))

for A in range(64):
    if all(F(A, x) for x in range(64)):
        print(A)
        break`},
    {n:15,title:"Отрезки · обязательные точки",task:"B = [24, 90], C = [47, 115]. Найти наименьшую длину отрезка A, при которой формула истинна при всех вещественных x.",hint:"Здесь формула требует B ∩ C ⊆ A. Границы пересечения целые. В общем случае проверь границы и промежутки между ними. Для максимума проверь непрерывность допустимого участка.",
    output:"43",
    code:`otv = []
for x in range(24, 116):
    B = 24 <= x <= 90
    C = 47 <= x <= 115
    A = False
    F = C <= (((not A) and B) <= (not C))
    if not F:
        otv.append(x)
print(otv[-1] - otv[0])`},
    {n:16,title:"Две функции · заполнение кэша",task:"Вычислить F(37811), если F вызывает G, а G обращается к G(n − 3).",hint:"Сначала заполни кэш G от меньших аргументов к большим. Вызов F в конце использует готовое значение G.",
    output:"37861",
    code:`from functools import lru_cache

def F(n):
    return 3 * G(n - 3) + 7

@lru_cache(None)
def G(n):
    if n <= 20:
        return n + 2
    return G(n - 3) + 1

for n in range(1, 37811):
    G(n)
print(F(37811))`},
    {n:16,title:"Рекурсия в обратную сторону",task:"Если n ≥ 10 000, то F(n) = n. Иначе F(n) = F(n + 2) + 3. Вычислить F(1).",hint:"При обращении к большим n иди от базового случая вниз. Стоп-граница range не включается.",
    output:"25001",
    code:`from functools import lru_cache

@lru_cache(None)
def F(n):
    if n >= 10000:
        return n
    return F(n + 2) + 3

for n in range(10000, 0, -1):
    F(n)
print(F(1))`},
    {n:17,title:"Пары · ровно одно четырёхзначное",task:"Найти число соседних пар с одним четырёхзначным числом и максимальную сумму. Квадрат суммы не превышает квадрат максимального четырёхзначного элемента с окончанием 39.",hint:"Для файла используй a = [int(i) for i in open(\"17.txt\")]. У отрицательных чисел проверяй разрядность и окончание по модулю. Порог ищи по всему файлу.",
    output:"3 2019",
    code:`a = [2039, -20, 500, 1000, -1039, 90]
mx = max(x for x in a if 999 < abs(x) < 10000
         and abs(x) % 100 == 39)
otv = []
for i in range(len(a) - 1):
    s = a[i:i+2]
    if sum(999 < abs(x) < 10000 for x in s) == 1:
        if sum(s)**2 <= mx**2:
            otv.append(sum(s))
print(len(otv), max(otv, default=None))`},
    {n:17,title:"Тройки · два двузначных числа",task:"Среди троек подряд выбрать те, где ровно два двузначных элемента, а квадрат суммы меньше максимального элемента с окончанием 33. Найти количество и максимум сумм.",hint:"Для файла задай a = [int(x) for x in open(\"17.txt\")]. Здесь порог не возводится в квадрат. Проверь знак сравнения.",
    output:"4 26",
    code:`a = [1033, 12, -13, 5, 10, 11, -3]
mx = max(x for x in a if abs(x) % 100 == 33)
otv = []
for i in range(len(a) - 2):
    s = a[i:i+3]
    if sum(9 < abs(x) < 100 for x in s) == 2:
        if sum(s)**2 < mx:
            otv.append(sum(s))
print(len(otv), max(otv, default=None))`},
    {n:19,title:"Одна куча · выигрыш при 15 и меньше",task:"Ходы −3, −7 и деление на 4 нацело. Найти минимальное S для №19, два наименьших S для №20 и минимум для №21.",hint:"При игре на уменьшение поменяй условие победы и начинай перебор выше порога. В №19 здесь нужен ответ Вани после любого первого хода Пети.",
    output:"19 64\n20 [67, 68]\n21 70",
    code:`def F(k, m):
    if k <= 15:
        return m % 2 == 0
    if m == 0:
        return 0
    h = [F(k - 3, m - 1), F(k - 7, m - 1),
         F(k // 4, m - 1)]
    return any(h) if m % 2 else all(h)

r = range(16, 1000)
print(19, min(k for k in r if F(k, 2)))
print(20, [k for k in r
           if not F(k, 1) and F(k, 3)][:2])
print(21, min(k for k in r
              if not F(k, 2) and F(k, 4)))`},
    {n:19,title:"Две кучи · неудачный ход Пети",task:"В кучах 7 и S камней. Можно прибавить 1 или удвоить одну кучу. Победа при сумме от 145. Для №19 нужен минимум S, при котором Ваня выигрывает после неудачного хода Пети.",hint:"Только для первого хода №19 передаём bad=True. При S = 35 Петя удваивает вторую кучу до 70, Ваня — до 140. В сумме 147. При S = 34 даже два удвоения дадут всего 143.",
    output:"19 35\n20 [65, 68]\n21 64",
    code:`def F(a, b, m, bad=False):
    if a + b >= 145:
        return m % 2 == 0
    if m == 0:
        return 0
    h = [F(a + 1, b, m - 1),
         F(a * 2, b, m - 1),
         F(a, b + 1, m - 1),
         F(a, b * 2, m - 1)]
    return any(h) if bad or m % 2 else all(h)

r = range(1, 138)
print(19, min(s for s in r if F(7,s,2,True)))
print(20, [s for s in r
           if not F(7,s,1) and F(7,s,3)])
print(21, min(s for s in r
              if not F(7,s,2) and F(7,s,4)))`},
    {n:22,title:"Процессы · время завершения",task:"Старт равен максимуму времён завершения предшественников. Сколько займут четыре процесса при неограниченном параллелизме?",hint:"В Excel для трёх заполненных ячеек с предшественниками и времени завершения в столбце F используй =МАКС(ВПР(C2;A:F;6;0);ВПР(D2;A:F;6;0);ВПР(E2;A:F;6;0))+B2. Без зависимостей достаточно =B2.",
    output:"13",
    code:`from functools import lru_cache

# номер: (длительность, предшественники)
p = {1: (4, []), 2: (3, [1]),
     3: (7, [1]), 4: (2, [2, 3])}

@lru_cache(None)
def end(i):
    t, prev = p[i]
    return t + max((end(j) for j in prev),
                   default=0)

print(max(end(i) for i in p))`},
    {n:23,title:"Уменьшение · через 12 в обход 9",task:"Из 19 в 3 командами −1, −3 и делением на 2 нацело. Пройти через 12, не заходить в 9.",hint:"Запрещённая точка даёт ноль путей. Разбей маршрут на два участка и перемножь количества программ.",
    output:"153",
    code:`from functools import lru_cache

@lru_cache(None)
def F(x, y):
    if x < y or x == 9:
        return 0
    if x == y:
        return 1
    return F(x-1, y) + F(x-3, y) + F(x//2, y)

print(F(19, 12) * F(12, 3))`},
    {n:23,title:"Увеличение · через 8",task:"Сколько программ переводят 2 в 30 через 8 командами +1, ×2 и ×3?",hint:"Для растущих команд останавливай рекурсию при x > y. Если команды дают одинаковое число, но различаются, программы считаются отдельно.",
    output:"72",
    code:`from functools import lru_cache

@lru_cache(None)
def F(x, y):
    if x > y:
        return 0
    if x == y:
        return 1
    return F(x+1, y) + F(x*2, y) + F(x*3, y)

print(F(2, 8) * F(8, 30))`},
    {n:23,title:"Перестановка последних цифр",task:"Из 110 получить 154. Можно прибавить 1 или поменять две последние цифры местами, если число увеличится.",hint:"Меняй цифры только когда десятки меньше единиц. Иначе возможны циклы.",
    output:"34",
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
        s += F(x // 100 * 100 + ed * 10 + dec, y)
    return s

print(F(110, 154))`},
    {n:24,title:"Два указателя · не больше K пар",task:"Найти максимальную длину подстроки, в которой BC встречается не более одного раза.",hint:"Для файла задай a = open(\"24.txt\").readline().strip(). Для лимита 180 замени limit. После превышения лимита сначала сдвинь левую границу.",
    output:"6",
    code:`a = 'ABCBCAABCC'
limit = 1
l = k = mx = 0
for r in range(len(a)):
    if r > 0 and a[r-1:r+1] == 'BC':
        k += 1
    while k > limit:
        if a[l:l+2] == 'BC':
            k -= 1
        l += 1
    mx = max(mx, r-l+1)
print(mx)`},
    {n:24,title:"Разбиение через split",task:"Найти самую длинную подстроку с не более чем одним BC с помощью разбиения между B и C.",hint:"Каждая склейка добавляет одну пару. Метод подходит для BC или CD, но не для перекрывающихся AA. Исходная строка должна быть без пробелов. Для файла замени a на open(\"24.txt\").readline().strip().",
    output:"6",
    code:`a = 'ABCBCAABCC'
limit = 1
parts = a.replace('BC', 'B C').split()
mx = 0
for i in range(len(parts)):
    s = ''.join(parts[i:i+limit+1])
    mx = max(mx, len(s))
print(mx)`},
    {n:24,title:"Минимальная длина · ровно K вхождений",task:"Найти кратчайшую подстроку, где RSQ встречается дважды, а последний символ не Q.",hint:"Для файла подставь в a первую строку без перевода строки. Меняй K для своего условия. Храни позиции вхождений, чтобы проверить лишнюю пару на границе.",
    output:"8",
    code:`a = 'ARSQRSQQBRSQC'
K = 2
pos = []
mn = len(a) + 1
for r, ch in enumerate(a):
    if a[r-2:r+1] == 'RSQ':
        pos.append(r-2)
    if len(pos) >= K and ch != 'Q':
        mn = min(mn, r-pos[-K]+1)
print(mn if mn <= len(a) else None)`},
    {n:24,title:"Разворот · окончание CAT",task:"Найти максимум длины фрагмента с окончанием CAT, хотя бы двумя CAT и ровно тремя единицами.",hint:"Для файла присвой a первую строку без перевода строки. После разворота CAT станет TAC. Текущий код для коротких строк, для больших файлов используй позиции вхождений.",
    output:"9",
    code:`a = '1CAT11CAT1'
a = a[::-1]
mx = 0
for l in range(len(a)):
    if not a.startswith('TAC', l):
        continue
    for r in range(l+3, len(a)+1):
        s = a[l:r]
        if s.count('1') > 3:
            break
        if s.count('1') == 3 and s.count('TAC') >= 2:
            mx = max(mx, len(s))
print(mx)`},
    {n:24,title:"Регулярные выражения · результат 0",task:"Найти длину самого длинного выражения со значением 0. Разрешены цифры, умножение и вычитание. Ведущие нули запрещены.",hint:"Для файла замени a первой строкой. Пример для коротких строк перебирает все окончания, включая короткие. Произведения вычисляются отдельно, команды из файла не исполняются.",
    output:"6",
    code:`import re
from math import prod

a = '00*8-0A12-3*4B'
num = r'(?:0|[1-9][0-9]*)'
expr = re.compile(num + '([*-]' + num + ')*')
mx = 0
for l in range(len(a)):
    for r in range(l+mx+1, len(a)+1):
        s = a[l:r]
        if expr.fullmatch(s):
            terms = [prod(map(int, t.split('*')))
                     for t in s.split('-')]
            if terms[0] == sum(terms[1:]):
                mx = len(s)
print(mx)`},
    {n:25,title:"Простые делители и палиндром",task:"Для чисел от 100 до 300 найти сумму минимального и максимального простых делителей, исключая само число. Вывести случаи, когда сумма — двузначный палиндром.",hint:"D возвращает все нетривиальные делители. Отбирай простые отдельным условием. isqrt не теряет точность на больших целых.",
    output:"106 55\n121 22\n123 44\n124 33\n171 22\n186 33\n194 99\n212 55\n248 33\n259 44\n285 22",
    code:`from math import isqrt

def D(x):
    ds = set()
    for d in range(2, isqrt(x)+1):
        if x % d == 0:
            ds.update((d, x//d))
    return ds

for x in range(100, 301):
    p = [d for d in D(x) if not D(d)]
    if p:
        m = min(p) + max(p)
        if 10 <= m < 100 and str(m) == str(m)[::-1]:
            print(x, m)`},
    {n:25,title:"Простые множители с повторами",task:"Разложить 12, 46 и 529 на простые множители. Найти случаи, где множителей два и в каждом ровно одна цифра 2.",hint:"В разложении 529 = 23 × 23 оба множителя важны. Для перебора диапазона замени список чисел на range.",
    output:"46 23\n529 23",
    code:`from math import isqrt

def M(x):
    if x == 1:
        return []
    for d in range(2, isqrt(x)+1):
        if x % d == 0:
            return [d] + M(x//d)
    return [x]

for x in [12, 46, 529]:
    a = M(x)
    if len(a) == 2 and all(str(i).count('2') == 1
                           for i in a):
        print(x, max(a))`},
    {n:25,title:"Маска числа · fnmatch",task:"Вывести числа до 10⁸, кратные 141, по маске 1234*7 и их частные.",hint:"Звёздочка означает любое число цифр, включая ноль, вопросительный знак — одну цифру. Начинай с кратного и используй шаг делителя.",
    output:"1234737 8757\n12341307 87527\n12342717 87537\n12344127 87547\n12345537 87557\n12346947 87567\n12348357 87577\n12349767 87587",
    code:`from fnmatch import fnmatch

for x in range(141, 10**8 + 1, 141):
    if fnmatch(str(x), '1234*7'):
        print(x, x // 141)`},
    {n:25,title:"Сумма кратного и степени пяти",task:"Найти первые семь пар (s, n), где s — шестизначное число без единиц, равное сумме положительного чётного кратного 197 и 5ⁿ. Показатель n натуральный.",hint:"Шаг 394 учитывает оба признака делимости. Начинаем с n = 1. Если нужны разные суммы, дополнительно убери повторы.",
    output:"200265 7\n200277 3\n200383 4\n200659 7\n200777 4\n200805 6\n200945 1",
    code:`otv = []
for x in range(394, 1000000, 394):
    n = 1
    while x + 5**n < 1000000:
        s = x + 5**n
        if s >= 100000 and '1' not in str(s):
            otv.append((s, n))
        n += 1
for s, n in sorted(otv)[:7]:
    print(s, n)`},
    {n:27,title:"Центры двух кластеров",task:"Найти в каждом кластере точку с минимальной суммой расстояний. Вывести количество точек верхнего кластера ниже его центра и модуль разности абсцисс центров, умноженный на 10 000.",hint:"Для файла замени rows на open(\"27.txt\") без строки заголовка. Границу по y выбери по рисунку. Проверь, что оба кластера непусты.",
    output:"1 20000",
    code:`from math import dist

def center(cl):
    return min(cl, key=lambda p:
               sum(dist(p, q) for q in cl))

rows = ['1 1', '2 1', '3 1', '4 16',
        '4 17', '4 18,5']
a = [tuple(map(float, s.replace(',', '.').split()))
     for s in rows]
cl1 = [p for p in a if p[1] < 15]
cl2 = [p for p in a if p[1] >= 15]
x1, y1 = center(cl1)
x2, y2 = center(cl2)
print(sum(y < y2 for x, y in cl2),
      int(abs(x1-x2) * 10000))`},
    {n:27,title:"Три кластера · квадрат вокруг центра",task:"Для третьего кластера найти число точек строго внутри квадрата со стороной 1,8 вокруг центра. Найти разность ординат первых двух центров по модулю в масштабе 10 000.",hint:"Вместо a подставь точки файла. Границы условные. Используй if, elif, else, чтобы одна точка не попала сразу в два списка. Для круга применяй dist.",
    output:"2 300000",
    code:`from math import dist

a = [(1, 1), (2, 1), (3, 1),
     (2, 30), (2, 31), (2, 32),
     (30, 2), (30.5, 2), (32, 2)]
cl1, cl2, cl3 = [], [], []
for x, y in a:
    if y >= 20:
        cl2.append((x, y))
    elif x < 24:
        cl1.append((x, y))
    else:
        cl3.append((x, y))

def center(cl):
    return min(cl, key=lambda p:
               sum(dist(p, q) for q in cl))

x3, y3 = center(cl3)
k = sum(abs(x-x3) < 0.9 and abs(y-y3) < 0.9
        for x, y in cl3)
dy = abs(center(cl2)[1] - center(cl1)[1])
print(k, int(dy * 10000))`},
    {n:27,title:"Звёзды · ближайшая точка и дальняя пара",task:"В одном кластере найти ближайшую к центру звезду типа M с классом III и наибольшее расстояние между звёздами G класса V.",hint:"Вместо rows подставь строки файла одного кластера с координатами и типом. Уточни формат метки. Для нескольких кластеров вычисляй пары внутри каждого по отдельности.",
    output:"(2.0, 1.0)\n4.0",
    code:`from math import dist
from itertools import combinations

rows = ['1 1 G2V', '2 1 M3III', '5 1 G4V',
        '3 1 K2III', '8 1 M5III']
cl, red, yellow = [], [], []
for row in rows:
    x, y, t = row.replace(',', '.').split()
    p = float(x), float(y)
    cl.append(p)
    if t[0] == 'M' and t[2:] == 'III':
        red.append(p)
    if t[0] == 'G' and t[2:] == 'V':
        yellow.append(p)

c = min(cl, key=lambda p:
        sum(dist(p, q) for q in cl))
if red:
    print(min(red, key=lambda p: dist(p, c)))
if len(yellow) >= 2:
    print(max(dist(a, b)
              for a, b in combinations(yellow, 2)))`}
  ];

  const number=n=>n===20||n===21?19:n;
  const label=n=>n===19?'№ 19–21':'№ '+n;
  const ordered=examples.map((r,i)=>({...r,i})).sort((a,b)=>a.n-b.n);
  const numbers=[...new Set(ordered.map(x=>x.n))];
  const panel=()=>byId('pythonPanel');
  const body=()=>byId('pythonBody');
  let active=null,lastOffset=0,selected=0,query='';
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
      <input id="pythonSearch" type="search" aria-label="Поиск по шаблонам" placeholder="Поиск по теме или коду" value="${safe(query)}">
      <div id="pythonItems"></div>`;
    body().scrollTop=0;
    byId('pythonNumber').onchange=e=>{
      selected=+e.target.value;query='';byId('pythonSearch').value='';items();
    };
    byId('pythonSearch').oninput=e=>{query=e.target.value;items()};
    items();
  }
  function items(){
    const term=query.trim().toLowerCase().replace(/^№\s*/, '');
    const task=/^\d+$/.test(term)?number(Number(term)):null;
    const matches=ordered.filter(r=>(!selected||r.n===selected)&&
      (task!==null?r.n===task:[r.title,r.task,r.hint,r.code].some(x=>x.toLowerCase().includes(term))));
    byId('pythonItems').innerHTML=matches.map(r=>`<button class="pyEntry" data-example="${r.i}">
      <span>${label(r.n)}</span><b>${safe(r.title)}</b>${glyph('next')}</button>`).join('')||
      '<p class="pyHint">Ничего не найдено. Измени запрос или выбери «Все задания».</p>';
  }
  function show(i){
    const r=examples[i];
    lastOffset=body().scrollTop;
    active=i;
    byId('pythonBack').setAttribute('aria-label','К списку шаблонов');
    byId('pythonTitle').textContent=label(r.n)+' · Python';
    body().innerHTML=`<h3>${safe(r.title)}</h3><p>${safe(r.task)}</p>
      ${r.n===19?'<p class="pyHint">№ 19 — проверь формулировку. После любого хода Пети нужен all, после неудачного хода достаточно any. № 20 — Петя гарантирует победу своим вторым ходом, но не первым. № 21 — Ваня гарантирует победу за один или два своих хода, но не гарантирует победу за один.</p>':''}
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
    query='';selected=numbers.includes(number(n))?number(n):0;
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
  return {init,link,back,open};
})();
