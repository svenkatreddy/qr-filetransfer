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

// Walk a directory and add every file under it to the zip, keeping the
// folder name as the top level entry like people expect from a zip.
function addDirectory(zipfile, directory, entryPrefix) {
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
  for (const item of source) {
    const resolved = path.resolve(item);
    if (fs.statSync(resolved).isDirectory()) {
      addDirectory(zipfile, resolved, path.basename(resolved));
    } else {
      zipfile.addFile(resolved, path.basename(resolved));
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
