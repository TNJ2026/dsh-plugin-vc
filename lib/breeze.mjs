// Breeze TTS 2: the host owns the verified endpoint and the reference library.
import { constants, openSync, closeSync, fstatSync, lstatSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { isIPv4 } from 'node:net';
import { createHash } from 'node:crypto';

function failure(code) {
  return Object.assign(new Error('Breeze TTS 2 synthesis failed'), { i18n: { code, params: {} } });
}

export function breezeEndpoint(host, port) {
  if (typeof host !== 'string' || !isIPv4(host) || !/^(?:127\.0\.0\.1|10\..+|192\.168\..+|172\.(?:1[6-9]|2[0-9]|3[01])\..+)$/.test(host) ||
      !['string', 'number'].includes(typeof port) || !/^[1-9]\d{0,4}$/.test(String(port)) || Number(port) > 65535) {
    throw failure('host.breezeEndpoint');
  }
  return { host, port: Number(port) };
}

function endpointOrigin({ host, port }) {
  return `http://${host}:${port}`;
}

function validName(name) {
  return typeof name === 'string' && /^[\p{L}\p{N}_-][\p{L}\p{N} _.-]{0,119}$/u.test(name);
}

export function breezeVoices(directory) {
  if (!lstatSync(directory, { throwIfNoEntry: false })?.isDirectory()) return [];
  const files = new Set(readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => entry.name));
  return [...files].filter(file => file.endsWith('.wav') && files.has(file.slice(0, -4) + '.txt'))
    .map(file => file.slice(0, -4)).filter(validName).sort().slice(0, 500);
}

function referenceFile(directory, file, limit) {
  const target = path.join(directory, file);
  if (!lstatSync(target).isFile()) throw failure('host.breezeReference');
  const fd = openSync(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || !stat.size || stat.size > limit) throw failure('host.breezeReference');
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

export function saveBreezeVoice(directory, name, preview) {
  if (!validName(name)) throw failure('host.breezeName');
  if (!preview || !preview.text.trim() || Buffer.byteLength(preview.text) > 8192)
    throw failure('host.breezePreview');
  if (!lstatSync(directory).isDirectory() || breezeVoices(directory).length >= 500)
    throw failure('host.breezeWrite');
  const audio = referenceFile(path.dirname(preview.file), path.basename(preview.file), 8 * 1024 * 1024);
  const wav = path.join(directory, name + '.wav');
  const txt = path.join(directory, name + '.txt');
  const options = { flag: 'wx', mode: 0o600 };
  const created = [];
  try {
    for (const [file, content] of [[wav, audio], [txt, preview.text]]) {
      const fd = openSync(file, options.flag, options.mode);
      created.push(file);
      try { writeFileSync(fd, content); } finally { closeSync(fd); }
    }
  } catch (error) {
    for (const file of created) unlinkSync(file);
    throw failure(error.code === 'EEXIST' ? 'host.breezeDuplicate' : 'host.breezeWrite');
  }
}

export function breezeConfig(custom, directory, endpoint = breezeEndpoint('127.0.0.1', process.env.DSH_BREEZE_PORT || 7860)) {
  const { mode = 'design', instruction = '', reference = '' } = custom || {};
  if (!['design', 'clone'].includes(mode) || typeof instruction !== 'string' || instruction.length > 500) {
    throw failure('host.breezeConfig');
  }
  const config = { origin: endpointOrigin(endpoint), instruction: instruction.trim() };
  if (mode === 'clone') {
    try {
      if (!validName(reference) || !lstatSync(directory).isDirectory()) throw failure('host.breezeReference');
      const wav = referenceFile(directory, reference + '.wav', 8 * 1024 * 1024);
      const transcript = referenceFile(directory, reference + '.txt', 8192).toString('utf8').trim();
      if (!transcript || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
        throw failure('host.breezeReference');
      }
      config.reference = { wav, transcript };
    } catch {
      throw failure('host.breezeReference');
    }
  }
  return config;
}

export function breezeCacheKey(config) {
  const hash = createHash('sha256').update(JSON.stringify([config.origin, config.instruction, config.reference?.transcript]));
  if (config.reference) hash.update(config.reference.wav);
  return hash.digest('hex');
}

export async function breezeHealthy(endpoint) {
  try {
    const response = await fetch(endpointOrigin(endpoint) + '/health', { redirect: 'error', signal: AbortSignal.timeout(2500) });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return false;
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > 8192) return false;
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))?.status === 'ok';
  } catch { return false; }
}

// Breeze returns raw mono PCM16LE. The web player, download and cache expect a complete audio file.
function wrapWav(pcm, rate) {
  const header = Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

export async function requestBreezeAudio(text, config, signal) {
  const form = new FormData();
  form.set('text', text);
  if (config.instruction) form.set('instruction', config.instruction);
  form.set('cfg_scale', config.instruction ? '4' : '1');
  if (config.reference) {
    form.set('ref_audio', new Blob([config.reference.wav], { type: 'audio/wav' }), 'reference.wav');
    form.set('ref_text', config.reference.transcript);
  }
  const timeout = AbortSignal.timeout(180000);
  try {
    const response = await fetch(config.origin + '/v1/audio/speech', {
      method: 'POST', body: form, redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const rate = Number(response.headers.get('x-sample-rate') || 24000);
    if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'audio/pcm' ||
        (response.headers.get('x-sample-format') || 's16le') !== 's16le' ||
        !Number.isInteger(rate) || rate < 8000 || rate > 96000 || !response.body) {
      await response.body?.cancel();
      throw failure(response.status === 409 ? 'host.breezeBusy' : 'host.breezeAudio');
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > 32 * 1024 * 1024) throw failure('host.breezeAudio');
      chunks.push(chunk);
    }
    if (!bytes || bytes % 2) throw failure('host.breezeAudio');
    return wrapWav(Buffer.concat(chunks, bytes), rate);
  } catch (error) {
    signal?.throwIfAborted();
    if (error?.i18n) throw error;
    throw failure(timeout.aborted ? 'host.breezeTimeout' : 'host.breezeOffline');
  }
}
