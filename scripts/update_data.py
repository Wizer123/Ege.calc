import json
import os
import re
import time
import threading
from urllib.parse import quote_plus
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from bs4 import BeautifulSoup

BASE_URL = "https://www.postupashkin.ru"
VUZOPEDIA_URL = "https://vuzopedia.ru"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
    "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8",
}
DATA_DIR = "data"
MAX_WORKERS = 8

IGNORE_SLUGS = {
    "city", "spec", "specialties", "professions", "colleges",
    "regions", "top", "rating", "search", "compare", "priem-2026", "karta",
}

PAID_KEYWORDS = ("платн", "договор", "коммерц", "контракт")
SKIP_QUOTA_KEYWORDS = ("целев", "квот", "особ", "отдельн", "бви")

# Предохранитель и кэш для второго источника (Вузопедия)
vp_lock = threading.Lock()
vp_fail_streak = 0
vp_disabled = False
vp_uni_cache: dict[str, dict[str, int]] = {}
vp_enriched_total = 0


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[⭐★☆]", "", text or "")).strip()


def guess_subjects(code: str) -> list:
    prefix = code[:2]
    if prefix in ("01", "02", "09", "10"):
        return ["rus", "math", ["inf", "phys"]]
    if prefix in ("03", "07", "08", "11", "12", "13", "14", "15", "16", "20", "21", "22", "24", "27"):
        return ["rus", "math", ["phys", "inf"]]
    if prefix in ("04", "18"):
        return ["rus", "chem", ["math", "bio"]]
    if prefix == "05":
        return ["rus", "geo", ["math", "bio"]]
    if prefix in ("06", "19"):
        return ["rus", "bio", ["chem", "math"]]
    if prefix in ("30", "31", "32", "33", "34"):
        return ["rus", "chem", "bio"]
    if prefix == "37":
        return ["rus", "bio", ["soc", "math"]]
    if prefix == "38":
        return ["rus", "math", ["soc", "inf", "eng"]]
    if prefix in ("39", "40", "41", "42", "43", "44"):
        return ["rus", "soc", ["hist", "eng"]]
    if prefix == "45":
        return ["rus", "eng", ["hist", "soc", "lit"]]
    return ["rus", "math", ["inf", "phys", "soc"]]


def vp_mark_fail() -> None:
    global vp_fail_streak, vp_disabled
    with vp_lock:
        vp_fail_streak += 1
        if vp_fail_streak >= 3 and not vp_disabled:
            vp_disabled = True
            print("[VUZOPEDIA] Защита от ботов (403/429) — второй источник отключён, продолжаем без него.")


def vp_mark_ok() -> None:
    global vp_fail_streak
    with vp_lock:
        vp_fail_streak = 0


def fetch_vuzopedia_paid(session: requests.Session, uni_name: str) -> dict[str, int]:
    """Возвращает словарь {код_специальности: проходной_балл_на_платное} с vuzopedia.ru."""
    global vp_disabled
    if vp_disabled:
        return {}

    cache_key = uni_name.lower().strip()
    with vp_lock:
        if cache_key in vp_uni_cache:
            return vp_uni_cache[cache_key]

    paid_map: dict[str, int] = {}
    try:
        # 1. Ищем страницу вуза по названию
        q = quote_plus(uni_name[:60])
        r = session.get(f"{VUZOPEDIA_URL}/search?q={q}", timeout=10)
        if r.status_code in (403, 429, 503):
            vp_mark_fail()
            return {}
        if r.status_code != 200:
            return {}
        vp_mark_ok()

        soup = BeautifulSoup(r.text, "html.parser")
        vuz_href = None
        for a in soup.find_all("a", href=True):
            m = re.match(r"^(/vuz/\d+)/?$", a["href"].strip())
            if m:
                vuz_href = m.group(1)
                break

        if not vuz_href:
            with vp_lock:
                vp_uni_cache[cache_key] = {}
            return {}

        # 2. Загружаем страницу специальностей вуза
        time.sleep(0.25)
        r2 = session.get(f"{VUZOPEDIA_URL}{vuz_href}/spec", timeout=10)
        if r2.status_code in (403, 429, 503):
            vp_mark_fail()
            return {}
        if r2.status_code != 200:
            return {}
        vp_mark_ok()

        soup2 = BeautifulSoup(r2.text, "html.parser")
        # Ищем блоки направлений, где есть код XX.XX.XX и упоминание «платн»
        for block in soup2.find_all(["div", "tr", "li"]):
            txt = clean_text(block.get_text(" ", strip=True))
            if len(txt) < 25 or len(txt) > 900:
                continue
            code_m = re.search(r"\b(\d{2}\.\d{2}\.\d{2})\b", txt)
            if not code_m:
                continue
            code = code_m.group(1)

            # Ищем балл рядом со словом «платн» (например: «Платно от 142» или «142 балла платно»)
            m_paid = re.search(
                r"(?:платн\w*[^\d]{0,25}(\d{3})|(\d{3})\s*(?:б\.|балл\w*)?\s*[^\d]{0,15}платн)",
                txt,
                re.IGNORECASE,
            )
            if not m_paid:
                continue
            score = int(m_paid.group(1) or m_paid.group(2))
            if 115 <= score <= 400:
                if code not in paid_map or score < paid_map[code]:
                    paid_map[code] = score
    except Exception:
        pass

    with vp_lock:
        vp_uni_cache[cache_key] = paid_map
    return paid_map


