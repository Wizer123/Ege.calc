import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

import requests
import update_data as parser

LINK = '<a href="/catalog/city/kazan">Казань (10)</a>'


class CatalogGuard(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(tmp.name)
        Path("data").mkdir()
        Path("data/cities.json").write_text(json.dumps({
            "updated": "21.12.2026", "cities": [{"id": "kazan", "count": 1, "name": "Казань"}]
        }))
        Path("data/kazan.json").write_text('[{"l":"kfu","p":"IT","b":230}]')
        Path("data/paid.json").write_text("{}")
        Path("data/russia.json.gz").write_bytes(b"old")
        self.before = self.snapshot()

    def snapshot(self):
        return {p.name: p.read_bytes() for p in Path("data").iterdir()}

    def test_cli_403(self):
        code = """
import runpy
from unittest.mock import patch, Mock
with patch('requests.Session.get', return_value=Mock(status_code=403)), patch('fetch_paid.main', side_effect=AssertionError('paid ran')):
    runpy.run_module('update_data', run_name='__main__')
"""
        result = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True,
                                env=dict(os.environ, PYTHONPATH=str(Path(parser.__file__).parent), GITHUB_ACTIONS="true"))
        self.assertEqual(result.returncode, 1)
        self.assertIn("::error::", result.stderr)
        self.assertIn("HTTP 403", result.stderr)
        self.assertNotIn("Готово", result.stdout)
        self.assertEqual(self.snapshot(), self.before)

    def test_invalid_responses(self):
        for replies in ([Mock(status_code=200, text="<html></html>")],
                        [requests.Timeout("timeout")],
                        [Mock(status_code=200, text=LINK), Mock(status_code=503)]):
            with self.subTest(replies=replies), patch("requests.Session.get", side_effect=replies), patch("fetch_paid.main") as paid:
                with self.assertRaises(parser.CatalogError):
                    parser.main()
                paid.assert_not_called()
                self.assertEqual(self.snapshot(), self.before)

    def test_empty_or_cache_only(self):
        for cities in ([], [("kazan", "Казань")]):
            with patch.object(parser, "fetch_cities", return_value=cities), patch.object(parser, "process_city", return_value=("kazan", "Казань", [])), patch("fetch_paid.main") as paid:
                with self.assertRaises(parser.CatalogError):
                    parser.main()
                paid.assert_not_called()
                self.assertEqual(self.snapshot(), self.before)

    def run_catalog(self, error=None):
        rows = [{"l": "kfu", "p": "IT", "b": 253}]
        with patch("requests.Session.get", side_effect=[Mock(status_code=200, text=LINK), Mock(status_code=404)]), patch.object(parser, "process_city", return_value=("kazan", "Казань", rows)), patch("fetch_paid.main", side_effect=error) as paid:
            parser.main()
            paid.assert_called_once()

    def test_late_failure(self):
        with self.assertRaisesRegex(RuntimeError, "paid failed"):
            self.run_catalog(RuntimeError("paid failed"))
        self.assertEqual(self.snapshot(), self.before)

    def test_success(self):
        self.run_catalog()
        self.assertEqual(json.loads(Path("data/kazan.json").read_text())[0]["b"], 253)
        self.assertNotEqual(self.snapshot()["russia.json.gz"], b"old")
