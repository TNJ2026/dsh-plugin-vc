// Smoke test for the Host half of @tnj2026/dsh-plugin-vc.
// Uses a fake ctx (webServer captures the routes) and exercises the real
// Edge TTS synthesis over the network and the shared chunk queue with mock local services.
//   node tests/smoke.mjs
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Isolate Host state BEFORE the plugin module resolves its home dir: this suite
// round-trips provider config. Running it against the real ~/.dsh would rewrite
// the developer's own settings (it used to).
process.env.DSH_TTS_HOME = mkdtempSync(path.join(os.tmpdir(), 'dsh-smoke-home-'));
const plugin = await import('../lib/index.mjs');

const routes = [];
const fakeEventListeners = new Map(); // name -> [fn] captured via ctx.on

function fakeCtx() {
  return {
    get(name) {
      if (name === 'webServer') {
        return {
          register(route) {
            routes.push(route);
            return () => {
              const i = routes.indexOf(route);
              if (i >= 0) routes.splice(i, 1);
            };
          }
        };
      }
      return undefined;
    },
    effect(fn) { fn?.(); }, // apply the effect callback (registers disposers / event subscriptions) like the host does
    on(name, fn) {
      const arr = fakeEventListeners.get(name) || [];
      arr.push(fn);
      fakeEventListeners.set(name, arr);
      return () => {
        const a = fakeEventListeners.get(name);
        if (a) {
          const i = a.indexOf(fn);
          if (i >= 0) a.splice(i, 1);
        }
      };
    }
  };
}

