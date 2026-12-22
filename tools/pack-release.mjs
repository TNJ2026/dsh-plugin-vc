// Build the same installable artifact used by the GitHub Release workflow.
// npm pack is a local packaging operation, not npm publish.
import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(manifest.version) ||
    manifest.name !== '@tnj2026/dsh-plugin-vc') {
  throw new Error('Expected the Voice Conversation stable package identity');
}
const destination = resolve(process.argv[2] ?? join(root, 'release-artifacts'));
const scratch = mkdtempSync(join(tmpdir(), 'dsh-vc-release-'));
try {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const json = execFileSync(command, ['pack', '--json', '--pack-destination', scratch], {
    cwd: root, encoding: 'utf8', shell: process.platform === 'win32',
  });
  const records = JSON.parse(json);
  const record = (Array.isArray(records) ? records : Object.values(records))[0];
  if (!record || record.name !== manifest.name || record.version !== manifest.version ||
      typeof record.filename !== 'string' || basename(record.filename) !== record.filename) {
    throw new Error('Packed package identity differs from the source manifest');
  }
  const files = new Set((record.files ?? []).map(file => file.path));
  for (const path of ['package.json', 'lib/index.mjs', 'lib/client.js', 'cordis.patch.yml']) {
    if (!files.has(path)) throw new Error('Missing runtime file: ' + path);
  }
  mkdirSync(destination, { recursive: true });
  const target = join(destination, 'dsh-plugin-vc.tgz');
  // Never silently overwrite a previous build.
  copyFileSync(join(scratch, record.filename), target, constants.COPYFILE_EXCL);
  console.log(`Built ${basename(target)} for ${manifest.name}@${manifest.version}`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
