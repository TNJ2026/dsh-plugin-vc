// Zipformer2 model download: resume, integrity, verified marker, stale parts.
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { __test } from '../lib/zipformer-asr.mjs';

let pass = 0;
let fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}

const dir = mkdtempSync(path.join(os.tmpdir(), 'dsh-vc-zipformer-'));
const data = Buffer.from('0123456789abcdefghijklmnopqrstuvwxyz'.repeat(100));
const digest = createHash('sha256').update(data).digest('hex');
const spec = ['model.onnx', data.length, digest];
const file = path.join(dir, 'model.onnx');
const requests = [];
const realFetch = globalThis.fetch;
let body = data;
globalThis.fetch = async (url, { headers } = {}) => {
  const range = headers?.Range;
  requests.push(range || '');
  const start = range ? Number(/bytes=(\d+)-/.exec(range)[1]) : 0;
  return new Response(body.subarray(start), { status: range ? 206 : 200 });
};
const signal = new AbortController().signal;

try {
  const require = createRequire(import.meta.url);
  const lockModule = require.resolve('proper-lockfile');
  check('importing Zipformer leaves proper-lockfile unloaded', !require.cache[lockModule]);
  writeFileSync(file + '.part', data.subarray(0, 1000));
  await Promise.all([
    __test.ensureModelFile(dir, spec, signal),
    __test.ensureModelFile(dir, spec, signal),
  ]);
  check('first model download loads proper-lockfile', !!require.cache[lockModule]);
  check('concurrent resumptions share one download', requests.length === 1, JSON.stringify(requests));
  check('the download lock is released', !existsSync(file + '.lock'));
  check('an interrupted download resumes with a Range request', requests[0] === 'bytes=1000-', JSON.stringify(requests));
  check('the resumed file matches the expected bytes', readFileSync(file).equals(data));
  check('the temp file is gone after success', !existsSync(file + '.part'));
  check('a verified marker is written', existsSync(file + '.verified'));

  requests.length = 0;
  await __test.ensureModelFile(dir, spec, signal);
  check('a verified file is not downloaded again', requests.length === 0, JSON.stringify(requests));

  rmSync(file);
  rmSync(file + '.verified');
  body = Buffer.from(data).fill(0x41, 0, 10);
  let threw = false;
  try { await __test.ensureModelFile(dir, spec, signal); } catch { threw = true; }
  check('a corrupt download is rejected', threw && !existsSync(file));
  check('a complete but corrupt temp file is removed', !existsSync(file + '.part'));

  // Change the on-disk prefix after the Range offset was determined.
  // The response itself remains valid.
  body = data;
  writeFileSync(file + '.part', data.subarray(0, 1000));
  const download = globalThis.fetch;
  globalThis.fetch = (...args) => {
    writeFileSync(file + '.part', Buffer.alloc(1000));
    return download(...args);
  };
  threw = false;
  try { await __test.ensureModelFile(dir, spec, signal); } catch { threw = true; }
  check('corrupt resumed prefix prevents publication', threw && !existsSync(file) && !existsSync(file + '.verified'));
  globalThis.fetch = download;

  // Force a real rmdir failure without relying on platform-specific permissions.
  const warnings = [];
  const warn = console.warn;
  const lockDir = file + '.lock';
  const networkError = new Error('simulated network failure');
  try {
    console.warn = (...args) => warnings.push(args.join(' '));
    globalThis.fetch = async () => {
      writeFileSync(path.join(lockDir, 'residue'), '');
      return new Response(data);
    };
    await __test.ensureModelFile(dir, spec, signal);
    check('unlock failure preserves a successful download', readFileSync(file).equals(data));
    check('unlock warning identifies the model and error without exposing the directory',
      warnings.length === 1 && warnings[0].includes(spec[0]) &&
      /ENOTEMPTY|EEXIST|EPERM/.test(warnings[0]) && !warnings[0].includes(dir));
    warnings.length = 0;
    let blocked;
    try { await __test.ensureModelFile(dir, spec, AbortSignal.timeout(1000)); }
    catch (error) { blocked = error; }
    check('verified model remains usable despite a leftover lock', !blocked && warnings.length === 0);
    rmSync(lockDir, { recursive: true, force: true });
    rmSync(file);
    rmSync(file + '.verified');
    globalThis.fetch = async () => {
      writeFileSync(path.join(lockDir, 'residue'), '');
      throw networkError;
    };
    let original;
    try { await __test.ensureModelFile(dir, spec, signal); } catch (error) { original = error; }
    check('unlock failure warns and preserves the original download error', original === networkError && warnings.length === 1);
    warnings.length = 0;
    rmSync(lockDir, { recursive: true, force: true });
    globalThis.fetch = async () => {
      rmSync(lockDir, { recursive: true });
      return new Response(data);
    };
    await __test.ensureModelFile(dir, spec, signal);
    check('already removed lock produces no extra warning', warnings.length === 0);
  } finally {
    console.warn = warn;
    globalThis.fetch = download;
  }

  const stale = path.join(dir, 'model.onnx.0f8fad5b-d9cb-469f-a165-70867728950e.part');
  writeFileSync(stale, 'old');
  await __test.removeStaleParts(dir);
  check('random-named temp files from older versions are removed', !existsSync(stale));
} finally {
  globalThis.fetch = realFetch;
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
