// @tnj2026/dsh-plugin-vc — Host half.
// Registers webServer routes:
//   POST /dsh-tts-api/speak            { text, voice } -> { url | jobId+chunks } | { error }
//   GET  /dsh-tts-audio/<id>                              -> audio bytes
//   POST /dsh-tts-api/chunk-next?job=<id>                   -> { url, more } | { done }
//   GET  /dsh-tts-api/cache-info                           -> { dir, files, bytes }
//   POST /dsh-tts-api/cache-clear                          -> { before, cleared, after }
// Synthesis runs a zero-dependency Edge TTS worker via `node -e`
// (Sec-MS-GEC query-param protocol, mirroring node-edge-tts@1.2.10;
// 2026-10 v1->v2 migration per rany2/edge-tts#490: WSS host is now
// api.msedgeservices.com with Ocp-Apim-Subscription-Key, legacy token kept).
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, statSync, renameSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { buffer as streamBuffer } from 'node:stream/consumers';
import os from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { breezeCacheKey, breezeConfig, breezeEndpoint, breezeHealthy, breezeVoices, saveBreezeVoice, requestBreezeAudio } from './breeze.mjs';
import { FishAudioClient } from 'fish-audio';
import { fishAudioAsrErrorCode, openFishAudioAsr } from './fish-audio-asr.mjs';
import { minimaxConfig, minimaxVoices, requestMinimaxAudio } from './minimax.mjs';
import { volcengineConfig, requestVolcengineAudio } from './volcengine.mjs';
import { openVolcengineAsr, volcengineAsrErrorCode, volcengineAsrResource } from './volcengine-asr.mjs';
import { createElevenLabsClient, resolveElevenLabsKey } from './elevenlabs.mjs';
import { acceptsOrigin, createVoiceChatMode, registerVoiceChatAsr } from './voice-chat-asr.mjs';
import { createZipformerAsr } from './zipformer-asr.mjs';
import { LIVE_VOICE_TAG_GROUPS } from './voice-tags.mjs';

export const name = 'tts';
export const inject = ['webServer'];

const WORKER_SRC = `// edge-tts-worker — zero-dependency Edge TTS synthesis (Node >= 22).
// Transient failures are retried once with backoff; auth/voice errors fail fast.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '143.0.3650.75';
const WINDOWS_FILE_TIME_EPOCH = 11644473600n;
const WSS_BASE = 'wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1';
const CRLF = String.fromCharCode(13, 10);
function generateSecMsGecToken() {
  const ticks = BigInt(Math.floor(Date.now() / 1000) + Number(WINDOWS_FILE_TIME_EPOCH)) * 10000000n;
  const roundedTicks = ticks - (ticks % 3000000000n);
  const hash = crypto.createHash('sha256');
  hash.update(String(roundedTicks) + TRUSTED_CLIENT_TOKEN, 'ascii');
  return hash.digest('hex').toUpperCase();
}
function readStdin() {
  return new Promise(function (resolve, reject) {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', function (c) { data += c; });
    process.stdin.on('end', function () { resolve(data); });
    process.stdin.on('error', reject);
  });
}
function xmlEscape(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function fail(msg) {
  console.error('ERR ' + msg);
  process.exit(1);
}
function isHardWorkerError(msg) {
  return /40[013]|1007|unsupported voice|empty text/i.test(String(msg || ''));
}
function synthesizeOnce(voice, text, outPath, lang, rate, pitch, volume) {
  return new Promise(function (resolve, reject) {
    const secMsGec = generateSecMsGecToken();
    const connectionId = crypto.randomBytes(16).toString('hex');
    const url = WSS_BASE + '?Ocp-Apim-Subscription-Key=' + TRUSTED_CLIENT_TOKEN + '&Sec-MS-GEC=' + secMsGec + '&Sec-MS-GEC-Version=1-' + CHROMIUM_FULL_VERSION + '&ConnectionId=' + connectionId;
    const ws = new WebSocket(url, {
      headers: {
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache',
        'Origin': 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
        'Accept-Encoding': 'gzip, deflate, br, zstd',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    ws.binaryType = 'arraybuffer';
    const chunks = [];
    let settled = false;
    let pendingError = null;
    let errorTimer = null;
    function describeWsError(e) {
      try {
        if (!e || typeof e !== 'object') return 'websocket error: ' + String(e);
        const parts = [];
        if (e.type) parts.push('type=' + e.type);
        if (e.code !== undefined && e.code !== null && e.code !== '') parts.push('code=' + e.code);
        if (e.reason) parts.push('reason=' + String(e.reason).slice(0, 120));
        if (e.message) parts.push('message=' + String(e.message).slice(0, 200));
        else {
          const s = String(e);
          if (s && s !== '[object Event]' && s !== '[object ErrorEvent]' && s !== '[object Object]') {
            parts.push('detail=' + s.slice(0, 200));
          }
        }
        parts.push('url=api.msedgeservices.com/tts/v1');
        return 'websocket error (' + parts.join(' ') + ')';
      } catch (err) {
        return 'websocket error: ' + String(e);
      }
    }
    function finish() {
      if (settled) return;
      settled = true;
      if (errorTimer) { clearTimeout(errorTimer); errorTimer = null; }
      const buf = Buffer.concat(chunks);
      if (buf.length < 100) {
        try { ws.close(); } catch (e) {}
        reject('audio too small: ' + buf.length);
        return;
      }
      try {
        fs.writeFileSync(outPath, buf);
        try { ws.close(); } catch (e) {}
        resolve(buf.length);
      } catch (e) {
        reject('write ' + e.message);
      }
    }
    ws.onerror = function (e) {
      pendingError = describeWsError(e);
      if (errorTimer) clearTimeout(errorTimer);
      errorTimer = setTimeout(function () {
        if (!settled) {
          settled = true;
          errorTimer = null;
          reject(pendingError);
        }
      }, 1500);
    };
    ws.onclose = function (e) {
      if (settled) return;
      const code = e && e.code;
      const reason = e && e.reason;
      if (pendingError) {
        if (errorTimer) { clearTimeout(errorTimer); errorTimer = null; }
        settled = true;
        reject(pendingError + ' closed code=' + code + ' reason=' + String(reason || '').slice(0, 120));
        return;
      }
      reject('closed early code=' + code + ' reason=' + reason);
    };
    ws.onmessage = function (event) {
      if (settled) return;
      if (typeof event.data === 'string') {
        if (event.data.indexOf('Path:turn.end') >= 0) { finish(); return; }
        return;
      }
      const raw = Buffer.from(event.data);
      const marker = Buffer.from('Path:audio' + CRLF);
      const idx = raw.indexOf(marker);
      if (idx >= 0) {
        const body = raw.subarray(idx + marker.length);
        if (body.length > 0) chunks.push(body);
      } else if (raw.length > 0) {
        chunks.push(raw);
      }
    };
    ws.onopen = function () {
      const requestId = crypto.randomBytes(16).toString('hex');
      const speechConfig = { context: { synthesis: { audio: { metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'true' }, outputFormat: 'audio-24khz-48kbitrate-mono-mp3' } } } };
      const ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="' + lang + '">' + '<voice name="' + xmlEscape(voice) + '">' + '<prosody rate="' + xmlEscape(rate) + '" pitch="' + xmlEscape(pitch) + '" volume="' + xmlEscape(volume) + '">' + xmlEscape(text) + '</prosody></voice></speak>';
      ws.send('Content-Type:application/json; charset=utf-8' + CRLF + 'Path:speech.config' + CRLF + CRLF + JSON.stringify(speechConfig));
      ws.send('X-RequestId:' + requestId + CRLF + 'Content-Type:application/ssml+xml' + CRLF + 'Path:ssml' + CRLF + CRLF + ssml);
    };
    setTimeout(function () {
      if (!settled) {
        settled = true;
        if (errorTimer) { clearTimeout(errorTimer); errorTimer = null; }
        try { ws.close(); } catch (e) {}
        reject('timeout after 20000ms without turn.end (endpoint slow or blocked)');
      }
    }, 20000);
  });
}
function findVoiceArgs() {
  const args = process.argv;
  const out = [];
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a === '--' || a === '-e') continue;
    if (a.indexOf('.cjs') >= 0 || a.indexOf('.mjs') >= 0 || a.indexOf('edge-tts-worker') >= 0) continue;
    out.push(a);
  }
  return out;
}
async function main() {
  const args = findVoiceArgs();
  const voice = args[0] || 'zh-CN-XiaoxuanNeural';
  const rate = args[1] || 'default';
  const pitch = args[2] || 'default';
  const volume = args[3] || 'default';
  const text = (await readStdin()).trim();
  if (!text) return fail('empty text');
  const vparts = String(voice).split('-');
  const lang = (vparts.length >= 2 ? vparts[0] + '-' + vparts[1] : 'zh-CN');
  const OUT_DIR = process.env.DSH_TTS_OUT_DIR || os.tmpdir();
  const outPath = path.join(OUT_DIR, 'dsh-tts-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.mp3');
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const size = await synthesizeOnce(voice, text, outPath, lang, rate, pitch, volume);
      console.log('OK ' + outPath);
      console.log('SIZE ' + size);
      process.exit(0);
    } catch (e) {
      lastErr = e;
      if (isHardWorkerError(String((e && e.message) || e))) break;
      if (attempt === 0) await new Promise(function (r) { setTimeout(r, 800); });
    }
  }
  return fail(String(lastErr));
}
main().catch(function (e) {
  console.error('ERR fatal: ' + (e && e.stack ? e.stack : String(e)));
  process.exit(1);
});`;

/** Synthesize one text/voice pair; resolves with the absolute MP3 path. */
// Each Edge synthesis runs in its own `node` process. Cap how many run at once
// so a burst of /speak requests can't start dozens of them; the rest queue.
const EDGE_MAX_WORKERS = 3;

function createSlots(max) {
  let running = 0;
  const waiting = [];
  // Hand a freed slot straight to the next waiter so a new caller can't take
  // it in between and push the count over the cap.
  const release = () => {
    const next = waiting.shift();
    if (next) next();
    else running--;
  };
  return async function run(task, signal) {
    signal?.throwIfAborted();
    if (running < max) running++;
    else {
      await new Promise((resolve, reject) => {
        const onAbort = () => {
          const i = waiting.indexOf(grant);
          if (i >= 0) waiting.splice(i, 1);
          reject(signal.reason);
        };
        const grant = () => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        };
        signal?.addEventListener('abort', onAbort, { once: true });
        waiting.push(grant);
      });
    }
    try {
      signal?.throwIfAborted();
      return await task();
    } finally {
      release();
    }
  };
}

