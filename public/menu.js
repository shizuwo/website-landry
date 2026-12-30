/* Menu "Tire-moi" : un bout de tissu tifaifai qui pend en haut de l'écran et se déroule. */
(() => {
  const T = {
    fr: { menu: 'Menu', fermer: 'Fermer', accueil: 'Accueil', galerie: 'Galerie', album: 'Album', liens: 'Mes liens', plongee: 'Plongée', jeu: 'Jeu Honu', prive: 'privé' },
    en: { menu: 'Menu', fermer: 'Close', accueil: 'Home', galerie: 'Gallery', album: 'Album', liens: 'My links', plongee: 'Diving', jeu: 'Honu game', prive: 'private' },
    ty: { menu: 'Menu', fermer: 'Opani', accueil: 'Fare', galerie: 'Galerie', album: 'Album', liens: 'Mes liens', plongee: 'Plongée', jeu: 'Jeu Honu', prive: 'privé' }
  };
  const pages = [
    { cle: 'accueil', href: '/' },
    { cle: 'galerie', href: '/galerie' },
    { cle: 'plongee', href: '/plongee' },
    { cle: 'jeu', href: '/jeu' },
    { cle: 'album', href: '/album' },
    { cle: 'liens', href: '/liens' }
  ];
  const ici = /liens|bio/.test(location.pathname) ? 'liens' : /plongee/.test(location.pathname) ? 'plongee' : /jeu/.test(location.pathname) ? 'jeu' : /galerie/.test(location.pathname) ? 'galerie' : /album/.test(location.pathname) ? 'album' : /^\/(index(\.html)?)?$/.test(location.pathname) ? 'accueil' : '';

  const css = `
  .tire{position:fixed;top:0;right:max(14px,3vw);z-index:100;font:600 15px/1.2 "Instrument Sans",system-ui,sans-serif;filter:drop-shadow(0 6px 10px rgba(0,0,0,.22));transition:transform .45s cubic-bezier(.3,1.2,.5,1)}
  /* En descendant, le tissu remonte et ne laisse dépasser que son bord dentelé ; il redescend dès qu'on remonte */
  .tire.range:not(.ouvert):not(:focus-within){transform:translateY(calc(-100% + 16px))}
  .tire.range:not(.ouvert):not(:focus-within):hover{transform:none}
  .tire-tissu{position:relative;width:118px;background:var(--menu-fond,#fff);color:var(--menu-texte,#B3212E);padding:12px 0 22px;transform-origin:50% 0;
    -webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/16px 100%;
            mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/16px 100%}
  .tire-tissu::before{content:"";position:absolute;inset:6px 7px 18px;border:2px dashed currentColor;opacity:.35;border-radius:4px;pointer-events:none}
  .tire-liste{list-style:none;margin:0;padding:0 12px;display:grid;gap:2px;max-height:0;overflow:hidden;transition:max-height .55s cubic-bezier(.3,1.25,.5,1),padding .3s}
  .tire.ouvert .tire-liste{max-height:380px;padding-top:8px;padding-bottom:8px}
  .tire-liste a{display:flex;align-items:center;justify-content:center;min-height:44px;padding:6px;color:inherit;text-decoration:none;border-radius:8px;text-align:center}
  .tire-liste a:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
  .tire-liste a[aria-current]{background:color-mix(in srgb,currentColor 16%,transparent)}
  .tire-liste a:focus-visible,.tire button:focus-visible{outline:3px solid currentColor;outline-offset:-4px}
  .tire button{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:100%;min-height:48px;cursor:pointer;border-radius:8px}
  .tire .fleche{width:14px;height:14px;transition:transform .35s}
  .tire-liste .cadenas{width:13px;height:13px;margin-left:5px;flex:none;opacity:.75}
  @media (max-width:640px){.tire{font-size:14px}.tire-tissu{width:100px;padding:9px 0 19px}.tire button{min-height:44px}.tire-liste{padding-left:8px;padding-right:8px}}
  .tire.ouvert .fleche{transform:rotate(180deg)}
  @keyframes tire-balance{0%{transform:rotate(0)}30%{transform:rotate(5deg)}60%{transform:rotate(-3deg)}85%{transform:rotate(1deg)}100%{transform:rotate(0)}}
  .tire.bouge .tire-tissu{animation:tire-balance .8s ease}
  @media (prefers-reduced-motion:reduce){.tire,.tire-liste,.tire .fleche{transition:none}.tire.bouge .tire-tissu{animation:none}}
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const nav = document.createElement('nav');
  nav.className = 'tire';
  nav.setAttribute('aria-label', 'Menu');
  nav.innerHTML = `
    <div class="tire-tissu">
      <ul class="tire-liste" id="tire-liste">
        ${pages.map(p => `<li><a href="${p.href}" data-cle="${p.cle}"${p.cle === ici ? ' aria-current="page"' : ''}></a></li>`).join('')}
      </ul>
      <button type="button" aria-expanded="false" aria-controls="tire-liste">
        <span class="tire-label"></span>
        <svg class="fleche" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
    </div>`;
  document.body.appendChild(nav);

  const bouton = nav.querySelector('button');
  const liens = nav.querySelectorAll('.tire-liste a');
  const balance = () => { nav.classList.remove('bouge'); void nav.offsetWidth; nav.classList.add('bouge'); };
  let texte = T.fr;
  const majLabel = () => { nav.querySelector('.tire-label').textContent = nav.classList.contains('ouvert') ? texte.fermer : texte.menu; };
  const ouvrir = (oui) => {
    nav.classList.toggle('ouvert', oui);
    if (oui) nav.classList.remove('range');
    document.documentElement.classList.toggle('menu-ouvert', oui);   // les pages peuvent s'écarter du menu ouvert (ligne du va'a)
    bouton.setAttribute('aria-expanded', String(oui));
    liens.forEach(a => a.tabIndex = oui ? 0 : -1);
    majLabel();
    balance();
  };

  // Le tissu se range quand on descend (on regarde la page) et revient dès qu'on remonte
  let dernierY = scrollY, cumul = 0;
  addEventListener('scroll', () => {
    const y = scrollY, d = y - dernierY; dernierY = y;
    if (nav.classList.contains('ouvert')) return;
    cumul = (Math.sign(d) === Math.sign(cumul)) ? cumul + d : d;   // on additionne les petits mouvements dans le même sens
    if (y < 80 || cumul < -24) nav.classList.remove('range');
    else if (cumul > 48) nav.classList.add('range');
  }, { passive: true });
  // Au doigt, toucher le bord qui dépasse fait redescendre le menu
  nav.addEventListener('click', () => { if (nav.classList.contains('range')) { nav.classList.remove('range'); cumul = 0; } }, true);
  liens.forEach(a => a.tabIndex = -1);
  bouton.addEventListener('click', () => ouvrir(!nav.classList.contains('ouvert')));
  document.addEventListener('click', e => { if (!nav.contains(e.target) && nav.classList.contains('ouvert')) ouvrir(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('ouvert')) { ouvrir(false); bouton.focus(); } });

  // Petit balancement pour se faire remarquer, une fois
  setTimeout(balance, 3800);

  // Cadenas de l'album privé (Lucide, licence ISC)
  const CADENAS = '<svg class="cadenas" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
  const langue = (l) => {
    texte = T[l] || T.fr;
    majLabel();
    liens.forEach(a => {
      a.textContent = texte[a.dataset.cle];
      if (a.dataset.cle === 'album') { a.insertAdjacentHTML('beforeend', CADENAS); a.setAttribute('aria-label', `${texte.album} (${texte.prive})`); }
    });
  };
  langue(document.documentElement.lang || 'fr');
  window.menuLangue = langue;

  // Ordre et pages affichées, choisis dans l'admin (gardés en cache pour ne pas voir le menu bouger au chargement)
  const ul = nav.querySelector('.tire-liste');
  const ordonner = (menu) => {
    if (!Array.isArray(menu) || !menu.some(m => m.visible)) return;
    menu.forEach(m => {
      const li = ul.querySelector(`a[data-cle="${m.cle}"]`)?.parentElement;
      if (li) { ul.appendChild(li); li.hidden = !m.visible; }
    });
  };
  try { ordonner(JSON.parse(localStorage.getItem('menu-ordre'))); } catch {}

  /* Bannière d'annonce (réglée depuis l'admin) */
  // Un mégaphone toujours présent en bas à droite ; le message s'ouvre dans une bulle juste au-dessus.
  // La bulle s'ouvre seule une fois, puis se range quand on descend (ou après quelques secondes). La croix la range aussi :
  // le mégaphone ne disparaît jamais, on peut donc toujours relire l'annonce.
  const cssB = `
  .banniere{position:fixed;right:max(14px,env(safe-area-inset-right));bottom:calc(env(safe-area-inset-bottom) + 14px);z-index:95;display:grid;justify-items:end;gap:14px;pointer-events:none;
    font:600 16px/1.35 "Instrument Sans",system-ui,sans-serif;color:#B3212E}
  .banniere .bulle{position:relative;display:flex;align-items:center;gap:2px;max-width:min(360px,calc(100vw - 28px));padding:6px 6px 6px 18px;background:#FFFDF8;border-radius:16px;
    box-shadow:0 12px 32px rgba(10,25,30,.26);transform-origin:calc(100% - 26px) calc(100% + 14px);transform:translateY(8px) scale(.94);opacity:0;visibility:hidden;
    transition:transform .32s cubic-bezier(.16,1,.3,1),opacity .2s,visibility .32s}
  .banniere .bulle::after{content:"";position:absolute;right:19px;bottom:-6px;width:14px;height:14px;background:inherit;border-radius:0 0 4px 0;transform:rotate(45deg)}
  .banniere.ouverte .bulle{transform:none;opacity:1;visibility:visible;pointer-events:auto}
  .banniere .txt{color:inherit;padding:10px 4px 10px 0;overflow-wrap:anywhere;text-wrap:balance}
  .banniere a.txt{text-decoration:underline;text-decoration-thickness:1.5px;text-underline-offset:4px}
  .banniere button{all:unset;box-sizing:border-box;flex:none;border-radius:50%;display:grid;place-items:center;cursor:pointer}
  .banniere svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  .banniere .fermer{width:44px;height:44px}
  .banniere .fermer:hover{background:rgba(179,33,46,.1)}
  .banniere .megaphone{position:relative;width:52px;height:52px;background:#FFFDF8;box-shadow:0 6px 18px rgba(10,25,30,.24);pointer-events:auto;transition:background-color .2s,color .2s}
  .banniere .megaphone svg{width:23px;height:23px}
  .banniere .megaphone:hover{background:#FBEFE6}
  .banniere.ouverte .megaphone{background:#B3212E;color:#FFFDF8}
  .banniere:not(.lue) .megaphone::after{content:"";position:absolute;top:1px;right:1px;width:12px;height:12px;border-radius:50%;background:#FFC93C;border:2px solid #FFFDF8}
  .banniere a:focus-visible,.banniere button:focus-visible{outline:3px solid #B3212E;outline-offset:3px;border-radius:12px}
  .banniere button:focus-visible{border-radius:50%}
  .banniere .megaphone:focus-visible{box-shadow:0 0 0 3px #FFFDF8}
  @media (prefers-reduced-motion:reduce){.banniere .bulle,.banniere .megaphone{transition:none}}`;
  /* Thème saisonnier (réglé dans l'admin, ou automatique selon la date) */
  const THEMES = {
    heiva: { texte: 'Heiva i Tahiti ! 🌺', objets: ['🌺', '🌼', '🌸', '🍃'] },
    noel: { texte: 'Joyeux Noël 🎄', objets: ['✨', '⭐', '❄️', '🎁'] },
    nouvel_an: { texte: 'Bonne année ! 🎉', confettis: ['#B3212E', '#FFC93C', '#2EC4C6', '#FFFFFF', '#F26B38'] },
    matarii: { texte: "Matari'i i ni'a ! ✨", objets: ['✨', '⭐', '✦', '🌟'] },
    nouvel_an_chinois: { texte: 'Bonne année du Cheval ! 🧧', objets: ['🧧', '🏮', '✨', '🍊'] },
    autonomie: { texte: "Bonne fête de l'autonomie ! 🌺", confettis: ['#CE1126', '#FFFFFF', '#FFC93C', '#2EC4C6'] },
    anniversaire: { texte: "C'est l'anniversaire de Landry ! 🎂", confettis: ['#B3212E', '#FFC93C', '#2EC4C6', '#FFFFFF', '#F59ACB'] }
  };
  // Décor de fête : une guirlande en haut de chaque page, et sur la bio les couleurs de la fête
  const SVG = (c) => `url("data:image/svg+xml,${encodeURIComponent(c)}")`;
  const DECORS = {
    // Heiva : frise tapa (triangles et losanges)
    heiva: { motif: SVG('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="22"><rect width="40" height="22" fill="#5A3A22"/><path d="M0 0h40L20 12z" fill="#E9D3A8"/><path d="M20 14l4 4-4 4-4-4z" fill="#E9D3A8"/></svg>'), h: 22 },
    // Noël : guirlande de tiare
    noel: { motif: SVG('<svg xmlns="http://www.w3.org/2000/svg" width="46" height="26"><path d="M0 4q23 14 46 0" stroke="#1F7A4D" stroke-width="3" fill="none"/><g transform="translate(23 12)" fill="#fff"><ellipse ry="6" rx="2.6"/><ellipse ry="6" rx="2.6" transform="rotate(72)"/><ellipse ry="6" rx="2.6" transform="rotate(144)"/><ellipse ry="6" rx="2.6" transform="rotate(216)"/><ellipse ry="6" rx="2.6" transform="rotate(288)"/><circle r="2" fill="#FFC93C"/></g></svg>'), h: 26 },
    matarii: { motif: SVG('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="18"><rect width="60" height="18" fill="#0B1838"/><g fill="#FFD76A"><circle cx="10" cy="6" r="1.6"/><circle cx="16" cy="9" r="1.2"/><circle cx="13" cy="12" r="1"/><circle cx="40" cy="7" r="1.4"/><circle cx="48" cy="11" r="1"/></g></svg>'), h: 18 },
    nouvel_an_chinois: { motif: SVG('<svg xmlns="http://www.w3.org/2000/svg" width="44" height="26"><path d="M0 3q22 10 44 0" stroke="#C8102E" stroke-width="2" fill="none"/><ellipse cx="22" cy="15" rx="7" ry="8" fill="#C8102E"/><rect x="19" y="5" width="6" height="3" fill="#FFC93C"/><rect x="19" y="22" width="6" height="3" fill="#FFC93C"/></svg>'), h: 26,
      bio: '--fond:#A50E22;--fonce:#6E0815;--doux:#FFE3A3;--btn-texte:#A50E22;--btn-sous:#7A4A2A' },
    autonomie: { motif: SVG('<svg xmlns="http://www.w3.org/2000/svg" width="30" height="14"><rect width="30" height="14" fill="#fff"/><rect width="30" height="4" fill="#CE1126"/><rect y="10" width="30" height="4" fill="#CE1126"/></svg>'), h: 14 },
    anniversaire: { motif: SVG('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24"><path d="M0 2q24 8 48 0" stroke="#fff" stroke-width="2" fill="none"/><path d="M8 5l6 14 6-12z" fill="#FFC93C"/><path d="M28 6l6 14 6-12z" fill="#2EC4C6"/></svg>'), h: 24 },
    nouvel_an: { motif: SVG('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="16"><g fill="#FFC93C"><circle cx="6" cy="6" r="2"/><circle cx="20" cy="10" r="1.5"/><circle cx="33" cy="5" r="2"/></g></svg>'), h: 16 }
  };
  const decorer = (nom) => {
    const d = DECORS[nom]; if (!d) return;
    const st = document.createElement('style');
    st.textContent = `.guirlande{position:fixed;left:0;right:0;top:0;height:${d.h}px;z-index:99;pointer-events:none;background:${d.motif} 0 0/auto 100% repeat-x;opacity:.95}`
      + (d.bio ? `html.bio-fete[data-palette="auto"]{${d.bio}}` : '');
    document.head.appendChild(st);
    const g = document.createElement('div'); g.className = 'guirlande'; g.setAttribute('aria-hidden', 'true'); document.body.appendChild(g);
    if (d.bio) document.documentElement.classList.add('bio-fete');
  };
  const appliquerTheme = (nom, texte) => {
    const th = THEMES[nom]; if (!th) return;
    if (texte) th.texte = texte;
    document.documentElement.classList.add('theme-' + nom);
    decorer(nom);
    const cleT = 'theme-vu:' + nom;
    try { if (sessionStorage.getItem(cleT)) return; sessionStorage.setItem(cleT, '1'); } catch {}
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const st = document.createElement('style');
    st.textContent = `.fete{position:fixed;top:-40px;z-index:96;pointer-events:none;font-size:22px;animation:fete-tombe linear forwards}
      .fete.confetti{width:8px;height:14px;border-radius:2px}
      @keyframes fete-tombe{to{transform:translate(var(--dx),110vh) rotate(var(--r))}}
      .fete-message{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 64px);translate:-50% 0;z-index:97;background:#fff;color:#B3212E;font:700 16px/1.2 "Instrument Sans",system-ui,sans-serif;padding:10px 18px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.25);animation:fete-msg 4.5s ease forwards;white-space:nowrap;pointer-events:none}
      @keyframes fete-msg{0%{opacity:0;translate:-50% -20px}12%,80%{opacity:1;translate:-50% 0}100%{opacity:0;translate:-50% -10px}}`;
    document.head.appendChild(st);
    const msg = document.createElement('div'); msg.className = 'fete-message'; msg.textContent = th.texte; msg.setAttribute('role', 'status');
    setTimeout(() => { document.body.appendChild(msg); setTimeout(() => msg.remove(), 4700); }, 900);
    for (let i = 0; i < 34; i++) {
      const f = document.createElement('div'); f.className = 'fete' + (th.confettis ? ' confetti' : ''); f.setAttribute('aria-hidden', 'true');
      if (th.confettis) f.style.background = th.confettis[i % th.confettis.length]; else f.textContent = th.objets[i % th.objets.length];
      f.style.left = Math.random() * 100 + 'vw';
      f.style.setProperty('--dx', (Math.random() * 140 - 70) + 'px');
      f.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
      f.style.animationDuration = (4 + Math.random() * 3).toFixed(2) + 's';
      f.style.animationDelay = (0.6 + Math.random() * 2.5).toFixed(2) + 's';
      document.body.appendChild(f); f.addEventListener('animationend', () => f.remove());
    }
  };

  fetch('/api/infos').then(r => r.ok ? r.json() : null).then(d => {
    if (d && d.menu) { ordonner(d.menu); try { localStorage.setItem('menu-ordre', JSON.stringify(d.menu)); } catch {} }
    if (d && d.theme) appliquerTheme(d.theme, d.theme_texte);
    // Compte à rebours : une petite étiquette « Heiva dans 5 jours » sous le menu
    if (d && d.prochaine && !d.theme) {
      const p = d.prochaine, cleP = 'bientot:' + p.cle;
      let vu = false; try { vu = !!sessionStorage.getItem(cleP); sessionStorage.setItem(cleP, '1'); } catch {}
      if (!vu) {
        const st = document.createElement('style');
        st.textContent = `.bientot{position:fixed;right:max(14px,3vw);top:96px;z-index:96;background:#fff;color:#B3212E;font:700 14px/1.2 "Instrument Sans",system-ui,sans-serif;padding:8px 14px;border-radius:999px;box-shadow:0 8px 20px rgba(0,0,0,.2);animation:bientot 6s ease forwards;pointer-events:none}
          @keyframes bientot{0%{opacity:0;translate:0 -10px}10%,85%{opacity:1;translate:0 0}100%{opacity:0}}`;
        document.head.appendChild(st);
        const b = document.createElement('div'); b.className = 'bientot'; b.setAttribute('role', 'status');
        b.textContent = `${p.nom} ${p.jours === 1 ? 'demain' : 'dans ' + p.jours + ' jours'} ✨`;
        setTimeout(() => { document.body.appendChild(b); setTimeout(() => b.remove(), 6200); }, 1500);
      }
    }
    const b = d && d.banniere; if (!b || !b.texte) return;
    let cible = null; try { if (b.lien) cible = new URL(b.lien, location.href); } catch {}
    const interne = cible && cible.origin === location.origin;
    const ici = (u) => u.replace(/\/+$/, '') || '/';
    if (ici(location.pathname) === '/jeu') return;   // rien par-dessus le jeu
    // Sur la page dont parle l'annonce, le mégaphone reste là mais la bulle ne s'ouvre pas toute seule, et le texte n'est plus un lien
    const surPlace = interne && ici(cible.pathname) === ici(location.pathname);
    const cleB = 'annonce-lue:' + b.texte;
    let lue = surPlace; try { lue = lue || !!sessionStorage.getItem(cleB); } catch {}
    const st = document.createElement('style'); st.textContent = cssB; document.head.appendChild(st);
    const el = document.createElement('div'); el.className = 'banniere'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Annonce');
    const lien = b.lien && !surPlace;
    const txt = document.createElement(lien ? 'a' : 'span'); txt.className = 'txt'; txt.textContent = b.texte;
    if (lien) { txt.href = b.lien; if (cible && !interne) { txt.target = '_blank'; txt.rel = 'noopener'; } }
    const x = document.createElement('button'); x.type = 'button'; x.className = 'fermer'; x.setAttribute('aria-label', "Ranger l'annonce"); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    const bulle = document.createElement('div'); bulle.className = 'bulle'; bulle.id = 'annonce-bulle'; bulle.append(txt, x);
    const m = document.createElement('button'); m.type = 'button'; m.className = 'megaphone'; m.setAttribute('aria-label', 'Annonce'); m.setAttribute('aria-controls', 'annonce-bulle');
    m.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';   // mégaphone (Lucide, licence ISC)
    el.append(bulle, m); document.body.appendChild(el);
    let minuteur = 0, seule = false, depart = 0;   // seule : la bulle s'est ouverte d'elle-même, elle peut donc se ranger d'elle-même
    const montrer = (oui) => { clearTimeout(minuteur); seule = false; el.classList.toggle('ouverte', oui); m.setAttribute('aria-expanded', String(oui)); };
    const noter = () => { el.classList.add('lue'); try { sessionStorage.setItem(cleB, '1'); } catch {} };
    const ranger = () => { if (seule && !bulle.querySelector(':focus-visible')) montrer(false); };
    montrer(false); el.classList.toggle('lue', lue);
    if (!lue) minuteur = setTimeout(() => { montrer(true); seule = true; depart = scrollY; minuteur = setTimeout(ranger, 9000); }, 1200);
    addEventListener('scroll', () => { if (seule && Math.abs(scrollY - depart) > 60) ranger(); }, { passive: true });
    // Ouverte exprès, elle reste ouverte jusqu'à ce qu'on la range : mégaphone, croix, Échap ou un appui à côté
    m.addEventListener('click', () => { montrer(!el.classList.contains('ouverte')); noter(); });
    x.addEventListener('click', () => { montrer(false); noter(); m.focus({ preventScroll: true }); });
    txt.addEventListener('click', noter);
    document.addEventListener('click', (e) => { if (!el.contains(e.target)) montrer(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.classList.contains('ouverte')) montrer(false); });
  }).catch(() => {});
})();
