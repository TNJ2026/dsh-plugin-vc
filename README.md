# Voice Conversation for DeepSeek Harness

[简体中文](README.zh.md)

Voice Conversation adds message read-aloud, selected-text playback, and real-time voice conversation to DeepSeek Harness (DSH). Try speech output with Edge TTS, or choose another provider in **Settings → Voice Conversation**.

## Install

You need DeepSeek Harness 0.3.0-rc.1 or later and Node.js 22 or later. All plugin HTTP routes require the host's built-in authentication. Starting with v0.11.2, stable releases are distributed as GitHub Release archives rather than npm registry updates. Install the [latest release archive](https://github.com/TNJ2026/dsh-plugin-vc/releases/latest/download/dsh-plugin-vc.tgz) into the profile you use.

```sh
dsh plugin --profile web add https://github.com/TNJ2026/dsh-plugin-vc/releases/latest/download/dsh-plugin-vc.tgz
```

For development, install the local checkout instead. The examples use the `web` profile.

```sh
dsh plugin --profile web add "file:/path/to/dsh-plugin-vc"
```

Replace the example path with the absolute path to this directory, then restart DSH. Open **Settings → Voice Conversation**. On older builds, look under **Settings → Plugins**. When switching installation sources, remove the existing copy from the same profile before adding the replacement. Both copies register the same plugin ID. Existing npm installs must switch source to receive GitHub-only updates; catalog update notices additionally depend on the catalog using the Release archive as its installation source.

The package identifier is `@tnj2026/dsh-plugin-vc`.

## Read messages aloud

- Click the speaker button on an assistant reply to read it aloud, or select text and choose **Read selection**.
- Turn on **Auto-read** to listen to new replies as they finish.
- Use the player to pause, resume, change playback speed, or stop. Long replies start playing while later chunks are synthesized. The paragraph list scrolls to the corresponding text without seeking in the audio.

### Speech output

| Provider | Setup | Voice options |
|---|---|---|
| Edge TTS (default) | No API key | Pick an Edge voice and adjust rate, pitch, and volume |
| ElevenLabs | API key or `ELEVENLABS_API_KEY` | Choose a voice and model from your account |
| Fish Audio | API key or `FISH_API_KEY` | Use the service default, an account voice, or a public voice |
| MiniMax | API key or `MINIMAX_API_KEY` | Choose a system or account voice, or enter a voice ID |
| Volcengine Ark | API key or `ARK_API_KEY` | Use Seed-Audio 1.5 for narration, voice descriptions, or audio-prompt previews |
| Breeze TTS 2 (local or LAN) | Enter the IPv4 address and port, then select **Test and save** | Design a voice from a description or clone one from a WAV file and transcript |

Select a provider under **Voice Output**. For a provider that requires an API key, enter it and choose **Verify and save**, or set the listed variable in the DSH host environment. Use the voice test to preview your selection. Verification for some providers and voice previews may count toward account usage.

The **Platform** group lists Edge TTS, ElevenLabs, Fish Audio, MiniMax and Volcengine Ark. The **Local** group lists Breeze TTS 2.

### Save and reuse a Breeze TTS 2 voice

1. Select Breeze TTS 2, enter the IPv4 address and port of your local or LAN server, then select **Test and save**.
2. Under **Voice design**, describe the voice and preview a short sentence in the voice test above. Enter a name and select **Save voice**.
3. The plugin saves the preview recording and transcript locally in `data/breeze-voices/`, switches to **Voice cloning** and selects the saved voice. Select it again later from the reference voice list. Use the optional style field to adjust tone and pace.

## Have a voice conversation

Choose a **Voice Input** provider. With an empty composer and no task running, start **Voice Conversation** from the composer and allow microphone access. The transcript appears as you speak. A short pause sends it automatically, and DSH reads the reply aloud with your selected output provider.

| Speech recognition | Setup |
|---|---|
| Local Zipformer2 | Streams Mandarin recognition on the DSH host. The first run downloads about 167 MB. Recognition can then run offline. |
| ElevenLabs Scribe v3 Live (default) | Reuses the verified ElevenLabs key or `ELEVENLABS_API_KEY`. The key needs speech recognition access. |
| Volcengine Doubao ASR | Select an enabled hourly or concurrent resource and save a Doubao Speech API key, or set `VOLCENGINE_ASR_API_KEY`. |

Use the cancel control to stop listening. Switching chats or moving the page to the background also stops microphone capture.

### Live conversation tags

Under **Tone and emotion tags**, browse the tag list or turn off **Include tags in live replies**. Tags are enabled by default for all providers except Edge TTS, which keeps them off. Changes to **Tag usage** apply to the current conversation. Live replies and the tag list use 30 common tags without near-synonyms.

| Level | Guidance sent to the model |
|---|---|
| Few | 1–2 tags per reply, including the opener, only on the most expressive sentences |
| Medium (default) | About 1 tag every two spoken sentences, including the opener |
| More | 1 tag on every spoken sentence |

Replies open with a short tagged sentence of about 10 characters that responds directly to the user, such as `[satisfied] Found the cause.` The model avoids repeating the same opener or using filler like "OK". The opener and the usage level are skipped when the user asks for no tags or the reply has no spoken text, such as code, commands or a table only. Replies that start with a code block also skip the opener. The level decides which sentences get a tag, and a chosen sentence usually gets one. A second tag at the end of the sentence is allowed only when the tone clearly shifts. Extra tags and standalone pause tags count toward the level.

Actual tag frequency depends on the chat model. How the tags sound depends on the speech service and voice.

## Data and privacy

- Breeze TTS 2 sends text and any selected reference audio and transcript to the saved local or LAN server. Online speech providers receive the text they synthesize. Independently of the selected speech output provider, ElevenLabs, Fish Audio and Doubao ASR receive microphone audio for transcription when selected as the voice input provider. Zipformer2 processes microphone audio locally on the DSH host.
- Verified API keys are stored on the DSH host. Browser settings retain preferences such as provider, voice, and auto-read.
- Synthesized audio is cached locally. Open the data folder or clear generated audio from the settings panel.

## Documentation and development

- [User guide (Chinese)](docs/USER-GUIDE.md)
- [Edge TTS guide (Chinese)](docs/EDGE-GUIDE.md)

```sh
npm install
npm run test:all
```

The full suite includes provider contracts, settings UI, packaging, playback cleanup, and an Edge TTS smoke test that needs network access.

The privacy check uses Git to list tracked files. In a source directory without Git metadata, run `npm test` for the provider and Edge TTS smoke tests.

[MIT License](LICENSE)