const edgeSlots = createSlots(EDGE_MAX_WORKERS);

function synthesize(text, voice, prosody, signal) {
  return edgeSlots(() => spawnEdgeWorker(text, voice, prosody, signal), signal);
}

function spawnEdgeWorker(text, voice, prosody, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    ensureDir(synthDir());
    const outPath = path.join(synthDir(), `dsh-tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp3`);
    const p = prosody || {};
    const argv = ['-e', WORKER_SRC, '--', voice,
      String(p.rate || 'default'),
      String(p.pitch || 'default'),
      String(p.volume || 'default')];
    const child = spawn(process.execPath, argv, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: Object.assign({}, process.env, { DSH_TTS_OUT_DIR: synthDir() }),
      signal
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    child.stdout.on('data', (d) => { stdout += String(d); });
    child.stderr.on('data', (d) => { stderr += String(d); });
    // Worker worst case: 20s attempt + 0.8s backoff + 20s retry ≈ 41s.
    // Kill above that so a blackholed endpoint can't hang /speak for a minute.
    // Other providers keep their own long timeouts.
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill(); } catch (e) { /* already gone */ }
    }, 45000);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error('TTS spawn failed: ' + e.message));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new Error('TTS worker timeout (45s): Edge 端点无响应，已重试一次；请检查网络/代理后重试'));
        return;
      }
      if (code !== 0) {
        reject(new Error('TTS worker exited ' + code + ': ' + (stderr.trim() || stdout.trim() || 'no output')));
        return;
      }
      const m = stdout.match(/^OK (.+)$/m);
      if (!m) {
        reject(new Error('TTS worker output unexpected: ' + stdout));
        return;
      }
      pruneSynthCache();
      resolve(m[1]);
    });
    child.stdin.on('error', reject);
    child.stdin.end(text);
  });
}

// Retry gate for Edge synthesis errors (mirrors isHardWorkerError inside
// WORKER_SRC, which runs in a separate `node -e` process and can't be
// imported — keep the two regexes in sync). Fail fast on auth/voice errors;
// everything else is transient and worth a retry.
function isHardEdgeWorkerError(msg) {
  return /40[013]|1007|unsupported voice|empty text/i.test(String(msg || ''));
}

function writeJson(res, code, value) {
  const body = JSON.stringify(value);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

// --- host-side i18n (focused, backward-compatible) ---
// The host runs in Node and doesn't know the UI language. Instead of baking a
// language in, errors/progress carry a stable `i18n: { code, params }` tag
// alongside the (zh) fallback text. The client renders `code` through its t()
// dictionary (zh/en); callers that don't understand the tag fall back to the
// plain message.
function hostErr(msg, code, params) {
  const e = new Error(msg);
  e.i18n = { code, params: params || {} };
  return e;
}
// write a localized error response: body keeps `error` (zh fallback) and adds
// optional `i18n` metadata for the client.
function writeErr(res, code, msg, i18n) {
  const value = { error: msg };
  if (i18n) value.i18n = i18n;
  writeJson(res, code, value);
}
// serialize a thrown route error (possibly a localized hostErr) to the client,
// carrying optional `i18n: { code, params }` metadata if present.
function writeRouteError(res, err) {
  const msg = String((err && err.message) || err);
  const value = { error: msg };
  if (err && err.i18n) value.i18n = err.i18n;
  writeJson(res, 500, value);
}

function hashText(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h >>> 0).toString(36);
}

// ---------------------------------------------------------------------------
// TTS provider abstraction (M1, foundation).
// Each provider implements synthesizeShort(text, voice, prosody, custom) -> absPath
// (a single audio file). The /speak handler dispatches the "short, single-URL"
// and the chunked path through the same registry.
// ---------------------------------------------------------------------------
const providers = Object.create(null);
function registerProvider(name, impl) {
  providers[name] = impl;
}
registerProvider('edge-tts', {
  synthesizeShort(text, voice, prosody, _custom, _key, signal) {
    return synthesize(text, voice, prosody || undefined, signal);
  }
});
function synthesisSignal(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

const FS_AUDIO_EXTS = ['.wav', '.mp3', '.flac', '.m4a', '.ogg', '.aac'];
const FS_LIST_MAX = 2000;
// Counting audio files inside each subfolder costs one extra readdir; cap it so
// opening C:\ or a slow network share stays responsive.
const FS_COUNT_MAX = 120;

/** Ancestor chain for the picker breadcrumb (drive/root included). */
function fsPathCrumbs(dir) {
  const out = [];
  let cur = path.resolve(String(dir || ''));
  for (let guard = 0; guard < 64; guard++) {
    const base = path.basename(cur);
    out.unshift({ name: base || cur.replace(/[\\/]+$/, '') || cur, path: cur });
    const parent = path.dirname(cur);
    if (!parent || parent === cur) break;
    cur = parent;
  }
  return out;
}

/** How many audio files a folder holds; -1 when unreadable, null when skipped. */
function fsAudioCount(dir) {
  try {
    let n = 0;
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isFile()) continue;
      if (FS_AUDIO_EXTS.indexOf(path.extname(ent.name).toLowerCase()) >= 0) n += 1;
    }
    return n;
  } catch (e) {
    return -1;
  }
}

function fsIsAbsolute(p) {
  const s = String(p || '');
  return path.isAbsolute(s) || path.win32.isAbsolute(s);
}

function fsListDir(dir) {
  const target = String(dir || '').trim();
  if (!target) return { ok: false, error: 'dir 必填' };
  if (!fsIsAbsolute(target)) return { ok: false, error: '目录必须是绝对路径' };
  let st;
  try {
    st = statSync(target);
  } catch (e) {
    const parent = path.dirname(target);
    return { ok: true, exists: false, dir: target, parent: parent && parent !== target ? parent : '', crumbs: fsPathCrumbs(parent || target), dirs: [], files: [], dirAudio: {} };
  }
  if (!st.isDirectory()) {
    const parent = path.dirname(target);
    return { ok: true, exists: false, dir: target, parent: parent && parent !== target ? parent : '', crumbs: fsPathCrumbs(parent || target), dirs: [], files: [], dirAudio: {} };
  }
  let entries = [];
  try {
    entries = readdirSync(target, { withFileTypes: true });
  } catch (e) {
    return { ok: false, error: '目录无法读取：' + String((e && e.message) || e).slice(0, 120) };
  }
  const dirs = [];
  const files = [];
  for (const ent of entries) {
    if (!ent || !ent.name || ent.name.startsWith('.')) continue;
    if (ent.isDirectory()) {
      if (dirs.length < FS_LIST_MAX) dirs.push(ent.name);
      continue;
    }
    const ext = path.extname(ent.name).toLowerCase();
    if (FS_AUDIO_EXTS.indexOf(ext) < 0) continue;
    if (files.length >= FS_LIST_MAX) continue;
    let size = 0;
    let mtime = 0;
    try {
      const s2 = statSync(path.join(target, ent.name));
      size = s2.size;
      mtime = s2.mtimeMs;
    } catch (e) { /* racing rename: keep the name */ }
    files.push({ name: ent.name, size, mtime });
  }
  // Most recently touched first: the clip you just recorded is what you want.
  files.sort((a, b) => b.mtime - a.mtime);
  dirs.sort((a, b) => a.localeCompare(b));
  const parent = path.dirname(target);
  const dirAudio = {};
  for (let i = 0; i < dirs.length && i < FS_COUNT_MAX; i++) {
    dirAudio[dirs[i]] = fsAudioCount(path.join(target, dirs[i]));
  }
  return {
    ok: true,
    exists: true,
    dir: target,
    parent: parent && parent !== target ? parent : '',
    crumbs: fsPathCrumbs(target),
    dirs,
    dirAudio,
    files
  };
}

/** Normalize a user-supplied voice library directory (absolute path). */
function synthCacheInfo() {
  const dir = synthDir();
  let files = 0;
  let bytes = 0;
  try {
    for (const name of readdirSync(dir)) {
      if (!/\.(wav|mp3|ogg)$/i.test(name)) continue;
      try {
        const st = statSync(path.join(dir, name));
        files += 1;
        bytes += st.size;
      } catch (e) { /* racing delete */ }
    }
  } catch (e) { /* no cache yet */ }
  return { dir, files, bytes };
}

function clearSynthCache() {
  const dir = synthDir();
  const before = synthCacheInfo();
  let files = 0;
  let bytes = 0;
  try {
    for (const name of readdirSync(dir)) {
      if (!/\.(wav|mp3|ogg)$/i.test(name)) continue;
      const full = path.join(dir, name);
      try {
        const st = statSync(full);
        files += 1;
        bytes += st.size;
      } catch (e) { /* racing delete */ }
      try { rmSync(full, { force: true }); } catch (e) { /* in use on Windows */ }
    }
  } catch (e) { /* nothing to clear */ }
  return { dir, before, cleared: { files, bytes }, after: synthCacheInfo() };
}

/** Open a folder in the OS file manager (Host side, same machine). */
function normalizeFolderPath(v) {
  let s = String(v || '').trim();
  if (!s) return '';
  if (s === '~' || s.startsWith('~/') || s.startsWith('~\\')) {
    s = path.join(os.homedir(), s.slice(1));
  }
  // Keep a drive root ("D:\", "C:/") intact: trimming its separator would
  // turn it into a relative path.
  if (/^[A-Za-z]:[\\/]?$/.test(s)) return s.slice(0, 2) + '\\';
  return s.replace(/[\\/]+$/, '');
}

