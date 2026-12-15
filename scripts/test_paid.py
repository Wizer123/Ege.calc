import unittest
from fetch_paid import parse


class Paid(unittest.TestCase):
    def test_actual_orders_only(self):
        def group(score, number, kind='Платные места'):
            return f'''<tr><td><a href="/catalog/test/priem-2026/list/{number}">09.03.01 ИВТ →</a>
            <span>Бакалавриат</span><span>Профиль</span></td><td>Очная · {kind}</td>
            <td>{number}</td><td>10</td><td>20</td><td>{score}</td></tr>'''
        html = group("210", 1)+group("170 приказ", 2)+group("192 приказ", 3)+group("156 приказ",4,"Квота")
        _, rows = parse("test",html,"")
        self.assertEqual(rows,[["ИВТ (09.03.01)",0,[],[[170,2,2,"Профиль"],[192,3,3,"Профиль"]]]])
        self.assertFalse(parse("other",html,"")[1])

    def test_price_separate_by_form(self):
        def fee(form, value):
            return f'''<tr><td><a href="/catalog/test/program/12">ИВТ</a><span>09.03.01</span></td>
            <td>{form}</td><td data-price="{value}"></td><td>20</td></tr>'''
        html = '<title>2026/27</title><table><tr><th>Платных мест</th></tr>'
        html += fee("Очная",100000)*2+fee("Заочная",60000)+fee("Очно-заочная",120)+'</table>'
        _, rows = parse("test","",html)
        self.assertEqual([r[1:] for r in rows],[[0,[[100000,20,12]],[]],[2,[[60000,20,12]],[]]])
        self.assertFalse(parse("test","",html.replace('2026/27','2025/26'))[1])
