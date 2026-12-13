import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('release', { recursive: true });
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const output = execFileSync(npm, ['sbom', '--sbom-format=cyclonedx', '--omit=dev'], {
  encoding: 'utf8',
});
writeFileSync('release/sbom.cdx.json', output);
console.log('wrote release/sbom.cdx.json');
