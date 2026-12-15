"""2026 paid admissions supplement. Never infer a cutoff from applications."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import os
import requests
from bs4 import BeautifulSoup
from requirements_2026 import norm, parse_slots

ROOT = "https://www.postupashkin.ru/catalog/"
FORMS = ["очная", "очно-заочная", "заочная"]
CODE = r"\d{2}\.(?:03|05)\.\d{2}"


def read(kind, slug):
    cache = os.getenv("CATALOG_CACHE")
    if cache:
        f = Path(cache, kind, slug)
        return f.read_text(errors="ignore") if f.exists() else ""
    path = {"maps": "city/" + slug + "/karta", "meta": slug, "cost": slug + "/stoimost"}
    try:
        response = requests.get(ROOT + path[kind], timeout=20)
        response.raise_for_status()
        return response.content.decode()
    except (requests.RequestException, UnicodeError):
        return ""


def parse(slug, meta, cost):
    info, offers, exams = {}, {}, {}
    doc = BeautifulSoup(meta, "html.parser")
    if 'Учредитель: гос.' in meta:
        info["gov"] = True
    if "У организации есть общежитие" in meta:
        info["dorm"] = True
    for a in doc.select("a.pc[href]"):
        e, y = a.select_one(".pc__ege[title]"), a.select_one(".pc__yr")
        if e and y and y.get_text(strip=True) == "2026":
            exams[a["href"]] = parse_slots(e["title"])

    def record(name, form):
        return offers.setdefault((name, form), [name, FORMS.index(form), [], []])

    fees = BeautifulSoup(cost, "html.parser")
    has_seats = any("Платных мест" in th.text for th in fees.select("th"))
    if fees.title and "2026/27" in fees.title.text:
        for tr in fees.select("tr"):
            cols = tr.find_all("td")
            if len(cols) < 4 or not has_seats:
                continue
            a, code = cols[0].find("a", href=True), cols[0].find("span")
            form, price = norm(cols[1].text), cols[2].get("data-price", "")
            if not a or not code or form not in FORMS or not price.isdecimal() or not 30000 <= int(price) <= 3000000:
                continue
            pid = re.fullmatch(rf"/catalog/{re.escape(slug)}/program/(\d+)", a["href"])
            if not pid or not re.fullmatch(CODE, code.text.strip()):
                continue
            name = " ".join(a.stripped_strings) + " (" + code.text.strip() + ")"
            seats = "".join(cols[3].text.split())
            if seats == '0':
                continue
            x = [int(price), int(seats) if seats.isdecimal() else None, int(pid[1])]
            row = record(name, form)
            if x not in row[2]:
                row[2].append(x)
    for tr in doc.select("tr"):
        cols = tr.find_all("td")
        if len(cols) != 6:
            continue
        form = norm(cols[1].text).split(" · ")
        if len(form) != 2 or form[0] not in FORMS or form[1] != "платные места":
            continue
        a = cols[0].find("a", href=True)
        if not a:
            continue
        link = re.fullmatch(rf"/catalog/{re.escape(slug)}/priem-2026/list/(\d+)", a["href"])
        name = re.fullmatch(rf"({CODE}) (.+)", " ".join(a.text.replace("→","").split()))
        score = re.fullmatch(r"(\d+) приказ", " ".join(cols[-1].stripped_strings))
        if not link or not name or not score or not 1 <= int(score[1]) <= 510:
            continue
        seats = "".join(cols[2].text.split())
        profile = " ".join(x.get_text(" ",strip=True) for x in cols[0].select("span")[1:])
        line = [int(score[1]),int(seats) if seats.isdecimal() else None,int(link[1]),profile]
        row = record(f"{name[2]} ({name[1]})", form[0])
        if line not in row[3]:
            row[3].append(line)
    for row in offers.values():
        ids = {r[2] for r in row[2]}
        if len(ids) == 1 and slug not in {"mgu","ros-akademiya-muzyki-im-gnesinyh","ufimskiy-gosudarstvennyy-institut-iskusstv-imeni-z"}:
            slots = exams.get(f"/catalog/{slug}/program/{next(iter(ids))}")
            if slots:
                row.append(slots)
    return info, list(offers.values())


def main():
    path = Path("data/paid.json")
    old = json.loads(path.read_text()) if path.exists() else {}
    cities = json.loads(Path("data/cities.json").read_text())["cities"]
    def city_data(city):
        cid = city["id"]
        unis = {r["l"]: [r["u"],False] for r in json.loads(Path(f"data/{cid}.json").read_text())}
        soup = BeautifulSoup(read("maps",cid), "html.parser")
        for a in soup.select('a.km-item[data-k="v"][href]'):
            m = re.fullmatch(r"/catalog/([a-z0-9-]+)", a["href"])
            if m and a.b:
                unis.setdefault(m[1],[a.b.get_text(strip=True),False])[1] = a.get("data-h") == "1"
        return cid, unis
    def university(job):
        cid, slug, name, dorm = job
        meta, cost = read("meta",slug), read("cost",slug)
        info, rows = parse(slug,meta,cost)
        if dorm:
            info["dorm"] = True
        previous = old.get(cid,{}).get(slug,{})
        if previous:
            merged = {(r[0],r[1]):r for r in rows}
            for r in previous["rows"]:
                current = merged.setdefault((r[0],r[1]),r)
                for i in (2,3):
                    if not current[i]:
                        current[i] = r[i]
                if len(current)==4 and len(r)==5 and r[2]==current[2]:
                    current.append(r[4])
            rows = list(merged.values())
            if not meta:
                info = {**previous,**info}
        return cid, slug, dict(info,u=name,rows=rows)
    with ThreadPoolExecutor(6) as pool:
        jobs = [(cid,l,u,d) for cid,unis in pool.map(city_data,cities) for l,(u,d) in unis.items()]
        for cid,slug,data in pool.map(university,jobs):
            if data["rows"] or data.get("gov") or data.get("dorm"):
                old.setdefault(cid,{})[slug] = data
    if old:
        path.write_text(json.dumps(old,ensure_ascii=False,separators=(",",":"))+"\n")


if __name__ == "__main__":
    main()
