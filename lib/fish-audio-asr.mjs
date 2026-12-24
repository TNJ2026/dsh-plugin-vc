import { Readable } from 'node:stream';
import { FishAudioClient } from 'fish-audio';

const MODEL = 'transcribe-stream-2';
const SAMPLE_RATE = 16000;
const FRAME_SAMPLES = 640;
const MAX_QUEUED_FRAMES = 100;
const TIMEOUT_MS = 10000;

export function fishAudioAsrErrorCode(error) {
  const status = error?.statusCode;
  const close = error?.closeCode;
  if (status === 401 || status === 403) return 'host.fishAudioAsrAuth';
  if (status === 402 || close === 4002) return 'host.fishAudioPlan';
  if (status === 429) return 'host.fishAudioRate';
  return 'host.fishAudioAsrConnection';
}

function asrError(code = 'host.fishAudioAsrConnection') {
  return Object.assign(new Error('Fish Audio speech recognition failed'), { i18n: { code } });
}

export function openFishAudioAsr(apiKey, client = new FishAudioClient({ apiKey })) {
  const audio = new Readable({ objectMode: true, read() {} });
  const stream = client.speechToText.convertRealtime({
    model: MODEL, sample_rate: SAMPLE_RATE, turn_detection: 'manual',
    drafts: true, diarize: false, results: { tag_audio_events: false },
  }, audio, { timeoutInSeconds: TIMEOUT_MS / 1000 });
  const ready = Promise.withResolvers();
  ready.promise.catch(() => {});
  const turns = new Map();
  let final;
  let failure;
  let timer;

  function dispose(reason = asrError()) {
    if (failure) return;
    failure = reason;
    clearTimeout(timer);
    ready.reject(reason);
    final?.reject(reason);
    audio.destroy();
    stream.close();
  }

  function waitForResponse() {
    timer = setTimeout(dispose, TIMEOUT_MS);
    timer.unref();
  }

  function transcript(includeDraft) {
    return [...turns].sort(([a], [b]) => a - b)
      .map(([, turn]) => includeDraft || turn.committed ? turn.text : '').filter(Boolean).join(' ');
  }

  waitForResponse();
  void (async () => {
    try {
      for await (const event of stream) {
        if (event.type === 'session_started') {
          if (event.config?.model !== MODEL) throw asrError();
          clearTimeout(timer);
          ready.resolve();
        } else if (event.type === 'draft' || event.type === 'committed') {
          const index = event.turn_index;
          if (!Number.isSafeInteger(index) || index < 0 || typeof event.text !== 'string') throw asrError();
          const committed = event.type === 'committed';
          if (committed && event.degraded && event.user_turn !== false) throw asrError();
          if (committed || !turns.get(index)?.committed) {
            turns.set(index, { text: event.user_turn === false ? '' : event.text.trim(), committed });
          }
        } else if (event.type === 'session_done' && final) {
          clearTimeout(timer);
          final.resolve(transcript(false));
          return;
        }
      }
      dispose();
    } catch (error) {
      dispose(error?.i18n ? error : asrError(fishAudioAsrErrorCode(error)));
    }
  })();

  return {
    ready: ready.promise,
    async feed(samples, cancelled) {
      await ready.promise;
      if (failure) throw failure;
      if (final || cancelled()) return '';
      if (audio.readableLength + Math.ceil(samples.length / FRAME_SAMPLES) > MAX_QUEUED_FRAMES) {
        throw asrError('host.voiceInputBusy');
      }
      for (let start = 0; start < samples.length; start += FRAME_SAMPLES) {
        const frame = samples.subarray(start, start + FRAME_SAMPLES);
        const pcm = Buffer.allocUnsafe(frame.length * 2);
        for (let i = 0; i < frame.length; i++) {
          const value = frame[i];
          pcm.writeInt16LE(Math.round(value * (value < 0 ? 32768 : 32767)), i * 2);
        }
        audio.push(pcm);
      }
      return transcript(true);
    },
    async finish() {
      await ready.promise;
      if (failure) throw failure;
      if (final) return final.promise;
      final = Promise.withResolvers();
      final.promise.catch(() => {});
      waitForResponse();
      audio.push(null);
      return final.promise;
    },
    dispose,
  };
}
