"""Rebuild just the UUST 2026 snapshot. No requests during ordinary site use."""
from collections import defaultdict
import json
from pathlib import Path
import re
import sys

from bs4 import BeautifulSoup
import requests

from requirements_2026 import SUBJECTS, norm

ROOT = 'https://uust.ru/admission/bachelor-and-specialist/'
PAGES = {
    'adm-plan': 'adm-plan/2026/',
    'tuition-fees': 'tuition-fees/2026/',
    'entrance-tests': 'entrance-tests/2026/',
    'budget': 'passing-scores/2026/?funding=budget',
    'contract': 'passing-scores/2026/?funding=contract',
}
# The university uses a different campus order in each of the three tables.
# city, label, entrance tests campus, plan, fees, results
CAMPUSES = [
    ('ufa', 'Уфа', 'Головной', 0, (0, 1), 0),
    ('birsk', 'Бирск', 'Бирский филиал', 1, (2,), 1),
    ('ishimbay', 'Ишимбай', 'Филиал в г. Ишимбай', 2, (8,), 3),
    ('kumertau', 'Кумертау', 'Филиал в г. Кумертау', 3, (9, 10), 2),
    ('neftekamsk', 'Нефтекамск', 'Нефтекамский филиал', 4, (3, 4), 6),
    ('sibay', 'Сибай', 'Сибайский институт (филиал)', 5, (5,), 5),
    ('sterlitamak', 'Стерлитамак', 'Стерлитамакский филиал', 6, (6, 7), 4),
]
FORMS = ('очная', 'очно-заочная', 'заочная')
OTHER = re.compile('на базе|иностранн.*гражд', re.I)
DVI = {'Журналистика', 'Межкультурная коммуникация', 'Родной язык', 'Введение в дефектологию',
       'Теология', 'Способность к педагогической деятельности', 'Общая физическая подготовка',
       'Рисунок', 'Способность к проектированию художественно-промышленных изделий',
       'Культура народов России'}


