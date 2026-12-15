import assert from 'node:assert/strict';
import { once } from 'node:events';
import { gunzipSync, gzipSync } from 'node:zlib';
import WebSocket, { WebSocketServer } from 'ws';
import { openVolcengineAsr, volcengineAsrErrorCode, volcengineAsrResource } from '../lib/volcengine-asr.mjs';
import { registerVoiceChatAsr } from '../lib/voice-chat-asr.mjs';

const service = new WebSocketServer({ host: '127.0.0.1', port: 0 });
const routes = new Map();
const webServer = { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } };
const writeJson = (res, code, body) => Object.assign(res, { code, body });
const sampleId = 'a'.repeat(32);
const resource = 'volc.seedasr.sauc.concurrent';
const sampleKey = 'synthetic-asr-key';
const audioFrames = [];
let clientSocket;
let requestHeaders;
let config;
let mode = 'normal';
const firstPartial = Promise.withResolvers();

function result(text, final = false) {
  const payload = gzipSync(Buffer.from(JSON.stringify({ result: { text } })));
  const header = Buffer.from([0x11, final ? 0x93 : 0x91, 0x11, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  header.writeInt32BE(final ? -3 : 2, 4);
  header.writeUInt32BE(payload.length, 8);
  return Buffer.concat([header, payload]);
}

service.on('connection', (socket, request) => {
  requestHeaders = request.headers;
  socket.on('message', data => {
    const payload = gunzipSync(data.subarray(8));
    const type = data[1] >> 4;
    assert.equal(data.readUInt32BE(4), data.length - 8);
    if (type === 1) {
      config = JSON.parse(payload.toString('utf8'));
      socket.send(result(''));
      return;
    }
    assert.equal(type, 2);
    const final = (data[1] & 15) === 2;
    audioFrames.push({ final, payload });
    if (mode === 'malformed') {
      socket.send(Buffer.from([1, 2, 3]));
    } else {
      socket.send(final ? result(mode === 'empty' ? '' : '你好，世界。', true) : result('你好'));
    }
  });
});

await once(service, 'listening');
const connect = (url, options) => {
  assert.equal(url, 'wss://openspeech.bytedance.com/api/v3/sauc/bigmodel_async');
  assert.equal(options.followRedirects, false);
  clientSocket = new WebSocket('ws://127.0.0.1:' + service.address().port, options);
  clientSocket.on('message', frame => {
    if (frame.length < 12) return;
    const body = JSON.parse(gunzipSync(frame.subarray(12)).toString());
    if (body.result.text === '你好') firstPartial.resolve();
  });
  return clientSocket;
};
const provider = {
  prepare(value) { assert.equal(volcengineAsrResource(value), resource); },
  open(value) { return openVolcengineAsr(sampleKey, value, connect); },
};
const unregister = registerVoiceChatAsr(webServer, writeJson, () => assert.fail('Unexpected ElevenLabs connection'), undefined, provider);

try {
  const route = routes.get('/dsh-tts-api/voice-chat/asr/volcengine');
  async function request(action, { id = sampleId, samples, origin = 'dsh-app://app' } = {}) {
    const params = new URLSearchParams({ action, id, resource });
    const req = {
      method: 'POST', url: route.path + '?' + params,
      headers: { origin, host: 'localhost', 'content-type': 'application/octet-stream' },
      async *[Symbol.asyncIterator]() {
        if (!samples) return;
        const buffer = Buffer.alloc(samples.length * 4);
        for (let i = 0; i < samples.length; i++) buffer.writeFloatLE(samples[i], i * 4);
        yield buffer;
      },
    };
    const res = {};
    await route.handler(req, res);
    return res;
  }
  assert.equal((await request('prepare', { origin: 'https://unrelated.example' })).code, 403);
  assert.equal((await request('prepare')).code, 200);
  assert.equal(clientSocket, undefined);
  const samples = new Float32Array(4096);
  samples.set([-1, 0, 1]);
  assert.equal((await request('feed', { samples })).code, 200);
  await firstPartial.promise;
  assert.equal(requestHeaders['x-api-key'], sampleKey);
  assert.equal(requestHeaders['x-api-resource-id'], resource);
  assert.equal(requestHeaders['x-api-sequence'], '-1');
  assert.match(requestHeaders['x-api-connect-id'], /^[0-9a-f-]{36}$/);
  assert.deepEqual(config.audio, { format: 'pcm', codec: 'raw', rate: 16000, bits: 16, channel: 1 });
  assert.equal(config.request.model_name, 'bigmodel');
  assert.equal(config.request.result_type, 'full');
  assert.deepEqual([0, 2, 4].map(offset => audioFrames[0].payload.readInt16LE(offset)), [-32768, 0, 32767]);
  assert.equal(audioFrames[0].payload.length, 6400);
  const partial = await request('feed', { samples: new Float32Array(80) });
  assert.equal(partial.body.text, '你好');
  const finish = await request('finish');
  assert.equal(finish.body.text, '你好，世界。');
  assert.equal(audioFrames.at(-1).final, true);
  assert.equal(audioFrames.at(-1).payload.length, (4096 + 80 - 3200) * 2);
  assert.equal((await request('feed', { samples })).body.text, '');

  const cancelledId = 'b'.repeat(32);
  await request('feed', { id: cancelledId, samples: new Float32Array(160) });
  const closed = once(clientSocket, 'close');
  await request('reset', { id: cancelledId });
  await closed;
  assert.equal((await request('finish', { id: cancelledId })).body.text, '');

  mode = 'empty';
  const emptyId = 'd'.repeat(32);
  assert.equal((await request('feed', { id: emptyId, samples })).code, 200);
  assert.equal((await request('finish', { id: emptyId })).body.text, '');

  mode = 'malformed';
  const malformedId = 'c'.repeat(32);
  await request('feed', { id: malformedId, samples });
  const failure = await request('finish', { id: malformedId });
  assert.equal(failure.body.i18n.code, 'host.volcengineAsrProtocol');
  assert.throws(() => openVolcengineAsr('无效', resource, connect), error => volcengineAsrErrorCode(error) === 'host.volcengineAsrAuth');
  assert.throws(() => volcengineAsrResource('unknown'), error => volcengineAsrErrorCode(error) === 'host.volcengineAsrResource');
  console.log('PASS  Volcengine ASR authentication headers, gzip protocol, PCM, partial and final transcripts, cancellation and malformed responses');
} finally {
  unregister();
  for (const socket of service.clients) socket.terminate();
  await new Promise(resolve => service.close(resolve));
}