async function openDirInFileManager(dir) {
  const target = normalizeFolderPath(dir);
  if (!target) return { ok: false, error: '目录不能为空' };
  if (!fsIsAbsolute(target)) return { ok: false, error: '目录必须是绝对路径' };
  let st;
  try {
    st = statSync(target);
  } catch (e) {
    return { ok: false, error: '目录不存在：' + target };
  }
  if (!st.isDirectory()) return { ok: false, error: '不是目录：' + target };
  let cmd;
  let args;
  if (process.platform === 'win32') {
    cmd = 'explorer.exe';
    args = [target];
  } else if (process.platform === 'darwin') {
    // -R reveals in Finder; plain `open` would launch an .app bundle.
    cmd = 'open';
    args = ['-R', target];
  } else {
    cmd = 'xdg-open';
    args = [target];
  }
  // spawn() reports a missing binary through an async 'error' event; without a
  // listener Node rethrows it as an uncaught exception and the host exits.
  const failed = await new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false });
    } catch (e) {
      resolve(e);
      return;
    }
    child.once('error', (e) => resolve(e));
    child.once('spawn', () => {
      child.unref();
      resolve(null);
    });
  });
  if (failed) return { ok: false, error: '无法打开文件管理器：' + String((failed && failed.message) || failed) };
  return { ok: true, dir: target, platform: process.platform };
}

/** True when the service runs on this machine (absolute paths are readable). */
function fsMkdirChild(dir, name) {
  const base = String(dir || '').trim();
  if (!base || !fsIsAbsolute(base)) return { ok: false, error: '父目录必须是绝对路径' };
  const child = String(name || '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/^\.+$/, '')
    .trim()
    .slice(0, 80);
  if (!child) return { ok: false, error: '文件夹名称无效' };
  const target = path.join(base, child);
  try {
    if (existsSync(target)) {
      const st = statSync(target);
      if (!st.isDirectory()) return { ok: false, error: '同名文件已存在：' + target };
      return { ok: true, created: false, dir: target };
    }
    mkdirSync(target);
    return { ok: true, created: true, dir: target };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 200) };
  }
}

const ELEVENLABS_DEFAULT_VOICE = 'JBFqnCBsd6RMkjVDRZzb';
const ELEVENLABS_MODELS = new Set(['eleven_v4', 'eleven_flash_v2_5', 'eleven_multilingual_v2']);

function readVerifiedElevenLabsKey() {
  return readStoredTtsKey('elevenlabs.key', '无法读取 DSH 保存的 ElevenLabs API 密钥。', 'host.elevenlabsKeyRead');
}

function readStoredTtsKey(filename, message, code) {
  try {
    return readFileSync(homeFileForWrite('config', filename), 'utf8').trim();
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw hostErr(message, code);
  }
}

function saveVerifiedTtsKey(filename, apiKey) {
  const file = homeFileForWrite('config', filename);
  const temporaryFile = file + '.' + randomUUID() + '.tmp';
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(temporaryFile, apiKey + '\n', { mode: 0o600, flag: 'wx' });
    renameSync(temporaryFile, file);
  } catch {
    try { rmSync(temporaryFile, { force: true }); } catch {}
    throw hostErr('密钥已通过验证，但无法保存到 DSH。', 'host.ttsKeySave');
  }
}

function createHostElevenLabsClient() {
  return createElevenLabsClient(readVerifiedElevenLabsKey());
}

function elevenLabsConfig(voice, custom) {
  const voiceId = String(custom?.voice ?? voice ?? ELEVENLABS_DEFAULT_VOICE).trim();
  const modelId = String(custom?.model || 'eleven_v4');
  if (!/^[a-zA-Z0-9]{20}$/.test(voiceId) || !ELEVENLABS_MODELS.has(modelId)) {
    throw hostErr('ElevenLabs 音色 ID 或模型无效。', 'host.elevenlabsBadRequest');
  }
  const speed = modelId === 'eleven_v4' ? undefined : custom?.speed;
  if (speed !== undefined && (!Number.isFinite(speed) || speed < 0.7 || speed > 1.2)) {
    throw hostErr('ElevenLabs 合成语速必须介于 0.7 和 1.2。', 'host.elevenlabsBadSpeed');
  }
  return { voiceId, modelId, speed };
}

function elevenLabsError(error) {
  if (error.i18n?.code === 'host.elevenlabsKeyRead') return error;
  if (error.code === 'ELEVENLABS_KEY_MISSING') {
    return hostErr('请在服务端设置 ELEVENLABS_API_KEY。', 'host.elevenlabsNoKey');
  }
  const status = error.statusCode;
  if (status === 401 || status === 403) {
    return hostErr('ElevenLabs API 密钥无效或缺少请求所需的权限。', 'host.elevenlabsAuth');
  }
  if (status === 402) {
    return hostErr('ElevenLabs 当前套餐无法使用此音色或模型，或额度不足。', 'host.elevenlabsPlan');
  }
  if (status === 400 || status === 404 || status === 422) {
    return hostErr('ElevenLabs 拒绝了请求，请检查音色、模型和文本。', 'host.elevenlabsBadRequest');
  }
  if (status === 429) {
    return hostErr('ElevenLabs 请求过于频繁，请稍后重试。', 'host.elevenlabsRate');
  }
  return hostErr('ElevenLabs 请求失败，请检查网络后重试。', 'host.elevenlabsFailed');
}

async function listElevenLabsVoices() {
  const voices = new Map();
  const seenTokens = new Set();
  try {
    const client = createHostElevenLabsClient();
    let nextPageToken;
    do {
      const page = await client.voices.search({ pageSize: 100, nextPageToken, includeTotalCount: false }, { timeoutInSeconds: 15 });
      for (const { voiceId, name, labels, category } of page.voices) {
        voices.set(voiceId, { id: voiceId, name: name || voiceId, language: labels?.language || '', category: category || '' });
      }
      if (!page.hasMore) break;
      nextPageToken = page.nextPageToken;
      if (!nextPageToken || seenTokens.has(nextPageToken)) throw new Error('Invalid ElevenLabs pagination.');
      seenTokens.add(nextPageToken);
    } while (nextPageToken);
  } catch (error) {
    throw elevenLabsError(error);
  }
  return [...voices.values()];
}

async function requestElevenLabsAudio(text, { voiceId, modelId, speed }, makeClient = createHostElevenLabsClient, signal) {
  let bytes;
  try {
    const client = makeClient();
    const audio = await client.textToSpeech.convert(voiceId, {
      text, modelId, outputFormat: 'mp3_44100_128',
      ...(speed === undefined ? {} : { voiceSettings: { speed } }),
    }, { abortSignal: synthesisSignal(signal, 45000), maxRetries: 0 });
    bytes = await streamBuffer(audio);
  } catch (error) {
    throw elevenLabsError(error);
  }
  if (!bytes.length) throw hostErr('ElevenLabs 没有返回音频。', 'host.elevenlabsNoAudio');
  return bytes;
}

async function synthesizeElevenLabs(text, config, signal) {
  const bytes = await requestElevenLabsAudio(text, config, undefined, signal);
  signal?.throwIfAborted();
  ensureDir(synthDir());
  const outPath = path.join(synthDir(), `dsh-tts-elevenlabs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp3`);
  writeFileSync(outPath, bytes);
  pruneSynthCache();
  return outPath;
}

registerProvider('elevenlabs', {
  synthesizeShort(text, voice, _prosody, custom, _key, signal) {
    return synthesizeElevenLabs(text, elevenLabsConfig(voice, custom), signal);
  }
});

const FISH_AUDIO_MODELS = new Set(['s3-pro', 's3-pro-free', 's2.1-pro']);
const FISH_AUDIO_VOICE_ID = /^[a-z0-9_-]{1,128}$/i;

function readVerifiedFishAudioKey() {
  return readStoredTtsKey('fish-audio.key', '无法读取 DSH 保存的 Fish Audio API 密钥。', 'host.fishAudioKeyRead');
}

function resolveFishAudioKey(savedKey = readVerifiedFishAudioKey()) {
  let apiKey = savedKey || process.env.FISH_API_KEY?.trim();
  if (!apiKey) {
    try {
      apiKey = parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8')).FISH_API_KEY?.trim();
    } catch (error) {
      if (error.code !== 'ENOENT') throw hostErr('无法读取 Fish Audio API 密钥。', 'host.fishAudioKeyRead');
    }
  }
  return apiKey;
}

function fishAudioKey() {
  const apiKey = resolveFishAudioKey();
  if (!apiKey) throw hostErr('请在语音对话设置中验证 Fish Audio API 密钥。', 'host.fishAudioNoKey');
  return apiKey;
}

function readVerifiedFishAudioAsrKey() {
  return readStoredTtsKey('fish-audio-asr.key', '无法读取 Fish Audio 识别密钥。', 'host.fishAudioKeyRead');
}

function resolveFishAudioAsrKey(savedKey = readVerifiedFishAudioAsrKey()) {
  return savedKey || process.env.FISH_AUDIO_ASR_API_KEY?.trim() || resolveFishAudioKey();
}

function requireFishAudioAsrKey() {
  const key = resolveFishAudioAsrKey();
  if (!key) throw hostErr('请在语音输入设置中验证 Fish Audio API 密钥。', 'host.fishAudioNoKey');
  return key;
}

function fishAudioConfig(custom) {
  const voice = String(custom?.voice ?? '').trim();
  const model = String(custom?.model ?? 's3-pro');
  if ((voice && !FISH_AUDIO_VOICE_ID.test(voice)) || !FISH_AUDIO_MODELS.has(model)) {
    throw hostErr('Fish Audio 音色或模型无效。', 'host.fishAudioBadRequest');
  }
  const speed = custom?.speed ?? 1;
  const volume = custom?.volume ?? 0;
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2 ||
      !Number.isFinite(volume) || volume < -20 || volume > 20) {
    throw hostErr('Fish Audio 合成语速须在 0.5–2.0 倍之间，音量须在 −20 至 +20 dB 之间。', 'host.fishAudioBadProsody');
  }
  return { voice, model, speed, volume, lowLatency: model === 's3-pro' && custom?.lowLatency === true };
}

function fishAudioError(error) {
  if (error.i18n) return error;
  switch (error.statusCode) {
    case 401:
    case 403:
      return hostErr('Fish Audio API 密钥无效，或没有所需权限。', 'host.fishAudioAuth');
    case 402:
      return hostErr('Fish Audio 额度不足，或当前套餐无法使用所选模型。', 'host.fishAudioPlan');
    case 400:
    case 404:
    case 422:
      return hostErr('Fish Audio 拒绝了请求，请检查音色、模型和文本。', 'host.fishAudioBadRequest');
    case 429:
      return hostErr('Fish Audio 请求过于频繁，请稍后重试。', 'host.fishAudioRate');
    default:
      return hostErr('Fish Audio 请求失败，请检查网络后重试。', 'host.fishAudioFailed');
  }
}

