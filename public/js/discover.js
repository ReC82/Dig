/**
 * discover.js — Points « nouveau » sur les fonctionnalités jamais consultées (#164).
 *
 * - Le serveur (GET /api/discover) dit quelles fonctionnalités sont PUBLIQUES pour ce compte et jamais consultées ;
 *   jamais une fonction fermée, en test, pilote ou admin. Invité : aucun point.
 * - Un point se propage à tous les menus parents : chaque fonctionnalité a un chemin de nœuds (NODES), et chaque élément
 *   d'interface qui représente un nœud porte `data-disc-node="<nœud>"` (barre du bas, onglets de Collection, onglets de
 *   l'inventaire, bouton Construire du village, Duo, Duels…).
 * - Il ne disparaît qu'à la consultation EFFECTIVE de la destination : `visit(<feuille>)` est appelé par l'écran
 *   quand il est réellement affiché, puis POST /api/discover/seen (état serveur, partagé entre appareils).
 * - Déblocage progressif : chaque point attend un palier de blocs détruits (`minBlocks`, envoyé par le serveur).
 * - Distinct des pastilles « à réclamer » (rondes, en haut à droite, sans animation) : le point « nouveau » est en haut à
 *   gauche, cerclé de blanc, avec un halo bref (absent si mouvement réduit). Position absolue : aucun onglet ne bouge.
 * - Accessibilité : l'élément porteur est décrit par « Nouveau : pas encore découvert » (aria-describedby).
 * - Affichage seulement : aucune règle de jeu n'en dépend.
 */
