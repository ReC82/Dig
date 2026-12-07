/**
 * Navigation du panel admin (#70) pour les essais navigateur : ouvre une rubrique par le menu, comme un utilisateur
 * (bouton ☰ « Rubriques » en fenêtre étroite, groupe replié rouvert si besoin), à toutes les largeurs.
 */
'use strict';

async function admOpenTab(page, tab) {
  const btn = page.locator(`.tab-btn[data-tab="${tab}"]`);
  if (!(await btn.isVisible())) {
    const menu = page.locator('#nav-menu-btn');
    const group = page.locator(`.nav-group:has(.tab-btn[data-tab="${tab}"]) .nav-group-btn`);
    if (await menu.isVisible() && await menu.getAttribute('aria-expanded') !== 'true') {
      await menu.click();
      // Menu en cours d'ouverture : attendre qu'il soit affiché avant de juger le groupe (essai instable en 390 px, #68)
      await group.waitFor({ state: 'visible' });
    }
    if (!(await btn.isVisible())) await group.click();
  }
  await btn.click();
}

module.exports = { admOpenTab };
