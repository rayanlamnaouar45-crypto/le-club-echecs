import { Worker } from 'node:worker_threads';
import { catalogPath } from '../tools/prepare-library.mjs';
import { httpError } from './query.mjs';
let worker = null,
  serial = 0;
const pending = new Map();
function open(file) {
  const w = new Worker(new URL('./worker.mjs', import.meta.url), { workerData: file });
  worker = w;
  const drop = () => {
    if (worker !== w) return;
    worker = null;
    for (const job of pending.values())
      job.finish(httpError(503, 'Catalogue indisponible. Réessaie dans un instant.'));
  };
  w.on('error', (e) => {
    console.error('Catalogue :', e.message);
    drop();
  });
  w.on('exit', drop);
  w.on('message', (v) =>
    pending.get(v.id)?.finish(v.error ? httpError(v.status, v.error) : null, v.value)
  );
  w.unref();
  return w;
}
export async function catalog(op, input) {
  const file = await catalogPath();
  if (pending.size >= 40) throw httpError(503, 'Le catalogue est occupé. Réessaie dans un instant.');
  const w = worker ?? open(file),
    id = ++serial;
  return new Promise((ok, fail) => {
    const finish = (e, v) => {
      clearTimeout(timer);
      pending.delete(id);
      e ? fail(e) : ok(v);
    };
    const timer = setTimeout(() => {
      finish(httpError(503, 'Recherche trop longue. Précise les filtres.'));
      void w.terminate();
    }, 10000);
    pending.set(id, { finish });
    w.postMessage({ id, op, input });
  });
}
