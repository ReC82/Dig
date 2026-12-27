'use strict';
/**
 * yield.js — comptabilité au centième des récoltes (#204 Rendement de la Forge, #210 Monuments V2). Module PUR : aucune base, aucun effet.
 *
 * Contrat commun : 1 unité = 100 centièmes, entiers seulement, jamais de flottant.
 *   - Un stock = { qty, rest } : `qty` unités entières (l'actuel inventory_stock.qty, INCHANGÉ) et `rest` centièmes de 0 à 99.
 *   - UN bloc = UN crédit : toutes les sources de bonus (Forge, monuments…) s'additionnent en centièmes AVANT le crédit. Pas de
 *     multiplication, pas de second arrondi, pas de moteur par fonctionnalité.
 *   - Une dépense porte sur des unités entières et ne touche jamais le reliquat : 1,3 − 1 = 0,3 ; 0,9 ne paie pas 1.
 *
 * Architecture retenue pour le réel (NON branchée, décision du propriétaire attendue) : table en ajout seul `inventory_fractions`
 * (user_id, item, rest 0–99) écrite dans la transaction de monuments.processSave ; quand le reliquat passe 100, l'unité entière entre dans
 * inventory_stock avec sa ligne de journal. Boutique, vente, artisanat, constructions et dons lisent déjà `qty` : rien à y changer, et l'ancien
 * code relit un stock exact après un retour arrière. Convertir tous les stocks ×100 a été écarté : journal en ajout seul à réécrire, tous les
 * lecteurs à modifier ensemble, et un retour arrière multiplierait les stocks par 100.
 */
const UNIT = 100;
/** Plus petit bonus admis (#210, arbitrage du 27/12/2026). */
const MIN_BONUS = 1;
/** Rendement de la Forge par niveau 0…5, en centièmes par bloc. */
const FORGE_BONUS = [0, 10, 20, 30, 40, 50];
/** Sources qui donnent la récolte de base mais jamais de bonus. Seule `mine` peut en donner. */
const NO_BONUS = ['autodig_offline', 'bomb', 'rune', 'pvp', 'buy', 'craft', 'expedition', 'reward', 'chest'];

const _nat = v => Number.isSafeInteger(v) && v >= 0;
const _must = (ok, what) => { if (!ok) throw new RangeError(`rendement : ${what}`); };
const _stock = s => { _must(s && _nat(s.qty) && _nat(s.rest) && s.rest < UNIT, 'stock invalide'); return s; };

/**
 * Bloc éligible au bonus : cassé à la pioche, compté manuel comme au classement (#118). Un bloc entamé à la main et fini par l'Auto-Dig
 * est manuel ; un bloc jamais touché ne l'est pas.
 */
const eligible = ({ source = 'mine', by = 'hand', touched = false } = {}) => source === 'mine' && (by === 'hand' || (by === 'auto' && touched === true));

/** Centièmes d'UN bloc : base + somme des bonus. `bonuses` : [{ id, cents }], une seule fois par source. */
function perBlock(block, bonuses = [], base = 1) {
  _must(_nat(base), 'base invalide');
  const seen = new Set();
  let extra = 0;
  for (const b of bonuses) {
    _must(b && b.id && !seen.has(b.id), 'source de bonus en double');
    _must(b.cents === 0 || (_nat(b.cents) && b.cents >= MIN_BONUS), 'bonus invalide');
    seen.add(b.id); extra += b.cents;
  }
  return base * UNIT + (eligible(block) ? extra : 0);
}
const forgeBonus = level => { _must(_nat(level) && level < FORGE_BONUS.length, 'niveau invalide'); return { id: 'forge', cents: FORGE_BONUS[level] }; };

function credit(stock, cents) {
  _stock(stock); _must(_nat(cents), 'gain invalide');
  const sum = stock.rest + cents;
  return { qty: stock.qty + Math.floor(sum / UNIT), rest: sum % UNIT };
}
/** null = pas assez d'unités ENTIÈRES ; le reliquat ne paie jamais. */
function spend(stock, n) {
  _stock(stock); _must(_nat(n), 'dépense invalide');
  return stock.qty < n ? null : { qty: stock.qty - n, rest: stock.rest };
}

module.exports = { UNIT, MIN_BONUS, FORGE_BONUS, NO_BONUS, eligible, perBlock, forgeBonus, credit, spend };
