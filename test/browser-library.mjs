// Optional Chromium smoke test. Run against a local server; never creates accounts or writes to Neon.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { Chess } from '../chess.js';
const origin = process.env.LIBRARY_BROWSER_ORIGIN ?? 'http://127.0.0.1:8091';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
  errors = [];
page.setDefaultTimeout(10000);
page.on('pageerror', (e) => errors.push(e.message));
const goto = (path) => page.goto(new URL(path, origin).href);
const find = (s) => page.locator(s),
  wait = (s) => find(s).first().waitFor();
const button = (name) => page.getByRole('button', { name });
const text = (s) => page.getByText(s, { exact: true }).waitFor();
const opera = '/bibliotheque?game=pawn-67024c05';
try {
  await goto('/bibliotheque?min=2700');
  await wait('tbody tr');
  const first = await find('.archive-table a').first().getAttribute('href');
  await find('#load-more').click();
  await page.getByText(/Page 2 ·/).waitFor();
  assert.notEqual(await find('.archive-table a').first().getAttribute('href'), first);
  await find('#page-back').click();
  await page.getByText(/Page 1 ·/).waitFor();
  assert.equal(await find('.archive-table a').first().getAttribute('href'), first);
  await goto('/bibliotheque?player=Magnus+Nakamura');
  await text('0 notice affichée.');
  assert.ok(!(await find('#load-more').isVisible()));
  console.log('Pagination, filtre Elo et absence de résultats : OK');

  await goto('/bibliotheque?tab=carnet');
  await page.getByLabel('Créer une bibliothèque personnelle').fill('Études du jeudi');
  await button('Créer').click();
  await page.getByRole('heading', { name: 'Études du jeudi' }).waitFor();
  await goto(opera);
  await find('#bookmark:not(:disabled)').click();
  await wait('#bookmark[aria-pressed=true]');
  await find('#shelves').selectOption({ label: 'Études du jeudi' });
  await find('#file-game').click();
  await button('Retirer de cette collection').waitFor();
  await find('#note-input').fill('Repérer les lignes ouvertes.');
  await find('#note-save').click();
  await text('Annotation enregistrée.');
  await find('[data-square=d2]').click();
  await find('[data-square=d4]').click();
  await button('Enregistrer la variante').click();
  await button('Variante : d4').waitFor();
  await page.reload();
  await button('Variante : d4').waitFor();
  assert.equal(await find('#note-input').inputValue(), 'Repérer les lignes ouvertes.');
  await find('#source-info summary').click();
  const download = page.waitForEvent('download');
  await find('#download').click();
  const pgn = await readFile(await (await download).path(), 'utf8');
  const g = new Chess();
  g.loadPgn(pgn, { strict: true });
  assert.equal(g.history().length, 33);
  console.log('Carnet invité, annotation, variante et téléchargement du PGN complet : OK');

  await goto('/bibliotheque?game=chennai-2013&ply=53');
  await wait('#board>button');
  await find('[data-square=b2]').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.square), 'c2');
  await find('[data-square=b2]').click();
  await find('[data-square=b1]').click();
  await wait('#promotion[open]');
  await find('#promotion-cancel').click();
  await text('Demi-coup 53 / 56');
  await find('[data-square=b1]').click();
  await find('#promotion-choices').getByRole('button', { name: 'cavalier' }).click();
  await text('Variante · 1 / 1');
  assert.match(await find('[data-square=b1]').getAttribute('aria-label'), /cavalier, noirs/);
  await button('Retour à la partie').click();
  await find('#flip').click();
  assert.equal(await find('#board>button').first().getAttribute('data-square'), 'h1');
  await page.evaluate(async () => {
    const { initial } = await import('/preferences-core.mjs');
    const p = initial();
    Object.assign(p.profiles[0].options, {
      orientation: 'black',
      promotion: 'queen',
      theme: 'fjord',
      coordinates: 'off',
    });
    localStorage.setItem('club-guest-preferences-v1', JSON.stringify(p));
  });
  await page.reload();
  await wait('#board>button');
  assert.equal(await find('#board>button').first().getAttribute('data-square'), 'h1');
  assert.equal(await find('body').getAttribute('data-pref-theme'), 'fjord');
  await find('[data-square=b2]').click();
  await find('[data-square=b1]').click();
  await text('Variante · 1 / 1');
  assert.match(await find('[data-square=b1]').getAttribute('aria-label'), /dame, noirs/);
  console.log(
    'Clavier, orientation, préférences, sous-promotion, annulation et promotion automatique : OK'
  );

  await goto(opera + '&ply=30&study=1&guide=morphy');
  await button('Marquer cette étape comme étudiée').click();
  await button(/Étape étudiée/).waitFor();
  assert.equal(await find('#score-list button').count(), 30);
  assert.equal(await find('#score-text').inputValue(), '');
  assert.ok(!(await find('#download').isVisible()));
  // Deterministic cancellation while the authorization request is outstanding.
  let release, received, served;
  const paused = new Promise((resolve) => {
      release = resolve;
    }),
    intercepted = new Promise((ok) => {
      received = ok;
    }),
    handled = new Promise((ok) => {
      served = ok;
    });
  await page.route(
    '**/analysis-access',
    async (r) => {
      received();
      await paused;
      await r.fulfill({ json: { allowed: true } });
      served();
    },
    { times: 1 }
  );
  await find('#manual-move').fill('Qb8+');
  await find('#play-move').click();
  await intercepted;
  await find('#cancel-engine').click();
  release();
  await handled;
  assert.equal(await find('#calculation').innerText(), '');
  await find('#manual-move').fill('Qd3');
  await find('#play-move').click();
  await find('.calc-reading').waitFor({ timeout: 45000 });
  assert.ok(!(await find('.calc-reading strong').innerText()).includes('Ton coup est le premier choix'));
  await find('#manual-move').fill('Qb8+');
  await find('#play-move').click();
  await page.getByText('Ton coup est le premier choix du moteur.').waitFor({ timeout: 45000 });
  assert.equal(await find('#score-list button').count(), 30);
  await button(/Travailler cette position/).click();
  await page.waitForURL('**/entrainement?mode=archives');
  await page.getByRole('heading', { name: 'Étude d’une partie historique' }).waitFor();
  // Refusing access during training must also stop hints/solution, not just new exercises.
  await page.route('**/analysis-access', (r) => r.fulfill({ json: { allowed: false } }));
  await find('#solution').click();
  await text('Séance suspendue');
  assert.equal(await find('#idea').innerText(), '');
  await goto(opera + '&ply=30&study=1');
  await find('#manual-move').fill('Qb8+');
  await find('#play-move').click();
  await page.getByText(/Aucune correction disponible/).waitFor();
  assert.equal(await find('.calc-reading').count(), 0);
  await find('#reveal').click();
  assert.equal(await find('#score-list button').count(), 31);
  await page.unroute('**/analysis-access');
  console.log(
    'Étude sans divulgation, correction Stockfish (deux coups), arrêt, transfert et garde de jeu classé : OK'
  );

  await goto(opera + '&ply=30');
  await button(/Ouvrir dans Analyse/).click();
  await page.waitForURL('**/analyse');
  await page.waitForFunction(() =>
    document.querySelector('#position').textContent.startsWith('30 / 33')
  );
  await find('#library-position').click();
  await wait('.archive-table a');
  assert.ok(
    (await find('.archive-table a[href*="pawn-67024c05"]').first().getAttribute('href')).includes(
      'ply=30'
    )
  );
  await goto('/bibliotheque?guide=morphy');
  await page.getByText(/Observer · étudiée/).waitFor();
  await page.getByRole('link', { name: 'Lire le portrait de Paul Morphy →' }).click();
  await page.getByRole('heading', { name: 'Paul Morphy', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Rechercher ses parties' }).click();
  await wait('.archive-table a');
  await goto('/bibliotheque?theme=matchs');
  await page.getByRole('link', { name: /La course sur deux ailes/ }).click();
  await wait('#board a,#bottom-player a');
  console.log(
    'Analyse et recherche FEN inversée, collection, profil de maître, progression de parcours : OK'
  );

  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    '/bibliotheque',
    '/bibliotheque?player=Carlsen',
    opera,
    '/bibliotheque?tab=carnet',
  ]) {
    await goto(path);
    await wait(
      path.includes('game=')
        ? '#board>button'
        : path.includes('carnet')
          ? '.shelf-card'
          : '.archive-table a'
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
  }
  assert.deepEqual(errors, []);
  console.log('Version mobile sans débordement ; aucune exception navigateur.');
} finally {
  await browser.close();
}
