import { AudioFormat, CommitStrategy, RealtimeEvents } from '@elevenlabs/elevenlabs-js';
import { createElevenLabsClient } from './elevenlabs.mjs';
import { volcengineAsrErrorCode } from './volcengine-asr.mjs';
import { VOICE_TAG_GUIDANCE } from './voice-tags.mjs';

const routePath = '/dsh-tts-api/voice-chat/asr';
const localRoutePath = routePath + '/zipformer2';
const volcengineRoutePath = routePath + '/volcengine';
const modeRoutePath = '/dsh-tts-api/voice-chat/mode';
const SAMPLE_RATE = 16000;
const MAX_AUDIO_BYTES = SAMPLE_RATE * 4;
const REQUEST_TIMEOUT_MS = 10000;
const SESSION_IDLE_MS = 30000;
const MODE_LIFETIME_MS = 30_000;

export function acceptsOrigin(req) {
  const { origin, host } = req.headers ?? {};
  return origin === undefined || origin === 'dsh-app://app' ||
    (typeof host === 'string' && (origin === 'http://' + host || origin === 'https://' + host));
}

export function createVoiceChatMode() {
  const sessions = new Map();

  function current(id) {
    const entry = sessions.get(id);
    if (entry && entry.expiresAt > Date.now()) return entry;
    sessions.delete(id);
  }

  return {
    contextText({ session, agent }) {
      const id = session?.id ?? agent?.session?.id;
      if (!id) return '';
      const entry = current(id);
      if (!entry) return 'DSH 实时对话：关闭。';
      if (!entry.audioTags) return 'DSH 实时对话：开启。当前朗读模型使用普通文字回复。';
      return `DSH 实时对话：开启。当前朗读模型支持语气标签。以下是内置的 Fish Audio 方括号标签，也是 ElevenLabs Eleven v4 的默认候选列表，实际表达效果随模型和音色而异。按语境选择英文标签，通常放在句首，每句最多一个主情绪标签；重音、停顿和音效标签放在需要生效的位置。普通文字也可以直接朗读，无需等待额外口令。\n${VOICE_TAG_GUIDANCE}`;
    },
    register(webServer, writeJson) {
      const unregister = webServer.register({
        kind: 'exact', path: modeRoutePath, method: 'POST',
        handler(req, res) {
          if (!acceptsOrigin(req)) { writeJson(res, 403, { error: 'Origin rejected' }); return; }
          if (req.method !== 'POST') { writeJson(res, 405, { error: 'POST required' }); return; }
          const params = new URL(req.url || modeRoutePath, 'http://localhost').searchParams;
          const action = params.get('action');
          const id = params.get('session');
          const token = params.get('token');
          const tags = params.get('audioTags');
          if (!['start', 'refresh', 'stop'].includes(action) || !id || id.length > 128 ||
              !/^[0-9a-f-]{36}$/.test(token || '') || (action !== 'stop' && tags !== '0' && tags !== '1')) {
            writeJson(res, 400, { error: 'Invalid voice conversation state' });
            return;
          }
          const entry = current(id);
          if (action === 'stop') {
            if (entry?.token === token) sessions.delete(id);
          } else {
            if (action === 'refresh' && !entry) {
              writeJson(res, 404, { error: 'Voice conversation expired' });
              return;
            }
            if (action === 'refresh' && entry.token !== token) {
              writeJson(res, 409, { error: 'Voice conversation replaced' });
              return;
            }
            if (sessions.size >= 128 && !entry) {
              for (const key of sessions.keys()) current(key);
              if (sessions.size >= 128) {
                writeJson(res, 503, { error: 'Voice conversation state is busy' });
                return;
              }
            }
            sessions.set(id, { token, audioTags: tags === '1', expiresAt: Date.now() + MODE_LIFETIME_MS });
          }
          writeJson(res, 200, { ok: true });
        },
      });
      return () => { unregister(); sessions.clear(); };
    },
  };
}

function asrError(code) {
  return Object.assign(new Error('Speech recognition failed'), { code });
}

