const { expect } = require('ultimate-chai');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const { createApp } = require('../../lib/server');
const { FILE, FILES, DIRECTORY } = require('../../lib/constants');

function get(port, requestPath) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: requestPath }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ res, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

describe('lib/server.js', () => {
  let tmpDir;
  let fileA;
  let fileB;
  const servers = [];

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qrf-test-'));
    fileA = path.join(tmpDir, 'hello.txt');
    fileB = path.join(tmpDir, 'world.txt');
    fs.writeFileSync(fileA, 'hello from qr-filetransfer');
    fs.writeFileSync(fileB, 'second file');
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

  it('serves a single file at /', async () => {
    const port = await listen(createApp({ type: FILE, source: fileA }));
    const { res, body } = await get(port, '/');
    expect(res.statusCode).to.equal(200);
    expect(body.toString()).to.equal('hello from qr-filetransfer');
  });

  it('serves multiple files as a zip at /', async () => {
    const port = await listen(createApp({ type: FILES, source: [fileA, fileB] }));
    const { res, body } = await get(port, '/');
    expect(res.statusCode).to.equal(200);
    expect(res.headers['content-type']).to.include('application/zip');
    // Zip local file header magic, and both entry names are in the archive.
    expect(body.subarray(0, 2).toString()).to.equal('PK');
    expect(body.includes('hello.txt')).to.equal(true);
    expect(body.includes('world.txt')).to.equal(true);
  });

  it('serves a directory as a zip at /', async () => {
    const port = await listen(createApp({ type: DIRECTORY, source: [tmpDir] }));
    const { res, body } = await get(port, '/');
    expect(res.statusCode).to.equal(200);
    expect(body.subarray(0, 2).toString()).to.equal('PK');
    expect(body.includes('hello.txt')).to.equal(true);
  });
});
