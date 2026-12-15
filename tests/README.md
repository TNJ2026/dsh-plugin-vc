# 测试标准（dsh-plugin-vc）

测试包括冒烟测试、客户端回归和各引擎的协议检查。
所有测试用 `node` 跑，`PASS/FAIL` 逐行输出 + 末尾汇总 + 退出码（0=全过，1=有失败）。

## 快速开始

```bash
npm test            # 真实 Edge TTS 合成、共享播放队列及提供者协议检查
npm run test:i18n   # i18n 回归：所有 t(key) 都有中英文、无缺失/多余、UI 无残留硬编码中文
npm run test:client # 客户端加载+渲染：mock 浏览器环境跑 lib/client.js，验证国际化后 UI 不崩
npm run test:all    # 以上全部
```

## 各层说明

| 层 | 文件 | 依赖 | 覆盖 |
|---|---|---|---|
| 冒烟测试 | `tests/smoke.mjs` | 联网访问 Edge TTS | 合成、分段播放、已移除服务的 API 拒绝 |
| i18n 回归 | `tests/i18n-keys.mjs` (`npm run test:i18n`) | 无 | 中英文词典键集一致、所有 `t(key)` 有双语定义、UI 区无残留硬编码中文、无死键 |
| 客户端加载/渲染 | `tests/client-load.mjs` (`npm run test:client`) | 无（mock 浏览器） | `lib/client.js` 在 mock 环境加载、`apply()` 运行、4 个组件（auto-read/read/xml/设置面板）渲染不抛错 |
| 设置入口兼容 | `tests/bundle-slot.mjs` | 无（mock slots 服务） | 标准壳（有插件标签页）/ 新版壳（无标签页）/ 两者兼具 / 恶意壳：面板只出现一次；无标签页时注册为设置一级「语音对话」（order 25，Agent 预设之后、插件市场之前） |

## 可移植性约定

这是开源项目：**源码与测试里不能出现本机绝对路径或具体模型/说话人文件名**（如 `D:\...`、`E:/AI/...`、某个真实角色名）。

- 目录/文件类测试一律用 `mkdtempSync(os.tmpdir())` 里的临时 fixture；
- 引擎权重、音色目录等运行时数据只存 Host 配置，不写进代码或测试夹具。
