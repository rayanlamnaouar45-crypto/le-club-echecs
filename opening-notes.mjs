/**
 * Idées générales des grandes familles d’ouvertures, écrites pour le Club.
 * Chaque entrée associe un motif au nom anglais du catalogue ECO : la
 * première famille reconnue dans le nom donne la note affichée.
 * Les entrées sont ordonnées : les plus précises d’abord.
 */
const IDEES = [
  ['evans', 'Le pion b4 écarte le fou noir de c5 pour bâtir le centre par c3 et d4. Le développement passe avant le matériel.'],
  ["king's gambit", 'Les Blancs offrent le pion f pour ouvrir la colonne et jouer d4 sans perdre de temps. Les Noirs peuvent accepter, refuser ou contre-attaquer.'],
  ['danish', 'Deux pions offerts d’un coup sur le centre, pour un développement très rapide : les Blancs jouent le tout pour le tout.'],
  ['scotch', 'Les Blancs échangent tôt au centre par 3.d4 pour activer leurs pièces. La partie s’ouvre vite et la précision compte dès les premiers coups.'],
  ['vienna', 'Les Blancs préparent f4 pour frapper le centre noir, souvent avec un roque décalé. Les parties peuvent devenir très tranchantes.'],
  ['italian', 'Le fou de c4 vise f7, la case la plus fragile du camp noir. Chaque camp prépare d4 ou ...d5 avant de lancer l’attaque.'],
  ["bishop's opening", 'Le fou sort en c4 sans passer par Cf3 : les Blancs gardent la possibilité de jouer f4 ou d4 selon la réponse noire.'],
  ['center game', 'Les Blancs échangent tout de suite au centre pour développer vite, au prix d’une dame qui se promène un peu.'],
  ['ruy lopez', 'Le fou de b5 met une pression durable sur le cavalier c6. Les Blancs bâtissent un centre lent par c3 et d4, les Noirs cherchent le contre-jeu sur l’aile dame.'],
  ['petrov', 'Les Noirs rendent la pareille au centre au lieu de défendre e5. La symétrie cache des pièges précis : la partie peut s’enflammer d’un coup.'],
  ['four knights', 'Les deux camps développent sans conflit immédiat ; le jeu se décide souvent par une poussée centrale ou une manœuvre lente.'],
  ['sicilian', 'Les Noirs cèdent le centre aux Blancs pour un contre-jeu sur l’aile dame et une colonne c semi-ouverte. Les attaques de roques opposés y sont fréquentes.'],
  ['french', 'Les Noirs jouent ...e6 et ...d5 pour attaquer la chaîne de pions blanche par ...c5. Le fou de c8 reste souvent enfermé, ce qui oriente tout le plan.'],
  ['caro-kann', 'Les Noirs soutiennent ...d5 par ...c6 en gardant le fou de c8 libre. La position est solide et un peu passive : les Blancs ont l’espace, les Noirs une finale tenable.'],
  ['scandinavian', 'Les Noirs échangent tout de suite au centre par ...d5 pour développer rapidement, au prix d’un léger retard de temps.'],
  ['alekhine', 'Les Noirs provoquent les pions blancs pour les faire avancer trop loin, puis attaquent la base de ce centre étiré.'],
  ['pirc', 'Les Noirs laissent les Blancs occuper le centre avant de le harceler par ...c5 ou ...e5, avec un fou en g7.'],
  ['nimzo-indian', 'Le fou de b4 cloue le cavalier c3 et dispute la case e4. Les Noirs acceptent parfois des pions doublés en c3 pour garder un bon fou.'],
  ["king's indian", 'Les Noirs laissent les Blancs construire un grand centre, puis l’attaquent par ...e5 ou ...c5. L’attaque sur l’aile roi face au centre blanc est le thème central.'],
  ["queen's indian", 'Les Noirs fianchettent en b7 pour contrôler e4 et disputer les cases centrales sans avancer leurs pions.'],
  ['modern defense', 'Les Noirs laissent le centre aux Blancs et préparent ...c5 ou ...e5 derrière un fianchetto en g7.'],
  ['old indian', 'Les Noirs jouent ...d6 et ...e5 pour tenir le centre avec des pions, sans fianchetto.'],
  ['grunfeld', 'Les Noirs cèdent le centre pour mieux l’attaquer ensuite : le fou de g7 et le pion ...c5 visent d4.'],
  ['benoni', 'Les Noirs jouent ...c5 contre le centre blanc et acceptent une structure asymétrique, avec du contre-jeu sur l’aile dame.'],
  ['dutch', 'Les Noirs prennent l’espace sur l’aile roi par ...f5. Leur propre roi y est parfois exposé, ce qui donne des parties déséquilibrées.'],
  ['slav', 'Les Noirs soutiennent d5 par ...c6 sans fermer la diagonale du fou de c8 : la structure reste solide, avec du contre-jeu sur l’aile dame.'],
  ['catalan', 'Les Blancs fianchettent en g2 pour peser sur b7 et sur l’aile dame, avec un centre souple et durable.'],
  ["queen's gambit", 'Les Blancs offrent le pion c4 pour détourner le pion d5 et reprendre le centre. Les Noirs peuvent accepter le pion ou le tenir par ...e6.'],
  ['trompowsky', 'Le fou sort en g5 dès le deuxième coup pour éviter les grandes variantes de d4 et échanger un fou contre un cavalier.'],
  ['london', 'Les Blancs installent le même triangle (d4, e3, Ff4) quel que soit l’ordre des coups noirs : peu de théorie, un plan clair.'],
  ['colle', 'Les Blancs construisent un centre solide et placent leurs pièces avant de choisir une cible, souvent le roi noir.'],
  ['torre', 'Les Blancs sortent la dame tôt pour créer des menaces concrètes et prendre l’initiative avant la fin du développement.'],
  ['reti', 'Les Blancs contrôlent le centre de loin (c4, Cf3, fianchetto) et attendent que les Noirs se découvrent.'],
  ['zukertort', 'Les Blancs contrôlent le centre de loin (c4, Cf3, fianchetto) et attendent que les Noirs se découvrent.'],
  ['bird', 'Les Blancs jouent f4 pour prendre l’espace à l’aile roi, avec un roi parfois exposé.'],
  ['english', 'Les Blancs prennent l’espace par c4 sans avancer e4 tout de suite : la partie glisse souvent vers une Sicilienne inversée.'],
];

/** Minuscules sans accents, pour comparer les noms du catalogue. */
export const plat = (texte) =>
  String(texte ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Note d’idée générale pour un nom d’ouverture, ou chaîne vide. */
export function ideePour(nom) {
  const cherche = plat(nom);
  if (!cherche) return '';
  const trouve = IDEES.find(([motif]) => cherche.includes(motif));
  return trouve ? trouve[1] : '';
}

export { IDEES };
