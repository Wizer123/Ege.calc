import json
import os
import re
import time
import requests
from bs4 import BeautifulSoup

# Конфиг городов и вузов (slug с postupashkin.ru)
# Чтобы добавить новый город или вуз — просто допиши строчку сюда
CONFIG = {
    "kzn": {
        "name": "Казань",
        "unis": [
            ("КФУ", "kfu"),
            ("КНИТУ-КАИ", "knitu-kai"),
            ("КНИТУ (КХТИ)", "knitu"),
            ("КГЭУ", "kgeu"),
            ("Иннополис", "universitet-innopolis"),
        ]
    },
    "ufa": {
        "name": "Уфа",
        "unis": [
            ("УУНиТ", "fgbou-vo-ufimskiy-universitet-nauki-i-tehnologiy"),
            ("УГНТУ", "ugntu"),
            ("БГМУ", "bashkirskiy-gosudarstvennyy-meditsinskiy-universitet"),
        ]
    },
    "ekb": {
        "name": "Екатеринбург",
        "unis": [
            ("УрФУ", "urfu"),
            ("УГМУ", "ugmu"),
            ("УрГЭУ", "urgeu"),
            ("УрГЮУ", "urgyuu"),
        ]
    },
    "spb": {
        "name": "Санкт-Петербург",
        "unis": [
            ("ИТМО", "itmo"),
            ("СПбГУ", "spbgu"),
            ("СПбПУ (Политех)", "spbpu"),
            ("ЛЭТИ", "spbgetu-leti"),
        ]
    },
    "msk": {
        "name": "Москва",
        "unis": [
            ("МГТУ им. Баумана", "mgtu-im-n-e-baumana"),
            ("НИЯУ МИФИ", "niyau-mifi"),
            ("РТУ МИРЭА", "rtu-mirea"),
        ]
    },
    "nsk": {
        "name": "Новосибирск",
        "unis": [
            ("НГУ", "ngu"),
            ("НГТУ", "ngtu"),
        ]
    },
    "nn": {
        "name": "Нижний Новгород",
        "unis": [
            ("ННГУ им. Лобачевского", "nngu"),
            ("НГТУ им. Алексеева", "ngtu-im-r-e-alekseeva"),
        ]
    }
}

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; EgeCalcBot/1.0)"}

def guess_subjects(code: str):
    """Определяет типовой набор ЕГЭ по коду направления (XX.XX.XX)."""
    prefix = code[:2]
    if prefix in ("01", "02", "09", "10"):
        return ["rus", "math", ["inf", "phys"]]
    if prefix in ("03", "08", "11", "12", "13", "14", "15", "16", "20", "21", "22", "24", "27"):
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
    if prefix in ("39", "40", "41", "42", "43"):
        return ["rus", "soc", ["hist", "eng"]]
    if prefix in ("45",):
        return ["rus", "eng", ["hist", "soc", "lit"]]
    return ["rus", "math", ["inf", "phys", "soc"]]

def parse_uni(uni_name: str, slug: str):
    url = f"https://www.postupashkin.ru/catalog/{slug}/priem-2026/prikazy"
    items = []
    try:
        r = requests.get(url, headers=HEADERS, timeout=20)
        if r.status_code != 200:
            print(f"[SKIP] {uni_name}: HTTP {r.status_code}")
            return items
        soup = BeautifulSoup(r.text, "html.parser")
        # Берём первую таблицу (основной этап — общий конкурс)
        table = soup.find("table")
        if not table:
            return items
        seen = set()
        for tr in table.find_all("tr")[1:]:
            tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
            if len(tds) < 6:
                continue
            # Только очная форма
            if "Очная" not in tds[1]:
                continue
            score_str = tds[-1].strip()
            if not score_str.isdigit():
                continue
            score = int(score_str)
            if score < 100 or score > 310:
                continue
            m = re.match(r"(\d{2}\.\d{2}\.\d{2})\s+([^\n]+)", tds[0])
            if not m:
                continue
            code = m.group(1)
            title = re.sub(r"В план поступления.*", "", m.group(2)).strip()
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
        print(f"[OK] {uni_name}: {len(items)} программ")
    except Exception as e:
        print(f"[ERR] {uni_name}: {e}")
    return items

def main():
    os.makedirs("data", exist_ok=True)
    cities_index = []

    for city_id, info in CONFIG.items():
        city_path = f"data/{city_id}.json"
        programs = []
        for uni_name, slug in info["unis"]:
            programs.extend(parse_uni(uni_name, slug))
            time.sleep(1.5) # Вежливая пауза

        # Если парсер собрал данные — обновляем файл; если нет — оставляем старый
        if programs:
            programs.sort(key=lambda x: x["b"], reverse=True)
            with open(city_path, "w", encoding="utf-8") as f:
                json.dump(programs, f, ensure_ascii=False, separators=(",", ":"))
        elif os.path.exists(city_path):
            with open(city_path, "r", encoding="utf-8") as f:
                programs = json.load(f)

        if programs:
            cities_index.append({
                "id": city_id,
                "name": info["name"],
                "count": len(programs)
            })

    if cities_index:
        with open("data/cities.json", "w", encoding="utf-8") as f:
            json.dump(cities_index, f, ensure_ascii=False, indent=2)
        print(f"Готово! Обновлено городов: {len(cities_index)}")

if __name__ == "__main__":
    main()
