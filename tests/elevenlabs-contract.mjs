import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { registerVoiceChatAsr } from '../lib/voice-chat-asr.mjs';
import { LIVE_VOICE_TAG_GROUPS, VOICE_TAG_GROUPS } from '../lib/voice-tags.mjs';

const home = mkdtempSync(path.join(tmpdir(), 'dsh-elevenlabs-test-'));
process.env.DSH_TTS_HOME = home;
const testKey = 'elevenlabs-test-key';
let expectedKey = testKey;
process.env.ELEVENLABS_API_KEY = testKey;

const george = 'JBFqnCBsd6RMkjVDRZzb';
const charlie = 'IKne3meq5aSn9XLyUdCD';
const accountVoice = 'L39tikPrpMu956s339t4';
const sample = Buffer.from([0x49, 0x44, 0x33, 0x04]);
const conversions = [];
let status = 200;
const voicePages = [];
const originalFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  assert.equal(url.origin, 'https://api.elevenlabs.io');
  assert.equal(request.headers.get('xi-api-key'), expectedKey);

  if (url.pathname === '/v2/voices') {
    const token = url.searchParams.get('next_page_token');
    voicePages.push(token);
    assert.ok(token === null || token === 'next');
    const secondPage = token === 'next';
    return Response.json({
      voices: [{
        voice_id: secondPage ? accountVoice : george,
        name: secondPage ? 'My voice' : 'George',
        labels: { language: secondPage ? 'zh' : 'en' },
        category: secondPage ? 'generated' : 'premade',
      }],
      has_more: !secondPage,
      next_page_token: secondPage ? null : 'next',
      total_count: 2,
    });
  }

  assert.equal(request.method, 'POST');
  assert.match(url.pathname, /^\/v1\/text-to-speech\//);
  assert.equal(url.searchParams.get('output_format'), 'mp3_44100_128');
  conversions.push({ voice: path.posix.basename(url.pathname), ...await request.json() });
  return status === 200
    ? new Response(sample, { headers: { 'Content-Type': 'audio/mpeg' } })
    : Response.json({ detail: { message: 'Private upstream diagnostic' } }, { status });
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

const speak = payload => request('/dsh-tts-api/speak', { method: 'POST', payload: { provider: 'elevenlabs', ...payload } });
const data = res => JSON.parse(res.body);

try {
  const { apply } = await import('../lib/index.mjs');
  let voiceContext;
  const systemPrompt = { context(definition) { voiceContext = definition; } };
  apply({ get: name => ({ webServer, systemPrompt })[name], effect: fn => fn(), on: () => () => {} });

  const modeRoute = '/dsh-tts-api/voice-chat/mode';
  const session = { id: 'voice-enabled' };
  const oldModeId = '00000000-0000-4000-8000-000000000001';
  const newModeId = '00000000-0000-4000-8000-000000000002';
  const setMode = (action, token, audioTags, tagAmount = undefined) => request(modeRoute, {
    method: 'POST', url: modeRoute + '?' + new URLSearchParams({ action, token, audioTags, ...(tagAmount && { tagAmount }), session: session.id }),
  });
  assert.match(voiceContext.text({ session }), /关闭.*使用普通文字回复/);
  assert.equal((await setMode('start', oldModeId, '1')).code, 200);
  const tagContext = voiceContext.text({ session });
  const tags = VOICE_TAG_GROUPS.flatMap(group => group.tags);
  assert.deepEqual(VOICE_TAG_GROUPS.map(group => group.tags.length), [24, 25, 6, 11, 7]);
  assert.equal(new Set(tags.map(({ tag }) => tag)).size, 73);
  assert.ok(tags.every(({ zh, en }) => zh && en));
  assert.match(tagContext, /当前会话已启用语气标签[\s\S]*内置的常用 Fish Audio 方括号标签/);
  assert.match(tagContext, /用户要求不用语音控制标签时，使用普通文字回复/);
  assert.match(tagContext, /优先保证语气自然、合理/);
  assert.match(tagContext, /大约每两个可朗读的句子使用一个标签（含开场短句）/);
  assert.match(tagContext, /回复以一个带语气标签的短句开头（约 10 字以内），直接回应用户的内容或情绪/);
  assert.match(tagContext, /不要每次使用相同的开场句，避免“好的”“明白了”这类空泛的应答/);
  assert.match(tagContext, /例外优先：用户要求不用语音控制标签，或回复没有可朗读的普通正文（例如只有代码、命令或表格）时，不加开场短句，也不受下方数量要求约束/);
  assert.match(tagContext, /回复以代码块开头时，不加开场短句/);
  assert.ok(tagContext.indexOf('例外优先') < tagContext.indexOf('标签数量为'), 'exceptions precede the amount rule');
  for (const { tag, zh, en } of LIVE_VOICE_TAG_GROUPS.flatMap(group => group.tags)) {
    assert.doesNotMatch(zh, /后面的词|词句之间|句中/, tag + ' zh description must not imply mid-sentence placement');
    assert.doesNotMatch(en, /next word|between words|mid-sentence/i, tag + ' en description must not imply mid-sentence placement');
  }
  const placementTag = name => LIVE_VOICE_TAG_GROUPS.flatMap(group => group.tags).find(({ tag }) => tag === name);
  assert.match(placementTag('[emphasis]').zh, /句首/);
  assert.match(placementTag('[emphasis]').en, /start of a sentence/);
  assert.match(placementTag('[short pause]').zh, /独立成句/);
  assert.match(placementTag('[short pause]').en, /its own sentence/);
  assert.match(tagContext, /独立成句的停顿标签计入标签数量，但不算作可朗读的句子/);
  assert.match(tagContext, /先按档位决定哪些句子带标签，带标签的句子通常只用一个；同一句中语气明显转折时，可在句尾再加一个，每句最多两个标签，追加的标签也计入数量/);
  assert.doesNotMatch(tagContext, /一句话只用一个标签/);
  assert.doesNotMatch(tagContext, /只有一句时也要使用|至少一半|优先让更多句子|每句最多使用三个/);
  for (const [amount, coverage] of [
    ['low', '每次回复使用一到两个标签（含开场短句），其余只标注语气最明显的句子'],
    ['high', '每个可朗读的句子都使用一个标签'],
    ['medium', '大约每两个可朗读的句子使用一个标签'],
  ]) {
    assert.equal((await setMode('refresh', oldModeId, '1', amount)).code, 200);
    const context = voiceContext.text({ session });
    assert.ok(context.includes(coverage));
    assert.ok(context.includes('每句最多两个标签'));
  }
  assert.equal((await setMode('refresh', oldModeId, '1', 'invalid')).code, 400);
  assert.equal(voiceContext.text({ session }), tagContext);
  assert.match(tagContext, /从下方常用候选中选择最贴切的标签。用户明确要求下方未列出的效果时，可以使用其他 Fish Audio 方括号标签/);
  assert.match(tagContext, /语气一致时可以重复使用同一标签/);
  assert.match(tagContext, /不要为了凑数量而虚构情绪；除开场短句外，不要添加多余的句子/);
  assert.doesNotMatch(tagContext, /每五句|通常每句|绝大多数/);
  assert.match(tagContext, /语音控制标签必须放在句首、句尾（句末标点之前），或独立作为一个句子（标签后使用句末标点，无需另起一行）/);
  assert.match(tagContext, /禁止将语音控制标签插入句子中间/);
  assert.match(tagContext, /禁止在表格、行内代码、代码块、链接（包括链接文字和目标地址）及 HTML 内嵌入用于控制朗读的语气或情绪标签/);
  assert.match(tagContext, /用户要求列举、说明、引用或演示标签时，允许按用户要求在表格、行内代码、代码块、链接或 HTML 中原样展示标签/);
  assert.match(tagContext, /优先使用内联链接或显式引用链接/);
  assert.match(tagContext, /文字内容或语法示例，不属于语音控制指令，不受语音控制标签的位置和数量限制/);
  assert.match(tagContext, /代码块、命令、链接和引用保持原样/);
  assert.doesNotMatch(tagContext, /Soul|Agent Plus/i);
  const liveTags = tags.filter(({ live }) => live);
  assert.equal(liveTags.length, 30);
  assert.deepEqual(tagContext.match(/\[[a-z -]+\]/g), liveTags.map(({ tag }) => tag));
  assert.ok(liveTags.every(({ tag, zh }) => tagContext.includes(`${tag} ${zh}`)));
  for (const tag of ['[delighted]', '[unhappy]', '[anxious]', '[sympathetic]', '[optimistic]', '[long pause]', '[crowd laughing]'])
    assert.ok(!tagContext.includes(tag), tag + ' stays out of live replies');
  const reference = await request('/dsh-tts-api/voice-tags');
  assert.equal(reference.code, 200);
  assert.deepEqual(data(reference), { groups: LIVE_VOICE_TAG_GROUPS });
  assert.equal(LIVE_VOICE_TAG_GROUPS.flatMap(group => group.tags).length, 30);
  assert.equal((await request('/dsh-tts-api/voice-tags', { method: 'POST' })).code, 405);
  assert.match(voiceContext.text({ session: { id: 'different-session' } }), /关闭/);
  assert.equal((await setMode('start', newModeId, '0')).code, 200);
  assert.equal((await setMode('refresh', oldModeId, '1')).code, 409);
  await setMode('stop', oldModeId, '0');
  assert.match(voiceContext.text({ session }), /开启.*普通文字回复/);
  assert.doesNotMatch(voiceContext.text({ session }), /\[[a-z -]+\]/);
  await setMode('stop', newModeId, '0');
  assert.match(voiceContext.text({ session }), /关闭/);
  await setMode('start', newModeId, '1');
  const clock = Date.now;
  try {
    Date.now = () => clock() + 31_000;
    assert.match(voiceContext.text({ session }), /关闭/);
    assert.equal((await setMode('refresh', newModeId, '1')).code, 404);
  } finally {
    Date.now = clock;
  }
  console.log('PASS  Voice conversation context tracks the active browser and expires independently per session');

  const catalog = await request('/dsh-tts-api/elevenlabs-voices');
  assert.equal(catalog.code, 200);
  assert.deepEqual(voicePages, [null, 'next']);
  assert.deepEqual(data(catalog).voices, [
    { id: george, name: 'George', language: 'en', category: 'premade' },
    { id: accountVoice, name: 'My voice', language: 'zh', category: 'generated' },
  ]);

  const short = { text: 'Hello.' };
  const first = await speak(short);
  assert.equal(first.code, 200);
  const audio = await request('/dsh-tts-audio', { url: data(first).url });
  assert.equal(audio.headers['Content-Type'], 'audio/mpeg');
  assert.deepEqual(audio.body, sample);
  assert.deepEqual(conversions[0], { voice: george, text: short.text, model_id: 'eleven_v4' });
  assert.equal(data(await speak(short)).cached, true);
  assert.equal(conversions.length, 1);

  const model = 'eleven_flash_v2_5';
  const alternate = await speak({ ...short, custom: { model, voice: charlie } });
  assert.equal(alternate.code, 200);
  assert.notEqual(data(first).url, data(alternate).url);
  assert.deepEqual(conversions[1], { voice: charlie, text: short.text, model_id: model });
  const switchedModel = await speak({ ...short, custom: { model: 'eleven_multilingual_v2', voice: charlie } });
  assert.equal(switchedModel.code, 200);
  assert.notEqual(data(alternate).url, data(switchedModel).url);

  const invalid = await speak({ ...short, custom: { voice: '' } });
  assert.equal(data(invalid).i18n.code, 'host.elevenlabsBadRequest');
  assert.equal(conversions.length, 3);

  const long = { text: 'A longer sentence for the voice preview. '.repeat(18), custom: { model, voice: charlie, speed: 0.85 } };
  const chunked = data(await speak(long));
  assert.ok(chunked.total > 1);
  assert.equal(chunked.chunks.length, 1);
  for (let i = 1; i < chunked.total; i++) {
    const next = await request('/dsh-tts-api/chunk-next', { method: 'POST', url: `/dsh-tts-api/chunk-next?job=${chunked.jobId}` });
    assert.equal(data(next).index, i);
    assert.match(data(next).url, /^\/dsh-tts-audio\//);
  }
  assert.equal(conversions.length, 3 + chunked.total);
  assert.ok(conversions.slice(3).every(c => c.voice === charlie && c.model_id === model && c.voice_settings?.speed === 0.85));

  status = 401;
  const rejected = await speak(long);
  assert.equal(data(rejected).i18n.code, 'host.elevenlabsAuth');
  assert.doesNotMatch(rejected.body, /Private upstream diagnostic|elevenlabs-test-key/);
  assert.equal(conversions.length, 4 + chunked.total);
  status = 200;
  const slower = { ...short, custom: { model, voice: charlie, speed: 0.7 } };
  const fast = { ...short, custom: { model, voice: charlie, speed: 1.2 } };
  assert.notEqual(data(await speak(slower)).url, data(await speak(fast)).url);
  assert.equal(data(await speak(slower)).cached, true);
  assert.deepEqual(conversions.slice(-2).map(c => c.voice_settings.speed), [0.7, 1.2]);
  const multilingual = await speak({ ...fast, custom: { ...fast.custom, model: 'eleven_multilingual_v2' } });
  assert.equal(multilingual.code, 200);
  assert.equal(conversions.at(-1).voice_settings.speed, 1.2);
  const excessive = await speak({ ...fast, custom: { ...fast.custom, speed: 1.21 } });
  assert.equal(data(excessive).i18n.code, 'host.elevenlabsBadSpeed');
  assert.equal(data(await speak({ ...short, custom: { speed: 1.2 } })).cached, true);
  assert.equal((await speak({ text: 'A v4 reply.', custom: { speed: 0.8 } })).code, 200);
  assert.equal(conversions.at(-1).voice_settings, undefined);
  console.log('PASS  ElevenLabs synthesis speed applies to supported models, chunks and cache keys, with v4 excluded');
  console.log('PASS  ElevenLabs voice pagination, MP3 playback, model and voice switching, cache, chunking, and sanitized upstream errors');

  const keyRoute = '/dsh-tts-api/elevenlabs-key';
  const saveKey = apiKey => request(keyRoute, { method: 'POST', payload: { apiKey, voice: george } });
  assert.deepEqual(data(await request(keyRoute)), { configured: true, verified: false });
  expectedKey = 'test-key-to-verify';
  status = 401;
  const badKey = await saveKey(expectedKey);
  assert.equal(data(badKey).i18n.code, 'host.elevenlabsAuth');
  assert.doesNotMatch(badKey.body, /test-key-to-verify|Private upstream diagnostic/);
  assert.deepEqual(data(await request(keyRoute)), { configured: true, verified: false });
  status = 200;
  assert.deepEqual(data(await saveKey(expectedKey)), { verified: true });
  assert.equal(conversions.at(-1).text, 'Hi.');
  assert.deepEqual(data(await request(keyRoute)), { configured: true, verified: true });
  const credentialFile = path.join(home, 'config', 'elevenlabs.key');
  assert.equal(readFileSync(credentialFile, 'utf8').trim(), expectedKey);
  if (process.platform !== 'win32') assert.equal(statSync(credentialFile).mode & 0o777, 0o600);
  const withSavedKey = await speak(short);
  assert.equal(withSavedKey.code, 200);
  assert.notEqual(data(withSavedKey).url, data(first).url);
  assert.equal((await request('/dsh-tts-api/elevenlabs-voices')).code, 200);
  console.log('PASS  Only verified ElevenLabs keys are stored, kept out of responses, and used for synthesis and voice listing');

  const sockets = [];
  const localCalls = [];
  let localFailure = false;
  let handshake = 'ready';
  let allowKey = true;
  const removeAsr = registerVoiceChatAsr(webServer, (res, status, value) => {
    res.writeHead(status);
    res.end(JSON.stringify(value));
  }, () => {
    if (!allowKey) throw Object.assign(new Error('private missing-key message'), { code: 'ELEVENLABS_KEY_MISSING' });
    return { speechToText: { realtime: { async connect(options) {
      assert.deepEqual(options, { modelId: 'scribe_v3_live', audioFormat: 'pcm_16000', sampleRate: 16000, commitStrategy: 'manual' });
      const socket = Object.assign(new EventEmitter(), {
        audio: [],
        commits: 0,
        closes: 0,
        send({ audioBase64 }) { this.audio.push(Buffer.from(audioBase64, 'base64')); },
        commit() { this.commits++; queueMicrotask(() => this.emit('committed_transcript', { text: '最终转写' })); },
        close() { this.closes++; this.emit('close'); },
      });
      sockets.push(socket);
      const mode = handshake;
      setImmediate(() => {
        if (mode === 'ready') socket.emit('session_started', {});
        if (mode === 'auth') socket.emit('error', { message_type: 'auth_error', error: 'private upstream message' });
      });
      return socket;
    } } } };
  }, {
    async prepare() {
      localCalls.push('prepare');
      if (localFailure) throw Object.assign(new Error('private local path'), { code: 'ZIPFORMER_MODEL' });
    },
    open(id) {
      localCalls.push(['open', id]);
      return {
        async feed(samples) { localCalls.push([...samples]); return '本地转写'; },
        async finish() { return '本地最终转写'; },
        dispose() { localCalls.push('reset'); },
      };
    },
    dispose() { localCalls.push('dispose'); },
  });
  const asrRoute = '/dsh-tts-api/voice-chat/asr';
  function asr(action, id = 'a'.repeat(32), content, origin = 'dsh-app://app', provider) {
    const route = provider === 'zipformer2' ? asrRoute + '/zipformer2' : asrRoute;
    const req = {
      method: 'POST', url: `${route}?action=${action}&id=${id}`,
      headers: { origin, 'content-type': 'application/octet-stream' },
      async *[Symbol.asyncIterator]() { if (content) yield content; },
    };
    const res = { writeHead(code) { this.code = code; }, end(body) { this.body = body; } };
    return routes.get(route).handler(req, res).then(() => res);
  }
  try {
    assert.equal((await asr('prepare')).code, 200);
    assert.equal(sockets.length, 0);
    assert.equal((await asr('prepare', undefined, undefined, 'https://example.invalid')).code, 403);
    allowKey = false;
    const missingKey = await asr('prepare');
    assert.equal(data(missingKey).i18n.code, 'host.elevenlabsNoKey');
    assert.doesNotMatch(missingKey.body, /private missing-key message/);
    allowKey = true;

    const input = Buffer.alloc(12);
    input.writeFloatLE(-1, 0);
    input.writeFloatLE(0.5, 4);
    input.writeFloatLE(1, 8);
    const localId = 'd'.repeat(32);
    const localAsr = (action, content) => asr(action, localId, content, undefined, 'zipformer2');
    allowKey = false;
    localFailure = true;
    const modelError = await localAsr('prepare');
    assert.equal(data(modelError).i18n.code, 'host.zipformerModel');
    assert.doesNotMatch(modelError.body, /private local path/);
    localFailure = false;
    assert.equal((await localAsr('prepare')).code, 200);
    assert.equal(data(await localAsr('feed', input)).text, '本地转写');
    assert.equal((await asr('feed', localId, input)).code, 409);
    assert.equal(data(await localAsr('finish')).text, '本地最终转写');
    assert.deepEqual(localCalls, ['prepare', 'prepare', ['open', localId], [-1, 0.5, 1], 'reset']);
    assert.equal(sockets.length, 0);
    console.log('PASS  Zipformer2 routing preserves float PCM and does not use ElevenLabs credentials or sockets');
    allowKey = true;
    assert.equal((await asr('feed', undefined, Buffer.alloc(3))).code, 400);
    assert.equal(data(await asr('feed', undefined, input)).text, '');
    const firstSocket = sockets[0];
    assert.deepEqual([...firstSocket.audio[0]], [0, 128, 0, 64, 255, 127]);
    firstSocket.emit('partial_transcript', { text: '临时转写' });
    assert.equal(data(await asr('feed', undefined, input)).text, '临时转写');
    assert.equal(data(await asr('finish')).text, '最终转写');
    assert.equal(firstSocket.commits, 1);
    assert.equal(firstSocket.closes, 1);
    assert.equal(firstSocket.audio.reduce((length, frame) => length + frame.length, 0), 64000);
    assert.equal(data(await asr('feed', undefined, input)).text, '');
    assert.equal(sockets.length, 1);

    handshake = 'auth';
    const rejectedAsr = await asr('feed', 'b'.repeat(32), input);
    assert.equal(data(rejectedAsr).i18n.code, 'host.voiceChatAuth');
    assert.doesNotMatch(rejectedAsr.body, /private upstream message/);
    assert.equal(sockets[1].audio.length, 0);

    handshake = 'hold';
    const stopped = 'c'.repeat(32);
    const pending = asr('feed', stopped, input);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal((await asr('reset', stopped)).code, 200);
    assert.equal((await pending).code, 502);
    assert.equal(sockets[2].closes, 1);
    assert.equal(sockets[2].audio.length, 0);
    console.log('PASS  ElevenLabs real-time recognition authorization, PCM encoding, partial and final transcripts, commit, and cancellation');
  } finally {
    removeAsr();
  }
} finally {
  globalThis.fetch = originalFetch;
  rmSync(home, { recursive: true, force: true });
}
