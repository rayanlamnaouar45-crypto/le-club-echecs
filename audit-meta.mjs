import { readFile, readdir } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
const titres = new Map(), descs = new Map();
for (const f of (await readdir('.')).filter((n) => n.endsWith('.html') && !n.startsWith('google')).sort()) {
  const d = new JSDOM(await readFile(f, 'utf8')).window.document;
  const t = d.title.trim();
  const desc = d.querySelector('meta[name=description]')?.content?.trim() ?? '';
  const canon = d.querySelector('link[rel=canonical]')?.getAttribute('href');
  const og = d.querySelector('meta[property="og:title"]')?.content;
  const prob = [];
  if (!t) prob.push('sans titre');
  if (t.length > 65) prob.push(`titre long (${t.length})`);
  if (!desc) prob.push('sans méta description');
  else if (desc.length < 70 || desc.length > 170) prob.push(`description ${desc.length} car.`);
  if (!canon) prob.push('sans canonical');
  if (!og) prob.push('sans og:title');
  titres.set(t, [...(titres.get(t) ?? []), f]);
  descs.set(desc, [...(descs.get(desc) ?? []), f]);
  if (prob.length) console.log(f.padEnd(22), prob.join(' | '));
}
for (const [t, fs] of titres) if (fs.length > 1) console.log('TITRE DUPLIQUÉ:', t, '→', fs.join(', '));
for (const [t, fs] of descs) if (fs.length > 1 && t) console.log('DESCRIPTION DUPLIQUÉE:', fs.join(', '));
console.log('--- fin');
