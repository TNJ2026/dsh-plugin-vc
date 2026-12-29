// Loads lib/client.js in a mocked browser env, runs apply(), then renders each
// injected component with a minimal React shim to confirm the i18n refactor
// (t() everywhere + DSH language sync) does not crash at load/render time.
//   node tests/client-load.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LIVE_VOICE_TAG_GROUPS as VOICE_TAG_GROUPS } from '../lib/voice-tags.mjs';

const results = [];
function check(name, ok, detail) { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); }

// ---- minimal React shim (enough for client.js's createElement + hooks) ----
const states = new Map(); // hook memory keyed by componentId
function makeHookCtx() {
  let id = Math.random().toString(36).slice(2);
  let cursor = 0;
  const arr = states.get(id) || { mem: [] };
  states.set(id, arr);
  function useState(init) {
    const i = cursor++;
    if (!(i in arr.mem)) arr.mem[i] = typeof init === 'function' ? init() : init;
    const set = v => { arr.mem[i] = typeof v === 'function' ? v(arr.mem[i]) : v; };
    return [arr.mem[i], set];
  }
  const useEffect = (fn, deps) => { cursor += 1; return fn; }; // run nothing on demand
  const useRef = init => ({ current: init });
  const useMemo = (fn) => fn();
  const useStateForce = () => useState(0);
  return { id, useState, useEffect, useRef, useMemo, reset() { cursor = 0; } };
}

const react = {
  createElement(type, props, ...children) {
    // normalize children
    if (type === react.Fragment) return { type, props: props || {}, children };
    return { type, props: props || {}, children, $$node: true };
  },
  Fragment: Symbol('Fragment'),
  useState: () => { throw new Error('useState outside shim'); },
  useEffect: () => {},
  useRef: () => ({ current: undefined }),
  useMemo: f => f(),
};

// ---- browser globals ----
const injectedComponents = [];
const slots = {
  inject(slot, fn) { injectedComponents.push({ slot, fn }); },
  register(spec, component) { return component; }, // real host returns the registered component
};
// The style effect is the only one that runs: it is pure DOM construction and
// the one place the whole stylesheet can be silently lost. Running the other
// three would register real listeners against a half-mocked window for no gain.
const injectedStyles = [];
const ctx = {
  get(name) { if (name === 'slots') return slots; return undefined; },
  effect(fn, label) {
    if (typeof label === 'string' && /: (styles|locale)$/.test(label)) fn();
  },
};
try { Object.defineProperty(globalThis, 'navigator', { value: { language: 'zh-CN' }, configurable: true }); }
catch (e) { /* already settable */ }
let onDshLanguageChange;
globalThis.window = {
  MutationObserver: class {
    constructor(callback) { onDshLanguageChange = callback; }
    observe() {}
    disconnect() {}
  },
  addEventListener() {}, removeEventListener() {},
  AudioContext: function(){}, webkitAudioContext: function(){},
  confirm: () => true,
};
globalThis.document = {
  documentElement: { lang: 'zh-CN' },
  createElement: tag => {
    const el = { tagName: String(tag).toUpperCase(), dataset: {}, style: {}, setAttribute(){}, appendChild(){}, removeChild(){}, pause(){}, removeAttribute(){}, play: () => Promise.resolve(), addEventListener(){}, removeEventListener(){} };
    // insertCss builds a <style> then assigns textContent; capture the element
    // so the test can read back the sheet that would reach the document.
    if (el.tagName === 'STYLE') injectedStyles.push(el);
    return el;
  },
  body: { appendChild() {}, removeChild() {} },
  head: { appendChild() {}, removeChild() {} },
};
globalThis.Audio = function(){ this.play = () => Promise.resolve(); this.pause=()=>{}; this.setAttribute=()=>{}; this.removeAttribute=()=>{}; };
// In-memory localStorage for persisted plugin settings.
const memStore = new Map([['dsh-tts-lang', 'en']]);
globalThis.localStorage = {
  getItem: k => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: k => memStore.delete(k),
};

// ---- load the bundle ----
const primitives = {};
let failed = false;
const clientSrc = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'client.js'), 'utf8');
try {
  globalThis.window.__ModuleLoader__ = {
    load({ id, factory }) {
      // run factory with a require that returns our react shim
      const require_ = name => {
        if (name === 'react') return react;
        if (name === '@deepseek-ai/dsh-client-ui-primitives/client') return primitives;
        throw new Error('unknown require: ' + name);
      };
      const mod = factory(require_);
      if (!mod || !mod.apply) throw new Error('factory did not export apply');
      if (!Array.isArray(mod.inject) || !mod.inject.includes('slots'))
        throw new Error('factory must export inject including "slots" (fiber inject waiting)');
      globalThis.__dshTtsClientMod = mod;
      mod.apply(ctx);
    },
  };
  // evaluate client.js in this context
  const fn = new Function('window', 'navigator', 'document', 'Audio', clientSrc + '\n;return window.__ModuleLoader__;');
  globalThis.__dshTtsClientSrc = clientSrc;
  const ml = fn(globalThis.window, globalThis.navigator, globalThis.document, globalThis.Audio);
  check('client.js loads + apply() runs', injectedComponents.length > 0, `${injectedComponents.length} slot(s) injected`);
  check('client bundle exports inject with slots', Array.isArray(globalThis.__dshTtsClientMod?.inject) && globalThis.__dshTtsClientMod.inject.includes('slots'));

  // ---- the stylesheet that actually reaches the document ----
  // CSS is one `+`-joined literal. A stray double quote inside `content:""`
  // closes the string early, the rest of the line becomes a comment, and every
  // rule after it is dropped — while `node --check` stays green, because the
  // shortened literal is still valid JS. A regression here silently unstyles
  // the whole settings panel, so assert on the assembled sheet, not the source.
  const sheet = injectedStyles.length === 1 ? String(injectedStyles[0].textContent || '') : '';
  check('stylesheet is injected exactly once', injectedStyles.length === 1 && sheet.length > 0, `styles=${injectedStyles.length}`);
  check('stylesheet survives full concatenation', sheet.length > 20000, `len=${sheet.length}`);
  const openBraces = (sheet.match(/\{/g) || []).length;
  const closeBraces = (sheet.match(/\}/g) || []).length;
  check('stylesheet has no truncated rule', openBraces === closeBraces && sheet.trimEnd().endsWith('}'), `{=${openBraces} }=${closeBraces}`);
  check('stylesheet reaches its last rule', sheet.includes('.dsh-tts-reading-bar:hover{transform:translateX(0) scale(1.03)}'), sheet.slice(-60));
  check('stylesheet carries the picker and toast-layer rules', sheet.includes('.dsh-tts-dd-trigger{') && sheet.includes('overlayLayer'), undefined);

  // ---- DSH language synchronization ----
  const hooks = globalThis.window.__dshTtsI18n;
  let localeChanges = 0;
  const unsubscribe = hooks.subscribe(() => localeChanges++);
  check('DSH Chinese overrides and removes the old plugin language preference',
    hooks.current() === 'zh' && !memStore.has('dsh-tts-lang'));
  document.documentElement.lang = 'en';
  onDshLanguageChange();
  check('switching DSH to English updates the plugin immediately',
    hooks.current() === 'en' && localeChanges === 1);
  document.documentElement.lang = 'ja-JP';
  onDshLanguageChange();
  check('unsupported DSH languages keep the plugin in English without a redundant update',
    hooks.current() === 'en' && localeChanges === 1);
  document.documentElement.lang = 'zh-TW';
  onDshLanguageChange();
  check('switching DSH to Traditional Chinese uses the Chinese plugin dictionary',
    hooks.current() === 'zh' && localeChanges === 2);
  document.documentElement.lang = 'zh-CN';
  onDshLanguageChange();
  unsubscribe();

  // ---- settings persistence round-trip (voice, auto-read, provider and prosody) ----
  try {
    const S1 = globalThis.window.__dshTtsSettings;
    check('settings hook exposed for tests', !!S1 && typeof S1.get === 'function' && typeof S1.save === 'function' && !('reset' in S1));
    // seed a "user-changed" snapshot into localStorage, then simulate a reload by
    // re-running the factory so loadSettings() applies it
    memStore.set('dsh-tts-settings', JSON.stringify({
      autoRead: true, voice: 'zh-CN-YunyangNeural', provider: 'rvc', rvcAutoFallback: true, rawMarkdown: true,
      showScrollFollow: true, showReadingOverlay: false,
      preprocess: [{ pattern: 'Before', replace: 'Changed', enabled: true }],
      notify: { enabled: true, approval: false, approvalResult: true, voice: 'zh-CN-YunxiNeural' },
      rvc: { baseUrl: 'http://127.0.0.1:9999', model: '/x.pth', baseRate: 10 },
      breeze: { baseUrl: 'http://127.0.0.1:9998', voice: 'voice.wav' },
    }));
    const srcS = globalThis.__dshTtsClientSrc;
    const fnS = new Function('window', 'navigator', 'document', 'Audio', srcS + '\n;return window.__ModuleLoader__;');
    const mlS = fnS(globalThis.window, globalThis.navigator, globalThis.document, globalThis.Audio);
    const S2 = globalThis.window.__dshTtsSettings;
    const s2 = S2.get();
    check('saved RVC provider reverts to Edge and preserves shared sound settings',
      s2.autoRead && s2.voice === 'zh-CN-YunyangNeural' && s2.provider === 'edge-tts' && s2.prosody.baseRate === 10);
    check('legacy raw Markdown preference is ignored and code blocks are still skipped',
      !('rawMarkdown' in s2) && globalThis.window.__dshTtsPlainText('Before\n```\ncode\n```\nAfter') === 'Before After');
    check('loading removes legacy Breeze addresses and reference paths',
      Object.keys(JSON.parse(memStore.get('dsh-tts-settings')).breeze).sort().join() === 'instruction,mode,reference,style');
    S2.save();
    try {
      const persisted = JSON.parse(memStore.get('dsh-tts-settings'));
      check('removed preferences are ignored and dropped on save',
        ['notify', 'showScrollFollow', 'showReadingOverlay', 'preprocess', 'rvc', 'rvcAutoFallback'].every(
          key => !(key in s2) && !(key in persisted)));
      check('the built-in cleanup ignores any saved custom regex', globalThis.window.__dshTtsPlainText('Before') === 'Before');
      check('save() drops obsolete Breeze settings', !('baseUrl' in persisted.breeze) && !('voice' in persisted.breeze));
      check('save() keeps UI prefs in localStorage', !('rawMarkdown' in persisted) &&
        persisted.prosody.baseRate === 10);
    } catch (e) {
      check('save() persists current settings', false, String(e && e.message || e));
    }
    memStore.set('dsh-tts-settings', JSON.stringify({
      provider: 'google-cloud-tts', cloud: { voice: 'cmn-CN-Wavenet-A' }, prosody: { baseRate: -5 },
    }));
    fnS(globalThis.window, globalThis.navigator, globalThis.document, globalThis.Audio);
    const afterCloud = globalThis.window.__dshTtsSettings;
    afterCloud.save();
    check('saved Cloud TTS selection reverts to Edge and preserves voice tuning',
      afterCloud.get().provider === 'edge-tts' && afterCloud.get().prosody.baseRate === -5 &&
      !('cloud' in JSON.parse(memStore.get('dsh-tts-settings'))));
    const elevenlabs = { voice: 'IKne3meq5aSn9XLyUdCD', model: 'eleven_flash_v2_5', speed: 0.85 };
    memStore.set('dsh-tts-settings', JSON.stringify({ provider: 'elevenlabs', elevenlabs: { ...elevenlabs, apiKey: 'stale-test-value' } }));
    fnS(globalThis.window, globalThis.navigator, globalThis.document, globalThis.Audio);
    const S4 = globalThis.window.__dshTtsSettings;
    const restored = S4.get();
    check('ElevenLabs provider, voice, model and synthesis speed survive reload', restored.provider === 'elevenlabs'
      && restored.elevenlabs.voice === elevenlabs.voice && restored.elevenlabs.model === elevenlabs.model && restored.elevenlabs.speed === elevenlabs.speed);
    S4.save();
    const savedElevenLabs = JSON.parse(memStore.get('dsh-tts-settings')).elevenlabs;
    check('ElevenLabs stores only voice, model and speed in browser settings',
      Object.keys(savedElevenLabs).sort().join(',') === 'model,speed,voice' && savedElevenLabs.speed === elevenlabs.speed);
    memStore.set('dsh-tts-settings', JSON.stringify({ provider: 'elevenlabs', elevenlabs: { voice: '', model: elevenlabs.model } }));
    fnS(globalThis.window, globalThis.navigator, globalThis.document, globalThis.Audio);
    check('ElevenLabs defaults to George for an unfinished manual voice setting', globalThis.window.__dshTtsSettings.get().elevenlabs.voice === 'JBFqnCBsd6RMkjVDRZzb');
    check('existing ElevenLabs settings default to normal synthesis speed', globalThis.window.__dshTtsSettings.get().elevenlabs.speed === 1);
    for (const provider of ['index-tts2', 'cosyvoice', 'gpt-sovits', 'local-piper']) {
      memStore.set('dsh-tts-settings', JSON.stringify({ provider, prosody: { baseRate: 10 } }));
      fnS(globalThis.window, globalThis.navigator, globalThis.document, globalThis.Audio);
      const settings = globalThis.window.__dshTtsSettings.get();
      check('saved ' + provider + ' selection falls back to Edge and keeps shared settings',
        settings.provider === 'edge-tts' && settings.prosody.baseRate === 10);
    }
    // corrupt stored JSON must not crash; falls back to defaults
    memStore.set('dsh-tts-settings', '{not json');
    const fnC = new Function('window', 'navigator', 'document', 'Audio', srcS + '\n;return window.__ModuleLoader__;');
    fnC(globalThis.window, globalThis.navigator, globalThis.document, globalThis.Audio);
    const S3 = globalThis.window.__dshTtsSettings;
    const defaults = S3.get();
    check('corrupt stored settings fall back to the initial preferences',
      defaults.voice === 'zh-CN-XiaoxuanNeural' && defaults.provider === 'edge-tts' &&
      defaults.autoRead === false && defaults.prosody.baseRate === 0);
    memStore.delete('dsh-tts-settings');
  } catch (e) {
    check('settings persistence round-trip', false, String(e && e.stack || e));
  }
} catch (e) {
  check('client.js loads + apply() runs', false, String(e && e.stack || e));
  failed = true;
}

