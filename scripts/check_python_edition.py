"""Python Edition regression tests. Use localhost and a clean browser context."""
import os
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright


class Editor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=os.getenv('CHROME'))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        ctx = self.browser.new_context(viewport=dict(width=390,height=844),
            is_mobile=True,has_touch=True,locale='ru-RU',reduced_motion='reduce')
        self.addCleanup(ctx.close)
        self.p = p = ctx.new_page()
        self.errors = []
        p.on('pageerror',lambda e:self.errors.append(str(e)))
        p.set_default_timeout(6000)
        if os.getenv('PYODIDE_DIR'):
            p.route('https://cdn.jsdelivr.net/pyodide/**',lambda r:r.fulfill(
                path=Path(os.environ['PYODIDE_DIR'])/r.request.url.split('/')[-1],
                headers={'Access-Control-Allow-Origin':'*'}))
        p.goto(os.getenv('EGE_URL','http://localhost:8766/')+'?section=trainer&task=5&variant=1')
        p.tap('#trainerPython')
        self.code = p.locator('#pyCode')

    def tearDown(self):
        self.p.close()
        self.assertEqual(self.errors,[])

    def test_colors(self):
        p = self.p
        source = "for x in range(3):\n    print('# <b>') # текст\n\n" + 'x = 1\n'*40
        self.code.fill(source)
        self.assertEqual(p.locator('#pyPaint .pyLine').count(),len(source.split('\n')))
        self.assertEqual(p.locator('#pyPaint .pyString').inner_text(),"'# <b>'")
        self.assertEqual(p.locator('#pyPaint .pyComment').inner_text(),'# текст')
        self.assertEqual(p.locator('#pyPaint b').count(),0)
        self.assertEqual(p.locator('#pyPaint .pyKeyword').count(),2)
        self.assertEqual(p.locator('#pyPaint .pyNumber').count(),41)
        for w,h in [(320,355),(360,640),(390,844),(412,915)]:
            p.set_viewport_size(dict(width=w,height=h))
            p.evaluate("pyCode.scrollTop=pyCode.scrollHeight")
            p.wait_for_function("Math.abs(pyPaint.scrollTop-pyCode.scrollTop)<2")
            self.assertTrue(p.evaluate("pyCode.clientHeight>60 && pyHide.getBoundingClientRect().right<=innerWidth && pyRun.getBoundingClientRect().bottom<=innerHeight+1"))
        self.assertEqual(self.code.input_value(),source)

    def test_keyboard(self):
        p = self.p
        self.code.fill('if True:  # ready')
        self.code.press('Enter')
        self.assertEqual(self.code.input_value(),'if True:  # ready\n    ')
        p.keyboard.type('print([1])')
        self.assertTrue(self.code.input_value().endswith('    print([1])'))
        self.code.fill('')
        p.keyboard.type('{')
        self.assertEqual(self.code.input_value(),'{}')
        self.code.press('Backspace')
        self.assertEqual(self.code.input_value(),'')
        self.code.fill('while True:')
        self.code.evaluate("""el=>el.dispatchEvent(new InputEvent('beforeinput',
            {inputType:'insertLineBreak',cancelable:true,bubbles:true}))""")
        self.assertEqual(self.code.input_value(),'while True:\n    ')
        p.keyboard.type('(')
        self.assertTrue(self.code.input_value().endswith('    ()'))
        self.code.fill('x = 2')
        self.code.evaluate('el=>el.setSelectionRange(4,5)')
        p.keyboard.type('[')
        self.assertEqual(self.code.input_value(),'x = [2]')

    def test_errors(self):
        p = self.p
        for src,n,kind in [('a = 3\nif a\n    print(a)',2,'SyntaxError'),
                           ('def f():\n    return 2/0\nf()',2,'ZeroDivisionError'),
                           ('x = 0\n'*42+'print(missing)',43,'NameError')]:
            self.code.fill(src)
            p.tap('#pyRun')
            p.locator('#pyRun:not(.stopping)').wait_for(timeout=65000)
            out = p.inner_text('#pyOutput')
            self.assertIn(kind,out)
            self.assertTrue(p.is_visible('#pyJump'),out)
            self.assertIn('Строка '+str(n),p.inner_text('#pyJump'))
            self.assertTrue(p.is_hidden('#pyTransfer'))
            p.tap('#pyJump')
            self.assertEqual(p.evaluate("pyCode.value.slice(0,pyCode.selectionStart).split('\\n').length"),n)
            self.assertTrue(p.evaluate("document.activeElement===pyCode"))
            self.code.fill('print(2)')
            self.assertTrue(p.is_hidden('#pyJump'))

    def test_error_after_resize(self):
        p = self.p
        p.tap('#pyExpand')
        self.code.fill('x = 1\n'*12 + 'print(x/0)')
        p.tap('#pyRun')
        p.locator('#pyRun:not(.stopping)').wait_for(timeout=65000)
        p.set_viewport_size(dict(width=320,height=355))
        p.locator('#trainer.pyShort').wait_for()
        p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
        self.assertTrue(p.evaluate("""()=>{
            const bad=pyPaint.querySelector('.pyBad').getBoundingClientRect()
            const box=pyCode.getBoundingClientRect()
            return bad.top>=box.top && bad.bottom<=box.bottom
        }"""),'Error should stay visible when keyboard opens')

    def test_long_lines(self):
        p = self.p
        p.set_viewport_size(dict(width=320,height=355))
        self.code.fill("s = 'Длинная строка для проверки переноса и прокрутки'\n"*19+'if True:')
        p.wait_for_function("pyCode.clientHeight < 300")
        self.assertTrue(p.evaluate("""()=>{
            const num = getComputedStyle(pyPaint.lastElementChild,'::before');
            return parseFloat(num.height)<=24 && Math.abs(pyPaint.scrollHeight-pyCode.scrollHeight)<2;
        }"""),'Two-digit gutter or wrapping mismatch')
        self.code.press('Control+End')
        self.code.press('Enter')
        self.assertTrue(p.evaluate("pyCode.scrollHeight-pyCode.clientHeight-pyCode.scrollTop<12"),'Caret must stay visible')
        self.assertEqual(p.evaluate("pyCode.value.slice(-5)"),'\n    ')

    def test_old_draft_and_storage_error(self):
        p = self.p
        p.evaluate("""()=>{
          localStorage.setItem('ege.calc.trainer.v1.py.task.5.1', JSON.stringify({code:'print(56)',stdin:'data'}))
        }""")
        p.reload()
        p.tap('#trainerPython')
        self.assertEqual(self.code.input_value(),'print(56)')
        self.assertEqual(p.input_value('#pyStdin'),'data')
        p.tap('#pyShelf')
        p.fill('#pyName','Первая версия')
        p.tap('#pyStore')
        p.tap('#pyLibraryClose')
        self.code.fill('print(57)')
        p.tap('#pyShelf')
        p.evaluate("()=>{Storage.prototype.setItem=()=>{throw new Error('quota')}}")
        p.tap('#pyStore')
        self.assertIn('Не удалось',p.inner_text('#pyLibraryStatus'))
        self.assertEqual(p.locator('[data-solution]').count(),1)
        p.tap('[data-solution]')
        self.assertEqual(self.code.input_value(),'print(56)')
        p.tap('#pyOriginal')
        self.assertEqual(self.code.input_value(),'print(57)')

    def test_other_task(self):
        p = self.p
        self.code.fill('print(56)')
        p.tap('#pyShelf')
        p.tap('#pyStore')
        p.tap('[data-solution]')
        p.tap('#pyRun')
        p.locator('#pyRun:not(.stopping)').wait_for(timeout=65000)
        self.assertTrue(p.is_visible('#pyTransfer'))
        p.tap('#pyHide')
        p.tap('#trainerSkip')
        p.tap('#trainerPython')
        p.tap('#pyShelf')
        p.tap('[data-solution]')
        self.assertTrue(p.is_hidden('#pyTransfer'),'Do not reuse results after the attachment or task changed')
        self.assertEqual(self.code.input_value(),'print(56)')
        p.tap('#pyOriginal')
        self.assertEqual(self.code.input_value(),'')

    def test_concurrent_drafts(self):
        p = self.p
        other = p.context.new_page()
        self.addCleanup(other.close)
        other.goto(p.url)
        other.click('#trainerPython')
        other.fill('#pyCode','print(111)')
        p.tap('#pyHide')
        p.tap('#trainerPython')
        self.assertEqual(self.code.input_value(),'print(111)')
        other.fill('#pyCode','print(222)')
        self.code.fill('print(333)')
        self.assertEqual(p.evaluate("JSON.parse(localStorage['ege.calc.trainer.v1.py.task.5.1']).code"),'print(222)')
        self.assertIn('другой вкладке',p.inner_text('#pyNotice'))
        p.tap('#pyHide')
        p.tap('#trainerPython')
        self.assertEqual(self.code.input_value(),'print(333)')
        self.assertIn('другой вкладке',p.inner_text('#pyNotice'))
        p.tap('#pyShelf')
        p.tap('#pyStore')
        self.assertIn('Сохранено',p.inner_text('#pyLibraryStatus'))
        self.assertEqual(p.evaluate("JSON.parse(localStorage['ege.calc.trainer.v1.solutions.v1'])[0].code"),'print(333)')

    def test_unreadable_draft(self):
        p = self.p
        key = 'ege.calc.trainer.v1.py.task.5.1'
        p.evaluate("key=>localStorage.setItem(key,'{broken')",key)
        p.reload()
        p.tap('#trainerPython')
        self.code.fill('print(123)')
        self.assertEqual(p.evaluate("key=>localStorage.getItem(key)",key),'{broken')
        self.assertIn('не сохран',p.inner_text('#pyNotice').lower())

    def test_library(self):
        p = self.p
        self.assertTrue(p.is_visible('#pyShelf'))
        self.code.fill('print(input())')
        p.tap('#pyInput')
        p.fill('#pyStdin','12')
        p.tap('#pyInput')
        p.tap('#pyShelf')
        p.fill('#pyName','Сумма <b> & 2')
        p.tap('#pyStore')
        p.tap('#pyLibraryClose')
        self.code.fill('print(123)')
        p.reload()
        p.tap('#trainerPython')
        p.tap('#pyShelf')
        self.assertEqual(p.locator('[data-solution]').count(),1)
        self.assertIn('Сумма <b> & 2',p.inner_text('[data-solution]'))
        p.tap('[data-solution]')
        self.assertEqual(self.code.input_value(),'print(input())')
        self.assertEqual(p.input_value('#pyStdin'),'12')
        self.code.fill('print(77)')
        p.tap('#pyShelf')
        p.fill('#pyName','Исправлено')
        p.tap('#pyStore')
        p.tap('#pyLibraryClose')
        p.tap('#pyOriginal')
        self.assertEqual(self.code.input_value(),'print(123)')
        p.reload()
        p.tap('#trainerPython')
        p.tap('#pyShelf')
        self.assertEqual(p.locator('[data-solution]').count(),1)
        self.assertIn('Исправлено',p.inner_text('[data-solution]'))
        p.tap('[data-solution]')
        self.assertEqual(self.code.input_value(),'print(77)')
        p.tap('#pyOriginal')
        self.assertEqual(self.code.input_value(),'print(123)')


if __name__=='__main__':
    unittest.main(verbosity=2)
