import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import path from 'node:path';
import { breezeConfig, breezeEndpoint, requestBreezeAudio } from '../lib/breeze.mjs';

const home = mkdtempSync(path.join(tmpdir(), 'dsh-vc-breeze-'));
process.env.DSH_TTS_HOME = home;
const directory = path.join(home, 'data', 'breeze-voices');
const calls = [];
let responseMode = 'ok';
const started = Promise.withResolvers();
const disconnected = Promise.withResolvers();
const service = createServer(async (req, res) => {
  if (req.url === '/health') {
    if (responseMode === 'redirect') { res.writeHead(302, { Location: '/redirected' }); res.end(); return; }
    if (responseMode === 'wrong') { res.end('not a Breeze service'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', sample_rate: 24000 }));
    return;
  }
  assert.equal(req.url, '/v1/audio/speech');
  assert.equal(req.method, 'POST');
  const form = await new Response(req, { headers: req.headers }).formData();
  calls.push(form);
  if (responseMode === 'redirect') {
    res.writeHead(307, { Location: '/redirected' });
    res.end();
  } else if (responseMode === 'cancel') {
    res.once('close', disconnected.resolve);
    started.resolve();
  } else if (responseMode === 'busy') {
    res.writeHead(409);
    res.end('private model details');
  } else {
    res.writeHead(200, { 'Content-Type': 'audio/pcm', 'X-Sample-Rate': '24000', 'X-Sample-Format': 's16le' });
    res.write(Buffer.from([0, 1, 2]));
    res.end(responseMode === 'odd' ? undefined : Buffer.from([3]));
  }
});
service.listen(0, '127.0.0.1');
await once(service, 'listening');
process.env.DSH_BREEZE_PORT = String(service.address().port);
const routes = new Map();
const webServer = { register(route) { routes.set(route.path, route); return () => routes.delete(route.path); } };
const disposers = [];
const { apply } = await import('../lib/index.mjs');
apply({ get: k => k === 'webServer' ? webServer : undefined, effect: fn => disposers.push(fn()), on: () => () => {} });
async function request(route, payload, url = route, origin) {
  const req = { url, method: payload ? 'POST' : 'GET', headers: { host: 'localhost', origin, 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() { if (payload) yield JSON.stringify(payload); } };
  const res = { writeHead(code, headers) { this.code = code; this.headers = headers; }, end(body) { this.body = body; } };
  await routes.get(route).handler(req, res);
  return res;
}
const json = res => JSON.parse(res.body);
const voices = '/dsh-tts-api/breeze-voices';
const speak = (custom, text = '本地朗读。') =>
  request('/dsh-tts-api/speak', { provider: 'breeze-tts2', custom, text });
try {
  assert.equal((await request(voices, undefined, voices, 'https://foreign.invalid')).code, 403);
  const local = { host: '127.0.0.1', port: service.address().port };
  assert.deepEqual(json(await request(voices)), { ...local, online: true, voices: [] });
  const endpointRoute = '/dsh-tts-api/breeze-connection';
  assert.equal((await request(endpointRoute, local, endpointRoute, 'https://foreign.invalid')).code, 403);
  assert.equal((await request(endpointRoute)).code, 405);
  for (const host of ['8.8.8.8', '169.254.169.254', '172.32.0.1', '192.168.1.2/path', '10.0.0.1@evil', '127.1', '0.0.0.0', 'http://192.168.0.2', '::1', ['192.168.0.2']]) {
    assert.equal((await request(endpointRoute, { host, port: 7860 })).code, 400);
  }
  for (const port of ['1e2', 0, '8080/', 65536, -1, 2.1, null, [7860]]) {
    assert.equal((await request(endpointRoute, { ...local, port })).code, 400);
  }
  for (const host of ['10.0.1.9', '172.16.0.5', '172.31.255.250', '192.168.1.99']) {
    assert.deepEqual(breezeEndpoint(host, '7860'), { host, port: 7860 });
  }
  const design = { instruction: ' 清亮自然 ', baseUrl: 'https://foreign.invalid', ref_audio: '/etc/passwd' };
  const first = json(await speak(design));
  assert.ok(first.url);
  assert.equal(calls[0].get('text'), '本地朗读。');
  assert.equal(calls[0].get('instruction'), '清亮自然');
  assert.equal(calls[0].get('cfg_scale'), '4');
  assert.equal(calls[0].has('ref_audio'), false);
  const audio = await request('/dsh-tts-audio', undefined, first.url);
  assert.equal(audio.headers['Content-Type'], 'audio/wav');
  assert.equal(audio.body.toString('ascii', 0, 4), 'RIFF');
  assert.equal(audio.body.toString('ascii', 8, 12), 'WAVE');
  assert.equal(audio.body.readUInt32LE(24), 24000);
  assert.equal(audio.body.readUInt32LE(40), 4);
  assert.deepEqual([...audio.body.subarray(44)], [0, 1, 2, 3]);
  assert.equal(json(await speak(design)).cached, true);
  assert.notEqual(json(await speak({ instruction: '沉稳' })).url, first.url);
  assert.equal(calls.length, 2);

  const clone = { mode: 'clone', reference: '示例' };
  writeFileSync(path.join(directory, '示例.wav'), audio.body);
  assert.equal(json(await speak(clone)).i18n.code, 'host.breezeReference');
  writeFileSync(path.join(directory, '示例.txt'), '这是参考原文。');
  writeFileSync(path.join(home, 'outside.txt'), 'private text');
  writeFileSync(path.join(home, 'outside.wav'), audio.body);
  symlinkSync(path.join(home, 'outside.wav'), path.join(directory, 'escape.wav'));
  writeFileSync(path.join(directory, 'escape.txt'), 'test');
  symlinkSync(path.join(home, 'outside.txt'), path.join(directory, 'link.txt'));
  writeFileSync(path.join(directory, 'link.wav'), audio.body);
  assert.deepEqual(json(await request(voices)).voices, ['示例']);
  for (const reference of ['../outside', path.join(home, 'outside'), 'escape', 'link', 'a\\b', '']) {
    assert.equal(json(await speak({ ...clone, reference })).i18n.code, 'host.breezeReference');
  }
  assert.equal(calls.length, 2);
  const copied = json(await speak(clone));
  assert.notEqual(copied.url, first.url);
  assert.equal(calls[2].get('ref_text'), '这是参考原文。');
  assert.deepEqual(Buffer.from(await calls[2].get('ref_audio').arrayBuffer()), audio.body);
  assert.equal(calls[2].get('cfg_scale'), '1');
  assert.equal(calls[2].has('instruction'), false);
  writeFileSync(path.join(directory, '示例.txt'), '更新后的原文。');
  assert.notEqual(json(await speak(clone)).url, copied.url);
  assert.equal(calls[3].get('ref_text'), '更新后的原文。');
  assert.ok(json(await speak({ ...clone, instruction: '慢速' })).url);
  assert.equal(calls[4].get('cfg_scale'), '4');
  assert.equal(calls[4].get('instruction'), '慢速');
  assert.equal(calls[4].get('ref_text'), '更新后的原文。');

  for (const [mode, code] of [['busy', 'host.breezeBusy'], ['odd', 'host.breezeAudio'], ['redirect', 'host.breezeOffline']]) {
    responseMode = mode;
    const result = await speak({}, mode);
    assert.equal(json(result).i18n.code, code);
    assert.doesNotMatch(result.body, /private model details/);
  }
  responseMode = 'cancel';
  const controller = new AbortController();
  const synthesis = requestBreezeAudio('取消测试', breezeConfig({}, directory), controller.signal);
  await started.promise;
  controller.abort();
  await assert.rejects(synthesis, { name: 'AbortError' });
  await disconnected.promise;
  responseMode = 'ok';
  const long = json(await speak(design, '本地长文分段朗读，保持声音描述一致。'.repeat(15)));
  assert.ok(long.jobId && long.total > 1);
  assert.equal(calls.at(-1).get('instruction'), '清亮自然');
  // Exercise a real HTTP connection on a private interface when one exists.
  const lanHost = Object.values(networkInterfaces()).flat().find(address =>
    address.family === 'IPv4' && !address.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address.address))?.address;
  const target = lanHost || '127.0.0.1';
  const lan = createServer((req, res) => {
    if (req.socket.remoteAddress !== target) { res.destroy(); return; }
    service.emit('request', req, res);
  });
  lan.listen(0, target);
  await once(lan, 'listening');
  try {
    const endpoint = { host: target, port: lan.address().port };
    const connect = () => request(endpointRoute, { host: target, port: String(endpoint.port) });
    for (const invalid of ['redirect', 'wrong']) {
      responseMode = invalid;
      assert.equal((await connect()).code, 502);
      assert.equal(json(await speak(design)).url, first.url);
    }
    responseMode = 'ok';
    assert.deepEqual(json(await connect()), { ...endpoint, online: true });
    assert.deepEqual(json(await request(voices)), { ...endpoint, online: true, voices: ['示例'] });
    const lanResult = json(await speak({ ...design, host: '8.8.8.8', port: 123 }));
    assert.ok(lanResult.url && lanResult.url !== first.url, 'cache must follow the verified service');
    assert.equal(calls.at(-1).get('text'), '本地朗读。');
    assert.ok(json(await speak(clone, '局域网参考测试。')).url);
    assert.equal(calls.at(-1).get('ref_text'), '更新后的原文。');
    responseMode = 'wrong';
    assert.equal((await request(endpointRoute, local)).code, 502);
    responseMode = 'ok';
    assert.equal(json(await speak(design)).url, lanResult.url);
    assert.equal((await request(endpointRoute, local)).code, 200);
    assert.equal(json(await speak(design)).url, first.url);
    console.log('PASS  Breeze verified endpoint, LAN HTTP synthesis and restore on', target, endpoint.port);
  } finally {
    lan.close();
    lan.closeAllConnections();
  }
  const save = '/dsh-tts-api/breeze-save';
  const sample = json(await request('/dsh-tts-api/speak', {
    provider: 'breeze-tts2', custom: design, fresh: true, text: '这是试听原文。',
  }));
  assert.ok(sample.breezeToken);
  const payload = { token: sample.breezeToken, name: '温柔女声', text: '伪造文本', file: '/etc/passwd' };
  assert.equal((await request(save, payload, save, 'https://foreign.invalid')).code, 403);
  assert.equal(json(await request(save, { ...payload, name: '../escape' })).i18n.code, 'host.breezeName');
  assert.equal(json(await request(save, { ...payload, name: '示例' })).i18n.code, 'host.breezeDuplicate');
  assert.equal(json(await request(save, { ...payload, name: 'escape' })).i18n.code, 'host.breezeDuplicate');
  assert.ok(json(await request(save, payload)).voices.includes(payload.name));
  assert.equal(json(await request(save, payload)).i18n.code, 'host.breezePreview');
  assert.ok(json(await speak({ mode: 'clone', reference: payload.name })).url);
  assert.equal(calls.at(-1).get('ref_text'), '这是试听原文。');
  assert.deepEqual(Buffer.from(await calls.at(-1).get('ref_audio').arrayBuffer()),
    (await request('/dsh-tts-audio', undefined, sample.url)).body);
  console.log('PASS  Breeze save and reuse exact preview, reject duplicate names and invalid paths');
  console.log('PASS  Breeze loopback HTTP, voice design, confined voice cloning, WAV playback, caching, chunking, redirects and cancellation');
} finally {
  for (const dispose of disposers.reverse()) dispose?.();
  service.close();
  service.closeAllConnections();
  rmSync(home, { recursive: true, force: true });
}
