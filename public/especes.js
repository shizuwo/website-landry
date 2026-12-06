/* Espèces du carnet de plongée (utilisé par plongee.html et admin.html).
   Pour en ajouter une : une ligne de plus, avec une clé en minuscules (lettres et _ seulement). */
window.ESPECES = [
  { k: 'honu', nom: 'Tortue verte (honu)', e: '🐢' },
  { k: 'tortue_imbriquee', nom: 'Tortue imbriquée', e: '🐢' },
  { k: 'raie_manta', nom: 'Raie manta', e: '🪽' },
  { k: 'raie_leopard', nom: 'Raie léopard', e: '🪽' },
  { k: 'raie_pastenague', nom: 'Raie pastenague', e: '🪽' },
  { k: 'requin_pointe_noire', nom: 'Requin pointe noire', e: '🦈' },
  { k: 'requin_pointe_blanche', nom: 'Requin pointe blanche', e: '🦈' },
  { k: 'requin_gris', nom: 'Requin gris de récif', e: '🦈' },
  { k: 'requin_citron', nom: 'Requin citron', e: '🦈' },
  { k: 'requin_marteau', nom: 'Requin marteau', e: '🦈' },
  { k: 'dauphin', nom: 'Dauphin', e: '🐬' },
  { k: 'baleine', nom: 'Baleine à bosse', e: '🐋' },
  { k: 'napoleon', nom: 'Napoléon', e: '🐟' },
  { k: 'merou', nom: 'Mérou', e: '🐟' },
  { k: 'carangue', nom: 'Carangue', e: '🐟' },
  { k: 'barracuda', nom: 'Barracuda', e: '🐟' },
  { k: 'perroquet', nom: 'Poisson-perroquet', e: '🐠' },
  { k: 'papillon', nom: 'Poisson-papillon', e: '🐠' },
  { k: 'poisson_clown', nom: 'Poisson-clown', e: '🐠' },
  { k: 'baliste', nom: 'Baliste Picasso', e: '🐠' },
  { k: 'murene', nom: 'Murène', e: '🐍' },
  { k: 'poulpe', nom: "Poulpe (fe'e)", e: '🐙' },
  { k: 'langouste', nom: 'Langouste', e: '🦞' },
  { k: 'nudibranche', nom: 'Nudibranche', e: '🐌' },
  { k: 'benitier', nom: 'Bénitier (pahua)', e: '🐚' }
];

/* Exercices des plongées de formation, comme sur le carnet papier. */
window.EXERCICES = [
  { k: 'greer', nom: 'Gréer / dégréer' },
  { k: 'pivot', nom: 'Pivot sur palmes' },
  { k: 'flottabilite', nom: 'Flottabilité (stab)' },
  { k: 'gilet', nom: 'Travail du gilet' },
  { k: 'lre', nom: 'Remontée LRE' },
  { k: 'recup_detendeur', nom: 'Récupération du détendeur' },
  { k: 'vdm', nom: 'Vidage de masque' },
  { k: 'panne_air', nom: "Panne d'air" }
];

/* Spots connus : leur position se remplit toute seule dans l'admin.
   Positions approchées (à quelques centaines de mètres) : corrige-les avec « Ma position » sur place.
   « mots » : il suffit que le nom tapé contienne l'un d'eux. */
window.SPOTS = [
  { nom: 'Les 3 épaves', ile: 'Tahiti', lat: -17.5440, lon: -149.6085, mots: ['3 epaves', 'trois epaves', 'epaves de faa', 'catalina', 'aquarium'] },
  { nom: 'Vallée blanche', ile: 'Tahiti', lat: -17.5530, lon: -149.6200, mots: ['vallee blanche'] },
  { nom: 'La Source', ile: 'Tahiti', lat: -17.6339, lon: -149.6197, mots: ['source', '3 pitons', 'trois pitons'] }
];

window.trouverSpot = (nom) => {
  const n = String(nom || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  return n ? window.SPOTS.find(s => s.mots.some(m => n.includes(m))) || null : null;
};

/* Océan, lagon, dérivante */
window.MILIEUX = [
  { k: 'ocean', nom: 'Océan' },
  { k: 'lagon', nom: 'Lagon' },
  { k: 'derivante', nom: 'Dérivante' }
];
