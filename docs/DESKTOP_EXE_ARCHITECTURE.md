# TokenFactory Studio — Windows EXE 桌面安装包与内嵌 SQLite 数据库架构蓝图

> **核心承诺：数据库 100% 内嵌打包进 `.exe`，终端用户零单独安装！**
>
> SQLite 是一种**无服务、单文件、进程内嵌入式数据库**（不同于 MySQL / PostgreSQL，没有后台服务进程、无需端口、无需安装数据库安装包）。封装为 `.exe` 后，SQLite 引擎直接编译/随 Electron 运行时打包在程序内部，用户双击运行 `TokenFactory Studio.exe` 时自动在本地初始化一个 `.db` 文件，**开箱即用、离线可用**。

本项目已在 Web 架构层面提前预留好 **Electron / Tauri 桌面 `.exe` 封装** 与 **本地内嵌 SQLite 数据库持久化** 的全部接口契约，未来无需重写 React UI 即可无缝升级为 Windows 可安装桌面软件。

---

## 0. 内嵌 SQLite 驱动选型（均随 `.exe` 打包，终端用户零安装）

| 驱动方案 | 打包方式 | 是否需要 C++ 编译 | 优点 | 适用场景 |
| :--- | :--- | :---: | :--- | :--- |
| **`node:sqlite`**（推荐 · Electron 35+/Node 22.5+ 内置） | 随 Electron 内置 | **否（零原生模块）** | 体积最小、升级无 rebuild 报错、真正开箱即用 | 全新 `.exe` 封装首选 |
| **`better-sqlite3`** | 随 `.exe` 打包预编译 `.node` | 一般走预编译包 | 生态最成熟、同步 API 性能极高、支持 WAL | 生产级大量台账/多表查询 |
| **`sql.js` (WASM)** | 纯 JS/WASM 打包进 `dist/` | **否** | 100% 跨平台无原生依赖 | 极端受限打包环境兜底 |

> 无论选哪种，**数据文件位置**支持两种分发形态：
> - **标准安装版（NSIS 安装器）**：存于 `%APPDATA%\TokenFactory Studio\token_factory.db` — 软件升级覆盖安装时，历史导出台账与方案**永不丢失**。
> - **绿色便携版（Portable `.exe`）**：存于 `exe 同级目录\data\token_factory.db` — 拷到 U 盘或换电脑即可带走全部方案与导出历史。

---

## 1. 当前已就绪的「EXE 友好」预留设计

| 层级 | 已完成改造 | 说明 |
| :--- | :--- | :--- |
| 构建路径 | [vite.config.ts](../vite.config.ts) `base: './'` | 使用相对资源路径，直接兼容 Electron `loadFile('dist/index.html')` 与 `file://` 协议 |
| 数据库抽象层 | [storageRepository.ts](../src/services/storageRepository.ts) | 优先检测 `window.__TOKEN_FACTORY_DESKTOP__.db`；浏览器环境自动用 `IndexedDB`，桌面端自动切换为 `better-sqlite3` |
| 大模型防跨域层 | [aiAdvisor.ts](../src/engine/aiAdvisor.ts) | 优先检测 `window.__TOKEN_FACTORY_DESKTOP__.llm.proxyRequest`（Electron 主进程 Node 发起 HTTPS 请求，彻底无 CORS），开发/预览模式走 Vite `/api/llm-proxy` |
| 密钥安全隔离 | `token_factory_ai_settings_v1` | API Key 与方案项目严格分离，**方案 JSON 导出永不泄露 Key**；桌面端后续可直接迁移至 Electron `safeStorage` / Windows Credential Manager |

---

## 2. 推荐封装方案：Electron + electron-builder (NSIS `.exe`) + `better-sqlite3`

### 2.1 目录结构建议

```text
token-factory-studio/
├── electron/
│   ├── main.ts            # 创建 BrowserWindow、初始化 SQLite、注册 IPC handler
│   ├── preload.ts         # 通过 contextBridge 暴露 window.__TOKEN_FACTORY_DESKTOP__
│   ├── db.ts              # better-sqlite3 封装（WAL 模式、自动建表与迁移）
│   └── schema.sql         # 1:1 对应的 SQLite 表结构
├── electron-builder.yml   # Windows NSIS 安装包配置
└── dist/                  # Vite build 输出 (base: './')
```

### 2.2 SQLite 数据库表结构（`electron/schema.sql`）

```sql
CREATE TABLE IF NOT EXISTS export_records (
  id             TEXT PRIMARY KEY,
  exported_at    TEXT NOT NULL,
  format         TEXT NOT NULL,        -- pptx | xlsx | csv | md | json | pdf
  file_name      TEXT NOT NULL,
  project_id     TEXT NOT NULL,
  project_name   TEXT NOT NULL,
  customer_name  TEXT NOT NULL,
  model_summary  TEXT NOT NULL,
  server_summary TEXT NOT NULL,
  total_gpus     INTEGER NOT NULL,
  capex_wan      REAL NOT NULL,
  boundary_label TEXT NOT NULL,
  snapshot_json  TEXT NOT NULL         -- 完整 SolutionInput 快照，支持一键还原历史版本
);

CREATE INDEX IF NOT EXISTS idx_exports_time ON export_records(exported_at DESC);
CREATE INDEX IF NOT EXISTS idx_exports_fmt  ON export_records(format);
CREATE INDEX IF NOT EXISTS idx_exports_cust ON export_records(customer_name);

-- 后续可扩展：项目主表与 AI 对话历史表
CREATE TABLE IF NOT EXISTS projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  customer    TEXT NOT NULL,
  input_json  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
```

### 2.3 `electron/preload.ts` 契约对接示例

```ts
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('__TOKEN_FACTORY_DESKTOP__', {
  db: {
    listExports: () => ipcRenderer.invoke('db:list-exports'),
    addExport: (record: unknown) => ipcRenderer.invoke('db:add-export', record),
    deleteExport: (id: string) => ipcRenderer.invoke('db:delete-export', id),
    clearExports: () => ipcRenderer.invoke('db:clear-exports'),
  },
  llm: {
    proxyRequest: (req: unknown) => ipcRenderer.invoke('llm:proxy-request', req),
  },
});
```

### 2.4 `electron-builder.yml` 打包配置示例（同时支持安装版与绿色便携版）

```yaml
appId: com.tokenfactory.studio
productName: TokenFactory Studio
directories:
  output: release
files:
  - dist/**/*
  - dist-electron/**/*
win:
  target:
    - target: nsis      # 标准 Windows 安装包
      arch:
        - x64
    - target: portable  # 免安装单文件绿色便携版
      arch:
        - x64
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  shortcutName: TokenFactory Studio
portable:
  artifactName: TokenFactory-Studio-Portable-${version}.exe
```

### 2.5 后续落地步骤
1. 安装打包依赖：`npm i -D electron electron-builder`（推荐优先使用 Electron 内置 **`node:sqlite`** 免除原生编译；如需 `better-sqlite3` 再配合 `electron-rebuild` 打包）。
2. 在 `electron/main.ts` 中自动识别运行模式：
   - 安装版：`path.join(app.getPath('userData'), 'token_factory.db')`（升级安装不丢数据）
   - 便携版（检测到 `process.env.PORTABLE_EXECUTABLE_DIR`）：`path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'data', 'token_factory.db')`（数据随 U 盘/文件夹迁移）
3. 将 `safeStorage.encryptString()` 用于加密存储用户配置的云端 API Key。
4. 执行 `npm run build && electron-builder --win nsis portable`，即生成内置数据库引擎的 Windows `.exe` 安装包与便携版。
