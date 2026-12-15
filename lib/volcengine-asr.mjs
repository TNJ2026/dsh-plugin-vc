import { randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import WebSocket from 'ws';

const ENDPOINT = 'wss://openspeech.bytedance.com/api/v3/sauc/bigmodel_async';
const DEFAULT_RESOURCE = 'volc.seedasr.sauc.duration';
const RESOURCES = new Set([DEFAULT_RESOURCE, 'volc.seedasr.sauc.concurrent']);
const TIMEOUT_MS = 10_000;
const MAX_FRAME_BYTES = 1024 * 1024;
const PACKET_BYTES = 16000 * 2 / 5;

function asrError(code) {
  return Object.assign(new Error('Volcengine speech recognition failed'), { code: 'VOLCENGINE_ASR_' + code });
}

export function volcengineAsrErrorCode(error) {
  const codes = {
    VOLCENGINE_ASR_RESOURCE: 'host.volcengineAsrResource',
    VOLCENGINE_ASR_AUTH: 'host.volcengineAsrAuth',
    VOLCENGINE_ASR_QUOTA: 'host.volcengineAsrQuota',
    VOLCENGINE_ASR_BUSY: 'host.volcengineAsrBusy',
    VOLCENGINE_ASR_TIMEOUT: 'host.volcengineAsrTimeout',
    VOLCENGINE_ASR_PROTOCOL: 'host.volcengineAsrProtocol',
    VOLCENGINE_ASR_SERVICE: 'host.volcengineAsrService',
  };
  return codes[error?.code] || 'host.volcengineAsrConnection';
}

export function volcengineAsrResource(value) {
  const resource = value ?? DEFAULT_RESOURCE;
  if (!RESOURCES.has(resource)) throw asrError('RESOURCE');
  return resource;
}

function encodeFrame(type, flags, serialization, payload) {
  const gzip = gzipSync(payload);
  const header = Buffer.from([0x11, (type << 4) | flags, (serialization << 4) | 1, 0, 0, 0, 0, 0]);
  header.writeUInt32BE(gzip.length, 4);
  return Buffer.concat([header, gzip]);
}

function decodeFrame(frame) {
  if (!Buffer.isBuffer(frame) || frame.length < 8 || frame[0] >> 4 !== 1) throw asrError('PROTOCOL');
  let offset = (frame[0] & 15) * 4;
  const type = frame[1] >> 4;
  const flags = frame[1] & 15;
  if (offset < 4 || ![9, 15].includes(type) || flags > 3) throw asrError('PROTOCOL');
  const hasSequence = type === 9 && Boolean(flags & 1);
  if (frame.length < offset + (type === 15 || hasSequence ? 8 : 4)) throw asrError('PROTOCOL');
  if (type === 15) {
    const code = frame.readUInt32BE(offset);
    if (code === 55000031) throw asrError('BUSY');
    if (code === 45000081) throw asrError('TIMEOUT');
    throw asrError('SERVICE');
  }
  if (hasSequence) offset += 4;
  const size = frame.readUInt32BE(offset);
  offset += 4;
  const compression = frame[2] & 15;
  if (size !== frame.length - offset || frame[2] >> 4 !== 1 || compression > 1) throw asrError('PROTOCOL');
  const payload = frame.subarray(offset);
  const data = JSON.parse((compression ? gunzipSync(payload, { maxOutputLength: MAX_FRAME_BYTES }) : payload).toString('utf8'));
  return { text: typeof data?.result?.text === 'string' ? data.result.text : undefined, final: Boolean(flags & 2) };
}

function handshakeError(status) {
  if (status === 401 || status === 403) return asrError('AUTH');
  if (status === 402) return asrError('QUOTA');
  if (status === 429) return asrError('BUSY');
  return asrError('CONNECTION');
}

export function openVolcengineAsr(apiKey, resource, connect = (url, options) => new WebSocket(url, options)) {
  if (!/^[\x21-\x7e]{1,1024}$/.test(apiKey || '')) throw asrError('AUTH');
  const id = randomUUID();
  const socket = connect(ENDPOINT, {
    headers: {
      'X-Api-Key': apiKey,
      'X-Api-Resource-Id': volcengineAsrResource(resource),
      'X-Api-Connect-Id': id,
      'X-Api-Request-Id': id,
      'X-Api-Sequence': '-1',
    },
    handshakeTimeout: TIMEOUT_MS,
    maxPayload: MAX_FRAME_BYTES,
    followRedirects: false,
  });
  const ready = Promise.withResolvers();
  ready.promise.catch(() => {});
  let final;
  let error;
  let text = '';
  let pending = Buffer.alloc(0);
  let feedTail = Promise.resolve();
  let timer;

  function dispose(reason = asrError('CONNECTION')) {
    if (error) return;
    error = reason;
    clearTimeout(timer);
    ready.reject(error);
    final?.reject(error);
    pending = Buffer.alloc(0);
    if (socket.readyState === WebSocket.OPEN) socket.close();
    else if (socket.readyState === WebSocket.CONNECTING) socket.terminate();
  }

  function waitForReply() {
    clearTimeout(timer);
    timer = setTimeout(() => dispose(asrError('TIMEOUT')), TIMEOUT_MS);
    timer.unref();
  }

  async function send(frame) {
    if (error) throw error;
    await new Promise((resolve, reject) => socket.send(frame, failure => failure ? reject(asrError('CONNECTION')) : resolve()));
  }

  waitForReply();
  socket.on('error', () => dispose());
  socket.on('close', () => dispose());
  socket.on('unexpected-response', (_request, response) => {
    dispose(handshakeError(response.statusCode));
    response.destroy();
  });
  socket.once('open', () => {
    const config = {
      user: { uid: 'dsh-plugin-vc' },
      audio: { format: 'pcm', codec: 'raw', rate: 16000, bits: 16, channel: 1 },
      request: { model_name: 'bigmodel', enable_itn: true, enable_punc: true, enable_nonstream: true, result_type: 'full' },
    };
    void send(encodeFrame(1, 0, 1, Buffer.from(JSON.stringify(config)))).catch(dispose);
  });
  socket.on('message', (frame, binary) => {
    if (error) return;
    try {
      if (!binary) throw asrError('PROTOCOL');
      const result = decodeFrame(frame);
      if (result.text !== undefined) text = result.text;
      if (result.final) {
        if (!final) throw asrError('PROTOCOL');
        clearTimeout(timer);
        final.resolve(text);
      } else if (!final) {
        clearTimeout(timer);
        ready.resolve();
      }
    } catch (failure) {
      dispose(String(failure?.code).startsWith('VOLCENGINE_ASR_') ? failure : asrError('PROTOCOL'));
    }
  });

  async function feed(samples, cancelled) {
    await ready.promise;
    if (error) throw error;
    if (final || cancelled()) return '';
    const pcm = Buffer.allocUnsafe(samples.length * 2);
    for (let i = 0; i < samples.length; i++) {
      const value = samples[i];
      pcm.writeInt16LE(Math.round(value * (value < 0 ? 32768 : 32767)), i * 2);
    }
    pending = Buffer.concat([pending, pcm]);
    // Keep a packet for the last, terminal audio frame.
    while (pending.length > PACKET_BYTES && !cancelled()) {
      const frame = encodeFrame(2, 0, 0, pending.subarray(0, PACKET_BYTES));
      pending = pending.subarray(PACKET_BYTES);
      await send(frame);
    }
    return text;
  }

  return {
    ready: ready.promise,
    feed(samples, cancelled) {
      feedTail = feedTail.then(() => feed(samples, cancelled));
      return feedTail;
    },
    async finish() {
      await feedTail;
      await ready.promise;
      if (error) throw error;
      if (final) return final.promise;
      final = Promise.withResolvers();
      final.promise.catch(() => {});
      waitForReply();
      try { await send(encodeFrame(2, 2, 0, pending)); } catch (failure) { dispose(failure); }
      return final.promise;
    },
    dispose,
  };
}
