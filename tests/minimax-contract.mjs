import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const home = mkdtempSync(path.join(tmpdir(), 'dsh-minimax-test-'));
process.env.DSH_TTS_HOME = home;
delete process.env.MINIMAX_API_KEY;
const originalFetch = globalThis.fetch;
const calls = [];
const systemVoice = 'Chinese (Mandarin)_Reliable_Executive';
const sample = Buffer.from([0x49, 0x44, 0x33, 0x04]);
let speechError = 0;
let audioHex = sample.toString('hex');
let voiceConnectionFailures = 0;
let speechConnectionFailure = false;
let delayedSpeech;
globalThis.fetch = async (url, options) => {
  const endpoint = new URL(url);
  assert.equal(endpoint.origin, 'https://api.minimax.cn');
  assert.equal(options.method, 'POST');
  assert.equal(options.redirect, 'error');
  assert.equal(options.headers['Content-Type'], 'application/json');
  const key = options.headers.Authorization.replace(/^Bearer /, '');
  const payload = JSON.parse(options.body);
  calls.push({ path: endpoint.pathname, key, payload });
  const base_resp = { status_code: key === 'bad-key' ? 1004 : endpoint.pathname.endsWith('/t2a_v2') ? speechError : 0,
    status_msg: 'Account detail for ' + key };
  if (endpoint.pathname === '/v1/get_voice') {
    assert.deepEqual(payload, { voice_type: 'all' });
    if (voiceConnectionFailures > 0) {
      voiceConnectionFailures -= 1;
      throw new DOMException('Private connection detail', 'TimeoutError');
    }
    return Response.json({ base_resp,
      system_voice: [{ voice_id: systemVoice, voice_name: 'Reliable executive' }],
      voice_cloning: [{ voice_id: 'existing-clone' }],
      voice_generation: [{ voice_id: 'generated-voice', voice_name: 'Generated' }],
    });
  }
  assert.equal(endpoint.pathname, '/v1/t2a_v2');
  if (speechConnectionFailure) throw new TypeError('Private connection detail');
  if (delayedSpeech) {
    const { started, release } = delayedSpeech;
    started.resolve(options.signal);
    const onAbort = () => release.reject(options.signal.reason);
    options.signal.addEventListener('abort', onAbort, { once: true });
    try {
      await release.promise;
    } finally {
      options.signal.removeEventListener('abort', onAbort);
    }
  }
  return Response.json({ base_resp, data: { audio: audioHex } });
};

