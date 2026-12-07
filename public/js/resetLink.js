/**
 * resetLink.js — Page « Nouveau mot de passe » du lien personnel généré par l'admin (#125).
 * Le jeton est lu dans le fragment de l'URL (#…), qui n'est jamais envoyé au serveur ni en Referer,
 * puis effacé de la barre d'adresse et de l'historique. Le compte ciblé est celui du lien : la page
 * affiche son pseudo (venu du serveur) et ne propose aucun autre compte. Pas de connexion
 * automatique : le joueur se connecte ensuite dans le jeu avec son nouveau mot de passe.
 */
(() => {
  'use strict';
  const TEXT = {
    fr: {
      title: 'Nouveau mot de passe', loading: 'Vérification du lien…',
      invalid: 'Ce lien n\'est plus valable : il a expiré, il a déjà servi ou il a été remplacé. Demande un nouveau lien à l\'équipe DIG!.',
      forAccount: 'Tu choisis un nouveau mot de passe pour le compte :', pw1: 'Nouveau mot de passe (6 caractères minimum)',
      pw2: 'Confirme le nouveau mot de passe', show: 'Afficher', submit: 'Enregistrer le nouveau mot de passe',
      note: 'Ta progression, tes collections et tes bonus ne changent pas. Toutes les sessions ouvertes de ce compte seront fermées.',
      tooShort: 'Le mot de passe doit contenir au moins 6 caractères.', mismatch: 'Les deux mots de passe ne sont pas identiques.',
      network: 'Connexion impossible. Vérifie ton réseau et réessaie.',
      done: 'C\'est fait ! Ton mot de passe est changé. Ouvre le jeu et connecte-toi avec ton pseudo et ton nouveau mot de passe : ta progression t\'attend.',
      home: 'Ouvrir DIG!',
    },
    en: {
      title: 'New password', loading: 'Checking the link…',
      invalid: 'This link is no longer valid: it expired, was already used or was replaced. Ask the DIG! team for a new link.',
      forAccount: 'You are choosing a new password for the account:', pw1: 'New password (at least 6 characters)',
      pw2: 'Confirm the new password', show: 'Show', submit: 'Save the new password',
      note: 'Your progress, collections and bonuses stay the same. Every open session of this account will be signed out.',
      tooShort: 'The password must contain at least 6 characters.', mismatch: 'The two passwords do not match.',
      network: 'Cannot connect. Check your network and try again.',
      done: 'Done! Your password has been changed. Open the game and sign in with your username and new password: your progress is waiting.',
      home: 'Open DIG!',
    },
    nl: {
      title: 'Nieuw wachtwoord', loading: 'Link controleren…',
      invalid: 'Deze link is niet meer geldig: hij is verlopen, al gebruikt of vervangen. Vraag het DIG!-team om een nieuwe link.',
      forAccount: 'Je kiest een nieuw wachtwoord voor het account:', pw1: 'Nieuw wachtwoord (minstens 6 tekens)',
      pw2: 'Bevestig het nieuwe wachtwoord', show: 'Tonen', submit: 'Nieuw wachtwoord opslaan',
      note: 'Je voortgang, collecties en bonussen blijven hetzelfde. Alle open sessies van dit account worden afgemeld.',
      tooShort: 'Het wachtwoord moet minstens 6 tekens bevatten.', mismatch: 'De twee wachtwoorden zijn niet gelijk.',
      network: 'Geen verbinding. Controleer je netwerk en probeer opnieuw.',
      done: 'Klaar! Je wachtwoord is gewijzigd. Open het spel en log in met je gebruikersnaam en nieuwe wachtwoord: je voortgang wacht op je.',
      home: 'DIG! openen',
    },
    es: {
      title: 'Nueva contraseña', loading: 'Comprobando el enlace…',
      invalid: 'Este enlace ya no es válido: caducó, ya se usó o fue sustituido. Pide un enlace nuevo al equipo de DIG!.',
      forAccount: 'Vas a elegir una nueva contraseña para la cuenta:', pw1: 'Nueva contraseña (6 caracteres como mínimo)',
      pw2: 'Confirma la nueva contraseña', show: 'Mostrar', submit: 'Guardar la nueva contraseña',
      note: 'Tu progreso, tus colecciones y tus bonus no cambian. Se cerrarán todas las sesiones abiertas de esta cuenta.',
      tooShort: 'La contraseña debe tener al menos 6 caracteres.', mismatch: 'Las dos contraseñas no coinciden.',
      network: 'No hay conexión. Comprueba tu red e inténtalo de nuevo.',
      done: '¡Listo! Tu contraseña ha cambiado. Abre el juego e inicia sesión con tu nombre de usuario y tu nueva contraseña: tu progreso te espera.',
      home: 'Abrir DIG!',
    },
  };
  const pickLang = () => {
    let saved = null;
    try { saved = localStorage.getItem('dig_lang'); } catch (_) { /* stockage indisponible */ }
    for (const l of [saved, ...(navigator.languages || [navigator.language || ''])]) {
      const code = String(l || '').slice(0, 2).toLowerCase();
      if (TEXT[code]) return code;
    }
    return 'fr';
  };
  const lang = pickLang();
  const T = TEXT[lang];
  document.documentElement.lang = lang;
  const $ = id => document.getElementById(id);
  const show = id => { for (const s of ['rl-loading', 'rl-invalid', 'rl-form', 'rl-done']) $(s).classList.toggle('hidden', s !== id); };
  for (const [id, key] of [['rl-title', 'title'], ['rl-loading-text', 'loading'], ['rl-invalid-text', 'invalid'], ['rl-for', 'forAccount'],
    ['rl-pw1-label', 'pw1'], ['rl-pw2-label', 'pw2'], ['rl-show-label', 'show'], ['rl-submit', 'submit'], ['rl-note', 'note'],
    ['rl-done-text', 'done'], ['rl-home-1', 'home'], ['rl-home-2', 'home']]) $(id).textContent = T[key];
  document.title = `DIG! — ${T.title}`;

  // Jeton : fragment d'URL, effacé aussitôt (barre d'adresse, historique, capture d'écran)
  const token = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  try { history.replaceState(null, '', location.pathname); } catch (_) { /* navigateur ancien */ }

  async function post(url, body) {
    const r = await fetch(url, {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    let data = {};
    try { data = await r.json(); } catch (_) { /* réponse vide */ }
    return { ok: r.ok, status: r.status, data };
  }

  async function start() {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return show('rl-invalid');
    try {
      const r = await post('/api/auth/admin-reset/check', { token });
      if (!r.ok) return show('rl-invalid');
      $('rl-user').textContent = r.data.username;
      $('rl-username').value = r.data.username;
      show('rl-form');
      $('rl-pw1').focus();
    } catch (_) {
      $('rl-invalid-text').textContent = T.network;
      show('rl-invalid');
    }
  }

  $('rl-show').addEventListener('change', e => { for (const id of ['rl-pw1', 'rl-pw2']) $(id).type = e.target.checked ? 'text' : 'password'; });
  $('rl-form').addEventListener('submit', async e => {
    e.preventDefault();
    const p1 = $('rl-pw1').value, p2 = $('rl-pw2').value;
    if (p1.length < 6) { $('rl-err').textContent = T.tooShort; return; }
    if (p1 !== p2) { $('rl-err').textContent = T.mismatch; return; }
    $('rl-err').textContent = '';
    $('rl-submit').disabled = true;
    try {
      const r = await post('/api/auth/admin-reset', { token, password: p1 });
      if (r.ok) { $('rl-pw1').value = ''; $('rl-pw2').value = ''; return show('rl-done'); }
      if (r.status === 400 && r.data.code === 'password') $('rl-err').textContent = T.tooShort;
      else if (r.status === 429) $('rl-err').textContent = T.network;
      else show('rl-invalid');
    } catch (_) {
      $('rl-err').textContent = T.network;
    } finally {
      $('rl-submit').disabled = false;
    }
  });
  start();
})();
