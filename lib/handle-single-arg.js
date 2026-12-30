const fs = require('fs');
const path = require('path');
const {
  FILE,
  DIRECTORY,
} = require('./constants');
const server = require('./server');

const handleSingleArg = (argumentsPassed, options = {}) => {
  const sourcepath = path.resolve(argumentsPassed[0]);
  fs.promises.stat(sourcepath)
    .then((stats) => {
      if (stats.isFile()) {
        server({
          ...options,
          type: FILE,
          source: sourcepath,
        });
      }

      if (stats.isDirectory()) {
        server({
          ...options,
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
