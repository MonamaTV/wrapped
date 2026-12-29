import type { ImportResult } from './types';
import type { WorkerMessage } from './import.worker';

/** Reads the chosen files in a Web Worker so the page stays responsive. */
export function runImport(files: File[], onProgress: (fraction: number, stage: string) => void): Promise<ImportResult> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<WorkerMessage>) => {
      if (e.data.type === 'progress') onProgress(e.data.fraction, e.data.stage);
      else {
        worker.terminate();
        resolve(e.data.result);
      }
    };
    worker.onerror = () => {
      worker.terminate();
      resolve({ ok: false, error: { code: 'unsupported', opened: files.map((f) => f.name) } });
    };
    worker.postMessage({ files });
  });
}
