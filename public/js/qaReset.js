/**
 * qaReset.js — « Réinitialiser ma partie de test » (#270). Chargé seulement pour le compte de recette (`_account.qa`, décidé par le
 * serveur) : aucun autre joueur ne reçoit ce fichier ni ce texte. Le serveur revérifie tout ; ici, seulement le formulaire et la purge
 * de l'appareil, pour que rien de l'ancienne partie ne revienne (préférences vues, tutoriel, sauvegarde locale, journaux de duel).
 */
const DigQaReset = (() => {
  'use strict';
  const TXT = {
    fr: { title: 'Réinitialiser ma partie de test', warn: 'Toute la progression sera effacée ; ton compte restera accessible.', btn: 'Réinitialiser ma partie de test', head: 'Réinitialiser {name}',
      gone: 'Effacé : mine, inventaire, village, créatures, collections, missions, bonus et minuteries.', kept: 'Gardé : pseudo, e-mail, mot de passe et sécurité.', name: 'Écris « {name} » pour confirmer', pass: 'Mot de passe', go: 'Tout effacer', cancel: 'Annuler', busy: 'Remise à zéro…',
      about: 'Particularités de ce compte', about1: 'Hors classement : ni rang, ni lot, ni point de récompense.', about2: 'Amis, compagnies, confréries, échanges, duels et dons aux monuments sont fermés.', about3: 'Œufs et achats fonctionnent, sans entamer les stocks communs.',
      e_name: 'Le pseudo ne correspond pas.', e_pass: 'Mot de passe incorrect.', e_net: 'Connexion impossible : rien n\'a été effacé.', e_stale: 'La partie vient de changer : réessaie.', other_title: 'Partie de test réinitialisée', other_text: 'Cette page montre l\'ancienne partie et n\'enregistre plus rien. Touche le bouton pour repartir de zéro.' },
    en: { title: 'Reset my test game', warn: 'All progress will be erased; your account stays accessible.', btn: 'Reset my test game', head: 'Reset {name}',
      gone: 'Erased: mine, inventory, village, creatures, collections, missions, bonuses and timers.', kept: 'Kept: username, email, password and security.', name: 'Type “{name}” to confirm', pass: 'Password', go: 'Erase everything', cancel: 'Cancel', busy: 'Resetting…',
      about: 'What is different here', about1: 'Unranked: no rank, prize or reward point.', about2: 'Friends, companies, fellowships, trades, duels and monument gifts are closed.', about3: 'Eggs and purchases work without using shared stock.',
      e_name: 'The username does not match.', e_pass: 'Wrong password.', e_net: 'No connection: nothing was erased.', e_stale: 'The game just changed: try again.', other_title: 'Test game reset', other_text: 'This page shows the old game and no longer saves anything. Tap the button to start from zero.' },
    nl: { title: 'Mijn testspel resetten', warn: 'Alle voortgang wordt gewist; je account blijft toegankelijk.', btn: 'Mijn testspel resetten', head: '{name} resetten',
      gone: 'Gewist: mijn, inventaris, dorp, wezens, collecties, missies, bonussen en timers.', kept: 'Behouden: naam, e-mail, wachtwoord en beveiliging.', name: 'Typ “{name}” om te bevestigen', pass: 'Wachtwoord', go: 'Alles wissen', cancel: 'Annuleren', busy: 'Bezig met resetten…',
      about: 'Wat hier anders is', about1: 'Buiten de ranglijst: geen plaats, prijs of beloningspunt.', about2: 'Vrienden, compagnies, genootschappen, ruilen, duels en giften aan monumenten zijn gesloten.', about3: 'Eieren en aankopen werken zonder de gedeelde voorraad te gebruiken.',
      e_name: 'De naam klopt niet.', e_pass: 'Verkeerd wachtwoord.', e_net: 'Geen verbinding: er is niets gewist.', e_stale: 'Het spel is net veranderd: probeer opnieuw.', other_title: 'Testspel gereset', other_text: 'Deze pagina toont het oude spel en slaat niets meer op. Tik op de knop om opnieuw te beginnen.' },
    es: { title: 'Reiniciar mi partida de prueba', warn: 'Se borrará todo el progreso; tu cuenta seguirá accesible.', btn: 'Reiniciar mi partida de prueba', head: 'Reiniciar {name}',
      gone: 'Se borra: mina, inventario, aldea, criaturas, colecciones, misiones, bonos y temporizadores.', kept: 'Se conserva: nombre, correo, contraseña y seguridad.', name: 'Escribe «{name}» para confirmar', pass: 'Contraseña', go: 'Borrar todo', cancel: 'Cancelar', busy: 'Reiniciando…',
      about: 'Diferencias de esta cuenta', about1: 'Fuera de la clasificación: sin puesto, premio ni punto de recompensa.', about2: 'Amigos, compañías, hermandades, intercambios, duelos y donaciones a monumentos están cerrados.', about3: 'Los huevos y las compras funcionan sin gastar las reservas comunes.',
      e_name: 'El nombre no coincide.', e_pass: 'Contraseña incorrecta.', e_net: 'Sin conexión: no se ha borrado nada.', e_stale: 'La partida acaba de cambiar: inténtalo de nuevo.', other_title: 'Partida de prueba reiniciada', other_text: 'Esta página muestra la partida antigua y ya no guarda nada. Toca el botón para empezar de cero.' },
  };
  const MARK = 'dig_qa_reset_id';
  /** Réglages de l'appareil et données qui n'appartiennent pas à cette partie. */
  const KEEP = new Set(['dig_lang', 'dig_ads_consent', 'dig.socialLinked', 'dig_guest_backup_v1', MARK]);
  const tr = (k, v = {}) => (TXT[I18n.getCurrent()] ?? TXT.en)[k].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');

  /** Efface de l'appareil tout ce qui vient de l'ancienne partie. Renvoie false si le stockage est indisponible (pas de boucle). */
  function clearDevice(resetId) {
    try {
      localStorage.setItem(MARK, String(resetId));
      for (const k of Object.keys(localStorage)) if (/^dig/i.test(k) && !KEEP.has(k)) localStorage.removeItem(k);
      for (const k of Object.keys(sessionStorage)) if (/^dig/i.test(k)) sessionStorage.removeItem(k);
      try { indexedDB.deleteDatabase('dig-pvp'); } catch (_) { /* absent */ }
      return localStorage.getItem(MARK) === String(resetId);
    } catch (_) { return false; }
  }

  /**
   * Au chargement ou à la connexion : partie remise à zéro depuis un autre appareil → l'ancienne copie locale de CE compte est effacée
   * avant tout échange avec le serveur. Une partie d'invité sur cet appareil n'est jamais touchée. true = la page se recharge.
   */
  function onAccount(account, localOwner) {
    const id = account?.qa?.resetId ?? 0;
    let seen = 0;
    try { seen = Number(localStorage.getItem(MARK)) || 0; } catch (_) { return false; }
    if (!id || id === seen) return false;
    if (localOwner !== account.id) { try { localStorage.setItem(MARK, String(id)); } catch (_) { /* rien */ } return false; }
    Save.disabled = true;
    if (!clearDevice(id)) { Save.disabled = false; return false; }
    location.reload();
    return true;
  }

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  /** Contenu de la zone repliée de Paramètres. `io` : { account, api, sync, stop, resume, controllerId }. */
  function mount(box, io) {
    const name = io.account.username;
    box.replaceChildren();
    box.appendChild(el('summary', 'settings-section-label', tr('title')));
    box.appendChild(el('p', 'settings-hint', tr('warn')));
    const about = el('details', 'qa-about'); about.appendChild(el('summary', null, `ⓘ ${tr('about')}`));
    const ul = el('ul'); for (const k of ['about1', 'about2', 'about3']) ul.appendChild(el('li', null, tr(k)));
    about.appendChild(ul); box.appendChild(about);
    const start = el('button', 'qa-start', tr('btn')); start.type = 'button'; start.id = 'qa-reset-open'; box.appendChild(start);

    const form = el('form', 'qa-form'); form.id = 'qa-reset-form'; form.hidden = true; form.autocomplete = 'off';
    const h = el('h3', null, tr('head', { name })); h.id = 'qa-reset-title'; form.setAttribute('aria-labelledby', h.id);
    const field = (id, label, type, ac) => {
      const l = el('label', null, label), i = el('input'); i.id = id; i.type = type; i.autocomplete = ac; i.required = true; i.setAttribute('autocapitalize', 'none'); i.spellcheck = false;
      l.htmlFor = id; form.append(l, i); return i;
    };
    form.append(h, el('p', null, tr('gone')), el('p', null, tr('kept')));
    const typed = field('qa-reset-name', tr('name', { name }), 'text', 'off'), pass = field('qa-reset-pass', tr('pass'), 'password', 'current-password');
    const msg = el('p', 'qa-msg'); msg.setAttribute('role', 'alert');
    const row = el('div', 'qa-row'), no = el('button', 'qa-cancel', tr('cancel')), go = el('button', 'qa-go', tr('go')); no.type = 'button'; go.type = 'submit'; go.id = 'qa-reset-go';
    row.append(no, go); form.append(msg, row); box.appendChild(form);

    const ready = () => { go.disabled = typed.value !== name || !pass.value; };
    typed.addEventListener('input', ready); pass.addEventListener('input', ready); ready();
    const show = on => { form.hidden = !on; start.hidden = on; msg.textContent = ''; pass.value = ''; typed.value = ''; ready(); (on ? typed : start).focus(); };
    start.addEventListener('click', () => show(true)); no.addEventListener('click', () => show(false));
    let requestId = null;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (go.disabled) return;
      go.disabled = no.disabled = true; go.textContent = tr('busy'); msg.textContent = '';
      let error = 'e_net', stopped = false;
      try {
        await io.sync();                       // dernier état archivé avec la partie
        io.stop(); stopped = true;             // plus aucune écriture de cette page à partir d'ici
        const now = await io.api('GET', '/api/me/qa-reset');
        // Même numéro après une réponse perdue : le serveur répond sans effacer une seconde fois
        requestId = requestId ?? `qa_${crypto.randomUUID()}`;
        const r = now.ok ? await io.api('POST', '/api/me/qa-reset', { confirmUsername: typed.value, password: pass.value, expectedRevision: now.data.revision, requestId, controllerId: io.controllerId }) : now;
        if (r.ok) { clearDevice(r.data.resetId); location.replace(location.pathname); return; }
        error = r.data?.code === 'password' ? 'e_pass' : r.data?.code === 'confirm_username' ? 'e_name' : r.data?.code === 'stale_preview' ? 'e_stale' : null;
        msg.textContent = error ? tr(error) : r.data?.error || tr('e_net');
      } catch (_) { msg.textContent = tr('e_net'); }
      if (stopped) io.resume();
      go.textContent = tr('go'); no.disabled = false; ready();
    });
  }
  return { mount, onAccount, tr, clearDevice };
})();
