"""Verify branch records independently of Postupashkin, without writing production data."""
import argparse
import copy
import io
import json
from pathlib import Path
import re
import sys
import time

import requests
from bs4 import BeautifulSoup

SNAPSHOT = Path(__file__).resolve().parents[1] / "data/branches-2026.js"
PREFIX = "const branches26 = "
FEES = "https://admissions.kpfu.ru/wp-content/uploads/2026/11/15.05.2026_01-03_487_safin-l.r._urazova-a.r_compressed.pdf"
SUBJECTS = {"Математика профильная":"math","Информатика":"inf","Физика":"phys","Химия":"chem","Биология":"bio","Русский язык":"rus","Иностранный язык":"eng","Обществознание":"soc","История":"hist","Литература":"lit","География":"geo","внутреннее испытание вуза":"dvi"}
FORMS = ["очная", "очно-заочная", "заочная"]


def load():
    raw = SNAPSHOT.read_text(encoding="utf-8").strip()
    if not raw.startswith(PREFIX) or not raw.endswith(";"):
        raise ValueError("Unexpected branch file")
    return json.loads(raw[len(PREFIX):-1])


def get(session, url):
    response = session.get(url, timeout=20, allow_redirects=False)
    if response.status_code != 200:
        raise ValueError(f"{url}: HTTP {response.status_code}")
    return response.content


def parse_radar(html, city, row):
    doc = BeautifulSoup(html, "html.parser")
    text = " ".join(doc.get_text(" ", strip=True).split()).replace(" ,", ",")
    code = re.search(r"\((\d\d\.\d\d\.\d\d)\)", row["p"])
    key = (code[1] + " " if code else "") + FORMS[row["format"]] + " форма " + city + ", филиал"
    if not re.search(r"(?<![\w-])"+re.escape(key), text):
        raise ValueError(f"Место, код или форма не совпали: {key}")
    match = re.search(r"Проходной 2026 (\d{2,3}) общий конкурс, (?:бюджет|основной этап)", text)
    if not match or not 1 <= int(match[1]) <= 310:
        raise ValueError("Нет подтверждённого проходного по общему конкурсу")
    header = next((h for h in doc.select("h2,h3") if h.get_text(strip=True) == "Вступительные испытания"), None)
    if not header:
        raise ValueError("Нет перечня испытаний")
    line = text.split("Вступительные испытания ", 1)[1].split(" По перечню", 1)[0].split(" Где стоит", 1)[0]
    line = line.split(" Квоты и целевое", 1)[0]
    actual = [sorted(SUBJECTS[s.strip()] for s in slot.split(" или ")) for slot in line.split("·")]
    expected = [sorted(s) if isinstance(s, list) else [s] for s in row["s"]]
    expected.extend([["dvi"]] * len(row.get("dvi", [])))
    if sorted(actual) != sorted(expected):
        raise ValueError(f"Проверь экзамены: {line}")
    return int(match[1])


def kfu_prices(content):
    from pypdf import PdfReader
    pdf = PdfReader(io.BytesIO(content))
    result = {}
    for page, form in [(11, 0), (16, 2)]:
        text = " ".join(pdf.pages[page].extract_text().split())
        start = text.index("Елабужский институт")
        section = text[start:].split("Магистратура")[0]
        for code, fee in re.findall(r"(\d\d\.03\.\d\d)\s+(\d{3}\s?\d{3})\b", section):
            value = int(fee.replace(" ", ""))
            if result.setdefault((code, form), value) != value:
                raise ValueError("Неоднозначная цена КФУ")
    if len(result) < 10:
        raise ValueError("Неполная таблица стоимости КФУ")
    return result


def review(data, provider, session):
    candidate = copy.deepcopy(data)
    conflicts = []
    prices = kfu_prices(get(session, FEES)) if provider == "kfu" else {}
    checked = 0
    errors = []
    for campus in candidate.values():
        for row in campus["rows"]:
            if provider == "kfu":
                if campus["name"] != "Елабуга" or not row.get("tuition"):
                    continue
                code = re.search(r"\((\d\d\.03\.\d\d)\)", row["p"])[1]
                field, value = "tuition", prices[code, row["format"]]
            else:
                url = row["source"]
                if not re.fullmatch(r"https://vuzradar\.ru/vuzy/[a-z0-9-]+/[a-z0-9-]+", url):
                    raise ValueError("Unexpected source")
                time.sleep(1)
                try:
                    value = parse_radar(get(session, url), campus["name"], row)
                except Exception as exc:
                    errors.append(f"{url}: {exc}")
                    if len(errors) >= 4 or isinstance(exc, requests.RequestException) or "HTTP " in str(exc):
                        raise ValueError("\n".join(errors)) from exc
                    continue
                field = "b"
            checked += 1
            if row[field] != value:
                conflicts.append(f"{campus['name']} {row['p']} {field}: {row[field]} → {value}")
                row[field] = value
    if errors:
        raise ValueError("\n".join(errors))
    if not checked:
        raise ValueError("Нет данных для сверки")
    print(f"{provider}: проверено {checked}, расхождений {len(conflicts)}")
    return candidate, conflicts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("provider", choices=["radar", "kfu"])
    args = parser.parse_args()
    with requests.Session() as session:
        session.headers.update({"User-Agent": "EgeCalcBot/3.4"})
        candidate, conflicts = review(load(), args.provider, session)
    for conflict in conflicts:
        print(conflict)
    if conflicts:
        # Keep changed figures outside the release until the discrepancy is reviewed.
        output = Path(f"review-{args.provider}.json")
        output.write_text(json.dumps(candidate, ensure_ascii=False, indent=2), encoding="utf-8")
        sys.exit("Расхождение с источником. Опубликованные данные сохранены.")


if __name__ == "__main__":
    main()
