const fs = require('fs');
const path = require('path');
const {
  FILE,
  DIRECTORY,
} = require('./constants');
const server = require('./server');

const handleSingleArg = (argumentsPassed) => {
  const sourcepath = path.resolve(argumentsPassed[0]);
  fs.promises.stat(sourcepath)
    .then((stats) => {
      if (stats.isFile()) {
        server({
          type: FILE,
          source: sourcepath,
        });
      }

      if (stats.isDirectory()) {
        server({
          type: DIRECTORY,
          source: argumentsPassed,
        });
      }
    })
    .catch((err) => {
      console.log(err);
    });
};

module.exports = handleSingleArg;