def fetch_cities(session: requests.Session) -> list[tuple[str, str]]:
    cities: dict[str, str] = {}
    for page in range(1, 30):
        url = f"{BASE_URL}/catalog/city" if page == 1 else f"{BASE_URL}/catalog/city?page={page}"
        try:
            resp = session.get(url, timeout=20)
            if resp.status_code != 200:
                break
            soup = BeautifulSoup(resp.text, "html.parser")
            found_new = 0
            for a in soup.find_all("a", href=True):
                m = re.match(r"^(?:https?://[^/]+)?/catalog/city/([a-z0-9\-]+)/?$", a["href"].strip())
                if not m:
                    continue
                slug = m.group(1)
                name = clean_text(re.sub(r"\s*\(?\d+.*$", "", a.get_text(" ", strip=True)))
                if name and slug not in cities:
                    cities[slug] = name
                    found_new += 1
            if found_new == 0:
                break
            time.sleep(0.1)
        except Exception as e:
            print(f"[ERR CITIES] p.{page}: {e}")
            break

    print(f"Найдено городов в каталоге: {len(cities)}")
    return list(cities.items())


def extract_uni_links(html: str, unis: dict[str, str]) -> int:
    soup = BeautifulSoup(html, "html.parser")
    found_new = 0
    for a in soup.find_all("a", href=True):
        m = re.match(r"^(?:https?://[^/]+)?/catalog/([a-z0-9\-]+)/?$", a["href"].strip())
        if not m:
            continue
        slug = m.group(1)
        if slug in IGNORE_SLUGS or slug in unis:
            continue
        name = clean_text(a.get_text(" ", strip=True))
        unis[slug] = name[:85] if len(name) >= 2 else slug.upper()
        found_new += 1
    return found_new


def fetch_city_unis(session: requests.Session, city_slug: str) -> list[tuple[str, str]]:
    unis: dict[str, str] = {}
    try:
        rk = session.get(f"{BASE_URL}/catalog/city/{city_slug}/karta", timeout=15)
        if rk.status_code == 200:
            extract_uni_links(rk.text, unis)
    except Exception:
        pass

    for page in range(1, 15):
        url = f"{BASE_URL}/catalog/city/{city_slug}" if page == 1 else f"{BASE_URL}/catalog/city/{city_slug}?page={page}"
        try:
            resp = session.get(url, timeout=15)
            if resp.status_code != 200:
                break
            found_new = extract_uni_links(resp.text, unis)
            if found_new == 0 and page > 1:
                break
            time.sleep(0.05)
        except Exception as e:
            print(f"[ERR CITY] {city_slug} p.{page}: {e}")
            break

    return list(unis.items())


