/**
 * hudSheets.js — Fiches de la barre du haut (#108) : Pioche (niveau + dégâts réunis), Pièces,
 * Gemmes, Profondeur et Fragments. Une seule fiche ouverte à la fois, par-dessus le jeu.
 * Dépend de : GameState, Upgrades, Relics, MicroBonus, PickaxeCharges, Balance, Blocks, NumFmt, t()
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
    const block = (typeof Blocks !== 'undefined' && Blocks.current) ? Blocks.current.type : null;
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
    const souvenirs = _group(list.filter(b => !isTrophy(b)), 'damage_flat', block, nowMs, 'damage');
    const trophies = _group(list.filter(isTrophy), 'damage_flat', block, nowMs, 'damage');
    const raw = GameState.normAmount(souvenirs.value + trophies.value);
    const applied = GameState.normAmount(full - base);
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
        fullMs: PickaxeCharges.msUntilFull(nowMs),
        savePct: save,
      };
    }
    return {
      level, effLevel, suspended, maxLevel: Upgrades.DEFS.find(d => d.id === 'pickaxe')?.maxLevel ?? null,
      levelDamage: effLevel, relicFlat, relics,
      base, souvenirs, trophies, raw, applied, capped: raw > applied + EPS,
      full, total: blunt ? 1 : full, blunt, charges,
      hpReduction: GameState.relicBonuses?.hpReduction ?? 0,
      autodig: Upgrades.getAutoDigDamage(),
      blockName: block && typeof Blocks.displayName === 'function' ? Blocks.displayName(block) : null,
    };
  }

  /**
   * Décomposition des pièces : facteurs du moteur (Upgrades.getRewardMultiplier × boost), bonus
   * « % de pièces » des souvenirs/trophées (crédités en pièces entières, fraction en réserve) et
   * exemple chiffré sur le bloc actuel, calculé comme la destruction du bloc (main.js).
   */
  function coinsModel(nowMs = Date.now()) {
    const cur = typeof Blocks !== 'undefined' ? Blocks.current : null;
    const block = cur ? cur.type : null;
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
    const mult = Upgrades.getRewardMultiplier() * boostMult;
    const list = Array.isArray(GameState.eventBonuses) ? GameState.eventBonuses : [];
    const pct = list.length ? MicroBonus.coinsPct(list, { block, cap: GameState.eventBonusCaps?.coinsPct, nowMs }) : 0;
    const souvenirs = _group(list.filter(b => !isTrophy(b)), 'coins_pct', block, nowMs, 'coinsPct');
    const trophies = _group(list.filter(isTrophy), 'coins_pct', block, nowMs, 'coinsPct');
    const carry = Number(GameState.microCarry?.coins) || 0;
    let example = null;
    if (cur && block && !block.isChest && cur.reward > 0) {
      const main = Math.ceil(cur.reward * mult);   // même expression que la destruction du bloc
      const part = pct > 0 ? cur.reward * mult * pct / 100 : 0;
      const whole = Math.floor(carry + part + EPS);
      example = { base: cur.reward, raw: cur.reward * mult, main, part, whole, credited: main + whole, carryAfter: Math.max(0, carry + part - whole) };
    }
    return {
      balance: GameState.coins, earned: GameState.stats?.totalCoinsEarned ?? 0,
      bagLevel, bagMult, bagSuspended: Upgrades.isEffectSuspended('bag'),
      relicPct, relics, eventMult, boostActive, boostMult, boostMs: boostActive ? GameState.coinBoost.expiresAt - nowMs : 0,
      mult, pct, souvenirs, trophies, capped: GameState.normAmount(souvenirs.value + trophies.value) > pct + EPS,
      carry, example, chest: !!block?.isChest,
    };
  }

  // ── Rendu ──────────────────────────────────────────────────────────────────

  const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(String(s)) : String(s));
  const lang = () => (typeof I18n !== 'undefined' ? I18n.getCurrent() : 'fr');
  /** Au plus 2 décimales ; un effet réel plus petit que 0,01 s'affiche « < 0,01 », jamais « 0 ». */
  function num(v) {
    const n = Number(v) || 0;
    if (n > 0 && n < 0.005) return `< ${NumFmt.exact(0.01)}`;
    return NumFmt.exact(n);
  }
  const int = v => Number(Math.floor(Number(v) || 0)).toLocaleString(lang());
  const mult = m => `× ${Number(m).toLocaleString(lang(), { maximumFractionDigits: 2 })}`;
  function dur(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    if (h) return t('hud.dur_hm', { h, m: String(m).padStart(2, '0') });
    if (m) return t('hud.dur_ms', { m, sec: String(r).padStart(2, '0') });
    return t('hud.dur_s', { sec: r });
  }

  const row = (label, value, cls = '') => `<li class="hud-row${cls ? ` ${cls}` : ''}"><span class="hud-row-l">${label}</span><span class="hud-row-v">${value}</span></li>`;
  const note = (txt) => `<p class="hud-note">${txt}</p>`;

  function _bonusDetails(key, g) {
    if (!g.owned) return '';
    const items = g.items.map(b => `<li>${esc(MicroBonus.describeWithState(b, lang(), Date.now()))}</li>`).join('');
    return `<li class="hud-row-more"><details class="hud-more" data-k="${key}"><summary>${esc(t('hud.details', { n: g.owned }))}</summary><ul class="hud-sub">${items}</ul></details></li>`;
  }

  function pickaxeHtml(m) {
    const lv = esc(t('stats.pickaxe_val', { n: m.level }));
    const rows = [
      row(esc(t('hud.p_level')), `${lv}${m.maxLevel ? ` <span class="hud-muted">/ ${esc(m.maxLevel)}</span>` : ''}`),
      row(esc(t('hud.p_level_dmg')), `${num(m.levelDamage)}${m.suspended ? ` <span class="hud-muted">(${esc(t('hud.p_suspended'))})</span>` : ''}`),
    ];
    if (m.relicFlat > 0 || m.relics.length) {
      rows.push(row(esc(t('hud.p_relics')), `+${num(m.relicFlat)}`));
    }
    let sub = '';
    if (m.relics.length) {
      sub = `<ul class="hud-sub">${m.relics.map(r => `<li>${esc(r.icon)} ${esc(r.name)} <span class="hud-muted">${esc(t('stats.pickaxe_val', { n: r.level }))}</span> : +${num(r.value)}</li>`).join('')}</ul>`;
    }
    const base = row(`<b>${esc(t('hud.p_base_total'))}</b>`, `<b>${num(m.base)}</b>`, 'hud-row-sum');
    const bonus = [];
    if (m.souvenirs.owned) bonus.push(row(`✨ ${esc(t('hud.p_souvenirs', { n: m.souvenirs.active }))}`, `+${num(m.souvenirs.value)}`) + _bonusDetails('ds', m.souvenirs));
    if (m.trophies.owned) bonus.push(row(`🏆 ${esc(t('hud.p_trophies', { n: m.trophies.active }))}`, `+${num(m.trophies.value)}`) + _bonusDetails('dt', m.trophies));
    const cond = m.souvenirs.owned - m.souvenirs.active + m.trophies.owned - m.trophies.active;
    const extra = [];
    if (cond > 0) extra.push(note(esc(t('hud.p_conditional', { n: cond }))));
    if (m.capped) extra.push(note(esc(t('hud.p_capped', { raw: num(m.raw), v: num(m.applied) }))));
    if (!bonus.length) extra.push(note(esc(t('hud.p_no_bonus'))));
    const totalLbl = m.blockName ? t('hud.p_total_block', { block: m.blockName }) : t('hud.p_total');
    let total = row(`<b>${esc(totalLbl)}</b>`, `<b class="hud-dmg">${num(m.total)}</b>`, 'hud-row-total');
    if (m.blunt) total += note(`🪫 ${esc(t('hud.p_blunt', { v: num(m.full) }))}`);
    let ch = '';
    if (m.charges) {
      const c = m.charges;
      const lines = [row(esc(t('hud.p_charges')), `${int(c.now)} / ${int(c.max)}`),
        row(esc(t('hud.p_regen')), esc(t('hud.p_regen_v', { sec: Number(c.regenSeconds).toLocaleString(lang(), { maximumFractionDigits: 1 }) })))];
      if (c.depleted && c.resumeMs > 0) lines.push(row(esc(t('hud.p_resume')), esc(dur(c.resumeMs))));
      else if (c.fullMs > 0) lines.push(row(esc(t('hud.p_full_in')), esc(dur(c.fullMs))));
      if (c.savePct > 0) lines.push(row(esc(t('hud.p_save')), `${num(c.savePct)} %`));
      ch = `<h3 class="hud-h">${esc(t('hud.p_charges_title'))}</h3><ul class="hud-rows">${lines.join('')}</ul>`
        + note(esc(t('hud.p_charges_help')));
    }
    const other = [];
    if (m.hpReduction > 0) other.push(row(esc(t('hud.p_hp_reduction')), `−${num(m.hpReduction * 100)} %`));
    if (m.autodig > 0) other.push(row(esc(t('hud.p_autodig')), esc(t('hud.p_autodig_v', { v: num(m.autodig) }))));
    return `<h2 id="hud-modal-title" class="hud-title">⛏ ${esc(t('hud.p_title'))}</h2>`
      + `<ul class="hud-rows">${rows.join('')}</ul>${sub}<ul class="hud-rows">${base}</ul>`
      + note(esc(t('hud.p_base_help')))
      + (bonus.length ? `<h3 class="hud-h">${esc(t('hud.p_bonus_title'))}</h3><ul class="hud-rows">${bonus.join('')}</ul>` : '')
      + extra.join('')
      + `<ul class="hud-rows">${total}</ul>`
      + ch
      + (other.length ? `<h3 class="hud-h">${esc(t('hud.p_other_title'))}</h3><ul class="hud-rows">${other.join('')}</ul>` : '')
      + `<button type="button" class="account-link-btn hud-go" data-hud-go="upgrades">${esc(t('hud.go_upgrades'))}</button>`;
  }

  function coinsHtml(m) {
    const f = [
      row(`🎒 ${esc(t('hud.c_bag', { n: m.bagLevel }))}`, `${mult(m.bagMult)}${m.bagSuspended ? ` <span class="hud-muted">(${esc(t('hud.p_suspended'))})</span>` : ''}`),
    ];
    if (m.relicPct > 0 || m.relics.length) f.push(row(`💛 ${esc(t('hud.c_relics'))}`, mult(1 + m.relicPct)));
    if (Math.abs(m.eventMult - 1) > EPS) f.push(row(`✨ ${esc(t('hud.c_event'))}`, mult(m.eventMult)));
    if (m.boostActive) f.push(row(`⚡ ${esc(t('hud.c_boost', { t: dur(m.boostMs) }))}`, mult(m.boostMult)));
    f.push(row(`<b>${esc(t('hud.c_mult_total'))}</b>`, `<b>${mult(m.mult)}</b>`, 'hud-row-sum'));
    const relicSub = m.relics.length
      ? `<ul class="hud-sub">${m.relics.map(r => `<li>${esc(r.icon)} ${esc(r.name)} <span class="hud-muted">${esc(t('stats.pickaxe_val', { n: r.level }))}</span> : +${num(r.value * 100)} %</li>`).join('')}</ul>` : '';
    const sv = [];
    if (m.souvenirs.owned) sv.push(row(`✨ ${esc(t('hud.c_souvenirs', { n: m.souvenirs.active }))}`, `+${num(m.souvenirs.value)} %`) + _bonusDetails('cs', m.souvenirs));
    if (m.trophies.owned) sv.push(row(`🏆 ${esc(t('hud.c_trophies', { n: m.trophies.active }))}`, `+${num(m.trophies.value)} %`) + _bonusDetails('ct', m.trophies));
    let svHtml = '';
    if (sv.length) {
      svHtml = `<h3 class="hud-h">${esc(t('hud.c_extra_title'))}</h3><ul class="hud-rows">${sv.join('')}</ul>`
        + note(esc(t('hud.c_extra_help')))
        + (m.capped ? note(esc(t('hud.c_capped', { v: num(m.pct) }))) : '')
        + `<ul class="hud-rows">${row(esc(t('hud.c_carry')), esc(t('hud.c_carry_v', { v: num(m.carry) })))}</ul>`;
    }
    let ex = '';
    if (m.example) {
      const e = m.example;
      const lines = [row(esc(t('hud.c_ex_base')), int(e.base)), row(esc(t('hud.c_ex_mult', { m: mult(m.mult) })), esc(t('hud.c_ex_round', { raw: num(e.raw), v: int(e.main) })))];
      if (e.part > 0) lines.push(row(`✨ ${esc(t('hud.c_ex_part'))}`, `+${num(e.part)}`));
      lines.push(row(`<b>${esc(t('hud.c_ex_credited'))}</b>`, `<b class="hud-coins">${int(e.credited)}</b>`, 'hud-row-total'));
      ex = `<h3 class="hud-h">${esc(t('hud.c_ex_title'))}</h3><ul class="hud-rows">${lines.join('')}</ul>`
        + (e.part > 0 ? note(esc(t('hud.c_ex_carry', { v: num(e.carryAfter) }))) : '');
    } else if (m.chest) {
      ex = note(esc(t('hud.c_ex_chest')));
    }
    return `<h2 id="hud-modal-title" class="hud-title">💰 ${esc(t('hud.c_title'))}</h2>`
      + `<ul class="hud-rows">${row(`<b>${esc(t('hud.c_balance'))}</b>`, `<b class="hud-coins">${int(m.balance)}</b>`, 'hud-row-total')}`
      + `${row(esc(t('hud.c_earned')), int(m.earned))}</ul>`
      + note(esc(t('hud.c_formula')))
      + `<h3 class="hud-h">${esc(t('hud.c_mult_title'))}</h3><ul class="hud-rows">${f.join('')}</ul>${relicSub}`
      + svHtml + ex
      + note(esc(t('hud.c_season')))
      + `<button type="button" class="account-link-btn hud-go" data-hud-go="upgrades">${esc(t('hud.go_upgrades'))}</button>`;
  }

  function gemsHtml() {
    return `<h2 id="hud-modal-title" class="hud-title">💎 ${esc(t('hud.g_title'))}</h2>`
      + `<ul class="hud-rows">${row(`<b>${esc(t('hud.c_balance'))}</b>`, `<b class="hud-gems">${int(GameState.gems)}</b>`, 'hud-row-total')}`
      + `${row(esc(t('hud.g_found')), int(GameState.stats?.gemsFound ?? 0))}</ul>`
      + note(esc(t('hud.g_from'))) + note(esc(t('hud.g_use')))
      + `<button type="button" class="account-link-btn hud-go" data-hud-go="upgrades">${esc(t('hud.go_upgrades'))}</button>`;
  }

  function depthHtml() {
    const d = n => esc(t('stats.depth_val', { n: int(n) }));
    return `<h2 id="hud-modal-title" class="hud-title">⬇ ${esc(t('hud.d_title'))}</h2>`
      + `<ul class="hud-rows">${row(`<b>${esc(t('hud.d_now'))}</b>`, `<b>${d(GameState.depth)}</b>`, 'hud-row-total')}`
      + `${row(esc(t('hud.d_max')), d(Math.max(GameState.seasonStats?.maxDepth || 0, GameState.depth)))}</ul>`
      + note(esc(t('hud.d_help')));
  }

  function fragsHtml() {
    const owned = Relics.DEFS.filter(d => Relics.getLevel(d.id) >= 1);
    const list = owned.length
      ? `<ul class="hud-sub">${owned.map(d => `<li>${esc(d.icon || '✨')} ${esc(Relics.displayName(d))} <span class="hud-muted">${esc(t('stats.pickaxe_val', { n: Relics.getLevel(d.id) }))}</span> — ${esc(Relics.formatBonus(d, Relics.getLevel(d.id)))}</li>`).join('')}</ul>`
      : note(esc(t('hud.f_none')));
    return `<h2 id="hud-modal-title" class="hud-title">🔮 ${esc(t('hud.f_title'))}</h2>`
      + `<ul class="hud-rows">${row(`<b>${esc(t('hud.c_balance'))}</b>`, `<b class="hud-frags">${int(GameState.relicFragments)}</b>`, 'hud-row-total')}</ul>`
      + note(esc(t('hud.f_use'))) + note(esc(t('hud.f_from')))
      + `<h3 class="hud-h">${esc(t('hud.f_relics', { n: owned.length }))}</h3>${list}`
      + `<button type="button" class="account-link-btn hud-go" data-hud-go="relics">${esc(t('hud.go_relics'))}</button>`;
  }

  const RENDER = {
    pickaxe: () => pickaxeHtml(pickaxeModel()),
    coins: () => coinsHtml(coinsModel()),
    gems: gemsHtml,
    depth: depthHtml,
    frags: fragsHtml,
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
    const html = RENDER[_kind]();
    if (!force && html === _last) return;
    // Conserve les détails dépliés et le focus entre deux actualisations
    const openK = [...body.querySelectorAll('details[open][data-k]')].map(d => d.dataset.k);
    const act = document.activeElement && body.contains(document.activeElement) ? document.activeElement : null;
    const focusK = act ? act.closest('details')?.dataset.k : null;
    const focusGo = act ? act.dataset?.hudGo : null;
    _last = html;
    body.innerHTML = html;
    for (const k of openK) { const d = body.querySelector(`details[data-k="${k}"]`); if (d) d.open = true; }
    if (focusK) body.querySelector(`details[data-k="${focusK}"] > summary`)?.focus({ preventScroll: true });
    else if (focusGo) body.querySelector(`[data-hud-go="${focusGo}"]`)?.focus({ preventScroll: true });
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
  function open(kind, opener) {
    const modal = $('hud-modal');
    if (!modal || !RENDER[kind]) return false;
    // Jamais par-dessus une découverte de souvenir (#56) ou une vérification anti-bot (#25)
    if (typeof discoveryOpen === 'function' && discoveryOpen()) return false;
    const gate = $('antibot-modal');
    if (gate && !gate.hidden) return false;
    if (typeof closeMinelog === 'function') closeMinelog();
    if (_kind && _kind !== kind) _setExpanded(false);
    const first = !_kind;
    _kind = kind;
    _opener = opener || _opener;
    _setExpanded(true);
    _paint(true);
    modal.hidden = false;
    if (first) {
      document.addEventListener('keydown', _onKey);
      // Bouton Retour du téléphone : ferme la fiche au lieu de quitter le jeu
      try { history.pushState({ digHud: 1 }, ''); _hist = true; window.addEventListener('popstate', _onPop); } catch (_) { _hist = false; }
      _timer = setInterval(() => { if (!document.hidden) _paint(false); }, 1000);
    }
    $('btn-hud-modal-close')?.focus({ preventScroll: true });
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
    modal.addEventListener('click', e => {
      if (e.target === modal) { close(); return; }
      const g = e.target.closest?.('[data-hud-go]');
      if (g) { const v = g.dataset.hudGo; close(); if (typeof go === 'function') go(v); }
    });
  }

  return { init, open, close, refresh, isOpen, pickaxeModel, coinsModel, num };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = HudSheets;
