'use strict';
/**
 * Horloge JavaScript décalée pour les tests de décisions datées du propriétaire (S49/S50 de décembre 2026) :
 * ces scénarios se jouent « pendant » leur semaine. Sans cela, ils échouent dès que la date réelle dépasse la
 * semaine visée (saison automatique d'une semaine ultérieure, fenêtre fermée). `new Date()` et `Date.now()`
 * avancent normalement à partir de `iso` ; les dates explicites (`new Date(x)`) sont inchangées.
 * À charger AVANT les modules du serveur. Tests uniquement.
 */
function freezeClock(iso) {
  const RealDate = Date;
  const offset = RealDate.parse(iso) - RealDate.now();
  class ShiftedDate extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + offset); }
    static now() { return RealDate.now() + offset; }
  }
  global.Date = ShiftedDate;
  return () => { global.Date = RealDate; };
}
module.exports = { freezeClock };