function addFishAudioVoices(voices, items, category) {
  for (const { _id: id, title, state, type, visibility } of items) {
    if (category === 'public' && visibility !== 'public') continue;
    if (type === 'tts' && state === 'trained' && typeof id === 'string' && FISH_AUDIO_VOICE_ID.test(id) && !voices.has(id)) {
      voices.set(id, { id, name: typeof title === 'string' && title ? title : id, category });
    }
  }
}

async function listFishAudioVoices(apiKey) {
  const voices = new Map();
  try {
    const client = new FishAudioClient({ apiKey });
    const pageSize = 50;
    const abortSignal = AbortSignal.timeout(20000);
    for (let page = 1; ; page++) {
      const { items, total } = await client.voices.search(
        { self: true, page_size: pageSize, page_number: page },
        { abortSignal, maxRetries: 0 },
      );
      addFishAudioVoices(voices, items, 'account');
      if (!items.length || page * pageSize >= total) break;
    }
    return [...voices.values()];
  } catch (error) {
    throw fishAudioError(error);
  }
}

async function listPublicFishAudioVoices(language) {
  const query = new URLSearchParams({ self: 'false', page_size: '30', page_number: '1', sort_by: 'task_count' });
  if (language) query.set('language', language);
  // The public library is readable without sending the account's key.
  const response = await fetch('https://api.fish.audio/model?' + query, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw fishAudioError({ statusCode: response.status });
  const { items } = await response.json();
  const voices = new Map();
  addFishAudioVoices(voices, items, 'public');
  return [...voices.values()];
}

async function fishAudioVoiceCatalog() {
  const apiKey = fishAudioKey();
  const results = await Promise.allSettled([
    listFishAudioVoices(apiKey),
    listPublicFishAudioVoices('zh'),
    listPublicFishAudioVoices(),
  ]);
  if (results.every(result => result.status === 'rejected')) throw results[0].reason;
  const voices = new Map();
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const voice of result.value) {
      if (!voices.has(voice.id)) voices.set(voice.id, voice);
    }
  }
  return {
    voices: [...voices.values()],
    accountUnavailable: results[0].status === 'rejected',
    publicUnavailable: results.slice(1).every(result => result.status === 'rejected'),
  };
}

async function requestFishAudio(text, { voice, model, speed, volume, lowLatency }, apiKey = fishAudioKey(), signal) {
  let bytes;
  try {
    const client = new FishAudioClient({ apiKey });
    const request = { text, format: 'mp3' };
    if (voice) request.reference_id = voice;
    if (speed !== 1 || volume !== 0) request.prosody = { speed, volume };
    if (lowLatency) request.latency = 'low';
    const audio = await client.textToSpeech.convert(
      request,
      model,
      { abortSignal: synthesisSignal(signal, 45000), maxRetries: 0 },
    );
    if (audio) bytes = await streamBuffer(audio);
  } catch (error) {
    throw fishAudioError(error);
  }
  if (!bytes?.length) throw hostErr('Fish Audio 没有返回音频。', 'host.fishAudioNoAudio');
  return bytes;
}

registerProvider('fish-audio', {
  async synthesizeShort(text, _voice, _prosody, custom, _key, signal) {
    const bytes = await requestFishAudio(text, fishAudioConfig(custom), undefined, signal);
    signal?.throwIfAborted();
    ensureDir(synthDir());
    const outPath = path.join(synthDir(), `dsh-tts-fish-audio-${Date.now()}-${randomUUID()}.mp3`);
    writeFileSync(outPath, bytes);
    pruneSynthCache();
    return outPath;
  },
});

function readVerifiedMinimaxKey() {
  return readStoredTtsKey('minimax.key', '无法读取保存的 MiniMax API 密钥。', 'host.minimaxKeyRead');
}

function resolveMinimaxKey(savedKey = readVerifiedMinimaxKey()) {
  return savedKey || process.env.MINIMAX_API_KEY?.trim();
}

function minimaxKey() {
  const key = resolveMinimaxKey();
  if (!key) throw hostErr('请在语音对话设置中验证 MiniMax API 密钥。', 'host.minimaxNoKey');
  return key;
}

registerProvider('minimax', {
  async synthesizeShort(text, voice, _prosody, custom, apiKey = minimaxKey(), signal) {
    const audio = await requestMinimaxAudio(text, minimaxConfig(voice || undefined, custom), apiKey, signal);
    signal?.throwIfAborted();
    ensureDir(synthDir());
    const outPath = path.join(synthDir(), `dsh-tts-minimax-${Date.now()}-${randomUUID()}.mp3`);
    writeFileSync(outPath, audio);
    pruneSynthCache();
    return outPath;
  }
});

function readVerifiedVolcengineKey() {
  return readStoredTtsKey('volcengine-ark.key', '无法读取保存的火山方舟 API Key。', 'host.volcengineKeyRead');
}

function readVerifiedVolcengineAsrKey() {
  return readStoredTtsKey('volcengine-asr.key', '无法读取保存的火山引擎识别 API Key。', 'host.volcengineAsrKeyRead');
}

function resolveVolcengineAsrKey(savedKey = readVerifiedVolcengineAsrKey()) {
  return savedKey || process.env.VOLCENGINE_ASR_API_KEY?.trim();
}

function requireVolcengineAsrKey() {
  const key = resolveVolcengineAsrKey();
  if (!key) throw hostErr('请在语音输入设置中验证火山引擎识别 API Key。', 'host.volcengineAsrNoKey');
  return key;
}

function resolveVolcengineKey(savedKey = readVerifiedVolcengineKey()) {
  return savedKey || process.env.ARK_API_KEY?.trim();
}

function volcengineKey() {
  const key = resolveVolcengineKey();
  if (!key) throw hostErr('请在语音对话设置中验证火山方舟 API Key。', 'host.volcengineNoKey');
  return key;
}

registerProvider('volcengine', {
  async synthesizeShort(text, _voice, _prosody, custom, apiKey = volcengineKey(), signal) {
    const audio = await requestVolcengineAudio(text, volcengineConfig(custom), apiKey, signal);
    signal?.throwIfAborted();
    ensureDir(synthDir());
    const outPath = path.join(synthDir(), `dsh-tts-volcengine-${Date.now()}-${randomUUID()}.wav`);
    writeFileSync(outPath, audio);
    pruneSynthCache();
    return outPath;
  }
});

const breezeVoiceDir = () => path.join(dataDir(), 'breeze-voices');
function savedBreezeEndpoint() {
  const file = homeFileForWrite('config', 'breeze-endpoint.json');
  if (!existsSync(file)) return breezeEndpoint('127.0.0.1', process.env.DSH_BREEZE_PORT || 7860);
  try {
    const { host, port } = JSON.parse(readFileSync(file, 'utf8'));
    return breezeEndpoint(host, port);
  } catch {
    throw hostErr('请检查 Breeze 地址和端口。', 'host.breezeEndpoint');
  }
}

function saveBreezeEndpoint(endpoint) {
  const file = homeFileForWrite('config', 'breeze-endpoint.json');
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(tmp, JSON.stringify(endpoint) + '\n', { mode: 0o600, flag: 'wx' });
    renameSync(tmp, file);
  } catch {
    try { rmSync(tmp, { force: true }); } catch {}
    throw hostErr('无法保存 Breeze 地址。', 'host.breezeSave');
  }
}

registerProvider('breeze-tts2', {
  async synthesizeShort(text, _voice, _prosody, config, _key, signal) {
    const audio = await requestBreezeAudio(text, config, signal);
    signal.throwIfAborted();
    ensureDir(synthDir());
    const outPath = path.join(synthDir(), `dsh-tts-breeze-${randomUUID()}.wav`);
    writeFileSync(outPath, audio);
    pruneSynthCache();
    return outPath;
  }
});

function getProvider(name) {
  return providers[name];
}

// ---------------------------------------------------------------------------
// Progressive playback for long text.
// ---------------------------------------------------------------------------

/** Heuristic speech duration in seconds (zh ~3.6 chars/s, latin ~12 chars/s). */
function estimateSpeechSeconds(text) {
  let cjk = 0, latin = 0, other = 0;
  for (const ch of String(text || '')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x4e00 && cp <= 0x9fff) cjk++;
    else if (/[A-Za-z0-9]/.test(ch)) latin++;
    else other++;
  }
  return cjk / 3.6 + latin / 12 + other / 4;
}

function isLatinHeavy(text) {
  let latin = 0, cjk = 0;
  for (const ch of String(text || '')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x4e00 && cp <= 0x9fff) cjk++;
    else if (/[A-Za-z]/.test(ch)) latin++;
  }
  return latin > 0 && latin > cjk * 2;
}

/**
 * Atomic tokens that must never be split: URLs, emails and decimals/versions.
 * They contain '.' which the sentence splitter would otherwise treat as a
 * sentence end (splitting "3.14" into "3"/"14"), and hard cuts could break
 * them mid-token. Each atom is swapped for a placeholder without sentence
 * punctuation before splitting, then restored on the final parts.
 */
const ATOM_RE = /https?:\/\/[^\s，。！？；,!?;]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\d+(?:\.\d+)+/g;

/**
 * Character spans of each part within the source text: [[start,end), …].
 * Walks the text once, tolerating whitespace differences (trimmed part edges,
 * collapsed newlines, join gaps) — never message content
 * aware beyond ordering. Returns null when the parts cannot be walked in
 * order (then callers fall back to equal division). Pure, unit-tested.
 * Lets the paragraph directory show the exact text for each chunk.
 */
function spanParts(text, parts) {
  const src = String(text || '');
  const spans = [];
  let pos = 0;
  for (const part of parts) {
    while (pos < src.length && /\s/.test(src[pos])) pos++;
    const start = pos;
    let ok = true;
    for (const ch of String(part)) {
      if (/\s/.test(ch)) {
        while (pos < src.length && /\s/.test(src[pos])) pos++;
      } else {
        if (src[pos] !== ch) { ok = false; break; }
        pos++;
      }
    }
    if (!ok) return null;
    spans.push([start, pos]);
  }
  return spans;
}

