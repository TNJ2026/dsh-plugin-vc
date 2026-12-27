import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Worker } from 'node:worker_threads';

const modelBase = 'https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30/resolve/a65c41b60ff6b0a4da38b0e64eabf038861c2318/';
const modelFiles = [
  ['encoder.int8.onnx', 161141793, '5ac51e27981bb4dab01bb9be4958453ba50c3b61c063ddda0eab23fd3671aa4f'],
  ['decoder.onnx', 5165083, '06522ad63cec0fdf6809f4e1db9bb4f7d710c34582e3b35db62ac60eccafac7e'],
  ['joiner.int8.onnx', 1033416, 'b34584dc6f561089e1d747fedebb3765f2caa72c927ef54d7ca55e5ae40a814b'],
  ['tokens.txt', 20628, '6193c7ea1c96d0d9a1e9652789b40d13a8a913b434a5451e93158f5a09fd6652'],
];
const require = createRequire(import.meta.url);

function failure(code = 'ZIPFORMER_RUNTIME') {
  return Object.assign(new Error('Local Zipformer2 recognition failed'), { code });
}

// Abort a download only when no bytes arrive for this long, so slow links can
// still finish a 161 MB file.
const downloadIdleMs = 60_000;

async function hashFile(file, hash, signal) {
  for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
  return hash;
}

// A verified file gets a small marker so later process starts skip re-hashing
// it unless its size or mtime changes.
async function verifiedBefore(file, marker, size, digest) {
  const info = await stat(file).catch(() => null);
  if (info?.size !== size) return { info, ok: false };
  const saved = await readFile(marker, 'utf8').then(JSON.parse).catch(() => null);
  return { info, ok: saved?.size === size && saved?.mtimeMs === info.mtimeMs && saved?.digest === digest };
}

async function writeMarker(file, marker, size, digest) {
  const { mtimeMs } = await stat(file);
  await writeFile(marker, JSON.stringify({ size, mtimeMs, digest })).catch(() => {});
}

// Older versions used random temp names that a killed process left behind.
async function removeStaleParts(directory) {
  for (const name of await readdir(directory).catch(() => [])) {
    if (/\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.part$/i.test(name)) {
      await rm(path.join(directory, name), { force: true });
    }
  }
}

// Desktop and CLI hosts can share a model directory. Hold the lock through
// validation and publication so a waiter sees the winner's verified file.
// The lock heartbeat lets a later process recover after a hard exit.
async function ensureModelFile(directory, spec, signal) {
  const file = path.join(directory, spec[0]);
  const lost = new AbortController();
  let release;
  while (!release) {
    signal.throwIfAborted();
    try {
      // Loaded on first use: proper-lockfile's dependencies patch fs.close and
      // add process signal listeners, which the host should only get when
      // Zipformer2 is actually in use.
      const { default: lockfile } = await import('proper-lockfile');
      release = await lockfile.lock(file, {
        realpath: false, stale: 120_000, update: 10_000,
        onCompromised: error => lost.abort(error),
      });
    } catch (error) {
      if (error.code !== 'ELOCKED') throw error;
      // A failed unlock can leave a lock beside an already published model.
      // Only reuse a verified final file. All writes still require ownership.
      const [, size, digest] = spec;
      if ((await verifiedBefore(file, file + '.verified', size, digest)).ok) return;
      await delay(250, undefined, { signal });
    }
  }
  try {
    const active = AbortSignal.any([signal, lost.signal]);
    active.throwIfAborted();
    await ensureLockedFile(directory, spec, active);
  } finally {
    // Preserve the download result and keep local paths out of host logs.
    if (!lost.signal.aborted) {
      try { await release(); }
      catch (error) {
        if (error?.code !== 'ENOENT') {
          console.warn('[dsh-plugin-vc] Zipformer2 lock release failed', spec[0], error?.code || 'UNKNOWN');
        }
      }
    }
  }
}

