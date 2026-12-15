import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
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

async function ensureModelFile(directory, [name, size, digest], signal) {
  const file = path.join(directory, name);
  if ((await stat(file).catch(() => null))?.size === size) {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
    if (hash.digest('hex') === digest) return;
  }
  const downloadSignal = AbortSignal.any([signal, AbortSignal.timeout(10 * 60_000)]);
  const response = await fetch(modelBase + name, { signal: downloadSignal });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw failure('ZIPFORMER_MODEL');
  }
  const temp = file + '.' + randomUUID() + '.part';
  try {
    const hash = createHash('sha256');
    let bytes = 0;
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        bytes += chunk.length;
        if (bytes > size) throw failure('ZIPFORMER_MODEL');
        hash.update(chunk);
        yield chunk;
      }
    }, createWriteStream(temp, { flags: 'wx' }), { signal: downloadSignal });
    if (bytes !== size || hash.digest('hex') !== digest) throw failure('ZIPFORMER_MODEL');
    signal.throwIfAborted();
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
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
    thread.on('message', ({ requestId, text, error }) => {
      const request = pending.get(requestId);
      if (!request) return;
      pending.delete(requestId);
      clearTimeout(request.timer);
      if (error) request.reject(failure());
      else request.resolve(text);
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
    try {
      await mkdir(modelDir, { recursive: true });
      for (const file of modelFiles) await ensureModelFile(modelDir, file, lifetime.signal);
    } catch { throw failure('ZIPFORMER_MODEL'); }
    lifetime.signal.throwIfAborted();
    const { thread, request } = connect();
    try { await request('prepare'); }
    catch (error) { await thread.terminate(); throw error; }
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