def parse_uni(session: requests.Session, uni_slug: str, fallback_name: str) -> list[dict]:
    global vp_enriched_total
    url = f"{BASE_URL}/catalog/{uni_slug}/priem-2026/prikazy"
    entries: dict[tuple[str, str], dict] = {}
    codes_by_key: dict[tuple[str, str], str] = {}
    uni_name = fallback_name

    try:
        resp = session.get(url, timeout=15)
        if resp.status_code != 200:
            return []

        soup = BeautifulSoup(resp.text, "html.parser")
        title_tag = soup.find("title")
        if title_tag:
            tm = re.search(r"Проходные баллы\s+(.+?)\s+2026", title_tag.get_text(" ", strip=True))
            if tm:
                uni_name = clean_text(tm.group(1))

        table = soup.find("table")
        if not table:
            return []

        for tr in table.find_all("tr")[1:]:
            tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
            if len(tds) < 6 or "Очная" not in tds[1]:
                continue

            score_str = tds[-1].strip()
            if not score_str.isdigit():
                continue
            score = int(score_str)
            if not (115 <= score <= 510):
                continue

            row_meta = " ".join(tds[1:-1]).lower()
            if any(w in row_meta for w in SKIP_QUOTA_KEYWORDS):
                continue

            m = re.match(r"(\d{2}\.\d{2}\.\d{2})\s+([^\n]+)", tds[0])
            if not m:
                continue

            code = m.group(1)
            title = clean_text(re.sub(r"В план поступления.*", "", m.group(2)))
            prog = f"{title} ({code})"
            key = (uni_name, prog)

            is_paid = any(w in row_meta for w in PAID_KEYWORDS)

            if key not in entries:
                entries[key] = {
                    "u": uni_name,
                    "p": prog,
                    "s": guess_subjects(code),
                    "b": 0,
                    "c": None,
                    "l": uni_slug,
                }
                codes_by_key[key] = code

            if is_paid:
                if entries[key]["c"] is None or score < entries[key]["c"]:
                    entries[key]["c"] = score
            else:
                if entries[key]["b"] == 0 or score < entries[key]["b"]:
                    entries[key]["b"] = score
    except Exception:
        pass

    # Аккуратная догрузка платки с Вузопедии для направлений, где её нет
    if entries and not vp_disabled and any(v["c"] is None for v in entries.values()):
        vp_paid = fetch_vuzopedia_paid(session, uni_name)
        if vp_paid:
            added = 0
            for key, v in entries.items():
                if v["c"] is None:
                    code = codes_by_key.get(key)
                    if code and code in vp_paid:
                        v["c"] = vp_paid[code]
                        added += 1
            if added:
                with vp_lock:
                    vp_enriched_total += added

    # Финальная проверка: платка не может быть выше или равна бюджету
    for v in entries.values():
        if v["b"] > 0 and v["c"] is not None and v["c"] >= v["b"]:
            v["c"] = None

    return [v for v in entries.values() if v["b"] > 0 or v["c"] is not None]


def process_city(city_slug: str, city_name: str) -> tuple[str, str, list[dict]]:
    with requests.Session() as session:
        session.headers.update(HEADERS)
        unis = fetch_city_unis(session, city_slug)
        if not unis:
            return city_slug, city_name, []

        programs: list[dict] = []
        for uni_slug, uni_name in unis:
            programs.extend(parse_uni(session, uni_slug, uni_name))
            time.sleep(0.05)

    return city_slug, city_name, programs


def load_existing_city(path: str) -> list[dict]:
    if not os.path.exists(path):
        return []
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def main() -> None:
    os.makedirs(DATA_DIR, exist_ok=True)

    with requests.Session() as session:
        session.headers.update(HEADERS)
        cities = fetch_cities(session)

    if not cities:
        print("Не удалось получить список городов.")
        return

    cities_index: list[dict] = []
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = {
            executor.submit(process_city, slug, name): (slug, name)
            for slug, name in cities
        }
        for future in as_completed(futures):
            city_slug, city_name, programs = future.result()
            city_path = os.path.join(DATA_DIR, f"{city_slug}.json")

            if programs:
                programs.sort(key=lambda x: x["b"] or x["c"] or 0, reverse=True)
                with open(city_path, "w", encoding="utf-8") as f:
                    json.dump(programs, f, ensure_ascii=False, separators=(",", ":"))
                final_count = len(programs)
                print(f"[OK] {city_name}: {final_count} спец.")
            else:
                old_data = load_existing_city(city_path)
                final_count = len(old_data)
                if final_count:
                    print(f"[CACHE] {city_name}: оставлено {final_count} спец.")

            if final_count:
                cities_index.append({
                    "id": city_slug,
                    "name": city_name,
                    "count": final_count,
                })

    if cities_index:
        cities_index.sort(key=lambda x: x["count"], reverse=True)
        payload = {
            "updated": datetime.now().strftime("%d.%m.%Y"),
            "cities": cities_index,
        }
        with open(os.path.join(DATA_DIR, "cities.json"), "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        print(f"Готово! Собрано городов: {len(cities_index)} ({payload['updated']}), догружено платки: {vp_enriched_total}")
    else:
        print("Программы не найдены, cities.json не перезаписан.")


if __name__ == "__main__":
    main()