/** Split text into chunks of <= maxChars, preferring sentence/segment boundaries. */
function splitText(text, maxChars) {
  const atoms = [];
  const guarded = String(text).replace(ATOM_RE, (tok) => {
    atoms.push(tok);
    return '\u0001' + (atoms.length - 1) + '\u0002';
  });
  const parts = [];
  const sentences = [];
  let m;
  const sre = /[^。！？；.!?;]+[。！？；.!?;]?/g;
  while ((m = sre.exec(guarded)) !== null) {
    const s = m[0].trim();
    if (s) sentences.push(s);
  }
  if (!sentences.length) sentences.push(guarded.trim());
  const segRe = /[^，、,]+[，、,]?/g;
  let cur = '';
  const flush = () => {
    if (cur.trim()) parts.push(cur.trim());
    cur = '';
  };
  const CUT_MIN = Math.max(4, Math.floor(maxChars * 0.5));
  // Boundary-aware hard cut: prefer the last whitespace / CJK punctuation in
  // the window, and never split an atomic placeholder (its tail \u0002 is a
  // good boundary; if we're inside one, cut before its \u0001 head).
  function safeEnd(seg, from) {
    const end = Math.min(seg.length, from + maxChars);
    for (let p = end; p > from + CUT_MIN; p--) {
      const ch = seg[p - 1];
      if (/\s/.test(ch) || '，、。！？；,!?;'.includes(ch) || ch === '\u0002') return p;
    }
    for (let p = end - 1; p > from; p--) {
      if (seg[p] === '\u0002') return p + 1;
      if (seg[p] === '\u0001') return p;
    }
    return end;
  }
  for (const s of sentences) {
    if (cur && cur.length + s.length > maxChars) flush();
    if (s.length > maxChars) {
      const segs = [];
      while ((m = segRe.exec(s)) !== null) {
        const g = m[0].trim();
        if (g) segs.push(g);
      }
      for (const seg of segs) {
        if (cur && cur.length + seg.length > maxChars) flush();
        if (seg.length > maxChars) {
          for (let i = 0; i < seg.length; ) {
            flush();
            const end = safeEnd(seg, i);
            if (end <= i) break; // defensive: never loop forever on zero progress
            cur = seg.slice(i, end);
            flush();
            i = end;
          }
        } else {
          cur += seg;
        }
      }
    } else {
      cur += s;
    }
  }
  flush();
  const restored = parts.map((p) =>
    p.replace(/\u0001(\d+)\u0002/g, (_, idx) => atoms[Number(idx)] ?? ''),
  );
  // Orphan-tail fix: a tiny trailing chunk ("好。"/"OK.") reads like a stutter
  // on top of the previous chunk; merge it back when it fits.
  if (restored.length >= 2) {
    const last = restored[restored.length - 1];
    const prev = restored[restored.length - 2];
    if (last.length < 8 && prev.length + last.length <= maxChars) {
      const gap =
        /[A-Za-z0-9]$/.test(prev) && /^[A-Za-z0-9]/.test(last) ? ' ' : '';
      restored[restored.length - 2] = prev + gap + last;
      restored.pop();
    }
  }
  return restored.filter((p) => p.length > 0);
}

// --- on-disk layout (~/.dsh/dsh-plugin-vc) -------------------------------
// Three classes only, each with a distinct contract:
//   config/  user-editable and worth backing up (settings.json)
//   data/    NOT regenerable (reference audio and usage history)
//   cache/   safe to delete wholesale (synth/*.wav)
// Up to 0.7.5 everything sat flat in ~/.dsh/tts-rvc/ and synthesized wavs went
// to os.tmpdir() where nothing ever cleaned them. Both are fixed below.
function legacyHomeDir() {
  return path.join(os.homedir(), '.dsh', 'tts-rvc');
}
function previousHomeDir() {
  return path.join(os.homedir(), '.dsh', 'dsh-plugin-tts');
}
function defaultHomeDir() {
  return path.join(os.homedir(), '.dsh', 'dsh-plugin-vc');
}

// Flat file -> class subdir. Order matters only for readability; every move is
// idempotent and skipped when the destination already exists.
const HOME_LAYOUT_MOVES = [
  ['settings.json', 'config'],
  ['calibration.json', 'data'], // retain data created by older versions
  ['packs', 'data']
];

// Move the legacy tree once, then normalize the flat layout into subdirs.
// Returns the directory to use: the new tree, or the legacy one when it cannot
// be moved (cross-device link, permissions).
function adoptHomeDir(target, legacy) {
  try {
    if (!existsSync(target) && existsSync(legacy)) {
      try {
        renameSync(legacy, target);
      } catch (e) {
        if (!existsSync(target)) return legacy;
      }
    }
    if (!existsSync(target)) return target;
    for (const [name, sub] of HOME_LAYOUT_MOVES) {
      const from = path.join(target, name);
      const to = path.join(target, sub, name);
      if (!existsSync(from) || existsSync(to)) continue;
      try {
        mkdirSync(path.join(target, sub), { recursive: true });
        renameSync(from, to);
      } catch (e) { /* leave it where it is; readers fall back to the root */ }
    }
    return target;
  } catch (e) {
    return target;
  }
}

let homeDirResolved = null;
function ttsHomeDir() {
  if (homeDirResolved) return homeDirResolved;
  const override = process.env.DSH_TTS_HOME;
  if (typeof override === 'string' && override.trim() !== '') {
    homeDirResolved = override.trim();
  } else {
    const previous = previousHomeDir();
    homeDirResolved = adoptHomeDir(defaultHomeDir(), existsSync(previous) ? previous : legacyHomeDir());
  }
  return homeDirResolved;
}
function homeSub(sub) {
  return path.join(ttsHomeDir(), sub);
}
const configDir = () => homeSub('config');
const dataDir = () => homeSub('data');
const cacheDir = () => homeSub('cache');
const synthDir = () => path.join(cacheDir(), 'synth');

// One path reader for files that moved: the class subdir first, then the legacy
// flat location, so an interrupted migration never hides existing settings.
function homeFile(sub, name) {
  const preferred = path.join(ttsHomeDir(), sub, name);
  if (existsSync(preferred)) return preferred;
  const flat = path.join(ttsHomeDir(), name);
  return existsSync(flat) ? flat : preferred;
}
// Writes always land in the class subdir.
function homeFileForWrite(sub, name) {
  return path.join(ttsHomeDir(), sub, name);
}
function ensureDir(dir) {
  try { mkdirSync(dir, { recursive: true }); } catch (e) { /* best effort */ }
}
function ensureHomeDirs() {
  ensureDir(configDir());
  ensureDir(dataDir());
  ensureDir(cacheDir());
  ensureDir(synthDir());
}

// Synthesized wavs are pure cache: expiry + count cap, enforced on write.
const SYNTH_TTL_MS = 2 * 60 * 60 * 1000;
const SYNTH_MAX_FILES = 200;
let lastSynthPrune = 0;
function pruneSynthCache() {
  const now = Date.now();
  if (now - lastSynthPrune < 60 * 1000) return;
  lastSynthPrune = now;
  try {
    const dir = synthDir();
    if (!existsSync(dir)) return;
    const rows = [];
    for (const name of readdirSync(dir)) {
      if (!/\.(wav|mp3|ogg)$/i.test(name)) continue;
      const full = path.join(dir, name);
      let st;
      try { st = statSync(full); } catch (e) { continue; }
      rows.push({ full, at: st.mtimeMs });
    }
    rows.sort((a, b) => a.at - b.at);
    const stale = rows.filter((r) => now - r.at > SYNTH_TTL_MS);
    const overflow = rows.slice(0, Math.max(0, rows.length - SYNTH_MAX_FILES));
    for (const r of new Set([...stale, ...overflow])) {
      try { rmSync(r.full, { force: true }); } catch (e) { /* in use on Windows */ }
    }
  } catch (e) { /* cache hygiene must never break synthesis */ }
}