function startElevenLabsSession(client) {
  const ready = Promise.withResolvers();
  // Reset or a failed handshake may settle before the HTTP caller starts waiting.
  ready.promise.catch(() => {});
  const state = { ready: ready.promise, partial: '', committed: [], samples: 0 };
  let phaseTimer;
  state.close = (error = asrError('ASR_CONNECTION')) => {
    if (state.error) return;
    state.error = error;
    clearTimeout(phaseTimer);
    ready.reject(error);
    state.final?.reject(error);
    state.connection?.close();
  };
  state.dispose = () => state.close();

  phaseTimer = setTimeout(() => state.close(), REQUEST_TIMEOUT_MS);
  phaseTimer.unref();
  void (async () => {
    try {
      const connection = await client.speechToText.realtime.connect({
        modelId: 'scribe_v3_live', audioFormat: AudioFormat.PCM_16000,
        sampleRate: SAMPLE_RATE, commitStrategy: CommitStrategy.MANUAL,
      });
      state.connection = connection;
      connection.on(RealtimeEvents.ERROR, error => {
        const type = error?.message_type;
        if (type === RealtimeEvents.INSUFFICIENT_AUDIO_ACTIVITY && state.final) {
          state.final.resolve(state.committed.join(' '));
          return;
        }
        const status = type === undefined && error?.message?.match(/^Unexpected server response: (\d{3})$/)?.[1];
        if (type === RealtimeEvents.AUTH_ERROR || status === '401' || status === '403') state.close(asrError('ASR_AUTH'));
        else if (type === RealtimeEvents.QUOTA_EXCEEDED || status === '402') state.close(asrError('ASR_QUOTA'));
        else if (type === RealtimeEvents.RATE_LIMITED || status === '429') state.close(asrError('ASR_BUSY'));
        else if (type === RealtimeEvents.UNACCEPTED_TERMS_ERROR) state.close(asrError('ASR_TERMS'));
        else state.close();
      });
      connection.on(RealtimeEvents.CLOSE, () => state.close());
      if (state.error) {
        connection.close();
        return;
      }
      connection.on(RealtimeEvents.SESSION_STARTED, () => {
        clearTimeout(phaseTimer);
        ready.resolve(connection);
      });
      connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, ({ text }) => { state.partial = text || ''; });
      connection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, ({ text }) => {
        if (text?.trim()) state.committed.push(text.trim());
        state.partial = '';
        state.final?.resolve(state.committed.join(' '));
      });
    } catch {
      state.close();
    }
  })();

  state.finish = async () => {
    if (state.final) return state.final.promise;
    const connection = await state.ready;
    if (state.error) throw state.error;
    if (state.final) return state.final.promise;
    state.final = Promise.withResolvers();
    state.final.promise.catch(() => {});
    phaseTimer = setTimeout(() => state.close(), REQUEST_TIMEOUT_MS);
    phaseTimer.unref();
    // Scribe processes its first window after about two seconds of audio.
    let missing = Math.max(0, SAMPLE_RATE * 2 - state.samples);
    while (missing > 0) {
      const padding = Math.min(missing, SAMPLE_RATE);
      connection.send({ audioBase64: Buffer.alloc(padding * 2).toString('base64') });
      missing -= padding;
    }
    connection.commit();
    return state.final.promise;
  };
  state.feed = async (samples, cancelled) => {
    const connection = await state.ready;
    if (state.error) throw state.error;
    if (state.final || cancelled()) return '';
    const pcm = Buffer.allocUnsafe(samples.length * 2);
    for (let i = 0; i < samples.length; i++) {
      const value = samples[i];
      pcm.writeInt16LE(Math.round(value * (value < 0 ? 32768 : 32767)), i * 2);
    }
    connection.send({ audioBase64: pcm.toString('base64') });
    state.samples += samples.length;
    return [...state.committed, state.partial].filter(Boolean).join(' ');
  };
  return state;
}

