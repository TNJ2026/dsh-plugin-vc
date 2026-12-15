import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const home = mkdtempSync(path.join(tmpdir(), 'dsh-ark-test-'));
process.env.DSH_TTS_HOME = home;
delete process.env.ARK_API_KEY;
const configDir = path.join(home, 'config');
mkdirSync(configDir);
writeFileSync(path.join(configDir, 'volcengine.key'), 'old-voice-key\n');

const endpoint = 'https://ark.cn-beijing.volces.com/api/v3/contents/generations';
const wavUrl = 'https://ark-acg-cn-beijing.tos-cn-beijing.volces.com/audio/speech.wav?signed=test';
const originalFetch = globalThis.fetch;
const calls = [];
let audioUrl = wavUrl;
let downloadCount = 0;
let brokenAudio = false;

/** Wrap header-less PCM s16le mono into a playable WAV file. */
function pcm16ToWav(pcm, sampleRate) {
  const rate = Math.max(8000, Math.min(192000, Math.round(Number(sampleRate) || 24000)));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

try {
  const { apply } = await import('../lib/index.mjs');
  const wav = pcm16ToWav(Buffer.alloc(3200), 44100);
  globalThis.fetch = async (url, options) => {
    if (String(url) !== endpoint) {
      assert.equal(String(url), wavUrl);
      assert.equal(options.headers, undefined);
      assert.equal(options.redirect, 'error');
      downloadCount++;
      return new Response(brokenAudio ? wav.subarray(0, 100) : wav);
    }
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    const key = options.headers.Authorization.replace(/^Bearer /, '');
    calls.push({ key, payload: JSON.parse(options.body) });
    assert.notEqual(key, 'old-voice-key');
    if (key === 'bad-key') return Response.json({ error: { message: 'Private ' + key } }, { status: 401 });
    return Response.json({ content: { audios: [{ url: audioUrl }] } });
  };

  const routes = new Map();
  const webServer = { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } };
  apply({ get: name => name === 'webServer' ? webServer : undefined, effect: fn => fn(), on: () => () => {} });
  const request = async (route, payload, url = route, method = payload === undefined ? 'GET' : 'POST') => {
    const req = { url, method, headers: { host: 'localhost', 'content-type': 'application/json' },
      socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() { if (payload !== undefined) yield JSON.stringify(payload); } };
    const res = { writeHead(code, headers) { this.code = code; this.headers = headers; }, end(body) { this.body = body; } };
    await routes.get(route).handler(req, res);
    return res;
  };
  const speak = payload => request('/dsh-tts-api/speak', { provider: 'volcengine', ...payload });
  const body = res => JSON.parse(res.body);
  const keyRoute = '/dsh-tts-api/volcengine-key';
  assert.deepEqual(body(await request(keyRoute)), { configured: false, verified: false });
  assert.equal(body(await speak({ text: '你好' })).i18n.code, 'host.volcengineNoKey');
  assert.equal(calls.length, 0);

  const invalid = await request(keyRoute, { apiKey: 'bad-key' });
  assert.equal(body(invalid).i18n.code, 'host.volcengineAuth');
  assert.doesNotMatch(invalid.body, /bad-key|Private/);
  assert.deepEqual(body(await request(keyRoute, { apiKey: 'fake-ark-test-key' })), { verified: true });
  const keyFile = path.join(home, 'config', 'volcengine-ark.key');
  assert.equal(readFileSync(keyFile, 'utf8'), 'fake-ark-test-key\n');
  if (process.platform !== 'win32') assert.equal(statSync(keyFile).mode & 0o777, 0o600);

  const input = { text: '火山方舟测试。', custom: { speed: 1.25, volume: 0.75, pitch: -2 } };
  const first = await speak(input);
  assert.equal(first.code, 200);
  assert.deepEqual(calls.at(-1).payload, {
    model: 'doubao-seed-audio-1-5-261128',
    content: [{ type: 'text', text: '一位声音清晰、语气自然的旁白逐字朗读以下台词。仅生成旁白，不加音乐或音效。\n台词开始\n' + input.text + '\n台词结束' }],
    output_format: 'wav',
    audio_config: { sample_rate: 44100, speech_rate: 25, loudness_rate: -25, pitch_rate: -2 },
    watermark: false,
  });
  const clip = await request('/dsh-tts-audio', undefined, body(first).url);
  assert.equal(clip.headers['Content-Type'], 'audio/wav');
  assert.deepEqual(clip.body, wav);
  assert.equal(body(await speak(input)).cached, true);

  const speaker = 'zh_female_tianmeitaozi_uranus_bigtts';
  const description = '清亮轻盈，语气冷静';
  const voiced = await speak({ ...input, custom: { ...input.custom, speaker, description } });
  assert.equal(voiced.code, 200);
  assert.notEqual(body(voiced).url, body(first).url);
  const [reference, narration] = calls.at(-1).payload.content;
  assert.deepEqual(reference, { type: 'audio_url', role: 'reference_audio', audio_url: { url: 'speaker://' + speaker } });
  assert.match(narration.text, /@音频1.*\n声音与表演要求：清亮轻盈，语气冷静/);
  assert.equal(body(await speak({ ...input, custom: { description } })).cached, undefined);
  assert.equal(calls.at(-1).payload.content.length, 1);

  const prompt = '伴随柔和的水声，旁白自然地说道：[2.7s:5.7s]“欢迎体验。”\n'.repeat(8).trim();
  const beforePrompt = calls.length;
  const creative = await speak({ text: prompt, custom: { prompt: true, speaker, description } });
  assert.equal(creative.code, 200);
  assert.ok(body(creative).url);
  assert.equal(calls.length, beforePrompt + 1);
  assert.deepEqual(calls.at(-1).payload.content, [{ type: 'text', text: prompt }]);
  assert.equal(body(await speak({ text: '音'.repeat(10001), custom: { prompt: true } })).i18n.code, 'host.volcengineTextLimit');
  assert.equal(calls.length, beforePrompt + 1);

  const long = await speak({ text: '这是一段普通朗读，用于验证长文分块。'.repeat(24) });
  assert.ok(body(long).jobId);
  assert.ok(body(long).total > 1);
  const next = await request('/dsh-tts-api/chunk-next', undefined, '/dsh-tts-api/chunk-next?job=' + body(long).jobId, 'POST');
  assert.ok(body(next).url);

  const beforeDownload = downloadCount;
  audioUrl = 'https://ark-acg-cn-beijing.tos-cn-beijing.volces.com.example.org/audio/speech.wav';
  assert.equal(body(await speak({ text: '无效的下载地址。' })).i18n.code, 'host.volcengineAudio');
  assert.equal(downloadCount, beforeDownload);
  audioUrl = wavUrl;
  brokenAudio = true;
  assert.equal(body(await speak({ text: '截断的音频。' })).i18n.code, 'host.volcengineAudio');
  console.log('PASS  Ark credential isolation, Seed-Audio payload, safe WAV download, and intact prompt preview');
} finally {
  globalThis.fetch = originalFetch;
  rmSync(home, { recursive: true, force: true });
}
