"""Extra cross-checks on the exported workbook, independently of the Python examples."""
from collections import defaultdict
from itertools import accumulate
from math import dist, isqrt
from pathlib import Path
from statistics import median
import json
import re
import subprocess
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from io import BytesIO


def sheet(data):
    with ZipFile(BytesIO(data)) as doc:
        root = ET.fromstring(doc.read('content.xml'))
    return [[''.join(c.itertext()) for c in r] for r in root.iterfind('.//{*}table-row')]


def solve(n, data, text, title):
    if n==18:
        a = sheet(data)
        costs = {}
        for i in reversed(range(len(a))):
            for j in reversed(range(len(a[i]))):
                if a[i][j]=='X':
                    continue
                v = int(a[i][j])
                if i+1==len(a) and j+1==len(a[i]):
                    costs[i,j] = (v,v)
                    continue
                steps = [(i+1,j),(i,j+1)]
                if 'диагонали' in text:
                    steps.append((i+1,j+1))
                paths = [costs[p] for p in steps if p in costs]
                if paths:
                    costs[i,j] = v+max(x for x,y in paths), v+min(y for x,y in paths)
        return list(costs[0,0])
    if n==22:
        finish = {0:0}
        changes = defaultdict(int)
        for pid,time,parents in sheet(data)[1:]:
            start = max(finish[int(p)] for p in parents.split(';'))
            end = finish[int(pid)] = start+int(time)
            changes[start] += 1
            changes[end] -= 1
        duration = max(finish.values())
        load = list(accumulate(changes[t] for t in range(duration)))
        if 'не менее' in text:
            k = int(re.search(r'не менее (\d+)',text)[1])
            return [sum(c>=k for c in load)]
        return [max(load) if 'одновременно' in text else duration]
    if n==24:
        s = data.decode().strip()
        k = int(re.search(r'(?:не более|ровно) (\d+)',text)[1])
        if title=='Кратчайшая строка':
            loc = [m.start() for m in re.finditer('XYZ',s)]
            return [min(b-a+3 for a,b in zip(loc,loc[k-1:]))]
        parts = s.replace('AB','A B').split()
        sizes = [0,*accumulate(map(len,parts))]
        return [max(b-a for a,b in zip(sizes,sizes[k+1:]))]
    if n==26:
        header,*rows = data.splitlines()
        assert len(rows)==int(header.split()[-1])
        if title=='Журнал передач':
            minute = int(re.search(r'минуты (\d+)',text)[1])
            packets = defaultdict(list)
            for line in rows:
                t,key,v = map(int,line.split())
                if t<=minute:
                    packets[key].append(v)
            key = max(packets,key=lambda x:(sum(packets[x]),-x))
            return [key,sum(sorted(packets[key])[-2:])]
        a = sorted(map(int,rows))
        if title=='Выбор файлов':
            limit = int(header.split()[0])
            sums = [0,*accumulate(a)]
            k = max(i for i,x in enumerate(sums) if x<=limit)
            return [k,max(x for x in a[k-1:] if sums[k-1]+x<=limit)]
        gap = int(re.search(r'на (\d+) мм',text)[1])
        from bisect import bisect_left
        dp = [0]*(len(a)+1)
        for i in reversed(range(len(a))):
            dp[i] = 1+dp[bisect_left(a,a[i]+gap)]
        best = max(dp)
        return [best,max(x for x,d in zip(a,dp) if d==best)]
    if n==27:
        points = [tuple(map(int,line.replace(b',',b'').split())) for line in data.splitlines()]
        assert len(points)==int(re.search(r'В файле (\d+)',text)[1])
        def d2(a,b):
            return (a[0]-b[0])**2+(a[1]-b[1])**2
        if title=='Энергия частиц':
            energy = lambda p:p[2]*p[3]**2
            points.sort(key=energy)
            gaps = [(energy(b)-energy(a),i) for i,(a,b) in enumerate(zip(points,points[1:]),1)]
            k = int(re.search(r'разрезов — (\d+)',text)[1])
            cuts = [0,*sorted(i for _,i in sorted(gaps,reverse=True)[:k]),len(points)]
            radii = []
            for i,j in zip(cuts,cuts[1:]):
                assert (j-i)%2==1
                radii.append(isqrt(10000*max(d2(p,points[(i+j)//2]) for p in points[i:j])))
            return [max(radii),min(radii)]
        noisy = title=='Скопления и помехи'
        groups = [[]]
        for p in sorted(points,key=lambda p:p[int(noisy)]):
            if noisy and p[0]>2000:
                continue
            if groups[-1] and p[int(noisy)]-groups[-1][-1][int(noisy)]>300:
                groups.append([])
            groups[-1].append(p)
        if title=='Городские кварталы':
            centres = [tuple(map(median,zip(*group))) for group in groups]
        else:
            centres = [min(group,key=lambda p:sum(dist(p,q) for q in group)) for group in groups]
        if noisy:
            return [isqrt(10000*d2(centres[0],centres[-1])),
                    sum(d2(p,centres[-1])<=10000 for p in groups[-1])]
        return [100*sum(axis)//len(groups) for axis in zip(*centres)]


if __name__=='__main__':
    program = """
    const bank=require('./informatics.js');
    for (const e of bank.entries) {
      if (![18,22,24,26,27].includes(e.number)) continue;
      if (e.number===24 && !['Максимум с лимитом','Кратчайшая строка'].includes(e.title))continue;
      if (e.title==='Расписание встреч')continue;
      const {prompt,question,answer,source}=bank.get(e.id);
      console.log(JSON.stringify([e.number,e.variant,source.name,[...prompt,question].join(' '),e.title,answer]));
    }"""
    lines = subprocess.check_output(['node','-e',program],cwd=Path(__file__).resolve().parents[1]).splitlines()
    with ZipFile(sys.argv[1]) as workbook:
        assert len(workbook.namelist())==3301
        for line in lines:
            n,v,name,text,title,answer = json.loads(line)
            data = workbook.read(f'{v:02d}/{name}')
            actual = solve(n,data,text,title)
            assert actual==answer,(n,v,title,actual,answer)
    print('Independent workbook checks:',len(lines))
