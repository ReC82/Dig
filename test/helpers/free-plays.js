'use strict';
/** Parties libres : coupe le droit d'entrée des Épreuves (#260) dans les tests d'une épreuve seule. La règle est testée par challenge-plays-260.test.js. */
module.exports = () => { const p = require('../../server/challengePlays'); p.init(); p.updateSettings(Object.fromEntries(p.DISCIPLINES.map(d => [d.id, { enabled: false }]))); };
