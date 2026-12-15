"""Requirements for full-time undergraduate admissions, 2026 only."""
import re
from collections import defaultdict
from bs4 import BeautifulSoup

UFA_SOURCE = "https://ufaart.ru/docs/priem/2026/vst-isp/bs-progr-vi.pdf"
THEORY = "Музыкально-теоретическая подготовка"
PERFORMANCE = ["Исполнение программы", "Коллоквиум", THEORY]
UFA = {
    "52.03.01": (3, ["Исполнительское мастерство хореографа", "Коллоквиум"]),
    "52.03.05": (5, ["Сочинение", "Коллоквиум"]),
    "53.03.01": (7, PERFORMANCE),
    "53.03.02": (12, PERFORMANCE),
    "53.03.05": (21, ["Дирижирование", "Коллоквиум", THEORY]),
    "54.03.01": (28, ["Рисунок", "Композиция"]),
    "52.05.01": (29, ["Актёрское мастерство", "Коллоквиум"]),
    "52.05.02": (31, ["Мастерство режиссёра", "Письменная работа", "Коллоквиум"]),
    "53.05.01": (33, PERFORMANCE),
    "53.05.02": (42, ["Дирижирование", "Коллоквиум", THEORY]),
    "53.05.03": (45, ["Слуховой анализ фонограмм", "Коллоквиум", THEORY]),
    "53.05.04": (47, PERFORMANCE),
    "53.05.05": (49, ["Коллоквиум", THEORY, "Фортепиано"]),
    "53.05.06": (52, ["Показ собственных сочинений", "Коллоквиум", THEORY]),
    "54.05.02": (54, ["Рисунок", "Живопись", "Композиция"]),
    "54.05.03": (56, ["Рисунок", "Живопись", "Композиция в графике"]),
    "54.05.04": (57, ["Рисунок", "Скульптура", "Композиция"]),
}
GNESIN_SOURCE = (
    "https://gnesin-academy.ru/upload/iblock/e07/18dsj0fw1oi2ke1mleb5f514azk3afjt/"
    "Minimalnoe-kolichestvo-ballov_-podtverzhdayushchee-uspeshnoe-prokhozhdenie-"
    "vstupitelnykh-ispytaniy-BAK_-SPETS_-MAG-2026.pdf"
)
GNESIN = {"53.03.01", "53.03.02", "53.03.03", "53.03.04", "53.03.05", "53.03.06",
          "53.05.01", "53.05.02", "53.05.03", "53.05.05", "53.05.06", "55.05.04"}
MSU_SOURCE = "https://cpk.msu.ru/files/2026/kcp_bak.pdf"
# Slots in EGE order, followed by a separate university examination.
# Only programs with a known combination; no extrapolation to other universities.
MSU = {
    "03.03.01": (["math", ["phys", "chem"], "rus"], "Математика"),
    "05.03.01": (["math", ["phys", "geo", "chem", "inf"], "rus"], "Математика"),
    "06.03.02": (["bio", ["math", "chem", "geo", "phys", "inf"], "rus"], "Биология"),
    "37.05.01": (["bio", ["math", "soc", "chem"], "rus"], "Биология"),
    "37.05.02": (["bio", ["math", "soc"], "rus"], "Биология"),
    "46.03.01": (["hist", ["eng", "soc"], "rus"], "История"),
    "47.03.01": (["soc", ["hist", "eng", "lit"], "rus"], "Обществознание"),
    "47.03.03": (["hist", ["soc", "geo", "lit", "eng"], "rus"], "История"),
    "02.03.02": (["math", "phys", "inf", "rus"], "Математика"),
    "03.05.01": (["phys", "math", "rus"], "Физика"),
    "03.05.02": (["phys", ["math", "inf"], "rus"], "Физика"),
    "04.03.02": (["math", "chem", ["phys", "inf"], "rus"], "Математика"),
    "19.03.01": (["math", "bio", "chem", "rus"], "Биология"),
    "31.05.01": (["chem", "bio", "rus"], "Химия"),
    "33.05.01": (["chem", "bio", "rus"], "Химия"),
}
SUBJECTS = {
    "русский язык": "rus", "математика": "math", "физика": "phys",
    "биология": "bio", "химия": "chem", "история": "hist",
    "обществознание": "soc", "литература": "lit", "география": "geo",
    "информатика": "inf", "информатика и икт": "inf",
    "иностранный язык": "eng", "английский язык": "eng",
    "иностранный язык - английский": "eng",
}


