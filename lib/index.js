#! /usr/bin/env node

const argv = require('minimist')(process.argv.slice(2));
const handleSingleArg = require('./handle-single-arg');
const handleMultipleArg = require('./handle-multiple-arg');
const server = require('./server');

function startServer() {
  const argumentsPassed = argv._;

  const options = {
    receive: Boolean(argv.receive),
    receiveDir: argv['receive-dir'] || argv['out-dir'],
  };

  if (argv.expires !== undefined) {
    const minutes = Number(argv.expires);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      return console.log('--expires needs a positive number of minutes, for example --expires=10');
    }
    options.expiresAt = Date.now() + minutes * 60 * 1000;
    console.log(`This transfer link expires in ${minutes} minute(s)`);
  }

  if (argumentsPassed.length < 1) {
    if (options.receive) {
      return server(options);
    }
    return console.log('Please specify filename(s) or directory, or use --receive to get files from your phone');
  }
  if (argumentsPassed.length === 1) {
    handleSingleArg(argumentsPassed, options);
  }
  if (argumentsPassed.length > 1) {
    handleMultipleArg(argumentsPassed, options);
  }
}

module.exports = startServer();
