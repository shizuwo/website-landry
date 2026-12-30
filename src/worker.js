// Worker du site de Landry.
// Sert les pages (dossier public) et gère : compteur Mauruuru, livre d'or, liens de la bio,
// liens courts, fichiers (R2), galerie, photos de l'accueil, statistiques, contact,
// prochain événement, notifications sur le téléphone, et l'espace admin.

const json = (data, init = {}) => Response.json(data, init);
const nettoyer = (s, max) => String(s ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const nettoyerTexte = (s, max) => String(s ?? '').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const erreur = (msg, status = 400) => json({ erreur: msg }, { status });
const echappe = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Codes de liens courts interdits (déjà utilisés par le site)
const RESERVES = new Set(['404', 'cadre', 'qr', 'effets', 'envoi', 'admin-sw', 'convertir', 'convertir-worker', 't', 'n', 'd', 'bio', 'liens', 'admin', 'api', 'go', 'l', 'f', 'galerie', 'index', 'menu', 'icones', 'favicon', 'partage', 'site', 'apple-touch-icon',
  'icone-192', 'icone-512', 'monde', 'robots', 'sitemap', 'commun', 'album', 'mentions', 'plongee', 'jeu', 'especes', 'charlize']);
const ICONES = new Set(['instagram', 'tiktok', 'youtube', 'facebook', 'snapchat', 'spotify', 'x', 'whatsapp', 'email', 'boutique', 'monde', 'lien']);
const EMPLACEMENTS = new Set(['p1', 'p2', 'p3', 'c1', 'c2', 'c3', 'c4', 'c5']);
// Le numéro de version de l'admin vient tout seul de GitHub (dernière PR fusionnée) ; celui-ci ne sert que si GitHub ne répond pas
const VERSION = '';
const DEPOT = 'shizuwo/website-landry';
const TAILLE_MAX = 100 * 1024 * 1024; // 100 Mo par fichier
const STOCKAGE_MAX = 10 * 1000 ** 3;    // 10 Go (offre gratuite R2)
const STOCKAGE_LIMITE = STOCKAGE_MAX - 50 * 1000 ** 2; // on bloque un peu avant, par sécurité
// Pages du menu déroulant (ordre par défaut) ; l'admin choisit l'ordre et celles qu'on affiche
const PAGES_MENU = ['accueil', 'galerie', 'plongee', 'jeu', 'album', 'liens'];
const MILIEUX = ['ocean', 'lagon', 'derivante'];
const lireMenu = (v) => {
  const l = lireJSON(v, []), vus = new Set();
  const ok = (Array.isArray(l) ? l : []).filter(x => x && PAGES_MENU.includes(x.cle) && !vus.has(x.cle) && vus.add(x.cle)).map(x => ({ cle: x.cle, visible: x.visible !== false }));
  PAGES_MENU.forEach(k => { if (!vus.has(k)) ok.push({ cle: k, visible: true }); });
  return ok;
};
const PAGES_VUES = new Set(['accueil', 'bio', 'galerie', 'plongee', 'jeu']);
// Textes modifiables de la page d'accueil, avec leur longueur maximale
const TEXTES_ACCUEIL = {
  hero1: 12, hero2: 12, descends: 40, badge: 18, ile_mot: 10,
  p1_legende: 40, p2_legende: 40, p3_legende: 40, ile_texte: 300, tour_titre: 60, tour_note: 60,
  c1_titre: 24, c1_texte: 160, c2_titre: 24, c2_texte: 160, c3_titre: 24, c3_texte: 160, c4_titre: 24, c4_texte: 160, c5_titre: 24, c5_texte: 160,
  soir1: 80, soir2: 80, soir3: 80, soir4: 80, fin_titre: 14, fin_texte: 200
};
const THEMES = new Set(['auto', 'aucun', 'heiva', 'noel', 'nouvel_an', 'matarii', 'nouvel_an_chinois', 'autonomie', 'anniversaire']);
const FETES_NOMS = { heiva: 'Heiva', noel: 'Noël', nouvel_an: 'Nouvel An', matarii: "Matari'i", nouvel_an_chinois: 'Nouvel An chinois', autonomie: "Fête de l'autonomie", anniversaire: "L'anniversaire de Landry" };
// Nouvel An chinois : la date change chaque année
const NOUVEL_AN_CHINOIS = { 2026: '02-17', 2027: '02-06', 2028: '01-26', 2029: '02-13', 2030: '02-03', 2031: '01-23', 2032: '02-11', 2033: '01-31', 2034: '02-19', 2035: '02-08' };
const PALETTES = new Set(['auto', 'lagon', 'tifaifai', 'tapa', 'monoi', 'ocean']);
// Thème saisonnier automatique selon la date à Tahiti
function themeDuJour(t = Date.now(), anniv = '') {
  const iso = new Date(t).toLocaleDateString('en-CA', { timeZone: 'Pacific/Tahiti' });
  const [a, m, j] = iso.split('-').map(Number), mj = iso.slice(5);
  if (anniv && mj === anniv) return 'anniversaire';
  if (m === 6 && j === 29) return 'autonomie';
  const nac = NOUVEL_AN_CHINOIS[a];
  if (nac) { const d = (Date.parse(`${a}-${mj}`) - Date.parse(`${a}-${nac}`)) / 864e5; if (d >= 0 && d <= 2) return 'nouvel_an_chinois'; }
  if (m === 11 && j >= 18) return 'matarii';   // Matari'i i ni'a : les Pléiades se lèvent, la saison de l'abondance commence
  if (m === 7) return 'heiva';
  if (m === 12 && j <= 26) return 'noel';
  if ((m === 12 && j >= 27) || (m === 1 && j <= 5)) return 'nouvel_an';
  return '';
}

// Blocs intégrés : on reconnaît le service et on garde seulement l'identifiant utile
function analyserBloc(adresse) {
  let u; try { u = new URL(String(adresse).trim()); } catch { return null; }
  const h = u.hostname.replace(/^www\.|^m\./, ''), p = u.pathname;
  let m;
  if (h === 'instagram.com' && (m = p.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]+)/))) return { type: 'instagram', ref: `${m[1]}/${m[2]}` };
  if (h === 'tiktok.com' && (m = p.match(/\/video\/(\d+)/))) return { type: 'tiktok', ref: m[1] };
  if (h === 'youtu.be' && (m = p.match(/^\/([A-Za-z0-9_-]{6,})/))) return { type: 'youtube', ref: m[1] };
  if (h === 'youtube.com' || h === 'music.youtube.com') {
    if (u.searchParams.get('v')) return { type: 'youtube', ref: u.searchParams.get('v').replace(/[^A-Za-z0-9_-]/g, '') };
    if ((m = p.match(/^\/(shorts|embed|live)\/([A-Za-z0-9_-]+)/))) return { type: 'youtube', ref: m[2] };
  }
  if (h === 'open.spotify.com' && (m = p.match(/^\/(?:intl-[a-z]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/))) return { type: 'spotify', ref: `${m[1]}/${m[2]}` };
  if (h === 'soundcloud.com' && p.split('/').filter(Boolean).length >= 2) return { type: 'soundcloud', ref: `https://soundcloud.com${p}` };
  return null;
}

// Album privé : jeton signé, valable 30 jours, invalidé si le mot de passe change
async function signer(env, texte) {
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode((env.SEL || '') + (env.ADMIN_KEY || 'album')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(texte)));
}
async function jetonAlbum(env, empreinteMdp, duree = 30 * 864e5) {
  const fin = Date.now() + duree;
  return `${fin}.${await signer(env, fin + ':' + String(empreinteMdp).slice(0, 24))}`;
}
async function albumOuvert(request, env) {
  const c = (request.headers.get('cookie') || '').match(/(?:^|;\s*)album=([^;]+)/);
  if (!c) return false;
  const [fin, sig] = decodeURIComponent(c[1]).split('.');
  if (!fin || !sig || +fin < Date.now()) return false;
  const mdp = await reglage(env, 'album_mdp');
  const attendu = await signer(env, fin + ':' + String(mdp || 'admin').slice(0, 24));
  return attendu === sig;
}
const cookieAlbum = (valeur, maxAge) => `album=${encodeURIComponent(valeur)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

const lireJSON = (t, defaut) => { try { return t ? JSON.parse(t) : defaut; } catch { return defaut; } };

function urlValide(u) {
  const s = String(u || '').trim();
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(s)) return s;
  if (/^\/[a-z0-9/_.-]*$/i.test(s)) return s; // lien interne, ex. /galerie
  try {
    const x = new URL(s);
    return (x.protocol === 'https:' || x.protocol === 'http:') ? x.toString() : null;
  } catch { return null; }
}
const entierOuNull = (v) => (v === null || v === undefined || v === '' ? null : (Number.isFinite(+v) ? Math.round(+v) : null));
const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const aleatoire = (n = 8) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(n)), b => a[b % a.length]).join(''); };

// Jour au format AAAA-MM-JJ, à l'heure de Tahiti
const jourTahiti = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Pacific/Tahiti' });

async function empreinte(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'inconnu';
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + (env.SEL || 'tiare')))).slice(0, 24);
}

async function tropTot(env, cle, ms) {
  const maintenant = Date.now();
  const dernier = await env.DB.prepare('SELECT dernier FROM limites WHERE cle = ?').bind(cle).first('dernier');
  if (dernier && maintenant - dernier < ms) return true;
  await env.DB.prepare('INSERT INTO limites (cle, dernier) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET dernier = excluded.dernier')
    .bind(cle, maintenant).run();
  return false;
}

// Protection de l'admin : 5 mauvais mots de passe en 15 min → bloqué 15 min (et une notification)
const ESSAIS_MAX = 5, BLOCAGE_MS = 15 * 60e3;
// Appareil de confiance : après une bonne connexion, l'appareil reçoit un cookie signé (1 an).
// Il n'est alors jamais bloqué, même si quelqu'un d'autre se trompe de mot de passe sur le même réseau
// (même wifi, ou même opérateur mobile : beaucoup de téléphones partagent la même adresse IP).
const COOKIE_APPAREIL = 'appareil_admin';
async function appareilDeConfiance(request, env) {
  const v = lireCookie(request, COOKIE_APPAREIL), [fin, sig] = v.split('.');
  return !!(fin && +fin > Date.now() && sig && sig === await signer(env, 'appareil:' + fin));
}
async function cookieAppareil(env) {
  const fin = Date.now() + 365 * 864e5;
  return `${COOKIE_APPAREIL}=${fin}.${await signer(env, 'appareil:' + fin)}; Path=/; Max-Age=${365 * 86400}; HttpOnly; Secure; SameSite=Strict`;
}
async function gardeAdmin(request, env, ctx) {
  if (await appareilDeConfiance(request, env)) return autorise(request, env) ? null : erreur('Mot de passe incorrect.', 401);
  const fp = await empreinte(request, env), now = Date.now();
  const [kb, kn, kt] = ['xb:', 'xn:', 'xt:'].map(p => p + fp);
  const lignes = Object.fromEntries((await env.DB.prepare('SELECT cle, dernier FROM limites WHERE cle IN (?, ?, ?)').bind(kb, kn, kt).all()).results.map(r => [r.cle, r.dernier]));
  if (lignes[kb] > now) {
    const min = Math.ceil((lignes[kb] - now) / 60e3);
    return erreur(`Trop d'essais ratés. Réessaie dans ${min} min.`, 429);
  }
  if (autorise(request, env)) {
    if (lignes[kn]) await env.DB.prepare('DELETE FROM limites WHERE cle IN (?, ?, ?)').bind(kb, kn, kt).run();
    return null;
  }
  const debut = lignes[kt] && now - lignes[kt] < BLOCAGE_MS ? lignes[kt] : now;
  const essais = (debut === lignes[kt] ? (lignes[kn] || 0) : 0) + 1;
  const ecrire = (k, v) => env.DB.prepare('INSERT INTO limites (cle, dernier) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET dernier = excluded.dernier').bind(k, v);
  if (essais >= ESSAIS_MAX) {
    await env.DB.batch([ecrire(kb, now + BLOCAGE_MS), env.DB.prepare('DELETE FROM limites WHERE cle IN (?, ?)').bind(kn, kt)]);
    notifier(env, ctx, '🔒 Admin bloqué 15 min', `${ESSAIS_MAX} mauvais mots de passe d'affilée sur l'admin. Si ce n'était pas toi, rien à faire : tes appareils habituels restent autorisés.`);
    return erreur("Trop d'essais ratés. Réessaie dans 15 min.", 429);
  }
  await env.DB.batch([ecrire(kn, essais), ecrire(kt, debut)]);
  const reste = ESSAIS_MAX - essais;
  return erreur(`Mot de passe incorrect. Encore ${reste} essai${reste > 1 ? 's' : ''} avant un blocage de 15 min.`, 401);
}

function autorise(request, env) {
  const cle = request.headers.get('x-cle') || '';
  if (!env.ADMIN_KEY || cle.length !== env.ADMIN_KEY.length) return false;
  let diff = 0;
  for (let i = 0; i < cle.length; i++) diff |= cle.charCodeAt(i) ^ env.ADMIN_KEY.charCodeAt(i);
  return diff === 0;
}

// Mots de passe des fichiers privés : PBKDF2 avec un sel aléatoire
async function hacher(mdp, selHex) {
  const sel = selHex ? Uint8Array.from(selHex.match(/../g).map(h => parseInt(h, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(mdp), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: 100000 }, cle, 256);
  return hex(sel) + ':' + hex(bits);
}
async function mdpCorrect(mdp, stocke) {
  const [sel, attendu] = String(stocke).split(':');
  const calcule = (await hacher(mdp, sel)).split(':')[1];
  let diff = calcule.length ^ attendu.length;
  for (let i = 0; i < Math.min(calcule.length, attendu.length); i++) diff |= calcule.charCodeAt(i) ^ attendu.charCodeAt(i);
  return diff === 0;
}

const compteur = (env, nom) => env.DB.prepare('SELECT valeur FROM compteurs WHERE nom = ?').bind(nom).first('valeur');
const statJour = (env, cle, n = 1) => env.DB.prepare(
  'INSERT INTO stats_jour (jour, cle, valeur) VALUES (?, ?, ?) ON CONFLICT(jour, cle) DO UPDATE SET valeur = valeur + excluded.valeur'
).bind(jourTahiti(), cle, n).run().catch(() => {});
const reglage = (env, cle) => env.DB.prepare('SELECT valeur FROM reglages WHERE cle = ?').bind(cle).first('valeur');
const ecrireReglage = (env, cle, valeur) => env.DB.prepare(
  'INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur'
).bind(cle, valeur).run();

// Notification sur le téléphone via ntfy (si NTFY_TOPIC est configuré)
function notifier(env, ctx, titre, message, clic = 'https://landrypf.com/admin') {
  if (!env.NTFY_TOPIC) return;
  ctx.waitUntil(fetch('https://ntfy.sh/', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ topic: env.NTFY_TOPIC, title: titre, message: message.slice(0, 400), tags: ['hibiscus'], click: clic || 'https://landrypf.com/admin' })
  }).catch(() => {}));
}

// Recadrage d'une photo : point visé (x, y en %), zoom z (1 à 4), format a (galerie uniquement)
const FORMATS = new Set(['orig', '1', '4/5', '4/3']);
function lireCadre(v) {
  const c = lireJSON(v, null); if (!c) return null;
  const n = (x, min, max, d) => { x = Number(x); return Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x * 100) / 100)) : d; };
  const r = { x: n(c.x, 0, 100, 50), y: n(c.y, 0, 100, 50), z: n(c.z, 1, 4, 1) };
  if (FORMATS.has(c.a)) r.a = c.a;
  return r;
}
// ?v=taille : quand une photo est pivotée, son adresse change, donc les téléphones ne gardent pas l'ancienne en mémoire
const urlFichier = (f) => `/f/${f.id}/${encodeURIComponent(f.nom)}${f.taille && String(f.type || '').startsWith('image/') ? '?v=' + f.taille : ''}`;
const urlCourte = (f) => `/f/${f.id}`;
const actif = (v, defaut = true) => (v === null || v === undefined || v === '' ? defaut : v === '1');
// La corbeille compte : ses fichiers sont encore dans le stockage pendant 30 jours
const stockageUtilise = async (env) => { await assurerTables(env); return (await env.DB.prepare('SELECT (SELECT COALESCE(SUM(taille), 0) FROM fichiers) + (SELECT COALESCE(SUM(taille), 0) FROM corbeille_fichiers) + (SELECT COALESCE(SUM(f.taille), 0) FROM transfert_fichiers f JOIN transferts t ON t.id = f.transfert WHERE t.vide = 0) AS t').first('t')) || 0; };
const fichierPublic = (f, now = Date.now()) => f && !f.mdp && (!f.expire || f.expire > now);

/* ================= Public ================= */

