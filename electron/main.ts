// Global polyfill for Blob in Node/Electron environments
if (typeof (globalThis as any).Blob === 'undefined') {
  try {
    const nodeBuf = require('node:buffer');
    if (nodeBuf.Blob) (globalThis as any).Blob = nodeBuf.Blob;
  } catch {}
  if (typeof (globalThis as any).Blob === 'undefined') {
    try {
      const buf = require('buffer');
      if (buf.Blob) (globalThis as any).Blob = buf.Blob;
    } catch {}
  }
}

import { app, BrowserWindow, globalShortcut, ipcMain, Tray, Menu, screen, nativeImage, session, clipboard, shell, dialog, systemPreferences, Notification } from 'electron';
import path from 'path';
import fs from 'fs';
import { storage } from './services/storage';
import { detectActiveContext } from './services/contextDetector';
import {
  injectTextUnicode,
  injectTextFast,
  injectBackspaces,
  foregroundHwnd,
  focusedControlHwnd,
  simulateCopy,
  rememberForegroundWindow,
  releaseHeldModifiers
} from './services/win32';
import { transcribeAudio, transcribePartial } from './services/sttService';
import {
  checkLocalWhisperAvailable,
  isLiveStreamingSupported,
  startLiveStream,
  pushLiveAudio,
  stopLiveStream
} from './services/localWhisper';
import { cleanTextRules, refineTextWithLLM, translateTextWithLLM } from './services/llmProcessor';
import {
  getCatalogStatus,
  refreshModelCatalog,
  downloadModel,
  removeModel,
  validateModelFolder,
  registerCustomModel,
  unregisterCustomModel
} from './services/modelManager';
import { harness } from './harness';
import { ActiveContext, DictationMode, ModelEngine, ModelProgressEvent } from '../src/types';
import { initAutoUpdater } from './services/updaterService';

import net from 'net';
import os from 'os';

// Hardware and legacy compatibility switches for older PCs/GPUs
app.commandLine.appendSwitch('disable-gpu-process-crash-limit');

// Portable mode (dictori-portable-*.exe): keep all data (settings, history,
// models) in a folder next to the exe so it travels with the flash drive
export function isPortableApp(): boolean {
  return Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
}

if (process.env.PORTABLE_EXECUTABLE_DIR) {
  try {
    // Prefer the legacy SpeakyData folder if present (upgrade from v1.1.x portable)
    const legacyData = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'SpeakyData');
    const portableData = path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'DictoriData');
    if (!fs.existsSync(portableData) && fs.existsSync(legacyData)) {
      try { fs.cpSync(legacyData, portableData, { recursive: true }); } catch {}
    }
    if (!fs.existsSync(portableData)) {
      fs.mkdirSync(portableData, { recursive: true });
    }
    app.setPath('userData', portableData);
  } catch (err) {
    console.warn('[Portable] Failed to redirect userData, using default:', err);
  }
}

// Catch GPU crash gracefully on older laptops/graphics cards
app.on('child-process-gone', (_event, details) => {
  if (details.type === 'GPU') {
    console.warn('[Platform:GPU] GPU process crashed on this hardware, falling back to software rendering:', details.reason);
    try {
      app.disableHardwareAcceleration();
    } catch {}
  }
});

// Guard against uncaught runtime exceptions causing modal crashes
process.on('uncaughtException', (err) => {
  console.warn('[Platform:Safe] Handled uncaught exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.warn('[Platform:Safe] Handled unhandled rejection:', reason);
});

let hudWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let lastActiveContext: ActiveContext | null = null;
let isQuitting = false;
let pipeServer: net.Server | null = null;
const sanitizedUser = (process.env.USERNAME || process.env.USER || 'user').replace(/[^a-zA-Z0-9_-]/g, '_');
const PIPE_NAME = process.platform === 'win32'
  ? `\\\\.\\pipe\\speaky-${sanitizedUser}-pipe`
  : path.join(os.tmpdir(), `speaky-${sanitizedUser}.sock`);


function wakeUpApp() {
  console.log('[SingleInstance] Waking up app windows...');
  if (!settingsWindow || settingsWindow.isDestroyed()) {
    createSettingsWindow();
  } else {
    if (settingsWindow.isMinimized()) {
      settingsWindow.restore();
    }
    settingsWindow.show();
    settingsWindow.focus();
    settingsWindow.setAlwaysOnTop(true);
    setTimeout(() => {
      if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.setAlwaysOnTop(false);
      }
    }, 600);
  }

  if (!hudWindow || hudWindow.isDestroyed()) {
    createHudWindow();
  }
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.showInactive();
    hudWindow.setAlwaysOnTop(true, 'screen-saver');
    hudWindow.moveTop();
    hudWindow.webContents.send('hotkey:trigger', 'show');
  }
}

app.on('before-quit', () => {
  isQuitting = true;
  if (pipeServer) {
    try { pipeServer.close(); } catch {}
  }
  if (process.platform !== 'win32') {
    try { if (fs.existsSync(PIPE_NAME)) fs.unlinkSync(PIPE_NAME); } catch {}
  }
});

function notifyExistingInstanceAndExit() {
  const client = net.connect(PIPE_NAME, () => {
    try {
      client.write('wake\n');
      client.end();
    } catch {}
    try { app.quit(); } catch {}
    process.exit(0);
  });

  client.on('error', () => {
    try { app.quit(); } catch {}
    process.exit(0);
  });

  setTimeout(() => {
    try { app.quit(); } catch {}
    process.exit(0);
  }, 300);
}

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  console.log('[SingleInstance] requestSingleInstanceLock returned false. Waking up primary instance...');
  notifyExistingInstanceAndExit();
} else {
  try {
    if (process.platform !== 'win32') {
      try { if (fs.existsSync(PIPE_NAME)) fs.unlinkSync(PIPE_NAME); } catch {}
    }
    pipeServer = net.createServer((socket) => {
      socket.on('data', (chunk) => {
        const msg = chunk.toString().trim();
        if (msg === 'wake') {
          console.log('[SingleInstance] Valid wake request received via named pipe!');
          wakeUpApp();
        }
      });
    });
    pipeServer.listen(PIPE_NAME, () => {
      console.log('[SingleInstance] Primary instance listening on', PIPE_NAME);
    });
    pipeServer.on('error', (err) => {
      console.warn('[SingleInstance] Pipe server error:', err);
    });
  } catch (err) {
    console.warn('[SingleInstance] Failed to start named pipe server:', err);
  }

  app.on('second-instance', () => {
    console.log('[SingleInstance] app.on(second-instance) fired!');
    wakeUpApp();
  });
}

