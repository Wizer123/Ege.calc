import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from bs4 import BeautifulSoup

BASE_URL = "https://www.postupashkin.ru"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; EgeCalcBot/2.2)"}

IGNORE_SLUGS = {
    "city", "spec", "specialties", "professions", "colleges",
    "regions", "top", "rating", "search", "compare", "priem-2026", "karta"
}

def clean_text(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[⭐★☆]", "", s or "")).strip()

def guess_subjects(code: str):
    prefix = code[:2]
    if prefix in ("01", "02", "09", "10"):
        return ["rus", "math", ["inf", "phys"]]
    if prefix in ("03", "07", "08", "11", "12", "13", "14", "15", "16", "20", "21", "22", "24", "27"):
        return ["rus", "math", ["phys", "inf"]]
    if prefix in ("04", "18"):
        return ["rus", "chem", ["math", "bio"]]
    if prefix in ("05",):
        return ["rus", "geo", ["math", "bio"]]
    if prefix in ("06", "19"):
        return ["rus", "bio", ["chem", "math"]]
    if prefix in ("30", "31", "32", "33", "34"):
        return ["rus", "chem", "bio"]
    if prefix in ("37",):
        return ["rus", "bio", ["soc", "math"]]
    if prefix in ("38",):
        return ["rus", "math", ["soc", "inf", "eng"]]
    if prefix in ("39", "40", "41", "42", "43", "44"):
        return ["rus", "soc", ["hist", "eng"]]
    if prefix in ("45",):
        return ["rus", "eng", ["hist", "soc", "lit"]]
    return ["rus", "math", ["inf", "phys", "soc"]]

def fetch_cities():
    url = f"{BASE_URL}/catalog/city"
    r = requests.get(url, headers=HEADERS, timeout=20)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, "html.parser")
    cities = {}
    for a in soup.find_all("a", href=True):
        m = re.match(r"^(?:https?://[^/]+)?/catalog/city/([a-z0-9\-]+)/?$", a["href"].strip())
        if not m:
            continue
        slug = m.group(1)
        name = clean_text(re.sub(r"\s*\(?\d+.*$", "", a.get_text(" ", strip=True)))
        if name and slug not in cities:
            cities[slug] = name
    print(f"Найдено городов в каталоге: {len(cities)}")
    return list(cities.items())

def extract_uni_links(html: str, unis: dict) -> int:
    soup = BeautifulSoup(html, "html.parser")
    found_new = 0
    for a in soup.find_all("a", href=True):
        m = re.match(r"^(?:https?://[^/]+)?/catalog/([a-z0-9\-]+)/?$", a["href"].strip())
        if not m:
            continue
        slug = m.group(1)
        if slug in IGNORE_SLUGS:
            continue
        if slug not in unis:
            name = clean_text(a.get_text(" ", strip=True))
            unis[slug] = name[:85] if len(name) >= 2 else slug.upper()
            found_new += 1
    return found_new

def fetch_city_unis(city_slug: str):
    unis = {}
    # 1. Берём все вузы со страницы карты города (там они сразу целиком)
    try:
        rk = requests.get(f"{BASE_URL}/catalog/city/{city_slug}/karta", headers=HEADERS, timeout=15)
        if rk.status_code == 200:
            extract_uni_links(rk.text, unis)
    except Exception:
        pass

    # 2. Добираем со страниц каталога города
    for page in range(1, 15):
        url = f"{BASE_URL}/catalog/city/{city_slug}" if page == 1 else f"{BASE_URL}/catalog/city/{city_slug}?page={page}"
        try:
            r = requests.get(url, headers=HEADERS, timeout=15)
            if r.status_code != 200:
                break
            found_new = extract_uni_links(r.text, unis)
            if found_new == 0 and page > 1:
                break
            time.sleep(0.06)
        except Exception as e:
            print(f"[ERR CITY] {city_slug} p.{page}: {e}")
            break
    return list(unis.items())

def parse_uni(uni_slug: str, fallback_name: str):
    url = f"{BASE_URL}/catalog/{uni_slug}/priem-2026/prikazy"
    items = []
    try:
        r = requests.get(url, headers=HEADERS, timeout=15)
        if r.status_code != 200:
            return items
        soup = BeautifulSoup(r.text, "html.parser")

        # Вытаскиваем чистое короткое название вуза (например, "СПбГАСУ") из <title>
        uni_name = fallback_name
        title_tag = soup.find("title")
        if title_tag:
            tm = re.search(r"Проходные баллы\s+(.+?)\s+2026", title_tag.get_text(" ", strip=True))
            if tm:
                uni_name = clean_text(tm.group(1))

        table = soup.find("table")
        if not table:
            return items
        seen = set()
        for tr in table.find_all("tr")[1:]:
            tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
            if len(tds) < 6:
                continue
            if "Очная" not in tds[1]:
                continue
            score_str = tds[-1].strip()
            if not score_str.isdigit():
                continue
            score = int(score_str)
            if score < 100 or score > 510:
                continue
            m = re.match(r"(\d{2}\.\d{2}\.\d{2})\s+([^\n]+)", tds[0])
            if not m:
                continue
            code = m.group(1)
            title = clean_text(re.sub(r"В план поступления.*", "", m.group(2)))
            prog = f"{title} ({code})"
            key = (uni_name, prog)
            if key in seen:
                continue
            seen.add(key)
            items.append({
                "u": uni_name,
                "p": prog,
                "s": guess_subjects(code),
                "b": score,
                "c": None
            })
    except Exception:
        pass
    return items

def process_city(city_slug: str, city_name: str):
    unis = fetch_city_unis(city_slug)
    if not unis:
        return city_slug, city_name, []
    programs = []
    for uni_slug, uni_name in unis:
        programs.extend(parse_uni(uni_slug, uni_name))
        time.sleep(0.06)
    return city_slug, city_name, programs

def main():
    os.makedirs("data", exist_ok=True)
    cities = fetch_cities()
    if not cities:
        print("Не удалось получить список городов.")
        return

    cities_index = []
    with ThreadPoolExecutor(max_workers=10) as executor:
        futures = {
            executor.submit(process_city, slug, name): (slug, name)
            for slug, name in cities
        }
        for future in as_completed(futures):
            city_slug, city_name, programs = future.result()
            city_path = f"data/{city_slug}.json"
            if programs:
                programs.sort(key=lambda x: x["b"], reverse=True)
                with open(city_path, "w", encoding="utf-8") as f:
                    json.dump(programs, f, ensure_ascii=False, separators=(",", ":"))
                cities_index.append({
                    "id": city_slug,
                    "name": city_name,
                    "count": len(programs)
                })
                print(f"[OK] {city_name}: {len(programs)} спец.")

    if cities_index:
        cities_index.sort(key=lambda x: x["count"], reverse=True)
        with open("data/cities.json", "w", encoding="utf-8") as f:
            json.dump(cities_index, f, ensure_ascii=False, indent=2)
        print(f"Готово! Собрано городов: {len(cities_index)}")
    else:
        print("Программы не найдены, cities.json не перезаписан.")

if __name__ == "__main__":
    main()
