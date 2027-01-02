'use strict';
/**
 * passwords.js — calcul des mots de passe hors du fil du jeu (#140, mesure de charge).
 *
 * bcrypt est volontairement lent (0,1 à 0,5 s). Exécuté dans le fil du serveur, il bloquait tous les joueurs à chaque connexion ; il tourne ici dans un fil à part,
 * donc sur un autre cœur, une demande à la fois. Même bibliothèque, même coût, mêmes empreintes : rien ne change dans la base.
 * Si ce fil s'arrête, les demandes en attente sont refaites sur place : une connexion n'échoue jamais pour cette raison.
 */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const bcrypt = require('bcryptjs');

if (!isMainThread && parentPort && require('worker_threads').workerData?.digPasswords) {
  parentPort.on('message', ({ id, op, args }) => {
    try { parentPort.postMessage({ id, value: bcrypt[`${op}Sync`](...args) }); }
    catch (err) { parentPort.postMessage({ id, error: err.message }); }
  });
}

let worker = null, next = 0;
const waiting = new Map();

function _lost(w) {
  if (worker !== w) return;
  worker = null;
  const left = [...waiting.values()]; waiting.clear();
  for (const j of left) bcrypt[j.op](...j.args).then(j.ok, j.ko);
}
function _start() {
  const w = new Worker(__filename, { workerData: { digPasswords: true }, execArgv: [], env: {} });
  w.on('message', ({ id, value, error }) => {
    const j = waiting.get(id); if (!j) return;
    waiting.delete(id); if (!waiting.size) w.unref();   // n'empêche jamais l'arrêt du serveur
    if (error) j.ko(new Error(error)); else j.ok(value);
  });
  w.on('error', err => { console.error('[mots de passe]', err.message); _lost(w); });
  w.on('exit', () => _lost(w));
  return w;
}
const _run = (op, args) => new Promise((ok, ko) => {
  try { worker ??= _start(); } catch (_) { bcrypt[op](...args).then(ok, ko); return; }
  const id = ++next; waiting.set(id, { op, args, ok, ko }); worker.ref(); worker.postMessage({ id, op, args });
});

module.exports = { hash: (password, rounds) => _run('hash', [password, rounds]), compare: (password, hash) => _run('compare', [password, hash]), _worker: () => worker };