const distHtml = path.join(__dirname, '../dist/index.html');
const isDev = process.env.NODE_ENV === 'development';
const VITE_DEV_URL = 'http://localhost:5173';

/** Sentinel saved by saveHudPosition when the position is unknown/reset:
 *  treat it like "no saved position" instead of pinning the HUD off-screen. */
const HUD_POSITION_SENTINEL = -32000;

function defaultHudPosition(): { x: number; y: number } {
  // Bottom-center of the primary display, above the taskbar
  const { bounds } = screen.getPrimaryDisplay();
  return {
    x: Math.round(bounds.x + (bounds.width - 520) / 2),
    y: Math.round(bounds.y + bounds.height - 140 - 16)
  };
}

/** Saved HUD position or undefined when unset/invalid (sentinel, off-screen) */
function resolveSavedHudPosition(saved: { x: number; y: number } | undefined): { x: number; y: number } | undefined {
  if (!saved || typeof saved.x !== 'number' || typeof saved.y !== 'number') return undefined;
  if (saved.x === HUD_POSITION_SENTINEL || saved.y === HUD_POSITION_SENTINEL) return undefined;
  // Reject positions fully outside every connected display (e.g. monitor unplugged)
  const onScreen = screen.getAllDisplays().some((d) => {
    const b = d.bounds;
    return saved.x >= b.x - 60 && saved.x <= b.x + b.width + 60 && saved.y >= b.y - 20 && saved.y <= b.y + b.height + 60;
  });
  if (!onScreen) return undefined;
  return saved;
}

function createHudWindow() {
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.show();
    hudWindow.focus();
    return;
  }

  const hudWidth = 520;
  const hudHeight = 140;

  const settings = storage.getSettings();
  const saved = resolveSavedHudPosition(settings.hudPosition);
  const { x, y } = saved || defaultHudPosition();

  hudWindow = new BrowserWindow({
    width: hudWidth,
    height: hudHeight,
    x,
    y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    show: false, // Hidden until recording is triggered
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    }
  });

  hudWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  hudWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file:') && !url.includes('localhost')) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  hudWindow.setAlwaysOnTop(true, 'screen-saver');
  hudWindow.setVisibleOnAllWorkspaces(true);

  hudWindow.webContents.on('console-message', (_e, _level, message) => {
    console.log(`[HUD Console] ${message}`);
  });
  hudWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error(`[HUD Load Failed] ${code} ${desc}`);
  });
  hudWindow.webContents.on('did-finish-load', () => {
    console.log('[HUD] Page loaded. Bounds:', JSON.stringify(hudWindow?.getBounds()));
  });

  if (isDev) {
    hudWindow.loadURL(`${VITE_DEV_URL}/#hud`);
  } else {
    hudWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'hud' });
  }

  hudWindow.on('closed', () => {
    hudWindow = null;
  });
}

function createSettingsWindow() {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    if (settingsWindow.isMinimized()) {
      settingsWindow.restore();
    }
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }

  settingsWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 800,
    minHeight: 550,
    frame: false,
    center: true,
    title: 'Dictori',
    autoHideMenuBar: true,
    backgroundColor: '#09090b',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    }
  });

  settingsWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  settingsWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file:') && !url.includes('localhost')) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  settingsWindow.webContents.on('console-message', (_e, _level, message) => {
    console.log(`[Settings Console] ${message}`);
  });
  settingsWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error(`[Settings Load Failed] ${code} ${desc}`);
  });
  settingsWindow.webContents.on('did-finish-load', () => {
    console.log('[Settings] Page loaded. Bounds:', JSON.stringify(settingsWindow?.getBounds()), 'Visible:', settingsWindow?.isVisible());
  });

  if (isDev) {
    settingsWindow.loadURL(`${VITE_DEV_URL}/#settings`);
  } else {
    settingsWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'settings' });
  }

  settingsWindow.setAlwaysOnTop(true);
  settingsWindow.show();
  settingsWindow.focus();
  setTimeout(() => {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.setAlwaysOnTop(false);
    }
  }, 1200);

  settingsWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      settingsWindow?.hide();
    }
  });

  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

/** Open the settings window on a specific tab (tray menu: dictionary, learning). */
function openSettingsTab(tab: 'postprocess' | 'snippets' | 'dictionary' | 'general'): void {
  createSettingsWindow();
  if (!settingsWindow || settingsWindow.isDestroyed()) return;
  const win = settingsWindow;
  const send = () => {
    if (!win.isDestroyed()) win.webContents.send('settings:open-tab', tab);
  };
  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', send);
  } else {
    send();
  }
}

