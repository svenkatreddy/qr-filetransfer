# qr-filetransfer
Transfer files over wifi (or) internet from your computer to your mobile device by scanning a QR code without leaving the terminal using node.js

[![CI](https://github.com/svenkatreddy/qr-filetransfer/actions/workflows/ci.yml/badge.svg)](https://github.com/svenkatreddy/qr-filetransfer/actions/workflows/ci.yml)

Assuming you have node 22 or above installed on your machine

## Install

```
npm install -g qr-filetransfer
```

## Usage
---


Transfer a single file

```
qr-filetransfer /path/to/file.txt
```

Experimental: Transfer a file over internet (https)

```
qr-filetransfer /path/to/file.txt ---www=true
```

(or) use Alias

```
qrf /path/to/file.txt
```

## Multi files
--------------

Transfer multiple files

```
qr-filetransfer /path/to/file.txt /path/to/Anotherfile.txt
```


Transfer a full directory. Note: the **directory gets zipped** before being transferred

```
qr-filetransfer /path/to/directory
```

Transfer files and directories Note: **gets zipped** before being transferred

```
qr-filetransfer /path/to/directory /path/to/file.txt /path/to/Anotherfile.txt
```


## Receive files from your phone

Add `--receive` and the same QR code also lets your phone send files back.
Open the link, pick files, and they land in the folder you ran the command
from. Use `--receive-dir` to save them somewhere else.

```
qr-filetransfer --receive
qr-filetransfer /path/to/file.txt --receive --receive-dir=/path/to/inbox
```

In receive-only mode (no file argument) the QR code opens the upload page
directly. Uploads are capped at 10 files, 500 MB each, and an upload never
overwrites a file that is already there.

## Expiring links

Add `--expires` with a number of minutes and the link stops working after
that, for both downloads and uploads.

```
qr-filetransfer /path/to/file.txt --expires=10
```

Instead of installing, you can also use `npx`

```
npx qr-filetransfer /path/to/file.txt
```

## Contribution
* Please open an issue for features or bugs
* Please Fork and open Pull Requests

### Credits
Inspired from https://github.com/claudiodangelis/qr-filetransfer