try {
  const { apply } = await import('../lib/index.mjs');
  const routes = new Map();
  const webServer = { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } };
  apply({ get: name => name === 'webServer' ? webServer : undefined, effect: fn => fn(), on: () => () => {} });
  const request = async (route, payload, url = route, method = payload === undefined ? 'GET' : 'POST') => {
    const req = { url, method, headers: { host: 'localhost', 'content-type': 'application/json' }, socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() { if (payload !== undefined) yield JSON.stringify(payload); } };
    const res = { writeHead(code, headers) { this.code = code; this.headers = headers; }, end(body) { this.body = body; } };
    await routes.get(route).handler(req, res);
    return res;
  };
  const speak = payload => request('/dsh-tts-api/speak', { provider: 'minimax', ...payload });
  const body = res => JSON.parse(res.body);
  const keyRoute = '/dsh-tts-api/minimax-key';
  const voiceRoute = '/dsh-tts-api/minimax-voices';
  assert.deepEqual(body(await request(keyRoute)), { configured: false, verified: false });
  assert.equal(body(await speak({ text: 'Hello' })).i18n.code, 'host.minimaxNoKey');
  assert.equal(calls.length, 0);

  const invalid = await request(keyRoute, { apiKey: 'bad-key' });
  assert.equal(body(invalid).i18n.code, 'host.minimaxAuth');
  assert.doesNotMatch(invalid.body, /bad-key|Account detail/);
  assert.equal(calls.length, 1);
  assert.equal(body(await request(keyRoute, { apiKey: '无效密钥' })).i18n.code, 'host.minimaxKeyInvalid');
  assert.equal(calls.length, 1);
  assert.deepEqual(body(await request(keyRoute)), { configured: false, verified: false });
  voiceConnectionFailures = 1;
  assert.deepEqual(body(await request(keyRoute, { apiKey: 'key-one' })), { verified: true });
  assert.equal(calls.filter(call => call.key === 'key-one').length, 2);
  const keyFile = path.join(home, 'config', 'minimax.key');
  assert.equal(readFileSync(keyFile, 'utf8'), 'key-one\n');
  if (process.platform !== 'win32') assert.equal(statSync(keyFile).mode & 0o777, 0o600);
  assert.deepEqual(body(await request(keyRoute)), { configured: true, verified: true });
  voiceConnectionFailures = 2;
  const unavailable = await request(keyRoute, { apiKey: 'temporary-key' });
  assert.equal(body(unavailable).i18n.code, 'host.minimaxTimeout');
  assert.doesNotMatch(unavailable.body, /temporary-key|Private connection detail/);
  assert.equal(calls.filter(call => call.key === 'temporary-key').length, 2);
  assert.equal(readFileSync(keyFile, 'utf8'), 'key-one\n');
  assert.deepEqual(body(await request(voiceRoute)).voices, [
    { id: systemVoice, name: 'Reliable executive', category: 'system' },
    { id: 'existing-clone', name: 'existing-clone', category: 'account' },
    { id: 'generated-voice', name: 'Generated', category: 'account' },
  ]);
  assert.ok(calls.every(call => call.path === '/v1/get_voice'));

  const input = { text: 'Hello MiniMax.', custom: { voice: systemVoice, model: 'speech-2.8-hd', speed: 1.2, volume: 1.5, pitch: -2 } };
  const first = await speak(input);
  assert.equal(first.code, 200);
  assert.deepEqual(calls.at(-1).payload, {
    text: input.text, model: 'speech-2.8-hd', stream: false, output_format: 'hex',
    voice_setting: { voice_id: systemVoice, speed: 1.2, vol: 1.5, pitch: -2 },
    audio_setting: { format: 'mp3', sample_rate: 32000, bitrate: 128000, channel: 1 },
  });
  const audio = await request('/dsh-tts-audio', undefined, body(first).url);
  assert.equal(audio.headers['Content-Type'], 'audio/mpeg');
  assert.deepEqual(audio.body, sample);
  assert.equal(body(await speak(input)).cached, true);
  await request(keyRoute, { apiKey: 'key-two' });
  assert.notEqual(body(await speak(input)).url, body(first).url);
  assert.equal(calls.at(-1).key, 'key-two');

  const long = await speak({ text: 'MiniMax synthesizes each passage in order. '.repeat(24) });
  assert.equal(long.code, 200);
  assert.ok(body(long).jobId && body(long).total > 1);
  assert.equal(calls.at(-1).payload.voice_setting.voice_id, 'male-qn-qingse');
  const next = await request('/dsh-tts-api/chunk-next', undefined, '/dsh-tts-api/chunk-next?job=' + body(long).jobId, 'POST');
  assert.ok(body(next).url);
  assert.ok(body(long).total > 2);
  const chunkRoute = '/dsh-tts-api/chunk-next';
  const chunkUrl = chunkRoute + '?job=' + body(long).jobId;
  const beforeCancel = calls.length;
  delayedSpeech = { started: Promise.withResolvers(), release: Promise.withResolvers() };
  const pending = request(chunkRoute, undefined, chunkUrl, 'POST');
  try {
    const signal = await Promise.race([delayedSpeech.started.promise, pending]);
    assert.equal(body(await request(chunkRoute, undefined, chunkUrl + '&cancel=1', 'POST')).cancelled, true);
    assert.equal(signal.aborted, true);
    assert.deepEqual(body(await pending), { done: true });
    assert.equal(body(await request(chunkRoute, undefined, chunkUrl, 'POST')).gone, true);
    assert.equal(calls.length, beforeCancel + 1);
  } finally {
    delayedSpeech.release.resolve();
    delayedSpeech = undefined;
    await pending;
  }
  console.log('PASS  Cancelling a MiniMax job aborts its in-flight provider request and prevents another chunk');
  speechError = 1008;
  const triesBefore = calls.length;
  const failed = await speak({ text: 'Another paid synthesis should only be attempted once. '.repeat(18) });
  assert.equal(body(failed).i18n.code, 'host.minimaxQuota');
  assert.doesNotMatch(failed.body, /key-two|Account detail/);
  assert.equal(calls.length, triesBefore + 1);
  speechError = 0;
  audioHex = '494443z0';
  assert.equal(body(await speak({ text: 'Malformed audio' })).i18n.code, 'host.minimaxNoAudio');
  speechConnectionFailure = true;
  const beforeDisconnect = calls.length;
  assert.equal(body(await speak({ text: 'Interrupted audio' })).i18n.code, 'host.minimaxNetwork');
  assert.equal(calls.length, beforeDisconnect + 1);
  console.log('PASS  MiniMax key verification, voice catalog, MP3 playback, account cache, chunking and sanitized errors');
} finally {
  globalThis.fetch = originalFetch;
  rmSync(home, { recursive: true, force: true });
}
