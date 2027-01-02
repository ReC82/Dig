'use strict';
/** Formateurs de date gardés (#140) : en créer un coûte cent fois plus cher que s'en servir, et chaque sauvegarde en créait des dizaines. Un formateur ne change jamais. */
const made = new Map();
module.exports = (locale, options) => {
  const k = locale + JSON.stringify(options);
  let f = made.get(k);
  if (!f) made.set(k, f = new Intl.DateTimeFormat(locale, options));
  return f;
};