export function registerVoiceChatAsr(webServer, writeJson, makeClient = createElevenLabsClient, local, volcengine) {
  const sessions = new Map();
  const closedIds = new Map();
  let disposed = false;

  function closeSession(id, cancelled = true) {
    const session = sessions.get(id);
    if (session) session.cancelled = cancelled;
    clearTimeout(session?.idleTimer);
    session?.engine.dispose();
    sessions.delete(id);
    closedIds.set(id, Date.now());
    if (closedIds.size > 128) closedIds.delete(closedIds.keys().next().value);
  }

  async function handle(req, res, provider) {
    if (!acceptsOrigin(req)) {
      writeJson(res, 403, { error: 'Origin rejected' });
      return;
    }
    if (req.method !== 'POST') {
      writeJson(res, 405, { error: 'POST required' });
      return;
    }
    const params = new URL(req.url || routePath, 'http://localhost').searchParams;
    const action = params.get('action');
    const id = params.get('id');
    if (!['prepare', 'feed', 'finish', 'reset'].includes(action) || (action !== 'prepare' && !/^[0-9a-f]{32}$/.test(id || ''))) {
      writeJson(res, 400, { error: 'Invalid ASR action or session' });
      return;
    }
    let samples;
    if (action === 'feed') {
      if (req.headers?.['content-type'] !== 'application/octet-stream') {
        writeJson(res, 415, { error: 'Expected float PCM audio' });
        return;
      }
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > MAX_AUDIO_BYTES) {
          writeJson(res, 413, { error: 'Audio chunk too large' });
          return;
        }
        chunks.push(chunk);
      }
      if (!length || length % 4) {
        writeJson(res, 400, { error: 'Invalid PCM length' });
        return;
      }
      const audio = Buffer.concat(chunks, length);
      samples = new Float32Array(length / 4);
      for (let offset = 0; offset < length; offset += 4) {
        const value = audio.readFloatLE(offset);
        if (!Number.isFinite(value) || Math.abs(value) > 1) {
          writeJson(res, 400, { error: 'Invalid PCM samples' });
          return;
        }
        samples[offset / 4] = value;
      }
    }
    let session = sessions.get(id);
    if (session && session.provider !== provider) {
      writeJson(res, 409, { error: 'ASR provider changed for this session' });
      return;
    }
    const useLocal = provider === 'zipformer2';
    const useVolcengine = provider === 'volcengine';
    try {
      let text = '';
      if (disposed) throw asrError('ASR_CONNECTION');
      if (useLocal && !local) throw asrError('ZIPFORMER_RUNTIME');
      if (action === 'prepare') {
        if (useLocal) await local.prepare();
        else if (useVolcengine) volcengine.prepare(params.get('resource') ?? undefined);
        else makeClient();
      } else if (action === 'reset') closeSession(id);
      else if (action === 'finish') {
        if (session) {
          session.final ??= session.engine.finish();
          try {
            text = await session.final;
            if (session.cancelled) throw asrError(useLocal ? 'ZIPFORMER_RUNTIME' : 'ASR_CONNECTION');
          } finally {
            if (sessions.get(id) === session) closeSession(id, false);
          }
        }
      } else if (!res.destroyed && (!closedIds.has(id) || Date.now() - closedIds.get(id) > SESSION_IDLE_MS)) {
        if (!session) {
          if (sessions.size >= 8) throw asrError('ASR_BUSY');
          const engine = useLocal ? local.open(id) : useVolcengine
            ? volcengine.open(params.get('resource') ?? undefined) : startElevenLabsSession(makeClient());
          session = { provider, engine, samples: 0 };
          sessions.set(id, session);
        }
        if (!session.final) {
          session.samples += samples.length;
          if (session.samples > SAMPLE_RATE * 35) {
            closeSession(id);
            writeJson(res, 413, { error: 'ASR utterance too long' });
            return;
          }
          clearTimeout(session.idleTimer);
          session.idleTimer = setTimeout(() => closeSession(id), SESSION_IDLE_MS);
          session.idleTimer.unref();
          text = await session.engine.feed(samples, () => res.destroyed || sessions.get(id) !== session);
          if (sessions.get(id) !== session) throw asrError(useLocal ? 'ZIPFORMER_RUNTIME' : 'ASR_CONNECTION');
        }
      }
      if (!res.destroyed) writeJson(res, 200, { text });
    } catch (error) {
      if (session && sessions.get(id) === session) closeSession(id);
      const codes = {
        ELEVENLABS_KEY_MISSING: 'host.elevenlabsNoKey',
        ASR_AUTH: 'host.voiceChatAuth', ASR_QUOTA: 'host.voiceChatQuota',
        ASR_BUSY: 'host.elevenlabsRate', ASR_TERMS: 'host.voiceChatTerms',
        ZIPFORMER_MODEL: 'host.zipformerModel', ZIPFORMER_RUNTIME: 'host.zipformerRuntime',
      };
      const code = (useLocal || useVolcengine) && error?.code === 'ASR_BUSY' ? 'host.voiceInputBusy'
        : error?.i18n?.code || codes[error?.code] || (useLocal ? 'host.zipformerRuntime'
          : useVolcengine ? volcengineAsrErrorCode(error) : 'host.voiceChatConnection');
      if (!res.destroyed) writeJson(res, 502, { error: 'Speech recognition failed', i18n: { code } });
    }
  }
  const unregister = webServer.register({
    kind: 'exact', path: routePath, method: 'POST',
    handler: (req, res) => handle(req, res, 'elevenlabs'),
  });
  // Old hosts have no local route and cannot mistake local audio for cloud audio.
  const unregisterLocal = webServer.register({
    kind: 'exact', path: localRoutePath, method: 'POST',
    handler: (req, res) => handle(req, res, 'zipformer2'),
  });
  const unregisterVolcengine = volcengine && webServer.register({
    kind: 'exact', path: volcengineRoutePath, method: 'POST',
    handler: (req, res) => handle(req, res, 'volcengine'),
  });
  return () => {
    disposed = true;
    for (const id of sessions.keys()) closeSession(id);
    local?.dispose();
    unregisterVolcengine?.();
    unregisterLocal();
    unregister();
  };
}