const DigDiscover = (() => {
  // Chemin de chaque fonctionnalité (parent → destination) et nœuds qui valent consultation.
  const NODES = {
    village:   { path: ['nav:village'], leaves: ['village'] },
    forge:     { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:forge'] },
    incubator: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:incubateur'] },
    event_incubator: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:incubateur_evenement'] },   // #168
    alchemy: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:alchimie'] },   // #169
    sanctuary: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:sanctuaire'] },   // #183
    leather_workshop: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:maroquinerie'] },   // #213
    training_camp: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:camp_entrainement'] },   // #214
    foundry: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:fonderie'] },   // #203
    farm: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:ferme'] },   // #227
    pharmacy: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:pharmacie'] },   // #279
    sawmill: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:scierie'] },   // #281
    charcoal: { path: ['nav:village', 'vil:oven'], leaves: ['vil:oven'] },   // #296 : page Four de la Scierie
    altars: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:autel_bois'] },   // #295
    mechanics: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:mecanique'] },   // #287
    compost: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:composteur'] },   // #239
    cistern: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:citerne'] },   // #238
    craft_workshop: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:artisanat'] },   // #182
    smelting: { path: ['nav:village', 'vil:smelt'], leaves: ['vil:smelt'] },   // #181 : écran Fonte (Forge, puis Fonderie #203)
    rage_potions: { path: ['nav:village', 'vil:potions'], leaves: ['vil:potions'] },   // #228 : onglet de l'Atelier d'alchimie
    forge_yield: { path: ['nav:village', 'vil:yield'], leaves: ['vil:yield'] },   // #204 : choix « Rendement » de la Forge
    friends: { path: ['nav:village', 'vil:friends'], leaves: ['vil:friends'] },   // #247
    brotherhoods: { path: ['hdr:profile', 'prof:brotherhood'], leaves: ['prof:brotherhood'] },   // #248
    player_skills: { path: ['hdr:profile', 'prof:skills'], leaves: ['prof:skills'] },   // #160
    crops: { path: ['nav:village', 'vil:crops'], leaves: ['vil:crops'] },   // #171
    orchard: { path: ['nav:village', 'vil:crops', 'vil:orchard'], leaves: ['vil:orchard'] },   // #241
    well: { path: ['nav:village', 'vil:build'], leaves: ['vil:build', 'vil:b:puits'] },   // #172
    inventory: { path: ['nav:collection', 'coll:inventory', 'inv:inv'], leaves: ['inv:inv'] },
    monuments: { path: ['nav:village', 'vil:mon'], leaves: ['vil:mon', 'inv:mon', 'inv:gal'] },   // #210 : bulle du village
    eggs:      { path: ['nav:collection', 'coll:inventory', 'inv:egg'], leaves: ['inv:egg'] },
    creatures: { path: ['nav:collection', 'coll:creatures'], leaves: ['coll:creatures'] },   // #192 : onglet de premier niveau
    wild_caves: { path: ['nav:collection', 'coll:creatures', 'cre:caves'], leaves: ['cre:caves'] },   // #184
    survival: { path: ['nav:collection', 'coll:creatures', 'cre:survival'], leaves: ['cre:survival'] },   // #245
    adventures: { path: ['nav:collection', 'coll:creatures', 'cre:adventures'], leaves: ['cre:adventures'] },   // #188
    seals: { path: ['nav:collection', 'coll:creatures', 'cre:seals'], leaves: ['cre:seals'] },   // #232
    grimoire:  { path: ['nav:collection', 'coll:grimoire'], leaves: ['coll:grimoire'] },   // #292
    trades:    { path: ['nav:collection', 'coll:trades'], leaves: ['coll:trades'] },
    companies: { path: ['hdr:season', 'season:duo'], leaves: ['season:duo'] },
    palmares:  { path: ['hdr:season', 'season:palmares'], leaves: ['season:palmares'] },   // #250
    duels:     { path: ['dig:pvp'], leaves: ['dig:pvp'] },
    challenges: { path: ['dig:challenges'], leaves: ['dig:challenges'] },   // #159
    galleries: { path: ['dig:challenges', 'ch:galleries'], leaves: ['ch:galleries'] },   // #251
    tower: { path: ['dig:challenges', 'ch:tower'], leaves: ['ch:tower'] },   // #246
    weekly_missions: { path: ['nav:daily', 'daily:week'], leaves: ['daily:week'] },   // #217
    daily_challenges: { path: ['nav:daily', 'daily:challenges'], leaves: ['daily:challenges'] },   // #267
    phone_notifs: { path: ['hdr:profile', 'prof:settings', 'set:push'], leaves: ['set:push'] },   // #209
  };
  const DESC_ID = 'disc-new-desc';
  let _api = null, _blocks = () => 0, _logged = false;
  let _features = [];          // [{ key, minBlocks }] non vues, publiques pour ce compte
  const _sent = new Set();     // clés déjà envoyées (pas de double appel)
  let _timer = null, _loadSeq = 0, _loadedAt = 0;

  const _known = k => Object.prototype.hasOwnProperty.call(NODES, k);
  const _active = () => _features.filter(f => _known(f.key) && !_sent.has(f.key) && (Number(_blocks()) || 0) >= (f.minBlocks || 0));

  function _desc() {
    let d = document.getElementById(DESC_ID);
    if (!d) {
      d = document.createElement('span');
      d.id = DESC_ID;
      d.className = 'sr-only';
      d.hidden = true;   // référencé par aria-describedby (lu même masqué)
      document.body.appendChild(d);
    }
    const txt = typeof t === 'function' ? t('news.disc_new_aria') : 'Nouveau';
    if (d.textContent !== txt) d.textContent = txt;
    return d;
  }

  function _setDesc(el, on) {
    const cur = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean).filter(x => x !== DESC_ID);
    if (on) cur.push(DESC_ID);
    if (cur.length) el.setAttribute('aria-describedby', cur.join(' '));
    else el.removeAttribute('aria-describedby');
  }

  /** Pose ou retire les points sur tous les éléments `[data-disc-node]` présents dans la page. */
  function render() {
    if (typeof document === 'undefined') return;
    const lit = new Set();
    for (const f of _active()) for (const n of NODES[f.key].path) lit.add(n);
    if (lit.size) _desc();
    for (const el of document.querySelectorAll('[data-disc-node]')) {
      const on = lit.has(el.dataset.discNode);
      let dot = el.querySelector(':scope > .disc-dot');
      if (on && !dot) {
        if (typeof getComputedStyle === 'function' && getComputedStyle(el).position === 'static') el.classList.add('disc-rel');
        dot = document.createElement('span');
        dot.className = 'disc-dot';
        dot.setAttribute('aria-hidden', 'true');
        el.appendChild(dot);
      } else if (!on && dot) dot.remove();
      el.classList.toggle('has-disc', on);
      _setDesc((el.closest && el.closest('button, [role="tab"]')) || el, on);   // décrit l'élément interactif porteur
    }
    _schedule();
  }

  // Un palier pas encore atteint : on revérifie de temps en temps (léger, onglet visible seulement).
  function _schedule() {
    clearTimeout(_timer);
    const waiting = _features.some(f => _known(f.key) && !_sent.has(f.key) && (Number(_blocks()) || 0) < (f.minBlocks || 0));
    if (waiting) _timer = setTimeout(() => { if (document.visibilityState !== 'hidden') render(); else _schedule(); }, 20_000);
  }

  /** Destination réellement affichée : les fonctionnalités dont c'est une feuille sont consultées. */
  function visit(node) {
    const keys = _active().filter(f => NODES[f.key].leaves.includes(node)).map(f => f.key);
    if (!keys.length) return;
    keys.forEach(k => _sent.add(k));
    render();
    if (_logged && _api) _api('POST', '/api/discover/seen', { keys }).catch(() => { /* hors ligne : rejoué à la prochaine visite */ keys.forEach(k => _sent.delete(k)); });
  }

  async function load() {
    const seq = ++_loadSeq;
    _loadedAt = Date.now();
    if (!_logged || !_api) { _features = []; render(); return; }
    let r = null;
    try { r = await _api('GET', '/api/discover'); } catch (_) { r = null; }
    if (seq !== _loadSeq) return;
    if (r && r.ok && r.data && Array.isArray(r.data.features)) _features = r.data.features.filter(f => f && _known(f.key));
    render();
  }

  /** Connexion / déconnexion : points du compte, jamais ceux du précédent. */
  function onAccount(account) {
    _logged = !!account;
    _features = [];
    _sent.clear();
    load();
  }

  function init({ api, blocks } = {}) {
    if (api) _api = api;
    if (typeof blocks === 'function') _blocks = blocks;
    if (typeof I18n !== 'undefined' && I18n.onLangChange) I18n.onLangChange(() => { if (document.getElementById(DESC_ID)) _desc(); });
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && _logged && Date.now() - _loadedAt > 120_000) load(); });
  }

  const pending = () => _active().map(f => f.key);

  return { init, onAccount, load, render, visit, pending, NODES };
})();
if (typeof window !== 'undefined') window.DigDiscover = DigDiscover;
