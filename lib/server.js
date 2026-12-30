const express = require('express');
const network = require('network');
const debug = require('debug')('qrf:server');
const fs = require('fs');
const path = require('path');
const yazl = require('yazl');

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

function createApp({ type, source }) {
  const app = express();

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
