import { workerData, parentPort } from 'node:worker_threads';
import { writeFile } from 'node:fs/promises';
import { loadVendorLookup } from './aggregate/vendors.js';
import { analyze } from './pipeline.js';
import type { Thresholds } from './detectors/context.js';

const input = workerData as { path: string; output: string; vendorFile?: string; maxPackets: number; thresholds: Thresholds };
try {
  const { index, ...analysis } = await analyze(input.path, {
    vendorLookup: input.vendorFile ? await loadVendorLookup(input.vendorFile) : undefined,
    maxPackets: input.maxPackets, thresholds: input.thresholds,
    progress: (progress, stage) => parentPort?.postMessage({ progress, stage }),
  });
  parentPort?.postMessage({ progress: 98, stage: 'Writing analysis to local storage' });
  await writeFile(input.output, JSON.stringify({ ...analysis, index }), { mode: 0o600 });
  parentPort?.postMessage({ done: true });
} catch (error) {
  parentPort?.postMessage({ error: error instanceof Error ? error.message : 'Capture analysis failed' });
}
