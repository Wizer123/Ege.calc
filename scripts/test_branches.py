import unittest
from unittest.mock import Mock, patch
from branches import load, parse_radar, review


class IndependentSources(unittest.TestCase):
    def setUp(self):
        self.row = load()["leninogorsk"]["rows"][0]
        self.data = {"leninogorsk": {"name": "Лениногорск", "rows": [self.row]}}
        self.html = """<span>09.03.02 очная форма Лениногорск</span>, филиал
        <p>Проходной 2026 171 общий конкурс, бюджет</p>
        <p>Платно, самый низкий балл 146</p>
        <h2>Вступительные испытания</h2>
        Математика профильная · Физика или Информатика · Русский язык
        По перечню вуза на 2026 год."""

    def test_scoped_match(self):
        self.assertEqual(parse_radar(self.html, "Лениногорск", self.row), 171)
        for before, after in [("очная", "очно-заочная"), ("09.03.02", "09.03.03"),
                              ("Лениногорск", "Казань"), ("общий конкурс", "особая квота"),
                              ("Физика", "Химия"), ("2026 171", "2027 171")]:
            with self.subTest(before=before), self.assertRaises(ValueError):
                parse_radar(self.html.replace(before, after), "Лениногорск", self.row)

    @patch("branches.time.sleep")
    def test_refusal_does_not_replace_data(self, sleep):
        session = Mock()
        session.get.return_value.status_code = 403
        with self.assertRaisesRegex(ValueError, "403"):
            review(self.data, "radar", session)
        self.assertEqual(self.row["b"], 171)

    @patch("branches.time.sleep")
    def test_changed_cutoff_stays_in_candidate(self, sleep):
        session = Mock()
        session.get.return_value = Mock(status_code=200, content=self.html.replace("171", "188"))
        new, changes = review(self.data, "radar", session)
        self.assertEqual(len(changes), 1)
        self.assertEqual(new["leninogorsk"]["rows"][0]["b"], 188)
        self.assertEqual(self.row["b"], 171)
