"""Exercise every original prompt, exported input and worked Python solution."""
from itertools import permutations, product
import re
import sqlite3
import base64
import contextlib
import hashlib
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from xml.etree import ElementTree
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
GENERATE = """
const bank = require('./informatics.js');
const files = require('./informatics-files.js');
const {once} = require('node:events');
(async () => {
  for (const entry of bank.entries) {
    const {source, ...task} = bank.get(entry.id);
    if (source) {
      const f = files.build(source);
      task.file = f.name;
      task.data = Buffer.from(f.data).toString('base64');
    }
    if (!process.stdout.write(JSON.stringify(task) + '\\n'))
      await once(process.stdout, 'drain');
  }
})();
"""
FORMATS = {3:'ods', 9:'ods', 10:'odt', 17:'txt', 18:'ods', 22:'ods',
           24:'txt', 26:'txt', 27:'txt'}


def check_graph(case, task):
    table = [row[1:] for row in task['table'][1:]]
    edges = task['graph']
    matches = [p for p in permutations(range(7))
               if all(table[p[a]][p[b]] != '·' for a, b in edges)]
    case.assertEqual(len(matches), 1)
    p = matches[0]
    letters = re.findall('[A-G]', task['question'])
    if len(letters) == 3:
        letters.insert(2, letters[1])
    values = [table[p[ord(a)-65]][p[ord(b)-65]]
              for a, b in zip(letters[::2], letters[1::2])]
    case.assertEqual(task['answer'], [abs(values[0]-values[1]) if 'разности' in task['question'] else sum(values)])


def check_logic(case, task):
    # Enumerate completions of the visible table, including the distinct-row constraint.
    formula = task['prompt'][0]
    def evaluate(x, y, z, w):
        if 'w ≡ x' in formula:
            return w == x or x <= y <= z
        if 'x ≡ y' in formula:
            return (x == y or z) and x <= w and (y or z)
        case.assertIn('z → x', formula)
        return (x <= y) == (z or w) and z <= x

    rows = task['table'][1:]
    choices = [list(product(*[(0, 1) if x == '?' else (int(x),) for x in r[:4]])) for r in rows]
    answers = set()
    for bits in product(*choices):
        if len(set(bits)) != len(rows):
            continue
        for names in permutations('xyzw'):
            if all(evaluate(**dict(zip(names, b))) == r[-1] for b, r in zip(bits, rows)):
                answers.add(''.join(names))
    case.assertEqual(answers, set(task['answer']))


def check_database(case, task, root):
    sheets = [[[''.join(c.itertext()) for c in row] for row in sheet.findall('{*}table-row')]
              for sheet in root.iterfind('.//{*}table')]
    shops, goods, log = sheets
    prompt = task['prompt'][1]
    area, kind = re.findall('«([^»]+)»', prompt)
    start, end, *balance = map(int, re.findall(r'\d+', prompt))
    db = sqlite3.connect(':memory:')
    try:
        db.executescript('''
            CREATE TABLE shops (shop INTEGER PRIMARY KEY, area TEXT);
            CREATE TABLE goods (product INTEGER PRIMARY KEY, kind TEXT, price INTEGER);
            CREATE TABLE log (day INTEGER, shop INTEGER, product INTEGER, op TEXT, qty INTEGER);
        ''')
        db.executemany('INSERT INTO shops VALUES (?,?)', shops[1:])
        db.executemany('INSERT INTO goods VALUES (?,?,?)', goods[1:])
        db.executemany('INSERT INTO log VALUES (?,?,?,?,?)', log[1:])
        case.assertEqual(db.execute('SELECT count(*) FROM log JOIN shops USING(shop) JOIN goods USING(product)').fetchone()[0],len(log)-1)
        sold, money, change = db.execute('''
            SELECT sum(qty) FILTER (WHERE op='Продажа'),
                   sum(qty * price) FILTER (WHERE op='Продажа'),
                   sum(CASE op WHEN 'Продажа' THEN -qty ELSE qty END)
            FROM log JOIN shops USING(shop) JOIN goods USING(product)
            WHERE area=? AND kind=? AND day BETWEEN ? AND ?
        ''', (area, kind, start, end)).fetchone()
        answer = balance[0]+change if balance else money if 'выручка' in task['question'] else sold
        case.assertEqual([answer],task['answer'])
        row, day, shop, product_id, qty = map(int,re.findall(r'\d+',task['steps'][2])[:5])
        case.assertEqual(log[row-1], [str(day),str(shop),str(product_id),'Продажа',str(qty)])
        case.assertTrue(start <= day <= end)
        case.assertEqual(dict(shops[1:])[str(shop)],area)
        case.assertEqual({k:v for k,v,_ in goods[1:]}[str(product_id)],kind)
    finally:
        db.close()


