import json
import os
import re
import time
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from bs4 import BeautifulSoup
from requirements_2026 import enrich
from offers import prices, merge_rows, write_bundle

BASE_URL = "https://www.postupashkin.ru"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; EgeCalcBot/2.8)"}
DATA_DIR = "data"
MAX_WORKERS = 10

IGNORE_SLUGS = {
    "city", "spec", "specialties", "professions", "colleges",
    "regions", "top", "rating", "search", "compare", "priem-2026", "karta",
}

SKIP_KEYWORDS = (
    "платн", "договор", "коммерц", "контракт",
    "целев", "квот", "особ", "отдельн", "бви",
)


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[⭐★☆]", "", text or "")).strip()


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

        headers = [th.get_text(strip=True) for th in table.select("tr:first-child th")]
        seats = headers.index("Мест") if "Мест" in headers else None
        for tr in table.find_all("tr")[1:]:
            tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
            if len(tds) < 6 or "Очная" not in tds[1]:
                continue

            score_str = tds[-1].strip()
            places = None
            if seats is not None and seats < len(tds) and tds[seats].isdecimal():
                places = int(tds[seats])
            score = int(score_str) if score_str.isdecimal() else None
            if score is None and (not places or score_str not in ("—", "-", "")):
                continue
            if score is not None and not (115 <= score <= 510):
                continue

            row_meta = " ".join(tds[1:-1]).lower()
            if any(w in row_meta for w in SKIP_KEYWORDS):
                continue

            m = re.match(r"(\d{2}\.\d{2}\.\d{2})\s+([^\n]+)", tds[0])
            if not m:
                continue

            code = m.group(1)
            if code[3:5] not in ("03", "05") and score is None:
                continue
            title = clean_text(re.sub(r"В план поступления.*", "", m.group(2)))
            prog = f"{title} ({code})"
            key = (uni_name, prog)

            if key not in entries or (score is not None and score < (entries[key]["b"] or 511)):
                entries[key] = {
                    "u": uni_name,
                    "p": prog,
                    "s": [],
                    "b": score,
                    "l": uni_slug,
                }
                # Same admission group as the minimum historical score.
                if places is not None:
                    entries[key]["places"] = places
    except Exception as exc:
        print(f"[ERR SCORES] {uni_slug}: {exc}")
        return []

    rows = list(entries.values())
    if rows:
        cards = None
        try:
            response = session.get(f"{BASE_URL}/catalog/{uni_slug}", timeout=25)
            response.raise_for_status()
            cards = enrich(rows, response.content.decode("utf-8"))
        except Exception as exc:
            print(f"[ERR SUBJECTS] {uni_slug}: {exc}")
            enrich(rows, "")
        try:
            response = session.get(f"{BASE_URL}/catalog/{uni_slug}/stoimost", timeout=25)
            response.raise_for_status()
            prices(rows, response.content.decode("utf-8"), uni_slug, cards)
        except Exception as exc:
            print(f"[ERR TUITION] {uni_slug}: {exc}")
    return rows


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

    index_path = os.path.join(DATA_DIR, "cities.json")
    old_index = {}
    if os.path.isfile(index_path):
        with open(index_path, encoding="utf-8") as file:
            old_index = {city["id"]: city for city in json.load(file)["cities"]}
    cities_index = dict(old_index)
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = {
            executor.submit(process_city, slug, name): (slug, name)
            for slug, name in cities
        }
        for future in as_completed(futures):
            city_slug, city_name, programs = future.result()
            city_path = os.path.join(DATA_DIR, f"{city_slug}.json")

            previous = load_existing_city(city_path)
            if programs:
                programs = merge_rows(previous, programs)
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
                cities_index[city_slug] = {
                    "id": city_slug,
                    "name": city_name,
                    "count": final_count,
                }

    if cities_index:
        cities_index = sorted(cities_index.values(), key=lambda x: x["count"], reverse=True)
        payload = {
            "updated": datetime.now().strftime("%d.%m.%Y"),
            "cities": cities_index,
        }
        with open(os.path.join(DATA_DIR, "cities.json"), "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        write_bundle(DATA_DIR, cities_index)
        print(f"Готово! Собрано городов: {len(cities_index)} ({payload['updated']})")
    else:
        print("Программы не найдены, cities.json не перезаписан.")


if __name__ == "__main__":
    from fetch_paid import main as update_paid
    main()
    update_paid()
