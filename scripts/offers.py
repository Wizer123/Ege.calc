"""Full-time program data for the 2026 admission cycle."""
import re
from collections import defaultdict
from bs4 import BeautifulSoup


def prices(rows, html, slug, cards=None):
    soup = BeautifulSoup(html, "html.parser")
    if not soup.title or "2026/27" not in soup.title.get_text():
        return
    found = defaultdict(set)
    links = {}
    for cell in soup.select("td[data-price]"):
        tr = cell.find_parent("tr")
        cols = tr.find_all("td") if tr else []
        if len(cols) < 3 or cols[1].get_text(strip=True).lower() != "очная":
            continue
        link, code = cols[0].find("a", href=True), cols[0].find("span")
        if not link or not code or not link["href"].startswith(f"/catalog/{slug}/program/"):
            continue
        value = cell["data-price"]
        # Quarantine suspicious annual amounts (e.g. 1 or 513 RUB);
        # never guess a missing multiplier or convert semester prices.
        if not value.isdecimal() or not 30_000 <= int(value) <= 3_000_000:
            continue
        name = " ".join(link.stripped_strings)
        code = code.get_text(strip=True)
        program = f"{name} ({code})"
        found[program].add(int(value))
        if slug in {"mgu", "ros-akademiya-muzyki-im-gnesinyh",
                    "ufimskiy-gosudarstvennyy-institut-iskusstv-imeni-z"}:
            continue  # catalog may omit additional university exams
        if cards and re.fullmatch(r"\d{2}\.(03|05)\.\d{2}", code):
            from requirements_2026 import norm
            degree = "бакалавриат" if code[3:5] == "03" else "специалитет"
            matches = cards.get((norm(name), degree), [])
            if len(matches) == 1:
                slots, pid = matches[0]
                if slots and link["href"] == f"/catalog/{slug}/program/{pid}":
                    links[program] = (slots, link["href"])
    existing = {row["p"] for row in rows}
    for program, (slots, path) in links.items():
        if program not in existing and rows:
            rows.append(dict(p=program, l=slug, u=rows[0]["u"], b=None, s=slots,
                             year=2026, source="https://www.postupashkin.ru" + path))
    for row in rows:
        values = found.get(row["p"])
        if values:
            row["tuition"] = min(values)
            if len(values) > 1:
                row["tuitionMax"] = max(values)
            else:
                row.pop("tuitionMax", None)


def merge_rows(previous, programs):
    merged = {(r["l"], r["p"]): r for r in programs}
    for old in previous:
        if not old.get("l"):
            continue
        key = old["l"], old["p"]
        if key not in merged:
            merged[key] = old if old.get("source") else dict(old, s=[])
            continue
        new = merged[key]
        if new["b"] is None and old.get("b"):
            new["b"] = old["b"]
            if old.get("source"):
                for field in ("s", "year", "source", "dvi"):
                    if field in old:
                        new[field] = old[field]
            elif old["b"] > len(new["s"]) * 100 + 10:
                new["s"] = []
                new.pop("source", None)
                new.pop("year", None)
        if old.get("source") and old.get("year") == 2026 and not new["s"]:
            if (new["b"] or 0) <= 100 * (len(old["s"]) + len(old.get("dvi", []))) + 10:
                for field in ("s", "year", "source", "dvi"):
                    if field in old:
                        new[field] = old[field]
        if "tuition" not in new and "tuition" in old:
            for field in ("tuition", "tuitionMax"):
                if field in old:
                    new[field] = old[field]
        if "places" not in new and old["b"] == new["b"] and "places" in old:
            new["places"] = old["places"]
    return sorted(merged.values(), key=lambda x: -(x["b"] or 0))


def write_bundle(directory, cities):
    """Same data as the per-city files for clients with gzip support."""
    import gzip
    import json
    from pathlib import Path
    base = Path(directory)
    data = {}
    for city in cities:
        key = city["id"]
        data[key] = json.loads((base / f"{key}.json").read_text(encoding="utf-8"))
        if len(data[key]) != city["count"]:
            raise ValueError(f"Incorrect program count for {key}")
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    (base / "russia.json.gz").write_bytes(gzip.compress(raw, mtime=0))
