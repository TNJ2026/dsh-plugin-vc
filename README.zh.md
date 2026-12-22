# 语音对话

[English](README.md)

语音对话为 DeepSeek Harness（DSH）提供消息朗读、选区朗读和实时语音对话。默认使用 Edge TTS，可直接试听。也可以在 **设置 → 语音对话** 中更换服务。

## 安装

需要 DeepSeek Harness 0.3.0-rc.1 或更高版本，以及 Node.js 22 或更高版本。插件 HTTP 路由统一使用宿主内置鉴权。从 v0.11.2 起，稳定版本通过 GitHub Release 安装包分发，不再向 npm registry 发布更新。在正在使用的配置中安装[最新发行包](https://github.com/TNJ2026/dsh-plugin-vc/releases/latest/download/dsh-plugin-vc.tgz)：

```sh
dsh plugin --profile web add https://github.com/TNJ2026/dsh-plugin-vc/releases/latest/download/dsh-plugin-vc.tgz
```

本地开发也可安装源码，以下示例以 `web` 配置为例。

```sh
dsh plugin --profile web add "file:/path/to/dsh-plugin-vc"
```

将示例路径换成当前目录的绝对路径，然后重启 DSH。在 **设置 → 语音对话** 中打开插件。旧版 DSH 的入口在 **设置 → 插件** 下。切换安装来源时，先移除同一配置中的旧副本，因为两个副本注册的是同一个插件 ID。此前通过 npm 安装的用户须切换安装来源才能收到 GitHub 后续版本；社区市场更新提醒还取决于目录是否已切换为 Release 安装源。

安装包名为 `@tnj2026/dsh-plugin-vc`。

## 朗读消息

- 点击助手回复上的喇叭按钮可朗读整条消息。选中文字后可点「朗读选中」。
- 开启「自动朗读」后，新回复生成完毕时会自动朗读。
- 播放器支持暂停、继续、调倍速和停止。长回复会边合成边播放，段落目录可以定位正文，播放进度不受影响。

### 语音输出

| 朗读服务 | 配置方式 | 音色选项 |
|---|---|---|
| Edge TTS（默认） | 无需 API 密钥 | 选择 Edge 音色，调整语速、音调和音量 |
| ElevenLabs | API 密钥或 `ELEVENLABS_API_KEY` | 选择账号可用的音色和模型 |
| Fish Audio | API 密钥或 `FISH_API_KEY` | 使用服务默认音色、账号音色或公开音色 |
| MiniMax | API 密钥或 `MINIMAX_API_KEY` | 选择系统或账号音色，也可以填写音色 ID |
| 火山引擎方舟 | API 密钥或 `ARK_API_KEY` | 用 Seed-Audio 1.5 朗读旁白，支持声音描述和音频提示词试听 |

在「语音输出」中选择朗读服务。需要密钥的服务可以在设置页填写后点「验证并保存」，也可以在 DSH 服务端设置表中的环境变量。用「语音测试」试听当前配置。部分服务的验证和试听会计入账号用量。

## 实时语音对话

先在「语音输入」中选择识别服务。输入框为空且没有任务运行时，点击输入栏的「实时对话」按钮并允许麦克风访问。说话时会显示实时转写，短暂停顿后自动发送。DSH 会用所选的朗读服务逐句播放回复。

| 语音识别服务 | 配置方式 |
|---|---|
| 本地 Zipformer2 | 在 DSH 主机上流式识别普通话。首次下载约 167 MB 模型，下载完成后可以离线识别。 |
| ElevenLabs Scribe v3 Live（默认） | 复用已验证的 ElevenLabs 密钥，或使用 `ELEVENLABS_API_KEY`。密钥需要语音识别权限。 |
| 火山引擎豆包 ASR | 选择账号已开通的小时版或并发版资源，保存豆包语音 API 密钥，或设置 `VOLCENGINE_ASR_API_KEY`。 |

点击取消可停止收音。切换会话或将页面切到后台也会停止收音。

## 数据与隐私

- 五种朗读服务都会收到需要合成的文本。使用 ElevenLabs 或豆包 ASR 转写时，麦克风音频会发送给对应服务。Zipformer2 在 DSH 主机本地处理麦克风音频。
- 验证通过的 API 密钥保存在 DSH 服务端。语音服务、音色和自动朗读等偏好保存在浏览器中。
- 合成音频缓存在本机。可以在设置页打开数据目录或清理合成缓存。

## 文档与开发

- [使用手册](docs/USER-GUIDE.md)
- [Edge TTS 指南](docs/EDGE-GUIDE.md)

```sh
npm install
npm run test:all
```

全量测试包括服务接口、设置界面、发布包和播放清理验证。其中 Edge TTS 冒烟测试需要联网。

隐私检查需要 Git 来列出受跟踪的文件。如果源码目录没有 Git 元数据，可以运行 `npm test` 执行服务接口测试和 Edge TTS 冒烟测试。

[MIT 许可证](LICENSE)
