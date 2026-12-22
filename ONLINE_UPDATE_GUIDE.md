# TokenFactory Studio 在线升级与 GitHub 发布运维手册

本文档说明如何把项目托管到 **GitHub**，以及后续如何用 **3 种方式**给团队成员或客户推送新版本。

---

## 一、如何上传到 GitHub（首次操作 · 3 分钟完成）

1. 登录 [github.com](https://github.com) → 右上角 `+` → **New repository**。
2. 仓库名填入 `token-factory-studio`（选 **Private** 或 **Public** 均可；保持空仓库，不要勾选 README / .gitignore）。
3. 在项目根目录打开 PowerShell，依次执行（把仓库地址换成你的真实地址）：

```powershell
cd C:\Users\bzhang\.gemini\antigravity\scratch\token-factory-studio

# 如从未配置过 git 用户名和邮箱，先配一次：
git config user.name "你的名字"
git config user.email "你的邮箱"

git add .
git commit -m "feat: initial TokenFactory Studio v1.2.0"
git remote add origin https://github.com/你的用户名/token-factory-studio.git
git push -u origin main
```

> 若想免费在线访问 Web 版：在 GitHub 仓库进入 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。每次 `git push` 后会自动触发 `.github/workflows/deploy-pages.yml` 构建并上线！

---

## 二、后续日常如何发布新版本？

### 方式 A：Web / GitHub Pages / 内网 Nginx 在线升级（最常用）

1. 修改 `package.json` 中的 `"version"`（例如 `1.2.0` → `1.3.0`）。
2. 同步修改 `public/version.json` 中的 `version`、`releaseDate` 和 `releaseNotes`。
3. 提交并推送（GitHub Actions 自动构建发布）：
   ```powershell
   git add .
   git commit -m "release: v1.3.0"
   git push
   ```
   - 如果是**内网 Nginx / OSS 部署**：执行 `npm.cmd run build`，将生成的 `dist/` 目录整体覆盖上传到服务器即可。
4. 客户端下次打开（或点击右上角版本号 `v1.2.0` → **立即检查更新**）时，会自动检测到 `v1.3.0` 并展示更新日志，点击 **「一键清缓存升级（Web 版）」** 即可无缝加载新版！

---

### 方式 B：模型 / 硬件库在线热更新（免重新打包！）

如果只是**新增了新模型（如 DeepSeek V5）或新显卡机型**，不需要重新构建前端或重打 `.exe`：

1. 准备一份轻量 JSON 文件（命名为 `catalog-patch.json`）：
   ```json
   {
     "patchVersion": "2027.01.1",
     "models": [
       {
         "id": "deepseek-v5-preview",
         "name": "DeepSeek-V5 Preview",
         "vendor": "DeepSeek",
         "modality": "llm",
         "category": "DeepSeek",
         "totalParamsB": 800,
         "activeParamsB": 32,
         "isMoE": true,
         "kvType": "CSA2",
         "kvBytesPerTokenFp16": 1600,
         "maxContextK": 1000,
         "supportedPrecisions": ["FP4", "FP8"],
         "defaultPrecision": "FP4",
         "recommendedEngine": "SGLang",
         "description": "最新旗舰模型增量热更示例"
       }
     ],
     "servers": []
   }
   ```
2. 将 `catalog-patch.json` 放到任意可访问的地址（内网 HTTP 服务器、OSS 或 GitHub Release 附件）。
3. 在 `public/version.json` 中填入 `"catalogPatchUrl": "https://你的地址/catalog-patch.json"`。
4. 用户在软件右上角点击版本号 `v1.2.0` → **「拉取热更包」**（或直接 **「导入本地 JSON」**），新模型立即生效并持久化保存。

---

### 方式 C：未来 Windows `.exe` 桌面版自动升级

软件已内置两种标准升级源解析能力，无需改代码即可切换：

1. **GitHub Releases API 源**（推荐个人/小团队）：
   - 在版本更新中心将「在线更新源」设为：
     ```text
     https://api.github.com/repos/你的用户名/token-factory-studio/releases/latest
     ```
   - 发版时在 GitHub 创建一个新 Release（Tag 填 `v1.3.0`），把打包好的 `.exe` 安装包和可选的 `catalog-patch.json` 作为附件上传。
   - 客户端会自动识别 `.exe` 下载链接并在弹窗中提供下载按钮。
2. **Electron / Tauri 自动静默安装桥接**：
   - 软件已在 `src/utils/updater.ts` 预留 `window.tokenFactoryDesktop.installUpdate(remote)` 标准接口；后期封装 `.exe` 时只需注入该桥接（对接 `electron-updater` 或 Tauri Updater），更新弹窗会自动出现 **「静默安装并重启 (.exe)」** 按钮。
