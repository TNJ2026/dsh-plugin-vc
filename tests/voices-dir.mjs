// Data folder migration, directory routes, and synthesis cache.
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testHome = mkdtempSync(path.join(os.tmpdir(), 'dsh-voices-dir-home-'));
process.env.HOME = testHome;
process.env.USERPROFILE = testHome;
delete process.env.DSH_TTS_HOME;
const vcHome = path.join(testHome, '.dsh', 'dsh-plugin-vc');
const previousHome = path.join(testHome, '.dsh', 'dsh-plugin-tts');
const savedData = path.join('data', 'refs', 'saved.wav');
const previousVoice = path.join(previousHome, savedData);
mkdirSync(path.dirname(previousVoice), { recursive: true });
writeFileSync(previousVoice, 'saved audio');
const plugin = await import('../lib/index.mjs');

const routes = [];
const ctx = {
  get(name) {
    if (name === 'webServer') {
      return {
        register(route) {
          routes.push(route);
          return () => {
            const i = routes.indexOf(route);
            if (i >= 0) routes.splice(i, 1);
          };
        }
      };
    }
    return undefined;
  },
  effect(fn) { fn?.(); },
  on() { return () => {}; }
};
plugin.apply(ctx);

function mockReq(url, body, method) {
  const chunks = body === undefined ? [] : [body];
  return {
    url,
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: { host: 'localhost', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    socket: { remoteAddress: '127.0.0.1' },
    [Symbol.asyncIterator]() {
      let i = 0;
      return {
        next: () => (i < chunks.length ? Promise.resolve({ value: chunks[i++], done: false }) : Promise.resolve({ done: true }))
      };
    }
  };
}
function mockRes() {
  return {
    headersSent: false,
    head: null,
    body: null,
    writeHead(c, h) { this.head = { c, h }; },
    end(b) { this.body = Buffer.isBuffer(b) ? b : Buffer.from(b ?? ''); }
  };
}
const call = async (route, req) => {
  const res = mockRes();
  await route.handler(req, res);
  return res;
};
const byPath = (p) => routes.find((r) => r.kind === 'exact' && r.path === p);
const json = (res) => JSON.parse(res.body.toString('utf8'));
const status = (res) => (res.head && res.head.c) || 0;

let pass = 0;
let fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}

check('renamed plugin preserves data from the previous folder',
  !existsSync(previousHome) && readFileSync(path.join(vcHome, savedData), 'utf8') === 'saved audio');

const root = mkdtempSync(path.join(os.tmpdir(), 'dsh-vc-dirs-'));

