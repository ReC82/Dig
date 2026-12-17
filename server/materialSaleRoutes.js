'use strict';
/**
 * materialSaleRoutes.js — Routes de la revente volontaire des matériaux (#134).
 *
 * Joueur (session ; 404 identique pour « fonctionnalité fermée » et « compte non listé ») :
 *   GET  /api/inventory/sale       barème des matériaux vendables, stock utilisable, plafond restant, mes dernières ventes
 *   POST /api/inventory/sell       { item, qty, unitCents, requestId, controllerId } vente confirmée, atomique et idempotente
 * Admin :
 *   GET  /api/admin/material-sale  barème, réglages, surveillance (ventes réelles), dernières ventes, journal
 *   PUT  /api/admin/material-sale  { defaultPct?, dailyCapCents?, prices?, buyPct?, buyCapUnits?, buyPrices? }
 * Boutique communautaire (#134, 17/12) :
 *   GET  /api/shop/materials       stock commun, prix d'achat/vente, mon stock, mon solde, mes derniers achats
 *   POST /api/shop/materials/buy   { item, qty, unitCents, requestId, source?, controllerId } achat atomique et idempotent
 */
const materialSale = require('./materialSale');
const monuments    = require('./monuments');
const previews     = require('./previews');
const materialShop = require('./materialShop');

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const fail = (res, err, label) => {
    if (err instanceof materialSale.SaleError || err instanceof materialShop.ShopError) {
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(res.req.session.userId));
      return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
    }
    if (err instanceof monuments.MonumentError || err instanceof previews.PreviewError) {
      return res.status(err.status).json({ error: err.message, code: err.code === 'insufficient' ? 'insufficient_stock' : err.code });
    }
    console.error(`[${label}]`, err);
    return res.status(500).json({ error: 'Erreur serveur.' });
  };
  app.get('/api/inventory/sale', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(materialSale.playerView(req.session.userId)); } catch (err) { fail(res, err, 'GET /api/inventory/sale'); }
  });
  app.post('/api/inventory/sell', limit.shop, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const userId = req.session.userId;
    if (!userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    const b = req.body ?? {};
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    try {
      const r = materialSale.sell(userId, b, { mayWrite: () => playSession.mayWrite(userId, b.controllerId) });
      res.json({ ok: true, ...r, ...(r.coinsCents != null ? { newCoinsCents: r.coinsCents, newCoins: r.coinsCents / 100 } : {}) });
    } catch (err) { fail(res, err, 'POST /api/inventory/sell'); }
  });
  // Boutique communautaire des matériaux (#134, 17/12)
  app.get('/api/shop/materials', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { res.json(materialShop.playerView(req.session.userId)); } catch (err) { fail(res, err, 'GET /api/shop/materials'); }
  });
  app.post('/api/shop/materials/buy', limit.shop, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const userId = req.session.userId;
    if (!userId) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    const b = req.body ?? {};
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) {
      return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    }
    try {
      const r = materialShop.buy(userId, b, { mayWrite: () => playSession.mayWrite(userId, b.controllerId) });
      res.json({ ok: true, ...r, ...(r.coinsCents != null ? { newCoinsCents: r.coinsCents, newCoins: r.coinsCents / 100 } : {}) });
    } catch (err) { fail(res, err, 'POST /api/shop/materials/buy'); }
  });
  app.get('/api/admin/material-sale', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json({ ...materialSale.adminView(), shop: materialShop.adminView() }); } catch (err) { fail(res, err, 'GET /api/admin/material-sale'); }
  });
  app.put('/api/admin/material-sale', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const b = req.body ?? {};
      const actor = actorOf(req);
      // Vente puis achat dans la même transaction : l'invariant « achat > vente » est vérifié sur le barème final
      const r = require('./db').runTransaction(() => {
        const s1 = materialSale.updateSettings({ defaultPct: b.defaultPct, dailyCapCents: b.dailyCapCents, prices: b.prices }, { actor });
        const s2 = materialShop.updateSettings({ buyPct: b.buyPct, buyCapUnits: b.buyCapUnits, buyPrices: b.buyPrices }, { actor });
        return { changed: s1.changed || s2.changed, changes: { ...s1.changes, ...s2.changes } };
      });
      res.json({ ...r, ...materialSale.adminView(), shop: materialShop.adminView() });
    }
    catch (err) { fail(res, err, 'PUT /api/admin/material-sale'); }
  });
}

module.exports = { register };
