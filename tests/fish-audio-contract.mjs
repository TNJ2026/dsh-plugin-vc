import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';

const require = createRequire(import.meta.url);
const sdkRequire = createRequire(require.resolve('fish-audio'));
const { decode } = sdkRequire('@msgpack/msgpack');
const home = mkdtempSync(path.join(tmpdir(), 'dsh-fish-audio-test-'));
process.env.DSH_TTS_HOME = home;
delete process.env.FISH_API_KEY;
delete process.env.FISH_AUDIO_ASR_API_KEY;

const key = 'synthetic-fish-token';
const voice = 'f'.repeat(32);
const secondVoice = 'a'.repeat(32);
const mandarinVoice = 'c'.repeat(32);
const globalVoice = 'e'.repeat(32);
const mp3 = Buffer.from([0x49, 0x44, 0x33, 0x04]);
const conversions = [];
const pages = [];
const publicLanguages = [];
const originalFetch = globalThis.fetch;
let writeStatus = 200;
let submittedKey = '';
let accountCatalog = 'full';

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  assert.equal(url.origin, 'https://api.fish.audio');
  if (url.pathname === '/model' && url.searchParams.get('self') === 'false') {
    assert.equal(request.method, 'GET');
    assert.equal(request.headers.get('authorization'), null);
    assert.equal(url.searchParams.get('sort_by'), 'task_count');
    assert.equal(url.searchParams.get('page_size'), '30');
    assert.equal(url.searchParams.get('page_number'), '1');
    const language = url.searchParams.get('language');
    publicLanguages.push(language);
    const publicVoice = (id, title) => ({ _id: id, title, type: 'tts', state: 'trained', visibility: 'public' });
    const items = language === 'zh'
      ? [
          publicVoice(mandarinVoice, 'Mandarin voice'),
          publicVoice(voice, 'My public voice'),
          { ...publicVoice('b'.repeat(32), 'Hidden'), visibility: 'private' },
        ]
      : [publicVoice(globalVoice, 'Global voice'), publicVoice(mandarinVoice, 'Mandarin voice')];
    return Response.json({ total: 1000, items });
  }
  assert.equal(request.headers.get('authorization'), 'Bearer ' + (submittedKey || process.env.FISH_API_KEY));
  if (url.pathname === '/model') {
    assert.equal(request.method, 'GET');
    assert.equal(url.searchParams.get('self'), 'true');
    assert.equal(url.searchParams.get('page_size'), '50');
    const page = url.searchParams.get('page_number');
    pages.push(page);
    if (accountCatalog === 'forbidden') return Response.json({}, { status: 403 });
    if (accountCatalog === 'empty') return Response.json({ items: [], total: 0 });
    return Response.json({
      total: 51,
      items: page === '1' ? [
        { _id: voice, title: 'My voice', type: 'tts', state: 'trained', description: 'private description' },
        { _id: 'b'.repeat(32), title: 'Training', type: 'tts', state: 'training' },
      ] : [{ _id: secondVoice, title: 'Another voice', type: 'tts', state: 'trained' }],
    });
  }
  assert.equal(url.pathname, '/v1/tts');
  assert.equal(request.method, 'POST');
  assert.equal(request.headers.get('content-type'), 'application/msgpack');
  conversions.push({
    model: request.headers.get('model'),
    request: decode(new Uint8Array(await request.arrayBuffer())),
  });
  if (writeStatus === 204) return new Response();
  if (writeStatus !== 200) {
    return Response.json({ detail: 'Private upstream error with ' + key }, { status: writeStatus });
  }
  return new Response(mp3, { headers: { 'Content-Type': 'audio/mpeg' } });
};

const routes = new Map();
const webServer = { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } };
async function request(route, { url = route, method = 'GET', payload } = {}) {
  const req = {
    url, method,
    headers: { host: 'localhost', ...(payload ? { 'content-type': 'application/json' } : {}) },
    socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() { if (payload) yield JSON.stringify(payload); },
  };
  const res = { writeHead(code, headers) { this.code = code; this.headers = headers; }, end(body) { this.body = body; } };
  await routes.get(route).handler(req, res);
  return res;
}

const voicesRoute = '/dsh-tts-api/fish-audio-voices';
const keyRoute = '/dsh-tts-api/fish-audio-key';
const asrKeyRoute = '/dsh-tts-api/fish-audio-asr-key';
const asrRoute = '/dsh-tts-api/voice-chat/asr/fish-audio';
const prepareAsr = () => request(asrRoute, { url: asrRoute + '?action=prepare', method: 'POST' });
const speak = (text, custom) => request('/dsh-tts-api/speak', { method: 'POST', payload: { provider: 'fish-audio', text, custom } });
const json = res => JSON.parse(res.body);

