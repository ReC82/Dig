'use strict';
/**
 * pushText.js — textes des notifications du téléphone (#209), dans la langue de l'appareil. Courts, sans donnée confidentielle ni
 * pseudo : l'écran verrouillé est visible de tous. Le lien ouvre l'écran concerné (public/js/push.js, liste fermée).
 */
const LANGS = ['fr', 'en', 'nl', 'es', 'it'];
const lang = l => { const c = String(l ?? '').slice(0, 2).toLowerCase(); return LANGS.includes(c) ? c : 'fr'; };

const TXT = {
  fr: {
    stop: n => (n > 1 ? `${n} œufs n'avancent plus` : 'Ton œuf n\'avance plus'), heat: 'Il manque de la chaleur : ajoute du charbon.', care: 'Il attend une caresse.', both: 'Il manque du charbon et une caresse.',
    ready: n => (n > 1 ? `${n} œufs sont prêts à éclore` : 'Un œuf est prêt à éclore'), readyBody: 'Fais-le éclore quand tu veux.',
    building: (name, l) => `${name} : niveau ${l} atteint`, forge: 'La Forge a fini son amélioration', parcel: 'Ton nouveau terrain est prêt', works: n => `${n} chantiers terminés`, worksTitle: 'Travaux terminés',
    charcoal: 'Ton charbon est prêt', smelt: 'Tes lingots sont prêts', key: 'Ta clé de coffre est prête', leather: 'Ta sacoche est prête', potion: 'Ta potion est prête', compost: 'Ton engrais est prêt', planks: 'Tes planches sont prêtes', cart: 'Ta carriole est prête', parts: 'Tes pièces mécaniques sont prêtes', remedy: 'Ton remède est prêt', mana: 'Ton mana est prêt', craftTitle: 'Fabrication terminée',
    expedition: n => (n > 1 ? `${n} {DIGLINGS} sont rentrés de récolte` : 'Un {DIGLING} est rentré de récolte'), expBody: 'Va voir ce qu\'il rapporte.', advTitle: 'Un {DIGLING} est rentré de découverte', advBody: 'Il a trouvé un nouveau lieu.',
    trainTitle: 'Entraînement terminé', trainBody: 'Ton {DIGLING} a de l\'XP à récupérer au camp.',
    crop: n => (n > 1 ? `${n} cultures sont mûres` : 'Une culture est mûre'), cropBody: 'Tu peux la récolter.',
    mixed: 'Du nouveau dans ton village', news: 'Les nouveautés de DIG!', more: n => (n > 1 ? `… et ${n} autres` : '… et 1 autre'),
    testTitle: 'Notifications activées', testBody: 'Cet appareil recevra ce que tu as choisi.',
  },
  en: {
    stop: n => (n > 1 ? `${n} eggs have stopped` : 'Your egg has stopped'), heat: 'It needs heat: add some coal.', care: 'It is waiting for a pat.', both: 'It needs coal and a pat.',
    ready: n => (n > 1 ? `${n} eggs are ready to hatch` : 'An egg is ready to hatch'), readyBody: 'Hatch it whenever you like.',
    building: (name, l) => `${name}: level ${l} reached`, forge: 'The Forge finished its upgrade', parcel: 'Your new land is ready', works: n => `${n} works finished`, worksTitle: 'Works finished',
    charcoal: 'Your coal is ready', smelt: 'Your ingots are ready', key: 'Your chest key is ready', leather: 'Your satchel is ready', potion: 'Your potion is ready', compost: 'Your fertiliser is ready', planks: 'Your planks are ready', cart: 'Your cart is ready', parts: 'Your mechanical parts are ready', remedy: 'Your remedy is ready', mana: 'Your mana is ready', craftTitle: 'Crafting finished',
    expedition: n => (n > 1 ? `${n} {DIGLINGS} are back from gathering` : 'A {DIGLING} is back from gathering'), expBody: 'See what it brought back.', advTitle: 'A {DIGLING} is back from its discovery trip', advBody: 'It found a new place.',
    trainTitle: 'Training finished', trainBody: 'Your {DIGLING} has XP to collect at the camp.',
    crop: n => (n > 1 ? `${n} crops are ripe` : 'A crop is ripe'), cropBody: 'You can harvest it.',
    mixed: 'News from your village', news: 'What\'s new in DIG!', more: n => `… and ${n} more`,
    testTitle: 'Notifications are on', testBody: 'This device will get what you picked.',
  },
  nl: {
    stop: n => (n > 1 ? `${n} eieren staan stil` : 'Je ei staat stil'), heat: 'Het mist warmte: voeg steenkool toe.', care: 'Het wacht op een aai.', both: 'Het mist steenkool en een aai.',
    ready: n => (n > 1 ? `${n} eieren kunnen uitkomen` : 'Een ei kan uitkomen'), readyBody: 'Laat het uitkomen wanneer je wilt.',
    building: (name, l) => `${name}: niveau ${l} bereikt`, forge: 'De Smederij is klaar met haar verbetering', parcel: 'Je nieuwe terrein is klaar', works: n => `${n} werken klaar`, worksTitle: 'Werken klaar',
    charcoal: 'Je steenkool is klaar', smelt: 'Je staven zijn klaar', key: 'Je kistsleutel is klaar', leather: 'Je tas is klaar', potion: 'Je drank is klaar', compost: 'Je meststof is klaar', planks: 'Je planken zijn klaar', cart: 'Je kar is klaar', parts: 'Je mechanische onderdelen zijn klaar', remedy: 'Je remedie is klaar', mana: 'Je mana is klaar', craftTitle: 'Productie klaar',
    expedition: n => (n > 1 ? `${n} {DIGLINGS} zijn terug van het verzamelen` : 'Een {DIGLING} is terug van het verzamelen'), expBody: 'Kijk wat hij meebrengt.', advTitle: 'Een {DIGLING} is terug van ontdekking', advBody: 'Hij heeft een nieuwe plek gevonden.',
    trainTitle: 'Training afgelopen', trainBody: 'Je {DIGLING} heeft XP op te halen in het kamp.',
    crop: n => (n > 1 ? `${n} gewassen zijn rijp` : 'Een gewas is rijp'), cropBody: 'Je kunt het oogsten.',
    mixed: 'Nieuws uit je dorp', news: 'Nieuw in DIG!', more: n => `… en nog ${n}`,
    testTitle: 'Meldingen staan aan', testBody: 'Dit toestel krijgt wat je gekozen hebt.',
  },
  es: {
    stop: n => (n > 1 ? `${n} huevos ya no avanzan` : 'Tu huevo ya no avanza'), heat: 'Le falta calor: añade carbón.', care: 'Espera una caricia.', both: 'Le faltan carbón y una caricia.',
    ready: n => (n > 1 ? `${n} huevos están listos para eclosionar` : 'Un huevo está listo para eclosionar'), readyBody: 'Hazlo eclosionar cuando quieras.',
    building: (name, l) => `${name}: nivel ${l} alcanzado`, forge: 'La Forja ha terminado su mejora', parcel: 'Tu nuevo terreno está listo', works: n => `${n} obras terminadas`, worksTitle: 'Obras terminadas',
    charcoal: 'Tu carbón está listo', smelt: 'Tus lingotes están listos', key: 'Tu llave de cofre está lista', leather: 'Tu zurrón está listo', potion: 'Tu poción está lista', compost: 'Tu abono está listo', planks: 'Tus tablones están listos', cart: 'Tu carreta está lista', parts: 'Tus piezas mecánicas están listas', remedy: 'Tu remedio está listo', mana: 'Tu maná está listo', craftTitle: 'Fabricación terminada',
    expedition: n => (n > 1 ? `${n} {DIGLINGS} han vuelto de recolectar` : 'Un {DIGLING} ha vuelto de recolectar'), expBody: 'Mira lo que trae.', advTitle: 'Un {DIGLING} ha vuelto de descubrir un lugar', advBody: 'Ha encontrado un lugar nuevo.',
    trainTitle: 'Entrenamiento terminado', trainBody: 'Tu {DIGLING} tiene XP por recoger en el campo.',
    crop: n => (n > 1 ? `${n} cultivos están maduros` : 'Un cultivo está maduro'), cropBody: 'Ya puedes cosecharlo.',
    mixed: 'Novedades en tu aldea', news: 'Las novedades de DIG!', more: n => `… y ${n} más`,
    testTitle: 'Notificaciones activadas', testBody: 'Este dispositivo recibirá lo que has elegido.',
  },
  it: {
    stop: n => (n > 1 ? `${n} uova sono ferme` : 'Il tuo uovo è fermo'), heat: 'Manca calore: aggiungi carbone.', care: 'Aspetta una carezza.', both: 'Mancano carbone e una carezza.',
    ready: n => (n > 1 ? `${n} uova sono pronte a schiudersi` : 'Un uovo è pronto a schiudersi'), readyBody: 'Fallo schiudere quando vuoi.',
    building: (name, l) => `${name}: livello ${l} raggiunto`, forge: 'La Forgia ha finito il miglioramento', parcel: 'Il tuo nuovo terreno è pronto', works: n => `${n} lavori terminati`, worksTitle: 'Lavori terminati',
    charcoal: 'Il tuo carbone è pronto', smelt: 'I tuoi lingotti sono pronti', key: 'La tua chiave del forziere è pronta', leather: 'La tua borsa è pronta', potion: 'La tua pozione è pronta', compost: 'Il tuo concime è pronto', planks: 'Le tue assi sono pronte', cart: 'Il tuo carretto è pronto', parts: 'I tuoi pezzi meccanici sono pronti', remedy: 'Il tuo rimedio è pronto', mana: 'Il tuo mana è pronto', craftTitle: 'Produzione terminata',
    expedition: n => (n > 1 ? `${n} {DIGLINGS} sono tornati dalla raccolta` : 'Un {DIGLING} è tornato dalla raccolta'), expBody: 'Guarda cosa ha portato.', advTitle: 'Un {DIGLING} è tornato dalla scoperta', advBody: 'Ha trovato un nuovo luogo.',
    trainTitle: 'Allenamento finito', trainBody: 'Il tuo {DIGLING} ha dei PE da ritirare al campo.',
    crop: n => (n > 1 ? `${n} colture sono mature` : 'Una coltura è matura'), cropBody: 'Puoi raccoglierla.',
    mixed: 'Novità nel tuo villaggio', news: 'Le novità di DIG!', more: n => (n > 1 ? `… e altre ${n}` : '… e un\'altra'),
    testTitle: 'Notifiche attive', testBody: 'Questo dispositivo riceverà ciò che hai scelto.',
  },
};