def norm(text):
    return " ".join(text.lower().replace("ё", "е").split())


def parse_slots(text):
    required, options = [], []
    for raw in norm(text).removeprefix("егэ:").split(","):
        token = raw.strip()
        optional = token.endswith("*")
        name = token.removesuffix("*").strip()
        key = SUBJECTS.get(name)
        if not key:
            # The calculator currently supports English only.
            if optional and name.startswith("иностранный язык - "):
                continue
            return None
        (options if optional else required).append(key)
    if "rus" not in required or len(set(required)) != len(required) or set(options) & set(required):
        return None
    if options:
        if len(required) != 2:
            return None  # ambiguous groups
        required.append(sorted(set(options)))
    # Unmarked lists of four or more names can include undocumented choices.
    # Only explicit university documents are used for these cases.
    return required if len(required) == 3 else None


def catalog(html, slug):
    groups = defaultdict(list)
    soup = BeautifulSoup(html, "html.parser")
    for card in soup.select("a.pc[href]"):
        match = re.fullmatch(rf"/catalog/{re.escape(slug)}/program/(\d+)", card["href"])
        name, year = card.select_one(".pc__name"), card.select_one(".pc__yr")
        form = card.select_one(".pc__meta span")
        if not (match and name and year and form):
            continue
        if year.get_text(strip=True) != "2026" or norm(form.get_text()) != "очная":
            continue
        level = card.find_parent("details")
        summary = level.find("summary") if level else None
        if not summary:
            continue
        degree = norm(summary.get_text()).split()[0]
        if degree not in ("бакалавриат", "специалитет"):
            continue
        ege = card.select_one(".pc__ege[title]")
        slots = parse_slots(ege["title"]) if ege else None
        groups[(norm(name.get_text()), degree)].append((slots, match[1]))
    return groups


def enrich(rows, html):
    slug = rows[0]["l"]
    groups = catalog(html, slug) if html else {}
    for row in rows:
        row["s"] = []
        for field in ("source", "dvi", "year"):
            row.pop(field, None)
        m = re.fullmatch(r"(.+) \((\d\d\.(03|05)\.\d\d)\)", row["p"])
        if not m:
            continue
        title, code, degree = m.groups()
        if slug == "ufimskiy-gosudarstvennyy-institut-iskusstv-imeni-z":
            if code in UFA:
                page, exams = UFA[code]
                row.update(s=["rus", "lit"], dvi=exams, source=f"{UFA_SOURCE}#page={page}", year=2026)
            continue
        if slug == "ros-akademiya-muzyki-im-gnesinyh" and code in GNESIN:
            exams = ["Профессиональное испытание", "Собеседование"]
            if code != "55.05.04":
                exams.insert(0, "Творческое испытание")
            row.update(s=["rus", "lit"], dvi=exams, source=GNESIN_SOURCE, year=2026)
            continue
        if slug == "mgu":
            if code in MSU:
                slots, exam = MSU[code]
                row.update(s=slots, dvi=[exam], source=MSU_SOURCE, year=2026)
            continue
        cards = groups.get((norm(title), "бакалавриат" if degree == "03" else "специалитет"))
        if not cards:
            continue
        slots, pid = cards[0]
        if not slots or any(other != slots for other, _ in cards):
            continue
        # A higher score indicates incomplete data, never a guessed extra exam.
        if (row["b"] or 0) > len(slots) * 100 + 10:
            continue
        row.update(s=slots, year=2026, source=f"https://www.postupashkin.ru/catalog/{slug}/program/{pid}")
    return groups
