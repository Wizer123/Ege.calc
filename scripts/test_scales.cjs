const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync(__dirname + '/../index.html', 'utf8');
const state = { primary: {} };
const { SUBJECTS, getSec } = new Function('state',
  html.slice(html.indexOf('const SUBJECTS ='), html.indexOf('const ID_ITEMS')) +
  html.slice(html.indexOf('function primaryScore'), html.indexOf('function getIdPts')) +
  'return { SUBJECTS, getSec };')(state);

// Контрольные значения из таблицы № 6 ЕГЭ 2026, ссылка в index.html.
const samples = {
  rus: {"10": 24, "25": 51, "49": 97},
  math: {"10": 58, "16": 78, "31": 100, "30": 100},
  bio: {"10": 24, "29": 60, "56": 98, "50": 88, "54": 95},
  geo: {"10": 39, "19": 51, "37": 95},
  eng: {"10": 13, "41": 48, "81": 98},
  inf: {"10": 51, "15": 64, "28": 98},
  hist: {"10": 36, "21": 57, "41": 97},
  lit: {"10": 25, "24": 44, "47": 94},
  soc: {"10": 20, "29": 53, "57": 98},
  phys: {"10": 41, "23": 62, "44": 98},
  chem: {"10": 33, "28": 58, "55": 99}
};
assert.equal(Object.keys(SUBJECTS).length, 11);
let count = 0;
for (const [key, {max, scale}] of Object.entries(SUBJECTS)) {
  assert.equal(scale.length, max + 1, key);
  for (let p = 0; p <= max; p++) {
    state.primary[key] = p;
    const result = getSec(key);
    assert.equal(result, scale[p]);
    assert.ok(Number.isInteger(result) && result >= (scale[p-1] ?? 0) && result <= 100);
    count++;
  }
  for (const [p, expected] of Object.entries({0:0, [max]:100, ...samples[key]})) {
    state.primary[key] = Number(p);
    assert.equal(getSec(key), expected, key + ' ' + p);
  }
}
console.log(count, 'значений проверено');
