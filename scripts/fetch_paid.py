import glob
import json
import os
import re
import shutil
import time
from urllib.parse import quote_plus
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from bs4 import BeautifulSoup

VUZOPEDIA_URL = "https://vuzopedia.ru"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36",
    "Accept-Language": "ru-RU,ru;q=0.9",
}
DATA_DIR = "data"
OUT_FILE = os.path.join(DATA_DIR, "paid.json")
MAX_WORKERS = 4


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def collect_unis() -> list[str]:
    unis = set()
    for path in glob.glob(os.path.join(DATA_DIR, "*.json")):
        name = os.path.basename(path)
        if name in ("cities.json", "paid.json"):
            continue
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, list):
                for item in data:
                    u = item.get("u")
                    if u:
                        unis.add(u)
        except Exception:
            pass
    return sorted(unis)


def fetch_uni_paid(uni_name: str) -> tuple[str, dict[str, int]]:
    paid_map: dict[str, int] = {}
    with requests.Session() as session:
        session.headers.update(HEADERS)
        try:
            q = quote_plus(uni_name[:60])
            r = session.get(f"{VUZOPEDIA_URL}/search?q={q}", timeout=12)
            if r.status_code != 200:
                return uni_name, {}

            soup = BeautifulSoup(r.text, "html.parser")
            vuz_href = None
            for a in soup.find_all("a", href=True):
                m = re.match(r"^(/vuz/\d+)/?$", a["href"].strip())
                if m:
                    vuz_href = m.group(1)
                    break
            if not vuz_href:
                return uni_name, {}

            time.sleep(0.2)
            r2 = session.get(f"{VUZOPEDIA_URL}{vuz_href}/spec", timeout=12)
            if r2.status_code != 200:
                return uni_name, {}

            soup2 = BeautifulSoup(r2.text, "html.parser")
            for block in soup2.find_all(["div", "tr", "li"]):
                txt = clean_text(block.get_text(" ", strip=True))
                if len(txt) < 25 or len(txt) > 900:
                    continue
                code_m = re.search(r"\b(\d{2}\.\d{2}\.\d{2})\b", txt)
                if not code_m:
                    continue
                code = code_m.group(1)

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
    return uni_name, paid_map


def main() -> None:
    unis = collect_unis()
    if not unis:
        print("Не найдены файлы в папке data/. Запусти скрипт из корня репозитория.")
        return

    print(f"Найдено уникальных вузов: {len(unis)}. Начинаю сбор платки...", flush=True)
    result: dict[str, dict[str, int]] = {}
    done = 0
    found_specs = 0

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = {executor.submit(fetch_uni_paid, u): u for u in unis}
        for future in as_completed(futures):
            done += 1
            uni_name, paid_map = future.result()
            if paid_map:
                result[uni_name] = paid_map
                found_specs += len(paid_map)
            if done % 20 == 0 or done == len(unis):
                print(f"[{done}/{len(unis)}] Вузов с платкой: {len(result)}, направлений: {found_specs}", flush=True)

    with open(OUT_FILE, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, separators=(",", ":"))

    # Копируем в Загрузки телефона, чтобы легко залить на GitHub через браузер
    dl_dir = "/sdcard/Download"
    if os.path.isdir(dl_dir):
        shutil.copy(OUT_FILE, os.path.join(dl_dir, "paid.json"))
        print(f"Готово! Файл скопирован в Загрузки телефона: {dl_dir}/paid.json")
    else:
        print(f"Готово! Файл сохранён в {OUT_FILE}")


if __name__ == "__main__":
    main()
