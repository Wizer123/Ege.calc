"""Compare clean PWA installs on loopback. Pass another checkout as the first argument."""
import argparse
import json
import os
import statistics
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright


class Server(ThreadingHTTPServer):
    request_queue_size = 128


class Static(SimpleHTTPRequestHandler):
    def __init__(self, request, client_address, server):
        super().__init__(request, client_address, server, directory=server.directory)

    def end_headers(self):
        self.send_header('Cache-Control', 'public, max-age=600')
        super().end_headers()

    def log_message(self, *args):
        pass

    def copyfile(self, source, outputfile):
        self.server.loads.append((self.path, os.fstat(source.fileno()).st_size))
        super().copyfile(source, outputfile)


def measure(browser, server):
    server.loads = []
    ctx = browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    ready = page.evaluate("""async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller)
            await new Promise(done => navigator.serviceWorker.addEventListener('controllerchange',done,{once:true}));
        return performance.now();
    }""")
    loads = list(server.loads)
    assert not any('paid.json' in path for path,_ in loads)
    first, count = page.evaluate("""() => {
        const start = performance.now();
        trainer.open();
        return [performance.now()-start, document.querySelectorAll('[data-topic]').length];
    }""")
    assert count == 27 and not errors, errors
    ctx.close()
    return dict(requests=len(loads), body_bytes=sum(size for _,size in loads),
                controlled_ms=round(ready,1), trainer_open_ms=round(first,2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', nargs='?', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--runs', type=int, default=7)
    args = parser.parse_args()
    with Server(('127.0.0.1',0),Static) as server, sync_playwright() as pw:
        server.directory = args.directory
        threading.Thread(target=server.serve_forever,daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        print(browser.version, args.directory)
        results = [measure(browser,server) for _ in range(args.runs)]
        print(json.dumps(results))
        print('median', {k:statistics.median(r[k] for r in results) for k in results[0]})
        browser.close()
        server.shutdown()
