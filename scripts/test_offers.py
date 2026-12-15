import unittest
from offers import prices, merge_rows


class Offers(unittest.TestCase):
    def setUp(self):
        self.row = dict(l="uni", u="Вуз", p="Химия (04.03.01)", b=207, s=[], places=18)
        self.heading = "<title>Стоимость 2026/27</title>"

    def offer(self, price, form="очная", pid=1):
        return f"""<table><tr><td><a href="/catalog/uni/program/{pid}">Химия</a>
        <span>04.03.01</span></td><td>{form}</td><td data-price="{price}"></td></tr></table>"""

    def test_range(self):
        html = self.heading + self.offer(1) + self.offer(40000, "заочная")
        prices([self.row], html + self.offer(190000) + self.offer(220000), "uni")
        self.assertEqual((self.row["tuition"], self.row["tuitionMax"]), (190000, 220000))

    def test_year(self):
        prices([self.row], "<title>2025/26</title>" + self.offer(210000), "uni")
        self.assertNotIn("tuition", self.row)

    def test_new_requires_exact_match(self):
        cards = {("химия", "бакалавриат"): [(["rus", "math", "chem"], "1")]}
        rows = [dict(self.row, p="Математика (01.03.01)")]
        prices(rows, self.heading + self.offer(100000, pid=2), "uni", cards)
        self.assertEqual(len(rows), 1)
        prices(rows, self.heading + self.offer(100000), "uni", cards)
        self.assertEqual(len(rows), 2)
        self.assertIsNone(rows[-1]["b"])
        merged = merge_rows([self.row], rows)
        self.assertEqual(merged[-1]["places"], 18)

    def test_partial_refresh(self):
        old = dict(self.row, tuition=190000)
        new = dict(l="uni", p=old["p"], b=200, s=[])
        fresh = merge_rows([old], [new])[0]
        self.assertEqual(fresh["tuition"], 190000)
        self.assertNotIn("places", fresh)

    def test_seats_match_score(self):
        from update_data import parse_uni
        from types import SimpleNamespace
        from unittest.mock import Mock
        html = '<table><tr><th>Код</th><th>Форма</th><th>Мест</th></tr>'
        for n, score in [(18, "—"), (15, "260"), (8, "205"), (9, "220")]:
            html += f"<tr><td>04.03.01 Химия</td><td>Очная</td><td>{n}</td><td></td><td></td><td>{score}</td></tr>"
        html += "</table>"
        session = Mock()
        session.get.return_value = SimpleNamespace(status_code=200, text=html, content=b"", raise_for_status=lambda: None)
        row, = parse_uni(session, "uni", "Вуз")
        self.assertEqual((row["b"], row["places"]), (205, 8))