def tables(key, cache):
    if cache:
        html = (Path(cache) / key).read_bytes()
    else:
        response = requests.get(ROOT + PAGES[key], timeout=45)
        response.raise_for_status()
        html = response.content
    page = BeautifulSoup(html, 'html.parser')
    if key in ('budget', 'contract'):
        active = page.select_one('.funding-link--active')
        assert active and active['href'].endswith('funding=' + key)
    result = []
    for index, table in enumerate(page.select('table')):
        if key in ('budget', 'contract'):
            expected = next(label for _, label, _, _, _, i in CAMPUSES if i == index // 6)
            assert expected in table.find_previous('h2').get_text()
            assert norm(table.find_previous('h3').get_text()) == FORMS[index % 6 // 2]
        heading = table.find_previous(['h2', 'h3', 'h4', 'h5', 'h6', 'summary', 'button'])
        label = ' '.join(heading.stripped_strings)
        rows = [[' '.join(c.stripped_strings) for c in tr.select('td')]
                for tr in table.select('tr') if tr.find('td')]
        result.append((label, rows, ' '.join(x.get_text(strip=True) for x in table.select('th'))))
    return result


def exams(cells):
    subjects, minimums, extra, dmin = [], [], [], []
    for text in cells:
        choices = {}
        for item in text.split(' или '):
            name, number = re.fullmatch(r'(.+) \((\d+)/100\)', item).groups()
            if name in DVI:
                assert ' или ' not in text
                extra.append(name)
                dmin.append(int(number))
            else:
                choices[SUBJECTS[norm(name)]] = int(number)
        if choices:
            subjects.append(list(choices) if len(choices) > 1 else next(iter(choices)))
            minimums.append(choices if len(choices) > 1 else next(iter(choices.values())))
    assert 'rus' in subjects and len(extra) + len(subjects) == 3
    return dict(s=subjects, min=minimums, **(dict(dvi=extra, dviMin=dmin) if extra else {}))


def institution(data, city, label, campus, plan, fees, results):
    stem = label[:2] if city == "ufa" else label[:4]
    groups, prices, tests = defaultdict(list), defaultdict(set), defaultdict(list)
    title, rows, _ = data['adm-plan'][plan]
    assert stem in title
    for row in rows:
        if OTHER.search(row[1]):
            continue
        code, name = row[0].split(' ', 1)
        assert re.fullmatch(r'\d\d\.0[35]\.\d\d', code)
        groups[code, FORMS.index(row[-6])].append((name, row[1], int(row[-5] or 0), int(row[-1] or 0)))
    for i in fees:
        title, rows, _ = data['tuition-fees'][i]
        assert (stem if city != 'ufa' else 'УУНиТ') in title
        for code, name, profile, form, fee in rows:
            if not OTHER.search(profile):
                value = int(fee.replace(' ', ''))
                assert 30000 <= value <= 3000000
                prices[code, FORMS.index(norm(form))].add(value)
    for branch, program, profile, *cells in data['entrance-tests'][0][1]:
        if branch == campus and not OTHER.search(profile):
            tests[program[:8]].append((norm(profile), exams(cells)))
    cuts = {}
    for kind in ('budget', 'contract'):
        for i in range(6):
            table = data[kind][results * 6 + i]
            assert table[0] == ('Бакалавриат', 'Специалитет')[i % 2]
            assert table[2].endswith('2025 2026')
            for code, name, *values in table[1]:
                assert len(values) == (5 if kind == 'budget' else 2)
                for year, value in zip(range(2026, 2023, -1), reversed(values)):
                    if value != '-':
                        key = kind, code, i // 2, year
                        assert key not in cuts and 100 <= int(value) <= 310
                        cuts[key] = int(value)
    output = []
    for (code, form), entries in sorted(groups.items()):
        title = entries[0][0]
        assert len({norm(r[0]) for r in entries}) == 1
        row = dict(p=f'{title} ({code})', format=form, s=[])
        for column, kind, seat, score in [(2, 'budget', 'places', 'b'), (3, 'contract', 'paidSeats', 'c')]:
            count = sum(r[column] for r in entries)
            if count:
                row[seat] = count
                if (kind, code, form, 2026) in cuts:
                    row[score] = cuts[kind, code, form, 2026]
        if not (row.get('places') or row.get('paidSeats')):
            continue
        amounts = prices[code, form]
        if amounts and row.get('paidSeats'):
            row['tuition'] = min(amounts)
            if max(amounts) > min(amounts):
                row['tuitionMax'] = max(amounts)
        for year in (2024, 2025):
            pair = [cuts.get((k, code, form, year)) for k in ('budget', 'contract')]
            if any(pair):
                row.setdefault('history', {})[year] = pair + [None]
        # Never assign one profile's tests to another profile with a different set.
        profiles = {norm(r[1]) for r in entries}
        matching = [e for p, e in tests[code] if p in profiles]
        if not profiles.issubset({p for p, e in tests[code]}):
            matching = []
        if matching and all(e == matching[0] for e in matching):
            row.update(matching[0])
        output.append(row)
    return dict(name=label, rows=output)


def build(cache=None):
    data = {key: tables(key, cache) for key in PAGES}
    assert [len(data[k]) for k in PAGES] == [7, 11, 4, 42, 42]
    result = {c[0]: institution(data, *c) for c in CAMPUSES}
    assert 'среднего общего образования' in data['entrance-tests'][0][0]
    for campus in result.values():
        rows = campus['rows']
        assert rows and any(r.get('b') for r in rows) and any(r.get('c') for r in rows)
        assert all('tuition' in r for r in rows if r.get('paidSeats'))
        assert sum(bool(r['s']) for r in rows) >= 0.75 * len(rows)

    def dump(x):
        return json.dumps(x, ensure_ascii=False, separators=(',', ':'))

    lines = ['// Generated by scripts/import_uust.py from 2026 admissions tables.', 'const uust26 = {']
    for city, record in result.items():
        lines.append('  ' + city + ':{name:' + dump(record['name']) + ',rows:[')
        lines.extend('    ' + dump(row) + ',' for row in record['rows'])
        lines.append('  ]},')
    Path('data/uust-2026.js').write_text('\n'.join(lines + ['};', '']), encoding='utf-8')


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else None)
