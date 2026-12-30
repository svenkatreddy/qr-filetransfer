const fs = require('fs');
const path = require('path');
const {
  FILES,
} = require('./constants');
const server = require('./server');

const checkFileType = async (argument) => {
  const sourcepath = path.resolve(argument);
  const stats = await fs.promises.stat(sourcepath);
  if (!stats.isFile() && !stats.isDirectory()) {
    throw stats;
  }
};

const handleMultipleArg = (argumentsPassed, options = {}) => {
  Promise.all(argumentsPassed.map(checkFileType))
    .then(() => {
      server({
        ...options,
        type: FILES,
        source: argumentsPassed,
      });
    })
    .catch((err) => {
      console.log(err);
    });
};

module.exports = handleMultipleArg;
