const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

let sqliteDb = null;
let jsonStorePath = '';
let dbInitialized = false;
let mainWindowRef = null;
let splashWindowRef = null;
let splashShownAt = 0;
let splashDelayTimer = null;
let splashFallbackTimer = null;

// Single-instance lock: double-clicking the desktop icon again focuses the existing window
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindowRef) {
      if (mainWindowRef.isMinimized()) mainWindowRef.restore();
      mainWindowRef.show();
      mainWindowRef.focus();
    }
  });
}

function ensureDatabase() {
  if (dbInitialized) return;
  dbInitialized = true;
  initDatabase();
}

function initDatabase() {
  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });
  jsonStorePath = path.join(userDataDir, 'token_factory_exports.json');

  try {
    // Electron 35+ (Node 22+) built-in zero-dependency SQLite
    const { DatabaseSync } = require('node:sqlite');
    const dbPath = path.join(userDataDir, 'token_factory.db');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec(`
      CREATE TABLE IF NOT EXISTS export_records (
        id             TEXT PRIMARY KEY,
        exported_at    TEXT NOT NULL,
        format         TEXT NOT NULL,
        file_name      TEXT NOT NULL,
        project_id     TEXT NOT NULL,
        project_name   TEXT NOT NULL,
        customer_name  TEXT NOT NULL,
        model_summary  TEXT NOT NULL,
        server_summary TEXT NOT NULL,
        total_gpus     INTEGER NOT NULL,
        capex_wan      REAL NOT NULL,
        boundary_label TEXT NOT NULL,
        snapshot_json  TEXT NOT NULL,
        record_json    TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_exports_time ON export_records(exported_at DESC);
    `);
  } catch (err) {
    console.warn('[TokenFactory] node:sqlite unavailable, falling back to JSON store:', err && err.message ? err.message : err);
    sqliteDb = null;
    if (!fs.existsSync(jsonStorePath)) {
      fs.writeFileSync(jsonStorePath, '[]', 'utf-8');
    }
  }
}

