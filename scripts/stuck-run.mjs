// Run a leaf on one input inside a worker with a watchdog. Prints one JSON line: {result|hang|trap, ms}.
// Usage: node scripts/stuck-run.mjs <leaf.wasm> <ascii input> [watchdog-ms]
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
if (isMainThread) {
  const [file, input, ms = '2000'] = process.argv.slice(2);
  const t0 = performance.now();
  const w = new Worker(new URL(import.meta.url), { workerData: { bytes: readFileSync(file), input } });
  const out = (o) => { console.log(JSON.stringify({ file, input, watchdog_ms: Number(ms), ...o, ms: Math.round(performance.now() - t0) })); process.exit(0); };
  const timer = setTimeout(() => { w.terminate().then(() => out({ outcome: 'hang', note: `no return after ${ms} ms; watchdog terminated the worker` })); }, Number(ms));
  w.on('message', (m) => { clearTimeout(timer); out(m); });
  w.on('error', (e) => { clearTimeout(timer); out({ outcome: 'trap', error: String(e.message ?? e) }); });
} else {
  const { instance } = await WebAssembly.instantiate(workerData.bytes);
  const mem = new Uint8Array(instance.exports.memory.buffer);
  const data = Buffer.from(workerData.input, 'latin1');
  mem.set(data, 4096);
  parentPort.postMessage({ outcome: 'returned', result: instance.exports.leaf_main(4096, data.length) });
}