function createTray() {
  try {
    let iconPath = '';
    if (process.platform === 'win32') {
      const candidates = [
        path.join(process.resourcesPath, 'assets/icon.ico'),
        path.join(__dirname, '../assets/icon.ico'),
        path.join(process.cwd(), 'assets/icon.ico')
      ];
      iconPath = candidates.find(p => fs.existsSync(p)) || '';
    } else {
      const candidates = [
        path.join(process.resourcesPath, 'assets/icon-16.png'),
        path.join(__dirname, '../assets/icon-16.png'),
        path.join(process.cwd(), 'assets/icon-16.png')
      ];
      iconPath = candidates.find(p => fs.existsSync(p)) || '';
    }

    const icon = iconPath && fs.existsSync(iconPath)
      ? nativeImage.createFromPath(iconPath)
      : nativeImage.createFromBuffer(
          Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAAXNSR0IArs4c6QAAAElJREFUOE9jZKAQMFKon2HUAAYGxv+E1DEyMhIjhsswomvE5xkGBgYm/F6G24AMz4NMQZfH5xkyfI/NEAwDk4+HAYw4Gg4wDAG95BEr5u8O5AAAAABJRU5ErkJggg==',
            'base64'
          )
        );

    tray = new Tray(icon);
    updateTrayMenu();
    tray.on('double-click', () => createSettingsWindow());
  } catch (err) {
    console.warn('[Tray] Could not initialize tray icon:', err);
  }
}

function getTrayLabels() {
  const currentSettings = storage.getSettings();
  const uiLang = currentSettings.uiLanguage || 'auto';
  let isRu = true;
  if (uiLang === 'auto') {
    const locale = (app.getLocale() || '').toLowerCase();
    isRu = locale.startsWith('ru') || locale.startsWith('be') || locale.startsWith('uk') || locale.startsWith('kk');
  } else {
    isRu = uiLang === 'ru';
  }

  if (isRu) {
    return {
      settings: 'Настройки и профили',
      dictionary: 'Словарь терминов',
      learning: 'Сниппеты и обучение',
      showWidget: 'Показать виджет',
      exit: 'Выход',
      tooltip: 'Dictori — голосовой ввод'
    };
  }

  return {
    settings: 'Settings & Profiles',
    dictionary: 'Dictionary',
    learning: 'Snippets & Learning',
    showWidget: 'Show Widget',
    exit: 'Exit',
    tooltip: 'Dictori — AI Voice Assistant'
  };
}

