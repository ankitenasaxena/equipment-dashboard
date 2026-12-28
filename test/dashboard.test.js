import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { createApp } from '../server.js';

// An isolated stand-in lets these tests run without the management app or SQLite.
async function start(t, app) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}

test('the dashboard forwards the supported methods, paths, filters and JSON', async t => {
  const provider = express();
  const calls = [];
  provider.use(express.json(), (req, res) => {
    calls.push([req.method, req.url, req.body]);
    if (req.method === 'DELETE') return res.status(204).end();
    res.status(req.method === 'POST' ? 201 : 200).json({ id: 7 });
  });
  const api = await start(t, createApp(await start(t, provider)));
  const cases = [
    ['GET', '/api/equipment'],
    ['GET', '/api/equipment/7'],
    ['POST', '/api/equipment', { name: 'Comet' }],
    ['PATCH', '/api/equipment/7', { status: 'Available' }],
    ['GET', '/api/maintenance?equipmentId=7'],
    ['POST', '/api/maintenance', { equipmentId: 7 }],
    ['PATCH', '/api/maintenance/3', { type: 'Inspection' }],
    ['DELETE', '/api/maintenance/3'],
    ['DELETE', '/api/equipment/7']
  ];
  for (const [method, path, body] of cases) {
    const response = await fetch(api + path, {
      method,
      body: JSON.stringify(body),
      headers: body ? { 'Content-Type': 'application/json' } : {}
    });
    assert.deepEqual(calls.shift(), [method, path, body]);
    assert.equal(response.status, method === 'DELETE' ? 204 : method === 'POST' ? 201 : 200);
    if (method === 'DELETE') assert.equal(await response.text(), '');
    else assert.deepEqual(await response.json(), { id: 7 });
  }
  assert.equal((await fetch(api + '/api/unknown')).status, 404);
  assert.equal(calls.length, 0);
});

test('provider errors reach the dashboard as JSON', async t => {
  const provider = express();
  provider.get('/api/equipment/99', (req, res) => res.status(404).json({ error: 'Equipment not found.' }));
  provider.get('/api/equipment', (req, res) => res.send('API unavailable'));
  const api = await start(t, createApp(await start(t, provider)));
  const missing = await fetch(api + '/api/equipment/99');
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error, 'Equipment not found.');
  const failed = await fetch(api + '/api/equipment');
  assert.equal(failed.status, 502);
  assert.match((await failed.json()).error, /management API/);
});
