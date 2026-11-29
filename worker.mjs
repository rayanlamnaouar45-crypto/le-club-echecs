import { parentPort, workerData } from 'node:worker_threads';
import { DatabaseSync } from 'node:sqlite';
import { lookup, detail } from './query.mjs';
import { validateStudy } from './personal.mjs';
const db = new DatabaseSync(workerData, { readOnly: true });
if (db.prepare('PRAGMA user_version').get().user_version !== 1)
  throw Error('Version du catalogue incompatible.');
db.exec('PRAGMA query_only=ON; PRAGMA cache_size=-16000; PRAGMA temp_store=FILE');
parentPort.on('message', ({ id, op, input }) => {
  try {
    parentPort.postMessage({
      id,
      value:
        op === 'validateStudy'
          ? validateStudy(input.data, detail(db, input.game))
          : lookup(db, op, input),
    });
  } catch (e) {
    if (!e.status) console.error('Lecture des archives :', e.message);
    parentPort.postMessage({
      id,
      status: e.status ?? 503,
      error: e.status ? e.message : 'Lecture du catalogue indisponible.',
    });
  }
});
