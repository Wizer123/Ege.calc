import json
import os
import re
import time
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from bs4 import BeautifulSoup

BASE_URL = "https://www.postupashkin.ru"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; EgeCalcBot/2.6)"}
DATA_DIR = "data"
MAX_WORKERS = 10

IGNORE_SLUGS = {
    "city", "spec", "specialties", "professions", "colleges",
    "regions", "top", "rating", "search", "compare", "priem-2026", "karta",
}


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
    url = f"{BASE_URL}/catalog/{uni_slug}/priem-2026/prikazy"
    entries: dict[tuple[str, str], dict] = {}
    code_to_keys: dict[str, list[tuple[str, str]]] = {}
    try:
        resp = session.get(url, timeout=15)
        if resp.status_code != 200:
            return []

        soup = BeautifulSoup(resp.text, "html.parser")
        uni_name = fallback_name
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
            if not (90 <= score <= 510):
                continue

            m = re.match(r"(\d{2}\.\d{2}\.\d{2})\s+([^\n]+)", tds[0])
            if not m:
                continue

            code = m.group(1)
            title = clean_text(re.sub(r"В план поступления.*", "", m.group(2)))
            prog = f"{title} ({code})"
            key = (uni_name, prog)

            row_meta = " ".join(tds[1:-1]).lower()
            is_paid = any(w in row_meta for w in ("платн", "договор", "коммерц", "контракт"))

            if key not in entries:
                entries[key] = {
                    "u": uni_name,
                    "p": prog,
                    "s": guess_subjects(code),
                    "b": 0,
                    "c": None,
                    "l": uni_slug,
                }
                code_to_keys.setdefault(code, []).append(key)

            if is_paid:
                if entries[key]["c"] is None or score < entries[key]["c"]:
                    entries[key]["c"] = score
            else:
                if entries[key]["b"] == 0 or score < entries[key]["b"]:
                    entries[key]["b"] = score

        # Добираем баллы на платное со страницы вуза, если их не было в приказах
        if entries and any(v["c"] is None for v in entries.values()):
            try:
                r_main = session.get(f"{BASE_URL}/catalog/{uni_slug}", timeout=12)
                if r_main.status_code == 200:
                    msoup = BeautifulSoup(r_main.text, "html.parser")
                    for block in msoup.find_all(["tr", "div", "li"]):
                        txt = clean_text(block.get_text(" ", strip=True))
                        if len(txt) > 350 or not re.search(r"\d{2}\.\d{2}\.\d{2}", txt):
                            continue
                        cm = re.search(r"(\d{2}\.\d{2}\.\d{2})", txt)
                        pm = re.search(
                            r"(?:платн\w*|контракт\w*|договор\w*)[^\d]{0,25}\b(\d{3})\b(?!\s*(?:000|₽|руб|тыс|мест))",
                            txt,
                            re.I,
                        )
                        if cm and pm:
                            c_score = int(pm.group(1))
                            if 90 <= c_score <= 310:
                                for k in code_to_keys.get(cm.group(1), []):
                                    b_val = entries[k]["b"]
                                    if b_val and c_score >= b_val:
                                        continue
                                    if entries[k]["c"] is None or c_score < entries[k]["c"]:
                                        entries[k]["c"] = c_score
            except Exception:
                pass
    except Exception:
        pass

    # Финальная проверка: платка не может быть выше бюджета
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
        print(f"Готово! Собрано городов: {len(cities_index)} ({payload['updated']})")
    else:
        print("Программы не найдены, cities.json не перезаписан.")


if __name__ == "__main__":
    main()
