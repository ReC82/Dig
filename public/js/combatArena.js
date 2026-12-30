/**
 * combatArena.js — Scène de combat des Diglings (#198) : deux créatures posées au sol et les gestes d'un tour. RENDU SEULEMENT :
 * le tour est déjà joué par le serveur, `play` rejoue ses événements et n'en invente aucun ; scène quittée ou onglet caché = tout s'écourte.
 *
 * Ancrage : `ground` donne le point de sol de chaque camp (en % du décor, qui n'est jamais recadré sans lui). Les pattes sont
 * trouvées dans l'image elle-même (dernière ligne opaque), donc toute illustration, même changée dans l'atelier, touche le sol.
 * Gestes et projectiles : tables GESTURES et ORBS, à compléter pour un futur combat, sans autre code.
 * Mouvement réduit ou « Animer mes Diglings » coupé : mêmes poses, mêmes chiffres, aucun déplacement.
 */
const DigCombatArena = (() => {
  'use strict';
  /** Durées en ms. `reach` : part de la distance parcourue vers l'adversaire. `big` : coup puissant. */
  const GESTURES = {
    attack: { kind: 'dash', pre: 140, go: 150, hold: 60, back: 250, reach: 0.44 },
    strike: { kind: 'dash', pre: 140, go: 150, hold: 60, back: 250, reach: 0.44 },
    smash:  { kind: 'dash', pre: 260, go: 140, hold: 80, back: 280, reach: 0.52, big: true },
    skill:  { kind: 'orb', pre: 200, go: 360, back: 220, big: true },
    roll:   { kind: 'dash', pre: 200, go: 260, hold: 60, back: 260, reach: 0.5, big: true, roll: true },
    charge: { kind: 'dash', pre: 220, go: 150, hold: 70, back: 270, reach: 0.5, big: true },
    gather: { kind: 'gather', ms: 560 },
    guard:  { kind: 'stance', ms: 240 },
    shell:  { kind: 'stance', ms: 300 },
    heal:   { kind: 'heal', ms: 620 },     // #232 : soin sur soi
    thorns: { kind: 'thorns', ms: 200 },   // #232 : coup rendu, sans geste
  };
  /** Compétences au contact, d'après leur nom ; toutes les autres partent en projectile. Une protection sans coup garde le geste de la garde (#255). */
  const MELEE = { roulade_mousse: 'roll', roulade_carapace: 'roll', roulade_basalte: 'roll', charge_argile: 'charge', morsure_givre: 'charge',
    frappe_fissurante: 'charge', voile_mineral: 'charge', rempart_astral: 'charge',
    heurt_argile: 'charge', elan_echo: 'charge', concentration: 'gather' };   // #232 : compétences apprises
  /** Compétences qui protègent (#232) : le dôme de la garde s'affiche pendant leur tour. */
  const WARDS = ['voile_mineral', 'rempart_astral'];
  /** Projectile par compétence : cœur, corps, halo. Compétence absente : couleur de l'espèce. */
  const ORBS = { boule_opale: ['#ffffff', 'conic-gradient(#bff6ff, #e6c9ff, #fff3c4, #bdf5d8, #bff6ff)', '#d9c8ff'],
    ronce_vive: ['#f3ffd6', 'repeating-conic-gradient(#3f7d33 0 30deg, #8ed06f 30deg 60deg)', '#8ed06f'],
    eclat_schiste: ['#f1e6d6', 'repeating-conic-gradient(#6b5a4a 0 40deg, #b89c7c 40deg 80deg)', '#c9ad8a'], onde_cavernes: ['#ffffff', 'conic-gradient(#1d7f96, #7fe9f2, #2aa4b8, #1d7f96)', '#7fe9f2'],
    flamme_forge: ['#fff6c8', 'conic-gradient(#ff5a1f, #ffd24a, #ff8a3c, #ff5a1f)', '#ffb04a'], aiguille_polaire: ['#ffffff', 'conic-gradient(#8fd8f0, #f3fdff, #8fd8f0)', '#c9f2ff'],
    rafale_cisaillante: ['#ffffff', 'repeating-conic-gradient(#e6f7fb 0 24deg, #9cc6d4 24deg 48deg)', '#e6f7fb'], arc_profondeurs: ['#ffffff', 'repeating-conic-gradient(#ffe45c 0 18deg, #6b4dff 18deg 36deg)', '#ffe45c'],
    rayon_prismatique: ['#ffffff', 'conic-gradient(#ff5fc8, #ffd84a, #4fe3ff, #ff5fc8)', '#ffd6f3'],
    elan_cristallin: ['#ffffff', 'conic-gradient(#ff9df5, #a35bff, #ffd6fb, #7d3fe0, #ff9df5)', '#e29bff'] };
  const FEET = { foot: 0.875, cx: 0.5, width: 0.56, top: 0.12 };   // cadrage habituel des illustrations, avant lecture de l'image
  const feet = new Map();

  const el = (cls, text) => { const e = document.createElement('span'); e.className = cls; if (text != null) e.textContent = text; return e; };
  const calm = () => (typeof DiglingAnim !== 'undefined' ? !DiglingAnim.active() : matchMedia('(prefers-reduced-motion: reduce)').matches);

  /** Contact au sol d'une image RGBA carrée de côté `n` : bas de la silhouette, centre et largeur de l'appui, haut du corps (0 à 1). */
  function contact(px, n) {
    const row = y => { let a = -1, b = -1; for (let x = 0; x < n; x++) if (px[(y * n + x) * 4 + 3] > 90) { if (a < 0) a = x; b = x; } return a < 0 ? null : [a, b]; };
    let top = 0, foot = n - 1;
    while (top < n && !row(top)) top++;
    if (top === n) return FEET;
    while (!row(foot)) foot--;
    let a = n, b = 0;
    for (let y = Math.ceil(foot - (foot - top) * 0.22); y <= foot; y++) { const r = row(y); if (r) { a = Math.min(a, r[0]); b = Math.max(b, r[1]); } }
    return { foot: (foot + 1) / n, cx: (a + b + 1) / 2 / n, width: Math.max(0.3, (b - a + 1) / n), top: top / n };
  }
  function measure(img) {
    if (feet.has(img.src)) return feet.get(img.src);
    let r = FEET;
    try {
      const n = 96, c = document.createElement('canvas'); c.width = c.height = n;
      const g = c.getContext('2d', { willReadFrequently: true }), k = n / Math.max(img.naturalWidth, img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      g.drawImage(img, (n - w) / 2, (n - h) / 2, w, h); r = contact(g.getImageData(0, 0, n, n).data, n);
    } catch (_) { /* image illisible : cadrage habituel */ }
    feet.set(img.src, r); return r;
  }
  function picture(src, cls, done) {
    const i = document.createElement('img'); i.alt = ''; i.className = cls; i.decoding = 'sync';
    i.addEventListener('load', () => done(measure(i)), { once: true }); i.src = src;
    if (i.complete && i.naturalWidth) done(measure(i));
    return i;
  }

  /** Un camp : point de sol > déplacement (l'ombre suit) > corps (se tasse sur ses pattes) > orientation > image. */
  function actor(side, f, at) {
    const root = el(`ca-actor is-${side}`), move = el('ca-move'), shadow = el('ca-shadow'), body = el('ca-body'), turn = el('ca-turn');
    root.style.left = `${at[0]}%`; root.style.top = `${at[1]}%`;
    const flip = (f.facing || 'left') === (side === 'me' ? 'left' : 'right');   // les adversaires se regardent
    if (flip) turn.classList.add('is-flip');
    const a = { side, root, move, body, down: false, feet: FEET };
    const settle = m => {
      a.feet = m; const cx = flip ? 1 - m.cx : m.cx;
      root.style.setProperty('--foot', m.foot); root.style.setProperty('--cx', cx); root.style.setProperty('--sw', m.width);
      if (a.pose) place(a.pose, a.poseFeet);
    };
    const place = (img, p) => { img.style.transform = `translate(${((a.feet.cx - p.cx) * 100).toFixed(2)}%, ${((a.feet.foot - p.foot) * 100).toFixed(2)}%)`; };
    settle(FEET);
    if (f.image) {
      const img = picture(f.image, 'ca-img', settle);
      turn.appendChild(f.anim && typeof DiglingAnim !== 'undefined' ? DiglingAnim.wrap(img, f.anim) : img);
      if (f.poses && f.poses.shell) {
        const p = picture(f.poses.shell, 'ca-pose', m => { a.poseFeet = m; if (a.pose) place(a.pose, m); });
        a.pose = p; a.poseFeet = a.poseFeet || FEET; place(p, a.poseFeet);
        p.addEventListener('error', () => { p.remove(); a.pose = null; root.classList.remove('has-ball'); });
        root.classList.add('has-ball'); turn.appendChild(p);
      }
    } else { const i = el('ca-icon', f.icon || '🦎'); turn.appendChild(i); }
    body.append(turn, el('ca-dome')); move.append(shadow, body); root.appendChild(move);
    return a;
  }

  /**
   * @param {{image:string, ground:{me:number[],foe:number[]}, me:object, foe:object, boss?:boolean, shieldIcon?:()=>Node}} o
   * `me` / `foe` : { image, icon, color, facing, anim?, poses?, skillId? }
   */
  function build(o) {
    const scene = el('ca-scene'); scene.style.backgroundImage = `url("${o.image}")`;
    const who = { foe: actor('foe', o.foe, o.ground.foe), me: actor('me', o.me, o.ground.me) };
    if (o.boss) who.foe.root.classList.add('is-boss');
    scene.append(who.foe.root, who.me.root);

    /** Point du corps en px du décor : 0 = au sol, 1 = haut de la créature. */
    const point = (a, up) => { const sz = a.body.offsetWidth; return [a.root.offsetLeft, a.root.offsetTop - sz * (a.feet.foot - a.feet.top) * up]; };
    const run = (node, frames, opts) => (node.animate ? node.animate(frames, { easing: 'ease-out', ...opts }) : null);
    function fx(cls, [x, y], frames, ms, opts = {}) {
      const n = el(`ca-fx ${cls}`); n.style.left = `${x}px`; n.style.top = `${y}px`; n.setAttribute('aria-hidden', 'true');
      if (opts.size) n.style.width = n.style.height = `${opts.size}px`;
      if (opts.paint) opts.paint(n);
      scene.appendChild(n);
      const a = frames && !calm() ? run(n, frames, { duration: ms, delay: opts.delay || 0, fill: 'both', easing: opts.easing || 'ease-out' }) : null;
      if (a) a.finished.then(() => n.remove(), () => n.remove()); else setTimeout(() => n.remove(), Math.max(ms, 420));
      return n;
    }
    function dust(a, dir, big) {
      if (calm()) return;
      const [x, y] = point(a, 0), sz = a.body.offsetWidth;
      for (let i = 0; i < (big ? 5 : 3); i++) {
        const dx = dir * sz * (0.12 + i * 0.09);
        fx('ca-dust', [x + dx * 0.4, y], [{ opacity: 0.75, transform: 'translate(-50%, -60%) scale(0.4)' }, { opacity: 0, transform: `translate(calc(-50% + ${dx}px), -${90 + i * 18}%) scale(1.25)` }], 420, { size: sz * (big ? 0.2 : 0.15), delay: i * 25 });
      }
    }
    function number(a, e, big) {
      const [x, y] = point(a, 0.95), rise = d => [{ opacity: 0, transform: `translate(-50%, ${d - 30}%) scale(0.8)` }, { opacity: 1, transform: `translate(-50%, ${d - 80}%)`, offset: 0.25 }, { opacity: 1, transform: `translate(-50%, ${d - 110}%)`, offset: 0.8 }, { opacity: 0, transform: `translate(-50%, ${d - 120}%)` }];
      if (e.damage > 0) fx(`wc-dmg${big ? ' is-big' : ''}`, [x, y], rise(0), 760).textContent = `−${e.damage}`;
      if (e.absorbed > 0) { const n = fx('wc-abs', [x, y], rise(e.damage > 0 ? 120 : 0), 760); if (o.shieldIcon) n.appendChild(o.shieldIcon()); n.append(`−${e.absorbed}`); if (e.damage > 0) n.classList.add('is-below'); }
    }
    /** Impact sur la cible : étincelle, recul au sol. Cible protégée : éclat bleu, presque pas de recul. */
    function impact(a, e, big, tint) {
      const guarded = a.root.classList.contains('is-guard') || a.root.classList.contains('is-ball'), away = a.side === 'me' ? -1 : 1, sz = a.body.offsetWidth;
      const [x, y] = point(a, 0.5), size = sz * (guarded ? 0.34 : big ? 0.62 : 0.46);
      fx(`ca-spark${guarded ? ' is-block' : ''}`, [x - away * sz * 0.22, y], [{ opacity: 0.9, transform: 'translate(-50%, -50%) scale(0.3)' }, { opacity: 0.95, transform: 'translate(-50%, -50%) rotate(12deg) scale(1)', offset: 0.45 }, { opacity: 0, transform: 'translate(-50%, -50%) rotate(20deg) scale(1.15)' }], 340, { size, paint: tint && !guarded ? n => n.style.setProperty('--spark', tint) : null });
      number(a, e, big);
      if (calm()) return;
      const back = away * sz * (guarded ? 0.03 : big ? 0.16 : 0.09);
      run(a.move, [{ transform: 'none' }, { transform: `translateX(${back}px)`, offset: 0.3 }, { transform: 'none' }], { duration: 320 });
      run(a.body, [{ transform: 'none' }, { transform: guarded ? 'scale(1.03, 0.96)' : `scale(1.05, 0.9) skewX(${-away * 5}deg)`, offset: 0.3 }, { transform: 'none' }], { duration: 320 });
      if (!guarded) dust(a, away, big);
    }

    /** Rejoue un tour. `alive` : false dès que la scène n'est plus celle du joueur ; `onHit(camp touché, événement)` met les jauges à jour. */
    async function play({ events, intent, action, alive, onHit, onHeal }) {
      const covered = action === 'guard' || (action === 'skill' && events.some(e => WARDS.includes(e.ability)));
      const wait = ms => new Promise(res => {
        const end = performance.now() + ms;
        (function tick() { const left = end - performance.now(); if (left <= 0 || document.hidden || !alive()) res(); else setTimeout(tick, Math.min(left, 100)); })();
      });
      const stance = (a, on) => { a.root.classList.toggle(a.side === 'me' ? 'is-guard' : 'is-ball', on); if (!calm()) run(a.body, on ? [{ transform: 'scale(1.08, 0.8)' }, { transform: 'scale(0.97, 1.04)', offset: 0.6 }, { transform: 'none' }] : [{ transform: 'scale(1.06, 0.84)' }, { transform: 'none' }], { duration: 200 }); };
      // Postures d'abord : elles réduisent les dégâts du tour entier, quel que soit l'ordre des gestes.
      if (covered) stance(who.me, true);
      if (intent === 'shell') stance(who.foe, true);
      if (covered || intent === 'shell') await wait(200);
      for (const e of events) {
        if (!alive()) return;
        const a = who[e.who], b = who[e.who === 'me' ? 'foe' : 'me'], spec = a.side === 'me' ? o.me : o.foe, hits = e.damage !== undefined, sk = e.ability || (e.act === 'skill' ? spec.skillId : null), g = (e.heal !== undefined && !hits && GESTURES.heal) || GESTURES[(sk && (e.act !== 'guard' || hits) && MELEE[sk]) || (e.ability && e.act === 'attack' ? 'skill' : e.act)] || GESTURES.strike, still = calm();
        const [ax, ay] = point(a, 0), [bx, by] = point(b, 0), dx = bx - ax, dy = by - ay, dir = Math.sign(dx);
        let rest = 0;
        if (g.kind === 'stance') {
          if (!still) run(a.root.querySelector('.ca-dome'), [{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.5 }, { transform: 'scale(1)' }], { duration: g.ms });
          rest = g.ms;
        } else if (g.kind === 'heal') {
          const [x, y] = point(a, 0.6), sz = a.body.offsetWidth;
          if (onHeal) onHeal(a.side, e);
          fx('wc-dmg wc-heal', point(a, 0.95), [{ opacity: 0, transform: 'translate(-50%, 0) scale(0.8)' }, { opacity: 1, transform: 'translate(-50%, -60%)', offset: 0.3 }, { opacity: 0, transform: 'translate(-50%, -130%)' }], 900).textContent = `+${e.heal}`;
          if (!still) {
            run(a.body, [{ transform: 'none' }, { transform: 'scale(0.96, 1.06)', offset: 0.4 }, { transform: 'none' }], { duration: g.ms });
            for (let i = 0; i < 6; i++) fx('ca-mote', [x + (i - 2.5) * sz * 0.13, y + sz * 0.3], [{ opacity: 0, transform: 'translate(-50%, 0) scale(0.5)' }, { opacity: 0.95, transform: 'translate(-50%, -60%) scale(1)', offset: 0.35 }, { opacity: 0, transform: `translate(-50%, -${260 + i % 3 * 90}%) scale(0.6)` }], g.ms, { size: sz * 0.1, delay: i * 45 });
          }
          rest = g.ms + 160;
        } else if (g.kind === 'thorns') {
          if (hits) { onHit(b.side, e); impact(b, e, false, '#8ed06f'); }
          rest = still ? 480 : 420;
        } else if (g.kind === 'gather') {
          a.root.classList.add('is-charge');
          if (!still) {
            run(a.move, [{ transform: 'none' }, { transform: `translateX(${-dir * a.body.offsetWidth * 0.13}px)`, offset: 0.35 }, { transform: `translateX(${-dir * a.body.offsetWidth * 0.13}px)`, offset: 0.75 }, { transform: 'none' }], { duration: g.ms, easing: 'ease-in-out' });
            run(a.body, [{ transform: 'none' }, { transform: `scale(1.08, 0.86) skewX(${dir * 4}deg)`, offset: 0.4 }, { transform: `scale(1.1, 0.83) skewX(${dir * 4}deg)`, offset: 0.75 }, { transform: 'none' }], { duration: g.ms, easing: 'ease-in-out' });
            dust(a, -dir, true);
          }
          await wait(g.ms); a.root.classList.remove('is-charge');
        } else if (g.kind === 'orb') {
          const from = point(a, 0.55), to = point(b, 0.5), size = a.body.offsetWidth * 0.3, orb = ORBS[sk] || ['#ffffff', spec.color || '#9ad7ff', spec.color || '#9ad7ff'];
          const paint = n => { n.style.setProperty('--core', orb[0]); n.style.setProperty('--orb', orb[1]); n.style.setProperty('--halo', orb[2]); };
          if (!still) {
            const x0 = from[0] + dir * a.body.offsetWidth * 0.36, tx = to[0] - x0, ty = to[1] - from[1], lift = a.body.offsetWidth * 0.22, total = g.pre + g.go, p = g.pre / total;
            const at = (k, s) => `translate(calc(-50% + ${(tx * k).toFixed(1)}px), calc(-50% + ${(ty * k - lift * 4 * k * (1 - k)).toFixed(1)}px)) rotate(${Math.round(dir * 300 * k)}deg) scale(${s})`;
            run(a.body, [{ transform: 'none' }, { transform: `scale(1.06, 0.88) skewX(${dir * 4}deg)`, offset: 0.7 * p }, { transform: `scale(0.97, 1.05) skewX(${-dir * 6}deg)`, offset: p }, { transform: 'none' }], { duration: total });
            for (let i = 3; i >= 0; i--) {   // traînée puis boule, de l'arrière vers l'avant
              fx(`ca-orb${i ? ' is-trail' : ''}`, [x0, from[1]], [{ opacity: 0, transform: at(0, 0.2) }, { opacity: i ? 0 : 1, transform: at(0, 1), offset: p }, ...[0.25, 0.5, 0.75, 1].map(k => ({ opacity: i ? 0.5 - i * 0.12 : 1, transform: at(k, 1 - i * 0.18), offset: p + (1 - p) * k }))], total, { size, paint, delay: i * 32, easing: 'linear' });
            }
            await wait(total);
          } else fx('ca-orb', to, null, 420, { size, paint });
          if (!alive()) return;
          if (hits) { onHit(b.side, e); impact(b, e, true, orb[2]); }
          rest = still ? 480 : g.back + 100;
        } else {
          const step = k => `translate(${(dx * g.reach * k).toFixed(1)}px, ${(dy * g.reach * k).toFixed(1)}px)`, total = g.pre + g.go + g.hold + g.back, t = [g.pre, g.pre + g.go, g.pre + g.go + g.hold].map(x => x / total);
          if (!still) {
            a.root.classList.add('is-front');
            run(a.move, [{ transform: 'none' }, { transform: step(g.big ? -0.22 : -0.14), offset: t[0], easing: 'ease-in' }, { transform: step(1), offset: t[1] }, { transform: step(1), offset: t[2], easing: 'ease-in-out' }, { transform: 'none' }], { duration: total });
            const c = a.body.offsetWidth * (a.feet.foot - a.feet.top) / 2, spin = k => `translateY(${-c}px) rotate(${dir * 360 * k}deg) translateY(${c}px)`;   // tourne sur son centre, sans quitter le sol
            if (g.roll) run(a.body, [{ transform: spin(0) }, { transform: spin(0), offset: t[0], easing: 'linear' }, { transform: spin(1), offset: t[1] }, { transform: spin(1) }], { duration: total });
            else run(a.body, [{ transform: 'none' }, { transform: `scale(1.07, 0.88) skewX(${dir * 4}deg)`, offset: t[0] }, { transform: `scale(1.05, 0.96) skewX(${-dir * 7}deg)`, offset: t[1] }, { transform: 'none' }], { duration: total });
            await wait(g.pre); dust(a, -dir, g.big); await wait(g.go);
          }
          if (!alive()) return;
          if (hits) { onHit(b.side, e); impact(b, e, !!g.big); }
          rest = still ? 480 : g.hold + g.back;
        }
        await wait(rest); a.root.classList.remove('is-front');
        if (hits && e.left <= 0) {
          b.root.classList.add('is-down');
          if (!still) run(a.body, [{ transform: 'none' }, { transform: 'scale(1.06, 0.92)', offset: 0.3 }, { transform: 'scale(0.96, 1.07)', offset: 0.6 }, { transform: 'none' }], { duration: 420 });
          await wait(460);
        }
      }
      if (!alive()) return;
      if (who.me.root.classList.contains('is-guard')) stance(who.me, false);
      if (who.foe.root.classList.contains('is-ball') && !who.foe.root.classList.contains('is-down')) stance(who.foe, false);
      if (covered || intent === 'shell') await wait(160);
    }
    return { node: scene, play };
  }
  return { build, contact, calm, GESTURES, MELEE, ORBS };
})();
if (typeof module !== 'undefined') module.exports = DigCombatArena;