const NEWS_SHOWN = 3;
const _cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const _loc = (names, l) => names?.[l] || names?.fr || '';

/** Une ligne par sujet : [{ title, body, go }]. `go` : écran à ouvrir. */
function _lines(facts, l) {
  const t = TXT[l], of = (...k) => facts.filter(f => k.includes(f.kind)), out = [];
  const inc = list => (new Set(list.map(f => f.building)).size === 1 ? `building-${list[0].building}` : 'village');
  const stop = of('stop'), ready = of('ready'), works = of('building', 'forge', 'parcel'), craft = of('smelt', 'key', 'leather', 'potion', 'compost', 'remedy', 'planks', 'cart', 'parts', 'mana'), exp = of('expedition'), crop = of('crop');
  if (ready.length) out.push({ title: t.ready(ready.length), body: t.readyBody, go: inc(ready) });
  if (stop.length) {
    const heat = stop.some(f => f.heat), care = stop.some(f => f.care);
    out.push({ title: t.stop(stop.length), body: heat && care ? t.both : care ? t.care : t.heat, go: inc(stop) });
  }
  if (works.length) {
    const w = works[0], text = works.length > 1 ? t.works(works.length) : w.kind === 'building' ? t.building(_loc(w.names, l), w.level) : t[w.kind];
    out.push({ title: t.worksTitle, body: text, line: text, go: works.length === 1 && w.building ? `building-${w.building}` : 'village' });
  }
  if (craft.length) { const text = [...new Set(craft.map(f => t[f.kind]))].join(' · '); out.push({ title: t.craftTitle, body: text, line: text, go: 'village' }); }
  if (exp.length) out.push({ title: t.expedition(exp.length), body: t.expBody, go: 'creatures' });
  if (facts.some(f => f.kind === 'adventure')) out.push({ title: t.advTitle, body: t.advBody, go: 'creatures' });   // #188
  if (facts.some(f => f.kind === 'training')) out.push({ title: t.trainTitle, body: t.trainBody, go: 'village' });   // #214, #297 : une notification par séance
  if (crop.length) out.push({ title: t.crop(crop.length), body: t.cropBody, go: 'village' });
  return out;
}

