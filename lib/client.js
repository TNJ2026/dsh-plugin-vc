// @tnj2026/dsh-plugin-vc — Client half (browser bundle).
// Hand-written in the harness module-loader format; `require` answers the
// platform externals (react), everything else is inlined.
window.__ModuleLoader__.load({
  id: "@tnj2026/dsh-plugin-vc",
  factory: require => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    let react = require("react");
    // The web shell publishes its own React controls through the module loader.
    // Keep the existing controls as a compatibility path for older shells.
    let primitives = null;
    try { primitives = require("@deepseek-ai/dsh-client-ui-primitives/client"); } catch (e) {}
    // Optional: the directory picker portals out of the settings dialog so the
    // dialog's sticky header cannot paint over it. Older/mocked hosts may not
    // expose react-dom — then it degrades to an inline (still fixed) layer.
    let reactDom = null;
    try { reactDom = require("react-dom"); } catch (e) { reactDom = null; }

    // Service dependencies (fiber inject waiting): the client runner creates
    // the entry as ctx.plugin({ inject, apply }), so apply only runs after
    // `slots` is available. Without this declaration, ctx.get("slots") can be
    // undefined at apply time and the whole UI silently no-ops (no read-aloud
    // buttons, no auto-read toggle, no voice settings tab).
    const inject = ["slots"];

    // Bundle build tag: bump on every client fix so a console line proves
    // WHICH code is actually running (rules out stale-bundle confusion).
    const CLIENT_BUILD = "2026-12-breeze-lan";
    const apply = ctx => {
      const slots = ctx.slots ?? (typeof ctx.get === "function" ? ctx.get("slots") : undefined);
      if (!slots) throw new Error("[dsh-plugin-vc] slots service unavailable");
      try {
        console.info("[tts] client build " + CLIENT_BUILD + " loaded");
      } catch (e) {}

      // ------------------------------------------------------------------
      // DSH keeps the document language in sync with its active locale.
      function resolveLocale() {
        const language = typeof document === "undefined" ? "" : document.documentElement?.lang;
        return /^zh(?:-|$)/i.test(language || "") ? "zh" : "en";
      }
      const I18N = {
        dict: {
          zh: {
            "autoRead.label": "自动朗读",
            "autoRead.tip": "自动朗读新完成的助手回复。",
            "voiceChat.start": "实时对话",
            "voiceChat.stop": "结束实时对话",
            "voiceChat.preparing": "正在准备 ElevenLabs 转写…",
            "voiceChat.preparingLocal": "正在准备本地 Zipformer2，首次使用需要下载模型…",
            "voiceChat.provider": "语音输入",
            "voiceChat.zipformer": "本地 Zipformer2",
            "voiceChat.zipformerTip": "在 DSH 所在设备上识别普通话。首次使用时下载模型。",
            "voiceChat.elevenLabsTip": "将麦克风音频发送到 ElevenLabs 实时转写。API 密钥需有语音识别权限。",
            "voiceChat.fishAudioAsrTip": "使用 Fish Audio Transcribe Stream 2，将麦克风音频发送到 Fish Audio 实时转写并消耗 API 额度。",
            "fishAudioAsr.key": "Fish Audio 识别 API 密钥",
            "fishAudioAsr.keyTip": "密钥须有 stt:write 权限，可复用 Fish Audio 朗读密钥。验证会建立转写连接。",
            "fishAudioAsr.keyVerified": "Fish Audio 识别密钥已验证并保存。",
            "host.fishAudioAsrAuth": "Fish Audio API 密钥无效，或缺少 stt:write 转写权限。",
            "host.fishAudioAsrConnection": "无法完成 Fish Audio 实时转写，请检查网络后重试。",
            "voiceChat.volcengineAsr": "火山引擎 ASR",
            "voiceChat.volcengineAsrTip": "使用豆包流式语音识别 2.0，将麦克风音频发送到火山引擎实时转写。",
            "volcengineAsr.key": "豆包语音 API Key",
            "volcengineAsr.keyTip": "使用豆包语音控制台的 API Key，验证仅建立识别连接，不发送麦克风音频。",
            "volcengineAsr.keyVerified": "豆包语音 API Key 已验证并保存。",
            "volcengineAsr.resource": "识别资源",
            "volcengineAsr.duration": "2.0 小时版",
            "volcengineAsr.concurrent": "2.0 并发版",
            "host.volcengineAsrNoKey": "请在语音输入设置中验证豆包语音 API Key。",
            "host.volcengineAsrKeyRead": "无法读取保存的豆包语音 API Key。",
            "host.volcengineAsrAuth": "豆包语音 API Key 无效，或所选语音识别资源未开通。",
            "host.volcengineAsrResource": "请选择有效的豆包语音识别资源。",
            "host.volcengineAsrQuota": "豆包语音识别额度不足。",
            "host.volcengineAsrBusy": "豆包语音识别服务繁忙，请稍后重试。",
            "host.volcengineAsrTimeout": "等待豆包语音识别超时，请重试。",
            "host.volcengineAsrProtocol": "豆包语音识别返回了无法读取的数据。",
            "host.volcengineAsrService": "豆包语音识别未能处理请求，请重试。",
            "host.volcengineAsrConnection": "无法连接豆包语音识别，请检查网络后重试。",
            "voiceChat.busy": "请先处理输入框里的草稿或附件。",
            "voiceChat.error": "实时对话启动失败。请检查麦克风权限后重试。",
            "voiceChat.asrSlow": "语音识别响应太慢，实时对话已结束。请检查网络或识别服务后重试。",
            "host.voiceChatConnection": "无法连接 ElevenLabs 实时识别，请检查网络后重试。",
            "host.voiceChatAuth": "ElevenLabs API 密钥无效或缺少语音识别权限。",
            "host.voiceChatQuota": "ElevenLabs 实时识别额度不足，或当前套餐无法使用此模型。",
            "host.voiceChatTerms": "请在 ElevenLabs 控制台确认实时识别服务条款。",
            "host.zipformerModel": "本地 Zipformer2 模型准备失败。请检查 DSH 宿主的网络和磁盘空间后重试。",
            "host.zipformerRuntime": "无法运行本地 Zipformer2。请检查 DSH 宿主是否支持并已安装 sherpa-onnx-node。",
            "host.voiceInputBusy": "本地语音识别正忙，请稍后重试。",
            "voiceChat.interrupt": "停止朗读",
            "stopRead.part.lead": "停止朗读（第 ",
            "stopRead.part.tail": " 段播放中）",
            "stopRead": "停止朗读",
            "readThisMessage": "朗读本条消息",
            "emptyText": "暂无可朗读的文本",
            "mini.pause": "暂停",
            "mini.resume": "继续播放",
            "mini.speed": "播放速度",
            "mini.speedTip": "切换朗读速度（1x / 1.25x / 1.5x）",
            "sel.read": "朗读选中文本",
            "voice.xiaoxuan": "晓萱（zh-CN-XiaoxuanNeural）",
            "voice.xiaoyi": "晓伊（zh-CN-XiaoyiNeural）",
            "voice.yunxi": "云希（zh-CN-YunxiNeural）",
            "voice.yunyang": "云扬（zh-CN-YunyangNeural）",
            "voice.xiaoxiao": "晓晓（zh-CN-XiaoxiaoNeural）",
            "voice.yunjian": "云健（zh-CN-YunjianNeural）",
            "voice.yunxia": "云夏（zh-CN-YunxiaNeural）",
            "voice.xiaobei": "晓北·辽宁（zh-CN-liaoning-XiaobeiNeural）",
            "voice.xiaoni": "晓妮·陕西（zh-CN-shaanxi-XiaoniNeural）",
            "voice.hsiaochen": "曉臻（zh-TW-HsiaoChenNeural）",
            "voice.hsiaoyu": "曉雨（zh-TW-HsiaoYuNeural）",
            "voice.yunjhe": "雲哲（zh-TW-YunJheNeural）",
            "voice.hiugaai": "曉佳（zh-HK-HiuGaaiNeural）",
            "voice.hiumaan": "曉曼（zh-HK-HiuMaanNeural）",
            "voice.wanlung": "雲龍（zh-HK-WanLungNeural）",
            "voice.nanami": "七海（ja-JP-NanamiNeural）",
            "voice.svetlana": "斯韦特兰娜（ru-RU-SvetlanaNeural）",
            "voice.dmitry": "德米特里（ru-RU-DmitryNeural）",
            "preview.defaultText": "你好呀，这里是语音测试。",
            "preview.defaultTaggedText": "[excited] 你好呀，[whispering] 这里是语音测试。",
            "voiceTags.title": "语气与情绪标签",
            "voiceTags.off": "已关闭实时对话标签，仍可查阅标签列表。",
            "voiceTags.lowHint": "优先标注最能体现语气的一句，每句最多 1 个。",
            "voiceTags.mediumHint": "首句和至少一半的口语句子带标签，每句最多 2 个。",
            "voiceTags.highHint": "每个口语句子都带标签，每句最多 3 个。",
            "voiceTags.high": "较多",
            "voiceTags.medium": "中等",
            "voiceTags.low": "少",
            "voiceTags.amount": "标签用量",
            "voiceTags.enabled": "实时对话输出标签",
            "voiceTags.fishHelp": "实时对话会自动参考内置标签，也可在语音测试中使用。",
            "voiceTags.elevenHelp": "Eleven v4 可参考这些候选标签，实际效果取决于模型和音色。",
            "voiceTags.liveHelp": "实时对话会按语境输出标签，朗读效果取决于模型和音色。",
            "voiceTags.referenceHelp": "可查阅完整标签列表。当前朗读模型的实时对话使用普通文字回复。",
            "voiceTags.expand": "展开标签列表",
            "voiceTags.collapse": "收起标签列表",
            "voiceTags.loading": "正在加载标签…",
            "voiceTags.error": "无法加载标签列表。",
            "voiceTags.retry": "重试",
            "preview.emptyError": "请输入要试听的内容",
            "synthFail": "语音合成失败：",
            "f0.default": "默认",
            "section.voiceTuning": "声音调节",
            "voiceTuning.edgeDesc": "调节 Edge TTS 的合成声音。",
            "field.rate": "语速",
            "field.rate.tip": "负值更慢，正值更快，0% 为默认。",
            "field.pitch": "音调",
            "field.pitch.tip": "负值降低音高，正值提高音高。",
            "field.volume": "音量",
            "field.volume.tip": "负值降低音量，正值提高音量。",
            "provider.label": "朗读服务",
            "provider.local": "本地",
            "provider.platform": "平台",
            "provider.help.breeze": "支持本机或局域网。朗读文本和选用的参考音频、原文会发送到已保存的服务。",
            "breeze.host": "服务地址",
            "breeze.port": "端口",
            "breeze.verify": "测试并保存",
            "breeze.testing": "正在测试…",
            "breeze.saved": "连接成功，地址已保存。",
            "breeze.pending": "请先测试并保存新地址。",
            "breeze.current": "当前使用 {address}",
            "host.breezeEndpoint": "请输入 127.0.0.1 或局域网 IPv4 地址，端口范围为 1–65535。",
            "host.breezeSave": "无法保存 Breeze 服务地址。",
            "breeze.service": "服务状态",
            "breeze.online": "已连接",
            "breeze.offline": "未连接",
            "breeze.mode": "音色模式",
            "breeze.design": "声音设计",
            "host.breezeWrite": "无法保存音色，请检查本地目录权限和音色数量（最多 500 个）。",
            "host.breezePreview": "请重新试听一段较短的文本后保存。",
            "host.breezeDuplicate": "音色名称已存在，请换个名称。",
            "host.breezeName": "请用中文、字母或数字开头，可包含空格、点、连字符和下划线。",
            "breeze.voiceSaved": "音色已保存并选用。",
            "breeze.saveVoice": "保存音色",
            "breeze.name": "音色名称",
            "breeze.clone": "声音克隆",
            "breeze.description": "声音描述",
            "breeze.style": "说话方式",
            "breeze.stylePlaceholder": "可选，例如：略带笑意，语速放慢",
            "breeze.placeholder": "例如：年轻女声，温柔自然，语速适中",
            "breeze.reference": "参考音色",
            "breeze.choose": "选择参考音色",
            "breeze.saveTip": "先在上方试听，满意后保存并自动选用。",
            "breeze.tip": "可选择已保存的音色，或将已授权的 WAV 和同名 TXT 原文放入 data/breeze-voices 后刷新。",
            "host.breezeReference": "请检查本地参考音色的 WAV 音频和同名 TXT 原文。",
            "host.breezeOffline": "无法连接 Breeze TTS 2，请检查地址、端口、服务状态和防火墙。",
            "host.breezeConfig": "请检查 Breeze TTS 2 的音色模式和声音描述。",
            "host.breezeAudio": "Breeze TTS 2 生成失败，请检查本地服务的音频格式和参数。",
            "host.breezeBusy": "Breeze TTS 2 正在合成，请稍后重试。",
            "host.breezeTimeout": "Breeze TTS 2 合成超时，请检查本地服务。",
            "provider.help.edge": "免费在线音色，无需配置",
            "provider.help.elevenlabs": "使用所选的 ElevenLabs 音色和模型在线合成。",
            "provider.help.fishAudio": "使用 Fish Audio 模型在线合成，可选用账号音色。",
            "fishAudio.voice.default": "服务默认音色",
            "fishAudio.voice.account": "账号音色",
            "fishAudio.voice.public": "热门公共音色",
            "fishAudio.voice.accountUnavailable": "暂时无法加载 Fish Audio 账号音色。",
            "fishAudio.voice.publicUnavailable": "暂时无法加载 Fish Audio 公共音色。",
            "fishAudio.model": "Fish Audio 模型",
            "fishAudio.speed": "合成语速",
            "fishAudio.volume": "合成音量",
            "fishAudio.lowLatency": "低延迟模式",
            "fishAudio.lowLatency.tip": "缩短首段音频的等待时间。",
            "fishAudio.lowLatency.unavailable": "低延迟模式仅适用于 S3 Pro。",
            "host.fishAudioBadProsody": "Fish Audio 合成语速须在 0.5–2.0 倍之间，音量须在 −20 至 +20 dB 之间。",
            "fishAudio.key": "Fish Audio API 密钥",
            "fishAudio.keyVerified": "Fish Audio 密钥已验证并保存。",
            "host.fishAudioNoKey": "请在语音对话设置中验证 Fish Audio API 密钥。",
            "host.fishAudioKeyInvalid": "请输入有效的 Fish Audio API 密钥。",
            "host.fishAudioKeyRead": "无法读取 DSH 保存的 Fish Audio API 密钥。",
            "host.fishAudioAuth": "Fish Audio API 密钥无效，或没有所需权限。",
            "host.fishAudioPlan": "Fish Audio 额度不足，或当前套餐无法使用所选模型。",
            "host.fishAudioBadRequest": "请检查 Fish Audio 的音色、模型和文本。",
            "host.fishAudioRate": "Fish Audio 请求过于频繁，请稍后重试。",
            "host.fishAudioFailed": "Fish Audio 请求失败，请检查网络后重试。",
            "host.fishAudioNoAudio": "Fish Audio 没有返回音频。",
            "provider.help.minimax": "使用 MiniMax 在线合成，支持系统音色和账号音色。",
            "minimax.key": "MiniMax API 密钥",
            "minimax.keyTip": "使用音色列表验证密钥，通过后保存在 DSH 服务端。",
            "minimax.keyVerified": "MiniMax 密钥已验证并保存。",
            "tts.changeKey": "更换密钥",
            "tts.cancelKeyChange": "取消",
            "minimax.systemVoices": "系统音色",
            "minimax.accountVoices": "账号音色",
            "field.voiceId": "音色 ID",
            "minimax.model": "MiniMax 模型",
            "host.minimaxKeyRead": "无法读取保存的 MiniMax API 密钥。",
            "host.minimaxKeyInvalid": "请输入有效的 MiniMax API 密钥。",
            "host.minimaxKeyFailed": "MiniMax 密钥验证或保存失败。",
            "host.minimaxNoKey": "请在语音对话设置中验证 MiniMax API 密钥。",
            "host.minimaxAuth": "MiniMax API 密钥无效或没有所需权限。",
            "host.minimaxQuota": "MiniMax 余额或额度不足，或当前套餐不支持所选模型。",
            "host.minimaxRate": "MiniMax 请求过于频繁，请稍后重试。",
            "host.minimaxBadRequest": "请检查 MiniMax 音色、模型、文本及合成参数。",
            "host.minimaxFailed": "MiniMax 请求失败，请检查网络后重试。",
            "host.minimaxTimeout": "连接 MiniMax 接口超时，请稍后重试。",
            "host.minimaxNetwork": "无法连接 MiniMax 接口，请检查到 api.minimax.cn 的网络连接。",
            "host.minimaxHttp": "MiniMax 接口返回异常（HTTP {status}）。",
            "host.minimaxServiceCode": "MiniMax 请求失败（错误码 {code}）。",
            "host.minimaxNoAudio": "MiniMax 没有返回有效音频。",
            "provider.volcengine": "火山引擎",
            "provider.help.volcengine": "通过火山方舟 Seed-Audio 1.5 生成 WAV 音频。",
            "volcengine.key": "火山方舟 API Key",
            "volcengine.keyTip": "使用火山方舟控制台的 API Key。验证会生成一小段语音，计入账号用量。",
            "volcengine.keyVerified": "火山方舟 API Key 已验证并保存。",
            "volcengine.model": "方舟音频模型",
            "volcengine.promptPreview": "按音频提示词试听",
            "volcengine.promptPlaceholder": "填写声音、音效和时间安排，并写出具体台词",
            "volcengine.defaultVoice": "模型默认音色",
            "volcengine.customVoice": "自定义音色 ID",
            "volcengine.taozi": "甜美桃子",
            "volcengine.xiaohe": "小何",
            "volcengine.yunzhou": "云舟",
            "volcengine.voiceDescription": "声音描述",
            "volcengine.voiceDescriptionPlaceholder": "例如：清亮、轻盈的年轻女声，语气冷静",
            "volcengine.voiceTip": "用于普通朗读。按音频提示词试听时，可在完整提示词里描述声音。",
            "host.volcengineSpeaker": "请输入有效的方舟参考音色 ID。",
            "host.volcengineNoKey": "请在语音对话设置中验证火山方舟 API Key。",
            "host.volcengineAuth": "火山方舟 API Key 无效。",
            "host.volcengineKeyRead": "无法读取保存的火山方舟 API Key。",
            "host.volcengineKeyFailed": "火山引擎密钥验证或保存失败。",
            "host.volcengineConfig": "请检查火山方舟的语速、音量和音调。",
            "host.volcenginePermission": "请检查方舟 API Key 权限和 Seed-Audio 1.5 模型开通状态。",
            "host.volcengineRate": "火山引擎请求过于频繁，请稍后重试。",
            "host.volcengineTextLimit": "火山方舟的单次音频提示词最多支持 10000 字符。",
            "host.volcengineHttp": "火山方舟音频生成失败（HTTP {status}）。",
            "host.volcengineAudio": "火山方舟没有返回可播放的完整 WAV 音频。",
            "host.volcengineNetwork": "连接火山方舟音频接口失败或超时，请稍后重试。",
            "elevenlabs.key": "ElevenLabs API 密钥",
            "elevenlabs.keyTip": "验证会合成一小段语音并使用少量额度。通过后，密钥保存在 DSH 服务端。",
            "elevenlabs.keyVerify": "验证并保存",
            "elevenlabs.keyVerifying": "验证中…",
            "elevenlabs.keyVerified": "ElevenLabs 密钥已验证并保存。",
            "elevenlabs.keyEndpointUnavailable": "密钥验证接口不可用，请重启 DSH 后重试。",
            "elevenlabs.keyEndpointAuth": "DSH 拒绝了密钥设置请求，请重新登录 DSH 后重试。",
            "elevenlabs.voices.account": "账号音色",
            "elevenlabs.voices.official": "官方预设",
            "elevenlabs.voices.saved": "已保存的音色",
            "elevenlabs.refresh": "刷新音色",
            "elevenlabs.loading": "正在加载音色…",
            "elevenlabs.model": "ElevenLabs 模型",
            "elevenlabs.speed": "合成语速",
            "elevenlabs.speedUnavailable": "Eleven v4 无法调节合成语速。可切换到 Eleven Flash v2.5 或 Eleven Multilingual v2 调节。",
            "host.elevenlabsBadSpeed": "ElevenLabs 合成语速必须介于 0.7 和 1.2。",
            "host.elevenlabsNoKey": "请在语音对话设置中验证 ElevenLabs API 密钥，或在服务端设置 ELEVENLABS_API_KEY。",
            "host.elevenlabsKeyInvalid": "请输入有效的 ElevenLabs API 密钥。",
            "host.elevenlabsKeyRead": "无法读取 DSH 保存的 ElevenLabs API 密钥。",
            "host.ttsKeySave": "密钥已通过验证，但无法保存到 DSH。",
            "host.elevenlabsAuth": "ElevenLabs API 密钥无效或缺少请求所需的权限。",
            "host.elevenlabsPlan": "ElevenLabs 当前套餐无法使用此音色或模型，或额度不足。",
            "host.elevenlabsBadRequest": "ElevenLabs 拒绝了请求，请检查音色、模型和文本。",
            "host.elevenlabsRate": "ElevenLabs 请求过于频繁，请稍后重试。",
            "host.elevenlabsFailed": "ElevenLabs 请求失败，请检查网络后重试。",
            "host.elevenlabsNoAudio": "ElevenLabs 没有返回音频。",

            "host.voicePairBad": "音色条目无效",

            "input.clear": "清除",

            "field.voice": "朗读音色",
            "field.voice.tip": "选择朗读用的声音（仅 Edge TTS 模式可选）",
            "preview.title": "语音测试",
            "preview.text": "试听文本",
            "preview.stop": "停止试听",
            "preview.play": "试听",
            "preview.missing": "试听前请设置",
            "save.savedAt": "已自动保存 · {time}",
            "save.savedWhat": "已自动保存：{scope} · {time}",
            "save.tip": "界面偏好保存在浏览器，本地服务地址保存在 DSH 的插件配置中。",
            "save.scope.elevenlabs": "ElevenLabs 设置",
            "save.scope.provider": "朗读服务",
            "save.scope.voice": "朗读音色",
            "save.scope.prosody": "声音调节",
            "save.scope.voiceInput": "语音识别服务",
            "save.scope.read": "自动朗读",
            "chunk.playing.lead": "正在播放 第 ",
            "chunk.playing.tail": " 段 · 后续段落边播边合成…",
            "chunk.stalling": " 段 · 下一段合成中…",
            "overlay.reading": "朗读中",
            "overlay.paused": "已暂停",
            "overlay.chunks": "段落",
            "overlay.chunksTip": "段落目录：点击定位到该段文本（不会改变朗读进度）",
            "overlay.chunkNote": "点击只定位文本，不跳过、不改变朗读进度",
            "overlay.chunkNow": "播放中",
            "overlay.chunkNotFound": "没有在页面上找到这一段（只影响定位，不影响朗读）",
            "err.chunkFail": "后续段落合成失败：",
            "err.audioDecode": "音频解码失败，请重试。",
            "err.chunkSkip": "某段音频加载失败，已跳过",
            "err.synthFailShort": "语音合成失败",
            "err.synthTimeout": "语音合成超时（55s）：Edge 端点无响应，请检查网络后重试",
            "err.audioLoadRetry": "音频加载失败，请重试",
            "host.uploadRequired": "文件名与音频内容必填",
            "host.uploadEmpty": "音频内容为空",
            "host.registryNotUrl": "请输入有效的 HTTP(S) 服务地址，不含凭据、查询参数或片段。",
            "host.downloadFailed": "下载失败",
            "host.downloadStreamUnavailable": "下载流不可用",
            "host.sizeMismatch": "文件大小不符",
            "host.sha256Mismatch": "sha256 校验失败",
            "host.chunkFail": "后续段落合成失败",
            "tab.voice": "语音对话",
            "settings.group.input": "实时对话",
            "settings.group.output": "语音输出",
            "settings.group.maintenance": "数据与缓存",
            "voice.removed": "所选音色已被端点移除，已自动切换回默认音色",
            "settings.dataDir": "缓存目录",
            "settings.cacheTitle": "合成缓存",
            "settings.cacheHint": "缓存朗读音频，方便再次播放。",
            "settings.dataDirTip": "查看插件的本地配置和缓存文件。",
            "settings.openDataDir": "打开缓存目录",
            "settings.dataDirFail": "无法打开数据目录。",
            "settings.cacheLine": "{files} 个文件 · {size}",
            "settings.cacheClear": "清理合成缓存",
            "settings.cacheClearAsk": "清理后，缓存音频会在需要时重新合成。正在播放的段落可能中断。",
            "settings.cacheClearDo": "清理",
            "settings.cacheCleared": "已清理 {files} 个缓存文件",
            "settings.cacheClearFail": "无法清理合成缓存。",
            "toast.dismiss": "关闭",
            "err.copy": "复制",
            "err.copied": "已复制",
            "err.expand": "展开",
            "err.collapse": "收起",
            "err.retry": "重试",
            "err.jump": "跳到相关设置",
            "err.next.service": "下一步：确认对应服务正在运行（各引擎设置页有启动说明），或改用其他提供者后重试。",
            "err.next.path": "请检查相关文件或目录是否存在，以及路径是否为绝对路径。",
            "err.next.auth": "下一步：检查服务凭据 / API Key 是否填写且有效。",
            "err.next.fields": "请检查必填项和输入格式，再重试。",
            "toast.useEdge": "改用 Edge TTS 朗读",
            "read.archivedSession": "该会话已被归档，已停止朗读",
          },
          en: {
            "autoRead.label": "Auto-read",
            "autoRead.tip": "Read newly completed assistant replies aloud automatically.",
            "voiceChat.start": "Voice conversation",
            "voiceChat.stop": "End voice conversation",
            "voiceChat.preparing": "Preparing ElevenLabs transcription…",
            "voiceChat.preparingLocal": "Preparing local Zipformer2. The first use downloads the model…",
            "voiceChat.provider": "Voice input",
            "voiceChat.zipformer": "Local Zipformer2",
            "voiceChat.zipformerTip": "Recognizes Mandarin on the device running DSH. Downloads the model on first use.",
            "voiceChat.elevenLabsTip": "Sends microphone audio to ElevenLabs for live transcription. The API key needs speech-to-text access.",
            "voiceChat.fishAudioAsrTip": "Sends microphone audio to Fish Audio Transcribe Stream 2 for live transcription and uses API credit.",
            "fishAudioAsr.key": "Fish Audio transcription API key",
            "fishAudioAsr.keyTip": "The key needs stt:write permission. You can reuse your Fish Audio speech output key. Verification opens a transcription session.",
            "fishAudioAsr.keyVerified": "Fish Audio transcription key verified and saved.",
            "host.fishAudioAsrAuth": "The Fish Audio API key is invalid or lacks stt:write transcription permission.",
            "host.fishAudioAsrConnection": "Could not complete Fish Audio live transcription. Check your connection and try again.",
            "voiceChat.volcengineAsr": "Volcengine ASR",
            "voiceChat.volcengineAsrTip": "Sends microphone audio to Volcengine Doubao Streaming ASR 2.0 for live transcription.",
            "volcengineAsr.key": "Doubao Voice API key",
            "volcengineAsr.keyTip": "Use an API key from the Doubao Voice console. Verification opens a recognition connection without sending microphone audio.",
            "volcengineAsr.keyVerified": "Doubao Voice API key verified and saved.",
            "volcengineAsr.resource": "Recognition resource",
            "volcengineAsr.duration": "2.0 hourly",
            "volcengineAsr.concurrent": "2.0 concurrent",
            "host.volcengineAsrNoKey": "Verify your Doubao Voice API key in voice input settings.",
            "host.volcengineAsrKeyRead": "Could not read the saved Doubao Voice API key.",
            "host.volcengineAsrAuth": "The Doubao Voice API key is invalid or the selected ASR resource is inactive.",
            "host.volcengineAsrResource": "Select a valid Doubao recognition resource.",
            "host.volcengineAsrQuota": "Your Doubao speech recognition quota is insufficient.",
            "host.volcengineAsrBusy": "Doubao speech recognition is busy. Try again shortly.",
            "host.volcengineAsrTimeout": "Doubao speech recognition timed out. Try again.",
            "host.volcengineAsrProtocol": "Doubao speech recognition returned unreadable data.",
            "host.volcengineAsrService": "Doubao speech recognition could not process the request. Try again.",
            "host.volcengineAsrConnection": "Could not connect to Doubao speech recognition. Check your connection and try again.",
            "voiceChat.busy": "Finish the current draft or attachments first.",
            "voiceChat.error": "Could not start voice conversation. Check microphone access and try again.",
            "voiceChat.asrSlow": "Speech recognition responded too slowly, so the voice conversation ended. Check the network or recognition service and try again.",
            "host.voiceChatConnection": "Could not reach ElevenLabs real-time transcription. Check your connection and try again.",
            "host.voiceChatAuth": "The ElevenLabs API key is invalid or lacks Speech to Text permission.",
            "host.voiceChatQuota": "ElevenLabs transcription credits are exhausted or this model is unavailable on your plan.",
            "host.voiceChatTerms": "Review the real-time transcription terms in the ElevenLabs dashboard.",
            "host.zipformerModel": "Could not prepare the local Zipformer2 model. Check the DSH host's internet connection and disk space, then try again.",
            "host.zipformerRuntime": "Could not run local Zipformer2. Check that sherpa-onnx-node is installed and supported on the DSH host.",
            "host.voiceInputBusy": "Local speech recognition is busy. Try again shortly.",
            "voiceChat.interrupt": "Stop reading aloud",
            "stopRead.part.lead": "Stop (section ",
            "stopRead.part.tail": " of {total} playing)",
            "stopRead": "Stop reading",
            "readThisMessage": "Read this message",
            "emptyText": "No readable text in this message",
            "mini.pause": "Pause",
            "mini.resume": "Resume",
            "mini.speed": "Playback speed",
            "mini.speedTip": "Cycle reading speed (1x / 1.25x / 1.5x)",
            "sel.read": "Read selected text",
            "voice.xiaoxuan": "Xiaoxuan (zh-CN-XiaoxuanNeural)",
            "voice.xiaoyi": "Xiaoyi (zh-CN-XiaoyiNeural)",
            "voice.yunxi": "Yunxi (zh-CN-YunxiNeural)",
            "voice.yunyang": "Yunyang (zh-CN-YunyangNeural)",
            "voice.xiaoxiao": "Xiaoxiao (zh-CN-XiaoxiaoNeural)",
            "voice.yunjian": "Yunjian (zh-CN-YunjianNeural)",
            "voice.yunxia": "Yunxia (zh-CN-YunxiaNeural)",
            "voice.xiaobei": "Xiaobei-Liaoning (zh-CN-liaoning-XiaobeiNeural)",
            "voice.xiaoni": "Xiaoni-Shaanxi (zh-CN-shaanxi-XiaoniNeural)",
            "voice.hsiaochen": "HsiaoChen (zh-TW-HsiaoChenNeural)",
            "voice.hsiaoyu": "HsiaoYu (zh-TW-HsiaoYuNeural)",
            "voice.yunjhe": "YunJhe (zh-TW-YunJheNeural)",
            "voice.hiugaai": "HiuGaai (zh-HK-HiuGaaiNeural)",
            "voice.hiumaan": "HiuMaan (zh-HK-HiuMaanNeural)",
            "voice.wanlung": "WanLung (zh-HK-WanLungNeural)",
            "voice.nanami": "Nanami (ja-JP-NanamiNeural)",
            "voice.svetlana": "Svetlana (ru-RU-SvetlanaNeural)",
            "voice.dmitry": "Dmitry (ru-RU-DmitryNeural)",
            "preview.defaultText": "Hi, this is a voice test.",
            "preview.defaultTaggedText": "[excited] Hi, [whispering] this is a voice test.",
            "voiceTags.title": "Tone and emotion tags",
            "voiceTags.off": "Live reply tags are off. You can still browse the list.",
            "voiceTags.lowHint": "Focus on one expressive sentence, with at most 1 tag per sentence.",
            "voiceTags.mediumHint": "Tag the first spoken sentence and at least half of spoken sentences, up to 2 tags each.",
            "voiceTags.highHint": "Tag every spoken sentence, up to 3 tags each.",
            "voiceTags.high": "More",
            "voiceTags.medium": "Medium",
            "voiceTags.low": "Few",
            "voiceTags.amount": "Tag usage",
            "voiceTags.enabled": "Include tags in live replies",
            "voiceTags.fishHelp": "Live conversation automatically uses this reference. You can also use tags in the voice test.",
            "voiceTags.elevenHelp": "Eleven v4 can use these as candidate tags. Results depend on the model and voice.",
            "voiceTags.liveHelp": "Live conversation uses tags when appropriate. Playback depends on the model and voice.",
            "voiceTags.referenceHelp": "Browse the full tag reference. Live conversation uses plain text with the current speech model.",
            "voiceTags.expand": "Show tags",
            "voiceTags.collapse": "Hide tags",
            "voiceTags.loading": "Loading tags…",
            "voiceTags.error": "Unable to load the tag list.",
            "voiceTags.retry": "Retry",
            "preview.emptyError": "Enter some text to preview first",
            "synthFail": "Speech synthesis failed: ",
            "f0.default": "Default",
            "section.voiceTuning": "Voice tuning",
            "voiceTuning.edgeDesc": "Adjusts speech synthesis for Edge TTS.",
            "field.rate": "Rate",
            "field.rate.tip": "Negative values slow speech down. Positive values speed it up. 0% uses the default.",
            "field.pitch": "Pitch",
            "field.pitch.tip": "Negative values lower the pitch. Positive values raise it.",
            "field.volume": "Volume",
            "field.volume.tip": "Negative values lower the volume. Positive values raise it.",
            "provider.label": "Speech provider",
            "provider.local": "Local",
            "provider.platform": "Platform",
            "provider.help.breeze": "Text and any selected reference audio and transcript are sent to the saved local or LAN server.",
            "breeze.host": "Server address",
            "breeze.port": "Port",
            "breeze.verify": "Test and save",
            "breeze.testing": "Testing…",
            "breeze.saved": "Connection successful. Address saved.",
            "breeze.pending": "Test and save the new address first.",
            "breeze.current": "In use: {address}",
            "host.breezeEndpoint": "Enter 127.0.0.1 or a private IPv4 address and a port from 1 to 65535.",
            "host.breezeSave": "Could not save the Breeze server address.",
            "breeze.service": "Service status",
            "breeze.online": "Connected",
            "breeze.offline": "Offline",
            "breeze.mode": "Voice mode",
            "breeze.design": "Voice design",
            "host.breezeWrite": "Check local folder permissions and the 500 voice limit.",
            "host.breezePreview": "Preview a short sample again before saving.",
            "host.breezeDuplicate": "This name is already in use.",
            "host.breezeName": "Start with a letter or number. Spaces, dots, hyphens and underscores are allowed.",
            "breeze.voiceSaved": "Voice saved and selected.",
            "breeze.saveVoice": "Save voice",
            "breeze.name": "Voice name",
            "breeze.clone": "Voice cloning",
            "breeze.description": "Voice description",
            "breeze.style": "Speaking style",
            "breeze.stylePlaceholder": "Optional, e.g. speak slowly with a slight smile",
            "breeze.placeholder": "For example, a warm, clear young woman speaking at a relaxed pace",
            "breeze.reference": "Reference voice",
            "breeze.choose": "Select a reference voice",
            "breeze.saveTip": "Preview above, then save the sample to use it as the reference voice.",
            "breeze.tip": "Put authorized WAV recordings and matching TXT transcripts in data/breeze-voices under the plugin folder, then refresh.",
            "host.breezeReference": "Check the local reference WAV and its matching TXT transcript.",
            "host.breezeOffline": "Could not reach Breeze TTS 2. Check the address, port, service and firewall.",
            "host.breezeConfig": "Check the Breeze TTS 2 voice mode and description.",
            "host.breezeAudio": "Breeze TTS 2 synthesis failed. Check the local audio format and parameters.",
            "host.breezeBusy": "Breeze TTS 2 is busy. Try again shortly.",
            "host.breezeTimeout": "Breeze TTS 2 synthesis timed out. Check the local service.",
            "provider.help.edge": "Free online voices, nothing to configure",
            "provider.help.elevenlabs": "Synthesizes speech online with the selected ElevenLabs voice and model.",
            "provider.help.fishAudio": "Synthesizes speech online with Fish Audio, optionally using a voice from your account.",
            "fishAudio.voice.default": "Service default voice",
            "fishAudio.voice.account": "Account voices",
            "fishAudio.voice.public": "Popular public voices",
            "fishAudio.voice.accountUnavailable": "Fish Audio account voices are temporarily unavailable.",
            "fishAudio.voice.publicUnavailable": "Fish Audio public voices are temporarily unavailable.",
            "fishAudio.model": "Fish Audio model",
            "fishAudio.speed": "Synthesis speed",
            "fishAudio.volume": "Synthesis volume",
            "fishAudio.lowLatency": "Low latency mode",
            "fishAudio.lowLatency.tip": "Reduces the wait for the first audio.",
            "fishAudio.lowLatency.unavailable": "Low latency mode is available only on S3 Pro.",
            "host.fishAudioBadProsody": "Fish Audio synthesis speed must be between 0.5× and 2.0×, and volume between −20 and +20 dB.",
            "fishAudio.key": "Fish Audio API key",
            "fishAudio.keyVerified": "Fish Audio API key verified and saved.",
            "host.fishAudioNoKey": "Verify your Fish Audio API key in voice settings.",
            "host.fishAudioKeyInvalid": "Enter a valid Fish Audio API key.",
            "host.fishAudioKeyRead": "DSH could not read the saved Fish Audio API key.",
            "host.fishAudioAuth": "The Fish Audio API key is invalid or lacks the required permissions.",
            "host.fishAudioPlan": "Your Fish Audio quota ran out or your plan does not include this model.",
            "host.fishAudioBadRequest": "Check your Fish Audio voice, model, and text.",
            "host.fishAudioRate": "Fish Audio is receiving too many requests. Try again shortly.",
            "host.fishAudioFailed": "The Fish Audio request failed. Check your connection and try again.",
            "host.fishAudioNoAudio": "Fish Audio returned no audio.",
            "provider.help.minimax": "Synthesizes speech online with MiniMax system and account voices.",
            "minimax.key": "MiniMax API key",
            "minimax.keyTip": "DSH verifies your key using the voice list and saves it on the server.",
            "minimax.keyVerified": "MiniMax API key verified and saved.",
            "tts.changeKey": "Change API key",
            "tts.cancelKeyChange": "Cancel",
            "minimax.systemVoices": "System voices",
            "minimax.accountVoices": "Account voices",
            "field.voiceId": "Voice ID",
            "minimax.model": "MiniMax model",
            "host.minimaxKeyRead": "DSH could not read the saved MiniMax API key.",
            "host.minimaxKeyInvalid": "Enter a valid MiniMax API key.",
            "host.minimaxKeyFailed": "Could not verify or save the MiniMax API key.",
            "host.minimaxNoKey": "Verify your MiniMax API key in voice settings.",
            "host.minimaxAuth": "The MiniMax API key is invalid or lacks the required permissions.",
            "host.minimaxQuota": "Your MiniMax balance or quota is insufficient, or your plan does not include this model.",
            "host.minimaxRate": "MiniMax is receiving too many requests. Try again shortly.",
            "host.minimaxBadRequest": "Check your MiniMax voice, model, text, and synthesis settings.",
            "host.minimaxFailed": "The MiniMax request failed. Check your connection and try again.",
            "host.minimaxTimeout": "The connection to MiniMax timed out. Try again shortly.",
            "host.minimaxNetwork": "Could not connect to MiniMax. Check your connection to api.minimax.cn.",
            "host.minimaxHttp": "MiniMax returned an unexpected response (HTTP {status}).",
            "host.minimaxServiceCode": "The MiniMax request failed with error code {code}.",
            "host.minimaxNoAudio": "MiniMax returned no valid audio.",
            "provider.volcengine": "Volcengine",
            "provider.help.volcengine": "Generates WAV audio with Volcengine Ark Seed-Audio 1.5.",
            "volcengine.key": "Volcengine Ark API key",
            "volcengine.keyTip": "Use an API key from Volcengine Ark. Verification generates a short sample using your account quota.",
            "volcengine.keyVerified": "Volcengine Ark API key verified and saved.",
            "volcengine.model": "Ark audio model",
            "volcengine.promptPreview": "Preview an audio prompt",
            "volcengine.promptPlaceholder": "Describe the voice, effects, and timing, and include the spoken lines",
            "volcengine.defaultVoice": "Model default voice",
            "volcengine.customVoice": "Custom voice ID",
            "volcengine.taozi": "Sweet Taozi",
            "volcengine.xiaohe": "Xiaohe",
            "volcengine.yunzhou": "Yunzhou",
            "volcengine.voiceDescription": "Voice description",
            "volcengine.voiceDescriptionPlaceholder": "For example, a light, clear young adult voice with a calm delivery",
            "volcengine.voiceTip": "Applies to regular read-aloud. For an audio prompt preview, describe the voice in the prompt itself.",
            "host.volcengineSpeaker": "Enter a valid Ark reference voice ID.",
            "host.volcengineNoKey": "Verify your Volcengine Ark API key in voice settings.",
            "host.volcengineAuth": "The Volcengine Ark API key is invalid.",
            "host.volcengineKeyRead": "DSH could not read the saved Volcengine Ark API key.",
            "host.volcengineKeyFailed": "Could not verify or save the Volcengine Ark API key.",
            "host.volcengineConfig": "Check your Ark speed, volume, and pitch.",
            "host.volcenginePermission": "Check the Ark API key permissions and confirm that Seed-Audio 1.5 is activated.",
            "host.volcengineRate": "Volcengine is receiving too many requests. Try again shortly.",
            "host.volcengineTextLimit": "An Ark audio prompt can contain up to 10,000 characters.",
            "host.volcengineHttp": "Volcengine synthesis failed (HTTP {status}).",
            "host.volcengineAudio": "Volcengine did not return complete audio.",
            "host.volcengineNetwork": "Could not connect to Volcengine Voice, or the connection timed out. Try again shortly.",
            "elevenlabs.key": "ElevenLabs API key",
            "elevenlabs.keyTip": "Verification synthesizes a short sample using a small amount of credit. DSH saves the key on the server after verification.",
            "elevenlabs.keyVerify": "Verify and save",
            "elevenlabs.keyVerifying": "Verifying…",
            "elevenlabs.keyVerified": "ElevenLabs key verified and saved.",
            "elevenlabs.keyEndpointUnavailable": "The key verification endpoint is unavailable. Restart DSH and try again.",
            "elevenlabs.keyEndpointAuth": "DSH denied access to key settings. Sign back in to DSH and try again.",
            "elevenlabs.voices.account": "Account voices",
            "elevenlabs.voices.official": "Official presets",
            "elevenlabs.voices.saved": "Saved voice",
            "elevenlabs.refresh": "Refresh voices",
            "elevenlabs.loading": "Loading voices…",
            "elevenlabs.model": "ElevenLabs model",
            "elevenlabs.speed": "Synthesis speed",
            "elevenlabs.speedUnavailable": "Synthesis speed cannot be adjusted with Eleven v4. Switch to Eleven Flash v2.5 or Eleven Multilingual v2 to adjust it.",
            "host.elevenlabsBadSpeed": "ElevenLabs synthesis speed must be between 0.7 and 1.2.",
            "host.elevenlabsNoKey": "Verify your ElevenLabs API key in voice settings or set ELEVENLABS_API_KEY on the server.",
            "host.elevenlabsKeyInvalid": "Enter a valid ElevenLabs API key.",
            "host.elevenlabsKeyRead": "DSH could not read the saved ElevenLabs API key.",
            "host.ttsKeySave": "DSH verified the key but could not save it.",
            "host.elevenlabsAuth": "The ElevenLabs API key is invalid or lacks permission for this request.",
            "host.elevenlabsPlan": "This voice or model is unavailable on your ElevenLabs plan, or your account is out of credits.",
            "host.elevenlabsBadRequest": "ElevenLabs rejected the request. Check the voice, model, and text.",
            "host.elevenlabsRate": "ElevenLabs is rate limiting requests. Try again shortly.",
            "host.elevenlabsFailed": "The ElevenLabs request failed. Check your connection and try again.",
            "host.elevenlabsNoAudio": "ElevenLabs returned no audio.",

            "host.voicePairBad": "Invalid voice entry",

            "input.clear": "Clear",

            "field.voice": "Reading voice",
            "field.voice.tip": "Choose the speaking voice (Edge TTS mode only)",
            "preview.title": "Voice test",
            "preview.text": "Preview text",
            "preview.stop": "Stop preview",
            "preview.play": "Preview",
            "preview.missing": "Required for preview",
            "save.savedAt": "Auto-saved · {time}",
            "save.savedWhat": "Auto-saved: {scope} · {time}",
            "save.tip": "Interface preferences are stored in the browser. Local service URLs are stored in the DSH plugin configuration.",
            "save.scope.elevenlabs": "ElevenLabs settings",
            "save.scope.provider": "Speech provider",
            "save.scope.voice": "Reading voice",
            "save.scope.prosody": "Voice tuning",
            "save.scope.voiceInput": "Speech recognition provider",
            "save.scope.read": "Auto-read",
            "chunk.playing.lead": "Playing section ",
            "chunk.playing.tail": " · later sections synthesizing while playing…",
            "chunk.stalling": " · next section synthesizing…",
            "overlay.reading": "Reading",
            "overlay.paused": "Paused",
            "overlay.chunks": "Paragraphs",
            "overlay.chunksTip": "Paragraph list: click to locate this segment (playback keeps going)",
            "overlay.chunkNote": "Clicking only locates the text — playback is not skipped or changed",
            "overlay.chunkNow": "playing",
            "overlay.chunkNotFound": "Could not locate this passage on the page (playback is unaffected)",
            "err.chunkFail": "Later-section synthesis failed: ",
            "err.audioDecode": "Could not decode the audio. Try again.",
            "err.chunkSkip": "A section failed to load, skipped",
            "err.synthFailShort": "Speech synthesis failed",
            "err.synthTimeout": "Speech synthesis timed out (55s): the Edge endpoint is not responding. Check your network and retry.",
            "err.audioLoadRetry": "Audio failed to load, please retry",
            "host.uploadRequired": "filename and audio content are required",
            "host.uploadEmpty": "audio content is empty",
            "host.registryNotUrl": "Enter a valid HTTP(S) service URL without credentials, a query, or a fragment.",
            "host.downloadFailed": "Download failed",
            "host.downloadStreamUnavailable": "Download stream unavailable",
            "host.sizeMismatch": "File size mismatch",
            "host.sha256Mismatch": "sha256 verification failed",
            "host.chunkFail": "Later-section synthesis failed",
            "tab.voice": "Voice Conversation",
            "settings.group.input": "Live conversation",
            "settings.group.output": "Voice output",
            "settings.group.maintenance": "Data and cache",
            "voice.removed": "The selected voice was removed by the endpoint; auto-fell back to default",
            "settings.dataDir": "Cache folder",
            "settings.cacheTitle": "Synthesis cache",
            "settings.cacheHint": "Stores generated audio for replay.",
            "settings.dataDirTip": "View the plugin’s local settings and cached files.",
            "settings.openDataDir": "Open cache folder",
            "settings.dataDirFail": "Could not open the data folder.",
            "settings.cacheLine": "{files} files · {size}",
            "settings.cacheClear": "Clear synth cache",
            "settings.cacheClearAsk": "Cached audio will be regenerated on demand. The segment currently playing may be interrupted.",
            "settings.cacheClearDo": "Clear",
            "settings.cacheCleared": "Cleared {files} cached files",
            "settings.cacheClearFail": "Could not clear the synthesis cache.",
            "toast.dismiss": "Dismiss",
            "err.copy": "Copy",
            "err.copied": "Copied",
            "err.expand": "Expand",
            "err.collapse": "Collapse",
            "err.retry": "Retry",
            "err.jump": "Go to setting",
            "err.next.service": "Next: make sure the service is running (each engine section has startup steps), or switch to another provider and retry.",
            "err.next.path": "Check that the file or folder exists and that its path is absolute.",
            "err.next.auth": "Next: check that the credential / API key is present and valid.",
            "err.next.fields": "Check the required fields and their formats, then retry.",
            "toast.useEdge": "Read with Edge TTS instead",
            "read.archivedSession": "This session was archived — the read was stopped",
          },
        },
        listeners: new Set(),
        subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
        notify() { for (const fn of this.listeners) { try { fn(); } catch (e) {} } },
        current: resolveLocale,
      };
      try { if (typeof window !== "undefined") window.__dshTtsI18n = I18N; } catch (e) {}
      try { globalThis.localStorage?.removeItem("dsh-tts-lang"); } catch (e) {}
      ctx.effect(() => {
        const root = typeof document === "undefined" ? null : document.documentElement;
        if (!root || typeof window.MutationObserver !== "function") return;
        let current = resolveLocale();
        const observer = new window.MutationObserver(() => {
          const next = resolveLocale();
          if (next === current) return;
          current = next;
          I18N.notify();
        });
        observer.observe(root, { attributes: true, attributeFilter: ["lang"] });
        return () => observer.disconnect();
      }, "dsh-plugin-vc: locale");
      // test/debug hook for the toast (client-load.mjs renders TtsToastHost and
      // asserts the toast appears with the message, then dismisses)
      try {
        if (typeof window !== "undefined")
          window.__dshTtsToast = {
            show: (text, kind, action) => showToast(text, kind, action),
            dismiss: () => dismissToast(),
            current: () => shared.toast,
          };
      } catch (e) {}
      function t(key, params) {
        const loc = I18N.dict[resolveLocale()] || I18N.dict.en;
        let s = loc[key] !== undefined ? loc[key]
          : I18N.dict.en[key] !== undefined ? I18N.dict.en[key]
          : key;
        // dev aid: a key missing from BOTH dictionaries is a real gap; warn so
        // untranslated keys are caught during development (ignored in prod).
        if (I18N.dict.zh[key] === undefined && typeof console !== "undefined") {
          try { console.warn("[tts i18n] missing key: " + key); } catch (e) {}
        }
        if (params) {
          for (const k of Object.keys(params)) {
            s = String(s).split("{" + k + "}").join(String(params[k]));
          }
        }
        return s;
      }
      // force a re-render on locale change: components that call useI18n()
      // subscribe and bump their own state.
      function useI18n() {
        const [, setN] = react.useState(0);
        react.useEffect(() => I18N.subscribe(() => setN(n => n + 1)), []);
      }
      // Only translate recognized error codes. Raw provider and browser
      // messages may use a different language and can contain request details.
      class LocalizedError extends Error {}
      function hostErrText(error, fallback) {
        if (error instanceof LocalizedError) return error.message;
        const info = error?.i18n;
        if (info && Object.hasOwn(I18N.dict.zh, info.code)) {
          const message = t(info.code, info.params);
          if (!/\{[A-Za-z][\w]*\}/.test(message)) return message;
        }
        return fallback;
      }
      // ------------------------------------------------------------ /i18n

      // ---------- shared state & audio control ----------
      const ELEVENLABS_DEFAULTS = { voice: "JBFqnCBsd6RMkjVDRZzb", model: "eleven_v4", speed: 1 };
      const ELEVENLABS_MODELS = [
        ["eleven_v4", "Eleven v4"],
        ["eleven_flash_v2_5", "Eleven Flash v2.5"],
        ["eleven_multilingual_v2", "Eleven Multilingual v2"],
      ];
      const FISH_AUDIO_MODELS = [
        ["s3-pro", "S3 Pro"],
        ["s3-pro-free", "S3 Pro Free"],
        ["s2.1-pro", "S2.1 Pro"],
      ];
      const MINIMAX_MODELS = [
        "speech-2.8-turbo", "speech-2.8-hd", "speech-2.6-turbo", "speech-2.6-hd",
        "speech-02-turbo", "speech-02-hd", "speech-01-turbo", "speech-01-hd",
      ];
      const MINIMAX_DEFAULTS = { voice: "male-qn-qingse", model: MINIMAX_MODELS[0], speed: 1, volume: 1, pitch: 0 };
      const MINIMAX_RANGES = { speed: [0.5, 2, 0.05], volume: [0.1, 10, 0.1], pitch: [-12, 12, 1] };
      const VOLCENGINE_ASR_RESOURCES = ["volc.seedasr.sauc.duration", "volc.seedasr.sauc.concurrent"];
      const shared = {
        autoRead: false,
        liveTags: true,
        tagAmount: "medium",
        voiceInputProvider: "elevenlabs",
        volcengineAsrResource: VOLCENGINE_ASR_RESOURCES[0],
        voice: "zh-CN-XiaoxuanNeural",
        provider: "edge-tts",
        prosody: { baseRate: 0, basePitch: 0, baseVolume: 0 },
        elevenlabs: { ...ELEVENLABS_DEFAULTS },
        fishAudio: { voice: "", model: "s3-pro", speed: 1, volume: 0, lowLatency: false },
        minimax: { ...MINIMAX_DEFAULTS },
        breeze: { mode: "design", instruction: "", style: "", reference: "" },
        volcengine: { speed: 1, volume: 1, pitch: 0, speaker: "", description: "" },
        speaking: false,
        currentText: null,
        speakSource: null,
        speakToken: 0,
        speakController: null,
        // Session the CURRENT read belongs to (null = session-less read: the
        // settings preview or a selection read). The
        // session guard uses it to decide whether the session the user is
        // listening to was archived (see TtsSessionGuard).
        readSessionId: null,
        paused: false,       // mini-player: playback paused
        rate: 1,             // mini-player: playback speed (1 / 1.25 / 1.5)
        chunkProgress: null, // { index: 1-based chunk now playing, total } during chunked playback
        readingIndex: null,   // 1-based paragraph index currently being read (for overlay)
        readingMsgEl: null,   // WeakRef to the message DOM node being read (anchored from the read button)
        locatedHlEl: null,  // element carrying .dsh-tts-located (paragraph-directory jump)
        currentJobId: null,  // active chunked job, cancelled eagerly on stop
        toast: null,         // { text, kind: "error"|"warn", action: {label,onClick} } transient toast, or null
        removedVoices: new Set(), // Edge voices the endpoint rejected (1007) this session
        audioEl: null,
        spareAudioEl: null, // second <audio> used for ping-pong chunk playback (fallback)
        chunkPlayback: null, // pause/resume controls owned by the current fallback chunk
        waRetime: null, // Web Audio chunk chain: reapply shared.rate to scheduled sources
        audioCtx: null,     // shared Web Audio context (chunked playback)
        waCleanup: null,    // stop() the active Web Audio chain
        lastSeqBySession: new Map(),
        lastWatchKey: undefined, // last session key rendered by the auto-read watcher (switch detector)
        livelySeen: new Map(),   // key -> true once the session proves alive (persistent liveness latch)
        livelySrc: new Map(),    // key -> which feeder latched (for the speak-reason log)
        userSeqSeen: new Map(),  // key -> max user-node rank observed (liveness feeder)
        userLatchAt: new Map(),  // key -> Date.now() of the user-growth latch (aging gate)
        // Session ids the Host archived (workspace archive set). The session
        // guard feeds this from the `useWorkspaces` root hook; a read whose
        // session lands in it is stopped (the session left the workspace, so
        // reading on would speak for a conversation the user cannot see).
        archivedSessionIds: new Set(),
      };

      // ---------- archived-session guard ----------
      // Archiving a session removes it from the sidebar workspace list while
      // its conversation view may still be mounted. Without this guard the TTS
      // kept speaking for a session the user can no longer see or reach — the
      // "archived a reading session, the audio kept going" bug. Two halves:
      //  (1) remember the archived set (fed by the workspaces root hook),
      //  (2) stop the read when the session being read is in that set.
      // The set is a Set of strings; membership is the only question asked.
      function isArchivedSession(sessionId) {
        if (!sessionId) return false;
        try {
          return shared.archivedSessionIds.has(String(sessionId));
        } catch (e) {
          return false;
        }
      }
      // Adopt the Host's current archive set. The Host's set is AUTHORITATIVE
      // (unarchive removes a member again), so it REPLACES ours rather than
      // only growing. Returns true when the session being read was archived
      // by this update (so the caller can announce it once).
      function syncArchivedSessions(ids) {
        if (!Array.isArray(ids)) return false;
        const next = new Set();
        for (const id of ids) next.add(String(id));
        const readId = shared.readSessionId;
        // Only a NEW archive of the session being read stops the read. After
        // the stop, readSessionId is null, so a later sync never re-stops.
        const readArchived =
          shared.speaking && !!readId && next.has(String(readId)) &&
          !isArchivedSession(readId);
        shared.archivedSessionIds = next;
        if (readArchived) {
          stopSpeaking();
          return true;
        }
        return false;
      }
      // True when a NEW read may start for this session: a session that is
      // already archived must not be read (its text is no longer on screen).
      function canReadSession(sessionId) {
        if (!sessionId) return true; // session-less read (preview/selection/alert)
        return !isArchivedSession(sessionId);
      }

      // ---------- settings persistence (voice / auto-read / provider) ----------
      // README Known-limits: voice & auto-read used to be in-memory only and reset
      // on refresh. Persist the user's settings to localStorage and restore them on
      // load, so refresh / reopen doesn't lose the choice.
      const SETTINGS_KEY = "dsh-tts-settings";
      // Last successful settings write (epoch ms). The preview card shows it so
      // the "it saves automatically" contract is visible instead of implied.
      let lastSavedAt = 0;
      // Which settings group the last write touched, so the indicator can say
      // what was saved instead of a bare timestamp.
      let lastSavedScope = "";
      function loadSettings() {
        try {
          const store = globalThis.localStorage;
          if (!store) return;
          const raw = store.getItem(SETTINGS_KEY);
          if (!raw) return;
          const data = JSON.parse(raw);
          if (typeof data.liveTags === "boolean") shared.liveTags = data.liveTags;
          if (["low", "medium", "high"].includes(data.tagAmount)) shared.tagAmount = data.tagAmount;
          if (typeof data.autoRead === "boolean") shared.autoRead = data.autoRead;
          if (["zipformer2", "elevenlabs", "volcengine", "fish-audio"].includes(data.voiceInputProvider))
            shared.voiceInputProvider = data.voiceInputProvider;
          if (VOLCENGINE_ASR_RESOURCES.includes(data.volcengineAsrResource)) shared.volcengineAsrResource = data.volcengineAsrResource;
          if (typeof data.voice === "string") shared.voice = data.voice;
          if (["edge-tts", "elevenlabs", "fish-audio", "minimax", "volcengine", "breeze-tts2"].includes(data.provider)) {
            shared.provider = data.provider;
          }
          // Migrate Edge voice tuning from older settings.
          const prosody = data.prosody || data.rvc;
          for (const key of Object.keys(shared.prosody)) {
            if (Number.isFinite(prosody?.[key])) shared.prosody[key] = prosody[key];
          }
          const elevenLabsVoice = typeof data.elevenlabs?.voice === "string" ? data.elevenlabs.voice.trim() : "";
          if (/^[a-zA-Z0-9]{20}$/.test(elevenLabsVoice)) shared.elevenlabs.voice = elevenLabsVoice;
          if (ELEVENLABS_MODELS.some(([id]) => id === data.elevenlabs?.model)) shared.elevenlabs.model = data.elevenlabs.model;
          const elevenLabsSpeed = data.elevenlabs?.speed;
          if (Number.isFinite(elevenLabsSpeed) && elevenLabsSpeed >= 0.7 && elevenLabsSpeed <= 1.2)
            shared.elevenlabs.speed = elevenLabsSpeed;
          if (typeof data.fishAudio?.voice === "string" && /^[a-z0-9_-]{0,128}$/i.test(data.fishAudio.voice))
            shared.fishAudio.voice = data.fishAudio.voice;
          if (FISH_AUDIO_MODELS.some(([id]) => id === data.fishAudio?.model)) shared.fishAudio.model = data.fishAudio.model;
          const fishSpeed = data.fishAudio?.speed;
          const fishVolume = data.fishAudio?.volume;
          if (Number.isFinite(fishSpeed) && fishSpeed >= 0.5 && fishSpeed <= 2) shared.fishAudio.speed = fishSpeed;
          if (Number.isFinite(fishVolume) && fishVolume >= -20 && fishVolume <= 20) shared.fishAudio.volume = fishVolume;
          if (typeof data.fishAudio?.lowLatency === "boolean") shared.fishAudio.lowLatency = data.fishAudio.lowLatency;
          const minimax = data.minimax;
          if (typeof minimax?.voice === "string" && minimax.voice.trim() && minimax.voice.length <= 256)
            shared.minimax.voice = minimax.voice.trim();
          if (MINIMAX_MODELS.includes(minimax?.model)) shared.minimax.model = minimax.model;
          for (const [key, [min, max]] of Object.entries(MINIMAX_RANGES)) {
            const value = minimax?.[key];
            if (Number.isFinite(value) && value >= min && value <= max && (key !== "pitch" || Number.isInteger(value)))
              shared.minimax[key] = value;
          }
          const volcengine = data.volcengine;
          for (const key of ["speed", "volume"]) {
            const value = volcengine?.[key];
            if (Number.isFinite(value) && value >= 0.5 && value <= 2) shared.volcengine[key] = value;
          }
          if (Number.isInteger(volcengine?.pitch) && Math.abs(volcengine.pitch) <= 12) shared.volcengine.pitch = volcengine.pitch;
          if (typeof volcengine?.speaker === "string" && /^[a-z0-9_-]{1,128}$/i.test(volcengine.speaker.trim()))
            shared.volcengine.speaker = volcengine.speaker.trim();
          if (typeof volcengine?.description === "string") shared.volcengine.description = volcengine.description.slice(0, 500);
          if (data.breeze) {
            // Ignore obsolete service URLs and absolute file paths.
            if (data.breeze.mode === "clone") shared.breeze.mode = "clone";
            for (const key of ["instruction", "style"]) {
              if (typeof data.breeze[key] === "string") shared.breeze[key] = data.breeze[key].slice(0, 500);
            }
            if (typeof data.breeze.reference === "string" && !/[\\/]/.test(data.breeze.reference))
              shared.breeze.reference = data.breeze.reference.slice(0, 120);
            data.breeze = { ...shared.breeze };
            store.setItem(SETTINGS_KEY, JSON.stringify(data));
          }
        } catch (e) {
          /* bad/corrupt stored settings — keep defaults */
        }
      }
      function saveSettings(scope) {
        if (scope) lastSavedScope = scope;
        try {
          const store = globalThis.localStorage;
          if (!store) return;
          // Provider service settings live on the host.
          const data = {
            autoRead: shared.autoRead,
            liveTags: shared.liveTags,
            tagAmount: shared.tagAmount,
            voiceInputProvider: shared.voiceInputProvider,
            volcengineAsrResource: shared.volcengineAsrResource,
            voice: shared.voice,
            provider: shared.provider,
            prosody: { ...shared.prosody },
            elevenlabs: { ...shared.elevenlabs },
            fishAudio: { ...shared.fishAudio },
            minimax: { ...shared.minimax },
            breeze: { ...shared.breeze },
            volcengine: { ...shared.volcengine },
          };
          store.setItem(SETTINGS_KEY, JSON.stringify(data));
          lastSavedAt = Date.now();
        } catch (e) {
          /* non-fatal */
        }
      }
      loadSettings();
      try {
        if (typeof window !== "undefined")
          window.__dshTtsSettings = {
            get: () => ({
              autoRead: shared.autoRead,
              liveTags: shared.liveTags,
              tagAmount: shared.tagAmount,
              voiceInputProvider: shared.voiceInputProvider,
              volcengineAsrResource: shared.volcengineAsrResource,
              voice: shared.voice,
              provider: shared.provider,
              prosody: { ...shared.prosody },
              elevenlabs: { ...shared.elevenlabs },
              fishAudio: { ...shared.fishAudio },
              minimax: { ...shared.minimax },
              breeze: { ...shared.breeze },
              volcengine: { ...shared.volcengine },
            }),
            save: saveSettings,
          };
      } catch (e) {}
      // Let regression tests exercise the built-in speech cleanup directly.
      try {
        if (typeof window !== "undefined") window.__dshTtsPlainText = plainText;
      } catch (e) {}
      // Test hook for the archived-session guard: lets the regression test
      // drive the Host's archive set and observe whether the read stops.
      try {
        if (typeof window !== "undefined")
          window.__dshTtsArchive = {
            sync: ids => syncArchivedSessions(ids),
            isArchived: id => isArchivedSession(id),
            canRead: id => canReadSession(id),
            archived: () => [...shared.archivedSessionIds],
            readSessionId: () => shared.readSessionId,
            speaking: () => shared.speaking,
          };
      } catch (e) {}
      const listeners = new Set();
      function notify() {
        for (const fn of listeners) {
          try {
            fn();
          } catch (e) {}
        }
      }
      function useSharedForce() {
        const [, setN] = react.useState(0);
        react.useEffect(() => {
          const fn = () => setN(n => n + 1);
          listeners.add(fn);
          return () => listeners.delete(fn);
        }, []);
      }

      // ---------- toast (transient, themed error/warn notification) ----------
      // Errors that happen *outside* the settings preview (message read-aloud,
      // auto-read, chunk playback) had nowhere to land — they only reset the
      // icon and logged to console. A small fixed toast in shell.overlay makes
      // them visible: auto-dismisses, has a close button, and can carry one
      // action button (e.g. "read with Edge instead" after an provider failure).
      let toastTimer = null;
      function showToast(text, kind, action) {
        shared.toast = { text: String(text), kind: kind || "error", action: action || null };
        notify();
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          shared.toast = null;
          notify();
        }, 6000);
      }
      function dismissToast() {
        if (toastTimer) {
          clearTimeout(toastTimer);
          toastTimer = null;
        }
        shared.toast = null;
        notify();
      }
      // Clipboard helper shared by the toast and the settings error boxes.
      // Returns false when the browser refuses (no clipboard API / no focus).
      function copyToClipboard(text) {
        const s = String(text || "");
        try {
          if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(s);
            return true;
          }
        } catch (e) { /* fall through to the textarea trick */ }
        try {
          if (typeof document === "undefined") return false;
          const ta = document.createElement("textarea");
          ta.value = s;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand("copy");
          document.body.removeChild(ta);
          return !!ok;
        } catch (e) {
          return false;
        }
      }
      function maskMarkdownTables(text, streaming = false) {
        if (!text.includes("|")) return text;
        const pipe = /(?<!\\)(?:\\\\)*\|/;
        const splitCells = line => line.replace(/^\||(?<!\\)\|$/g, "").split(pipe);
        const lines = text.split("\n");
        const parseLine = line => {
          const quote = line.match(/^(?: {0,3}>[ \t]?)+/)?.[0] || "";
          return { content: line.slice(quote.length).trim(), depth: quote.split(">").length - 1 };
        };
        const mask = index => { lines[index] = " ".repeat(lines[index].length); };
        for (let i = 0; i < lines.length; i++) {
          const header = parseLine(lines[i]);
          if (!header.content) continue;
          const next = i + 1 < lines.length ? parseLine(lines[i + 1]) : null;
          if (streaming && pipe.test(header.content) &&
              (!next || (i + 2 === lines.length && /^[|:\-\s]*$/.test(next.content)))) {
            // Wait for the delimiter before queuing a possible table header.
            return i ? lines.slice(0, i).join("\n") + "\n" : "";
          }
          if (!next || header.depth !== next.depth || (!pipe.test(header.content) && !pipe.test(next.content))) continue;
          const delimiters = splitCells(next.content);
          if (!delimiters.every(cell => /^\s*:?-+:?\s*$/.test(cell)) ||
              delimiters.length !== splitCells(header.content).length) continue;
          mask(i);
          mask(++i);
          while (i + 1 < lines.length) {
            const body = parseLine(lines[i + 1]);
            if (!body.content || body.depth !== header.depth ||
                /^(?:#{1,6}(?:\s|$)|`{3,}|~{3,}|(?:[-+*]|\d+[.)])\s|<(?:!--|\/?[a-zA-Z])|(?:[-*_]\s*){3,}$)/.test(body.content)) break;
            mask(++i);
          }
        }
        return lines.join("\n");
      }

      const blankSpeech = value => value.replace(/[^\n]/g, " ");
      const literalSpeech = value => value.replace(/[\[\]]/g, " ");

      function maskMarkdownCodeBlocks(text) {
        let fence = "";
        let indented = false;
        let blankLine = true;
        return text.split("\n").map(line => {
          const content = line.replace(/^(?: {0,3}>[ \t]?)+/, "");
          const marker = content.match(/^ {0,3}(?:(?:[-+*]|\d+[.)])[ \t]+)?(`{3,}|~{3,})(.*)$/);
          if (fence) {
            const closing = content.match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/);
            if (closing && closing[1][0] === fence[0] && closing[1].length >= fence.length) fence = "";
            return blankSpeech(line);
          }
          const codeIndent = /^(?: {4}| {0,3}\t)/.test(content);
          if (codeIndent && (blankLine || indented)) {
            indented = true;
            blankLine = false;
            return blankSpeech(line);
          }
          blankLine = !content.trim();
          if (!blankLine) indented = false;
          if (marker && (marker[1][0] === "~" || !marker[2].includes("`"))) {
            fence = marker[1];
            return blankSpeech(line);
          }
          return line;
        }).join("\n");
      }

      function codeSpanEnd(text, start) {
        const ticks = text.slice(start).match(/^`+/)[0];
        const end = new RegExp("(?<!`)" + ticks + "(?!`)", "g");
        end.lastIndex = start + ticks.length;
        const closing = end.exec(text);
        return closing ? closing.index + ticks.length : -1;
      }

      const speechHtmlTag = /^<(\/?)([a-z][\w-]*(?::[\w-]+)?)(?=[\s/>]|$)(?:[^<>"']|"[^"]*"|'[^']*')*?>/i;

      function matchingDelimiter(text, start, open, close) {
        let depth = 0;
        for (let i = start; i < text.length; i++) {
          if (text[i] === "\\") { i++; continue; }
          if (open === "[" && text[i] === "`") {
            const end = codeSpanEnd(text, i);
            if (end >= 0) { i = end - 1; continue; }
          }
          if (open === "[" && text[i] === "<") {
            const tag = text.slice(i).match(speechHtmlTag);
            if (tag) { i += tag[0].length - 1; continue; }
          }
          if (open === "(" && (text[i] === "<" || (/\s/.test(text[i - 1] || "") && /["']/.test(text[i])))) {
            const quote = text[i] === "<" ? ">" : text[i];
            i++;
            while (i < text.length && text[i] !== quote) {
              if (text[i] === "\\") i++;
              i++;
            }
            continue;
          }
          if (text[i] === open) depth++;
          if (text[i] === close && --depth === 0) return i;
        }
        return -1;
      }

      function maskDisplayMarkup(text, streaming) {
        const referenceKey = value => value.trim().replace(/\s+/g, " ").toLowerCase();
        const references = new Set();
        text = text.replace(/^ {0,3}\[([^\]\n]+)\]:[ \t]*\S[^\n]*/gm, (definition, label) => {
          references.add(referenceKey(label));
          return blankSpeech(definition);
        });
        const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
        const html = [];
        let result = "";
        for (let i = 0; i < text.length;) {
          const remaining = text.slice(i);
          if (text[i] === "\\" && /[\[\]]/.test(text[i + 1] || "")) {
            result += "  ";
            i += 2;
            continue;
          }
          if (text[i] === "`" && !html.length) {
            const end = codeSpanEnd(text, i);
            const stop = end < 0 ? text.length : end;
            const code = text.slice(i, stop);
            result += literalSpeech(code);
            i = stop;
            continue;
          }
          if (remaining.startsWith("<!--")) {
            const end = text.indexOf("-->", i + 4);
            const stop = end < 0 ? text.length : end + 3;
            result += blankSpeech(text.slice(i, stop));
            i = stop;
            continue;
          }
          if (text[i] === "<") {
            const tag = remaining.match(speechHtmlTag);
            if (tag) {
              const name = tag[2].toLowerCase();
              if (tag[1]) {
                const index = html.lastIndexOf(name);
                if (index >= 0) html.length = index;
              } else if (!voidTags.has(name) && !tag[0].endsWith("/>")) html.push(name);
              result += blankSpeech(tag[0]);
              i += tag[0].length;
              continue;
            }
            if (/^<\/?[a-z][\w-]*(?=[\s/>]|$)/i.test(remaining)) {
              // An unfinished HTML tag may still contain attributes or controls.
              if (streaming) return result;
              result += blankSpeech(remaining);
              break;
            }
          }
          if (text[i] === "[" && !html.length) {
            const end = matchingDelimiter(text, i, "[", "]");
            if (end < 0 && streaming) return result;
            if (end >= 0) {
              const label = text.slice(i + 1, end);
              let stop = end + 1;
              if (streaming && stop === text.length) return result;
              let linked = false;
              if (text[stop] === "(") {
                const close = matchingDelimiter(text, stop, "(", ")");
                if (close < 0 && streaming) return result;
                stop = close < 0 ? text.length : close + 1;
                linked = true;
              } else if (text[stop] === "[") {
                const close = matchingDelimiter(text, stop, "[", "]");
                if (close < 0 && streaming) return result;
                if (close >= 0) {
                  if (references.has(referenceKey(text.slice(stop + 1, close) || label))) {
                    stop = close + 1;
                    linked = true;
                  } else if (streaming) {
                    // A reference definition can follow the link later in the reply.
                    return result;
                  }
                }
              }
              if (linked || references.has(referenceKey(label))) {
                const image = i > 0 && text[i - 1] === "!";
                if (image) result = result.slice(0, -1) + " ";
                result += image ? blankSpeech(text.slice(i, stop))
                  : " " + literalSpeech(label) + blankSpeech(text.slice(end, stop));
                i = stop;
                continue;
              }
            }
          }
          result += html.length ? literalSpeech(text[i]) : text[i];
          i++;
        }
        return result;
      }

      function maskSpeechMarkup(text, streaming = false) {
        return maskSpeechReferences(maskDisplayMarkup(maskMarkdownTables(maskMarkdownCodeBlocks(text), streaming), streaming));
      }

      const spokenUrlTail = /[^\s<>"'`“”‘’「」『』【】。，“、；：！？（）|]/.source;
      const spokenDomain = /(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:com|org|net|edu|gov|mil|io|dev|app|ai|co|me|info|biz|xyz|online|site|tech|cloud|works|cc|cn|hk|tw|uk|de|fr|jp|kr|sg|au|ca|ru|us)/.source;
      const spokenAddress = /(?:localhost|(?:\d{1,3}\.){3}\d{1,3})(?=:\d|\/)/.source;
      const spokenUrlPattern = new RegExp(
        /(?:[a-z][a-z\d+.-]*:\/\/|mailto:|www\.)/.source + spokenUrlTail + "+" +
        "|" + /(?<![\w@./-])(?:\/\/)?/.source + "(?:" + spokenDomain + "|" + spokenAddress + ")" +
        /(?::\d+)?/.source + "(?:[/?#]" + spokenUrlTail + "*)?(?![\\w-])",
        "gi",
      );

      function maskSpeechReferences(text) {
        // Keep offsets stable so the streaming reader can resume at the same position.
        const blank = value => " ".repeat(value.length);
        const trailingPunctuation = /[.,!?;:)\]}]+$/;
        const fileExtension = /\.(?:md|mdx|txt|log|csv|tsv|jsonl?|ya?ml|toml|ini|conf|html?|css|m?js|cjs|jsx|tsx?|py|rb|go|rs|java|kt|swift|sh|zsh|bash|fish|ps1|bat|cmd|sql|xml|vue|svelte|c|h|cpp|hpp|cs|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|webp|svg|avif|ico|mp[34]|m4a|wav|ogg|flac|mov|webm|zip|tar|gz|bz2|xz|tgz|7z|rar|onnx|exe|dll|dylib|so|wasm|db|sqlite)(?::\d+(?::\d+)?)?$/i;
        const isPath = value => {
          if (/^(?:[a-z]:[\\/]|\\\\|~[\\/]|\.{1,2}[\\/]|\/[^/])/i.test(value)) return true;
          if (/\s/.test(value.replace(/\\[ \t]/g, "")) && !/[\\/]/.test(value)) return false;
          return fileExtension.test(value) || /^\.(?:env(?:\.[\w-]+)?|gitignore|npmrc|editorconfig)$/i.test(value) ||
            /^[\w@.-]+\\[\p{L}\p{N}_.@-]/u.test(value) ||
            /^(?:(?:src|lib|app|apps|packages|docs|tests?|assets|node_modules|config|dist|build|public|scripts)[\\/]|[\p{L}_@.-][\w@.-]*[\\/](?:[\w@.-]+[\\/])+)[\p{L}\p{N}_.@-]/iu.test(value);
        };
        const maskToken = token => {
          const punctuation = token.match(trailingPunctuation)?.[0] || "";
          return " ".repeat(token.length - punctuation.length) + punctuation;
        };
        const withoutUrls = text.replace(spokenUrlPattern, maskToken);
        const withoutQuotedPaths = withoutUrls.replace(/`[^`\n]+`|"[^"\n]+"|'[^'\n]+'|“[^”\n]+”|‘[^’\n]+’|「[^」\n]+」/g,
          match => isPath(match.slice(1, -1)) ? blank(match) : match);
        return withoutQuotedPaths.replace(/(?:\\[ \t]|[^\s<>"'`“”‘’「」『』【】。，“、；：！？（）|()[\]{}*])+/gu, token => {
          const value = token.replace(trailingPunctuation, "");
          return isPath(value) ? maskToken(token) : token;
        });
      }

      function plainText(text, prepared = false) {
        const original = String(text || "");
        const withoutReferences = prepared ? original : maskSpeechMarkup(original);
        const cleaned = withoutReferences
          .replace(/`+/g, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/^#{1,6}\s+/gm, "")
          .replace(/^>\s?/gm, "")
          .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, "")
          .replace(/^\s*[-*+]\s+/gm, "")
          .replace(/^\s*\d+\.\s+/gm, "")
          .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, " ")
          .replace(/\|/g, " ")
          .replace(/\*\*([^*]+)\*\*/g, "$1")
          .replace(/\*([^*]+)\*/g, "$1")
          .replace(/__([^_]+)__/g, "$1")
          .replace(/~~([^~]+)~~/g, "$1")
          .replace(/[ \t]+/g, " ")
          .replace(/\s*\n\s*/g, " ")
          .trim();
        if (withoutReferences !== original && /^[\s\p{P}]*$/u.test(cleaned)) return "";
        return cleaned;
      }

      // ---------- robust message-text resolution ----------
      // The host's message shape has drifted across DSH versions (kind/type,
      // text/content/markdown, blocks/parts/content, messageId/id, nodes vs
      // messages). The read-aloud button used to accept exactly one shape
      // ({kind:"text",text} + kind==="assistant" + messageId), so any skew
      // left it with empty text -> permanently grey/disabled while the
      // settings preview (which bypasses session data) kept working.
      // These helpers accept every known shape plus a DOM fallback, so a
      // contract skew degrades to "still reads" instead of "dead button".
      function getBlockText(b) {
        if (b == null) return "";
        if (typeof b === "string") return b;
        if (typeof b.text === "string" && b.text) return b.text;
        const keys = ["content", "markdown", "body", "value", "data"];
        for (const k of keys) {
          if (typeof b[k] === "string" && b[k]) return b[k];
        }
        return "";
      }
      function isTextBlock(b) {
        if (b == null || typeof b === "string") return true;
        const k = b.kind !== undefined ? b.kind : b.type;
        if (k === undefined) return true;
        const s = String(k).toLowerCase();
        return s === "text" || s === "markdown" || s === "paragraph" ||
          s === "code" || s === "textblock";
      }
      function extractText(input) {
        if (input == null) return "";
        if (typeof input === "string") return input;
        if (Array.isArray(input)) {
          let text = "";
          for (const b of input) {
            if (!isTextBlock(b)) continue;
            const t = getBlockText(b);
            if (t) text += (text ? "\n" : "") + t;
          }
          return text;
        }
        if (typeof input === "object") {
          const lists = ["blocks", "parts", "content", "items", "children"];
          for (const k of lists) {
            const v = input[k];
            if (Array.isArray(v)) {
              const t = extractText(v);
              if (t) return t;
            } else if (typeof v === "string" && v.trim()) {
              return v;
            }
          }
          const wraps = ["message", "data", "node", "entry"];
          for (const k of wraps) {
            const v = input[k];
            if (v && typeof v === "object") {
              const t = extractText(v);
              if (t) return t;
            }
          }
          return getBlockText(input);
        }
        return "";
      }
      // Candidate keys holding a node/message list inside a snapshot.
      // Real-host contract (from console probes): the canonical message list
      // is useTrajectory.eventNodes ([{kind,seq,messageId,time,turn,step,
      // blocks,usage}]), mirrored as useChat.legacy.nodes; useChat.nodes is
      // an internal store whose byKey sub-map holds the same nodes.
      const NODE_LIST_KEYS = ["nodes", "messages", "items", "events", "entries", "turns", "eventNodes"];
      const SNAP_WRAP_KEYS = ["session", "data", "conversation", "trajectory", "chat"];
      // Object-map stores ({id: node}, the host's useChat.nodes shape):
      // return the values when they are all plain objects, else null.
      function mapValues(obj) {
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
        const ks = Object.keys(obj);
        if (!ks.length || ks.length > 20000) return null;
        const vals = [];
        for (const k of ks) {
          const v = obj[k];
          if (!v || typeof v !== "object" || Array.isArray(v)) return null;
          vals.push(v);
        }
        return vals.length ? vals : null;
      }
      // One value -> node list: plain array, store-shape { byKey: {...} },
      // or object-map store (values ARE the nodes; id/text guards downstream
      // keep location-like maps harmless).
      function nodesFromValue(v) {
        if (Array.isArray(v)) return v;
        if (v && typeof v === "object") {
          if (v.byKey && typeof v.byKey === "object") {
            const mv = mapValues(v.byKey);
            if (mv) return mv;
          }
          const mv = mapValues(v);
          if (mv) return mv;
        }
        return null;
      }
      function pickNodes(snap) {
        if (!snap) return null;
        if (Array.isArray(snap)) return snap;
        if (typeof snap !== "object") return null;
        for (const k of NODE_LIST_KEYS) {
          const r = nodesFromValue(snap[k]);
          if (r) return r;
        }
        for (const k of SNAP_WRAP_KEYS) {
          const v = snap[k];
          if (!v) continue;
          if (Array.isArray(v)) return v;
          if (typeof v === "object") {
            for (const k2 of NODE_LIST_KEYS) {
              const r = nodesFromValue(v[k2]);
              if (r) return r;
            }
          }
        }
        return null;
      }
      // Snapshot hooks exposed on slot props, in fixed call order. Real-host
      // logs show useSession carries only queue state (no nodes); the message
      // history lives behind one of the conversation hooks, so every present
      // hook is snapshotted and searched (order is stable per host).
      const SNAP_HOOKS = ["useSession", "useConversation", "useChat",
        "useTrajectory", "useProjection", "useResource"];
      // Hooks eligible as the auto-read "newest message" source (content
      // hooks only; session-list/UI-state hooks would elect the wrong newest).
      // Canonical first: useTrajectory.eventNodes, then the useChat mirrors.
      const AUTO_HOOKS = ["useTrajectory", "useChat", "useConversation",
        "useProjection", "useSession"];
      function collectSnaps(props) {
        const out = [];
        for (const name of SNAP_HOOKS) {
          const h = props && props[name];
          if (typeof h !== "function") continue;
          let s = null;
          try {
            s = h(sv => sv);
          } catch (e) { s = null; }
          out.push({ name: name, snap: s });
        }
        return out;
      }
      function findNodeInSnaps(snaps, wid) {
        if (!wid) return null;
        const match = n => n && String(nodeIdOf(n)) === String(wid);
        for (const entry of snaps) {
          const nodes = pickNodes(entry.snap);
          if (!nodes) continue;
          for (const n of nodes) {
            if (match(n)) return n;
            // one nested level (view objects carrying messages/nodes arrays)
            if (n && typeof n === "object") {
              for (const k of NODE_LIST_KEYS) {
                const inner = n[k];
                if (Array.isArray(inner)) {
                  for (const m of inner) {
                    if (match(m)) return m;
                  }
                }
              }
            }
          }
        }
        return null;
      }
      // A node trusted enough to elect a watch source: explicit assistant
      // role with text, or an id-bearing object with text. Untyped id-less
      // blobs (view metadata, contexts) must never become the watch source.
      function isWatchCandidate(n) {
        if (!n || typeof n !== "object") return false;
        if (!extractText(n).trim()) return false;
        const role = n.kind !== undefined ? n.kind
          : (n.role !== undefined ? n.role : n.type);
        if (role !== undefined && role !== null) return isAssistantNode(n);
        return nodeIdOf(n) !== null;
      }
      // First content list (in AUTO_HOOKS priority) holding a trusted
      // assistant node with real text — the auto-read watch source.
      function pickAutoList(snaps) {
        for (const name of AUTO_HOOKS) {
          for (const entry of snaps) {
            if (entry.name !== name) continue;
            const nodes = pickNodes(entry.snap);
            if (!nodes || !nodes.length) continue;
            let hasText = false;
            for (const n of nodes) {
              if (isWatchCandidate(n)) {
                hasText = true;
                break;
              }
            }
            if (hasText) return { name: name, nodes: nodes };
          }
        }
        return null;
      }
      function isAssistantNode(n) {
        if (!n || typeof n !== "object") return false;
        const role = n.kind !== undefined ? n.kind
          : (n.role !== undefined ? n.role : n.type);
        if (role === undefined || role === null) return true;
        const s = String(role).toLowerCase();
        return s === "assistant" || s === "ai" || s === "model" ||
          s === "bot" || s === "agent" || s.indexOf("assistant") >= 0;
      }
      function nodeSeq(n) {
        const keys = ["seq", "order", "index", "idx", "createdAt", "ts"];
        for (const k of keys) {
          const v = n[k];
          if (typeof v === "number" && isFinite(v)) return v;
        }
        return null;
      }
      // Explicit user-side nodes only (strict: untyped objects do NOT count,
      // so location/call records can never latch liveness by accident).
      function isUserNode(n) {
        if (!n || typeof n !== "object") return false;
        const role = n.kind !== undefined ? n.kind
          : (n.role !== undefined ? n.role : n.type);
        if (role === undefined || role === null) return false;
        const s = String(role).toLowerCase();
        return s === "user" || s === "human" || s === "member" ||
          s.indexOf("user") >= 0;
      }
      // Agent visibly working in this snapshot: running flag, queued work, or
      // a streaming partial. (Past `requests` are history, NOT activity.)
      function snapActive(s) {
        if (!s || typeof s !== "object") return false;
        if (s.running === true) return true;
        const queues = ["queue", "pendingSubmissions", "runningCalls"];
        for (const k of queues) {
          if (Array.isArray(s[k]) && s[k].length) return true;
        }
        if (s.partial !== undefined && s.partial !== null) return true;
        return false;
      }
      function idStr(v) {
        if (typeof v === "string" && v) return v;
        if (typeof v === "number" && isFinite(v)) return String(v);
        return null;
      }
      function nodeIdOf(n) {
        if (!n || typeof n !== "object") return null;
        const keys = ["messageId", "id", "nodeId", "key"];
        for (const k of keys) {
          const s = idStr(n[k]);
          if (s) return s;
        }
        return null;
      }
      function wantedIdOf(props) {
        if (!props || typeof props !== "object") return null;
        const keys = ["messageId", "id", "nodeId", "messageID", "key"];
        for (const k of keys) {
          const s = idStr(props[k]);
          if (s) return s;
        }
        return null;
      }
      // Resolve the readable text for a message-action slot from every known
      // prop/snapshot shape. `snaps` is the collectSnaps() array (searched
      // across all hooks by id); the legacy props.session object is covered
      // too. Returns "" when nothing matches (the caller then tries the DOM
      // fallback before giving up).
      function resolveMessageText(props, snaps) {
        props = props || {};
        const direct = ["text", "content", "markdown", "body", "messageText"];
        for (const k of direct) {
          const v = props[k];
          if (typeof v === "string" && v.trim()) return v;
        }
        const wraps = ["node", "message", "entry", "item", "data"];
        for (const k of wraps) {
          const v = props[k];
          if (v && (typeof v === "object" || typeof v === "string")) {
            const t = extractText(v);
            if (t && t.trim()) return t;
          }
        }
        const wid = wantedIdOf(props);
        if (wid) {
          const found = Array.isArray(snaps)
            ? findNodeInSnaps(snaps, wid)
            : null;
          if (found) {
            const t = extractText(found);
            if (t) return t;
          }
          const legacy = pickNodes(props.session);
          if (legacy) {
            for (const n of legacy) {
              if (n && String(nodeIdOf(n)) === String(wid)) {
                const t = extractText(n);
                if (t) return t;
              }
            }
          }
          return "";
        }
        return "";
      }
      // Last-resort fallback: read the visible message text out of the DOM
      // next to our own action button. The ref sits on our own .dsh-tts-mini
      // div whose parent is just the actions row (empty once our buttons are
      // stripped), so climb several ancestors: the first ancestor carrying
      // substantial text after stripping chrome is the message bubble. Never
      // matches on data-* attributes alone, so host DOM renames cannot break
      // it again.
      const DOM_CHROME_SEL =
        "button,input,textarea,select,script,style," +
        ".dsh-tts-mini,.dsh-tts-action,.dsh-tts-sel-wrap";

      // Stripped text per ancestor level, from the innermost ancestor up.
      function domLevelsFor(el) {
        const out = [];
        try {
          if (!el) return out;
          let cur = null;
          try {
            cur = el.parentElement || null;
          } catch (e) { cur = null; }
          for (let depth = 0; depth < 7 && cur; depth++) {
            let t = "";
            let hadTable = false;
            try {
              const clone = cur.cloneNode(true);
              let kill = [];
              try {
                kill = clone.querySelectorAll
                  ? clone.querySelectorAll(DOM_CHROME_SEL)
                  : [];
              } catch (e) { kill = []; }
              for (const b of kill) {
                try { b.remove(); } catch (e) {}
              }
              const tables = clone.querySelectorAll?.("table") || [];
              hadTable = tables.length > 0;
              for (const table of tables) table.replaceWith("\n");
              for (const block of clone.querySelectorAll?.("pre") || []) block.replaceWith("\n");
              // Without the source Markdown, literal brackets and controls cannot be distinguished.
              t = literalSpeech(clone.innerText || clone.textContent || "").trim();
            } catch (e) { t = ""; }
            out.push({ depth: depth, len: t.length, preview: t.slice(0, 60), text: t, hadTable });
            try {
              cur = cur.parentElement || null;
            } catch (e) { cur = null; }
          }
        } catch (e) {}
        return out;
      }
      function domTextForEl(el) {
        try {
          const levels = domLevelsFor(el);
          // Tier 1: the message bubble is the nearest ancestor holding a
          // real sentence; timestamps/crumbs on the actions row stay below it.
          for (const l of levels) {
            if (l.hadTable || l.text.replace(/[\s\u200b]+/g, "").length >= 20) {
              return l.text.length > 20000 ? l.text.slice(0, 20000) : l.text;
            }
          }
          // Tier 2: short message — longest text among the nearest levels.
          let best = null;
          for (const l of levels) {
            if (l.depth > 3) break;
            if (l.text.replace(/[\s\u200b]+/g, "").length >= 2 &&
                (!best || l.text.length > best.text.length)) best = l;
          }
          if (best) return best.text;
          return "";
        } catch (e) { return ""; }
      }
      function clearSpeaking(token) {
        if (token === shared.speakToken) {
          shared.speaking = false;
          shared.currentText = null;
          shared.speakSource = null;
          shared.readSessionId = null;
          shared.chunkProgress = null;
          shared.readingIndex = null;
          shared.currentJobId = null;
          shared.paused = false;
          shared.rate = 1;
          notify();
        }
      }

      // Orphan sweep: a previous <audio> that still holds OUR audio but is
      // neither the managed player nor the spare (e.g. the host remounted
      // the overlay mid-read, moving the ref to a fresh element and leaving
      // the old one sounding). stopSpeaking()'s pause above cannot reach it,
      // so it would keep playing under the new utterance — the residual
      // one-off overlap on long reads. Only elements whose current src is our
      // own /dsh-tts-audio/ URL are touched; host/page audio is never paused.
      function sweepOrphanTtsAudio() {
        let els = null;
        try {
          if (typeof document === "undefined" || !document.querySelectorAll) return;
          els = document.querySelectorAll("audio");
        } catch (e) { return; }
        for (const a of els) {
          try {
            if (!a || a === shared.audioEl || a === shared.spareAudioEl) continue;
            const src = a.currentSrc || a.getAttribute("src") || "";
            if (src && src.indexOf("/dsh-tts-audio/") >= 0) {
              try { a.pause(); } catch (e) {}
              try { a.removeAttribute("src"); } catch (e) {}
              try { a.load(); } catch (e) {}
            }
          } catch (e) {}
        }
      }

      function stopSpeaking() {
        shared.speakToken += 1;
        shared.speakController?.abort();
        shared.speakController = null;
        // Playback generation: every stop/speak bumps playSeq; all audio
        // callbacks (onended/onerror/onended-of-chunks) must match the current
        // generation or drop silently. This kills the "two audios overlap"
        // race where an in-flight play() promise outlives pause()+src-swap.
        shared.playSeq = (shared.playSeq || 0) + 1;
        shared.speaking = false;
        shared.currentText = null;
        shared.speakSource = null;
        shared.readSessionId = null;
        shared.chunkProgress = null;
        shared.readingIndex = null;
        shared.paused = false;
        shared.rate = 1;
        const el = shared.audioEl;
        if (el) {
          try {
            el.pause();
          } catch (e) {}
          try {
            el.removeAttribute("src");
          } catch (e) {}
          // load() after src removal aborts the in-flight decode/fetch that
          // pause() alone cannot stop (the overlap-race root cause).
          try {
            el.load();
          } catch (e) {}
        }
        const el2 = shared.spareAudioEl;
        if (el2) {
          try {
            el2.pause();
          } catch (e) {}
          try {
            el2.removeAttribute("src");
          } catch (e) {}
          try {
            el2.load();
          } catch (e) {}
        }
        // The stopped chain releases its own spare in finally, up to 150 ms
        // later. Drop the shared handle now so togglePause doesn't treat the
        // next read as a fallback chunk chain in that window.
        shared.spareAudioEl = null;
        // Sweep remount-orphaned <audio> elements holding our audio (see
        // above): the managed pause cannot reach them. Covers every stop
        // path (button toggle, auto-read off, Esc/S shortcut, new utterance).
        sweepOrphanTtsAudio();
        if (shared.waCleanup) {
          try {
            shared.waCleanup();
          } catch (e) {}
          shared.waCleanup = null;
        }
        shared.waRetime = null;
        shared.chunkPlayback = null;
        // Suspend the shared Web Audio clock too: scheduled-but-unplayed
        // sources are silenced immediately even if a stale cleanup missed them.
        // The next playChunks resumes it on demand.
        if (shared.audioCtx) {
          try {
            if (shared.audioCtx.state === "running") shared.audioCtx.suspend();
          } catch (e) {}
        }
        // Eagerly cancel the chunked job so the provider
        // stops scheduling new chunks and the Host releases the job promptly
        // (no waiting for the lazy GC). Best-effort, fire-and-forget.
        const job = shared.currentJobId;
        shared.currentJobId = null;
        cancelChunkJob(job);
        notify();
      }

      function cancelChunkJob(job) {
        if (!job) return;
        fetch("/dsh-tts-api/chunk-next?job=" + encodeURIComponent(job) + "&cancel=1", {
          method: "POST", keepalive: true,
        }).catch(() => {});
      }

      function stopIfSource(source) {
        if (shared.speakSource === source) stopSpeaking();
      }

      // Edge TTS 端点移除音色（1007）时自愈：prune 掉该音色并回退默认，
      // 让用户下次不再选到已失效音色（比反复报错更有用）。只有 Edge 模式适用。
      function pruneRemovedVoice(errorText) {
        const voice = shared.voice;
        const text = String(errorText || "");
        if (!voice || shared.provider !== "edge-tts") return false;
        if (!/1007|unsupported\s+voice|not\s+support/i.test(text)) return false;
        shared.removedVoices.add(voice);
        shared.voice = "zh-CN-XiaoxuanNeural";
        notify();
        return true;
      }

      // ---------- mini player: pause/resume + speed ----------
      const SPEEDS = [1, 1.25, 1.5];
      function formatRate(r) {
        return r === 1 ? "1x" : r + "x";
      }
      function applySpeedToEl() {
        const el = shared.audioEl;
        if (el) {
          try {
            el.playbackRate = shared.rate;
            const el2 = shared.spareAudioEl;
            if (el2) el2.playbackRate = shared.rate;
          } catch (e) {}
        }
      }
      function togglePause() {
        shared.paused = !shared.paused;
        if (shared.waCleanup) {
          // Web Audio chunked path: suspend/resume the shared context (gapless-safe)
          const ctx = shared.audioCtx;
          if (ctx) {
            if (shared.paused) {
              try { ctx.suspend(); } catch (e) {}
            } else {
              try { ctx.resume(); } catch (e) {}
            }
          }
        } else if (shared.spareAudioEl) {
          // Between chunks there is nothing to resume. The next playOne
          // observes shared.paused when its URL arrives.
          if (shared.paused) shared.chunkPlayback?.pause();
          else shared.chunkPlayback?.resume();
        } else {
          const el = shared.audioEl;
          if (el) {
            if (shared.paused) {
              try { el.pause(); } catch (e) {}
            } else {
              try { el.play().catch(() => {}); } catch (e) {}
            }
          }
        }
        notify();
      }
      function cycleSpeed() {
        const i = SPEEDS.indexOf(shared.rate);
        shared.rate = SPEEDS[(i < 0 ? 0 : i + 1) % SPEEDS.length];
        applySpeedToEl();
        if (shared.waRetime) shared.waRetime();
        notify();
      }

      async function rpcSpeak(text, voice, provider, opts) {
        // A settings preview can request fresh audio after a configuration change.
        const useProvider = provider || shared.provider;
        const payload = { text, voice, provider: useProvider };
        if (opts && opts.fresh) payload.fresh = true;
        const pct = v =>
          v === 0 ? "default" : (v > 0 ? "+" : "") + v + "%";
        if (useProvider === "elevenlabs") {
          payload.voice = shared.elevenlabs.voice.trim();
          payload.custom = { ...shared.elevenlabs };
        } else if (useProvider === "fish-audio") {
          payload.voice = shared.fishAudio.voice;
          payload.custom = { ...shared.fishAudio };
        } else if (useProvider === "breeze-tts2") {
          payload.voice = "";
          const { mode, instruction, reference, style } = shared.breeze;
          payload.custom = mode === "clone" ? { mode, reference, instruction: style } : { mode, instruction };
        } else if (useProvider === "minimax") {
          payload.voice = shared.minimax.voice.trim();
          payload.custom = { ...shared.minimax, voice: payload.voice };
        } else if (useProvider === "volcengine") {
          payload.custom = { ...shared.volcengine, prompt: opts?.volcenginePrompt === true };
          payload.voice = "";
        } else {
          payload.prosody = {
            rate: pct(shared.prosody.baseRate),
            pitch: pct(shared.prosody.basePitch),
            volume: pct(shared.prosody.baseVolume),
          };
        }
        // Edge-only backstop: the Host caps an Edge synthesis at 45s, so abort
        // above that instead of hanging forever on a blackholed endpoint.
        // Other providers can legitimately take minutes on first model load.
        const ctrl = new AbortController();
        shared.speakController = ctrl;
        const timeout = useProvider === "edge-tts" ? AbortSignal.timeout(55000) : null;
        const signal = timeout ? AbortSignal.any([ctrl.signal, timeout]) : ctrl.signal;
        try {
          signal.throwIfAborted();
          const response = await fetch("/dsh-tts-api/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal,
          });
          return await response.json();
        } catch (e) {
          if (timeout?.aborted && !ctrl.signal.aborted) {
            throw new LocalizedError(t("err.synthTimeout"));
          }
          throw e;
        } finally {
          if (shared.speakController === ctrl) shared.speakController = null;
        }
      }

      async function fetchNextChunk(jobId, token) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 200000);
        try {
          const r = await fetch(
            "/dsh-tts-api/chunk-next?job=" + encodeURIComponent(jobId),
            { method: "POST", signal: ctrl.signal },
          );
          const result = await r.json().catch(() => null);
          return r.ok && result ? result : { error: true, i18n: result?.i18n };
        } catch (e) {
          return { error: true };
        } finally {
          clearTimeout(timer);
        }
      }

      // Web Audio chunk player: decodes each chunk into an AudioBuffer and
      // schedules the sources back-to-back on the sample clock
      // (start(prevEnd) — sample-accurate, gapless by construction). The server
      // already trims per-chunk edge silence; decoding stays 2 buffers ahead so
      // the chain never falls behind.
      async function playChunks(jobId, initialUrls, total, token, onError) {
        // Capture the generation SYNCHRONOUSLY at entry: anything below may
        // await (ctx.resume), during which stopSpeaking()+speakText can bump
        // playSeq. Capturing after the await would adopt the NEW utterance's
        // generation and blind the seq guard below (stale chain overlapping
        // the fresh one on long chunked reads).
        const mySeq = shared.playSeq || 0;
        const stale = () => token !== shared.speakToken || shared.playSeq !== mySeq;
        const AC = window.AudioContext || window.webkitAudioContext;
        // AudioBufferSourceNode.playbackRate is varispeed (pitch follows
        // speed). <audio> keeps pitch, so reads that start above 1x use it.
        if (!AC || (shared.rate || 1) !== 1) return playChunksAudio(jobId, initialUrls, total, token, onError);
        if (stale()) return;
        let ctx = shared.audioCtx;
        if (!ctx) {
          try {
            ctx = shared.audioCtx = new AC();
          } catch (e) {
            return playChunksAudio(jobId, initialUrls, total, token, onError);
          }
        }
        if (stale()) return;
        // Resume unconditionally, not only when state already reads
        // "suspended": an idle-release suspend() may still be in flight, in
        // which case state is still "running" and skipping the resume would let
        // that pending suspend settle *after* scheduling — freezing
        // ctx.currentTime and silencing the entire read. Awaiting resume()
        // queues this chain last, so the clock ends up running either way.
        try {
          await ctx.resume();
        } catch (e) { /* keep going; start() clamps to currentTime */ }
        // A stop/start during the resume await leaves this chain stale:
        // return WITHOUT touching the context or shared handles — the fresh
        // chain owns them now (resuming/suspending here would flip the new
        // utterance's clock).
        if (stale()) return;
        // Indexed queue: slots are filled BY CHUNK INDEX so out-of-order
        // fetch resolutions can never reorder playback. The Host converts
        // chunks serially (job.tail), but network resolve order is not
        // guaranteed — push-on-resolve used to scramble the order.
        const queue = new Array(total);
        for (let i = 0; i < initialUrls.length && i < total; i++) queue[i] = initialUrls[i];
        let cursor = 0;       // next queue index to decode (strictly in order)
        let fetched = initialUrls.length; // next chunk index to request
        let completed = false; // host reported no more chunks
        let inFlight = null;
        let nextStart = ctx.currentTime + 0.05; // schedule cursor (sample clock)
        let decoded = 0;      // sources scheduled
        let played = 0;       // sources that ended
        let finished = false;
        const sources = new Set();
        let master = null;
        try {
          master = ctx.createGain();
          master.connect(ctx.destination);
        } catch (e) {
          return playChunksAudio(jobId, initialUrls, total, token, onError);
        }
        const setProgress = index => {
          shared.chunkProgress = { index: Math.min(index, total), total };
          shared.readingIndex = Math.min(index, total);
          notify();
        };
        const requestNext = () => {
          if (completed || inFlight || fetched >= total) return;
          const want = fetched++;
          inFlight = fetchNextChunk(jobId, token)
            .then(r => {
              inFlight = null;
              if (token !== shared.speakToken || shared.playSeq !== mySeq) return;
              if (r && r.url) queue[want] = r.url;
              else if (r && r.skipped) {
                // Host skipped a bad chunk after retry: mark the slot as
                // intentionally empty (not missing) so playback continues in
                // order; surface a non-fatal toast with the segment number.
                queue[want] = false;
                if (typeof onError === "function") onError(t("err.chunkSkip") + " (" + r.skipped + "/" + total + ")");
              }
              else if (r && r.error) {
                completed = true;
                if (typeof onError === "function") onError(hostErrText(r, t("host.chunkFail")));
              } else {
                completed = true;
                // Silent early end (GC'd/unknown job, cancelled Host job):
                // without this the player spins on "synthesizing…" forever
                // with no trace. Only fires when indices never arrived — a
                // clean drain has every queue slot filled.
                let served = 0;
                for (let i = 0; i < total; i++) if (queue[i] !== undefined) served++;
                if (served < total) {
                  if (typeof onError === "function") onError(t("err.chunkFail") + " (" + served + "/" + total + ")");
                }
              }
            })
            .catch(() => {
              inFlight = null;
              completed = true;
            });
        };
        const decode = async url => {
          const r = await fetch(url);
          if (!r.ok) throw new Error("HTTP " + r.status);
          return await ctx.decodeAudioData(await r.arrayBuffer());
        };
        // Scheduled sources in play order, so a speed change can retime them.
        const entries = [];
        let decodeErrShown = false;
        const startSource = (buf, at, rate) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          // playbackRate here is varispeed. Reads that start above 1x take
          // the <audio> path instead; this only applies to a change mid-read.
          src.playbackRate.value = rate;
          src.connect(master);
          src.start(at);
          const entry = { src, buf, start: at, rate };
          entries.push(entry);
          sources.add(src);
          src.onended = () => {
            sources.delete(src);
            const i = entries.indexOf(entry);
            if (i >= 0) entries.splice(i, 1);
            if (finished || stale()) return;
            played++;
            setProgress(played + 1);
            if (played >= total) finish();
          };
          return at + buf.duration / rate; // wall-clock-consistent
        };
        const schedule = buf => {
          // Starvation clamp: when synthesis runs slower than playback,
          // nextStart falls behind the sample clock. start() with a past time
          // plays immediately but the bookkeeping would still advance from
          // the past time, overlapping the next chunk. Clamp to now: a
          // starved chunk becomes a tiny gap instead of an overlap.
          const start = Math.max(nextStart, ctx.currentTime + 0.02);
          nextStart = startSource(buf, start, shared.rate || 1);
          decoded++;
        };
        // Speed change mid-read: apply it to the playing source now and
        // re-queue the sources that have not started yet at the new rate.
        const retime = () => {
          if (finished || stale()) return;
          const rate = shared.rate || 1;
          const now = ctx.currentTime;
          let at = now + 0.02;
          for (const entry of entries.slice()) {
            if (entry.rate === rate && entry.start >= at) {
              at = entry.start + entry.buf.duration / rate;
              continue;
            }
            if (entry.start <= now) {
              const pos = Math.min(entry.buf.duration, (now - entry.start) * entry.rate);
              try { entry.src.playbackRate.value = rate; } catch (e) {}
              entry.start = now - pos / rate;
              entry.rate = rate;
              at = now + (entry.buf.duration - pos) / rate;
              continue;
            }
            entry.src.onended = null;
            try { entry.src.stop(); } catch (e) {}
            try { entry.src.disconnect(); } catch (e) {}
            sources.delete(entry.src);
            entries.splice(entries.indexOf(entry), 1);
            at = startSource(entry.buf, at, rate);
          }
          nextStart = at;
        };
        const cleanup = () => {
          for (const s of sources) {
            try {
              s.stop();
            } catch (e) {}
          }
          sources.clear();
          try {
            master.disconnect();
          } catch (e) {}
        };
        const stopChain = () => {
          if (finished) return;
          finished = true;
          if (shared.waCleanup === stopChain) shared.waCleanup = null;
          if (shared.waRetime === retime) shared.waRetime = null;
          cleanup();
        };
        const finish = () => {
          if (finished) return;
          stopChain();
          if (!stale()) {
            clearSpeaking(token);
            suspendIdleAudioContext();
          }
        };
        if (stale()) {
          stopChain();
          return;
        }
        shared.waCleanup = stopChain;
        shared.waRetime = retime;
        try {
          setProgress(1);
          while (token === shared.speakToken && shared.playSeq === mySeq && !finished) {
            if (total - cursor >= 2) requestNext(); // top up URL queue
            if (cursor < total && queue[cursor] !== undefined && decoded - played < 2) {
              if (queue[cursor] === false) {
                // skipped chunk (Host retry exhausted): count it as played so
                // the chain advances without a gap in progress numbering.
                cursor++;
                decoded++;
                played++;
                setProgress(cursor + 1 > total ? total : cursor + 1);
                if (played >= total) finish();
                continue;
              }
              const url = queue[cursor++];
              try {
                const buf = await decode(url);
                if (token !== shared.speakToken || shared.playSeq !== mySeq) break;
                schedule(buf);
              } catch (e) {
                if (token !== shared.speakToken || shared.playSeq !== mySeq) break;
                // Skip this chunk like a host-skipped one so chunks already
                // scheduled keep playing.
                if (!decodeErrShown && typeof onError === "function")
                  onError(t("err.audioDecode"));
                decodeErrShown = true;
                decoded++;
                played++;
                if (played >= total) finish();
              }
              continue;
            }
            requestNext();
            if (completed && cursor < total && queue[cursor] === undefined && played === decoded) break;
            // Watchdog: next chunk still missing while audio is in flight
            // (played < decoded) -> show "synthesizing…" instead of going
            // silent. Text-only: playback rate is never touched (varispeed
            // would deepen the timbre).
            if (!finished && played < decoded && cursor < total && queue[cursor] === undefined && !completed) {
              shared.stalling = true;
              notify();
            } else if (shared.stalling) {
              shared.stalling = false;
              notify();
            }
            await new Promise(r => setTimeout(r, 200));
          }
        } finally {
          if (!stale()) shared.stalling = false;
          finish();
        }
      }

      // Fallback chunk player (no Web Audio): two <audio> elements ping-pong;
      // the next chunk's data preloads during the current chunk's playback.
      async function playChunksAudio(jobId, initialUrls, total, token, onError) {
        const mySeq = shared.playSeq || 0;
        let playErrShown = false;
        // Stale entry (a stop/start raced the async fallback hop from
        // playChunks): never append an orphan <audio> to the DOM nor claim
        // the shared spare for a dead chain.
        if (token !== shared.speakToken || shared.playSeq !== mySeq) return;
        const elA = shared.audioEl;
        const elB = document.createElement("audio");
        elB.preload = "auto";
        elB.style.display = "none";
        document.body.appendChild(elB);
        shared.spareAudioEl = elB;
        // Indexed queue (same ordering guarantee as the Web Audio path).
        const queue = new Array(total);
        for (let i = 0; i < initialUrls.length && i < total; i++) queue[i] = initialUrls[i];
        let cursor = 0;
        let fetched = initialUrls.length;
        let completed = false; // host reported no more chunks
        let inFlight = null;
        let cur = elA;
        let spare = elB;
        const setProgress = index => {
          shared.chunkProgress = { index, total };
          shared.readingIndex = index;
          notify();
        };
        const requestNext = () => {
          if (completed || inFlight || fetched >= total) return;
          const want = fetched++;
          inFlight = fetchNextChunk(jobId, token)
            .then(r => {
              inFlight = null;
              if (token !== shared.speakToken || shared.playSeq !== mySeq) return;
              if (r && r.url) queue[want] = r.url;
              else if (r && r.skipped) {
                // Host skipped a bad chunk after retry: mark the slot as
                // intentionally empty (not missing) so playback continues in
                // order; surface a non-fatal toast with the segment number.
                queue[want] = false;
                if (typeof onError === "function") onError(t("err.chunkSkip") + " (" + r.skipped + "/" + total + ")");
              }
              else if (r && r.error) {
                completed = true;
                if (typeof onError === "function") onError(hostErrText(r, t("host.chunkFail")));
              } else {
                completed = true;
                // Silent early end (GC'd/unknown job, cancelled Host job):
                // without this the player spins on "synthesizing…" forever
                // with no trace. Only fires when indices never arrived — a
                // clean drain has every queue slot filled.
                let served = 0;
                for (let i = 0; i < total; i++) if (queue[i] !== undefined) served++;
                if (served < total) {
                  if (typeof onError === "function") onError(t("err.chunkFail") + " (" + served + "/" + total + ")");
                }
              }
            })
            .catch(() => {
              inFlight = null;
              completed = true;
            });
        };
        const playOne = (url, index) =>
          new Promise(resolve => {
            if (token !== shared.speakToken) return resolve();
            setProgress(index);
            const el = cur;
            const stale = () => token !== shared.speakToken || shared.playSeq !== mySeq;
            let done = false;
            let attempt = 0;
            const fin = () => {
              if (done) return;
              done = true;
              // A newer read can already own the same managed element.
              if (el.onended === fin) el.onended = null;
              if (el.onerror === failed) el.onerror = null;
              if (shared.chunkPlayback === controls) shared.chunkPlayback = null;
              clearInterval(cancelCheck);
              resolve();
            };
            const failed = () => {
              if (done) return;
              fin();
              // Blocked autoplay fails every chunk in turn: toast once per read.
              if (!stale() && !playErrShown && typeof onError === "function") {
                playErrShown = true;
                onError(t("err.chunkSkip"));
              }
            };
            const controls = {
              pause() {
                // pause() rejects a pending play(). Invalidate that attempt
                // even if the user resumes before the rejection is delivered.
                attempt++;
                try { el.pause(); } catch (e) {}
              },
              resume() {
                if (done || stale()) return;
                const id = ++attempt;
                try {
                  el.play().catch(() => { if (id === attempt) failed(); });
                } catch (e) { failed(); }
              },
            };
            el.onended = fin;
            el.onerror = failed;
            // A stopped element never emits ended.
            const cancelCheck = setInterval(() => { if (stale()) fin(); }, 150);
            if (el.getAttribute("src") !== url) {
              el.src = url;
              el.load();
            }
            try { el.playbackRate = shared.rate || 1; } catch (e) {}
            shared.chunkPlayback = controls;
            if (!shared.paused) controls.resume();
          });
        try {
          while (token === shared.speakToken && shared.playSeq === mySeq) {
            if (total - cursor >= 2) requestNext(); // top up while comfortably buffered
            if (cursor < total && queue[cursor] !== undefined) {
              if (queue[cursor] === false) {
                // skipped chunk: advance silently (toast already shown at fetch)
                cursor++;
                setProgress(Math.min(cursor + 1, total));
                continue;
              }
              const url = queue[cursor];
              const after = queue[cursor + 1];
              // preload the NEXT chunk's audio into the spare element while the
              // current chunk plays (full chunk-duration of lead time)
              if (after && spare.getAttribute("src") !== after) {
                spare.src = after;
                spare.load();
                try { spare.playbackRate = shared.rate || 1; } catch (e) {}
              }
              await playOne(url, cursor + 1);
              // swap: the buffered spare becomes the player; the just-finished
              // element becomes the next preload target
              const t = cur;
              cur = spare;
              spare = t;
              cursor++;
              continue;
            }
            requestNext();
            if (!inFlight) break; // nothing buffered, nothing coming
            await new Promise(r => setTimeout(r, 200));
          }
        } finally {
          const chainAlive = token === shared.speakToken && shared.playSeq === mySeq;
          // cur/spare have already swapped. Release the managed element
          // explicitly before notifying listeners that may start a new read.
          if (chainAlive) {
            try { elA.pause(); } catch (e) {}
            try { elA.removeAttribute("src"); } catch (e) {}
            try { elA.load(); } catch (e) {}
          }
          try { elB.pause(); } catch (e) {}
          try { elB.removeAttribute("src"); } catch (e) {}
          try { elB.load(); } catch (e) {}
          try { if (elB.parentNode) document.body.removeChild(elB); } catch (e) {}
          // Only release the shared spare when it is still ours: an older
          // chain's finally must never null out a newer chain's spare (that
          // orphaned the fresh spare from stopSpeaking() and leaked audio).
          if (shared.spareAudioEl === elB) shared.spareAudioEl = null;
          if (chainAlive) clearSpeaking(token);
        }
      }

      async function speakText(rawText, source, onError, opts) {
        const trimmed = opts?.volcenginePrompt ? rawText.trim() : plainText(rawText, source === "voice-chat");
        if (!trimmed) return { ok: false, error: "empty text" };
        // The session this read belongs to (null = session-less read). The
        // guard refuses a read whose session was archived: its conversation is
        // gone from the workspace, so reading on speaks for text the user can
        // no longer see.
        const sessionId = (opts && opts.sessionId) || null;
        if (!canReadSession(sessionId)) {
          if (typeof onError === "function") onError(t("read.archivedSession"));
          return { ok: false, error: "archived session" };
        }
        if (shared.speaking && shared.currentText === trimmed) {
          stopSpeaking();
          return { ok: true, stopped: true };
        }
        stopSpeaking();
        const token = ++shared.speakToken;
        shared.speaking = true;
        shared.currentText = trimmed;
        shared.speakSource = source || "manual";
        shared.readSessionId = sessionId;
        // Seed progress for short reads that never enter the chunked queue.
        shared.chunkProgress = { index: 1, total: 1 };
        shared.readingIndex = 1;
        shared.chunkSpans = null; // exact block spans arrive with chunked jobs (P1-3)
        _ttsClearHighlight();
        shared.readingMsgEl = opts?.messageEl && typeof WeakRef === "function" ? new WeakRef(opts.messageEl) : null;
        notify();
        const provider = opts?.provider || shared.provider;
        const voice = opts?.voice || shared.voice;
        try {
          const result = await rpcSpeak(trimmed, voice, provider, {
            fresh: !!opts?.fresh,
            volcenginePrompt: opts?.volcenginePrompt,
          });
          if (token !== shared.speakToken) {
            cancelChunkJob(result?.jobId);
            return { ok: false, error: "interrupted" };
          }
          if (!result || result.error) {
            const errText = hostErrText(result, t("err.synthFailShort"));
            const pruned = pruneRemovedVoice(String(result?.error || ""));
            clearSpeaking(token);
            console.error("[tts] synthesize failed:", errText);
            if (pruned && typeof onError === "function")
              onError(t("voice.removed"));
            else if (typeof onError === "function") onError(errText);
            return { ok: false, error: errText };
          }
          const el = shared.audioEl;
          if (!el) {
            cancelChunkJob(result.jobId);
            clearSpeaking(token);
            return { ok: false, error: "audio unavailable" };
          }
          // Long read -> chunked progressive playback queue.
          if (Array.isArray(result.chunks) && result.chunks.length) {
            const total = result.total || result.chunks.length;
            shared.currentJobId = result.jobId || null;
            shared.chunkSpans = Array.isArray(result.spans) ? result.spans : null;
            shared.chunkProgress = { index: 1, total };
            notify();
            // Prewarm skips happened during /speak (not at /chunk-next time),
            // so the queue holes below would be walked over silently without
            // this: surface each one now like any on-demand skip.
            if (Array.isArray(result.skipped)) {
              for (const n of result.skipped) {
                if (typeof onError === "function") onError(t("err.chunkSkip") + " (" + n + "/" + total + ")");
              }
            }
            playChunks(result.jobId, result.chunks, total, token, onError);
            return { ok: true, chunked: true, total };
          }
          shared.currentJobId = null;
          // Generation-guarded callbacks: a stale onended/onerror from the
          // previous utterance must not touch the new playback state.
          const mySeq = shared.playSeq || 0;
          // Release the element the moment the read ends. A finished <audio>
          // that keeps its src holds a decoder and an audio stream open — the
          // exact residue that kept Windows from idling to sleep (#11). The
          // manual-stop path already did this in stopSpeaking().
          const releaseAudioEl = () => {
            try {
              el.pause();
            } catch (e) {}
            try {
              el.removeAttribute("src");
            } catch (e) {}
            try {
              el.load();
            } catch (e) {}
          };
          el.onended = () => {
            if (shared.playSeq !== mySeq) return;
            releaseAudioEl();
            clearSpeaking(token);
          };
          el.onerror = () => {
            if (shared.playSeq !== mySeq) return;
            releaseAudioEl();
            clearSpeaking(token);
            if (typeof onError === "function") onError(t("err.audioLoadRetry"));
          };
          el.src = result.url;
          try { el.playbackRate = shared.rate; } catch (e) {}
          try {
            await el.play();
          } catch (e) {
            clearSpeaking(token);
            console.error("[tts] play failed:", String(e));
            if (typeof onError === "function") onError(t("err.audioLoadRetry"));
            return { ok: false, error: t("err.audioLoadRetry") };
          }
          // A stop/start during the play() pending window leaves this
          // continuation stale: report interrupted so callers (preview state)
          // never treat an orphaned play as the active utterance's success.
          if (token !== shared.speakToken || shared.playSeq !== mySeq) {
            return { ok: false, error: "interrupted" };
          }
          return { ok: true, breezeToken: result.breezeToken };
        } catch (e) {
          if (token !== shared.speakToken) return { ok: false, error: "interrupted" };
          const errText2 = String((e && e.message) || e);
          console.error("[tts] rpc failed:", errText2);
          const pruned = pruneRemovedVoice(errText2);
          clearSpeaking(token);
          if (pruned && typeof onError === "function")
            onError(t("voice.removed"));
          const message = hostErrText(e, t("err.synthFailShort"));
          if (!pruned && typeof onError === "function") onError(message);
          return { ok: false, error: message };
        }
      }

      // ---------- icons ----------
      function SpeakerIcon({ size = 16 } = {}) {
        return react.createElement(
          "svg",
          {
            viewBox: "0 0 16 16",
            width: size,
            height: size,
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.05,
            "aria-hidden": true,
          },
          react.createElement("path", {
            d: "M2.5 6v4h2.5L8 12.5v-9L5 6H2.5z",
            strokeLinejoin: "round",
          }),
          react.createElement("path", { d: "M10 6.2a3 3 0 0 1 0 3.6" }),
          react.createElement("path", { d: "M11.4 4.6a5 5 0 0 1 0 6.8" }),
        );
      }
      function VoiceChatIcon(active, size = 16) {
        return react.createElement(
          "svg",
          {
            viewBox: "0 0 16 16",
            width: size,
            height: size,
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.5,
            strokeLinecap: "round",
            "aria-hidden": true,
          },
          react.createElement("path", { d: active ? "M4 4l8 8 M12 4l-8 8" : "M2 7v2 M5 4.5v7 M8 2v12 M11 4.5v7 M14 7v2" }),
        );
      }
      function EqualizerIcon() {
        return react.createElement(
          "span",
          { className: "dsh-tts-eq", "aria-hidden": true },
          react.createElement("span", { className: "dsh-tts-eq-bar" }),
          react.createElement("span", { className: "dsh-tts-eq-bar" }),
          react.createElement("span", { className: "dsh-tts-eq-bar" }),
        );
      }
      function PauseIcon() {
        return react.createElement(
          "svg",
          {
            viewBox: "0 0 16 16",
            width: 15,
            height: 15,
            fill: "currentColor",
            "aria-hidden": true,
          },
          react.createElement("rect", { x: 4.2, y: 3, width: 2.6, height: 10, rx: 1 }),
          react.createElement("rect", { x: 9.2, y: 3, width: 2.6, height: 10, rx: 1 }),
        );
      }
      function PlayIcon() {
        return react.createElement(
          "svg",
          {
            viewBox: "0 0 16 16",
            width: 15,
            height: 15,
            fill: "currentColor",
            "aria-hidden": true,
          },
          react.createElement("path", {
            d: "M5 3.4v9.2c0 .7.8 1.1 1.4.7l6.6-4.6c.5-.4.5-1.1 0-1.5L6.4 2.7c-.6-.4-1.4 0-1.4.7z",
          }),
        );
      }
      function SpinnerIcon() {
        return react.createElement("span", {
          className: "dsh-tts-spinner",
          "aria-hidden": true,
        });
      }

      // ---------- styles ----------
      const CSS =
        ".dsh-tts-toggle{width:28px;height:28px;flex:none;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:transparent;border:none;border-radius:999px;corner-shape:round;place-items:center;display:grid}" +
        ".dsh-tts-toggle:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}" +
        ".dsh-tts-toggle[data-active]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-auto-pill{box-sizing:border-box;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:none;border-radius:999px;corner-shape:round;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:pointer;flex:none;order:1;transition:background-color .12s ease}" +
        ".dsh-tts-auto-pill:hover{background:var(--dsw-alias-interactive-bg-hover)}" +
        ".dsh-tts-auto-pill[data-active]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-button-ghost-active-fill);box-shadow:inset 0 0 0 1px var(--dsw-alias-button-ghost-active-border)}" +
        ".dsh-tts-auto-label{font-size:12px;line-height:1}" +
        'button[data-dsh-tts-replaced-send]:disabled:not([data-sending]):not([aria-busy="true"]){display:none}' +
        ".dsh-tts-voice-send[data-active]{box-shadow:inset 0 0 0 2px currentColor}" +
        // Include the floating meter in the sticky composer's measured height.
        "[data-composer-card]:has(>.dsh-tts-voice-meter[data-floating]){--dsh-tts-voice-meter-size:44px;--dsh-tts-voice-meter-gap:10px}" +
        "[data-composer-card]:has(>.dsh-tts-voice-meter[data-floating]:not([data-hidden],[data-mini])){margin-block-start:calc(var(--dsh-tts-voice-meter-size) + var(--dsh-tts-voice-meter-gap))}" +
        ".dsh-tts-voice-meter[data-mini],[data-composer-card]:has(>.dsh-tts-voice-meter[data-floating][data-mini]){--dsh-tts-voice-meter-size:24px}" +
        ".dsh-tts-voice-meter{display:block;width:var(--dsh-tts-voice-meter-size,44px);height:var(--dsh-tts-voice-meter-size,44px);flex:none;pointer-events:none}" +
        ".dsh-tts-voice-meter[data-hidden]{display:none}" +
        ".dsh-tts-voice-meter[data-floating]{position:absolute;left:50%;bottom:calc(100% + var(--dsh-tts-voice-meter-gap,10px));transform:translateX(-50%);transform-origin:center;z-index:2;filter:drop-shadow(0 3px 6px #0002)}" +
        ".dsh-tts-voice-meter[data-floating][data-mini]{top:50%;bottom:auto;transform:translate(-50%,-50%);filter:none}" +
        "[data-composer-card]:has(>.dsh-tts-voice-meter[data-compact])>[data-input-scroll]{display:none}" +
        ".dsh-tts-voice-caption{display:flex;align-items:center;min-width:0;max-width:240px;font-size:13px;line-height:18px;color:var(--dsw-alias-label-primary);pointer-events:none}" +
        ".dsh-tts-voice-caption[data-floating]{position:absolute;left:calc(50% + var(--dsh-tts-voice-meter-size)/2 + 8px);right:0;bottom:calc(100% + var(--dsh-tts-voice-meter-gap));height:var(--dsh-tts-voice-meter-size);z-index:2}" +
        ".dsh-tts-voice-caption[data-floating][data-mini]{top:50%;bottom:auto;transform:translateY(-50%)}" +
        ".dsh-tts-voice-caption>span{display:grid;align-content:end;max-height:36px;overflow:hidden;overflow-wrap:anywhere;pointer-events:auto}" +
        ".dsh-tts-voice-caption[data-mini]>span{max-height:18px;pointer-events:none}" +
        ".dsh-tts-voice-meter-bar{transform-box:fill-box;transform-origin:center;transform:scaleY(.2);transition:transform 110ms ease-out}" +
        "@media(prefers-reduced-motion:no-preference){.dsh-tts-voice-meter-wave:not([data-audible]) .dsh-tts-voice-meter-bar{animation:dsh-tts-voice-idle 1.2s ease-in-out infinite}}" +
        "@keyframes dsh-tts-voice-idle{0%,100%{transform:scaleY(.2)}50%{transform:scaleY(.34)}}" +
        "@media(prefers-reduced-motion:reduce){.dsh-tts-voice-meter-bar{transition:none}}" +
        'div[class*="_tools"]>div[class*="_modes"]{order:2}' +
        'div[class*="_tools"]>.dsh-tts-toggle{order:1}' +
        ".dsh-tts-action{width:28px;height:28px;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:transparent;border:none;border-radius:999px;corner-shape:round;justify-content:center;align-items:center;padding:6px;display:inline-flex}" +
        ".dsh-tts-action>svg{flex:none}" +
        ".dsh-tts-reply-read:not(:hover):not([data-active])>svg{opacity:.88}" +
        ".dsh-tts-action:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}" +
        ".dsh-tts-action:disabled{cursor:default;opacity:.4}" +
        ".dsh-tts-action[data-active]{color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-mini{display:inline-flex;align-items:center;gap:2px}" +
        ".dsh-tts-mini .dsh-tts-action{width:26px;height:26px;padding:5px}" +
        ".dsh-tts-sel-wrap{position:fixed;z-index:1200;transform:translateX(-50%)}" +
        ".dsh-tts-sel-btn{height:26px;padding:0 11px;border:none;border-radius:999px;corner-shape:round;background:var(--dsw-alias-interactive-bg-primary);color:var(--dsw-alias-label-inverse);font-size:12px;font-family:inherit;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.3);white-space:nowrap}" +
        ".dsh-tts-sel-btn:hover{opacity:.9}" +
        ".dsh-tts-speed-label{font-size:11px;font-weight:600;line-height:1;min-width:22px;text-align:center}" +
        ".dsh-tts-chunk-pill{font-size:11px;line-height:1;color:var(--dsw-alias-label-tertiary);padding:0 2px;white-space:nowrap;font-variant-numeric:tabular-nums}" +
        "[data-tts-tip]{position:relative}" +
        "[data-tts-tip]:hover::after{content:attr(data-tts-tip);position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:6px;padding:4px 8px;font-size:12px;line-height:14px;z-index:300;box-shadow:0 2px 8px rgba(0,0,0,.25);pointer-events:none}" +
        "[data-tts-tip]:hover::before{content:\"\";position:absolute;bottom:calc(100% + 2px);left:50%;transform:translateX(-50%);border:5px solid transparent;border-top-color:var(--dsw-alias-border-l2);z-index:300;pointer-events:none}" +
        ".dsh-tts-eq{width:16px;height:16px;display:inline-flex;align-items:center;justify-content:center;gap:2px}" +
        ".dsh-tts-eq-bar{width:2.5px;border-radius:1px;background:currentColor;height:6px;animation:dsh-tts-eq-bounce .9s ease-in-out infinite}" +
        ".dsh-tts-eq-bar:nth-child(1){animation-delay:0s}" +
        ".dsh-tts-eq-bar:nth-child(2){animation-delay:.15s}" +
        ".dsh-tts-eq-bar:nth-child(3){animation-delay:.3s}" +
        "@keyframes dsh-tts-eq-bounce{0%,100%{height:5px}50%{height:13px}}" +
        ".dsh-tts-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:3000;display:flex;align-items:center;gap:10px;width:max-content;max-width:min(640px,calc(100vw - 48px));padding:12px 16px;border-radius:var(--dsw-radius-lg);font-size:14px;line-height:22px;color:var(--dsw-alias-toast-label);background:var(--dsw-alias-toast-bg);border:0;box-shadow:var(--dsw-shadow-lv3);pointer-events:auto;animation:dsh-tts-toast-in .16s ease-out}" +
        // the shell toast draws no border, so state rides a leading dot instead of a stroke
        '.dsh-tts-toast::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;corner-shape:round;background:currentColor;opacity:.85}' +
        ".dsh-tts-toast-ok::before{background:var(--dsw-alias-state-success-primary,#22c55e);opacity:1}" +
        ".dsh-tts-toast-error::before{background:var(--dsw-alias-state-error-primary,#ec1313);opacity:1}" +
        ".dsh-tts-toast-warn::before{background:var(--dsw-alias-state-warn-primary,#f59e0b);opacity:1}" +
        ".dsh-tts-toast-text{flex:1;min-width:0;white-space:pre-line;color:var(--dsw-alias-toast-label)}" +
        ".dsh-tts-toast-action{flex:none;padding:0;border:0;background:none;color:var(--dsw-static-deepseek-400);font:inherit;cursor:pointer;white-space:nowrap;margin-inline:3px}" +
        ".dsh-tts-toast-action:hover{opacity:.88}" +
        ".dsh-tts-toast-close{flex:none;box-sizing:border-box;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-toast-label);opacity:.7;cursor:pointer;font-size:13px;line-height:1}" +
        ".dsh-tts-toast-close:hover{opacity:1;background:rgba(255,255,255,.12)}" +
        // shell.overlay sits at z-index 20, below the settings Modal (1000), so a toast
        // raised from inside a dialog was painted under it. Lift the overlay layer only
        // while a toast is mounted, so nothing else in that layer changes order.
        '[class*="overlayLayer"]:has(>.dsh-tts-toast),[class*="overlayLayer"]:has(.dsh-tts-toast){z-index:1100}' +
        "@keyframes dsh-tts-toast-in{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}" +
        // Copied verbatim from primitives/lib/Switch.module.css. Not a re-draw
        // from screenshots: box-sizing MUST be border-box here because the
        // plugin's own rules are content-box, and with content-box the 2px
        // padding inflates the track to 40x24 — the radius then reads as 12
        // instead of 10 and the thumb sits 2px off centre. corner-shape:round
        // opts the capsule and the circular thumb out of the shell's global
        // superellipse, without it a 999px radius renders as a squircle.
        ".dsh-tts-switch{box-sizing:border-box;position:relative;flex:0 0 auto;margin-left:auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer}" +
        ".dsh-tts-switch[aria-checked=true]{background:var(--dsw-alias-brand-primary)}" +
        ".dsh-tts-switch:disabled{cursor:default;opacity:.5}" +
        ".dsh-tts-switch:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}" +
        ".dsh-tts-switch-thumb{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-label-primary-foreground);transition:transform 120ms ease}" +
        ".dsh-tts-switch[aria-checked=false] .dsh-tts-switch-thumb{background:var(--dsw-alias-switch-thumb)}" +
        ".dsh-tts-switch[aria-checked=true] .dsh-tts-switch-thumb{transform:translateX(16px)}" +
        // label + hint on the left, switch pinned right — same rhythm as a
        // shell settings row, without the surrounding card
        ".dsh-tts-switch-row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:2px 0}" +
        ".dsh-tts-switch-row-text{min-width:0}" +
        ".dsh-tts-switch-row-label{font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);min-width:0}" +
        ".dsh-tts-switch-row-desc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);margin-top:2px}" +
        ".dsh-tts-settings{display:flex;flex-direction:column;gap:28px;position:relative;width:100%;min-width:0;padding:8px 0;color:var(--dsw-alias-label-primary);container-type:inline-size}" +
        ".dsh-tts-settings-group{display:flex;flex-direction:column;gap:10px;min-width:0}" +
        ".dsh-tts-settings-title{margin:0 0 -4px;font-size:18px;line-height:28px;font-weight:500}" +
        ".dsh-tts-settings-group-title{margin:0;font-size:13px;line-height:22px;font-weight:500}" +
        ".dsh-tts-module-title{font-size:14px;line-height:22px}" +
        ".dsh-tts-settings-card{min-width:0;padding:0 16px;border:0.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}" +
        ".dsh-tts-settings-card>.dsh-tts-module:last-child{border-bottom:none}" +
        ".dsh-tts-module{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2)}" +
        ".dsh-tts-module:last-child{border-bottom:none}" +
        ".dsh-tts-module-stack{flex-direction:column;align-items:stretch;gap:0}" +
        ".dsh-tts-breeze-tabs{display:flex;justify-content:center;margin:16px 0 12px;padding-top:16px;border-top:0.5px solid var(--dsw-alias-border-l2)}" +
        ".dsh-tts-voice-tabs{display:flex;gap:2px;padding:4px;background:var(--dsw-alias-interactive-bg-hover);border-radius:var(--dsw-radius-md)}" +
        ".dsh-tts-voice-tabs button{flex:1;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;padding:0 16px;height:28px;cursor:pointer}" +
        ".dsh-tts-voice-tabs button[aria-selected=true]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-soft)}" +
        ".dsh-tts-breeze-line{display:flex;flex:1;min-width:0;align-items:center;gap:8px;flex-wrap:wrap}" +
        ".dsh-tts-breeze-line>div:first-child{flex:1 1 148px;min-width:0;width:auto}" +
        ".dsh-tts-breeze-port{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:13px}" +
        ".dsh-tts-breeze-port>span{display:flex;width:80px;flex:none;min-width:0}.dsh-tts-breeze-line>.dsh-tts-dd{max-width:none}" +
        ".dsh-tts-breeze-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}" +
        ".dsh-tts-breeze-status:before{content:'';width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}" +
        ".dsh-tts-breeze-status[data-online=true]:before{background:var(--dsw-alias-state-success,#36a478)}" +
        ".dsh-tts-breeze-status code{font-size:12px;color:var(--dsw-alias-label-tertiary)}" +
        ".dsh-tts-breeze-panel .dsh-tts-form-row:has(textarea){align-items:flex-start}" +
        ".dsh-tts-breeze-panel textarea.dsh-tts-form-input.dsh-tts-breeze-description{height:auto;resize:none;padding:6px 10px;overflow-y:auto}" +
        ".dsh-tts-module-info{flex:1;min-width:0}" +
        ".dsh-tts-module-title{color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-module-stack>.dsh-tts-module-info{margin-bottom:8px}" +
        ".dsh-tts-module-stack>.dsh-tts-module-info>.dsh-tts-module-title{font-weight:500}" +
        ".dsh-tts-module-desc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);margin-top:4px;overflow-wrap:anywhere}" +
        // ---- design tokens: mirror the shell's Input.module.css / Menu.module.css
        // verbatim. 32px height, radius-md (12px), half-pixel border-l4, layer-1
        // fill — the earlier 30px / 8px / 1px / layer-3 version was eyeballed from
        // screenshots and read as a different product next to real shell fields.
        ".dsh-tts-ctl{box-sizing:border-box;height:32px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:14px;line-height:22px;transition:border-color .15s ease}" +
        ".dsh-tts-ctl:focus{outline:none;border-color:var(--dsw-alias-state-business-primary)}" +
        ".dsh-tts-ctl:disabled{opacity:.5;cursor:default}" +
        // custom select — trigger
        ".dsh-tts-dd{position:relative;display:flex;align-items:center;flex:1;min-width:0;max-width:300px}" +
        // inside a field row the picker must match the text inputs beside it
        ".dsh-tts-form-row>.dsh-tts-dd{max-width:none}" +
        // inside a settings row the dropdown keeps a stable width so the three
        // pickers line up on both edges (content-sized widths looked ragged)
        ".dsh-tts-module>.dsh-tts-dd{flex:0 0 auto;width:min(240px,48%);max-width:100%;min-width:0}" +
        ".dsh-tts-dd-wide{max-width:100%}" +
        // Two shapes, because the shell uses two. On a settings row the picker is
        // PermissionRow's .selector (dsh-client-ui-permission-presets): 36px,
        // radius-md, NO border, and a default --dsw-alias-bg-module-platform fill
        // (the light-grey block in the shell's permission row). The transparent
        // 28px .trigger / AgentPresetSeat belongs to the composer's current-session
        // control, NOT to a settings row — using it here is why our picker read as
        // bare text. Inside a form field the picker is a field, i.e. the same box as
        // the Input beside it.
        ".dsh-tts-dd-trigger{box-sizing:border-box;display:inline-flex;align-items:center;gap:12px;width:100%;min-width:0;height:36px;padding:0 14px;border:none;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;font-weight:400;line-height:22px;cursor:pointer;transition:background-color .12s ease}" +
        ".dsh-tts-dd-trigger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}" +
        // field shape: identical box to .dsh-tts-form-input, so a picker and an input on
        // the same row share a baseline and a border weight. gap is reset because the
        // settings-row selector uses the roomier 12px label/chevron gap.
        ".dsh-tts-form-row .dsh-tts-dd-trigger{height:32px;padding:0 8px;gap:4px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:14px;font-weight:400;line-height:22px}" +
        ".dsh-tts-form-row .dsh-tts-dd-trigger:hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l3)}" +
        ".dsh-tts-form-row .dsh-tts-dd-trigger[aria-expanded=true]{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-state-business-primary)}" +
        ".dsh-tts-dd-trigger:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}" +
        // PermissionRow.selector:disabled only changes the cursor; keep the fill.
        ".dsh-tts-dd-trigger:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}" +
        ".dsh-tts-dd-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}" +
        // .oY77xG_chevron is just {flex:none} — the chevron inherits the primary ink.
        ".dsh-tts-dd-caret{flex:none;width:14px;height:14px;color:inherit;transition:transform .12s}" +
        ".dsh-tts-dd-trigger[aria-expanded=true] .dsh-tts-dd-caret{transform:rotate(180deg)}" +
        // custom select — floating panel (translucent material + hairline shadow,
        // same recipe as the shell's role=menu surface)
        ".dsh-tts-dd-menu{position:absolute;left:0;z-index:1100;box-sizing:border-box;min-width:100%;width:max-content;max-width:min(420px,calc(100vw - 32px));padding:4px;border:0;border-radius:var(--dsw-radius-lg);background:var(--dsw-menu-surface-fill);backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent);max-height:310px;overflow:auto;overscroll-behavior:contain;animation:dsh-tts-dd-in .12s cubic-bezier(.4,0,.2,1)}" +
        ".dsh-tts-dd-menu[data-side=up]{top:auto;bottom:calc(100% + 6px);animation-name:dsh-tts-dd-in-up}" +
        ".dsh-tts-dd-menu[data-side=down]{top:calc(100% + 6px)}" +
        // PermissionRow passes align:"end" to PopupSelect: the surface grows to the
        // LEFT from the trigger's right edge, so long option labels never spill out
        // of the settings dialog. Only a settings-row picker is right-aligned;
        // a field picker stays left-aligned to the input it belongs to.
        ".dsh-tts-module>.dsh-tts-dd .dsh-tts-dd-menu{left:auto;right:0}" +
        // Weight pickers group by speaker and fold long epoch lists; a taller
        // menu keeps the group headers + "show all" row visible without hunting.
        ".dsh-tts-dd-tall .dsh-tts-dd-menu{max-height:min(64vh,460px)}" +
        "@keyframes dsh-tts-dd-in{from{opacity:0;transform:translateY(-3px) scale(.985)}to{opacity:1;transform:none}}" +
        "@keyframes dsh-tts-dd-in-up{from{opacity:0;transform:translateY(3px) scale(.985)}to{opacity:1;transform:none}}" +
        ".dsh-tts-dd-sep{display:flex;align-items:center;gap:6px;padding:6px 8px 2px;cursor:default;user-select:none}" +
        ".dsh-tts-dd-sep::before,.dsh-tts-dd-sep::after{content:'';flex:1;height:0.5px;background:var(--dsw-alias-border-l2)}" +
        ".dsh-tts-dd-sep-label{flex:none;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);letter-spacing:.02em}" +
        ".dsh-tts-dd-item{box-sizing:border-box;display:flex;align-items:center;gap:6px;width:100%;min-height:34px;padding:6px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer;white-space:nowrap}" +        ".dsh-tts-dd-item:hover,.dsh-tts-dd-item[data-active]{background:var(--dsw-alias-interactive-bg-hover)}" +
        ".dsh-tts-dd-item:focus-visible{background:var(--dsw-alias-interactive-bg-hover);outline:none}" +
        ".dsh-tts-dd-item[data-selected]{font-weight:500}" +
        ".dsh-tts-dd-item-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}" +
        ".dsh-tts-dd-item-hint{margin-left:auto;font-size:11px;font-weight:400;color:var(--dsw-alias-label-tertiary)}" +
        ".dsh-tts-dd-item-act{color:var(--dsw-alias-label-secondary);border-top:0.5px solid var(--dsw-alias-border-l2)}" +
        ".dsh-tts-dd-item-act .dsh-tts-dd-item-text{font-size:12px}" +
        ".dsh-tts-dd-header{position:sticky;top:0;z-index:1;padding:2px 2px 6px;background:var(--dsw-menu-surface-fill)}" +
        ".dsh-tts-dd-search{width:100%}" +
        ".dsh-tts-dd-check{flex:none;width:16px;height:16px;color:var(--dsw-alias-label-secondary)}" +
        ".dsh-tts-preview-row{display:flex;align-items:center;gap:8px;width:100%}" +
        ".dsh-tts-preview-input{box-sizing:border-box;flex:1;min-width:0;height:32px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);padding:0 8px;font-size:14px;font-family:inherit}" +
        ".dsh-tts-preview-input:hover{border-color:var(--dsw-alias-border-l3)}" +
        ".dsh-tts-preview-input:focus-visible{border-color:var(--dsw-alias-state-business-primary);outline:none}" +
        ".dsh-tts-preview-btn{box-sizing:border-box;width:28px;height:28px;flex:none;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;border:none;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);transition:background-color .15s ease,transform .1s ease,opacity .15s ease}" +
        ".dsh-tts-preview-btn:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}" +
        ".dsh-tts-preview-btn:active:not(:disabled){transform:scale(.95)}" +
        ".dsh-tts-preview-btn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}" +
        ".dsh-tts-preview-btn:disabled{cursor:default;opacity:.55}" +
        ".dsh-tts-preview-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px}" +
        ".dsh-tts-preview-bar-input{flex:1;min-width:0;height:32px;font-size:13px}" +
        "textarea.dsh-tts-preview-bar-input{height:96px;min-height:64px;padding:6px 8px;resize:vertical}" +
        ".dsh-tts-preview-bar>.dsh-tts-browse,.dsh-tts-browse.dsh-tts-settings-action{height:32px;padding:0 12px;font-size:13px;border:none;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform)}" +
        ".dsh-tts-preview-bar>.dsh-tts-browse:hover:not(:disabled),.dsh-tts-browse.dsh-tts-settings-action:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}" +
        ".dsh-tts-settings-action.dsh-tts-change-key{align-self:flex-end;inline-size:fit-content}" +
        ".dsh-tts-preview-missing{flex-basis:100%}" +
        ".dsh-tts-preview-missing{display:flex;align-items:center;flex-wrap:wrap;gap:4px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}" +
        ".dsh-tts-preview-chip{border:0.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:16px;padding:2px 8px;border-radius:999px;cursor:pointer}" +
        ".dsh-tts-preview-chip:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}" +
        ".dsh-tts-preview-chip:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}" +
        ".dsh-tts-field-flash{animation:dsh-tts-field-flash 1.35s ease}" +
        "@keyframes dsh-tts-field-flash{0%,100%{background:transparent}20%,60%{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent)}}" +
        ".dsh-tts-form-row .dsh-tts-textin{flex:1 1 0;min-width:0}" +
        ".dsh-tts-spinner{width:15px;height:15px;border-radius:50%;border:2px solid currentColor;border-top-color:transparent;animation:dsh-tts-spin .8s linear infinite}" +
        "@keyframes dsh-tts-spin{to{transform:rotate(360deg)}}" +
        ".dsh-tts-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary,#ec1313);padding:2px 4px 0;white-space:pre-line}" +
        // Actionable error box: two-line clamp + copy/retry/jump.
        ".dsh-tts-errbox{border:0.5px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#ec1313) 32%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ec1313) 6%,transparent);border-radius:var(--dsw-radius-md);padding:8px 10px;margin:4px 0;min-width:0}" +
        ".dsh-tts-errbox-text{font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);white-space:pre-line;overflow-wrap:anywhere}" +
        ".dsh-tts-errbox-clamp{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
        ".dsh-tts-errbox-actions{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}" +
        ".dsh-tts-errbox-btn{box-sizing:border-box;height:24px;padding:0 8px;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:16px;cursor:pointer}" +
        ".dsh-tts-errbox-btn:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}" +
        ".dsh-tts-errbox-btn:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}" +
        ".dsh-tts-errbox-next{margin-top:6px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary)}" +
        ".dsh-tts-status{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);padding:2px 4px 0}" +
        // Required-field convention: mark required only, never badge every
        // optional field — six grey "选填" pills were pure noise. GOV.UK and
        // USWDS both recommend highlighting just the minority case.
        ".dsh-tts-req{color:var(--dsw-alias-state-error-primary,#ec1313);margin-left:2px;font-weight:600}" +
        ".dsh-tts-formhint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin-top:2px}" +
        // kept out of the default view: one-line summary, full text on click
        ".dsh-tts-field{margin:0;padding:10px 0;min-width:0}" +
        ".dsh-tts-form-row{display:flex;align-items:center;gap:10px;min-width:0}" +
        ".dsh-tts-form-label{flex:none;width:144px;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary);text-align:left;overflow-wrap:anywhere}" +
        '.dsh-tts-field[data-tts-field="fishAudio.lowLatency"]:has(.dsh-tts-switch:disabled) .dsh-tts-form-label{color:var(--dsw-alias-label-dimmed)}' +
        // Indent a field note to the control column: label width 144px + the
        // row's 10px gap. Using just 110px left it 10px behind the input's left
        // edge, which reads as a crooked second line under every field.
        ".dsh-tts-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);margin:4px 0 0 154px}" +
        ".dsh-tts-field-note{margin-left:154px}" +
        // A slider is an ordinary settings row, not a section heading. It keeps
        // the 144px label, starts its control at the same 154px x
        // as every input / picker, and keeps its hint indented to that column.
        // The track and its scale are packed into one 32px field box below, so
        // the row also shares the dropdown row's height and centre line.
        ".dsh-tts-form-row:has(>.dsh-tts-slider){min-height:32px}" +
        ".dsh-tts-form-input{box-sizing:border-box;flex:1;min-width:0;height:32px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);padding:0 8px;font-size:14px;line-height:22px;font-family:inherit;transition:border-color .15s ease}" +
        ".dsh-tts-form-input:hover{border-color:var(--dsw-alias-border-l3)}" +
        ".dsh-tts-form-input:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}" +
        ".dsh-tts-form-input::placeholder{color:var(--dsw-alias-label-tertiary)}" +
        ".dsh-tts-form-input-num{flex:none;max-width:96px}" +
        // Reference transcripts: show 2-3 lines (auto-grow between them).
        ".dsh-tts-form-textarea{height:auto;min-height:53px;max-height:75px;padding:4px 8px;resize:none;overflow-y:auto}" +
        // unified text input: one control for every free-text field
        ".dsh-tts-textin{display:flex;align-items:center;gap:6px;box-sizing:border-box;flex:1 1 0;min-width:0;height:32px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);padding:0 8px;transition:border-color .15s ease}" +
        ".dsh-tts-textin:hover{border-color:var(--dsw-alias-border-l3)}" +
        ".dsh-tts-textin:focus-within{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}" +
        ".dsh-tts-textin.error{border-color:var(--dsw-alias-state-error-primary,#ec1313)}" +
        ".dsh-tts-textin-input{flex:1 1 0;min-width:0;width:100%;height:100%;border:0;outline:none;background:transparent;color:inherit;font-size:14px;line-height:22px;font-family:inherit;padding:0}" +
        ".dsh-tts-textin-clear{flex:none;width:18px;height:18px;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.16));color:var(--dsw-alias-label-tertiary);font-size:14px;line-height:16px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color .12s ease,color .12s ease}" +
        ".dsh-tts-textin-clear:hover{background:var(--dsw-alias-state-error-primary,#ec1313);color:#fff}" +
        ".dsh-tts-textin-suffix{flex:none;display:flex;align-items:center}" +
        ".dsh-tts-textin-suffix .dsh-tts-browse{height:32px;padding:0 12px;border-radius:var(--dsw-radius-md);font-size:14px;line-height:22px}" +
        ".dsh-tts-path{flex:1;min-width:0;display:flex;align-items:center;gap:6px}" +
        ".dsh-tts-voice-row{display:flex;flex-direction:column;gap:6px;padding:8px;border-bottom:0.5px solid var(--dsw-alias-border-l2)}" +
        ".dsh-tts-voice-row:last-child{border-bottom:none}" +
        ".dsh-tts-voice-row-active{background:var(--dsw-alias-interactive-bg-hover)}" +
        ".dsh-tts-voice-head{display:flex;align-items:center;gap:8px;min-width:0}" +
        ".dsh-tts-voice-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-voice-badges{display:flex;flex-wrap:wrap;gap:4px;flex:none}" +
        ".dsh-tts-voice-badge{font-size:11px;line-height:16px;padding:1px 7px;border-radius:999px;border:0.5px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-1)}" +
        ".dsh-tts-voice-badge-warn{color:var(--dsw-alias-state-warning-primary,#b26a00);border-color:currentColor}" +
        ".dsh-tts-voice-badge-error{color:var(--dsw-alias-state-error-primary,#ec1313);border-color:currentColor}" +
        ".dsh-tts-voice-actions{display:flex;flex-wrap:wrap;gap:6px}" +
        // Directory picker and local voice libraries.
        ".dsh-tts-disc-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}" +
        ".dsh-tts-disc-btn-primary{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}" +
        ".dsh-tts-disc-btn-danger:hover{border-color:var(--dsw-alias-state-error-primary,#ec1313);color:var(--dsw-alias-state-error-primary,#ec1313)}" +
        ".dsh-tts-disc-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}" +
        ".dsh-tts-saved{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);text-align:right;margin-top:2px;transition:color .2s ease}" +
        ".dsh-tts-saved-flash{animation:dsh-tts-saved-flash 1.6s ease}" +
        "@keyframes dsh-tts-saved-flash{0%{color:var(--dsw-alias-state-success-primary,#22c55e)}100%{color:var(--dsw-alias-label-tertiary)}}" +
        ".dsh-tts-settings [id^=dsh-tts-sec-]{scroll-margin-top:16px}" +
        // provider status dots (ok / warn / fail / unset), official state colors
        ".dsh-tts-path .dsh-tts-form-input{flex:1 1 0;min-width:0;max-width:none}" +
        // a path row is one control, not three: the input, any picker and the
        // buttons beside it all take the field box (Input.wrap = 32px), so the
        // row shares one baseline and one text size instead of pairing a 32px
        // field with 28px buttons floating beside it
        ".dsh-tts-path .dsh-tts-browse{height:32px;padding:0 12px;border-radius:var(--dsw-radius-md);font-size:14px;line-height:22px}" +
        ".dsh-tts-path>.dsh-tts-dd{flex:1;max-width:none}" +
        ".dsh-tts-path .dsh-tts-dd-trigger{height:32px;padding:0 8px;gap:4px;border:0.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:14px;font-weight:400;line-height:22px}" +
        ".dsh-tts-path .dsh-tts-dd-trigger:hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l3)}" +
        ".dsh-tts-path .dsh-tts-dd-trigger[aria-expanded=true]{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-state-business-primary)}" +
        ".dsh-tts-browse{box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;cursor:pointer;border:0.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;font-family:inherit;transition:background-color .15s ease,opacity .15s ease}" +
        ".dsh-tts-browse:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}" +
        ".dsh-tts-browse:disabled{cursor:not-allowed;opacity:.4}" +
        ".dsh-tts-compact-info{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);margin-top:6px}" +
        ".dsh-tts-compact-ok{color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-danger-button{background:transparent;color:var(--dsw-alias-label-tertiary);border:1px solid var(--dsw-alias-border-l2)}" +
        ".dsh-tts-danger-button:hover{color:var(--dsw-alias-state-error-primary,#ec1313);border-color:var(--dsw-alias-state-error-primary,#ec1313)}" +
        ".dsh-tts-slider{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;min-height:32px}" +
        // No first-party @deepseek-ai Slider primitive exists (checked against
        // packages/client: zero range inputs). Keep the project's own native
        // range + accent-color, but opt its round parts out of the shell's
        // squircle and use the official radius token on the value chip.
        // Never borrow a third-party skin package's slider spec.
        ".dsh-tts-slider input[type=range]{display:block;width:100%;height:18px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer;border-radius:999px;corner-shape:round}" +
        ".dsh-tts-slider input[type=range]::-webkit-slider-runnable-track{border-radius:999px;corner-shape:round}" +
        ".dsh-tts-slider input[type=range]::-webkit-slider-thumb{border-radius:50%;corner-shape:round}" +
        ".dsh-tts-slider input[type=range]::-moz-range-track{border-radius:999px;corner-shape:round}" +
        ".dsh-tts-slider input[type=range]::-moz-range-thumb{border-radius:50%;corner-shape:round}" +
        ".dsh-tts-slider input[type=range]:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}" +
        // scale sits under the track inside the same 32px box: 18px track +
        // 14px scale. The value chip must not grow past 14px or the row drifts
        // out of the dropdown row's vertical centre.
        ".dsh-tts-slider-scale{display:flex;align-items:center;gap:8px;font-size:11px;line-height:14px;color:var(--dsw-alias-label-tertiary);margin-top:0}" +
        ".dsh-tts-slider-value{color:var(--dsw-alias-label-primary);font-weight:500;font-variant-numeric:tabular-nums;min-width:48px;text-align:right;margin-left:8px;padding:0 2px;border-radius:var(--dsw-radius-sm);corner-shape:round}" +
        ".dsh-tts-slider-end{white-space:nowrap}" +
        ".dsh-tts-slider-spacer{flex:1}" +
        ".dsh-tts-advanced{margin-top:2px}" +
        ".dsh-tts-advanced summary{display:inline-flex;align-items:center;gap:6px;list-style:none;cursor:pointer;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);padding:4px 0;user-select:none}" +
        ".dsh-tts-advanced summary::-webkit-details-marker{display:none}" +
        ".dsh-tts-advanced summary::before{content:'';width:0;height:0;border-left:4px solid currentColor;border-top:3.5px solid transparent;border-bottom:3.5px solid transparent;transition:transform .15s ease}" +
        ".dsh-tts-advanced[open] summary::before{transform:rotate(90deg)}" +
        ".dsh-tts-advanced summary:hover{color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-advanced[open] summary{margin-bottom:6px}" +
        ".dsh-tts-adv-note{margin-left:0;margin-top:8px}" +
        ".dsh-tts-footnote{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);padding:10px 4px 4px}" +
        /* ---- reading focus overlay ---- */
        ".dsh-tts-reading-overlay{position:fixed;right:16px;top:50%;transform:translateY(-50%);z-index:100;display:flex;flex-direction:column;align-items:flex-end;gap:4px;opacity:0;transition:opacity .45s cubic-bezier(.4,0,.2,1);pointer-events:none}" +
        ".dsh-tts-reading-overlay[data-visible]{opacity:1}" +
        ".dsh-tts-reading-bar{display:inline-flex;align-items:center;gap:7px;padding:6px 14px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);border:1px solid var(--dsw-alias-border-l2);box-shadow:0 3px 16px rgba(0,0,0,.22),0 0 30px rgba(0,0,0,.08);font-size:12px;line-height:1;color:var(--dsw-alias-label-primary);white-space:nowrap;transition:transform .35s cubic-bezier(.4,0,.2,1),opacity .35s ease;transform:translateX(12px);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);pointer-events:none;cursor:pointer}" +
            ".dsh-tts-reading-overlay[data-visible] .dsh-tts-reading-bar{transform:translateX(0);pointer-events:auto}" +
            // Highlight the paragraph selected in the reading directory.
            ".dsh-tts-located{background:rgba(77,107,254,.16) !important;box-shadow:inset 3px 0 0 var(--dsw-alias-brand-primary,#4d6bfe);border-radius:var(--dsw-radius-sm);scroll-margin-top:96px;transition:background-color .25s ease}" +
            ".dsh-tts-located{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 16%,transparent) !important;animation:dsh-tts-located-in .6s ease}" +
            "@keyframes dsh-tts-located-in{0%{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 32%,transparent)}100%{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4d6bfe) 16%,transparent)}}" +
        ".dsh-tts-reading-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-brand-primary);flex:none;animation:dsh-tts-rpulse 1.6s ease-in-out infinite;box-shadow:0 0 6px var(--dsw-alias-brand-primary)}" +
        "@keyframes dsh-tts-rpulse{0%,100%{opacity:.35;transform:scale(.75)}50%{opacity:1;transform:scale(1.15)}}" +
        ".dsh-tts-reading-label{font-weight:600;font-variant-numeric:tabular-nums}" +
        // Paragraph directory (locate-only): floats above the reading bar.
        ".dsh-tts-reading-chunks{pointer-events:auto;width:min(360px,72vw);max-height:42vh;overflow:auto;background:var(--dsw-alias-bg-layer-3);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);box-shadow:0 3px 16px rgba(0,0,0,.22);padding:6px;display:flex;flex-direction:column;gap:2px}" +
        ".dsh-tts-chunk-note{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);padding:2px 4px 6px}" +
        ".dsh-tts-chunk-item{display:flex;align-items:center;gap:8px;width:100%;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;padding:4px 6px;border-radius:var(--dsw-radius-sm);cursor:pointer;text-align:left}" +
        ".dsh-tts-chunk-item:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-chunk-item.current{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-weight:600}" +
        ".dsh-tts-chunk-idx{flex:none;min-width:16px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}" +
        ".dsh-tts-chunk-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
        ".dsh-tts-chunk-now{flex:none;font-size:11px;font-weight:400;color:var(--dsw-alias-state-success-primary,#22c55e)}" +
        ".dsh-tts-chunk-toggle{margin-left:2px;padding:2px 8px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:999px;corner-shape:round;background:transparent;color:inherit;font:inherit;font-size:11px;line-height:16px;cursor:pointer}" +
        ".dsh-tts-chunk-toggle:hover{background:var(--dsw-alias-interactive-bg-hover)}" +
        ".dsh-tts-chunk-toggle[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover)}" +
        ".dsh-tts-reading-preview{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:3px;padding:3px 10px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-3);border:1px solid var(--dsw-alias-border-l2);box-shadow:0 2px 10px rgba(0,0,0,.12);opacity:0;transition:opacity .4s ease .1s,transform .4s cubic-bezier(.4,0,.2,1) .1s;transform:translateY(4px)}" +
        ".dsh-tts-reading-overlay[data-visible] .dsh-tts-reading-preview{opacity:1;transform:translateY(0)}" +
        ".dsh-tts-reading-preview:empty{display:none}" +
        /* ---- sentence highlight: disabled (box-shadow projection removed) ----
           The highlight classes are kept as no-ops so any stale DOM class from
           an older bundle stays visually harmless. */
        /* pause state: stop dot animation */
        ".dsh-tts-reading-bar[data-paused] .dsh-tts-reading-dot{animation:none;opacity:.4}" +
        ".dsh-tts-reading-bar{cursor:pointer;transition:transform .15s ease}" +
        ".dsh-tts-reading-bar:hover{transform:translateX(0) scale(1.03)}" +
        // Native controls own their skin; these rules only arrange them in settings.
        ".dsh-tts-settings .dsh-tts-native-menu{width:100%;min-width:0}" +
        ".dsh-tts-settings .dsh-tts-native-action{flex:none;white-space:nowrap}" +
        ".dsh-tts-settings .dsh-tts-native-switch,.dsh-tts-settings .dsh-tts-switch{margin-left:auto}" +
        ".dsh-tts-settings .dsh-tts-native-action.dsh-tts-change-key,.dsh-tts-settings .dsh-tts-settings-action.dsh-tts-change-key{margin-left:auto;align-self:center}" +
        ".dsh-tts-settings .dsh-tts-native-field{box-sizing:border-box;flex:1 1 0;min-width:0;width:100%}" +
        ".dsh-tts-settings .dsh-tts-native-field input{width:100%;min-width:0;padding:0}" +
        ".dsh-tts-settings .dsh-tts-native-preview{flex:1 1 180px;width:auto}" +
        ".dsh-tts-settings .dsh-tts-key-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-width:0}" +
        ".dsh-tts-settings .dsh-tts-key-actions>.dsh-tts-native-field,.dsh-tts-settings .dsh-tts-key-actions>.dsh-tts-textin{flex:1 1 140px;width:auto}" +
        ".dsh-tts-settings .dsh-tts-field+.dsh-tts-field{border-top:0.5px solid var(--dsw-alias-border-l2)}" +
        ".dsh-tts-settings .dsh-tts-field:first-child{padding-top:0}" +
        ".dsh-tts-settings .dsh-tts-field:last-child{padding-bottom:0}" +
        ".dsh-tts-settings .dsh-tts-form-row>.dsh-tts-path{width:0;flex:1;min-width:0}" +
        ".dsh-tts-settings .dsh-tts-form-row>.dsh-tts-field-value{flex:1;min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}" +
        ".dsh-tts-settings .dsh-tts-preview-bar{flex-wrap:nowrap;align-items:center}" +
        ".dsh-tts-settings .dsh-tts-preview-bar:has(.dsh-tts-preview-missing){flex-wrap:wrap}" +
        ".dsh-tts-dd-item-label{display:flex;gap:8px;align-items:center;justify-content:space-between;min-width:0}" +
        ".dsh-tts-dd-item-label>span:first-child{overflow:hidden;text-overflow:ellipsis}" +
        ".dsh-tts-tag-heading{padding-top:16px;display:flex;align-items:center;gap:16px;justify-content:space-between;min-width:0}" +
        ".dsh-tts-tag-list{max-height:360px;overflow:auto;overscroll-behavior:contain;margin-top:12px;padding:0 4px 0 0;min-width:0}" +
        ".dsh-tts-tag-group{margin:0;padding:12px 0;border-top:0.5px solid var(--dsw-alias-border-l2)}" +
        ".dsh-tts-tag-group-title{margin:0 0 6px;font-size:13px;line-height:22px;font-weight:500;color:var(--dsw-alias-label-primary)}" +
        ".dsh-tts-tag-items{margin:0;display:grid;grid-template-columns:minmax(120px,40%) minmax(0,1fr);gap:6px 12px;align-items:start;font-size:12px;line-height:18px}" +
        ".dsh-tts-tag-items dt{margin:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary);font-family:monospace}" +
        ".dsh-tts-tag-items dd{margin:0;min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}" +
        ".dsh-tts-tag-error{display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap}" +
        ".dsh-tts-tag-list:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}" +
        // ---- narrow screens -------------------------------------------------
        // The settings panel is the whole viewport on phones: stack the label
        // above its control, drop the fixed 120px indents, and let the folder
        // picker take the full screen instead of a centered card.
        "@container (max-width:420px){" +
          ".dsh-tts-settings-card{padding-inline:12px}" +
          ".dsh-tts-module{gap:12px}" +
          ".dsh-tts-module:has(>.dsh-tts-dd),.dsh-tts-module:has(>.dsh-tts-settings-action){flex-direction:column;align-items:stretch}" +
          ".dsh-tts-module>.dsh-tts-dd{width:100%;max-width:none}" +
          ".dsh-tts-settings-action{align-self:flex-start}" +
          ".dsh-tts-settings .dsh-tts-native-action.dsh-tts-change-key,.dsh-tts-settings .dsh-tts-settings-action.dsh-tts-change-key{margin-left:0;align-self:flex-start}" +
          ".dsh-tts-breeze-line{width:100%;flex:auto}" +
          ".dsh-tts-form-row{flex-direction:column;align-items:stretch;gap:4px}" +
          ".dsh-tts-form-label{width:auto;text-align:left;flex:none}" +
          ".dsh-tts-note,.dsh-tts-field-note{margin-left:0}" +
          ".dsh-tts-settings .dsh-tts-form-row>.dsh-tts-path{width:100%;flex:auto;flex-wrap:wrap}" +
          ".dsh-tts-settings .dsh-tts-preview-bar{flex-wrap:wrap}" +
          ".dsh-tts-tag-heading{gap:8px}" +
          ".dsh-tts-tag-items{grid-template-columns:minmax(0,44%) minmax(0,1fr);gap:6px 8px}" +
        "}" +
        "@media (max-width:760px){" +
          ".dsh-tts-form-row{flex-direction:column;align-items:stretch;gap:4px}" +
          ".dsh-tts-form-label{width:auto;text-align:left;flex:none}" +
          ".dsh-tts-note,.dsh-tts-field-note{margin-left:0}" +
          ".dsh-tts-settings .dsh-tts-form-row>.dsh-tts-path{width:100%;flex:auto}" +
          ".dsh-tts-path{flex-wrap:wrap}" +
          ".dsh-tts-preview-row{flex-wrap:wrap}" +
          ".dsh-tts-preview-input{flex:1 1 100%;min-width:0}" +
          ".dsh-tts-toast{left:12px;right:12px;transform:none;max-width:none;bottom:12px}" +
          ".dsh-tts-reading-overlay{right:10px}" +
          ".dsh-tts-reading-chunks{width:min(320px,84vw);max-height:38vh}" +
        "}" +
        "@media (max-width:480px){" +
          ".dsh-tts-settings{gap:22px}" +
          ".dsh-tts-settings-card{padding-inline:12px}" +
          ".dsh-tts-module{gap:12px}" +
          ".dsh-tts-reading-overlay{top:auto;bottom:84px;transform:none}" +
          ".dsh-tts-reading-chunks{width:calc(100vw - 24px);max-height:34vh}" +
        "}";

      function insertCss(css) {
        const tag = document.createElement("style");
        tag.dataset.pluginCss = "dsh-plugin-vc";
        tag.textContent = css;
        document.head.appendChild(tag);
        return () => {
          if (tag.parentNode) tag.parentNode.removeChild(tag);
        };
      }
      ctx.effect(() => insertCss(CSS), "dsh-plugin-vc: styles");

      // ------------------------------------------------------------------
      // TtsSelect — every dropdown in the settings panel.
      //
      // A native <select> hands its popup to the OS, so it can never match the
      // shell: wrong radius, wrong row height, no hover language, an arrow that
      // ignores the theme. This is the shell's own shape instead — a 30px
      // borderless trigger and a 16px translucent surface holding 12px rows,
      // with the selected row checked on the right.
      // options: [[value, label, hint?], …]
      // ------------------------------------------------------------------
      const NativeTtsSelect = props => {
        const [open, setOpen] = react.useState(false);
        const options = props.options || [];
        const selected = options.find(option => String(option[0]) === String(props.value));
        const label = selected ? selected[1] : (props.placeholder || "");
        const Chevron = primitives.IconChevronDownOutlineRegular;
        const items = options.map((option, index) => option[0] === "__sep"
          ? (option[1] ? { type: "label", id: "group-" + index, text: option[1] }
            : { type: "separator", id: "separator-" + index })
          : { id: String(option[0]), label: option[2]
            ? react.createElement("span", { className: "dsh-tts-dd-item-label" },
                react.createElement("span", null, option[1]),
                react.createElement("span", { className: "dsh-tts-dd-item-hint" }, option[2]))
            : option[1] });
        return react.createElement("div", {
          className: "dsh-tts-dd" + (props.wide ? " dsh-tts-dd-wide" : "") + (props.className ? " " + props.className : ""),
        }, react.createElement(primitives.Menu, {
          className: "dsh-tts-native-menu",
          open,
          onClose: () => setOpen(false),
          items,
          selectedId: String(props.value),
          onSelect: id => {
            setOpen(false);
            const option = options.find(item => String(item[0]) === id);
            if (option && id !== String(props.value)) props.onChange?.(option[0], option);
          },
          portal: true,
          align: "end",
          minWidthFromAnchor: true,
          anchor: react.createElement("button", {
            type: "button", className: "dsh-tts-dd-trigger", "aria-haspopup": "menu",
            "aria-expanded": open, "aria-label": props.label || undefined,
            disabled: !!props.disabled, title: props.title || label,
            onClick: () => setOpen(value => !value),
          }, react.createElement("span", { className: "dsh-tts-dd-label" }, label),
            Chevron ? react.createElement(Chevron, { className: "dsh-tts-dd-caret" }) : "⌄"),
        }));
      };
      const TtsSelect = props => {
        if (primitives?.Menu && !props.menuHeader && !(props.options || []).some(option => option[0] === "__act"))
          return react.createElement(NativeTtsSelect, props);
        const options = props.options || [];
        const [open, setOpen] = react.useState(false);
        const [side, setSide] = react.useState("down");
        const [active, setActive] = react.useState(-1);
        const activeRef = react.useRef(-1);
        const btnRef = react.useRef(null);
        const wrapRef = react.useRef(null);
        const setAct = v => {
          activeRef.current = v;
          setActive(v);
        };
        const cur = options.find(o => String(o[0]) === String(props.value));
        const curLabel = cur ? cur[1] : (props.placeholder || "");

        react.useEffect(() => {
          if (!open) return undefined;
          const onDown = e => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
          };
          const onKey = e => {
            // The menu can carry an input (voice search). Let it type: only
            // Escape closes, every other key belongs to the field.
            if (e.target && e.target.closest && e.target.closest(".dsh-tts-dd-header")) {
              if (e.key !== "Escape") return;
            }
            // stopPropagation matters: the settings dialog treats a stray Enter
            // as "close", which would tear the whole panel down mid-selection.
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              try { if (btnRef.current) btnRef.current.focus(); } catch (e2) {}
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              e.stopPropagation();
              let i = activeRef.current;
              for (let n = 0; n < options.length; n++) {
                i += 1;
                if (i >= options.length) break;
                if (options[i][0] !== "__sep") { setAct(i); break; }
              }
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              e.stopPropagation();
              let i = activeRef.current;
              for (let n = 0; n < options.length; n++) {
                i -= 1;
                if (i < 0) break;
                if (options[i][0] !== "__sep") { setAct(i); break; }
              }
              return;
            }
            if (e.key === "Enter" || e.key === " ") {
              const pick = options[activeRef.current];
              if (pick && pick[0] === "__act") {
                // Inline command row (expand/collapse a long list): run it and
                // keep the menu open so the user sees the new rows.
                e.preventDefault();
                e.stopPropagation();
                if (props.onAction) props.onAction(pick[3] || pick[1], pick);
                return;
              }
              if (pick && pick[0] !== "__sep") {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                if (String(pick[0]) !== String(props.value) && props.onChange) props.onChange(pick[0], pick);
                try { if (btnRef.current) btnRef.current.focus(); } catch (e2) {}
              }
            }
          };
          document.addEventListener("mousedown", onDown, true);
          document.addEventListener("keydown", onKey, true);
          return () => {
            document.removeEventListener("mousedown", onDown, true);
            document.removeEventListener("keydown", onKey, true);
          };
        }, [open, options, props.value]);

        const openMenu = () => {
          const b = btnRef.current;
          if (b) {
            // flip up when the panel would fall past the viewport
            const r = b.getBoundingClientRect();
            const below = window.innerHeight - r.bottom;
            setSide(below < 264 && r.top > below ? "up" : "down");
          }
          setAct(options.findIndex(o => String(o[0]) === String(props.value)));
          setOpen(true);
        };
        const commit = o => {
          setOpen(false);
          if (String(o[0]) !== String(props.value) && props.onChange) props.onChange(o[0], o);
          try { if (btnRef.current) btnRef.current.focus(); } catch (e) {}
        };

        return react.createElement(
          "div",
          {
            className: "dsh-tts-dd" + (props.wide ? " dsh-tts-dd-wide" : "") + (props.tall ? " dsh-tts-dd-tall" : "") + (props.className ? " " + props.className : ""),
            ref: wrapRef,
          },
          react.createElement(
            "button",
            {
              type: "button",
              ref: btnRef,
              className: "dsh-tts-dd-trigger",
              "aria-haspopup": "listbox",
              "aria-expanded": open ? "true" : "false",
              "aria-label": props.label || undefined,
              disabled: props.disabled ? true : undefined,
              title: props.title || curLabel,
              onClick: () => (open ? setOpen(false) : openMenu()),
            },
            react.createElement("span", { className: "dsh-tts-dd-label" }, curLabel),
            react.createElement(
              "svg",
              { className: "dsh-tts-dd-caret", width: 14, height: 14, viewBox: "0 0 16 16", fill: "none", strokeWidth: 1, "aria-hidden": "true" },
              react.createElement("path", {
                d: "M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6",
                stroke: "currentColor",
              }),
            ),
          ),
          open
            ? react.createElement(
                "div",
                { className: "dsh-tts-dd-menu", "data-side": side, role: "listbox", tabIndex: -1 },
                props.menuHeader
                  ? react.createElement("div", { className: "dsh-tts-dd-header" }, props.menuHeader)
                  : null,
                options.map((o, i) => {
                  if (o[0] === "__sep") {
                    return react.createElement(
                      "div",
                      {
                        key: "sep:" + i + ":" + String(o[1] || ""),
                        className: "dsh-tts-dd-sep",
                        role: "separator",
                      },
                      o[1] ? react.createElement("span", { className: "dsh-tts-dd-sep-label" }, o[1]) : null,
                    );
                  }
                  const selected = String(o[0]) === String(props.value);
                  if (o[0] === "__act") {
                    return react.createElement(
                      "button",
                      {
                        key: "act:" + i + ":" + String(o[3] || o[1]),
                        type: "button",
                        className: "dsh-tts-dd-item dsh-tts-dd-item-act",
                        "data-active": i === active ? "true" : undefined,
                        onMouseEnter: () => setAct(i),
                        onClick: () => {
                          if (props.onAction) props.onAction(o[3] || o[1], o);
                        },
                      },
                      react.createElement("span", { className: "dsh-tts-dd-item-text" }, o[1]),
                      o[2] ? react.createElement("span", { className: "dsh-tts-dd-item-hint" }, o[2]) : null,
                    );
                  }
                  return react.createElement(
                    "button",
                    {
                      key: String(o[0]),
                      type: "button",
                      role: "option",
                      className: "dsh-tts-dd-item",
                      "data-selected": selected ? "true" : undefined,
                      "data-active": i === active ? "true" : undefined,
                      "aria-selected": selected ? "true" : "false",
                      onMouseEnter: () => setAct(i),
                      onClick: () => commit(o),
                    },
                    react.createElement("span", { className: "dsh-tts-dd-item-text" }, o[1]),
                    o[2] ? react.createElement("span", { className: "dsh-tts-dd-item-hint" }, o[2]) : null,
                    selected
                      ? react.createElement(
                          "svg",
                          { className: "dsh-tts-dd-check", width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", strokeWidth: 1, "aria-hidden": "true" },
                          react.createElement("path", {
                            d: "M2.25 8.5L5.49732 11.7473C5.90519 12.1552 6.57263 12.1344 6.95426 11.7018L13.75 4",
                            stroke: "currentColor",
                          }),
                        )
                      : null,
                  );
                }),
              )
            : null,
        );
      };

      // ------------------------------------------------------------------
      // Boolean control. The shell renders on/off as a 36x20 track with a
      // 16px thumb; a native checkbox would drop a 15px OS square into the
      // middle of a text row and instantly read as "not part of this app".
      // Keyboard handling repeats the select's: the settings dialog treats a
      // stray Enter as "close", so both keys stop propagating.
      // ------------------------------------------------------------------
      const TtsSwitch = props => primitives?.Switch
        ? react.createElement(primitives.Switch, { ...props, className: "dsh-tts-native-switch", onChange: props.onChange || (() => {}) })
        : react.createElement(
          "button",
          {
            type: "button",
            role: "switch",
            className: "dsh-tts-switch" + (props.className ? " " + props.className : ""),
            "aria-checked": props.checked ? "true" : "false",
            "aria-label": props.label || undefined,
            title: props.title || undefined,
            disabled: props.disabled ? true : undefined,
            onClick: e => {
              e.stopPropagation();
              if (props.onChange) props.onChange(!props.checked);
            },
            onKeyDown: e => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              e.stopPropagation();
              if (props.onChange) props.onChange(!props.checked);
            },
          },
          react.createElement("span", { className: "dsh-tts-switch-thumb" }),
        );

      const SettingsButton = ({ variant = "outline", size = "md", className = "", children, ...props }) => {
        if (primitives?.Button) {
          const placementClass = className.includes("dsh-tts-change-key") ? " dsh-tts-change-key" : "";
          return react.createElement(primitives.Button, {
            ...props, variant, size, className: "dsh-tts-native-action" + placementClass,
          }, children);
        }
        return react.createElement("button", { type: "button", ...props, className: className || "dsh-tts-browse" }, children);
      };
      // ---------- unified text input ----------
      // One control for every free-text field: official focus ring
      // (--dsw-focus-ring-*), a clear (×) button when non-empty, an error
      // state, and an optional trailing `suffix` (e.g. a save/fetch action
      // button). Replaces the ad-hoc <input class="dsh-tts-form-input"> spread
      // across providers so the look, focus, and
      // clear affordance are identical everywhere.
      const TextInput = props => {
        const { value, onChange, onCommit, placeholder, type, error, clearable, suffix, className, style, ...rest } = props;
        const [focus, setFocus] = react.useState(false);
        if (primitives?.Input) {
          const input = react.createElement(primitives.Input, {
            className: "dsh-tts-native-field" + (className ? " " + className : ""), style,
            value: value == null ? "" : value, placeholder, type: type || "text",
            onChange: event => onChange?.(event.target.value),
            onBlur: event => onCommit?.(event.currentTarget.value),
            "aria-invalid": error || undefined, ...rest,
          });
          // Keep the input mounted when the clear button appears or disappears.
          if (!suffix && clearable === false) return input;
          return react.createElement("div", { className: "dsh-tts-key-actions", style: { flex: "1", minWidth: 0 } },
            input,
            clearable !== false && value ? react.createElement(SettingsButton, {
              title: t("input.clear"), "aria-label": t("input.clear"), disabled: rest.disabled,
              size: "sm", variant: "ghost", onClick: () => { onChange?.(""); onCommit?.(""); },
            }, "×") : null,
            suffix || null,
          );
        }
        const cls = "dsh-tts-textin" + (focus ? " focus" : "") + (error ? " error" : "") + (className ? " " + className : "");
        return react.createElement(
          "div",
          { className: cls, style: style },
          react.createElement("input", Object.assign({
            className: "dsh-tts-textin-input",
            value: value == null ? "" : value,
            placeholder: placeholder,
            type: type || "text",
            onChange: e => { if (onChange) onChange(e.target.value); },
            onFocus: () => setFocus(true),
            onBlur: e => {
              setFocus(false);
              onCommit?.(e.currentTarget.value);
            },
          }, rest)),
          (clearable !== false && value) ? react.createElement(
            "button",
            {
              type: "button",
              className: "dsh-tts-textin-clear",
              title: t("input.clear"),
              "aria-label": t("input.clear"),
              onClick: () => {
                onChange?.("");
                onCommit?.("");
              },
            },
            "×",
          ) : null,
          suffix ? react.createElement("div", { className: "dsh-tts-textin-suffix" }, suffix) : null,
        );
      };
      // Reference transcripts: 2 visible lines that grow to 3, then scroll.
      // The base .dsh-tts-form-input is 32px (one line) and used to squash the
      // transcript textarea; this control owns its height.
      const AutoGrowTextarea = props => {
        const { value, placeholder, onChange, className, minRows, maxRows, ...rest } = props;
        const elRef = react.useRef(null);
        const fit = () => {
          const el = elRef.current;
          if (!el || typeof window === "undefined") return;
          const cs = window.getComputedStyle(el);
          const lh = parseFloat(cs.lineHeight) || 22;
          const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
          const border = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
          const min = lh * (minRows || 2) + pad + border;
          const max = lh * (maxRows || 3) + pad + border;
          el.style.height = "auto";
          const total = el.scrollHeight + border;
          el.style.height = Math.min(Math.max(total, min), max) + "px";
          el.style.overflowY = total > max ? "auto" : "hidden";
        };
        react.useEffect(() => { fit(); }, [value]);
        react.useEffect(() => {
          fit();
          if (typeof window === "undefined") return undefined;
          const on = () => fit();
          window.addEventListener("resize", on);
          return () => window.removeEventListener("resize", on);
        }, []);
        return react.createElement("textarea", Object.assign({
          ref: elRef,
          className: className,
          rows: minRows || 2,
          value: value == null ? "" : value,
          placeholder: placeholder,
          onChange: e => {
            if (onChange) onChange(e.target.value);
            if (typeof requestAnimationFrame === "function") requestAnimationFrame(fit);
          },
          onInput: fit,
        }, rest));
      };

      // ---------- autoplay unlock ----------
      // Browsers block programmatic audio playback until a user gesture. Capture
      // the very first user interaction to eagerly lift that restriction for both
      // the shared Web Audio context and the <audio> host, so a read (or an
      // auto-read) started right after isn't silently blocked by autoplay policy.
      // ~50ms silent WAV (8000Hz mono) used only to "unlock" the <audio> path.
      const SILENT_WAV =
        "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
      let authUnlockEl = null;
      // ---------- idle audio release ----------
      // A Web Audio context that is merely *resumed* (nothing scheduled) still
      // holds a system audio endpoint open. On Windows the render session stays
      // Active with peak=0, so "sleep after N idle hours" never fires even
      // though nothing is audible (issue #11). Autoplay unlock only needs ONE
      // user-gesture resume, so the clock can be parked as soon as that gesture
      // window closes; playChunks() resumes it on demand.
      const AUDIO_IDLE_RELEASE_MS = 1500;
      function suspendIdleAudioContext() {
        try {
          const c = shared.audioCtx;
          if (!c) return;
          // Never park the clock under an active read or a live chunk chain:
          // suspending mid-read freezes ctx.currentTime and silences the
          // sources already scheduled into it.
          if (shared.speaking || shared.waCleanup || shared.paused) return;
          if (c.state !== "running") return;
          const p = c.suspend();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch (e) {}
      }
      function scheduleIdleAudioRelease(c, delay) {
        try {
          setTimeout(() => {
            try {
              // A newer context (or a read) took over while we waited.
              if (!c || shared.audioCtx !== c) return;
              suspendIdleAudioContext();
            } catch (e) {}
          }, delay == null ? AUDIO_IDLE_RELEASE_MS : delay);
        } catch (e) {}
      }
      // The silent unlock element is a one-shot: once play() resolved, autoplay
      // is lifted for this origin and the element only keeps a decoder plus an
      // audio stream alive. Detach it after the same grace window.
      function releaseAuthUnlockEl() {
        const el = authUnlockEl;
        if (!el) return;
        try {
          el.pause();
        } catch (e) {}
        try {
          el.removeAttribute("src");
        } catch (e) {}
        try {
          el.load();
        } catch (e) {}
        try {
          if (el.parentNode) el.parentNode.removeChild(el);
        } catch (e) {}
        if (authUnlockEl === el) authUnlockEl = null;
      }
      function unlockAudio() {
        let ctxToPark = null;
        try {
          if (typeof window !== "undefined") {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!shared.audioCtx && AC) shared.audioCtx = new AC();
            const c = shared.audioCtx;
            if (c && c.state === "suspended") c.resume().catch(() => {});
            if (c) ctxToPark = c;
          }
        } catch (e) {}
        try {
          if (!authUnlockEl && typeof document !== "undefined") {
            authUnlockEl = document.createElement("audio");
            authUnlockEl.muted = true;
            authUnlockEl.style.display = "none";
            authUnlockEl.setAttribute("src", SILENT_WAV);
            authUnlockEl.load();
            document.body.appendChild(authUnlockEl);
          }
        } catch (e) {}
        if (authUnlockEl) {
          const el = authUnlockEl;
          try {
            const p = el.play();
            if (p && typeof p.then === "function") {
              // Two-arg then: a blocked play() must not surface as an
              // unhandled rejection, and the release must only follow a play
              // that actually succeeded (a failed unlock is retried by the
              // next gesture).
              p.then(
                () => {
                  setTimeout(releaseAuthUnlockEl, AUDIO_IDLE_RELEASE_MS);
                },
                () => {},
              );
            }
          } catch (e) {}
        }
        if (ctxToPark) scheduleIdleAudioRelease(ctxToPark, AUDIO_IDLE_RELEASE_MS);
      }
      function setupAutoplayUnlock() {
        const events = ["pointerdown", "pointerup", "keydown", "touchstart", "mousedown"];
        const handler = () => {
          unlockAudio();
          for (const ev of events) {
            try {
              document.removeEventListener(ev, handler, true);
            } catch (e) {}
          }
        };
        for (const ev of events) {
          try {
            document.addEventListener(ev, handler, true);
          } catch (e) {}
        }
        return () => {
          for (const ev of events) {
            try {
              document.removeEventListener(ev, handler, true);
            } catch (e) {}
          }
        };
      }
      ctx.effect(setupAutoplayUnlock, "dsh-plugin-vc: autoplay unlock");

      // ---------- keyboard shortcuts (a11y) ----------
      // Esc or S stops the current read-aloud (and clears any active chunked
      // job). Guarded so it never fires while the user is typing in an input /
      // textarea / contenteditable — avoids hijacking normal editing keys.
      function setupKeyboardShortcuts() {
        const handler = e => {
          try {
            const t = e.target;
            const tag = t && t.tagName ? String(t.tagName).toLowerCase() : "";
            const editable =
              tag === "input" ||
              tag === "textarea" ||
              tag === "select" ||
              (t && t.isContentEditable);
            if (editable) return;
            const k = String(e.key || "").toLowerCase();
            if ((k === "escape" || k === "s") && shared.speaking) {
              e.preventDefault();
              stopSpeaking();
            }
          } catch (err) {}
        };
        try {
          document.addEventListener("keydown", handler, true);
        } catch (e) {}
        return () => {
          try {
            document.removeEventListener("keydown", handler, true);
          } catch (e) {}
        };
      }
      ctx.effect(setupKeyboardShortcuts, "dsh-plugin-vc: keyboard shortcuts");

      // ---------- read selected text (F4) ----------
      // A small floating "朗读选中" chip appears near a text selection in the
      // conversation; clicking it reads the selected text. Guarded so it never
      // shows for selections inside inputs/textareas and self-cleans on click
      // elsewhere / scroll.
      function setupSelectionRead() {
        let wrap = null;
        function hide() { if (wrap) wrap.style.display = "none"; }
        function ensure() {
          if (wrap) return wrap;
          try {
            wrap = document.createElement("div");
            wrap.className = "dsh-tts-sel-wrap";
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "dsh-tts-sel-btn";
            btn.textContent = t("sel.read");
            btn.addEventListener("click", e => {
              e.stopPropagation();
              try {
                const sel = window.getSelection && window.getSelection();
                const s = sel && sel.toString ? literalSpeech(sel.toString()).trim() : "";
                if (s) speakText(s, "manual");
              } catch (err) {}
              hide();
            });
            wrap.appendChild(btn);
            document.body.appendChild(wrap);
            wrap.style.display = "none";
          } catch (e) {
            wrap = null;
          }
          return wrap;
        }
        function onMouseUp() {
          try {
            const sel = window.getSelection && window.getSelection();
            const s = sel && sel.toString ? sel.toString().trim() : "";
            if (!s) { hide(); return; }
            const node = sel.anchorNode;
            const el =
              node && node.nodeType === 1
                ? node
                : node && node.parentElement;
            const tag = el && el.tagName ? el.tagName.toLowerCase() : "";
            if (tag === "input" || tag === "textarea") { hide(); return; }
            const range = sel.rangeCount ? sel.getRangeAt(0) : null;
            const rect = range ? range.getBoundingClientRect() : null;
            if (!rect || (!rect.width && !rect.height)) { hide(); return; }
            const w = ensure();
            if (!w) return;
            w.style.left = rect.left + rect.width / 2 + "px";
            w.style.top = Math.max(0, rect.top - 36) + "px";
            w.style.display = "block";
          } catch (e) {
            hide();
          }
        }
        function onDown(e) {
          // A press on the chip itself must not hide it before the click lands.
          if (wrap && e && wrap.contains(e.target)) return;
          setTimeout(hide, 120);
        }
        function onScroll() { hide(); }
        try {
          document.addEventListener("mouseup", onMouseUp, true);
          document.addEventListener("mousedown", onDown, true);
          document.addEventListener("scroll", onScroll, true);
          window.addEventListener("scroll", onScroll, true);
        } catch (e) {}
        return () => {
          try {
            document.removeEventListener("mouseup", onMouseUp, true);
            document.removeEventListener("mousedown", onDown, true);
            document.removeEventListener("scroll", onScroll, true);
            window.removeEventListener("scroll", onScroll, true);
          } catch (e) {}
          try { if (wrap) wrap.remove(); } catch (e) {}
          wrap = null;
        };
      }
      ctx.effect(setupSelectionRead, "dsh-plugin-vc: selection read");

      // ---------- audio host (hidden <audio> in shell.overlay) ----------
      function TtsAudioHost() {
        react.useEffect(
          () => () => {
            shared.audioEl = null;
          },
          [],
        );
        return react.createElement("audio", {
          ref: el => {
            shared.audioEl = el;
          },
          style: { display: "none" },
          preload: "auto",
        });
      }
      slots.inject("shell.overlay", () =>
        slots.register(
          { name: "shell.overlay", key: "tts-audio-host", id: "tts-audio-host", order: 1000 },
          TtsAudioHost,
        ),
      );

      // ---------- archived-session guard (shell.overlay, root scope) ----------
      // Archiving a session drops it from the sidebar workspace list. The
      // conversation view may still be mounted, so a read that was already
      // running kept speaking for a session the user can no longer see —
      // "archived a reading session, the audio kept going" was reported as
      // unreasonable behaviour. This guard closes that gap:
      //   - `useWorkspaces` is a ROOT standard hook (dsh-client-ui-workspace
      //     provides `workspaces: workspaces.list`), so it is available in the
      //     root-scoped shell.overlay regardless of which session is open.
      //   - Its snapshot carries `archivedSessionIds`; the Host pushes an
      //     `archived` increment whenever the archive set changes.
      //   - When the session being read appears in that set, the read stops.
      // The guard is INVISIBLE (renders null) and never blocks: a missing
      // hook (older host / preview harness) just disables the guard.
      function TtsSessionGuard(props) {
        const useWorkspaces = props && props.useWorkspaces;
        // The hook may be absent (older host, preview harness). Keep this
        // component hook-free so it can return null unconditionally, and put
        // the real subscription in a child that only mounts when the hook is
        // there — a conditional hook call would break React's hook order.
        if (typeof useWorkspaces !== "function") return null;
        return react.createElement(TtsArchiveWatcher, { useWorkspaces });
      }
      // Watches the workspace archive set. The selector returns the archive
      // array; the snapshot store keeps a stable array reference until the
      // set actually changes, so this re-renders only on a real change.
      function TtsArchiveWatcher({ useWorkspaces }) {
        const archived = useWorkspaces(s =>
          s && Array.isArray(s.archivedSessionIds) ? s.archivedSessionIds : null,
        );
        react.useEffect(() => {
          if (!archived) return;
          // syncArchivedSessions stops the read when the session being read
          // is among the archived ones, and reports that it did.
          if (syncArchivedSessions(archived)) {
            try {
              console.info("[tts] read stopped: session archived");
            } catch (e) {}
          }
        }, [archived]);
        return null;
      }
      slots.inject("shell.overlay", () =>
        slots.register(
          { name: "shell.overlay", key: "tts-session-guard", id: "tts-session-guard", order: 1003 },
          TtsSessionGuard,
        ),
      );

      // ---------- toast host (transient notifications in shell.overlay) ----------
      function TtsToastHost() {
        useI18n();
        useSharedForce();
        const toast = shared.toast;
        const [copied, setCopied] = react.useState(false);
        react.useEffect(() => { setCopied(false); }, [toast && toast.text]);
        if (!toast) return null;
        const node = react.createElement(
          "div",
          { className: "dsh-tts-toast dsh-tts-toast-" + toast.kind, role: "alert" },
          react.createElement("span", { className: "dsh-tts-toast-text" }, toast.text),
          toast.kind === "ok"
            ? null
            : react.createElement(
                "button",
                {
                  type: "button",
                  className: "dsh-tts-toast-action",
                  onClick: () => setCopied(copyToClipboard(toast.text)),
                },
                copied ? t("err.copied") : t("err.copy"),
              ),
          toast.action
            ? react.createElement(
                "button",
                {
                  type: "button",
                  className: "dsh-tts-toast-action",
                  onClick: () => {
                    const fn = toast.action.onClick;
                    dismissToast();
                    if (typeof fn === "function") fn();
                  },
                },
                toast.action.label,
              )
            : null,
          react.createElement(
            "button",
            {
              type: "button",
              className: "dsh-tts-toast-close",
              "aria-label": t("toast.dismiss"),
              onClick: dismissToast,
            },
            "✕",
          ),
        );
        return node;
      }
      slots.inject("shell.overlay", () =>
        slots.register(
          { name: "shell.overlay", key: "tts-toast-host", id: "tts-toast-host", order: 1001 },
          TtsToastHost,
        ),
      );

      // ---------- reading focus overlay (vertical-center floating indicator) ----------
      function _ttsClearHighlight() {
        const el = shared.locatedHlEl;
        shared.locatedHlEl = null;
        if (el) el.classList.remove("dsh-tts-located");
      }
      function _ttsFindScrollContainer() {
        try {
          const sels = [
            '[class*="conversation"]', '[class*="messages"]',
            '[class*="chat-scroll"]', '[class*="_scroll"]',
          ];
          for (const sel of sels) {
            const els = document.querySelectorAll(sel);
            for (const el of els) {
              const s = getComputedStyle(el);
              if (s.overflow === "auto" || s.overflow === "scroll" ||
                  s.overflowY === "auto" || s.overflowY === "scroll") {
                return el;
              }
            }
          }
        } catch (e) {}
        return null;
      }
      // Floating playback controls appear during a read, with a paragraph
      // directory for chunked playback.
      function TtsReadingOverlay() {
        useI18n();
        useSharedForce();
        const speaking = shared.speaking;
        const readingIdx = shared.readingIndex;
        const cp = shared.chunkProgress;
        const visible = speaking && readingIdx != null && cp && cp.total >= 1;
        // Compact bar: progress counter lives in the tooltip (title), not in
        // the bar text, so the bar stays narrow and never covers the host UI.
        const tip = shared.paused ? t("mini.resume")
          : (t("mini.pause") + (cp && cp.total > 1 ? " · " + (readingIdx || 0) + "/" + cp.total : ""));

        const ttsReducedMotion = () => {
          try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
        };
        // ---- paragraph directory (locate only, never seek) ------------------
        // Each row is one synthesized chunk; its text comes from the Host's
        // exact spans. Clicking scrolls/highlights that paragraph and does NOT
        // touch the playback queue, so no word can be skipped by using it.
        const [chunkListOpen, setChunkListOpen] = react.useState(false);
        react.useEffect(() => {
          if (!speaking) setChunkListOpen(false);
        }, [speaking]);
        const ttsChunkText = (idx, total) => {
          const full = shared.currentText || "";
          if (!full || !total || idx < 1) return "";
          const sp = shared.chunkSpans;
          if (Array.isArray(sp) && sp[idx - 1] && sp[idx - 1].length === 2 &&
              Number.isFinite(sp[idx - 1][0]) && Number.isFinite(sp[idx - 1][1])) {
            return full.slice(Math.max(0, sp[idx - 1][0]), Math.max(0, sp[idx - 1][1]));
          }
          return full.slice(Math.floor(full.length * (idx - 1) / total), Math.floor(full.length * idx / total));
        };
        const ttsChunkItems = () => {
          const total = (shared.chunkProgress && shared.chunkProgress.total) || 0;
          if (total <= 1) return [];
          const items = [];
          for (let i = 1; i <= total; i++) {
            const raw = ttsChunkText(i, total).replace(/\s+/g, " ").trim();
            if (!raw) continue;
            items.push({ idx: i, text: raw, head: raw.slice(0, 40) });
          }
          return items;
        };
        const ttsLocateChunk = idx => {
          const total = (shared.chunkProgress && shared.chunkProgress.total) || 0;
          const raw = ttsChunkText(idx, total).replace(/\s+/g, " ").trim();
          if (!raw) return false;
          // Try progressively shorter prefixes: rendered markdown can differ
          // from the spoken plain text (links, emphasis, code ticks), and a
          // 20-char needle then misses even though the paragraph is there.
          const needles = [];
          for (const n of [20, 12, 8]) {
            const s = raw.slice(0, n).replace(/[`*_~#>\[\]()]/g, "").trim();
            if (s.length >= 6 && needles.indexOf(s) < 0) needles.push(s);
          }
          if (!needles.length) return false;
          const hits = (el, needle) => {
            let t = "";
            try { t = (el.textContent || "").replace(/\s+/g, " "); } catch (e) {}
            return !!t && t.includes(needle);
          };
          const usable = el => {
            if (!el || !el.classList) return false;
            // Our own chrome is off-limits, but the transient highlight classes
            // must NOT make an otherwise valid target un-locatable on re-click.
            const cls = String(el.className || "").replace(/\bdsh-tts-located\b/g, "");
            if (/dsh-tts/.test(cls)) return false;
            // Never locate into our own UI (the paragraph panel lives inside a
            // slot wrapper that itself has no class, so check both directions).
            if (el.closest && el.closest(".dsh-tts-reading-overlay, .dsh-tts-toast")) return false;
            if (el.querySelector && el.querySelector(".dsh-tts-reading-overlay, .dsh-tts-toast")) return false;
            let r = null;
            try { r = el.getBoundingClientRect(); } catch (e) { r = null; }
            if (!r || r.width <= 0 || r.height <= 0) return false;
            return true;
          };
          const narrow = (el, needle) => {
            // Prefer the deepest block that still contains the needle.
            let out = el;
            try {
              const cands = el.querySelectorAll("p,li,div,section,blockquote,pre,td,h1,h2,h3,h4,h5,h6");
              for (const c of cands) {
                if (c.querySelector && c.querySelector("p,li,div,section,blockquote,pre,td,h1,h2,h3,h4,h5,h6")) continue;
                if (hits(c, needle)) { out = c; break; }
              }
            } catch (e) {}
            return out;
          };
          let msgEl = null;
          try {
            msgEl = shared.readingMsgEl ? shared.readingMsgEl.deref() : null;
            if (msgEl && !msgEl.isConnected) msgEl = null;
          } catch (e) { msgEl = null; }
          const scrollEl = _ttsFindScrollContainer();
          const roots = scrollEl ? Array.from(scrollEl.children || []) : [];
          let target = null;
          let usedNeedle = "";
          for (const needle of needles) {
            // 1) anchored message, 2) scroll-container roots, 3) document-wide
            // leaf blocks (shells whose scroll container doesn't match our
            // class hints still have to locate).
            if (usable(msgEl) && hits(msgEl, needle)) {
              target = narrow(msgEl, needle);
            }
            if (!target) {
              for (const el of roots) {
                if (!usable(el) || !hits(el, needle)) continue;
                target = narrow(el, needle);
                break;
              }
            }
            if (!target && typeof document !== "undefined") {
              // Most-specific match wins: smallest visible block that still
              // contains the needle. A wrapper/root also contains it but its
              // text is far longer, so the length cap filters it out.
              let best = null;
              let bestLen = Infinity;
              const all = document.querySelectorAll("p,li,blockquote,pre,td,div,section");
              for (const el of all) {
                if (!usable(el) || !hits(el, needle)) continue;
                let len = 0;
                try { len = (el.textContent || "").length; } catch (e) { len = 0; }
                if (len > raw.length + 240) continue;
                if (len < bestLen) { best = el; bestLen = len; }
              }
              if (best) target = best;
            }
            if (target) { usedNeedle = needle; break; }
          }
          try {
            window.__dshTtsLocate = {
              at: Date.now(), idx, found: !!target, needle: usedNeedle,
              tag: target ? target.tagName : "",
              cls: target ? String(target.className || "").slice(0, 60) : "",
            };
          } catch (e) {}
          if (!target) return false;
          // Clear a previous locate highlight so only one passage is marked.
          try {
            if (shared.locatedHlEl && shared.locatedHlEl !== target) {
              shared.locatedHlEl.classList.remove("dsh-tts-located");
            }
          } catch (e) {}
          try {
            if (target.classList) {
              target.classList.add("dsh-tts-located");
              shared.locatedHlEl = target;
            }
          } catch (e) {}
          try {
            target.scrollIntoView({ block: "center", behavior: ttsReducedMotion() ? "auto" : "smooth" });
          } catch (e) {}
          // Keep it long enough to actually see (5s), or until the next chunk.
          setTimeout(() => {
            try {
              if (shared.locatedHlEl === target && shared.chunkProgress && shared.chunkProgress.index !== idx) {
                target.classList.remove("dsh-tts-located");
                shared.locatedHlEl = null;
              }
            } catch (e) {}
          }, 5200);
          return true;
        };
        react.useEffect(() => {
          if (!speaking) {
            const timer = setTimeout(_ttsClearHighlight, 350);
            return () => clearTimeout(timer);
          }
        }, [speaking]);

        // Click handler: toggle play/pause
        const onBarClick = (e) => {
          if (e) {
            try { if (typeof e.stopPropagation === "function") e.stopPropagation(); } catch (err) {}
            try { if (typeof e.preventDefault === "function") e.preventDefault(); } catch (err) {}
          }
          if (shared.speaking) togglePause();
        };

        return react.createElement(
          "div",
          {
            className: "dsh-tts-reading-overlay",
            "data-visible": visible || undefined,
          },
          chunkListOpen && ttsChunkItems().length
            ? react.createElement(
                "div",
                { className: "dsh-tts-reading-chunks", role: "list" },
                react.createElement("div", { className: "dsh-tts-chunk-note" }, t("overlay.chunkNote")),
                ttsChunkItems().map(c => react.createElement(
                  "button",
                  {
                    key: c.idx,
                    type: "button",
                    role: "listitem",
                    className: "dsh-tts-chunk-item" + (cp && cp.index === c.idx ? " current" : ""),
                    title: c.text.slice(0, 160),
                    onClick: e => {
                      try { e.stopPropagation(); e.preventDefault(); } catch (err) {}
                      if (!ttsLocateChunk(c.idx)) showToast(t("overlay.chunkNotFound"), "warn");
                    },
                  },
                  react.createElement("span", { className: "dsh-tts-chunk-idx" }, String(c.idx)),
                  react.createElement("span", { className: "dsh-tts-chunk-text" }, c.head),
                  cp && cp.index === c.idx
                    ? react.createElement("span", { className: "dsh-tts-chunk-now" }, t("overlay.chunkNow"))
                    : null,
                )),
              )
            : null,
          react.createElement(
            "div",
            {
              className: "dsh-tts-reading-bar",
              "data-paused": shared.paused || undefined,
              onClick: onBarClick,
              title: tip,
            },
            react.createElement("span", { className: "dsh-tts-reading-dot" }),
            react.createElement(
              "span",
              { className: "dsh-tts-reading-label" },
              // Compact: plain "朗读中/已暂停" text only. The "n / total"
              // counter made the bar wide enough to cover the host's node
              // list on the right; progress still lives in the tooltip.
              shared.paused ? t("overlay.paused") : t("overlay.reading"),
            ),
            cp && cp.total > 1
              ? react.createElement(
                  "button",
                  {
                    type: "button",
                    className: "dsh-tts-chunk-toggle",
                    "aria-expanded": chunkListOpen ? "true" : "false",
                    title: t("overlay.chunksTip"),
                    onClick: e => {
                      try { e.stopPropagation(); e.preventDefault(); } catch (err) {}
                      setChunkListOpen(v => !v);
                    },
                  },
                  t("overlay.chunks"),
                )
              : null,
          ),
        );
      }
      slots.inject("shell.overlay", () =>
        slots.register(
          { name: "shell.overlay", key: "tts-reading-overlay", id: "tts-reading-overlay", order: 1003 },
          TtsReadingOverlay,
        ),
      );

      // ---------- 1) input.left: session-scoped auto-read watcher ----------
      // The watcher used to require props.session.nodes with exactly
      // {kind:"assistant", messageId, seq, blocks}. Hosts that pass the
      // session via useSession/sessionId (or a renamed node shape) left this
      // effect early-returning forever, so auto-read never fired while the
      // settings preview (session-free) kept working. Accept every shape.
      // Anti-misfire rules (history must NEVER auto-read):
      //  - session switch -> silent re-baseline (opening history is silent;
      //    only live growth in the CURRENT session may speak);
      //  - bulk growth (> SYNC_BULK_NEW text nodes at once) -> history sync
      //    (refresh/async fill), silent re-baseline. A live reply arrives as
      //    one text node per completion; only a tiny (<=3 msg) history
      //    async-filling right after a switch can still blip once.
      const SYNC_BULK_NEW = 3;
      // A user-side latch only counts once it has AGED: history hydration
      // delivers user-then-assistant renders milliseconds apart, while a live
      // exchange always spans the agent run (seconds). Same-render batches
      // stay silent (live causality makes them impossible; history fill does
      // exactly this).
      const USER_LATCH_AGE_MS = 2000;
      function AutoReadWatcher(props) {
        react.useEffect(
          () => () => {
            stopIfSource("auto");
          },
          [],
        );
        // Snapshots from every content hook the host provides (fixed order).
        // Real-host logs show useSession carries only queue state (no nodes);
        // the message history lives behind a conversation hook, so the watch
        // source is picked dynamically (first list with assistant text).
        const snaps = collectSnaps(props);
        const legacyNodes = pickNodes(props && props.session);
        const picked = pickAutoList(snaps) ||
          (legacyNodes ? { name: "props.session", nodes: legacyNodes } : null);
        const nodes = picked ? picked.nodes : null;
        // Union of every snapshot list: user-side observation must NOT depend
        // on the picked (assistant-text) list — a user-only render would
        // otherwise be skipped and its latch lost.
        const snapLists = [];
        for (const entry of snaps) {
          const nl = pickNodes(entry.snap);
          if (nl && nl.length) snapLists.push(nl);
        }
        const sessSnap = snaps.length ? snaps[0].snap : null;
        // Stable per-session key (no data-source suffix): the watch source
        // legitimately switches from "none" to a hook list as a fresh
        // conversation fills in, and the baseline must survive that switch.
        const key = (props && props.sessionId) ||
          (sessSnap && sessSnap.sessionId) || "default";
        // The REAL session id for the archived-session guard. "default" is
        // only a watch-key fallback (no session bound), so it must never be
        // treated as a session id — otherwise an archived session would be
        // mis-detected and a live one missed.
        const watchSessionId = (props && props.sessionId) ||
          (sessSnap && sessSnap.sessionId) || null;
        react.useEffect(() => {
          // Session switch (module-level, survives remounts): opening a
          // historical conversation must stay silent no matter what arrives.
          const switched = shared.lastWatchKey !== undefined &&
            shared.lastWatchKey !== key;
          shared.lastWatchKey = key;
          let maxSeq = -1;
          let newest = null;
          let fresh = 0;
          let userMax = -1;
          const prev = shared.lastSeqBySession.get(key);
          const prevUser = shared.userSeqSeen.get(key);
          // User-side observation runs over the UNION of snapshot lists so a
          // user-only render (picked list absent) still latches.
          for (const nl of snapLists) {
            let uidx = 0;
            for (const n of nl) {
              uidx++;
              if (!n || typeof n !== "object") continue;
              if (!isUserNode(n)) continue;
              const sq = nodeSeq(n);
              const rank = sq !== null ? sq : uidx;
              if (rank > userMax) userMax = rank;
            }
          }
          if (nodes) {
            let idx = 0;
            for (const n of nodes) {
              idx++;
              if (!n || typeof n !== "object") continue;
              if (!isAssistantNode(n)) continue;
              // Text-bearing nodes only: object-map stores (locations, call
              // records) may carry ids but no readable text; electing them as
              // "newest" would swallow real messages behind an empty cursor.
              const body = extractText(n);
              if (!body.trim()) continue;
              const sq = nodeSeq(n);
              const rank = sq !== null ? sq : idx;
              if (prev !== undefined && rank > prev) fresh++;
              if (rank > maxSeq) {
                maxSeq = rank;
                newest = n;
              }
            }
          }
          // Liveness latch, PERSISTENT per key (updated on EVERY render, even
          // silent ones): speech needs proof this session is alive in this
          // page lifetime. Feeders: (1) agent visibly working (running/queue/
          // pending/partial); (2) user-side growth, but only once AGED past
          // USER_LATCH_AGE_MS — history hydration bursts user-then-assistant
          // renders milliseconds apart, a live exchange always spans seconds.
          // First-sight user nodes only record (they may be history). Idle
          // histories opened after refresh/switch never latch and stay silent
          // at ANY size, including <= SYNC_BULK_NEW tiny ones.
          const now = Date.now();
          let lively = shared.livelySeen.get(key) === true;
          let livelySrc = lively ? (shared.livelySrc.get(key) || "latch") : "none";
          if (!lively) {
            for (const entry of snaps) {
              const s = entry.snap;
              if (!s || typeof s !== "object") continue;
              let hit = null;
              if (s.running === true) hit = "running";
              else if (Array.isArray(s.queue) && s.queue.length) hit = "queue";
              else if (Array.isArray(s.pendingSubmissions) && s.pendingSubmissions.length) hit = "pending";
              else if (Array.isArray(s.runningCalls) && s.runningCalls.length) hit = "calls";
              else if (s.partial !== undefined && s.partial !== null) hit = "partial";
              if (hit) {
                shared.livelySeen.set(key, true);
                shared.livelySrc.set(key, entry.name + ":" + hit);
                lively = true;
                livelySrc = entry.name + ":" + hit;
                break;
              }
            }
          }
          if (prevUser === undefined) shared.userSeqSeen.set(key, userMax);
          else if (userMax > prevUser) {
            shared.userSeqSeen.set(key, userMax);
            shared.userLatchAt.set(key, now);
          }
          if (!lively) {
            const uAt = shared.userLatchAt.get(key);
            if (uAt !== undefined && (now - uAt) >= USER_LATCH_AGE_MS) {
              lively = true;
              livelySrc = "user+" + (now - uAt) + "ms";
            }
          }
          if (switched || prev === undefined) {
            // New session key (switch, remount, or first sight incl. refresh):
            // record the baseline WITHOUT speaking so history never replays.
            // An empty session baselines at -1, so its very first live reply
            // (maxSeq > -1, same key, small growth, latched lively) WILL speak.
            shared.lastSeqBySession.set(key, maxSeq);
            return;
          }
          if (fresh > SYNC_BULK_NEW) {
            // Bulk fill after the baseline (refresh/async history load):
            // follow silently instead of reading the whole backlog aloud.
            shared.lastSeqBySession.set(key, maxSeq);
            return;
          }
          if (newest && maxSeq > prev) {
            shared.lastSeqBySession.set(key, maxSeq);
            if (shared.autoRead && lively && shared.voiceChat?.sessionId !== watchSessionId) {
              const text = extractText(newest);
              if (text.trim()) {
                // Decision audit: pasted from the console this line alone
                // tells which feeder authorized the speech.
                try {
                  console.info("[tts] auto-read speak key=" + key +
                    " fresh=" + fresh + " src=" + livelySrc + " seq=" + maxSeq);
                } catch (e) {}
                speakText(
                  text,
                  "auto",
                  msg => showToast(t("synthFail") + msg, "error"),
                  { sessionId: watchSessionId },
                );
              }
            }
          }
        });
        return null;
      }
      slots.inject("conversation.input.left", () =>
        slots.register(
          { name: "conversation.input.left", key: "tts-autoread", id: "tts-autoread", order: 20 },
          AutoReadWatcher,
        ),
      );

      async function requestVoiceChatAsr(provider, signal, action, id, audio, resource) {
        const query = new URLSearchParams({ action });
        if (id) query.set("id", id);
        if (provider === "volcengine") query.set("resource", resource);
        const route = provider === "zipformer2" ? "/dsh-tts-api/voice-chat/asr/zipformer2"
          : provider === "volcengine" ? "/dsh-tts-api/voice-chat/asr/volcengine"
          : provider === "fish-audio" ? "/dsh-tts-api/voice-chat/asr/fish-audio" : "/dsh-tts-api/voice-chat/asr";
        const response = await fetch(route + "?" + query, {
          method: "POST", signal, body: audio,
          headers: audio ? { "Content-Type": "application/octet-stream" } : undefined,
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
          const fallback = provider === "zipformer2" ? t("host.zipformerRuntime") : provider === "volcengine"
            ? t("host.volcengineAsrConnection")
            : provider === "fish-audio" ? t("host.fishAudioAsrConnection") : t("host.voiceChatConnection");
          throw new LocalizedError(hostErrText(payload, fallback));
        }
        return payload?.text || "";
      }

      function liveTagsEnabled(provider) {
        return provider !== "edge-tts";
      }

      function useTaggedPreview() {
        return shared.provider === "fish-audio" || (shared.provider === "elevenlabs" && shared.elevenlabs.model === "eleven_v4");
      }

      function sendVoiceChatMode(action, sessionId, token, audioTags) {
        const query = new URLSearchParams({ action, session: sessionId, token, audioTags: audioTags ? "1" : "0" });
        if (audioTags) query.set("tagAmount", shared.tagAmount);
        return fetch("/dsh-tts-api/voice-chat/mode?" + query, {
          method: "POST", keepalive: action === "stop", signal: AbortSignal.timeout(3000),
        });
      }

      function voiceChatText(node, final) {
        return maskSpeechMarkup(extractText(node), !final);
      }

      function voiceChatTurn(snapshot) {
        let turn = Number(snapshot?.partial?.turn) || 0;
        for (const node of snapshot?.eventNodes || []) turn = Math.max(turn, Number(node.turn) || 0);
        return turn;
      }

      function queueVoiceChatText(runtime, node, final) {
        const step = node.step ?? 0;
        const offset = runtime.reply.offsets.get(step) || 0;
        const text = voiceChatText(node, final).slice(offset);
        const sentences = text.match(/[^。！？!?；;\n]*?(?:[。！？!?；;]+|\.(?=\s)|\n+)/g) || [];
        const consumed = sentences.join("").length;
        if (final) sentences.push(text.slice(consumed));
        for (const sentence of sentences) {
          const spoken = sentence.trim();
          if (spoken && !/^[\s\p{P}]+$/u.test(spoken)) runtime.queue.push(spoken);
        }
        runtime.reply.offsets.set(step, offset + (final ? text.length : consumed));
      }

      function updateVoiceMeter(meter, samples) {
        if (!meter) return;
        const bars = meter.children;
        const length = samples?.length || 0;
        let totalPower = 0;
        for (let i = 0; i < bars.length; i++) {
          const start = Math.floor(length * i / bars.length);
          const end = Math.floor(length * (i + 1) / bars.length);
          let power = 0;
          for (let j = start; j < end; j++) power += samples[j] * samples[j];
          totalPower += power;
          const level = Math.sqrt(power / Math.max(1, end - start));
          bars[i].style.transform = `scaleY(${Math.min(1, 0.2 + level * 6).toFixed(3)})`;
        }
        meter.toggleAttribute("data-audible", Math.sqrt(totalPower / Math.max(1, length)) > 0.017);
      }

      function animateVoiceMeterLaunch(element, origin) {
        if (!origin || !element?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
        const target = element.getBoundingClientRect();
        if (!origin.width || !origin.height || !target.width || !target.height) return;
        const x = origin.left + origin.width / 2 - target.left - target.width / 2;
        const y = origin.top + origin.height / 2 - target.top - target.height / 2;
        const scale = Math.min(1, Math.min(origin.width, origin.height) / target.width);
        return element.animate([
          { transform: `translateX(-50%) translate(${x}px, ${y}px) scale(${scale})` },
          { transform: "translateX(-50%) translate(0px, 0px) scale(1)" },
        ], { duration: 280, easing: "cubic-bezier(.2,.75,.25,1)" });
      }

      function VoiceChatButton(props) {
        useI18n();
        const [status, setStatus] = react.useState("");
        const [active, setActive] = react.useState(false);
        const [meterVisible, setMeterVisible] = react.useState(true);
        const [speechOnset, setSpeechOnset] = react.useState(false);
        const [nativeSend, setNativeSend] = react.useState(null);
        const [composerCard, setComposerCard] = react.useState(null);
        const ref = react.useRef(null);
        const anchor = react.useRef(null);
        const voiceMeter = react.useRef(null);
        const meterElement = react.useRef(null);
        const launchOrigin = react.useRef(null);
        const input = props.useInput?.(value => value);
        const sessionBusy = props.useSession?.(value => !!(value?.running || value?.pendingSubmissions?.length)) || false;
        const taskBusy = sessionBusy || !!input?.queue?.length;
        const trajectory = props.useTrajectory?.(value => active ? value : null);
        const sessionId = props.sessionId;
        const actions = props.inputActions;
        const buttonLabel = active ? t("voiceChat.stop") : t("voiceChat.start");
        const available = !!(sessionId && actions?.submit && actions.setDraft && props.useInput && props.useTrajectory);
        const hasDraftContent = value => !!(value.draft?.trim() || value.attachmentIds?.length);
        const hasDraft = value => !value || hasDraftContent(value) ||
          (value.phase && value.phase !== "plain");
        const showVoiceSend = available && !taskBusy && !hasDraft(input);
        const showVoiceControl = available && (showVoiceSend || active);
        const canPortal = typeof reactDom?.createPortal === "function";
        const floatingMeter = available && active && canPortal && composerCard;
        const miniMeter = taskBusy || shared.speaking;
        const latest = react.useRef(null);
        latest.current = { input, trajectory, taskBusy, showVoiceSend };
        useSharedForce();

        (react.useLayoutEffect || react.useEffect)(() => {
          if (!floatingMeter) return;
          const origin = launchOrigin.current;
          launchOrigin.current = null;
          if (miniMeter) return;
          const animation = animateVoiceMeterLaunch(meterElement.current, origin);
          return () => animation?.cancel();
        }, [floatingMeter, miniMeter]);

        react.useEffect(() => {
          if (!showVoiceControl || !canPortal) return;
          const card = anchor.current?.closest("[data-composer-card]");
          if (!card) return;
          setComposerCard(card);
          const findSend = () => {
            const buttons = card.querySelectorAll('div[class*="_trailing"] button[class*="_primary"]:not(.dsh-tts-voice-send)');
            const button = buttons[buttons.length - 1];
            const idleSend = button?.matches(':disabled:not([data-sending]):not([aria-busy="true"])');
            setNativeSend(button && (active || idleSend) ? button : null);
          };
          findSend();
          const observer = new MutationObserver(findSend);
          observer.observe(card, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled", "data-sending", "aria-busy"] });
          return () => { observer.disconnect(); setNativeSend(null); };
        }, [showVoiceControl, active, canPortal, sessionId]);

        react.useEffect(() => {
          if (!showVoiceSend || !nativeSend?.parentElement) return;
          nativeSend.setAttribute("data-dsh-tts-replaced-send", "");
          return () => nativeSend.removeAttribute("data-dsh-tts-replaced-send");
        }, [showVoiceSend, nativeSend]);

        react.useEffect(() => {
          const runtime = ref.current;
          const reply = runtime?.reply;
          if (!reply || shared.voiceChat !== runtime) return;
          if (reply.trajectory !== trajectory) {
            reply.trajectory = trajectory;
            for (const node of trajectory?.eventNodes || []) {
              if (node.turn !== reply.turn || !isAssistantNode(node)) continue;
              reply.hasFinal = true;
              queueVoiceChatText(runtime, node, true);
            }
            if (trajectory?.partial?.turn === reply.turn) queueVoiceChatText(runtime, trajectory.partial, false);
          }
          runtime.playNext();
        }, [trajectory, active, taskBusy]);

        react.useEffect(() => {
          const onVisibility = () => { if (document.hidden) ref.current?.stop(); };
          document.addEventListener?.("visibilitychange", onVisibility);
          return () => {
            document.removeEventListener?.("visibilitychange", onVisibility);
            ref.current?.stop();
          };
        }, [sessionId]);

        async function start(button) {
          if (!latest.current.showVoiceSend || !canReadSession(sessionId)) return;
          shared.voiceChat?.stop();
          launchOrigin.current = button?.getBoundingClientRect() ?? null;
          stopIfSource("auto");
          const ctrl = new AbortController();
          const provider = shared.voiceInputProvider;
          const asrResource = shared.volcengineAsrResource;
          const requestAsr = (signal, action, id, audio) => requestVoiceChatAsr(provider, signal, action, id, audio, asrResource);
          const runtime = { sessionId, queue: [], reply: null, startingAudio: false };
          let context;
          let media;
          let processor;
          let source;
          let segment;
          let modeSync;
          let modeTimer;
          let modeRegistered = false;
          const modeToken = crypto.randomUUID();
          let recent = [];
          let voiced = 0;

          function syncMode(stopping = false) {
            modeSync = (modeSync || Promise.resolve()).then(async () => {
              if (stopping) {
                await sendVoiceChatMode("stop", sessionId, modeToken, false);
                return;
              }
              if (ctrl.signal.aborted) return;
              const audioTags = shared.liveTags && liveTagsEnabled(shared.provider);
              const action = modeRegistered ? "refresh" : "start";
              const response = await sendVoiceChatMode(action, sessionId, modeToken, audioTags);
              if (action === "start") modeRegistered = response.ok;
              if (action === "refresh" && response.status === 404 && !ctrl.signal.aborted)
                modeRegistered = (await sendVoiceChatMode("start", sessionId, modeToken, audioTags)).ok;
            }).catch(() => {});
            return modeSync;
          }

          function interrupt() {
            runtime.reply = null;
            runtime.queue.length = 0;
            stopIfSource("voice-chat");
          }
          runtime.syncMode = syncMode;
          runtime.interrupt = interrupt;
          runtime.stop = () => {
            if (ctrl.signal.aborted) return;
            ctrl.abort();
            launchOrigin.current = null;
            clearInterval(modeTimer);
            if (modeSync) void syncMode(true);
            if (segment) void requestAsr(undefined, "reset", segment.id).catch(() => {});
            if (processor) processor.onaudioprocess = null;
            processor?.disconnect();
            source?.disconnect();
            for (const track of media?.getTracks() || []) track.stop();
            if (context) void context.close().catch(() => {});
            listeners.delete(runtime.playNext);
            if (shared.voiceChat === runtime) shared.voiceChat = null;
            if (ref.current === runtime) ref.current = null;
            interrupt();
            setActive(false);
            setSpeechOnset(false);
            setStatus("");
          };

          runtime.playNext = () => {
            if (ctrl.signal.aborted || segment || runtime.startingAudio || shared.speaking) return;
            if (!runtime.queue.length) {
              const reply = runtime.reply;
              if (reply?.hasFinal && reply.trajectory === latest.current.trajectory &&
                  !latest.current.taskBusy && latest.current.trajectory?.partial?.turn !== reply.turn) {
                runtime.reply = null;
                setMeterVisible(false);
              }
              return;
            }
            runtime.startingAudio = true;
            void speakText(runtime.queue.shift(), "voice-chat", error => showToast(t("synthFail") + error, "error"), { sessionId })
              .finally(() => { runtime.startingAudio = false; runtime.playNext(); });
          };

          function fail(error) {
            if (ctrl.signal.aborted) return;
            runtime.stop();
            showToast(hostErrText(error, t("voiceChat.error")), "error");
          }

          async function drain(utterance) {
            if (utterance.busy || ctrl.signal.aborted) return;
            utterance.busy = true;
            try {
              while (utterance.frames.length && !ctrl.signal.aborted) {
                // Batch everything queued up to the host's 1 s feed limit, so a
                // slow round-trip is caught up in one request.
                let take = 0;
                let batch = 0;
                while (take < utterance.frames.length && batch + utterance.frames[take].length <= 16000) {
                  batch += utterance.frames[take].length;
                  take++;
                }
                const frames = utterance.frames.splice(0, Math.max(1, take));
                const samples = new Float32Array(frames.reduce((length, frame) => length + frame.length, 0));
                let offset = 0;
                for (const frame of frames) { samples.set(frame, offset); offset += frame.length; }
                const text = await requestAsr(ctrl.signal, "feed", utterance.id, samples);
                if (text && !ctrl.signal.aborted) setStatus(text);
              }
              if (!utterance.final || ctrl.signal.aborted) return;
              const text = (await requestAsr(ctrl.signal, "finish", utterance.id)).trim();
              if (text && !text.startsWith("/") && !ctrl.signal.aborted) await syncMode();
              if (ctrl.signal.aborted) return;
              segment = undefined;
              setStatus(text);
              if (!text || !canReadSession(sessionId)) return;
              if (hasDraft(latest.current.input)) { showToast(t("voiceChat.busy"), "warn"); return; }
              if (utterance.insertion && typeof actions.insertText === "function") {
                if (!actions.insertText(text, utterance.insertion)) { showToast(t("voiceChat.busy"), "warn"); return; }
              } else actions.setDraft(text);
              if (text.startsWith("/")) return;
              runtime.reply = { turn: voiceChatTurn(latest.current.trajectory) + 1, offsets: new Map() };
              actions.submit();
              setStatus("");
            } catch (error) {
              fail(error);
            } finally {
              utterance.busy = false;
            }
          }

          ref.current = shared.voiceChat = runtime;
          listeners.add(runtime.playNext);
          setActive(true);
          setMeterVisible(true);
          setStatus(provider === "zipformer2" ? t("voiceChat.preparingLocal") : t("voiceChat.preparing"));
          try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            try { context = new AudioContext({ sampleRate: 16000 }); }
            catch { context = new AudioContext(); }
            await context.resume();
            await requestAsr(ctrl.signal, "prepare");
            if (ctrl.signal.aborted) return;
            media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
            if (ctrl.signal.aborted) {
              for (const track of media.getTracks()) track.stop();
              return;
            }
            for (const track of media.getTracks()) track.addEventListener?.("ended", fail, { once: true, signal: ctrl.signal });
            await syncMode();
            if (ctrl.signal.aborted) return;
            modeTimer = setInterval(() => { void syncMode(); }, 10_000);
            const echoCancellation = media.getAudioTracks()[0]?.getSettings().echoCancellation === true;
            source = context.createMediaStreamSource(media);
            processor = context.createScriptProcessor(context.sampleRate > 32000 ? 4096 : 2048, 1, 1);
            processor.onaudioprocess = event => {
              if (ctrl.signal.aborted) return;
              if (shared.speaking && (shared.speakSource !== "voice-chat" || !echoCancellation)) {
                updateVoiceMeter(voiceMeter.current);
                recent = [];
                if (voiced) setSpeechOnset(false);
                voiced = 0;
                return;
              }
              const inputSamples = event.inputBuffer.getChannelData(0);
              updateVoiceMeter(voiceMeter.current, inputSamples);
              if (segment?.final) return;
              const ratio = context.sampleRate / 16000;
              const samples = new Float32Array(Math.floor(inputSamples.length / ratio));
              let power = 0;
              for (let i = 0; i < samples.length; i++) {
                const value = Math.max(-1, Math.min(1, inputSamples[Math.floor(i * ratio)]));
                samples[i] = value;
                power += value * value;
              }
              const loud = Math.sqrt(power / samples.length) > (shared.speaking ? 0.035 : 0.017);
              if (!segment) {
                recent.push(samples);
                if (recent.length > 3) recent.shift();
                // Show the meter during speech onset while waiting for a second
                // voiced frame to confirm an utterance and start transcription.
                if (loud !== (voiced > 0)) setSpeechOnset(loud);
                voiced = loud ? voiced + 1 : 0;
                if (voiced < 2) return;
                interrupt();
                setMeterVisible(true);
                setSpeechOnset(false);
                setStatus("");
                const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
                segment = { id, frames: recent, silence: 0, count: 0, insertion: actions.captureInsertion?.() };
                recent = [];
                voiced = 0;
              } else segment.frames.push(samples);
              segment.count += samples.length;
              segment.silence = loud ? 0 : segment.silence + samples.length;
              segment.final = segment.silence >= 16000 || segment.count >= 16000 * 30;
              // Allow up to 10 s of queued audio (a cold model load can stall the
              // first feeds) before giving up with a specific message.
              if (segment.frames.reduce((length, frame) => length + frame.length, 0) > 16000 * 10) fail(new LocalizedError(t("voiceChat.asrSlow")));
              else void drain(segment);
            };
            source.connect(processor);
            processor.connect(context.destination);
            setStatus("");
          } catch (error) {
            fail(error);
          }
        }

        if (!available) return null;
        const nativeSeat = showVoiceControl && nativeSend?.parentElement;
        const voiceButton = !taskBusy && showVoiceControl && (nativeSeat || active || !canPortal) ? react.createElement("button", {
          type: "button", className: nativeSeat ? nativeSend.className + " dsh-tts-voice-send" : "dsh-tts-auto-pill",
          "aria-pressed": active, "aria-label": buttonLabel,
          "data-active": active || undefined, title: buttonLabel,
          onClick: event => { if (ref.current) ref.current.stop(); else void start(event?.currentTarget); },
        }, VoiceChatIcon(active)) : null;
        const floating = floatingMeter ? "" : undefined;
        const mini = miniMeter ? "" : undefined;
        const meter = active ? react.createElement("svg", {
          className: "dsh-tts-voice-meter", width: 44, height: 44, viewBox: "0 0 44 44",
          ref: meterElement,
          "data-floating": floating, "data-mini": mini, "aria-hidden": true,
          "data-hidden": meterVisible || miniMeter || speechOnset ? undefined : "",
          "data-compact": input && !hasDraftContent(input) && input.phase !== "claimed" ? "" : undefined,
        },
          react.createElement("circle", { cx: 22, cy: 22, r: 22, fill: "var(--dsw-alias-button-info-fill)" }),
          react.createElement("g", { className: "dsh-tts-voice-meter-wave", ref: voiceMeter, fill: "var(--dsw-alias-label-on-color)" },
            ...Array.from({ length: 7 }, (_, i) => react.createElement("rect", {
              key: i, className: "dsh-tts-voice-meter-bar", x: 9 + 4 * i, y: 11, width: 2, height: 22, rx: 1,
              style: { animationDelay: `${-i * 120}ms` },
            })),
          ),
        ) : null;
        const caption = active ? react.createElement("span", {
          className: "dsh-tts-voice-caption", "data-floating": floating, "data-mini": mini, role: "status",
        }, status && react.createElement("span", { title: status }, status)) : null;
        return react.createElement(react.Fragment, null,
          react.createElement("span", { ref: anchor, hidden: true }),
          nativeSeat && voiceButton ? reactDom.createPortal(voiceButton, nativeSeat) : voiceButton,
          floatingMeter ? reactDom.createPortal(react.createElement(react.Fragment, null, meter, caption), composerCard) : meter,
          floatingMeter ? null : caption,
          active && shared.speakSource === "voice-chat" && react.createElement("div", { className: "dsh-tts-path" },
            react.createElement("button", {
              type: "button", className: "dsh-tts-auto-pill", onClick: () => ref.current?.interrupt(),
            }, t("voiceChat.interrupt")),
          ),
        );
      }

      slots.inject("conversation.input.left", () =>
        slots.register({ name: "conversation.input.left", id: "tts-voice-chat", order: 21 }, VoiceChatButton),
      );

      // ---------- 2) assistant-actions: per-message read-aloud button ----------
      // Robust counterpart of the auto-read fix: the button used to resolve
      // text only via useSession(s => s.nodes) + kind/messageId/blocks. Any
      // host skew left plain === "" which forced `disabled` -> a permanently
      // grey, unclickable button (while preview/TTS itself was healthy). Now
      // the button resolves from direct props, any snapshot shape, and the
      // surrounding DOM, and stays clickable so a failure surfaces a toast
      // instead of a dead control.
      function ReadAloudButton(props) {
        useI18n();
        useSharedForce();
        const snaps = collectSnaps(props);
        const raw = resolveMessageText(props, snaps);
        const btnRef = react.useRef(null);
        // Session this message belongs to (session-scoped slots receive it as
        // a plain prop). The archived-session guard needs it to know WHICH
        // session must stop when it leaves the workspace.
        const sessionId = (props && props.sessionId) ||
          (snaps.length && snaps[0].snap && snaps[0].snap.sessionId) || null;
        const [domText, setDomText] = react.useState("");
        react.useEffect(() => {
          if (raw && raw.trim()) return;
          let t = "";
          try {
            t = domTextForEl(btnRef.current);
          } catch (e) { t = ""; }
          if (t && t !== domText) setDomText(t);
        });
        const hasRaw = !!raw?.trim();
        const plain = plainText(hasRaw ? raw : domText);
        const resolveTarget = () => {
          if (plain || hasRaw) return plain;
          try {
            return plainText(domTextForEl(btnRef.current));
          } catch (e) { return ""; }
        };
        const isPlaying =
          shared.speaking && !!plain && shared.currentText === plain;
        const cp = shared.chunkProgress;
        const playingLabel = isPlaying
          ? cp && cp.total > 1
            ? t("stopRead.part.lead") + cp.index + "/" + cp.total + t("stopRead.part.tail", { total: cp.total })
            : t("stopRead")
          : t("readThisMessage");
        const onClick = () => {
          const target = resolveTarget();
          if (!target) {
            if (hasRaw) return;
            showToast(t("synthFail") + t("emptyText"), "error");
            return;
          }
          // Anchor the real message element: climb from the button to the
          // nearest ancestor holding the message text AND a real box.
          let messageEl = null;
          try {
            let el = btnRef.current ? btnRef.current.parentElement : null;
            let best = null;
            let depth = 0;
            // Prefer the flowItem (single message item) over the column root:
            // the column holds the whole conversation. A message class can
            // identify the right root even if its body is virtualized.
            const ITEM_RE = /flowitem|flow-item|message|msg-item|chat-item|list-item/i;
            while (el && depth < 10) {
              let len = 0;
              let h = 0;
              try { len = ((el.innerText || el.textContent) || "").trim().length; } catch (e) {}
              try { h = el.getBoundingClientRect ? el.getBoundingClientRect().height : 0; } catch (e) {}
              const cls = String(el.className || "");
              if (h > 60 && (ITEM_RE.test(cls) || (len > 100 && len < Math.max(800, target.length * 3)))) {
                best = el;
                if (ITEM_RE.test(cls)) break;
              }
              if (len > Math.max(500, target.length * 0.6) && h > 60 && !/column|list|container|scroll|content/i.test(cls)) break;
              el = el.parentElement;
              depth++;
            }
            messageEl = best;
          } catch (e) {}
          speakText(target, "manual", msg => {
            // With another provider offer one-click "read with Edge instead" —
            // always available, independent of the opt-in auto-fallback toggle.
            const action =
              shared.provider !== "edge-tts"
                ? {
                    label: t("toast.useEdge"),
                    onClick: () =>
                      speakText(target, "manual", null, { provider: "edge-tts", sessionId }),
                  }
                : null;
            showToast(t("synthFail") + msg, "error", action);
          }, { sessionId, messageEl });
        };
        const controls = isPlaying
          ? [
              ...(cp && cp.total > 1
                ? [
                    react.createElement(
                      "span",
                      {
                        className: "dsh-tts-chunk-pill",
                        "data-tts-tip": playingLabel,
                        "aria-hidden": true,
                      },
                      cp.index + "/" + cp.total,
                    ),
                  ]
                : []),
              react.createElement(
                "button",
                {
                  type: "button",
                  className: "dsh-tts-action dsh-tts-mini-pause",
                  "aria-label": shared.paused ? t("mini.resume") : t("mini.pause"),
                  "data-tts-tip": shared.paused ? t("mini.resume") : t("mini.pause"),
                  onClick: e => {
                    e.stopPropagation();
                    togglePause();
                  },
                },
                shared.paused ? PlayIcon() : PauseIcon(),
              ),
              react.createElement(
                "button",
                {
                  type: "button",
                  className: "dsh-tts-action dsh-tts-mini-speed",
                  "aria-label": t("mini.speed"),
                  "data-tts-tip": t("mini.speedTip"),
                  onClick: e => {
                    e.stopPropagation();
                    cycleSpeed();
                  },
                },
                react.createElement(
                  "span",
                  { className: "dsh-tts-speed-label" },
                  formatRate(shared.rate),
                ),
              ),
            ]
          : [];
        // NOTE: no `disabled` here on purpose. An empty lookup used to freeze
        // the button grey and unclickable with zero feedback; now a click
        // re-resolves (props + DOM) and toasts when there is truly no text.
        return react.createElement(
          "div",
          { className: "dsh-tts-mini", ref: btnRef },
          ...controls,
          react.createElement(
            "button",
            {
              type: "button",
              className: "dsh-tts-action dsh-tts-reply-read",
              "data-active": isPlaying || undefined,
              "aria-label": playingLabel,
              "data-tts-tip": playingLabel,
              onClick: onClick,
            },
            isPlaying ? EqualizerIcon() : SpeakerIcon({ size: 20 }),
          ),
        );
      }
      slots.inject("conversation.chat.assistant-actions", () =>
        slots.register(
          {
            name: "conversation.chat.assistant-actions",
            key: "tts-read",
            id: "tts-read",
            order: 20,
          },
          ReadAloudButton,
        ),
      );

      // ---------- 3) settings.plugins.tab: voice settings panel ----------
      const edgeVoices = () => [
        ["zh-CN-XiaoxuanNeural", t("voice.xiaoxuan")],
        ["zh-CN-XiaoyiNeural", t("voice.xiaoyi")],
        ["zh-CN-YunxiNeural", t("voice.yunxi")],
        ["zh-CN-YunyangNeural", t("voice.yunyang")],
        ["zh-CN-XiaoxiaoNeural", t("voice.xiaoxiao")],
        ["zh-CN-YunjianNeural", t("voice.yunjian")],
        ["zh-CN-YunxiaNeural", t("voice.yunxia")],
        [
          "zh-CN-liaoning-XiaobeiNeural",
          t("voice.xiaobei"),
        ],
        [
          "zh-CN-shaanxi-XiaoniNeural",
          t("voice.xiaoni"),
        ],
        ["zh-TW-HsiaoChenNeural", t("voice.hsiaochen")],
        ["zh-TW-HsiaoYuNeural", t("voice.hsiaoyu")],
        ["zh-TW-YunJheNeural", t("voice.yunjhe")],
        ["zh-HK-HiuGaaiNeural", t("voice.hiugaai")],
        ["zh-HK-HiuMaanNeural", t("voice.hiumaan")],
        ["zh-HK-WanLungNeural", t("voice.wanlung")],
        ["en-US-AriaNeural", "Aria（en-US-AriaNeural）"],
        ["en-US-JennyNeural", "Jenny（en-US-JennyNeural）"],
        ["en-US-GuyNeural", "Guy（en-US-GuyNeural）"],
        ["en-GB-SoniaNeural", "Sonia（en-GB-SoniaNeural）"],
        ["ja-JP-NanamiNeural", t("voice.nanami")],
        ["ko-KR-SunHiNeural", "SunHi（ko-KR-SunHiNeural）"],
        ["fr-FR-DeniseNeural", "Denise（fr-FR-DeniseNeural）"],
        ["ru-RU-SvetlanaNeural", t("voice.svetlana")],
        ["ru-RU-DmitryNeural", t("voice.dmitry")],
      ];

      function VoiceTagReference({ provider, supportsTags, taggedPreview }) {
        const [, redrawTags] = react.useState(0);
        const changeTags = (key, value) => {
          shared[key] = value;
          saveSettings("read");
          redrawTags(tick => tick + 1);
          void shared.voiceChat?.syncMode?.();
        };
        useI18n();
        const [open, setOpen] = react.useState(false);
        const [groups, setGroups] = react.useState(null);
        const [failed, setFailed] = react.useState(false);
        const [retry, setRetry] = react.useState(0);
        react.useEffect(() => {
          if (!open || groups) return;
          const controller = new AbortController();
          setFailed(false);
          fetch("/dsh-tts-api/voice-tags", { signal: controller.signal })
            .then(response => {
              if (!response.ok) throw new Error("Voice tag reference unavailable");
              return response.json();
            })
            .then(data => {
              if (!Array.isArray(data.groups)) throw new Error("Invalid voice tag reference");
              if (!controller.signal.aborted) setGroups(data.groups);
            })
            .catch(() => { if (!controller.signal.aborted) setFailed(true); });
          return () => controller.abort();
        }, [open, groups, retry]);
        const locale = resolveLocale();
        return react.createElement("div", { className: "dsh-tts-module dsh-tts-module-stack" },
          react.createElement("div", { className: "dsh-tts-module" },
            react.createElement("div", { className: "dsh-tts-module-info" },
              react.createElement("div", { className: "dsh-tts-module-title" }, t("voiceTags.enabled")),
            ),
            react.createElement(TtsSwitch, {
              label: t("voiceTags.enabled"), checked: supportsTags && shared.liveTags, disabled: !supportsTags,
              onChange: enabled => changeTags("liveTags", enabled),
            }),
          ),
          supportsTags && shared.liveTags && react.createElement("div", { className: "dsh-tts-module" },
            react.createElement("div", { className: "dsh-tts-module-info" },
              react.createElement("div", { className: "dsh-tts-module-title" }, t("voiceTags.amount")),
              react.createElement("div", { className: "dsh-tts-module-desc" },
                shared.tagAmount === "low" ? t("voiceTags.lowHint")
                  : shared.tagAmount === "high" ? t("voiceTags.highHint") : t("voiceTags.mediumHint")),
            ),
            react.createElement(TtsSelect, {
              label: t("voiceTags.amount"), value: shared.tagAmount,
              options: [["low", t("voiceTags.low")], ["medium", t("voiceTags.medium")], ["high", t("voiceTags.high")]],
              onChange: value => changeTags("tagAmount", value),
            }),
          ),
          react.createElement("div", { className: "dsh-tts-tag-heading" },
            react.createElement("div", { className: "dsh-tts-module-info" },
              react.createElement("div", { className: "dsh-tts-module-desc" },
                !supportsTags ? t("voiceTags.referenceHelp") : !shared.liveTags ? t("voiceTags.off")
                  : !taggedPreview ? t("voiceTags.liveHelp") : provider === "elevenlabs" ? t("voiceTags.elevenHelp") : t("voiceTags.fishHelp")),
            ),
            react.createElement(SettingsButton, {
              className: "dsh-tts-browse dsh-tts-settings-action", size: "sm",
              "aria-expanded": open, onClick: () => setOpen(value => !value),
            }, open ? t("voiceTags.collapse") : t("voiceTags.expand")),
          ),
          open && groups ? react.createElement("div", {
            className: "dsh-tts-tag-list", role: "region", tabIndex: 0, "aria-label": t("voiceTags.title"),
          }, groups.map(group => react.createElement("section", { className: "dsh-tts-tag-group", key: group.id },
            react.createElement("h3", { className: "dsh-tts-tag-group-title" }, group.title[locale]),
            react.createElement("dl", { className: "dsh-tts-tag-items" },
              group.tags.map(({ tag, zh, en }) => react.createElement(react.Fragment, { key: tag },
                react.createElement("dt", null, tag),
                react.createElement("dd", null, locale === "zh" ? zh : en),
              )),
            ),
          ))) : open && failed ? react.createElement("div", { className: "dsh-tts-tag-error" },
            react.createElement("span", { role: "alert", className: "dsh-tts-error" }, t("voiceTags.error")),
            react.createElement(SettingsButton, { size: "sm", onClick: () => setRetry(value => value + 1) }, t("voiceTags.retry")),
          ) : open ? react.createElement("div", { className: "dsh-tts-status", role: "status" }, t("voiceTags.loading")) : null,
        );
      }

      function useAsrKeySettings({ enabled, endpoint, refresh, resource, readError, connectionError, verifiedMessage }) {
        const [asrKeyStatus, setAsrKeyStatus] = react.useState({ configured: null, error: "" });
        const [asrKeyDraft, setAsrKeyDraft] = react.useState("");
        const [asrKeyEditing, setAsrKeyEditing] = react.useState(false);
        const [asrKeyBusy, setAsrKeyBusy] = react.useState(false);
        const verifyingAsrKey = react.useRef(false);
        react.useEffect(() => {
          if (!enabled) return;
          const ctrl = new AbortController();
          (async () => {
            try {
              const r = await fetch(endpoint, { signal: ctrl.signal, cache: "no-store" });
              const data = await r.json().catch(() => null);
              if (!r.ok || typeof data?.configured !== "boolean") {
                throw new LocalizedError(ttsKeyErrorText(r.status, data, readError));
              }
              if (!ctrl.signal.aborted && !verifyingAsrKey.current) setAsrKeyStatus({ configured: data.configured, error: "" });
            } catch (error) {
              if (!ctrl.signal.aborted && !verifyingAsrKey.current) {
                setAsrKeyStatus(previous => ({ configured: previous.configured ?? false, error: hostErrText(error, readError) }));
              }
            }
          })();
          return () => ctrl.abort();
        }, [enabled, endpoint, refresh, readError]);
        const verify = async () => {
          const apiKey = asrKeyDraft.trim();
          if (!apiKey || verifyingAsrKey.current) return;
          verifyingAsrKey.current = true;
          setAsrKeyBusy(true);
          setAsrKeyStatus(old => ({ ...old, error: "" }));
          try {
            const r = await fetch(endpoint, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ apiKey, resource }),
            });
            const data = await r.json().catch(() => null);
            if (!r.ok || data?.verified !== true) {
              throw new LocalizedError(ttsKeyErrorText(r.status, data, connectionError));
            }
            setAsrKeyDraft("");
            setAsrKeyEditing(false);
            setAsrKeyStatus({ configured: true, error: "" });
            showToast(verifiedMessage, "ok");
          } catch (error) {
            setAsrKeyStatus(old => ({ ...old, error: hostErrText(error, connectionError) }));
          } finally {
            verifyingAsrKey.current = false;
            setAsrKeyBusy(false);
          }
        };

        return {
          status: asrKeyStatus, setStatus: setAsrKeyStatus,
          draft: asrKeyDraft, setDraft: setAsrKeyDraft,
          editing: asrKeyEditing, setEditing: setAsrKeyEditing,
          busy: asrKeyBusy, verify,
        };
      }

      function VoiceSettingsPanel() {
        useI18n();
        useSharedForce();
        const [voice, setVoice] = react.useState(shared.voice);
        // Preview text is remembered locally: re-opening settings or reloading
        // should not throw away the sentence you were tuning.
        const PREVIEW_TEXT_KEY = "dsh-tts-preview-text";
        const [customPreview, setPreview] = react.useState(() => {
          try {
            const v = globalThis.localStorage && globalThis.localStorage.getItem(PREVIEW_TEXT_KEY);
            if (typeof v === "string" && v !== "") return v;
          } catch (e) { /* private mode */ }
          return null;
        });
        const preview = customPreview ?? (useTaggedPreview() ? t("preview.defaultTaggedText") : t("preview.defaultText"));
        const setPreviewText = v => {
          setPreview(v);
          try {
            if (globalThis.localStorage) globalThis.localStorage.setItem(PREVIEW_TEXT_KEY, String(v));
          } catch (e) { /* non-fatal */ }
        };
        const [volcenginePromptPreview, setVolcenginePromptPreview] = react.useState(false);
        const [volcenginePromptDraft, setVolcenginePromptDraft] = react.useState("");
        const [playingText, setPlayingText] = react.useState(null);
        const [error, setError] = react.useState(null);
        const errorTimer = react.useRef(null);
        const isPreviewPlaying =
          shared.speaking &&
          !!playingText &&
          shared.currentText === playingText;
        react.useEffect(() => {
          if (!shared.speaking) setPlayingText(null);
        }, [shared.speaking]);
        const changeVoice = v => {
          const next = typeof v === "string" ? v : v.target.value;
          shared.voice = next;
          saveSettings("voice");
          setVoice(next);
        };
        const [dataDir, setDataDir] = react.useState("");
        const dataDirRequest = react.useRef(null);
        const getDataDir = () => {
          if (!dataDirRequest.current) {
            dataDirRequest.current = fetch("/dsh-tts-api/data-dir")
              .then(r => r.ok ? r.json() : null)
              .then(d => typeof d?.dir === "string" ? d.dir : "")
              .catch(() => "")
              .then(dir => {
                if (!dir) dataDirRequest.current = null;
                return dir;
              });
          }
          return dataDirRequest.current;
        };
        const [cacheInfo, setCacheInfo] = react.useState(null);
        const fmtBytes = n => {
          const v = Number(n) || 0;
          if (v >= 1024 * 1024) return (v / (1024 * 1024)).toFixed(1) + " MB";
          if (v >= 1024) return Math.round(v / 1024) + " KB";
          return v + " B";
        };
        const refreshCacheInfo = () => {
          fetch("/dsh-tts-api/cache-info")
            .then(r => r.json().catch(() => null))
            .then(d => { if (d && d.ok) setCacheInfo(d); })
            .catch(() => {});
        };
        react.useEffect(() => {
          let dead = false;
          getDataDir().then(dir => { if (!dead && dir) setDataDir(dir); });
          refreshCacheInfo();
          return () => { dead = true; };
        }, []);
        const openDataDir = async () => {
          try {
            const r = await fetch("/dsh-tts-api/open-data-dir", { method: "POST" });
            const d = await r.json().catch(() => null);
            if (!r.ok || !d || d.error) throw new LocalizedError(hostErrText(d, t("settings.dataDirFail")));
          } catch (e) {
            showToast(hostErrText(e, t("settings.dataDirFail")), "error");
          }
        };
        const clearSynthCache = async () => {
          try {
            const r = await fetch("/dsh-tts-api/cache-clear", { method: "POST" });
            const d = await r.json().catch(() => null);
            if (!r.ok || !d || d.error) throw new LocalizedError(hostErrText(d, t("settings.cacheClearFail")));
            if (d.after) setCacheInfo(Object.assign({ ok: true }, d.after));
            showToast(t("settings.cacheCleared", { files: (d.cleared && d.cleared.files) || 0 }), "ok");
          } catch (e) {
            showToast(hostErrText(e, t("settings.cacheClearFail")), "error");
          }
        };
        const askClearCache = () => {
          showToast(t("settings.cacheClearAsk"), "warn", { label: t("settings.cacheClearDo"), onClick: clearSynthCache });
        };
        const showError = msg => {
          if (errorTimer.current) {
            clearTimeout(errorTimer.current);
            errorTimer.current = null;
          }
          setError(msg);
          if (msg) {
            errorTimer.current = setTimeout(() => {
              setError(null);
              errorTimer.current = null;
            }, 5000);
          }
        };
        const onPreview = () => {
          const volcenginePrompt = shared.provider === "volcengine" && volcenginePromptPreview;
          const target = volcenginePrompt ? volcenginePromptDraft.trim() : plainText(preview);
          if (!target) {
            showError(t("preview.emptyError"));
            return;
          }
          if (isPreviewPlaying) {
            stopSpeaking();
            setPlayingText(null);
            return;
          }
          showError(null);
          setBreezeSample(null);
          const instruction = shared.breeze.instruction;
          setPlayingText(target);
          // speakText already reports every real failure through onError with
          // a localized message; the returned promise only
          // resets the preview state here (avoiding double-display).
          // fresh: a preview is a settings probe — never play a URL cached
          // before the user changed weights/voice/parameters.
          speakText(target, "manual", msg =>
            showError(t("synthFail") + msg),
          { fresh: true, volcenginePrompt }).then(r => {
            if (r && !r.ok) setPlayingText(null);
            if (r?.ok && r.breezeToken) setBreezeSample({ token: r.breezeToken, instruction, target });
            if (r?.chunked && shared.provider === "breeze-tts2" && shared.breeze.mode === "design" && instruction.trim())
              showError(t("host.breezePreview"));
          });
        };
        const voiceOptions = edgeVoices()
          .filter(v => !shared.removedVoices.has(v[0]))
          .map(v => [v[0], v[1]]);
        const [provider, setProvider] = react.useState(shared.provider);
        const changeProvider = v => {
          const next = typeof v === "string" ? v : v.target.value;
          shared.provider = next;
          saveSettings("provider");
          setProvider(next);
        };
        const [, setElevenLabsTick] = react.useState(0);
        const [elevenLabsRefresh, setElevenLabsRefresh] = react.useState(0);
        const [elevenLabsVoices, setElevenLabsVoices] = react.useState({ voices: [], loading: false, error: "", noKey: false });
        const [elevenLabsKeyDraft, setElevenLabsKeyDraft] = react.useState("");
        const [elevenLabsKeyStatus, setElevenLabsKeyStatus] = react.useState({ configured: null, error: "" });
        const [elevenLabsKeyBusy, setElevenLabsKeyBusy] = react.useState(false);
        const [elevenLabsKeyEditing, setElevenLabsKeyEditing] = react.useState(false);
        const verifyingElevenLabsKey = react.useRef(false);
        const ttsKeyErrorText = (status, data, fallback) => {
          const translated = hostErrText(data, "");
          if (translated) return translated;
          if (status === 404 || status === 405) return t("elevenlabs.keyEndpointUnavailable");
          if (status === 401 || status === 403) return t("elevenlabs.keyEndpointAuth");
          return fallback;
        };
        react.useEffect(() => {
          if (provider !== "elevenlabs") return;
          const ctrl = new AbortController();
          (async () => {
            try {
              const r = await fetch("/dsh-tts-api/elevenlabs-key", { signal: ctrl.signal, cache: "no-store" });
              const data = await r.json().catch(() => null);
              const configured = data?.configured ?? data?.verified;
              if (!r.ok || typeof configured !== "boolean") {
                throw new LocalizedError(ttsKeyErrorText(r.status, data, t("host.elevenlabsKeyRead")));
              }
              if (!ctrl.signal.aborted) {
                setElevenLabsKeyStatus(prev => prev.configured ? prev : { configured, error: "" });
              }
            } catch (error) {
              if (!ctrl.signal.aborted) {
                setElevenLabsKeyStatus(prev => prev.configured ? prev : { configured: false, error: hostErrText(error, t("host.elevenlabsKeyRead")) });
              }
            }
          })();
          return () => ctrl.abort();
        }, [provider]);
        const verifyElevenLabsKey = async () => {
          const apiKey = elevenLabsKeyDraft.trim();
          if (!apiKey || verifyingElevenLabsKey.current) return;
          verifyingElevenLabsKey.current = true;
          setElevenLabsKeyBusy(true);
          setElevenLabsKeyStatus(previous => ({ ...previous, error: "" }));
          try {
            const r = await fetch("/dsh-tts-api/elevenlabs-key", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ apiKey, voice: shared.elevenlabs.voice, model: shared.elevenlabs.model }),
            });
            const data = await r.json().catch(() => null);
            if (!r.ok || data?.verified !== true) {
              throw new LocalizedError(ttsKeyErrorText(r.status, data, t("host.elevenlabsFailed")));
            }
            setElevenLabsKeyDraft("");
            setElevenLabsKeyEditing(false);
            setElevenLabsKeyStatus({ configured: true, error: "" });
            setElevenLabsRefresh(n => n + 1);
            showToast(t("elevenlabs.keyVerified"), "ok");
          } catch (error) {
            setElevenLabsKeyStatus(previous => ({ ...previous, error: hostErrText(error, t("host.elevenlabsFailed")) }));
          } finally {
            verifyingElevenLabsKey.current = false;
            setElevenLabsKeyBusy(false);
          }
        };
        const setElevenLabs = (key, value) => {
          shared.elevenlabs[key] = value;
          saveSettings("elevenlabs");
          setElevenLabsTick(n => n + 1);
        };
        react.useEffect(() => {
          if (provider !== "elevenlabs") return;
          const ctrl = new AbortController();
          setElevenLabsVoices(prev => ({ ...prev, loading: true, error: "" }));
          (async () => {
            try {
              const r = await fetch("/dsh-tts-api/elevenlabs-voices", { signal: ctrl.signal });
              const data = await r.json().catch(() => null);
              if (ctrl.signal.aborted) return;
              if (!r.ok || !Array.isArray(data?.voices)) {
                const noKey = data?.i18n?.code === "host.elevenlabsNoKey";
                setElevenLabsVoices(prev => ({
                  ...prev,
                  loading: false,
                  error: hostErrText(data, t("host.elevenlabsFailed")),
                  noKey,
                }));
                return;
              }
              setElevenLabsVoices({ voices: data.voices, loading: false, error: "", noKey: false });
            } catch {
              if (!ctrl.signal.aborted) {
                setElevenLabsVoices(prev => ({ ...prev, loading: false, error: t("host.elevenlabsFailed"), noKey: false }));
              }
            }
          })();
          return () => ctrl.abort();
        }, [provider, elevenLabsRefresh]);

        const [, setFishAudioTick] = react.useState(0);
        const [fishAudioRefresh, setFishAudioRefresh] = react.useState(0);
        const [fishAudioVoices, setFishAudioVoices] = react.useState({ voices: [], loading: false, error: "", noKey: false });
        const [fishAudioKeyDraft, setFishAudioKeyDraft] = react.useState("");
        const [fishAudioKeyStatus, setFishAudioKeyStatus] = react.useState({ configured: null, error: "" });
        const [fishAudioKeyBusy, setFishAudioKeyBusy] = react.useState(false);
        const [fishAudioKeyEditing, setFishAudioKeyEditing] = react.useState(false);
        const verifyingFishAudioKey = react.useRef(false);
        react.useEffect(() => {
          if (provider !== "fish-audio") return;
          const ctrl = new AbortController();
          (async () => {
            try {
              const response = await fetch("/dsh-tts-api/fish-audio-key", { signal: ctrl.signal, cache: "no-store" });
              const data = await response.json().catch(() => null);
              if (!response.ok || typeof data?.configured !== "boolean") {
                throw new LocalizedError(ttsKeyErrorText(response.status, data, t("host.fishAudioKeyRead")));
              }
              if (!ctrl.signal.aborted && !verifyingFishAudioKey.current) {
                setFishAudioKeyStatus({ configured: data.configured, error: "" });
              }
            } catch (error) {
              if (!ctrl.signal.aborted && !verifyingFishAudioKey.current) {
                setFishAudioKeyStatus(prev => prev.configured ? prev : { configured: false, error: hostErrText(error, t("host.fishAudioKeyRead")) });
              }
            }
          })();
          return () => ctrl.abort();
        }, [provider, fishAudioRefresh]);

        const [, setBreezeTick] = react.useState(0);
        const [breezeRefresh, setBreezeRefresh] = react.useState(0);
        const [breezeCatalog, setBreezeCatalog] = react.useState({ voices: [], online: null });
        const [breezeDraft, setBreezeDraft] = react.useState(null);
        const [breezeSample, setBreezeSample] = react.useState(null);
        const [breezeName, setBreezeName] = react.useState("");
        const [savingVoice, setSavingVoice] = react.useState(false);
        const [breezeTesting, setBreezeTesting] = react.useState(false);
        const [breezeError, setBreezeError] = react.useState("");
        const breezeSaved = { host: breezeCatalog.host ?? "127.0.0.1", port: String(breezeCatalog.port ?? 7860) };
        const breezeAddress = breezeDraft || breezeSaved;
        const breezeDirty = breezeAddress.host !== breezeSaved.host || breezeAddress.port !== breezeSaved.port;
        const editAddress = (key, value) => {
          setBreezeDraft({ ...breezeAddress, [key]: value });
          setBreezeError("");
        };
        const testBreeze = async () => {
          if (breezeTesting) return;
          setBreezeTesting(true);
          setBreezeError("");
          try {
            const response = await fetch("/dsh-tts-api/breeze-connection", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ host: breezeAddress.host.trim(), port: breezeAddress.port.trim() }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || data?.online !== true)
              throw new LocalizedError(hostErrText(data, t("host.breezeOffline")));
            setBreezeCatalog(prev => ({ ...prev, ...data }));
            setBreezeRefresh(n => n + 1);
            setBreezeDraft(null);
            showToast(t("breeze.saved"), "ok");
          } catch (error) {
            setBreezeError(hostErrText(error, t("host.breezeOffline")));
          } finally { setBreezeTesting(false); }
        };
        const saveBreezeVoice = async () => {
          if (!breezeSample || savingVoice || !breezeName.trim()) return;
          setSavingVoice(true);
          const name = breezeName.trim();
          try {
            const response = await fetch("/dsh-tts-api/breeze-save", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name, token: breezeSample.token }),
            });
            const data = await response.json();
            if (!response.ok || !data?.voices?.includes(name)) {
              showError(hostErrText(data, t("host.breezeWrite")));
              return;
            }
            setBreezeCatalog(prev => ({ ...prev, voices: data.voices }));
            setBreezeRefresh(n => n + 1);
            setBreezeName("");
            setBreezeSample(null);
            Object.assign(shared.breeze, { mode: "clone", reference: name, style: "" });
            saveSettings("breeze");
            showToast(t("breeze.voiceSaved"), "ok");
          } catch {
            showError(t("host.breezeWrite"));
          } finally { setSavingVoice(false); }
        };
        const updateBreeze = (key, value) => {
          shared.breeze[key] = value;
          saveSettings("breeze");
          setBreezeTick(n => n + 1);
        };
        react.useEffect(() => {
          if (provider !== "breeze-tts2") return;
          const ctrl = new AbortController();
          setBreezeCatalog(prev => ({ ...prev, online: null }));
          fetch("/dsh-tts-api/breeze-voices", { signal: ctrl.signal, cache: "no-store" })
            .then(async response => {
              if (!response.ok) throw new Error();
              const data = await response.json();
              if (!ctrl.signal.aborted) setBreezeCatalog(data);
            })
            .catch(() => {
              if (!ctrl.signal.aborted) setBreezeCatalog(prev => ({ ...prev, online: false }));
            });
          return () => ctrl.abort();
        }, [provider, breezeRefresh]);

        const [minimaxRefresh, setMinimaxRefresh] = react.useState(0);
        const [minimaxCatalog, setMinimaxCatalog] = react.useState({ voices: [], loading: false, error: "" });
        const [minimaxKeyStatus, setMinimaxKeyStatus] = react.useState({ configured: null, error: "" });
        const [minimaxKeyDraft, setMinimaxKeyDraft] = react.useState("");
        const [minimaxKeyEditing, setMinimaxKeyEditing] = react.useState(false);
        const [minimaxKeyBusy, setMinimaxKeyBusy] = react.useState(false);
        const [minimaxManualVoice, setMinimaxManualVoice] = react.useState(false);
        const [, setMinimaxTick] = react.useState(0);
        const verifyingMinimaxKey = react.useRef(false);
        const setMinimax = (key, value) => {
          shared.minimax[key] = value;
          saveSettings("minimax");
          setMinimaxTick(n => n + 1);
        };
        react.useEffect(() => {
          if (provider !== "minimax") return;
          const ctrl = new AbortController();
          setMinimaxCatalog(prev => ({ ...prev, loading: true, error: "" }));
          (async () => {
            try {
              const response = await fetch("/dsh-tts-api/minimax-voices", { signal: ctrl.signal, cache: "no-store" });
              const data = await response.json().catch(() => null);
              if (ctrl.signal.aborted) return;
              if (response.ok && Array.isArray(data?.voices)) {
                setMinimaxCatalog({ voices: data.voices, loading: false, error: "" });
                if (!verifyingMinimaxKey.current) setMinimaxKeyStatus({ configured: true, error: "" });
                return;
              }
              const code = data?.i18n?.code;
              const missing = code === "host.minimaxNoKey";
              const rejected = code === "host.minimaxAuth";
              const message = ttsKeyErrorText(response.status, data, t("host.minimaxFailed"));
              if ((missing || rejected) && !verifyingMinimaxKey.current) {
                setMinimaxKeyStatus({ configured: false, error: missing ? "" : message });
              }
              setMinimaxCatalog(prev => ({ ...prev, loading: false, error: missing || rejected ? "" : message }));
            } catch {
              if (!ctrl.signal.aborted) {
                setMinimaxCatalog(prev => ({ ...prev, loading: false, error: t("host.minimaxFailed") }));
              }
            }
          })();
          return () => ctrl.abort();
        }, [provider, minimaxRefresh]);
        const verifyMinimaxKey = async () => {
          const apiKey = minimaxKeyDraft.trim();
          if (!apiKey || verifyingMinimaxKey.current) return;
          verifyingMinimaxKey.current = true;
          setMinimaxKeyBusy(true);
          setMinimaxKeyStatus(prev => ({ ...prev, error: "" }));
          try {
            const response = await fetch("/dsh-tts-api/minimax-key", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ apiKey }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || data?.verified !== true) {
              throw new LocalizedError(ttsKeyErrorText(response.status, data, t("host.minimaxKeyFailed")));
            }
            setMinimaxKeyDraft("");
            setMinimaxKeyEditing(false);
            setMinimaxKeyStatus({ configured: true, error: "" });
            setMinimaxRefresh(n => n + 1);
            showToast(t("minimax.keyVerified"), "ok");
          } catch (error) {
            setMinimaxKeyStatus(prev => ({ ...prev, error: hostErrText(error, t("host.minimaxKeyFailed")) }));
          } finally {
            verifyingMinimaxKey.current = false;
            setMinimaxKeyBusy(false);
          }
        };

        const useVolcengineAsr = shared.voiceInputProvider === "volcengine";
        const useFishAudioAsr = shared.voiceInputProvider === "fish-audio";
        const volcengineAsrKey = useAsrKeySettings({
          enabled: useVolcengineAsr, endpoint: "/dsh-tts-api/volcengine-asr-key",
          resource: shared.volcengineAsrResource,
          readError: t("host.volcengineAsrKeyRead"), connectionError: t("host.volcengineAsrConnection"),
          verifiedMessage: t("volcengineAsr.keyVerified"),
        });
        const fishAudioAsrKey = useAsrKeySettings({
          enabled: useFishAudioAsr, endpoint: "/dsh-tts-api/fish-audio-asr-key",
          refresh: fishAudioRefresh, readError: t("host.fishAudioKeyRead"),
          connectionError: t("host.fishAudioAsrConnection"), verifiedMessage: t("fishAudioAsr.keyVerified"),
        });

        const [volcengineKeyStatus, setVolcengineKeyStatus] = react.useState({ configured: null, error: "" });
        const [volcengineKeyDraft, setVolcengineKeyDraft] = react.useState("");
        const [volcengineKeyEditing, setVolcengineKeyEditing] = react.useState(false);
        const [volcengineKeyBusy, setVolcengineKeyBusy] = react.useState(false);
        const [volcengineCustomSpeaker, setVolcengineCustomSpeaker] = react.useState(false);
        const [, setVolcengineTick] = react.useState(0);
        const verifyingVolcengineKey = react.useRef(false);
        const setVolcengine = (key, value) => {
          shared.volcengine[key] = value;
          saveSettings("volcengine");
          setVolcengineTick(n => n + 1);
        };
        react.useEffect(() => {
          if (provider !== "volcengine") return;
          const ctrl = new AbortController();
          (async () => {
            try {
              const response = await fetch("/dsh-tts-api/volcengine-key", { signal: ctrl.signal, cache: "no-store" });
              const data = await response.json().catch(() => null);
              if (!response.ok || typeof data?.configured !== "boolean") {
                throw new LocalizedError(ttsKeyErrorText(response.status, data, t("host.volcengineKeyRead")));
              }
              if (!ctrl.signal.aborted && !verifyingVolcengineKey.current) {
                setVolcengineKeyStatus({ configured: data.configured, error: "" });
              }
            } catch (error) {
              if (!ctrl.signal.aborted && !verifyingVolcengineKey.current) {
                setVolcengineKeyStatus(previous => ({ configured: previous.configured ?? false, error: hostErrText(error, t("host.volcengineKeyRead")) }));
              }
            }
          })();
          return () => ctrl.abort();
        }, [provider]);
        const verifyVolcengineKey = async () => {
          const apiKey = volcengineKeyDraft.trim();
          if (!apiKey || verifyingVolcengineKey.current) return;
          verifyingVolcengineKey.current = true;
          setVolcengineKeyBusy(true);
          setVolcengineKeyStatus(previous => ({ ...previous, error: "" }));
          try {
            const response = await fetch("/dsh-tts-api/volcengine-key", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ apiKey }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || data?.verified !== true) {
              throw new LocalizedError(ttsKeyErrorText(response.status, data, t("host.volcengineKeyFailed")));
            }
            setVolcengineKeyDraft("");
            setVolcengineKeyEditing(false);
            setVolcengineKeyStatus({ configured: true, error: "" });
            showToast(t("volcengine.keyVerified"), "ok");
          } catch (error) {
            setVolcengineKeyStatus(previous => ({ ...previous, error: hostErrText(error, t("host.volcengineKeyFailed")) }));
          } finally {
            verifyingVolcengineKey.current = false;
            setVolcengineKeyBusy(false);
          }
        };
        const verifyFishAudioKey = async () => {
          const apiKey = fishAudioKeyDraft.trim();
          if (!apiKey || verifyingFishAudioKey.current) return;
          verifyingFishAudioKey.current = true;
          setFishAudioKeyBusy(true);
          setFishAudioKeyStatus(previous => ({ ...previous, error: "" }));
          try {
            const response = await fetch("/dsh-tts-api/fish-audio-key", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ apiKey, model: shared.fishAudio.model }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok || data?.verified !== true) {
              throw new LocalizedError(ttsKeyErrorText(response.status, data, t("host.fishAudioFailed")));
            }
            setFishAudioKeyDraft("");
            setFishAudioKeyEditing(false);
            setFishAudioKeyStatus({ configured: true, error: "" });
            setFishAudioRefresh(n => n + 1);
            showToast(t("fishAudio.keyVerified"), "ok");
          } catch (error) {
            setFishAudioKeyStatus(previous => ({ ...previous, error: hostErrText(error, t("host.fishAudioFailed")) }));
          } finally {
            verifyingFishAudioKey.current = false;
            setFishAudioKeyBusy(false);
          }
        };
        const setFishAudio = (key, value) => {
          shared.fishAudio[key] = value;
          saveSettings("fishAudio");
          setFishAudioTick(n => n + 1);
        };
        react.useEffect(() => {
          if (provider !== "fish-audio") return;
          const ctrl = new AbortController();
          setFishAudioVoices(prev => ({ ...prev, loading: true, error: "" }));
          (async () => {
            try {
              const response = await fetch("/dsh-tts-api/fish-audio-voices", { signal: ctrl.signal, cache: "no-store" });
              const data = await response.json().catch(() => null);
              if (ctrl.signal.aborted) return;
              if (!response.ok || !Array.isArray(data?.voices)) {
                const message = hostErrText(data, t("host.fishAudioFailed"));
                const noKey = data?.i18n?.code === "host.fishAudioNoKey";
                setFishAudioVoices({ voices: [], loading: false, error: message, noKey });
                return;
              }
              const errors = [];
              if (data.accountUnavailable) errors.push(t("fishAudio.voice.accountUnavailable"));
              if (data.publicUnavailable) errors.push(t("fishAudio.voice.publicUnavailable"));
              setFishAudioVoices({ voices: data.voices, loading: false, error: errors.join(" "), noKey: false });
            } catch {
              if (!ctrl.signal.aborted) {
                setFishAudioVoices({ voices: [], loading: false, error: t("host.fishAudioFailed"), noKey: false });
              }
            }
          })();
          return () => ctrl.abort();
        }, [provider, fishAudioRefresh]);

        // ---- actionable error box -------------------------------------------
        // Long host errors used to be a grey wall that got truncated by the
        // dialog. Every box now clamps to two lines, can expand, can copy the
        // exact text, and offers the next concrete step (retry / jump to the
        // service field). Classification is token-based only:
        // no provider names, ports or paths are hardcoded here.
        const [errOpen, setErrOpen] = react.useState({});
        const [errCopied, setErrCopied] = react.useState("");
        const copyErrText = (text, id) => {
          copyToClipboard(text);
          setErrCopied(id);
          setTimeout(() => setErrCopied(cur => (cur === id ? "" : cur)), 1600);
        };
        const errorNextStep = message => {
          const s = String(message || "");
          if (/绝对路径|目录不存在|不是目录|路径|absolute path|ENOENT|no such file|not a directory/i.test(s)) {
            return t("err.next.path");
          }
          if (/fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|connection refused|network error|无法连接|未启动|没运行|websocket error/i.test(s)) {
            return t("err.next.service");
          }
          if (/HTTP\s*40[13]|forbidden|unauthorized|invalid[_ ]?api[_ ]?key|api key|鉴权|密钥|凭据/i.test(s)) {
            return t("err.next.auth");
          }
          if (/HTTP\s*400|\b400\b|必填|missing|required|invalid|格式/i.test(s)) {
            return t("err.next.fields");
          }
          return "";
        };
        const errorBox = (message, opts) => {
          const o = opts || {};
          const text = String(message || "");
          if (!text) return null;
          const id = o.id || text.slice(0, 48);
          const long = o.long === undefined ? (text.length > 150 || text.indexOf("\n") >= 0) : !!o.long;
          const open = !!errOpen[id];
          const next = o.nextStep === undefined ? errorNextStep(text) : o.nextStep;
          const action = (label, fn, key) =>
            react.createElement(SettingsButton, {
              size: "sm",
              key,
              type: "button",
              className: "dsh-tts-errbox-btn",
              onClick: fn,
            }, label);
          return react.createElement(
            "div",
            { className: "dsh-tts-errbox", role: "alert" },
            react.createElement(
              "div",
              { className: "dsh-tts-errbox-text" + (long && !open ? " dsh-tts-errbox-clamp" : "") },
              text,
            ),
            react.createElement(
              "div",
              { className: "dsh-tts-errbox-actions" },
              long
                ? action(
                    open ? t("err.collapse") : t("err.expand"),
                    () => setErrOpen(prev => Object.assign({}, prev, { [id]: !prev[id] })),
                    "more",
                  )
                : null,
              action(errCopied === id ? t("err.copied") : t("err.copy"), () => copyErrText(text, id), "copy"),
              o.field ? action(t("err.jump"), () => focusPreviewField(o.field), "field") : null,
              o.onRetry ? action(t("err.retry"), o.onRetry, "retry") : null,
            ),
            next && o.nextStep !== "" ? react.createElement("div", { className: "dsh-tts-errbox-next" }, next) : null,
          );
        };
        // Red asterisk for the fields that actually block synthesis (or would
        // silently pick the wrong voice). Optional fields stay unmarked.
        const tagMark = tag =>
          tag === "req"
            ? react.createElement(
                "span",
                { className: "dsh-tts-req", "aria-hidden": "true" },
                "*",
              )
            : null;
        const field = (label, control, note, tag, fieldKey) =>
          react.createElement(
            "div",
            { className: "dsh-tts-field", "data-tts-field": fieldKey || undefined },
            react.createElement(
              "div",
              { className: "dsh-tts-form-row" },
              react.createElement(
                "span",
                { className: "dsh-tts-form-label" },
                label,
                tagMark(tag),
              ),
              control,
            ),
            note
              ? react.createElement(
                  "div",
                  { className: "dsh-tts-note" },
                  note,
                )
              : null,
          );
        // Share the native range control across providers.
        const rangeControl = (value, onChange, min, max, step, fmt, inputProps) =>
          react.createElement(
            "div",
            { className: "dsh-tts-slider" },
            react.createElement("input", {
              type: "range",
              min: min,
              max: max,
              step: step,
              value: value,
              onChange: e => onChange(Number(e.target.value)),
              ...inputProps,
            }),
            react.createElement(
              "div",
              { className: "dsh-tts-slider-scale" },
              react.createElement(
                "span",
                { className: "dsh-tts-slider-end" },
                fmt(min),
              ),
              react.createElement("span", { className: "dsh-tts-slider-spacer" }),
              react.createElement(
                "span",
                { className: "dsh-tts-slider-end" },
                fmt(max),
              ),
              react.createElement(
                "span",
                { className: "dsh-tts-slider-value" },
                fmt(value),
              ),
            ),
          );
        const slider = (key, min, max, step, fmt, label) =>
          rangeControl(shared.prosody[key], value => {
            shared.prosody[key] = value;
            saveSettings("prosody");
            notify();
          }, min, max, step, fmt, { "aria-label": label });

        const pctFmt = v => Math.round(v * 100) + "%";
        const pct100Fmt = v =>
          v === 0 ? t("f0.default") : (v > 0 ? "+" : "") + v + "%";
        const soundSection = react.createElement(
          "div",
          { className: "dsh-tts-module dsh-tts-module-stack" },
          react.createElement(
            "div",
            { className: "dsh-tts-module-info" },
            react.createElement(
              "div",
              { className: "dsh-tts-module-title" },
              t("section.voiceTuning"),
            ),
            react.createElement(
              "div",
              { className: "dsh-tts-module-desc" },
              t("voiceTuning.edgeDesc"),
            ),
          ),
          field(
            t("field.rate"),
            slider("baseRate", -50, 50, 1, pct100Fmt, t("field.rate")),
            t("field.rate.tip"),
          ),
          field(
            t("field.pitch"),
            slider("basePitch", -50, 50, 1, pct100Fmt, t("field.pitch")),
            t("field.pitch.tip"),
          ),
          field(
            t("field.volume"),
            slider("baseVolume", -50, 50, 1, pct100Fmt, t("field.volume")),
            t("field.volume.tip"),
          ),
        );

        const accountVoiceOptions = [];
        const officialVoiceOptions = [];
        for (const v of elevenLabsVoices.voices) {
          const options = v.category === "premade" ? officialVoiceOptions : accountVoiceOptions;
          options.push([v.id, v.name, v.language]);
        }
        if (!elevenLabsVoices.voices.some(v => v.id === ELEVENLABS_DEFAULTS.voice)) {
          officialVoiceOptions.unshift([ELEVENLABS_DEFAULTS.voice, "George"]);
        }
        const elevenLabsOptions = [];
        if (accountVoiceOptions.length) {
          elevenLabsOptions.push(["__sep", t("elevenlabs.voices.account")], ...accountVoiceOptions);
        }
        if (officialVoiceOptions.length) {
          elevenLabsOptions.push(["__sep", t("elevenlabs.voices.official")], ...officialVoiceOptions);
        }
        const elevenLabsSpeedDisabled = shared.elevenlabs.model === "eleven_v4";
        const ttsKeyField = (label, fieldKey, status, draft, setDraft, busy, verify, onCancel, tip = t("elevenlabs.keyTip")) =>
          status.configured === false
            ? field(
                label,
                react.createElement("div", { className: "dsh-tts-path dsh-tts-key-actions" },
                  react.createElement(TextInput, {
                    type: "password",
                    value: draft,
                    "aria-label": label,
                    autoComplete: "off",
                    spellCheck: false,
                    maxLength: 1024,
                    disabled: busy,
                    clearable: false,
                    onChange: setDraft,
                  }),
                  react.createElement(SettingsButton, {
                    type: "button", variant: "primary",
                    className: "dsh-tts-browse dsh-tts-key-verify",
                    disabled: busy || !draft.trim(), onClick: verify,
                  }, busy ? t("elevenlabs.keyVerifying") : t("elevenlabs.keyVerify")),
                  onCancel ? react.createElement(SettingsButton, {
                    type: "button",
                    className: "dsh-tts-browse dsh-tts-cancel-key-change",
                    disabled: busy,
                    onClick: onCancel,
                  }, t("tts.cancelKeyChange")) : null,
                ),
                status.error
                  ? react.createElement("span", { className: "dsh-tts-error", role: "alert" }, status.error)
                  : tip,
                null,
                fieldKey,
              )
            : null;
        const cancelKeyChange = (setDraft, setEditing, setStatus) => () => {
          setDraft("");
          setEditing(false);
          setStatus(previous => ({ ...previous, error: "" }));
        };

        const asrKeyField = (label, fieldKey, key, tip) => react.createElement(react.Fragment, null,
          ttsKeyField(label, fieldKey, { ...key.status, configured: key.editing ? false : key.status.configured },
            key.draft, key.setDraft, key.busy, key.verify,
            key.editing ? cancelKeyChange(key.setDraft, key.setEditing, key.setStatus) : undefined, tip),
          key.status.configured === true && !key.editing ? changeKeyButton(label, () => key.setEditing(true)) : null,
        );

        const changeKeyButton = (label, onClick) => field(label, react.createElement(SettingsButton, {
          type: "button",
          className: "dsh-tts-browse dsh-tts-settings-action dsh-tts-change-key",
          onClick,
        }, t("tts.changeKey")));
        const elevenLabsSection = react.createElement(
          "div",
          { className: "dsh-tts-module dsh-tts-module-stack" },
          ttsKeyField(t("elevenlabs.key"), "elevenlabs.apiKey", {
            ...elevenLabsKeyStatus, configured: elevenLabsKeyEditing ? false : elevenLabsKeyStatus.configured,
          }, elevenLabsKeyDraft,
            setElevenLabsKeyDraft, elevenLabsKeyBusy, verifyElevenLabsKey,
            elevenLabsKeyEditing ? cancelKeyChange(setElevenLabsKeyDraft, setElevenLabsKeyEditing, setElevenLabsKeyStatus) : undefined),
          elevenLabsKeyStatus.configured === true && !elevenLabsKeyEditing
            ? changeKeyButton(t("elevenlabs.key"), () => setElevenLabsKeyEditing(true)) : null,
          field(
            t("field.voice"),
            react.createElement(
              "div",
              { className: "dsh-tts-path" },
              react.createElement(TtsSelect, {
                label: t("field.voice"),
                value: shared.elevenlabs.voice,
                options: elevenLabsOptions,
                placeholder: t("elevenlabs.voices.saved"),
                onChange: v => setElevenLabs("voice", v),
              }),
              react.createElement(SettingsButton, {
                type: "button",
                className: "dsh-tts-browse",
                disabled: elevenLabsVoices.loading,
                onClick: () => setElevenLabsRefresh(n => n + 1),
              }, elevenLabsVoices.loading ? t("elevenlabs.loading") : t("elevenlabs.refresh")),
            ),
            elevenLabsVoices.error && !elevenLabsVoices.noKey
              ? react.createElement("span", { className: "dsh-tts-error", role: "status" }, elevenLabsVoices.error)
              : null,
          ),
          field(t("elevenlabs.model"), react.createElement(TtsSelect, {
            label: t("elevenlabs.model"),
            value: shared.elevenlabs.model,
            options: ELEVENLABS_MODELS,
            onChange: v => setElevenLabs("model", v),
          })),
          field(
            t("elevenlabs.speed"),
            rangeControl(
              elevenLabsSpeedDisabled ? ELEVENLABS_DEFAULTS.speed : shared.elevenlabs.speed,
              v => setElevenLabs("speed", v),
              0.7, 1.2, 0.01, v => v.toFixed(2) + "×",
              { disabled: elevenLabsSpeedDisabled, "aria-label": t("elevenlabs.speed") },
            ),
            elevenLabsSpeedDisabled ? t("elevenlabs.speedUnavailable") : null,
          ),
        );
        const fishAudioOptions = [["", t("fishAudio.voice.default")]];
        const fishAccountVoices = fishAudioVoices.voices.filter(voice => voice.category !== "public");
        const fishPublicVoices = fishAudioVoices.voices.filter(voice => voice.category === "public");
        if (fishAccountVoices.length) {
          fishAudioOptions.push(["__sep", t("fishAudio.voice.account")], ...fishAccountVoices.map(({ id, name }) => [id, name]));
        }
        if (fishPublicVoices.length) {
          fishAudioOptions.push(["__sep", t("fishAudio.voice.public")], ...fishPublicVoices.map(({ id, name }) => [id, name]));
        }
        const fishLowLatencyAvailable = shared.fishAudio.model === "s3-pro";
        const fishAudioSection = react.createElement(
          "div",
          { className: "dsh-tts-module dsh-tts-module-stack" },
          ttsKeyField(t("fishAudio.key"), "fishAudio.apiKey", {
            ...fishAudioKeyStatus, configured: fishAudioKeyEditing ? false : fishAudioKeyStatus.configured,
          }, fishAudioKeyDraft,
            setFishAudioKeyDraft, fishAudioKeyBusy, verifyFishAudioKey,
            fishAudioKeyEditing ? cancelKeyChange(setFishAudioKeyDraft, setFishAudioKeyEditing, setFishAudioKeyStatus) : undefined),
          fishAudioKeyStatus.configured === true && !fishAudioKeyEditing
            ? changeKeyButton(t("fishAudio.key"), () => setFishAudioKeyEditing(true)) : null,
          field(
            t("field.voice"),
            react.createElement(
              "div",
              { className: "dsh-tts-path" },
              react.createElement(TtsSelect, {
                label: t("field.voice"),
                value: shared.fishAudio.voice,
                options: fishAudioOptions,
                placeholder: t("elevenlabs.voices.saved"),
                onChange: v => setFishAudio("voice", v),
              }),
              react.createElement(SettingsButton, {
                type: "button",
                className: "dsh-tts-browse",
                disabled: fishAudioVoices.loading,
                onClick: () => setFishAudioRefresh(n => n + 1),
              }, fishAudioVoices.loading ? t("elevenlabs.loading") : t("elevenlabs.refresh")),
            ),
            fishAudioVoices.error && !fishAudioVoices.noKey
              ? react.createElement("span", { className: "dsh-tts-error", role: "status" }, fishAudioVoices.error)
              : null,
          ),
          field(t("fishAudio.model"), react.createElement(TtsSelect, {
            label: t("fishAudio.model"),
            value: shared.fishAudio.model,
            options: FISH_AUDIO_MODELS,
            onChange: v => setFishAudio("model", v),
          })),
          field(t("fishAudio.speed"), rangeControl(
            shared.fishAudio.speed, v => setFishAudio("speed", v),
            0.5, 2, 0.05, v => v.toFixed(2) + "×",
            { "aria-label": t("fishAudio.speed") },
          )),
          field(t("fishAudio.volume"), rangeControl(
            shared.fishAudio.volume, v => setFishAudio("volume", v),
            -20, 20, 1, v => (v > 0 ? "+" : "") + v + " dB",
            { "aria-label": t("fishAudio.volume") },
          )),
          field(
            t("fishAudio.lowLatency"),
            react.createElement(TtsSwitch, {
              checked: fishLowLatencyAvailable && shared.fishAudio.lowLatency,
              disabled: !fishLowLatencyAvailable,
              label: t("fishAudio.lowLatency"),
              onChange: fishLowLatencyAvailable ? v => setFishAudio("lowLatency", v) : undefined,
            }),
            fishLowLatencyAvailable ? t("fishAudio.lowLatency.tip") : t("fishAudio.lowLatency.unavailable"),
            null,
            "fishAudio.lowLatency",
          ),
        );
        const minimaxOptions = [];
        const minimaxSystem = minimaxCatalog.voices.filter(voice => voice.category === "system");
        const minimaxAccount = minimaxCatalog.voices.filter(voice => voice.category === "account");
        if (minimaxSystem.length) minimaxOptions.push(["__sep", t("minimax.systemVoices")], ...minimaxSystem.map(({ id, name }) => [id, name]));
        if (minimaxAccount.length) minimaxOptions.push(["__sep", t("minimax.accountVoices")], ...minimaxAccount.map(({ id, name }) => [id, name]));
        const minimaxVoice = shared.minimax.voice.trim();
        if (minimaxVoice && !minimaxOptions.some(([id]) => id === minimaxVoice)) {
          minimaxOptions.unshift([minimaxVoice, minimaxVoice]);
        }
        const minimaxSection = react.createElement(
          "div",
          { className: "dsh-tts-module dsh-tts-module-stack" },
          ttsKeyField(t("minimax.key"), "minimax.apiKey", {
            ...minimaxKeyStatus, configured: minimaxKeyEditing ? false : minimaxKeyStatus.configured,
          }, minimaxKeyDraft, setMinimaxKeyDraft, minimaxKeyBusy, verifyMinimaxKey,
            minimaxKeyEditing ? cancelKeyChange(setMinimaxKeyDraft, setMinimaxKeyEditing, setMinimaxKeyStatus) : undefined, t("minimax.keyTip")),
          minimaxKeyStatus.configured !== false && !minimaxKeyEditing
            ? changeKeyButton(t("minimax.key"), () => setMinimaxKeyEditing(true)) : null,
          field(t("field.voice"), react.createElement("div", { className: "dsh-tts-path" },
            react.createElement(TtsSelect, {
              label: t("field.voice"),
              value: minimaxVoice, options: minimaxOptions, onChange: v => setMinimax("voice", v),
            }),
            react.createElement(SettingsButton, {
              type: "button", className: "dsh-tts-browse", disabled: minimaxCatalog.loading,
              onClick: () => setMinimaxRefresh(n => n + 1),
            }, minimaxCatalog.loading ? t("elevenlabs.loading") : t("elevenlabs.refresh")),
            react.createElement(SettingsButton, {
              type: "button", className: "dsh-tts-browse", "aria-expanded": minimaxManualVoice,
              onClick: () => setMinimaxManualVoice(value => !value),
            }, t("field.voiceId")),
          ), minimaxCatalog.error
            ? react.createElement("span", { className: "dsh-tts-error", role: "status" }, minimaxCatalog.error)
            : null),
          minimaxManualVoice ? field(t("field.voiceId"), react.createElement(TextInput, {
            value: shared.minimax.voice, onChange: v => setMinimax("voice", v), maxLength: 256,
            "aria-label": t("field.voiceId"),
          }), null, null, "minimax.voice") : null,
          field(t("minimax.model"), react.createElement(TtsSelect, {
            label: t("minimax.model"),
            value: shared.minimax.model, options: MINIMAX_MODELS.map(model => [model, model]),
            onChange: v => setMinimax("model", v),
          })),
          ...[["speed", t("field.rate")], ["volume", t("field.volume")], ["pitch", t("field.pitch")]].map(([key, label]) =>
            field(label, rangeControl(shared.minimax[key], v => setMinimax(key, v), ...MINIMAX_RANGES[key],
              v => key === "pitch" ? String(v) : v + "×", { "aria-label": label }))),
        );
        const cloning = shared.breeze.mode === "clone";
        const breezeOptions = [["", t("breeze.choose")], ...breezeCatalog.voices.map(name => [name, name])];
        if (shared.breeze.reference && !breezeCatalog.voices.includes(shared.breeze.reference)) {
          breezeOptions.push([shared.breeze.reference, shared.breeze.reference]);
        }
        const breezeSection = provider === "breeze-tts2" && react.createElement("div", { className: "dsh-tts-module dsh-tts-module-stack" },
          field(t("breeze.host"), react.createElement("div", { className: "dsh-tts-breeze-line" },
            react.createElement(TextInput, {
              value: breezeAddress.host, onChange: value => editAddress("host", value), disabled: breezeTesting,
              clearable: false, maxLength: 15, placeholder: "192.168.1.100", "aria-label": t("breeze.host"),
            }),
            react.createElement("div", { className: "dsh-tts-breeze-port" },
              t("breeze.port"),
              react.createElement("span", null, react.createElement(TextInput, {
                value: breezeAddress.port, onChange: value => editAddress("port", value), disabled: breezeTesting,
                clearable: false, maxLength: 5, inputMode: "numeric", placeholder: "7860", "aria-label": t("breeze.port"),
              })),
            ),
            react.createElement(SettingsButton, {
              type: "button", "aria-label": t("breeze.verify"), disabled: breezeTesting, onClick: testBreeze,
            }, breezeTesting ? t("breeze.testing") : t("breeze.verify")),
          ), react.createElement("div", {
            className: "dsh-tts-breeze-status", role: "status", "aria-label": t("breeze.service"),
            "data-online": breezeCatalog.online,
          },
            breezeCatalog.online === null ? t("elevenlabs.loading") : breezeCatalog.online ? t("breeze.online") : t("breeze.offline"),
            react.createElement("code", null, t("breeze.current", { address: breezeSaved.host + ":" + breezeSaved.port })),
          ), null, "breeze.host"),
          breezeError ? react.createElement("div", { role: "alert", className: "dsh-tts-error" }, breezeError) : null,

          react.createElement("div", { className: "dsh-tts-breeze-tabs" },
            primitives?.SegmentedControl ? react.createElement(primitives.SegmentedControl, {
              id: "breeze-tab", label: t("breeze.mode"), value: shared.breeze.mode,
              options: [
                { value: "design", label: t("breeze.design") },
                { value: "clone", label: t("breeze.clone") },
              ],
              onChange: mode => updateBreeze("mode", mode), disabled: savingVoice,
            }) :
            react.createElement("div", {
              className: "dsh-tts-voice-tabs", role: "tablist", "aria-label": t("breeze.mode"),
            }, ...["design", "clone"].map(mode => react.createElement("button", {
              key: mode, type: "button", role: "tab", id: "breeze-tab-" + mode,
              "aria-selected": shared.breeze.mode === mode, "aria-controls": "breeze-tab-" + mode + "-panel", disabled: savingVoice,
              tabIndex: shared.breeze.mode === mode ? 0 : -1,
              onClick: () => updateBreeze("mode", mode),
              onKeyDown: event => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const list = event.currentTarget.parentElement;
                const first = event.key === "Home" || (event.key !== "End" && mode === "clone");
                (first ? list.firstElementChild : list.lastElementChild).focus();
                updateBreeze("mode", first ? "design" : "clone");
              },
            }, mode === "clone" ? t("breeze.clone") : t("breeze.design")))),
          ),
          react.createElement("div", {
            role: "tabpanel", key: shared.breeze.mode, className: "dsh-tts-breeze-panel", id: "breeze-tab-" + shared.breeze.mode + "-panel",
            "aria-labelledby": "breeze-tab-" + shared.breeze.mode,
          },
            cloning ? field(t("breeze.reference"), react.createElement("div", { className: "dsh-tts-breeze-line" },
              react.createElement(TtsSelect, {
                label: t("breeze.reference"), value: shared.breeze.reference, options: breezeOptions,
                onChange: value => updateBreeze("reference", value),
              }),
              react.createElement(SettingsButton, {
                type: "button", disabled: breezeTesting || breezeCatalog.online === null,
                onClick: () => setBreezeRefresh(n => n + 1),
              }, t("elevenlabs.refresh")),
            ), t("breeze.tip"), "req", "breeze.reference") : null,
            field(cloning ? t("breeze.style") : t("breeze.description"), react.createElement(cloning ? TextInput : AutoGrowTextarea, {
              ...(!cloning && { className: "dsh-tts-form-input dsh-tts-breeze-description", minRows: 2, maxRows: 5 }),
              value: cloning ? shared.breeze.style : shared.breeze.instruction,
              onChange: value => updateBreeze(cloning ? "style" : "instruction", value),
              maxLength: 500, placeholder: cloning ? t("breeze.stylePlaceholder") : t("breeze.placeholder"),
              "aria-label": cloning ? t("breeze.style") : t("breeze.description"),
            })),
            !cloning && field(t("breeze.name"),
              react.createElement("div", { className: "dsh-tts-breeze-line" },
                react.createElement(TextInput, {
                  value: breezeName, onChange: setBreezeName, maxLength: 120, disabled: savingVoice,
                  "aria-label": t("breeze.name"), placeholder: t("breeze.name"),
                }),
                react.createElement(SettingsButton, {
                  type: "button", onClick: saveBreezeVoice, "aria-label": t("breeze.saveVoice"),
                  disabled: savingVoice || !breezeName.trim() || !breezeSample ||
                    breezeSample.instruction !== shared.breeze.instruction || breezeSample.target !== plainText(preview),
                }, t("breeze.saveVoice")),
              ), t("breeze.saveTip")),
          ),
        );
        const arkVoices = [
          ["", t("volcengine.defaultVoice")],
          ["zh_female_tianmeitaozi_uranus_bigtts", t("volcengine.taozi")],
          ["zh_female_xiaohe_uranus_bigtts", t("volcengine.xiaohe")],
          ["zh_male_m191_uranus_bigtts", t("volcengine.yunzhou")],
        ];
        const arkManualSpeaker = volcengineCustomSpeaker || !arkVoices.some(([id]) => id === shared.volcengine.speaker);
        const volcengineSection = react.createElement("div", { className: "dsh-tts-module dsh-tts-module-stack" },
          ttsKeyField(t("volcengine.key"), "volcengine.apiKey", {
            ...volcengineKeyStatus, configured: volcengineKeyEditing ? false : volcengineKeyStatus.configured,
          }, volcengineKeyDraft, setVolcengineKeyDraft, volcengineKeyBusy, verifyVolcengineKey,
            volcengineKeyEditing ? cancelKeyChange(setVolcengineKeyDraft, setVolcengineKeyEditing, setVolcengineKeyStatus) : undefined, t("volcengine.keyTip")),
          volcengineKeyStatus.configured !== false && !volcengineKeyEditing
            ? changeKeyButton(t("volcengine.key"), () => setVolcengineKeyEditing(true)) : null,
          field(t("volcengine.model"), react.createElement("span", { className: "dsh-tts-field-value" }, "doubao-seed-audio-1-5-261128")),
          field(t("field.voice"), react.createElement(TtsSelect, {
            label: t("field.voice"),
            value: arkManualSpeaker ? "__custom" : shared.volcengine.speaker,
            options: [...arkVoices, ["__custom", t("volcengine.customVoice")]],
            onChange: value => {
              setVolcengineCustomSpeaker(value === "__custom");
              setVolcengine("speaker", value === "__custom" ? "" : value);
            },
          }), t("volcengine.voiceTip")),
          arkManualSpeaker ? field(t("field.voiceId"), react.createElement(TextInput, {
            value: shared.volcengine.speaker, onChange: value => setVolcengine("speaker", value),
            maxLength: 128, "aria-label": t("field.voiceId"),
          }), null, null, "volcengine.speaker") : null,
          field(t("volcengine.voiceDescription"), react.createElement(TextInput, {
            value: shared.volcengine.description, onChange: value => setVolcengine("description", value), maxLength: 500,
            placeholder: t("volcengine.voiceDescriptionPlaceholder"), "aria-label": t("volcengine.voiceDescription"),
          })),
          field(t("volcengine.promptPreview"), react.createElement(TtsSwitch, {
            checked: volcenginePromptPreview, label: t("volcengine.promptPreview"), onChange: setVolcenginePromptPreview,
          })),
          ...[["speed", t("field.rate")], ["volume", t("field.volume")], ["pitch", t("field.pitch")]].map(([key, label]) =>
            field(label, rangeControl(shared.volcengine[key], value => setVolcengine(key, value),
              ...(key === "pitch" ? [-12, 12, 1] : [0.5, 2, 0.05]),
              value => key === "pitch" ? String(value) : value + "×", { "aria-label": label }))),
        );
        // Provider capability table for the preview action: only engine-level
        // required fields live here (no user/model/path assumptions).
        const previewMissing = [];
        {
          const need = (field, label) => {
            if (!String(label || "").trim()) return;
            previewMissing.push({ field, label });
          };
          if (provider === "elevenlabs") {
            if (elevenLabsVoices.noKey && !elevenLabsKeyStatus.configured) need("elevenlabs.apiKey", t("elevenlabs.key"));
          } else if (provider === "fish-audio" && fishAudioKeyStatus.configured === false) {
            need("fishAudio.apiKey", t("fishAudio.key"));
          } else if (provider === "breeze-tts2" && (breezeDirty || breezeTesting)) {
            need("breeze.host", t("breeze.pending"));
          } else if (provider === "breeze-tts2" && cloning && !shared.breeze.reference) {
            need("breeze.reference", t("breeze.reference"));
          } else if (provider === "minimax") {
            if (minimaxKeyStatus.configured === false) need("minimax.apiKey", t("minimax.key"));
            if (!minimaxVoice) need("minimax.voice", t("field.voiceId"));
          } else if (provider === "volcengine") {
            if (volcengineKeyStatus.configured === false) need("volcengine.apiKey", t("volcengine.key"));
            if (!volcenginePromptPreview && arkManualSpeaker && !shared.volcengine.speaker.trim())
              need("volcengine.speaker", t("field.voiceId"));
          }
        }
        const previewReady = previewMissing.length === 0;
        const focusPreviewField = field => {
          const el = document.querySelector('[data-tts-field="' + String(field || "").replace(/"/g, '') + '"]');
          if (!el) return;
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("dsh-tts-field-flash");
          setTimeout(() => el.classList.remove("dsh-tts-field-flash"), 1400);
        };
        const previewMissingNote = () =>
          previewReady
            ? null
            : react.createElement(
                "div",
                { className: "dsh-tts-preview-missing" },
                t("preview.missing"),
                previewMissing.map(m =>
                  react.createElement(
                    SettingsButton,
                    {
                      size: "sm", variant: "outline",
                      key: m.field,
                      type: "button",
                      className: "dsh-tts-preview-chip",
                      onClick: () => focusPreviewField(m.field),
                    },
                    m.label,
                  ),
                ),
              );
        const previewUsesAudioPrompt = provider === "volcengine" && volcenginePromptPreview;
        const previewBar = react.createElement(
          "div",
          { className: "dsh-tts-preview-bar" },
          react.createElement(previewUsesAudioPrompt ? "textarea" : primitives?.Input || "input", {
            className: !previewUsesAudioPrompt && primitives?.Input ? "dsh-tts-native-field dsh-tts-native-preview" : "dsh-tts-preview-input dsh-tts-preview-bar-input",
            value: previewUsesAudioPrompt ? volcenginePromptDraft : preview,
            "aria-label": t("preview.text"),
            placeholder: previewUsesAudioPrompt ? t("volcengine.promptPlaceholder") : t("preview.text"),
            onChange: e => previewUsesAudioPrompt ? setVolcenginePromptDraft(e.target.value) : setPreviewText(e.target.value),
          }),
          react.createElement(
            SettingsButton,
            {
              type: "button", variant: "primary",
              className: "dsh-tts-browse",
              onClick: onPreview,
              disabled: (!previewReady && !isPreviewPlaying) || undefined,
              title: previewReady ? t("preview.play") : t("preview.missing"),
            },
            isPreviewPlaying ? null : PlayIcon(),
            isPreviewPlaying ? t("preview.stop") : t("preview.play"),
          ),
          previewMissingNote(),
        );
        // Auto-save indicator: timestamp + which settings group was written.
        // Literal t() calls (not a dynamic key) keep the i18n dead-key guard
        // honest: every scope string here is really used.
        const saveScopeText = () => {
          switch (lastSavedScope) {
            case "elevenlabs": return t("save.scope.elevenlabs");
            case "fishAudio": return "Fish Audio";
            case "breeze": return "Breeze TTS 2";
            case "minimax": return "MiniMax";
            case "volcengine": return t("provider.volcengine");
            case "provider": return t("save.scope.provider");
            case "voice": return t("save.scope.voice");
            case "voiceInput": return t("save.scope.voiceInput");
            case "prosody": return t("save.scope.prosody");
            case "read": return t("save.scope.read");
            default: return "";
          }
        };
        const savedAtText = lastSavedAt
          ? (() => {
              const d = new Date(lastSavedAt);
              const pad = v => String(v).padStart(2, "0");
              const time = pad(d.getHours()) + ":" + pad(d.getMinutes());
              const scope = saveScopeText();
              return scope
                ? t("save.savedWhat", { scope, time })
                : t("save.savedAt", { time });
            })()
          : "";
        const savedJustNow = !!lastSavedAt && Date.now() - lastSavedAt < 1600;
        const saveIndicator = savedAtText
          ? react.createElement(
              "div",
              {
                className: "dsh-tts-saved" + (savedJustNow ? " dsh-tts-saved-flash" : ""),
                title: t("save.tip"),
                role: "status",
              },
              savedAtText,
            )
          : null;
        const settingsGroup = (title, ...rows) => react.createElement(
          "section",
          { className: "dsh-tts-settings-group", "aria-label": title },
          react.createElement("h2", { className: "dsh-tts-settings-group-title" }, title),
          react.createElement("div", { className: "dsh-tts-settings-card" }, ...rows),
        );
        return react.createElement(
          "div",
          {
            className: "dsh-tts-settings",
          },
          react.createElement("h1", { className: "dsh-tts-settings-title" }, t("tab.voice")),
          settingsGroup(t("preview.title"),
            react.createElement(
              "div",
              { className: "dsh-tts-module dsh-tts-module-stack" },
              previewBar,
              error
                ? errorBox(error, {
                    id: "preview",
                    field: previewMissing.length ? previewMissing[0].field : undefined,
                    nextStep: previewMissing.length ? "" : undefined,
                  })
                : null,
              isPreviewPlaying && shared.chunkProgress && shared.chunkProgress.total > 1
                ? react.createElement(
                    "div",
                    { className: "dsh-tts-status", role: "status" },
                    t("chunk.playing.lead") +
                      shared.chunkProgress.index +
                      "/" +
                      shared.chunkProgress.total +
                      (shared.stalling ? t("chunk.stalling") : t("chunk.playing.tail")),
                  )
                : null,
              saveIndicator,
            ),
          ),
          settingsGroup(t("settings.group.input"),
            react.createElement(
              "div",
              { className: "dsh-tts-module" },
              react.createElement("div", { className: "dsh-tts-module-info" },
                react.createElement("div", { className: "dsh-tts-module-title" }, t("voiceChat.provider")),
                react.createElement("div", { className: "dsh-tts-module-desc" },
                  shared.voiceInputProvider === "zipformer2" ? t("voiceChat.zipformerTip")
                    : useVolcengineAsr ? t("voiceChat.volcengineAsrTip")
                    : useFishAudioAsr ? t("voiceChat.fishAudioAsrTip") : t("voiceChat.elevenLabsTip")),
              ),
              react.createElement(TtsSelect, {
                className: "dsh-tts-dd-provider",
                label: t("voiceChat.provider"),
                value: shared.voiceInputProvider,
                options: [["zipformer2", t("voiceChat.zipformer")], ["elevenlabs", "ElevenLabs"],
                  ["volcengine", t("voiceChat.volcengineAsr")], ["fish-audio", "Fish Audio"]],
                onChange: provider => {
                  if (provider === shared.voiceInputProvider) return;
                  shared.voiceChat?.stop();
                  shared.voiceInputProvider = provider;
                  saveSettings("voiceInput");
                  notify();
                },
              }),
            ),
            useVolcengineAsr ? react.createElement("div", { className: "dsh-tts-module dsh-tts-module-stack" },
              field(t("volcengineAsr.resource"), react.createElement(TtsSelect, {
                label: t("volcengineAsr.resource"),
                value: shared.volcengineAsrResource,
                options: [[VOLCENGINE_ASR_RESOURCES[0], t("volcengineAsr.duration")], [VOLCENGINE_ASR_RESOURCES[1], t("volcengineAsr.concurrent")]],
                onChange: value => {
                  shared.voiceChat?.stop();
                  shared.volcengineAsrResource = value;
                  saveSettings("voiceInput");
                  notify();
                },
              })),
              asrKeyField(t("volcengineAsr.key"), "volcengineAsr.apiKey", volcengineAsrKey, t("volcengineAsr.keyTip")),
            ) : null,
            useFishAudioAsr ? react.createElement("div", { className: "dsh-tts-module dsh-tts-module-stack" },
              asrKeyField(t("fishAudioAsr.key"), "fishAudioAsr.apiKey", fishAudioAsrKey, t("fishAudioAsr.keyTip")),
            ) : null,
          ),
          settingsGroup(t("settings.group.output"),
            react.createElement(
              "div",
              { className: "dsh-tts-module" },
              react.createElement(
                "div",
                { className: "dsh-tts-module-info" },
                react.createElement("div", { className: "dsh-tts-module-title" }, t("autoRead.label")),
                react.createElement("div", { className: "dsh-tts-module-desc" }, t("autoRead.tip")),
              ),
              react.createElement(TtsSwitch, {
                checked: shared.autoRead,
                label: t("autoRead.label"),
                onChange: enabled => {
                  shared.autoRead = enabled;
                  saveSettings("read");
                  if (!enabled && shared.speakSource === "auto") stopSpeaking();
                  else notify();
                },
              }),
            ),
            react.createElement(
              "div",
              { className: "dsh-tts-module", id: "dsh-tts-sec-provider" },
              react.createElement(
                "div",
                { className: "dsh-tts-module-info" },
                react.createElement(
                  "div",
                  { className: "dsh-tts-module-title" },
                  t("provider.label"),
                ),
                react.createElement(
                  "div",
                  { className: "dsh-tts-module-desc" },
                  // One short line for the selected provider only — the old
                  // all-providers paragraph ran to eight lines and wrecked the
                  // row height. Written as literal t() calls (not a computed
                  // key) so the i18n dead-key scanner can see them.
                  provider === "elevenlabs" ? t("provider.help.elevenlabs")
                    : provider === "fish-audio" ? t("provider.help.fishAudio")
                    : provider === "breeze-tts2" ? t("provider.help.breeze")
                    : provider === "minimax" ? t("provider.help.minimax")
                    : provider === "volcengine" ? t("provider.help.volcengine")
                    : t("provider.help.edge"),
                ),
              ),
              react.createElement(TtsSelect, {
                className: "dsh-tts-dd-provider",
                label: t("provider.label"),
                wide: true,
                value: provider,
                options: [
                  ["__sep", t("provider.platform")],
                  ["edge-tts", "Edge TTS"],
                  ["elevenlabs", "ElevenLabs"],
                  ["fish-audio", "Fish Audio"],
                  ["minimax", "MiniMax"],
                  ["volcengine", t("provider.volcengine")],
                  ["__sep", t("provider.local")],
                  ["breeze-tts2", "Breeze TTS 2"],
                ],
                onChange: v => changeProvider(v),
              }),
            ),
            // Provider-specific config sits directly under the provider picker.
            // It used to render after Reset (600px down), so switching provider
            // looked like nothing happened.
            provider === "elevenlabs" ? elevenLabsSection : null,
            provider === "fish-audio" ? fishAudioSection : null,
            breezeSection,
            provider === "minimax" ? minimaxSection : null,
            provider === "volcengine" ? volcengineSection : null,
            provider === "edge-tts"
              ? react.createElement(
                  "div",
                  { className: "dsh-tts-module" },
                  react.createElement(
                    "div",
                    { className: "dsh-tts-module-info" },
                    react.createElement(
                      "div",
                      { className: "dsh-tts-module-title" },
                      t("field.voice"),
                    ),
                    react.createElement(
                      "div",
                      { className: "dsh-tts-module-desc" },
                      t("field.voice.tip"),
                    ),
                  ),
                  react.createElement(TtsSelect, {
                    className: "dsh-tts-dd-voice",
                    label: t("field.voice"),
                    wide: true,
                    value: voice,
                    options: voiceOptions,
                    onChange: v => changeVoice(v),
                  }),
                )
              : null,
            provider === "edge-tts" ? soundSection : null,
          ),
          settingsGroup(t("voiceTags.title"),
            react.createElement(VoiceTagReference, { provider, supportsTags: liveTagsEnabled(provider), taggedPreview: useTaggedPreview() }),
          ),
          settingsGroup(t("settings.group.maintenance"),
            react.createElement("div", { className: "dsh-tts-module", id: "dsh-tts-sec-data" },
              react.createElement("div", { className: "dsh-tts-module-info" },
                react.createElement("div", { className: "dsh-tts-module-title" }, t("settings.dataDir")),
                react.createElement("div", { className: "dsh-tts-module-desc" }, dataDir || t("settings.dataDirTip")),
              ),
              react.createElement(SettingsButton, {
                type: "button",
                className: "dsh-tts-browse dsh-tts-settings-action",
                variant: "outline",
                onClick: openDataDir,
              }, t("settings.openDataDir")),
            ),
            react.createElement("div", { className: "dsh-tts-module" },
              react.createElement("div", { className: "dsh-tts-module-info" },
                react.createElement("div", { className: "dsh-tts-module-title" }, t("settings.cacheTitle")),
                react.createElement("div", { className: "dsh-tts-module-desc" },
                  cacheInfo ? t("settings.cacheLine", { files: cacheInfo.files, size: fmtBytes(cacheInfo.bytes) })
                    : t("settings.cacheHint"),
                ),
              ),
              react.createElement(SettingsButton, {
                type: "button",
                className: "dsh-tts-browse dsh-tts-settings-action",
                variant: "outline",
                onClick: askClearCache,
                disabled: !cacheInfo || !cacheInfo.files || undefined,
              }, t("settings.cacheClear")),
            ),
          ),
        );
      }
      // ---- voice settings panel: register on every host slot that can carry it ----
      // Three shells are in the wild:
      //  a) the standard shell declares `settings.plugins.tab`
      //     (Settings → Plugins → Voice), through
      //     @deepseek-ai/dsh-client-ui-settings-plugins;
      //  b) some desktop builds (DSH NEXT, @deepseek-ai/dsh 0.2.2-rc.x) ship a
      //     self-drawn Plugins page that never declares that slot and instead
      //     dispatches `plugins.bundle.config` once per installed bundle, keyed
      //     by the package name;
      //  c) those same builds have no plugins tab inside the Settings dialog at
      //     all, so the panel also needs a first-level `settings.section` page
      //     (see the registration below) or users find nothing under Settings.
      // Registering only on (a) is a silent no-op under (b)/(c): the panel
      // exists nowhere and the plugin looks installed-but-unconfigurable
      // (issue #9).
      const BUNDLE_SLOT = "plugins.bundle.config";
      function slotDeclared(name) {
        try {
          if (slots && typeof slots.specDynamic === "function") {
            // undefined while the slot is undeclared (spec: "empty while
            // undeclared"), so this is exact rather than a heuristic.
            return slots.specDynamic(name) !== undefined;
          }
          if (slots && typeof slots.declarationEpoch === "function") {
            return slots.declarationEpoch(name) > 0;
          }
        } catch (e) { /* fall through: unknown service shape */ }
        // Older service without either probe: never assume a declaration.
        return false;
      }
      function tabSlotDeclared() {
        return slotDeclared("settings.plugins.tab");
      }
      // Bundle-card copy of the same panel. Null when the host declares the
      // settings tab, so a shell offering BOTH slots still shows ONE panel
      // instead of two live copies of the same toggles.
      function BundleConfigPanel(props) {
        if (tabSlotDeclared()) return null;
        return react.createElement(VoiceSettingsPanel, props);
      }
      slots.inject("settings.plugins.tab", () =>
        slots.register(
          {
            name: "settings.plugins.tab",
            key: "tts",
            id: "tts",
            order: 20,
            label: () => t("tab.voice"),
          },
          VoiceSettingsPanel,
        ),
      );
      // ---- top-level Settings page for shells that have no plugins tab ----
      // dsh 0.2.2-rc.x keeps the plugin page outside the Settings dialog and
      // never declares `settings.plugins.tab`, so a tab-only registration
      // leaves the voice panel with no discoverable entry (users open Settings
      // and find nothing). Put it at the first level there instead — the same
      // rank as General / Models / Agent presets. order 25 sits right after
      // "Agent presets" (20) and before the market's "Plugins market" (40).
      // Shells that DO declare the tab keep the old location only, so the
      // panel never shows up twice.
      try {
        if (!tabSlotDeclared()) {
          slots.inject("settings.section", () => {
            // A legacy shell may declare the tab only when its own settings
            // shell mounts. Re-check here so that shell still gets one entry.
            if (tabSlotDeclared()) return () => {};
            return slots.register(
              {
                name: "settings.section",
                id: "tts",
                order: 25,
                label: () => t("tab.voice"),
              },
              VoiceSettingsPanel,
            );
          });
        }
      } catch (e) {
        // Never take client boot down for a missing slot: worst case the panel
        // stays on the bundle card.
        try { console.warn("[tts] settings section slot unavailable: " + String((e && e.message) || e)); } catch (e2) {}
      }
      // Match the voice conversation waveform in the Settings sidebar.
      try {
        if (!tabSlotDeclared()) {
          slots.inject("settings.section.icon", () =>
            slots.register(
              { name: "settings.section.icon", id: "tts", order: 25, label: "" },
              props => VoiceChatIcon(false, props?.size),
            ),
          );
        }
      } catch (e) {
        try { console.warn("[tts] settings icon slot unavailable: " + String((e && e.message) || e)); } catch (e2) {}
      }
      // Never let a missing slot definition break client boot: `inject` is the
      // only call here that touches host machinery this plugin does not own.
      // A throw would take the whole client bundle down (the "DSH won't open"
      // failure mode), which is far worse than a missing settings card.
      try {
        slots.inject(BUNDLE_SLOT, () =>
          slots.register({ name: BUNDLE_SLOT, key: "@tnj2026/dsh-plugin-vc" }, BundleConfigPanel),
        );
      } catch (e) {
        try { console.warn("[tts] bundle config slot unavailable: " + String((e && e.message) || e)); } catch (e2) {}
      }
    };

    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});
