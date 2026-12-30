/**
 * Entrée commune des essais rapides pour les parcours réels (#269) : Paramètres → Bêta → « Essais rapides » → l'essai. Le catalogue est
 * ensuite refermé dessous, pour que les sélecteurs `.fyd-box` d'un parcours ne visent que l'essai.
 */
module.exports = async function openTrial(page, key) {
  await page.evaluate(() => { document.querySelectorAll('.wc-modal').forEach(m => m.querySelector('.wc-close')?.click()); switchView('settings'); });
  const hub = page.locator('#btn-trial-hub'); await hub.waitFor(); await hub.scrollIntoViewIfNeeded(); await hub.click();
  const b = page.locator(`#btn-trial-${key}`); await b.waitFor(); await b.scrollIntoViewIfNeeded(); await b.click();
  await page.waitForFunction(() => document.querySelectorAll('.wc-modal').length > 1); await page.evaluate(() => { DigTrialHub.close(); [...document.querySelectorAll('.wc-modal')].pop().querySelector('[data-k="main"], .wc-close').focus(); });
};