// --- directory picker helpers: mkdir + parent of a missing dir -------------
{
  const mkdir = byPath('/dsh-tts-api/fs-mkdir');
  const fsList = byPath('/dsh-tts-api/fs-list');
  const base = path.join(root, 'picker-parent');
  mkdirSync(base, { recursive: true });
  const mk = await call(mkdir, mockReq('/dsh-tts-api/fs-mkdir', JSON.stringify({ dir: base, name: '新 音色库' })));
  const mkBody = json(mk);
  check('fs-mkdir creates a child folder',
    status(mk) === 200 && mkBody.ok && mkBody.created === true && existsSync(path.join(base, '新 音色库')), mk.body.toString().slice(0, 200));
  const again = await call(mkdir, mockReq('/dsh-tts-api/fs-mkdir', JSON.stringify({ dir: base, name: '新 音色库' })));
  check('fs-mkdir is idempotent for an existing folder', json(again).created === false);
  const bad = await call(mkdir, mockReq('/dsh-tts-api/fs-mkdir', JSON.stringify({ dir: base, name: '..' })));
  check('fs-mkdir rejects an empty/traversal name', status(bad) === 400);
  const missing = json(await call(fsList, mockReq('/dsh-tts-api/fs-list?dir=' + encodeURIComponent(path.join(base, 'nope')))));
  check('fs-list reports the parent of a missing dir', missing.exists === false && missing.parent === base, JSON.stringify(missing));

  // Directory picker extras: breadcrumbs + per-folder audio counts.
  const audioChild = path.join(base, 'with-audio');
  mkdirSync(audioChild, { recursive: true });
  writeFileSync(path.join(audioChild, 'a.wav'), 'x');
  writeFileSync(path.join(audioChild, 'b.mp3'), 'x');
  writeFileSync(path.join(audioChild, 'notes.txt'), 'x');
  const baseList = json(await call(fsList, mockReq('/dsh-tts-api/fs-list?dir=' + encodeURIComponent(base))));
  check('fs-list counts audio files per subfolder',
    baseList.dirAudio && baseList.dirAudio['with-audio'] === 2, JSON.stringify(baseList.dirAudio));
  check('fs-list counts only audio (txt ignored) and keeps the folder list',
    Array.isArray(baseList.dirs) && baseList.dirs.indexOf('with-audio') >= 0, JSON.stringify(baseList.dirs));
  check('fs-list breadcrumbs end at the current folder',
    Array.isArray(baseList.crumbs) && baseList.crumbs.length > 0 &&
    baseList.crumbs[baseList.crumbs.length - 1].path === base,
    JSON.stringify(baseList.crumbs));
  check('fs-list breadcrumbs start at the filesystem root',
    baseList.crumbs[0].path === path.parse(base).root && baseList.crumbs[0].name.length > 0,
    JSON.stringify(baseList.crumbs[0]));

  const fsOpen = byPath('/dsh-tts-api/fs-open');
  const relOpen = await call(fsOpen, mockReq('/dsh-tts-api/fs-open', JSON.stringify({ dir: 'relative/path' })));
  check('fs-open rejects a relative dir', status(relOpen) === 400, relOpen.body.toString().slice(0, 160));
  const missOpen = await call(fsOpen, mockReq('/dsh-tts-api/fs-open', JSON.stringify({ dir: path.join(base, 'nope') })));
  check('fs-open rejects a missing dir', status(missOpen) === 400, missOpen.body.toString().slice(0, 160));
  // A missing file manager binary (headless Linux) must return an error, not
  // crash the host with an unhandled spawn 'error' event.
  const savedPath = process.env.PATH;
  process.env.PATH = path.join(base, 'no-bin');
  let noBin;
  try {
    noBin = await call(fsOpen, mockReq('/dsh-tts-api/fs-open', JSON.stringify({ dir: base })));
  } finally {
    process.env.PATH = savedPath;
  }
  check('fs-open reports a missing file manager instead of crashing', status(noBin) === 400, noBin.body.toString().slice(0, 160));
  const bigOpen = await call(fsOpen, mockReq('/dsh-tts-api/fs-open', 'x'.repeat(9000)));
  check('fs-open rejects an oversized body', status(bigOpen) === 413, bigOpen.body.toString().slice(0, 160));

  // Data-folder route: only the read side is exercised here (the open action
  // would spawn a file manager on the test machine).
  const dataDirRoute = byPath('/dsh-tts-api/data-dir');
  const dataDirRes = await call(dataDirRoute, mockReq('/dsh-tts-api/data-dir'));
  const dataDirBody = json(dataDirRes);
  check('data-dir returns the plugin home folder',
    status(dataDirRes) === 200 && dataDirBody.dir === vcHome && existsSync(dataDirBody.dir),
    dataDirRes.body.toString().slice(0, 200));
  check('open-data-dir route registered', !!byPath('/dsh-tts-api/open-data-dir'));
}

// --- synthesis cache ---
{
  const cacheInfo = byPath('/dsh-tts-api/cache-info');
  const cacheClear = byPath('/dsh-tts-api/cache-clear');
  const cacheDir = path.join(vcHome, 'cache', 'synth');
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path.join(cacheDir, 'test-1.wav'), Buffer.alloc(2048));
  writeFileSync(path.join(cacheDir, 'test-2.mp3'), Buffer.alloc(1024));
  const info = json(await call(cacheInfo, mockReq('/dsh-tts-api/cache-info')));
  check('cache-info reports synth files and bytes',
    info.ok && info.files >= 2 && info.bytes >= 3072 && info.dir === cacheDir, JSON.stringify(info));
  const cleared = json(await call(cacheClear, mockReq('/dsh-tts-api/cache-clear', undefined, 'POST')));
  check('cache-clear removes synthesized audio and reports the result',
    cleared.ok && cleared.cleared.files >= 2 && cleared.after.files === 0, JSON.stringify(cleared));
}


try { rmSync(root, { recursive: true, force: true }); } catch (e) {}
try { rmSync(testHome, { recursive: true, force: true }); } catch (e) {}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