function mockReq(url, body) {
  const chunks = body === undefined ? [] : [body];
  const post = body !== undefined || url.startsWith('/dsh-tts-api/chunk-next');
  return {
    url,
    method: post ? 'POST' : 'GET',
    headers: { host: '127.0.0.1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    socket: { remoteAddress: '127.0.0.1' },
    [Symbol.asyncIterator]() {
      let i = 0;
      return {
        next: () => {
          if (i < chunks.length) return Promise.resolve({ value: chunks[i++], done: false });
          return Promise.resolve({ done: true });
        }
      };
    }
  };
}

function mockRes() {
  return {
    headersSent: false,
    head: null,
    body: null,
    writeHead(code, headers) { this.head = { code, headers }; },
    end(body) { this.body = body; }
  };
}

async function call(route, req, res) {
  await route.handler(req, res);
  return res;
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

const ctx = fakeCtx();
plugin.apply(ctx);
const speakRoute = routes.find((r) => r.kind === 'exact' && r.path === '/dsh-tts-api/speak');
const audioRoute = routes.find((r) => r.kind === 'prefix' && r.path === '/dsh-tts-audio');

check('plugin registers speak and audio routes', speakRoute !== undefined && audioRoute !== undefined);
check('every plugin HTTP route explicitly requires host admission', routes.length > 0 && routes.every(route => route.auth === 'required'),
  routes.filter(route => route.auth !== 'required').map(route => route.path).join(', '));
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
check('plugin requires a host with native route admission', manifest.engines?.dsh === '>=0.3.0-rc.1');

{
  const start = speakRoute;
  const body = JSON.stringify({ text: '' });
  for (const [name, headers, peer, status] of [
    ['foreign Origin', { origin: 'https://unrelated.example' }, '127.0.0.1', 403],
    ['empty Origin', { origin: '' }, '127.0.0.1', 403],
    ['non-local Host', { host: 'unrelated.example' }, '127.0.0.1', 403],
    ['non-local peer', {}, '192.0.2.5', 403],
    ['cross-site fetch', { 'sec-fetch-site': 'cross-site' }, '127.0.0.1', 403],
    ['same-site fetch from another origin', { 'sec-fetch-site': 'same-site' }, '127.0.0.1', 403],
    ['plain text', { 'content-type': 'text/plain' }, '127.0.0.1', 415],
  ]) {
    const request = mockReq(start.path, body);
    Object.assign(request.headers, headers);
    request.socket.remoteAddress = peer;
    let bodyReads = 0;
    request[Symbol.asyncIterator] = async function* () { bodyReads++; yield body; };
    const rejected = await call(start, request, mockRes());
    check('speak rejects ' + name + ' before reading the body', rejected.head.code === status && bodyReads === 0);
  }

  const local = mockReq(speakRoute.path, JSON.stringify({ text: '' }));
  local.headers.origin = 'http://127.0.0.1';
  const accepted = await call(speakRoute, local, mockRes());
  check('same-origin JSON reaches the handler', accepted.head.code === 400 && JSON.parse(accepted.body).error === 'empty text');
  const services = routes.find(route => route.path === '/dsh-tts-api/cache-info');
  const desktop = mockReq(services.path);
  desktop.headers.origin = 'dsh-app://app';
  check('Desktop origin can read cache information', (await call(services, desktop, mockRes())).head.code === 200);
  const wrongMethod = mockReq(start.path);
  wrongMethod.headers.origin = 'http://127.0.0.1';
  check('speak rejects GET', (await call(start, wrongMethod, mockRes())).head.code === 405);
  const mode = routes.find(route => route.path === '/dsh-tts-api/voice-chat/mode');
  const forbidden = mockReq(mode.path);
  forbidden.method = 'POST';
  forbidden.headers.origin = 'https://unrelated.example';
  check('voice-chat mode uses the same route guard', (await call(mode, forbidden, mockRes())).head.code === 403);
  check('audio routes use the same route guard', (await call(audioRoute, forbidden, mockRes())).head.code === 403);
}

// Package identity consistency: the loader entry name (cordis.patch.yml)
// and the browser bundle id (lib/client.js) must both equal package.json's
// name. A stale name here ships a package that crashes dsh web at boot
// (loader imports a package name that isn't installed) — exactly the 0.6.1
// market-install boot failure.
{
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const pkgName = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')).name;
  const patchText = readFileSync(path.join(repoRoot, 'cordis.patch.yml'), 'utf8');
  const patchName = (patchText.match(/name:\s*['"]([^'"]+)['"]/m) || [])[1] || '';
  const clientText = readFileSync(path.join(repoRoot, 'lib', 'client.js'), 'utf8');
  const clientId = (clientText.match(/^\s*id:\s*"([^"]+)"/m) || [])[1] || '';
  check('cordis.patch.yml entry name matches package.json name',
    patchName === pkgName, `patch=${patchName} pkg=${pkgName}`);
  check('client bundle id matches package.json name',
    clientId === pkgName, `client=${clientId} pkg=${pkgName}`);
}

if (speakRoute && audioRoute) {
  const res = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({ text: '你好，这是一个冒烟测试。', voice: 'zh-CN-XiaoxuanNeural' })), mockRes());
  const parsed = JSON.parse(res.body);
  check('speak returns 200 + url', res.head.code === 200 && typeof parsed.url === 'string' && parsed.url.startsWith('/dsh-tts-audio/'), parsed.url ?? res.body);

  if (parsed.url) {
    const ares = await call(audioRoute, mockReq(parsed.url), mockRes());
    const bytes = Buffer.isBuffer(ares.body) ? ares.body : Buffer.from(ares.body ?? '');
    const isMp3 = bytes.length > 1000 && bytes[0] === 0xFF && (bytes[1] & 0xE0) === 0xE0;
    check('audio route serves valid mp3', ares.head.code === 200 && isMp3, `code=${ares.head.code} bytes=${bytes.length}`);
  }

  // repeated speak of the same text+voice must reuse the in-session audio cache
  // (replay does not re-synthesize)
  {
    const res2 = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({ text: '你好，这是一个冒烟测试。', voice: 'zh-CN-XiaoxuanNeural' })), mockRes());
    const parsed2 = JSON.parse(res2.body);
    check('repeated speak reuses cached URL (no re-synthesize)', res2.head.code === 200 && parsed2.url === parsed.url && parsed2.cached === true, `first=${parsed.url} second=${parsed2.url} cached=${parsed2.cached}`);
  }

  // ?download=1 forces a Content-Disposition attachment on the audio asset
  if (parsed.url) {
    const dres = await call(audioRoute, mockReq(parsed.url + '?download=1'), mockRes());
    const cd = dres.head && dres.head.headers && dres.head.headers['Content-Disposition'];
    check('audio download sets Content-Disposition attachment', dres.head.code === 200 && /attachment/.test(cd || ''), cd);
  }

  const badRes = await call(audioRoute, mockReq('/dsh-tts-audio/nope'), mockRes());
  check('unknown audio id -> 404', badRes.head.code === 404);

  // M2 subset: long plain-Edge reads also stream progressively (jobId+chunks),
  // not a single blocking synthesis
  {
    const longEdge = '这是一段很长的文本用于验证 Edge 长读也走自适应分块渐进播放，避免等待整段合成。'.repeat(10);
    const er = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({
      text: longEdge, voice: 'zh-CN-XiaoxuanNeural', provider: 'edge-tts'
    })), mockRes());
    const ep = JSON.parse(er.body);
    check('long edge read returns chunked job (streaming subset)',
      er.head.code === 200 && typeof ep.jobId === 'string' && Array.isArray(ep.chunks) && ep.chunks.length >= 1,
      ep.jobId ? `jobId=${ep.jobId} chunks=${ep.chunks.length} total=${ep.total}` : er.body);
  }

  // Regression: fastFirst 1/3/2 chunk-swap. After /speak returns chunk 0, the
  // background prewarm of chunk 1 is still in flight — the old shared-nextIdx
  // code served parts[2] as want=1 (or orphaned parts[1] in ready with
  // more=false). Draining immediately must yield indices strictly 0..N-1.
  {
    const orderText = '第一段测试文本，用于验证分段顺序是否正确。'.repeat(9); // ~180 chars -> 3 parts
    const or = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({
      text: orderText, voice: 'zh-CN-XiaoxuanNeural', provider: 'edge-tts'
    })), mockRes());
    const op = JSON.parse(or.body);
    const orderNext = routes.find((r) => r.kind === 'exact' && r.path === '/dsh-tts-api/chunk-next');
    if (or.head.code === 200 && typeof op.jobId === 'string' && op.total > 2 && orderNext) {
      const seenIdx = [0];
      const seenUrls = [op.chunks[0]];
      let oMore = true;
      let oGuard = 0;
      while (oMore && oGuard++ < 20) {
        const nr = await call(orderNext, mockReq(`/dsh-tts-api/chunk-next?job=${op.jobId}`), mockRes());
        const np = JSON.parse(nr.body);
        if (np.url || np.skipped) { seenIdx.push(np.index); if (np.url) seenUrls.push(np.url); }
        oMore = !!np.more;
        if (np.done) break;
      }
      const expectIdx = seenIdx.map((_, i) => i);
      check('edge chunked job serves indices strictly 0..N-1 (no swap/drop)',
        JSON.stringify(seenIdx) === JSON.stringify(expectIdx) && seenIdx.length === op.total && oMore === false,
        `got [${seenIdx}] total=${op.total}`);
      check('edge chunked job serves distinct URLs',
        new Set(seenUrls).size === seenUrls.length, `distinct=${new Set(seenUrls).size}/${seenUrls.length}`);
    } else {
      check('edge ordering regression precondition: short chunked job', false, or.body.slice(0, 160));
    }
  }


}

