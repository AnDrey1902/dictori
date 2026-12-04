import { autoUpdater } from 'electron-updater';
import { BrowserWindow, ipcMain, app } from 'electron';
import fs from 'fs';
import path from 'path';
import http from 'http';
import https from 'https';
import { spawn } from 'child_process';
import crypto from 'crypto';
import { getJson } from './httpClient';

/** Single source of truth for the app version (package.json) */
const APP_VERSION: string = (require('../../package.json') as { version: string }).version || '1.2.0';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateInfoState {
  status: UpdateStatus;
  version: string;
  latestVersion?: string;
  releaseNotes?: string;
  progressPercent?: number;
  error?: string;
}

let updateState: UpdateInfoState = {
  status: 'idle',
  version: APP_VERSION
};

let downloadedInstallerPath: string | null = null;
let directDownloadUrl: string | null = null;
let directDownloadFileName: string | null = null;
let latestSha512: string | null = null;
let startupCheckTimer: NodeJS.Timeout | null = null;
let periodicCheckTimer: NodeJS.Timeout | null = null;

/** Silent update checks happen 10s after launch, then every 6 hours */
const STARTUP_CHECK_DELAY_MS = 10_000;
const PERIODIC_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

function isVersionNewer(remoteVer: string, currentVer: string): boolean {
  const r = remoteVer.replace(/^v/, '').split('.').map(x => parseInt(x, 10) || 0);
  const c = currentVer.replace(/^v/, '').split('.').map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(r.length, c.length); i++) {
    const rNum = r[i] || 0;
    const cNum = c[i] || 0;
    if (rNum > cNum) return true;
    if (rNum < cNum) return false;
  }
  return false;
}

async function fetchLatestGitHubRelease(): Promise<{
  latestVersion: string;
  releaseNotes: string;
  downloadUrl: string;
  fileName: string;
  fileSize: number;
  /** base64 sha512 from latest.yml — electron-builder publishes it for every asset */
  sha512: string | null;
} | null> {
  const res = await getJson('https://api.github.com/repos/AnDrey1902/dictori/releases/latest', {
    'User-Agent': 'dictori-desktop',
    'Accept': 'application/vnd.github.v3+json'
  });

  if (!res.ok) {
    // 404 = no published releases yet (fresh repo) — not an error for the user
    if (res.status === 404) {
      throw new Error('NO_RELEASES');
    }
    throw new Error(`GitHub API HTTP ${res.status}`);
  }

  const data = await res.json();
  const latestTag: string = data.tag_name || '';
  const latestVersion = latestTag.replace(/^v/, '');
  const releaseNotes: string = data.body || '';

  const is32Bit = process.arch === 'ia32';
  const assets: any[] = data.assets || [];

  let winAsset = is32Bit
    ? assets.find((a: any) =>
        typeof a.name === 'string' &&
        a.name.endsWith('.exe') &&
        !a.name.includes('.blockmap') &&
        a.name.includes('legacy')
      )
    : assets.find((a: any) =>
        typeof a.name === 'string' &&
        a.name.endsWith('.exe') &&
        !a.name.includes('.blockmap') &&
        !a.name.includes('legacy')
      );

  // Fallback if preferred asset not found
  if (!winAsset) {
    winAsset = assets.find((a: any) =>
      typeof a.name === 'string' && a.name.endsWith('.exe') && !a.name.includes('.blockmap')
    );
  }

  if (!winAsset || !winAsset.browser_download_url) {
    throw new Error('Файл установщика Windows (.exe) не найден в последнем релизе');
  }

  return {
    latestVersion,
    releaseNotes,
    downloadUrl: winAsset.browser_download_url,
    fileName: winAsset.name,
    fileSize: winAsset.size || 0,
    sha512: await fetchAssetSha512(assets, winAsset.name)
  };
}

/**
 * Integrity for the direct-download path: electron-updater verifies sha512
 * itself, the plain installer download must do the same. latest.yml is the
 * only signed-by-release manifest we have while the exe is unsigned, so it is
 * the source of truth for the expected hash.
 */
