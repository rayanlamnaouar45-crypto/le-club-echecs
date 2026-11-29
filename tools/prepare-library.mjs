import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, stat, rename, rm, readFile } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { createHash, randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

let preparing;
async function prepare() {
  if (process.env.LIBRARY_DB) return resolve(process.env.LIBRARY_DB);
  const root = new URL('../library/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('snapshot.json', root), 'utf8'));
  const dir = fileURLToPath(new URL('../build/', import.meta.url));
  const dest = resolve(dir, `archive-${manifest.sha256}.sqlite`);
  if ((await stat(dest).catch(() => null))?.size === manifest.bytes) {
    const cached = createHash('sha256');
    for await (const buf of createReadStream(dest)) cached.update(buf);
    if (cached.digest('hex') === manifest.sha256) return dest;
  }
  await mkdir(dir, { recursive: true });
  const tmp = `${dest}.${randomUUID()}.tmp`,
    hash = createHash('sha256');
  try {
    await pipeline(
      createReadStream(new URL(manifest.file, root)),
      createGunzip(),
      async function* (chunks) {
        for await (const chunk of chunks) {
          hash.update(chunk);
          yield chunk;
        }
      },
      createWriteStream(tmp, { flags: 'wx' })
    );
    if (hash.digest('hex') !== manifest.sha256) throw Error('Empreinte du catalogue incorrecte.');
    await rename(tmp, dest);
  } finally {
    await rm(tmp, { force: true });
  }
  return dest;
}
export const catalogPath = () =>
  (preparing ??= prepare().catch((e) => {
    preparing = null;
    throw e;
  }));
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  console.log(await catalogPath());
