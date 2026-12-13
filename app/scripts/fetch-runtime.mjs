import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const version = 'b13171';
const root = path.join(process.cwd(), 'runtime');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zork-runtime-'));
const linux = path.join(root, 'linux');
const win = path.join(root, 'win');

function download(url, file) {
  console.log(`download ${url}`);
  execFileSync('curl', ['-L', '--fail', '--retry', '2', '-o', file, url], { stdio: 'inherit' });
}

fs.mkdirSync(linux, { recursive: true });
fs.mkdirSync(win, { recursive: true });

if (!fs.existsSync(path.join(linux, 'llama-server'))) {
  const archive = path.join(tmp, 'linux.tar.gz');
  download(
    `https://github.com/ggml-org/llama.cpp/releases/download/${version}/llama-${version}-bin-ubuntu-x64.tar.gz`,
    archive
  );
  execFileSync('tar', ['-xzf', archive, '-C', linux, '--strip-components=1'], { stdio: 'inherit' });
}

if (!fs.existsSync(path.join(win, 'llama-server.exe'))) {
  const archive = path.join(tmp, 'win.zip');
  download(
    `https://github.com/ggml-org/llama.cpp/releases/download/${version}/llama-${version}-bin-win-cpu-x64.zip`,
    archive
  );
  execFileSync(
    'python3',
    ['-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', archive, win],
    { stdio: 'inherit' }
  );
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log('llama.cpp runtime ready in app/runtime');