async function infos(env) {
  const [mauruuru, { results }] = await Promise.all([
    compteur(env, 'mauruuru'),
    env.DB.prepare("SELECT cle, valeur FROM reglages WHERE cle IN ('statut','statuts','statut_hasard','evt_titre','evt_date','evt_lien','livre_actif','contact_actif','banniere_active','banniere_texte','banniere_lien','musique_active','musique_id','musique_titre','musique_artiste','playlist','banniere_debut','banniere_fin','live_actif','live_lien','live_texte','theme','legal_nom','legal_email','disposition','anniversaire','fete_messages','bio_palette','menu')").all()
  ]);
  const r = Object.fromEntries(results.map(x => [x.cle, x.valeur]));
  const d = +r.evt_date || 0;
  const evenement = r.evt_titre && d && d > Date.now() - 6 * 3600e3 ? { titre: r.evt_titre, date: d, lien: r.evt_lien || '' } : null;
  const now = Date.now();
  const bDebut = +r.banniere_debut || 0, bFin = +r.banniere_fin || 0;
  const banniere = actif(r.banniere_active, false) && r.banniere_texte && (!bDebut || bDebut <= now) && (!bFin || bFin > now)
    ? { texte: r.banniere_texte, lien: r.banniere_lien || '' } : null;

  // Playlist (ou ancien morceau unique)
  let pistes = lireJSON(r.playlist, null);
  if (!Array.isArray(pistes) || !pistes.length) pistes = r.musique_id ? [{ id: r.musique_id, titre: r.musique_titre, artiste: r.musique_artiste }] : [];
  let musique = null;
  if (actif(r.musique_active, false) && pistes.length) {
    const ids = pistes.map(p => p.id).filter(Boolean);
    const { results: fs } = ids.length ? await env.DB.prepare(`SELECT id, nom, type, mdp, expire, album FROM fichiers WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all() : { results: [] };
    const parId = Object.fromEntries(fs.map(f => [f.id, f]));
    const liste = pistes.map(p => {
      const f = parId[p.id];
      if (!f || !String(f.type).startsWith('audio/') || !fichierPublic(f) || f.album) return null;
      return { url: urlFichier(f), titre: p.titre || f.nom.replace(/\.[a-z0-9]+$/i, ''), artiste: p.artiste || '' };
    }).filter(Boolean);
    if (liste.length) musique = { ...liste[0], pistes: liste };
  }

  const { results: blocs } = await env.DB.prepare('SELECT id, type, ref FROM blocs WHERE actif = 1 ORDER BY ordre, id').all();
  const anniv = /^\d{2}-\d{2}$/.test(r.anniversaire || '') ? r.anniversaire : '';
  const theme = r.theme && r.theme !== 'auto' ? (r.theme === 'aucun' ? '' : r.theme) : themeDuJour(now, anniv);
  const messages = lireJSON(r.fete_messages, {});
  // La prochaine fête dans les 7 jours, pour le compte à rebours
  let prochaine = null;
  if (!r.theme || r.theme === 'auto') for (let k = 1; k <= 7; k++) {
    const f = themeDuJour(now + k * 864e5, anniv);
    if (f && f !== theme) { prochaine = { cle: f, nom: FETES_NOMS[f], jours: k }; break; }
  }
  const live = actif(r.live_actif, false) ? { texte: r.live_texte || 'En direct', lien: r.live_lien || '' } : null;

  return json({
    mauruuru: mauruuru || 0, statut: r.statut || '', evenement, banniere, musique,
    statuts: actif(r.statut_hasard, false) ? lireJSON(r.statuts, []).filter(Boolean) : null,
    livre: actif(r.livre_actif), contact: actif(r.contact_actif),
    live, theme, theme_texte: theme ? (messages[theme] || '') : '', prochaine, blocs,
    palette: PALETTES.has(r.bio_palette) ? r.bio_palette : 'auto', disposition: r.disposition === 'liens' ? 'liens' : 'infos', legal: { nom: r.legal_nom || 'Landry', email: r.legal_email || '' },
    menu: lireMenu(r.menu)
  }, { headers: { 'cache-control': 'public, max-age=15' } });
}

async function mauruuru(request, env, ctx) {
  if (await tropTot(env, 'm:' + await empreinte(request, env), 10_000)) {
    return json({ mauruuru: (await compteur(env, 'mauruuru')) || 0, limite: true });
  }
  const r = await env.DB.prepare(
    "INSERT INTO compteurs (nom, valeur) VALUES ('mauruuru', 1) ON CONFLICT(nom) DO UPDATE SET valeur = valeur + 1 RETURNING valeur"
  ).first('valeur');
  ctx.waitUntil(statJour(env, 'mauruuru'));
  return json({ mauruuru: r });
}

async function livreLire(env) {
  if (!actif(await reglage(env, 'livre_actif'))) return json({ messages: [], desactive: true });
  const { results } = await env.DB.prepare("SELECT id, nom, texte, cree, reactions FROM messages WHERE statut = 'ok' ORDER BY cree DESC LIMIT 30").all();
  return json({ messages: results }, { headers: { 'cache-control': 'public, max-age=30' } });
}

async function livreEcrire(request, env, ctx) {
  let c; try { c = await request.json(); } catch { return erreur('format'); }
  if (c.site) return json({ ok: true }); // piège à robots
  if (!actif(await reglage(env, 'livre_actif'))) return erreur('desactive', 403);
  const nom = nettoyer(c.nom, 30), texte = nettoyer(c.texte, 200);
  if (!nom || !texte) return erreur('vide');
  if (/(https?:\/\/|www\.)/i.test(nom + ' ' + texte)) return erreur('liens');
  if (await tropTot(env, 'l:' + await empreinte(request, env), 60_000)) return erreur('trop-vite', 429);
  await env.DB.prepare("INSERT INTO messages (nom, texte, cree, statut) VALUES (?, ?, ?, 'attente')").bind(nom, texte, Date.now()).run();
  notifier(env, ctx, `Livre d'or : ${nom}`, texte);
  return json({ ok: true });
}

async function reagir(request, env) {
  let c; try { c = await request.json(); } catch { return erreur('format'); }
  const id = +c.id;
  if (!id) return erreur('id');
  if (await tropTot(env, `r:${id}:` + await empreinte(request, env), 365 * 864e5)) {
    return json({ reactions: (await env.DB.prepare('SELECT reactions FROM messages WHERE id = ?').bind(id).first('reactions')) || 0, deja: true });
  }
  const r = await env.DB.prepare("UPDATE messages SET reactions = reactions + 1 WHERE id = ? AND statut = 'ok' RETURNING reactions").bind(id).first('reactions');
  return json({ reactions: r || 0 });
}

async function contact(request, env, ctx) {
  let c; try { c = await request.json(); } catch { return erreur('format'); }
  if (c.site) return json({ ok: true });
  if (!actif(await reglage(env, 'contact_actif'))) return erreur('desactive', 403);
  const nom = nettoyer(c.nom, 40), email = nettoyer(c.email, 120), message = nettoyerTexte(c.message, 1500);
  if (!nom || !message) return erreur('vide');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erreur('email');
  if (await tropTot(env, 'c:' + await empreinte(request, env), 120_000)) return erreur('trop-vite', 429);
  await env.DB.prepare('INSERT INTO contacts (nom, email, message, cree) VALUES (?, ?, ?, ?)').bind(nom, email, message, Date.now()).run();
  notifier(env, ctx, `Message de ${nom}`, message + (email ? `\n\nRépondre : ${email}` : ''));
  return json({ ok: true });
}

async function liensBio(env) {
  const now = Date.now();
  const { results } = await env.DB.prepare(
    'SELECT id, titre, sous_titre, icone FROM liens WHERE actif = 1 AND (debut IS NULL OR debut <= ?) AND (fin IS NULL OR fin > ?) ORDER BY ordre, id'
  ).bind(now, now).all();
  const avant = +(await reglage(env, 'lien_avant')) || 0;
  return json({ liens: results.map(l => (l.id === avant ? { ...l, avant: true } : l)) }, { headers: { 'cache-control': 'public, max-age=20' } });
}

async function vue(request, env) {
  let page = '';
  try { page = (await request.json()).page; } catch {}
  const ua = request.headers.get('user-agent') || '';
  if (PAGES_VUES.has(page) && !/bot|crawl|spider|preview|facebookexternalhit|slurp/i.test(ua)) await statJour(env, 'vue:' + page);
  return new Response(null, { status: 204 });
}

async function galerie(env) {
  const now = Date.now();
  const { results } = await env.DB.prepare(
    'SELECT id, nom, legende, type, taille FROM fichiers WHERE galerie = 1 AND album = 0 AND mdp IS NULL AND (expire IS NULL OR expire > ?) ORDER BY ordre, cree DESC'
  ).bind(now).all();
  const { results: cadres } = await env.DB.prepare("SELECT cle, valeur FROM reglages WHERE cle LIKE 'cadre:f:%'").all();
  const parId = Object.fromEntries(cadres.map(c => [c.cle.slice(8), lireCadre(c.valeur)]));
  return json({ photos: results.map(f => ({ ...f, url: urlFichier(f), cadre: parId[f.id] || null })) }, { headers: { 'cache-control': 'public, max-age=30' } });
}

async function photosAccueil(env) {
  const { results } = await env.DB.prepare(
    "SELECT r.cle AS cle, f.id AS id, f.nom AS nom, f.type AS type, f.taille AS taille, f.mdp AS mdp, f.expire AS expire, f.album AS album FROM reglages r JOIN fichiers f ON f.id = r.valeur WHERE r.cle LIKE 'photo:%'"
  ).all();
  const now = Date.now(), photos = {};
  for (const r of results) if (fichierPublic(r, now) && !r.album) photos[r.cle.slice(6)] = urlFichier(r);
  const { results: cs } = await env.DB.prepare("SELECT cle, valeur FROM reglages WHERE cle LIKE 'cadre:%' AND cle NOT LIKE 'cadre:f:%'").all();
  const cadres = {};
  for (const c of cs) { const k = c.cle.slice(6); if (photos[k]) cadres[k] = lireCadre(c.valeur); }
  return json({ photos, cadres }, { headers: { 'cache-control': 'public, max-age=30' } });
}

async function ouvrirLienBio(id, env, ctx, origine) {
  const url = await env.DB.prepare('SELECT url FROM liens WHERE id = ? AND actif = 1').bind(id).first('url');
  if (!url) return null;
  ctx.waitUntil(Promise.all([env.DB.prepare('UPDATE liens SET clics = clics + 1 WHERE id = ?').bind(id).run().catch(() => {}), statJour(env, 'clic')]));
  return Response.redirect(new URL(url, origine).toString(), 302);
}

async function ouvrirLienCourt(code, env, ctx, origine, request) {
  const r = await env.DB.prepare('SELECT url, url_ios, url_android, expire, max_clics, clics FROM raccourcis WHERE code = ?').bind(code).first();
  if (!r) return null;
  if ((r.expire && r.expire <= Date.now()) || (r.max_clics && r.clics >= r.max_clics))
    return pageOutil('Lien terminé', '<h1>Ce lien n\'est plus actif</h1><p>Il a expiré ou a atteint son nombre de clics maximum.</p>', 410);
  const ua = request.headers.get('user-agent') || '';
  const url = (/iPhone|iPad|iPod/.test(ua) && r.url_ios) || (/Android/.test(ua) && r.url_android) || r.url;
  const pays = String((request.cf && request.cf.country) || '??').slice(0, 2);
  ctx.waitUntil(Promise.all([
    env.DB.prepare('UPDATE raccourcis SET clics = clics + 1 WHERE code = ?').bind(code).run().catch(() => {}),
    env.DB.prepare('INSERT INTO clics_jour (code, jour, appareil, pays, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT(code, jour, appareil, pays) DO UPDATE SET n = n + 1')
      .bind(code, jourTahiti(), appareilDe(request), pays).run().catch(() => {}),
    statJour(env, 'court')]));
  return Response.redirect(new URL(url, origine).toString(), 302);
}

/* ================= Album privé ================= */

async function albumConnexion(request, env) {
  let c; try { c = await request.json(); } catch { return erreur('format'); }
  const mdpStocke = await reglage(env, 'album_mdp');
  if (!mdpStocke) return erreur("L'album n'est pas encore ouvert.", 404);
  if (await tropTot(env, 'a:' + await empreinte(request, env), 1500)) return erreur('Doucement… réessaie dans une seconde.', 429);
  if (!(await mdpCorrect(String(c.mdp || ''), mdpStocke))) return erreur('Mot de passe incorrect.', 401);
  return json({ ok: true }, { headers: { 'set-cookie': cookieAlbum(await jetonAlbum(env, mdpStocke), 30 * 86400) } });
}
async function albumListe(request, env) {
  if (!(await reglage(env, 'album_mdp'))) return json({ ferme: true, photos: [] });
  if (!(await albumOuvert(request, env))) return erreur('verrouillé', 401);
  const { results } = await env.DB.prepare("SELECT id, nom, legende, type, taille FROM fichiers WHERE album = 1 AND (expire IS NULL OR expire > ?) ORDER BY ordre, cree DESC").bind(Date.now()).all();
  return json({ photos: results.map(f => ({ ...f, url: urlFichier(f) })) }, { headers: { 'cache-control': 'private, no-store' } });
}

/* ================= Charlize : le site-surprise de landrypf.com/charlize ================= */
// La page (public/charlize.html) ne contient aucune info perso : tout arrive d'ici, seulement après le bon code.
// La config (code, textes, photos, numéro) est rangée dans la base, réglée depuis l'admin, jamais dans le dépôt GitHub (public).
const CHARLIZE_EXEMPLE = {
  code: '1406',
  indice: 'Le jour et le mois où tout a commencé',
  surnom: 'mon cœur',
  prenom: 'Charlize',
  moi: 'Landry',
  rencontre: '2024-06-14T20:30',
  jeTaime: "Je t'aime tellement",
  polaroids: [
    { photo: '', legende: 'Notre premier rendez-vous' }, { photo: '', legende: 'Ce coucher de soleil' }, { photo: '', legende: 'Toi, au réveil' },
    { photo: '', legende: 'Le fou rire' }, { photo: '', legende: 'Notre plage' }, { photo: '', legende: 'Nous deux' }
  ],
  frise: [
    { date: '14 juin 2024', titre: 'Le premier rendez-vous', texte: 'Tu es arrivée en retard. Ça valait le coup.', photo: '' },
    { date: 'Août 2024', titre: 'Le premier « je t\'aime »', texte: 'Sur la plage, au coucher du soleil.', photo: '' },
    { date: 'Décembre 2024', titre: 'Notre premier Noël', texte: 'Tu avais offert des pulls moches à tout le monde.', photo: '' },
    { date: 'Aujourd\'hui', titre: 'La suite…', texte: 'À écrire ensemble.', photo: '' }
  ],
  quiz: [
    { question: 'Où était notre premier rendez-vous ?', reponses: ['Au café du port', 'Au cinéma', 'Chez des amis'], rate: 'Hmm… tu étais si stressée que ça ? 😏' },
    { question: 'Qu\'est-ce que j\'ai renversé ce soir-là ?', reponses: ['Mon café', 'Ton jus', 'Le sucrier'], rate: 'Raté ! Tu as gentiment fait semblant de ne rien voir.' },
    { question: 'Mon surnom pour toi ?', reponses: ['Mon cœur', 'Ma puce', 'Bébé'], rate: 'Je vais faire comme si je n\'avais rien vu 😤' }
  ],
  messageCache: 'Tu connais notre histoire par cœur. Prochaine étape : un dîner rien que nous deux.',
  lettre: "Mon cœur,\n\nJe t'écris parce que les mots se coincent parfois quand je te regarde.\n\nTu es mon calme, ma joie de tous les jours, et la plus belle partie de ma vie.\n\nMerci d'être toi.",
  signature: 'Landry',
  date: {
    heures: ['18:00', '18:30', '19:00', '19:30', '20:00', '20:30'],
    repas: [{ icone: '🍕', nom: 'Pizza' }, { icone: '🍣', nom: 'Sushis' }, { icone: '🍔', nom: 'Burger' }, { icone: '🌮', nom: 'Tacos' }, { icone: '🍜', nom: 'Ramen' }, { icone: '🐟', nom: 'Poisson cru' }],
    activites: [{ icone: '🌅', nom: 'Coucher de soleil à la plage' }, { icone: '🛶', nom: 'Kayak sur le lagon' }, { icone: '🤿', nom: 'Snorkeling' },
      { icone: '🥾', nom: 'Rando jusqu\'à une cascade' }, { icone: '🧺', nom: 'Pique-nique avec vue' }, { icone: '✨', nom: 'Soirée sous les étoiles' },
      { icone: '🎬', nom: 'Ciné' }, { icone: '💆', nom: 'Massage en duo' }, { icone: '🎁', nom: 'Surprise' }],
    numero: '',
    whatsapp: true
  },
  musique: ''
};
const idFichier = (v) => { const m = String(v || '').match(/(?:\/f\/)?([a-z0-9]{8})(?:[/?#]|$)/); return m ? m[1] : ''; };
const texteCourt = (v, n) => String(v ?? '').replace(/\r\n/g, '\n').slice(0, n);
// Nettoie la config envoyée depuis l'admin : on garde la forme de l'exemple, on coupe ce qui est trop long
function normaliserCharlize(c) {
  if (!c || typeof c !== 'object') throw new Error('La config doit être un objet { … }.');
  const code = String(c.code || '').trim();
  if (!/^\d{4,8}$/.test(code)) throw new Error('Le code doit faire 4 à 8 chiffres (ex. 1406 pour le 14 juin).');
  const liste = (v, max) => (Array.isArray(v) ? v : []).slice(0, max);
  const d = c.date || {};
  const quiz = liste(c.quiz, 8).map(q => ({ question: texteCourt(q.question, 160), reponses: liste(q.reponses, 4).map(r => texteCourt(r, 80)).filter(Boolean), rate: texteCourt(q.rate, 160) }))
    .filter(q => q.question && q.reponses.length >= 2);
  return {
    code, indice: texteCourt(c.indice, 120), surnom: texteCourt(c.surnom, 40), prenom: texteCourt(c.prenom, 40), moi: texteCourt(c.moi, 40),
    rencontre: /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(String(c.rencontre || '')) ? String(c.rencontre) : '',
    jeTaime: texteCourt(c.jeTaime || "Je t'aime tellement", 60),
    polaroids: liste(c.polaroids, 12).map(p => ({ photo: idFichier(p.photo), legende: texteCourt(p.legende, 80) })),
    frise: liste(c.frise, 12).map(f => ({ date: texteCourt(f.date, 40), titre: texteCourt(f.titre, 80), texte: texteCourt(f.texte, 300), photo: idFichier(f.photo) })),
    quiz, messageCache: texteCourt(c.messageCache, 400), lettre: texteCourt(c.lettre, 6000), signature: texteCourt(c.signature, 40),
    date: {
      // Jusqu'à 48 heures (toute la journée à la demi-heure), dans l'ordre et sans doublon, pour le curseur
      heures: [...new Set(liste(d.heures, 48).map(h => String(h).trim()).filter(h => /^\d{1,2}:\d{2}$/.test(h)))]
        .sort((a, b) => { const m = (x) => +x.split(':')[0] * 60 + +x.split(':')[1]; return m(a) - m(b); }),
      repas: liste(d.repas, 9).map(r => ({ icone: texteCourt(r.icone, 8), nom: texteCourt(r.nom, 30) })).filter(r => r.nom),
      activites: liste(d.activites, 12).map(r => ({ icone: texteCourt(r.icone, 8), nom: texteCourt(r.nom, 40) })).filter(r => r.nom),
      numero: String(d.numero || '').replace(/[^\d+]/g, '').slice(0, 20), whatsapp: d.whatsapp !== false
    },
    musique: idFichier(c.musique)
  };
}
// Une config enregistrée avant l'arrivée des activités reçoit les idées par défaut
const lireCharlize = (texte) => {
  const c = lireJSON(texte, null) || CHARLIZE_EXEMPLE;
  if (c.date && !Array.isArray(c.date.activites)) c.date = { ...c.date, activites: CHARLIZE_EXEMPLE.date.activites };
  return c;
};
const configCharlize = async (env) => lireCharlize(await reglage(env, 'charlize'));
// Les photos et la musique du site ne s'ouvrent qu'avec le cookie du bon code
const fichiersCharlize = (c) => new Set([...c.polaroids.map(p => idFichier(p.photo)), ...c.frise.map(f => idFichier(f.photo)), idFichier(c.musique)].filter(Boolean));
async function charlizeOuvert(request, env, c) {
  const [fin, sig] = decodeURIComponent(lireCookie(request, 'charlize')).split('.');
  if (!fin || !sig || +fin < Date.now()) return false;
  return sig === await signer(env, 'charlize:' + fin + ':' + (c || await configCharlize(env)).code);
}
async function charlizeCode(request, env, ctx) {
  let b; try { b = await request.json(); } catch { return erreur('format'); }
  const c = await configCharlize(env), fp = await empreinte(request, env), now = Date.now();
  const [kb, kn] = ['cb:' + fp, 'cn:' + fp];
  const lignes = Object.fromEntries((await env.DB.prepare('SELECT cle, dernier FROM limites WHERE cle IN (?, ?)').bind(kb, kn).all()).results.map(r => [r.cle, r.dernier]));
  if (lignes[kb] > now) return json({ ok: false, bloque: Math.ceil((lignes[kb] - now) / 60e3) }, { status: 429 });
  if (String(b.code || '') === c.code) {
    await env.DB.prepare('DELETE FROM limites WHERE cle IN (?, ?)').bind(kb, kn).run();
    const fin = now + 60 * 864e5;
    // Pas de notification quand c'est toi qui testes depuis ton appareil de confiance
    if (!(await appareilDeConfiance(request, env))) notifier(env, ctx, '🌹 Le site-surprise est ouvert', `${c.prenom || 'Elle'} vient de taper le bon code.`);
    return json({ ok: true }, { headers: { 'set-cookie': `charlize=${fin}.${await signer(env, 'charlize:' + fin + ':' + c.code)}; Path=/; Max-Age=${60 * 86400}; HttpOnly; Secure; SameSite=Lax` } });
  }
  const essais = (lignes[kn] || 0) + 1;
  const ecrire = (k, v) => env.DB.prepare('INSERT INTO limites (cle, dernier) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET dernier = excluded.dernier').bind(k, v);
  if (essais >= 5) { await env.DB.batch([ecrire(kb, now + 15 * 60e3), env.DB.prepare('DELETE FROM limites WHERE cle = ?').bind(kn)]); return json({ ok: false, bloque: 15 }, { status: 429 }); }
  await ecrire(kn, essais).run();
  return json({ ok: false, essais, indice: essais >= 3 ? c.indice : '' }, { status: 401 });
}
async function charlizeContenu(request, env) {
  const c = await configCharlize(env);
  // Fermé : on ne dit que le nombre de chiffres du code (pour dessiner les points du clavier)
  if (!(await charlizeOuvert(request, env, c))) return json({ erreur: 'verrouillé', longueur: String(c.code).length }, { status: 401, headers: { 'cache-control': 'no-store' } });
  const { code, indice, ...reste } = c;
  const photo = (id) => id ? `/f/${id}?raw` : '';
  return json({
    ...reste,
    polaroids: c.polaroids.map(p => ({ ...p, photo: photo(p.photo) })),
    frise: c.frise.map(f => ({ ...f, photo: photo(f.photo) })),
    musique: photo(c.musique),
    dates: await lireDates(env)
  }, { headers: { 'cache-control': 'private, no-store' } });
}
async function charlizeReponse(request, env, ctx) {
  const c = await configCharlize(env);
  if (!(await charlizeOuvert(request, env, c))) return erreur('verrouillé', 401);
  let b; try { b = await request.json(); } catch { return erreur('format'); }
  if (await tropTot(env, 'cr:' + await empreinte(request, env), 3000)) return erreur('Doucement…', 429);
  const r = { jour: /^\d{4}-\d{2}-\d{2}$/.test(b.jour) ? b.jour : '', heure: /^\d{1,2}:\d{2}$/.test(b.heure) ? b.heure : '', activite: texteCourt(b.activite, 40), repas: texteCourt(b.repas, 30) };
  if (!r.jour) return erreur('Jour manquant.');
  // Plusieurs dates : avec un id connu on modifie ce date, sinon on en ajoute un
  const dates = await lireDates(env), i = b.id ? dates.findIndex(d => d.id === b.id) : -1;
  let d;
  if (i >= 0) { d = dates[i] = { ...dates[i], ...r, modifie: Date.now() }; }
  else {
    if (dates.length >= DATES_MAX) return erreur(`Déjà ${DATES_MAX} dates prévus, c'est le maximum.`);
    d = { id: aleatoire(8), ...r, cree: Date.now() }; dates.push(d);
  }
  await ecrireDates(env, dates);
  const jour = new Date(r.jour + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  notifier(env, ctx, i >= 0 ? `✏️ ${c.prenom || 'Elle'} a modifié un date` : `💌 ${c.prenom || 'Elle'} a dit OUI !`, `${jour} à ${r.heure.replace(':', ' h ')} · ${quoiDate(r) || 'surprise'}.`,
    lienGoogleAgenda(r, `Date avec ${c.prenom || 'mon cœur'} 💗`));
  return json({ ok: true, date: d, dates });
}
async function charlizeDateSupprimer(request, env) {
  const c = await configCharlize(env);
  if (!(await charlizeOuvert(request, env, c))) return erreur('verrouillé', 401);
  let b; try { b = await request.json(); } catch { return erreur('format'); }
  const dates = (await lireDates(env)).filter(d => d.id !== b.id);
  await ecrireDates(env, dates);
  return json({ ok: true, dates });
}
// Les dates prévus, triés par jour. Une ancienne réponse unique devient le premier date de la liste.
const DATES_MAX = 30;
const trierDates = (l) => l.sort((a, b) => (a.jour + (a.heure || '').padStart(5, '0')).localeCompare(b.jour + (b.heure || '').padStart(5, '0')));
async function lireDates(env) {
  const l = lireJSON(await reglage(env, 'charlize_dates'), null);
  if (Array.isArray(l)) return trierDates(l);
  const ancien = lireJSON(await reglage(env, 'charlize_reponse'), null);
  return ancien && ancien.jour ? [{ id: 'premier1', jour: ancien.jour, heure: ancien.heure || '', activite: ancien.activite || '', repas: ancien.repas || '', cree: ancien.quand || Date.now() }] : [];
}
const ecrireDates = (env, l) => ecrireReglage(env, 'charlize_dates', JSON.stringify(trierDates(l).slice(0, DATES_MAX)));

// ----- Agenda : le date en rendez-vous (Google Agenda ou fichier .ics pour l'iPhone) -----
// Tahiti = UTC-10 toute l'année (pas d'heure d'été) : on écrit les heures en UTC
const quoiDate = (r) => [r.activite, r.repas].filter(Boolean).join(' + ');
function heuresDate(r, dureeH = 3) {
  const [h, m] = (r.heure || '19:00').split(':').map(Number), [a, mo, j] = r.jour.split('-').map(Number);
  const debut = Date.UTC(a, mo - 1, j, h + 10, m), fin = debut + dureeH * 36e5;
  const f = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [f(debut), f(fin)];
}
function lienGoogleAgenda(r, titre) {
  if (!r || !r.jour) return '';
  const [d, f] = heuresDate(r);
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: titre, dates: `${d}/${f}`, details: quoiDate(r) ? `Au programme : ${quoiDate(r)} 💗` : 'Notre date 💗', ctz: 'Pacific/Tahiti' });
}
async function charlizeAgenda(request, env) {
  const c = await configCharlize(env);
  if (!(await charlizeOuvert(request, env, c)) && !(await appareilDeConfiance(request, env))) return erreur('verrouillé', 401);
  const q = new URL(request.url).searchParams;
  const r = { jour: q.get('jour') || '', heure: q.get('heure') || '19:00', activite: texteCourt(q.get('activite'), 40), repas: texteCourt(q.get('repas'), 30) };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.jour) || !/^\d{1,2}:\d{2}$/.test(r.heure)) return erreur('Jour ou heure manquant.');
  const avec = q.get('pour') === 'moi' ? (c.prenom || 'mon cœur') : (c.moi || 'toi');
  const ics = (s) => String(s).replace(/[\\;,]/g, (x) => '\\' + x).replace(/\n/g, '\\n');
  const [d, f] = heuresDate(r);
  const corps = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//landrypf.com//date//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:date-${r.jour}-${r.heure.replace(':', '')}@landrypf.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${d}`, `DTEND:${f}`, `SUMMARY:${ics(`Date avec ${avec} 💗`)}`, `DESCRIPTION:${ics(quoiDate(r) ? `Au programme : ${quoiDate(r)}` : 'Notre date')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(`Demain : date avec ${avec} 💗`)}`, 'TRIGGER:-P1D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(`Dans 2 h : date avec ${avec} 💗`)}`, 'TRIGGER:-PT2H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return new Response(corps, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'inline; filename="notre-date.ics"', 'cache-control': 'private, no-store' } });
}

/* ================= Fichiers ================= */

function pageSimple(titre, contenu, status = 200) {
  return new Response(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${echappe(titre)} · Landry</title><link rel="icon" href="/favicon.ico">
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#B3212E;color:#fff;font:17px/1.5 system-ui,sans-serif;padding:24px;box-sizing:border-box}
main{max-width:360px;width:100%;text-align:center}h1{font:400 2rem/1.1 Georgia,serif;margin:0 0 .5rem}p{margin:0 0 1.25rem;color:#F6E3E1}
input{font:inherit;font-size:16px;width:100%;box-sizing:border-box;padding:.8rem 1rem;border-radius:12px;border:0;margin-bottom:.75rem}
button,a.btn{font:inherit;font-weight:600;min-height:48px;width:100%;border:0;border-radius:999px;background:#fff;color:#B3212E;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}
.err{color:#FFD7DC;font-weight:600}input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid #fff;outline-offset:3px}</style></head>
<body><main><div style="font-size:2.5rem">🌺</div><h1>${echappe(titre)}</h1>${contenu}</main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

// Deux largeurs seulement : chaque photo ne compte que deux fois dans les 5 000 réductions gratuites par mois
const LARGEURS_PHOTO = [640, 1200];
async function photoReduite(request, env, ctx, f, largeur) {
  const cle = new Request(`${new URL(request.url).origin}/f/${f.id}?l=${largeur}&v=${f.taille}`), cache = caches.default;
  const deja = await cache.match(cle);
  if (deja) return deja;
  const obj = await env.FICHIERS.get(f.cle);
  if (!obj) return null;
  const image = (await env.IMAGES.input(obj.body).transform({ width: largeur, fit: 'scale-down' }).output({ format: 'image/webp', quality: 80 })).response();
  if (!image.ok) return null;
  const r = new Response(image.body, { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=604800', 'x-content-type-options': 'nosniff', vary: 'Sec-Fetch-Dest, Accept' } });
  ctx.waitUntil(cache.put(cle, r.clone()));
  return r;
}

async function servirFichier(request, env, ctx, id) {
  if (!env.FICHIERS) return pageSimple('Bientôt', '<p>Le stockage de fichiers n\'est pas encore activé.</p>', 503);
  const f = await env.DB.prepare('SELECT * FROM fichiers WHERE id = ?').bind(id).first();
  if (!f) return pageSimple('Introuvable', '<p>Ce fichier n\'existe pas ou a été supprimé.</p><a class="btn" href="/">Aller sur le site</a>', 404);
  if (f.expire && f.expire <= Date.now()) return pageSimple('Lien expiré', '<p>Ce lien n\'est plus valable. Demande-moi un nouveau lien !</p><a class="btn" href="/bio">Mes liens</a>', 410);

  // Photo ou musique du site-surprise : seulement après le bon code
  const ch = await configCharlize(env);
  // (ou depuis un appareil de confiance de l'admin, pour voir les miniatures)
  if (fichiersCharlize(ch).has(id) && !(await charlizeOuvert(request, env, ch)) && !(await appareilDeConfiance(request, env))) {
    return pageSimple('Introuvable', '<p>Ce fichier n\'existe pas ou a été supprimé.</p><a class="btn" href="/">Aller sur le site</a>', 404);
  }
  if (f.album && !(await albumOuvert(request, env))) {
    return pageSimple('Photo privée', '<p>Cette photo fait partie de mon album privé.</p><a class="btn" href="/album">Ouvrir l\'album</a>', 403);
  }
  let protege = false;
  if (f.mdp) {
    protege = true;
    const formulaire = (msg = '') => pageSimple('Fichier protégé', `<p>Entre le mot de passe pour ouvrir <b>${echappe(f.nom)}</b>.</p>
      <form method="post"><input type="password" name="mdp" aria-label="Mot de passe" autocomplete="off" required autofocus><button>Ouvrir</button></form>
      ${msg ? `<p class="err" role="alert">${msg}</p>` : ''}`, msg ? 401 : 200);
    if (request.method !== 'POST') return formulaire();
    if (await tropTot(env, 'f:' + id + ':' + await empreinte(request, env), 1500)) return formulaire('Doucement… réessaie dans une seconde.');
    const mdp = String((await request.formData()).get('mdp') || '');
    if (!(await mdpCorrect(mdp, f.mdp))) return formulaire('Mot de passe incorrect.');
  }

  // Lien ouvert dans le navigateur : une vraie page (aperçu + Télécharger + Plein écran) plutôt que le fichier brut.
  // Les <img>, <video>, ?raw et ?dl reçoivent toujours le fichier lui-même.
  const params = new URL(request.url).searchParams, dest = request.headers.get('sec-fetch-dest');
  const navigation = request.method === 'GET' && !protege && !params.has('raw') && !params.has('dl')
    && (dest === 'document' || (!dest && (request.headers.get('accept') || '').includes('text/html')));
  if (navigation) return await apercuFichier(request, env, f);

  // ?l=640 ou ?l=1200 : la même photo en réduit, pour l'accueil. Si la réduction n'est pas possible, la photo d'origine part à la place
  const largeur = LARGEURS_PHOTO.find(l => String(l) === params.get('l'));
  if (largeur && request.method === 'GET' && env.IMAGES && fichierPublic(f) && !f.expire && !f.album && !fichiersCharlize(ch).has(id) && /^image\/(jpeg|png|webp)$/.test(f.type)) {
    const petite = await photoReduite(request, env, ctx, f, largeur).catch(() => null);
    if (petite) { ctx.waitUntil(compterTelechargement(env, id)); return petite; }
  }

  const avecPlage = !protege && request.headers.has('range');
  const obj = await env.FICHIERS.get(f.cle, avecPlage ? { range: request.headers } : undefined);
  if (!obj) return pageSimple('Introuvable', '<p>Ce fichier a disparu du stockage.</p>', 404);

  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('content-type', f.type || 'application/octet-stream');
  h.set('etag', obj.httpEtag);
  h.set('accept-ranges', protege ? 'none' : 'bytes');
  h.set('content-disposition', `${params.has('dl') ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.nom)}`);
  h.set('x-content-type-options', 'nosniff');
  h.set('cache-control', protege || f.expire || f.album || fichiersCharlize(ch).has(id) ? 'private, no-store' : 'public, max-age=3600');
  // Même adresse, deux réponses (page d'aperçu ou fichier) : le cache du navigateur doit les distinguer
  if (!params.has('raw') && !params.has('dl')) h.set('vary', 'Sec-Fetch-Dest, Accept');
  if (f.type === 'text/html' || f.type === 'image/svg+xml') h.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");

  let status = 200;
  if (avecPlage && obj.range) {
    const r = obj.range;
    const debut = r.offset ?? (obj.size - r.suffix);
    const longueur = r.length ?? (obj.size - debut);
    h.set('content-range', `bytes ${debut}-${debut + longueur - 1}/${obj.size}`);
    h.set('content-length', String(longueur));
    status = 206;
    if (debut === 0) ctx.waitUntil(compterTelechargement(env, id));
  } else {
    h.set('content-length', String(obj.size));
    ctx.waitUntil(compterTelechargement(env, id));
  }
  return new Response(request.method === 'HEAD' ? null : obj.body, { status, headers: h });
}
async function apercuFichier(request, env, f) {
  const u = new URL(request.url), brut = u.pathname + '?raw', dl = u.pathname + '?dl=1';
  const t = String(f.type || ''), nom = echappe(f.nom);
  const media = t.startsWith('image/') ? `<a href="${brut}" aria-label="Voir ${nom} en plein écran"><img class="apercu" src="${brut}" alt="${echappe(f.legende || f.nom)}"></a>`
    : t.startsWith('video/') ? `<video class="apercu" controls playsinline preload="metadata" src="${brut}"></video>`
    : t.startsWith('audio/') ? `<audio class="apercu son" controls preload="metadata" src="${brut}"></audio>`
    : `<div class="apercu icone" aria-hidden="true">${t === 'application/pdf' ? '📕' : t.startsWith('text/') ? '📝' : /zip|compress|rar|7z/.test(t) ? '🗜️' : '📄'}</div>`;
  const genre = t.startsWith('image/') ? 'une photo' : t.startsWith('video/') ? 'une vidéo' : t.startsWith('audio/') ? 'un son' : 'un fichier';
  const infos = [tailleLisible(f.taille), 'envoyé le ' + new Date(f.cree).toLocaleDateString('fr-FR', { timeZone: 'Pacific/Tahiti', day: 'numeric', month: 'long', year: 'numeric' })];
  if (f.expire) infos.push('disponible jusqu\'au ' + dateFrLong(f.expire));
  // Aperçu dans WhatsApp, Messenger… : seulement pour les photos publiques
  const og = t.startsWith('image/') && !f.album && !f.expire ? `<meta property="og:title" content="${nom}"><meta property="og:image" content="${echappe(u.origin + brut)}"><meta name="twitter:card" content="summary_large_image">` : '';
  const style = `<style>main{max-width:760px}.apercu{display:block;width:100%;max-height:58vh;object-fit:contain;border-radius:10px;background:#14261F;margin:0 0 16px}
    a:has(>img.apercu){display:block;cursor:zoom-in}.apercu.son{background:none;max-height:none}.apercu.icone{display:grid;place-items:center;height:180px;font-size:4.5rem;background:#F3EFE4}
    .actions{display:flex;flex-wrap:wrap;gap:10px}.actions .btn{flex:1 1 200px}.actions .btn.clair{background:#F3EFE4;color:#14261F}</style>`;
  const contenu = `<div class="signe"><span class="fleur" aria-hidden="true">🌺</span><span><b>Landry</b> t'a partagé ${genre}</span></div>
    <h1>${nom}</h1><p class="doux">${infos.join(' · ')}</p>
    ${media}
    <div class="actions"><a class="btn" href="${dl}" download>⬇ Télécharger</a><a class="btn clair" href="${brut}">⛶ Plein écran (fichier brut)</a></div>`;
  return pageOutil(f.nom, contenu, 200, {}, await couleursSite(env), og + style);
}
const compterTelechargement = (env, id) => Promise.all([
  env.DB.prepare('UPDATE fichiers SET telechargements = telechargements + 1 WHERE id = ?').bind(id).run().catch(() => {}),
  statJour(env, 'telechargement')
]);

async function envoyerFichier(request, env) {
  if (!env.FICHIERS) return erreur("Le stockage R2 n'est pas encore activé.", 503);
  const taille = +request.headers.get('content-length') || 0;
  if (!taille) return erreur('Fichier vide.');
  if (taille > TAILLE_MAX) return erreur('Fichier trop lourd (100 Mo maximum).', 413);
  if ((await stockageUtilise(env)) + taille > STOCKAGE_LIMITE) return erreur('Stockage presque plein (10 Go) : supprime des fichiers avant d\'en envoyer de nouveaux.', 507);
  const p = new URL(request.url).searchParams;
  const type = nettoyer(request.headers.get('content-type') || 'application/octet-stream', 100);
  // Remplacer le contenu d'un fichier existant (photo pivotée depuis l'admin) : même adresse, mêmes réglages
  const remplacer = p.get('remplacer');
  if (remplacer) {
    const f = await env.DB.prepare('SELECT id, cle, type FROM fichiers WHERE id = ?').bind(remplacer).first();
    if (!f) return erreur('Fichier introuvable.', 404);
    if (!String(f.type).startsWith('image/') || !type.startsWith('image/')) return erreur('Seules les images peuvent être pivotées.');
    await env.FICHIERS.put(f.cle, request.body, { httpMetadata: { contentType: type } });
    await env.DB.batch([
      env.DB.prepare('UPDATE fichiers SET taille = ?, type = ? WHERE id = ?').bind(taille, type, f.id),
      // Le recadrage ne correspond plus à la photo tournée : on le remet à zéro
      env.DB.prepare("DELETE FROM reglages WHERE cle = ? OR (cle LIKE 'cadre:%' AND substr(cle, 7) IN (SELECT substr(cle, 7) FROM reglages WHERE cle LIKE 'photo:%' AND valeur = ?))").bind('cadre:f:' + f.id, f.id)
    ]);
    return json({ ok: true, id: f.id });
  }
  const nom = nettoyer(p.get('nom') || 'fichier', 120).replace(/[\\/]/g, '-') || 'fichier';
  const id = aleatoire(8);
  const cle = `f/${id}/${nom}`;
  await env.FICHIERS.put(cle, request.body, { httpMetadata: { contentType: type } });
  const mdp = request.headers.get('x-mdp');
  const expire = entierOuNull(p.get('expire'));
  await env.DB.prepare('INSERT INTO fichiers (id, nom, cle, type, taille, cree, mdp, expire, galerie, legende, ordre, vu_galerie) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, \'\', 0, 0)')
    .bind(id, nom, cle, type, taille, Date.now(), mdp ? await hacher(mdp) : null, expire).run();
  return json({ ok: true, id, url: urlCourte({ id }) });
}

/* ================= Nettoyage (chaque nuit + bouton dans l'admin) ================= */

async function nettoyerExpires(env) {
  const now = Date.now();
  const { results } = await env.DB.prepare('SELECT id, cle FROM fichiers WHERE expire IS NOT NULL AND expire <= ?').bind(now).all();
  if (env.FICHIERS && results.length) await env.FICHIERS.delete(results.map(f => f.cle));
  if (results.length) {
    const ids = results.map(f => f.id);
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM fichiers WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids),
      env.DB.prepare(`DELETE FROM reglages WHERE cle LIKE 'photo:%' AND valeur IN (${ids.map(() => '?').join(',')})`).bind(...ids)
    ]);
  }
  // Les messages de contact sont gardés un an au plus (comme indiqué dans les mentions légales)
  await env.DB.prepare('DELETE FROM contacts WHERE cree < ?').bind(now - 365 * 864e5).run();
  // Les traces anti-spam de plus de 2 jours ne servent plus (sauf les réactions, gardées un an)
  await env.DB.prepare("DELETE FROM limites WHERE dernier < ? AND cle NOT LIKE 'r:%'").bind(now - 2 * 864e5).run();
  await env.DB.prepare("DELETE FROM limites WHERE dernier < ?").bind(now - 366 * 864e5).run();
  // Transferts : fichiers supprimés dès l'expiration ou la limite atteinte (la fiche reste 30 jours dans l'admin)
  const { results: finis } = await env.DB.prepare('SELECT id FROM transferts WHERE vide = 0 AND ((expire IS NOT NULL AND expire <= ?) OR (fini IS NOT NULL AND fini <= ?))').bind(now, now - 3600e3).all();
  for (const t of finis) await viderTransfert(env, t.id);
  // Corbeille : 30 jours, puis suppression définitive ; les fiches terminées disparaissent aussi après 30 jours
  const { results: vieux } = await env.DB.prepare('SELECT id FROM transferts WHERE (supprime IS NOT NULL AND supprime <= ?) OR (vide = 1 AND supprime IS NULL AND COALESCE(fini, expire, cree) <= ?)').bind(now - 30 * 864e5, now - 30 * 864e5).all();
  for (const t of vieux) await effacerTransfert(env, t.id);
  await assurerTables(env);
  const { results: fichiersVieux } = await env.DB.prepare('SELECT id FROM corbeille_fichiers WHERE supprime <= ?').bind(now - 30 * 864e5).all();
  for (let i = 0; i < fichiersVieux.length; i += 50) await effacerFichiersCorbeille(env, fichiersVieux.slice(i, i + 50).map(f => f.id));
  await env.DB.prepare('DELETE FROM notes WHERE (supprime IS NOT NULL AND supprime <= ?) OR (expire IS NOT NULL AND expire <= ?) OR (lu IS NOT NULL AND lu <= ?)').bind(now - 30 * 864e5, now - 30 * 864e5, now - 30 * 864e5).run();
  // Envois en morceaux abandonnés depuis plus de 2 jours
  const { results: abandons } = await env.DB.prepare('SELECT id, cle, upload_id FROM transfert_fichiers WHERE en_cours = 1 AND cree <= ?').bind(now - 2 * 864e5).all();
  for (const f of abandons) { try { await env.FICHIERS.resumeMultipartUpload(f.cle, f.upload_id).abort(); } catch {} await env.DB.prepare('DELETE FROM transfert_fichiers WHERE id = ?').bind(f.id).run(); }
  const { results: vieillesDemandes } = await env.DB.prepare('SELECT id, transfert FROM demandes WHERE supprime IS NOT NULL AND supprime <= ?').bind(now - 30 * 864e5).all();
  for (const d of vieillesDemandes) { await effacerTransfert(env, d.transfert); await env.DB.prepare('DELETE FROM demandes WHERE id = ?').bind(d.id).run(); }
  await env.DB.prepare('DELETE FROM clics_jour WHERE jour < ?').bind(jourTahiti(now - 400 * 864e5)).run();
  return { supprimes: results.length, transferts: finis.length };
}

/* ================= Outils : transferts, bloc-notes ================= */

const PAGE_OUTIL_CSS = `body{margin:0;min-height:100dvh;background:var(--fond);color:#14261F;font:17px/1.5 system-ui,-apple-system,sans-serif;padding:24px 16px 48px;box-sizing:border-box}
main{max-width:560px;margin:6vh auto 0;background:#FFFDF8;border-radius:6px;padding:28px 22px 24px;box-shadow:0 18px 40px rgba(0,60,70,.3);position:relative}
main::before{content:"";position:absolute;top:-13px;left:50%;width:100px;height:26px;translate:-50% 0;rotate:-3deg;background:rgba(238,224,188,.92)}
h1{font:400 1.9rem/1.1 Georgia,serif;margin:0 0 .4rem;color:var(--fond);overflow-wrap:anywhere}p{margin:0 0 1rem}.doux{color:#5A6B66;font-size:.95rem}
.message{background:#F3EFE4;border-radius:10px;padding:12px 14px;white-space:pre-wrap;overflow-wrap:anywhere}
ul{list-style:none;margin:0 0 1rem;padding:0;display:grid;gap:8px}li{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #E8E2D6;border-radius:12px;padding:10px 12px}
li .nom{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:600}li small{display:block;font-weight:400;color:#5A6B66}
a.btn,button{box-sizing:border-box;font:inherit;font-weight:600;min-height:44px;padding:0 18px;border:0;border-radius:999px;background:var(--fond);color:#fff;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;white-space:nowrap}
a.btn.petit{min-height:38px;padding:0 14px;background:var(--fonce)}.tout{width:100%;margin-bottom:.5rem}
input{font:inherit;font-size:16px;width:100%;box-sizing:border-box;padding:.75rem 1rem;border-radius:12px;border:2px solid #E8E2D6;margin-bottom:.75rem}
pre{background:#14261F;color:#F3EFE4;border-radius:10px;padding:14px;white-space:pre-wrap;overflow-wrap:anywhere;font:15px/1.5 ui-monospace,Menlo,monospace;max-height:60vh;overflow:auto}
.err{color:#B3212E;font-weight:600}.signe{display:flex;align-items:center;gap:10px;margin-bottom:14px;color:#5A6B66;font-size:.95rem}.signe b{color:#14261F}.signe span.fleur{width:38px;height:38px;border-radius:50%;background:var(--fond);display:grid;place-items:center;color:#fff;font-size:1.2rem;flex:none}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #0D4D3A;outline-offset:3px}
footer{text-align:center;margin-top:18px;font-size:.85rem}footer a{color:#fff}
.vignette{width:52px;height:52px;border-radius:8px;object-fit:cover;flex:none;background:#EEE}
.lecteur-media{width:100%;margin-top:8px;border-radius:8px;max-height:60vh;background:#000}
li.media{flex-wrap:wrap}.zone{border:2px dashed #CFC6B4;border-radius:14px;padding:18px;text-align:center;cursor:pointer;display:block;margin-bottom:12px}
.envoi-l{display:grid;gap:4px;padding:8px 0;border-bottom:1px solid #EEE;font-size:.92rem}progress{width:100%;height:8px}`;
// Couleurs des pages publiques (transfert, note, dépôt) : celles de la bio au même moment
const COULEURS_THEMES = {
  jour: ['#B3212E', '#8E1823'], lever: ['#B8475F', '#8A3044'], coucher: ['#A84B22', '#7A3415'], nuit: ['#10264A', '#0A1931'],
  lagon: ['#0E7C86', '#095860'], tifaifai: ['#B3212E', '#8E1823'], tapa: ['#6B4423', '#4A2E16'], monoi: ['#8C6A2F', '#664C1E'], ocean: ['#0A2E4D', '#061C30']
};
function momentTahiti(t = Date.now()) {
  const d = new Date(t), rad = Math.PI / 180, lat = -17.535, lon = -149.57;
  const j = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const g = 2 * Math.PI / 365 * (j - 1);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl)) / rad;
  const midi = 720 - 4 * lon - eqt, local = (mn) => ((mn - 600) % 1440 + 1440) % 1440;
  const lever = local(midi - 4 * ha), coucher = local(midi + 4 * ha), mn = local(d.getUTCHours() * 60 + d.getUTCMinutes());
  if (mn >= lever - 30 && mn < lever + 45) return 'lever';
  if (mn >= coucher - 60 && mn < coucher + 20) return 'coucher';
  return mn >= lever + 45 && mn < coucher - 60 ? 'jour' : 'nuit';
}
async function couleursSite(env) {
  let p = 'auto'; try { p = (await reglage(env, 'bio_palette')) || 'auto'; } catch {}
  return COULEURS_THEMES[p !== 'auto' && COULEURS_THEMES[p] ? p : momentTahiti()];
}
function pageOutil(titre, contenu, status = 200, enTetes = {}, couleurs = COULEURS_THEMES.jour, script = '') {
  return new Response(`<!DOCTYPE html><html lang="fr" style="--fond:${couleurs[0]};--fonce:${couleurs[1]}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<meta name="theme-color" content="${couleurs[0]}"><title>${echappe(titre)} · Landry</title><link rel="icon" href="/favicon.ico"><style>${PAGE_OUTIL_CSS}</style>${script}</head>
<body><main>${contenu}</main><footer><a href="/">landrypf.com</a></footer></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer', ...enTetes } });
}
const tailleLisible = (o) => o < 1e6 ? Math.max(1, Math.round(o / 1e3)) + ' Ko' : o < 1e9 ? (o / 1e6).toFixed(1).replace('.', ',') + ' Mo' : (o / 1e9).toFixed(2).replace('.', ',') + ' Go';
const dateFrLong = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Pacific/Tahiti', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const lireCookie = (request, nom) => { const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + nom + '=([^;]+)')); return m ? m[1] : ''; };
const formMdp = (texte, msg = '') => `<h1>Protégé 🔒</h1><p>${texte}</p><form method="post"><input type="password" name="mdp" aria-label="Mot de passe" autocomplete="off" required autofocus><button>Ouvrir</button></form>${msg ? `<p class="err" role="alert">${msg}</p>` : ''}`;

// Un transfert est-il encore téléchargeable ?
function etatTransfert(t, now = Date.now()) {
  if (!t || t.supprime) return 'absent';
  if (t.max_dl && t.dl >= t.max_dl) return 'limite';
  if (t.expire && t.expire <= now) return 'expire';
  return t.vide ? 'absent' : 'ok';
}
async function jetonTransfert(env, t) { return signer(env, 't:' + t.id + ':' + String(t.mdp).slice(0, 24)); }

async function pageTransfert(request, env, id) {
  const couleurs = await couleursSite(env);
  const page = (titre, contenu, status = 200, h = {}) => pageOutil(titre, contenu, status, h, couleurs);
  const t = await env.DB.prepare('SELECT * FROM transferts WHERE id = ?').bind(id).first();
  const etat = etatTransfert(t);
  if (etat === 'absent') return page('Introuvable', '<h1>Ce transfert n\'existe plus</h1><p>Le lien a peut-être expiré ou a été supprimé. Demande un nouveau lien à Landry !</p>', 404);
  if (etat === 'expire') return page('Expiré', `<h1>Lien expiré</h1><p>Ce transfert n'est plus disponible depuis le ${dateFrLong(t.expire)}.</p>`, 410);
  if (etat === 'limite') return page('Limite atteinte', '<h1>Déjà téléchargé</h1><p>Ce transfert a atteint son nombre maximum de téléchargements.</p>', 410);
  // Mot de passe : formulaire, puis un cookie valable 1 jour pour ce transfert
  let cookie = '';
  if (t.mdp && lireCookie(request, 'tp_' + id) !== await jetonTransfert(env, t)) {
    if (request.method !== 'POST') return page('Transfert protégé', formMdp('Entre le mot de passe pour voir les fichiers.'));
    if (await tropTot(env, 'tm:' + await empreinte(request, env), 1500)) return page('Doucement', formMdp('Entre le mot de passe pour voir les fichiers.', 'Doucement… réessaie dans une seconde.'), 429);
    const mdp = String((await request.formData()).get('mdp') || '');
    if (!(await mdpCorrect(mdp, t.mdp))) return page('Transfert protégé', formMdp('Entre le mot de passe pour voir les fichiers.', 'Mot de passe incorrect.'), 401);
    cookie = `tp_${id}=${await jetonTransfert(env, t)}; Path=/t/${id}; Max-Age=86400; HttpOnly; Secure; SameSite=Lax`;
  }
  const { results: fs } = await env.DB.prepare('SELECT id, nom, taille, type, apercu, de FROM transfert_fichiers WHERE transfert = ? AND en_cours = 0 ORDER BY cree, nom').bind(id).all();
  const total = fs.reduce((a, f) => a + f.taille, 0), libre = !t.max_dl;
  const reste = [];
  if (t.expire) reste.push(`disponible jusqu'au ${dateFrLong(t.expire)}`);
  if (t.max_dl) reste.push(`${Math.max(0, t.max_dl - t.dl)} téléchargement${t.max_dl - t.dl > 1 ? 's' : ''} restant${t.max_dl - t.dl > 1 ? 's' : ''}`);
  // Sans limite de téléchargements, on peut regarder et écouter en ligne ; sinon, seulement des petites vignettes
  const media = (f) => {
    if (!libre) return '';
    if (f.type.startsWith('video/')) return `<video class="lecteur-media" controls preload="none" ${f.apercu ? `poster="/t/${id}/a/${f.id}"` : ''} src="/t/${id}/v/${f.id}"></video>`;
    if (f.type.startsWith('audio/')) return `<audio class="lecteur-media" style="background:none" controls preload="none" src="/t/${id}/v/${f.id}"></audio>`;
    return '';
  };
  const vignette = (f) => f.apercu ? (libre && f.type.startsWith('image/') ? `<a href="/t/${id}/v/${f.id}" target="_blank" rel="noopener"><img class="vignette" src="/t/${id}/a/${f.id}" alt="" loading="lazy"></a>` : `<img class="vignette" src="/t/${id}/a/${f.id}" alt="" loading="lazy">`)
    : `<span class="vignette" style="display:grid;place-items:center;font-size:1.4rem" aria-hidden="true">${f.type.startsWith('audio/') ? '🎵' : f.type.startsWith('video/') ? '🎬' : f.type.startsWith('image/') ? '🖼️' : '📄'}</span>`;
  const contenu = `<div class="signe"><span class="fleur" aria-hidden="true">🌺</span><span><b>Landry</b> t'a envoyé ${fs.length > 1 ? 'des fichiers' : 'un fichier'}</span></div>
    <h1>${echappe(t.titre || (t.demande ? 'Fichiers reçus' : 'Des fichiers pour toi'))}</h1>
    <p class="doux">${fs.length} fichier${fs.length > 1 ? 's' : ''} · ${tailleLisible(total)}${reste.length ? ' · ' + reste.join(' · ') : ''}</p>
    ${t.message ? `<p class="message">${echappe(t.message)}</p>` : ''}
    ${t.max_dl && fs.length > 1 ? `<p class="doux">💡 Chaque fichier téléchargé compte : utilise « Tout télécharger » pour tout récupérer en une seule fois.</p>` : ''}
    ${fs.length > 1 ? `<a class="btn tout" href="/t/${id}/zip" download>⬇ Tout télécharger (.zip)</a>` : ''}
    <ul>${fs.map(f => `<li class="media">${vignette(f)}<span class="nom">${echappe(f.nom)}<small>${tailleLisible(f.taille)}${f.de ? ' · de ' + echappe(f.de) : ''}</small></span><a class="btn petit" href="/t/${id}/f/${f.id}" download aria-label="Télécharger ${echappe(f.nom)}">⬇</a>${media(f)}</li>`).join('')}</ul>
    <p class="doux">Envoyé depuis Tahiti 🌴</p>`;
  return page(t.titre || 'Transfert', contenu, 200, cookie ? { 'set-cookie': cookie } : {});
}

// Chaque téléchargement compte (un fichier ou le .zip). Le compteur est mis à jour d'un seul coup
// côté base, donc deux personnes ne peuvent pas « passer » en même temps au-delà de la limite.
async function autoriserTelechargement(request, env, ctx, t, quoi) {
  if (t.mdp && lireCookie(request, 'tp_' + t.id) !== await jetonTransfert(env, t)) return { refus: pageOutil('Protégé', formMdp('Ouvre d\'abord la page du transfert.'), 401) };
  if (etatTransfert(t) !== 'ok') return { refus: Response.redirect(new URL('/t/' + t.id, request.url).toString(), 302) };
  const now = Date.now();
  const r = await env.DB.prepare('UPDATE transferts SET dl = dl + 1, fini = CASE WHEN max_dl IS NOT NULL AND dl + 1 >= max_dl THEN ? ELSE fini END WHERE id = ? AND vide = 0 AND supprime IS NULL AND (max_dl IS NULL OR dl < max_dl) AND (expire IS NULL OR expire > ?)')
    .bind(now, t.id, now).run();
  if (!((r.meta && r.meta.changes) || r.changes)) return { refus: Response.redirect(new URL('/t/' + t.id, request.url).toString(), 302) };
  ctx.waitUntil(env.DB.prepare('INSERT INTO transfert_dl (transfert, quand, quoi) VALUES (?, ?, ?)').bind(t.id, now, quoi).run().catch(() => {}));
  if (t.notifier) notifier(env, ctx, '⬇ Transfert téléchargé', `« ${t.titre || 'Transfert'} » a été téléchargé${t.max_dl ? ` (${t.dl + 1}/${t.max_dl})` : ''}.`);
  return { dernier: !!(t.max_dl && t.dl + 1 >= t.max_dl) };
}
// Envoie un flux au visiteur ; si c'était le dernier téléchargement autorisé, les fichiers sont effacés juste après
function envoyerPuisVider(env, ctx, t, a, ecrire) {
  const { readable, writable } = new TransformStream();
  ctx.waitUntil((async () => {
    let ok = false;
    try { await ecrire(writable); ok = true; } catch {}
    if (ok && a.dernier) await viderTransfert(env, t.id).catch(() => {});
  })());
  return readable;
}

async function telechargerTransfert(request, env, ctx, id, fid) {
  if (!env.FICHIERS) return pageOutil('Bientôt', '<h1>Bientôt</h1><p>Le stockage n\'est pas activé.</p>', 503);
  const t = await env.DB.prepare('SELECT * FROM transferts WHERE id = ?').bind(id).first();
  const f = t && await env.DB.prepare('SELECT * FROM transfert_fichiers WHERE id = ? AND transfert = ? AND en_cours = 0').bind(fid, id).first();
  if (!f) return pageOutil('Introuvable', '<h1>Fichier introuvable</h1>', 404);
  const a = await autoriserTelechargement(request, env, ctx, t, f.nom); if (a.refus) return a.refus;
  const obj = await env.FICHIERS.get(f.cle);
  if (!obj) return pageOutil('Introuvable', '<h1>Fichier introuvable</h1>', 404);
  const h = new Headers({ 'content-type': f.type || 'application/octet-stream', 'content-length': String(f.taille), 'cache-control': 'private, no-store',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.nom)}`, 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' });
  return new Response(envoyerPuisVider(env, ctx, t, a, (w) => obj.body.pipeTo(w)), { headers: h });
}

// Vignette (toujours visible) et lecture en ligne (seulement sans limite de téléchargements) : ne comptent pas
async function voirTransfert(request, env, id, fid, vignette) {
  const t = await env.DB.prepare('SELECT * FROM transferts WHERE id = ?').bind(id).first();
  const f = t && await env.DB.prepare('SELECT * FROM transfert_fichiers WHERE id = ? AND transfert = ? AND en_cours = 0').bind(fid, id).first();
  if (!f || etatTransfert(t) !== 'ok' || (vignette && !f.apercu) || (!vignette && t.max_dl)) return new Response('Introuvable', { status: 404 });
  if (t.mdp && lireCookie(request, 'tp_' + id) !== await jetonTransfert(env, t)) return new Response('Protégé', { status: 401 });
  const cle = vignette ? f.cle.replace(/[^/]+$/, '') + '.apercu.jpg' : f.cle;
  const plage = !vignette && request.headers.has('range');
  const obj = await env.FICHIERS.get(cle, plage ? { range: request.headers } : undefined);
  if (!obj) return new Response('Introuvable', { status: 404 });
  const h = new Headers({ 'content-type': vignette ? 'image/jpeg' : f.type, 'cache-control': 'private, max-age=600', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex',
    'content-security-policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox" });
  if (obj.range && plage) {
    const debut = obj.range.offset || 0, longueur = obj.range.length ?? (obj.size - debut);
    h.set('content-range', `bytes ${debut}-${debut + longueur - 1}/${obj.size}`); h.set('content-length', String(longueur));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('content-length', String(obj.size));
  return new Response(obj.body, { headers: h });
}

// .zip sans compression, écrit au fil de l'eau ; les CRC ont été calculés à l'envoi. Format ZIP64 au-delà de 4 Go.
async function zipTransfert(request, env, ctx, id) {
  const t = await env.DB.prepare('SELECT * FROM transferts WHERE id = ?').bind(id).first();
  if (!t) return pageOutil('Introuvable', '<h1>Ce transfert n\'existe plus</h1>', 404);
  const { results: fs } = await env.DB.prepare('SELECT * FROM transfert_fichiers WHERE transfert = ? AND en_cours = 0 ORDER BY cree, nom').bind(id).all();
  if (!fs.length) return pageOutil('Vide', '<h1>Ce transfert est vide</h1>', 404);
  const a = await autoriserTelechargement(request, env, ctx, t, 'zip'); if (a.refus) return a.refus;
  const enc = new TextEncoder(), vus = new Set(), MAX32 = 0xFFFFFFFF;
  const entrees = fs.map(f => {
    let nom = f.de ? `${f.de}/${f.nom}` : f.nom, k = 1; const base = nom;
    while (vus.has(nom)) nom = base.replace(/(\.[^./]*)?$/, ` (${++k})$1`);
    vus.add(nom);
    return { ...f, octets: enc.encode(nom) };
  });
  const DATE = 0x0021; // 1er janvier 1980
  const bloc = (n) => { const b = new Uint8Array(n); return [b, new DataView(b.buffer)]; };
  const u16 = (v, o, n) => v.setUint16(o, n, true), u32 = (v, o, n) => v.setUint32(o, n >>> 0, true), u64 = (v, o, n) => v.setBigUint64(o, BigInt(n), true);
  let offset = 0; const locaux = [], central = [];
  for (const e of entrees) {
    const grand = e.taille >= MAX32, loin = offset >= MAX32;
    // En-tête local (avec extra ZIP64 si le fichier dépasse 4 Go)
    const [l, vl] = bloc(30 + e.octets.length + (grand ? 20 : 0));
    u32(vl, 0, 0x04034b50); u16(vl, 4, grand ? 45 : 20); u16(vl, 6, 0x0800); u16(vl, 8, 0); u16(vl, 10, 0); u16(vl, 12, DATE); u32(vl, 14, e.crc);
    u32(vl, 18, grand ? MAX32 : e.taille); u32(vl, 22, grand ? MAX32 : e.taille); u16(vl, 26, e.octets.length); u16(vl, 28, grand ? 20 : 0);
    l.set(e.octets, 30);
    if (grand) { const o = 30 + e.octets.length; u16(vl, o, 1); u16(vl, o + 2, 16); u64(vl, o + 4, e.taille); u64(vl, o + 12, e.taille); }
    locaux.push(l);
    // Entrée du répertoire central
    const extra = (grand ? 16 : 0) + (loin ? 8 : 0);
    const [c, vc] = bloc(46 + e.octets.length + (extra ? 4 + extra : 0));
    u32(vc, 0, 0x02014b50); u16(vc, 4, 45); u16(vc, 6, extra ? 45 : 20); u16(vc, 8, 0x0800); u16(vc, 10, 0); u16(vc, 12, 0); u16(vc, 14, DATE); u32(vc, 16, e.crc);
    u32(vc, 20, grand ? MAX32 : e.taille); u32(vc, 24, grand ? MAX32 : e.taille); u16(vc, 28, e.octets.length); u16(vc, 30, extra ? 4 + extra : 0);
    u32(vc, 42, loin ? MAX32 : offset); c.set(e.octets, 46);
    if (extra) { let o = 46 + e.octets.length; u16(vc, o, 1); u16(vc, o + 2, extra); o += 4; if (grand) { u64(vc, o, e.taille); u64(vc, o + 8, e.taille); o += 16; } if (loin) u64(vc, o, offset); }
    central.push(c); offset += l.length + e.taille;
  }
  const tailleCentral = central.reduce((x, b) => x + b.length, 0), z64 = offset >= MAX32 || entrees.length >= 0xFFFF;
  const fins = [];
  if (z64) {
    const [r, vr] = bloc(56); u32(vr, 0, 0x06064b50); u64(vr, 4, 44); u16(vr, 12, 45); u16(vr, 14, 45); u64(vr, 24, entrees.length); u64(vr, 32, entrees.length); u64(vr, 40, tailleCentral); u64(vr, 48, offset);
    const [k, vk] = bloc(20); u32(vk, 0, 0x07064b50); u64(vk, 8, offset + tailleCentral); u32(vk, 16, 1);
    fins.push(r, k);
  }
  const [f, vf] = bloc(22); u32(vf, 0, 0x06054b50);
  u16(vf, 8, Math.min(entrees.length, 0xFFFF)); u16(vf, 10, Math.min(entrees.length, 0xFFFF)); u32(vf, 12, z64 ? MAX32 : tailleCentral); u32(vf, 16, z64 ? MAX32 : offset);
  fins.push(f);
  const flux = envoyerPuisVider(env, ctx, t, a, async (writable) => {
    let w = writable.getWriter();
    try {
      for (let i = 0; i < entrees.length; i++) {
        await w.write(locaux[i]);
        const obj = await env.FICHIERS.get(entrees[i].cle);
        if (!obj) throw new Error('fichier manquant');
        w.releaseLock(); await obj.body.pipeTo(writable, { preventClose: true }); w = writable.getWriter();
      }
      for (const b of central) await w.write(b);
      for (const b of fins) await w.write(b);
      await w.close();
    } catch (err) { try { await w.abort(err); } catch {} throw err; }
  });
  const nomZip = (t.titre || 'landry-transfert').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'transfert';
  return new Response(flux, { headers: { 'content-type': 'application/zip', 'content-length': String(offset + tailleCentral + fins.reduce((x, b) => x + b.length, 0)), 'cache-control': 'private, no-store',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nomZip + '.zip')}`, 'x-robots-tag': 'noindex' } });
}

/* ----- Envoi en morceaux (jusqu'à 5 Go par fichier, reprise possible) ----- */
const FICHIER_MAX = 5 * 1000 ** 3, MORCEAU_MAX = 60 * 1024 * 1024;
async function morceauxCommencer(env, tid, c, de = '') {
  if (!env.FICHIERS) return erreur("Le stockage R2 n'est pas encore activé.", 503);
  const taille = Math.floor(+c.taille || 0);
  if (!taille) return erreur('Fichier vide.');
  if (taille > FICHIER_MAX) return erreur('Fichier trop lourd (5 Go maximum par fichier).', 413);
  if ((await stockageUtilise(env)) + taille > STOCKAGE_LIMITE) return erreur('Stockage presque plein (10 Go) : supprime des fichiers avant.', 507);
  const nom = nettoyer(c.nom || 'fichier', 120).replace(/[\\/]/g, '-') || 'fichier';
  const type = nettoyer(c.type || 'application/octet-stream', 100) || 'application/octet-stream';
  const fid = aleatoire(8), cle = `t/${tid}/${fid}/${nom}`;
  const up = await env.FICHIERS.createMultipartUpload(cle, { httpMetadata: { contentType: type } });
  await env.DB.prepare('INSERT INTO transfert_fichiers (id, transfert, nom, cle, type, taille, crc, cree, en_cours, upload_id, de) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1, ?, ?)')
    .bind(fid, tid, nom, cle, type, taille, Date.now(), up.uploadId, nettoyer(de, 40)).run();
  return json({ ok: true, fid, uploadId: up.uploadId });
}
async function morceauEnvoyer(request, env, tid, fid, n) {
  const f = await env.DB.prepare('SELECT cle, upload_id FROM transfert_fichiers WHERE id = ? AND transfert = ? AND en_cours = 1').bind(fid, tid).first();
  if (!f) return erreur('Envoi introuvable (déjà terminé ou annulé).', 404);
  const taille = +request.headers.get('content-length') || 0;
  if (!taille || taille > MORCEAU_MAX || !(n >= 1 && n <= 10000)) return erreur('Morceau invalide.');
  const r = await env.FICHIERS.resumeMultipartUpload(f.cle, f.upload_id).uploadPart(n, request.body);
  return json({ ok: true, partNumber: r.partNumber, etag: r.etag });
}
async function morceauxTerminer(env, tid, fid, c) {
  const f = await env.DB.prepare('SELECT cle, upload_id, taille FROM transfert_fichiers WHERE id = ? AND transfert = ? AND en_cours = 1').bind(fid, tid).first();
  if (!f) return erreur('Envoi introuvable.', 404);
  const parts = (Array.isArray(c.parts) ? c.parts : []).map(p => ({ partNumber: +p.partNumber, etag: String(p.etag) })).filter(p => p.partNumber >= 1).sort((a, b) => a.partNumber - b.partNumber);
  if (!parts.length) return erreur('Aucun morceau reçu.');
  const fin = await env.FICHIERS.resumeMultipartUpload(f.cle, f.upload_id).complete(parts);
  if (fin && fin.size && fin.size !== f.taille) { await env.FICHIERS.delete(f.cle); await env.DB.prepare('DELETE FROM transfert_fichiers WHERE id = ?').bind(fid).run(); return erreur('Le fichier reçu est incomplet, renvoie-le.'); }
  await env.DB.prepare('UPDATE transfert_fichiers SET en_cours = 0, upload_id = NULL, crc = ? WHERE id = ?').bind((+c.crc || 0) >>> 0, fid).run();
  return json({ ok: true });
}
async function morceauxAnnuler(env, tid, fid) {
  const f = await env.DB.prepare('SELECT cle, upload_id FROM transfert_fichiers WHERE id = ? AND transfert = ? AND en_cours = 1').bind(fid, tid).first();
  if (f) { try { await env.FICHIERS.resumeMultipartUpload(f.cle, f.upload_id).abort(); } catch {} await env.DB.prepare('DELETE FROM transfert_fichiers WHERE id = ?').bind(fid).run(); }
  return json({ ok: true });
}
async function apercuEnvoyer(request, env, tid, fid) {
  const f = await env.DB.prepare('SELECT cle FROM transfert_fichiers WHERE id = ? AND transfert = ?').bind(fid, tid).first();
  if (!f) return erreur('Fichier introuvable.', 404);
  if ((+request.headers.get('content-length') || 0) > 600e3) return erreur('Aperçu trop lourd.', 413);
  await env.FICHIERS.put(f.cle.replace(/[^/]+$/, '') + '.apercu.jpg', request.body, { httpMetadata: { contentType: 'image/jpeg' } });
  await env.DB.prepare('UPDATE transfert_fichiers SET apercu = 1 WHERE id = ?').bind(fid).run();
  return json({ ok: true });
}
// Aiguillage des envois en morceaux : /…/fichier, /…/fichier/:fid/:n, /…/fichier/:fid/fin, /…/apercu/:fid
async function routeEnvoi(request, env, tid, reste, de = '') {
  const m = request.method;
  let x;
  if (reste === 'fichier' && m === 'POST') { let c; try { c = await request.json(); } catch { return erreur('format'); } return morceauxCommencer(env, tid, c, de || c.de); }
  if ((x = reste.match(/^fichier\/([a-z0-9]{8})\/(\d+)$/)) && m === 'PUT') return morceauEnvoyer(request, env, tid, x[1], +x[2]);
  if ((x = reste.match(/^fichier\/([a-z0-9]{8})\/fin$/)) && m === 'POST') { let c; try { c = await request.json(); } catch { return erreur('format'); } return morceauxTerminer(env, tid, x[1], c); }
  if ((x = reste.match(/^fichier\/([a-z0-9]{8})$/)) && m === 'DELETE') return morceauxAnnuler(env, tid, x[1]);
  if ((x = reste.match(/^apercu\/([a-z0-9]{8})$/)) && m === 'PUT') return apercuEnvoyer(request, env, tid, x[1]);
  return erreur('introuvable', 404);
}

/* ----- Demandes de fichiers : les gens t'envoient des fichiers via un lien secret ----- */
function etatDemande(d, now = Date.now()) {
  if (!d || d.supprime) return 'absente';
  if (d.ferme) return 'fermee';
  if (d.expire && d.expire <= now) return 'expiree';
  return 'ouverte';
}
async function pageDemande(request, env, id) {
  const couleurs = await couleursSite(env);
  const d = await env.DB.prepare('SELECT * FROM demandes WHERE id = ?').bind(id).first(), etat = etatDemande(d);
  if (etat === 'absente') return pageOutil('Introuvable', '<h1>Ce lien n\'existe pas</h1>', 404, {}, couleurs);
  if (etat !== 'ouverte') return pageOutil('Fermé', '<h1>Dépôt fermé</h1><p>Ce lien n\'accepte plus de fichiers. Merci quand même 🌺</p>', 410, {}, couleurs);
  const utilise = (await env.DB.prepare('SELECT COALESCE(SUM(taille), 0) AS t FROM transfert_fichiers WHERE transfert = ?').bind(d.transfert).first('t')) || 0;
  const contenu = `<div class="signe"><span class="fleur" aria-hidden="true">🌺</span><span><b>Landry</b> te demande des fichiers</span></div>
    <h1>${echappe(d.titre || 'Envoie-moi tes fichiers')}</h1>
    ${d.message ? `<p class="message">${echappe(d.message)}</p>` : ''}
    <p class="doux">Jusqu'à ${tailleLisible(Math.max(0, d.max_total - utilise))} au total${d.expire ? ` · ouvert jusqu'au ${dateFrLong(d.expire)}` : ''}. Seul Landry verra tes fichiers.</p>
    <label for="prenom" style="font-weight:600">Ton prénom</label><input id="prenom" maxlength="40" autocomplete="given-name" placeholder="Pour savoir de qui ça vient">
    <label class="zone" id="zone"><input type="file" id="choix" multiple hidden>📎 <b>Choisis tes fichiers</b><br><small class="doux">photos, vidéos, documents…</small></label>
    <div id="envois" aria-live="polite"></div>
    <p class="doux" id="fini" hidden>✅ Merci ! Landry a bien reçu tes fichiers.</p>`;
  const script = `<script src="/envoi.js" defer></script><script>
    addEventListener('DOMContentLoaded', () => {
      const $ = (s) => document.querySelector(s), base = location.pathname.replace(/\\/$/, '');
      const choix = $('#choix'), liste = $('#envois');
      choix.addEventListener('change', async () => {
        const fichiers = [...choix.files]; choix.value = '';
        for (const f of fichiers) {
          const l = document.createElement('div'); l.className = 'envoi-l'; l.innerHTML = '<span></span><progress max="100" value="0"></progress>';
          l.firstChild.textContent = f.name; liste.append(l);
          try {
            const propre = await Envoi.sansGPS(f);
            await Envoi.fichier(propre, { base, de: $('#prenom').value.trim(), progression: (p) => { l.lastChild.value = p * 100; } });
            l.firstChild.textContent = '✅ ' + f.name; $('#fini').hidden = false;
          } catch (e) { l.firstChild.textContent = '⚠️ ' + f.name + ' : ' + e.message; }
        }
      });
    });
  </script>`;
  return pageOutil(d.titre || 'Dépôt de fichiers', contenu, 200, {}, couleurs, script);
}
async function routeDemande(request, env, ctx, id, reste) {
  const d = await env.DB.prepare('SELECT * FROM demandes WHERE id = ?').bind(id).first();
  if (etatDemande(d) !== 'ouverte') return erreur('Ce dépôt est fermé.', 410);
  if (reste === 'fichier' && request.method === 'POST') {
    if (await tropTot(env, 'dp:' + await empreinte(request, env), 400)) return erreur('Doucement… réessaie dans une seconde.', 429);
    let c; try { c = await request.json(); } catch { return erreur('format'); }
    const utilise = (await env.DB.prepare('SELECT COALESCE(SUM(taille), 0) AS t FROM transfert_fichiers WHERE transfert = ?').bind(d.transfert).first('t')) || 0;
    if (utilise + (+c.taille || 0) > d.max_total) return erreur('Ce dépôt est plein : il ne reste que ' + tailleLisible(Math.max(0, d.max_total - utilise)) + '.', 413);
    return morceauxCommencer(env, d.transfert, c, c.de || 'Anonyme');
  }
  const r = await routeEnvoi(request, env, d.transfert, reste);
  if (/\/fin$/.test(reste) && r.status === 200) {
    const f = await env.DB.prepare('SELECT nom, de FROM transfert_fichiers WHERE id = ?').bind(reste.split('/')[1]).first();
    if (f) notifier(env, ctx, '📥 Nouveau fichier reçu', `${f.de || 'Quelqu\'un'} t'a envoyé « ${f.nom} » (${d.titre || 'dépôt'}).`);
  }
  return r;
}

// Envoi d'un fichier dans un transfert (depuis l'admin)
async function envoyerTransfert(request, env, id) {
  if (!env.FICHIERS) return erreur("Le stockage R2 n'est pas encore activé.", 503);
  const t = await env.DB.prepare('SELECT id, supprime, vide FROM transferts WHERE id = ?').bind(id).first();
  if (!t || t.supprime || t.vide) return erreur('Transfert introuvable.', 404);
  const taille = +request.headers.get('content-length') || 0;
  if (!taille) return erreur('Fichier vide.');
  if (taille > TAILLE_MAX) return erreur('Fichier trop lourd (100 Mo maximum par fichier).', 413);
  if ((await stockageUtilise(env)) + taille > STOCKAGE_LIMITE) return erreur('Stockage presque plein (10 Go).', 507);
  const p = new URL(request.url).searchParams;
  const nom = nettoyer(p.get('nom') || 'fichier', 120).replace(/[\\/]/g, '-') || 'fichier';
  const type = nettoyer(request.headers.get('content-type') || 'application/octet-stream', 100);
  const fid = aleatoire(8), cle = `t/${id}/${fid}/${nom}`;
  await env.FICHIERS.put(cle, request.body, { httpMetadata: { contentType: type } });
  await env.DB.prepare('INSERT INTO transfert_fichiers (id, transfert, nom, cle, type, taille, crc, cree) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(fid, id, nom, cle, type, taille, (+p.get('crc') || 0) >>> 0, Date.now()).run();
  return json({ ok: true, id: fid });
}

async function viderTransfert(env, id) {
  const { results } = await env.DB.prepare('SELECT cle, apercu, en_cours, upload_id FROM transfert_fichiers WHERE transfert = ?').bind(id).all();
  for (const f of results) if (f.en_cours && f.upload_id) { try { await env.FICHIERS.resumeMultipartUpload(f.cle, f.upload_id).abort(); } catch {} }
  const cles = results.flatMap(f => f.apercu ? [f.cle, f.cle.replace(/[^/]+$/, '') + '.apercu.jpg'] : [f.cle]);
  for (let i = 0; env.FICHIERS && i < cles.length; i += 900) await env.FICHIERS.delete(cles.slice(i, i + 900));
  await env.DB.prepare('UPDATE transferts SET vide = 1 WHERE id = ?').bind(id).run();
}
async function effacerTransfert(env, id) {
  await viderTransfert(env, id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM transfert_fichiers WHERE transfert = ?').bind(id),
    env.DB.prepare('DELETE FROM transfert_dl WHERE transfert = ?').bind(id),
    env.DB.prepare('DELETE FROM transferts WHERE id = ?').bind(id)
  ]);
}

// ---------- Bloc-notes ----------
async function pageNote(request, env, id) {
  const n = await env.DB.prepare('SELECT * FROM notes WHERE id = ?').bind(id).first();
  if (!n || n.supprime) return pageOutil('Introuvable', '<h1>Cette note n\'existe plus</h1>', 404);
  if (n.expire && n.expire <= Date.now()) return pageOutil('Expirée', '<h1>Note expirée</h1><p>Cette note n\'est plus disponible.</p>', 410);
  if (n.unique_lecture && n.lu) return pageOutil('Déjà lue', '<h1>Note déjà lue 🔥</h1><p>Cette note s\'est détruite après sa première lecture.</p>', 410);
  const titre = n.titre || 'Une note pour toi';
  const aOuvrir = n.mdp || n.unique_lecture;
  if (aOuvrir && request.method !== 'POST') {
    // Lecture unique : il faut appuyer sur un bouton (les aperçus de WhatsApp ou Messenger ne la « consomment » pas)
    if (n.mdp) return pageOutil(titre, formMdp(n.unique_lecture ? 'Entre le mot de passe. Attention : la note se détruira après lecture 🔥' : 'Entre le mot de passe pour lire la note.'));
    return pageOutil(titre, `<h1>${echappe(titre)}</h1><p>Cette note se détruira dès que tu l'auras ouverte 🔥</p><form method="post"><button>Afficher la note</button></form>`);
  }
  if (n.mdp) {
    if (await tropTot(env, 'nm:' + await empreinte(request, env), 1500)) return pageOutil(titre, formMdp('Entre le mot de passe.', 'Doucement… réessaie dans une seconde.'), 429);
    const mdp = String((await request.formData()).get('mdp') || '');
    if (!(await mdpCorrect(mdp, n.mdp))) return pageOutil(titre, formMdp('Entre le mot de passe.', 'Mot de passe incorrect.'), 401);
  }
  if (n.unique_lecture) {
    const r = await env.DB.prepare("UPDATE notes SET lu = ?, texte = '', vues = vues + 1 WHERE id = ? AND lu IS NULL").bind(Date.now(), id).run();
    if (!((r.meta && r.meta.changes) || r.changes)) return pageOutil('Déjà lue', '<h1>Note déjà lue 🔥</h1>', 410);
  } else await env.DB.prepare('UPDATE notes SET vues = vues + 1 WHERE id = ?').bind(id).run();
  return pageOutil(titre, `<h1>${echappe(titre)}</h1><pre id="texte">${echappe(n.texte)}</pre>
    <button type="button" onclick="navigator.clipboard.writeText(document.getElementById('texte').textContent).then(()=>{this.textContent='Copié ✓'})">Copier</button>
    ${n.unique_lecture ? '<p class="doux" style="margin-top:1rem">🔥 Cette note vient de se détruire : copie-la si tu en as besoin.</p>' : ''}`);
}

// ---------- Liens courts : appareil et pays des clics ----------
function appareilDe(request) {
  const ua = request.headers.get('user-agent') || '';
  if (/iPad|Tablet/i.test(ua)) return 'tablette';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'mobile';
  return 'ordi';
}

/* ================= Actualisation de l'admin : une « empreinte » de tout ce qui peut changer ================= */
// Une seule petite requête ; l'admin recharge les données seulement si l'empreinte a changé.
async function signatureEtat(env) {
  await assurerTables(env);
  const q = (sql) => `COALESCE((${sql}), '')`;
  const parties = [
    "SELECT COUNT(*) || ':' || COALESCE(MAX(cree), 0) || ':' || COALESCE(SUM(lu), 0) FROM contacts",
    "SELECT COUNT(*) || ':' || COALESCE(MAX(cree), 0) || ':' || COALESCE(SUM(statut = 'ok'), 0) || ':' || COALESCE(SUM(reactions), 0) FROM messages",
    "SELECT COUNT(*) || ':' || COALESCE(MAX(cree), 0) || ':' || COALESCE(SUM(telechargements), 0) || ':' || COALESCE(SUM(galerie), 0) || ':' || COALESCE(SUM(album), 0) || ':' || COALESCE(SUM(vu_galerie), 0) FROM fichiers",
    "SELECT COUNT(*) || ':' || COALESCE(SUM(dl), 0) || ':' || COALESCE(SUM(vide), 0) || ':' || COALESCE(SUM(supprime IS NOT NULL), 0) FROM transferts",
    "SELECT COUNT(*) || ':' || COALESCE(SUM(en_cours), 0) || ':' || COALESCE(SUM(apercu), 0) FROM transfert_fichiers",
    "SELECT COUNT(*) || ':' || COALESCE(SUM(ferme), 0) || ':' || COALESCE(SUM(supprime IS NOT NULL), 0) FROM demandes",
    "SELECT COUNT(*) || ':' || COALESCE(SUM(vues), 0) || ':' || COALESCE(SUM(lu IS NOT NULL), 0) || ':' || COALESCE(SUM(supprime IS NOT NULL), 0) FROM notes",
    "SELECT COUNT(*) || ':' || COALESCE(SUM(clics), 0) FROM raccourcis",
    "SELECT COUNT(*) || ':' || COALESCE(SUM(clics), 0) FROM liens",
    "SELECT COALESCE(SUM(valeur), 0) FROM compteurs",
    `SELECT COALESCE(SUM(valeur), 0) FROM stats_jour WHERE jour = '${jourTahiti()}'`,
    "SELECT COUNT(*) || ':' || COALESCE(SUM(LENGTH(valeur)), 0) FROM reglages",
    "SELECT COUNT(*) || ':' || COALESCE(SUM(recus), 0) || ':' || COALESCE(SUM(bloques), 0) || ':' || COALESCE(SUM(actif), 0) FROM alias",
    "SELECT COUNT(*) || ':' || COALESCE(MAX(recu), 0) || ':' || COALESCE(SUM(lu), 0) FROM courriers"
  ];
  const texte = await env.DB.prepare('SELECT ' + parties.map(q).join(" || '|' || ") + ' AS s').first('s');
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(texte)))).slice(0, 16);
}