async function ensureLockedFile(directory, [name, size, digest], signal) {
  const file = path.join(directory, name);
  const marker = file + '.verified';
  const before = await verifiedBefore(file, marker, size, digest);
  if (before.ok) return;
  if (before.info?.size === size) {
    if ((await hashFile(file, createHash('sha256'), signal)).digest('hex') === digest) {
      await writeMarker(file, marker, size, digest);
      return;
    }
  }
  await rm(marker, { force: true });
  // A fixed temp name lets an interrupted download resume with a Range request.
  const temp = file + '.part';
  let offset = (await stat(temp).catch(() => null))?.size || 0;
  if (offset > size) {
    await rm(temp, { force: true });
    offset = 0;
  }
  const idle = new AbortController();
  let idleTimer;
  const touch = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => idle.abort(failure('ZIPFORMER_MODEL')), downloadIdleMs);
    idleTimer.unref?.();
  };
  const downloadSignal = AbortSignal.any([signal, idle.signal]);
  let complete = false;
  try {
    touch();
    const headers = offset > 0 && offset < size ? { Range: `bytes=${offset}-` } : {};
    const response = await fetch(modelBase + name, { signal: downloadSignal, headers });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw failure('ZIPFORMER_MODEL');
    }
    const resumed = response.status === 206 && offset > 0 && offset < size;
    if (!resumed) offset = 0;
    let bytes = offset;
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        touch();
        bytes += chunk.length;
        if (bytes > size) throw failure('ZIPFORMER_MODEL');
        yield chunk;
      }
    }, createWriteStream(temp, { flags: resumed ? 'a' : 'w' }), { signal: downloadSignal });
    if (bytes !== size) throw failure('ZIPFORMER_MODEL');
    complete = true;
    // Verify the bytes actually committed to disk, including the resumed prefix.
    clearTimeout(idleTimer);
    const hash = await hashFile(temp, createHash('sha256'), signal);
    if (hash.digest('hex') !== digest) throw failure('ZIPFORMER_MODEL');
    signal.throwIfAborted();
    await rename(temp, file);
    await writeMarker(file, marker, size, digest);
  } catch (error) {
    // Keep a partial file for the next attempt; drop a complete but corrupt one.
    if (complete) await rm(temp, { force: true });
    throw error;
  } finally {
    clearTimeout(idleTimer);
  }
}

export function createZipformerAsr(modelDir) {
  const lifetime = new AbortController();
  let ready;
  let worker;
  let sequence = 0;

  function connect() {
    const thread = new Worker(new URL('./zipformer-worker.mjs', import.meta.url), {
      workerData: modelDir, execArgv: [],
    });
    worker = thread;
    const pending = new Map();
    const disconnect = () => {
      if (worker === thread) { worker = undefined; ready = undefined; }
      for (const request of pending.values()) {
        clearTimeout(request.timer);
        request.reject(failure());
      }
      pending.clear();
    };
    thread.on('error', disconnect);
    thread.on('exit', disconnect);
    thread.on('message', ({ requestId, text, error, message }) => {
      const request = pending.get(requestId);
      if (!request) return;
      pending.delete(requestId);
      clearTimeout(request.timer);
      if (error) {
        if (message) console.warn('[dsh-plugin-vc] Zipformer2 worker:', message);
        request.reject(failure());
      } else request.resolve(text);
    });
    const request = (action, id, samples) => new Promise((resolve, reject) => {
      if (thread !== worker) { reject(failure()); return; }
      const requestId = ++sequence;
      const timer = setTimeout(() => {
        disconnect();
        void thread.terminate();
      }, 30_000);
      timer.unref();
      pending.set(requestId, { resolve, reject, timer });
      try { thread.postMessage({ requestId, action, id, samples }, samples ? [samples.buffer] : []); }
      catch {
        pending.delete(requestId);
        clearTimeout(timer);
        reject(failure());
      }
    });
    return { thread, request };
  }

  async function load() {
    try { require.resolve('sherpa-onnx-node'); }
    catch { throw failure(); }
    // require.resolve only finds the JS wrapper. Load the native addon in the
    // worker before downloading 167 MB it might not be able to use.
    const { thread, request } = connect();
    try {
      await request('probe');
      try {
        await mkdir(modelDir, { recursive: true });
        await removeStaleParts(modelDir);
        for (const file of modelFiles) await ensureModelFile(modelDir, file, lifetime.signal);
      } catch { throw failure('ZIPFORMER_MODEL'); }
      lifetime.signal.throwIfAborted();
      await request('prepare');
    } catch (error) { await thread.terminate(); throw error; }
    return request;
  }

  function prepare() {
    lifetime.signal.throwIfAborted();
    if (!ready) {
      const attempt = load();
      ready = attempt;
      void attempt.catch(() => { if (ready === attempt) ready = undefined; });
    }
    return ready;
  }

  return {
    async prepare() { await prepare(); },
    open(id) {
      const connection = prepare();
      return {
        async feed(samples) { return (await connection)('feed', id, samples); },
        async finish() { return (await connection)('finish', id); },
        dispose() { void connection.then(request => request('reset', id)).catch(() => {}); },
      };
    },
    dispose() {
      lifetime.abort();
      if (worker) void worker.terminate();
    },
  };
}

// Test hook: the model download without a real network or worker.
export const __test = { ensureModelFile, removeStaleParts };
