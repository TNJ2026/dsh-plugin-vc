import { createRequire } from 'node:module';
import path from 'node:path';
import { parentPort, workerData as directory } from 'node:worker_threads';

const sampleRate = 16000;
const streams = new Map();
const tail = new Float32Array(Math.round(sampleRate * 0.5));
let recognizer;

const loadAddon = () => createRequire(import.meta.url)('sherpa-onnx-node');

function prepare() {
  const { OnlineRecognizer } = loadAddon();
  recognizer = new OnlineRecognizer({
    featConfig: { sampleRate, featureDim: 80 },
    modelConfig: {
      transducer: {
        encoder: path.join(directory, 'encoder.int8.onnx'),
        decoder: path.join(directory, 'decoder.onnx'),
        joiner: path.join(directory, 'joiner.int8.onnx'),
      },
      tokens: path.join(directory, 'tokens.txt'),
      numThreads: 2,
      provider: 'cpu',
    },
    decodingMethod: 'greedy_search',
    enableEndpoint: false,
  });
}

function decode(action, id, samples) {
  if (action === 'probe') { loadAddon(); return ''; }
  if (action === 'prepare') { prepare(); return ''; }
  let stream = streams.get(id);
  if (action === 'reset') { streams.delete(id); return ''; }
  if (action === 'feed') {
    if (!stream) {
      stream = recognizer.createStream();
      streams.set(id, stream);
    }
    stream.acceptWaveform({ samples, sampleRate });
  } else {
    if (!stream) return '';
    streams.delete(id);
    stream.acceptWaveform({ samples: tail, sampleRate });
    stream.inputFinished();
  }
  while (recognizer.isReady(stream)) recognizer.decode(stream);
  return recognizer.getResult(stream).text.trim();
}

parentPort.on('message', ({ requestId, action, id, samples }) => {
  try {
    parentPort.postMessage({ requestId, text: decode(action, id, samples) });
  } catch (error) {
    parentPort.postMessage({ requestId, error: true, message: String(error?.message || error).slice(0, 500) });
  }
});
