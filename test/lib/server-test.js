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

// Read the real entry names out of the zip central directory, so the
// tests check exact names instead of searching the raw bytes.
function zipEntryNames(body) {
  let eocd = -1;
  for (let i = body.length - 22; i >= 0; i -= 1) {
    if (body.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error('no zip end of central directory');
  const count = body.readUInt16LE(eocd + 10);
  let offset = body.readUInt32LE(eocd + 16);
  const names = [];
  for (let n = 0; n < count; n += 1) {
    const nameLength = body.readUInt16LE(offset + 28);
    const extraLength = body.readUInt16LE(offset + 30);
    const commentLength = body.readUInt16LE(offset + 32);
    names.push(body.subarray(offset + 46, offset + 46 + nameLength).toString());
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return names;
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
    expect(body.subarray(0, 2).toString()).to.equal('PK');
    expect(zipEntryNames(body)).to.deep.equal(['hello.txt', 'world.txt']);
  });

  it('serves a directory as a zip at /', async () => {
    const port = await listen(createApp({ type: DIRECTORY, source: [tmpDir] }));
    const { res, body } = await get(port, '/');
    expect(res.statusCode).to.equal(200);
    expect(body.subarray(0, 2).toString()).to.equal('PK');
    const root = path.basename(tmpDir);
    expect(zipEntryNames(body)).to.deep.equal([
      `${root}/`,
      `${root}/hello.txt`,
      `${root}/world.txt`,
    ]);
  });

  it('keeps same-name files from different folders apart in the zip', async () => {
    const dirA = path.join(tmpDir, 'a');
    const dirB = path.join(tmpDir, 'b');
    fs.mkdirSync(dirA);
    fs.mkdirSync(dirB);
    const one = path.join(dirA, 'same.txt');
    const two = path.join(dirB, 'same.txt');
    fs.writeFileSync(one, 'one');
    fs.writeFileSync(two, 'two');
    const port = await listen(createApp({ type: FILES, source: [one, two] }));
    const { body } = await get(port, '/');
    expect(zipEntryNames(body)).to.deep.equal(['same.txt', 'b/same.txt']);
  });

  it('keeps empty folders in a directory zip', async () => {
    const dir = path.join(tmpDir, 'with-empty');
    fs.mkdirSync(path.join(dir, 'empty-inside'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'note.txt'), 'note');
    const port = await listen(createApp({ type: DIRECTORY, source: [dir] }));
    const { body } = await get(port, '/');
    expect(zipEntryNames(body)).to.deep.equal([
      'with-empty/',
      'with-empty/empty-inside/',
      'with-empty/note.txt',
    ]);
  });
});