// ---- render each injected component with the shim to catch t()/render errors ----
if (!failed) {
  for (const { slot, fn } of injectedComponents) {
    try {
      const Component = fn(); // fn returns a component function
      if (typeof Component !== 'function') { check(`render ${slot}`, false, 'slot fn did not return a component'); continue; }
      const h = makeHookCtx();
      let prev = react;
      // temporarily bind react hooks to the shim's hooks
      const originalReact = globalThis.__reactShim || react;
      // The component was defined against `react` from the factory closure. We can't
      // easily intercept that closure's react, but we CAN mock react's hooks via the
      // module-level `react` object we passed. Since useState threw by default, patch it:
      const orig = { useState: react.useState, useEffect: react.useEffect, useRef: react.useRef, useMemo: react.useMemo };
      react.useState = h.useState; react.useEffect = h.useEffect; react.useRef = h.useRef; react.useMemo = h.useMemo;
      const node = Component({
        useSession: sel => sel({ nodes: [] }),
        messageId: 'm1',
      });
      react.useState = orig.useState; react.useEffect = orig.useEffect; react.useRef = orig.useRef; react.useMemo = orig.useMemo;
      // `null` is a legitimate conditional render (e.g. the toast host when no
      // toast is active); only `undefined`/throw counts as broken.
      check(`render ${slot}`, node !== undefined, node === null ? '(conditional null)' : undefined);
      if (slot === 'conversation.chat.assistant-actions') {
        const replyIcon = node?.children.find(child => child?.props?.className?.split(' ').includes('dsh-tts-reply-read'))?.children[0];
        const settingsIcon = injectedComponents.find(entry => entry.slot === 'settings.section.icon')?.fn()({ size: 20 });
        check('idle reply action retains the speaker icon while settings uses a waveform',
          replyIcon?.type === 'svg' && replyIcon.children.length === 3 &&
          replyIcon.children[0]?.props.strokeLinejoin === 'round' &&
          settingsIcon?.type === 'svg' && settingsIcon.children.length === 1);
      }
    } catch (e) {
      check(`render ${slot}`, false, String(e && e.stack || e).slice(0, 200));
    }
  }
}

// Auto-read keeps the session observer mounted without a composer control.
{
  const watcher = injectedComponents.find(c => c.slot === 'conversation.input.left' && c.fn().name === 'AutoReadWatcher');
  check('auto-read watcher renders no composer control', watcher?.fn()({}) === null);
}

// Toast: showToast() must render a visible toast node in shell.overlay with the
// message; dismissToast() must remove it. (This is the error-surfacing channel
// added for message read-aloud / auto-read failures + RVC fallback notices.)
{
  const toastApi = globalThis.window.__dshTtsToast;
  if (toastApi && typeof toastApi.show === 'function') {
    const hasClass = (n, cls) => {
      if (!n) return false;
      if (n.props && typeof n.props.className === "string" &&
          n.props.className.split(/\s+/).includes(cls)) return true;
      const ch = n.children;
      if (Array.isArray(ch)) { for (const c of ch) { if (hasClass(c, cls)) return true; } }
      return false;
    };
    const allText = n => {
      if (!n) return '';
      if (typeof n === 'string' || typeof n === 'number') return String(n);
      const ch = n.children;
      if (Array.isArray(ch)) return ch.map(allText).join('');
      return '';
    };
    const overlayComps = injectedComponents.filter(c => c.slot === 'shell.overlay');
    try {
      toastApi.show('语音合成失败：boom', 'error');
      // render with the shim hooks
      const h = makeHookCtx();
      const orig = { useState: react.useState, useEffect: react.useEffect, useRef: react.useRef, useMemo: react.useMemo };
      react.useState = h.useState; react.useEffect = h.useEffect; react.useRef = h.useRef; react.useMemo = h.useMemo;
      const rendered = overlayComps.map(({ fn }) => fn()({}));
      react.useState = orig.useState; react.useEffect = orig.useEffect; react.useRef = orig.useRef; react.useMemo = orig.useMemo;
      const toastNodes = rendered.filter(n => hasClass(n, 'dsh-tts-toast'));
      const withText = toastNodes.filter(n => allText(n).includes('语音合成失败：boom'));
      check('toast renders in shell.overlay with message', toastNodes.length >= 1 && withText.length >= 1,
        `toastNodes=${toastNodes.length} textFound=${withText.length}`);
      // dismiss -> no toast rendered anymore
      toastApi.dismiss();
      const h2 = makeHookCtx();
      const orig2 = { useState: react.useState, useEffect: react.useEffect, useRef: react.useRef, useMemo: react.useMemo };
      react.useState = h2.useState; react.useEffect = h2.useEffect; react.useRef = h2.useRef; react.useMemo = h2.useMemo;
      const rendered2 = overlayComps.map(({ fn }) => fn()({}));
      react.useState = orig2.useState; react.useEffect = orig2.useEffect; react.useRef = orig2.useRef; react.useMemo = orig2.useMemo;
      check('toast dismissed removes toast node', rendered2.filter(n => hasClass(n, 'dsh-tts-toast')).length === 0);
    } catch (e) {
      check('toast renders + dismisses', false, String(e && e.stack || e).slice(0, 200));
    }
  } else {
    check('toast hook exposed (__dshTtsToast)', false, 'hook missing');
  }
}

