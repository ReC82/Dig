/** Décalage d'horloge pour les essais locaux (#286) : `node -r ./test/e2e/clock-shift-286.js server/index.js` avec CLOCK_SHIFT_MS. Jamais chargé par le jeu. */
'use strict';
const shift = Number(process.env.CLOCK_SHIFT_MS) || 0, Real = Date;
if (shift) global.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); } static now() { return Real.now() + shift; } };
