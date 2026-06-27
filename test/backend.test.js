const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');

const { createApp } = require('../server');

let server;
let port;

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined || body === null ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path,
        method,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload)
            }
          : {}
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({ statusCode: res.statusCode, body: data });
        });
      }
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test.before(async () => {
  server = createApp();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = server.address().port;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('malformed JSON on project creation returns 400', async () => {
  const res = await request('POST', '/api/projects', '{bad json');
  assert.equal(res.statusCode, 400);
  assert.match(res.body, /Invalid JSON body/);
});
