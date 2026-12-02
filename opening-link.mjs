/**
 * Adresse d'une position d'ouverture.
 *
 * La page `/ouvertures` sait déjà **lire** `?fen=…&moves=…&tab=…` ; ce module
 * écrit la même chose, pour qu'une position affichée puisse être envoyée à
 * quelqu'un ou retrouvée après un rechargement. Une seule définition du format,
 * testée sans navigateur.
 */
import { DEFAULT_POSITION } from './chess.js';

/**
 * @param {{fen?: string, moves?: string[], tab?: string, base?: string, defaut?: string}} options
 * @returns {string} adresse relative, par exemple `/ouvertures?fen=…&moves=e2e4 e7e5&tab=repertoire`
 */
export function adresseOuverture({ fen = DEFAULT_POSITION, moves = [], tab = 'explore', base = '/ouvertures', defaut = DEFAULT_POSITION } = {}) {
  const parametres = new URLSearchParams();
  const partants = [...moves].filter(Boolean);
  if (fen && fen !== defaut) parametres.set('fen', fen);
  if (partants.length) parametres.set('moves', partants.join(' '));
  if (tab && tab !== 'explore') parametres.set('tab', tab);
  const requete = parametres.toString();
  return requete ? `${base}?${requete}` : base;
}

/** Vrai si l'adresse décrit déjà exactement cette position. */
export function adresseAJour(adresse, emplacement = {}) {
  const actuelle = `${emplacement.pathname ?? ''}${emplacement.search ?? ''}`;
  return adresse === actuelle;
}