def check_sheet(case, task, root):
    from collections import Counter
    rows = [[int(''.join(c.itertext())) for c in row] for row in root.iterfind('.//{*}table-row')]
    def good(row):
        counts = Counter(row)
        profile = sorted(counts.values())
        singles = sum(v for v,n in counts.items() if n == 1)
        if len(row) == 6:
            return profile == [1,1,1,1,2] and counts.most_common(1)[0][0] > singles/4
        if len(row) == 5:
            divisor = int(re.search(r'делится на (\d+)', task['prompt'][1])[1])
            return len(counts) == 5 and max(row) < singles-max(row) and singles % divisor == 0
        return profile == [1,1,1,2,2] and sum(counts)-singles < singles
    chosen = [i for i,row in enumerate(rows,1) if good(row)]
    case.assertEqual(task['answer'],[len(chosen)])
    case.assertIn(f'номер {chosen[0]}.',task['steps'][1])


def check_document(case, task, root):
    text = '\n'.join(''.join(p.itertext()) for p in root.iterfind('.//{*}p'))
    word = re.search('«([^»]+)»',task['question'])[1]
    pattern = rf'\b{word}\b' if 'отдельное' in task['question'] else word
    flags = 0 if 'строчными' in task['question'] else re.I
    case.assertEqual([len(re.findall(pattern,text,flags))],task['answer'])
    line = int(re.search(r'запись (\d+)',task['steps'][1])[1])
    case.assertRegex(text.splitlines()[line-1],rf'\b{word}\b')
    for example in re.findall('«([^»]+)»',task['steps'][1]):
        case.assertRegex(text,rf'\b{example}\b')


def check_sequence(case, task, data):
    a = list(map(int,data.split()))
    prompt, rule = task['prompt']
    case.assertEqual(int(re.search(r'\d+',prompt)[0]),len(a))
    if 'пары' in prompt:
        m = int(re.search(r'делится на (\d+)',rule)[1])
        limit = max(x for x in a if x % m == 0)
        values = [x+y for x,y in zip(a,a[1:]) if (x%m==0) != (y%m==0) and x+y < limit]
    elif 'оканчиваются' in rule:
        digit = re.search(r'оканчиваются на (\d)',rule)[1]
        limit = min(x for x in a if str(x).endswith(digit))
        values = [sum(t) for t in zip(a,a[1:],a[2:]) if
                  sum(str(x).endswith(digit) for x in t)==2 and sum(t)>limit]
    else:
        m = int(re.search(r'делится на (\d+)',rule)[1])
        values = [max(t)-min(t) for t in zip(a,a[1:],a[2:]) if
                  sum(len(str(abs(x)))==4 for x in t)==2 and sum(t)%m==0]
    best = min if 'наименьшую' in task['question'] else max
    case.assertEqual([len(values),best(values)],task['answer'])
    left,right = map(int,re.findall(r'\d+',task['steps'][1])[:2])
    case.assertIn('('+', '.join(map(str,a[left-1:right]))+')',task['steps'][1])


def check_expression(case, task, data):
    # Longest valid suffix ending in a digit. A leading zero cannot be extended.
    best = length = 0
    prev = ""
    zero = False
    for c in data.decode().strip():
        if c in '+*':
            length = length+1 if length and prev.isdigit() else 0
        else:
            if not length or prev in '+*' or zero:
                if zero and length and prev.isdigit():
                    length = 0
                zero = c == '0'
            length += 1
            best = max(best,length)
        prev = c
    case.assertEqual([best],task['answer'])