// Render the settings tab and inspect layout and switch behavior.
{
  const comp = injectedComponents.find(c => c.slot === 'settings.plugins.tab');
  if (comp) {
    try {
      const allText = n => {
        if (!n) return '';
        if (typeof n === 'string' || typeof n === 'number') return String(n);
        if (Array.isArray(n)) return n.map(allText).join('');
        const ch = n.children;
        if (Array.isArray(ch)) return ch.map(allText).join('');
        return '';
      };
      const h = makeHookCtx();
      const orig = { useState: react.useState, useEffect: react.useEffect, useRef: react.useRef, useMemo: react.useMemo };
      const renderSettings = (effects, hooks = h) => {
        hooks.reset();
        react.useState = hooks.useState; react.useRef = hooks.useRef; react.useMemo = hooks.useMemo;
        react.useEffect = (fn, deps) => {
          effects?.push(fn);
          return hooks.useEffect(fn, deps);
        };
        try { return comp.fn()({ useSession: sel => sel({ nodes: [] }), messageId: 'm1' }); }
        finally { Object.assign(react, orig); }
      };
      const node = renderSettings();
      const [pageTitle, voiceTest, voiceInput, voiceOutput, voiceTags, maintenance] = node.children.filter(Boolean);
      check('settings use a single localized title and separate cards for preview, input, output and maintenance',
        pageTitle?.type === 'h1' && allText(pageTitle) === '语音对话' &&
        voiceTest?.props['aria-label'] === '语音测试' &&
        voiceInput?.props['aria-label'] === '实时对话' &&
        voiceOutput?.props['aria-label'] === '语音输出' &&
        maintenance?.props['aria-label'] === '数据与缓存' &&
        [voiceTest, voiceInput, voiceOutput, voiceTags, maintenance].every(
          group => group?.children[1]?.props.className === 'dsh-tts-settings-card') &&
        voiceTest?.children[1]?.children[0]?.children[0]?.props.className === 'dsh-tts-preview-bar' &&
        maintenance?.children[1]?.children.filter(Boolean).length === 2);
      // Boolean options are rendered as the shell's own switch (button[role=switch]),
      // never as a native checkbox whose label repeats the row title.
      const collectSwitches = n => {
        const out = [];
        const walk = x => {
          if (!x || typeof x !== 'object') return;
          // TtsSwitch is a plain function component with no hooks — evaluate it
          // so the assertion sees the real button[role=switch] it produces.
          if (typeof x.type === 'function' && x.props && x.props.checked !== undefined) {
            let sub = null;
            try { sub = x.type(x.props); } catch (e) { sub = null; }
            if (sub && sub.props && sub.props.role === 'switch') out.push({ props: sub.props, label: x.props.label });
            return;
          }
          if (x.props && x.props.role === 'switch') out.push(x);
          const ch = x.children;
          if (Array.isArray(ch)) ch.forEach(walk);
        };
        walk(n);
        return out;
      };
      const collectCheckboxes = n => {
        let count = 0;
        const walk = x => {
          if (!x || typeof x !== 'object') return;
          if (x.type === 'input' && x.props && x.props.type === 'checkbox') count += 1;
          const ch = x.children;
          if (Array.isArray(ch)) ch.forEach(walk);
        };
        walk(n);
        return count;
      };
      const switches = collectSwitches(node);
      const autoReadSwitch = switches.find(s => s.props['aria-label'] === '自动朗读');
      check('auto-read switch is rendered in voice settings', autoReadSwitch?.props['aria-checked'] === 'false');
      if (autoReadSwitch) {
        const saved = memStore.get('dsh-tts-settings');
        try {
          autoReadSwitch.props.onClick({ stopPropagation() {} });
          check('changing auto-read in settings persists the preference', JSON.parse(memStore.get('dsh-tts-settings')).autoRead === true);
        } finally {
          const enabled = collectSwitches(renderSettings()).find(s => s.props['aria-label'] === '自动朗读');
          if (enabled?.props['aria-checked'] === 'true') enabled.props.onClick({ stopPropagation() {} });
          if (saved === undefined) memStore.delete('dsh-tts-settings');
          else memStore.set('dsh-tts-settings', saved);
        }
      }
      const playbackSettingsText = allText(node);
      check('settings omit the retired reading and event alert controls',
        !playbackSettingsText.includes('朗读高度跟随（实验性）') && !playbackSettingsText.includes('事件语音提醒') &&
        !playbackSettingsText.includes('显示全局朗读中按钮（实验性）') &&
        !switches.some(s => s.props['aria-label'] === '显示全局朗读中按钮（实验性）'));
      check('settings uses switches instead of native checkboxes', switches.length >= 1 && collectCheckboxes(node) === 0, `switches=${switches.length} boxes=${collectCheckboxes(node)}`);
      check('switches expose aria-checked state', switches.every(s => s.props['aria-checked'] === 'true' || s.props['aria-checked'] === 'false'), undefined);
      // The switch is copied verbatim from primitives/lib/Switch.module.css. Without
      // box-sizing the 2px padding inflates the 36x20 track to 40x24, so the radius
      // reads as 12 instead of 10 and the thumb sits 2px off centre; without
      // corner-shape:round the capsule falls back to the shell's superellipse. Neither
      // regression is visible to a DOM assertion, hence the source check.
      const swRule = (clientSrc.match(/\.dsh-tts-switch\{[^}]*\}/) || [''])[0];
      check('switch copies the shell spec (border-box + corner-shape)', swRule.includes('box-sizing:border-box') && swRule.includes('corner-shape:round') && swRule.includes('width:36px') && swRule.includes('height:20px'), swRule.slice(0, 64));
      // Form controls take their corner from the shell's radius scale (4/8/12/16/20/28),
      // never from a hand-picked px value — the earlier 8px set read as a different product.
      const ctlClasses = ['ctl', 'dd-trigger', 'dd-item', 'dd-menu', 'form-input', 'preview-input', 'browse'];
      const ctlRules = ctlClasses.map(c => (clientSrc.match(new RegExp('\\.dsh-tts-' + c + '\\{[^}]*\\}')) || [''])[0]).filter(Boolean);
      check('controls take their radius from --dsw-radius-* tokens', ctlRules.length === ctlClasses.length && ctlRules.every(r => /border-radius:var\(--dsw-radius-/.test(r)), `rules=${ctlRules.length}`);
      // A picker on a settings row is PermissionRow's .selector, NOT the
      // composer's transparent 28px .trigger / AgentPresetSeat. The shell's
      // settings selector has a default --dsw-alias-bg-module-platform fill
      // (the light-grey block in the permission row), 36px height, radius-md,
      // 14px primary ink, padding 0 14px and a 12px label/chevron gap.
      // Copying the composer seat here made our picker read as bare text —
      // that regression is invisible to a DOM assertion, so pin it in source.
      const pickerRule = (clientSrc.match(/\.dsh-tts-dd-trigger\{[^}]*\}/) || [''])[0];
      check('settings-row picker copies PermissionRow.selector (filled 36px)',
        pickerRule.includes('height:36px') && pickerRule.includes('border:none') &&
        pickerRule.includes('background:var(--dsw-alias-bg-module-platform)') &&
        pickerRule.includes('border-radius:var(--dsw-radius-md)') &&
        pickerRule.includes('font-size:14px') && pickerRule.includes('gap:12px') &&
        pickerRule.includes('padding:0 14px') && !pickerRule.includes('background:0 0'),
        pickerRule.slice(0, 72));
      // :disabled only changes the cursor in the shell; clearing the fill there
      // (or on hover) is how the transparent seat crept back in twice.
      const disabledRule = (clientSrc.match(/\.dsh-tts-dd-trigger:disabled\{[^}]*\}/) || [''])[0];
      const hoverRule = (clientSrc.match(/\.dsh-tts-dd-trigger:hover:not\(:disabled\)\{[^}]*\}/) || [''])[0];
      check('picker keeps its fill when disabled and on hover',
        disabledRule.includes('cursor:default') && !disabledRule.includes('background:0 0') &&
        hoverRule.includes('background:var(--dsw-alias-interactive-bg-hover)'),
        `disabled=${disabledRule.slice(0, 48)} hover=${hoverRule.slice(0, 48)}`);
      // PermissionRow's PopupSelect uses align:"end": the surface grows left from
      // the trigger's right edge. left:0 made long option labels spill out of the
      // settings dialog on the right.
      const alignRule = (clientSrc.match(/\.dsh-tts-module>\.dsh-tts-dd \.dsh-tts-dd-menu\{[^}]*\}/) || [''])[0];
      check('settings-row menu is end-aligned like PopupSelect',
        alignRule.includes('left:auto') && alignRule.includes('right:0'), alignRule);
      const cardRule = (clientSrc.match(/\.dsh-tts-settings-card\{[^}]*\}/) || [''])[0];
      check('settings group cards use the shell surface and hairline stroke',
        cardRule.includes('--dsw-alias-settings-card-fill') &&
        cardRule.includes('border:0.5px solid var(--dsw-alias-settings-card-stroke)') &&
        cardRule.includes('border-radius:var(--dsw-radius-xl)'), cardRule);
      // ...while a picker inside a form field must keep the input's box, or the row
      // loses its shared baseline. Both field selectors also reset the selector's
      // roomy 12px gap back to the field's 4px.
      check('field-row picker shares the input box', /\.dsh-tts-form-row \.dsh-tts-dd-trigger\{[^}]*height:32px[^}]*gap:4px/.test(clientSrc) &&
        /\.dsh-tts-path \.dsh-tts-dd-trigger\{[^}]*height:32px[^}]*gap:4px/.test(clientSrc), undefined);
      // A path row holds only inputs / pickers / buttons, so every child takes the
      // field box. The previous rule targeted .dsh-tts-form-row, where no button
      // ever sits — it was dead CSS and the buttons stayed 28px beside a 32px
      // input. Pin the selector that actually matches.
      const pathBtn = (clientSrc.match(/\.dsh-tts-path \.dsh-tts-browse\{[^}]*\}/) || [''])[0];
      check('path-row buttons take the field height', pathBtn.includes('height:32px') && pathBtn.includes('border-radius:var(--dsw-radius-md)'), pathBtn.slice(0, 56));
      check('no dead browse rule under a label row', !/\.dsh-tts-form-row \.dsh-tts-browse\{/.test(clientSrc), undefined);
      // A field note starts at the control column: label 110px + row gap 10px.
      // The old 110px left every hint 10px behind the input above it.
      const noteRule = (clientSrc.match(/\.dsh-tts-note\{[^}]*\}/) || [''])[0];
      const rowRule = (clientSrc.match(/\.dsh-tts-form-row\{[^}]*\}/) || [''])[0];
      const labelRule = (clientSrc.match(/\.dsh-tts-form-label\{[^}]*\}/) || [''])[0];
      const gap = Number((rowRule.match(/gap:(\d+)px/) || [])[1]);
      const label = Number((labelRule.match(/width:(\d+)px/) || [])[1]);
      const indent = Number((noteRule.match(/margin:[^;]*?\s(\d+)px/) || [])[1]);
      check('field notes align to the control column', indent === label + gap, `indent=${indent} label=${label} gap=${gap}`);
      // Settings rows use the shell's own rhythm: 16px block padding, a half-pixel
      // l2 rule, and secondary ink for the description.
      const modRule = (clientSrc.match(/\.dsh-tts-module\{[^}]*\}/) || [''])[0];
      check('settings rows copy the shell rhythm', modRule.includes('padding:16px 0') && modRule.includes('0.5px solid var(--dsw-alias-border-l2)') && modRule.includes('gap:24px'), modRule.slice(0, 56));
      check('settings omit diagnostic actions', !allText(node).includes('导出诊断日志') && !allText(node).includes('运行诊断'));
      // Entry CTAs removed: provider switch is the only entry (no shortcut cards)
      check('settings hides removed entry CTAs (edge mode)', !allText(node).includes('需要克隆音色') && !allText(node).includes('Index-TTS2 音色'), undefined);
      check('settings omit local model discovery', !allText(node).includes('本机模型与安装'));
      check('settings omit the plugin-specific language selector', !allText(node).includes('界面语言'));
      check('settings omit custom text preprocessing', !allText(node).includes('文本预处理'));
      check('settings omit the raw Markdown toggle', !allText(node).includes('朗读原始'));
      const settingsText = allText(node);
      check('settings omit footer notes', !settingsText.includes('红色报错') && !settingsText.includes('https://github.com/1624318455/dsh-plugin-tts/issues')
        && !settingsText.includes('由 Microsoft Edge TTS'));
      const findControl = (tree, matches) => {
        if (!tree || typeof tree !== 'object') return undefined;
        if (matches(tree.props)) return tree.props;
        for (const child of tree.children || []) {
          const found = findControl(child, matches);
          if (found) return found;
        }
      };
      const previewInput = tree => findControl(tree, props => props?.className?.includes('dsh-tts-preview-bar-input'));
      const tagReference = tree => {
        if (!tree || typeof tree !== 'object') return undefined;
        if (tree.type?.name === 'VoiceTagReference') return tree;
        for (const child of Array.isArray(tree) ? tree : tree.children || []) {
          const found = tagReference(child);
          if (found) return found;
        }
      };
      const providerControl = findControl(node, props => props?.options?.some(([id]) => id === 'edge-tts'));
      const savedSettings = memStore.get('dsh-tts-settings');
      const plainSample = '你好呀，这里是语音测试。';
      try {
        check('Edge settings identify the speech provider and voice tuning',
          allText(node).includes('朗读服务') &&
          allText(node).includes('调节 Edge TTS 的合成声音。'));
        const edgeReference = tagReference(node);
        check('Voice tags have a dedicated settings card', voiceTags.props['aria-label'] === '语气与情绪标签' &&
          tagReference(voiceTags) === edgeReference && !tagReference(voiceOutput));
        check('Edge shows the tag reference without automatic tag usage', edgeReference?.props.supportsTags === false);
        const inputProvider = findControl(node, props => props?.label === '语音输入' && props.options);
        inputProvider.onChange('zipformer2');
        check('voice input changes report the correct save scope',
          allText(renderSettings()).includes('已自动保存：语音识别服务'));
        inputProvider.onChange('elevenlabs');
        check('Speech output groups local and platform services under menu labels',
          providerControl.options.map(([id, label]) => id === '__sep' ? label : id).join('|') ===
            '平台|edge-tts|elevenlabs|fish-audio|minimax|volcengine|本地|breeze-tts2');
        check('Cloud TTS is absent from selectable providers',
          !providerControl.options.some(([id]) => id === 'google-cloud-tts'));
        check('default voice test uses the new plain sentence in Edge', previewInput(node)?.value === plainSample);
        check('RVC is absent from the selectable providers', !providerControl.options.some(([id]) => id === 'rvc'));
        check('Fish Audio can be selected independently for audio output and speech recognition',
          providerControl.options.some(([id]) => id === 'fish-audio') &&
          inputProvider.options.some(([id]) => id === 'fish-audio'));
        providerControl.onChange('fish-audio');
        const fishAudioSettings = renderSettings();
        const tagPanel = tagReference(fishAudioSettings);
        check('Fish Audio has a self-contained tag reference', tagPanel?.props.provider === 'fish-audio' && tagPanel.props.supportsTags === true);
        if (tagPanel) {
          const tagHooks = makeHookCtx();
          const renderTagPanel = (effects, props = tagPanel.props) => {
            tagHooks.reset();
            react.useState = tagHooks.useState;
            react.useEffect = fn => { effects?.push(fn); return tagHooks.useEffect(fn); };
            try { return tagPanel.type(props); }
            finally { Object.assign(react, orig); }
          };
          const toggle = tree => findControl(tree, props => typeof props?.['aria-expanded'] === 'boolean');
          const collapsed = renderTagPanel();
          const tagSwitch = panel => findControl(panel, props => props?.label === '实时对话输出标签');
          const amount = panel => findControl(panel, props => props?.label === '标签用量');
          check('Live tags default to medium and Edge is locked off',
            tagSwitch(collapsed).checked && amount(collapsed).value === 'medium' &&
            tagSwitch(renderTagPanel(undefined, edgeReference.props)).disabled);
          tagSwitch(collapsed).onChange(false);
          check('Disabling live tags hides the amount and persists', !amount(renderTagPanel()) &&
            JSON.parse(memStore.get('dsh-tts-settings')).liveTags === false);
          tagSwitch(renderTagPanel()).onChange(true);
          const amountHints = {
            low: ['每次回复 1～2 个（含开场短句），只标注语气最明显的句子。', '1–2 tags per reply, including the opener, only on the most expressive sentences.'],
            medium: ['大约每两个可朗读句子 1 个（含开场短句）。', 'About 1 tag every two spoken sentences, including the opener.'],
            high: ['每个可朗读句子 1 个。', '1 tag on every spoken sentence.'],
          };
          const hintLang = document.documentElement.lang;
          try {
            for (const level of ['low', 'high', 'medium']) {
              document.documentElement.lang = 'zh-CN';
              amount(renderTagPanel()).onChange(level);
              const zh = allText(renderTagPanel());
              document.documentElement.lang = 'en';
              const en = allText(renderTagPanel());
              const all = Object.values(amountHints).flat();
              const shown = text => all.filter(hint => text.includes(hint));
              check('tag amount hint matches level in both languages: ' + level,
                shown(zh).join('|') === amountHints[level][0] && shown(en).join('|') === amountHints[level][1]);
            }
          } finally { document.documentElement.lang = hintLang; }
          check('tag reference starts collapsed', toggle(collapsed)?.['aria-expanded'] === false);
          toggle(collapsed).onClick();
          const effects = [];
          check('expanding tags shows localized loading state', allText(renderTagPanel(effects)).includes('正在加载标签'));
          const savedFetch = globalThis.fetch;
          let requested = '';
          globalThis.fetch = async url => { requested = url; return { ok: true, json: async () => ({ groups: VOICE_TAG_GROUPS }) }; };
          try {
            const cleanup = effects.find(effect => effect.toString().includes('/dsh-tts-api/voice-tags'))();
            await new Promise(resolve => setImmediate(resolve));
            const expanded = renderTagPanel();
            check('tag reference fetches and displays all 30 tags and descriptions from the plugin',
              requested === '/dsh-tts-api/voice-tags' && VOICE_TAG_GROUPS.flatMap(group => group.tags).every(({ tag, zh }) => allText(expanded).includes(tag) && allText(expanded).includes(zh)));
            const edgeExpanded = renderTagPanel(undefined, edgeReference.props);
            check('tag reference remains expanded in Edge with the plain-text usage explanation',
              allText(edgeExpanded).includes('当前朗读模型的实时对话使用普通文字回复') &&
              VOICE_TAG_GROUPS.flatMap(group => group.tags).every(({ tag }) => allText(edgeExpanded).includes(tag)));
            const lang = document.documentElement.lang;
            try {
              document.documentElement.lang = 'en';
              check('tag reference follows DSH locale', allText(renderSettings()).includes('Tone and emotion tags') && allText(renderTagPanel()).includes('Bright, cheerful delivery.'));
            } finally { document.documentElement.lang = lang; }
            toggle(expanded).onClick();
            check('collapsing the reference hides the full list', !allText(renderTagPanel()).includes('[happy]'));
            cleanup();
          } finally { globalThis.fetch = savedFetch; }
        }
        const taggedSample = '[excited] 你好呀，[whispering] 这里是语音测试。';
        const fishAudioModel = findControl(fishAudioSettings, props => props?.options?.some(([id]) => id === 's3-pro'));
        const fishAudioVoice = findControl(fishAudioSettings, props => props?.options?.some(([id, label]) => id === '' && label === '服务默认音色'));
        check('Fish Audio defaults to S3 Pro and uses the common tags in its default voice test',
          fishAudioModel?.value === 's3-pro' && fishAudioVoice?.value === '' &&
          previewInput(fishAudioSettings)?.value === taggedSample);
        fishAudioModel?.onChange('s3-pro-free');
        check('Fish Audio S3 Pro Free uses the common tags in its default voice test',
          previewInput(renderSettings())?.value === taggedSample);
        const storedFishAudio = JSON.parse(memStore.get('dsh-tts-settings'));
        check('Fish Audio model and provider changes persist',
          storedFishAudio.provider === 'fish-audio' && storedFishAudio.fishAudio.model === 's3-pro-free');
        providerControl.onChange('elevenlabs');
        const elevenLabsSettings = renderSettings();
        check('Eleven v4 shows the shared candidate reference', tagReference(elevenLabsSettings)?.props.supportsTags === true);
        check('Eleven v4 default voice test includes both tags and sends them through cleanup',
          previewInput(elevenLabsSettings)?.value === taggedSample &&
          globalThis.window.__dshTtsPlainText(taggedSample) === taggedSample);
        const modelControl = findControl(elevenLabsSettings, props => props?.options?.some(([id]) => id === 'eleven_v4'));
        modelControl.onChange('eleven_flash_v2_5');
        check('switching to Eleven Flash uses the untagged default', previewInput(renderSettings())?.value === plainSample);
        check('Eleven Flash enables live reply tags', tagReference(renderSettings())?.props.supportsTags === true);
        modelControl.onChange('eleven_multilingual_v2');
        check('Eleven Multilingual enables live reply tags', tagReference(renderSettings())?.props.supportsTags === true);
        previewInput(renderSettings()).onChange({ target: { value: '自定义试听内容' } });
        modelControl.onChange('eleven_v4');
        check('changing models preserves and remembers the custom voice test',
          previewInput(renderSettings())?.value === '自定义试听内容' && memStore.get('dsh-tts-preview-text') === '自定义试听内容');

        const originalFetch = globalThis.fetch;
        const passwordInput = tree => findControl(tree, props => props?.type === 'password');
        const verifyKey = tree => findControl(tree, props => props?.className?.includes('dsh-tts-key-verify'));
        const changeKey = tree => findControl(tree, props =>
          props?.className === 'dsh-tts-browse dsh-tts-settings-action dsh-tts-change-key');
        const cancelKeyEdit = (providerName, hooks = h) => {
          changeKey(renderSettings(undefined, hooks))?.onClick();
          passwordInput(renderSettings(undefined, hooks))?.onChange('synthetic-unsaved-key');
          const cancel = findControl(renderSettings(undefined, hooks), props =>
            props?.className?.includes('dsh-tts-cancel-key-change'));
          const originalFetch = globalThis.fetch;
          let madeRequest = false;
          globalThis.fetch = (...args) => {
            madeRequest = true;
            return originalFetch(...args);
          };
          try {
            cancel?.onClick();
          } finally {
            globalThis.fetch = originalFetch;
          }
          const afterCancel = renderSettings(undefined, hooks);
          const restoredButton = changeKey(afterCancel);
          restoredButton?.onClick();
          const reopened = renderSettings(undefined, hooks);
          check(providerName + ' cancels without a request and discards the draft',
            !!cancel && !madeRequest && !passwordInput(afterCancel) && !!restoredButton &&
            passwordInput(reopened)?.value === '');
          findControl(reopened, props => props?.className?.includes('dsh-tts-cancel-key-change'))?.onClick();
        };
        const replaceVerifiedKey = async (providerName, hooks, replacement, submitted) => {
          const button = changeKey(renderSettings(undefined, hooks));
          button?.onClick();
          const input = passwordInput(renderSettings(undefined, hooks));
          check(providerName + ' opens an empty key field with the shared change-key action',
            !!button && input?.value === '' && !changeKey(renderSettings(undefined, hooks)));
          input?.onChange(replacement);
          await verifyKey(renderSettings(undefined, hooks))?.onClick();
          const updated = renderSettings(undefined, hooks);
          check(providerName + ' restores the change-key action after saving the replacement',
            submitted() === replacement && !passwordInput(updated) && !!changeKey(updated) &&
            !Array.from(memStore.values()).some(value => value.includes(replacement)));
        };
        const sampleKey = 'synthetic-elevenlabs-key';
        let configured = false;
        let verified = false;
        let allowVerification = false;
        let submittedKey = '';
        let nonJsonStatus = 404;
        globalThis.fetch = async (url, options) => {
          if (url !== '/dsh-tts-api/elevenlabs-key') throw new Error('Unexpected request');
          if (nonJsonStatus) {
            return { ok: false, status: nonJsonStatus, json: async () => { throw new Error('not JSON'); } };
          }
          if (options.method === 'POST') {
            submittedKey = JSON.parse(options.body).apiKey;
            if (!allowVerification) return { ok: false, json: async () => ({ i18n: { code: 'host.elevenlabsAuth' } }) };
            verified = true;
          }
          return { ok: true, json: async () => ({ configured: configured || verified, verified }) };
        };
        const loadKeyStatus = async (hooks, endpoint = '/dsh-tts-api/elevenlabs-key') => {
          const effects = [];
          renderSettings(effects, hooks);
          const matching = effects.filter(effect => effect.toString().includes(
            endpoint.endsWith('-asr-key') ? 'fetch(endpoint,' : endpoint));
          if (!matching.length) throw new Error(`Missing key status effect for ${endpoint}`);
          const cleanups = matching.map(effect => effect());
          await new Promise(resolve => setImmediate(resolve));
          for (const cleanup of cleanups) cleanup?.();
        };
        try {
          await loadKeyStatus(h);
          const password = passwordInput(renderSettings());
          check('the ElevenLabs key field masks the input before verification', password?.type === 'password');
          check('an older host shows a restart hint instead of null',
            allText(renderSettings()).includes('密钥验证接口不可用，请重启 DSH 后重试。'));
          password.onChange(sampleKey);
          nonJsonStatus = 502;
          await verifyKey(renderSettings()).onClick();
          check('a non-JSON verification failure shows a localized error',
            allText(renderSettings()).includes('ElevenLabs 请求失败，请检查网络后重试。'));
          nonJsonStatus = 0;
          await verifyKey(renderSettings()).onClick();
          check('failed verification keeps the input and shows an error',
            !!passwordInput(renderSettings()) && allText(renderSettings()).includes('密钥无效'));
          configured = true;
          const preconfigured = makeHookCtx();
          await loadKeyStatus(preconfigured);
          check('a server-configured key hides the input without another synthesis test',
            !passwordInput(renderSettings(undefined, preconfigured)) && !verified);
          configured = false;
          allowVerification = true;
          await verifyKey(renderSettings()).onClick();
          check('verified key is sent only to the server and the input disappears',
            submittedKey === sampleKey && !passwordInput(renderSettings()) &&
            !Array.from(memStore.values()).some(value => value.includes(sampleKey)));
          const reopened = makeHookCtx();
          await loadKeyStatus(reopened);
          check('reopening settings keeps the verified ElevenLabs key field hidden',
            !passwordInput(renderSettings(undefined, reopened)));
          await replaceVerifiedKey('ElevenLabs', reopened, 'synthetic-elevenlabs-replacement', () => submittedKey);
          cancelKeyEdit('ElevenLabs', reopened);

          providerControl.onChange('fish-audio');
          const fishEndpoint = '/dsh-tts-api/fish-audio-key';
          const fishKey = 'synthetic-fish-audio-key';
          let fishConfigured = false;
          let fishPayload;
          let fishValid = false;
          globalThis.fetch = async (url, options) => {
            if (url !== fishEndpoint) throw new Error('Unexpected request for Fish Audio');
            if (options.method === 'POST') {
              fishPayload = JSON.parse(options.body);
              if (!fishValid) return { ok: false, json: async () => ({ i18n: { code: 'host.fishAudioAuth' } }) };
              fishConfigured = true;
              return { ok: true, json: async () => ({ verified: true }) };
            }
            return { ok: true, json: async () => ({ configured: fishConfigured }) };
          };
          await loadKeyStatus(h, fishEndpoint);
          const fishPassword = passwordInput(renderSettings());
          check('Fish Audio displays a masked key input when unconfigured',
            fishPassword?.['aria-label'] === 'Fish Audio API 密钥');
          fishPassword.onChange(fishKey);
          await verifyKey(renderSettings()).onClick();
          check('Fish Audio keeps the key input and shows the error after rejection',
            !!passwordInput(renderSettings()) && allText(renderSettings()).includes('Fish Audio API 密钥无效'));
          fishValid = true;
          await verifyKey(renderSettings()).onClick();
          check('Fish Audio submits the key with the selected model and hides the input after verification',
            fishPayload?.apiKey === fishKey && fishPayload?.model === 's3-pro-free' &&
            !passwordInput(renderSettings()) && !Array.from(memStore.values()).some(value => value.includes(fishKey)));
          const fishReopened = makeHookCtx();
          await loadKeyStatus(fishReopened, fishEndpoint);
          check('Fish Audio settings stay hidden for an already configured key',
            !passwordInput(renderSettings(undefined, fishReopened)));
          await replaceVerifiedKey('Fish Audio', fishReopened, 'synthetic-fish-replacement', () => fishPayload?.apiKey);
          cancelKeyEdit('Fish Audio', fishReopened);

          const fishCatalog = '/dsh-tts-api/fish-audio-voices';
          const publicVoice = 'c'.repeat(32);
          globalThis.fetch = async url => {
            if (url !== fishCatalog) throw new Error('Unexpected request for the Fish Audio catalog');
            return { ok: true, json: async () => ({ voices: [{ id: publicVoice, name: '公共中文音色', category: 'public' }] }) };
          };
          await loadKeyStatus(h, fishCatalog);
          const fishVoiceControl = findControl(renderSettings(), props => props?.options?.some(([id]) => id === publicVoice));
          check('Fish Audio shows public choices with an empty account voice list',
            fishVoiceControl?.options.some(([id, label]) => id === '__sep' && label === '热门公共音色'));
          fishVoiceControl?.onChange(publicVoice);
          const fishSettings = JSON.parse(memStore.get('dsh-tts-settings')).fishAudio;
          check('Fish Audio persists a public voice selected on S3 Pro Free',
            fishSettings.voice === publicVoice && fishSettings.model === 's3-pro-free');
          const fishLowLatency = () => findControl(renderSettings(), props => props?.label === '低延迟模式');
          const fishSpeed = findControl(renderSettings(), props => props?.type === 'range' && props['aria-label'] === '合成语速');
          const fishVolume = findControl(renderSettings(), props => props?.type === 'range' && props['aria-label'] === '合成音量');
          check('Fish Audio defaults to 1× and 0 dB and greys out low latency on S3 Pro Free',
            fishSpeed?.value === 1 && fishVolume?.value === 0 && fishLowLatency()?.disabled === true &&
            fishLowLatency()?.checked === false && fishLowLatency()?.onChange === undefined);
          fishSpeed?.onChange({ target: { value: '1.25' } });
          fishVolume?.onChange({ target: { value: '-5' } });
          fishAudioModel?.onChange('s2.1-pro');
          check('Fish Audio disables low latency on S2.1 Pro', fishLowLatency()?.disabled === true);
          fishAudioModel?.onChange('s3-pro');
          check('Fish Audio enables low latency on S3 Pro', fishLowLatency()?.disabled === false);
          fishLowLatency()?.onChange(true);
          const settingsWithProsody = JSON.parse(memStore.get('dsh-tts-settings')).fishAudio;
          check('Fish Audio stores all three synthesis preferences',
            settingsWithProsody.speed === 1.25 && settingsWithProsody.volume === -5 && settingsWithProsody.lowLatency === true);
          fishAudioModel?.onChange('s3-pro-free');
          check('Fish Audio displays a disabled off switch when a saved low-latency preference cannot apply',
            fishLowLatency()?.disabled === true && fishLowLatency()?.checked === false);
          fishAudioModel?.onChange('s3-pro');
          check('Fish Audio restores the low-latency preference on S3 Pro', fishLowLatency()?.checked === true);

          providerControl.onChange('minimax');
          check('MiniMax enables live reply tags', tagReference(renderSettings())?.props.supportsTags === true);
          const minimaxCatalog = '/dsh-tts-api/minimax-voices';
          const minimaxKey = 'synthetic-minimax-key';
          const minimaxVoice = 'Chinese (Mandarin)_Reliable_Executive';
          let minimaxVerified = false;
          let minimaxRequest;
          globalThis.fetch = async (url, options) => {
            if (url === '/dsh-tts-api/minimax-key') {
              minimaxVerified = JSON.parse(options.body).apiKey === minimaxKey;
              return { ok: minimaxVerified, json: async () => ({ verified: minimaxVerified }) };
            }
            if (url === minimaxCatalog) {
              return { ok: minimaxVerified, json: async () => minimaxVerified
                ? { voices: [{ id: minimaxVoice, name: '沉稳高管', category: 'system' }] }
                : { i18n: { code: 'host.minimaxNoKey' } } };
            }
            if (url === '/dsh-tts-api/speak') {
              minimaxRequest = JSON.parse(options.body);
              return { ok: true, json: async () => ({ url: '/dsh-tts-audio/minimax-test' }) };
            }
            throw new Error('Unexpected MiniMax request');
          };
          await loadKeyStatus(h, minimaxCatalog);
          const minimaxPassword = passwordInput(renderSettings());
          check('MiniMax is output-only and shows a masked API key input',
            !inputProvider.options.some(([id]) => id === 'minimax') && minimaxPassword?.['aria-label'] === 'MiniMax API 密钥');
          minimaxPassword.onChange(minimaxKey);
          await verifyKey(renderSettings()).onClick();
          await loadKeyStatus(h, minimaxCatalog);
          const minimaxPicker = findControl(renderSettings(), props => props?.options?.some(([id]) => id === minimaxVoice));
          check('MiniMax loads the available voices and keeps the verified key off browser storage',
            minimaxVerified && !!minimaxPicker && !passwordInput(renderSettings()) &&
            !Array.from(memStore.values()).some(value => value.includes(minimaxKey)));
          minimaxPicker.onChange(minimaxVoice);
          cancelKeyEdit('MiniMax');
          findControl(renderSettings(), props => props?.options?.some(([id]) => id === 'speech-2.8-hd')).onChange('speech-2.8-hd');
          const minimaxPitch = findControl(renderSettings(), props => props?.type === 'range' && props['aria-label'] === '音调');
          minimaxPitch.onChange({ target: { value: '-2' } });
          const minimaxSaved = JSON.parse(memStore.get('dsh-tts-settings'));
          const minimaxPreview = findControl(renderSettings(), props => props?.title === '试听' && props?.onClick);
          minimaxPreview?.onClick();
          await new Promise(resolve => setImmediate(resolve));
          check('MiniMax persists and sends its own voice, model and pitch for previews',
            minimaxSaved.provider === 'minimax' && minimaxSaved.minimax.voice === minimaxVoice &&
            minimaxRequest?.provider === 'minimax' && minimaxRequest.custom.voice === minimaxVoice &&
            minimaxRequest.custom.model === 'speech-2.8-hd' && minimaxRequest.custom.pitch === -2);

          const lateJob = Promise.withResolvers();
          const previewStarted = Promise.withResolvers();
          const previewCalls = [];
          const audioHost = injectedComponents.find(({ slot, fn }) =>
            slot === 'shell.overlay' && fn().name === 'TtsAudioHost')?.fn();
          const setAudio = audioHost().props.ref;
          let audioStarts = 0;
          setAudio({ async play() { audioStarts++; }, pause() {}, load() {}, removeAttribute() {} });
          try {
            globalThis.fetch = async (url, options) => {
              previewCalls.push([url, options.method]);
              if (url === '/dsh-tts-api/speak') {
                previewStarted.resolve(options.signal);
                // Model a response that has already arrived while JSON decoding is pending.
                return { ok: true, json: () => lateJob.promise };
              }
              return { ok: true };
            };
            previewInput(renderSettings()).onChange({ target: { value: 'Stop the pending preview.' } });
            findControl(renderSettings(), props => props?.onClick?.name === 'onPreview').onClick();
            const activeSignal = await Promise.race([
              previewStarted.promise,
              new Promise(resolve => setImmediate(resolve)),
            ]);
            findControl(renderSettings(), props => props?.onClick?.name === 'onPreview').onClick();
            lateJob.resolve({ jobId: 'late-preview', chunks: ['/dsh-tts-audio/test'], total: 2 });
            await new Promise(resolve => setImmediate(resolve));
            check('stopping a pending paid preview aborts its request and cancels a late job',
              activeSignal?.aborted === true && previewCalls.length === 2 &&
              previewCalls[1][0] === '/dsh-tts-api/chunk-next?job=late-preview&cancel=1' &&
              previewCalls[1][1] === 'POST' && audioStarts === 0);
          } finally {
            setAudio(null);
          }

          const previousAudioContext = window.AudioContext;
          const previousWebkitAudioContext = window.webkitAudioContext;
          const previousLanguage = document.documentElement.lang;
          const rawChunkError = '模拟上游原始错误';
          window.AudioContext = undefined;
          window.webkitAudioContext = undefined;
          setAudio({ async play() {}, pause() {}, load() {}, removeAttribute() {} });
          try {
            for (const [language, localizedMessage, includeCode] of [
              ['en', 'Later-section synthesis failed', true],
              ['zh-CN', '后续段落合成失败', false],
            ]) {
              document.documentElement.lang = language;
              const jobId = 'localized-chunk-' + language;
              const requests = [];
              globalThis.fetch = async url => {
                requests.push(String(url));
                if (url === '/dsh-tts-api/speak') {
                  return { ok: true, json: async () => ({ jobId, chunks: [false], total: 2 }) };
                }
                if (url === '/dsh-tts-api/chunk-next?job=' + jobId) {
                  const body = { error: rawChunkError };
                  if (includeCode) body.i18n = { code: 'host.chunkFail' };
                  return { ok: false, json: async () => body };
                }
                return Response.json({});
              };
              previewInput(renderSettings()).onChange({ target: { value: jobId } });
              findControl(renderSettings(), props => props?.onClick?.name === 'onPreview').onClick();
              await new Promise(resolve => setTimeout(resolve, 220));
              const contents = allText(renderSettings());
              check('chunk playback error uses ' + language + ' without showing raw detail',
                requests.includes("/dsh-tts-api/chunk-next?job=" + jobId) &&
                contents.includes(localizedMessage) && !contents.includes(rawChunkError));
            }
          } finally {
            setAudio(null);
            document.documentElement.lang = previousLanguage;
            window.AudioContext = previousAudioContext;
            window.webkitAudioContext = previousWebkitAudioContext;
          }

          providerControl.onChange('breeze-tts2');
          const sampleAudio = { async play() {}, pause() {}, load() {}, removeAttribute() {} };
          setAudio(sampleAudio);
          let breezeRequest, breezeConnection;
          globalThis.fetch = async (url, options) => {
            if (url === '/dsh-tts-api/breeze-voices') return Response.json({ host: '127.0.0.1', port: 7860, online: true, voices: ['示例'] });
            if (url === '/dsh-tts-api/breeze-connection') {
              breezeConnection = JSON.parse(options.body);
              if (breezeConnection.port === '0') return Response.json({ i18n: { code: 'host.breezeEndpoint' } }, { status: 400 });
              return Response.json({ ...breezeConnection, online: true });
            }
            if (url === '/dsh-tts-api/speak') {
              breezeRequest = JSON.parse(options.body);
              return Response.json({ url: '/dsh-tts-audio/breeze-test', breezeToken: 'sample' });
            }
            if (url === '/dsh-tts-api/breeze-save') {
              const body = JSON.parse(options.body);
              if (body.token === 'sample' && body.name === '温柔') return Response.json({ voices: ['示例', '温柔'] });
            }
            throw new Error('Unexpected Breeze request');
          };
          const breezeEffects = [];
          const breezeDesign = renderSettings(breezeEffects);
          const cleanupBreeze = breezeEffects.find(fn => fn.toString().includes('/dsh-tts-api/breeze-voices'))();
          await new Promise(resolve => setImmediate(resolve));
          check('Breeze enables live reply tags with a plain preview', tagReference(breezeDesign)?.props.supportsTags === true &&
            tagReference(breezeDesign)?.props.taggedPreview === false);
          check('Breeze design and cloning have distinct controls and local service health',
            allText(renderSettings()).includes('已连接') && !findControl(breezeDesign, props => props?.label === '参考音色'));
          const breezeField = name => findControl(renderSettings(), props => props?.['aria-label'] === name);
          function voiceNameInput(tree) {
            if (tree?.props?.['aria-label'] === '音色名称') return tree;
            for (const child of tree?.children || []) {
              const found = voiceNameInput(child);
              if (found) return found;
            }
          }
          const nameField = voiceNameInput(breezeDesign);
          check('Breeze uses a growing description and keeps refresh in cloning only',
            breezeField('声音描述').minRows === 2 && !allText(breezeDesign).includes('刷新音色'));
          primitives.Input = 'input';
          react.useState = h.useState;
          try {
            const [empty, filled] = ['', '温柔'].map(value => nameField.type({ ...nameField.props, value }));
            check('Breeze keeps the native input mounted across empty edits',
              empty.type === filled.type && empty.children[0]?.type === 'input' && filled.children[0]?.type === 'input');
          } finally {
            delete primitives.Input;
            Object.assign(react, orig);
          }
          check('Breeze displays the host address and port', breezeField('服务地址').value === '127.0.0.1' && breezeField('端口').value === '7860');
          breezeField('服务地址').onChange('192.168.31.18');
          breezeField('端口').onChange('0');
          await breezeField('测试并保存').onClick();
          check('failed Breeze validation shows the reason and keeps the active host visible',
            allText(renderSettings()).includes('局域网 IPv4') && allText(renderSettings()).includes('127.0.0.1:7860'));
          breezeField('端口').onChange('8786');
          await breezeField('测试并保存').onClick();
          check('Breeze verifies and saves both fields on the host only',
            breezeConnection.host === '192.168.31.18' && breezeConnection.port === '8786' &&
            allText(renderSettings()).includes('192.168.31.18:8786') &&
            !memStore.get('dsh-tts-settings').includes('192.168.31.18'));
          findControl(renderSettings(), props => props?.['aria-label'] === '声音描述').onChange('温柔清晰');
          findControl(renderSettings(), props => props?.title === '试听' && props?.onClick).onClick();
          await new Promise(resolve => setImmediate(resolve));
          check('Breeze design preview sends only the selected local voice settings',
            breezeRequest?.provider === 'breeze-tts2' && breezeRequest.custom.mode === 'design' &&
            breezeRequest.custom.instruction === '温柔清晰' && !breezeRequest.custom.baseUrl);
          breezeField('音色名称').onChange('温柔');
          sampleAudio.onended?.();
          check('Breeze enables saving after a design preview', !breezeField('保存音色').disabled);
          await breezeField('保存音色').onClick();
          const savedVoice = JSON.parse(memStore.get('dsh-tts-settings')).breeze;
          check('Breeze selects the saved reference', savedVoice.mode === 'clone' && savedVoice.reference === '温柔');
          findControl(renderSettings(), props => props?.label === '参考音色').onChange('');
          const voiceTab = mode => findControl(renderSettings(), props => props?.role === 'tab' && props.id === 'breeze-tab-' + mode);
          check('Cloning places refresh alongside the reference', allText(renderSettings()).includes('刷新音色'));
          check('Saving activates the cloning tab', voiceTab('clone')['aria-selected'] && !breezeField('声音描述'));
          voiceTab('design').onClick();
          check('Design restores the description and hides the reference', voiceTab('design')['aria-selected'] &&
            breezeField('声音描述').value === '温柔清晰' && !findControl(renderSettings(), props => props?.label === '参考音色'));
          voiceTab('clone').onClick();
          const breezeReference = findControl(renderSettings(), props => props?.label === '参考音色');
          check('Breeze cloning requires a reference and lists the available pairs',
            breezeReference.options.some(([id]) => id === '示例') &&
            allText(renderSettings()).includes('参考音色'));
          breezeReference.onChange('示例');
          findControl(renderSettings(), props => props?.title === '试听' && props?.onClick).onClick();
          await new Promise(resolve => setImmediate(resolve));
          sampleAudio.onended?.();
          const breezePrefs = JSON.parse(memStore.get('dsh-tts-settings'));
          check('Breeze clone selection persists and is sent to the synthesis route',
            breezePrefs.provider === 'breeze-tts2' && breezePrefs.breeze.reference === '示例' &&
            breezeRequest?.custom.mode === 'clone' && breezeRequest.custom.reference === '示例' &&
            breezeRequest.custom.instruction === '' && breezePrefs.breeze.instruction === '温柔清晰');
          cleanupBreeze();
          setAudio(null);
          providerControl.onChange('volcengine');
          check('Volcengine enables live reply tags', tagReference(renderSettings())?.props.supportsTags === true);
          const volcengineEndpoint = '/dsh-tts-api/volcengine-key';
          const volcengineKey = 'synthetic-volcengine-key';
          let volcengineVerified = false;
          let volcenginePreview;
          globalThis.fetch = async (url, options) => {
            if (url === volcengineEndpoint) {
              if (options.method !== 'POST') return { ok: true, json: async () => ({ configured: volcengineVerified }) };
              const { apiKey } = JSON.parse(options.body);
              volcengineVerified = apiKey === volcengineKey;
              return { ok: volcengineVerified, json: async () => ({ verified: volcengineVerified }) };
            }
            if (url === '/dsh-tts-api/speak') {
              volcenginePreview = JSON.parse(options.body);
              return { ok: true, json: async () => ({ url: '/dsh-tts-audio/volcengine-test' }) };
            }
            throw new Error('Unexpected Volcengine request');
          };
          await loadKeyStatus(h, volcengineEndpoint);
          check('Volcengine prompts for a separate Ark API key and displays the Seed-Audio model',
            allText(renderSettings()).includes('doubao-seed-audio-1-5-261128') &&
            passwordInput(renderSettings())?.['aria-label'] === '火山方舟 API Key');
          passwordInput(renderSettings()).onChange(volcengineKey);
          await verifyKey(renderSettings()).onClick();
          const arkSpeaker = 'zh_female_xiaohe_uranus_bigtts';
          findControl(renderSettings(), props => props?.options?.some(([id]) => id === arkSpeaker)).onChange(arkSpeaker);
          findControl(renderSettings(), props => props?.['aria-label'] === '声音描述' && props?.onChange).onChange('清亮轻盈');
          findControl(renderSettings(), props => props?.title === '试听' && props?.onClick)?.onClick();
          await new Promise(resolve => setImmediate(resolve));
          check('Ark persists the reference voice and description and sends both on regular preview',
            JSON.parse(memStore.get('dsh-tts-settings')).volcengine.speaker === arkSpeaker &&
            volcenginePreview?.custom?.speaker === arkSpeaker && volcenginePreview.custom.description === '清亮轻盈' &&
            volcenginePreview.custom.prompt === false);
          const mode = findControl(renderSettings(), props => props?.label === '按音频提示词试听');
          mode.onChange(true);
          const prompt = '[2.7s:5.7s]“欢迎体验。”\n加入水声特效。';
          previewInput(renderSettings()).onChange({ target: { value: prompt } });
          findControl(renderSettings(), props => props?.title === '试听' && props?.onClick)?.onClick();
          await new Promise(resolve => setImmediate(resolve));
          check('Volcengine previews the intact creative prompt and keeps the Ark key off browser storage',
            volcengineVerified && !passwordInput(renderSettings()) &&
            !Array.from(memStore.values()).some(value => value.includes(volcengineKey)) &&
            volcenginePreview?.provider === 'volcengine' && volcenginePreview?.custom?.prompt === true &&
            volcenginePreview.text === prompt);
          cancelKeyEdit('Volcengine Ark');
          providerControl.onChange('edge-tts');
          inputProvider.onChange('volcengine');
          const asrKeyEndpoint = '/dsh-tts-api/volcengine-asr-key';
          const asrKey = 'synthetic-doubao-asr-key';
          const asrResource = 'volc.seedasr.sauc.concurrent';
          let asrVerification;
          globalThis.fetch = async (url, options) => {
            if (url !== asrKeyEndpoint) throw new Error('Unexpected ASR credential request');
            if (options.method !== 'POST') return Response.json({ configured: false });
            asrVerification = JSON.parse(options.body);
            return Response.json({ verified: true });
          };
          await loadKeyStatus(h, asrKeyEndpoint);
          findControl(renderSettings(), props => props?.options?.some(([id]) => id === asrResource)).onChange(asrResource);
          const asrPassword = passwordInput(renderSettings());
          check('Volcengine ASR prompts for a separate Doubao Voice API key', asrPassword?.['aria-label'] === '豆包语音 API Key');
          asrPassword.onChange(asrKey);
          await verifyKey(renderSettings()).onClick();
          const asrSaved = JSON.parse(memStore.get('dsh-tts-settings'));
          check('Volcengine ASR saves the resource and verifies the key only on the host',
            asrSaved.voiceInputProvider === 'volcengine' && asrSaved.volcengineAsrResource === asrResource &&
            asrVerification?.apiKey === asrKey && asrVerification.resource === asrResource &&
            !Array.from(memStore.values()).some(value => value.includes(asrKey)));
          cancelKeyEdit('Volcengine ASR');
          inputProvider.onChange('fish-audio');
          const fishAsrEndpoint = '/dsh-tts-api/fish-audio-asr-key';
          const fishAsrKey = 'synthetic-fish-stt-key';
          let fishAsrVerification;
          globalThis.fetch = async (url, options) => {
            if (url !== fishAsrEndpoint) throw new Error('Unexpected Fish Audio ASR credential request');
            if (options.method !== 'POST') return Response.json({ configured: false });
            fishAsrVerification = JSON.parse(options.body);
            return Response.json({ verified: true });
          };
          await loadKeyStatus(h, fishAsrEndpoint);
          const fishAsrPassword = passwordInput(renderSettings());
          check('Fish Audio transcription key is editable with Edge TTS selected',
            fishAsrPassword?.['aria-label'] === 'Fish Audio 识别 API 密钥');
          fishAsrPassword.onChange(fishAsrKey);
          await verifyKey(renderSettings()).onClick();
          check('Fish Audio ASR verifies on its own endpoint without storing the credential in the browser',
            fishAsrVerification?.apiKey === fishAsrKey && !passwordInput(renderSettings()) &&
            !Array.from(memStore.values()).some(value => value.includes(fishAsrKey)));
          cancelKeyEdit('Fish Audio ASR');
          inputProvider.onChange('elevenlabs');
        } finally {
          globalThis.fetch = originalFetch;
        }
      } finally {
        providerControl?.onChange('edge-tts');
        if (savedSettings === undefined) memStore.delete('dsh-tts-settings');
        else memStore.set('dsh-tts-settings', savedSettings);
        memStore.delete('dsh-tts-preview-text');
      }
    } catch (e) {
      check('settings renders playback controls', false, String(e && e.stack || e).slice(0, 200));
    }
  }
}

