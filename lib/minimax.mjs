const ORIGIN = 'https://api.minimax.cn';
const DEFAULT_VOICE = 'male-qn-qingse';
const MODELS = new Set([
  'speech-2.8-turbo', 'speech-2.8-hd', 'speech-2.6-turbo', 'speech-2.6-hd',
  'speech-02-turbo', 'speech-02-hd', 'speech-01-turbo', 'speech-01-hd'
]);

function failure(code, message, params) {
  return Object.assign(new Error(message), { i18n: { code: 'host.minimax' + code, params: params || {} } });
}

function badRequest() {
  return failure('BadRequest', '请检查 MiniMax 音色、模型、文本及合成参数。');
}

function validVoice(voice) {
  return typeof voice === 'string' && voice.length > 0 && voice.length <= 256 && !/[\x00-\x1f\x7f]/.test(voice);
}

export function minimaxConfig(voice, custom) {
  const voiceId = custom?.voice ?? voice ?? DEFAULT_VOICE;
  const model = custom?.model ?? 'speech-2.8-turbo';
  const speed = custom?.speed ?? 1;
  const volume = custom?.volume ?? 1;
  const pitch = custom?.pitch ?? 0;
  if (!validVoice(voiceId) || !MODELS.has(model) ||
      !Number.isFinite(speed) || speed < 0.5 || speed > 2 ||
      !Number.isFinite(volume) || volume <= 0 || volume > 10 ||
      !Number.isInteger(pitch) || pitch < -12 || pitch > 12) throw badRequest();
  return { voiceId, model, speed, volume, pitch };
}

function serviceError(status, code) {
  if (status === 401 || status === 403 || [1004, 2049].includes(code)) {
    return failure('Auth', 'MiniMax API 密钥无效或没有所需权限。');
  }
  if (status === 402 || [1008, 2053, 2061, 2067, 2068].includes(code)) {
    return failure('Quota', 'MiniMax 余额或额度不足，或当前套餐不支持所选模型。');
  }
  if (status === 429 || [1002, 1045, 2045, 2062].includes(code)) {
    return failure('Rate', 'MiniMax 请求过于频繁，请稍后重试。');
  }
  if ([400, 404, 422].includes(status) || [1042, 2013, 20132, 2014, 2022, 2042, 2043, 2054, 2069].includes(code)) {
    return badRequest();
  }
  // Only relay the numeric code. Upstream diagnostics can include request data.
  if (Number.isSafeInteger(code) && code !== 0) {
    return failure('ServiceCode', 'MiniMax 请求失败（错误码 ' + code + '）。', { code });
  }
  return failure('Http', 'MiniMax 接口返回异常（HTTP ' + status + '）。', { status });
}

function connectionError(error) {
  if (error?.name === 'TimeoutError' || ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'].includes(error?.cause?.code)) {
    return failure('Timeout', '连接 MiniMax 接口超时，请稍后重试。');
  }
  return failure('Network', '无法连接 MiniMax 接口，请检查到 api.minimax.cn 的网络连接。');
}

async function request(path, payload, apiKey, timeout, signal) {
  const deadline = AbortSignal.timeout(timeout);
  let response;
  let body;
  try {
    response = await fetch(ORIGIN + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    body = await response.json().catch(error => {
      if (error instanceof SyntaxError) return null;
      throw error;
    });
  } catch (error) {
    throw connectionError(error);
  }
  const code = body?.base_resp?.status_code;
  if (!response.ok || code !== 0) throw serviceError(response.status, code);
  return body;
}

export async function minimaxVoices(apiKey) {
  const load = () => request('/v1/get_voice', { voice_type: 'all' }, apiKey, 15000);
  const data = await load().catch(error => {
    const { code, params } = error.i18n ?? {};
    const interrupted = code === 'host.minimaxTimeout' || code === 'host.minimaxNetwork';
    const unavailable = code === 'host.minimaxHttp' && [502, 503, 504].includes(params?.status);
    if (!interrupted && !unavailable) throw error;
    return load();
  });
  const voices = new Map();
  for (const [category, entries] of [['system', data.system_voice], ['account', data.voice_cloning], ['account', data.voice_generation]]) {
    if (!Array.isArray(entries)) continue;
    for (const voice of entries) {
      const id = voice?.voice_id;
      if (!validVoice(id) || voices.has(id)) continue;
      const name = typeof voice.voice_name === 'string' ? voice.voice_name.trim().slice(0, 160) : '';
      voices.set(id, { id, name: name || id, category });
    }
  }
  return [...voices.values()];
}

export async function requestMinimaxAudio(text, { voiceId, model, speed, volume, pitch }, apiKey, signal) {
  if (text.length >= 10000) throw badRequest();
  const body = await request('/v1/t2a_v2', {
    text, model, stream: false, output_format: 'hex',
    voice_setting: { voice_id: voiceId, speed, vol: volume, pitch },
    audio_setting: { format: 'mp3', sample_rate: 32000, bitrate: 128000, channel: 1 },
  }, apiKey, 45000, signal);
  const hex = body.data?.audio;
  if (typeof hex !== 'string' || !hex.length || hex.length % 2 || /[^a-f0-9]/i.test(hex)) {
    throw failure('NoAudio', 'MiniMax 没有返回有效音频。');
  }
  return Buffer.from(hex, 'hex');
}