async function fetchAssetSha512(assets: any[], fileName: string): Promise<string | null> {
  const ymlAsset = assets.find((a: any) => typeof a.name === 'string' && a.name === 'latest.yml');
  if (!ymlAsset || !ymlAsset.browser_download_url) return null;
  try {
    const res = await getJson(ymlAsset.browser_download_url, { 'User-Agent': 'dictori-desktop' });
    if (!res.ok) return null;
    const text = await res.text();
    // Minimal latest.yml reader: only the files[].sha512 block matters here
    let currentFile = '';
    for (const line of text.split(/\r?\n/)) {
      const fileMatch = line.match(/^\s*-?\s*url:\s*(.+?)\s*$/);
      if (fileMatch) {
        currentFile = fileMatch[1].replace(/^['"]|['"]$/g, '');
        continue;
      }
      const hashMatch = line.match(/^\s*sha512:\s*(.+?)\s*$/);
      if (hashMatch && currentFile === fileName) {
        return hashMatch[1].replace(/^['"]|['"]$/g, '').trim();
      }
    }
    return null;
  } catch (err: any) {
    console.warn('[AutoUpdater] latest.yml unavailable, installer hash unchecked:', err?.message);
    return null;
  }
}

/** base64 sha512 of a file, matching the format electron-builder writes to latest.yml */
function fileSha512(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha512');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('base64')));
  });
}

/** Resume-aware installer download: Range-based resume from .part, retry with backoff (same policy as model downloads) */
function streamDownload(
  urlStr: string,
  fileName: string,
  onProgress: (percent: number) => void
): Promise<string> {
  const updateDir = path.join(process.env.LOCALAPPDATA || app.getPath('userData'), 'dictori-updater');
  if (!fs.existsSync(updateDir)) {
    fs.mkdirSync(updateDir, { recursive: true });
  }

  const destPath = path.join(updateDir, fileName);
  const partPath = destPath + '.part';
  const MAX_ATTEMPTS = 8;

  return new Promise((resolve, reject) => {
    let attemptIndex = 0;

    function failOver(err: Error) {
      const tryIndex = attemptIndex + 1;
      if (tryIndex >= MAX_ATTEMPTS) {
        return reject(new Error(`Скачивание не удалось после ${MAX_ATTEMPTS} попыток: ${err?.message || 'ошибка сети'}`));
      }
      // Backoff before retry: 2s, 4s, 8s... capped at 30s; resume from .part size
      const delay = Math.min(30000, 2000 * Math.pow(2, tryIndex - 1));
      setTimeout(() => {
        attemptIndex = tryIndex;
        start(tryIndex);
      }, delay);
    }

    function start(tryIndex: number) {
      const offset = fs.existsSync(partPath) ? fs.statSync(partPath).size : 0;

      function downloadStep(currentUrl: string, redirectCount: number) {
        if (redirectCount > 6) {
          return failOver(new Error('Слишком много перенаправлений'));
        }
        try {
          const u = new URL(currentUrl);
          const transport = u.protocol === 'http:' ? http : https;
          const headers: Record<string, string> = { 'User-Agent': 'dictori-desktop' };
          if (offset > 0) {
            headers['Range'] = `bytes=${offset}-`;
          }
          const req = transport.get(currentUrl, { headers }, (res) => {
            if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              return downloadStep(res.headers.location, redirectCount + 1);
            }
            if (res.statusCode && (res.statusCode < 200 || res.statusCode >= 300)) {
              return failOver(new Error(`Ошибка загрузки: HTTP ${res.statusCode}`));
            }

            // Server ignored Range — restart the part file from scratch
            const resumed = res.statusCode === 206 && offset > 0;
            const base = resumed ? offset : 0;
            if (!resumed && offset > 0) {
              try { fs.truncateSync(partPath, 0); } catch {}
            }

            const totalBytes = Number(res.headers['content-length']) || 88000000;
            const expectedTotal = base + totalBytes;
            let receivedBytes = base;
            const fileStream = fs.createWriteStream(partPath, { flags: resumed ? 'a' : 'w' });
            let settled = false;

            const finishOnce = () => {
              if (settled) return;
              settled = true;
              try { fs.renameSync(partPath, destPath); } catch {}
              onProgress(100);
              resolve(destPath);
            };

            res.on('data', (chunk: Buffer) => {
              receivedBytes += chunk.length;
              if (expectedTotal > 0) {
                const percent = Math.min(99, Math.round((receivedBytes / expectedTotal) * 100));
                onProgress(percent);
              }
            });

            fileStream.on('finish', finishOnce);
            fileStream.on('error', (err) => { try { fileStream.close(); } catch {} failOver(err); });
            res.on('error', (err) => failOver(err));
            res.pipe(fileStream);
          });
          req.on('error', (err) => failOver(err));
        } catch (err) {
          failOver(err as Error);
        }
      }

      downloadStep(urlStr, 0);
    }

    attemptIndex = 0;
    start(0);
  });
}

export function initAutoUpdater(
  getSettingsWin: () => BrowserWindow | null,
  opts: { autoCheckDisabled?: boolean } = {}
) {
  // app.getVersion() reads version from the packaged app metadata; in dev it
  // falls back to the Electron binary version, so use package.json directly.
  const currentVer = app.isPackaged ? (app.getVersion() || APP_VERSION) : APP_VERSION;
  updateState.version = currentVer;

  autoUpdater.logger = console;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  try {
    autoUpdater.setFeedURL({
      provider: 'github',
      owner: 'AnDrey1902',
      repo: 'dictori'
    });
  } catch (err) {
    console.warn('[AutoUpdater] Failed to set explicit feed URL:', err);
  }

  function broadcastState() {
    const win = getSettingsWin();
    if (win && !win.isDestroyed()) {
      win.webContents.send('updater:status-changed', updateState);
    }
  }

  autoUpdater.on('checking-for-update', () => {
    updateState = { ...updateState, status: 'checking', error: undefined };
    broadcastState();
  });

  autoUpdater.on('update-available', (info) => {
    updateState = {
      ...updateState,
      status: 'available',
      latestVersion: info.version,
      releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : '',
      error: undefined
    };
    broadcastState();
  });

  autoUpdater.on('update-not-available', (info) => {
    updateState = {
      ...updateState,
      status: 'not-available',
      latestVersion: info?.version,
      error: undefined
    };
    broadcastState();
  });

  autoUpdater.on('error', (err) => {
    console.warn('[AutoUpdater] electron-updater error:', err?.message);
  });

  autoUpdater.on('download-progress', (progressObj) => {
    updateState = {
      ...updateState,
      status: 'downloading',
      progressPercent: Math.round(progressObj.percent)
    };
    broadcastState();
  });

  autoUpdater.on('update-downloaded', (info) => {
    updateState = {
      ...updateState,
      status: 'downloaded',
      latestVersion: info.version,
      progressPercent: 100
    };
    broadcastState();
  });

  // IPC Handlers
  ipcMain.handle('updater:get-status', () => updateState);

  /** Core check shared by the manual button and the scheduled silent checks */
  async function runCheck(): Promise<UpdateInfoState> {
    try {
      // Packaged app: try electron-updater first
      if (app.isPackaged) {
        try {
          const result = await autoUpdater.checkForUpdates();
          if (result && result.updateInfo) {
            return updateState;
          }
        } catch (autoErr: any) {
          console.warn('[AutoUpdater] electron-updater failed, trying GitHub API:', autoErr?.message);
        }
      }

      // Direct GitHub releases API check (works in dev and as fallback)
      const relInfo = await fetchLatestGitHubRelease();
      if (!relInfo) {
        throw new Error('Не удалось получить данные релиза');
      }

      const activeVer = app.isPackaged ? (app.getVersion() || APP_VERSION) : APP_VERSION;
      const hasUpdate = isVersionNewer(relInfo.latestVersion, activeVer);

      directDownloadUrl = relInfo.downloadUrl;
      directDownloadFileName = relInfo.fileName;
      latestSha512 = relInfo.sha512;

      if (hasUpdate) {
        updateState = {
          ...updateState,
          status: 'available',
          latestVersion: relInfo.latestVersion,
          releaseNotes: relInfo.releaseNotes,
          error: undefined
        };
      } else {
        updateState = {
          ...updateState,
          status: 'not-available',
          latestVersion: relInfo.latestVersion,
          error: undefined
        };
      }
    } catch (err: any) {
      console.error('[AutoUpdater] Check error:', err);
      const msg = err?.message || '';
      if (msg.includes('NO_RELEASES')) {
        // Fresh repository without releases — stay quiet
        updateState = {
          ...updateState,
          status: 'not-available',
          latestVersion: undefined,
          error: undefined
        };
      } else {
        updateState = {
          ...updateState,
          status: 'error',
          error: msg.includes('ENOTFOUND') || msg.includes('fetch')
            ? 'Нет подключения к интернету'
            : 'Сервер обновлений временно недоступен'
        };
      }
    }
    broadcastState();
    return updateState;
  }

  ipcMain.handle('updater:check', async () => {
    updateState = { ...updateState, status: 'checking', error: undefined };
    broadcastState();
    return await runCheck();
  });

  // Scheduled silent checks: 10s after launch, then every 6 hours.
  // Only in packaged builds — in dev the version is meaningless.
  // Portable builds skip them (update = download the new exe manually).
  if (app.isPackaged && !opts.autoCheckDisabled) {
    startupCheckTimer = setTimeout(() => {
      runCheck().then((state) => {
        if (state.status === 'available') {
          console.log(`[AutoUpdater] Update available: v${state.latestVersion}`);
        }
      });
    }, STARTUP_CHECK_DELAY_MS);

    periodicCheckTimer = setInterval(() => {
      runCheck();
    }, PERIODIC_CHECK_INTERVAL_MS);
    // Do not keep the app alive just for the timer
    periodicCheckTimer.unref();
  }

  ipcMain.handle('updater:download', async () => {
    updateState = { ...updateState, status: 'downloading', progressPercent: 0, error: undefined };
    broadcastState();

    // Packaged mode: attempt electron-updater if available
    if (app.isPackaged && !directDownloadUrl) {
      try {
        await autoUpdater.downloadUpdate();
        return;
      } catch (err: any) {
        console.warn('[AutoUpdater] autoUpdater.downloadUpdate failed, falling back to direct stream:', err?.message);
      }
    }

    // Direct stream download (works in dev mode and packaged fallback)
    try {
      if (!directDownloadUrl || !directDownloadFileName) {
        const rel = await fetchLatestGitHubRelease();
        if (!rel || !rel.downloadUrl) {
          throw new Error('Ссылка на установщик не найдена');
        }
        directDownloadUrl = rel.downloadUrl;
        directDownloadFileName = rel.fileName;
        latestSha512 = rel.sha512;
      }

      const savedPath = await streamDownload(
        directDownloadUrl,
        directDownloadFileName,
        (percent) => {
          updateState = {
            ...updateState,
            status: 'downloading',
            progressPercent: percent
          };
          broadcastState();
        }
      );

      // Refuse to run an installer that does not match the published hash
      const expected = latestSha512;
      if (expected) {
        const actual = await fileSha512(savedPath);
        if (actual !== expected) {
          try { fs.unlinkSync(savedPath); } catch {}
          throw new Error('Скачанный установщик повреждён или подменён (sha512 не совпал)');
        }
        console.log('[AutoUpdater] installer sha512 verified');
      } else {
        console.warn('[AutoUpdater] no sha512 in latest.yml, installer not verified');
      }

      downloadedInstallerPath = savedPath;
      updateState = {
        ...updateState,
        status: 'downloaded',
        progressPercent: 100,
        error: undefined
      };
      broadcastState();
    } catch (err: any) {
      console.error('[AutoUpdater] Direct download failed:', err);
      updateState = {
        ...updateState,
        status: 'error',
        error: 'Сбой скачивания: ' + (err?.message || 'ошибка сети')
      };
      broadcastState();
    }
  });

  ipcMain.handle('updater:install', () => {
    // 1. Packaged electron-updater install
    if (app.isPackaged && !downloadedInstallerPath) {
      try {
        autoUpdater.quitAndInstall();
        return;
      } catch (e) {
        console.warn('[AutoUpdater] quitAndInstall failed, checking downloaded installer:', e);
      }
    }

    // 2. Direct downloaded installer spawn
    if (downloadedInstallerPath && fs.existsSync(downloadedInstallerPath)) {
      console.log('[AutoUpdater] Launching downloaded installer:', downloadedInstallerPath);
      try {
        const child = spawn(downloadedInstallerPath, [], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();
        setTimeout(() => {
          app.quit();
        }, 500);
        return;
      } catch (err) {
        console.error('[AutoUpdater] Failed to spawn installer:', err);
      }
    }

    // 3. Last resort fallback
    try {
      autoUpdater.quitAndInstall();
    } catch (err) {
      console.error('[AutoUpdater] Fallback install failed:', err);
    }
  });
}
