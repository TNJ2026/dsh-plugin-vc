import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';

export function resolveElevenLabsKey(apiKeyOverride) {
  let apiKey = apiKeyOverride || process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    try {
      const envFile = readFileSync(new URL('../.env', import.meta.url), 'utf8');
      apiKey = parseEnv(envFile).ELEVENLABS_API_KEY?.trim();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return apiKey;
}

export function createElevenLabsClient(apiKeyOverride) {
  const apiKey = resolveElevenLabsKey(apiKeyOverride);
  if (!apiKey) {
    const error = new Error('Set ELEVENLABS_API_KEY in the server environment or the project .env file.');
    error.code = 'ELEVENLABS_KEY_MISSING';
    throw error;
  }
  return new ElevenLabsClient({ apiKey });
}
