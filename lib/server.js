const express = require('express');
const network = require('network');
const debug = require('debug')('qrf:server');
const fs = require('fs');
const path = require('path');
const yazl = require('yazl');
const multer = require('multer');

const {
  FILE,
  FILES,
  DIRECTORY,
} = require('./constants');
const tunnel = require('./tunnel');
const PORT = process.env.PORT || 7030;

// Two picked files can share a name when they come from different
// folders. Keep the first one plain, then bring in the parent folder
// name, then a counter, so nothing silently overwrites in the zip.
function uniqueEntryName(used, resolved) {
  const base = path.basename(resolved);
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  const parent = path.basename(path.dirname(resolved));
  const withParent = path.posix.join(parent, base);
  if (parent && !used.has(withParent)) {
    used.add(withParent);
    return withParent;
  }
  const ext = path.extname(base);
  const stem = ext ? base.slice(0, -ext.length) : base;
  let counter = 2;
  let candidate = `${stem} (${counter})${ext}`;
  while (used.has(candidate)) {
    counter += 1;
    candidate = `${stem} (${counter})${ext}`;
  }
  used.add(candidate);
  return candidate;
}

// Walk a directory and add every file under it to the zip, keeping the
// folder name as the top level entry like people expect from a zip.
// Empty folders get their own entries so they survive the trip.
function addDirectory(zipfile, directory, entryPrefix) {
  zipfile.addEmptyDirectory(entryPrefix);
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    const entryName = path.posix.join(entryPrefix, entry.name);
    if (entry.isDirectory()) {
      addDirectory(zipfile, fullPath, entryName);
    } else if (entry.isFile()) {
      zipfile.addFile(fullPath, entryName);
    }
  }
}

function sendZip(res, source) {
  const zipfile = new yazl.ZipFile();
  const used = new Set();
  for (const item of source) {
    const resolved = path.resolve(item);
    if (fs.statSync(resolved).isDirectory()) {
      addDirectory(zipfile, resolved, uniqueEntryName(used, resolved));
    } else {
      zipfile.addFile(resolved, uniqueEntryName(used, resolved));
    }
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="files.zip"');
  zipfile.outputStream.pipe(res);
  zipfile.end();
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

const uploadPage = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Send files</title></head>
<body>
<h1>Send files to this computer</h1>
<form method="post" action="/upload" enctype="multipart/form-data">
<input type="file" name="files" multiple required>
<button type="submit">Upload</button>
</form>
</body>
</html>`;

// Keep the name the phone sent, but never let it point outside the
// receive folder, and do not overwrite a file that is already there.
function safeFilename(receiveDir, originalName) {
  const base = path.basename(String(originalName || 'upload')).replace(/[\\/]/g, '_') || 'upload';
  const ext = path.extname(base);
  const stem = ext ? base.slice(0, -ext.length) : base;
  let candidate = base;
  let counter = 1;
  while (fs.existsSync(path.join(receiveDir, candidate))) {
    candidate = `${stem}-${counter}${ext}`;
    counter += 1;
  }
  return candidate;
}

function addReceiveRoutes(app, receiveDir) {
  fs.mkdirSync(receiveDir, { recursive: true });
  const upload = multer({
    storage: multer.diskStorage({
      destination: receiveDir,
      filename: (req, file, cb) => cb(null, safeFilename(receiveDir, file.originalname)),
    }),
    limits: { fileSize: 500 * 1024 * 1024, files: 10 },
  });

  app.get('/upload', (req, res) => {
    res.type('html').send(uploadPage);
  });

  app.post('/upload', upload.array('files', 10), (req, res) => {
    const saved = (req.files || []).map((file) => file.filename);
    saved.forEach((name) => console.log(`Received file: ${path.join(receiveDir, name)}`));
    res.type('html').send(
      `<!doctype html><html lang="en"><body><h1>Received ${saved.length} file(s)</h1>` +
      `<ul>${saved.map((name) => `<li>${escapeHtml(name)}</li>`).join('')}</ul></body></html>`
    );
  });
}

function createApp({ type, source, receive = false, receiveDir, expiresAt } = {}) {
  const app = express();

  if (expiresAt) {
    app.use((req, res, next) => {
      if (Date.now() >= expiresAt) {
        return res.status(410).send('This transfer link has expired.');
      }
      return next();
    });
  }

  if (type === FILE) {
    app.get('/', (req, res) => {
      res.sendFile(source);
      console.log(`Sent file: ${source}`);
    });
  }

  if (type === FILES || type === DIRECTORY) {
    app.get('/', (req, res) => {
      sendZip(res, source);
    });
  }

  if (receive) {
    const dir = path.resolve(receiveDir || process.cwd());
    addReceiveRoutes(app, dir);
    if (!type) {
      // Receive-only mode: the QR code lands straight on the upload page.
      app.get('/', (req, res) => {
        res.type('html').send(uploadPage);
      });
    }
  }

  return app;
}

function startServer(options) {
  const app = createApp(options);

  return app.listen(PORT, () => {
    network.get_private_ip(function (err, ip) {
      if (err) {
        console.log(err);
      }
      const url = `http://${ip || process.env.IP}:${PORT}`;
      debug(`App running at ${url}`);
      tunnel(PORT, url);
    });
  });
}

module.exports = startServer;
module.exports.createApp = createApp;
