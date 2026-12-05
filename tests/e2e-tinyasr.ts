/**
 * E2E: tinyasr engine inside a real Electron main process.
 * Downloads the multi-file model (github + gunzip), then transcribes a wav
 * through the same transcribeAudioLocal path the dictation uses.
 *
 * usage: electron tests/e2e-tinyasr.js <audio.wav>
 */
import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { downloadModel, getCatalogStatus, getModelsDir } from '../electron/services/modelManager';
import { transcribeAudioLocal, shutdownLocalWhisper } from '../electron/services/localWhisper';

const MODEL_ID = 'tinyasr-en-ru-uk';

async function main() {
  await app.whenReady();
  process.env.SPEAKY_TINYASR_WORKER = path.resolve(__dirname, '..', 'dist-electron', 'services', 'tinyasrWorker.js');

  const wavPath = process.argv[2];
  if (!wavPath) throw new Error('usage: electron tests/e2e-tinyasr.js <audio.wav>');

  console.log('[e2e] models dir:', getModelsDir());
  const before = getCatalogStatus().find((m) => m.id === MODEL_ID);
  console.log('[e2e] installed before:', before?.installed);

  if (!before?.installed) {
    const t0 = Date.now();
    let lastPct = -1;
    const { promise } = downloadModel(MODEL_ID, (ev) => {
      const pct = Math.floor(ev.percent ?? -1);
      if (pct !== lastPct && pct % 10 === 0) {
        lastPct = pct;
        console.log(`[e2e] ${ev.state} ${pct}% ${ev.receivedMB ?? 0}MB`);
      }
    });
    await promise;
    console.log('[e2e] download finished in', Date.now() - t0, 'ms');
  }

  const dir = path.join(getModelsDir(), 'tinyasr', MODEL_ID);
  console.log(
    '[e2e] files:',
    fs.readdirSync(dir)
      .map((f) => `${f}=${(fs.statSync(path.join(dir, f)).size / 1048576).toFixed(1)}MB`)
      .join(', ')
  );
  console.log('[e2e] installed after:', getCatalogStatus().find((m) => m.id === MODEL_ID)?.installed);

  const buf = fs.readFileSync(wavPath);
  const t1 = Date.now();
  const r = await transcribeAudioLocal(buf, 'audio/wav', 'en', MODEL_ID);
  console.log('[e2e] TEXT:', r.text);
  console.log(`[e2e] cold run ${Date.now() - t1}ms (service ${r.latencyMs}ms)`);

  const t2 = Date.now();
  const r2 = await transcribeAudioLocal(buf, 'audio/wav', 'en', MODEL_ID);
  console.log(`[e2e] warm run ${Date.now() - t2}ms TEXT: ${r2.text}`);

  const ok = /morning|engine|dictation|recognition/i.test(r2.text);
  console.log('[e2e] RESULT:', ok ? 'PASS' : 'CHECK-TEXT');

  shutdownLocalWhisper();
  app.quit();
}

main().catch((err) => {
  console.error('[e2e] FAIL:', err?.message || err);
  app.quit();
  process.exit(1);
});
