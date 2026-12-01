/**
 * Contrôles du moteur de sons de l'échiquier (WebAudio synthétisé).
 * Exécuter avec `npm run test:sons`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

function fakeAudio() {
  const created = { oscillators: 0, buffers: 0, gains: 0, filters: 0 };
  class FakeContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.destination = {};
    }
    createGain() {
      created.gains += 1;
      return {
        gain: {
          value: 0,
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
          setTargetAtTime() {},
        },
        connect: (node) => node,
      };
    }
    createOscillator() {
      created.oscillators += 1;
      return {
        type: 'sine',
        frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect: (node) => node,
        start() {},
        stop() {},
      };
    }
    createBufferSource() {
      created.buffers += 1;
      return { buffer: null, connect: (node) => node, start() {}, stop() {} };
    }
    createBiquadFilter() {
      created.filters += 1;
      return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: (node) => node };
    }
    createBuffer(_channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    resume() {
      this.state = 'running';
      return Promise.resolve();
    }
  }
  return { created, FakeContext };
}

const fake = fakeAudio();
const store = new Map();
globalThis.AudioContext = fake.FakeContext;
globalThis.document = { hidden: false };
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const sound = await import('../board-sound.mjs?test=board-sound');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('son actif par défaut mais silencieux avant le premier geste', () => {
  assert.equal(sound.isEnabled(), true);
  assert.equal(sound.play('move'), false, 'aucun son sans geste utilisateur');
  assert.equal(fake.created.oscillators, 0);
});

test('activation : le choix est retenu sur l’appareil et l’audio démarre', () => {
  assert.equal(sound.setEnabled(true), true);
  assert.equal(store.get('le-club-board-sound'), 'on');
  assert.equal(sound.isEnabled(), true);
  assert.equal(sound.unlock(), true);
  assert.ok(fake.created.gains > 0, 'la sortie principale est créée');
});

test('chaque type de coup produit un son distinct sans erreur', async () => {
  for (const kind of sound.kinds) {
    const before = fake.created.oscillators + fake.created.buffers;
    await wait(55);
    const played = sound.play(kind);
    assert.equal(played, true, `le son ${kind} doit être joué`);
    assert.ok(fake.created.oscillators + fake.created.buffers > before, `le son ${kind} crée des nœuds`);
  }
});

test('announce choisit le son selon le coup de chess.js', async () => {
  await wait(55);
  assert.equal(sound.announce({ flags: 'n', from: 'e2', to: 'e4' }), true);
  await wait(55);
  assert.equal(sound.announce({ flags: 'k', from: 'e1', to: 'g1' }), true);
  await wait(55);
  assert.equal(sound.announce({ flags: 'b', captured: 'p', from: 'd4', to: 'e5' }), true);
  await wait(55);
  assert.equal(sound.announce({ flags: 'np', promotion: 'q', from: 'a7', to: 'a8' }), true);
});

test('un coup très rapproché est ignoré (anti-cascade)', async () => {
  await wait(55);
  assert.equal(sound.play('move'), true);
  assert.equal(sound.play('move'), false);
});

test('onglet masqué ou son coupé : silence', async () => {
  await wait(55);
  globalThis.document.hidden = true;
  assert.equal(sound.play('capture'), false);
  globalThis.document.hidden = false;
  assert.equal(sound.toggle(), false);
  assert.equal(store.get('le-club-board-sound'), 'off');
  assert.equal(sound.play('move'), false);
  assert.equal(sound.kinds.includes('unknown'), false);
});