def check_task(case, task, data, root):
    number = task['number']
    if number == 1:
        check_graph(case,task)
    elif number == 2:
        check_logic(case,task)
    elif number == 3:
        check_database(case,task,root)
    elif number == 9:
        check_sheet(case,task,root)
    elif number == 10 and task['title']=='Два слова в абзаце':
        words = re.findall('«([^»]+)»', task['prompt'][0])
        lines = [''.join(p.itertext()) for p in root.iterfind('.//{*}p')]
        matches = [i for i,s in enumerate(lines,1)
                   if all(re.search(rf'\b{w}\b',s,re.I) for w in words)]
        case.assertEqual(task['answer'],[len(matches)])
        case.assertTrue(matches)
    elif number == 10:
        check_document(case,task,root)
    elif number == 17:
        check_sequence(case,task,data)
    elif number == 24 and task['title']=='Два ограничения':
        k,m = map(int,re.findall(r'\d+',task['prompt'][1]))
        s = data.decode().strip()
        pos = [i for i in range(len(s)) if s.startswith('AB',i)]
        best = 0
        for j in range(len(pos)-k+1):
            a = pos[j-1]+1 if j else 0
            b = pos[j+k]+1 if j+k < len(pos) else len(s)
            if s.count('CD',a,b) >= m:
                best = max(best,b-a)
        case.assertEqual(task['answer'],[best])
    elif number == 26 and task['title']=='Расписание встреч':
        from bisect import bisect_right
        gap = int(re.search(r'(\d+) минут',task['prompt'][1])[1])
        times = sorted([tuple(map(int,line.split())) for line in data.splitlines()[1:]], key=lambda r:r[1])
        ends = [e for _,e in times]
        dp = [(0,0)]
        for start,end in times:
            available = bisect_right(ends,start-gap)
            dp.append(max(dp[-1],(dp[available][0]+1,start)))
        case.assertEqual(task['answer'],list(dp[-1]))
    elif number == 24 and 'выражения' in task['question']:
        check_expression(case,task,data)


class InformaticsBank(unittest.TestCase):
    def test_catalog_and_examples(self):
        seen, questions, games = set(), set(), {}
        titles = {n: set() for n in range(1,28)}
        with (tempfile.TemporaryDirectory() as folder, contextlib.chdir(folder),
              subprocess.Popen(['node', '-e', GENERATE], cwd=ROOT, stdout=subprocess.PIPE) as proc):
            for line in proc.stdout:
                task = json.loads(line)
                n, v = task['number'], task['variant']
                titles[n].add(task['title'])
                with self.subTest(id=task['id']):
                    self.assertEqual(task['id'], f'{n}.{v}')
                    self.assertNotIn((n,v), seen)
                    seen.add((n,v))
                    data = base64.b64decode(task.pop('data', ''))
                    self.assertEqual(bool(data), n in FORMATS)
                    root = None
                    if data:
                        self.assertEqual(task['file'], f'{n}.{FORMATS[n]}')
                        path = Path(task['file'])
                        path.write_bytes(data)
                        if FORMATS[n] != 'txt':
                            with ZipFile(path) as doc:
                                self.assertIsNone(doc.testzip())
                                self.assertEqual(doc.namelist()[0], 'mimetype')
                                kind = b'text' if n == 10 else b'spreadsheet'
                                self.assertEqual(doc.read('mimetype'), b'application/vnd.oasis.opendocument.' + kind)
                                ElementTree.fromstring(doc.read('META-INF/manifest.xml'))
                                root = ElementTree.fromstring(doc.read('content.xml'))
                    check_task(self,task,data,root)
                    key = (*task['prompt'], task['question'], str(task.get('table')), hashlib.sha256(data).digest())
                    self.assertNotIn(key, questions)
                    questions.add(key)
                    if n in (19,20,21):
                        self.assertEqual(games.setdefault(v,task['prompt']), task['prompt'])
                    self.assertNotRegex(str(task), r'undefined|NaN|Infinity')
                    self.assertTrue(task['hint'] and all(task['steps']))
                    answer = task['answer']
                    self.assertEqual(len(answer), 10 if n == 25 else 2 if n in (17,18,20,26,27) else 1)
                    if n == 2:
                        self.assertEqual(sorted(answer[0]), list('wxyz'))
                    elif task.get('format') == 'bits':
                        self.assertRegex(answer[0], '^[01]+$')
                    else:
                        self.assertTrue(all(type(x) is int for x in answer))
                    if n == 20:
                        self.assertLess(*answer)
                    if n == 25:
                        self.assertEqual(sorted(set(answer[::2])), answer[::2])
                    if n == 18:
                        self.assertGreaterEqual(*answer)
                    output = io.StringIO()
                    with contextlib.redirect_stdout(output):
                        exec(compile(task['code'], task['id'], 'exec'), {})
                    self.assertEqual(output.getvalue().split(), list(map(str, answer)))
            self.assertEqual(proc.wait(), 0)
        self.assertEqual(seen, {(n,v) for n in range(1,28) for v in range(1,201)})
        self.assertEqual(len(questions), 5400)
        self.assertEqual(sum(map(len,titles.values())),97)


if __name__ == '__main__':
    unittest.main()