// Single-file (short-text) reads must seed chunkProgress/readingIndex so the
// overlay and click-to-pause activate without the chunked path.
{
  try {
    const src = globalThis.__dshTtsClientSrc || '';
    // 1) speakText seeds 1/1 progress at the start of playback
    const seedOk = /shared\.readSessionId\s*=\s*sessionId;[\s\S]{0,400}?shared\.chunkProgress\s*=\s*\{\s*index:\s*1,\s*total:\s*1\s*\}[\s\S]{0,200}?shared\.readingIndex\s*=\s*1;/.test(src);
    check('speakText seeds 1/1 progress for single-file reads', seedOk);
    // 2) overlay visible gate accepts total >= 1 (not > 1)
    check('overlay visible accepts total >= 1', /cp\s*&&\s*cp\.total\s*>=\s*1/.test(src));
    // 3) hidden bar must not intercept clicks: pointer-events:none by default,
    //    auto only under [data-visible]
    const barDefaultNone = /\.dsh-tts-reading-bar\{[^}]*pointer-events:none/.test(src);
    const barVisibleAuto = /\.dsh-tts-reading-overlay\[data-visible\][^{]*\.dsh-tts-reading-bar\{[^}]*pointer-events:auto/.test(src);
    check('hidden bar does not intercept clicks', barDefaultNone && barVisibleAuto,
      `defaultNone=${barDefaultNone} visibleAuto=${barVisibleAuto}`);
    // 4) onBarClick never throws on missing event + reads live shared.speaking
    const clickOk = /const onBarClick[\s\S]{0,600}?typeof e\.stopPropagation[\s\S]{0,200}?shared\.speaking\) togglePause\(\)/.test(src);
    check('onBarClick hardened (no-throw + live speaking)', clickOk);
    // 5) The directory can locate a clicked paragraph without installing a follower.
    const anchorOk = /new WeakRef\(opts\.messageEl\)/.test(src) &&
      /shared\.readingMsgEl \? shared\.readingMsgEl\.deref\(\) : null/.test(src);
    check('manual paragraph locator uses the anchored message element', anchorOk);
    check('manual paragraph locator respects prefers-reduced-motion',
      src.includes('(prefers-reduced-motion: reduce)') &&
      src.includes('behavior: ttsReducedMotion() ? "auto" : "smooth"'));
    check('client no longer registers approval polling or automatic scroll',
      !/ttsFollowTick|tts-notify-poller|\/dsh-tts-api\/notify/.test(src));
    // 6) compact bar: no "n / total" counter in bar text (tooltip only)
    const noCounter = !/overlay\.reading"\)\) \+ "  " \+ idx/.test(src) && !/\("overlay\.paused"\) : t\("overlay\.reading"\)\) \+/.test(src);
    const pausedOk = /shared\.paused \? t\("overlay\.paused"\) : t\("overlay\.reading"\)(?!\) \+)/.test(src);
    check('bar compact: paused/reading text only, no counter', noCounter && pausedOk,
      `noCounter=${noCounter} pausedOk=${pausedOk}`);
    // 8) playback mutual exclusion: playSeq generation guards all audio
    // callbacks; stop hard-aborts decode via load(); chunk queue is indexed
    // (no push-on-resolve reorder).
    const seqBump = /shared\.playSeq = \(shared\.playSeq \|\| 0\) \+ 1/.test(src);
    const webAudio = src.slice(src.indexOf('async function playChunks('), src.indexOf('async function playChunksAudio('));
    const fallback = src.slice(src.indexOf('async function playChunksAudio('), src.indexOf('async function speakText('));
    const single = src.slice(src.indexOf('const releaseAudioEl ='), src.indexOf('el.src = result.url'));
    const webGuard = webAudio.includes('shared.playSeq !== mySeq') && webAudio.includes('if (finished || stale()) return;');
    const fallbackGuard = fallback.includes('shared.playSeq !== mySeq') &&
      fallback.includes('el.onended === fin') && fallback.includes('el.onerror === failed');
    const singleGuard = ['onended', 'onerror'].every(event =>
      single.split('el.' + event + ' = () => {')[1]?.trimStart().startsWith('if (shared.playSeq !== mySeq) return;'));
    const loadAbort = /el\.load\(\);/.test(src);
    const indexedQ = /const queue = new Array\(total\)/.test(src) && /queue\[want\] = r\.url/.test(src) && /queue\[cursor\]/.test(src);
    const noPush = !/queue\.push\(r\.url\)/.test(src);
    check('playback generation guards callbacks (no overlap)', seqBump && webGuard && fallbackGuard && singleGuard,
      `bump=${seqBump} webAudio=${webGuard} fallback=${fallbackGuard} single=${singleGuard}`);
    check('stop aborts decode via load()', loadAbort);
    check('chunk queue indexed by chunk idx (no reorder)', indexedQ && noPush,
      `indexed=${indexedQ} noPush=${noPush}`);
    // 9) fluency trio: skipped-slot advance, stall watchdog (text-only,
    // never touches playbackRate — varispeed would deepen the timbre).
    const skipSlot = /queue\[want\] = false/.test(src) && /queue\[cursor\] === false/.test(src);
    const stallDog = /shared\.stalling = true/.test(src) && /chunk\.stalling/.test(src)
      && !/stallStretch/.test(src) && !/\*\s*0\.85/.test(src);
    check('skipped chunks advance without gap', skipSlot);
    check('stall watchdog shows synthesizing, rate untouched', stallDog);
    // 10) starvation clamp: a chunk decoded late must start at now, never in
    // the past (past start plays immediately while bookkeeping lags, so the
    // next chunk overlaps the tail — sustained RTF > 1).
    const starveClamp = /Math\.max\(nextStart,\s*ctx\.currentTime/.test(src);
    check('starved chunk clamps to now (no tail overlap)', starveClamp);
  } catch (e) {
    check('single-file progress regression checks', false, String(e && e.stack || e).slice(0, 200));
  }
}

