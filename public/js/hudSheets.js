/**
 * hudSheets.js — Fiches de la barre du haut (#108) : Pioche (niveau + dégâts réunis), Pièces,
 * Gemmes, Profondeur et Fragments. Une seule fiche ouverte à la fois, par-dessus le jeu.
 * Dépend de : GameState, Upgrades, Relics, MicroBonus, PickaxeCharges, Balance, Blocks, NumFmt, BlockTrace, t()
 * Fiche « Détail du bloc » (#133) : trace structurée du prochain coup et des pièces du bloc actuel (blockModel).
 *
 * Aucun moteur n'est réimplémenté : les montants viennent des MÊMES fonctions que le coup de pioche
 * et la destruction d'un bloc (main.js) — GameState.damage (niveau effectif + reliques, #69/#81),
 * MicroBonus.clickDamage / coinsPct (souvenirs #81 et trophées #100, mêmes bornes), PickaxeCharges
 * (#71), Upgrades.getRewardMultiplier (sac × relique × réglage de saison) et le boost temporaire.
 * Les modèles (pickaxeModel, coinsModel) sont purs et testés contre ces fonctions (test/hud-sheets-108).
 * Rien n'est envoyé au serveur : la fiche lit l'état local, déjà synchronisé par la sauvegarde cloud.
 */
