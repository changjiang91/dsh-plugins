# DSH 私有插件源（自建）

这个仓库把本机自研的 DSH 插件集中发布，供 DSH 插件市场通过「添加索引源」安装与更新。

- 索引源地址：`https://<你的用户名>.github.io/dsh-plugins/index.json`
- 每个插件位于 `plugins/<包名>/`，版本号取自各自 `package.json`
- 安装后插件的数据仍保存在 `~/.dsh`（不在本仓库），因此重装不会影响记忆数据

不含模型权重（safetensors）、本地数据库（*.db）等大文件与个人数据。
