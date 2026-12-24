import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { FishAudioClient } from 'fish-audio';
import { WebSocketServer } from 'ws';
import { openFishAudioAsr } from '../lib/fish-audio-asr.mjs';
import { registerVoiceChatAsr } from '../lib/voice-chat-asr.mjs';

const require = createRequire(import.meta.url);
const { encode, decode } = createRequire(require.resolve('fish-audio'))('@msgpack/msgpack');
const model = 'transcribe-stream-2';
const key = 'synthetic-fish-asr-key';
const connections = [];
let refusal = 0;
let abortBeforeEnd = false;
const server = new WebSocketServer({
  host: '127.0.0.1', port: 0,
  verifyClient(_info, done) { done(!refusal, refusal, 'upstream detail ' + key); },
});
server.on('connection', (socket, request) => {
  const connection = { request, frames: [], closed: once(socket, 'close') };
  connections.push(connection);
  const send = event => socket.send(encode(event));
  socket.on('message', (data, binary) => {
    assert.equal(binary, true);
    const message = decode(data);
    connection.frames.push(message);
    if (message.type === 'config') send({ type: 'session_started', config: { model } });
    if (message.type === 'audio') {
      send({ type: 'draft', turn_index: 0, text: '你' });
      send({ type: 'draft', turn_index: 0, text: '你好' });
    }
    if (message.type === 'audio_done') {
      send({ type: 'committed', turn_index: 0, text: '你好。', user_turn: true });
      send({ type: 'committed', turn_index: 1, text: '背景声音', user_turn: false });
      if (!abortBeforeEnd) send({ type: 'session_done', stats: { turns: 2 } });
      socket.close(1000);
    }
  });
});

await once(server, 'listening');
const client = new FishAudioClient({ apiKey: key, baseUrl: 'http://127.0.0.1:' + server.address().port });
const routes = new Map();
const webServer = { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } };
let preparations = 0;
const dispose = registerVoiceChatAsr(webServer, (res, code, body) => Object.assign(res, { code, body }), () => {
  assert.fail('Fish Audio must not use ElevenLabs');
}, undefined, undefined, {
  prepare() { preparations++; },
  open() { return openFishAudioAsr(key, client); },
});

const path = '/dsh-tts-api/voice-chat/asr/fish-audio';
function request(action, id = 'a'.repeat(32), pcm, origin) {
  const req = {
    method: 'POST', url: path + '?' + new URLSearchParams({ action, id }),
    headers: { host: 'localhost', origin, 'content-type': 'application/octet-stream' },
    async *[Symbol.asyncIterator]() { if (pcm) yield pcm; },
  };
  const res = {};
  return Promise.resolve(routes.get(path).handler(req, res)).then(() => res);
}
const pcm = Buffer.alloc(641 * 4);
pcm.writeFloatLE(-1, 0);
pcm.writeFloatLE(1, 4);

try {
  assert.equal((await request('prepare', undefined, undefined, 'https://foreign.invalid')).code, 403);
  assert.equal((await request('prepare')).code, 200);
  assert.equal(preparations, 1);
  assert.equal(connections.length, 0, 'prepare must not open a billable stream');

  assert.equal((await request('feed', undefined, pcm)).code, 200);
  const first = connections[0];
  assert.equal(first.request.headers.authorization, 'Bearer ' + key);
  assert.equal(first.request.headers.model, model);
  assert.equal(first.request.url, '/v1/asr/realtime');
  assert.deepEqual(first.frames[0], {
    type: 'config', audio: { format: 'pcm_s16le', sample_rate: 16000, channels: 1 },
    turn_detection: { mode: 'manual' }, results: { tag_audio_events: false, drafts: true, diarize: false },
  });

  // Drafts are delivered asynchronously; the next microphone frame polls the latest text.
  let partial;
  const deadline = Date.now() + 2000;
  do {
    await delay(10);
    partial = (await request('feed', undefined, Buffer.alloc(4))).body.text;
  } while (!partial && Date.now() < deadline);
  assert.equal(partial, '你好');
  assert.deepEqual((await request('finish')).body, { text: '你好。' });
  await first.closed;
  assert.equal(first.frames[1].data.length, 1280);
  assert.equal(first.frames[2].data.length, 2);
  const firstFrame = Buffer.from(first.frames[1].data);
  assert.equal(firstFrame.readInt16LE(0), -32768);
  assert.equal(firstFrame.readInt16LE(2), 32767);
  assert.deepEqual(first.frames.at(-1), { type: 'audio_done' });

  const cancelled = 'b'.repeat(32);
  assert.equal((await request('feed', cancelled, pcm)).code, 200);
  assert.equal((await request('reset', cancelled)).code, 200);
  await connections[1].closed;
  assert.equal(connections[1].frames.some(frame => frame.type === 'audio_done'), false);
  await request('feed', cancelled, pcm);
  assert.equal(connections.length, 2, 'cancelled sessions must not reopen');

  refusal = 403;
  const denied = await request('feed', 'c'.repeat(32), pcm);
  assert.equal(denied.code, 502);
  assert.equal(denied.body.i18n.code, 'host.fishAudioAsrAuth');
  assert.doesNotMatch(JSON.stringify(denied.body), new RegExp(key));

  refusal = 0;
  abortBeforeEnd = true;
  const interrupted = 'd'.repeat(32);
  assert.equal((await request('feed', interrupted, pcm)).code, 200);
  const unfinished = await request('finish', interrupted);
  assert.equal(unfinished.code, 502);
  assert.equal(unfinished.body.i18n.code, 'host.fishAudioAsrConnection');

  console.log('PASS  Fish Audio ASR route, SDK handshake, PCM frames, revised drafts, final commits, cancellation and sanitized errors');
} finally {
  dispose();
  for (const socket of server.clients) socket.terminate();
  await new Promise(resolve => server.close(resolve));
}