/* ================= Mises à jour disponibles (PR ouvertes sur GitHub) ================= */

async function lireGitHub(url, frais) {
  const cache = typeof caches !== 'undefined' ? caches.default : null, cle = new Request(url);
  let r = !frais && cache && await cache.match(cle);
  if (!r) {
    r = await fetch(url, { headers: { 'user-agent': 'landrypf-admin', accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('GitHub a répondu ' + r.status);
    r = new Response(r.body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=60' } });   // 1 minute
    if (cache) await cache.put(cle, r.clone());
  }
  return r.json();
}
async function misesAJour(env, frais = false) {
  let prs, fermees = [];
  try {
    [prs, fermees] = await Promise.all([
      lireGitHub(`https://api.github.com/repos/${DEPOT}/pulls?state=open&base=main&sort=created&direction=desc`, frais),
      lireGitHub(`https://api.github.com/repos/${DEPOT}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=30`, frais).catch(() => [])
    ]);
  } catch (e) { return json({ erreur: e.message || 'GitHub injoignable' }, { status: 502 }); }
  // Numéro de version = la dernière mise à jour installée (PR fusionnée) avant la mise en ligne actuelle
  const enLigne = env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.timestamp ? Date.parse(env.CF_VERSION_METADATA.timestamp) : Date.now();
  const derniere = fermees.filter(p => p.merged_at && Date.parse(p.merged_at) <= enLigne + 600e3)
    .sort((a, b) => Date.parse(b.merged_at) - Date.parse(a.merged_at))[0];
  return json({ version: derniere ? { numero: derniere.number, titre: derniere.title, date: Date.parse(derniere.merged_at) } : null, prs: prs.map(p => ({ numero: p.number, titre: p.title, url: p.html_url, date: Date.parse(p.created_at),
    apercu: `https://${String(p.head && p.head.ref || '').toLowerCase().replace(/[^a-z0-9-]/g, '-')}-website-landry.contactlandry987.workers.dev` })) });
}

/* ================= Google : robots.txt et plan du site ================= */

const ROBOTS = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Disallow: /album
Disallow: /charlize
Disallow: /f/

Sitemap: https://landrypf.com/sitemap.xml
`;
async function planDuSite(env) {
  const pages = [['/', '1.0', 'weekly'], ['/liens', '0.9', 'weekly'], ['/galerie', '0.7', 'weekly'], ['/plongee', '0.7', 'weekly'], ['/jeu', '0.5', 'monthly'], ['/mentions', '0.2', 'yearly']];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([u, p, f]) => `  <url><loc>https://landrypf.com${u}</loc><changefreq>${f}</changefreq><priority>${p}</priority></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
}

/* ================= Admin ================= */

async function adminLire(env) {
  const depuis = jourTahiti(Date.now() - 29 * 86400e3);
  const DB = env.DB;
  const [transferts, tFichiers, tHisto, notes, clics] = await Promise.all([
    DB.prepare('SELECT id, titre, message, (mdp IS NOT NULL) AS protege, expire, max_dl, dl, notifier, cree, fini, supprime, vide, demande FROM transferts ORDER BY cree DESC').all(),
    DB.prepare('SELECT id, transfert, nom, taille, type, en_cours, apercu, de, cree FROM transfert_fichiers ORDER BY cree, nom').all(),
    DB.prepare('SELECT transfert, quand, quoi FROM transfert_dl ORDER BY quand DESC LIMIT 500').all(),
    DB.prepare('SELECT id, titre, substr(texte, 1, 140) AS apercu, length(texte) AS longueur, (mdp IS NOT NULL) AS protege, expire, unique_lecture, lu, vues, cree, supprime FROM notes ORDER BY cree DESC').all(),
    DB.prepare('SELECT code, jour, appareil, pays, n FROM clics_jour WHERE jour >= ?').bind(depuis).all()
  ]);
  const outils = {
    transferts: transferts.results.map(t => ({ ...t, protege: !!t.protege,
      fichiers: tFichiers.results.filter(f => f.transfert === t.id), historique: tHisto.results.filter(h => h.transfert === t.id).slice(0, 50) })),
    notes: notes.results.map(n => ({ ...n, protege: !!n.protege })),
    demandes: (await DB.prepare('SELECT * FROM demandes ORDER BY cree DESC').all()).results,
    clics: clics.results
  };
  const [compteurs, reglages, attente, valides, liens, courts, fichiers, contacts, stats] = await Promise.all([
    DB.prepare('SELECT nom, valeur FROM compteurs').all(),
    DB.prepare('SELECT cle, valeur FROM reglages').all(),
    DB.prepare("SELECT id, nom, texte, cree FROM messages WHERE statut = 'attente' ORDER BY cree DESC").all(),
    DB.prepare("SELECT id, nom, texte, cree, reactions FROM messages WHERE statut = 'ok' ORDER BY cree DESC LIMIT 100").all(),
    DB.prepare('SELECT id, titre, sous_titre, url, icone, ordre, actif, clics, debut, fin FROM liens ORDER BY ordre, id').all(),
    DB.prepare('SELECT code, url, clics, cree, url_ios, url_android, expire, max_clics FROM raccourcis ORDER BY cree DESC').all(),
    DB.prepare('SELECT id, nom, type, taille, cree, telechargements, (mdp IS NOT NULL) AS protege, expire, galerie, legende, ordre, vu_galerie, album FROM fichiers ORDER BY cree DESC').all(),
    DB.prepare('SELECT id, nom, email, message, cree, lu FROM contacts ORDER BY cree DESC LIMIT 100').all(),
    DB.prepare('SELECT jour, cle, valeur FROM stats_jour WHERE jour >= ? ORDER BY jour').bind(depuis).all()
  ]);
  const { results: blocs } = await DB.prepare('SELECT id, url, type, ref, ordre, actif FROM blocs ORDER BY ordre, id').all();
  await assurerTables(env);
  const [{ results: plongees }, { results: scores }, { results: fichiersCorbeille }, { results: alias }, { results: courriers }] = await Promise.all([
    DB.prepare('SELECT * FROM plongees ORDER BY jour DESC, id DESC').all(),
    DB.prepare('SELECT id, pseudo, score, cree FROM scores ORDER BY score DESC, cree ASC LIMIT 50').all(),
    DB.prepare('SELECT id, nom, type, taille, supprime FROM corbeille_fichiers ORDER BY supprime DESC').all(),
    DB.prepare('SELECT * FROM alias ORDER BY COALESCE(dernier, cree) DESC').all(),
    DB.prepare('SELECT id, alias, de, sujet, extrait, taille, pieces, recu, lu FROM courriers ORDER BY recu DESC LIMIT 300').all()
  ]);
  const r = Object.fromEntries(reglages.results.map(x => [x.cle, x.valeur]));
  const photos = {};
  const cadres = {};
  for (const [k, v] of Object.entries(r)) {
    if (k.startsWith('photo:')) photos[k.slice(6)] = v;
    if (k.startsWith('cadre:')) cadres[k.slice(6)] = lireCadre(v);
  }
  return json({
    compteurs: Object.fromEntries(compteurs.results.map(x => [x.nom, x.valeur])),
    statut: r.statut || '',
    evenement: { titre: r.evt_titre || '', date: +r.evt_date || null, lien: r.evt_lien || '' },
    attente: attente.results, valides: valides.results,
    liens: liens.results, courts: courts.results,
    fichiers: fichiers.results.map(f => ({ ...f, protege: !!f.protege, url: urlFichier(f), court: urlCourte(f) })),
    stockage_utilise: fichiers.results.reduce((a, f) => a + f.taille, 0) + transferts.results.filter(t => !t.vide).reduce((a, t) => a + tFichiers.results.filter(f => f.transfert === t.id).reduce((x, f) => x + f.taille, 0), 0), stockage_max: STOCKAGE_MAX,
    statuts: lireJSON(r.statuts, r.statut ? [r.statut] : []), statut_hasard: actif(r.statut_hasard, false),
    blocs,
    plongees: plongees.map(p => ({ ...p, especes: lireJSON(p.especes, []), photos: lireJSON(p.photos, []), milieu: lireJSON(p.milieu, []),
      formation: p.formation || '', exercices: lireJSON(p.exercices, []) })), scores, fichiersCorbeille,
    playlist: (() => { const p = lireJSON(r.playlist, null); return Array.isArray(p) ? p : (r.musique_id ? [{ id: r.musique_id, titre: r.musique_titre || '', artiste: r.musique_artiste || '' }] : []); })(),
    live: { actif: actif(r.live_actif, false), lien: r.live_lien || '', texte: r.live_texte || '' },
    theme: r.theme || 'auto', theme_du_jour: themeDuJour(Date.now(), r.anniversaire || ''), anniversaire: r.anniversaire || '', fete_messages: lireJSON(r.fete_messages, {}),
    palette: PALETTES.has(r.bio_palette) ? r.bio_palette : 'auto', disposition: r.disposition === 'liens' ? 'liens' : 'infos', lien_avant: +r.lien_avant || 0,
    legal: { nom: r.legal_nom || '', email: r.legal_email || '' },
    album_ouvert: !!r.album_mdp,
    mail: { vers: r.alias_vers || '', ouvert: r.alias_ouvert !== '0', erreur: lireJSON(r.alias_erreur, null), alias, courriers },
    accueil_textes: lireJSON(r.accueil_textes, {}),
    menu: lireMenu(r.menu),
    charlize: lireCharlize(r.charlize), charlize_dates: await lireDates(env),
    site: {
      livre_actif: actif(r.livre_actif), contact_actif: actif(r.contact_actif),
      banniere_active: actif(r.banniere_active, false), banniere_texte: r.banniere_texte || '', banniere_lien: r.banniere_lien || '',
      banniere_debut: +r.banniere_debut || null, banniere_fin: +r.banniere_fin || null,
      musique_active: actif(r.musique_active, false), musique_id: r.musique_id || '', musique_titre: r.musique_titre || '', musique_artiste: r.musique_artiste || ''
    },
    etat: await signatureEtat(env),
    version: { nom: VERSION, date: env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.timestamp ? Date.parse(env.CF_VERSION_METADATA.timestamp) : null },
    outils, contacts: contacts.results, photos, cadres, stats: stats.results, stockage: !!env.FICHIERS, notifications: !!env.NTFY_TOPIC
  });
}

async function deplacer(DB, table, filtre, id, sens) {
  const { results } = await DB.prepare(`SELECT id FROM ${table} ${filtre} ORDER BY ordre, id`).all();
  const ids = results.map(r => r.id);
  const i = ids.indexOf(id), j = i + (sens < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await DB.batch(ids.map((x, k) => DB.prepare(`UPDATE ${table} SET ordre = ? WHERE id = ?`).bind(k + 1, x)));
}

async function adminEcrire(request, env) {
  const c = await request.json();
  const DB = env.DB;
  switch (c.action) {
    case 'statut':
      await ecrireReglage(env, 'statut', nettoyer(c.valeur, 120));
      break;
    case 'valider':
      await DB.prepare("UPDATE messages SET statut = 'ok' WHERE id = ?").bind(c.id).run();
      break;
    case 'supprimer':
      await DB.prepare('DELETE FROM messages WHERE id = ?').bind(c.id).run();
      break;

    // --- Liens de la bio ---
    case 'lien_ajouter':
    case 'lien_modifier': {
      const titre = nettoyer(c.titre, 60), sous = nettoyer(c.sous_titre, 80), url = urlValide(c.url);
      const icone = ICONES.has(c.icone) ? c.icone : 'lien';
      const debut = entierOuNull(c.debut), fin = entierOuNull(c.fin);
      if (!titre) return erreur('Donne un titre au lien.');
      if (!url) return erreur("L'adresse doit commencer par https:// (ou mailto: pour un e-mail).");
      if (debut && fin && fin <= debut) return erreur('La date de fin doit être après la date de début.');
      if (c.action === 'lien_ajouter') {
        const max = (await DB.prepare('SELECT MAX(ordre) AS m FROM liens').first('m')) || 0;
        await DB.prepare('INSERT INTO liens (titre, sous_titre, url, icone, ordre, debut, fin) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(titre, sous, url, icone, max + 1, debut, fin).run();
      } else {
        await DB.prepare('UPDATE liens SET titre = ?, sous_titre = ?, url = ?, icone = ?, debut = ?, fin = ? WHERE id = ?')
          .bind(titre, sous, url, icone, debut, fin, c.id).run();
      }
      break;
    }
    case 'lien_supprimer':
      await DB.prepare('DELETE FROM liens WHERE id = ?').bind(c.id).run();
      break;
    case 'lien_basculer':
      await DB.prepare('UPDATE liens SET actif = 1 - actif WHERE id = ?').bind(c.id).run();
      break;
    case 'lien_bouger':
      await deplacer(DB, 'liens', '', c.id, c.sens);
      break;

    // --- Liens courts ---
    case 'court_ajouter': {
      const code = String(c.code || '').trim().toLowerCase();
      const url = urlValide(c.url);
      if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(code)) return erreur('Le code ne peut contenir que des lettres minuscules, des chiffres et des tirets.');
      if (RESERVES.has(code)) return erreur('Ce code est déjà utilisé par le site, choisis-en un autre.');
      if (!url) return erreur("L'adresse doit commencer par https://");
      const ios = c.url_ios ? urlValide(c.url_ios) : '', android = c.url_android ? urlValide(c.url_android) : '';
      if ((c.url_ios && !ios) || (c.url_android && !android)) return erreur('Les adresses iPhone et Android doivent commencer par https://');
      const existe = await DB.prepare('SELECT 1 AS x FROM raccourcis WHERE code = ?').bind(code).first('x');
      if (existe && !c.remplacer) return erreur('Ce code existe déjà.');
      const maxC = entierOuNull(c.max_clics);
      await DB.prepare(`INSERT INTO raccourcis (code, url, clics, cree, url_ios, url_android, expire, max_clics) VALUES (?, ?, 0, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET url = excluded.url, url_ios = excluded.url_ios, url_android = excluded.url_android, expire = excluded.expire, max_clics = excluded.max_clics`)
        .bind(code, url, Date.now(), ios || null, android || null, entierOuNull(c.expire), maxC && maxC > 0 ? maxC : null).run();
      break;
    }

    // --- Transferts ---
    case 'transfert_creer': {
      const id = aleatoire(8), maxDl = entierOuNull(c.max_dl), mdp = String(c.mdp || '');
      await DB.prepare('INSERT INTO transferts (id, titre, message, mdp, expire, max_dl, notifier, cree) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, nettoyer(c.titre, 80), nettoyer(c.message, 600), mdp ? await hacher(mdp) : null, entierOuNull(c.expire), maxDl && maxDl > 0 ? maxDl : null, c.notifier ? 1 : 0, Date.now()).run();
      return json({ ok: true, id });
    }
    case 'transfert_modifier': {
      const t = await DB.prepare('SELECT vide FROM transferts WHERE id = ?').bind(String(c.id)).first();
      if (!t) return erreur('Transfert introuvable.', 404);
      if (t.vide) return erreur('Les fichiers de ce transfert ont déjà été supprimés : crée un nouveau transfert.');
      const maxDl = entierOuNull(c.max_dl);
      let mdp = undefined;
      if (c.mdp_mode === 'changer') { if (!c.mdp) return erreur('Écris le nouveau mot de passe.'); mdp = await hacher(String(c.mdp)); }
      if (c.mdp_mode === 'retirer') mdp = null;
      await DB.prepare(`UPDATE transferts SET titre = ?, message = ?, expire = ?, max_dl = ?, notifier = ?, fini = CASE WHEN ? IS NULL OR dl < ? THEN NULL ELSE fini END${mdp !== undefined ? ', mdp = ?' : ''} WHERE id = ?`)
        .bind(...[nettoyer(c.titre, 80), nettoyer(c.message, 600), entierOuNull(c.expire), maxDl && maxDl > 0 ? maxDl : null, c.notifier ? 1 : 0, maxDl && maxDl > 0 ? maxDl : null, maxDl && maxDl > 0 ? maxDl : null, ...(mdp !== undefined ? [mdp] : []), String(c.id)]).run();
      break;
    }

    // --- Demandes de fichiers ---
    case 'demande_creer': {
      const id = aleatoire(8), tid = aleatoire(8), titre = nettoyer(c.titre, 80);
      const max = Math.min(Math.max(+c.max_total || 1e9, 50e6), 5e9);
      await DB.batch([
        DB.prepare('INSERT INTO transferts (id, titre, message, cree, demande) VALUES (?, ?, ?, ?, ?)').bind(tid, titre ? 'Reçu : ' + titre : 'Fichiers reçus', '', Date.now(), id),
        DB.prepare('INSERT INTO demandes (id, titre, message, expire, max_total, transfert, cree) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, titre, nettoyer(c.message, 600), entierOuNull(c.expire), max, tid, Date.now())
      ]);
      return json({ ok: true, id });
    }
    case 'demande_fermer':
      await DB.prepare('UPDATE demandes SET ferme = ? WHERE id = ?').bind(c.ferme ? 1 : 0, String(c.id)).run();
      break;
    case 'demande_supprimer':
      await DB.prepare('UPDATE demandes SET supprime = ? WHERE id = ?').bind(Date.now(), String(c.id)).run();
      break;
    case 'demande_restaurer':
      await DB.prepare('UPDATE demandes SET supprime = NULL WHERE id = ?').bind(String(c.id)).run();
      break;
    case 'demande_effacer': {
      const d = await DB.prepare('SELECT transfert FROM demandes WHERE id = ?').bind(String(c.id)).first();
      if (d) await effacerTransfert(env, d.transfert);
      await DB.prepare('DELETE FROM demandes WHERE id = ?').bind(String(c.id)).run();
      break;
    }

    case 'transfert_supprimer':
      await DB.prepare('UPDATE transferts SET supprime = ? WHERE id = ?').bind(Date.now(), String(c.id)).run();
      break;
    case 'transfert_restaurer':
      await DB.prepare('UPDATE transferts SET supprime = NULL WHERE id = ?').bind(String(c.id)).run();
      break;
    case 'transfert_effacer':
      await effacerTransfert(env, String(c.id));
      break;

    // --- Bloc-notes ---
    case 'note_creer': {
      const texte = String(c.texte || '').replace(/\r\n/g, '\n').slice(0, 100000);
      if (!texte.trim()) return erreur('La note est vide.');
      const id = aleatoire(8), mdp = String(c.mdp || '');
      await DB.prepare('INSERT INTO notes (id, titre, texte, mdp, expire, unique_lecture, cree) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, nettoyer(c.titre, 80), texte, mdp ? await hacher(mdp) : null, entierOuNull(c.expire), c.unique ? 1 : 0, Date.now()).run();
      return json({ ok: true, id });
    }
    case 'note_supprimer':
      await DB.prepare('UPDATE notes SET supprime = ? WHERE id = ?').bind(Date.now(), String(c.id)).run();
      break;
    case 'note_restaurer':
      await DB.prepare('UPDATE notes SET supprime = NULL WHERE id = ?').bind(String(c.id)).run();
      break;
    case 'note_effacer':
      await DB.prepare('DELETE FROM notes WHERE id = ?').bind(String(c.id)).run();
      break;
    case 'court_supprimer':
      await DB.prepare('DELETE FROM raccourcis WHERE code = ?').bind(String(c.code)).run();
      break;

    // --- Adresses mail jetables ---
    case 'alias_reglages': {
      const vers = String(c.vers || '').trim().toLowerCase();
      if (vers && (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(vers) || vers.endsWith('@landrypf.com')))
        return erreur("Mets une adresse mail valide, en dehors de landrypf.com (sinon les mails tourneraient en rond).");
      await DB.batch([['alias_vers', vers], ['alias_ouvert', c.ouvert ? '1' : '0']]
        .map(([k, v]) => DB.prepare('INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur').bind(k, v)));
      break;
    }
    case 'alias_creer': {
      await assurerTables(env);
      const nom = String(c.nom || '').trim().toLowerCase();
      if (!NOM_ALIAS.test(nom)) return erreur('Le nom peut contenir des lettres sans accent, des chiffres, des points, des tirets et des _ (64 caractères au plus).');
      if (await DB.prepare('SELECT 1 FROM alias WHERE nom = ?').bind(nom).first()) return erreur('Cette adresse existe déjà.');
      const heures = Math.min(Math.max(+c.duree || 0, 0), 24 * 366);
      await DB.prepare('INSERT INTO alias (nom, note, livraison, expire, cree) VALUES (?, ?, ?, ?, ?)')
        .bind(nom, nettoyer(c.note, 60), c.livraison === 'boite' ? 'boite' : 'transfert', heures ? Date.now() + heures * 36e5 : null, Date.now()).run();
      return json({ ok: true, nom });
    }
    case 'alias_modifier': {
      await assurerTables(env);
      const a = await DB.prepare('SELECT nom FROM alias WHERE nom = ?').bind(String(c.nom || '')).first();
      if (!a) return erreur('Adresse introuvable.');
      const champs = [], valeurs = [];
      if ('actif' in c) { champs.push('actif = ?'); valeurs.push(c.actif ? 1 : 0); }
      if ('note' in c) { champs.push('note = ?'); valeurs.push(nettoyer(c.note, 60)); }
      if ('livraison' in c) { champs.push('livraison = ?'); valeurs.push(c.livraison === 'boite' ? 'boite' : 'transfert'); }
      if ('duree' in c) { const h = Math.min(Math.max(+c.duree || 0, 0), 24 * 366); champs.push('expire = ?'); valeurs.push(h ? Date.now() + h * 36e5 : null); }
      if (champs.length) await DB.prepare(`UPDATE alias SET ${champs.join(', ')} WHERE nom = ?`).bind(...valeurs, a.nom).run();
      break;
    }
    case 'alias_supprimer':
      await assurerTables(env);
      await supprimerAlias(env, String(c.nom || ''));
      break;
    case 'courrier_supprimer':
      await assurerTables(env);
      await effacerCourriers(env, [].concat(c.id || []).map(String).filter(id => /^[a-z0-9]{10}$/.test(id)));
      break;
    case 'courriers_lus':
      await assurerTables(env);
      await DB.prepare('UPDATE courriers SET lu = 1 WHERE lu = 0').run();
      break;

    // --- Prochain événement ---
    case 'evenement': {
      const titre = nettoyer(c.titre, 80), date = entierOuNull(c.date), lien = c.lien ? urlValide(c.lien) : '';
      if (c.lien && !lien) return erreur("Le lien de l'événement doit commencer par https://");
      if (titre && !date) return erreur("Indique la date de l'événement.");
      await DB.batch([
        DB.prepare("INSERT INTO reglages (cle, valeur) VALUES ('evt_titre', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur").bind(titre),
        DB.prepare("INSERT INTO reglages (cle, valeur) VALUES ('evt_date', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur").bind(titre ? String(date) : ''),
        DB.prepare("INSERT INTO reglages (cle, valeur) VALUES ('evt_lien', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur").bind(titre ? lien : '')
      ]);
      break;
    }

    // --- Messages du formulaire de contact ---
    case 'contact_lu':
      await DB.prepare('UPDATE contacts SET lu = 1 - lu WHERE id = ?').bind(c.id).run();
      break;
    case 'contact_supprimer':
      await DB.prepare('DELETE FROM contacts WHERE id = ?').bind(c.id).run();
      break;

    // --- Phrases « En ce moment » ---
    case 'statuts': {
      const liste = (Array.isArray(c.liste) ? c.liste : []).map(x => nettoyer(x, 120)).filter(Boolean).slice(0, 50);
      await DB.batch([
        DB.prepare("INSERT INTO reglages (cle, valeur) VALUES ('statuts', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur").bind(JSON.stringify(liste)),
        DB.prepare("INSERT INTO reglages (cle, valeur) VALUES ('statut', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur").bind(liste[0] || ''),
        DB.prepare("INSERT INTO reglages (cle, valeur) VALUES ('statut_hasard', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur").bind(c.hasard ? '1' : '0')
      ]);
      break;
    }

    // --- Textes de la page d'accueil ---
    case 'accueil_textes': {
      const propres = {};
      for (const [cle, max] of Object.entries(TEXTES_ACCUEIL)) {
        const v = c.textes && c.textes[cle];
        if (!v) continue;
        propres[cle] = cle === 'tour_titre' ? nettoyerTexte(v, max).replace(/\n{2,}/g, '\n') : nettoyer(v, max);
      }
      await ecrireReglage(env, 'accueil_textes', JSON.stringify(propres));
      break;
    }

    // --- Réglages du site (interrupteurs, bannière, musique) ---
    case 'reglages_site': {
      const v = (b) => (b ? '1' : '0');
      const lienBanniere = c.banniere_lien ? urlValide(c.banniere_lien) : '';
      if (c.banniere_lien && !lienBanniere) return erreur('Le lien de la bannière doit commencer par https:// ou /');
      if (c.banniere_active && !nettoyer(c.banniere_texte, 140)) return erreur('Écris le texte de la bannière.');
      const paires = [
        ['livre_actif', v(c.livre_actif)], ['contact_actif', v(c.contact_actif)],
        ['banniere_active', v(c.banniere_active)], ['banniere_texte', nettoyer(c.banniere_texte, 140)], ['banniere_lien', lienBanniere || ''],
        ['banniere_debut', String(entierOuNull(c.banniere_debut) || '')], ['banniere_fin', String(entierOuNull(c.banniere_fin) || '')],
        ['musique_active', v(c.musique_active)]
      ];
      await DB.batch(paires.map(([k, val]) => DB.prepare('INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur').bind(k, val)));
      break;
    }

    // --- Playlist du lecteur ---
    case 'playlist': {
      const pistes = (Array.isArray(c.pistes) ? c.pistes : []).slice(0, 30).map(p => ({ id: String(p.id || ''), titre: nettoyer(p.titre, 80), artiste: nettoyer(p.artiste, 80) })).filter(p => p.id);
      if (pistes.length) {
        const { results } = await DB.prepare(`SELECT id, type, mdp, expire, album FROM fichiers WHERE id IN (${pistes.map(() => '?').join(',')})`).bind(...pistes.map(p => p.id)).all();
        const ok = new Set(results.filter(f => String(f.type).startsWith('audio/') && fichierPublic(f) && !f.album).map(f => f.id));
        const refus = pistes.find(p => !ok.has(p.id));
        if (refus) return erreur('Un des morceaux est protégé, expire ou n\'est pas un fichier audio.');
      }
      await ecrireReglage(env, 'playlist', JSON.stringify(pistes));
      break;
    }

    // --- Badge « en direct » ---
    case 'live': {
      const lien = c.lien ? urlValide(c.lien) : '';
      if (c.lien && !lien) return erreur('Le lien du direct doit commencer par https://');
      await DB.batch([['live_actif', c.actif ? '1' : '0'], ['live_lien', lien || ''], ['live_texte', nettoyer(c.texte, 40)]]
        .map(([k, val]) => DB.prepare('INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur').bind(k, val)));
      break;
    }

    // --- Lien mis en avant (un seul à la fois) ---
    case 'lien_avant':
      await ecrireReglage(env, 'lien_avant', c.id ? String(+c.id || '') : '');
      break;

    // --- Disposition de la bio ---
    // --- Thème de la bio (couleurs) ---
    case 'palette':
      if (!PALETTES.has(c.valeur)) return erreur('Thème inconnu.');
      await ecrireReglage(env, 'bio_palette', c.valeur);
      break;

    // --- Fêtes : anniversaire et messages personnalisés ---
    case 'fetes': {
      const anniv = String(c.anniversaire || '');
      if (anniv && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(anniv)) return erreur("La date d'anniversaire n'a pas l'air correcte.");
      const msgs = {};
      for (const k of Object.keys(FETES_NOMS)) { const v = nettoyer((c.messages || {})[k], 60); if (v) msgs[k] = v; }
      await DB.batch([['anniversaire', anniv], ['fete_messages', JSON.stringify(msgs)]].map(([k, v]) =>
        DB.prepare('INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur').bind(k, v)));
      break;
    }

    case 'disposition':
      if (!['infos', 'liens'].includes(c.valeur)) return erreur('Disposition inconnue.');
      await ecrireReglage(env, 'disposition', c.valeur);
      break;

    // --- Thème saisonnier ---
    case 'theme':
      if (!THEMES.has(c.valeur)) return erreur('Thème inconnu.');
      await ecrireReglage(env, 'theme', c.valeur);
      break;

    // --- Mentions légales ---
    case 'legal': {
      const email = nettoyer(c.email, 120);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erreur("L'adresse e-mail n'a pas l'air correcte.");
      await DB.batch([['legal_nom', nettoyer(c.nom, 60)], ['legal_email', email]]
        .map(([k, val]) => DB.prepare('INSERT INTO reglages (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur').bind(k, val)));
      break;
    }

    // --- Blocs intégrés (Instagram, TikTok, YouTube, Spotify, SoundCloud) ---
    case 'bloc_ajouter': {
      const b = analyserBloc(c.url);
      if (!b) return erreur("Ce lien n'est pas reconnu. Colle le lien d'une publication Instagram, d'une vidéo TikTok ou YouTube, ou d'un titre Spotify ou SoundCloud.");
      const max = (await DB.prepare('SELECT MAX(ordre) AS m FROM blocs').first('m')) || 0;
      await DB.prepare('INSERT INTO blocs (url, type, ref, ordre, cree) VALUES (?, ?, ?, ?, ?)').bind(String(c.url).trim().slice(0, 400), b.type, b.ref, max + 1, Date.now()).run();
      break;
    }
    case 'bloc_basculer':
      await DB.prepare('UPDATE blocs SET actif = 1 - actif WHERE id = ?').bind(c.id).run();
      break;
    case 'bloc_supprimer':
      await DB.prepare('DELETE FROM blocs WHERE id = ?').bind(c.id).run();
      break;

    // --- Réordonner par glisser-déposer ---
    case 'ordonner': {
      const tables = { liens: ['liens', ''], blocs: ['blocs', ''], galerie: ['fichiers', ' AND galerie = 1'], album: ['fichiers', ' AND album = 1'] };
      const t = tables[c.cible];
      if (!t || !Array.isArray(c.ids)) return erreur('Ordre invalide.');
      await DB.batch(c.ids.slice(0, 500).map((id, k) => DB.prepare(`UPDATE ${t[0]} SET ordre = ? WHERE id = ?${t[1]}`).bind(k + 1, id)));
      break;
    }

    // --- Album privé ---
    case 'album_mdp': {
      if (c.fermer) { await DB.prepare("DELETE FROM reglages WHERE cle = 'album_mdp'").run(); break; }
      const mdp = String(c.mdp || '');
      if (mdp.length < 4) return erreur('Choisis un mot de passe d\'au moins 4 caractères.');
      await ecrireReglage(env, 'album_mdp', await hacher(mdp));
      break;
    }

    // --- Nettoyage manuel ---
    case 'nettoyer':
      return json({ ok: true, ...(await nettoyerExpires(env)) });

    // --- Galerie : photos à valider ---
    case 'galerie_decider': {
      const f = await DB.prepare('SELECT type FROM fichiers WHERE id = ?').bind(c.id).first();
      if (!f) return erreur('Fichier introuvable.');
      const vers = c.vers || (c.ajouter ? 'galerie' : '');
      if (vers === 'galerie' || vers === 'album') {
        if (!String(f.type).startsWith('image/')) return erreur('Seules les images peuvent aller dans la galerie ou l\'album.');
        const col = vers === 'galerie' ? 'galerie' : 'album';
        const ordre = ((await DB.prepare(`SELECT MAX(ordre) AS m FROM fichiers WHERE ${col} = 1`).first('m')) || 0) + 1;
        await DB.prepare(`UPDATE fichiers SET galerie = ?, album = ?, vu_galerie = 1, ordre = ? WHERE id = ?`).bind(vers === 'galerie' ? 1 : 0, vers === 'album' ? 1 : 0, ordre, c.id).run();
      } else {
        await DB.prepare('UPDATE fichiers SET vu_galerie = 1 WHERE id = ?').bind(c.id).run();
      }
      break;
    }

    // --- Fichiers ---
    case 'fichier_modifier': {
      const f = await DB.prepare('SELECT id, type FROM fichiers WHERE id = ?').bind(c.id).first();
      if (!f) return erreur('Fichier introuvable.');
      const champs = [], valeurs = [];
      if ('nom' in c) {
        const nom = nettoyer(c.nom, 120).replace(/[\\/]/g, '-');
        if (!nom) return erreur('Le nom ne peut pas être vide.');
        champs.push('nom = ?'); valeurs.push(nom);
      }
      if ('legende' in c) { champs.push('legende = ?'); valeurs.push(nettoyer(c.legende, 120)); }
      if ('expire' in c) { champs.push('expire = ?'); valeurs.push(entierOuNull(c.expire)); }
      if ('galerie' in c) {
        if (c.galerie && !String(f.type).startsWith('image/')) return erreur('Seules les images peuvent aller dans la galerie.');
        champs.push('galerie = ?', 'vu_galerie = 1'); valeurs.push(c.galerie ? 1 : 0);
        if (c.galerie) { champs.push('ordre = ?'); valeurs.push(((await DB.prepare('SELECT MAX(ordre) AS m FROM fichiers WHERE galerie = 1').first('m')) || 0) + 1); }
      }
      if ('album' in c) {
        if (c.album && !String(f.type).startsWith('image/')) return erreur("Seules les images peuvent aller dans l'album privé.");
        champs.push('album = ?', 'vu_galerie = 1'); valeurs.push(c.album ? 1 : 0);
        if (c.album) { champs.push('galerie = 0'); }
      }
      if ('mdp' in c) { champs.push('mdp = ?'); valeurs.push(c.mdp ? await hacher(String(c.mdp)) : null); }
      if (champs.length) await DB.prepare(`UPDATE fichiers SET ${champs.join(', ')} WHERE id = ?`).bind(...valeurs, c.id).run();
      break;
    }
    case 'fichier_bouger':
      await deplacer(DB, 'fichiers', 'WHERE galerie = 1', c.id, c.sens);
      break;
    // Fichier supprimé : il part 30 jours à la corbeille (sa fiche y est rangée telle quelle, le fichier reste dans R2).
    // Hors de la table fichiers, il disparaît aussitôt de partout : lien, galerie, album, accueil, carnet.
    case 'fichier_supprimer': {
      await assurerTables(env);
      const f = await DB.prepare('SELECT * FROM fichiers WHERE id = ?').bind(String(c.id)).first();
      if (!f) break;
      const { results: regl } = await DB.prepare("SELECT cle, valeur FROM reglages WHERE (cle LIKE 'photo:%' AND valeur = ?) OR cle = ?").bind(f.id, 'cadre:f:' + f.id).all();
      await DB.batch([
        DB.prepare('INSERT OR REPLACE INTO corbeille_fichiers (id, ligne, reglages, nom, type, taille, supprime) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(f.id, JSON.stringify(f), JSON.stringify(regl), f.nom, f.type, f.taille, Date.now()),
        DB.prepare('DELETE FROM fichiers WHERE id = ?').bind(f.id),
        DB.prepare("DELETE FROM reglages WHERE cle LIKE 'photo:%' AND valeur = ?").bind(f.id),
        DB.prepare('DELETE FROM reglages WHERE cle = ?').bind('cadre:f:' + f.id)
      ]);
      break;
    }
    case 'fichier_restaurer': {
      await assurerTables(env);
      const r = await DB.prepare('SELECT ligne, reglages FROM corbeille_fichiers WHERE id = ?').bind(String(c.id)).first();
      if (!r) return erreur('Ce fichier n\'est plus dans la corbeille.', 404);
      const f = lireJSON(r.ligne, null);
      const cols = Object.keys(f || {}).filter(k => /^[a-z_]+$/.test(k));
      if (!f || !cols.includes('id')) return erreur('Fiche du fichier illisible.');
      await DB.batch([
        DB.prepare(`INSERT OR REPLACE INTO fichiers (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...cols.map(k => f[k])),
        // Il reprend sa place sur l'accueil, sauf si une autre photo l'a prise entre-temps
        ...lireJSON(r.reglages, []).map(g => DB.prepare('INSERT OR IGNORE INTO reglages (cle, valeur) VALUES (?, ?)').bind(g.cle, g.valeur)),
        DB.prepare('DELETE FROM corbeille_fichiers WHERE id = ?').bind(f.id)
      ]);
      break;
    }
    case 'fichier_effacer': {
      await assurerTables(env);
      await effacerFichiersCorbeille(env, [String(c.id)]);
      break;
    }

    // --- Recadrage (emplacement de l'accueil ou photo de la galerie) ---
    case 'cadrage': {
      const cible = String(c.cible || '');
      if (!EMPLACEMENTS.has(cible) && !/^f:[\w-]{1,40}$/.test(cible)) return erreur('Photo inconnue.');
      if (c.effacer) { await DB.prepare('DELETE FROM reglages WHERE cle = ?').bind('cadre:' + cible).run(); break; }
      const cadre = lireCadre(JSON.stringify(c));
      if (!cadre) return erreur('Recadrage invalide.');
      if (!cible.startsWith('f:')) delete cadre.a;
      await ecrireReglage(env, 'cadre:' + cible, JSON.stringify(cadre));
      break;
    }

    // --- Photos de la page d'accueil ---
    case 'photo_accueil': {
      if (!EMPLACEMENTS.has(c.emplacement)) return erreur('Emplacement inconnu.');
      await DB.prepare('DELETE FROM reglages WHERE cle = ?').bind('cadre:' + c.emplacement).run(); // nouvelle photo : recadrage remis à zéro
      if (!c.id) { await DB.prepare('DELETE FROM reglages WHERE cle = ?').bind('photo:' + c.emplacement).run(); break; }
      const f = await DB.prepare('SELECT type, mdp, expire FROM fichiers WHERE id = ?').bind(c.id).first();
      if (!f || !String(f.type).startsWith('image/')) return erreur('Choisis une image.');
      if (!fichierPublic(f)) return erreur("Cette image est privée ou expire : elle ne peut pas aller sur l'accueil.");
      await ecrireReglage(env, 'photo:' + c.emplacement, c.id);
      break;
    }

    // --- Menu du site : ordre et pages affichées ---
    case 'menu': {
      const vus = new Set(), liste = (Array.isArray(c.liste) ? c.liste : []).filter(x => x && PAGES_MENU.includes(x.cle) && !vus.has(x.cle) && vus.add(x.cle))
        .map(x => ({ cle: x.cle, visible: x.visible !== false }));
      PAGES_MENU.forEach(k => { if (!vus.has(k)) liste.push({ cle: k, visible: true }); });
      if (!liste.some(x => x.visible)) return erreur('Garde au moins une page dans le menu.');
      await ecrireReglage(env, 'menu', JSON.stringify(liste));
      break;
    }

    // --- Site-surprise /charlize ---
    case 'charlize': {
      let conf;
      try { conf = normaliserCharlize(typeof c.config === 'string' ? JSON.parse(c.config) : c.config); }
      catch (e) { return erreur(e instanceof SyntaxError ? "La config n'est pas valide : vérifie les virgules et les guillemets." : e.message); }
      await ecrireReglage(env, 'charlize', JSON.stringify(conf));
      return json({ ok: true, config: conf });
    }
    case 'charlize_date_supprimer':
      await ecrireDates(env, (await lireDates(env)).filter(d => d.id !== c.id));
      await env.DB.prepare("DELETE FROM reglages WHERE cle = 'charlize_reponse'").run();
      break;

    // --- Carnet de plongée ---
    case 'plongee_ajouter':
    case 'plongee_modifier': {
      await assurerTables(env);
      const jour = String(c.jour || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || isNaN(Date.parse(jour))) return erreur('Choisis la date de la plongée.');
      const spot = nettoyer(c.spot, 60), ile = nettoyer(c.ile, 40);
      if (!spot) return erreur('Donne le nom du spot.');
      const lat = nombreBorne(c.lat, -90, 90), lon = nombreBorne(c.lon, -180, 180);
      const precis = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(+v) ? Math.round(+v * 1e5) / 1e5 : null);
      const especes = [...new Set((Array.isArray(c.especes) ? c.especes : []).map(String).filter(e => /^[a-z_]{2,30}$/.test(e)))].slice(0, 40);
      const photos = [...new Set((Array.isArray(c.photos) ? c.photos : []).map(String).filter(id => /^[a-z0-9]{8}$/.test(id)))].slice(0, 12);
      // Comme sur le carnet papier : océan / lagon / dérivante, et les exercices d'une plongée de formation
      const milieu = MILIEUX.filter(m => Array.isArray(c.milieu) && c.milieu.includes(m));
      const exercices = [...new Set((Array.isArray(c.exercices) ? c.exercices : []).map(String).filter(e => /^[a-z_]{2,30}$/.test(e)))].slice(0, 30);
      const valeurs = [jour, spot, ile, lat === null ? null : precis(c.lat), lon === null ? null : precis(c.lon),
        nombreBorne(c.profondeur, 0, 150), nombreBorne(c.duree, 1, 600) === null ? null : Math.round(+c.duree), nombreBorne(c.temperature, 0, 40),
        nombreBorne(c.visibilite, 0, 100) === null ? null : Math.round(+c.visibilite), JSON.stringify(especes), nettoyerTexte(c.note, 1500), JSON.stringify(photos),
        JSON.stringify(milieu), nettoyer(c.formation, 40), JSON.stringify(exercices)];
      if (c.action === 'plongee_ajouter') {
        const r = await DB.prepare(`INSERT INTO plongees (jour, spot, ile, lat, lon, profondeur, duree, temperature, visibilite, especes, note, photos, milieu, formation, exercices, cree)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(...valeurs, Date.now()).run();
        return json({ ok: true, id: r.meta.last_row_id });
      }
      await DB.prepare(`UPDATE plongees SET jour = ?, spot = ?, ile = ?, lat = ?, lon = ?, profondeur = ?, duree = ?, temperature = ?, visibilite = ?,
        especes = ?, note = ?, photos = ?, milieu = ?, formation = ?, exercices = ? WHERE id = ?`).bind(...valeurs, +c.id).run();
      break;
    }
    case 'plongee_supprimer':
      await assurerTables(env);
      await DB.prepare('DELETE FROM plongees WHERE id = ?').bind(+c.id).run();
      break;

    // --- Jeu : retirer un score (pseudo déplacé…) ---
    case 'score_supprimer':
      await assurerTables(env);
      await DB.prepare('DELETE FROM scores WHERE id = ?').bind(+c.id).run();
      break;

    default:
      return erreur('action inconnue');
  }
  return json({ ok: true });
}

// Toutes les tables de la base, y compris celles ajoutées plus tard, sauf les traces anti-spam.
// Les mots de passe (même chiffrés) ne sont jamais copiés : on note seulement « protege ».
async function donneesSauvegarde(env) {
  await assurerTables(env);
  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'limites' ORDER BY name").all();
  const donnees = {};
  for (const { name } of results) {
    if (!/^[a-z_]+$/.test(name)) continue;
    donnees[name] = (await env.DB.prepare(`SELECT * FROM ${name}`).all()).results
      .map((ligne) => { if (!('mdp' in ligne)) return ligne; const { mdp, ...reste } = ligne; return { ...reste, protege: !!mdp }; });
  }
  if (donnees.reglages) donnees.reglages = donnees.reglages.filter(r => r.cle !== 'album_mdp');
  return JSON.stringify({ site: 'landrypf.com', date: new Date().toISOString(), note: 'Les fichiers eux-mêmes (photos, sons…) restent dans le stockage R2 et ne sont pas inclus.', donnees }, null, 2);
}

async function exporter(env) {
  return new Response(await donneesSauvegarde(env), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="landry-sauvegarde-${jourTahiti()}.json"`, 'cache-control': 'no-store' }
  });
}

// Copie automatique chaque semaine dans le stockage R2 (dossier privé sauvegardes/), les 8 dernières sont gardées.
// Elle protège d'une erreur de manipulation ; le bouton « Télécharger » reste là pour garder une copie chez soi.
const DOSSIER_SAUVEGARDES = 'sauvegardes/', SAUVEGARDES_GARDEES = 8;
const nomSauvegarde = /^sauvegardes\/landry-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/;
async function listeSauvegardes(env) {
  if (!env.FICHIERS) return [];
  const { objects } = await env.FICHIERS.list({ prefix: DOSSIER_SAUVEGARDES });
  return objects.filter(o => nomSauvegarde.test(o.key))
    .map(o => ({ cle: o.key, jour: o.key.slice(-15, -5), taille: o.size }))
    .sort((a, b) => b.jour.localeCompare(a.jour));
}
async function sauvegardeAuto(env, forcer = false) {
  if (!env.FICHIERS) return null;
  const liste = await listeSauvegardes(env), jour = jourTahiti();
  const derniere = liste[0] && Date.parse(liste[0].jour + 'T12:00:00Z');
  if (!forcer && derniere && Date.now() - derniere < 6.5 * 864e5) return null;
  const cle = `${DOSSIER_SAUVEGARDES}landry-sauvegarde-${jour}.json`;
  await env.FICHIERS.put(cle, await donneesSauvegarde(env), { httpMetadata: { contentType: 'application/json; charset=utf-8' } });
  const anciennes = (await listeSauvegardes(env)).slice(SAUVEGARDES_GARDEES).map(o => o.cle);
  if (anciennes.length) await env.FICHIERS.delete(anciennes);
  return cle;
}
async function telechargerSauvegarde(request, env) {
  const cle = new URL(request.url).searchParams.get('cle') || '';
  if (!nomSauvegarde.test(cle)) return erreur('introuvable', 404);
  const o = await env.FICHIERS.get(cle);
  if (!o) return erreur('introuvable', 404);
  return new Response(o.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="${cle.slice(DOSSIER_SAUVEGARDES.length)}"`, 'cache-control': 'no-store' } });
}

/* ================= Carnet de plongée et jeu Honu ================= */

// Les deux tables se créent toutes seules au premier passage : rien à lancer à la main sur la base
let tablesPretes = false;
async function assurerTables(env) {
  if (tablesPretes) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS plongees (id INTEGER PRIMARY KEY AUTOINCREMENT, jour TEXT NOT NULL, spot TEXT NOT NULL, ile TEXT NOT NULL DEFAULT '',
      lat REAL, lon REAL, profondeur REAL, duree INTEGER, temperature REAL, visibilite INTEGER, especes TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '',
      photos TEXT NOT NULL DEFAULT '[]', cree INTEGER NOT NULL)`),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY AUTOINCREMENT, pseudo TEXT NOT NULL, score INTEGER NOT NULL, cree INTEGER NOT NULL)'),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS corbeille_fichiers (id TEXT PRIMARY KEY, ligne TEXT NOT NULL, reglages TEXT NOT NULL DEFAULT '[]', nom TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT '', taille INTEGER NOT NULL DEFAULT 0, supprime INTEGER NOT NULL)`),
    env.DB.prepare(TABLE_ALIAS),
    env.DB.prepare(TABLE_COURRIERS)
  ]);
  // Trajectoire de la partie, pour le fantôme du jeu (ajoutée après coup : la colonne peut déjà exister)
  try { await env.DB.prepare('ALTER TABLE scores ADD COLUMN trace TEXT').run(); } catch {}
  // Océan / lagon / dérivante, formation et exercices (ajoutés après coup, comme sur le carnet papier)
  for (const col of ["milieu TEXT NOT NULL DEFAULT '[]'", "formation TEXT NOT NULL DEFAULT ''", "exercices TEXT NOT NULL DEFAULT '[]'"]) {
    try { await env.DB.prepare('ALTER TABLE plongees ADD COLUMN ' + col).run(); } catch {}
  }
  tablesPretes = true;
}
// Nombre dans une plage raisonnable (sinon vide), arrondi au dixième
const nombreBorne = (v, min, max) => {
  if (v === null || v === undefined || v === '') return null;
  const n = +String(v).replace(',', '.');
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10) / 10 : null;
};

// Efface pour de bon des fichiers de la corbeille (stockage R2 + fiche)
async function effacerFichiersCorbeille(env, ids) {
  if (!ids.length) return;
  const marques = ids.map(() => '?').join(',');
  const { results } = await env.DB.prepare(`SELECT ligne FROM corbeille_fichiers WHERE id IN (${marques})`).bind(...ids).all();
  const cles = results.map(r => (lireJSON(r.ligne, {}) || {}).cle).filter(Boolean);
  if (env.FICHIERS && cles.length) await env.FICHIERS.delete(cles);
  await env.DB.prepare(`DELETE FROM corbeille_fichiers WHERE id IN (${marques})`).bind(...ids).run();
}

async function plongeesPubliques(env) {
  await assurerTables(env);
  const { results } = await env.DB.prepare('SELECT * FROM plongees ORDER BY jour DESC, id DESC').all();
  // Seulement les photos publiques (ni album privé, ni mot de passe, ni expirées)
  const ids = [...new Set(results.flatMap(p => lireJSON(p.photos, [])))].slice(0, 90);
  let parId = {};
  if (ids.length) {
    const { results: f } = await env.DB.prepare(`SELECT id, nom, type, taille, legende FROM fichiers WHERE id IN (${ids.map(() => '?').join(',')})
      AND album = 0 AND mdp IS NULL AND (expire IS NULL OR expire > ?) AND type LIKE 'image/%'`).bind(...ids, Date.now()).all();
    parId = Object.fromEntries(f.map(x => [x.id, { url: urlFichier(x), legende: x.legende || '' }]));
  }
  const plongees = results.map(p => ({
    id: p.id, jour: p.jour, spot: p.spot, ile: p.ile, lat: p.lat, lon: p.lon, profondeur: p.profondeur, duree: p.duree,
    temperature: p.temperature, visibilite: p.visibilite, especes: lireJSON(p.especes, []), note: p.note,
    milieu: lireJSON(p.milieu, []), formation: p.formation || '', exercices: lireJSON(p.exercices, []),
    photos: lireJSON(p.photos, []).map(id => parId[id]).filter(Boolean)
  }));
  return json({ plongees }, { headers: { 'cache-control': 'public, max-age=30' } });
}

async function scoresLire(env) {
  await assurerTables(env);
  const { results } = await env.DB.prepare('SELECT pseudo, score, cree FROM scores ORDER BY score DESC, cree ASC LIMIT 10').all();
  return json({ scores: results }, { headers: { 'cache-control': 'no-store' } });
}

// Trajectoire d'une partie : la position de la honu (0-255) et le score, 5 fois par seconde de jeu.
// On vérifie qu'elle colle au score annoncé, sinon on l'ignore (le score reste valable).
const PAS_TRACE = 0.2;
function traceValide(tr, score, duree) {
  if (!tr || !Array.isArray(tr.y) || !Array.isArray(tr.s)) return null;
  const { y, s } = tr, n = y.length;
  if (n < 10 || n !== s.length || n > 6000 || n * PAS_TRACE > duree / 1000 + 2) return null;
  if (s[n - 1] !== score || score > n * PAS_TRACE * 40 + 20) return null;
  for (let i = 0; i < n; i++) {
    if (!Number.isInteger(y[i]) || y[i] < 0 || y[i] > 255 || !Number.isInteger(s[i]) || s[i] < 0) return null;
    if (i && (s[i] < s[i - 1] || s[i] - s[i - 1] > 60)) return null;
  }
  return JSON.stringify({ y, s });
}

// Le fantôme : la trajectoire du meilleur score qui en a une
async function fantomeLire(env) {
  await assurerTables(env);
  const r = await env.DB.prepare('SELECT pseudo, score, trace FROM scores WHERE trace IS NOT NULL ORDER BY score DESC, cree ASC LIMIT 1').first();
  return json(r ? { pseudo: r.pseudo, score: r.score, pas: PAS_TRACE, ...lireJSON(r.trace, {}) } : {}, { headers: { 'cache-control': 'public, max-age=30' } });
}

async function scoreEcrire(request, env) {
  await assurerTables(env);
  let c = {}; try { c = await request.json(); } catch {}
  if (c.site) return json({ ok: true }); // piège à robots
  const pseudo = nettoyer(c.pseudo, 16), score = Math.round(+c.score), duree = Math.round(+c.duree);
  if (!pseudo) return erreur('Choisis un pseudo.');
  if (!Number.isFinite(score) || score < 1 || score > 100000) return erreur('Score invalide.');
  // Vraisemblance : une partie ne peut pas rapporter plus de ~40 points par seconde jouée
  if (!Number.isFinite(duree) || duree < 3000 || score > duree / 1000 * 40 + 20) return erreur('Score invalide.');
  if (await tropTot(env, 'score:' + await empreinte(request, env), 20e3)) return erreur('Attends quelques secondes avant de renvoyer un score.', 429);
  const trace = traceValide(c.trace, score, duree);
  await env.DB.prepare('INSERT INTO scores (pseudo, score, cree, trace) VALUES (?, ?, ?, ?)').bind(pseudo, score, Date.now(), trace).run();
  // On ne garde que les 200 meilleurs
  await env.DB.prepare('DELETE FROM scores WHERE id NOT IN (SELECT id FROM scores ORDER BY score DESC, cree ASC LIMIT 200)').run();
  // Les trajectoires ne servent qu'au fantôme : on ne les garde que pour le top 10
  await env.DB.prepare('UPDATE scores SET trace = NULL WHERE trace IS NOT NULL AND id NOT IN (SELECT id FROM scores ORDER BY score DESC, cree ASC LIMIT 10)').run();
  const rang = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE score > ?').bind(score).first('n');
  return json({ ok: true, rang: (rang || 0) + 1 });
}

/* ================= Page d'accueil personnalisée ================= */

async function pageAccueil(request, env) {
  const reponse = await env.ASSETS.fetch(request);
  if (!reponse.ok || !(reponse.headers.get('content-type') || '').includes('text/html')) return reponse;
  let textes = {};
  try { textes = lireJSON(await reglage(env, 'accueil_textes'), {}); } catch {}
  if (!Object.keys(textes).length) return reponse;
  const h = new Headers(reponse.headers);
  h.delete('etag'); h.set('cache-control', 'no-cache');
  return new HTMLRewriter().on('[data-txt]', {
    element(el) {
      const cle = el.getAttribute('data-txt'), v = textes[cle];
      if (!v) return;
      // **mot** → mot en couleur (en gras ailleurs)
      const riche = (t) => echappe(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      if (cle === 'tour_titre') el.setInnerContent(String(v).split(/\n+/).map(riche).join('<br>'), { html: true });
      else el.setInnerContent(riche(String(v)), { html: true });
    }
  }).transform(new Response(reponse.body, { status: reponse.status, headers: h }));
}

/* ================= Aiguillage ================= */

/* ================= Adresses mail jetables ================= */
// Un mail envoyé à une adresse @landrypf.com qui n'a pas sa propre règle dans Cloudflare arrive ici
// (règle « catch-all » → ce Worker). Chaque adresse jetable choisit où vont ses mails :
//   - « transfert » : vers la boîte mail habituelle de Landry (adresse vérifiée dans Cloudflare) ;
//   - « boite »     : rangés dans la boîte de réception de l'admin, sans passer par sa messagerie.
// Une adresse peut s'autodétruire (1 h, 24 h…) : ensuite ses mails sont refusés, et elle disparaît 7 jours plus tard.
const TABLE_ALIAS = `CREATE TABLE IF NOT EXISTS alias (nom TEXT PRIMARY KEY, note TEXT NOT NULL DEFAULT '', actif INTEGER NOT NULL DEFAULT 1,
  livraison TEXT NOT NULL DEFAULT 'transfert', expire INTEGER, auto INTEGER NOT NULL DEFAULT 0, cree INTEGER NOT NULL,
  recus INTEGER NOT NULL DEFAULT 0, bloques INTEGER NOT NULL DEFAULT 0, dernier INTEGER)`;
const TABLE_COURRIERS = `CREATE TABLE IF NOT EXISTS courriers (id TEXT PRIMARY KEY, alias TEXT NOT NULL, de TEXT NOT NULL DEFAULT '',
  sujet TEXT NOT NULL DEFAULT '', extrait TEXT NOT NULL DEFAULT '', taille INTEGER NOT NULL DEFAULT 0, pieces INTEGER NOT NULL DEFAULT 0,
  recu INTEGER NOT NULL, lu INTEGER NOT NULL DEFAULT 0)`;
const NOM_ALIAS = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/;
const COURRIERS_MAX = 500, COURRIERS_JOURS = 30, ALIAS_MAX = 1000, ALIAS_INVENTES_PAR_JOUR = 20;

async function reglagesMail(env) {
  const { results } = await env.DB.prepare("SELECT cle, valeur FROM reglages WHERE cle IN ('alias_vers', 'alias_ouvert')").all();
  const r = Object.fromEntries(results.map(x => [x.cle, x.valeur]));
  return { vers: r.alias_vers || '', ouvert: r.alias_ouvert !== '0' };
}

async function recevoirMail(message, env) {
  await assurerTables(env);
  const [local = '', domaine = 'landrypf.com'] = String(message.to || '').toLowerCase().split('@');
  const nom = local.split('+')[0], now = Date.now();
  const { vers, ouvert } = await reglagesMail(env);
  let a = NOM_ALIAS.test(nom) ? await env.DB.prepare('SELECT * FROM alias WHERE nom = ?').bind(nom).first() : null;
  if (!a) {
    // Adresse inventée sur le moment (ex. boutique@landrypf.com donnée au comptoir) : acceptée et ajoutée à la liste,
    // si c'est permis dans l'admin, avec un plafond pour qu'un spammeur ne remplisse pas la liste.
    const compte = ouvert && NOM_ALIAS.test(nom)
      && await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(auto = 1 AND cree > ?), 0) AS jour FROM alias').bind(now - 864e5).first();
    if (!compte || compte.n >= ALIAS_MAX || compte.jour >= ALIAS_INVENTES_PAR_JOUR) { message.setReject('Adresse inconnue'); return; }
    await env.DB.prepare("INSERT OR IGNORE INTO alias (nom, actif, livraison, auto, cree) VALUES (?, 1, 'transfert', 1, ?)").bind(nom, now).run();
    a = { nom, actif: 1, livraison: 'transfert', expire: null };
  }
  if (!a.actif || (a.expire && a.expire <= now)) {
    await env.DB.prepare('UPDATE alias SET bloques = bloques + 1 WHERE nom = ?').bind(a.nom).run();
    message.setReject("Cette adresse n'existe plus");
    return;
  }
  const adresse = `${a.nom}@${domaine}`;
  try {
    if (a.livraison === 'boite') await rangerCourrier(message, env, a.nom);
    else {
      if (!vers) throw new Error("aucune adresse de transfert n'est réglée dans l'admin");
      await message.forward(vers, new Headers({ 'X-Landry-Alias': adresse }));
    }
  } catch (e) {
    // Gardé pour l'admin ; l'erreur remonte, donc le serveur de l'expéditeur réessaiera plus tard (rien n'est perdu)
    await ecrireReglage(env, 'alias_erreur', JSON.stringify({ quand: now, adresse, livraison: a.livraison, message: String((e && e.message) || e).slice(0, 200) }));
    throw e;
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE alias SET recus = recus + 1, dernier = ? WHERE nom = ?').bind(now, a.nom),
    // L'alerte ne s'efface qu'après une livraison réussie du même type : un mail rangé dans la boîte ne prouve pas que le transfert remarche
    env.DB.prepare("DELETE FROM reglages WHERE cle = 'alias_erreur' AND COALESCE(json_extract(valeur, '$.livraison'), 'transfert') = ?").bind(a.livraison)
  ]);
}

// Boîte de réception de l'admin : le mail complet (.eml) et son contenu lisible dans le stockage, le résumé dans la base
async function rangerCourrier(message, env, nom) {
  const brut = new Uint8Array(await new Response(message.raw).arrayBuffer());
  const m = lireMail(brut), id = aleatoire(10);
  const extrait = (m.texte || texteDeHtml(m.html)).replace(/\s+/g, ' ').trim().slice(0, 160);
  await env.FICHIERS.put(`courriers/${id}.eml`, brut, { httpMetadata: { contentType: 'message/rfc822' } });
  await env.FICHIERS.put(`courriers/${id}.json`, JSON.stringify({ texte: m.texte.slice(0, 300000), html: m.html.slice(0, 1500000), pieces: m.pieces }),
    { httpMetadata: { contentType: 'application/json; charset=utf-8' } });
  await env.DB.prepare('INSERT INTO courriers (id, alias, de, sujet, extrait, taille, pieces, recu) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, nom, (m.de || message.from || '').slice(0, 300), m.sujet.slice(0, 300), extrait, brut.length, m.pieces.length, Date.now()).run();
  const { results: enTrop } = await env.DB.prepare('SELECT id FROM courriers ORDER BY recu DESC LIMIT -1 OFFSET ?').bind(COURRIERS_MAX).all();
  if (enTrop.length) await effacerCourriers(env, enTrop.map(c => c.id));
}

async function effacerCourriers(env, ids) {
  for (let i = 0; i < ids.length; i += 50) {
    const lot = ids.slice(i, i + 50);
    if (env.FICHIERS) await env.FICHIERS.delete(lot.flatMap(id => [`courriers/${id}.eml`, `courriers/${id}.json`]));
    await env.DB.prepare(`DELETE FROM courriers WHERE id IN (${lot.map(() => '?').join(',')})`).bind(...lot).run();
  }
}

async function supprimerAlias(env, nom) {
  const { results } = await env.DB.prepare('SELECT id FROM courriers WHERE alias = ?').bind(nom).all();
  if (results.length) await effacerCourriers(env, results.map(c => c.id));
  await env.DB.prepare('DELETE FROM alias WHERE nom = ?').bind(nom).run();
}

// Chaque nuit : les adresses autodétruites depuis 7 jours partent avec leurs mails, et les mails de plus de 30 jours aussi
async function nettoyerMails(env) {
  await assurerTables(env);
  const now = Date.now();
  const { results: finies } = await env.DB.prepare('SELECT nom FROM alias WHERE expire IS NOT NULL AND expire <= ?').bind(now - 7 * 864e5).all();
  for (const { nom } of finies) await supprimerAlias(env, nom);
  const { results: vieux } = await env.DB.prepare('SELECT id FROM courriers WHERE recu <= ?').bind(now - COURRIERS_JOURS * 864e5).all();
  if (vieux.length) await effacerCourriers(env, vieux.map(c => c.id));
}

async function lireCourrier(request, env, brut) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[a-z0-9]{10}$/.test(id)) return erreur('introuvable', 404);
  const c = await env.DB.prepare('SELECT lu FROM courriers WHERE id = ?').bind(id).first();
  const o = c && env.FICHIERS && await env.FICHIERS.get(`courriers/${id}.${brut ? 'eml' : 'json'}`);
  if (!o) return erreur('introuvable', 404);
  if (brut) return new Response(o.body, { headers: { 'content-type': 'message/rfc822', 'content-disposition': `attachment; filename="mail-${id}.eml"`, 'cache-control': 'no-store' } });
  if (!c.lu) await env.DB.prepare('UPDATE courriers SET lu = 1 WHERE id = ?').bind(id).run();
  return new Response(o.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

// --- Petit lecteur de mails (format MIME) : en-têtes, parties multiples, base64 / quoted-printable, jeux de caractères.
// On ne lit que les 3 premiers Mo : le texte d'un mail y tient largement, et le mail complet reste téléchargeable.
function binaire(octets) {
  let t = '';
  for (let i = 0; i < octets.length; i += 32768) t += String.fromCharCode.apply(null, octets.subarray(i, i + 32768));
  return t;
}
const versOctets = (t) => { const o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i) & 255; return o; };
function decoderTexte(bin, charset) {
  const cs = String(charset || 'utf-8').trim().toLowerCase();
  try { return new TextDecoder(cs).decode(versOctets(bin)); } catch { return new TextDecoder('utf-8').decode(versOctets(bin)); }
}
// « =?UTF-8?B?...?= » et « =?iso-8859-1?Q?...?= » dans les en-têtes (sujet, expéditeur, nom des pièces jointes)
const motsEncodes = (t) => t.replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=(?:\s+(?==\?))?/gi, (tout, cs, enc, txt) => {
  let bin;
  if (enc.toLowerCase() === 'b') { try { bin = atob(txt.replace(/[^A-Za-z0-9+/]/g, '')); } catch { return tout; } }
  else bin = txt.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16)));
  return decoderTexte(bin, cs.split('*')[0]);
});
const valeurEntete = (bin) => motsEncodes(decoderTexte(bin || '', 'utf-8')).trim();
function lireEntetes(bloc) {
  const h = {};
  for (const ligne of bloc.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = ligne.indexOf(':'); if (i < 1) continue;
    const k = ligne.slice(0, i).trim().toLowerCase();
    if (!(k in h)) h[k] = ligne.slice(i + 1).trim();
  }
  return h;
}
function parametres(v) {
  const p = { valeur: String(v || '').split(';')[0].trim().toLowerCase() };
  for (const m of String(v || '').matchAll(/;\s*([\w*.-]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;]*)/g)) {
    let k = m[1].toLowerCase(), val = m[2].trim().replace(/^"|"$/g, '');
    // Nom de fichier encodé (RFC 2231) : on remet les octets, décodés ensuite comme le reste des en-têtes
    if (k.endsWith('*')) { k = k.replace(/\*\d*\*?$/, ''); val = val.replace(/^[^']*'[^']*'/, '').replace(/%([0-9a-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))); }
    if (!(k in p)) p[k] = val;
  }
  return p;
}
function corpsDecode(bin, encodage) {
  const e = String(encodage || '').trim().toLowerCase();
  if (e === 'base64') {
    let b = bin.replace(/[^A-Za-z0-9+/]/g, '');
    if (b.length % 4 === 1) b = b.slice(0, -1);
    try { return atob(b + '='.repeat((4 - b.length % 4) % 4)); } catch { return ''; }
  }
  if (e === 'quoted-printable') return bin.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16)));
  return bin;
}
function lirePartie(bin, res, profondeur) {
  const sep = bin.search(/\r?\n\r?\n/);
  const entetes = lireEntetes(sep < 0 ? bin : bin.slice(0, sep));
  const corps = sep < 0 ? '' : bin.slice(sep).replace(/^\r?\n\r?\n/, '');
  const ct = parametres(entetes['content-type'] || 'text/plain'), cd = parametres(entetes['content-disposition'] || '');
  const enc = entetes['content-transfer-encoding'];
  if (ct.valeur.startsWith('multipart/') && ct.boundary && profondeur < 6) {
    for (const morceau of corps.split('--' + ct.boundary).slice(1)) {
      if (morceau.startsWith('--')) break;
      lirePartie(morceau.replace(/^[^\n]*\n/, '').replace(/\r?\n$/, ''), res, profondeur + 1);
    }
    return entetes;
  }
  const nomFichier = cd.filename || ct.name;
  if (cd.valeur === 'attachment' || (nomFichier && !ct.valeur.startsWith('text/'))) {
    const taille = String(enc || '').toLowerCase() === 'base64' ? Math.round(corps.replace(/\s/g, '').length * 0.75) : corps.length;
    res.pieces.push({ nom: valeurEntete(nomFichier || 'pièce jointe').slice(0, 200), type: ct.valeur, taille });
  } else if (ct.valeur === 'text/plain' && !res.texte) res.texte = decoderTexte(corpsDecode(corps, enc), ct.charset);
  else if (ct.valeur === 'text/html' && !res.html) res.html = decoderTexte(corpsDecode(corps, enc), ct.charset);
  else if (ct.valeur === 'message/rfc822' && profondeur < 6) lirePartie(corps, res, profondeur + 1);
  return entetes;
}
function lireMail(octets) {
  const res = { texte: '', html: '', pieces: [] };
  const e = lirePartie(binaire(octets.subarray(0, 3e6)), res, 0);
  return { ...res, sujet: valeurEntete(e.subject), de: valeurEntete(e.from) };
}
const texteDeHtml = (h) => String(h || '')
  .replace(/<(style|script|head|title)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#0*39;|&apos;/gi, "'")
  .replace(/&#(\d+);/g, (x, n) => (+n > 0 && +n < 0x110000 ? String.fromCodePoint(+n) : ' ')).replace(/&amp;/gi, '&');

// En-têtes de sécurité : HTTPS obligatoire, pas d'affichage du site dans un cadre ailleurs (clic piégé),
// pas de devinette du type de fichier. Les fichiers du dossier public reçoivent les mêmes via public/_headers.
const SECURITE = {
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "frame-ancestors 'self'",
  'referrer-policy': 'strict-origin-when-cross-origin'
};
function securiser(reponse) {
  if (!reponse || reponse.status === 101 || reponse.webSocket) return reponse;
  const r = new Response(reponse.body, reponse);
  for (const [k, v] of Object.entries(SECURITE)) if (!r.headers.has(k)) r.headers.set(k, v);
  return r;
}

export default {
  async fetch(request, env, ctx) {
    return securiser(await repondre(request, env, ctx));
  },

  // Chaque nuit : suppression des fichiers expirés et des vieilles traces anti-spam,
  // et une fois par semaine une copie de la base dans le stockage
  async scheduled(event, env, ctx) {
    ctx.waitUntil(nettoyerExpires(env));
    ctx.waitUntil(sauvegardeAuto(env).catch((e) => console.error('sauvegarde', e)));
    ctx.waitUntil(nettoyerMails(env).catch((e) => console.error('mails', e)));
  },

  // Mails reçus sur une adresse @landrypf.com sans règle à elle dans Cloudflare : les adresses jetables
  async email(message, env, ctx) {
    await recevoirMail(message, env);
  }
};

async function repondre(request, env, ctx) {
    const { pathname, origin } = new URL(request.url);
    const m = request.method;
    try {
      if (pathname.startsWith('/api/')) {
        if (pathname === '/api/infos' && m === 'GET') return await infos(env);
        if (pathname === '/api/mauruuru' && m === 'POST') return await mauruuru(request, env, ctx);
        if (pathname === '/api/livredor' && m === 'GET') return await livreLire(env);
        if (pathname === '/api/livredor' && m === 'POST') return await livreEcrire(request, env, ctx);
        if (pathname === '/api/contact' && m === 'POST') return await contact(request, env, ctx);
        if (pathname === '/api/livredor/reagir' && m === 'POST') return await reagir(request, env);
        if (pathname === '/api/charlize' && m === 'GET') return await charlizeContenu(request, env);
        if (pathname === '/api/charlize/code' && m === 'POST') return await charlizeCode(request, env, ctx);
        if (pathname === '/api/charlize/reponse' && m === 'POST') return await charlizeReponse(request, env, ctx);
        if (pathname === '/api/charlize/supprimer' && m === 'POST') return await charlizeDateSupprimer(request, env);
        if (pathname === '/api/charlize/agenda.ics' && m === 'GET') return await charlizeAgenda(request, env);
        if (pathname === '/api/album' && m === 'GET') return await albumListe(request, env);
        if (pathname === '/api/album' && m === 'POST') return await albumConnexion(request, env);
        if (pathname === '/api/album/sortie' && m === 'POST') return json({ ok: true }, { headers: { 'set-cookie': cookieAlbum('', 0) } });
        if (pathname === '/api/liens' && m === 'GET') return await liensBio(env);
        if (pathname === '/api/vue' && m === 'POST') return await vue(request, env);
        if (pathname === '/api/galerie' && m === 'GET') return await galerie(env);
        if (pathname === '/api/photos-accueil' && m === 'GET') return await photosAccueil(env);
        if (pathname === '/api/plongees' && m === 'GET') return await plongeesPubliques(env);
        if (pathname === '/api/scores' && m === 'GET') return await scoresLire(env);
        if (pathname === '/api/scores/fantome' && m === 'GET') return await fantomeLire(env);
        if (pathname === '/api/scores' && m === 'POST') return await scoreEcrire(request, env);
        if (pathname === '/api/admin' || pathname === '/api/fichiers' || pathname.startsWith('/api/admin/')) {
          const refus = await gardeAdmin(request, env, ctx); if (refus) return refus;
          // Première connexion réussie sur cet appareil : il devient « de confiance »
          if (pathname === '/api/admin' && m === 'GET' && !(await appareilDeConfiance(request, env))) {
            const r = await adminLire(env), h = new Headers(r.headers); h.append('set-cookie', await cookieAppareil(env));
            return new Response(r.body, { status: r.status, headers: h });
          }
          if (pathname === '/api/admin/export' && m === 'GET') return await exporter(env);
          if (pathname === '/api/admin/sauvegardes' && m === 'GET') return json({ sauvegardes: await listeSauvegardes(env) }, { headers: { 'cache-control': 'no-store' } });
          if (pathname === '/api/admin/sauvegardes' && m === 'POST') { await sauvegardeAuto(env, true); return json({ ok: true, sauvegardes: await listeSauvegardes(env) }); }
          if (pathname === '/api/admin/sauvegarde' && m === 'GET') return await telechargerSauvegarde(request, env);
          if (pathname === '/api/admin/courrier' && m === 'GET') return await lireCourrier(request, env, false);
          if (pathname === '/api/admin/courrier.eml' && m === 'GET') return await lireCourrier(request, env, true);
          // L'admin peut voir les photos de l'album dans son interface
          if (pathname === '/api/admin/album' && m === 'POST') return json({ ok: true }, { headers: { 'set-cookie': cookieAlbum(await jetonAlbum(env, (await reglage(env, 'album_mdp')) || 'admin', 864e5), 86400) } });
          if (pathname === '/api/fichiers' && m === 'PUT') return await envoyerFichier(request, env);
          const envoiT = pathname.match(/^\/api\/admin\/transfert\/([a-z0-9]{8})(?:\/(.+))?$/);
          if (envoiT && !envoiT[2] && m === 'PUT') return await envoyerTransfert(request, env, envoiT[1]);
          if (envoiT && envoiT[2]) return await routeEnvoi(request, env, envoiT[1], envoiT[2]);
          if (pathname === '/api/admin' && m === 'GET') return await adminLire(env);
          if (pathname === '/api/admin/maj' && m === 'GET') return await misesAJour(env, new URL(request.url).searchParams.has('frais'));
          if (pathname === '/api/admin/etat' && m === 'GET') return json({ etat: await signatureEtat(env) }, { headers: { 'cache-control': 'no-store' } });
          if (pathname === '/api/admin' && m === 'POST') return await adminEcrire(request, env);
        }
        return erreur('introuvable', 404);
      }

      if ((pathname === '/' || pathname === '/index.html') && (m === 'GET' || m === 'HEAD')) return await pageAccueil(request, env);
      // L'ancienne adresse /bio renvoie vers /liens (liens déjà partagés, QR codes imprimés…). 1 jour de cache seulement, pour pouvoir revenir en arrière.
      if (/^\/bio(\.html)?\/?$/.test(pathname)) { const u = new URL(request.url); u.pathname = '/liens'; return new Response(null, { status: 301, headers: { location: u.toString(), 'cache-control': 'public, max-age=86400' } }); }
      // Partage depuis le téléphone sans l'admin installée : on renvoie simplement vers l'admin
      if (pathname === '/admin/partage' && m === 'POST') return Response.redirect(new URL('/admin#outils/transferts', request.url).toString(), 303);

      // Fichier : /f/abc12345/nom.jpg
      const fichier = pathname.match(/^\/f\/([a-z0-9]{8})(?:\/.*)?$/);
      if (fichier && ['GET', 'HEAD', 'POST'].includes(m)) return await servirFichier(request, env, ctx, fichier[1]);

      // Transferts : /t/abc12345, /t/abc12345/f/xyz, /t/abc12345/zip
      const tr = pathname.match(/^\/t\/([a-z0-9]{8})(?:\/(zip|([fav])\/([a-z0-9]{8})))?\/?$/);
      if (tr) {
        if (tr[2] === 'zip' && m === 'GET') return await zipTransfert(request, env, ctx, tr[1]);
        if (tr[3] === 'f' && m === 'GET') return await telechargerTransfert(request, env, ctx, tr[1], tr[4]);
        if ((tr[3] === 'a' || tr[3] === 'v') && ['GET', 'HEAD'].includes(m)) return await voirTransfert(request, env, tr[1], tr[4], tr[3] === 'a');
        if (!tr[2] && ['GET', 'HEAD', 'POST'].includes(m)) return await pageTransfert(request, env, tr[1]);
      }
      // Demandes de fichiers : /d/abc12345 (page) et /d/abc12345/fichier… (envoi en morceaux)
      const dm = pathname.match(/^\/d\/([a-z0-9]{8})(?:\/(.+))?$/);
      if (dm) return dm[2] ? await routeDemande(request, env, ctx, dm[1], dm[2]) : await pageDemande(request, env, dm[1]);
      // Bloc-notes : /n/abc12345
      const nt = pathname.match(/^\/n\/([a-z0-9]{8})\/?$/);
      if (nt && ['GET', 'HEAD', 'POST'].includes(m)) return await pageNote(request, env, nt[1]);

      // Lien de la bio : /l/3
      const bio = pathname.match(/^\/l\/(\d+)\/?$/);
      if (bio) { const r = await ouvrirLienBio(+bio[1], env, ctx, origin); if (r) return r; }

      // Lien court : /insta, /promo, /go/insta…
      const court = pathname.match(/^\/(?:go\/)?([a-z0-9][a-z0-9-]{0,39})\/?$/i);
      if (court && (m === 'GET' || m === 'HEAD')) {
        const r = await ouvrirLienCourt(court[1].toLowerCase(), env, ctx, origin, request);
        if (r) return r;
      }
    } catch (err) {
      console.error(err);
      return erreur('serveur', 500);
    }
    if (pathname === '/sitemap.xml') return planDuSite(env);
    if (pathname === '/robots.txt') return new Response(ROBOTS, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
    const reponse = await env.ASSETS.fetch(request);
    // Page introuvable : la jolie page 404 (avec le bon code pour Google)
    if (reponse.status === 404 && (m === 'GET' || m === 'HEAD')) {
      const page = await env.ASSETS.fetch(new Request(new URL('/404', request.url)));
      return new Response(page.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    return reponse;
}