export function apply(ctx) {
  const hostWebServer = ctx.get('webServer');
  if (!hostWebServer) return;
  const webServer = {
    register({ handler, method = 'GET', json = false, ...route }) {
      return hostWebServer.register({
        ...route,
        // Require the host's authenticated route admission before any plugin handler.
        auth: 'required',
        handler(req, res) {
          const { host, 'content-type': contentType, 'sec-fetch-site': fetchSite } = req.headers ?? {};
          const remote = req.socket?.remoteAddress;
          const localHost = typeof host === 'string' &&
            /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i.test(host);
          const localPeer = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
          if (!localHost || !localPeer || !acceptsOrigin(req) ||
              (fetchSite !== undefined && fetchSite !== 'same-origin' && fetchSite !== 'none')) {
            writeJson(res, 403, { error: 'Local same-origin request required' });
            return;
          }
          if (!method.split(' ').includes(req.method)) {
            res.setHeader?.('Allow', method.split(' ').join(', '));
            writeJson(res, 405, { error: 'Method not allowed' });
            return;
          }
          if (json && req.method === 'POST' && !/^application\/json(?:\s*;|$)/i.test(contentType || '')) {
            writeJson(res, 415, { error: 'JSON required' });
            return;
          }
          return handler(req, res);
        },
      });
    },
  };
  const voiceChatMode = createVoiceChatMode();
  ctx.effect(() => voiceChatMode.register(webServer, writeJson), 'dsh-plugin-vc: voice chat mode');
  ctx.effect(() => webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/voice-tags',
    method: 'GET',
    handler(req, res) {
      writeJson(res, 200, { groups: LIVE_VOICE_TAG_GROUPS });
    },
  }), 'dsh-plugin-vc: voice tag reference');
  ctx.effect(() => webServer.register({
    kind: 'exact', path: '/dsh-tts-api/breeze-voices', method: 'GET',
    async handler(req, res) {
      try {
        ensureDir(breezeVoiceDir());
        const voices = breezeVoices(breezeVoiceDir());
        const endpoint = savedBreezeEndpoint();
        writeJson(res, 200, { voices, ...endpoint, online: await breezeHealthy(endpoint) });
      } catch (e) {
        if (e?.i18n) return writeRouteError(res, e);
        writeErr(res, 500, '读取本地参考音色失败。', { code: 'host.breezeReference' });
      }
    },
  }), 'dsh-plugin-vc: local Breeze voices');
  // Only settings previews can be saved. Never accept a client path or transcript.
  const breezePreviews = new Map();
  ctx.effect(() => webServer.register({
    kind: 'exact', path: '/dsh-tts-api/breeze-save', method: 'POST', json: true,
    async handler(req, res) {
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 2048) return writeJson(res, 413, { error: 'request too large' });
        }
        const { name, token } = JSON.parse(body);
        const preview = breezePreviews.get(token);
        if (!preview || !existsSync(preview.file))
          return writeErr(res, 400, '请重新试听。', { code: 'host.breezePreview' });
        ensureDir(breezeVoiceDir());
        saveBreezeVoice(breezeVoiceDir(), name, preview);
        breezePreviews.delete(token);
        writeJson(res, 200, { voices: breezeVoices(breezeVoiceDir()) });
      } catch (error) {
        writeErr(res, 400, '保存音色失败。', error.i18n || { code: 'host.breezeWrite' });
      }
    },
  }), 'dsh-plugin-vc: save Breeze preview');
  ctx.effect(() => webServer.register({
    kind: 'exact', path: '/dsh-tts-api/breeze-connection', method: 'POST', json: true,
    async handler(req, res) {
      let endpoint;
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 512) return writeJson(res, 413, { error: 'request too large' });
        }
        const input = JSON.parse(body);
        endpoint = breezeEndpoint(input.host, input.port);
      } catch {
        return writeErr(res, 400, '请输入本机或局域网 IPv4 地址和有效端口。', { code: 'host.breezeEndpoint' });
      }
      if (!await breezeHealthy(endpoint)) {
        return writeErr(res, 502, 'Breeze 连接测试失败。', { code: 'host.breezeOffline' });
      }
      if (res.destroyed) return;
      try {
        saveBreezeEndpoint(endpoint);
        writeJson(res, 200, { ...endpoint, online: true });
      } catch (error) { writeRouteError(res, error); }
    },
  }), 'dsh-plugin-vc: Breeze connection settings');
  const registerVoiceContext = scope => {
    scope.get('systemPrompt')?.context?.({
      name: 'dsh-plugin-vc:voice-chat',
      order: 230,
      interpolate: false,
      required: true,
      text: voiceChatMode.contextText,
    });
  };
  if (typeof ctx.inject === 'function') ctx.inject(['systemPrompt'], registerVoiceContext);
  else registerVoiceContext(ctx);
  ctx.effect(() => {
    const local = createZipformerAsr(path.join(homeSub('asr'), 'zipformer2'));
    return registerVoiceChatAsr(webServer, writeJson, createHostElevenLabsClient, local, {
      prepare(resource) { volcengineAsrResource(resource); requireVolcengineAsrKey(); },
      open(resource) { return openVolcengineAsr(requireVolcengineAsrKey(), resource); },
    }, {
      prepare: requireFishAudioAsrKey,
      open() { return openFishAudioAsr(requireFishAudioAsrKey()); },
    });
  }, 'dsh-plugin-vc: voice chat ASR');

  const files = new Map();   // id -> absolute mp3 path
  const cache = new Map();   // voice|text -> url
  let seq = 0;
  let elevenLabsCredentialRevision = 0;

  // --- chunk job registry ---
  // Indexed serve model: each part has a fixed index. Synthesis fills
  // job.urls[idx] (url string, false = skipped after retry, undefined =
  // pending) strictly through the serial job.tail chain; serving always
  // advances job.serveIdx in order and awaits that index's own synthesis.
  // This closes the fastFirst race where a background-prewarmed chunk and an
  // on-demand /chunk-next request shared one nextIdx cursor: the on-demand
  // request could synthesize parts[2] while parts[1] was still warming, and
  // the client (which fills queue[want] in request order) would play 1,3,2.
  const jobs = new Map();
  let jobSeq = 0;

  // Per-chunk retry budget: a transient blip (network/5xx/GPU hiccup) retries
  // the SAME chunk once after a short backoff; a hard failure (400/401/403,
  // missing key/model) fails fast without burning the retry. Exhausted chunks
  // are SKIPPED (not fatal): playback continues with the next chunk and the
  // client toasts which segment was skipped. serveIdx only advances when its
  // own index resolves — order is never broken.
  function isHardChunkError(e) {
    return /HTTP 40[013]/.test(String((e && e.message) || e));
  }

  function storeChunkFile(job, idx, audioPath) {
    const id = 'c' + (++seq).toString(36) + '-' + hashText(job.parts[idx]).slice(0, 6);
    files.set(id, audioPath);
    if (files.size > 300) {
      const first = files.keys().next().value;
      if (first !== undefined) files.delete(first);
    }
    return '/dsh-tts-audio/' + id;
  }

  // Synthesize parts[idx], store the result in job.urls[idx], resolve with the
  // serve payload for that index. Serialized on job.tail; concurrent callers
  // awaiting the same idx share the one synthesis via job.pendings.
  function synthChunkAt(job, idx) {
    job.touched = Date.now();
    const existing = job.pendings.get(idx);
    if (existing) return existing;
    const run = async () => {
      if (job.done) return { done: true };
      const text = job.parts[idx];
      let audioPath = null;
      let lastErr = null;
      // A timed-out paid request may still have been billed upstream.
      const maxAttempts = ['elevenlabs', 'fish-audio', 'minimax', 'volcengine'].includes(job.provider) ? 1 : 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (job.done) return { done: true };
        try {
          audioPath = await job.sink(text);
          lastErr = null;
          break;
        } catch (e) {
          lastErr = e;
          if (job.done || attempt + 1 === maxAttempts || isHardChunkError(e)) break;
          await new Promise((r) => setTimeout(r, 600));
        }
      }
      if (job.done) return { done: true };
      if (lastErr) {
        // Skip, don't kill the job: record the hole at its own index so the
        // serve cursor still walks it in order; the client surfaces { skipped }
        // as a toast.
        job.urls[idx] = false;
        const skipErr = String((lastErr && lastErr.message) || lastErr);
        try { (job.skipErrors || (job.skipErrors = {}))[idx] = skipErr.slice(0, 300); } catch (e) { /* best-effort */ }
        return { skipped: idx + 1, error: skipErr, cause: lastErr };
      }
      const url = storeChunkFile(job, idx, audioPath);
      job.urls[idx] = url;
      return { url };
    };
    const p = job.tail.then(run, run);
    job.tail = p.catch(() => {}); // keep the chain alive even on per-chunk failure
    job.pendings.set(idx, p);
    const forget = () => { if (job.pendings.get(idx) === p) job.pendings.delete(idx); };
    p.then(forget, forget);
    return p;
  }

  // Serve the next index in order, awaiting its own synthesis when needed.
  // Never synthesizes serveIdx+1 before serveIdx resolves, so the client —
  // which fills queue[want] in request order — always gets parts in order.
  async function nextJobChunk(jobId) {
    const job = jobs.get(jobId);
    if (!job) return { done: true, gone: true };
    job.touched = Date.now();
    if (job.done) return { done: true };
    const idx = job.serveIdx;
    if (idx >= job.parts.length) {
      job.finishedAt = job.finishedAt || Date.now();
      return { done: true };
    }
    const known = job.urls[idx];
    if (typeof known === 'string' || known === false) {
      job.serveIdx++;
      const more = job.serveIdx < job.parts.length;
      if (!more) {
        job.finishedAt = job.finishedAt || Date.now();
      }
      if (known === false) {
        return { skipped: idx + 1, error: job.skipErrors ? job.skipErrors[idx] || '' : '', more, index: idx };
      }
      return { url: known, more, index: idx };
    }
    const r = await synthChunkAt(job, idx);
    if (!jobs.get(jobId) || job.done) return { done: true };
    // synthChunkAt stored urls[idx]; serve it now (skip entries included).
    if (job.serveIdx !== idx) {
      // A cancel/retry moved the cursor while we awaited; re-enter once.
      return nextJobChunk(jobId);
    }
    job.serveIdx++;
    const more = job.serveIdx < job.parts.length;
    if (!more) {
      job.finishedAt = job.finishedAt || Date.now();
    }
    if (r && r.url) return { url: r.url, more, index: idx };
    if (r && r.skipped) return { skipped: idx + 1, error: r.error || '', more, index: idx };
    return { done: true };
  }

  // Explicit cancel: the client abandons a chunked job early (user stops /
  // switches message). Stop scheduling further chunks and drop the job from the
  // registry immediately. The signal also cancels in-flight or queued work
  // for providers that support it.
  function cancelJob(jobId) {
    const job = jobs.get(jobId);
    if (!job) return false;
    job.done = true;
    job.finishedAt = job.finishedAt || Date.now();
    job.controller.abort();
    jobs.delete(jobId);
    return true;
  }

  function cleanupJobs() {
    const now = Date.now();
    for (const [id, job] of jobs) {
      if (job.finishedAt && now - job.finishedAt > 120000) jobs.delete(id);
      else if (!job.finishedAt && now - (job.touched || job.created) > 600000) cancelJob(id);
    }
    if (jobs.size > 50) {
      const entries = [...jobs.entries()].sort((x, y) => {
        const a = x[1].finishedAt || Number.MAX_SAFE_INTEGER;
        const b = y[1].finishedAt || Number.MAX_SAFE_INTEGER;
        return a - b;
      });
      while (jobs.size > 50) cancelJob(entries.shift()[0]);
    }
  }

  const speakDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/speak',
    method: 'POST', json: true,
    async handler(req, res) {
      const controller = new AbortController();
      const { signal } = controller;
      let activeJobId;
      let disconnected = false;
      const onFinish = () => res.off?.('close', onClose);
      const onClose = () => {
        res.off?.('finish', onFinish);
        if (res.writableFinished) return;
        disconnected = true;
        if (activeJobId) cancelJob(activeJobId);
        controller.abort();
      };
      // end() can return before the response has finished writing.
      res.once?.('close', onClose);
      res.once?.('finish', onFinish);
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 262144) return writeJson(res, 413, { error: 'request too large' });
        }
        let parsed = {};
        try { parsed = JSON.parse(body); } catch (e) { /* fall through */ }
        const text = String((parsed && parsed.text) || '').trim();
        if (!text) {
          writeJson(res, 400, { error: 'empty text' });
          return;
        }
        const provider = String((parsed && parsed.provider) || 'edge-tts');
        const engine = getProvider(provider);
        if (!engine) {
          writeJson(res, 400, { error: 'unsupported TTS provider' });
          return;
        }
        const defaultVoice = provider === 'elevenlabs' ? ELEVENLABS_DEFAULT_VOICE
          : ['fish-audio', 'minimax', 'volcengine', 'breeze-tts2'].includes(provider) ? '' : 'zh-CN-XiaoxuanNeural';
        const voice = String((parsed && parsed.voice) || defaultVoice);
        const breeze = provider === 'breeze-tts2' ? breezeConfig(parsed.custom, breezeVoiceDir(), savedBreezeEndpoint()) : null;
        const custom = breeze || parsed.custom || null;
        const prosody = (parsed && parsed.prosody) || null;
        // A settings preview must reflect the values in the form right now, so
        // it asks for a fresh synthesis instead of a cached URL from the same
        // text/voice (weights can change without changing the other fields).
        const fresh = !!(parsed && parsed.fresh);
        if (res.destroyed) onClose();
        if (signal.aborted) return;
        const elevenLabs = provider === 'elevenlabs' ? elevenLabsConfig(voice, custom) : null;
        const fishAudio = provider === 'fish-audio' ? fishAudioConfig(custom) : null;
        const fishAccount = fishAudio ? createHash('sha256').update(fishAudioKey()).digest('hex') : '';
        const minimax = provider === 'minimax' ? minimaxConfig(voice || undefined, custom) : null;
        const volcengine = provider === 'volcengine' ? volcengineConfig(custom) : null;
        const apiKey = minimax ? minimaxKey() : volcengine ? volcengineKey() : undefined;
        const synthesizePart = part => {
          signal.throwIfAborted();
          return engine.synthesizeShort(part, voice, prosody, custom, apiKey, signal);
        };
        const providerKey = breeze ? 'breeze-tts2|' + breezeCacheKey(breeze) : elevenLabs
            ? 'elevenlabs|' + elevenLabsCredentialRevision + '|' + JSON.stringify(elevenLabs)
            : fishAudio
              ? 'fish-audio|' + fishAccount + '|' + JSON.stringify(fishAudio)
              : apiKey
                ? provider + '|' + createHash('sha256').update(apiKey).digest('hex') + '|' + JSON.stringify(minimax || volcengine)
                : provider + '|' + JSON.stringify(prosody || {});
        const key = providerKey + '|' + voice + '|' + text;
        const hit = fresh ? null : cache.get(key);
        if (hit) {
          // Harden: the cached URL may point to a file already evicted from the
          // `files` map or cleaned from the OS temp dir. Only reuse it if the
          // backing file still exists; otherwise re-synthesize (avoids a stale
          // URL that would 404 at play time).
          const hitId = String(hit).split('/').pop();
          const hitPath = files.get(hitId);
          if (hitPath && existsSync(hitPath)) {
            writeJson(res, 200, { url: hit, cached: true });
            return;
          }
          cache.delete(key);
        }

        // ---- adaptive chunked progressive playback ----
        // Split long reads and use each engine for both short and chunked synthesis.
        const chunkable = !volcengine?.prompt && estimateSpeechSeconds(text) > 12;
        if (chunkable) {
          cleanupJobs();
          const chunkSec = 20;
          const maxChars = Math.max(16, Math.round(chunkSec * (isLatinHeavy(text) ? 12 : 3.6)));
          const parts = splitText(text, maxChars);
          // The paragraph directory uses these spans to locate each chunk.
          const spans = spanParts(text, parts);
          if (parts.length > 1) {
            const jobId = 'j' + (++jobSeq).toString(36);
            const job = {
              id: jobId,
              provider,
              sink: synthesizePart,
              parts,
              serveIdx: 0,
              controller,
              urls: new Array(parts.length),
              skipErrors: {},
              pendings: new Map(),
              tail: Promise.resolve(),
              done: false,
              finishedAt: null,
              created: Date.now(),
              touched: Date.now()
            };
            jobs.set(jobId, job);
            activeJobId = jobId;
            // Wait for the client to request the second chunk. The first
            // response can be lost if playback is stopped as it arrives.
            const first = await synthChunkAt(job, 0);
            if (signal.aborted) return;
            if (!first || !first.url) {
              jobs.delete(jobId);
              if ((elevenLabs || fishAudio || breeze || apiKey) && first?.cause) throw first.cause;
              throw hostErr('首段合成失败', 'host.chunkFail');
            }
            job.serveIdx = 1;
            writeJson(res, 200, {
              jobId,
              chunks: [first.url],
              total: parts.length,
              ratio: 0,
              chunkSec,
              ...(spans ? { spans } : {})
            });
            return;
          }
        }

        const absPath = await synthesizePart(text);
        if (signal.aborted) return;
        const id = 'a' + (++seq).toString(36) + '-' + hashText(text).slice(0, 6);
        files.set(id, absPath);
        if (files.size > 300) {
          const first = files.keys().next().value;
          if (first !== undefined) files.delete(first);
        }
        const url = '/dsh-tts-audio/' + id;
        cache.set(key, url);
        if (cache.size > 60) {
          const first = cache.keys().next().value;
          if (first !== undefined) cache.delete(first);
        }
        if (fresh && breeze && !breeze.reference && breeze.instruction) {
          const token = randomUUID();
          breezePreviews.set(token, { file: absPath, text });
          if (breezePreviews.size > 10) breezePreviews.delete(breezePreviews.keys().next().value);
          return writeJson(res, 200, { url, breezeToken: token });
        }
        writeJson(res, 200, { url });
      } catch (e) {
        if (!signal.aborted && !res.destroyed) writeRouteError(res, e);
      } finally {
        if (signal.aborted && !disconnected && !res.destroyed && !res.headersSent) {
          writeJson(res, 409, { error: 'Speech synthesis cancelled' });
        }
      }
    }
  });

  const audioDisposer = webServer.register({
    kind: 'prefix',
    path: '/dsh-tts-audio',
    method: 'GET HEAD',
    async handler(req, res) {
      try {
        const url = req.url || '/';
        const segs = url.split('?')[0].split('/').filter(Boolean);
        const id = segs[segs.length - 1] || '';
        const download = new URL(url, 'http://x').searchParams.get('download') === '1';
        const absPath = files.get(id);
        if (!absPath || !existsSync(absPath)) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('not found');
          return;
        }
        const bytes = readFileSync(absPath);
        // Use the container extension written by the synth provider.
        const ext = String(absPath).toLowerCase().split('.').pop();
        const MIME = {
          wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac',
          ogg: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac',
          aiff: 'audio/aiff', pcm: 'audio/L16'
        };
        const mime = MIME[ext] || 'audio/mpeg';
        const headers = {
          'Content-Type': mime,
          'Content-Length': bytes.length,
          'Cache-Control': 'private, max-age=300',
          'X-Content-Type-Options': 'nosniff'
        };
        if (download) {
          // send as a downloadable attachment so users can keep the synthesized
          // audio (provider output)
          const filename = 'dsh-tts-' + id + '.' + (MIME[ext] ? ext : 'mp3');
          headers['Content-Disposition'] = "attachment; filename=\"" + filename + "\"";
        }
        res.writeHead(200, headers);
        res.end(bytes);
      } catch (e) {
        try {
          if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('tts audio error');
        } catch (e2) { /* socket gone */ }
      }
    }
  });

  const nextDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/chunk-next',
    method: 'POST',
    async handler(req, res) {
      try {
        const q = new URL(req.url || '', 'http://x').searchParams;
        const jobId = q.get('job') || '';
        const cancel = q.get('cancel') === '1';
        cleanupJobs();
        if (cancel) {
          // client abandon: release the job now (see cancelJob)
          const was = cancelJob(jobId);
          writeJson(res, 200, { done: true, cancelled: was });
          return;
        }
        const r = await nextJobChunk(jobId);
        writeJson(res, 200, r);
      } catch (e) {
        writeErr(res, 500, `后续段落合成失败：${String((e && e.message) || e)}`, { code: "host.chunkFail" });
      }
    }
  });

  const registerTtsKeyRoute = ({ path, readSavedKey, resolveKey, verifyAndSave, invalidKey, localizeError }) => webServer.register({
    kind: 'exact',
    path,
    method: 'GET POST', json: true,
    async handler(req, res) {
      const method = req.method;
      try {
        if (method === 'GET') {
          const savedKey = readSavedKey();
          writeJson(res, 200, { configured: !!resolveKey(savedKey), verified: !!savedKey });
          return;
        }
        if (method !== 'POST') {
          writeJson(res, 405, { error: 'method not allowed' });
          return;
        }
        if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type'] || ''))) {
          writeJson(res, 415, { error: 'JSON required' });
          return;
        }
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) {
            writeJson(res, 413, { error: 'request too large' });
            return;
          }
        }
        let payload;
        try { payload = JSON.parse(body); } catch {
          writeJson(res, 400, { error: 'invalid JSON' });
          return;
        }
        const apiKey = typeof payload?.apiKey === 'string' ? payload.apiKey.trim() : '';
        if (!apiKey || apiKey.length > 1024 || /\s/.test(apiKey)) {
          writeErr(res, 400, invalidKey.message, invalidKey.i18n);
          return;
        }
        await verifyAndSave(apiKey, payload);
        writeJson(res, 200, { verified: true });
      } catch (error) {
        // The key and upstream error body must never be returned or logged.
        writeRouteError(res, error.i18n ? error : localizeError(error));
      }
    },
  });

  const elevenLabsKeyDisposer = registerTtsKeyRoute({
    path: '/dsh-tts-api/elevenlabs-key',
    readSavedKey: readVerifiedElevenLabsKey,
    resolveKey: resolveElevenLabsKey,
    invalidKey: hostErr('请输入有效的 ElevenLabs API 密钥。', 'host.elevenlabsKeyInvalid'),
    localizeError: elevenLabsError,
    async verifyAndSave(apiKey, payload) {
      const config = elevenLabsConfig(payload.voice, { model: payload.model });
      await requestElevenLabsAudio('Hi.', config, () => createElevenLabsClient(apiKey));
      saveVerifiedTtsKey('elevenlabs.key', apiKey);
      elevenLabsCredentialRevision += 1;
    },
  });

  const fishAudioKeyDisposer = registerTtsKeyRoute({
    path: '/dsh-tts-api/fish-audio-key',
    readSavedKey: readVerifiedFishAudioKey,
    resolveKey: resolveFishAudioKey,
    invalidKey: hostErr('请输入有效的 Fish Audio API 密钥。', 'host.fishAudioKeyInvalid'),
    localizeError: fishAudioError,
    async verifyAndSave(apiKey, payload) {
      await requestFishAudio('Hi.', fishAudioConfig({ model: payload.model }), apiKey);
      saveVerifiedTtsKey('fish-audio.key', apiKey);
    },
  });

  const fishAudioAsrKeyDisposer = registerTtsKeyRoute({
    path: '/dsh-tts-api/fish-audio-asr-key',
    readSavedKey: readVerifiedFishAudioAsrKey,
    resolveKey: resolveFishAudioAsrKey,
    invalidKey: hostErr('请输入有效的 Fish Audio API 密钥。', 'host.fishAudioKeyInvalid'),
    localizeError: error => hostErr('Fish Audio 识别密钥验证失败。', fishAudioAsrErrorCode(error)),
    async verifyAndSave(apiKey) {
      const session = openFishAudioAsr(apiKey);
      try { await session.ready; } finally { session.dispose(); }
      saveVerifiedTtsKey('fish-audio-asr.key', apiKey);
    },
  });

  const minimaxKeyDisposer = registerTtsKeyRoute({
    path: '/dsh-tts-api/minimax-key',
    readSavedKey: readVerifiedMinimaxKey,
    resolveKey: resolveMinimaxKey,
    invalidKey: hostErr('请输入有效的 MiniMax API 密钥。', 'host.minimaxKeyInvalid'),
    localizeError: () => hostErr('MiniMax 密钥验证或保存失败。', 'host.minimaxKeyFailed'),
    async verifyAndSave(apiKey) {
      if (!/^[\x21-\x7e]+$/.test(apiKey)) {
        throw hostErr('请输入有效的 MiniMax API 密钥。', 'host.minimaxKeyInvalid');
      }
      await minimaxVoices(apiKey);
      saveVerifiedTtsKey('minimax.key', apiKey);
    },
  });

  const volcengineKeyDisposer = registerTtsKeyRoute({
    path: '/dsh-tts-api/volcengine-key',
    readSavedKey: readVerifiedVolcengineKey,
    resolveKey: resolveVolcengineKey,
    invalidKey: hostErr('请输入有效的火山方舟 API Key。', 'host.volcengineAuth'),
    localizeError: () => hostErr('火山方舟密钥验证或保存失败。', 'host.volcengineKeyFailed'),
    async verifyAndSave(apiKey) {
      await requestVolcengineAudio('你好。', volcengineConfig(), apiKey);
      saveVerifiedTtsKey('volcengine-ark.key', apiKey);
    },
  });

  const volcengineAsrKeyDisposer = registerTtsKeyRoute({
    path: '/dsh-tts-api/volcengine-asr-key',
    readSavedKey: readVerifiedVolcengineAsrKey,
    resolveKey: resolveVolcengineAsrKey,
    invalidKey: hostErr('请输入有效的火山引擎识别 API Key。', 'host.volcengineAsrAuth'),
    localizeError: error => hostErr('火山引擎识别密钥验证失败。', volcengineAsrErrorCode(error)),
    async verifyAndSave(apiKey, payload) {
      const session = openVolcengineAsr(apiKey, payload.resource);
      try { await session.ready; } finally { session.dispose(); }
      saveVerifiedTtsKey('volcengine-asr.key', apiKey);
    },
  });

  const minimaxVoicesDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/minimax-voices',
    async handler(req, res) {
      if ((req.method || 'GET').toUpperCase() !== 'GET') {
        writeJson(res, 405, { error: 'method not allowed' });
        return;
      }
      try {
        writeJson(res, 200, { voices: await minimaxVoices(minimaxKey()) });
      } catch (error) {
        writeRouteError(res, error);
      }
    },
  });

  const elevenLabsVoicesDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/elevenlabs-voices',
    async handler(req, res) {
      if ((req.method || 'GET').toUpperCase() !== 'GET') {
        writeJson(res, 405, { error: 'method not allowed' });
        return;
      }
      try {
        writeJson(res, 200, { voices: await listElevenLabsVoices() });
      } catch (error) {
        writeRouteError(res, error);
      }
    }
  });

  const fishAudioVoicesDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/fish-audio-voices',
    async handler(req, res) {
      if ((req.method || 'GET').toUpperCase() !== 'GET') {
        writeJson(res, 405, { error: 'method not allowed' });
        return;
      }
      try {
        writeJson(res, 200, await fishAudioVoiceCatalog());
      } catch (error) {
        writeRouteError(res, error);
      }
    },
  });

  const fsListDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/fs-list',
    async handler(req, res) {
      try {
        const q = new URL(req.url || '', 'http://x').searchParams;
        const dir = q.get('dir') || '';
        const result = fsListDir(dir);
        if (!result.ok) {
          writeErr(res, 400, result.error, { code: 'host.fsBadDir', params: {} });
          return;
        }
        writeJson(res, 200, result);
      } catch (e) {
        writeRouteError(res, e);
      }
    }
  });
  // Generic "new folder" for the directory pickers (voice library, references).
  const fsMkdirDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/fs-mkdir',
    method: 'POST', json: true,
    async handler(req, res) {
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 8192) return writeJson(res, 413, { error: 'request too large' });
        }
        let parsed = {};
        try { parsed = JSON.parse(body); } catch (e) { /* fall through */ }
        const result = fsMkdirChild(parsed && parsed.dir, parsed && parsed.name);
        if (!result.ok) {
          writeErr(res, 400, result.error, { code: 'host.fsMkdirFail', params: {} });
          return;
        }
        writeJson(res, 200, result);
      } catch (e) {
        writeRouteError(res, e);
      }
    }
  });
  // "Open in Explorer/Finder": reveal the current picker folder on this machine.
  const fsOpenDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/fs-open',
    method: 'POST', json: true,
    async handler(req, res) {
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 8192) return writeJson(res, 413, { error: 'request too large' });
        }
        let parsed = {};
        try { parsed = JSON.parse(body); } catch (e) { /* fall through */ }
        const result = await openDirInFileManager(parsed && parsed.dir);
        if (!result.ok) {
          writeErr(res, 400, result.error, { code: 'host.fsOpenFail', params: {} });
          return;
        }
        writeJson(res, 200, result);
      } catch (e) {
        writeRouteError(res, e);
      }
    }
  });
  // Plugin data folder: path for display + "open in file manager" action.
  // Saves the user from hunting for ~/.dsh/dsh-plugin-vc by hand.
  const dataDirDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/data-dir',
    async handler(req, res) {
      try {
        ensureHomeDirs();
        writeJson(res, 200, { ok: true, dir: ttsHomeDir() });
      } catch (e) {
        writeRouteError(res, e);
      }
    }
  });
  const openDataDirDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/open-data-dir',
    method: 'POST',
    async handler(req, res) {
      try {
        ensureHomeDirs();
        const result = await openDirInFileManager(ttsHomeDir());
        if (!result.ok) {
          writeErr(res, 400, result.error, { code: 'host.fsOpenFail', params: {} });
          return;
        }
        writeJson(res, 200, result);
      } catch (e) {
        writeRouteError(res, e);
      }
    }
  });
  // Synth cache: every provider writes its audio here and the browser plays it
  // from /dsh-tts-audio/<id>. Regenerable; the UI can show size and clear it.
  const cacheInfoDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/cache-info',
    async handler(req, res) {
      try {
        writeJson(res, 200, Object.assign({ ok: true }, synthCacheInfo()));
      } catch (e) {
        writeRouteError(res, e);
      }
    }
  });
  const cacheClearDisposer = webServer.register({
    kind: 'exact',
    path: '/dsh-tts-api/cache-clear',
    method: 'POST',
    async handler(req, res) {
      try {
        writeJson(res, 200, Object.assign({ ok: true }, clearSynthCache()));
      } catch (e) {
        writeRouteError(res, e);
      }
    }
  });
  ctx.effect(() => speakDisposer, 'dsh-plugin-vc: speak route');
  ctx.effect(() => audioDisposer, 'dsh-plugin-vc: audio route');
  ctx.effect(() => nextDisposer, 'dsh-plugin-vc: chunk next route');
  ctx.effect(() => elevenLabsVoicesDisposer, 'dsh-plugin-vc: ElevenLabs voices route');
  ctx.effect(() => elevenLabsKeyDisposer, 'dsh-plugin-vc: ElevenLabs key route');
  ctx.effect(() => fishAudioVoicesDisposer, 'dsh-plugin-vc: Fish Audio voices route');
  ctx.effect(() => fishAudioKeyDisposer, 'dsh-plugin-vc: Fish Audio key route');
  ctx.effect(() => fishAudioAsrKeyDisposer, 'dsh-plugin-vc: Fish Audio ASR key route');
  ctx.effect(() => minimaxKeyDisposer, 'dsh-plugin-vc: MiniMax key route');
  ctx.effect(() => volcengineKeyDisposer, 'dsh-plugin-vc: Volcengine key route');
  ctx.effect(() => volcengineAsrKeyDisposer, 'dsh-plugin-vc: Volcengine ASR key route');
  ctx.effect(() => minimaxVoicesDisposer, 'dsh-plugin-vc: MiniMax voices route');
  ctx.effect(() => fsListDisposer, 'dsh-plugin-vc: fs list route');
  ctx.effect(() => dataDirDisposer, 'dsh-plugin-vc: data dir route');
  ctx.effect(() => openDataDirDisposer, 'dsh-plugin-vc: open data dir route');
  ctx.effect(() => cacheInfoDisposer, 'dsh-plugin-vc: cache info route');
  ctx.effect(() => cacheClearDisposer, 'dsh-plugin-vc: cache clear route');
  ctx.effect(() => fsMkdirDisposer, 'dsh-plugin-vc: fs mkdir route');
  ctx.effect(() => fsOpenDisposer, 'dsh-plugin-vc: fs open route');
}

// Test hook: expose pure helpers for unit tests without a real server.
export const __test = {
  createSlots,
  isHardEdgeWorkerError,
  splitText,
  spanParts,
  fsMkdirChild,
  fsPathCrumbs,
  synthCacheInfo,
  clearSynthCache,
  ttsHomeDir,
  configDir,
  dataDir,
  cacheDir,
  synthDir,
  ensureHomeDirs,
  adoptHomeDir,
  pruneSynthCache,
  fsListDir,
};
