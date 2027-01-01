"""Check Python explanations with local Chromium, pinned PYODIDE_DIR and a mocked Worker."""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = 'https://explain.test/explain'
CONFIG = "const EXPLAIN_ENDPOINT='';"


class StaticFiles(SimpleHTTPRequestHandler):
    def do_GET(self):
        # Keep the app cache from serving a script from a previous configuration.
        if urlsplit(self.path).path == '/sw.js':
            self.send_error(404)
            return
        super().do_GET()

    def log_message(self, *_):
        pass


def check(browser, base, assets, configured):
    ctx = browser.new_context(viewport={'width': 360, 'height': 780}, is_mobile=True,
                              has_touch=True)
    page = ctx.new_page()
    requests, errors = [], []
    response = {'status': 200, 'body': {'explanation': '<b>Проверь цикл</b>'}}
    page.on('pageerror', lambda error: errors.append(str(error)))

    def route_request(route):
        url = urlsplit(route.request.url)
        if url.hostname == 'cdn.jsdelivr.net' and '/pyodide/' in url.path:
            route.fulfill(path=assets / Path(url.path).name, headers={'Access-Control-Allow-Origin': '*'})
        elif route.request.url == ENDPOINT:
            requests.append(route.request.post_data_json)
            route.fulfill(status=response['status'], json=response['body'],
                          headers={'Access-Control-Allow-Origin': '*'})
        elif url.hostname == '127.0.0.1' and configured and url.path == '/trainer-python.js':
            source = (ROOT / 'trainer-python.js').read_text()
            assert source.count(CONFIG) == 1
            route.fulfill(content_type='text/javascript',
                          body=source.replace(CONFIG, f'const EXPLAIN_ENDPOINT="{ENDPOINT}";'))
        elif url.hostname == '127.0.0.1':
            route.continue_()
        else:
            route.abort()

    ctx.route('**/*', route_request)
    page.goto(base + '?section=trainer&task=5&variant=1')
    page.tap('#trainerPython')
    explain = page.locator('#pyExplain')
    send = page.locator('#pyExplainSend')
    local = page.locator('#pyExplainLocal')
    remote = page.locator('#pyExplainRemote')

    def run(code):
        page.fill('#pyCode', code)
        expect(explain).to_be_hidden()
        page.tap('#pyRun')
        expect(page.locator('#pyRun')).to_have_text('Запустить', timeout=65000)

    run('print(42)')
    expect(page.locator('#pyOutput')).to_have_text('42')
    explain.tap()
    expect(local).to_contain_text('Строк в выводе: 1')
    assert requests == []
    if not configured:
        expect(send).to_be_hidden()
        page.tap('#pyExplainClose')
        ctx.set_offline(True)
        run('if !')
        explain.tap()
        expect(local).to_contain_text('SyntaxError')
        expect(send).to_be_hidden()
        assert not requests and not errors, (requests, errors)
        ctx.close()
        return

    expect(page.locator('#pyExplainConsent')).to_contain_text('Cloudflare')
    send.tap()
    expect(remote).to_contain_text('<b>Проверь цикл</b>')
    assert remote.locator('b').count() == 0
    assert requests == [{'code': 'print(42)', 'output': '42\n', 'error': ''}]
    page.tap('#pyExplainClose')
    page.tap('#pyTransfer')
    assert page.input_value('#trainerForm input') == '42'
    page.tap('#trainerPython')

    page.tap('#pyInput')
    page.fill('#pyStdin', 'PRIVATE_STDIN')
    page.tap('#pyInput')
    code = 'print("x"*3000)\nraise ValueError("z"*2200)\n#' + 'a' * 7000
    run(code)
    explain.tap()
    response['status'] = 429
    send.tap()
    expect(remote).to_contain_text('недоступен')
    payload = requests[-1]
    assert set(payload) == {'code', 'output', 'error'}
    assert [len(payload[k]) for k in ('code', 'output', 'error')] == [6000, 2000, 1500]
    assert 'PRIVATE_STDIN' not in json.dumps(payload)
    expect(local).to_contain_text('ValueError')
    for status, body in [(503, {}), (200, {'explanation': 17})]:
        response.update(status=status, body=body)
        with page.expect_response(ENDPOINT):
            send.tap()
        expect(remote).to_contain_text('недоступен')
    # Simulate two deliberately delayed responses entirely inside this page.
    # The second resolves after navigation even though its signal was aborted.
    page.evaluate('''endpoint => {
      const originalFetch = window.fetch.bind(window);
      window.fetch = (url, options) => {
        if (url !== endpoint) return originalFetch(url, options);
        window.explainSignal = options.signal;
        return new Promise((resolve, reject) => {
          window.finishExplain = () => resolve(Response.json({explanation: 'Устаревший ответ'}));
          if (!window.lateExplain)
            options.signal.addEventListener('abort', () => reject(options.signal.reason), {once:true});
        });
      };
    }''', ENDPOINT)
    page.clock.install()
    send.tap()
    expect(send).to_be_disabled()
    page.clock.fast_forward(21000)
    expect(remote).to_contain_text('недоступен')
    page.evaluate('window.lateExplain = true')
    send.tap()
    expect(send).to_be_disabled()
    page.evaluate('trainer.open()')
    assert page.evaluate('window.explainSignal.aborted')
    page.evaluate('window.finishExplain()')
    expect(page.locator('#pyExplainDialog')).to_be_hidden()
    expect(remote).to_have_text('')
    page.tap('[data-action=papers]')
    page.tap('[data-ex=timed]')
    page.tap('[data-ex=start]')
    page.tap('#trainerPython')
    count = len(requests)
    run('print(37)')
    expect(page.locator('#pyOutput')).to_have_text('37')
    expect(explain).to_be_hidden()
    page.evaluate("document.querySelector('#pyExplain').click(); document.querySelector('#pyExplainSend').click()")
    expect(page.locator('#pyExplainDialog')).to_be_hidden()
    assert len(requests) == count and not errors, errors
    ctx.close()


if __name__ == '__main__':
    assets = Path(os.environ['PYODIDE_DIR'])
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(StaticFiles, directory=ROOT)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
                for enabled in (False, True):
                    check(browser, f'http://127.0.0.1:{server.server_port}/', assets, enabled)
                browser.close()
        finally:
            server.shutdown()
    print('Python explanations: local, offline, consent, limits, failures, navigation, exam OK')
