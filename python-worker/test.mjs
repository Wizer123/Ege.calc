import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.mjs';

const origin = 'https://wizer123.github.io';
const data = { code: 'print(2 + 3)', output: '5\n', error: '' };
const explanation = 'Вызов print вывел сумму.';
const complete = content => ({ choices: [{ finish_reason: 'stop', message: { content, reasoning_content: 'hidden' } }] });

function request(body = data, init = {}, path = '/explain') {
  const { headers, ...options } = init;
  return new Request('https://example.invalid' + path, {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), ...options,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
  });
}

function env() {
  return {
    WORKERS_FREE_CONFIRMED: 'yes',
    EXPLAIN_LIMIT: { limit: async () => ({ success: true }) },
    AI: { run: async () => complete(explanation) },
  };
}

test('передаёт данные одного запуска и возвращает только окончательный русский текст', async () => {
  const bindings = env();
  let calls = 0;
  bindings.AI.run = async (model, params, options) => {
    calls++;
    assert.equal(model, '@cf/zai-org/glm-4.7-flash');
    assert.equal(params.messages.length, 2);
    assert.equal(params.messages[0].role, 'system');
    assert.deepEqual(JSON.parse(params.messages[1].content), data);
    assert.equal(params.store, false);
    assert.equal(options.signal.aborted, false);
    return complete(explanation);
  };
  const res = await worker.fetch(request(), bindings);
  assert.equal(calls, 1);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { explanation });
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
});

test('CORS допускает только исходный сайт, метод и заголовки', async () => {
  for (const other of ['', 'null', 'https://wizer123.github.io.other.com', 'https://other.github.io']) {
    const res = await worker.fetch(request(data, { headers: { Origin: other } }), {});
    assert.equal(res.status, 403);
    assert.equal(res.headers.has('Access-Control-Allow-Origin'), false);
  }
  const preflight = extra => request(null, { method: 'OPTIONS', body: null, headers: {
    'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type', ...extra,
  } });
  const good = await worker.fetch(preflight(), {});
  assert.equal(good.status, 204);
  assert.equal(good.headers.get('Access-Control-Allow-Methods'), 'POST');
  assert.equal((await worker.fetch(preflight({ 'Access-Control-Request-Method': 'PUT' }), {})).status, 403);
  assert.equal((await worker.fetch(preflight({ 'Access-Control-Request-Headers': 'content-type, authorization' }), {})).status, 403);
});

test('проверяет маршрут, метод и Content-Type', async () => {
  assert.equal((await worker.fetch(request(data, {}, '/'), {})).status, 404);
  assert.equal((await worker.fetch(request(null, { method: 'GET', body: null }), {})).status, 405);
  assert.equal((await worker.fetch(request(data, { headers: { 'Content-Type': 'text/plain' } }), {})).status, 415);
});

test('принимает ровно три строки и отклоняет неверный JSON', async () => {
  for (const invalid of [null, [], 2, 'bad json', { code: 'pass' }, { ...data, error: null },
    { ...data, code: '  ' }, { ...data, stdin: 'secret' }, { code: 'pass', output: '', stdin: '' }]) {
    assert.equal((await worker.fetch(request(invalid), env())).status, 400);
  }
  assert.equal((await worker.fetch(request({ code: 'pass', output: '', error: '' }), env())).status, 200);
});

test('проверяет предел каждого поля и длину потока без Content-Length', async () => {
  for (const [field, max] of [['code', 6000], ['output', 2000], ['error', 1500]]) {
    assert.equal((await worker.fetch(request({ ...data, [field]: 'ы'.repeat(max) }), env())).status, 200);
    assert.equal((await worker.fetch(request({ ...data, [field]: 'ы'.repeat(max + 1) }), env())).status, 413);
  }
  assert.equal((await worker.fetch(request(data, { headers: { 'Content-Length': '65537' } }), env())).status, 413);
  const invalid = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(36000)); controller.enqueue(new Uint8Array(36000)); controller.close();
  } });
  assert.equal((await worker.fetch(request(null, { body: invalid, duplex: 'half' }), env())).status, 413);
});

test('требует подтверждения Free, обе привязки и положительное решение лимитера', async () => {
  const bindings = env();
  let calls = 0;
  bindings.AI.run = async () => { calls++; return complete(explanation); };
  for (const changes of [{ WORKERS_FREE_CONFIRMED: 'no' }, { AI: null }, { EXPLAIN_LIMIT: null },
    { EXPLAIN_LIMIT: { limit: async () => ({}) } }, { EXPLAIN_LIMIT: { limit: async () => { throw Error('details'); } } }]) {
    const res = await worker.fetch(request(), { ...bindings, ...changes });
    assert.equal(res.status, 503);
    assert.equal(await res.text(), '');
  }
  bindings.EXPLAIN_LIMIT.limit = async ({ key }) => { assert.equal(key, 'python-explain'); return { success: false }; };
  const limited = await worker.fetch(request(), bindings);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '60');
  assert.equal(calls, 0);
});

test('подавляет внутренние сообщения, битые ответы и подробности ошибок провайдера', async () => {
  const bindings = env();
  for (const result of [{}, complete(''), complete('English only'), complete('а'.repeat(2401)), complete('<think>скрыто</think>'),
    { choices: [{ finish_reason: 'length', message: { content: explanation } }] }]) {
    bindings.AI.run = async () => result;
    const res = await worker.fetch(request(), bindings);
    assert.equal(res.status, 502);
    assert.equal(await res.text(), '');
  }
  for (const [error, status] of [[{ status: 429 }, 429], [Error('private diagnostic'), 503]]) {
    bindings.AI.run = async () => { throw error; };
    const res = await worker.fetch(request(), bindings);
    assert.equal(res.status, status);
    assert.equal(await res.text(), '');
  }
});

test('таймаут завершает ожидание и отменяет запрос к модели', async () => {
  const bindings = env();
  let signal;
  bindings.AI.run = async (_model, _input, options) => {
    signal = options.signal;
    return new Promise(() => {});
  };
  assert.equal((await worker.fetch(request(), bindings)).status, 504);
  assert.equal(signal.aborted, true);
});
