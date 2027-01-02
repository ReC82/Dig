#!/usr/bin/env node
'use strict';
/**
 * Code à usage unique du propriétaire (#140), RFC 6238 (SHA-1, 30 s, 6 chiffres : toutes les applications d'authentification).
 * Le secret n'existe que sur le serveur PROD (root, mode 600) et dans le téléphone du propriétaire : ni GitHub ni une session de
 * travail ne peuvent fabriquer un code.
 *
 *   totp.js init <secret>            crée le secret s'il manque et affiche l'adresse otpauth:// à ajouter au téléphone (une fois)
 *   totp.js check <secret> <état> <code>   code 0 si accepté. Un code ne sert qu'une fois ; 5 refus → 15 min de blocage.
 */
const crypto = require('crypto');
const fs = require('fs');

const STEP = 30, PAST = 10, FUTURE = 1;   // un code reste accepté 5 min : le temps que la machine GitHub démarre
const MAX_FAILS = 5, LOCK_MS = 15 * 60_000;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const encode = buf => { let bits = '', out = ''; for (const b of buf) bits += b.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return out; };
const decode = s => { let bits = ''; for (const c of s.trim().toUpperCase()) { const v = B32.indexOf(c); if (v < 0) throw new Error('secret illisible'); bits += v.toString(2).padStart(5, '0'); } return Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2))); };

function codeAt(secret, counter) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', decode(secret)).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** @returns {{ ok: boolean, reason?: string, state: object }} nouvel état à écrire dans tous les cas */
function check(secret, state, code, nowMs = Date.now()) {
  const st = { last: 0, fails: 0, lockedUntil: 0, ...state };
  if (nowMs < st.lockedUntil) return { ok: false, reason: 'trop de codes refusés : réessaie dans 15 minutes', state: st };
  const now = Math.floor(nowMs / 1000 / STEP);
  if (/^\d{6}$/.test(String(code))) {
    for (let c = now + FUTURE; c >= now - PAST; c--) {
      if (c > st.last && crypto.timingSafeEqual(Buffer.from(codeAt(secret, c)), Buffer.from(String(code)))) return { ok: true, state: { last: c, fails: 0, lockedUntil: 0 } };
    }
  }
  const fails = st.fails + 1, locked = fails >= MAX_FAILS;
  return { ok: false, reason: 'code refusé (faux, expiré ou déjà utilisé)', state: { last: st.last, fails: locked ? 0 : fails, lockedUntil: locked ? nowMs + LOCK_MS : 0 } };
}

function main([cmd, secretFile, stateFile, code]) {
  if (cmd === 'init' && secretFile) {
    if (fs.existsSync(secretFile)) { console.log('secret déjà présent : inchangé, jamais réaffiché'); return 0; }
    const s = encode(crypto.randomBytes(20));
    fs.writeFileSync(secretFile, `${s}\n`, { mode: 0o600, flag: 'wx' });
    console.log(`À ajouter dans l'application d'authentification, maintenant et une seule fois :\notpauth://totp/DIG%20PROD?secret=${s}&issuer=DIG`);
    return 0;
  }
  if (cmd !== 'check' || !secretFile || !stateFile) { console.error('usage : totp.js init <secret> | check <secret> <état> <code>'); return 2; }
  let state = {};
  if (fs.existsSync(stateFile)) state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));   // état illisible → erreur → refus
  const r = check(fs.readFileSync(secretFile, 'utf8').trim(), state, code);
  fs.writeFileSync(`${stateFile}.tmp`, JSON.stringify(r.state), { mode: 0o600 }); fs.renameSync(`${stateFile}.tmp`, stateFile);
  if (!r.ok) console.error(r.reason);
  return r.ok ? 0 : 1;
}

module.exports = { codeAt, check, encode, decode };
if (require.main === module) { try { process.exitCode = main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exitCode = 1; } }
