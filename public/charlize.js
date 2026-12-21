/* Le site-surprise : tout le parcours, sans rechargement.
   Aucune info perso ici : elles arrivent de /api/charlize après le bon code. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const attendre = (ms) => new Promise(r => setTimeout(r, RM ? Math.min(ms, 120) : ms));
  const hasard = (a, b) => a + Math.random() * (b - a);
  const echappe = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const coeurSVG = (cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#coeur"/></svg>`;
  const COULEURS = [['#ff4d6d', '#a3102b'], ['#ffc2d1', '#e0527a'], ['#fff4f6', '#e3b9c4'], ['#ffc49b', '#e0733a'], ['#ffe08a', '#d99a12'],
    ['#d7b8ff', '#8a4fd6'], ['#ff7ac6', '#c2185b'], ['#ff8a80', '#d84343'], ['#e2416d', '#6d0718']];
  let C = null;                 // le contenu, après le bon code
  // /charlize?apercu : rejoue tout depuis le clavier, sans toucher à sa réponse (pour toi)
  const APERCU = new URLSearchParams(location.search).has('apercu');
  let longueur = 4;             // nombre de chiffres du code

  /* ================= Écrans et transitions ================= */
  const ETAPES = ['histoire', 'quiz', 'lettre', 'date'];
  const vues = new Set();
  let ecranActuel = 's-charge';
  const montrer = (id) => { $$('.ecran').forEach(e => e.classList.toggle('on', e.id === id)); ecranActuel = id; };
  const vague = async (versId) => {
    if (RM) { montrer(versId); return; }
    const v = $('#vague'); v.innerHTML = '';
    const n = 34, W = innerWidth, H = innerHeight;
    const voile = document.createElement('div'); voile.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle,#fff7f3,#ffd6de)';
    v.appendChild(voile);
    const anims = [voile.animate([{ opacity: 0 }, { opacity: 1, offset: .45 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 1200, easing: 'ease-in-out', fill: 'both' })];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'), s = hasard(26, 70), [a, b] = COULEURS[i % COULEURS.length];
      p.style.cssText = `width:${s}px;height:${s * 1.3}px;left:${-s * 2}px;top:${hasard(-10, 100)}%;background:linear-gradient(135deg,${a},${b})`;
      v.appendChild(p);
      anims.push(p.animate([{ transform: `translate(0,0) rotate(0deg)` }, { transform: `translate(${W + s * 4}px, ${hasard(-H * .25, H * .25)}px) rotate(${hasard(200, 720)}deg)` }],
        { duration: hasard(900, 1300), delay: hasard(0, 260), easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'both' }));
    }
    await attendre(560); montrer(versId);
    await Promise.all(anims.map(a => a.finished.catch(() => {})));
    v.innerHTML = '';
  };
  const aller = async (etape) => {
    vues.add(etape); majProgres(etape);
    const id = 's-' + etape;
    await vague(id);
    $('#' + id).scrollTop = 0;
    if (etape === 'histoire') entrerHistoire();
    if (etape === 'quiz') entrerQuiz();
    if (etape === 'lettre') entrerLettre();
    if (etape === 'date') entrerDate();
  };
  const majProgres = (ici) => {
    $('#barre').hidden = false;
    $('#progres').innerHTML = ETAPES.map((e, i) => `${i ? '<i></i>' : ''}<button type="button" data-etape="${e}" class="${vues.has(e) ? 'fait' : ''} ${e === ici ? 'ici' : ''}" ${vues.has(e) && e !== ici ? '' : 'disabled'} aria-label="${['Notre histoire', 'Le quiz', 'La lettre', 'Le date'][i]}">${coeurSVG()}</button>`).join('');
  };
  $('#progres').addEventListener('click', (e) => { const b = e.target.closest('[data-etape]'); if (b && !b.disabled) aller(b.dataset.etape); });

  /* ================= Musique (ne démarre qu'après une touche) ================= */
  const audio = new Audio(); audio.loop = true; audio.preload = 'auto';
  let audioDebloque = false, musiqueVoulue = true;
  const silence = () => { const n = 1600, b = new ArrayBuffer(44 + n), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    t(0, 'RIFF'); v.setUint32(4, 36 + n, true); t(8, 'WAVE'); t(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); t(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
  const debloquerAudio = () => { if (audioDebloque) return; audioDebloque = true; audio.src = silence(); audio.play().catch(() => {}); };
  const lancerMusique = () => {
    if (!C || !C.musique) return;
    $('#musique').hidden = false;
    if (!audio.src.includes(C.musique)) audio.src = C.musique;
    if (musiqueVoulue) audio.play().then(majMusique).catch(majMusique); else majMusique();
  };
  const majMusique = () => { const b = $('#musique'), joue = !audio.paused; b.classList.toggle('joue', joue); b.classList.toggle('muet', !joue); b.setAttribute('aria-label', joue ? 'Couper la musique' : 'Mettre la musique'); };
  $('#musique').addEventListener('click', () => { if (audio.paused) { musiqueVoulue = true; audio.play().then(majMusique).catch(majMusique); } else { musiqueVoulue = false; audio.pause(); majMusique(); } });
  audio.addEventListener('play', majMusique); audio.addEventListener('pause', majMusique);

  /* ================= Petites magies : étincelles, cœurs, confettis ================= */
  if (!RM) addEventListener('pointerdown', (e) => {
    if (e.target.closest('.pola, canvas, input')) return;
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('i'); s.className = 'etincelle';
      s.style.cssText = `left:${e.clientX - 3}px;top:${e.clientY - 3}px;background:${['#ffb627', '#ff7aa2', '#fff'][i % 3]}`;
      document.body.appendChild(s);
      const a = hasard(0, Math.PI * 2), d = hasard(18, 46);
      s.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(.2)`, opacity: 0 }], { duration: hasard(450, 700), easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.then(() => s.remove());
    }
  }, { passive: true });
  const pluieDeCoeurs = (el, n = 10) => {
    if (RM) return;
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span'); s.className = 'coeur-vole'; s.textContent = '❤';
      s.style.cssText = `left:${cx - 10}px;top:${cy - 12}px;font-size:${hasard(14, 28)}px;color:${['#d6245a', '#ff7aa2', '#ffb627'][i % 3]}`;
      document.body.appendChild(s);
      const a = hasard(-Math.PI * .95, -Math.PI * .05), d = hasard(60, 150);
      s.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(1.1)`, opacity: 0 }], { duration: hasard(700, 1100), easing: 'cubic-bezier(.15,.8,.3,1)' }).finished.then(() => s.remove());
    }
  };
  const confettis = (n = 140) => {
    if (RM) return;
    const c = $('#confettis'), x = c.getContext('2d'), d = Math.min(devicePixelRatio || 1, 2);
    c.width = innerWidth * d; c.height = innerHeight * d; x.setTransform(d, 0, 0, d, 0, 0);
    const cols = ['#d6245a', '#ffb627', '#ff8fab', '#ffd6de', '#6d0718', '#ffffff'];
    const P = Array.from({ length: n }, () => ({ x: innerWidth / 2 + hasard(-40, 40), y: innerHeight * .45, vx: hasard(-9, 9), vy: hasard(-15, -5), r: hasard(0, 6), vr: hasard(-.3, .3), s: hasard(6, 11), c: cols[Math.floor(Math.random() * cols.length)], coeur: Math.random() < .3 }));
    let t0 = performance.now();
    const f = (t) => {
      x.clearRect(0, 0, innerWidth, innerHeight);
      let vivant = false;
      for (const p of P) {
        p.vy += .32; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y < innerHeight + 30) vivant = true;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c;
        if (p.coeur) { x.font = `${p.s * 2}px sans-serif`; x.fillText('♥', -p.s / 2, p.s / 2); } else x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        x.restore();
      }
      if (vivant && t - t0 < 5000) requestAnimationFrame(f); else x.clearRect(0, 0, innerWidth, innerHeight);
    };
    requestAnimationFrame(f);
  };
  // Pétales qui tombent doucement dans un fond
  const semerPetales = (zone, n = 14) => {
    if (RM || zone.childElementCount) return;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'), [a, b] = COULEURS[i % COULEURS.length], s = hasard(10, 18);
      p.className = 'petale';
      p.style.cssText = `left:${hasard(0, 100)}%;width:${s}px;height:${s * 1.25}px;background:linear-gradient(135deg,${a},${b});animation-duration:${hasard(9, 17)}s;animation-delay:${-hasard(0, 17)}s;--dx:${hasard(-60, 60)}px;--r:${hasard(300, 900)}deg`;
      zone.appendChild(p);
    }
  };

  /* ================= 1. Le code secret ================= */
  let saisie = '', envoi = false, rate = 0;
  const TAQUINS = ['Hmm… ce n\'est pas ça 😏', 'Tu as oublié ?? 😤', 'Essaie encore, je t\'attends', 'Je vais faire semblant de n\'avoir rien vu', 'Concentre-toi, c\'est une date importante !', 'Toujours pas… 🙈'];
  const dessinerPoints = () => {
    $('#points').innerHTML = Array.from({ length: longueur }, (_, i) => `<svg viewBox="0 0 32 32" class="${i < saisie.length ? 'plein' : ''}"><path d="M16 28.5S3.5 20.6 3.5 11.6A6.3 6.3 0 0 1 16 8.4a6.3 6.3 0 0 1 12.5 3.2c0 9-12.5 16.9-12.5 16.9Z"/></svg>`).join('')
      + `<span class="vh">${saisie.length} chiffre${saisie.length > 1 ? 's' : ''} sur ${longueur}</span>`;
    $('#coeur-code').style.setProperty('--bat', (1.4 - saisie.length / longueur * .75).toFixed(2) + 's');
  };
  const preparerClavier = () => {
    $('#clavier').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map(k => k === '' ? '<span></span>'
      : `<button type="button" data-k="${k}" class="${k === '⌫' ? 'effacer' : ''}" aria-label="${k === '⌫' ? 'Effacer' : k}">${k === '⌫' ? 'Effacer' : k}</button>`).join('');
    dessinerPoints(); semerPetales($('#petales-code'));
  };
  const onde = (b, e) => {
    if (RM) return;
    const r = b.getBoundingClientRect(), o = document.createElement('span'), s = r.width;
    o.className = 'onde'; o.style.cssText = `width:${s}px;height:${s}px;left:${(e.clientX || r.left + s / 2) - r.left - s / 2}px;top:${(e.clientY || r.top + s / 2) - r.top - s / 2}px`;
    b.appendChild(o); setTimeout(() => o.remove(), 600);
  };
  const taper = async (k) => {
    if (envoi) return;
    debloquerAudio();
    if (k === '⌫') { saisie = saisie.slice(0, -1); dessinerPoints(); return; }
    if (saisie.length >= longueur) return;
    saisie += k; dessinerPoints();
    if (navigator.vibrate) navigator.vibrate(8);
    if (saisie.length < longueur) return;
    envoi = true;
    let r, d = {};
    try { r = await fetch('/api/charlize/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: saisie }) }); d = await r.json(); }
    catch { $('#taquin').textContent = 'Pas de réseau… réessaie dans un instant'; saisie = ''; dessinerPoints(); envoi = false; return; }
    if (r.ok && d.ok) { $('#taquin').textContent = ''; return ouvrir(); }
    const p = $('#points'); p.classList.add('faux', 'tremble');
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    rate++;
    $('#taquin').textContent = d.bloque ? `Trop d'essais… reviens dans ${d.bloque} min 💤` : (d.indice ? 'Indice : ' + d.indice : TAQUINS[(rate - 1) % TAQUINS.length]);
    await attendre(650); p.classList.remove('faux', 'tremble'); saisie = ''; dessinerPoints(); envoi = false;
  };
  $('#clavier').addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; onde(b, e); taper(b.dataset.k); });
  addEventListener('keydown', (e) => { if (ecranActuel !== 's-code') return; if (/^\d$/.test(e.key)) taper(e.key); else if (e.key === 'Backspace') taper('⌫'); });

  /* ================= 2. Le mur de fleurs (dessiné une fois, puis animé) ================= */
  const petale = (x, long, larg) => { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(larg, -long * .25, larg * 1.05, -long * .85, 0, -long); x.bezierCurveTo(-larg * 1.05, -long * .85, -larg, -long * .25, 0, 0); x.closePath(); };
  const anneau = (x, R, n, long, larg, a, b, decal, ombre = true) => {
    for (let i = 0; i < n; i++) {
      x.save(); x.rotate(decal + i * Math.PI * 2 / n + hasard(-.08, .08));
      const g = x.createLinearGradient(0, 0, 0, -long); g.addColorStop(0, b); g.addColorStop(.55, a); g.addColorStop(1, a);
      if (ombre) { x.shadowColor = 'rgba(60,0,15,.28)'; x.shadowBlur = R * .08; }
      x.fillStyle = g; petale(x, long * hasard(.92, 1.06), larg); x.fill();
      x.shadowBlur = 0; x.strokeStyle = 'rgba(80,0,20,.18)'; x.lineWidth = R * .012; x.stroke();
      x.restore();
    }
  };
  const feuille = (x, R, ang) => {
    x.save(); x.rotate(ang); x.translate(0, -R * .55);
    const g = x.createLinearGradient(0, 0, 0, -R * .6); g.addColorStop(0, '#2f6b3a'); g.addColorStop(1, '#5fa85a');
    x.fillStyle = g; petale(x, R * .62, R * .22); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = R * .015; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -R * .55); x.stroke();
    x.restore();
  };
  const sprite = (type, [a, b], R) => {
    const c = document.createElement('canvas'); c.width = c.height = R * 2.4; const x = c.getContext('2d');
    x.translate(c.width / 2, c.height / 2);
    if (type === 0) { // rose
      feuille(x, R * 1.25, hasard(2, 2.6)); feuille(x, R * 1.25, hasard(3.6, 4.3));
      anneau(x, R, 5, R * .98, R * .52, a, b, hasard(0, 1));
      anneau(x, R, 5, R * .74, R * .42, a, b, hasard(0, 1));
      anneau(x, R, 4, R * .5, R * .32, a, b, hasard(0, 1));
      for (let i = 0; i < 5; i++) { // le cœur en spirale
        x.save(); x.rotate(i * 1.3); x.strokeStyle = b; x.globalAlpha = .55; x.lineWidth = R * .035;
        x.beginPath(); x.arc(R * .02 * i, 0, R * (.08 + i * .045), 0, Math.PI * 1.15); x.stroke(); x.restore();
      }
      const g = x.createRadialGradient(0, 0, 0, 0, 0, R * .2); g.addColorStop(0, b); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, R * .2, 0, 7); x.fill();
    } else if (type === 1) { // pivoine
      anneau(x, R, 9, R, R * .4, a, b, hasard(0, 1));
      anneau(x, R, 8, R * .8, R * .36, a, b, hasard(0, 1));
      anneau(x, R, 7, R * .6, R * .3, a, b, hasard(0, 1));
      anneau(x, R, 6, R * .4, R * .24, a, b, hasard(0, 1));
      x.fillStyle = '#ffd36b'; for (let i = 0; i < 14; i++) { x.beginPath(); x.arc(hasard(-R * .1, R * .1), hasard(-R * .1, R * .1), R * .028, 0, 7); x.fill(); }
    } else { // fleur ouverte
      anneau(x, R, 8, R * .95, R * .26, a, b, hasard(0, 1));
      anneau(x, R, 8, R * .7, R * .2, a, b, .2, false);
      const g = x.createRadialGradient(-R * .05, -R * .05, 0, 0, 0, R * .2); g.addColorStop(0, '#ffe7a3'); g.addColorStop(1, '#e0a020');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, R * .18, 0, 7); x.fill();
    }
    return c;
  };
  const facile = { back: (t) => { const s = 1.6; return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); }, io: (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out: (t) => 1 - Math.pow(1 - t, 3) };
  // Joue le mur de fleurs ; pret = promesse (photos chargées) avant l'ouverture ; auMilieu = quand l'écran est couvert
  const murDeFleurs = (pret, auMilieu) => new Promise((fini) => {
    const cv = $('#fleurs'), d = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    cv.width = W * d; cv.height = H * d; cv.style.display = 'block';
    const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
    const base = Math.max(58, Math.min(W, H) / 5.2), R = Math.round(base * d * .62);
    const sprites = []; for (let t = 0; t < 3; t++) for (const col of COULEURS) sprites.push(sprite(t, col, R));
    const Rmax = Math.hypot(W, H) / 2 + base * .6;
    const N = Math.min(320, Math.round(Math.PI * Rmax * Rmax / Math.pow(base * .78, 2)));
    const F = Array.from({ length: N }, (_, i) => {
      const r = Rmax * Math.sqrt((i + .5) / N), a = i * 2.39996 + hasard(-.12, .12);
      return { x: W / 2 + r * Math.cos(a), y: H / 2 + r * Math.sin(a), s: base * hasard(.8, 1.2) * .85 / (R / d), rot: hasard(0, 6.3), t0: i * (1500 / N), sp: sprites[Math.floor(Math.random() * sprites.length)], ph: hasard(0, 6.3) };
    });
    const BLOOM = 700, COUVERT = 1500 + BLOOM;
    let ouvertureDebut = null, couvertSignale = false, mur = null, petales = [];
    const dessinerFleurs = (ctx, t, respire) => {
      for (const f of F) {
        const k = RM ? 1 : Math.min(1, Math.max(0, (t - f.t0) / BLOOM)); if (k <= 0) continue;
        const e = RM ? 1 : facile.back(k), sc = f.s * e * (respire ? 1 + .035 * Math.sin(t / 420 + f.ph) : 1), w = f.sp.width / d * sc;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot - (1 - k) * 1.1); ctx.globalAlpha = Math.min(1, k * 2.5);
        ctx.drawImage(f.sp, -w / 2, -w / 2, w, w); ctx.restore();
      }
    };
    const debut = performance.now();
    const image = async (now) => {
      const t = now - debut;
      if (ouvertureDebut === null) {
        x.clearRect(0, 0, W, H); dessinerFleurs(x, t, t > COUVERT);
        if (t > COUVERT && !couvertSignale) { couvertSignale = true; auMilieu(); Promise.all([pret, attendre(1100)]).then(() => { ouvertureDebut = performance.now(); }); }
        return requestAnimationFrame(image);
      }
      // Le mur se fend au milieu et s'écarte
      if (!mur) {
        mur = document.createElement('canvas'); mur.width = cv.width; mur.height = cv.height;
        const m = mur.getContext('2d'); m.setTransform(d, 0, 0, d, 0, 0); dessinerFleurs(m, t, true);
        petales = Array.from({ length: RM ? 0 : 70 }, () => { const col = COULEURS[Math.floor(Math.random() * COULEURS.length)];
          return { x: W / 2 + hasard(-12, 12), y: hasard(0, H), vx: hasard(-5, 5), vy: hasard(-6, 1), r: hasard(0, 6), vr: hasard(-.2, .2), s: hasard(8, 16), a: col[0], b: col[1] }; });
      }
      const u = Math.min(1, (now - ouvertureDebut) / (RM ? 300 : 1700)), e = facile.io(u), dx = e * (W / 2 + 40);
      x.clearRect(0, 0, W, H);
      if (RM) { x.globalAlpha = 1 - u; x.drawImage(mur, 0, 0, W, H); x.globalAlpha = 1; }
      else {
        x.save(); x.beginPath(); x.rect(0, 0, W / 2 - dx, H); x.clip(); x.drawImage(mur, -dx, 0, W, H); x.restore();
        x.save(); x.beginPath(); x.rect(W / 2 + dx, 0, W, H); x.clip(); x.drawImage(mur, dx, 0, W, H); x.restore();
        // Ombre douce sur les bords de la fente
        for (const [bx, sens] of [[W / 2 - dx, -1], [W / 2 + dx, 1]]) {
          const g = x.createLinearGradient(bx, 0, bx + sens * 30, 0); g.addColorStop(0, 'rgba(60,0,12,.35)'); g.addColorStop(1, 'rgba(60,0,12,0)');
          x.fillStyle = g; x.fillRect(Math.min(bx, bx + sens * 30), 0, 30, H);
        }
        for (const p of petales) {
          p.vy += .12; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
          x.save(); x.translate(p.x, p.y); x.rotate(p.r); const g = x.createLinearGradient(-p.s, 0, p.s, 0); g.addColorStop(0, p.a); g.addColorStop(1, p.b);
          x.fillStyle = g; x.globalAlpha = Math.max(0, 1 - u * .9); petale(x, p.s * 1.3, p.s * .6); x.fill(); x.restore();
        }
      }
      if (u < 1) return requestAnimationFrame(image);
      cv.style.display = 'none'; x.clearRect(0, 0, W, H); fini();
    };
    requestAnimationFrame(image);
  });

  /* ================= 3. Révélation : photos et « je t'aime » ================= */
  const chargerImage = (src) => new Promise(r => { if (!src) return r(); const i = new Image(); i.onload = i.onerror = () => r(); i.src = src; });
  const videPhoto = (i) => { const [a, b] = COULEURS[i % COULEURS.length]; return `<div class="vide-photo" style="background:linear-gradient(140deg,${a},${b})"><svg viewBox="0 0 32 32" fill="#fff"><use href="#coeur"/></svg></div>`; };
  let polas = [], zMax = 10;
  const preparerRevel = () => {
    const W = innerWidth, H = innerHeight, pw = Math.min(W * .32, H * .16, 190);
    $('#s-revel').style.setProperty('--pw', pw + 'px');
    $('#jetaime').classList.remove('ecrit'); $('#astuce').classList.remove('on'); $('#vers-histoire').classList.remove('on');
    // Éparpillés autour du centre, pour laisser lire le « je t'aime »
    // y : 0 = haut de l'écran, 1 = bas (la bande du milieu reste libre pour le texte)
    const places = [[.03, .03], [.36, .0], [.68, .05], [.04, .74], [.37, .79], [.68, .72], [-.05, .2], [.76, .22], [.2, .14], [.52, .16], [-.04, .6], [.78, .6]];
    const liste = (C.polaroids.length ? C.polaroids : [{}, {}, {}, {}, {}, {}]).slice(0, 12);
    $('#polas').innerHTML = liste.map((p, i) => `<div class="pola" data-i="${i}" role="img" aria-label="${echappe(p.legende || 'Photo de nous')}">
      <div class="carte"><div class="face">${p.photo ? `<img src="${echappe(p.photo)}" alt="" draggable="false"><div class="dev"></div>` : videPhoto(i)}</div>
      <div class="dos">${echappe(p.legende || 'Nous deux ♥')}</div></div>
      <div class="legende">${echappe(p.legende || '')}</div></div>`).join('');
    polas = $$('.pola').map((el, i) => {
      const [px, py] = places[i % places.length], ph = pw * 1.22;
      return { el, x: px * W + hasard(-8, 8), y: 24 + py * (H - ph - 150) + hasard(-6, 6), rot: hasard(-13, 13), vx: 0, vy: 0, z: i + 1 };
    });
    polas.forEach(p => { p.el.style.zIndex = p.z; placer(p); p.el.style.opacity = 0; });
    zMax = polas.length + 1;
    const lignes = [`${C.jeTaime || "Je t'aime tellement"},`, (C.surnom || '') ];
    $('#jetaime').setAttribute('aria-label', lignes.join(' '));
    $('#jetaime').innerHTML = `<svg viewBox="0 0 600 220"><text x="300" y="88" text-anchor="middle">${echappe(lignes[0])}</text><text x="300" y="178" text-anchor="middle">${echappe(lignes[1])}</text></svg>`;
    // Bulles dorées qui flottent
    $('#bokeh').innerHTML = RM ? '' : Array.from({ length: 16 }, () => { const s = hasard(6, 26);
      return `<i style="left:${hasard(0, 100)}%;top:${hasard(0, 100)}%;width:${s}px;height:${s}px;opacity:${hasard(.3, .8).toFixed(2)};animation-duration:${hasard(5, 11).toFixed(1)}s;--fx:${hasard(-40, 40).toFixed(0)}px;--fy:${hasard(-60, 30).toFixed(0)}px"></i>`; }).join('');
  };
  const placer = (p) => { p.el.style.transform = `translate3d(${p.x}px,${p.y}px,0) rotate(${p.rot}deg)`; };
  const animerRevel = async () => {
    polas.forEach((p, i) => {
      const fin = { x: p.x, y: p.y, rot: p.rot };
      p.el.style.opacity = 1;
      if (!RM) p.el.animate([{ transform: `translate3d(${p.x + hasard(-60, 60)}px,${p.y - innerHeight * .5}px,0) rotate(${p.rot + hasard(-40, 40)}deg)`, opacity: 0 },
        { transform: `translate3d(${fin.x}px,${fin.y}px,0) rotate(${fin.rot}deg)`, opacity: 1 }], { duration: 900, delay: i * 110, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'backwards' });
      setTimeout(() => p.el.classList.add('developpe'), RM ? 0 : 500 + i * 110);
    });
    await attendre(500);
    await document.fonts.ready;
    $('#jetaime').classList.add('ecrit');
    await attendre(3600);
    $('#astuce').classList.add('on'); $('#vers-histoire').classList.add('on');
  };
  // Les polaroïds : on les attrape, ils glissent avec élan, double-tap pour les retourner
  let tenu = null;
  $('#polas').addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.pola'); if (!el) return;
    const p = polas.find(q => q.el === el); if (!p) return;
    el.setPointerCapture(e.pointerId);
    p.z = ++zMax; el.style.zIndex = p.z;
    tenu = { p, id: e.pointerId, ox: e.clientX - p.x, oy: e.clientY - p.y, lx: e.clientX, ly: e.clientY, lt: performance.now(), sx: e.clientX, sy: e.clientY, t0: performance.now() };
    p.vx = p.vy = 0; p.base = p.base ?? p.rot;
  });
  $('#polas').addEventListener('pointermove', (e) => {
    if (!tenu || e.pointerId !== tenu.id) return;
    const p = tenu.p, now = performance.now(), dt = Math.max(1, now - tenu.lt);
    p.vx = (e.clientX - tenu.lx) / dt * 16; p.vy = (e.clientY - tenu.ly) / dt * 16;
    tenu.lx = e.clientX; tenu.ly = e.clientY; tenu.lt = now;
    p.x = e.clientX - tenu.ox; p.y = e.clientY - tenu.oy;
    p.rot = p.base + Math.max(-16, Math.min(16, p.vx * .9));
    placer(p);
  });
  let dernierTap = { el: null, t: 0 };
  const lacher = (e) => {
    if (!tenu || e.pointerId !== tenu.id) return;
    const { p } = tenu, bouge = Math.hypot(e.clientX - tenu.sx, e.clientY - tenu.sy), now = performance.now();
    tenu = null;
    if (bouge < 8 && now - (dernierTap.el === p.el ? dernierTap.t : 0) < 330) { p.el.classList.toggle('retourne'); dernierTap = { el: null, t: 0 }; return; }
    if (bouge < 8) dernierTap = { el: p.el, t: now };
    const W = innerWidth, H = innerHeight, pw = p.el.offsetWidth, ph = p.el.offsetHeight;
    const elan = () => {
      p.vx *= .93; p.vy *= .93; p.x += p.vx; p.y += p.vy;
      p.x = Math.max(-pw * .5, Math.min(W - pw * .5, p.x)); p.y = Math.max(-ph * .4, Math.min(H - ph * .5, p.y));
      p.rot += (p.base - p.rot) * .08; placer(p);
      if (!tenu && (Math.abs(p.vx) > .2 || Math.abs(p.vy) > .2 || Math.abs(p.base - p.rot) > .3)) requestAnimationFrame(elan);
    };
    if (!RM) requestAnimationFrame(elan);
  };
  $('#polas').addEventListener('pointerup', lacher);
  // iPhone : le double tap sur une photo la retourne, il ne doit jamais zoomer la page
  $('#polas').addEventListener('touchend', (e) => { if (e.target.closest('.pola')) e.preventDefault(); }, { passive: false });
  $('#polas').addEventListener('dblclick', (e) => e.preventDefault());
  $('#polas').addEventListener('pointercancel', lacher);
  $('#vers-histoire').addEventListener('click', () => aller('histoire'));

  /* ================= 4. Notre histoire ================= */
  let histoirePrete = false, compteurMinuteur = null;
  const preparerHistoire = () => {
    $('#moments').innerHTML = C.frise.map((m, i) => `<article class="moment">
      <div class="date">${echappe(m.date)}</div><h3>${echappe(m.titre)}</h3>${m.texte ? `<p>${echappe(m.texte)}</p>` : ''}
      ${m.photo ? `<div class="photo" style="--rot:${(i % 2 ? 2.2 : -2.4)}deg"><div class="cadre"><img src="${echappe(m.photo)}" alt="" loading="lazy" decoding="async"></div></div>` : ''}
    </article>`).join('');
    const rencontre = C.rencontre ? new Date(C.rencontre.length === 10 ? C.rencontre + 'T00:00' : C.rencontre) : null;
    if (rencontre && !isNaN(rencontre)) {
      $('#compteur').hidden = false;
      const tic = () => {
        let s = Math.max(0, Math.floor((Date.now() - rencontre) / 1000));
        const v = [[Math.floor(s / 86400), 'jours'], [Math.floor(s % 86400 / 3600), 'heures'], [Math.floor(s % 3600 / 60), 'minutes'], [s % 60, 'secondes']];
        $('#chiffres').innerHTML = v.map(([n, l]) => `<div><b>${n.toLocaleString('fr-FR')}</b><small>${l}</small></div>`).join('');
      };
      tic(); clearInterval(compteurMinuteur); compteurMinuteur = setInterval(tic, 1000);
    }
  };
  const entrerHistoire = () => {
    const zone = $('#s-histoire');
    if (!histoirePrete) {
      histoirePrete = true;
      const io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vu'); io.unobserve(e.target); } }), { root: zone, rootMargin: '0px 0px -12% 0px' });
      $$('.moment', zone).forEach(m => RM ? m.classList.add('vu') : io.observe(m));
      zone.addEventListener('scroll', () => requestAnimationFrame(defiler), { passive: true });
      addEventListener('resize', () => { if (ecranActuel === 's-histoire') tracerFil(); });
    }
    requestAnimationFrame(() => { tracerFil(); defiler(); });
  };
  let longueurFil = 0;
  const tracerFil = () => {
    const h = $('#histoire').offsetHeight, chemin = $('#fil-trait');
    let d = 'M12 0', y = 0; while (y < h) { const y2 = Math.min(h, y + 140); d += ` C${y / 140 % 2 ? 22 : 2} ${y + 46}, ${y / 140 % 2 ? 2 : 22} ${y + 94}, 12 ${y2}`; y = y2; }
    $('#fil').setAttribute('viewBox', `0 0 24 ${h}`); $('#fil').style.height = h + 'px';
    chemin.setAttribute('d', d); longueurFil = chemin.getTotalLength();
    chemin.style.strokeDasharray = longueurFil;
  };
  const defiler = () => {
    const z = $('#s-histoire'), p = Math.min(1, (z.scrollTop + z.clientHeight * .75) / Math.max(1, z.scrollHeight - z.clientHeight * .25));
    $('#fil-trait').style.strokeDashoffset = (longueurFil * (1 - p)).toFixed(1);
    if (RM) return;
    $$('.moment .photo img', z).forEach(img => { const r = img.parentElement.getBoundingClientRect(); img.style.transform = `translateY(${((r.top + r.height / 2 - innerHeight / 2) * -.07).toFixed(1)}px)`; });
  };
  $('#vers-quiz').addEventListener('click', () => aller('quiz'));

  /* ================= 5. Le quiz ================= */
  let q = 0, bons = 0;
  const melanger = (a) => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
  const entrerQuiz = () => { if (!$('#quiz').childElementCount) { q = 0; bons = 0; question(); } };
  const question = () => {
    const z = $('#quiz');
    if (!C.quiz.length) return finQuiz(true);
    if (q >= C.quiz.length) return finQuiz(bons === C.quiz.length);
    const Q = C.quiz[q], ordre = melanger(Q.reponses.map((r, i) => [r, i]));
    z.innerHTML = `<p class="num">Question ${q + 1} sur ${C.quiz.length}</p><h2>${echappe(Q.question)}</h2>
      <div class="reponses">${ordre.map(([r, i]) => `<button type="button" data-i="${i}">${echappe(r)}</button>`).join('')}</div><p class="reaction" aria-live="polite"></p>`;
    if (!RM) $$('.reponses button', z).forEach((b, k) => b.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 80 * k, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
  };
  $('#quiz').addEventListener('click', async (e) => {
    const b = e.target.closest('.reponses button'); if (!b || $('#quiz').dataset.verrou) return;
    $('#quiz').dataset.verrou = 1;
    const ok = b.dataset.i === '0', Q = C.quiz[q];
    if (ok) { bons++; b.classList.add('juste'); pluieDeCoeurs(b, 12); $('.reaction').textContent = ['Bravo mon cœur ❤️', 'Évidemment 😌', 'Tu me connais par cœur', 'Parfait ✨'][q % 4]; }
    else { b.classList.add('faux'); $('.reponses button[data-i="0"]').classList.add('bonne'); $('.reaction').textContent = Q.rate || 'Eh non ! 🙈'; }
    await attendre(ok ? 1300 : 2400);
    delete $('#quiz').dataset.verrou; q++; question();
  });
  const finQuiz = (parfait) => {
    const z = $('#quiz'), n = C.quiz.length;
    z.innerHTML = `<div style="display:grid;justify-items:center;gap:10px;text-align:center">
      ${n ? `<div class="score">${bons}/${n}</div>` : ''}
      <h2 style="margin:0">${parfait ? 'Message secret débloqué !' : 'Presque…'}</h2>
      ${parfait ? `<p style="margin:0;color:var(--doux)">Gratte la carte avec ton doigt</p>
        <div class="gratter"><div class="secret">${echappe(C.messageCache || 'Je t\'aime ♥')}</div><canvas id="grattage"></canvas></div>`
        : `<p class="main" style="font-size:1.6rem;color:var(--rasp);margin:0">Fais un sans-faute pour débloquer le message secret</p>
        <button class="btn" id="rejouer">Recommencer</button>`}
      <button class="${parfait ? 'btn' : 'lien'}" id="vers-lettre" ${parfait ? 'hidden' : ''}>${parfait ? 'Ta lettre →' : 'Passer à la suite'}</button></div>`;
    if (parfait) { confettis(90); requestAnimationFrame(grattage); }
    else $('#rejouer').onclick = () => { q = 0; bons = 0; question(); };
    $('#vers-lettre').onclick = () => aller('lettre');
  };
  const grattage = () => {
    const c = $('#grattage'), x = c.getContext('2d'), r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    c.width = r.width * d; c.height = r.height * d; x.scale(d, d);
    const g = x.createLinearGradient(0, 0, r.width, r.height); g.addColorStop(0, '#f3c46b'); g.addColorStop(.5, '#ffe3a1'); g.addColorStop(1, '#d99a12');
    x.fillStyle = g; x.fillRect(0, 0, r.width, r.height);
    x.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(hasard(0, r.width), hasard(0, r.height), hasard(1, 3), 0, 7); x.fill(); }
    x.fillStyle = '#7a4a00'; x.font = '700 26px Caveat, cursive'; x.textAlign = 'center'; x.fillText('Gratte ici ✨', r.width / 2, r.height / 2 + 8);
    x.globalCompositeOperation = 'destination-out';
    let bas = false, fini = false, dernier = null;
    const gratte = (e) => {
      if (!bas || fini) return;
      const p = { x: e.clientX - r.left, y: e.clientY - r.top };
      x.lineWidth = 46; x.lineCap = 'round'; x.beginPath(); x.moveTo((dernier || p).x, (dernier || p).y); x.lineTo(p.x, p.y); x.stroke(); dernier = p;
    };
    const verifier = () => {
      const px = x.getImageData(0, 0, c.width, c.height).data; let vide = 0;
      for (let i = 3; i < px.length; i += 64) if (px[i] < 40) vide++;
      if (vide / (px.length / 64) > .5) { fini = true; c.style.opacity = 0; confettis(80); setTimeout(() => { c.remove(); const b = $('#vers-lettre'); b.hidden = false; if (!RM) b.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 600 }); }, 700); }
    };
    c.addEventListener('pointerdown', (e) => { bas = true; c.setPointerCapture(e.pointerId); dernier = null; gratte(e); });
    c.addEventListener('pointermove', gratte);
    c.addEventListener('pointerup', () => { bas = false; verifier(); });
    c.addEventListener('pointercancel', () => { bas = false; });
  };

  /* ================= 6. La lettre ================= */
  let lettreOuverte = false, frappe = null, toutDeSuite = false;
  const entrerLettre = () => { semerPetales($('#petales-lettre'), 10); $('#initiale').textContent = (C.moi || '♥').trim().charAt(0).toUpperCase() || '♥'; };
  $('#cachet').addEventListener('click', async () => {
    if (lettreOuverte) return; lettreOuverte = true;
    const cachet = $('#cachet');
    // Le cachet se brise en deux
    if (!RM) {
      const fond = getComputedStyle(cachet).backgroundImage;
      cachet.classList.add('casse'); cachet.innerHTML = '<i class="moitie"></i><i class="moitie"></i>';
      $$('.moitie', cachet).forEach((m, i) => { m.style.backgroundImage = fond; m.style.clipPath = i ? 'polygon(52% 0,100% 0,100% 100%,44% 100%,58% 50%)' : 'polygon(0 0,52% 0,58% 50%,44% 100%,0 100%)';
        m.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${i ? 70 : -70}px, 160px) rotate(${i ? 60 : -60}deg)`, opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }); });
    } else cachet.style.opacity = 0;
    $('#indication').style.opacity = 0;
    await attendre(350); $('#enveloppe').classList.add('ouverte');
    await attendre(1500);
    if (!RM) await $('#enveloppe').animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-30px) scale(1.15)', opacity: 0 }], { duration: 700, easing: 'ease-in', fill: 'forwards' }).finished;
    $('#env-zone').hidden = true;
    const l = $('#lecture'); l.hidden = false; requestAnimationFrame(() => l.classList.add('on'));
    ecrireLettre();
  });
  const ecrireLettre = () => {
    const el = $('#texte-lettre'), T = C.lettre || '';
    el.setAttribute('aria-label', T);
    let i = 0;
    const fin = () => { el.textContent = T; $('#tout-afficher').hidden = true; signer(); };
    if (RM || toutDeSuite) return fin();
    const pas = () => {
      if (toutDeSuite) return fin();
      i++; el.textContent = T.slice(0, i); el.insertAdjacentHTML('beforeend', '<span class="plume"></span>');
      if (i >= T.length) return fin();
      const c = T[i - 1];
      frappe = setTimeout(pas, c === '\n' ? 420 : /[.!?…]/.test(c) ? 340 : c === ',' ? 170 : hasard(28, 55));
      if (el.parentElement.parentElement.scrollHeight > innerHeight) el.lastChild.scrollIntoView({ block: 'nearest' });
    };
    pas();
  };
  const signer = async () => {
    const s = $('#signature'); $('text', s).textContent = '— ' + (C.signature || C.moi || '');
    await document.fonts.ready; s.classList.add('ecrit');
    await attendre(1800);
    const b = $('#vers-date'); b.hidden = false; if (!RM) b.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 600 });
  };
  $('#tout-afficher').addEventListener('click', () => { toutDeSuite = true; clearTimeout(frappe); $('#texte-lettre').textContent = C.lettre || ''; $('#tout-afficher').hidden = true; signer(); });
  $('#vers-date').addEventListener('click', () => aller('date'));

  /* ================= 7. On se fait un date ? (et tous nos dates) ================= */
  // choix = le date en cours de création ou de modification (id = date déjà enregistré)
  const choix = { id: '', jour: '', heure: '', activite: '', repas: '', sansRepas: false };
  let essaisNon = 0;
  const viderChoix = () => Object.assign(choix, { id: '', jour: '', heure: '', activite: '', repas: '', sansRepas: false });
  const scene = (html) => { const s = $('#scene-date'); s.innerHTML = html; s.scrollTop = 0; if (!RM) s.firstElementChild?.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.22,1,.36,1)' }); };
  const mesDates = () => (APERCU ? [] : (C.dates || []));
  const debutDate = (d) => new Date(`${d.jour}T${(d.heure || '19:00').padStart(5, '0')}`);
  const aVenir = (d) => debutDate(d).getTime() + 3 * 36e5 > Date.now();
  const prochain = () => mesDates().filter(aVenir)[0];
  const quoiDe = (d) => [d.activite, d.repas].filter(Boolean).join(' + ');
  const entrerDate = () => { if (mesDates().length) return nosDates(); if (!$('#scene-date').childElementCount) demander(); };
  const demander = () => {
    essaisNon = 0; viderChoix();
    scene(`<div><svg class="gros-coeur" aria-hidden="true"><use href="#coeur"/></svg>
      <h2>${echappe(C.prenom || 'Mon cœur')}, on se fait un date ?</h2>
      <p class="bulle-non" id="bulle-non" aria-live="polite"></p>
      <div class="zone-boutons"><button class="btn" id="oui">Oui !</button><button class="btn" id="non">Non</button></div></div>`);
    const non = $('#non'), oui = $('#oui');
    let derniereFuite = 0;
    const fuir = (e) => {
      if (essaisNon >= 5) return;
      e.preventDefault();
      if (performance.now() - derniereFuite < 450) return;
      derniereFuite = performance.now(); essaisNon++;
      const msgs = ['Hé, reviens !', 'Raté 😏', 'Tu es sûre ?', 'Réfléchis bien…', 'Le bouton a peur de toi'];
      $('#bulle-non').textContent = msgs[essaisNon - 1];
      if (essaisNon >= 5) { non.textContent = 'Oui 🙈'; non.style.transform = 'scale(1)'; return; }
      const r = non.getBoundingClientRect(), W = innerWidth, H = innerHeight, ro = oui.getBoundingClientRect();
      let x, y, k = 0;
      do { x = hasard(16, W - r.width - 16); y = hasard(H * .2, H - r.height - 40); k++; } while (k < 20 && Math.abs(x - ro.left) < r.width + 10 && Math.abs(y - ro.top) < r.height + 10);
      if (!non.classList.contains('fuit')) { non.style.left = r.left + 'px'; non.style.top = r.top + 'px'; non.classList.add('fuit'); non.offsetWidth; }
      non.style.left = x + 'px'; non.style.top = y + 'px';
      non.style.transform = `scale(${Math.pow(.86, essaisNon).toFixed(2)})`;
      oui.style.transform = `scale(${(1 + essaisNon * .12).toFixed(2)})`;
    };
    non.addEventListener('pointerdown', fuir);
    non.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') fuir(e); });
    non.addEventListener('click', (e) => { if (essaisNon >= 5 && performance.now() - derniereFuite > 450) dirOui(); else fuir(e); });
    oui.addEventListener('click', dirOui);
  };
  const dirOui = () => {
    $('#non')?.remove(); confettis(180); if (navigator.vibrate) navigator.vibrate([20, 60, 20]);
    scene(`<div><div style="font-size:64px" aria-hidden="true">🥳</div><h2>Pas possible. PAS POSSIBLE.</h2>
      <p style="color:var(--doux);margin:6px 0 22px">Je m'étais préparé à te supplier, franchement.</p><button class="btn" id="d-suite">Continuer →</button></div>`);
    $('#d-suite').onclick = quand;
  };
  // Un nouveau date, depuis la liste
  const nouveau = () => { viderChoix(); quand(); };
  const modifier = (d) => { viderChoix(); Object.assign(choix, d, { sansRepas: !d.repas && !!d.activite }); quand(); };
  const retourListe = () => (mesDates().length ? nosDates() : null);

  // Le jour, puis l'heure au curseur (il s'arrête sur les heures proposées dans l'admin)
  const quand = () => {
    const t = new Date(), min = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const heures = C.date.heures.length ? C.date.heures : ['19:00'];
    if (!heures.includes(choix.heure)) choix.heure = heures[Math.min(Math.floor(heures.length / 2), heures.length - 1)];
    const titre = choix.id ? 'On change quoi ?' : mesDates().length ? 'Un nouveau date ✨' : 'Alors… tu es libre quand ?';
    scene(`<div class="carte-date"><h3>${titre}</h3>
      <label for="d-jour">Le jour</label><input type="date" id="d-jour" min="${min}" value="${choix.jour}">
      <label for="d-heure">L'heure</label>
      <div class="curseur-heure">
        <output id="d-heure-vu" for="d-heure">${heureLisible(choix.heure)}</output>
        <input type="range" id="d-heure" min="0" max="${heures.length - 1}" step="1" value="${heures.indexOf(choix.heure)}" aria-valuetext="${heureLisible(choix.heure)}" ${heures.length < 2 ? 'disabled' : ''}>
        <div class="bornes" aria-hidden="true"><span>${heureLisible(heures[0])}</span><span>${heureLisible(heures[heures.length - 1])}</span></div>
      </div>
      <p class="erreur" id="d-err" role="alert"></p>
      <button class="btn" id="d-suite" style="width:100%;margin-top:6px">Suivant →</button>
      ${choix.id || mesDates().length ? `<div class="pied-date"><button class="lien" id="d-liste">← Nos dates</button>${choix.id ? '<button class="lien danger" id="d-annuler">Annuler ce date</button>' : ''}</div>` : ''}</div>`);
    const curseur = $('#d-heure');
    curseur.oninput = () => { choix.heure = heures[+curseur.value]; $('#d-heure-vu').textContent = heureLisible(choix.heure); curseur.setAttribute('aria-valuetext', heureLisible(choix.heure)); if (navigator.vibrate) navigator.vibrate(4); };
    $('#d-jour').oninput = () => { $('#d-err').textContent = ''; };
    $('#d-suite').onclick = () => { choix.jour = $('#d-jour').value; if (!choix.jour) { $('#d-err').textContent = 'Choisis un jour 😘'; return; } (C.date.activites || []).length ? activite() : repas(); };
    if ($('#d-liste')) $('#d-liste').onclick = nosDates;
    if ($('#d-annuler')) $('#d-annuler').onclick = annuler;
  };
  // « On fait quoi ? » : une grille d'activités réglée dans l'admin
  const grille = (liste, choisi) => liste.map(r => `<button type="button" data-v="${echappe(r.nom)}" aria-pressed="${r.nom === choisi}"><span aria-hidden="true">${echappe(r.icone)}</span>${echappe(r.nom)}</button>`).join('');
  const activite = () => {
    scene(`<div style="width:100%;max-width:440px"><h2>On fait quoi ?</h2><p style="color:var(--doux);margin:0 0 18px">Ce qui te ferait plaisir.</p>
      <div class="repas activites" role="group" aria-label="Choix de l'activité">${grille(C.date.activites, choix.activite)}</div>
      <p class="erreur" id="d-err" role="alert"></p>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:8px"><button class="lien" id="d-retour">← Retour</button><button class="btn" id="d-suite">Suivant →</button></div></div>`);
    $('.activites').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; choix.activite = b.dataset.v; $$('.activites button').forEach(x => x.setAttribute('aria-pressed', x === b)); pluieDeCoeurs(b, 6); $('#d-err').textContent = ''; };
    $('#d-retour').onclick = quand;
    $('#d-suite').onclick = () => { if (!choix.activite) { $('#d-err').textContent = 'Choisis ce qui te tente ✨'; return; } C.date.repas.length ? repas() : enregistrer(); };
  };
  // « On mange quoi ? » avec une vraie case « Pas de repas » quand il y a une activité
  const repas = () => {
    const avecActivite = (C.date.activites || []).length > 0;
    const R = C.date.repas.length ? C.date.repas : [{ icone: '✨', nom: 'Surprise' }];
    const tuiles = R.map(r => `<button type="button" data-r="${echappe(r.nom)}" aria-pressed="${!choix.sansRepas && r.nom === choix.repas}"><span aria-hidden="true">${echappe(r.icone)}</span>${echappe(r.nom)}</button>`).join('')
      + (avecActivite ? `<button type="button" data-r="" class="sans" aria-pressed="${choix.sansRepas}"><span aria-hidden="true">🙅‍♀️</span>Pas de repas</button>` : '');
    scene(`<div style="width:100%;max-width:420px"><h2>On mange quoi ?</h2><p style="color:var(--doux);margin:0 0 18px">Choisis, je m'occupe du reste.</p>
      <div class="repas" role="group" aria-label="Choix du repas">${tuiles}</div>
      <p class="erreur" id="d-err" role="alert"></p>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:8px"><button class="lien" id="d-retour">← Retour</button><button class="btn" id="d-suite">${choix.id ? 'Enregistrer' : "C'est un date !"}</button></div></div>`);
    $('.repas').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; choix.repas = b.dataset.r; choix.sansRepas = !b.dataset.r; $$('.repas button').forEach(x => x.setAttribute('aria-pressed', x === b)); pluieDeCoeurs(b, 6); $('#d-err').textContent = ''; };
    $('#d-retour').onclick = avecActivite ? activite : quand;
    $('#d-suite').onclick = () => { if (!choix.repas && !choix.sansRepas) { $('#d-err').textContent = 'Choisis ce qui te fait envie 🍽️'; return; } enregistrer(); };
  };
  const jourLong = (j) => new Date(j + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const heureLisible = (h) => h ? h.replace(':', ' h ').replace(' h 00', ' h') : '';
  // Le date dans son agenda : Calendrier de l'iPhone (.ics) ou Google Agenda (Android, ordinateur)
  const lienAgenda = (d) => {
    const [h, m] = (d.heure || '19:00').split(':').map(Number), [a, mo, j] = d.jour.split('-').map(Number);
    const debut = Date.UTC(a, mo - 1, j, h + 10, m), f = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); // Tahiti = UTC-10
    if (IOS) return '/api/charlize/agenda.ics?' + new URLSearchParams({ jour: d.jour, heure: d.heure || '19:00', activite: d.activite || '', repas: d.repas || '' });
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: `Date avec ${C.moi || 'toi'} 💗`,
      dates: `${f(debut)}/${f(debut + 3 * 36e5)}`, details: quoiDe(d) ? `Au programme : ${quoiDe(d)} 💗` : 'Notre date 💗', ctz: 'Pacific/Tahiti' });
  };
  // Enregistre (nouveau ou modifié), puis montre le billet
  const enregistrer = async () => {
    const neuf = !choix.id, d = { id: choix.id, jour: choix.jour, heure: choix.heure, activite: choix.activite, repas: choix.sansRepas ? '' : choix.repas };
    const b = $('#d-suite'); if (b) { b.disabled = true; b.textContent = 'Un instant…'; }
    let message = '';
    if (APERCU) message = 'Aperçu : rien n’a été envoyé.';
    else {
      try {
        const r = await fetch('/api/charlize/reponse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
        const x = await r.json();
        if (!r.ok) throw new Error(x.erreur || 'oups');
        C.dates = x.dates; d.id = x.date.id;
        message = neuf ? `${C.moi || 'Il'} a reçu ta réponse 💌` : 'Date modifié ✓';
      } catch (e) {
        if (b) { b.disabled = false; b.textContent = 'Réessayer'; }
        $('#d-err').textContent = e.message && e.message !== 'oups' ? e.message : 'Pas de réseau… réessaie dans un instant'; return;
      }
    }
    billet(d, { fete: neuf, message });
  };
  // Le billet : clair, avec un seul bouton d'envoi qui ouvre un petit menu
  const billet = (d, { fete = false, message = '' } = {}) => {
    if (fete) confettis(200);
    const quoi = quoiDe(d);
    const plan = `C'est un date ! ${jourLong(d.jour)} à ${heureLisible(d.heure)}${quoi ? ', ' + quoi : ''}. Tu passes me chercher ? ❤️`;
    const num = (C.date.numero || '').replace(/[^\d+]/g, '');
    const options = [
      num && C.date.whatsapp ? `<a href="https://wa.me/${num.replace('+', '')}?text=${encodeURIComponent(plan)}" target="_blank" rel="noopener"><span aria-hidden="true">💬</span>WhatsApp</a>` : '',
      num ? `<a href="sms:${num}${IOS ? '&' : '?'}body=${encodeURIComponent(plan)}"><span aria-hidden="true">✉️</span>SMS</a>` : '',
      `<button type="button" id="copier"><span aria-hidden="true">📋</span>Copier le plan</button>`
    ].join('');
    scene(`<div style="display:grid;justify-items:center;width:100%">
      <div class="billet"><div class="haut"><small>ENTRÉE POUR DEUX</small><h3>C'est un date !</h3></div>
        <div class="infos"><div><small>QUAND</small><b>${echappe(jourLong(d.jour))}</b></div><div><small>À</small><b>${echappe(heureLisible(d.heure))}</b></div>
        ${d.activite ? `<div><small>ON FAIT</small><b>${echappe(d.activite)}</b></div>` : ''}${d.repas ? `<div><small>ON MANGE</small><b>${echappe(d.repas)}</b></div>` : ''}<div><small>AVEC</small><b>${echappe(C.moi || 'moi')}</b></div></div>
        <div class="bas">Sois prête, je passe te chercher 🚗</div></div>
      <div class="envoyer">
        <button class="btn" id="envoyer" aria-expanded="false" aria-controls="menu-envoi">💌 Envoyer à ${echappe(C.moi || 'moi')}</button>
        <div class="menu-envoi" id="menu-envoi" hidden>${options}</div>
        <div class="deux">
          <a class="btn clair" href="${lienAgenda(d)}" ${IOS ? '' : 'target="_blank" rel="noopener"'}>📅 Agenda</a>
          ${d.id || APERCU ? '<button class="btn clair" id="modifier">✏️ Modifier</button>' : ''}
        </div>
        <p class="note-recue" id="recue" aria-live="polite">${echappe(message)}</p>
        ${mesDates().length ? `<button class="lien centre-lien" id="vers-liste">Tous nos dates →</button>` : ''}
      </div></div>`);
    $('#envoyer').onclick = () => {
      const m = $('#menu-envoi'), ouvert = m.hidden;
      m.hidden = !ouvert; $('#envoyer').setAttribute('aria-expanded', ouvert);
      if (ouvert && !RM) m.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
    };
    $('#copier').onclick = async () => { try { await navigator.clipboard.writeText(plan); $('#recue').textContent = 'Copié ! Colle-le dans ton message 💬'; } catch { $('#recue').textContent = plan; } };
    if ($('#modifier')) $('#modifier').onclick = () => modifier(d);
    if ($('#vers-liste')) $('#vers-liste').onclick = nosDates;
  };
  const annuler = async () => {
    if (!choix.id || !confirm('Annuler ce date ?')) return;
    try {
      const r = await fetch('/api/charlize/supprimer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: choix.id }) });
      if (r.ok) { C.dates = (await r.json()).dates; viderChoix(); mesDates().length ? nosDates() : demander(); }
    } catch { $('#d-err').textContent = 'Pas de réseau… réessaie dans un instant'; }
  };
  // Tous nos dates : à venir (avec le compte à rebours) et souvenirs
  const rebours = (d) => {
    const ms = debutDate(d) - Date.now();
    if (ms <= 0) return 'Aujourd’hui !';
    const j = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5);
    return j ? `J-${j}` : `Dans ${h} h`;
  };
  const nosDates = () => {
    const l = mesDates(), venir = l.filter(aVenir), passes = l.filter(d => !aVenir(d)).reverse();
    const carte = (d, passe) => `<button type="button" class="carte-mini ${passe ? 'passe' : ''}" data-id="${d.id}">
        <span class="quand"><b>${echappe(jourLong(d.jour))}</b><small>${echappe(heureLisible(d.heure))}${quoiDe(d) ? ' · ' + echappe(quoiDe(d)) : ''}</small></span>
        <span class="compte">${passe ? '♥' : rebours(d)}</span></button>`;
    scene(`<div style="width:100%;max-width:440px;text-align:left">
      <h2 style="text-align:center">Nos dates</h2>
      <p style="color:var(--doux);margin:0 0 18px;text-align:center">${venir.length ? 'Touche un date pour voir le billet ou le modifier.' : 'Aucun date prévu… on en organise un ?'}</p>
      <button class="btn" id="d-nouveau" style="width:100%;margin-bottom:18px">+ Planifier un nouveau date</button>
      ${venir.length ? `<div class="liste-dates">${venir.map(d => carte(d, false)).join('')}</div>` : ''}
      ${passes.length ? `<h3 class="souvenirs">Nos souvenirs</h3><div class="liste-dates">${passes.map(d => carte(d, true)).join('')}</div>` : ''}
    </div>`);
    $('#d-nouveau').onclick = nouveau;
    $('#scene-date').querySelectorAll('.carte-mini').forEach(b => b.onclick = () => billet(l.find(d => d.id === b.dataset.id)));
  };

  /* ================= Retour : elle rouvre le lien ================= */
  let reboursMinuteur = null;
  const ecranRetour = () => {
    montrer('s-retour');
    $('#t-retour').textContent = `Re-coucou${C.surnom ? ' ' + C.surnom : ''} 💗`;
    const tic = () => {
      const r = prochain();
      if (!r) { $('#retour-date').innerHTML = '<p style="color:var(--doux);margin:6px 0 18px">Tu peux tout revivre, ou organiser notre prochain date.</p>'; return clearInterval(reboursMinuteur); }
      const ms = debutDate(r) - Date.now();
      if (ms <= 0) { $('#retour-date').innerHTML = `<div class="rebours"><span class="main" style="font-size:1.5rem">Notre date</span><b>C'est maintenant !</b></div>`; return; }
      const j = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
      $('#retour-date').innerHTML = `<div class="rebours"><span class="main" style="font-size:1.5rem">Notre prochain date, ${echappe(jourLong(r.jour))}</span><b>${j ? `J-${j}` : `${h} h ${m} min`}</b><span>${j ? `et ${h} h ${m} min` : 'tiens-toi prête'}</span></div>`;
    };
    tic(); clearInterval(reboursMinuteur); reboursMinuteur = setInterval(tic, 30000);
    $('#vers-dates').textContent = mesDates().length ? '📅 Nos dates' : '📅 Organiser un date';
    $('#chemins').innerHTML = [['histoire', 'Notre histoire'], ['quiz', 'Le quiz'], ['lettre', 'Ta lettre']]
      .map(([e, l]) => `<button type="button" data-aller="${e}">${l}</button>`).join('');
  };
  $('#chemins').addEventListener('click', (e) => { const b = e.target.closest('[data-aller]'); if (!b) return; debloquerAudio(); lancerMusique(); ETAPES.forEach(x => vues.add(x)); aller(b.dataset.aller); });
  $('#revivre').addEventListener('click', () => { debloquerAudio(); spectacle(); });
  $('#vers-dates').addEventListener('click', () => { ETAPES.forEach(x => vues.add(x)); aller('date'); });

  /* ================= Le grand moment ================= */
  const precharger = () => Promise.race([Promise.all([...C.polaroids.map(p => p.photo), ...C.frise.map(f => f.photo)].filter(Boolean).map(chargerImage)), attendre(6000)]);
  const charger = async () => { const r = await fetch('/api/charlize', { cache: 'no-store' }); if (!r.ok) { const d = await r.json().catch(() => ({})); longueur = d.longueur || 4; return false; } C = await r.json(); return true; };
  const preparerTout = () => { preparerHistoire(); };
  const spectacle = async () => {
    const pret = precharger();
    lancerMusique();
    $('#barre').hidden = true;
    await murDeFleurs(pret, () => { montrer('s-revel'); preparerRevel(); });
    animerRevel();
  };
  const ouvrir = async () => {
    envoi = true;
    $('#coeur-code').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 500, fill: 'forwards' });
    const ok = C || await charger();
    if (!ok) { envoi = false; $('#taquin').textContent = 'Oups, réessaie'; saisie = ''; dessinerPoints(); return; }
    preparerTout(); spectacle();
  };

  // Au chargement : déjà ouvert sur ce téléphone ? → écran de retour ; sinon le clavier
  if (APERCU) $('#bandeau-apercu').hidden = false;
  (async () => {
    try {
      if (await charger() && !APERCU) {
        preparerTout();
        // landrypf.com/charlize#dates : directement à la liste de nos dates
        if (location.hash === '#dates') { ETAPES.forEach(x => vues.add(x)); montrer('s-date'); majProgres('date'); return entrerDate(); }
        return ecranRetour();
      }
    } catch {}
    preparerClavier(); montrer('s-code');
  })();
})();