check('retired RVC endpoints are absent', !routes.some(route => route.path?.startsWith('/dsh-tts-api/rvc-')));
for (const text of ['你好。', '这段长文本验证已移除的提供者在分段合成之前被拒绝。'.repeat(12)]) {
  const response = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({ text, provider: 'rvc' })), mockRes());
  check('removed RVC provider is rejected before synthesis', response.head.code === 400, response.body);
}

check('the diagnostics route is absent',
  !routes.some(route => route.path === '/dsh-tts-api/diagnose'));

// --- Edge worker concurrency cap ---
// Many simultaneous syntheses must queue instead of starting a process each;
// a request aborted while queued must leave the queue without running.
{
  const { createSlots } = plugin.__test || {};
  check('__test.createSlots hook exposed', typeof createSlots === 'function');
  if (typeof createSlots === 'function') {
    const run = createSlots(3);
    let active = 0;
    let peak = 0;
    let started = 0;
    const task = () => new Promise((resolve) => {
      started++;
      active++;
      peak = Math.max(peak, active);
      setTimeout(() => { active--; resolve(); }, 10);
    });
    const aborted = new AbortController();
    const all = [];
    for (let i = 0; i < 8; i++) all.push(run(task));
    const cancelled = run(task, aborted.signal).then(() => 'ran', () => 'aborted');
    aborted.abort();
    for (let i = 0; i < 4; i++) all.push(run(task));
    await Promise.all(all);
    check('Edge workers never exceed the concurrency cap', peak === 3, 'peak=' + peak);
    check('every queued Edge synthesis eventually runs', started === 12, 'started=' + started);
    check('an Edge synthesis aborted while queued never runs', (await cancelled) === 'aborted');
    // Slots must be free again after the burst.
    let late = 0;
    await Promise.all([run(async () => { late++; }), run(async () => { late++; })]);
    check('Edge worker slots are released after a burst', late === 2);
  }
}