function updateTrayMenu() {
  if (!tray || tray.isDestroyed()) return;
  const labels = getTrayLabels();
  tray.setToolTip(labels.tooltip);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: labels.dictionary,
      click: () => openSettingsTab('dictionary')
    },
    {
      label: labels.learning,
      click: () => openSettingsTab('snippets')
    },
    { type: 'separator' },
    {
      label: labels.settings,
      click: () => createSettingsWindow()
    },
    {
      label: labels.showWidget,
      click: () => {
        if (!hudWindow || hudWindow.isDestroyed()) {
          createHudWindow();
        }
        if (hudWindow) {
          hudWindow.showInactive();
          hudWindow.setAlwaysOnTop(true, 'screen-saver');
          hudWindow.moveTop();
          hudWindow.webContents.send('hotkey:trigger', 'show');
        }
      }
    },
    { type: 'separator' },
    {
      label: labels.exit,
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

let lastHotkeyTimestamp = 0;

let currentSelectionText = '';

async function captureActiveSelection(): Promise<string> {
  const oldText = clipboard.readText();
  const oldImage = clipboard.readImage();
  const hadImage = !oldImage.isEmpty();
  const writeBack = () => {
    try {
      if (hadImage) clipboard.writeImage(oldImage);
      else if (oldText) clipboard.writeText(oldText);
    } catch {}
  };

  try {
    clipboard.clear();
    // If this hotkey's own modifiers (e.g. Alt on Ctrl+Alt+Space) are still held,
    // the target app receives Ctrl+Alt+C instead of Ctrl+C — release them first.
    releaseHeldModifiers();
    // Let the OS settle the modifier state before sending the synthetic copy
    await new Promise((r) => setTimeout(r, 40));
    simulateCopy();

    // Small delay for target app to copy selection; one retry for slow apps
    await new Promise((r) => setTimeout(r, 50));
    let copied = clipboard.readText();
    if (!copied || copied.trim().length === 0) {
      await new Promise((r) => setTimeout(r, 150));
      copied = clipboard.readText();
      if (!copied || copied.trim().length === 0) {
        console.warn('[Selection] No text captured after Ctrl+C — target app may not support clipboard copy');
        writeBack(); // nothing captured — restore user's clipboard immediately
        return '';
      }
    }
    // Defer restore: injection of the result must win over the write-back
    restoreClipboardAfter(writeBack);
    return copied.trim();
  } catch (err) {
    console.warn('[Selection] Could not capture text selection:', err);
    writeBack();
    return '';
  }
}

/**
 * Restore the user's clipboard content AFTER the feature is done with it:
 * the delayed write-back must never race with the injection of the
 * translation/rewrite result into the foreground app.
 */
function restoreClipboardAfter(writeBack: () => void): void {
  setTimeout(() => {
    try { writeBack(); } catch {}
  }, 2500);
}

/* ── Undo the last dictation ─────────────────────────────────────── */
// SendInput typing is not a single undo step, so remember what we typed and
// where; the undo hotkey backspaces exactly that.
let lastInjection: { text: string; hwnd: number | null; at: number } | null = null;
const UNDO_WINDOW_MS = 3 * 60_000;

function noteInjection(text: string, hwnd: number | null): void {
  if (!text) return;
  lastInjection = { text, hwnd, at: Date.now() };
}

function undoLastDictation(): boolean {
  const last = lastInjection;
  if (!last || process.platform !== 'win32') return false;
  if (Date.now() - last.at > UNDO_WINDOW_MS) return false;
  const fg = foregroundHwnd();
  // Never backspace into another application than the one that got the text
  if (last.hwnd !== null && fg !== last.hwnd) return false;
  if (!injectBackspaces(last.text.length)) return false;
  lastInjection = null;
  console.log(`[Undo] removed ${last.text.length} chars in hwnd=${last.hwnd}`);
  return true;
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  // unregisterAll also dropped the translate/undo keys: forget them so the next
  // registration knows it must bring them back
  translateRegisteredKey = null;

  const settings = storage.getSettings();
  const isMac = process.platform === 'darwin';
  const configured = settings.hotkey || 'Ctrl+Space';
  const normalized = configured
    .replace(/\bCtrl\b/gi, isMac ? 'CommandOrControl' : 'Control')
    .replace(/\bCmd\b/gi, 'CommandOrControl')
    .replace(/\bMeta\b/gi, 'Super');
  const primaryKeys = [
    ...new Set([
      normalized,
      ...(isMac ? ['CommandOrControl+`', 'CommandOrControl+~'] : ['Control+`', 'Control+~'])
    ])
  ];
  let registered = false;

  for (const key of primaryKeys) {
    try {
      const success = globalShortcut.register(key, () => {
        const now = Date.now();
        // Debounce toggle clicks (350ms) to prevent accidental double-firing
        if (now - lastHotkeyTimestamp < 350) {
          return;
        }
        lastHotkeyTimestamp = now;

        rememberForegroundWindow();
        const currentSettings = storage.getSettings();
        lastActiveContext = detectActiveContext();

        if (!hudWindow || hudWindow.isDestroyed()) {
          createHudWindow();
        }

        if (hudWindow && !hudWindow.isDestroyed()) {
          const pos = resolveSavedHudPosition(currentSettings.hudPosition) || defaultHudPosition();

          hudWindow.setPosition(pos.x, pos.y);
          hudWindow.showInactive();
          hudWindow.setAlwaysOnTop(true, 'screen-saver');
          hudWindow.moveTop();

          hudWindow.webContents.send('context:changed', lastActiveContext);

          // Detect active selection in foreground window for AI Rewrite
          captureActiveSelection().then((selected) => {
            currentSelectionText = selected;
            if (hudWindow && !hudWindow.isDestroyed()) {
              hudWindow.webContents.send('context:selection', {
                hasSelection: Boolean(selected && selected.length > 0),
                snippet: selected ? selected.slice(0, 35) : ''
              });
            }
          });

          console.log(`[Hotkeys] Toggle Triggered: ${key}`);
          hudWindow.webContents.send('hotkey:trigger', 'toggle');
        }
      });

      if (success) {
        console.log(`[Hotkeys] Successfully registered: ${key}`);
        registered = true;
        break; // Stop after first successful registration to avoid duplicate event handlers
      } else {
        console.warn(`[Hotkeys] Key ${key} is busy or could not be registered`);
      }
    } catch (err) {
      console.error(`[Hotkeys] Error registering ${key}:`, err);
    }
  }

  if (registered) {
    console.log('[Hotkeys] Primary hotkey active.');
  } else {
    console.warn('[Hotkeys] Could not register primary shortcut.');
  }

  try {
    if (globalShortcut.register('CommandOrControl+Alt+Z', () => {
      if (!undoLastDictation()) return;
      try {
        new Notification({ title: 'Dictori', body: 'Последняя диктовка убрана', silent: true }).show();
      } catch {}
    })) {
      console.log('[Hotkeys] Undo dictation registered: Control+Alt+Z');
    } else {
      console.warn('[Hotkeys] Undo shortcut is busy, last dictation cannot be undone by hotkey');
    }
  } catch (err) {
    console.warn('[Hotkeys] Undo shortcut registration failed:', err);
  }
}

/* ── Shortcut capture mode (settings hotkey recorder) ─────────────── */
let hotkeySuspendDepth = 0;

/* ── Translate-mode hotkey (separate shortcut) ────────────────────── */
let lastTranslateTimestamp = 0;
// The accelerator this app currently holds for translate mode, so changing the
// key in settings really moves it instead of leaving the old one registered.
let translateRegisteredKey: string | null = null;

/** Translate a captured text selection in place (no dictation round-trip). */
async function translateSelectionFromHotkey(selectedText: string, reason: string): Promise<void> {
  const traceId = `sel-translate-${Date.now()}`;
  const startedAt = Date.now();
  const context = lastActiveContext || detectActiveContext();
  const settings = storage.getSettings();

  try {
    // Private mode promises no cloud calls: translation is LLM-only, so refuse it
    if (settings.privateMode === true) {
      throw new Error('Приватный режим: перевод требует облачную модель. Отключите приватный режим.');
    }
    const translated = await translateTextWithLLM(selectedText, settings.translateTargetLang || 'en', context);
    await injectTextUnicode(translated);

    storage.addHistoryItem({
      id: traceId,
      timestamp: startedAt,
      rawText: selectedText,
      processedText: translated,
      durationMs: 0,
      latencyMs: Date.now() - startedAt,
      appContext: context.processName,
      category: context.category,
      mode: 'translate'
    });
    console.log(`[Translate] ${reason}: translated ${selectedText.length} chars in ${Date.now() - startedAt}ms`);
  } catch (err: any) {
    console.error('[Translate] Selection translation failed:', err);
    // User-visible feedback: until now failures were completely silent
    try {
      const n = new Notification({
        title: 'Ошибка перевода',
        body: String(err?.message || err).slice(0, 200),
        silent: true
      });
      n.show();
    } catch {}
    // Put the original text back if it was already replaced/removed
    clipboard.writeText(selectedText);
    storage.addHistoryItem({
      id: traceId,
      timestamp: startedAt,
      rawText: selectedText,
      processedText: `[Ошибка перевода] ${err?.message || 'unknown'}`,
      durationMs: 0,
      latencyMs: Date.now() - startedAt,
      appContext: context.processName,
      category: context.category,
      mode: 'translate'
    });
  }
}

function showTranslateHud(): void {
  if (!hudWindow || hudWindow.isDestroyed()) {
    createHudWindow();
  }
  if (hudWindow && !hudWindow.isDestroyed()) {
    const s = storage.getSettings();
    const pos = resolveSavedHudPosition(s.hudPosition) || defaultHudPosition();
    hudWindow.setPosition(pos.x, pos.y);
    hudWindow.showInactive();
    hudWindow.setAlwaysOnTop(true, 'screen-saver');
    hudWindow.moveTop();
    hudWindow.webContents.send('context:changed', lastActiveContext);
    hudWindow.webContents.send('hotkey:trigger', 'translate');
  }
}

function registerTranslateHotkey() {
  // Drop the key we registered last time, whatever it was
  if (translateRegisteredKey) {
    try { globalShortcut.unregister(translateRegisteredKey); } catch {}
    translateRegisteredKey = null;
  }

  const settings = storage.getSettings();
  if (settings.translateEnabled === false) return;

  const isMac = process.platform === 'darwin';
  const configured = settings.translateHotkey || 'Ctrl+Shift+`';
  // Same normalization as the primary hotkey: 'Ctrl'/'Cmd' are not Electron names
  const normalized = configured
    .replace(/\bCtrl\b/gi, isMac ? 'CommandOrControl' : 'Control')
    .replace(/\bCmd\b/gi, 'CommandOrControl')
    .replace(/\bMeta\b/gi, 'Super');
  const candidates = [
    ...new Set([
      normalized,
      ...(isMac ? ['CommandOrControl+Shift+`'] : ['Control+Shift+`', 'Control+Shift+~'])
    ])
  ];

  for (const key of candidates) {
    try {
      const success = globalShortcut.register(key, () => {
        const now = Date.now();
        if (now - lastTranslateTimestamp < 350) return;
        lastTranslateTimestamp = now;

        rememberForegroundWindow();
        lastActiveContext = detectActiveContext();

        // If some text is selected in the foreground app — translate it in place
        // instead of starting a translate-dictation session.
        (async () => {
          try {
            const selected = await captureActiveSelection();
            console.log(`[Translate] Hotkey fired: captured ${selected ? selected.length : 0} chars of selection`);
            if (selected && selected.trim().length > 0) {
              if (hudWindow && !hudWindow.isDestroyed() && hudWindow.isVisible()) {
                hudWindow.hide();
              }
              await translateSelectionFromHotkey(selected, 'Selection translated');
              return;
            }
          } catch (err) {
            console.warn('[Translate] Selection capture failed, falling back to dictation:', err);
          }
          showTranslateHud();
        })();
      });

      if (success) {
        console.log(`[Hotkeys] Successfully registered translate: ${key}`);
        translateRegisteredKey = key;
        break;
      }
      console.warn(`[Hotkeys] Translate key ${key} is busy or could not be registered`);
    } catch (err) {
      console.warn(`[Hotkeys] Translate key ${key} could not be registered:`, err);
    }
  }
}

function applyAutoStart(enabled: boolean) {
  try {
    const isPackaged = app.isPackaged;
    if (isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: process.execPath,
        args: ['--autostart']
      });
    } else {
      const { exec } = require('child_process');
      const exePath = path.join(process.cwd(), 'node_modules', 'electron', 'dist', 'speaky.exe');
      const appPath = process.cwd();
      const runKey = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

      if (enabled) {
        const psCommand = `$val = '"${exePath}" "${appPath}" --autostart'; Set-ItemProperty -Path "${runKey}" -Name "Dictori" -Value $val`;
        exec(`powershell -NoProfile -NonInteractive -Command "${psCommand.replace(/"/g, '\\"')}"`, (err: any) => {
          if (err) console.error('[AutoStart] Error setting registry:', err);
          else console.log('[AutoStart] Successfully registered in HKCU Run registry');
        });
      } else {
        const psCommand = `Remove-ItemProperty -Path "${runKey}" -Name "Dictori" -ErrorAction SilentlyContinue; Remove-ItemProperty -Path "${runKey}" -Name "Speaky" -ErrorAction SilentlyContinue`;
        exec(`powershell -NoProfile -NonInteractive -Command "${psCommand.replace(/"/g, '\\"')}"`, (err: any) => {
          if (err) console.error('[AutoStart] Error removing from registry:', err);
          else console.log('[AutoStart] Removed from HKCU Run registry');
        });
      }
    }
  } catch (err) {
    console.error('[AutoStart] Error applying autostart:', err);
  }
}

