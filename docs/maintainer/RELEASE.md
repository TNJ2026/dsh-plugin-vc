# GitHub Release 发布与市场更新

从 v0.11.2 起，语音对话不再向 npm registry 发布。npm pack 只是本地打包，依赖仍由包管理器正常解析。

1. 更新 package.json 的稳定版本和 CHANGELOG 对应小节。
2. 本地运行 npm run test:all，然后 npm run pack:release。输出 release-artifacts/dsh-plugin-vc.tgz；若旧附件存在，先归档它。
3. 提交后创建对应 vX.Y.Z 标签并推送。publish workflow 在测试通过后发布正式 GitHub Release，并附上固定名称的 .tgz。不调用 npm publish。
4. 检查版本标签、安装包 package.json 的 name/version/engines.dsh，以及 https://github.com/TNJ2026/dsh-plugin-vc/releases/latest/download/dsh-plugin-vc.tgz 均正确。隔离 profile 从该 URL 安装并验证实际功能。

## 社区目录迁移（需要维护者配合）

向 awesome-dsh-plugin 提交对 data/plugins/TNJ2026__dsh-plugin-vc.yml 的修改：

```yaml
tarball: https://github.com/TNJ2026/dsh-plugin-vc/releases/latest/download/dsh-plugin-vc.tgz
```

目录会自动发现过去已发布的 npm 包，dsh-market 仍优先选择 npm；单独增加 tarball 不能切换默认更新源。需要维护者支持此条目改用 Release，不应擅自撤回旧 npm 版本、改包名、伪造映射或手写不受支持的 npm 字段。保持旧包和插件 ID 不变。既有 npm 安装需要切换来源一次，保留插件数据与设置。

维护者确认实际安装源已切换且修复包已可下载、内置路由鉴权通过审核后，再请求移除中英文 HTTP 路由风险提示。不要先删除披露。

支持 GitHub Release 更新检测的 dsh-market（已核对 v1.88.8 源码）需要目录使用本仓库 latest/download 的固定文件名，且没有 npm 映射。新的正式 Release 须使用 vX.Y.Z 标签，标签中的版本与 manifest 一致。发布后在实际安装的旧版 profile 触发一次更新检查，确认新版本提示及更新目标均来自同一 GitHub 仓库。