const HudSheets = (() => {
  'use strict';

  const EPS = 1e-9;
  const SAFE = () => MicroBonus.SAFETY_BOUNDS;
  const isTrophy = b => !!(b && b.source && b.source.trophy);
  /** Statut Pionnier de l'Early Access (#119) : +0,5 dégât par coup manuel, ligne à part (jamais « collection »). */
  const isPioneer = b => !!(b && b.source && b.source.pioneer);
  /** Forge du village (#136) : +N dégâts par coup manuel sur le matériau d'une branche, ligne à part. */
  const isForge = b => !!(b && b.source && b.source.forge);
  const isSouvenir = b => !isTrophy(b) && !isPioneer(b) && !isForge(b);

  /** Part d'une famille de bonus (souvenirs ou trophées) pour un effet, contre ce bloc, maintenant. */
  function _group(list, kind, block, nowMs, safeKey) {
    const own = list.filter(b => b && b.kind === kind && b.value > 0);
    const active = own.filter(b => MicroBonus.appliesTo(b, block) && MicroBonus.isActiveAt(b, nowMs));
    return {
      owned: own.length,
      active: active.length,
      value: MicroBonus.total(own, { block, nowMs, kind, cap: SAFE()[safeKey] }),
      items: own,
    };
  }

  /**
   * Décomposition des dégâts du prochain coup MANUEL contre le bloc actuel.
   * `total` est exactement la valeur passée à PickaxeCharges.hit() par onBlockHit (main.js).
   */
  function pickaxeModel(nowMs = Date.now()) {
    const block = (typeof Blocks !== 'undefined' && Blocks.current) ? (Blocks.natureOf ? Blocks.natureOf(Blocks.current) : Blocks.current.type) : null;   // rune (#144)
    const level = GameState.pickaxeLevel;
    const suspended = Upgrades.isEffectSuspended('pickaxe');
    const effLevel = Upgrades.effectiveLevel('pickaxe');
    const relicFlat = GameState.relicBonuses?.damageFlat ?? 0;
    const relics = Relics.DEFS.filter(d => d.bonus?.type === 'damage_flat' && Relics.getLevel(d.id) >= 1).map(d => {
      const lv = Relics.getLevel(d.id);
      return { id: d.id, icon: d.icon || '✨', name: Relics.displayName(d), level: lv, value: d.bonus.values[Math.min(lv, d.bonus.values.length) - 1] || 0 };
    });
    const base = GameState.damage;   // = niveau effectif + reliques, au centième (Relics.applyBonuses)
    const list = Array.isArray(GameState.eventBonuses) ? GameState.eventBonuses : [];
    const ctx = { block, cap: GameState.eventBonusCaps?.damage, nowMs };
    const full = list.length ? MicroBonus.clickDamage(base, list, ctx) : base;
    const souvenirs = _group(list.filter(isSouvenir), 'damage_flat', block, nowMs, 'damage');
    const trophies = _group(list.filter(isTrophy), 'damage_flat', block, nowMs, 'damage');
    const pioneer = _group(list.filter(isPioneer), 'damage_flat', block, nowMs, 'damage');
    const forge = _group(list.filter(isForge), 'damage_flat', block, nowMs, 'damage');
    const raw = GameState.normAmount(souvenirs.value + trophies.value + pioneer.value + forge.value);
    const applied = GameState.normAmount(full - base);
    // Part « collection » (souvenirs + trophées) du gain appliqué : le bonus Pionnier a sa propre ligne
    const collApplied = GameState.normAmount(Math.max(0, applied - pioneer.value - forge.value));
    let charges = null;
    let blunt = false;
    if (PickaxeCharges.isActive()) {
      const p = GameState.pickaxe;
      const fullNext = PickaxeCharges.isFull(nowMs);
      blunt = !fullNext;
      const save = list.length ? MicroBonus.chargeSavePct(list, { block, cap: GameState.eventBonusCaps?.chargeSavePct, nowMs }) : 0;
      charges = {
        now: Math.floor(Math.max(0, p.charges) + EPS),
        max: PickaxeCharges.capacity(),
        regenSeconds: PickaxeCharges.regenSeconds(),
        depleted: !!p.depleted,
        resumeMs: PickaxeCharges.msUntilResume(nowMs),
        resumeAt: PickaxeCharges.resumeAt(),   // seuil de reprise après une panne (#145)
        fullMs: PickaxeCharges.msUntilFull(nowMs),
        savePct: save,
      };
    }
    return {
      level, effLevel, suspended, maxLevel: Upgrades.DEFS.find(d => d.id === 'pickaxe')?.maxLevel ?? null,
      levelDamage: effLevel, relicFlat, relics,
      base, souvenirs, trophies, pioneer, forge, raw, applied, collApplied, capped: raw > applied + EPS,
      full, total: blunt ? 1 : full, blunt, charges,
      hpReduction: GameState.relicBonuses?.hpReduction ?? 0,
      autodig: Upgrades.getAutoDigDamage(),
      blockName: block && typeof Blocks.displayName === 'function' ? Blocks.displayName(block) : null,
    };
  }

  /**
   * Décomposition des pièces : facteurs du moteur (Upgrades.getRewardMultiplier × boost), bonus
   * « % de pièces » des souvenirs/trophées (crédités au centime, #113 ; fraction < 0,01 gardée) et
   * exemple chiffré sur le bloc actuel, calculé comme la destruction du bloc (main.js).
   */
  function coinsModel(nowMs = Date.now()) {
    const cur = typeof Blocks !== 'undefined' ? Blocks.current : null;
    const block = cur ? ((typeof Blocks.natureOf === "function" && Blocks.natureOf(cur)) || cur.type) : null;   // rune (#144) : nature tirée
    const bagLevel = Upgrades.getLevel('bag');
    const bagMult = 1 + Upgrades.effectiveLevel('bag') * Upgrades.BAG_PER_LEVEL;
    const relicPct = GameState.relicBonuses?.coinsPct ?? 0;
    const relics = Relics.DEFS.filter(d => d.bonus?.type === 'coins_pct' && Relics.getLevel(d.id) >= 1).map(d => {
      const lv = Relics.getLevel(d.id);
      return { id: d.id, icon: d.icon || '✨', name: Relics.displayName(d), level: lv, value: d.bonus.values[Math.min(lv, d.bonus.values.length) - 1] || 0 };
    });
    const eventMult = Balance.economy.coinGainMultiplier;
    const boostActive = GameState.coinBoost && GameState.coinBoost.expiresAt > nowMs;
    const boostMult = boostActive ? GameState.coinBoost.multiplier : 1;
    // 🎁 Bonus du jour des missions (#68) : multiplicateur distinct du boost ×2, avec durée restante
    const dayMult = typeof GameState.getDayBoostMultiplier === 'function' ? GameState.getDayBoostMultiplier(nowMs) : 1;
    const dayActive = dayMult > 1;
    const mult = Upgrades.getRewardMultiplier() * boostMult * dayMult;
    const list = Array.isArray(GameState.eventBonuses) ? GameState.eventBonuses : [];
    const pct = list.length ? MicroBonus.coinsPct(list, { block, cap: GameState.eventBonusCaps?.coinsPct, nowMs }) : 0;
    const souvenirs = _group(list.filter(isSouvenir), 'coins_pct', block, nowMs, 'coinsPct');
    const trophies = _group(list.filter(isTrophy), 'coins_pct', block, nowMs, 'coinsPct');
    const sub = Number.isSafeInteger(GameState.coinSub) ? GameState.coinSub : 0;
    let example = null;
    if (cur && block && !block.isChest && cur.reward > 0) {
      // #133 : LE calcul de la destruction du bloc (main.js _blockCoins → BlockTrace.coinsNow), même ordre des facteurs
      const ct = BlockTrace.coinsNow(cur.reward, block, nowMs);
      example = { base: ct.base, raw: ct.raw, main: ct.main, part: ct.part, partCents: ct.partCents,
        creditedCents: ct.creditedCents, fractional: ct.micro > 0 && ct.micro % GameState.SUB_PER_CENT !== 0, trace: ct };
    }
    return {
      balanceCents: GameState.coinsCents, sub, earned: GameState.stats?.totalCoinsEarned ?? 0,
      bagLevel, bagMult, bagSuspended: Upgrades.isEffectSuspended('bag'),
      relicPct, relics, eventMult, boostActive, boostMult, boostMs: boostActive ? GameState.coinBoost.expiresAt - nowMs : 0,
      dayActive, dayMult, dayMs: dayActive ? GameState.dayBoost.endsAt - nowMs : 0, dayPct: dayActive ? GameState.dayBoost.pct : 0,
      mult, pct, souvenirs, trophies, capped: GameState.normAmount(souvenirs.value + trophies.value) > pct + EPS,
      example, chest: !!block?.isChest,
      blockName: block && typeof Blocks.displayName === 'function' ? Blocks.displayName(block) : null,
    };
  }

  // ── Rendu ──────────────────────────────────────────────────────────────────
  // Composants communs (retour du propriétaire du 06/12) : une ligne = libellé COURT à gauche,
  // valeur COURTE alignée à droite (jamais de phrase dans la colonne valeur : c'est ce qui écrasait le
  // libellé « Auto-Dig » lettre par lettre sur téléphone). Les explications sont des aides « ? » repliées.

  const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(String(s)) : String(s));
  const lang = () => (typeof I18n !== 'undefined' ? I18n.getCurrent() : 'fr');
  /** Au plus 2 décimales ; un effet réel plus petit que 0,01 s'affiche « < 0,01 », jamais « 0 ». */
  function num(v) {
    const n = Number(v) || 0;
    if (n > 0 && n < 0.005) return `< ${NumFmt.exact(0.01)}`;
    return NumFmt.exact(n);
  }
  const int = v => Number(Math.floor(Number(v) || 0)).toLocaleString(lang());
  /** Montant brut de la trace (#133) : jusqu'à 4 décimales, TRONQUÉ (jamais arrondi vers le haut, comme le crédit). */
  function fine(v) {
    const n = Math.trunc((Number(v) || 0) * 10_000 + 1e-7) / 10_000;
    if (n === 0 && Number(v) > 0) return `< ${(0.0001).toLocaleString(lang(), { maximumFractionDigits: 4 })}`;
    return n.toLocaleString(lang(), { maximumFractionDigits: 4 });
  }
  const mult = m => `× ${Number(m).toLocaleString(lang(), { maximumFractionDigits: 2 })}`;
  function dur(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    if (h) return t('hud.dur_hm', { h, m: String(m).padStart(2, '0') });
    if (m) return t('hud.dur_ms', { m, sec: String(r).padStart(2, '0') });
    return t('hud.dur_s', { sec: r });
  }

  /** Aides « ? » ouvertes (conservées entre deux actualisations de la fiche). */
  const _tips = new Set();
  const tipBtn = k => `<button type="button" class="hud-tip-btn" data-hud-tip="${k}" aria-expanded="${_tips.has(k)}" aria-controls="hud-tip-${k}" aria-label="${esc(t('hud.tip'))}">?</button>`;
  const tipTxt = (k, txt) => (_tips.has(k) ? `<li class="hud-tip" id="hud-tip-${k}">${txt}</li>` : '');
  /** Ligne : libellé (avec aide facultative), valeur courte. `tip` = [clé, texte déjà échappé]. */
  function row(label, value, cls = '', tip = null) {
    return `<li class="hud-row${cls ? ` ${cls}` : ''}"><span class="hud-row-l">${label}${tip ? ` ${tipBtn(tip[0])}` : ''}</span><span class="hud-row-v">${value}</span></li>`
      + (tip ? tipTxt(tip[0], tip[1]) : '');
  }
  const note = (txt) => `<p class="hud-note">${txt}</p>`;
  const card = (title, inner, k = '') => `<section class="hud-card"${k ? ` data-sec="${k}"` : ''}>${title ? `<h3 class="hud-h">${title}</h3>` : ''}${inner}</section>`;
  const muted = s => `<span class="hud-muted">${s}</span>`;

  /** Nom court d'une cible (« Terre », « Pierre ») pour « Terre seulement ». */
  function _targetName(tg) {
    if (!tg || tg.type === 'all') return null;
    if (tg.type === 'category') return t(`hud.cats.${tg.id}`) || tg.id;
    const bt = typeof Blocks !== 'undefined' && typeof Blocks.byId === 'function' ? Blocks.byId(tg.id) : null;
    return bt && typeof Blocks.displayName === 'function' ? Blocks.displayName(bt) : tg.id;
  }

  /**
   * Bonus d'une famille, un par effet possédé : nom et icône du souvenir (ou du trophée) quand le jeu les
   * connaît, contribution, condition propre à l'effet (« Terre seulement · les jeudis ») et état contre le
   * bloc actuel MAINTENANT (mêmes tests que le moteur : appliesTo + isActiveAt).
   */
  function bonusItems(g, block, nowMs = Date.now()) {
    const L = lang();
    const labels = GameState.eventBonusLabels || {};
    const trophies = GameState.weeklyTrophies || {};
    return g.items.map(b => {
      const src = b.source || {};
      let icon = '✨', name = null, from = null, image = null, month = null;
      if (src.pioneer) {
        icon = '🌟';
        name = t('hud.p_pioneer');
      } else if (src.forge) {
        icon = '🔨';
        name = t('hud.p_forge');
      } else if (src.trophy) {
        const tr = trophies[src.trophy];
        icon = (tr && tr.icon) || '🏆';
        name = tr ? (tr.names?.[L] || tr.names?.fr || null) : null;
        name ??= t('hud.trophy');
      } else if (src.eventId) {
        const lb = labels[`${src.eventId}/${src.itemId}`];
        if (lb) {
          icon = lb.icon || '🎁';
          name = lb.names?.[L] || lb.names?.fr || null;
          from = lb.eventNames?.[L] || lb.eventNames?.fr || null;
          if (from && lb.eventIcon) from = `${lb.eventIcon} ${from}`;
          // #133 : image PUBLIÉE de l'objet (sinon son emoji) et mois de l'événement
          image = typeof lb.image === 'string' && /^\/[^/]/.test(lb.image) ? lb.image : null;
          month = typeof lb.month === 'string' && /^\d{4}-\d{2}$/.test(lb.month) ? lb.month : null;
        }
      }
      const where = _targetName(b.target);
      const s = b.schedule || {};
      const st = MicroBonus.stateAt(b, nowMs, L);
      const fits = MicroBonus.appliesTo(b, block);
      const cond = [];
      if (where) cond.push(t('hud.only', { x: where }));
      if (st.code === 'ended' || st.code === 'upcoming') cond.push(st.text);
      else if (Object.keys(s).length) cond.push(MicroBonus.describeSchedule(s, L));
      return {
        icon, image, month, name: name || t('hud.souvenir'), from, value: b.value, kind: b.kind,
        family: src.trophy ? 'trophy' : (src.pioneer ? 'pioneer' : (src.forge ? 'forge' : 'souvenir')),
        active: fits && st.code === 'active',
        cond: cond.join(' · '),
        why: !fits ? 'block' : (st.code === 'active' ? '' : 'time'),
        whyText: !fits ? t('hud.only', { x: where || '?' }) : (st.code === 'active' ? '' : (st.text || cond.join(' · '))),
      };
    });
  }

  /** Mois d'un événement (« décembre 2026 ») dans la langue du joueur ; '' si inconnu. */
  function monthName(ym) {
    if (!ym) return '';
    const [y, m] = ym.split('-').map(Number);
    try { return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(lang(), { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (_) { return ym; }
  }
  /** Visuel d'un objet : image publiée existante, sinon son emoji (jamais d'image inventée). */
  const visual = (icon, image) => (image ? `<img class="hud-item-img" src="${esc(image)}" alt="" width="28" height="28" loading="lazy" draggable="false">` : esc(icon));

  function _itemLi(it, unit) {
    const sub = [it.from, it.cond].filter(Boolean).map(esc).join(' · ');
    return `<li class="hud-item${it.active ? ' on' : ''}"><span class="hud-item-ic" aria-hidden="true">${visual(it.icon, it.image)}</span>`
      + `<span class="hud-item-t"><span class="hud-item-n">${esc(it.name)}</span>${sub ? `<span class="hud-item-s">${sub}</span>` : ''}</span>`
      + `<span class="hud-item-v">+${num(it.value)}${unit}</span></li>`;
  }

  /** Liste dépliable : « Actifs maintenant » puis « Pas actifs maintenant » (jamais masqués). */
  function bonusList(key, groups, block, unit = '') {
    const all = groups.flatMap(g => bonusItems(g, block));
    if (!all.length) return '';
    const on = all.filter(i => i.active), off = all.filter(i => !i.active);
    const part = (title, list) => (list.length ? `<p class="hud-group">${esc(title)} (${list.length})</p><ul class="hud-items">${list.map(i => _itemLi(i, unit)).join('')}</ul>` : '');
    return `<details class="hud-more" data-k="${key}"><summary>${esc(t('hud.see_all', { n: all.length }))}</summary>`
      + part(t('hud.g_on'), on) + part(t('hud.g_off'), off) + '</details>';
  }

  function pickaxeHtml(m) {
    const block = (typeof Blocks !== 'undefined' && Blocks.current) ? (Blocks.natureOf ? Blocks.natureOf(Blocks.current) : Blocks.current.type) : null;   // rune (#144)
    const bonusVal = GameState.normAmount(m.souvenirs.value + m.trophies.value);
    // ── Synthèse
    const chips = [`<span class="hud-chip">${esc(t('hud.p_chip_base'))} ${num(m.levelDamage)}</span>`];
    if (m.relicFlat > 0) chips.push(`<span class="hud-chip">${esc(t('hud.p_chip_relics'))} +${num(m.relicFlat)}</span>`);
    if (m.collApplied > 0) chips.push(`<span class="hud-chip hud-chip-gold">✨ ${esc(t('hud.p_chip_coll'))} +${num(m.collApplied)}</span>`);
    if (m.pioneer.value > 0) chips.push(`<span class="hud-chip hud-chip-pioneer">🌟 ${esc(t('hud.p_chip_pioneer'))} +${num(m.pioneer.value)}</span>`);
    if (m.forge && m.forge.value > 0) chips.push(`<span class="hud-chip">🔨 ${esc(t('hud.p_chip_forge'))} +${num(m.forge.value)}</span>`);
    const unit = m.blockName ? t('hud.p_hero_block', { block: m.blockName }) : t('hud.p_hero');
    const hero = `<div class="hud-hero"><p class="hud-hero-lv">⛏ ${esc(t('hud.p_hero_lv', { n: m.level }))}${m.maxLevel ? ` ${muted(`/ ${esc(m.maxLevel)}`)}` : ''}</p>`
      + `<p class="hud-hero-dmg"><b class="hud-dmg">${num(m.total)}</b> <span>${esc(unit)}</span></p>`
      + `<p class="hud-chips">${chips.join('')}</p>`
      + (m.blunt ? `<p class="hud-hero-warn">🪫 ${esc(t('hud.p_blunt', { v: num(m.full) }))}</p>` : '')
      + '</div>';

    // ── Dégâts
    const d = [
      row(esc(t('hud.p_level')), `${esc(t('stats.pickaxe_val', { n: m.level }))}${m.maxLevel ? ` ${muted(`/ ${esc(m.maxLevel)}`)}` : ''}`, '', ['level', esc(t('hud.p_level_help'))]),
      row(esc(t('hud.p_level_dmg')), `${num(m.levelDamage)}${m.suspended ? ` ${muted(`(${esc(t('hud.p_suspended'))})`)}` : ''}`),
    ];
    if (m.relicFlat > 0 || m.relics.length) {
      d.push(row(esc(t('hud.p_relics')), `+${num(m.relicFlat)}`, '', ['relics', esc(t('hud.p_relics_help'))]));
      for (const r of m.relics) d.push(row(`${esc(r.icon)} ${esc(r.name)} ${muted(esc(t('stats.pickaxe_val', { n: r.level })))}`, `+${num(r.value)}`, 'hud-row-sub'));
    }
    d.push(row(esc(t('hud.p_base_total')), num(m.base), 'hud-row-sum'));
    if (m.souvenirs.owned || m.trophies.owned) d.push(row(`✨ ${esc(t('hud.p_coll_active'))}`, `+${num(m.collApplied)}`));
    if (m.pioneer.owned) d.push(row(`🌟 ${esc(t('hud.p_pioneer'))}`, `+${num(m.pioneer.value)}`, '', ['pioneer', esc(t('hud.p_pioneer_help'))]));
    if (m.forge && m.forge.owned) d.push(row(`🔨 ${esc(t('hud.p_forge'))}`, `+${num(m.forge.value)}`, '', ['forge', esc(t('hud.p_forge_help'))]));
    const totalLbl = m.blockName ? t('hud.p_total_block', { block: m.blockName }) : t('hud.p_total');
    d.push(row(`<b>${esc(totalLbl)}</b>`, `<b class="hud-dmg">${num(m.total)}</b>`, 'hud-row-total'));
    let dmg = `<ul class="hud-rows">${d.join('')}</ul>`;
    if (m.capped) dmg += note(esc(t('hud.p_capped', { raw: num(m.raw), v: num(m.applied) })));

    // ── Bonus de collection
    const owned = m.souvenirs.owned + m.trophies.owned;
    const actv = m.souvenirs.active + m.trophies.active;
    let coll;
    if (!owned) coll = note(esc(t('hud.p_no_bonus')));
    else {
      coll = `<ul class="hud-rows">${row(esc(m.blockName ? t('hud.p_coll_count_block', { a: actv, n: owned, block: m.blockName }) : t('hud.p_coll_count', { a: actv, n: owned })),
        `+${num(bonusVal)}`, '', ['coll', esc(t('hud.p_coll_help'))])}</ul>`
        + bonusList('dmg', [m.souvenirs, m.trophies], block);
    }

    // ── Réserve et recharge
    let ch = '';
    if (m.charges) {
      const c = m.charges;
      const pct = c.max > 0 ? Math.max(0, Math.min(100, (c.now / c.max) * 100)) : 0;
      const lines = [row(esc(t('hud.p_charges')), `${int(c.now)} / ${int(c.max)}`, '', ['charges', esc(t('hud.p_charges_help'))]),
        row(esc(t('hud.p_regen')), esc(t('hud.p_regen_v', { sec: Number(c.regenSeconds).toLocaleString(lang(), { maximumFractionDigits: 1 }) })))];
      if (c.depleted) lines.push(row(esc(t('hud.p_resume_at')), `${int(c.now)} / ${int(c.resumeAt)}`));
      if (c.depleted && c.resumeMs > 0) lines.push(row(esc(t('hud.p_resume')), esc(dur(c.resumeMs))));
      else if (c.fullMs > 0) lines.push(row(esc(t('hud.p_full_in')), esc(dur(c.fullMs))));
      if (c.savePct > 0) lines.push(row(esc(t('hud.p_save')), `${num(c.savePct)} %`, '', ['save', esc(t('hud.p_save_help'))]));
      const bar = `<div class="hud-bar${c.depleted ? ' low' : ''}" role="progressbar" aria-label="${esc(t('hud.p_charges'))}" aria-valuemin="0" aria-valuemax="${c.max}" aria-valuenow="${c.now}"><span style="width:${pct.toFixed(1)}%"></span></div>`;
      ch = card(`🔋 ${esc(t('hud.p_charges_title'))}`, bar + `<ul class="hud-rows">${lines.join('')}</ul>`, 'charges');
    }
    // ── Autres effets
    const other = [];
    if (m.hpReduction > 0) other.push(row(esc(t('hud.p_hp_reduction')), `−${num(m.hpReduction * 100)} %`, '', ['hp', esc(t('hud.p_hp_help'))]));
    if (m.autodig > 0) other.push(row(`🤖 ${esc(t('hud.p_autodig'))}`, esc(t('hud.p_autodig_short', { v: num(m.autodig) })), '', ['autodig', esc(t('hud.p_autodig_help'))]));

    return hero
      + card(`⚔️ ${esc(t('hud.p_dmg_title'))}`, dmg, 'dmg')
      + card(`✨ ${esc(t('hud.p_bonus_title'))}`, coll, 'coll')
      + ch
      + (other.length ? card(esc(t('hud.p_other_title')), `<ul class="hud-rows">${other.join('')}</ul>`, 'other') : '')
      + `<div class="hud-links"><button type="button" class="account-link-btn hud-go" data-hud-go="upgrades">${esc(t('hud.go_upgrades'))}</button>`
      + `<button type="button" class="account-link-btn hud-go" data-hud-go="collection">${esc(t('hud.go_collection'))}</button></div>`;
  }

  function coinsHtml(m) {
    const block = (typeof Blocks !== 'undefined' && Blocks.current) ? (Blocks.natureOf ? Blocks.natureOf(Blocks.current) : Blocks.current.type) : null;   // rune (#144)
    // Solde exact au centime (#113) ; la fraction < 0,01 en cours n'apparaît que dans l'aide « ? » repliée
    const subTip = m.sub > 0 ? ['csub', esc(t('hud.c_sub_help', { v: NumFmt.exact(0.01) }))] : null;
    const head = `<ul class="hud-rows">${row(`<b>${esc(t('hud.c_balance'))}</b>`, `<b class="hud-coins">${esc(NumFmt.coinsExact(m.balanceCents))}</b>`, 'hud-row-total', subTip)}`
      + `${row(esc(t('hud.c_earned')), int(m.earned))}</ul>`;
    const f = [
      row(`🎒 ${esc(t('hud.c_bag', { n: m.bagLevel }))}`, `${mult(m.bagMult)}${m.bagSuspended ? ` ${muted(`(${esc(t('hud.p_suspended'))})`)}` : ''}`),
    ];
    if (m.relicPct > 0 || m.relics.length) {
      f.push(row(`💛 ${esc(t('hud.c_relics'))}`, mult(1 + m.relicPct)));
      for (const r of m.relics) f.push(row(`${esc(r.icon)} ${esc(r.name)} ${muted(esc(t('stats.pickaxe_val', { n: r.level })))}`, `+${num(r.value * 100)} %`, 'hud-row-sub'));
    }
    if (Math.abs(m.eventMult - 1) > EPS) f.push(row(`✨ ${esc(t('hud.c_event'))}`, mult(m.eventMult)));
    if (m.boostActive) f.push(row(`⚡ ${esc(t('hud.c_boost', { t: dur(m.boostMs) }))}`, mult(m.boostMult)));
    if (m.dayActive) f.push(row(`🎁 ${esc(t('hud.c_day_boost', { t: dur(m.dayMs) }))}`, mult(m.dayMult)));
    f.push(row(`<b>${esc(t('hud.c_mult_total'))}</b>`, `<b>${mult(m.mult)}</b>`, 'hud-row-sum', ['formula', esc(t('hud.c_formula'))]));
    let svHtml = '';
    const owned = m.souvenirs.owned + m.trophies.owned;
    if (owned) {
      const actv = m.souvenirs.active + m.trophies.active;
      svHtml = card(`✨ ${esc(t('hud.c_extra_title'))}`,
        `<ul class="hud-rows">${row(esc(t('hud.p_coll_count', { a: actv, n: owned })), `+${num(m.pct)} %`, '', ['cextra', esc(t('hud.c_extra_help'))])}</ul>`
        + (m.capped ? note(esc(t('hud.c_capped', { v: num(m.pct) }))) : '')
        + bonusList('coins', [m.souvenirs, m.trophies], block, ' %'), 'coll');
    }
    let ex = '';
    if (m.example) {
      const e = m.example;
      const lines = [row(esc(t('hud.c_ex_base')), int(e.base)), row(esc(t('hud.c_ex_mult', { m: mult(m.mult) })), esc(t('hud.c_ex_round', { raw: num(e.raw), v: int(e.main) })))];
      if (e.part > 0) lines.push(row(`✨ ${esc(t('hud.c_ex_part'))}`, `+${num(e.part)}`));
      lines.push(row(`<b>${esc(t('hud.c_ex_credited'))}</b>`, `<b class="hud-coins">${esc(NumFmt.coinsExact(e.creditedCents))}</b>`, 'hud-row-total'));
      ex = card(esc(m.blockName ? t('hud.c_ex_title_block', { block: m.blockName }) : t('hud.c_ex_title')), `<ul class="hud-rows">${lines.join('')}</ul>`
        + (e.fractional ? note(esc(t('hud.c_ex_carry', { v: NumFmt.exact(0.01) }))) : ''), 'ex');
    } else if (m.chest) {
      ex = note(esc(t('hud.c_ex_chest')));
    }
    return card('', head) + card(`🎒 ${esc(t('hud.c_mult_title'))}`, `<ul class="hud-rows">${f.join('')}</ul>`, 'mult')
      + svHtml + ex
      + note(esc(t('hud.c_season')))
      + `<div class="hud-links"><button type="button" class="account-link-btn hud-go" data-hud-go="upgrades">${esc(t('hud.go_upgrades'))}</button></div>`;
  }

  function gemsHtml() {
    return card('', `<ul class="hud-rows">${row(`<b>${esc(t('hud.c_balance'))}</b>`, `<b class="hud-gems">${int(GameState.gems)}</b>`, 'hud-row-total')}`
      + `${row(esc(t('hud.g_found')), int(GameState.stats?.gemsFound ?? 0))}</ul>`)
      + note(esc(t('hud.g_from'))) + note(esc(t('hud.g_use')))
      + `<div class="hud-links"><button type="button" class="account-link-btn hud-go" data-hud-go="upgrades">${esc(t('hud.go_upgrades'))}</button></div>`;
  }

  function depthHtml() {
    const d = n => esc(t('stats.depth_val', { n: int(n) }));
    return card('', `<ul class="hud-rows">${row(`<b>${esc(t('hud.d_now'))}</b>`, `<b>${d(GameState.depth)}</b>`, 'hud-row-total')}`
      + `${row(esc(t('hud.d_max')), d(Math.max(GameState.seasonStats?.maxDepth || 0, GameState.depth)))}</ul>`)
      + note(esc(t('hud.d_help')));
  }

  function fragsHtml() {
    const owned = Relics.DEFS.filter(d => Relics.getLevel(d.id) >= 1);
    const list = owned.length
      ? `<ul class="hud-items">${owned.map(d => `<li class="hud-item on"><span class="hud-item-ic" aria-hidden="true">${esc(d.icon || '✨')}</span>`
        + `<span class="hud-item-t"><span class="hud-item-n">${esc(Relics.displayName(d))} ${muted(esc(t('stats.pickaxe_val', { n: Relics.getLevel(d.id) })))}</span>`
        + `<span class="hud-item-s">${esc(Relics.formatBonus(d, Relics.getLevel(d.id)))}</span></span></li>`).join('')}</ul>`
      : note(esc(t('hud.f_none')));
    return card('', `<ul class="hud-rows">${row(`<b>${esc(t('hud.c_balance'))}</b>`, `<b class="hud-frags">${int(GameState.relicFragments)}</b>`, 'hud-row-total')}</ul>`)
      + note(esc(t('hud.f_use'))) + note(esc(t('hud.f_from')))
      + card(esc(t('hud.f_relics', { n: owned.length })), list, 'relics')
      + `<div class="hud-links"><button type="button" class="account-link-btn hud-go" data-hud-go="relics">${esc(t('hud.go_relics'))}</button></div>`;
  }

  // ── Détail du bloc actuel (#133) ────────────────────────────────────────────
  // Trace STRUCTURÉE du calcul réel du prochain coup et des pièces de CE bloc : chaque source avec sa valeur,
  // son unité, son groupe (additif / multiplicatif), son ordre dans le moteur, son état (appliquée, inactive et
  // pourquoi) et le total réellement appliqué. Mêmes fonctions que le jeu : MicroBonus.clickDamage (coup manuel),
  // PickaxeCharges (pioche émoussée), Upgrades.getAutoDigDamage (Auto-Dig) et BlockTrace.coinsNow (pièces créditées
  // par main.js). Aucun appel réseau : la fiche lit l'état local (bonus reçus du serveur toutes les 10 min).

  /** Effets d'une famille pour un type d'effet, avec état contre CE bloc maintenant. */
  function _sources(kind, block, nowMs) {
    const list = (Array.isArray(GameState.eventBonuses) ? GameState.eventBonuses : []).filter(b => b && b.kind === kind && b.value > 0);
    return bonusItems({ items: list }, block, nowMs);
  }

  function blockModel(nowMs = Date.now()) {
    const cur = typeof Blocks !== 'undefined' ? Blocks.current : null;
    if (!cur || !cur.type) return null;
    // Rune (#144) : calculs sur la nature tirée (pièces, bonus), nom et rareté du bloc affiché
    const type = (typeof Blocks.natureOf === 'function' && Blocks.natureOf(cur)) || cur.type;
    const shown = cur.type;
    const p = pickaxeModel(nowMs);
    const c = coinsModel(nowMs);
    const festive = !!cur.festiveId;

    // ── Dégâts du prochain coup manuel, dans l'ordre du moteur
    const dmgSteps = [{ order: 1, key: 'level', group: 'base', op: '+', unit: 'dmg', value: p.levelDamage, level: p.level, effLevel: p.effLevel, suspended: p.suspended, active: true }];
    for (const r of p.relics) {
      const def = Relics.DEFS.find(d => d.id === r.id);
      dmgSteps.push({ order: 2, key: 'relic', group: 'base', op: '+', unit: 'dmg', value: r.value, name: r.name, icon: r.icon, image: def?.image || null, level: r.level, active: true });
    }
    const flat = _sources('damage_flat', type, nowMs);
    const fam = { souvenir: 3, trophy: 4, pioneer: 5, forge: 6 };
    for (const it of flat) dmgSteps.push({ order: fam[it.family], key: it.family, group: 'flat', op: '+', unit: 'dmg', ...it });
    dmgSteps.sort((a, b) => a.order - b.order);
    const blunt = p.blunt;
    const dmgTotal = p.total;   // = valeur passée à PickaxeCharges.hit par onBlockHit (1 si émoussée)
    const hp = cur.hp, maxHp = cur.maxHp;
    const hits = dmgTotal > 0 ? BlockTrace.hitsToBreak(hp, dmgTotal) : null;
    // Clics exacts sauf si la réserve de charges s'épuise avant la fin du bloc (la pioche s'émousse : 1 dégât)
    let hitsExact = true;
    let hitsEstimate = hits;
    if (p.charges && !blunt && hits != null && p.charges.now < hits) {
      hitsExact = false;
      const left = Math.max(0, Math.round(hp * 100) - p.charges.now * Math.round(dmgTotal * 100)) / 100;
      hitsEstimate = p.charges.now + BlockTrace.hitsToBreak(left, 1);
    }
    const auto = Upgrades.getAutoDigDamage();
    const autoRelic = GameState.relicBonuses?.autodigBonus ?? 0;

    // ── Pièces : groupe multiplicatif puis groupe additif « % » (sur le brut), arrondis, crédit final
    const ex = c.example;
    const factors = [
      { order: 1, key: 'bag', mult: c.bagMult, level: c.bagLevel, suspended: c.bagSuspended, active: Math.abs(c.bagMult - 1) > EPS },
      { order: 2, key: 'relic', mult: 1 + c.relicPct, active: c.relicPct > 0, relics: c.relics },
      { order: 3, key: 'event', mult: c.eventMult, active: Math.abs(c.eventMult - 1) > EPS },
      { order: 4, key: 'boost', mult: c.boostMult, active: c.boostActive, ms: c.boostMs },
      { order: 5, key: 'day', mult: c.dayMult, active: c.dayActive, ms: c.dayMs, pct: c.dayPct },
    ];
    const pctSrc = _sources('coins_pct', type, nowMs).map(it => ({
      ...it, group: 'pct', unit: '%',
      // Part du bonus dans les pièces de CE bloc : le groupe « % » est additif, donc sa part est exacte (brut × v / 100)
      coins: it.active && ex ? ex.raw * it.value / 100 : 0,
    }));
    const saveSrc = p.charges ? _sources('charge_save_pct', type, nowMs) : [];
    return {
      block: { name: Blocks.displayName ? Blocks.displayName(shown) : shown.name, rarityKey: shown.rarityKey || null, depth: cur.depth,
        hp, maxHp, isChest: !!type.isChest, isGem: !!type.isGem, festive, reward: cur.reward },
      damage: { steps: dmgSteps, base: p.base, levelDamage: p.levelDamage, full: p.full, total: dmgTotal, blunt,
        gain: GameState.normAmount(dmgTotal - p.levelDamage), capped: p.capped, raw: p.raw, applied: p.applied, charges: p.charges, saveSrc },
      hits: { exact: hitsExact, n: hitsExact ? hits : hitsEstimate },
      autodig: { dps: auto, level: Upgrades.effectiveLevel('autodig'), relic: autoRelic, applies: auto > 0 && !festive,
        seconds: auto > 0 && !festive ? BlockTrace.hitsToBreak(hp, auto) : null },
      coins: { factors, mult: c.mult, pct: c.pct, pctSrc, example: ex, chest: !!type.isChest, capped: c.capped,
        gainCents: ex ? ex.creditedCents - Math.round(ex.base * 100) : 0 },
    };
  }

  const _fx = (it) => `<span class="hud-item-ic" aria-hidden="true">${visual(it.icon || '✨', it.image)}</span>`;
  function _srcLi(it, value, extra = '') {
    const subs = [it.month ? monthName(it.month) : '', it.from, it.active ? it.cond : (it.whyText || it.cond)].filter(Boolean).map(esc).join(' · ');
    return `<li class="hud-item${it.active ? ' on' : ' off'}">${_fx(it)}`
      + `<span class="hud-item-t"><span class="hud-item-n">${esc(it.name)}</span>${subs ? `<span class="hud-item-s">${subs}</span>` : ''}${extra}</span>`
      + `<span class="hud-item-v">${value}</span></li>`;
  }

  function blockHtml(m) {
    if (!m) return note(esc(t('blk.none')));
    const b = m.block;
    const rar = b.rarityKey ? t(`rarity.${b.rarityKey.replace('-', '_')}`) : '';
    // ── En-tête : bloc, PV, coups
    const head = [row(esc(t('blk.hp')), `${esc(NumFmt.hp(b.hp))} / ${esc(NumFmt.hp(b.maxHp))}`)];
    if (m.hits.n != null && Number.isFinite(m.hits.n)) {
      head.push(row(esc(t('blk.hits')), `${m.hits.exact ? '' : '≈ '}${int(m.hits.n)}`, '', m.hits.exact ? null : ['hits', esc(t('blk.hits_est'))]));
    }
    if (m.autodig.applies) head.push(row(`🤖 ${esc(t('blk.auto_time'))}`, esc(dur(m.autodig.seconds * 1000))));
    const hero = `<div class="hud-hero"><p class="hud-hero-lv">${esc(b.name)}${rar ? ` ${muted(esc(rar))}` : ''}</p>`
      + `<p class="hud-chips"><span class="hud-chip">${esc(t('stats.depth_val', { n: int(b.depth) }))}</span></p></div>`
      + `<ul class="hud-rows">${head.join('')}</ul>`;

    // ── Dégâts (groupe additif, ordre du moteur)
    const d = m.damage;
    const rows = [];
    const on = d.steps.filter(s => s.active), off = d.steps.filter(s => !s.active);
    for (const s of on) {
      if (s.key === 'level') {
        rows.push(row(`⛏ ${esc(t('hud.p_level_dmg'))} ${muted(esc(t('stats.pickaxe_val', { n: s.level })))}`,
          `${num(s.value)}${s.suspended ? ` ${muted(`(${esc(t('hud.p_suspended'))})`)}` : ''}`));
      } else if (s.key === 'relic') {
        rows.push(`<ul class="hud-items">${_srcLi({ ...s, active: true, cond: t('stats.pickaxe_val', { n: s.level }) }, `+${num(s.value)}`)}</ul>`);
      }
    }
    rows.push(row(esc(t('hud.p_base_total')), num(d.base), 'hud-row-sum'));
    const flatOn = on.filter(s => s.group === 'flat');
    if (flatOn.length) rows.push(`<ul class="hud-items">${flatOn.map(s => _srcLi(s, `+${num(s.value)}`)).join('')}</ul>`);
    rows.push(row(`<b>${esc(t('blk.dmg_full'))}</b>`, `<b class="hud-dmg">${num(d.full)}</b>`, 'hud-row-total', ['dorder', esc(t('blk.dmg_order'))]));
    if (d.blunt) rows.push(row(`🪫 ${esc(t('blk.blunt'))}`, `<b class="hud-dmg">${num(d.total)}</b>`, 'hud-row-total', ['blunt', esc(t('hud.p_blunt', { v: num(d.full) }))]));
    let dmg = rows.join('');
    if (d.capped) dmg += note(esc(t('hud.p_capped', { raw: num(d.raw), v: num(d.applied) })));
    if (off.length) dmg += `<details class="hud-more" data-k="blk-doff"><summary>${esc(t('blk.inactive', { n: off.length }))}</summary>`
      + `<ul class="hud-items">${off.map(s => _srcLi(s, muted(`+${num(s.value)}`))).join('')}</ul></details>`;
    if (d.charges) {
      const ch = d.charges;
      const lines = [row(`🔋 ${esc(t('hud.p_charges'))}`, `${int(ch.now)} / ${int(ch.max)}`)];
      if (ch.savePct > 0) lines.push(row(esc(t('hud.p_save')), `${num(ch.savePct)} %`, '', ['save', esc(t('hud.p_save_help'))]));
      dmg += `<ul class="hud-rows">${lines.join('')}</ul>`;
    }

    // ── Auto-Dig (séparé : aucun bonus de collection, jamais sur un bloc festif)
    let auto = '';
    if (m.autodig.dps > 0) {
      const a = [row(`🤖 ${esc(t('hud.p_autodig'))} ${muted(esc(t('stats.pickaxe_val', { n: m.autodig.level })))}`, num(GameState.normAmount(m.autodig.dps - m.autodig.relic)))];
      if (m.autodig.relic > 0) a.push(row(esc(t('hud.p_relics')), `+${num(m.autodig.relic)}`));
      a.push(row(`<b>${esc(t('blk.auto_total'))}</b>`, `<b>${esc(t('hud.p_autodig_short', { v: num(m.autodig.dps) }))}</b>`, 'hud-row-total', ['auto', esc(t('hud.p_autodig_help'))]));
      auto = card(`🤖 ${esc(t('blk.auto_title'))}`, `<ul class="hud-rows">${a.join('')}</ul>`
        + (b.festive ? note(esc(t('festive.autodig_hint'))) : ''), 'auto');
    }

    // ── Pièces
    const c = m.coins;
    let coins;
    if (c.chest) coins = note(esc(t('hud.c_ex_chest')));
    else if (!c.example) coins = note(esc(t('blk.no_coins')));
    else {
      const e = c.example;
      const r = [row(esc(t('blk.c_base')), int(e.base), '', ['cbase', esc(t('blk.c_base_help'))])];
      const lbl = f => {
        if (f.key === 'bag') return `🎒 ${esc(t('hud.c_bag', { n: f.level }))}${f.suspended ? ` ${muted(`(${esc(t('hud.p_suspended'))})`)}` : ''}`;
        if (f.key === 'relic') return `💛 ${esc(t('hud.c_relics'))}`;
        if (f.key === 'event') return `✨ ${esc(t('hud.c_event'))}`;
        if (f.key === 'boost') return `⚡ ${esc(f.active ? t('hud.c_boost', { t: dur(f.ms) }) : t('blk.boost_off'))}`;
        return `🎁 ${esc(f.active ? t('hud.c_day_boost', { t: dur(f.ms) }) : t('blk.day_off'))}`;
      };
      for (const f of c.factors) {
        r.push(row(lbl(f), f.active ? mult(f.mult) : muted(mult(1)), f.active ? '' : 'hud-row-off'));
        if (f.key === 'relic') for (const x of f.relics) r.push(row(`${esc(x.icon)} ${esc(x.name)} ${muted(esc(t('stats.pickaxe_val', { n: x.level })))}`, `+${num(x.value * 100)} %`, 'hud-row-sub'));
      }
      r.push(row(esc(t('blk.c_raw', { m: mult(c.mult) })), fine(e.raw), 'hud-row-sum', ['cmult', esc(t('blk.c_mult_help'))]));
      r.push(row(esc(t('blk.c_main')), int(e.main), '', ['cround', esc(t('blk.c_round_help'))]));
      let pctHtml = '';
      const pon = c.pctSrc.filter(s => s.active), poff = c.pctSrc.filter(s => !s.active);
      if (pon.length) {
        pctHtml += `<ul class="hud-items">${pon.map(s => _srcLi(s, `+${num(s.value)} %`, `<span class="hud-item-s">${esc(t('blk.c_part_one', { v: fine(s.coins) }))}</span>`)).join('')}</ul>`;
      }
      const r2 = [];
      if (c.pctSrc.length) r2.push(row(`✨ ${esc(t('blk.c_pct', { p: num(c.pct) }))}`, `+${fine(e.part)}`, '', ['cpct', esc(t('hud.c_extra_help'))]));
      r2.push(row(esc(t('blk.c_expected')), esc(fine(e.trace.expected)), '', ['cexp', esc(t('blk.c_expected_help'))]));
      r2.push(row(`<b>${esc(t('blk.c_credited'))}</b>`, `<b class="hud-coins">${esc(NumFmt.coinsExact(e.creditedCents))}</b>`, 'hud-row-total'));
      if (b.isGem) r2.push(row(`💎 ${esc(t('blk.gem'))}`, '+1'));
      coins = `<ul class="hud-rows">${r.join('')}</ul>${pctHtml}<ul class="hud-rows">${r2.join('')}</ul>`
        + (e.fractional ? note(esc(t('hud.c_ex_carry', { v: NumFmt.exact(0.01) }))) : '')
        + (c.capped ? note(esc(t('hud.c_capped', { v: num(c.pct) }))) : '');
      if (poff.length) coins += `<details class="hud-more" data-k="blk-coff"><summary>${esc(t('blk.inactive', { n: poff.length }))}</summary>`
        + `<ul class="hud-items">${poff.map(s => _srcLi(s, muted(`+${num(s.value)} %`))).join('')}</ul></details>`;
    }
    if (b.festive) coins += note(esc(t('festive.block_hint')));

    return hero
      + card(`⚔️ ${esc(t('blk.dmg_title'))}`, dmg, 'dmg')
      + auto
      + card(`💰 ${esc(t('blk.coins_title'))}`, coins, 'coins')
      + note(esc(t('blk.footer')))
      + `<div class="hud-links"><button type="button" class="account-link-btn hud-go" data-hud-go="upgrades">${esc(t('hud.go_upgrades'))}</button>`
      + `<button type="button" class="account-link-btn hud-go" data-hud-go="collection">${esc(t('hud.go_collection'))}</button></div>`;
  }

  /**
   * Montants COURTS des lignes sous le bloc (#156) : pièces du bloc exactes au centime jusqu'à 9 999,99
   * (« 1 334,11 »), gain exact sous 1 000 (« +595,90 ») ; au-delà, format compact tronqué de la barre du haut
   * (#113 : « 12K », « +1,25K », « 1,68M »). La valeur exacte reste dans la fiche « Détail du bloc » et dans
   * l'infobulle. Aucune incidence sur le calcul : affichage seulement.
   */
  const shortCoins = (cents, limitCents) => (Math.abs(Math.trunc(Number(cents) || 0)) < limitCents ? NumFmt.coinsExact(cents) : NumFmt.coinsCompact(cents));
  const COINS_EXACT_MAX = 1_000_000;   // centimes : valeur du bloc exacte sous 10 000 pièces
  const GAIN_EXACT_MAX = 100_000;      // centimes : gain exact sous 1 000 pièces
  /** Dégâts courts (#156) : exacts sous 1 000 (num), compacts au-delà (même format que les pièces). */
  const shortDmg = v => (Math.abs(Number(v) || 0) < 1000 ? num(v) : NumFmt.coinsCompact(Math.round((Number(v) || 0) * 100)));

  /**
   * Deux lignes compactes cliquables sous le bloc (#133) : dégâts du prochain coup et pièces de CE bloc, valeur
   * réelle et gain par rapport à la base (niveau de pioche seul ; pièces du bloc sans aucun bonus).
   * Disposition fixe (#156, captures du 21/12) : deux cellules de grille de largeur fixe, une seule ligne de texte
   * par cellule (jamais de retour à la ligne) — la hauteur ne dépend d'aucune valeur, le bouton « Doubler » ne
   * bouge pas d'un bloc à l'autre. Ordre : icône, valeur (jamais coupée), unité, gain, repères ⚡🎁✨💎🎄.
   */
  function blockLinesHtml(nowMs = Date.now()) {
    // Version légère (appelée à chaque coup) : totaux seulement, sans la description de chaque source
    const cur = typeof Blocks !== 'undefined' ? Blocks.current : null;
    if (!cur || !cur.type) return '';
    const p = pickaxeModel(nowMs);
    const c = coinsModel(nowMs);
    const d = { blunt: p.blunt, total: p.total, gain: GameState.normAmount(p.total - p.levelDamage) };
    const ex = c.example;
    const nat = (typeof Blocks.natureOf === 'function' && Blocks.natureOf(cur)) || cur.type;   // rune (#144)
    const m = { block: { rarityKey: cur.type.rarityKey, isGem: !!nat.isGem },
      coins: { chest: !!cur.type.isChest, example: ex, pct: c.pct, gainCents: ex ? ex.creditedCents - Math.round(ex.base * 100) : 0,
        factors: [{ key: 'boost', active: c.boostActive }, { key: 'day', active: c.dayActive }] } };
    const gainD = d.blunt ? '' : (d.gain > 0 ? `<span class="blk-gain">+${shortDmg(d.gain)}</span>` : '');
    const dmgV = d.blunt ? `1 🪫` : shortDmg(d.total);
    const dTitle = d.blunt ? t('blk.open_dmg') : `${num(d.total)} ${t('blk.per_hit')} — ${t('blk.open_dmg')}`;
    const dLine = `<button type="button" class="blk-line blk-line-dmg" data-blk="dmg" aria-haspopup="dialog" title="${esc(dTitle)}">`
      + `<span class="blk-ic" aria-hidden="true">⚔️</span><b class="blk-v">${dmgV}</b><span class="blk-u">${esc(t('blk.per_hit'))}</span>${gainD}</button>`;
    let cLine;
    const coinIc = typeof UiIcons !== 'undefined' ? UiIcons.html('pieces', '💰') : '💰';
    const festive = cur.festiveId ? '🎄' : '';
    if (m.coins.chest) {
      const table = (typeof Chests !== 'undefined' && (Chests.TABLES[m.block.rarityKey] ?? Chests.TABLES.commun)) || [];
      const ICONS = { coins: '💰', relics: '🔮', boost: '⚡' };
      const icons = [...new Set(table.map(e => ICONS[e.type]))].filter(Boolean).join(' ');
      cLine = `<button type="button" class="blk-line blk-line-coins" data-blk="coins" aria-haspopup="dialog" title="${esc(t('blk.open_coins'))}">`
        + `<span class="reward-chest">${icons} ${esc(t('ui.chest_loot'))}</span></button>`;
    } else if (m.coins.example) {
      const e = m.coins.example;
      const tags = m.coins.factors.filter(f => f.active && (f.key === 'boost' || f.key === 'day')).map(f => (f.key === 'boost' ? '⚡' : '🎁')).join('');
      const pctTag = m.coins.pct > 0 ? '✨' : '';
      const allTags = `${tags}${pctTag}${m.block.isGem ? '💎' : ''}${festive}`;
      const gain = m.coins.gainCents > 0 ? `<span class="blk-gain">+${esc(shortCoins(m.coins.gainCents, GAIN_EXACT_MAX))}</span>` : '';
      const cTitle = `${NumFmt.coinsExact(e.creditedCents)} ${t('blk.per_block')}`
        + `${m.coins.gainCents > 0 ? ` (+${NumFmt.coinsExact(m.coins.gainCents)})` : ''} — ${t('blk.open_coins')}`;
      cLine = `<button type="button" class="blk-line blk-line-coins" data-blk="coins" aria-haspopup="dialog" title="${esc(cTitle)}">`
        + `<span class="blk-ic" aria-hidden="true">${coinIc}</span><b class="blk-v reward-final">${esc(shortCoins(e.creditedCents, COINS_EXACT_MAX))}</b><span class="blk-u">${esc(t('blk.per_block'))}</span>${gain}`
        + `${allTags ? `<span class="blk-tags" aria-hidden="true">${allTags}</span>` : ''}</button>`;
    } else cLine = `<span class="blk-line blk-line-empty" aria-hidden="true"></span>`;   // cellule réservée : hauteur fixe
    return `<div class="blk-lines">${dLine}${cLine}</div>`;
  }

  /** Chaque fiche : titre (en-tête fixe de la fenêtre) + contenu défilant. */
  const RENDER = {
    pickaxe: () => ({ title: `⛏ ${t('hud.p_title')}`, body: pickaxeHtml(pickaxeModel()) }),
    coins: () => ({ title: `💰 ${t('hud.c_title')}`, body: coinsHtml(coinsModel()) }),
    gems: () => ({ title: `💎 ${t('hud.g_title')}`, body: gemsHtml() }),
    depth: () => ({ title: `⬇ ${t('hud.d_title')}`, body: depthHtml() }),
    frags: () => ({ title: `🔮 ${t('hud.f_title')}`, body: fragsHtml() }),
    block: () => ({ title: `🔎 ${t('blk.title')}`, body: blockHtml(blockModel()) }),
  };
  // ── Fenêtre ─────────────────────────────────────────────────────────────────

  let _kind = null;
  let _opener = null;
  let _last = '';
  let _timer = null;
  let _hist = false;

  const $ = id => document.getElementById(id);
  const isOpen = () => !!_kind;

  function _paint(force) {
    const body = $('hud-modal-body');
    if (!body || !_kind) return;
    const { title, body: html } = RENDER[_kind]();
    if (!force && html === _last) return;
    // Conserve les détails dépliés, le focus et la position de lecture entre deux actualisations
    const openK = [...body.querySelectorAll('details[open][data-k]')].map(d => d.dataset.k);
    const act = document.activeElement && body.contains(document.activeElement) ? document.activeElement : null;
    const focusK = act ? act.closest('details')?.dataset.k : null;
    const focusGo = act ? act.dataset?.hudGo : null;
    const focusTip = act ? act.dataset?.hudTip : null;
    const scroll = $('hud-modal-scroll');
    const top = scroll ? scroll.scrollTop : 0;
    _last = html;
    const h = $('hud-modal-title');
    if (h && h.textContent !== title) h.textContent = title;
    body.innerHTML = html;
    for (const k of openK) { const d = body.querySelector(`details[data-k="${k}"]`); if (d) d.open = true; }
    if (focusTip) body.querySelector(`[data-hud-tip="${focusTip}"]`)?.focus({ preventScroll: true });
    else if (focusK) body.querySelector(`details[data-k="${focusK}"] > summary`)?.focus({ preventScroll: true });
    else if (focusGo) body.querySelector(`[data-hud-go="${focusGo}"]`)?.focus({ preventScroll: true });
    if (scroll) scroll.scrollTop = top;
  }

  function _onKey(e) {
    if (!_kind) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const inner = $('hud-modal-inner');
    const f = [...inner.querySelectorAll('button, summary')].filter(x => x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !inner.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function _onPop() { if (_kind) { _hist = false; close(); } }

  /** Ouvre la fiche `kind` ; une autre fiche ouverte est remplacée (jamais deux à la fois). */
  function open(kind, opener, sec = null) {
    const modal = $('hud-modal');
    if (!modal || !RENDER[kind]) return false;
    // Jamais par-dessus une découverte de souvenir (#56) ou une vérification anti-bot (#25)
    if (typeof discoveryOpen === 'function' && discoveryOpen()) return false;
    const gate = $('antibot-modal');
    if (gate && !gate.hidden) return false;
    if (typeof closeMinelog === 'function') closeMinelog();
    const _kindChanged = !!_kind && _kind !== kind;
    if (_kindChanged) _setExpanded(false);
    const first = !_kind;
    _kind = kind;
    _opener = opener || _opener;
    _setExpanded(true);
    if (first || _kindChanged) { _tips.clear(); }
    _paint(true);
    modal.hidden = false;
    const sc = $('hud-modal-scroll');
    if (sc && (first || _kindChanged)) sc.scrollTop = 0;
    // #133 : ligne « pièces » sous le bloc → la fiche s'ouvre sur la section demandée
    if (sc && sec) { const el = $('hud-modal-body')?.querySelector(`[data-sec="${sec}"]`); if (el) sc.scrollTop = Math.max(0, el.offsetTop - sc.offsetTop - 8); }
    if (first) {
      document.addEventListener('keydown', _onKey);
      // Bouton Retour du téléphone : ferme la fiche au lieu de quitter le jeu
      try { history.pushState({ digHud: 1 }, ''); _hist = true; window.addEventListener('popstate', _onPop); } catch (_) { _hist = false; }
      _timer = setInterval(() => { if (!document.hidden) _paint(false); }, 1000);
    }
    $('btn-hud-modal-x')?.focus({ preventScroll: true });
    return true;
  }

  function _setExpanded(v) {
    const b = _kind && document.querySelector(`[data-hud="${_kind}"]`);
    if (b) b.setAttribute('aria-expanded', v ? 'true' : 'false');
  }

  function close() {
    const modal = $('hud-modal');
    if (!_kind) return;
    _setExpanded(false);
    _kind = null;
    _last = '';
    if (modal) modal.hidden = true;
    clearInterval(_timer);
    _timer = null;
    document.removeEventListener('keydown', _onKey);
    window.removeEventListener('popstate', _onPop);
    if (_hist) { _hist = false; try { if (history.state && history.state.digHud) history.back(); } catch (_) {} }
    const o = _opener;
    _opener = null;
    if (o && o.isConnected && typeof o.focus === 'function') o.focus({ preventScroll: true });
  }

  /** À appeler après un changement d'état (rendu des stats) : rafraîchit la fiche ouverte seulement. */
  function refresh() { if (_kind) _paint(false); }

  function init(go) {
    const modal = $('hud-modal');
    if (!modal) return;
    document.querySelectorAll('[data-hud]').forEach(b => {
      b.addEventListener('click', () => open(b.dataset.hud, b));
    });
    $('btn-hud-modal-close')?.addEventListener('click', close);
    $('btn-hud-modal-x')?.addEventListener('click', close);
    modal.addEventListener('click', e => {
      if (e.target === modal) { close(); return; }
      const tip = e.target.closest?.('[data-hud-tip]');
      if (tip) {
        const k = tip.dataset.hudTip;
        if (_tips.has(k)) _tips.delete(k); else _tips.add(k);
        tip.focus({ preventScroll: true });
        _paint(true);
        return;
      }
      const g = e.target.closest?.('[data-hud-go]');
      if (g) { const v = g.dataset.hudGo; close(); if (typeof go === 'function') go(v); }
    });
  }

  return { init, open, close, refresh, isOpen, pickaxeModel, coinsModel, coinsHtml, bonusItems, num, blockModel, blockHtml, blockLinesHtml, monthName };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HudSheets;