// IPC Handlers
function setupIpcHandlers() {
  ipcMain.handle('hotkeys:check', (_event, accelerator: string) => {
    if (!accelerator) return { available: false, error: 'Пустое сочетание' };
    try {
      const ok = globalShortcut.register(accelerator, () => {});
      if (ok) {
        try { globalShortcut.unregister(accelerator); } catch {}
        return { available: true };
      }
      return { available: false, error: 'Сочетание занято другим приложением' };
    } catch (err: any) {
      return { available: false, error: err?.message || 'Некорректное сочетание' };
    }
  });

  // Recording a new hotkey in settings needs our own shortcuts out of the way:
  // otherwise pressing e.g. Ctrl+Shift+` fires the global handler and the
  // settings window never sees the key, so the combination could not be changed.
  ipcMain.handle('hotkeys:suspend', () => {
    hotkeySuspendDepth += 1;
    if (hotkeySuspendDepth === 1) {
      globalShortcut.unregisterAll();
      translateRegisteredKey = null;
      console.log('[Hotkeys] Suspended while a new combination is recorded');
    }
    return { ok: true };
  });
  ipcMain.handle('hotkeys:resume', () => {
    if (hotkeySuspendDepth === 0) return { ok: true };
    hotkeySuspendDepth -= 1;
    if (hotkeySuspendDepth === 0) {
      registerHotkeys();
      registerTranslateHotkey();
      console.log('[Hotkeys] Resumed');
    }
    return { ok: true };
  });

  ipcMain.handle('storage:get-settings', () => storage.getSettings());
  ipcMain.handle('storage:is-fresh-install', () => storage.isFreshInstall());
  ipcMain.handle('storage:update-settings', (_event, newSettings) => {
    const updated = storage.updateSettings(newSettings);
    if (newSettings.hotkey || newSettings.mode) {
      registerHotkeys();
      registerTranslateHotkey();
    }
    if (newSettings.translateHotkey !== undefined || newSettings.translateEnabled !== undefined) {
      registerTranslateHotkey();
    }
    if (newSettings.autoStart !== undefined) {
      applyAutoStart(newSettings.autoStart);
    }
    if (newSettings.uiLanguage !== undefined) {
      updateTrayMenu();
    }
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.webContents.send('settings:changed', updated);
    }
    return updated;
  });

  // Portable builds update by re-downloading the exe — electron-updater's
  // NSIS flow does not apply, so scheduled auto-checks stay off.
  initAutoUpdater(() => settingsWindow, { autoCheckDisabled: isPortableApp() });

  ipcMain.handle('storage:get-dictionary', () => storage.getDictionary());
  ipcMain.handle('storage:save-dictionary', (_event, dict) => storage.saveDictionary(dict));

  ipcMain.handle('storage:get-snippets', () => storage.getSnippets());
  ipcMain.handle('storage:save-snippets', (_event, snippets) => storage.saveSnippets(snippets));

  ipcMain.handle('storage:get-prompts', () => storage.getPrompts());
  ipcMain.handle('storage:save-prompts', (_event, prompts) => storage.savePrompts(prompts));

  /* ── Local model manager ── */
  ipcMain.handle('models:catalog', async () => {
    // Remote catalog may add new models / integrity hashes without a release
    await refreshModelCatalog().catch(() => {});
    return getCatalogStatus();
  });
  ipcMain.handle('models:download', async (_event, modelId: string) => {
    const sendProgress = (ev: ModelProgressEvent) => {
      for (const win of [hudWindow, settingsWindow]) {
        if (win && !win.isDestroyed()) {
          win.webContents.send('model:progress', ev);
        }
      }
    };
    try {
      sendProgress({ modelId, state: 'downloading', percent: 0 });
      const { promise } = downloadModel(modelId, sendProgress);
      await promise;
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Ошибка скачивания' };
    }
  });
  ipcMain.handle('models:remove', (_event, modelId: string) => {
    try {
      removeModel(modelId);
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Ошибка удаления' };
    }
  });
  ipcMain.handle('models:check-engine', () => ({ available: true }));

  ipcMain.handle('models:pick-folder', async (_event, shape?: 'file' | 'folder') => {
    const win = settingsWindow || BrowserWindow.getFocusedWindow() || undefined;
    // Windows quirk: openFile+openDirectory together = folder-tree dialog where
    // files are unclickable. The renderer shows its own styled shape chooser
    // and passes the choice here ('file' | 'folder'); defaults to file.
    const wantFolder = shape === 'folder';
    const res = wantFolder
      ? await dialog.showOpenDialog(win as any, {
          title: 'Выберите папку с моделью (*.gguf, *.bin внутри)',
          properties: ['openDirectory']
        })
      : await dialog.showOpenDialog(win as any, {
          title: 'Выберите файл модели (*.gguf, *.bin)',
          filters: [
            { name: 'Модели (GGUF / GGML)', extensions: ['gguf', 'bin'] },
            { name: 'Все файлы', extensions: ['*'] }
          ],
          properties: ['openFile']
        });
    if (res.canceled || !res.filePaths[0]) return null;
    const picked = res.filePaths[0];
    const check = validateModelFolder(picked);
    return {
      path: picked,
      suggestedName: path.basename(picked),
      detectedEngine: check.ok ? check.engine : undefined
    };
  });

  ipcMain.handle('models:register-custom', (_event, model) => registerCustomModel(model));
  ipcMain.handle('models:unregister-custom', (_event, modelId: string) => unregisterCustomModel(modelId));

  ipcMain.handle('storage:get-history', () => storage.getHistory());
  ipcMain.handle('storage:clear-history', () => storage.clearHistory());

  ipcMain.handle('history:export', async (_event, format: 'md' | 'txt' = 'md') => {
    const history = storage.getHistory();
    if (!history || history.length === 0) {
      return { success: false, reason: 'empty' };
    }

    const ext = format === 'txt' ? 'txt' : 'md';
    const dateStr = new Date().toISOString().slice(0, 10);
    const defaultFilename = `dictori_history_${dateStr}.${ext}`;

    const saveRes = await dialog.showSaveDialog(settingsWindow || BrowserWindow.getFocusedWindow() || undefined, {
      title: 'Экспорт истории записей',
      defaultPath: path.join(app.getPath('documents'), defaultFilename),
      filters: [
        format === 'txt'
          ? { name: 'Текстовый документ (*.txt)', extensions: ['txt'] }
          : { name: 'Markdown документ (*.md)', extensions: ['md'] },
        { name: 'Все файлы (*.*)', extensions: ['*'] }
      ]
    });

    if (saveRes.canceled || !saveRes.filePath) {
      return { success: false, reason: 'canceled' };
    }

    let fileContent = '';
    const nowReadable = new Date().toLocaleString('ru-RU');

    if (format === 'txt') {
      fileContent = `ЖУРНАЛ ДИКТОВОК «DICTORI»\nЭкспортировано: ${nowReadable}\nВсего записей: ${history.length}\n` +
        '='.repeat(60) + '\n\n' +
        history.map((item) => {
          const date = new Date(item.timestamp).toLocaleString('ru-RU');
          const appName = item.appContext ? ` [${item.appContext}]` : '';
          return `[${date}]${appName} (${item.latencyMs}мс)\n${item.processedText}\n` + '-'.repeat(40);
        }).join('\n\n');
    } else {
      fileContent = `# Журнал диктовок «Dictori»\n\n` +
        `> **Экспортировано:** ${nowReadable}  \n` +
        `> **Всего записей:** ${history.length}\n\n---\n\n` +
        history.map((item) => {
          const date = new Date(item.timestamp).toLocaleString('ru-RU');
          const appName = item.appContext ? ` \`${item.appContext}\`` : '';
          return `### ${date}${appName} • ${item.latencyMs}мс\n\n${item.processedText}`;
        }).join('\n\n---\n\n');
    }

    await fs.promises.writeFile(saveRes.filePath, fileContent, 'utf-8');
    return { success: true, filePath: saveRes.filePath };
  });

  ipcMain.handle('win32:get-context', () => detectActiveContext());

  ipcMain.handle('win32:inject-text', (_event, text) => {
    return injectTextUnicode(text);
  });

  ipcMain.handle('stt:transcribe', async (_event, audioArrayBuffer: ArrayBuffer, mimeType = 'audio/wav', mode: DictationMode = 'dictation') => {
    // Stop the live stream at once: a partial still in flight must not append
    // words after the final text has been typed.
    liveAccept = false;
    const audioBuffer = Buffer.from(audioArrayBuffer);
    const context = lastActiveContext || detectActiveContext();
    const selectedText = currentSelectionText;
    currentSelectionText = ''; // Consume once
    // Live streaming already typed words into the document: the final pass owns the
    // whole text, so the harness must not inject on its own. Whether those words can
    // be taken back is decided below: a lost target must not duplicate them.
    const streamedText = liveTyped; // snapshot: the stream is cleared in finally

    try {
      const result = await harness.execute({
        audioBuffer,
        mimeType,
        requestedContext: context,
        selectedText,
        mode,
        skipInjection: streamedText.length > 0
      });

      if (result.macroCreated && settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.webContents.send('storage:snippets-changed', storage.getSnippets());
      }

      if (streamedText.length > 0) {
        // Backspace the raw streamed words, then type the polished text in place
        const replaced = clearLiveTyped();
        const macro = result.macroCreated || result.macroSaved;
        result.injected = replaced && !macro && result.text
          ? await injectTextUnicode(result.text)
          : false;
        if (result.injected) noteInjection(result.text, liveTargetHwnd);
        if (replaced) {
          console.log(`[LiveType] stream ${streamedText.length} chars vs final ${result.text.length}: replaced in place`);
        } else {
          console.warn('[LiveType] final text not inserted: live target window lost focus (no duplicate typed)');
        }
      } else if (result.injected) {
        noteInjection(result.text, foregroundHwnd());
      }

      return result;
    } finally {
      liveAccept = false;
      liveTyped = '';
      liveTypeBroken = false;
      liveTargetHwnd = null;
      liveTargetFocus = null;
    }
  });

  // Live preview for the HUD: local-only decode of the audio captured so far.
  // A newer request makes an older in-flight answer stale, so it is dropped.
  let partialPreviewSeq = 0;
  ipcMain.handle('stt:partial', async (_event, audioArrayBuffer: ArrayBuffer, mimeType = 'audio/wav') => {
    const seq = ++partialPreviewSeq;
    try {
      const text = await transcribePartial(Buffer.from(audioArrayBuffer), mimeType);
      // Engines without a live stream (whisper.cpp/gigaam) still show their words
      // where the caret is, not only in the HUD badge: same typing path as the
      // live stream, so the final pass replaces it in place.
      const typed = seq === partialPreviewSeq && text ? typeLiveCommitted(text) : false;
      return { text: seq === partialPreviewSeq ? text : '', typed };
    } catch {
      return { text: '' };
    }
  });

  // Live text while dictating: the tinyasr engine keeps a session open and
  // decodes pushed audio as it arrives, so nothing re-decodes the whole take.
  // Committed words are typed where the caret is, not parked in the HUD badge.
  let liveTyped = '';                        // what this take already typed
  let liveTargetHwnd: number | null = null;  // the window the take types into
  let liveTargetFocus: number | null = null; // the caret host inside that window
  let liveTypeBroken = false;                // stream rewritten or target lost: stop typing
  let liveAccept = false;                    // the take is still recording
  const LIVE_MAX_CHARS = 600;                // cap the stream, the final pass types the rest

  const liveWindowMatches = () => {
    if (process.platform !== 'win32' || liveTargetHwnd === null) return false;
    if (foregroundHwnd() !== liveTargetHwnd) return false;
    // Same window, another input: the caret moved, so streamed words must not land here
    if (liveTargetFocus !== null) {
      const focus = focusedControlHwnd();
      if (focus !== null && focus !== liveTargetFocus) return false;
    }
    return true;
  };

  const clearLiveTyped = (): boolean => {
    if (liveTyped.length === 0) return true;
    if (!liveWindowMatches() || !injectBackspaces(liveTyped.length)) return false;
    liveTyped = '';
    return true;
  };

  // true when the streamed words now live in the app, so the HUD can stay quiet
  const typeLiveCommitted = (committed: string): boolean => {
    if (!liveAccept || liveTypeBroken || process.platform !== 'win32' || liveTargetHwnd === null) return false;
    if (liveTyped.length >= LIVE_MAX_CHARS) {
      liveTypeBroken = true;
      return false;
    }
    if (!liveWindowMatches()) {
      liveTypeBroken = true;
      return false;
    }
    if (!committed.startsWith(liveTyped) && !clearLiveTyped()) {
      // A rewrite we cannot take back must not be typed twice
      liveTypeBroken = true;
      return false;
    }
    const delta = committed.slice(liveTyped.length);
    if (delta && !injectTextFast(delta)) {
      liveTypeBroken = true;
      return false;
    }
    liveTyped = committed;
    return liveTyped.length > 0;
  };

  ipcMain.handle('stt:live-start', async () => {
    liveTyped = '';
    liveTypeBroken = false;
    liveAccept = true;
    // Where this take types: captured for every engine, because the partial
    // preview path types into the same caret when no live stream is available.
    liveTargetHwnd = foregroundHwnd();
    liveTargetFocus = focusedControlHwnd();
    const settings = storage.getSettings();
    if ((settings.provider || 'groq') !== 'local') return { ok: false };
    const modelId = settings.localModelId;
    if (!modelId || !isLiveStreamingSupported(modelId)) return { ok: false };
    try {
      const ok = await startLiveStream(modelId, settings.language || 'ru');
      return { ok };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('stt:live-push', async (_event, pcm: ArrayBuffer) => {
    // Cap reached or the caret is gone: stop streaming and let the final pass work
    if (!liveAccept || liveTypeBroken) return { committed: '', partial: '', typed: false, stopped: true };
    // koffi needs its own aligned Float32Array; the typed-array constructor copies
    // the transport bytes natively (no per-sample loop)
    const update = await pushLiveAudio(new Float32Array(pcm));
    const typed = typeLiveCommitted(update.committed);
    return { ...update, typed, stopped: liveTypeBroken };
  });

  ipcMain.handle('stt:live-stop', () => {
    // A push still in flight must not land after the take ended
    liveAccept = false;
    stopLiveStream();
    return { ok: true };
  });

  // Take the streamed words back when the take is cancelled or too short
  ipcMain.handle('stt:live-discard', () => {
    const discarded = liveTyped.length;
    liveAccept = false;
    clearLiveTyped();
    liveTyped = '';
    liveTypeBroken = false;
    liveTargetHwnd = null;
    liveTargetFocus = null;
    return { ok: true, discarded };
  });

  ipcMain.handle('stt:check-local', () => checkLocalWhisperAvailable());

  ipcMain.handle('harness:get-metrics', () => {
    return harness.observability.getMetricsSummary();
  });

  ipcMain.handle('app:get-version', () => app.getVersion());

  ipcMain.handle('app:open-licenses-folder', async () => {
    const candidates = [
      path.join(process.resourcesPath || '', 'transcribe', 'win-x64', 'licenses'),
      path.join(__dirname, '..', 'resources', 'transcribe', 'win-x64', 'licenses')
    ];
    for (const dir of candidates) {
      try {
        if (fs.existsSync(dir)) {
          await shell.openPath(dir);
          return { ok: true };
        }
      } catch {}
    }
    return { ok: false };
  });

  ipcMain.on('window:open-settings', () => createSettingsWindow());
  ipcMain.on('window:close-settings', () => settingsWindow?.close());
  ipcMain.on('window:minimize-settings', () => settingsWindow?.minimize());
  let hudPosDebounceTimer: NodeJS.Timeout | null = null;
  ipcMain.on('window:move-hud', (_event, { deltaX, deltaY }) => {
    if (!hudWindow || hudWindow.isDestroyed()) return;
    const [currentX, currentY] = hudWindow.getPosition();
    const newX = Math.round(currentX + deltaX);
    const newY = Math.round(currentY + deltaY);
    hudWindow.setPosition(newX, newY);

    if (hudPosDebounceTimer) clearTimeout(hudPosDebounceTimer);
    hudPosDebounceTimer = setTimeout(() => {
      storage.updateSettings({ hudPosition: { x: newX, y: newY } });
    }, 400);
  });
  ipcMain.on('window:save-hud-position', (_event, pos: { x: number; y: number }) => {
    storage.updateSettings({ hudPosition: pos });
  });
  ipcMain.on('window:hide-hud', () => {
    if (hudWindow && !hudWindow.isDestroyed()) {
      hudWindow.hide();
    }
  });
  ipcMain.on('hud:recording-stopped', () => {
    // recording stopped
  });
}

if (gotTheLock) {
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      // Only allow media (microphone) capture for speech dictation
      if (permission === 'media') {
        return callback(true);
      }
      callback(false);
    });
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      return permission === 'media';
    });

    if (process.platform === 'darwin') {
      try {
        if (systemPreferences && typeof systemPreferences.isTrustedAccessibilityClient === 'function') {
          const isTrusted = systemPreferences.isTrustedAccessibilityClient(true);
          console.log('[Platform] macOS Accessibility permission status:', isTrusted);
        }
      } catch (err) {
        console.warn('[Platform] macOS Accessibility check error:', err);
      }
    }

    setupIpcHandlers();
    createHudWindow();

    // Fetch the model catalog in the background (bundled list stays the fallback)
    refreshModelCatalog().catch(() => {});

    // Speaky -> Dictori: migrate old model ids to their current catalog equivalents
    try {
      const s = storage.getSettings();
      const idMap: Record<string, string> = {
        'parakeet-v3-q5': 'parakeet-ultra-q5',
        'parakeet-v3-q4': 'parakeet-ultra-q5',
        'whisper-small-q5': 'whisper-small-q6'
      };
      const mapped = s.localModelId ? idMap[s.localModelId] : undefined;
      if (mapped) {
        storage.updateSettings({ localModelId: mapped });
        console.log(`[Migration] localModelId: ${s.localModelId} -> ${mapped}`);
      }
    } catch (err) {
      console.warn('[Migration] model id migration failed:', err);
    }

    const settings = storage.getSettings();

    // Show settings window on manual launch; keep quiet only on system boot autostart
    const isAutostart = process.argv.includes('--autostart');
    if (!isAutostart) {
      createSettingsWindow();
    }

    createTray();
    registerHotkeys();
    registerTranslateHotkey();

    // Apply autostart state if configured
    if (settings.autoStart) {
      applyAutoStart(true);
    }

    // Continuously track foreground external window so clicking HUD buttons knows where to insert text
    setInterval(() => {
      rememberForegroundWindow();
    }, 400);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createHudWindow();
      }
    });
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', (e: any) => {
    // Don't quit app on Windows when windows close; keep in tray
    e?.preventDefault?.();
  });
}
