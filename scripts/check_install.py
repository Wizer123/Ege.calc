"""PWA installation and offline navigation with a transient origin failure."""
import os
from pathlib import Path
import threading
import unittest
from playwright.sync_api import sync_playwright
from bench_399 import Server, Static


class Origin(Static):
    def do_GET(self):
        if self.server.unavailable:
            self.send_error(503)
        else:
            super().do_GET()


class PWA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = Server(('127.0.0.1',0), Origin)
        cls.server.directory = Path(__file__).resolve().parents[1]
        cls.server.loads = []
        cls.server.unavailable = False
        cls.url = f'http://127.0.0.1:{cls.server.server_port}/'
        threading.Thread(target=cls.server.serve_forever,daemon=True).start()
        cls.addClassCleanup(cls.server.server_close)
        cls.addClassCleanup(cls.server.shutdown)
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        cls.addClassCleanup(browser.close)
        cls.page = browser.new_page(viewport={'width':360,'height':800},is_mobile=True,has_touch=True)
        cls.page.goto(cls.url)
        cls.page.wait_for_function('!!navigator.serviceWorker.controller',timeout=15000)
        cls.initial = [path for path,_ in cls.server.loads]

    def test_reuse_versioned_files(self):
        urls = [path for path in self.initial if '?v=' in path]
        self.assertIn('/trainer.js', [p.split('?')[0] for p in urls])
        self.assertEqual(len(urls),len(set(urls)))
        self.assertEqual(self.initial.count('/'),1)

    def test_transient_failure(self):
        self.server.unavailable = True
        try:
            response = self.page.goto(self.url+'?section=trainer&task=17&variant=300')
            self.assertEqual(response.status,200)
            self.assertEqual(self.page.get_attribute('.trainProblem','data-task-id'),'17.300')
            self.assertEqual(self.page.evaluate("fetch('./release.json').then(r=>r.status)"),503)
        finally:
            self.server.unavailable = False


if __name__=='__main__':
    unittest.main(verbosity=2)
