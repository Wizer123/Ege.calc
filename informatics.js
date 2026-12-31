/* The task number and variant reconstruct the same exercise offline. */
const infoBank = (() => {
  const variantsPerType = 20;
  const binary = n => n.toString(2);
  const pretty = n => n.toLocaleString('ru-RU');
  const baseDigits = (n, base) => n.toString(base).toUpperCase();

  function parity(i) {
    const limit = 105 + 17 * i + i % 3;
    let n = 1;
    let bits, first, result;
    do {
      bits = binary(n);
      first = bits + (bits.split('1').length - 1) % 2;
      result = parseInt(first + '0', 2);
      if (result > limit) break;
      n++;
    } while (n <= limit);
    return {
      prompt: [
        'Автомат записывает натуральное число N в двоичной системе без ведущих нулей.',
        'Справа он дописывает остаток от деления числа единиц в записи на 2. Затем повторяет этот шаг уже для новой записи.',
        'Полученное двоичное число переводят в десятичную систему и обозначают R.'
      ],
      question: `При каком наименьшем N результат R больше ${limit}?`,
      answer: [n],
      hint: 'После первого шага единиц всегда чётное количество. Подумай, каким будет второй бит.',
      steps: [
        'Первый бит делает число единиц чётным. Второй бит всегда равен 0, поэтому R равно 4N или 4N + 2.',
        `При N = ${n} получаем ${bits} → ${first} → ${first}0. В десятичной системе это ${result}.`,
        `При увеличении N результат строго растёт. Для предыдущего N = ${n - 1} получаем R = ${4 * (n - 1) + 2 * (ones(n - 1) % 2)}, поэтому найденное N минимально.`
      ],
      code: `for n in range(1, ${limit + 1}):
    bits = bin(n)[2:]
    for _ in range(2):
        bit = bits.count('1') % 2
        bits += str(bit)
    if int(bits, 2) > ${limit}:
        print(n)
        break`
    };
  }

  function ternary(i) {
    const limit = 230 + 37 * i;
    const multiplier = 3 + i % 4;
    let best = 0, input = 0, digits = '';
    for (let n = 1; n < limit; n++) {
      const before = baseDigits(n, 3);
      const added = n % 3 === 0 ? before.slice(-2) : baseDigits((n % 3) * multiplier, 3);
      const r = parseInt(before + added, 3);
      if (r < limit && r > best) {
        best = r;
        input = n;
        digits = before + added;
      }
    }
    return {
      prompt: [
        'Число N записывают в троичной системе без ведущих нулей. N — натуральное.',
        `Если N кратно 3, справа приписывают две последние цифры записи. Иначе остаток от деления N на 3 умножают на ${multiplier} и приписывают справа троичную запись произведения.`,
        'Результат R переводят в десятичную систему.'
      ],
      question: `Найди наибольшее значение R, которое меньше ${limit}.`,
      answer: [best],
      hint: 'После приписывания цифр результат всегда больше N. Граница для R ограничивает и перебор N.',
      steps: [
        `Достаточно проверить N от 1 до ${limit - 1}. При каждом N выбираем нужное правило и переводим итог из троичной системы.`,
        `При N = ${input} запись ${baseDigits(input, 3)} превращается в ${digits}. Получаем R = ${best}.`,
        `Среди всех результатов меньше ${limit} это наибольший.`
      ],
      code: `def tri(n):
    s = ''
    while n:
        s = str(n % 3) + s
        n //= 3
    return s

best = 0
for n in range(1, ${limit}):
    s = tri(n)
    if n % 3 == 0:
        s += s[-2:]
    else:
        s += tri((n % 3) * ${multiplier})
    r = int(s, 3)
    if r < ${limit}:
        best = max(best, r)
print(best)`
    };
  }

  function adjacent(i) {
    const high = 10 + i % 5, low = 5 + Math.floor(i / 5);
    const target = `${high}${low}`;
    let number = 1000;
    for (let b = high - 9; b <= low; b++) {
      const a = high - b, c = low - b;
      for (const [first, last] of [[a, c], [c, a]]) {
        if (first > 0) number = Math.min(number, 100 * first + 10 * b + last);
      }
    }
    const [a, b, c] = String(number).split('').map(Number);
    return {
      prompt: [
        'Панель доступа принимает трёхзначное десятичное число. Она складывает первую цифру со второй, а вторую — с третьей.',
        `Две суммы записываются подряд без пробелов, начиная с большей. На дисплее появилось число ${target}.`
      ],
      question: 'Какое наименьшее число могли ввести?',
      answer: [number],
      hint: 'На дисплее могут быть и двузначные суммы. Ни одна из них не превышает 18.',
      steps: [
        `Суммы соседних цифр равны ${high} и ${low}. Проверим числа от 100 до 999 в порядке возрастания.`,
        `Первое совпадение даёт ${number}. Получаем ${a} + ${b} = ${a + b} и ${b} + ${c} = ${b + c}.`,
        `Ставим большую сумму первой и получаем ${target}.`
      ],
      code: `for n in range(100, 1000):
    a, b, c = map(int, str(n))
    x, y = a + b, b + c
    hi, lo = max(x, y), min(x, y)
    if str(hi) + str(lo) == '${target}':
        print(n)
        break`
    };
  }

  function palette(i) {
    const w = [640, 800, 1024, 1280, 1600][i % 5];
    const h = [480, 600, 768, 720, 900][i % 5];
    const header = 4 + (i % 4) * 2;
    const kib = header + Math.ceil(w * h * (4 + i % 10) / 8192) + i % 8;
    const bits = (kib - header) * 8192;
    const depth = Math.floor(bits / (w * h));
    return {
      prompt: [
        `Для снимка размером ${w} × ${h} пикселей выделили ${kib} Кбайт. Заголовок занимает ${header} Кбайт.`,
        'Изображение хранится без сжатия. На каждый пиксель отводится одинаковое целое число бит. В одном Кбайте 1024 байта.'
      ],
      question: 'Сколько цветов может содержать самая большая палитра такого снимка?',
      answer: [2 ** depth],
      hint: 'Вычти размер заголовка до того, как будешь делить объём в битах на число пикселей.',
      steps: [
        `Для пикселей остаётся (${kib} − ${header}) × 1024 × 8 = ${pretty(bits)} бит.`,
        `Делим на ${pretty(w * h)} пикселей и берём целую часть. Получаем ${depth} бит на пиксель.`,
        `Каждый бит удваивает число кодов. Получаем 2^${depth} = ${pretty(2 ** depth)} цветов.`
      ],
      code: `bits = (${kib} - ${header}) * 1024 * 8
depth = bits // (${w} * ${h})
print(2 ** depth)`
    };
  }

  function audio(i) {
    const channels = [2, 1, 4][i % 3];
    const hz = [44100, 32000, 48000, 22050][i % 4];
    const depth = [16, 24, 8][(i + 1) % 3];
    const seconds = 75 + 11 * i;
    const rate = 128000 + (i % 5) * 64000;
    const bits = channels * hz * depth * seconds;
    const time = Math.ceil(bits / rate);
    return {
      prompt: [
        `Длительность аудиозаписи без сжатия — ${seconds} с. Число каналов — ${channels}, частота дискретизации — ${pretty(hz)} Гц, глубина кодирования — ${depth} бит на отсчёт каждого канала.`,
        `Канал связи передаёт ${pretty(rate)} бит/с. Служебных данных нет.`
      ],
      question: 'Сколько целых секунд нужно выделить на передачу всей записи? Округли вверх.',
      answer: [time],
      hint: 'Частота задаёт число отсчётов в секунду для одного канала. Единицы скорости уже указаны в битах.',
      steps: [
        `За секунду записывается ${channels} × ${pretty(hz)} × ${depth} = ${pretty(channels * hz * depth)} бит.`,
        `Умножаем на ${seconds} с. Файл занимает ${pretty(bits)} бит.`,
        `Делим на ${pretty(rate)} бит/с и округляем вверх, чтобы передать последний бит. Нужно ${time} с.`
      ],
      code: `bits = ${channels} * ${hz} * ${depth} * ${seconds}
rate = ${rate}
print((bits + rate - 1) // rate)`
    };
  }

  function camera(i) {
    const w = [1024, 1280, 1600, 1920][i % 4];
    const h = [768, 720, 1200, 1080][i % 4];
    const colors = [130, 712, 2000, 4050, 64000][i % 5];
    const depth = Math.ceil(Math.log2(colors));
    const percent = [25, 40, 20, 50][i % 4];
    const size = 35 + 3 * i;
    const bits = w * h * depth * (100 - percent) / 100;
    const count = Math.floor(size * 2 ** 23 / bits);
    return {
      prompt: [
        `Камера делает кадры ${w} × ${h} пикселей. Для ${pretty(colors)} цветов используется минимальное одинаковое целое число бит на пиксель.`,
        `При сжатии объём каждого кадра уменьшается на ${percent}%. Для архива доступно ${size} Мбайт. Заголовков нет. В одном Мбайте 2²⁰ байт.`
      ],
      question: 'Сколько полных кадров поместится в архив?',
      answer: [count],
      hint: 'Найди минимальную степень двойки, достаточную для палитры. При сжатии остаётся только часть исходного объёма.',
      steps: [
        `2^${depth - 1} < ${pretty(colors)} ≤ 2^${depth}, поэтому на пиксель нужно ${depth} бит.`,
        `После сжатия остаётся ${100 - percent}% от объёма. Кадр занимает ${pretty(bits)} бит.`,
        `В архиве ${pretty(size * 2 ** 23)} бит. Берём целую часть частного и получаем ${count}.`
      ],
      code: `depth = (${colors} - 1).bit_length()
raw = ${w} * ${h} * depth
bits = raw * ${100 - percent} // 100
print(${size} * 2**20 * 8 // bits)`
    };
  }

  const octet = n => binary(n).padStart(8, '0');
  const ones = n => binary(n).split('1').length - 1;

  function network(i) {
    const part = (83 + i * 67) % 224 + 25, hostBits = 2 + i % 5;
    const octetMask = 256 - 2 ** hostBits;
    const prefix = `172.${16 + i % 16}`;
    const address = `${prefix}.${part}.${53 + i}`;
    const mask = `255.255.${octetMask}.0`;
    const subnet = part & octetMask;
    return {
      prompt: [
        `Узел с IP-адресом ${address} подключён к сети с маской ${mask}.`,
        'Чтобы получить адрес сети, к соответствующим битам IP-адреса и маски применяют логическую операцию И.'
      ],
      question: 'Чему равен третий слева байт адреса сети после применения маски? Ответ запиши в десятичной системе.',
      answer: [subnet],
      hint: 'Операция И сохраняет единицу, только если она есть в обоих числах на одной позиции.',
      steps: [
        `Третий байт IP-адреса равен ${part}, а маски — ${octetMask}. Запишем оба числа восемью битами.`,
        `${octet(part)} И ${octet(octetMask)} = ${octet(subnet)}. Маска задаёт нули в ${hostBits} младших разрядах этого байта.`,
        `Получаем адрес сети ${prefix}.${subnet}.0. Нужный байт равен ${subnet}.`
      ],
      code: `from ipaddress import ip_network

net = ip_network(
    '${address}/${mask}',
    strict=False
)
print(net.network_address.packed[2])`
    };
  }

  function networkCount(i) {
    const hostBits = 7 + i % 6, multiple = 3 + i % 4;
    const part = 12 + 5 * i, block = 32 * (1 + i % 6);
    const address = `10.${part}.${block}.0/${32 - hostBits}`;
    const fixed = ones(10) + ones(part) + ones(block);
    const combinations = [1];
    for (let bit = 0; bit < hostBits; bit++) {
      for (let k = bit + 1; k > 0; k--) {
        combinations[k] = (combinations[k] || 0) + combinations[k - 1];
      }
    }
    const valid = combinations.map((_, k) => k).filter(k => (k + fixed) % multiple === 0);
    const count = valid.reduce((total, k) => total + combinations[k], 0);
    return {
      prompt: [
        `Дана сеть ${address}. Первые ${32 - hostBits} бит каждого IPv4-адреса задают сеть, остальные могут меняться.`,
        'Считай все адреса сети, включая адрес самой сети и широковещательный адрес.'
      ],
      question: `У скольких адресов число единиц во всей двоичной записи кратно ${multiple}?`,
      answer: [count],
      hint: 'Перебирай саму сеть целиком. Метод hosts() пропустит два крайних адреса.',
      steps: [
        `Фиксированная часть содержит ${fixed} единиц. В оставшихся ${hostBits} битах есть ${2 ** hostBits} вариантов записи.`,
        `К числу ${fixed} прибавляем k единиц из изменяемой части. Сумма делится на ${multiple} при k ∈ {${valid.join(', ')}}.`,
        `Число способов выбрать k мест для единиц из ${hostBits} равно C(${hostBits}, k). Суммируем для подходящих k и получаем ${valid.map(k => combinations[k]).join(' + ')} = ${count}. В коде проверяем каждый адрес.`
      ],
      code: `from ipaddress import ip_network

net = ip_network('${address}')
count = 0
for ip in net:
    ones = bin(int(ip)).count('1')
    if ones % ${multiple} == 0:
        count += 1
print(count)`
    };
  }

  function commonMask(i) {
    const shared = 1 + i % 7;
    const a = (39 + i * 9) & 255;
    const b = a ^ (1 << (7 - shared)) ^ (i % (1 << (7 - shared)));
    const prefix = '192.168';
    const addrA = `${prefix}.${a}.${11 + i}`;
    const addrB = `${prefix}.${b}.${149 - i}`;
    const mask = 256 - 2 ** (8 - shared);
    return {
      prompt: [
        `Компьютеры с адресами ${addrA} и ${addrB} находятся в одной сети IPv4.`,
        'В двоичной записи маски сначала идут единицы, за ними — только нули. Сетевая часть адреса одинакова для обоих компьютеров.'
      ],
      question: 'Какое наибольшее число единиц может содержать маска этой сети?',
      answer: [16 + shared],
      hint: 'Сравнивай биты адресов слева направо. Как только они разошлись, продолжить сетевую часть уже нельзя.',
      steps: [
        'Два первых байта полностью совпадают. Это 16 общих бит.',
        `Третьи байты — ${octet(a)} и ${octet(b)}. Длина общего начала этих байтов равна ${shared}.`,
        `Максимальная маска 255.255.${mask}.0 содержит 16 + ${shared} = ${16 + shared} единиц.`
      ],
      code: `from ipaddress import ip_address

a = ip_address('${addrA}')
b = ip_address('${addrB}')
# XOR выделяет несовпадающие биты
diff = int(a) ^ int(b)
print(32 - diff.bit_length())`
    };
  }

  function largePower(i) {
    const base = [3, 4, 5, 7, 8][i % 5];
    const exponent = 83 + 7 * i, lower = 19 + i;
    const factor = 2 + i % 3;
    const sub = 18 + 13 * i;
    const digit = base - 1;
    const value = BigInt(base * base) ** BigInt(exponent)
      + BigInt(factor) * BigInt(base) ** BigInt(lower) - BigInt(sub);
    const representation = baseDigits(value, base);
    const count = representation.split(String(digit)).length - 1;
    return {
      prompt: [
        'Вычисляют значение выражения',
        `${base * base}^${exponent} + ${factor} · ${base}^${lower} − ${sub}`,
        `Результат записывают в системе счисления с основанием ${base} без ведущих нулей.`
      ],
      question: `Сколько раз в этой записи встречается цифра ${digit}?`,
      answer: [count],
      hint: `Остаток при делении числа на ${base} даёт последнюю цифру. В Python возведение в степень записывается через **.`,
      steps: [
        `Считаем выражение целиком. В Python целые числа могут хранить все цифры результата.`,
        `На каждом шаге проверяем остаток от деления на ${base}, затем отбрасываем последнюю цифру целочисленным делением.`,
        `Всего получаем ${representation.length} цифр. Последние 10 — ${representation.slice(-10)}. Счётчик цифры ${digit} равен ${count}.`
      ],
      code: `n = ${base * base}**${exponent} + ${factor} * ${base}**${lower} - ${sub}
count = 0
while n:
    if n % ${base} == ${digit}:
        count += 1
    n //= ${base}
print(count)`
    };
  }

  function unknownDigit(i) {
    const base = 7 + i % 4;
    const a = 1 + Math.floor(i / 4);
    const b = 1 + (i * 3 + 1) % (base - 1);
    const left = `${a}x${b}2`, right = `3${b}1x`;
    const divisor = [11, 17, 17, 19, 23, 17, 23, 23, 17, 17, 19, 23, 23, 23, 19, 23, 11, 23, 19, 23][i];
    const constant = parseInt(left.replace('x', 0), base) + parseInt(right.replace('x', 0), base);
    const coefficient = base ** 2 + 1;
    let digit = 0;
    while (digit < base && (constant + digit * coefficient) % divisor !== 0) digit++;
    const sum = constant + digit * coefficient;
    return {
      prompt: [
        `В системе счисления с основанием ${base} записаны числа ${left} и ${right}. Символ x обозначает одну и ту же неизвестную цифру.`,
        `При наименьшем допустимом x, для которого сумма этих чисел кратна ${divisor}, сумму делят на ${divisor}.`
      ],
      question: 'Чему равно частное в десятичной системе?',
      answer: [sum / divisor],
      hint: `Перебери цифры от 0 до ${base - 1} и подставляй одно и то же значение в обе записи.`,
      steps: [
        `В первом числе x стоит в разряде ${base}², во втором — в разряде единиц. В десятичной системе сумма равна ${constant} + ${coefficient}x.`,
        `Первое значение, дающее нулевой остаток при делении на ${divisor}, — x = ${digit}. Сумма равна ${sum}.`,
        `В ответ идёт частное. ${sum} / ${divisor} = ${sum / divisor}.`
      ],
      code: `for x in range(${base}):
    a = int(f'${left.replace('x', '{x}')}', ${base})
    b = int(f'${right.replace('x', '{x}')}', ${base})
    if (a + b) % ${divisor} == 0:
        print((a + b) // ${divisor})
        break`
    };
  }

  function zeros(i) {
    const base = [3, 4, 5, 6, 7][i % 5], power = 16 + i;
    const limit = 680 + 29 * i, count = 2 + i % 2;
    const start = BigInt(base) ** BigInt(power);
    let x = limit;
    while (x > 0 && baseDigits(start - BigInt(x), base).split('0').length - 1 !== count) x--;
    const tail = baseDigits(start - BigInt(x), base).slice(-10);
    return {
      prompt: [
        `Из числа ${base}^${power} вычитают натуральное число x, не превышающее ${limit}.`,
        `Разность записывают в системе счисления с основанием ${base} без ведущих нулей. В записи должно быть ровно ${count} нуля.`
      ],
      question: 'Найди наибольшее подходящее x. Укажи его в десятичной системе.',
      answer: [x],
      hint: 'Двигайся от верхней границы вниз. Первое совпадение даст максимум.',
      steps: [
        `Проверяем x от ${limit} до 1. Для каждой разности по очереди получаем цифры делением на ${base}.`,
        `При x = ${x} десять последних цифр — ${tail}. Все предыдущие цифры равны ${base - 1}.`,
        `В записи ровно ${count} нуля. Перебор сверху гарантирует, что это максимальное x.`
      ],
      code: `for x in range(${limit}, 0, -1):
    n = ${base}**${power} - x
    zeros = 0
    while n:
        if n % ${base} == 0:
            zeros += 1
        n //= ${base}
    if zeros == ${count}:
        print(x)
        break`
    };
  }

  function recurrence(i) {
    const n = 32 + i * 3, add = 2 + i % 5;
    const values = [0, 1 + add, 2 + add];
    for (let k = 3; k <= n; k++) {
      values[k] = k % 2 ? values[k - 2] + add * k : values[k - 1] + k;
    }
    const prev = n % 2 ? n - 2 : n - 1;
    return {
      prompt: [
        'Для натуральных n функция F задана правилами',
        `F(n) = n + ${add} при n ≤ 2\nF(n) = F(n − 1) + n при чётном n > 2\nF(n) = F(n − 2) + ${add}n при нечётном n > 2`
      ],
      question: `Чему равно F(${n})?`,
      answer: [values[n]],
      hint: 'Заполни таблицу от меньших аргументов к большим. Первые два значения можно сразу вычислить.',
      steps: [
        `Из первого правила F(1) = ${values[1]} и F(2) = ${values[2]}. Начиная с 3 выбираем формулу по чётности n.`,
        `Для расчёта F(${n}) нужен аргумент ${prev}. Его значение F(${prev}) = ${values[prev]}.`,
        `F(${n}) = ${values[prev]} + ${n % 2 ? `${add} × ` : ''}${n} = ${values[n]}.`
      ],
      code: `def f(n):
    if n <= 2:
        return n + ${add}
    if n % 2 == 0:
        return f(n - 1) + n
    return f(n - 2) + ${add} * n

print(f(${n}))`
    };
  }

  function forward(i) {
    const start = 24 + 3 * i, stop = 2027 + i, step = 2 + i % 4;
    const hops = Math.ceil((stop - start) / step);
    const end = start + step * hops;
    const sum = hops * (start + end - step) / 2;
    return {
      prompt: [
        'Функция F определена для натуральных чисел.',
        `F(n) = 2n при n ≥ ${stop}\nF(n) = n + F(n + ${step}) при n < ${stop}`
      ],
      question: `Вычисли F(${start}).`,
      answer: [sum + end * 2],
      hint: `Аргумент растёт с шагом ${step}. Первое значение, при котором остановится рекурсия, может быть больше ${stop}.`,
      steps: [
        `От ${start} двигаемся с шагом ${step} до первого аргумента, который не меньше ${stop}. Получаем ${end}.`,
        `Сумма всех предыдущих аргументов от ${start} до ${end - step} равна ${pretty(sum)}. Удобно накопить её в цикле.`,
        `Последний вызов даёт 2 × ${end} = ${2 * end}. Складываем и получаем ${pretty(sum + 2 * end)}.`
      ],
      code: `n = ${start}
total = 0
while n < ${stop}:
    total += n
    n += ${step}
print(total + 2 * n)`
    };
  }

  function mutual(i) {
    const n = 48 + 5 * i, a = 2 + i % 4, b = 3 + i % 7;
    let f = 1, g = b, previousG;
    for (let k = 2; k <= n; k++) {
      previousG = g;
      [f, g] = [g + a * k, f + k + b];
    }
    return {
      prompt: [
        `Две функции заданы для натуральных чисел. Известно, что F(1) = 1 и G(1) = ${b}.`,
        `При n > 1 выполняются равенства\nF(n) = G(n − 1) + ${a}n\nG(n) = F(n − 1) + n + ${b}`
      ],
      question: `Найди значение F(${n}).`,
      answer: [f],
      hint: 'Для каждой новой строки таблицы нужны оба значения из предыдущей. Сохрани их до обновления.',
      steps: [
        `Начинаем с пары (1, ${b}). Для n = 2 получаем F(2) = ${b + 2 * a}, G(2) = ${3 + b}.`,
        `Вычисляем пары по порядку. На предпоследнем шаге G(${n - 1}) = ${pretty(previousG)}.`,
        `F(${n}) = ${pretty(previousG)} + ${a} × ${n} = ${pretty(f)}.`
      ],
      code: `f, g = 1, ${b}
for n in range(2, ${n + 1}):
    new_f = g + ${a} * n
    new_g = f + n + ${b}
    f, g = new_f, new_g
print(f)`
    };
  }

  // Variants with the same index in 19, 20 and 21 share one game.
  function gameRules(type, i) {
    const step = 3 + i % 5;
    const stones = `${step} ${step < 5 ? 'камня' : 'камней'}`;
    if (type === 0) {
      const goal = 42 + 3 * i;
      return {
        setup: `В куче S камней, 1 ≤ S ≤ ${goal - 1}. За ход можно добавить 1 камень, добавить ${stones} или удвоить кучу.`,
        finish: `Побеждает тот, после чьего хода число камней в куче достигнет ${goal} или превысит это число.`,
        low: 1, high: goal - 1,
        start: s => s,
        moves: s => [s + 1, s + step, s * 2],
        over: s => s >= goal,
        python: `def moves(p):
    return p + 1, p + ${step}, p * 2`,
        endTest: `p >= ${goal}`,
        entry: 's'
      };
    }
    if (type === 1) {
      const first = 5 + i % 6, goal = 56 + 2 * i;
      return {
        setup: `В двух кучах ${first} и S камней, 1 ≤ S ≤ ${goal - first - 1}. За ход игрок выбирает одну кучу и добавляет в неё 2 камня или удваивает число камней в ней.`,
        finish: `Побеждает тот, после чьего хода сумма камней в двух кучах станет не меньше ${goal}.`,
        low: 1, high: goal - first - 1,
        start: s => [first, s],
        moves: ([a, b]) => [[a + 2, b], [a * 2, b], [a, b + 2], [a, b * 2]],
        over: ([a, b]) => a + b >= goal,
        python: `def moves(p):
    a, b = p
    return ((a + 2, b), (a * 2, b),
            (a, b + 2), (a, b * 2))`,
        endTest: `sum(p) >= ${goal}`,
        entry: `(${first}, s)`
      };
    }
    const goal = 12 + i;
    return {
      setup: `В куче S камней, ${goal + 1} ≤ S ≤ ${5 * goal}. За ход можно убрать 1 камень, убрать ${stones} или оставить половину кучи с округлением вниз.`,
      finish: `Побеждает тот, после чьего хода количество камней в куче станет не больше ${goal}.`,
      low: goal + 1, high: goal * 5,
      start: s => s,
      moves: s => [s - 1, s - step, Math.floor(s / 2)],
      over: s => s <= goal,
      python: `def moves(p):
    return p - 1, p - ${step}, p // 2`,
      endTest: `p <= ${goal}`,
      entry: 's'
    };
  }

  function game(n, type, i) {
    const rules = gameRules(type, i);
    const {start, moves, over, low, high} = rules;
    const winOne = p => moves(p).some(over);
    const loseOne = p => !winOne(p) && moves(p).every(winOne);
    const winTwo = p => !winOne(p) && moves(p).some(loseOne);
    const loseTwo = p => !winOne(p) && !loseOne(p) && moves(p).every(q => winOne(q) || winTwo(q));
    const accepts = {19: loseOne, 20: winTwo, 21: loseTwo}[n];
    const answer = [];
    const wanted = n === 20 ? 2 : 1;
    for (let s = low; s <= high && answer.length < wanted; s++) {
      if (accepts(start(s))) answer.push(s);
    }

    const format = p => Array.isArray(p) ? `(${p.join(', ')})` : String(p);
    const possible = moves(start(answer[0]));
    const winningReply = p => format(moves(p).find(over));
    const questions = {
      19: () => ({
        question: 'Найди наименьшее S, при котором Петя не может выиграть сразу, а Ваня выигрывает первым ходом при любой игре Пети.',
        hint: 'После каждого допустимого хода Пети у Вани должен быть хотя бы один ход к победе.',
        steps: [
          'Отбрасываем позиции, из которых Петя сразу побеждает. Для остальных проверяем все его первые ходы.',
          `При S = ${answer[0]} для каждого хода Пети есть победный ответ Вани. Стрелка показывает ход Вани. ${possible.map(p => `${format(p)} → ${winningReply(p)}`).join(', ')}.`,
          'Перебираем S от меньшего к большему. Первое подходящее значение и есть ответ.'
        ]
      }),
      20: () => ({
        question: 'При каких двух наименьших S Петя не может выиграть сразу, но может гарантировать победу своим вторым ходом? Укажи их по возрастанию.',
        hint: 'Нужен хотя бы один первый ход Пети, после которого любой ход Вани оставит Пете победу за один ход.',
        steps: [
          'Исключаем немедленную победу Пети. Ищем ход в позицию, где Ваня не выигрывает сразу и любой его ответ даёт Пете выигрышный ход.',
          `Подходящие первые ходы Пети — ${answer.map(s => `${format(start(s))} → ${format(moves(start(s)).find(loseOne))}`).join(' и ')}.`,
          'Меньшие значения проверены перебором. Берём первые два в порядке возрастания.'
        ]
      }),
      21: () => ({
        question: 'Найди наименьшее S, при котором Ваня гарантирует победу за один или два своих хода, но не может гарантировать её за один ход.',
        hint: 'Проверь все первые ходы Пети. Хотя бы в одном случае Ване должен понадобиться второй ход.',
        steps: [
          'Петя не должен выиграть немедленно. После любого его хода Ваня должен иметь стратегию победы за один или два хода.',
          `При S = ${answer[0]} после хода Пети возможны позиции ${possible.map(format).join(', ')}. Ване нужны два хода в случае ${format(possible.find(winTwo))}.`,
          'Исключаем позиции с гарантированным выигрышем Вани за один ход. Из остальных выбираем минимальное S.'
        ]
      })
    };
    const depth = n - 17;
    const earlier = n === 19 ? '' : ` and not win(p, ${depth - 2})`;
    return {
      prompt: ['Петя и Ваня ходят по очереди. Первым ходит Петя.', rules.setup, rules.finish],
      answer,
      ...questions[n](),
      code: `${rules.python}

# left — общий запас ходов.
# При нечётном left ходит тот,
# чью победу мы проверяем.
def win(p, left):
    if ${rules.endTest}:
        return left % 2 == 0
    if left == 0:
        return False
    ways = [win(t, left - 1)
            for t in moves(p)]
    if left % 2:
        return any(ways)  # свой ход
    return all(ways)  # ход соперника

result = []
for s in range(${low}, ${high + 1}):
    p = ${rules.entry}
    if win(p, ${depth})${earlier}:
        result.append(s)
print(*result[:${wanted}])`
    };
  }

  function quaternary(i) {
    const cutoff=530+61*i, divisor=3+i%5;
    const transform=n=>{
      const s=n.toString(4);
      const suffix=n%divisor?(n%divisor).toString(4):s.slice(-2);
      return s+suffix;
    };
    let best=0, chosen;
    for(let n=4;n<cutoff;n++){
      const r=parseInt(transform(n),4);
      if(r<cutoff && r>best){best=r;chosen=n}
    }
    return {
      prompt:[`Число N ≥ 4 записывают в четверичной системе без ведущих нулей. Если N делится на ${divisor}, справа приписывают последние две цифры этой записи, сохраняя нули.`,
        `Иначе справа приписывают запись остатка от деления N на ${divisor} в той же системе без ведущих нулей. Полученное число обозначают R.`],
      question:`Найди наибольшее R, строго меньшее ${cutoff}. Ответ запиши в десятичной системе.`,
      answer:[best],hint:'Приписать две цифры в основании 4 означает умножить на 16 и прибавить значение этих цифр.',
      steps:[`R всегда больше N. Достаточно проверить N от 4 до ${cutoff-1}.`,
        `Если остаток нулевой, две последние цифры имеют значение N mod 16. В другой ветви остаток от 1 до 3 занимает одну цифру, от 4 и выше — две.`,
        `При N = ${chosen} запись ${chosen.toString(4)} переходит в ${transform(chosen)}. Максимум под ограничением равен ${best}.`],
      code:`best = 0
for n in range(4, ${cutoff}):
    r = n % ${divisor}
    if r == 0:
        value = 16*n + n%16
    else:
        value = (4 if r < 4 else 16)*n + r
    if value < ${cutoff}:
        best = max(best, value)
print(best)`
    };
  }

  function twoDigits(i) {
    const b=7+i%4, a=2+Math.floor(i/4), d=2+i%5;
    const left=a+'x3y',right='2y'+d+'x';
    const base=parseInt(left.replace(/[xy]/g,'0'),b)+parseInt(right.replace(/[xy]/g,'0'),b);
    const values=[];
    for(let x=0;x<b;x++)for(let y=x+1;y<b;y++)values.push({x,y,sum:base+(b*b+1)*(x+y)});
    const div=[13,17,11,7,5,3,2].find(k=>values.some(v=>v.sum%k===0));
    const {x,y,sum}=values.filter(v=>v.sum%div===0).at(-1);
    return {prompt:[`В системе счисления с основанием ${b} даны числа ${left} и ${right}. Буквы x и y обозначают цифры, причём x < y. Одинаковым буквам соответствуют одинаковые цифры.`,
      `Сумма чисел делится на ${div}. Из всех подходящих пар выбери пару с наибольшим x, а при равенстве — с наибольшим y.`],
      question:`Чему равно частное от деления этой суммы на ${div} в десятичной системе?`,
      answer:[sum/div],hint:'Сначала перебери x от старшей допустимой цифры к младшей. Для каждого x проверяй y по убыванию.',
      steps:[`При замене обеих букв нулями сумма равна ${base}. Каждая буква встречается в разряде ${b}² и в единицах.`,
        `Проверяем ${base} + ${b*b+1} × (x + y) на делимость. При переборе по убыванию первая подходящая пара — x = ${x}, y = ${y}.`,
        `Сумма равна ${sum}. Делим на ${div} и получаем ${sum/div}.`],
      code:`for x in reversed(range(${b})):
    for y in reversed(range(x+1, ${b})):
        s = int(f'${a}{x}3{y}', ${b}) + int(f'2{y}${d}{x}', ${b})
        if s % ${div} == 0:
            print(s // ${div})
            break
    else:
        continue
    break`};
  }

  function callTree(i) {
    const n=31+i, k=2+i%4, calls=Array(k).fill(1);
    for(let j=k;j<=n;j++)calls.push(1+calls[j-1]+calls[j-k]);
    return {prompt:[`Функция F принимает целое неотрицательное n. Если n < ${k}, функция сразу возвращает 1. Иначе она вызывает F(n − 1) и F(n − ${k}) по одному разу и возвращает сумму их значений.`,
      'Вычисленные значения не запоминаются. Каждый повторный вызов выполняется заново.'],
      question:`Сколько всего вызовов, включая начальный и все базовые, произойдёт при вычислении F(${n})?`,
      answer:[calls[n]],hint:'Считай вызовы отдельной функцией. У каждого небазового вызова есть два поддерева и собственная вершина.',
      steps:[`Для n < ${k} число вызовов C(n) равно 1. В частности, C(0) = 1.`,
        `Для остальных C(n) = 1 + C(n − 1) + C(n − ${k}). Например, C(${k}) = 3.`,
        `Значения можно вычислять один раз и использовать повторно для подсчёта. C(${n}) = 1 + ${calls[n-1]} + ${calls[n-k]} = ${calls[n]}.`],
      code:`from functools import cache

@cache
def calls(n):
    if n < ${k}:
        return 1
    return 1 + calls(n-1) + calls(n-${k})

print(calls(${n}))`};
  }

  // Additional templates use a local index, independent of the legacy parameter ranges.
  function frames(i) {
    const w=640+32*i, h=480+16*(i%7), fps=20+5*(i%4);
    const depth=5+i%8, seconds=12+i, colors=2**depth-1-i%3;
    const bytes=w*h*depth*fps*seconds/8;
    const answer=Math.ceil(bytes/2**20);
    return {
      prompt:[`Камера записывает видео без звука с частотой ${fps} кадров в секунду. Размер кадра — ${w} × ${h} пикселей. Запись длится ${seconds} с.`,
        `Каждый пиксель кодируется одинаковым минимальным целым числом бит для палитры из ${colors} цветов. Сжатия и служебных данных нет. В одном Мбайте 2²⁰ байт.`],
      question:'Сколько целых Мбайт необходимо выделить для записи? Округли вверх.',
      answer:[answer],hint:'Округляй объём всей записи, а не одного кадра.',
      steps:[`На один пиксель нужно ${depth} бит. Всего кадров — ${fps*seconds}.`,
        `Размер видео равен ${w} × ${h} × ${depth} × ${fps*seconds} / 8 = ${bytes} байт.`,
        `Делим на 2²⁰ и округляем вверх. Получаем ${answer} Мбайт.`],
      code:`depth = (${colors} - 1).bit_length()
bits = ${w} * ${h} * depth * ${fps} * ${seconds}
print((bits + 2**23 - 1) // 2**23)`
    };
  }

  function subnet(i) {
    const prefix=16+i%9, add=2+i%4, part=20+i*3;
    const host=32-prefix-add;
    const amount=2**host-2;
    return {
      prompt:[`Сеть 10.${part}.0.0/${prefix} делят на ${2**add} равных подсетей. Для этого длину префикса увеличивают на одинаковое число бит.`,
        'В каждой подсети адрес сети и широковещательный адрес недоступны для назначения устройствам.'],
      question:'Скольким устройствам можно назначить адреса в одной подсети?',
      answer:[amount],hint:'Сколько дополнительных бит потребуется для нумерации подсетей?',
      steps:[`Число подсетей равно 2^${add}. Новый префикс — /${prefix+add}.`,
        `Осталось ${host} бит для адресов внутри одной подсети.`,
        `Вычитаем два зарезервированных адреса. Получаем ${2**host} − 2 = ${amount}.`],
      code:`from ipaddress import ip_network
net = ip_network('10.${part}.0.0/${prefix}')
part = next(net.subnets(prefixlen_diff=${add}))
print(part.num_addresses - 2)`
    };
  }

  function digitSum(i) {
    const b=3+i%6, n=105+7*i, m=19+i, x=11+4*i;
    const digits=(BigInt(b)**BigInt(n)-BigInt(b)**BigInt(m)+BigInt(x)).toString(b);
    const tail=x.toString(b), extra=[...tail].reduce((s,d)=>s+Number(d),0);
    const answer=[...digits].reduce((s,d)=>s+Number(d),0);
    return {
      prompt:[`Число ${b}^${n} − ${b}^${m} + ${x} записали в системе счисления с основанием ${b}. Все числа в выражении указаны в десятичной системе.`],
      question:'Найди сумму цифр записи. Ответ дай в десятичной системе.',
      answer:[answer],hint:'Вынеси меньшую степень за скобки в разности степеней.',
      steps:[`В разности подряд идут ${n-m} цифр ${b-1}, за ними ${m} нулей.`,
        `Прибавляем ${x}. В основании ${b} это ${tail}, поэтому старшие цифры не изменятся.`,
        `Сумма равна ${n-m} × ${b-1} + ${extra} = ${answer}.`],
      code:`value = ${b}**${n} - ${b}**${m} + ${x}
s = 0
while value:
    value, digit = divmod(value, ${b})
    s += digit
print(s)`
    };
  }

  function newWords(i) {
    const letters='АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ';
    const alphabet=letters.slice(i%18,i%18+4+i%3);
    const n=5+Math.floor(i/18), base=alphabet.length, first=alphabet[i%base];
    const end=alphabet[(i+1)%base];
    let last=0,all=1;
    for(let k=1;k<n;k++){
      last=all-last;
      all*=base-1;
    }
    return {
      prompt:[`Из букв ${[...alphabet].join(', ')} составляют слова длины ${n}. Первая буква — ${first}. Последняя буква не должна быть ${end}. Одинаковые буквы не могут стоять рядом, другие повторы разрешены.`],
      question:'Сколько разных слов удовлетворяет условиям?',answer:[all-last],
      hint:'Отдельно считай слова, заканчивающиеся на запрещённую букву.',
      steps:[`После первой буквы на каждом шаге есть ${base-1} вариантов. Без проверки последней буквы получаем ${all} слов.`,
        `Чтобы закончить на ${end}, нужно добавить её к слову, заканчивающемуся на другую букву. Начальные значения для общего и запрещённого количества — 1 и 0.`,
        `После ${n-1} шагов запрещённых слов ${last}. Ответ — ${all-last}.`],
      code:`from itertools import product
ans = 0
for tail in product('${alphabet}', repeat=${n-1}):
    w = '${first}' + ''.join(tail)
    if w[-1] != '${end}' and all(a != b for a,b in zip(w,w[1:])):
        ans += 1
print(ans)`
    };
  }

  function alphabetIndex(i) {
    const alphabet='АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ'.slice(i%18,i%18+5+i%2);
    const b=alphabet.length, pos=170+53*i;
    const digits=(pos-1).toString(b).padStart(5,'0');
    const word=[...digits].map(d=>alphabet[Number(d)]).join('');
    const letter=word[i%5];
    const answer=[...word].filter(c=>c===letter).length;
    return {
      prompt:[`Все пятибуквенные слова из букв ${[...alphabet].join(', ')} выписаны в алфавитном порядке. Буквы могут повторяться. Нумерация начинается с единицы.`],
      question:`Сколько раз буква ${letter} встречается в слове с номером ${pos}?`,answer:[answer],
      hint:'Вычти единицу из номера и переведи результат в систему с основанием, равным размеру алфавита.',
      steps:[`Номер с нуля — ${pos-1}. В основании ${b} с ведущими нулями это ${digits}.`,
        `Назначаем буквам номера от 0 до ${b-1}. Получилось слово ${word}.`,
        `Количество вхождений буквы ${letter} — ${answer}.`],
      code:`from itertools import product
from itertools import islice
words = product('${alphabet}', repeat=5)
word = next(islice(words, ${pos-1}, None))
print(word.count('${letter}'))`
    };
  }

  function exactSteps(i){
    const first=2+i%4, add=2+i%3, turns=7+i%5;
    let layer=new Map([[first,1]]);
    for(let step=0;step<turns;step++){
      const next=new Map();
      for(const [x,c] of layer)for(const y of [x+1,x+add,x*2])next.set(y,(next.get(y)||0)+c);
      layer=next;
    }
    const [target,answer]=[...layer].filter(([x,c])=>c>3 && x>30).sort((a,b)=>a[0]-b[0])[i];
    return {prompt:[`Исполнитель начинает с числа ${first}. За одну команду он прибавляет 1, прибавляет ${add} или удваивает число. Разные последовательности команд считаются разными программами, даже если некоторые команды дают одинаковый результат.`],
      question:`Сколько программ ровно из ${turns} команд дают число ${target}?`,answer:[answer],
      hint:'В состоянии рекурсии храни число и количество оставшихся команд.',
      steps:[`До первого хода есть одна программа, дающая ${first}, — пустая.`,
        'Для каждой длины складываем количества программ, пришедших в одно число. На следующем шаге используем только предыдущий слой.',
        `В слое ${turns} для числа ${target} получаем ${answer}.`],
      code:`from functools import cache
@cache
def ways(x, left):
    if left == 0:
        return int(x == ${target})
    if x >= ${target}:
        return 0
    return sum(ways(y, left-1) for y in (x+1, x+${add}, x*2))

print(ways(${first}, ${turns}))`};
  }


  function borders(i){
    const limit=75+5*i, low=28+i;
    const candidates=[];
    for(let n=low;n<=limit;n++){
      const s=(n%2)+n.toString(4)+(n%3);
      const r=parseInt(s,4);
      if(r%5===0)candidates.push([r,n,s]);
    }
    const [answer,n,s]=candidates.sort((a,b)=>b[0]-a[0])[0];
    return {prompt:[`Алгоритм получает натуральное N от ${low} до ${limit} включительно. К четверичной записи N без ведущих нулей слева приписывают остаток от деления N на 2, а справа — остаток от деления N на 3. Результат читают в той же системе счисления.`],
      question:'Найди наибольший результат, кратный 5. Ответ запиши в десятичной системе.',answer:[answer],
      hint:'Левая цифра может быть нулём. Не отбрасывай такие N и не останавливайся на первом совпадении.',
      steps:[`Получаем четверичные цифры от младшей к старшей и каждый раз добавляем новую слева.`,
        `Для N = ${n} исходная запись ${n.toString(4)}. Приписываем ${n%2} слева и ${n%3} справа, выходит ${s}.`,
        `После перевода в десятичную систему отбираем кратные 5. Среди ${candidates.length} результатов максимум равен ${answer}.`],
      code:`from string import printable

def f(x):
    s = ''
    while x:
        s = printable[x % 4] + s
        x //= 4
    return s

otv = []
for n in range(${low}, ${limit+1}):
    s = str(n%2) + f(n) + str(n%3)
    r = int(s, 4)
    if r%5 == 0:
        otv.append(r)
print(max(otv))`};
  }

  function digitPair(i){
    const b=17+i%9, a=1+2*Math.floor(i/9), m=b-1;
    const fixed=2*b*b+a+3*b*b+4*b;
    let x=b-1;
    while((fixed+x*(b+1))%m)x--;
    const sum=fixed+x*(b+1), answer=sum/m;
    return {prompt:[`В выражении 2x${a} + 34x оба числа записаны в системе с основанием ${b}. Буква x обозначает одну и ту же неизвестную цифру этой системы.`],
      question:`При максимальном x, для которого сумма кратна ${m}, найди частное от деления суммы на ${m}. Ответ дай в десятичной системе.`,answer:[answer],
      hint:'Перебирай цифры от старшей к младшей. Для цифр со значением больше 9 используй буквы.',
      steps:[`В первом числе x стоит в разряде основания, во втором — в единицах. Сумма равна ${fixed} + ${b+1} · x.`,
        `Для x от ${b-1} до 0 проверяем остаток. Первое подходящее значение x = ${x} (цифра «${x.toString(b)}»).`,
        `Нужно именно частное. Делим ${sum} на ${m}, получаем ${answer}.`],
      code:`from string import printable
for x in reversed(printable[:${b}]):
    a = int('2'+x+'${a}', ${b})
    b = int('34'+x, ${b})
    if (a+b) % ${m} == 0:
        print((a+b) // ${m})
        break`};
  }

  function difference(i){
    const n=2025+i,k=n-3-i%5,a=3+i%11;
    let result=0;
    for(let j=k+1;j<=n;j++)result+=j*(j+a);
    return {prompt:[`F(1) = 1. Для натуральных n > 1 задано F(n) = F(n − 1) + n · (n + ${a}).`],
      question:`Вычисли F(${n}) − F(${k}).`,answer:[result],
      hint:'Раскрой только старшие вызовы. Остановись, как только появится вычитаемое.',
      steps:[`Слагаемое F(${k}) сократится. Останутся ${n-k} прибавок, от ${k+1} · ${k+1+a} до ${n} · ${n+a}.`,
        `Получаем ${result}. В программе можно проверить результат прямой рекурсией.`,
        'Заполняй кэш от 1 вверх. Тогда каждый предыдущий вызов уже вычислен и не возникнет длинной цепочки вызовов.'],
      code:`from functools import lru_cache

@lru_cache(None)
def f(n):
    if n == 1:
        return 1
    return f(n-1) + n*(n+${a})

for n in range(1, ${n+1}):
    f(n)
print(f(${n}) - f(${k}))`};
  }

  const freshTypes={
    5:{0:['Добавление цифр с двух сторон',borders]},
    14:{1:['Делимость суммы двух записей',digitPair]},
    16:{2:['Разность значений функции',difference]}
  };

  const newTypes={
    7:{0:['Объём видео',frames]},
    8:{0:['Соседние буквы',newWords],1:['Слово по номеру',alphabetIndex]},
    13:{1:['Деление сети',subnet]},
    14:{1:['Сумма цифр',digitSum]},
    23:{2:['Точное число команд',exactSteps]}
  };

  const games = ['Одна куча', 'Две кучи', 'Уменьшение кучи'];
  const extra = typeof module !== 'undefined' ? require('./informatics-extra.js') : infoExtra;
  const data = typeof module !== 'undefined' ? require('./informatics-data.js') : infoData;
  const topics = [
    ...extra, ...data,
    {number: 5, title: 'Алгоритмы', types: ['Биты чётности', 'Троичная запись', 'Суммы соседних цифр'], build: [parity, ternary, adjacent]},
    {number: 7, title: 'Графика и звук', types: ['Глубина цвета', 'Передача звука', 'Сжатие кадров'], build: [palette, audio, camera]},
    {number: 13, title: 'IP-адреса', types: ['Адрес сети', 'Подсчёт адресов', 'Общая маска'], build: [network, networkCount, commonMask]},
    {number: 14, title: 'Системы счисления', types: ['Цифры в числе', 'Неизвестная цифра', 'Поиск максимума'], build: [largePower, unknownDigit, zeros]},
    {number: 16, title: 'Рекурсия', types: ['Чётные и нечётные', 'Растущий аргумент', 'Две функции'], build: [recurrence, forward, mutual]},
    {number: 19, title: 'Первый ход Вани', types: games},
    {number: 20, title: 'Второй ход Пети', types: games},
    {number: 21, title: 'Стратегия Вани', types: games}
  ].sort((a,b)=>a.number-b.number);
  // Original IDs 1–60 keep their interleaved order. Each new block focuses
  // on one relative difficulty. Entries stay cheap: no datasets on catalog load.
  const levels=['Все','Базовый','Средний','Сложный'];
  const original=3*variantsPerType, length=300;
  const paperLevel=v=>{
    if(v>200)return v<=240?0:1+Math.floor((v-241)/20);
    if(v<=original || (v>120 && v<=140))return 0;
    return Math.ceil((v-(v<=120?original:140))/variantsPerType);
  };
  const papers=Array.from({length},(_,i)=>i+1);
  const papersFor=level=>level?papers.filter(v=>paperLevel(v)===level):papers;
  // Template indices by increasing difficulty within each question.
  const order={
    6:[2,1,0], 8:[1,0,2], 9:[1,0,2], 10:[2,0,1], 11:[0,2,1],
    13:[0,2,1], 17:[0,2,1], 18:[0,2,1],
    19:[0,2,1], 20:[0,2,1], 21:[0,2,1], 24:[1,0,2]
  };
  const extensions={
    5:[2,'Четверичная запись',quaternary],
    14:[1,'Две неизвестные цифры',twoDigits],
    16:[2,'Дерево вызовов',callTree]
  };
  const groups=new Map();
  // A saved result needs only its own metadata, even after a full exam.
  function entryAt(number,variant){
    if(groups.has(number))return groups.get(number)[variant-1];
    const topic=topics[number-1];
    const rank=order[number] || [0,1,2];
    const extension=topic.extension || extensions[number];
    const block=paperLevel(variant);
    // Nine tasks per level in each new mixed paper, including the shared game.
    const offset=number<=18?number-1:Math.floor((number-19)/3);
    let type=(variant-1)%3;
    if(block)type=rank[block-1];
    else if(variant>original)type=rank[(variant-121+offset)%3];
    const level=rank.indexOf(type)+1;
    const title=(variant>200 && (topic.fresh || freshTypes[number])?.[type]?.[0]) ||
      (variant>120 && newTypes[number]?.[type]?.[0]) ||
      (variant>original && extension?.[0]===type ? extension[1] : topic.types[type]);
    return {id:number+'.'+variant,number,variant,title,level,type};
  }
  function forNumber(number){
    if(!groups.has(number))groups.set(number,papers.map(v=>entryAt(number,v)));
    return groups.get(number);
  }
  let entries;
  function lookup(id){
    if(typeof id!=='string')return;
    const [number,variant]=id.split('.').map(Number);
    if(!Number.isInteger(number)||number<1||number>topics.length ||
       !Number.isInteger(variant)||variant<1||variant>length || id!==number+'.'+variant)return;
    return entryAt(number,variant);
  }
  function get(id) {
    const entry=lookup(id);
    if(!entry)return;
    const {number,variant,type}=entry;
    const topic=topics[number-1];
    const extension=topic.extension || extensions[number];
    // Ranges 0–39 belong to releases through 3.9.3. Keep original IDs stable.
    // Mixed papers rotate every three seeds. Reserve 14 seeds before the fixed blocks.
    const j=variant<=240?Math.floor((variant-201)/3):14+(variant-241)%20;
    const index=variant>200?67+j:variant>140?40+(variant-141)%20:
      variant>120?60+Math.floor((variant-121)/3):
      variant<=original?Math.floor((variant-1)/3):
      variantsPerType+(variant-original-1)%variantsPerType;
    let task;
    const fresh=(topic.fresh || freshTypes[number])?.[type];
    if(variant>200 && fresh)task=fresh[1](j);
    else if(variant>120 && newTypes[number]?.[type])task=newTypes[number][type][1](index-40);
    else if(variant>original && extension?.[0]===type)task=extension[2](index-variantsPerType);
    else task=topic.build?topic.build[type](index):game(number,type,index);
    return {...entry,...task};
  }

  const fileNumbers = data.map(t=>t.number);
  function normalize(item, raw, index) {
    const v = String(raw ?? '').trim();
    if (!v) return null;
    if (item.format === 'letters') return v.toLowerCase().replace(/\s+/g, '');
    if (item.format === 'bits') return v;
    // A minus copied from formatted text is common on a phone. A count cannot be negative.
    const signed = item.signed && index === 1;
    let number = v.replace(/^−/, '-');
    if (item.answer.length === 1 && /^\d{1,3}(?:[ \u00a0\u202f]\d{3})+$/.test(number))
      number = number.replace(/\s/g,'');
    if (!(signed ? /^-?\d+$/ : /^\d+$/).test(number) || !Number.isSafeInteger(+number)) return NaN;
    return Number(number);
  }
  function issue(item, fields, allowBlank = false) {
    const values = item.answer.map((_, i) => normalize(item, fields[i], i));
    for (const [i, v] of values.entries()) {
      if (v === null) {
        if (allowBlank) continue;
        const message = values.length > 2 ? 'Заполни все пять строк.' :
          values.length === 2 ? 'Заполни оба поля.' : 'Сначала введи ответ.';
        return {i, message};
      }
      if (item.format === 'letters' && [...v].sort().join('') !== 'wxyz')
        return {i, message:'Введи латинские x, y, z и w по одному разу.'};
      if (item.format === 'bits' && !/^[01]+$/.test(v))
        return {i, message:'Допустимы только цифры 0 и 1.'};
      if (Number.isNaN(v)) return {i, message:item.signed && i===1 ? 'Введи целое число.' : 'Введи целое число от 0 и выше.'};
    }
    if (item.number === 20 && !values.includes(null) && values[0]>=values[1])
      return {i:0,message:'Запиши два разных числа по возрастанию.'};
    return null;
  }
  function grade(item, fields) {
    const key=item.answer;
    const got=key.map((_,i)=>normalize(item,fields[i],i));
    const full=key.every((v,i)=>got[i]===v);
    if (item.number<26) return Number(full);
    // In the 2027 demo both final tasks have a single ordered pair.
    if (full) return 2;
    return Number(key.some((v,i)=>got[i]===v) || (got[0]===key[1] && got[1]===key[0]));
  }
  // Only for practice and completed reviews. Never check against the key during an exam.
  function feedback(item, fields) {
    const got=item.answer.map((_,i)=>normalize(item,fields[i],i));
    const indices=got.flatMap((value,i)=>value===item.answer[i]?[]:[i]);
    let message='';
    const partial=item.number>=26 && grade(item,fields)===1;
    if(!indices.length)return {indices,message:''};
    if(item.number===25){
      const rows=[...new Set(indices.map(i=>1+Math.floor(i/2)))];
      message=rows.length===1?'Проверь строку '+rows[0]+'.':'Проверь строки '+rows.join(', ')+'.';
      if(indices.length===1)message+=' Столбец «'+item.columns[indices[0]%2]+'».';
    }else if(got.length===2){
      const swapped=got[0]===item.answer[1] && got[1]===item.answer[0];
      if(swapped)message='Оба числа верны. Поменяй их порядок.';
      else if(indices.length===1)message='Проверь поле «'+(item.columns || ['Первое','Второе'])[indices[0]]+'».';
      if(partial)message='1 из 2 баллов. '+message;
    }else if(item.format==='bits' && got[0]!==null && Number(got[0])===Number(item.answer[0])){
      message='В двоичном коде важна длина. Проверь начальные нули.';
    }else if(item.mistakes){
      const match=item.mistakes.find(([v])=>v===got[0]);
      if(match)message=match[1];
    }
    return {indices,message};
  }

  function paper(variant) {
    if (!Number.isInteger(variant) || variant<1 || variant>length) throw RangeError('Unknown paper');
    return topics.map(t=>entryAt(t.number,variant));
  }
  return {topics, lookup, forNumber, get entries(){return entries??=topics.flatMap(t=>forNumber(t.number))}, get, length, levels, paperLevel, papersFor, fileNumbers, issue, grade, feedback, paper};
})();
if (typeof module !== 'undefined') module.exports = infoBank;
