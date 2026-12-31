'use strict';
/**
 * Orientation native des illustrations de Diglings (#186) : côté vers lequel regarde la tête sur l'image d'origine.
 * L'affichage s'en sert pour tourner un Digling dans le sens de sa marche (expéditions). Purement visuel.
 *
 * Clé = nom du fichier image (empreinte de l'atelier), pas l'espèce : une nouvelle illustration peut regarder ailleurs.
 * Image inconnue → 'left', convention de la direction artistique (et sens des emojis d'animaux de repli).
 * Toute illustration versionnée dans art/creatures/<espèce>/ doit être listée ici (test/expedition-walk-186.test.js).
 */
const FACING = Object.freeze({
  '1d940ef77425a029': 'right',  // aerolo
  'ca9c14304c7529ce': 'left',   // cendrako
  '46253e5393fbe710': 'left',   // fougerol
  '7fc3038419dc040f': 'left',   // frimal
  '6985574f2b168ec1': 'left',   // fulgaro
  'edba2ebba5479b83': 'left',   // givrelutin (Niviko)
  '0c4f5f6604d17581': 'left',   // glaisor
  'b686e74ab6f91349': 'left',   // karsto
  'f9885e7d30144dfd': 'left',   // hexlo (#184)
  'karsto': 'left',             // karsto (public/assets/creatures/caves)
  'f7b646c48b54d846': 'left',   // lithor
  '8bdab4a562d29c63': 'left',   // mousselin
  'ec174b811c05ce21': 'right',  // nacrelle
  '80a45d778758774b': 'left',   // opalisse
  '422175f783d4d5fe': 'right',  // prismalo
  '26d0fcff0b90c3eb': 'left',   // taupyre
  '553894937e4d2c57': 'left',   // pebbo (#206)
  'de73fc4e6070aaa7': 'left',   // tuftik
  'd0eec89ab15977d6': 'left',   // embrik
  'b213e0f3903f5146': 'left',   // ripplo
  '1502e9e7119e0cdc': 'left',   // clayto
  '3a570de806c6b9ff': 'left',   // glinto
  '963968f3f8a531c5': 'right',  // sleeto (#224)
  'b7cfa8c83e09e665': 'left',   // wafto
  '559c3300fc95df98': 'right',  // rumblo
  'bef360163a1ee070': 'right',  // kraggo (#225)
  '3723a7cad261e279': 'left',   // thornik
  '54c3956c5eb39192': 'left',   // marsho
  'b71026d19de95812': 'right',  // delvo
  '7181780c4c1da074': 'left',   // sootik
  'fd53aa0250574307': 'right',  // hushlo
  '497d461a47a93438': 'left',   // flurro (#225, lot 2)
  'e7ee33e709f52d89': 'left',   // zinglo
  '41cd59cef75f3bf7': 'left',   // beryllo
  '20d5fd6e5a227c27': 'left',   // ruggo
  'e97d46422a7a475f': 'left',   // maplo
  '8bea717645da961a': 'right',  // plungo
  'abeb9224278e9f46': 'left',   // kindlo (#225, lot 3)
  '69cb8d8efc4b6af4': 'left',   // dustik
  '4ae65c90011e31d7': 'left',   // berglo
  'b07b1fa2677fafaf': 'right',  // boltaro
  '977f7ec2940f1124': 'left',   // swirlo
  '569f4ebb38141d65': 'left',   // mossaro (#225, lot 4)
  'eb2df6fb3ad2ec36': 'left',   // tidalo
  '645fb96f203604de': 'left',   // loambo
  '9a0578e34d78faf9': 'left',   // tuskino
  'db004216632bb0b1': 'left',   // joltelo
  'bb0c36c28a1d0dec': 'left',   // nimbato
  '233f6ec781d04408': 'right',  // gorvund (#262)
  '6c6555ef7630d49c': 'left',   // varkesh
  '26eac7b930563a1a': 'left',   // shimrel
  '7c41d4a8d2ab54f6': 'right',  // lagorn
  '56f0a3705d49cfdd': 'right',  // driftan
  '27fe427ff4864c85': 'left',   // ampidu
  '85545a5e2041d07d': 'right',  // avelyr (#286)
  'fc482992f66ae56b': 'left',   // evanyth (#292)
});
const DEFAULT = 'left';

/** @param {string|null} image URL publique de l'illustration → 'left' | 'right' */
function facingOf(image) {
  const m = /([^/]+)\.webp(?:\?.*)?$/.exec(String(image ?? ''));
  return (m && Object.hasOwn(FACING, m[1]) && FACING[m[1]]) || DEFAULT;
}

module.exports = { FACING, DEFAULT, facingOf };