try {
  const { apply } = await import('../lib/index.mjs');
  apply({ get: name => name === 'webServer' ? webServer : undefined, effect: fn => fn(), on: () => () => {} });

  let envFile = '';
  try {
    envFile = readFileSync(new URL('../.env', import.meta.url), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (!parseEnv(envFile).FISH_API_KEY?.trim()) {
    assert.equal(json(await speak('Missing API key.')).i18n.code, 'host.fishAudioNoKey');
    assert.equal(json(await request(voicesRoute)).i18n.code, 'host.fishAudioNoKey');
    assert.deepEqual(json(await request(keyRoute)), { configured: false, verified: false });
    assert.deepEqual(json(await request(asrKeyRoute)), { configured: false, verified: false });
    assert.equal(json(await prepareAsr()).i18n.code, 'host.fishAudioNoKey');
    process.env.FISH_AUDIO_ASR_API_KEY = 'synthetic-asr-only-key';
    assert.equal((await prepareAsr()).code, 200);
    assert.deepEqual(json(await request(asrKeyRoute)), { configured: true, verified: false });
    assert.deepEqual(json(await request(keyRoute)), { configured: false, verified: false });
    delete process.env.FISH_AUDIO_ASR_API_KEY;
    assert.equal(conversions.length, 0);
    assert.equal(pages.length, 0);
  }

  process.env.FISH_API_KEY = key;
  assert.deepEqual(json(await request(keyRoute)), { configured: true, verified: false });
  assert.deepEqual(json(await request(asrKeyRoute)), { configured: true, verified: false });
  assert.equal((await prepareAsr()).code, 200);
  const catalog = await request(voicesRoute);
  assert.equal(catalog.code, 200);
  assert.deepEqual(pages, ['1', '2']);
  assert.deepEqual(publicLanguages, ['zh', null]);
  assert.deepEqual(json(catalog).voices, [
    { id: voice, name: 'My voice', category: 'account' },
    { id: secondVoice, name: 'Another voice', category: 'account' },
    { id: mandarinVoice, name: 'Mandarin voice', category: 'public' },
    { id: globalVoice, name: 'Global voice', category: 'public' },
  ]);
  accountCatalog = 'empty';
  const noAccountVoices = json(await request(voicesRoute));
  assert.ok(noAccountVoices.voices.some(item => item.id === mandarinVoice && item.category === 'public'));
  assert.equal(noAccountVoices.accountUnavailable, false);
  accountCatalog = 'forbidden';
  const restricted = json(await request(voicesRoute));
  assert.deepEqual(restricted.voices, noAccountVoices.voices);
  assert.equal(restricted.accountUnavailable, true);
  assert.equal(restricted.publicUnavailable, false);
  accountCatalog = 'full';

  const text = '你好呀，这里是语音测试。';
  const initial = await speak(text);
  assert.equal(initial.code, 200, String(initial.body));
  const audio = await request('/dsh-tts-audio', { url: json(initial).url });
  assert.equal(audio.headers['Content-Type'], 'audio/mpeg');
  assert.deepEqual(audio.body, mp3);
  assert.deepEqual(conversions[0], { model: 's3-pro', request: { text, format: 'mp3' } });
  assert.equal(json(await speak(text)).cached, true);

  const selected = { model: 's3-pro-free', voice: mandarinVoice };
  const custom = await speak(text, selected);
  assert.notEqual(json(custom).url, json(initial).url);
  assert.deepEqual(conversions[1], {
    model: selected.model, request: { text, format: 'mp3', reference_id: mandarinVoice },
  });
  assert.notEqual(json(await speak(text, { ...selected, voice: secondVoice })).url, json(custom).url);
  assert.notEqual(json(await speak(text, { ...selected, model: 's2.1-pro' })).url, json(custom).url);
  assert.equal(json(await speak(text, { model: 'invalid' })).i18n.code, 'host.fishAudioBadRequest');
  assert.equal(conversions.length, 4);
  process.env.FISH_API_KEY = 'replacement-fish-token';
  assert.notEqual(json(await speak(text)).url, json(initial).url);

  const longText = 'This sentence exercises progressive synthesis and playback. '.repeat(18);
  const beforeChunks = conversions.length;
  const long = json(await speak(longText, selected));
  assert.ok(long.total > 1);
  assert.equal(long.chunks.length, 1);
  const next = '/dsh-tts-api/chunk-next';
  for (let index = 1; index < long.total; index++) {
    const chunk = json(await request(next, { method: 'POST', url: next + '?job=' + long.jobId }));
    assert.equal(chunk.index, index);
    assert.match(chunk.url, /^\/dsh-tts-audio\//);
  }
  assert.equal(conversions.length, beforeChunks + long.total);
  assert.ok(conversions.slice(beforeChunks).every(item => item.model === selected.model && item.request.reference_id === mandarinVoice));

  writeStatus = 401;
  const beforeFailure = conversions.length;
  const rejected = await speak(longText, selected);
  assert.equal(json(rejected).i18n.code, 'host.fishAudioAuth');
  assert.doesNotMatch(rejected.body, /Private upstream error|synthetic-fish-token/);
  assert.equal(conversions.length, beforeFailure + 1);
  writeStatus = 204;
  assert.equal(json(await speak('Empty audio.')).i18n.code, 'host.fishAudioNoAudio');

  const credentialFile = path.join(home, 'config', 'fish-audio.key');
  const verifyKey = (apiKey) => request(keyRoute, {
    method: 'POST', payload: { apiKey, model: 's3-pro-free' },
  });
  const tooManyWords = await verifyKey('bad key');
  assert.equal(tooManyWords.code, 400);
  assert.equal(json(tooManyWords).i18n.code, 'host.fishAudioKeyInvalid');
  submittedKey = 'candidate-fish-key';
  writeStatus = 401;
  const verificationFailure = await verifyKey(submittedKey);
  assert.equal(json(verificationFailure).i18n.code, 'host.fishAudioAuth');
  assert.doesNotMatch(verificationFailure.body, /candidate-fish-key|synthetic-fish-token|Private upstream error/);
  assert.equal(existsSync(credentialFile), false);
  writeStatus = 200;
  assert.deepEqual(json(await verifyKey(submittedKey)), { verified: true });
  assert.deepEqual(conversions.at(-1), { model: 's3-pro-free', request: { text: 'Hi.', format: 'mp3' } });
  assert.equal(readFileSync(credentialFile, 'utf8').trim(), submittedKey);
  if (process.platform !== 'win32') assert.equal(statSync(credentialFile).mode & 0o777, 0o600);
  assert.deepEqual(json(await request(keyRoute)), { configured: true, verified: true });
  assert.equal((await request(voicesRoute)).code, 200);
  const withSavedKey = await speak(text);
  assert.equal(withSavedKey.code, 200);
  assert.notEqual(json(withSavedKey).url, json(initial).url);
  const adjusted = { ...selected, speed: 1.25, volume: -5, lowLatency: true };
  const adjustedFree = json(await speak(text, adjusted));
  assert.match(adjustedFree.url, /^\/dsh-tts-audio\//);
  assert.deepEqual(conversions.at(-1).request, {
    text, format: 'mp3', reference_id: mandarinVoice, prosody: { speed: 1.25, volume: -5 },
  });
  assert.equal(json(await speak(text, { ...adjusted, lowLatency: false })).url, adjustedFree.url);
  const adjustedS2 = await speak(text, { ...adjusted, model: 's2.1-pro' });
  assert.equal(adjustedS2.code, 200);
  assert.equal(conversions.at(-1).request.latency, undefined);
  const pro = { ...adjusted, model: 's3-pro' };
  const low = json(await speak(text, pro));
  assert.equal(conversions.at(-1).request.latency, 'low');
  assert.notEqual(json(await speak(text, { ...pro, lowLatency: false })).url, low.url);
  assert.notEqual(json(await speak(text, { ...pro, speed: 1.5 })).url, low.url);
  assert.notEqual(json(await speak(text, { ...pro, volume: 10 })).url, low.url);
  assert.equal(json(await speak(text, { ...pro, speed: 2.5 })).i18n.code, 'host.fishAudioBadProsody');
  assert.equal(json(await speak(text, { ...pro, volume: -21 })).i18n.code, 'host.fishAudioBadProsody');

  const beforeProChunks = conversions.length;
  const proJob = json(await speak(longText, pro));
  assert.ok(proJob.total > 1);
  for (let index = 1; index < proJob.total; index++) {
    assert.equal(json(await request(next, { method: 'POST', url: next + '?job=' + proJob.jobId })).index, index);
  }
  for (const { request } of conversions.slice(beforeProChunks)) {
    assert.deepEqual(request.prosody, { speed: 1.25, volume: -5 });
    assert.equal(request.latency, 'low');
  }
  console.log('PASS  Fish Audio verifies the supplied credential, keeps failures out of storage and uses the saved key for synthesis and voices');
  console.log('PASS  Fish Audio account pagination, public voice fallback and filtering, S3 Pro Free public synthesis payloads, MP3, cache and chunking');
  console.log('PASS  Fish Audio applies synthesis speed and volume to each chunk, gates low latency by model, and keys cache entries by effective settings');
} finally {
  globalThis.fetch = originalFetch;
  rmSync(home, { recursive: true, force: true });
}
