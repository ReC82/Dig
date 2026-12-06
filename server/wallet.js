'use strict';
/**
 * wallet.js — Portefeuille de pièces au centime réel côté serveur (#113, 06/12/2026).
 *
 * La sauvegarde (JSON de user_saves) porte désormais :
 *   coinsCents : solde exact en centimes (entier, fait foi) ;
 *   coinSub    : fraction plus petite que 0,01 pièce en cours, en millionièmes de pièce (0 … 9 999) ;
 *   walletV    : 2 ;
 *   coins      : coinsCents / 100, gardé pour les anciens lecteurs (admin, anciens onglets).
 * Lecture : GameState.walletFromSave (MÊME fonction que le jeu) ; l'ancien format (`coins` entier +
 * reliquat `microCarry.coins` < 1) est converti à la lecture, sans réécriture en masse des sauvegardes :
 * une sauvegarde passe au format 2 la prochaine fois qu'elle est écrite. Fonction pure, rejouable : le
 * reliquat converti n'est jamais crédité deux fois (microCarry écrit à 0 au format 2).
 *
 * Toutes les opérations sont en entiers de centimes (aucun flottant accumulé, aucun toFixed).
 */
const GameState = require('../public/js/gameState');

const SUB_PER_CENT = GameState.SUB_PER_CENT;

/** Montant en pièces (prix, récompense) → centimes entiers. */
function toCents(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** @returns {{ cents: number, sub: number, migrated: boolean, legacy: object|null }} */
function read(data) {
  return GameState.walletFromSave(data);
}

/** Solde exact en pièces (affichage, journaux) : centimes / 100. */
function coinsOf(data) {
  return read(data).cents / 100;
}

/** Écrit le portefeuille (format 2) dans la sauvegarde, en place. */
function write(data, cents, sub) {
  const c = Math.max(0, Math.trunc(cents) || 0);
  const s = Number.isSafeInteger(sub) && sub >= 0 && sub < SUB_PER_CENT ? sub : 0;
  Object.assign(data, GameState.walletFields(c, s));
  if (data.microCarry && typeof data.microCarry === 'object') data.microCarry.coins = 0;
  else data.microCarry = { coins: 0 };
  return data;
}

/**
 * Met la sauvegarde au format 2 (idempotent). @returns {{ migrated: boolean, before: object|null, cents, sub }}
 * `migrated` : l'ancien format vient d'être converti (à journaliser une fois).
 */
function normalize(data) {
  const w = read(data);
  write(data, w.cents, w.sub);
  return { migrated: w.migrated, before: w.legacy, cents: w.cents, sub: w.sub };
}

/** Crédite un montant en pièces (entier ou au centime). @returns nouveau solde en centimes */
function credit(data, amount) {
  const w = read(data);
  const add = Math.max(0, toCents(amount));
  write(data, w.cents + add, w.sub);
  return w.cents + add;
}

/**
 * Débite un prix si les fonds suffisent (comparaison en centimes : 9,99 ne paie jamais 10).
 * @returns {boolean} false = fonds insuffisants, sauvegarde inchangée
 */
function debit(data, amount) {
  const w = read(data);
  const cost = toCents(amount);
  if (!(cost >= 0) || w.cents < cost) return false;
  write(data, w.cents - cost, w.sub);
  return true;
}

module.exports = { SUB_PER_CENT, toCents, read, coinsOf, write, normalize, credit, debit };
