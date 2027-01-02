/**
 * magic.js — magie du mineur (#263) : bouton ✨ à côté du bloc, fenêtre du sort (symbole Z au doigt, à la souris, ou 4 points au clavier) et essai
 * rapide. Depuis #291 le symbole se trace aussi directement sur le bloc (blockDraw.js), sans ouvrir la fenêtre. Aucune décision ici : le serveur (server/magic.js) juge le symbole, le bloc et le mana. Autant de sorts que de mana, sans recharge (#300). Le coup porté au bloc est dans main.js.
 * Fenêtre, réseau et clé de requête : quickTrial.js. Symbole et dégâts : spellGesture.js, le même fichier que le serveur.
 */
const DigMagic = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial'), S = typeof SpellGesture !== 'undefined' ? SpellGesture : require('./spellGesture'), D = typeof BlockDraw !== 'undefined' ? BlockDraw : require('./blockDraw');
  const TXT = {
    fr: { title: 'Brèche tellurique', trial: 'Magie du mineur : essai rapide', shard: 'Un fragment de grimoire brille dans la roche', found: 'Un fragment de grimoire brille dans la roche.', take: 'Ramasser', got: 'Le fragment décrit un sort de mineur. Apprends-le à l\'Atelier des arcanes, au village.', shop: 'Aller à l\'atelier',
      mana: 'Mana', hud: 'Magie : {n} mana sur {m}', dmg: 'Dégâts sur ce bloc', cost: '{n} mana', cap: '{p} % des PV max', ends: 'finit le bloc', draw: 'Trace le symbole d\'un seul geste.', points: 'Toucher les 4 points', trace: 'Tracer le symbole', order: 'Touche les points dans l\'ordre, de 1 à 4.', point: 'Point {n}', pad: 'Zone de tracé du symbole Z',
      direct: 'Trace un Z directement sur le bloc.', tip: 'Le plus rapide : trace un Z directement sur le bloc, sans ouvrir cette fenêtre.', learn_first: 'Apprends d\'abord ce sort à l\'Atelier des arcanes.', net: 'Pas de réseau : le sort n\'est pas confirmé. Retrace-le, il ne sera payé qu\'une fois.',
      small: 'Trop petit : trace plus grand. Aucun mana dépensé.', shape: 'Symbole non reconnu. Aucun mana dépensé.', sent: 'Le sort part…', make: 'Fabriquer du mana', hit: 'Brèche tellurique : −{d} PV, −{m} mana',
      help: 'Règles du sort', rules: 'Le sort retire {p} % des PV max du bloc (niveau de joueur {l}), et jusqu\'à {x} % en montant de niveau. Tu peux le relancer tant que tu as du mana, sur le même bloc ou le suivant. Ni Rage, ni potion, ni autre bonus ne l\'augmente.', warn: 'Ce bloc donnera ses pièces et son matériau, mais ne comptera plus comme miné à la main : ni classement, ni mission de minage, ni œuf, graine ou sceau.',
      no_mana: 'Pas assez de mana : il en faut {n}.', rage_active: 'Pas de magie pendant une Rage.', special: 'Bloc protégé : la magie ne sert pas ici.', rare: 'Bloc rare protégé : mine-le à la main.', spell_pending: 'Le sort précédent arrive encore. Réessaie.', block_mismatch: 'Le bloc a changé. Aucun mana dépensé.', pvp_busy: 'Pas de magie pendant un duel.', antibot_hold: 'Vérification en cours : la magie attend.', magic_off: 'La magie est fermée pour l\'instant.', magic_depth: 'Descends encore un peu pour ce fragment.', busy: 'Attends la fin du coup en cours.',
      learn: 'Apprendre le sort', learnt: 'Ce sort coûte {n} mana.', brew: 'Fabriquer {n} mana', brewing: 'Le mana se concentre : {t}', collect: 'Récupérer {n} mana', one: 'Sort {i} sur 2, sur le même bloc', done: 'Sort maîtrisé : −{a} PV puis −{b} PV, un seul débit à chaque fois.' },
    en: { title: 'Telluric Breach', trial: 'Miner\'s magic: quick trial', shard: 'A grimoire fragment glows in the rock', found: 'A grimoire fragment glows in the rock.', take: 'Pick it up', got: 'The fragment describes a miner\'s spell. Learn it at the Arcane workshop, in the village.', shop: 'Go to the workshop',
      mana: 'Mana', hud: 'Magic: {n} mana out of {m}', dmg: 'Damage to this block', cost: '{n} mana', cap: '{p}% of max HP', ends: 'finishes the block', draw: 'Draw the symbol in one stroke.', points: 'Tap the 4 points', trace: 'Draw the symbol', order: 'Tap the points in order, from 1 to 4.', point: 'Point {n}', pad: 'Drawing area for the Z symbol',
      direct: 'Draw a Z right on the block.', tip: 'Fastest way: draw a Z right on the block, without opening this window.', learn_first: 'Learn this spell at the Arcane workshop first.', net: 'No connection: the spell isn\'t confirmed. Draw it again, you\'ll only pay once.',
      small: 'Too small: draw it bigger. No mana spent.', shape: 'Symbol not recognised. No mana spent.', sent: 'Casting…', make: 'Make mana', hit: 'Telluric Breach: −{d} HP, −{m} mana',
      help: 'Spell rules', rules: 'The spell removes {p}% of the block\'s max HP (player level {l}), and up to {x}% as you level up. Cast it again as long as you have mana, on the same block or the next one. No Rage, potion or other bonus makes it stronger.', warn: 'This block will give its coins and material, but no longer counts as mined by hand: no ranking, mining mission, egg, seed or seal.',
      no_mana: 'Not enough mana: you need {n}.', rage_active: 'No magic during a Rage.', special: 'Protected block: magic doesn\'t work here.', rare: 'Protected rare block: mine it by hand.', spell_pending: 'The previous spell is still landing. Try again.', block_mismatch: 'The block has changed. No mana spent.', pvp_busy: 'No magic during a duel.', antibot_hold: 'Check in progress: magic has to wait.', magic_off: 'Magic is closed for now.', magic_depth: 'Dig a little deeper for this fragment.', busy: 'Wait for the current hit to finish.',
      learn: 'Learn the spell', learnt: 'This spell costs {n} mana.', brew: 'Make {n} mana', brewing: 'The mana is gathering: {t}', collect: 'Collect {n} mana', one: 'Spell {i} of 2, on the same block', done: 'Spell mastered: −{a} HP then −{b} HP, charged only once each time.' },
    nl: { title: 'Aardbreuk', trial: 'Mijnwerkersmagie: snelle proef', shard: 'Een stuk toverboek glanst in de rots', found: 'Een stuk toverboek glanst in de rots.', take: 'Oprapen', got: 'Het stuk beschrijft een mijnwerkersspreuk. Leer ze in de Arcanewerkplaats, in het dorp.', shop: 'Naar de werkplaats',
      mana: 'Mana', hud: 'Magie: {n} van {m} mana', dmg: 'Schade aan dit blok', cost: '{n} mana', cap: '{p}% van de max. HP', ends: 'maakt het blok af', draw: 'Teken het symbool in één beweging.', points: 'De 4 punten aantikken', trace: 'Het symbool tekenen', order: 'Tik de punten aan in volgorde, van 1 tot 4.', point: 'Punt {n}', pad: 'Tekenvak voor het Z-symbool',
      direct: 'Teken een Z recht op het blok.', tip: 'Het snelst: teken een Z recht op het blok, zonder dit venster te openen.', learn_first: 'Leer deze spreuk eerst in de Arcanewerkplaats.', net: 'Geen verbinding: de spreuk is niet bevestigd. Teken ze opnieuw, je betaalt maar één keer.',
      small: 'Te klein: teken groter. Geen mana verbruikt.', shape: 'Symbool niet herkend. Geen mana verbruikt.', sent: 'De spreuk vertrekt…', make: 'Mana maken', hit: 'Aardbreuk: −{d} HP, −{m} mana',
      help: 'Regels van de spreuk', rules: 'De spreuk haalt {p}% van de max. HP van het blok weg (spelersniveau {l}), en tot {x}% als je in niveau stijgt. Gebruik ze opnieuw zolang je mana hebt, op hetzelfde blok of het volgende. Woede, drankjes of andere bonussen maken ze niet sterker.', warn: 'Dit blok geeft zijn munten en materiaal, maar telt niet meer als met de hand gedolven: geen ranglijst, mijnmissie, ei, zaadje of zegel.',
      no_mana: 'Niet genoeg mana: je hebt er {n} nodig.', rage_active: 'Geen magie tijdens een Woede.', special: 'Beschermd blok: magie werkt hier niet.', rare: 'Beschermd zeldzaam blok: delf het met de hand.', spell_pending: 'De vorige spreuk is nog onderweg. Probeer opnieuw.', block_mismatch: 'Het blok is veranderd. Geen mana verbruikt.', pvp_busy: 'Geen magie tijdens een duel.', antibot_hold: 'Controle bezig: magie moet wachten.', magic_off: 'Magie is nu gesloten.', magic_depth: 'Graaf nog wat dieper voor dit stuk.', busy: 'Wacht tot de huidige slag klaar is.',
      learn: 'De spreuk leren', learnt: 'Deze spreuk kost {n} mana.', brew: '{n} mana maken', brewing: 'De mana verzamelt zich: {t}', collect: '{n} mana ophalen', one: 'Spreuk {i} van 2, op hetzelfde blok', done: 'Spreuk onder de knie: −{a} HP en dan −{b} HP, telkens één keer betaald.' },
    es: { title: 'Brecha telúrica', trial: 'Magia del minero: prueba rápida', shard: 'Un fragmento de grimorio brilla en la roca', found: 'Un fragmento de grimorio brilla en la roca.', take: 'Recoger', got: 'El fragmento describe un hechizo de minero. Apréndelo en el Taller arcano, en la aldea.', shop: 'Ir al taller',
      mana: 'Maná', hud: 'Magia: {n} de {m} de maná', dmg: 'Daño a este bloque', cost: '{n} de maná', cap: '{p} % de los PV máx.', ends: 'termina el bloque', draw: 'Traza el símbolo de un solo gesto.', points: 'Tocar los 4 puntos', trace: 'Trazar el símbolo', order: 'Toca los puntos en orden, del 1 al 4.', point: 'Punto {n}', pad: 'Zona de trazado del símbolo Z',
      direct: 'Traza una Z directamente sobre el bloque.', tip: 'Lo más rápido: traza una Z directamente sobre el bloque, sin abrir esta ventana.', learn_first: 'Aprende primero este hechizo en el Taller arcano.', net: 'Sin conexión: el hechizo no está confirmado. Trázalo otra vez, solo se paga una vez.',
      small: 'Demasiado pequeño: traza más grande. No se ha gastado maná.', shape: 'Símbolo no reconocido. No se ha gastado maná.', sent: 'Lanzando…', make: 'Fabricar maná', hit: 'Brecha telúrica: −{d} PV, −{m} de maná',
      help: 'Reglas del hechizo', rules: 'El hechizo quita el {p} % de los PV máx. del bloque (nivel de jugador {l}), y hasta el {x} % al subir de nivel. Puedes repetirlo mientras tengas maná, en el mismo bloque o en el siguiente. Ni Furia, ni pociones, ni otros bonus lo aumentan.', warn: 'Este bloque dará sus monedas y su material, pero ya no contará como minado a mano: ni clasificación, ni misión de minado, ni huevo, semilla o sello.',
      no_mana: 'No tienes bastante maná: hacen falta {n}.', rage_active: 'Sin magia durante una Furia.', special: 'Bloque protegido: aquí la magia no sirve.', rare: 'Bloque raro protegido: mínalo a mano.', spell_pending: 'El hechizo anterior aún está llegando. Inténtalo otra vez.', block_mismatch: 'El bloque ha cambiado. No se ha gastado maná.', pvp_busy: 'Sin magia durante un duelo.', antibot_hold: 'Comprobación en curso: la magia espera.', magic_off: 'La magia está cerrada por ahora.', magic_depth: 'Baja un poco más para este fragmento.', busy: 'Espera a que termine el golpe.',
      learn: 'Aprender el hechizo', learnt: 'Este hechizo cuesta {n} de maná.', brew: 'Fabricar {n} de maná', brewing: 'El maná se concentra: {t}', collect: 'Recoger {n} de maná', one: 'Hechizo {i} de 2, en el mismo bloque', done: 'Hechizo dominado: −{a} PV y luego −{b} PV, con un solo cobro cada vez.' },
    it: { title: 'Breccia tellurica', trial: 'Magia del minatore: prova rapida', shard: 'Un frammento di grimorio brilla nella roccia', found: 'Un frammento di grimorio brilla nella roccia.', take: 'Raccogli', got: 'Il frammento descrive un incantesimo da minatore. Imparalo nel Laboratorio arcano, al villaggio.', shop: 'Vai al laboratorio',
      mana: 'Mana', hud: 'Magia: {n} mana su {m}', dmg: 'Danni a questo blocco', cost: '{n} mana', cap: '{p}% dei PV max', ends: 'finisce il blocco', draw: 'Traccia il simbolo in un solo gesto.', points: 'Tocca i 4 punti', trace: 'Traccia il simbolo', order: 'Tocca i punti in ordine, da 1 a 4.', point: 'Punto {n}', pad: 'Area per tracciare il simbolo Z',
      direct: 'Traccia una Z direttamente sul blocco.', tip: 'Il modo più rapido: traccia una Z direttamente sul blocco, senza aprire questa finestra.', learn_first: 'Impara prima questo incantesimo nel Laboratorio arcano.', net: 'Nessuna connessione: l\'incantesimo non è confermato. Traccialo di nuovo, si paga una volta sola.',
      small: 'Troppo piccolo: traccia più grande. Nessun mana speso.', shape: 'Simbolo non riconosciuto. Nessun mana speso.', sent: 'Lancio in corso…', make: 'Produci mana', hit: 'Breccia tellurica: −{d} PV, −{m} mana',
      help: 'Regole dell\'incantesimo', rules: 'L\'incantesimo toglie il {p}% dei PV max del blocco (livello giocatore {l}), e fino al {x}% salendo di livello. Puoi rilanciarlo finché hai mana, sullo stesso blocco o sul successivo. Né Rabbia, né pozioni, né altri bonus lo aumentano.', warn: 'Questo blocco darà monete e materiale, ma non conterà più come scavato a mano: né classifica, né missione di scavo, né uovo, seme o sigillo.',
      no_mana: 'Mana insufficiente: ne servono {n}.', rage_active: 'Niente magia durante una Rabbia.', special: 'Blocco protetto: qui la magia non serve.', rare: 'Blocco raro protetto: scavalo a mano.', spell_pending: 'L\'incantesimo precedente sta ancora arrivando. Riprova.', block_mismatch: 'Il blocco è cambiato. Nessun mana speso.', pvp_busy: 'Niente magia durante un duello.', antibot_hold: 'Verifica in corso: la magia aspetta.', magic_off: 'La magia è chiusa per ora.', magic_depth: 'Scendi ancora un po\' per questo frammento.', busy: 'Aspetta la fine del colpo in corso.',
      learn: 'Impara l\'incantesimo', learnt: 'Questo incantesimo costa {n} mana.', brew: 'Produci {n} mana', brewing: 'Il mana si concentra: {t}', collect: 'Raccogli {n} mana', one: 'Incantesimo {i} di 2, sullo stesso blocco', done: 'Incantesimo padroneggiato: −{a} PV poi −{b} PV, un solo addebito ogni volta.' },
  };
  const tr = Q.translator(TXT), { el, btn } = Q;
  const errorText = code => (TXT.fr[code] && code !== 'busy' ? tr(code, { n: data ? data.spell.mana : 5 }) : code === 'busy' ? tr('busy') : null);
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const num = n => { try { return Number(n).toLocaleString(I18n.getCurrent(), { maximumFractionDigits: 2 }); } catch (_) { return String(n); } };

  // ── Zone de tracé : un doigt ou la souris, jamais de défilement ; ou 4 points, au doigt et au clavier ──
  const NS = 'http://www.w3.org/2000/svg', at = ([x, y]) => [180 + x * 640, 200 + y * 600], line = pts => pts.map(p => p.join(',')).join(' ');
  let steps = false, padMsg = null, stroke = null;   // mode choisi gardé ; stroke = tracé en cours (Échap l'annule)
  /** @param {{ off: boolean, face?: HTMLElement, hpPct?: number, begin?: () => any, cast: (gesture, bind) => void }} o  begin : ce que vise le tracé, retenu dès le premier point ; face : image du bloc, la zone est alors le bloc lui-même. */
  function pad(ui, o) {
    const wrap = el('div', 'mg-pad-wrap'), box = el('div', `mg-pad${o.face ? ' is-block' : ''}${o.off ? ' is-off' : ''}${steps ? ' is-steps' : ''}`), svg = document.createElementNS(NS, 'svg'), poly = cls => { const p = document.createElementNS(NS, 'polyline'); p.setAttribute('class', cls); svg.appendChild(p); return p; };
    const say = el('p', `mg-say${padMsg ? ' is-bad' : ''}`, padMsg ? tr(padMsg) : tr(steps ? 'order' : o.face ? 'direct' : 'draw')); say.setAttribute('role', 'status'); padMsg = null;
    svg.setAttribute('viewBox', '0 0 1000 1000'); svg.setAttribute('aria-hidden', 'true');
    const model = poly('mg-model'), trail = poly('mg-trail'); model.setAttribute('points', line(S.MODEL.map(at))); if (o.face) { const bar = el('span', 'fyd-hp'); const left = el('span'); left.style.width = `${o.hpPct ?? 100}%`; bar.appendChild(left); o.face.classList.add('mg-face'); box.append(o.face, bar); } box.appendChild(svg);
    const fail = why => { say.textContent = tr(why === 'small' ? 'small' : 'shape'); say.className = 'mg-say is-bad'; box.classList.remove('is-bad'); void box.offsetWidth; box.classList.add('is-bad'); trail.setAttribute('points', ''); };
    const go = (g, bind) => { const r = S.accept(g); if (!r.ok) { fail(r.reason); return false; } box.classList.add('is-good'); say.className = 'mg-say'; say.textContent = tr('sent'); o.cast(g, bind); return true; };
    if (steps) {
      let done = [], bind = null;
      S.MODEL.forEach((p, i) => {
        const b = btn('mg-dot', String(i + 1), () => {
          if (!done.length && o.begin) bind = o.begin();
          if (i !== done.length) { done = []; box.querySelectorAll('.mg-dot').forEach(x => x.classList.remove('is-on')); fail('shape'); return; }
          done.push(i + 1); b.classList.add('is-on'); trail.setAttribute('points', line(S.MODEL.slice(0, done.length).map(at)));
          if (done.length === 4 && !go({ steps: done }, bind)) done = [];
        }, `dot${i + 1}`), [x, y] = at(p);
        b.style.left = `${x / 10}%`; b.style.top = `${y / 10}%`; b.setAttribute('aria-label', tr('point', { n: i + 1 })); b.disabled = o.off; box.appendChild(b);
      });
    } else {
      box.setAttribute('role', 'img'); box.setAttribute('aria-label', tr('pad'));
      const pt = e => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 1000].map(v => Math.max(0, Math.min(1000, v))); };
      const stop = () => { stroke = null; box.classList.remove('is-drawing'); trail.setAttribute('points', ''); };
      box.addEventListener('pointerdown', e => {
        if (o.off || stroke || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (_) { /* capture facultative */ }
        stroke = { id: e.pointerId, pts: [pt(e)], bind: o.begin ? o.begin() : null, stop }; box.classList.add('is-drawing'); box.classList.remove('is-bad');
      });
      box.addEventListener('pointermove', e => {
        if (!stroke || e.pointerId !== stroke.id) return;
        const more = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const x of more.length ? more : [e]) stroke.pts.push(pt(x));
        trail.setAttribute('points', line(stroke.pts));
      });
      box.addEventListener('pointerup', e => {
        if (!stroke || e.pointerId !== stroke.id) return;
        const s = stroke; stroke = null; box.classList.remove('is-drawing'); if (s.pts.length > 1) go({ points: S.pack(s.pts) }, s.bind); else trail.setAttribute('points', '');   // simple toucher : rien
      });
      box.addEventListener('pointercancel', e => { if (stroke && e.pointerId === stroke.id) stop(); });
    }
    const alt = btn('btn btn-secondary mg-alt', tr(steps ? 'trace' : 'points'), () => { steps = !steps; ui.redraw(); }, 'alt'); alt.disabled = o.off;
    wrap.append(box, say, alt); return wrap;
  }
  /** Un tracé en cours s'annule d'abord ; sinon la fenêtre se ferme. */
  const cancelStroke = () => { if (!stroke) return false; stroke.stop(); return true; };
  function manaBar(ui, n, m, img) {
    const row = el('div', 'mg-mana'), i = el('img'), bar = el('span', 'mg-bar'), f = el('span'); i.alt = ''; i.src = img; f.style.width = `${Math.min(100, n / m * 100)}%`; bar.appendChild(f);
    row.append(i, el('span', null, tr('mana')), bar, el('b', null, `${num(n)} / ${num(m)}`)); return row;
  }
  /** Dégâts exacts et part réelle des PV max : moins que la part du sort quand il finit le bloc. */
  function facts(sp, dmg, hp, maxHp) {
    const pct = tr('cap', { p: num(dmg < hp ? sp.pct : Math.round(dmg / maxHp * 1e4) / 100) });
    const box = el('div', 'mg-facts'), d = el('p', 'mg-dmg'); d.append(el('span', null, tr('dmg')), el('b', null, `−${num(dmg)}`)); box.append(d, el('small', null, `${tr('cost', { n: num(sp.mana) })} · ${dmg < hp ? pct : `${tr('ends')} (${pct})`}`)); return box;
  }
  function rules(sp) { const h = el('details', 'mg-help'); h.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', 'fyd-note', tr('rules', { p: num(sp.pct), l: num(sp.level), x: num(Math.max(sp.pct, sp.maxPct)) }))); return h; }
  function blockRow(ui, id, hp, maxHp, side) {
    const row = el('div', 'fyd-mine mg-target'), b = el('div', 'fyd-block'), bar = el('span', 'fyd-hp'), f = el('span'); f.style.width = `${hp / maxHp * 100}%`; bar.appendChild(f); b.append(ui.icon(id), bar);
    row.append(b, blockInfo(ui, id, hp, maxHp, side)); return row;
  }
  function blockInfo(ui, id, hp, maxHp, side) { const i = el('div', 'fyd-info'); i.append(el('b', null, ui.name(id)), el('span', 'mg-hp', `${num(hp)} / ${num(maxHp)} ❤️`), side); return i; }
  /** Éclair sur l'élément visé, une fois ; rien si le joueur réduit les animations. */
  function strike(host, over) {
    if (!host || calm()) return;
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'polyline'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('class', 'mg-bolt'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('points', '18,12 82,18 20,80 86,90'); s.appendChild(p);
    if (over) Object.assign(s.style, { inset: 'auto', left: `${over.offsetLeft - 12}px`, top: `${over.offsetTop - 12}px`, width: `${over.offsetWidth + 24}px`, height: `${over.offsetHeight + 24}px` });   // posé au-dessus du bloc, hors de lui : son animation ne déclenche rien
    host.appendChild(s); setTimeout(() => s.remove(), 700);
  }

  // ── Partie réelle ──
  let deps = {}, data = null;
  const setDeps = d => { deps = { ...deps, ...d }; };
  const isOn = () => !!data;
  function take(d) { data = d; if (deps.onChange) deps.onChange(); }
  const reset = () => { data = null; if (deps.onChange) deps.onChange(); };
  async function load() {
    let r = null; try { r = await deps.api('GET', '/api/magic'); } catch (_) { return; }   // hors ligne : état connu gardé
    if (r && r.ok) take(r.data.magic); else if (r && (r.status === 404 || r.status === 401)) reset();
  }
  const idOf = b => Blocks.idOf(b.type);
  /** Pourquoi le sort ne part pas maintenant ; null = prêt. Le serveur revérifie tout. */
  function refusal(b = deps.block && deps.block()) {
    if (!data || !b || !(b.hp > 0)) return 'busy';
    if (deps.rage && deps.rage()) return 'rage_active';
    if (b.type.isChest || b.festiveId || b.runeId || (b.nature && b.nature !== b.type) || (deps.transforms && deps.transforms(b))) return 'special';
    if (data.protected.includes(idOf(b))) return 'rare';
    return data.mana < data.spell.mana ? 'no_mana' : null;   // bloc déjà touché : on relance tant qu'il reste du mana (#300)
  }
  const damageOn = b => S.damage({ pct: data.spell.pct, maxHp: b.maxHp, hp: b.hp });
  /** Bouton ✨ : absent tant que rien n'est à faire, éclat pour le fragment, réserve ensuite. */
  function renderQuick(b) {
    const show = !!data && (data.canFind || data.found); b.hidden = !show; if (!show) return;
    const shard = !data.learned, no = shard ? null : refusal();
    b.className = `rune-quick magic-quick${shard && data.canFind ? ' is-shard' : ''}${no && no !== 'busy' ? ' is-off' : ''}`;
    if (!b.firstChild) { const i = el('img'); i.alt = ''; b.append(i, el('span', 'rune-quick-n')); }
    const src = shard ? data.images.fragment : data.images.mana; if (b.firstChild.getAttribute('src') !== src) b.firstChild.src = src;
    b.lastChild.hidden = shard; b.lastChild.textContent = `${data.mana}/${data.capacity}`;
    b.disabled = no === 'rage_active';
    b.setAttribute('aria-label', shard ? tr('shard') : tr('hud', { n: data.mana, m: data.capacity }));
  }
  function toShop() { win.close(); if (deps.workshop) deps.workshop(); }
  function drawReal(ui) {
    const d = ui.data, body = ui.body;
    if (!d.found || !d.learned) {
      const im = el('img', 'mg-shard'); im.alt = ''; im.src = d.images.fragment; const p = el('p', 'mg-center', tr(d.found ? 'got' : 'found'));
      body.append(im, p, d.found ? btn('btn btn-primary wc-go', tr('shop'), toShop, 'main') : btn('btn btn-primary wc-go', tr('take'), () => ui.act('found'), 'main')); return;
    }
    const b = deps.block(), no = refusal(b), sig = () => { const x = deps.block(); return x ? `${x.seq}|${x.hp}|${refusal(x)}` : ''; }, was = sig();
    body.appendChild(manaBar(ui, d.mana, d.capacity, d.images.mana));
    if (b) body.appendChild(blockRow(ui, idOf(b), b.hp, b.maxHp, facts(d.spell, damageOn(b), b.hp, b.maxHp)));
    if (no) { const p = el('p', 'mg-no', tr(no, { n: num(d.spell.mana) })); p.setAttribute('role', 'status'); body.appendChild(p); }
    if (no === 'no_mana') body.appendChild(btn('btn btn-primary wc-go', tr('make'), toShop, 'main'));
    else if (!no) body.append(el('p', 'mg-tip', tr('tip')), pad(ui, { off: false, begin: () => { const x = deps.block(); return x && { seq: x.seq, depth: x.depth }; }, cast: (gesture, bind) => ui.act('cast', { ...bind, gesture }) }));
    body.append(el('p', 'fyd-note', tr('warn')), rules(d.spell));
    // PV et bloc suivent la partie (Auto-Dig) ; jamais redessiné pendant un tracé
    const clock = setInterval(() => { if (!body.isConnected || !win.isOpen()) { clearInterval(clock); return; } if (stroke || body.querySelector('.mg-dot.is-on, .mg-pad.is-good')) return; if (sig() !== was) { clearInterval(clock); ui.redraw(); } }, 500);
    clocks.forEach(clearInterval); clocks = [clock];
  }
  let clocks = [];
  async function send(kind, body) {
    if (kind === 'found') return deps.api('POST', '/api/magic/found', { ...body, controllerId: deps.controllerId() });
    const r = await deps.cast({ ...body, requestId: keyOf(body) });
    if (r.data) key = null;
    if (r.ok) { win.close(); if (r.data && r.data.magic) take(r.data.magic); }   // la suite se voit sur le bloc
    return r;
  }
  const win = Q.create({ id: 'magic-modal', api: '/api/magic', title: () => tr('title'), read: x => x.magic, taken: take, send, errorText, back: cancelStroke, draw: drawReal });
  /** Sort payé que la partie n'a pas encore montré (coupure, F5) ; null sinon. */
  const pending = () => (data ? data.pending : null);

  // ── Symbole tracé directement sur le bloc (#291) ──
  const HINT_KEY = 'dig_magic_hint', HINT_MS = 4500;
  let drawer = null, blockEl = null, layer = null, saying = null, sayTimer = 0, hintTimer = 0, casting = false, key = null, flight = null, waiting = false;
  /** Trait posé au-dessus du bloc et de son débord, hors de lui : ses animations et ses coups n'y changent rien. */
  function overlay() {
    const host = blockEl.offsetParent || blockEl.parentElement;
    if (!layer) { layer = document.createElementNS(NS, 'svg'); layer.setAttribute('viewBox', `0 0 ${S.SIDE} ${S.SIDE}`); layer.setAttribute('aria-hidden', 'true'); layer.appendChild(document.createElementNS(NS, 'polyline')); }
    if (layer.parentNode !== host) host.appendChild(layer);
    const w = blockEl.offsetWidth, m = w * D.MARGIN; Object.assign(layer.style, { left: `${blockEl.offsetLeft - m}px`, top: `${blockEl.offsetTop - m}px`, width: `${w * D.FRAME}px`, height: `${w * D.FRAME}px` });
    return layer;
  }
  function paint(points, cls) { clearTimeout(hintTimer); if (!points) { if (layer) layer.remove(); return; } const l = overlay(); l.setAttribute('class', `mg-draw ${cls || ''}`); l.firstChild.setAttribute('points', line(points)); }
  /** Une phrase au bas du bloc, sans fenêtre et sans gêner les coups ; la suivante la remplace. */
  function say(text, bad = true, ms = 2400) {
    if (!text || !blockEl) return;
    if (!saying) { saying = el('div', 'mg-toast'); saying.setAttribute('role', 'status'); (blockEl.offsetParent || blockEl.parentElement).appendChild(saying); }
    saying.className = `mg-toast ${bad ? 'is-bad' : 'is-hint'}`; saying.textContent = text; saying.style.top = `${blockEl.offsetTop + blockEl.offsetHeight - 8}px`; saying.hidden = false;
    clearTimeout(sayTimer); sayTimer = setTimeout(() => { saying.hidden = true; saying.textContent = ''; }, ms);
  }
  const why = (code, reason) => (code === 'protected' ? tr(reason === 'rare' ? 'rare' : 'special') : code === 'bad_gesture' ? tr('shape') : errorText(code));
  /** Rien ne recouvre le bloc (fenêtre, menu, autre écran). */
  const uncovered = () => { if (!blockEl.offsetParent) return false; const r = blockEl.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && blockEl.contains(top); };
  /** Le bloc visé au départ du tracé est toujours là, libre et visible. Pendant l'envoi d'un sort, on peut déjà tracer le suivant (#300). */
  const free = () => (casting ? deps.canDraw() : deps.canPlay()), aims = k => { const b = deps.block(); return !!b && b.hp > 0 && b.seq === k.seq && b.depth === k.depth && free() && uncovered(); };
  const ready = () => !!data && data.learned && refusal() === null;
  function wireBlock(target) {
    if (drawer || !target) return;
    blockEl = target;
    drawer = D.attach(target, {
      on: () => !!data && (data.found || data.canFind) && !waiting && !!deps.block() && free(),
      bind: () => { const b = deps.block(); return { seq: b.seq, depth: b.depth }; },
      same: aims,
      trail: p => paint(p, ready() ? '' : 'is-dim'),
      near: () => { if (ready()) say(tr('shape')); },   // sort indisponible : inutile de parler du geste
      done: (glyph, points, k) => { if (glyph === 'z') castDirect(k, points); else paint(null); },
    });
  }
  /** Un symbole complet = un sort. Tracé pendant l'envoi du précédent, il attend sa réponse ; un seul attend à la fois. */
  function castDirect(k, points) {
    const before = flight;
    const run = (async () => {
      if (before) {
        waiting = true; try { await before; } finally { waiting = false; }
        if (!aims(k)) { paint(null); say(tr('block_mismatch')); return; }
      }
      await castOne(k, points);
    })().finally(() => { if (flight === run) flight = null; });
    flight = run; return run;
  }
  /** Clé du sort en cours sur ce bloc, tracé ou 4 points. Gardée tant que le serveur n'a pas répondu : retracer après une coupure ne paie qu'une fois. */
  const keyOf = k => { if (!key || key.seq !== k.seq || key.depth !== k.depth) key = { seq: k.seq, depth: k.depth, requestId: Q.reqId() }; return key.requestId; };
  /** Sort porté sur le bloc : le prochain tracé est un nouveau sort, avec sa propre clé. */
  const landed = () => { key = null; };
  async function castOne(k, points) {
    const no = data.learned ? refusal() : 'learn_first';
    if (no) { paint(null); if (no !== 'busy') say(no === 'learn_first' ? tr(no) : why(no)); return; }
    casting = true; hinted(); paint(points.map(q => q.slice()), 'is-good');
    let r = null;
    try { r = await deps.cast({ ...k, requestId: keyOf(k), gesture: { points } }); } catch (_) { r = null; }
    casting = false; paint(null);
    if (r && r.data) { key = null; if (r.data.magic) take(r.data.magic); }
    if (r && r.ok) return;   // éclair, dégâts et journal : sur le bloc (main.js)
    if (r) { if (!(r.data && r.data.notController)) say(why(r.data && r.data.code, r.data && r.data.reason)); return; }
    say(tr('net'), true, 4500); load().then(() => { if (deps.resume) deps.resume(); });
  }
  const hinted = () => { try { localStorage.setItem(HINT_KEY, '1'); } catch (_) { /* stockage plein ou fermé */ } };
  /** Une seule fois, au premier moment où le sort peut partir : le modèle sur le bloc et une phrase. */
  function hintOnce() {
    try { if (!blockEl || !ready() || casting || localStorage.getItem(HINT_KEY) || !deps.canPlay() || !uncovered()) return; } catch (_) { return; }
    hinted(); const side = S.SIDE / D.FRAME, o = side * D.MARGIN;
    paint(S.MODEL.map(([x, y]) => [o + side * (0.18 + 0.64 * x), o + side * (0.2 + 0.6 * y)]), 'is-hint'); say(tr('direct'), false, HINT_MS); hintTimer = setTimeout(() => paint(null), HINT_MS);
  }
  const swallowClick = () => !!drawer && drawer.swallowClick();

  // ── Essai rapide (#219) ──
  function drawTrial(ui) {
    const d = ui.data, body = ui.body, main = (label, act) => btn('btn btn-primary wc-go', label, () => ui.act(act), 'main'), pic = (src, text) => { const im = el('img', 'mg-shard'); im.alt = ''; im.src = src; body.append(im, el('p', 'mg-center', text)); };
    if (d.step === 'found') { pic(d.images.fragment, tr('found')); body.appendChild(main(tr('take'), 'found')); return; }
    body.appendChild(manaBar(ui, d.mana, d.capacity, d.images.mana));
    if (d.step === 'learn') { pic(d.images.fragment, tr('learnt', { n: num(d.spell.mana) })); body.appendChild(main(tr('learn'), 'learn')); return; }
    if (d.step === 'brew') {
      const card = el('section', 'fyd-card'); body.appendChild(card);
      if (d.job && ui.left() > 0) card.appendChild(ui.progress(t => tr('brewing', { t })));
      else if (d.job) card.appendChild(main(tr('collect', { n: num(d.lot) }), 'collect'));
      else card.append(ui.cost(d.brew.recipe), el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(d.brew.durationSec * 1000), here: ui.dur(d.brew.trialMs) })}`), main(tr('brew', { n: num(d.lot) }), 'brew'));
      return;
    }
    if (d.step === 'done') { const p = el('p', 'fyd-done', tr('done', { a: num(d.casts[0].damage), b: num(d.casts[1].damage) })); p.setAttribute('role', 'status'); body.append(p, rules(d.spell), btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'main')); return; }
    const b = d.block;
    body.append(el('p', 'fyd-note', tr('one', { i: d.casts.length + 1 })), blockInfo(ui, b.id, b.hp, b.maxHp, facts(d.spell, b.damage, b.hp, b.maxHp)));
    body.append(pad(ui, { off: false, face: ui.icon(b.id), hpPct: b.hp / b.maxHp * 100, cast: gesture => ui.act('cast', { gesture }) }), rules(d.spell));
  }
  /** Le coup se voit sur le bloc prêté avant le sort suivant. */
  async function replay(res, ui, alive) {
    const b = ui.body.querySelector('.mg-pad'); if (!b || !res.damage) return;
    const f = b.querySelector('.fyd-hp > span'), hp = ui.data.block.maxHp; strike(b); b.classList.add('is-hit'); f.style.width = `${res.hpAfter / hp * 100}%`;
    const t = ui.body.querySelector('.mg-hp'); if (t) t.textContent = `${num(res.hpAfter)} / ${num(hp)} ❤️`;
    await new Promise(r => setTimeout(r, 900)); return alive();
  }
  const trial = Q.create({ id: 'magic-trial-modal', api: '/api/quick-trial/magic', title: () => tr('trial'), errorText, back: cancelStroke, replay, draw: drawTrial });

  return { setDeps, wireBlock, swallowClick, hintOnce, load, reset, take, isOn, pending, refusal, landed, renderQuick, strike, tr, num, open: win.open, close: win.close, isOpen: win.isOpen, openTrial: trial.open, closeTrial: trial.close, _test: { TXT, pad } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigMagic;