// --- splitText hardening (smart sentence segmentation) ---
// URLs / emails / decimals / versions must never be split by the sentence
// splitter ('.' inside "3.14") or by hard cuts; a tiny trailing orphan chunk
// should merge back into the previous one.
{
  const { splitText } = plugin.__test || {};
  check('__test.splitText hook exposed', typeof splitText === 'function');
  if (typeof splitText === 'function') {
    const t1 = '访问 https://example.com/a.b.c 获取 3.14 版本并联系 test.user@example.com 获取 v2.0.1。'.repeat(12);
    const r1 = splitText(t1, 40);
    const joined1 = r1.join('');
    check('splitText: total content preserved', joined1.replace(/\s/g, '') === t1.replace(/\s/g, ''), `parts=${r1.length}`);
    check('splitText: URL never split mid-token', r1.every(p => !p.includes('example.com/a') || p.includes('https://example.com/a.b.c')), JSON.stringify(r1.slice(0, 2)));
    check('splitText: decimal never split (3.14)', r1.every(p => !/3\.1(?!4)/.test(p) && !/3\.(?!14)/.test(p)), JSON.stringify(r1.slice(0, 3)));
    check('splitText: email never split', r1.every(p => !p.includes('test.user@') || p.includes('test.user@example.com')), JSON.stringify(r1.slice(0, 3)));
    check('splitText: version never split (v2.0.1)', r1.every(p => !p.includes('2.0.1') || p.includes('v2.0.1')), undefined);

    // long unbroken latin run: hard cut slides back to a whitespace boundary
    const t2 = 'short segment '.repeat(60) + 'end.';
    const r2 = splitText(t2, 24);
    check('splitText: hard cuts land on word boundaries', r2.every(p => !p.trim().endsWith('ment') || p.includes('segment ')), `lengths=${r2.map(p => p.length).join(',')}`);

    // trailing tiny sentence merges into the previous chunk instead of stuttering
    const t3 = '这是一段足够长的中文测试文本，用来验证末尾孤儿短句是否被合并回前一块。好。';
    const r3 = splitText(t3, 30);
    check('splitText: tiny trailing chunk merged', r3.length === 2 && /好。$/.test(r3[1]) && /好。$/.test(r3[0]) === false, JSON.stringify(r3));

    // short text: single chunk, unchanged semantics
    const r4 = splitText('你好。', 30);
    check('splitText: short text stays one chunk', r4.length === 1 && r4[0] === '你好。', JSON.stringify(r4));

    // spanParts (for the paragraph directory): per-part char spans walk the source in
    // order; concatenated span slices reproduce the text minus whitespace.
    const spanOf = plugin.__test.spanParts;
    check('__test.spanParts exposed', typeof spanOf === 'function');
    if (typeof spanOf === 'function') {
      const st = '第一句。第二句很长很长，需要切块 Parece que sí。第三句。';
      const sp = splitText(st, 12);
      const ssp = spanOf(st, sp);
      const rebuilt = Array.isArray(ssp)
        ? ssp.map(([a, b]) => st.slice(a, b)).join('').replace(/\s/g, '')
        : null;
      check('spanParts: spans walk in order and rebuild the text',
        Array.isArray(ssp) && ssp.length === sp.length &&
        rebuilt === st.replace(/\s/g, ''),
        `parts=${sp.length} spans=${JSON.stringify(ssp)}`);
      check('spanParts: unwalkable parts return null (fallback signal)',
        spanOf('abc', ['zzz']) === null);
    }
  }
}

