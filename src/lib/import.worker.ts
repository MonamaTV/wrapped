/// <reference lib="webworker" />
import { importFiles } from './import';
import type { ImportResult } from './types';

export type WorkerMessage =
  | { type: 'progress'; fraction: number; stage: 'opening' | 'unzipping' | 'reading' | 'counting' }
  | { type: 'done'; result: ImportResult };

const post = (m: WorkerMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<{ files: File[] }>) => {
  const files = e.data.files;
  const total = files.reduce((n, f) => n + f.size, 0) || 1;
  let done = 0;
  const inputs = [];
  for (const f of files) {
    inputs.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    done += f.size;
    post({ type: 'progress', fraction: 0.05 * (done / total), stage: 'opening' });
  }
  const result = importFiles(inputs, (fraction, stage) => post({ type: 'progress', fraction, stage }));
  post({ type: 'done', result });
};
