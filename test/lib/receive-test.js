const { expect } = require('ultimate-chai');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const { createApp } = require('../../lib/server');
const { FILE } = require('../../lib/constants');

function request(port, method, requestPath, body, headers) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: requestPath, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve({ res, body: Buffer.concat(chunks).toString() }));
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function multipart(filename, content) {
  const boundary = '----qrf-test-boundary';
  const body =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="files"; filename="${filename}"\r\n` +
    'Content-Type: text/plain\r\n\r\n' +
    `${content}\r\n--${boundary}--\r\n`;
  return { body, headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` } };
}

describe('receive and expiry', () => {
  let tmpDir;
  let sourceFile;
  const servers = [];

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qrf-receive-'));
    sourceFile = path.join(tmpDir, 'send-me.txt');
    fs.writeFileSync(sourceFile, 'download me');
  });

  after(() => {
    servers.forEach((server) => server.close());
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function listen(app) {
    return new Promise((resolve) => {
      const server = app.listen(0, '127.0.0.1', () => {
        servers.push(server);
        resolve(server.address().port);
      });
    });
  }

  it('serves the upload page and saves an uploaded file', async () => {
    const receiveDir = path.join(tmpDir, 'inbox');
    const port = await listen(createApp({ receive: true, receiveDir }));

    const page = await request(port, 'GET', '/');
    expect(page.res.statusCode).to.equal(200);
    expect(page.body).to.include('enctype="multipart/form-data"');

    const { body, headers } = multipart('from-phone.txt', 'sent from my phone');
    const upload = await request(port, 'POST', '/upload', body, headers);
    expect(upload.res.statusCode).to.equal(200);
    expect(upload.body).to.include('from-phone.txt');
    expect(fs.readFileSync(path.join(receiveDir, 'from-phone.txt'), 'utf8'))
      .to.equal('sent from my phone');
  });

  it('does not overwrite an existing received file', async () => {
    const receiveDir = path.join(tmpDir, 'inbox2');
    const port = await listen(createApp({ receive: true, receiveDir }));
    const first = multipart('note.txt', 'first');
    await request(port, 'POST', '/upload', first.body, first.headers);
    const second = multipart('note.txt', 'second');
    await request(port, 'POST', '/upload', second.body, second.headers);
    expect(fs.readFileSync(path.join(receiveDir, 'note.txt'), 'utf8')).to.equal('first');
    expect(fs.readFileSync(path.join(receiveDir, 'note-1.txt'), 'utf8')).to.equal('second');
  });

  it('has no upload route when receive is off', async () => {
    const port = await listen(createApp({ type: FILE, source: sourceFile }));
    const page = await request(port, 'GET', '/upload');
    expect(page.res.statusCode).to.equal(404);
  });

  it('returns 410 for downloads after the link expires', async () => {
    const port = await listen(createApp({
      type: FILE,
      source: sourceFile,
      expiresAt: Date.now() - 1000,
    }));
    const { res, body } = await request(port, 'GET', '/');
    expect(res.statusCode).to.equal(410);
    expect(body).to.include('expired');
  });

  it('returns 410 for uploads after the link expires', async () => {
    const receiveDir = path.join(tmpDir, 'inbox3');
    const port = await listen(createApp({
      receive: true,
      receiveDir,
      expiresAt: Date.now() - 1000,
    }));
    const { body, headers } = multipart('late.txt', 'too late');
    const upload = await request(port, 'POST', '/upload', body, headers);
    expect(upload.res.statusCode).to.equal(410);
    expect(fs.existsSync(path.join(receiveDir, 'late.txt'))).to.equal(false);
  });

  it('still downloads before the link expires', async () => {
    const port = await listen(createApp({
      type: FILE,
      source: sourceFile,
      expiresAt: Date.now() + 60 * 1000,
    }));
    const { res, body } = await request(port, 'GET', '/');
    expect(res.statusCode).to.equal(200);
    expect(body).to.equal('download me');
  });
});