check('retired Cloud TTS routes are absent',
  !routes.some(route => route.path?.startsWith('/dsh-tts-api/cloud-')));
for (const text of ['你好。', '这段话用于测试已移除的合成服务。'.repeat(20)]) {
  const response = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({
    text, provider: 'google-cloud-tts',
  })), mockRes());
  check('retired Cloud TTS provider is rejected before synthesis', response.head.code === 400, response.body);
}

// Retired local providers cannot synthesize, even through direct API calls.
for (const provider of ['index-tts2', 'cosyvoice', 'gpt-sovits', 'local-piper']) {
  const response = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({
    provider, text: '这段长文本验证移除的引擎在分块前就被拒绝。'.repeat(12)
  })), mockRes());
  check(provider + ' is rejected before synthesis', response.head.code === 400, response.body);
}
check('retired local provider routes are absent', !routes.some(route =>
  /^\/dsh-tts-api\/(?:breeze(?!-(?:voices|connection|save)$)|index|cosy|gsv|piper|voice-pairs|discovery|services?)(?:-|$)/.test(route.path || '')));
// --- chunk job creation and hard failure before playback ---
{
  {
    const r1 = await call(speakRoute, mockReq('/dsh-tts-api/speak', JSON.stringify({
      text: '甲。乙。丙。丁。戊。己。庚。辛。壬。癸。子。丑。寅。卯。辰。巳。午。未。申。酉。戌。亥。金。木。水。火。土。天。地。玄。黄。宇。宙。洪。荒。日。月。盈。昃。辰。宿。列。张。寒。来。暑。往。秋。收。冬。藏。闰。余。成。岁。律。吕。调。阳。云。腾。致。雨。露。结。为。霜。金。生。丽。水。玉。出。昆。冈。剑。号。巨。阙。珠。称。夜。光。果。珍。李。柰。菜。重。芥。姜。海。咸。河。淡。鳞。潜。羽。翔。',
      voice: 'zh-CN-XiaoxuanNeural', provider: 'edge-tts'
    })), mockRes());
    check('chunk resilience harness: long edge job created', r1.head.code === 200 && !!JSON.parse(r1.body).jobId, r1.body.slice(0, 160));
    const { jobId } = JSON.parse(r1.body);
    if (jobId) {
      const next = routes.find(route => route.path === '/dsh-tts-api/chunk-next');
      const url = next.path + '?job=' + jobId;
      const cancelled = await call(next, mockReq(url + '&cancel=1'), mockRes());
      const after = await call(next, mockReq(url), mockRes());
      check('chunk cancellation releases the job',
        JSON.parse(cancelled.body).cancelled === true && JSON.parse(after.body).gone === true);
    }
  }

}

check('synthesis does not write a diagnostics log',
  !existsSync(path.join(process.env.DSH_TTS_HOME, 'cache', 'diag-recent.json')));

check('plugin does not register the retired approval alert endpoint',
  !routes.some(r => r.path === '/dsh-tts-api/notify'));
check('plugin does not subscribe to session events for approval alerts',
  !fakeEventListeners.has('session/event'));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length === 0 ? 0 : 1);
