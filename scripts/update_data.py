import json
import os
import re
import time
import requests
from bs4 import BeautifulSoup

CONFIG = {
    "msk": {
        "name": "Москва",
        "unis": [
            ("НИУ ВШЭ", "niu-vshe"),
            ("МГТУ им. Баумана", "mgtu-im-n-e-baumana"),
            ("НИЯУ МИФИ", "niyau-mifi"),
            ("РТУ МИРЭА", "rtu-mirea"),
            ("НИТУ МИСИС", "nitu-misis"),
            ("МАИ", "mai"),
            ("НИУ МЭИ", "niu-mei"),
            ("Финансовый университет", "finansovyy-universitet-pri-pravitelstve-rf"),
            ("РЭУ им. Плеханова", "reu-im-g-v-plehanova"),
            ("Сеченовский университет", "pervyy-mgmu-im-i-m-sechenova"),
        ]
    },
    "spb": {
        "name": "Санкт-Петербург",
        "unis": [
            ("ИТМО", "itmo"),
            ("СПбГУ", "spbgu"),
            ("СПбПУ (Политех)", "spbpu"),
            ("ЛЭТИ", "spbgetu-leti"),
            ("НИУ ВШЭ (СПб)", "niu-vshe-spb"),
            ("ГУАП", "guap"),
            ("СПбГЭУ", "spbgeu"),
            ("Горный университет", "spgu"),
        ]
    },
    "kzn": {
        "name": "Казань",
        "unis": [
            ("КФУ", "kfu"),
            ("КНИТУ-КАИ", "knitu-kai"),
            ("КНИТУ (КХТИ)", "knitu"),
            ("КГЭУ", "kgeu"),
            ("Иннополис", "universitet-innopolis"),
            ("КГМУ", "kgmu-kazan"),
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
    "nsk": {
        "name": "Новосибирск",
        "unis": [
            ("НГУ", "ngu"),
            ("НГТУ", "ngtu"),
            ("НГУЭУ", "ngueu"),
            ("НГМУ", "ngmu"),
        ]
    },
    "nn": {
        "name": "Нижний Новгород",
        "unis": [
            ("ННГУ им. Лобачевского", "nngu"),
            ("НГТУ им. Алексеева", "ngtu-im-r-e-alekseeva"),
            ("НИУ ВШЭ (НН)", "niu-vshe-nn"),
            ("ПИМУ", "pimu"),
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
    "tsk": {
        "name": "Томск",
        "unis": [
            ("ТГУ", "tgu-tomsk"),
            ("ТПУ", "tpu"),
            ("ТУСУР", "tusur"),
            ("СибГМУ", "sibgmu"),
        ]
    },
    "smr": {
        "name": "Самара",
        "unis": [
            ("Самарский университет", "ssau"),
            ("СамГТУ", "samgtu"),
            ("СамГМУ", "samgmu"),
        ]
    },
    "rnd": {
        "name": "Ростов-на-Дону",
        "unis": [
            ("ЮФУ", "yufu"),
            ("ДГТУ", "dgtu"),
            ("РостГМУ", "rostgmu"),
        ]
    },
    "krd": {
        "name": "Краснодар",
        "unis": [
            ("КубГУ", "kubgu"),
            ("КубГТУ", "kubgtu"),
            ("КубГМУ", "kubgmu"),
        ]
    },
    "vrn": {
        "name": "Воронеж",
        "unis": [
            ("ВГУ", "vgu"),
            ("ВГТУ", "vgtu"),
            ("ВГМУ им. Бурденко", "vgmu-im-n-n-burdenko"),
        ]
    },
    "prm": {
        "name": "Пермь",
        "unis": [
            ("ПГНИУ", "pgniu"),
            ("ПНИПУ", "pnipu"),
            ("НИУ ВШЭ (Пермь)", "niu-vshe-perm"),
        ]
    },
    "krs": {
        "name": "Красноярск",
        "unis": [
            ("СФУ", "sfu"),
            ("СибГУ им. Решетнева", "sibgu-im-m-f-reshetneva"),
        ]
    },
    "chl": {
        "name": "Челябинск",
        "unis": [
            ("ЮУрГУ", "yuurgu"),
            ("ЧелГУ", "chelgu"),
        ]
    },
    "srt": {
        "name": "Саратов",
        "unis": [
            ("СГУ им. Чернышевского", "sgu"),
            ("СГТУ им. Гагарина", "sgtu"),
        ]
    },
    "tmn": {
        "name": "Тюмень",
        "unis": [
            ("ТюмГУ", "tyumgu"),
            ("ТИУ", "tiu"),
        ]
    },
    "vdk": {
        "name": "Владивосток",
        "unis": [
            ("ДВФУ", "dvfu"),
            ("ВВГУ", "vvgu"),
        ]
    },
    "kgd": {
        "name": "Калининград",
        "unis": [
            ("БФУ им. Канта", "bfu-im-i-kanta"),
        ]
    },
    "vlg": {
        "name": "Волгоград",
        "unis": [
            ("ВолГУ", "volgu"),
            ("ВолгГТУ", "volggtu"),
        ]
    }
}

HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; EgeCalcBot/1.0)"}

def guess_subjects(code: str):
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
            print(f"[SKIP] {uni_name} ({slug}): HTTP {r.status_code}")
            return items
        soup = BeautifulSoup(r.text, "html.parser")
        table = soup.find("table")
        if not table:
            print(f"[EMPTY] {uni_name} ({slug}): нет таблицы")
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
            time.sleep(0.8)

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
        cities_index.sort(key=lambda x: x["count"], reverse=True)
        with open("data/cities.json", "w", encoding="utf-8") as f:
            json.dump(cities_index, f, ensure_ascii=False, indent=2)
        print(f"Готово! Обновлено городов: {len(cities_index)}")

if __name__ == "__main__":
    main()
