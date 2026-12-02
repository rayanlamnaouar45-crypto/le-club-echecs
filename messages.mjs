/**
 * Textes montrés aux visiteurs quand un service manque.
 *
 * Le visiteur n'a pas à savoir ce qu'est PostgreSQL, Neon ou une base : il a
 * besoin de savoir que ce n'est pas de sa faute, et quoi faire. Le détail
 * technique reste dans les journaux du serveur, pas dans la page.
 */
export const BASE_INDISPONIBLE =
  'Cette page a besoin de la mémoire du Club, momentanément indisponible. Réessaie dans un instant.';

/** Même chose, quand seule une partie du service dépend de la base. */
export const PARTIE_INDISPONIBLE =
  'Cette partie du Club est momentanément indisponible. Le reste du site fonctionne : réessaie dans un instant.';

/** Envoi d'e-mail de récupération non configuré (le service existe, pas la clé). */
export const COURRIEL_INDISPONIBLE =
  'L’envoi des e-mails n’est pas encore ouvert sur ce serveur. Demande un nouveau lien plus tard.';