/** Message affiché : { t: titre, b: texte, g: étiquette (remplace un doublon), u: page à ouvrir }. */
function render(message, facts, language, naming = null) {
  const l = lang(language), t = TXT[l];
  const name = s => s.replace(/\{DIGLING(S?)\}/g, (_, s2) => { const n = naming?.[s2 ? 'plural' : 'singular']; return n?.[l] || n?.fr || `Digling${s2.toLowerCase()}`; });   // nom collectif réglable au panel (#163)
  const done = (title, body, go, tag) => ({ v: 1, t: name(title), b: _cut(name(body), 400), g: tag, u: `/?go=${go}` });
  if (message.kind === 'weekly') {
    const items = facts[0].items, shown = items.slice(0, NEWS_SHOWN).map(i => { let n = {}; try { n = JSON.parse(i.titles); } catch (_) { /* titre illisible */ } return `• ${_cut(_loc(n, l), 90)}`; });
    if (items.length > NEWS_SHOWN) shown.push(t.more(items.length - NEWS_SHOWN));
    return done(t.news, shown.join('\n'), 'news', 'dig-news');
  }
  const lines = _lines(facts, l), tag = `dig-${message.id}`;
  if (lines.length === 1) return done(lines[0].title, lines[0].body, lines[0].go, tag);
  return done(t.mixed, lines.map(x => `• ${x.line ?? x.title}`).join('\n'), new Set(lines.map(x => x.go)).size === 1 ? lines[0].go : 'village', tag);
}
const test = language => { const t = TXT[lang(language)]; return { v: 1, t: t.testTitle, b: t.testBody, g: 'dig-test', u: '/?go=settings' }; };

module.exports = { LANGS, TXT, lang, render, test };
