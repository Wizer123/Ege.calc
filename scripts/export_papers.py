"""Build an offline copy of the trainer and a workbook with the 300 complete papers."""
from argparse import ArgumentParser
import base64
from collections import defaultdict
import html
import json
import math
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile, ZIP_DEFLATED

from test_informatics import ROOT, GENERATE


def read(path):
    return (ROOT / path).read_text(encoding='utf-8')


def mobile():
    index = read('index.html')
    symbols = index[index.index('<svg width="0"'):index.index('<header class="brand">')]
    dialog = index[index.index('<dialog id="trainer"'):index.index('<dialog id="practice"')]
    inf = re.search(r'inf:\s+(\{ name: .+?\n\s+tasks: .+?\n\s+scale: .+?\})', index)[1]
    safe = re.search(r'const safe = s => .+;', index)[0]
    glyph = re.search('const glyph = .+;', read('look.js'))[0]
    css = index.split('<style>',1)[1].split('.screen {',1)[0] + read('look.css').split('.brand,.brand')[0]
    css += read('navigation.css').split('.brand {')[0] + read('trainer.css')
    scripts = '\n'.join(read(s+'.js') for s in (
        'informatics-files','informatics-extra','informatics-data',
        'informatics','trainer-insights','trainer-exam','trainer-runtime','trainer-editor','trainer-python','trainer'))
    # Never share a key with an existing student profile. Companion app controls are omitted.
    scripts = scripts.replace('ege.calc.trainer.v1','ege.calc.offline.papers.v1')
    return '''<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline' 'wasm-unsafe-eval';frame-src 'self' about:;worker-src blob:;connect-src https://cdn.jsdelivr.net/pyodide/v0.27.7/full/;img-src data: blob:;form-action 'none'">
<title>Ege.calc 3.9.9 · Информатика · 300 вариантов</title>
<style>''' + css + '''
:root {--purple:var(--bright)} :root.light {--purple:var(--deep)}
#trainer {font-family:inherit} #trainerBody .trainHead {min-height:56px}
#trainer #trainLog,#trainer [data-ex=log],#trainer #mockInfo{display:none}
#trainer .paperChoice select{background-color:var(--bg);color:var(--text)}
#startLocal {background:var(--deep);color:white;border:0;border-radius:15px;padding:14px;font-size:1rem}
main {text-align:center;padding:3rem 1rem} main p{color:var(--muted);margin:1rem auto}
h1,h2,h3{line-height:1.2}
</style><body>''' + symbols + '''
<main><h1>Ege.calc · Информатика</h1>
<p>300 тренировочных вариантов ЕГЭ. Файлы и разборы уже внутри.</p>
<button id="startLocal">Открыть тренажёр</button>
<p>В автономной копии ответы остаются в браузере на этом устройстве. Перенос в профиль приложения недоступен.</p>
<p>Если видишь только эту страницу, скачай HTML и открой его в браузере с поддержкой JavaScript.</p></main>
''' + dialog + '''
<script>
const miniLaunch=false, state={singleMocks:[]};
const byId=id=>document.getElementById(id);
function pulse() {}
function switchScreen() {}
''' + safe + '\n' + glyph + '\nconst SUBJECTS={inf:'+inf+'};\n' + scripts + '''
trainer.init();
byId('startLocal').onclick=()=>trainer.open();
const theme=document.createElement('button');
theme.setAttribute('aria-label','Сменить тему');
theme.innerHTML='<svg viewBox="0 0 24 24" class="glyph" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor"/></svg>';
theme.onclick=()=>document.documentElement.classList.toggle('light');
byId('trainerClose').before(theme);
const observe=new MutationObserver(()=>theme.hidden=byId('trainerClose').hidden);
observe.observe(byId('trainerClose'),{attributes:true,attributeFilter:['hidden']});
trainer.open();
</script></body></html>'''


def fmt(s):
    return re.sub(r'(\d+)\^(\d+)', r'\1<sup>\2</sup>', html.escape(str(s))).replace('\n','<br>')


def diagram(graph):
    coords = [(142+105*math.sin(i*math.tau/7),124-103*math.cos(i*math.tau/7)) for i in range(7)]
    lines = ''.join(f'<path d="M{coords[a][0]} {coords[a][1]} L{coords[b][0]} {coords[b][1]}"/>' for a,b in graph)
    labels = ''.join(f'<circle cx="{x}" cy="{y}" r="15"/><text x="{x}" y="{y+5}">{chr(65+i)}</text>'
                     for i,(x,y) in enumerate(coords))
    return f'<svg viewBox="0 0 284 242" role="img" aria-label="Дороги между посёлками">{lines}{labels}</svg>'