// Archived-session guard: archiving the session being read aloud must STOP
// the read (the session left the workspace, so speaking for it is nonsense).
// Regression test for "归档了正在朗读的会话，session 已从工作区消失但仍在读".
{
  const A = globalThis.window.__dshTtsArchive;
  if (!A || typeof A.sync !== 'function') {
    check('archive guard hook exposed (__dshTtsArchive)', false, 'hook missing');
  } else {
    // 1) the guard tracks the Host's archive set
    A.sync(['sess-a', 'sess-b']);
    check('archive guard tracks the host archive set',
      A.isArchived('sess-a') === true && A.isArchived('sess-b') === true && A.isArchived('sess-z') === false,
      'archived=' + JSON.stringify(A.archived()));
    // 2) an archived session may not start a new read
    check('archived session cannot start a read',
      A.canRead('sess-a') === false && A.canRead('sess-z') === true);
    // 3) a session-less read (settings preview / selection) is always allowed
    check('session-less read is always allowed', A.canRead(null) === true);
    // 4) unarchive removes the member again (the host set is authoritative)
    A.sync(['sess-b']);
    check('unarchive clears the archived member',
      A.isArchived('sess-a') === false && A.isArchived('sess-b') === true,
      'archived=' + JSON.stringify(A.archived()));
    // 5) syncing the set while nothing is playing must not report a stop
    check('archive sync without a read reports no stop', A.sync(['sess-b']) === false);
    // 6) source-level: the guard subscribes to the workspaces root hook and
    //    stops the read through stopSpeaking()
    const src = globalThis.__dshTtsClientSrc || '';
    const usesHook = /useWorkspaces/.test(src);
    const stopsRead = /if \(readArchived\) \{\s*stopSpeaking\(\);/.test(src);
    const tracksSession = /shared\.readSessionId = sessionId;/.test(src);
    const guardsStart = /if \(!canReadSession\(sessionId\)\) \{/.test(src);
    const clearsOnStop = /shared\.readSessionId = null;/.test(src);
    check('archive guard stops the read and refuses a new one',
      usesHook && stopsRead && tracksSession && guardsStart && clearsOnStop,
      `hook=${usesHook} stop=${stopsRead} track=${tracksSession} guard=${guardsStart} clear=${clearsOnStop}`);
  }
}

// ---- Built-in speech cleanup ----
{
  const plainText = globalThis.window.__dshTtsPlainText;
  check('Markdown cleanup preserves bracketed prose',
    plainText('（笑）hello **bold**') === '（笑）hello bold');
  check('Markdown cleanup skips whole tables and keeps surrounding prose and audio tags',
    plainText('开场。\n\n| 项目 | 结果 |\n| :--- | ---: |\n| A\\|B | 成功 |\n单单元格也属于表格\n\n[whispers] 结束。') === '开场。 [whispers] 结束。');
  check('Markdown cleanup skips tables without outer pipes and preserves the next block',
    plainText('项目 | 结果\n- | -\n甲 | 乙\n## 结论') === '结论');
  check('ordinary pipe-delimited text is still read when there is no table delimiter',
    plainText('甲 | 乙\n接着说。') === '甲 乙 接着说。');
  check('spoken text skips raw URLs and link destinations while keeping human-readable labels',
    plainText('[产品文档](https://example.com/docs(v2)) https://example.com/api?q=1&next=2；www.example.org，example.dev。') === '产品文档 ； ， 。');
  check('spoken text skips Unix, Windows, relative, quoted and standalone file paths',
    plainText('看这里：/Users/test/a.txt C:\\Users\\test\\a.txt ./docs/a.md src/main.js:12:3 "~/My Folder/a.pdf" README.md\n正文结束。') === '看这里： 正文结束。');
  check('references alone are silent and prose, dates and ElevenLabs tags are preserved',
    plainText('<https://example.com/path>.') === '' &&
    plainText('[https://example.com](https://example.com)') === '' &&
    plainText('[whispers] 2026/12/08 发布，and/or。') === '[whispers] 2026/12/08 发布，and/or。');
  check('spoken text skips protocol-relative URLs, local addresses and network shares',
    plainText('file:///tmp/test.txt //example.org/path localhost:3000 127.0.0.1:8000/api \\\\server\\share\\data\n完毕。') === '完毕。');
  check('inline code displays literal tag names and preserves neighboring voice commands',
    plainText('[excited] ` [happy] ` 和 `` `[whispering]` `` [sad]。') === '[excited] happy 和 whispering [sad]。');
  check('fenced and indented code blocks never forward display tags',
    plainText('[excited] 开场。\n\n~~~js\n[happy]\n~~~\n\n    [whispering]\n\n```\n[sad]\n```\n\n[whispers] 结束。') === '[excited] 开场。 [whispers] 结束。');
  check('nested Markdown link labels and destinations cannot activate voice commands',
    plainText('[excited] [参考 [happy]](https://example.com/docs(v2)?tag=[sad]) [whispers](https://example.com) ![[laughing]](image.png) [sad]。') === '[excited] 参考 happy whispers [sad]。');
  check('link syntax ignores code brackets, HTML attributes and parentheses inside a quoted title',
    plainText('[参考 `]` <b title="]">[happy]</b>](https://example.com "Title ) [sad]") [excited]。') === '参考 happy [excited]。');
  check('full, collapsed and shortcut reference links display literal tags',
    plainText('[参考 [happy]][doc] [sad][] [whispers] [excited] 正文。\n\n[doc]: https://example.com\n[sad]: https://example.com\n[whispers]: https://example.com') === '参考 happy sad whispers [excited] 正文。');
  check('nested HTML, quoted attributes and comments cannot activate voice commands',
    plainText('[excited] <span title="[sad] >">[happy] <b>[whispers]</b></span><!-- [crying] --><img alt="[laughing]"/> [sad]。') === '[excited] happy whispers [sad]。' &&
    plainText('<code>`[happy]</code> [excited] 正文。') === 'happy [excited] 正文。');
  check('escaped Markdown brackets and unclosed display markup cannot activate voice commands',
    plainText('\\[happy\\] ` [sad]') === 'happy sad' && plainText('<strong>[happy]') === 'happy');
  check('normal voice commands including consecutive tags remain intact',
    plainText('[excited][whispers] 你好。 [sad]。') === '[excited][whispers] 你好。 [sad]。');
}

// ---- unified TextInput: official focus ring + clear (×) + migrated fields ----
{
  const tiOk =
    clientSrc.includes('const TextInput = props =>') &&
    /outline:var\(--dsw-focus-ring-width\) solid var\(--dsw-focus-ring-color/.test(clientSrc) &&
    clientSrc.includes('"dsh-tts-textin-clear"');
  check('unified TextInput: focus-ring token + clear button + migrated fields', tiOk, `ti=${tiOk}`);
}

// ---- settings header without background diagnostics ----
{
  const headerOk =
    !clientSrc.includes('dsh-tts-nav-pill') &&
    !clientSrc.includes('dsh-tts-search') &&
    ['input', 'output', 'maintenance'].every(group => clientSrc.includes('settingsGroup(t("settings.group.' + group + '"),')) &&
    clientSrc.includes('"dsh-tts-sec-provider"') &&
    clientSrc.includes('"dsh-tts-sec-data"');
  const titleOk = /\.dsh-tts-settings-title\{[^}]*font-size:18px[^}]*line-height:28px/.test(clientSrc);
  const noProbe = !clientSrc.includes('/dsh-tts-api/diagnose') && !clientSrc.includes('dsh-tts-sec-diag');
  check('settings use the shell page title style without running background diagnostics', headerOk && titleOk && noProbe);
}

// ---- shared slider styling ----
{
  const src = globalThis.__dshTtsClientSrc || '';
  const cssText = String((injectedStyles[0] && injectedStyles[0].textContent) || '');
  check('online providers use native range controls',
    /t\("elevenlabs\.speed"\),\s*rangeControl\(/.test(src));
  check('slider rows use the same settings-row grid as dropdown rows',
    !/\.dsh-tts-form-row:has\(>\.dsh-tts-slider\)\{flex-direction:column/.test(cssText) &&
    !/\.dsh-tts-form-row:has\(>\.dsh-tts-slider\)>\.dsh-tts-form-label\{/.test(cssText) &&
    !/\.dsh-tts-field:has\(\.dsh-tts-slider\)>\.dsh-tts-note\{margin-left:0\}/.test(cssText) &&
    /\.dsh-tts-slider\{[^}]*min-height:32px/.test(cssText) &&
    /\.dsh-tts-slider input\[type=range\]\{[^}]*height:18px/.test(cssText) &&
    /\.dsh-tts-slider-scale\{[^}]*line-height:14px/.test(cssText),
    '144px label column / 154px control+hint column / 32px field box');

  check('slider round parts use official radius tokens and corner-shape:round',
    /\.dsh-tts-slider input\[type=range\]\{[^}]*corner-shape:round/.test(cssText) &&
    /::-webkit-slider-thumb\{[^}]*corner-shape:round/.test(cssText) &&
    /::-moz-range-thumb\{[^}]*corner-shape:round/.test(cssText) &&
    /\.dsh-tts-slider-value\{[^}]*border-radius:var\(--dsw-radius-sm\)/.test(cssText),
    'round parts opt out of the shell squircle');

  check('no third-party slider spec leaked into the design system',
    !src.includes('linxin666') && !src.includes('TJMolG_'),
    'only first-party @deepseek-ai tokens are referenced');
}

// ---- auto-save indicator -----------------------------------------------------
{
  const stampOk = /let lastSavedAt = 0;/.test(clientSrc)
    && /store\.setItem\(SETTINGS_KEY, JSON\.stringify\(data\)\);\s*lastSavedAt = Date\.now\(\);/.test(clientSrc);
  const uiOk = /const savedAtText = lastSavedAt/.test(clientSrc)
    && /className: "dsh-tts-saved"/.test(clientSrc)
    && /previewBar,[\s\S]{0,900}saveIndicator,/.test(clientSrc);
  const scopeOk = /let lastSavedScope = "";/.test(clientSrc)
    && /function saveSettings\(scope\)/.test(clientSrc)
    && /const saveScopeText = \(\) =>/.test(clientSrc)
    && /saveSettings\("provider"\)/.test(clientSrc);
  const i18nOk = clientSrc.includes('"save.savedAt"')
    && clientSrc.includes('"save.savedWhat"')
    && clientSrc.includes('"save.tip"')
    && clientSrc.includes('"save.scope.provider"')
    && /t\("save\.savedWhat", \{ scope, time \}\)/.test(clientSrc);
  check('preview card reports the last automatic save with a timestamp and scope',
    stampOk && uiOk && scopeOk && i18nOk, `stamp=${stampOk} ui=${uiOk} scope=${scopeOk} i18n=${i18nOk}`);
}

// ---- actionable error boxes + toast copy --------------------------------
{
  const boxOk = /const errorBox = \(message, opts\) =>/.test(clientSrc)
    && /dsh-tts-errbox-clamp/.test(clientSrc)
    && /const errorNextStep = message =>/.test(clientSrc);
  const wiredOk = clientSrc.includes("? errorBox(error,");
  const copyOk = /function copyToClipboard\(text\)/.test(clientSrc)
    && /setCopied\(copyToClipboard\(toast\.text\)\)/.test(clientSrc);
  const i18nOk = ["err.copy", "err.copied", "err.expand", "err.collapse", "err.retry", "err.jump"]
    .every(k => clientSrc.includes('"' + k + '"'));
  check('errors clamp to two lines with copy, retry and jump actions',
    boxOk && wiredOk && copyOk && i18nOk,
    `box=${boxOk} wired=${wiredOk} copy=${copyOk} i18n=${i18nOk}`);
}

// ---- long-text paragraph directory (locate only, never seek) ---------------
{
  const start = clientSrc.indexOf("const ttsLocateChunk = idx => {");
  const end = start >= 0 ? clientSrc.indexOf("\n        };", start) : -1;
  const body = start >= 0 && end > start ? clientSrc.slice(start, end) : "";
  // The locate path must stay read-only: no playback/queue mutation, no
  // synthesis call. That is what guarantees it can never drop a word.
  const ro = !!body && !/readingIndex\s*=|chunkProgress\s*=|playSeq\s*=|fetchNextChunk|playChunks\(|stopSpeaking\(/.test(body);
  const spansOk = /const ttsChunkText = \(idx, total\) =>/.test(clientSrc)
    && /const sp = shared\.chunkSpans;/.test(clientSrc)
    && /const ttsChunkItems = \(\) =>/.test(clientSrc);
  // Visible feedback and a document-wide fallback with shorter needles for
  // rendered Markdown that differs from the spoken plain text.
  const visibleOk = /\.dsh-tts-located\{background:rgba\(77,107,254,\.16\) !important/.test(clientSrc)
    && /add\("dsh-tts-located"\)/.test(clientSrc)
    && /querySelectorAll\("p,li,blockquote,pre,td,div,section"\)/.test(clientSrc)
    && /for \(const n of \[20, 12, 8\]\)/.test(clientSrc)
    && /let bestLen = Infinity;/.test(clientSrc)
    && /dsh-tts-located\\b/.test(clientSrc)
    && /if \(el\.querySelector && el\.querySelector\("\.dsh-tts-reading-overlay, \.dsh-tts-toast"\)\) return false;/.test(clientSrc);
  const uiOk = clientSrc.includes('className: "dsh-tts-reading-chunks"')
    && clientSrc.includes('className: "dsh-tts-chunk-toggle"')
    && clientSrc.includes('t("overlay.chunks")')
    && clientSrc.includes('t("overlay.chunkNote")')
    && /const \[chunkListOpen, setChunkListOpen\] = react\.useState\(false\)/.test(clientSrc);
  check('paragraph directory locates text from exact spans without touching playback',
    ro && spansOk && uiOk && visibleOk,
    `readonly=${ro} spans=${spansOk} ui=${uiOk} visible=${visibleOk}`);
}

// ---- settings utilities: data folder, cache and remembered preview
{
  const dataOk = clientSrc.includes('"/dsh-tts-api/data-dir"')
    && clientSrc.includes('"/dsh-tts-api/open-data-dir"')
    && clientSrc.includes('t("settings.openDataDir")')
    && /settings\.dataDirFail/.test(clientSrc);
  const previewOk = /const PREVIEW_TEXT_KEY = "dsh-tts-preview-text";/.test(clientSrc)
    && /localStorage\.getItem\(PREVIEW_TEXT_KEY\)/.test(clientSrc)
    && /localStorage\.setItem\(PREVIEW_TEXT_KEY, String\(v\)\)/.test(clientSrc);
  const resetRemoved = !clientSrc.includes('onResetClick') && !clientSrc.includes('settings.reset');
  check('settings keep data folder and remembered preview',
    resetRemoved && dataOk && previewOk,
    `resetRemoved=${resetRemoved} data=${dataOk} preview=${previewOk}`);
}

// ---- narrow screens ---------------------------------------------------------
{
  const mediaOk = /@media \(max-width:760px\)\{/.test(clientSrc)
    && /\.dsh-tts-form-row\{flex-direction:column;align-items:stretch/.test(clientSrc)
    && /@media \(max-width:480px\)\{/.test(clientSrc)
    && /\.dsh-tts-reading-overlay\{top:auto;bottom:84px/.test(clientSrc);
  check('narrow screens stack labels and move the reading bar',
    mediaOk, `media=${mediaOk}`);
}

// ---- synth cache ----
{
  const cacheOk = clientSrc.includes('"/dsh-tts-api/cache-info"')
    && clientSrc.includes('"/dsh-tts-api/cache-clear"')
    && /t\("settings\.cacheLine", \{ files: cacheInfo\.files, size: fmtBytes\(cacheInfo\.bytes\) \}\)/.test(clientSrc)
    && /t\("settings\.cacheClear"\)/.test(clientSrc);
  check('synth cache controls remain available', cacheOk);
}

// ---- narrow settings layout and sidebar icon ----
{
  const narrowOk = /@container \(max-width:420px\)/.test(clientSrc) &&
    clientSrc.includes('.dsh-tts-module>.dsh-tts-dd{width:100%;max-width:none}');
  const iconSlot = injectedComponents.find(({ slot }) => slot === 'settings.section.icon');
  const icon = iconSlot?.fn()({ size: 20 });
  const iconOk = icon?.type === 'svg' && icon.props.width === 20 && icon.props.height === 20
    && icon.props.fill === 'none' && icon.props.stroke === 'currentColor'
    && icon.props.strokeLinecap === 'round' && icon.children.length === 1
    && icon.children[0]?.type === 'path' && (icon.children[0].props.d.match(/M/g) || []).length === 5;
  check('narrow panels stack controls and settings uses an outline waveform', narrowOk && iconOk);
}

// Exercise the mounted voice conversation slot with local audio and HTTP doubles.
{
  const VoiceChat = injectedComponents.findLast(({ slot, fn }) =>
    slot === 'conversation.input.left' && fn().name === 'VoiceChatButton')?.fn();
  const AudioHost = injectedComponents.findLast(({ slot, fn }) =>
    slot === 'shell.overlay' && fn().name === 'TtsAudioHost')?.fn();
  const audioRef = AudioHost().props.ref;
  const audio = { async play() {}, pause() {}, load() {}, removeAttribute() {} };
  audioRef(audio);
  const originalReact = { ...react };
  const originalFetch = globalThis.fetch;
  const originalContext = window.AudioContext;
  const originalMediaDevices = navigator.mediaDevices;
  const hooks = makeHookCtx();
  const effects = [];
  const spoken = [];
  const asrCalls = [];
  const modeCalls = [];
  const modeTags = [];
  const modeAmounts = [];
  let processor;
  let released = false;
  let trajectory = { partial: null, eventNodes: [] };
  let running = false;
  let pendingSubmissions = [];
  let draft = '';
  let transcribed;
  let sent = 0;
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const render = () => {
    hooks.reset();
    const node = VoiceChat({
      sessionId: 'voice-chat-test',
      useSession: selector => selector({ running, pendingSubmissions }),
      useInput: selector => selector({ draft, attachmentIds: [], phase: 'plain' }),
      useTrajectory: selector => selector(trajectory),
      inputActions: {
        captureInsertion: () => ({ rev: 1 }),
        insertText: (text, span) => { transcribed = text; return span.rev === 1; },
        setDraft: () => { throw new Error('guarded draft insertion was bypassed'); },
        submit: () => { sent++; modeCalls.push('submit'); },
      },
    });
    for (const effect of effects.splice(0)) effect();
    return node;
  };
  try {
    Object.assign(react, {
      useState: hooks.useState,
      useRef: value => hooks.useState(() => ({ current: value }))[0],
      useEffect(effect, deps) {
        const [state] = hooks.useState(() => ({}));
        if (deps && state.deps && deps.every((value, index) => value === state.deps[index])) return;
        state.deps = deps;
        effects.push(() => { state.cleanup?.(); state.cleanup = effect(); });
      },
    });
    window.AudioContext = class {
      sampleRate = 16000;
      destination = {};
      async resume() {}
      async close() {}
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createScriptProcessor() { return processor = { connect() {}, disconnect() {} }; }
    };
    navigator.mediaDevices = {
      async getUserMedia() {
        const track = { getSettings: () => ({ echoCancellation: true }), stop: () => { released = true; } };
        return { getTracks: () => [track], getAudioTracks: () => [track] };
      },
    };
    globalThis.fetch = async (url, request) => {
      if (url.includes('/voice-chat/mode')) {
        const query = new URL(url, 'http://localhost').searchParams;
        modeCalls.push(query.get('action'));
        modeTags.push(query.get('audioTags'));
        modeAmounts.push(query.get('tagAmount'));
        return Response.json({ ok: query.get('session') === 'voice-chat-test' });
      }
      if (url.includes('/voice-chat/asr')) {
        const endpoint = new URL(url, 'http://localhost');
        const action = endpoint.searchParams.get('action');
        const provider = endpoint.pathname.endsWith('/zipformer2') ? 'zipformer2'
          : endpoint.pathname.endsWith('/volcengine') ? 'volcengine'
          : endpoint.pathname.endsWith('/fish-audio') ? 'fish-audio' : 'elevenlabs';
        asrCalls.push([provider, action, endpoint.searchParams.get('resource')]);
        return Response.json({ text: action === 'feed' ? '你' : action === 'finish' ? '你好' : '' });
      }
      if (url === '/dsh-tts-api/speak') {
        spoken.push(JSON.parse(request.body).text);
        return Response.json({ url: '/dsh-tts-audio/test' });
      }
      return Response.json({});
    };
    const voiceButton = node => node.children.find(child => child?.type === 'button');
    const voiceMeter = node => node.children.find(child => child?.props?.className === 'dsh-tts-voice-meter');
    const meterHidden = node => voiceMeter(node)?.props['data-hidden'] === '';
    const meterMini = node => voiceMeter(node)?.props['data-mini'] === '';
    const liveCaption = node => node.children.find(child => child?.props?.className === 'dsh-tts-voice-caption')?.children[0]?.children?.[0];
    running = true;
    check('voice entry yields to native task controls while a task runs', !voiceButton(render()));
    running = false;
    draft = 'Typed message';
    check('voice entry yields to native Send when a draft is present', !voiceButton(render()));
    draft = '';
    const idleNode = render();
    const idle = voiceButton(idleNode);
    const wave = idle?.children[0];
    check('idle voice entry shows a waveform and has an accessible name', idle?.props['aria-label'] === '实时对话'
      && idle.children.length === 1 && wave.type === 'svg' && wave.props.strokeLinecap === 'round'
      && (wave.children[0].props.d.match(/M/g) || []).length === 5);
    idle.props.onClick();
    await flush();
    const activeNode = render();
    const cancel = voiceButton(activeNode);
    const meter = voiceMeter(activeNode);
    const [circle, waveform] = meter?.children || [];
    check('listening state shows no status text', !liveCaption(activeNode));
    check('voice conversation shows a true circle and seven waveform bars only when active', !voiceMeter(idleNode)
      && meter?.type === 'svg' && meter.props.width === meter.props.height
      && circle?.type === 'circle' && circle.props.cx === circle.props.cy && circle.props.r * 2 === meter.props.width
      && waveform?.children.length === 7);
    draft = 'Keep this draft visible';
    check('voice conversation compacts only an empty editor', meter?.props['data-compact'] === ''
      && voiceMeter(render())?.props['data-compact'] === undefined);
    draft = '';
    const bars = waveform?.children.map(() => ({ style: {} })) || [];
    const waveformAttributes = new Map();
    if (waveform) waveform.props.ref.current = {
      children: bars,
      toggleAttribute: (name, enabled) => waveformAttributes.set(name, enabled),
    };
    check('active voice entry switches to a cancel icon', cancel?.props['aria-label'] === '结束实时对话'
      && cancel.props['aria-pressed'] === true && cancel.children[0].children[0].props.d === 'M4 4l8 8 M12 4l-8 8');
    running = true;
    const busyNode = render();
    check('voice cancel hides while the assistant works and the meter switches to mini', !voiceButton(busyNode)
      && meterMini(busyNode) && !meterHidden(busyNode));
    running = false;
    check('voice cancel returns when the task ends', voiceButton(render())?.props['aria-label'] === '结束实时对话');
    const frame = level => processor.onaudioprocess({ inputBuffer: { getChannelData: () => new Float32Array(2048).fill(level) } });
    frame(0);
    check('silent waveform uses staggered idle animation', waveformAttributes.get('data-audible') === false
      && waveform?.children[1]?.props.style.animationDelay === '-120ms'
      && bars[0]?.style.transform === 'scaleY(0.200)');
    const sample = new Float32Array(2048).fill(0.025, 0, 1024).fill(0.2, 1024);
    processor.onaudioprocess({ inputBuffer: { getChannelData: () => sample } });
    check('waveform follows the microphone when audible', waveformAttributes.get('data-audible') === true
      && bars[0]?.style.transform === 'scaleY(0.350)'
      && bars[6]?.style.transform === 'scaleY(1.000)');
    frame(0.18);
    frame(0.18);
    await flush();
    check('voice conversation displays partial text before submitting', liveCaption(render()) === '你' && sent === 0);
    for (let i = 0; i < 8; i++) { frame(0); await flush(); }
    check('waveform returns to idle animation after speech', waveformAttributes.get('data-audible') === false);
    check('voice conversation submits final transcription through the composer', transcribed === '你好' && sent === 1);
    check('voice mode is published before the agent submission', modeCalls.join('|') === 'start|refresh|submit');
    check('caption clears after message submission while the waveform stays visible', !liveCaption(render()) && !!voiceMeter(render()));

    const audience = text => ({ kind: 'assistant', turn: 1, step: 1, blocks: [{ kind: 'text', text }] });
    const tableHeader = '| [happy] Metric! | Detail? |';
    const withTable = 'First sentence!\n\n' + tableHeader;
    running = true;
    trajectory = { partial: audience(withTable), eventNodes: [] };
    render();
    await flush();
    check('voice conversation reads complete sentences while the response is streaming', spoken.join('|') === 'First sentence!');
    audio.onended();
    check('voice meter stays visible when streaming pauses between audio segments', !meterHidden(render()));
    trajectory = { partial: audience(withTable + '\n| :--'), eventNodes: [] };
    render();
    await flush();
    check('voice conversation does not read a table header while its separator is still streaming',
      spoken.join('|') === 'First sentence!');
    trajectory = { partial: audience(withTable + '\n| :--- | ---: |\n| [sad] Body! | Value? |'), eventNodes: [] };
    render();
    await flush();
    check('voice conversation does not read streaming table rows', spoken.join('|') === 'First sentence!');
    const afterTable = withTable + '\n| :--- | ---: |\n| [sad] Body! | Value? |\n\n';
    trajectory = { partial: audience(afterTable + 'https://example.com/api?key=one'), eventNodes: [] };
    render();
    await flush();
    check('voice conversation skips URLs with query punctuation before splitting sentences',
      spoken.join('|') === 'First sentence!');
    const afterReferences = afterTable + 'https://example.com/api?key=one\n./logs/build.log\n';
    const fenced = afterReferences + '~~~js\n[laughing]！\n';
    trajectory = { partial: audience(fenced), eventNodes: [] };
    render();
    await flush();
    check('voice conversation suppresses tags in an unfinished fenced code block', spoken.join('|') === 'First sentence!');
    const linkPrefix = fenced + '~~~\n[参考 [happy]](https://example.com/api?tag=[sad]';
    trajectory = { partial: audience(linkPrefix), eventNodes: [] };
    render();
    await flush();
    check('voice conversation waits for incomplete link destinations before reading labels', spoken.join('|') === 'First sentence!');
    const inline = linkPrefix + ') ` [whispering]！';
    trajectory = { partial: audience(inline), eventNodes: [] };
    render();
    await flush();
    check('voice conversation neutralizes display tags before the inline code span closes',
      spoken.join('|') === 'First sentence!|参考 happy whispering ！', JSON.stringify(spoken));
    audio.onended();
    const html = inline + '` <span title="[crying]">[happy]！';
    trajectory = { partial: audience(html), eventNodes: [] };
    render();
    await flush();
    check('voice conversation neutralizes display tags inside HTML before the closing tag arrives',
      spoken.join('|') === 'First sentence!|参考 happy whispering ！|happy ！', JSON.stringify(spoken));
    audio.onended();
    trajectory = { partial: null, eventNodes: [audience(html + '</span> [excited] Next sentence.')] };
    render();
    await flush();
    check('voice conversation sends display labels as text and reads the final tail once with the genuine tag',
      spoken.join('|') === 'First sentence!|参考 happy whispering ！|happy ！|[excited] Next sentence.', JSON.stringify(spoken));
    running = false;
    const playingNode = render();
    check('voice meter stays mini while the final audio is playing', meterMini(playingNode) && !meterHidden(playingNode));
    pendingSubmissions = [{}];
    render();
    frame(0.18);
    audio.onended();
    check('voice meter stays visible while a message is pending', !meterHidden(render()));
    pendingSubmissions = [];
    render();
    const onsetNode = render();
    check('voice meter stays visible when speech starts during the mini-to-idle transition',
      !meterHidden(onsetNode) && !meterMini(onsetNode) && sent === 1);
    frame(0);
    const quietNode = render();
    check('voice meter hides after the reply and audio finish, keeping the composer compact and cancellable',
      meterHidden(quietNode) && voiceMeter(quietNode)?.props['data-compact'] === '' && voiceButton(quietNode)?.props['aria-pressed'] === true && !released);

    frame(0.18);
    check('voice meter returns on the first voiced frame before transcription starts',
      !meterHidden(render()) && !liveCaption(render()) && sent === 1);
    frame(0.18);
    trajectory = { partial: null, eventNodes: [audience('First sentence! Next sentence. Superseded.')] };
    render();
    await flush();
    const resumedNode = render();
    check('voice meter reappears at full size when speech resumes', !meterHidden(resumedNode) && !meterMini(resumedNode)
      && liveCaption(resumedNode) === '你');
    check('speaking again discards further audio from the previous turn', spoken.length === 4);
    voiceButton(render()).props.onClick();
    const stoppedNode = render();
    await flush();
    check('cancelling voice conversation releases the microphone and restores the waveform',
      released && processor.onaudioprocess === null && voiceButton(stoppedNode)?.props['aria-label'] === '实时对话' && !voiceMeter(stoppedNode));
    check('cancelling voice conversation clears the published mode state', modeCalls.at(-1) === 'stop');
    check('existing voice settings continue to use ElevenLabs by default',
      asrCalls.length > 0 && asrCalls.every(([provider]) => provider === 'elevenlabs'));

    const settingsTab = injectedComponents.findLast(({ slot }) => slot === 'settings.plugins.tab')?.fn();
    const settingsHooks = makeHookCtx();
    const voiceHooks = { ...react };
    let settingsNode;
    try {
      Object.assign(react, settingsHooks);
      settingsNode = settingsTab({});
    } finally {
      Object.assign(react, voiceHooks);
    }
    const findSettingsControl = (node, predicate) => {
      if (predicate(node?.props)) return node;
      for (const child of node?.children || []) {
        const match = findSettingsControl(child, predicate);
        if (match) return match;
      }
    };
    const voiceInput = findSettingsControl(settingsNode, props => props?.label === '语音输入' && props.options);
    voiceInput.props.onChange('zipformer2');
    const localStart = asrCalls.length;
    voiceButton(render()).props.onClick();
    await flush();
    render();
    frame(0.18);
    frame(0.18);
    for (let i = 0; i < 8; i++) { frame(0); await flush(); }
    const localCalls = asrCalls.slice(localStart);
    check('changing the voice input dropdown persists Zipformer2 and routes the complete next utterance to it',
      voiceInput.props.options.some(([id]) => id === 'elevenlabs') &&
      JSON.parse(memStore.get('dsh-tts-settings')).voiceInputProvider === 'zipformer2' &&
      localCalls.length > 0 && localCalls.every(([provider]) => provider === 'zipformer2') &&
      ['prepare', 'feed', 'finish'].every(action => localCalls.some(([, called]) => called === action)));
    voiceInput.props.onChange('elevenlabs');
    check('switching the provider ends the active voice conversation', !voiceMeter(render()) && processor.onaudioprocess === null);
    voiceInput.props.onChange('volcengine');
    const doubaoStart = asrCalls.length;
    voiceButton(render()).props.onClick();
    await flush();
    render();
    frame(0.18);
    frame(0.18);
    for (let i = 0; i < 8; i++) { frame(0); await flush(); }
    const doubaoCalls = asrCalls.slice(doubaoStart);
    check('Volcengine ASR routes preparation, microphone frames and finalization to Doubao with the selected resource',
      ['prepare', 'feed', 'finish'].every(action => doubaoCalls.some(([, called]) => called === action)) &&
      doubaoCalls.every(([provider, , resource]) => provider === 'volcengine' && resource === 'volc.seedasr.sauc.duration'));
    voiceInput.props.onChange('fish-audio');
    const fishStart = asrCalls.length;
    voiceButton(render()).props.onClick();
    await flush();
    render();
    frame(0.18);
    frame(0.18);
    for (let i = 0; i < 8; i++) { frame(0); await flush(); }
    const fishCalls = asrCalls.slice(fishStart);
    check('Fish Audio routes the full microphone utterance to its own ASR endpoint independently of output',
      JSON.parse(memStore.get('dsh-tts-settings')).voiceInputProvider === 'fish-audio' &&
      ['prepare', 'feed', 'finish'].every(action => fishCalls.some(([, called]) => called === action)) &&
      fishCalls.every(([provider, , resource]) => provider === 'fish-audio' && resource === null) &&
      modeTags.at(-1) === '0');
    voiceInput.props.onChange('elevenlabs');
    const output = findSettingsControl(settingsNode, props => props?.options?.some(([id]) => id === 'edge-tts'));
    try {
      for (const [provider, expected] of [['fish-audio', '1'], ['breeze-tts2', '1'], ['minimax', '1'], ['volcengine', '1'], ['edge-tts', '0']]) {
        output.props.onChange(provider);
        const before = modeCalls.length;
        voiceButton(render()).props.onClick();
        await flush();
        check(provider + ' publishes the correct live tag mode',
          modeCalls.length > before && modeCalls.at(-1) === 'start' && modeTags.at(-1) === expected);
        if (provider === 'breeze-tts2') {
          const panel = findSettingsControl(settingsNode, props => props?.taggedPreview !== undefined);
          const hooks = makeHookCtx();
          const prev = { ...react };
          let controls;
          try {
            Object.assign(react, hooks);
            controls = panel.type({ ...panel.props, provider, supportsTags: true });
          } finally { Object.assign(react, prev); }
          const amount = findSettingsControl(controls, props => props?.label === '标签用量');
          const toggle = findSettingsControl(controls, props => props?.label === '实时对话输出标签');
          for (const level of ['low', 'high', 'medium']) {
            amount.props.onChange(level);
            await flush();
            check('Live tag amount refreshes: ' + level, modeCalls.at(-1) === 'refresh' &&
              modeAmounts.at(-1) === level && JSON.parse(memStore.get('dsh-tts-settings')).tagAmount === level);
          }
          toggle.props.onChange(false);
          await flush();
          check('Live tag switch suppresses tags immediately', modeTags.at(-1) === '0' && !modeAmounts.at(-1));
          toggle.props.onChange(true);
          await flush();
          check('Live tags resume with the saved amount', modeTags.at(-1) === '1' && modeAmounts.at(-1) === 'medium');
        }
        voiceButton(render()).props.onClick();
        await flush();
      }
    } finally {
      output.props.onChange(output.props.value);
    }
  } catch (error) {
    check('voice conversation integration', false, String(error.stack || error));
  } finally {
    audioRef(null);
    Object.assign(react, originalReact);
    globalThis.fetch = originalFetch;
    window.AudioContext = originalContext;
    navigator.mediaDevices = originalMediaDevices;
  }
}

const failedCount = results.filter(r => !r.ok).length;
console.log(`\n${results.length - failedCount}/${results.length} client-load checks passed`);
process.exit(failedCount === 0 ? 0 : 1);
