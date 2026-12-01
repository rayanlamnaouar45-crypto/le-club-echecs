/**
 * Sons de l'échiquier — synthétisés à la volée, aucun fichier audio.
 *
 * · coup ordinaire : petit clic de bois filtré
 * · capture : impact plus grave
 * · roque : deux clics rapprochés
 * · échec : deux notes montantes
 * · promotion : arpège
 * · fin de partie : accord
 * · coup refusé : bourdonnement court
 *
 * Le réglage est partagé par les échiquiers du site et conservé sur l'appareil.
 * Les navigateurs exigent un geste avant de produire du son : `unlock()` est
 * appelé au premier appui (voir preferences-ui.mjs).
 */
const KEY = 'le-club-board-sound';
const VOLUME = 0.5;

let context = null;
let master = null;
let noiseCache = new Map();
let enabled = readStored();
let lastPlayed = 0;

function readStored() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function isEnabled() {
  return enabled;
}

/** Active ou coupe le son et retient le choix sur cet appareil. */
export function setEnabled(value, { persist = true } = {}) {
  enabled = Boolean(value);
  if (persist) {
    try {
      localStorage.setItem(KEY, enabled ? 'on' : 'off');
    } catch {
      /* stockage refusé : le réglage ne vaut que pour la page */
    }
  }
  if (enabled) unlock();
  return enabled;
}

export function toggle() {
  return setEnabled(!enabled);
}

function audio() {
  if (context) return context;
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor({ latencyHint: 'interactive' });
    master = context.createGain();
    master.gain.value = VOLUME;
    master.connect(context.destination);
  } catch {
    context = null;
  }
  return context;
}

/** À appeler depuis un geste utilisateur : crée ou réveille le contexte audio. */
export function unlock() {
  const ctx = audio();
  if (ctx && ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return Boolean(ctx);
}

function noise(ctx, seconds) {
  const key = `${ctx.sampleRate}:${seconds}`;
  const cached = noiseCache.get(key);
  if (cached) return cached;
  const length = Math.max(1, Math.ceil(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const decay = 1 - i / length;
    data[i] = (Math.random() * 2 - 1) * decay * decay;
  }
  noiseCache.set(key, buffer);
  return buffer;
}

/** Bruit filtré : l'attaque « bois » des pièces. */
function click(ctx, { at = 0, duration = 0.05, frequency = 1400, q = 1.1, gain = 0.22 } = {}) {
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx, Math.max(0.06, duration));
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const envelope = ctx.createGain();
  const start = ctx.currentTime + at;
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter).connect(envelope).connect(master);
  source.start(start);
  source.stop(start + duration + 0.02);
}

/** Note tenue : la « voix » du coup. */
function tone(ctx, { at = 0, frequency = 220, duration = 0.12, type = 'sine', gain = 0.16, glide = null } = {}) {
  const osc = ctx.createOscillator();
  const envelope = ctx.createGain();
  const start = ctx.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  if (glide) osc.frequency.exponentialRampToValueAtTime(glide, start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(envelope).connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

const SOUNDS = {
  move(ctx) {
    click(ctx, { duration: 0.045, frequency: 1500, q: 1.3, gain: 0.2 });
    tone(ctx, { frequency: 210, duration: 0.07, gain: 0.1 });
  },
  capture(ctx) {
    click(ctx, { duration: 0.075, frequency: 780, q: 0.9, gain: 0.3 });
    tone(ctx, { frequency: 132, duration: 0.14, type: 'triangle', gain: 0.18, glide: 96 });
  },
  castle(ctx) {
    click(ctx, { duration: 0.04, frequency: 1500, gain: 0.18 });
    tone(ctx, { frequency: 210, duration: 0.06, gain: 0.09 });
    click(ctx, { at: 0.09, duration: 0.04, frequency: 1650, gain: 0.16 });
    tone(ctx, { at: 0.09, frequency: 250, duration: 0.06, gain: 0.08 });
  },
  check(ctx) {
    tone(ctx, { frequency: 740, duration: 0.09, type: 'triangle', gain: 0.13 });
    tone(ctx, { at: 0.1, frequency: 988, duration: 0.14, type: 'triangle', gain: 0.12 });
  },
  promote(ctx) {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      tone(ctx, { at: index * 0.055, frequency, duration: 0.1, type: 'triangle', gain: 0.1 });
      click(ctx, { at: index * 0.055, duration: 0.03, frequency: 1800, gain: 0.07 });
    });
  },
  end(ctx) {
    [392, 494, 587].forEach((frequency) => {
      tone(ctx, { frequency, duration: 0.42, type: 'triangle', gain: 0.075 });
    });
    click(ctx, { duration: 0.05, frequency: 600, gain: 0.1 });
  },
  illegal(ctx) {
    tone(ctx, { frequency: 150, duration: 0.075, type: 'sawtooth', gain: 0.07, glide: 110 });
    tone(ctx, { at: 0.09, frequency: 140, duration: 0.075, type: 'sawtooth', gain: 0.06, glide: 100 });
  },
  select(ctx) {
    click(ctx, { duration: 0.025, frequency: 2100, q: 2, gain: 0.07 });
  },
  tick(ctx) {
    click(ctx, { duration: 0.02, frequency: 2600, q: 2.4, gain: 0.05 });
  },
};

const KINDS = Object.keys(SOUNDS);

/** Joue un son court. Renvoie false si le son est coupé, indisponible ou trop rapproché. */
export function play(kind = 'move') {
  if (!enabled || document.hidden) return false;
  const name = KINDS.includes(kind) ? kind : 'move';
  const ctx = audio();
  if (!ctx || ctx.state !== 'running') return false;
  const now = performance.now();
  if (now - lastPlayed < 45) return false;
  lastPlayed = now;
  try {
    SOUNDS[name](ctx);
    return true;
  } catch {
    return false;
  }
}

/** Choisit le son correspondant à un coup de chess.js (`{captured, flags, promotion}`). */
export function announce(move) {
  if (!move) return play('move');
  const flags = String(move.flags ?? '');
  if (flags.includes('k') || flags.includes('q')) return play('castle');
  if (move.promotion) return play('promote');
  if (move.captured) return play('capture');
  return play('move');
}

export const kinds = KINDS;
