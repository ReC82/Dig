/**
 * splash.js — écran de chargement de DIG! (#272).
 *
 * Chargé juste après son HTML (index.html, `#dig-splash`), avant les feuilles de style et le reste du jeu : il ne dépend d'aucun autre
 * fichier. Il traduit le statut, choisit une petite phrase, puis disparaît dès que main.js appelle `DigSplash.ready()` (bloc affiché ou
 * choix de la langue). Aucun délai ajouté, aucune progression inventée :
 *  - chargement long (10 s) : message et « Réessayer », le chargement continue derrière ;
 *  - échec (fichier manquant, erreur au démarrage) : message, « Réessayer » et nom du fichier en cause.
 */
'use strict';

const DigSplash = (() => {
  const SLOW_MS = 10_000, ROTATE_MS = 6_000, FADE_MS = 200, LAST_KEY = 'dig_splash_last';
  const BG = '#1d120b';   // = background_color du manifest, fond des icônes et du CSS de index.html

  const UI = {
    fr: { loading: 'Chargement', slow: 'C\'est plus long que d\'habitude', failed: 'Le jeu n\'a pas pu se charger. Vérifie ta connexion, puis réessaie : ta partie est conservée.', retry: 'Réessayer' },
    en: { loading: 'Loading', slow: 'This is taking longer than usual', failed: 'The game could not load. Check your connection and try again: your progress is safe.', retry: 'Try again' },
    nl: { loading: 'Laden', slow: 'Dit duurt langer dan normaal', failed: 'Het spel kon niet laden. Controleer je verbinding en probeer opnieuw: je voortgang blijft bewaard.', retry: 'Opnieuw proberen' },
    es: { loading: 'Cargando', slow: 'Está tardando más de lo normal', failed: 'El juego no se ha podido cargar. Comprueba tu conexión e inténtalo de nuevo: tu partida está a salvo.', retry: 'Reintentar' },
  };

  // Une ligne = une phrase dans les quatre langues. Clins d'œil seulement : ni règle du jeu, ni gain, ni secret.
  const PHRASES = [
    ['Les Diglings vérifient que tu n\'as pas oublié ta pioche.', 'The Diglings are checking you didn\'t forget your pickaxe.', 'De Diglings kijken na of je je houweel niet vergeten bent.', 'Los Diglings comprueban que no hayas olvidado el pico.'],
    ['On dépoussière les cristaux…', 'Dusting off the crystals…', 'We stoffen de kristallen af…', 'Quitando el polvo a los cristales…'],
    ['Un Digling a encore mangé la carte du village.', 'A Digling ate the village map again.', 'Een Digling heeft weer de dorpskaart opgegeten.', 'Un Digling se ha vuelto a comer el mapa de la aldea.'],
    ['Les pierres ont demandé cinq minutes de répit.', 'The rocks asked for a five-minute break.', 'De stenen vroegen vijf minuten pauze.', 'Las piedras han pedido cinco minutos de descanso.'],
    ['On réveille le mineur qui sommeille en toi.', 'Waking up the miner within you.', 'We maken de mijnwerker in jou wakker.', 'Despertando al minero que llevas dentro.'],
    ['Les œufs fossiles ne se couvent pas tout seuls.', 'Fossil eggs won\'t hatch themselves.', 'Fossiele eieren broeden zichzelf niet uit.', 'Los huevos fósiles no se incuban solos.'],
    ['Quelque part, un Digling rêve d\'aventure.', 'Somewhere, a Digling is dreaming of adventure.', 'Ergens droomt een Digling van avontuur.', 'En algún lugar, un Digling sueña con aventuras.'],
    ['On range les cailloux par ordre de mauvaise humeur.', 'Sorting pebbles from grumpy to grumpiest.', 'We sorteren de keien van knorrig naar knorrigst.', 'Ordenando las piedras de menos a más gruñona.'],
    ['Le forgeron cherche son marteau. Il est dans sa main.', 'The blacksmith is looking for his hammer. It\'s in his hand.', 'De smid zoekt zijn hamer. Hij heeft hem vast.', 'El herrero busca su martillo. Lo tiene en la mano.'],
    ['On rallume les lanternes de la galerie.', 'Relighting the tunnel lanterns.', 'We steken de lantaarns in de gang weer aan.', 'Volviendo a encender los faroles de la galería.'],
    ['Chut… un œuf vient de bouger.', 'Shh… an egg just moved.', 'Sst… er bewoog net een ei.', 'Chis… un huevo acaba de moverse.'],
    ['L\'écho de la grotte répète la question.', 'The cave echo is repeating the question.', 'De echo in de grot herhaalt de vraag.', 'El eco de la cueva está repitiendo la pregunta.'],
    ['Un Digling est parti récolter sans ses sandwichs.', 'A Digling went gathering without its sandwiches.', 'Een Digling is gaan verzamelen zonder boterhammen.', 'Un Digling salió a recolectar sin los bocadillos.'],
    ['On négocie le passage avec un très gros rocher.', 'Negotiating with a very large boulder.', 'We onderhandelen met een heel grote rots.', 'Negociando el paso con una roca enorme.'],
    ['Le puits jure qu\'il a entendu quelqu\'un chanter.', 'The well swears it heard someone singing.', 'De put zweert dat hij iemand hoorde zingen.', 'El pozo jura que ha oído cantar a alguien.'],
    ['Une énigme attend. Elle fait semblant de dormir.', 'A riddle is waiting. It\'s pretending to be asleep.', 'Er wacht een raadsel. Het doet alsof het slaapt.', 'Un enigma espera. Se hace el dormido.'],
    ['On souffle sur les braises de la forge.', 'Blowing on the embers of the forge.', 'We blazen op de gloeiende kolen van de smidse.', 'Soplando las brasas de la forja.'],
    ['Un Digling a caché tes chaussettes. Il nie tout.', 'A Digling hid your socks. It denies everything.', 'Een Digling heeft je sokken verstopt. Hij ontkent alles.', 'Un Digling ha escondido tus calcetines. Lo niega todo.'],
    ['Vérification du casque : toujours sur ta tête.', 'Helmet check: still on your head.', 'Helmcontrole: nog altijd op je hoofd.', 'Revisión del casco: sigue en tu cabeza.'],
    ['Au village, quelqu\'un a planté un caillou. On attend.', 'Someone in the village planted a pebble. We\'re waiting.', 'In het dorp heeft iemand een kei geplant. We wachten af.', 'En la aldea alguien ha plantado una piedra. Esperamos.'],
    ['Les racines racontent de vieilles histoires.', 'The roots are telling old stories.', 'De wortels vertellen oude verhalen.', 'Las raíces cuentan viejas historias.'],
    ['On demande son chemin à une taupe. Elle hésite.', 'Asking a mole for directions. It\'s not sure.', 'We vragen de weg aan een mol. Hij twijfelt.', 'Preguntando el camino a un topo. No lo tiene claro.'],
    ['La mine fait craquer ses vieilles poutres.', 'The mine is cracking its old beams.', 'De mijn laat haar oude balken kraken.', 'La mina hace crujir sus viejas vigas.'],
    ['Deux Diglings se disputent la meilleure pierre pour la sieste.', 'Two Diglings are arguing over the best napping rock.', 'Twee Diglings kibbelen over de beste steen voor een dutje.', 'Dos Diglings se pelean por la mejor piedra para la siesta.'],
    ['L\'alchimiste a dit « oups ». Tout va bien.', 'The alchemist said “oops”. Everything is fine.', 'De alchemist zei „oeps”. Alles is in orde.', 'El alquimista ha dicho «ups». Todo va bien.'],
    ['On compte les stalactites. On a perdu le compte.', 'Counting stalactites. Lost count.', 'We tellen de stalactieten. We zijn de tel kwijt.', 'Contando estalactitas. Hemos perdido la cuenta.'],
    ['Quelque chose brille tout au fond. Ou quelqu\'un.', 'Something is glowing down there. Or someone.', 'Er glinstert iets in de diepte. Of iemand.', 'Algo brilla ahí al fondo. O alguien.'],
    ['Ta pioche a bien dormi, merci pour elle.', 'Your pickaxe slept well, thanks for asking.', 'Je houweel heeft goed geslapen, bedankt.', 'Tu pico ha dormido bien, gracias por preguntar.'],
  ];
  const LANGS = ['fr', 'en', 'nl', 'es'];

  /** Langue du joueur, sinon celle de l'appareil au tout premier lancement ; français en repli. */
  function pickLang(stored, device) {
    const code = String(stored || device || '').slice(0, 2).toLowerCase();
    return LANGS.includes(code) ? code : 'fr';
  }

  /** Phrase au hasard, jamais la même deux fois de suite. */
  function nextPhrase(last, rnd = Math.random) {
    const valid = Number.isInteger(last) && last >= 0 && last < PHRASES.length;
    const i = Math.floor(rnd() * (PHRASES.length - (valid ? 1 : 0)));
    return valid && i >= last ? i + 1 : i;
  }

  if (typeof document === 'undefined') return { UI, PHRASES, LANGS, BG, pickLang, nextPhrase };

  const root = document.getElementById('dig-splash');
  const get = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lang = pickLang(get('dig_lang'), navigator.language), ui = UI[lang];
  const $ = s => root.querySelector(s);
  const theme = document.querySelector('meta[name="theme-color"]'), gameTheme = theme?.content;
  let state = root ? 'loading' : 'done', broken = '', rotate = 0, slow = 0;
  let last = parseInt(get(LAST_KEY), 10);

  function phrase() {
    last = nextPhrase(last);
    $('.spl-phrase').textContent = PHRASES[last][LANGS.indexOf(lang)];
    try { localStorage.setItem(LAST_KEY, String(last)); } catch (_) { /* stockage indisponible */ }
  }
  function offerRetry(text) {
    $('.spl-text').textContent = text;
    $('.spl-retry').hidden = false;
  }
  function onError(e) {
    const url = e.target?.src || e.target?.href;
    if (url && /^(SCRIPT|LINK)$/.test(e.target.tagName)) broken = broken || new URL(url).pathname;
    else if (e.message) broken = broken || String(e.message).slice(0, 120);
  }
  function stop() {
    clearInterval(rotate); clearTimeout(slow);
    window.removeEventListener('error', onError, true);
  }
  function fail() {
    if (state !== 'loading') return;
    state = 'failed'; stop();
    root.classList.add('is-failed');
    offerRetry(ui.failed);
    $('.spl-phrase').textContent = broken;   // diagnostic à transmettre, à la place de la petite phrase
    const app = document.getElementById('app');
    if (app) app.inert = true;
    $('.spl-retry').focus();
  }

  /** Le jeu répond : l'écran laisse passer les gestes aussitôt et s'efface. */
  function ready() {
    if (state !== 'loading') return;
    if (/\/css\/style\.css$/.test(broken)) { fail(); return; }   // jeu sans mise en page : inutilisable
    state = 'done'; stop();
    if (theme) theme.content = gameTheme;
    root.classList.add('is-ready');
    setTimeout(() => root.remove(), FADE_MS);
  }

  if (root) {
    root.lang = lang;
    $('.spl-text').textContent = ui.loading;
    $('.spl-retry').textContent = ui.retry;
    $('.spl-retry').addEventListener('click', () => location.reload());
    if (theme) theme.content = BG;
    phrase();
    rotate = setInterval(phrase, ROTATE_MS);
    slow = setTimeout(() => offerRetry(ui.slow), SLOW_MS);
    window.addEventListener('error', onError, true);
    // Tous les scripts ont été lus et le démarrage du jeu a eu son tour : toujours là = échec réel
    document.addEventListener('DOMContentLoaded', () => setTimeout(fail, 0));
  }

  return { ready };
})();

if (typeof module !== 'undefined') module.exports = DigSplash;