function readJsonExports() {
  try {
    const raw = fs.readFileSync(jsonStorePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonExports(list) {
  fs.writeFileSync(jsonStorePath, JSON.stringify(list, null, 2), 'utf-8');
}

function registerIpcHandlers() {
  ipcMain.handle('db:list-exports', async () => {
    ensureDatabase();
    if (sqliteDb) {
      const rows = sqliteDb
        .prepare('SELECT record_json FROM export_records ORDER BY exported_at DESC')
        .all();
      return rows
        .map((r) => {
          try {
            return JSON.parse(r.record_json);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }
    return readJsonExports().sort((a, b) => String(b.exportedAt || '').localeCompare(String(a.exportedAt || '')));
  });

  ipcMain.handle('db:add-export', async (_event, record) => {
    ensureDatabase();
    if (!record || typeof record !== 'object' || !record.id) return;
    if (sqliteDb) {
      const stmt = sqliteDb.prepare(`
        INSERT OR REPLACE INTO export_records (
          id, exported_at, format, file_name, project_id, project_name,
          customer_name, model_summary, server_summary, total_gpus,
          capex_wan, boundary_label, snapshot_json, record_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run(
        String(record.id),
        String(record.exportedAt || new Date().toISOString()),
        String(record.format || 'json'),
        String(record.fileName || ''),
        String(record.projectId || ''),
        String(record.projectName || ''),
        String(record.customerName || ''),
        String(record.modelSummary || ''),
        String(record.serverSummary || ''),
        Number(record.totalGpus || 0),
        Number(record.capexWan || 0),
        String(record.boundaryLabel || ''),
        JSON.stringify(record.snapshotInput || record.snapshot || null),
        JSON.stringify(record)
      );
      return;
    }
    const list = readJsonExports().filter((item) => item.id !== record.id);
    list.unshift(record);
    writeJsonExports(list);
  });

  ipcMain.handle('db:delete-export', async (_event, id) => {
    ensureDatabase();
    if (sqliteDb) {
      sqliteDb.prepare('DELETE FROM export_records WHERE id = ?').run(String(id));
      return;
    }
    const next = readJsonExports().filter((item) => item.id !== id);
    writeJsonExports(next);
  });

  ipcMain.handle('db:clear-exports', async () => {
    ensureDatabase();
    if (sqliteDb) {
      sqliteDb.exec('DELETE FROM export_records');
      return;
    }
    writeJsonExports([]);
  });

  ipcMain.handle('llm:proxy-request', async (_event, req) => {
    try {
      const targetUrl = String((req && req.targetUrl) || '');
      const parsed = new URL(targetUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, status: 400, text: JSON.stringify({ error: '仅支持 http/https 协议目标地址' }) };
      }
      const headers = {};
      for (const [k, v] of Object.entries((req && req.headers) || {})) {
        if (typeof v === 'string' && k.toLowerCase() !== 'host') {
          headers[k] = v;
        }
      }
      const method = String((req && req.method) || 'POST').toUpperCase();
      const canHaveBody = method !== 'GET' && method !== 'HEAD';
      const upstream = await fetch(parsed.toString(), {
        method,
        headers,
        body: canHaveBody && req && typeof req.body === 'string' ? req.body : undefined,
      });
      const text = await upstream.text();
      return { ok: upstream.ok, status: upstream.status, text };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        text: JSON.stringify({ error: err && err.message ? err.message : String(err) }),
      };
    }
  });

  ipcMain.handle('desktop:open-external', async (_event, targetUrl) => {
    if (typeof targetUrl !== 'string') return;
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        await shell.openExternal(parsed.toString());
      }
    } catch {
      // ignore invalid URL
    }
  });
}

function createSplashWindow() {
  splashShownAt = Date.now();
  const splash = new BrowserWindow({
    width: 540,
    height: 350,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    center: true,
    show: true,
    backgroundColor: '#00000000',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  splashWindowRef = splash;
  void splash.loadFile(path.join(__dirname, 'splash.html'));
  splash.on('closed', () => {
    splashWindowRef = null;
  });
  return splash;
}

function clearSplashTimers() {
  if (splashDelayTimer) {
    clearTimeout(splashDelayTimer);
    splashDelayTimer = null;
  }
  if (splashFallbackTimer) {
    clearTimeout(splashFallbackTimer);
    splashFallbackTimer = null;
  }
}

function closeSplashAndShowMain() {
  clearSplashTimers();
  if (mainWindowRef && !mainWindowRef.isDestroyed() && !mainWindowRef.isVisible()) {
    mainWindowRef.show();
    mainWindowRef.focus();
  }
  if (splashWindowRef && !splashWindowRef.isDestroyed()) {
    splashWindowRef.close();
    splashWindowRef = null;
  }
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'TokenFactory Studio',
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#0b0e14',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  mainWindowRef = mainWindow;

  mainWindow.once('ready-to-show', () => {
    const elapsed = Date.now() - splashShownAt;
    const minDisplayMs = 2200;
    const delay = Math.max(0, minDisplayMs - elapsed);
    if (splashDelayTimer) clearTimeout(splashDelayTimer);
    splashDelayTimer = setTimeout(closeSplashAndShowMain, delay);
  });

  // Safety fallback so splash can never stay stuck
  if (splashFallbackTimer) clearTimeout(splashFallbackTimer);
  splashFallbackTimer = setTimeout(closeSplashAndShowMain, 10000);

  mainWindow.on('closed', () => {
    clearSplashTimers();
    mainWindowRef = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

if (gotSingleInstanceLock) {
  app.whenReady().then(() => {
    createSplashWindow();
    registerIpcHandlers();
    createWindow();
    setImmediate(() => {
      ensureDatabase();
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on('before-quit', () => {
  clearSplashTimers();
  if (sqliteDb) {
    try {
      sqliteDb.close();
    } catch {
      // ignore close errors on shutdown
    }
    sqliteDb = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