def write_pages(folder, rows, variant):
    style = '''*{box-sizing:border-box}body{margin:0 auto;padding:20px 14px 40px;max-width:800px;
      font:16px/1.55 system-ui,sans-serif;color:#19142b;background:#f6f5ff}
      section{break-inside:avoid;background:white;border:1px solid #dcd6f3;border-radius:17px;padding:18px;margin:15px 0}
      h1,h2{line-height:1.22;letter-spacing:-.025em}h2{font-size:1.2em;margin:0}
      b,a{color:#5323bd}svg{display:block;margin:1rem auto;width:236px}
      svg path,svg circle{stroke:#5323bd;fill:white;stroke-width:1.7}text{text-anchor:middle;fill:#19142b}
      table{border-collapse:collapse;margin:1rem 0}td,th{border:1px solid #ccc;padding:.25em .45em;text-align:center}
      pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.45 monospace;background:#f6f5ff;padding:12px;border-radius:10px}
      @media print{body{background:white;font-size:11pt}section{border:none;border-bottom:1px solid #bbb;padding:12px 0;border-radius:0}
      a,b{color:#111}svg{width:160px}}'''
    for answers in (False,True):
        name = 'Разборы' if answers else 'Задания'
        levels = ['Смешанный','Базовый','Средний','Сложный']
        level = rows[0]['level'] if len({r['level'] for r in rows})==1 else 0
        header = f'{name} · Вариант № {variant} · {levels[level]}'
        parts = ['<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
                 f'<title>{header}</title><style>{style}</style><body><b>Ege.calc · Информатика</b><h1>{header}</h1>',
                 '<p>Сохрани программу рядом с файлом задания и запусти в Python 3.11 или новее.</p>' if answers else
                 '<p>27 авторских заданий · 235 минут · 29 первичных баллов. Файлы лежат в этой же папке.</p>']
        for t in rows:
            parts.append(f'<section><h2>№ {t["number"]} · {fmt(t["title"])}</h2>')
            if answers:
                a = t['answer']
                printed = '\n'.join('   '.join(map(str,a[j:j+2])) for j in range(0,len(a),2))
                parts.append('<pre><b>Ответ   '+fmt(printed)+'</b></pre><ol>')
                parts.extend(f'<li>{fmt(step)}</li>' for step in t['steps'])
                parts.append('</ol><pre>'+html.escape(t['code'])+'</pre>')
            else:
                parts.extend(f'<p>{fmt(s)}</p>' for s in t['prompt'])
                if 'graph' in t:
                    parts.append(diagram(t['graph']))
                if 'table' in t:
                    parts.append('<table>')
                    for k,row in enumerate(t['table']):
                        tag = 'th' if k==0 else 'td'
                        parts.append('<tr>'+''.join(f'<{tag}>{fmt(v)}</{tag}>' for v in row)+'</tr>')
                    parts.append('</table>')
                if 'file' in t:
                    parts.append(f'<a href="{t["file"]}" download>Скачать {t["file"]}</a>')
                parts.append('<p><strong>'+fmt(t['question'])+'</strong></p>')
            parts.append('</section>')
        parts.append('</body></html>')
        folder.writestr(f'{variant:02d}/{name}.html','\n'.join(parts))


def workbook(dest):
    variants = defaultdict(list)
    with ZipFile(dest, 'w', ZIP_DEFLATED, compresslevel=6) as pack:
        pack.writestr('Начало.txt','Ege.calc · Информатика\n\nРаспакуй архив целиком. В каждой из 300 папок есть Задания.html, девять файлов и Разборы.html. Открой задания в браузере. № 1–60, 121–140 и 201–240 — смешанные, № 61–80, 141–160 и 241–260 — базовые, № 81–100, 161–180 и 261–280 — средние, № 101–120, 181–200 и 281–300 — сложные. Задания можно распечатать. Таблицы и документы открываются в LibreOffice. На работу отведено 235 минут.\n\nЗа № 1–25 даётся по 1 баллу, за № 26 и 27 по 2. За одно верное число на своём месте или переставленную верную пару в № 26 и 27 даётся 1 балл. Максимум — 29.\n\nАвторские задания по формату ЕГЭ 2027. Официальные материалы ФИПИ и КЕГЭ в архив не входят.\n')
        with subprocess.Popen(['node','-e',GENERATE],cwd=ROOT,stdout=subprocess.PIPE) as node:
            for line in node.stdout:
                t=json.loads(line)
                v=t['variant']
                if 'file' in t:
                    pack.writestr(f"{v:02d}/{t['file']}",base64.b64decode(t.pop('data')))
                variants[v].append(t)
            assert node.wait()==0
        assert len(variants)==300
        for v,rows in sorted(variants.items()):
            assert [r['number'] for r in rows]==list(range(1,28))
            write_pages(pack,rows,v)
    with ZipFile(dest) as pack:
        assert len(pack.namelist())==1+11*len(variants) and not pack.testzip()


if __name__=='__main__':
    arg = ArgumentParser()
    arg.add_argument('destination',type=Path)
    arg.add_argument('--only-html',action='store_true')
    args = arg.parse_args()
    args.destination.mkdir(exist_ok=True,parents=True)
    (args.destination/'Ege.calc-Informatics-3.9.9.html').write_text(mobile(), encoding='utf-8')
    if not args.only_html:
        workbook(args.destination/'Ege.calc-300-variants.zip')
