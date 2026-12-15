const ENDPOINT = 'https://ark.cn-beijing.volces.com/api/v3/contents/generations';
const MODEL = 'doubao-seed-audio-1-5-261128';
const MAX_WAV_BYTES = 128 * 1024 * 1024;

function volcError(code, message, params = {}) {
  return Object.assign(new Error(message), { i18n: { code: 'host.volcengine' + code, params } });
}

export function volcengineConfig(custom) {
  const speed = custom?.speed ?? 1;
  const volume = custom?.volume ?? 1;
  const pitch = custom?.pitch ?? 0;
  const prompt = custom?.prompt === true;
  const speaker = !prompt && typeof custom?.speaker === 'string' ? custom.speaker.trim() : '';
  const description = !prompt && typeof custom?.description === 'string' ? custom.description.trim().slice(0, 500) : '';
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 2 ||
      !Number.isFinite(volume) || volume < 0.5 || volume > 2 ||
      !Number.isInteger(pitch) || Math.abs(pitch) > 12) {
    throw volcError('Config', '请检查火山方舟的语速、音量和音调。');
  }
  if (speaker && !/^[a-z0-9_-]{1,128}$/i.test(speaker)) {
    throw volcError('Speaker', '请输入有效的方舟参考音色 ID。');
  }
  return { speed, volume, pitch, prompt, speaker, description };
}

function apiError(status) {
  if (status === 401) return volcError('Auth', '火山方舟 API Key 无效。');
  if (status === 403 || status === 404) {
    return volcError('Permission', '请检查方舟 API Key 权限和 Seed-Audio 1.5 模型开通状态。');
  }
  if (status === 429) return volcError('Rate', '火山方舟请求过于频繁，请稍后重试。');
  return volcError('Http', '火山方舟音频生成失败（HTTP ' + status + '）。', { status });
}

function incompleteAudio() {
  return volcError('Audio', '火山方舟没有返回可播放的完整 WAV 音频。');
}

async function downloadWav(value, signal) {
  const url = typeof value === 'string' ? URL.parse(value) : null;
  if (!url || url.protocol !== 'https:' || url.hostname !== 'ark-acg-cn-beijing.tos-cn-beijing.volces.com' ||
      url.username || url.password || url.port) throw incompleteAudio();

  const parts = [];
  let size = 0;
  try {
    // The signed URL already authorizes this request. The Bearer key stays on Ark.
    const deadline = AbortSignal.timeout(30000);
    const response = await fetch(url, {
      redirect: 'error', signal: signal ? AbortSignal.any([signal, deadline]) : deadline
    });
    if (!response.ok || !response.body) throw incompleteAudio();
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_WAV_BYTES) throw incompleteAudio();
      parts.push(chunk);
    }
  } catch {
    throw incompleteAudio();
  }
  const wav = Buffer.concat(parts, size);
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' ||
      wav.toString('ascii', 8, 12) !== 'WAVE' || wav.readUInt32LE(4) + 8 > wav.length) throw incompleteAudio();
  return wav;
}

export async function requestVolcengineAudio(text, { speed, volume, pitch, prompt, speaker, description }, apiKey, signal) {
  if (!/^[\x21-\x7e]{1,1024}$/.test(apiKey || '')) throw volcError('Auth', '火山方舟 API Key 无效。');
  const narrator = speaker ? '用 @音频1 的音色逐字朗读以下台词。' : '一位声音清晰、语气自然的旁白逐字朗读以下台词。';
  const style = description ? '声音与表演要求：' + description + '\n' : '';
  const input = prompt ? text : narrator + '仅生成旁白，不加音乐或音效。\n' + style + '台词开始\n' + text + '\n台词结束';
  if (input.length > 10000 && Array.from(input).length > 10000) {
    throw volcError('TextLimit', '火山方舟的单次音频提示词最多支持 10000 字符。');
  }

  const content = [{ type: 'text', text: input }];
  if (speaker) content.unshift({ type: 'audio_url', role: 'reference_audio', audio_url: { url: 'speaker://' + speaker } });
  let response;
  let body;
  try {
    const deadline = AbortSignal.timeout(prompt ? 360000 : 150000);
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        content,
        output_format: 'wav',
        audio_config: {
          sample_rate: 44100,
          speech_rate: Math.round((speed - 1) * 100),
          loudness_rate: Math.round((volume - 1) * 100),
          pitch_rate: pitch,
        },
        watermark: false,
      }),
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    body = await response.json().catch(() => null);
  } catch {
    throw volcError('Network', '连接火山方舟音频接口失败或超时，请稍后重试。');
  }
  if (!response.ok) throw apiError(response.status);
  signal?.throwIfAborted();
  return downloadWav(body?.content?.audios?.[0]?.url, signal);
}
