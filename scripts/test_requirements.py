import unittest
from requirements_2026 import enrich, parse_slots


class Admissions(unittest.TestCase):
    def test_choices(self):
        self.assertEqual(parse_slots("ЕГЭ: Математика, Физика*, Информатика и ИКТ*, Русский язык"),
                         ["math", "rus", ["inf", "phys"]])
        for text in ("Литература, Русский язык", "Математика, Русский язык, Неизвестно",
                     "Математика, Русский язык, Физика, Информатика"):
            self.assertIsNone(parse_slots(text))

    def test_matching(self):
        row = dict(l="uni", p="Химия (04.03.01)", b=200)
        card = """<details><summary>Бакалавриат · 1</summary>
        <a class="pc" href="/catalog/uni/program/1"><div class="pc__name">Химия</div>
        <div class="pc__meta"><span>очная</span><span class="pc__yr">2026</span>
        <span class="pc__ege" title="ЕГЭ: Химия, Математика, Русский язык"></span></div></a></details>"""
        enrich([row], card)
        self.assertEqual(row["s"], ["chem", "math", "rus"])
        for html in (card.replace("2026", "2025"), card.replace("очная", "заочная"),
                     card + card.replace("Математика", "Биология"), ""):
            enrich([row], html)
            self.assertFalse(row["s"])
            self.assertNotIn("source", row)

    def test_extra_exams(self):
        for slug, code, counts in [
            ("mgu", "03.05.01", (3, 1)), ("mgu", "19.03.01", (4, 1)),
            ("ros-akademiya-muzyki-im-gnesinyh", "53.05.06", (2, 3))]:
            row = dict(l=slug, p=f"Программа ({code})")
            enrich([row], "")
            self.assertEqual((len(row["s"]), len(row["dvi"])), counts)
            self.assertTrue(row["source"].endswith(".pdf"))
