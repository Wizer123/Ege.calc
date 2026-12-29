"""Exercise every original prompt, exported input and worked Python solution."""
import base64
import contextlib
import hashlib
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from xml.etree import ElementTree
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
GENERATE = """
const bank = require('./informatics.js');
const files = require('./informatics-files.js');
const {once} = require('node:events');
(async () => {
  for (const entry of bank.entries) {
    const {source, ...task} = bank.get(entry.id);
    if (source) {
      const f = files.build(source);
      task.file = f.name;
      task.data = Buffer.from(f.data).toString('base64');
    }
    if (!process.stdout.write(JSON.stringify(task) + '\\n'))
      await once(process.stdout, 'drain');
  }
})();
"""
FORMATS = {3:'ods', 9:'ods', 10:'odt', 17:'txt', 18:'ods', 22:'ods',
           24:'txt', 26:'txt', 27:'txt'}


class InformaticsBank(unittest.TestCase):
    def test_catalog_and_examples(self):
        seen, questions, games = set(), set(), {}
        titles = {n: set() for n in range(1,28)}
        with (tempfile.TemporaryDirectory() as folder, contextlib.chdir(folder),
              subprocess.Popen(['node', '-e', GENERATE], cwd=ROOT, stdout=subprocess.PIPE) as proc):
            for line in proc.stdout:
                task = json.loads(line)
                n, v = task['number'], task['variant']
                titles[n].add(task['title'])
                with self.subTest(id=task['id']):
                    self.assertEqual(task['id'], f'{n}.{v}')
                    self.assertNotIn((n,v), seen)
                    seen.add((n,v))
                    data = base64.b64decode(task.pop('data', ''))
                    self.assertEqual(bool(data), n in FORMATS)
                    if data:
                        self.assertEqual(task['file'], f'{n}.{FORMATS[n]}')
                        path = Path(task['file'])
                        path.write_bytes(data)
                        if FORMATS[n] != 'txt':
                            with ZipFile(path) as doc:
                                self.assertIsNone(doc.testzip())
                                self.assertEqual(doc.namelist()[0], 'mimetype')
                                kind = b'text' if n == 10 else b'spreadsheet'
                                self.assertEqual(doc.read('mimetype'), b'application/vnd.oasis.opendocument.' + kind)
                                ElementTree.fromstring(doc.read('META-INF/manifest.xml'))
                                ElementTree.fromstring(doc.read('content.xml'))
                    key = (*task['prompt'], task['question'], str(task.get('table')), hashlib.sha256(data).digest())
                    self.assertNotIn(key, questions)
                    questions.add(key)
                    if n in (19,20,21):
                        self.assertEqual(games.setdefault(v,task['prompt']), task['prompt'])
                    self.assertNotRegex(str(task), r'undefined|NaN|Infinity')
                    self.assertTrue(task['hint'] and all(task['steps']))
                    answer = task['answer']
                    self.assertEqual(len(answer), 10 if n == 25 else 2 if n in (17,18,20,26,27) else 1)
                    if n == 2:
                        self.assertEqual(sorted(answer[0]), list('wxyz'))
                    elif task.get('format') == 'bits':
                        self.assertRegex(answer[0], '^[01]+$')
                    else:
                        self.assertTrue(all(type(x) is int for x in answer))
                    if n == 20:
                        self.assertLess(*answer)
                    if n == 25:
                        self.assertEqual(sorted(set(answer[::2])), answer[::2])
                    if n == 18:
                        self.assertGreaterEqual(*answer)
                    output = io.StringIO()
                    with contextlib.redirect_stdout(output):
                        exec(compile(task['code'], task['id'], 'exec'), {})
                    self.assertEqual(output.getvalue().split(), list(map(str, answer)))
            self.assertEqual(proc.wait(), 0)
        self.assertEqual(seen, {(n,v) for n in range(1,28) for v in range(1,61)})
        self.assertEqual(len(questions), 1620)
        self.assertTrue(all(len(rows)==3 for rows in titles.values()))


if __name__ == '__main__':
    unittest.main()
