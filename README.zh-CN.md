# Jellyfin Metadata Exporter

[English](README.md) · 简体中文

在 Jellyfin Web 中将 NFO 和原始图片打包为 ZIP 下载。媒体目录可以保持只读。插件使用当前管理员的登录会话，无需配置 API Key。

## 安装

适用于 **Jellyfin Server 12.4.0** 及其内置 Web 客户端。

1. 进入 **管理后台 → 插件 → 存储库（Repositories）**，添加名为 **Metadata Exporter** 的仓库，填写以下地址并保存。

   ```text
   https://raw.githubusercontent.com/seancheung/jellyfin-plugin-metadata-exporter/manifest/manifest.json
   ```

2. 打开 **插件 → 目录（Catalog）**，搜索 **Metadata Exporter**，选择兼容版本并安装。
3. 重启 Jellyfin，重新加载 Jellyfin Web。

## 导出元数据

- **单个条目** — 打开电影、剧集、季或单集详情页，选择 **更多操作 → 导出元数据 ZIP**。选择 NFO 格式和图片类型，点击 **下载 ZIP**。
- **批量导出** — 打开插件设置页，选择媒体库和媒体类型。可按名称、IMDb ID（`tt0000001`）或 TMDb ID（`tmdb:123`）搜索。列表按加入时间倒序排列，每页 50 项。缺失 NFO 和海报筛选仅检查当前页，翻页会清空选择。

导出仅包含选中的条目。选择剧集不会自动包含下属季和单集。批量导出时，每个条目都有独立文件夹。将文件复制到媒体目录前，请先核对压缩包内容。

| 条目 | NFO 文件名 |
| --- | --- |
| 电影 | `movie.nfo` |
| 剧集 | `tvshow.nfo` |
| 季 | `season.nfo` |
| 单集 | 视频文件名的扩展名改为 `.nfo` |

**完整元数据** 包含已有的标题、外部 ID、日期、评分和演职员等信息。**精简模式** 保留 IMDb 和 TMDb ID、UTC 加入时间及条目的语言和地区偏好。**仅 ID** 只保留这两个 ID。选择 **不导出 NFO** 可单独下载图片。所有模式均排除观看记录和预告片。

插件直接复制 Jellyfin 已关联的海报、背景、横版图、标志、横幅、光盘和透明艺术图，不转码或在线补图。打包会使用服务端临时磁盘空间，浏览器也会将 ZIP 暂存在内存中。图片较多时建议分批导出。

菜单和导出界面跟随 Jellyfin Web 的显示语言。中文环境显示简体中文，其他语言环境均显示英文。这不会改变导出的元数据语言。

详情页菜单依赖内置 Web 客户端的页面结构。插件向返回给浏览器的 HTML 添加脚本引用，不修改磁盘上的静态文件。如只想使用插件设置页，可在停机时将插件 XML 配置中的 `EnableDetailsMenu` 设为 `false`。

<details>
<summary>开发与发布</summary>

### 构建和测试

在 PowerShell 7 中使用 Docker 的 Linux 容器引擎，运行 `./build.ps1` 测试并构建 `MetadataExporter.zip`。.NET 10 SDK 在容器内运行。执行 `./Tests/smoke.ps1` 可在隔离的 Jellyfin 实例中使用合成媒体进行测试。浏览器测试还需安装 Chrome 和 Node.js，先运行 `npm install --ignore-scripts --no-save --package-lock=false playwright-core`，再运行 `./Tests/smoke.ps1 -Browser`。

### 发布版本

将代码推送至 GitHub 后，在要发布的提交上创建并推送稳定版本标签。例如首次发布使用以下命令。

```sh
git tag v0.1.0
git push origin v0.1.0
```

- [发布工作流](.github/workflows/release.yml)接受 `v主版本.次版本.修订号`。标签决定发布包版本，`v0.1.0` 对应 DLL 和清单中的 `0.1.0.0`。`targetAbi` 从项目引用的 Jellyfin.Controller 版本生成，当前为 `12.4.0.0`。
- GitHub Actions 会运行测试、构建 ZIP、创建 GitHub Release，再从已发布的 ZIP 计算校验值。重跑同一标签会复用已发布的安装包。变更安装包请使用新标签。
- `main` 中的 [清单模板](manifest.template.json) 维护插件资料。首次成功发布后，工作流会创建独立的 `manifest` 分支，并只在该分支根目录维护 `manifest.json`。后续版本按版本号降序排列，保留历史版本。
- 仓库和发布资源需允许 Jellyfin 匿名访问。工作流使用内置的 `GITHUB_TOKEN`，需允许写入 Release 和 `manifest` 分支。

</details>
