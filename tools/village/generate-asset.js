#!/usr/bin/env node
/**
 * tools/village/generate-asset.js — génération HORS LIGNE d'UN asset du village (#149), une image par commande.
 *
 * Autorisation : GO du propriétaire du 19/12/2026 12:47 (#149), pour CE lot uniquement : ~4 textures de terrain
 * répétables + 1 maison niveau 1, une image à la fois, chaque résultat vérifié avant le suivant. Ne pas réutiliser
 * pour d'autres assets sans nouvelle autorisation écrite.
 * Ajout #157 : incubateur niveau 1 (`incubator-1`, GO du 21/12/2026 + politique #154).
 * Ajout #136 : forge niveau 1 (`forge-1`), GO explicite du propriétaire du 19/12/2026 (« générer asset cohérent
 * maison/terrain #149 ») — crédits existants seulement, une image par appel, essais bornés (3 au plus).
 *
 * Réutilise le client existant (tools/icons/openai-images.js) : la clé est lue sur place, jamais affichée ni
 * journalisée. Chaque appel (réussi ou non) est journalisé dans un journal DÉDIÉ au lot
 * (~/.local/state/dig-icons/village-149.jsonl : modèle, paramètres, usage, coût estimé, durée) ET dans le journal
 * commun des images (source « village-149 »). Aucun nouvel essai automatique (un essai coûte).
 * Plafond : celui de la configuration locale (DIG_IMAGE_BUDGET_USD), appliqué au seul journal du lot.
 *
 * Usage : node tools/village/generate-asset.js <assetId> [--dry-run]
 *   assetId ∈ PROMPTS ci-dessous. Sortie : art/village/v1/source/<assetId>-<horodatage>.png
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const oa = require('../icons/openai-images');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'art', 'village', 'v1', 'source');
const LOT_LEDGER = process.env.DIG_VILLAGE_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'village-149.jsonl');

const TERRAIN_COMMON =
  'Orthographic top-down view looking straight down (no perspective, no horizon). ' +
  'Stylized low-poly / softly faceted painterly style for a cozy mobile village-builder game. ' +
  'Soft even daylight from the top-left, no strong cast shadows. ' +
  'Detail evenly distributed over the whole square, no focal point, no vignette, no border, no frame, ' +
  'no grid lines, no text, no watermark. Fills the square edge to edge. Must tile seamlessly on all four sides.';

/** Prompts du lot. `ref` : asset de référence (édition) pour garder palette, échelle et lumière communes. */
const CROP_END = 'Fully transparent background: no grass, no terrain around the bed, no cast shadow outside the bed, no text, no icon, no ' +
  'emoji, no border, no frame.';
const cropPrompt = plants => 'Keep the garden bed of the reference image exactly as it is: same square soil bed, same size, same position in the ' +
  'frame, same camera, same light, same stylized low-poly rendering. Only add plants growing in its furrows: ' + plants + '. The plants stay ' +
  'inside the bed and inside the image, evenly spread over the whole bed, left-right balanced. ' + CROP_END;

const ALL_ROWS = 'plants filling ALL FOUR furrows including the bottom (front) one, no furrow left empty, no loose seeds left. The plants: ';

/** Éléments naturels du terrain (#173) : petits sprites posés sur les parcelles non acquises. */
const natureProp = what => 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
  'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left). Do NOT copy the building of the reference. ' + what +
  ' A single object, centered, fully inside the image with a small margin, crisp clean silhouette readable at 40 pixels wide. Fully transparent ' +
  'background: no ground, no grass patch, no cast shadow, no text, no letters, no border, no frame, no watermark.';

const PROMPTS = {
  'nature-tree': { kind: 'building', ref: 'house-1', prompt: natureProp('Create one round leafy deciduous tree for a cozy village-builder game: ' +
    'a dense full crown made of a few softly faceted leaf clusters, medium-dark natural greens (roughly #2f5a2a to #5c8f3c), slightly lighter at the ' +
    'top-left, a short brown trunk barely visible under the crown. About as wide as tall.') },
  'nature-pine': { kind: 'building', ref: 'house-1', prompt: natureProp('Create one conifer (fir tree) for a cozy village-builder game: three or ' +
    'four stacked softly faceted tiers of branches, deep cool natural greens (roughly #23492f to #44784a), slightly lighter at the top-left, a very ' +
    'short brown trunk at the bottom. Slightly taller than wide, plump rather than thin.') },
  'nature-bush': { kind: 'building', ref: 'house-1', prompt: natureProp('Create one low wild bush for a cozy village-builder game: two or three ' +
    'merged rounded leafy clumps, medium natural greens (roughly #3d6b2e to #6fa045), a few tiny pale flowers. Wider than tall.') },
  'terrain-grass': {
    kind: 'terrain',
    prompt: 'Seamless tileable ground texture of natural short meadow grass. ' + TERRAIN_COMMON +
      ' Medium fresh green palette (roughly #5f9440 to #78b04e), small uniform clusters of grass blades with gentle ' +
      'value variation, a few slightly darker and lighter tufts. Calm and readable as a background behind buildings.',
  },
  'terrain-flowers': {
    kind: 'terrain', ref: 'terrain-grass',
    prompt: 'Using the reference image as the exact base (same grass, same green palette, same scale, same lighting, ' +
      'same style), create a variant: the same meadow grass with a few small scattered wildflowers (white, pale yellow, ' +
      'soft lilac), discreet and sparse, evenly spread, each flower tiny (about 1/40 of the image width). ' + TERRAIN_COMMON,
  },
  'terrain-dirt': {
    kind: 'terrain', ref: 'terrain-grass',
    prompt: 'Using the reference image as the exact base (same grass, same green palette, same scale, same lighting, ' +
      'same style), create a variant: the same meadow grass with one soft irregular patch of bare warm brown earth ' +
      'in the middle (about half of the image), with a few grass tufts inside it, blending naturally into the grass, ' +
      'and plain grass all around the outer edges. ' + TERRAIN_COMMON,
  },
  'terrain-pebbles': {
    kind: 'terrain', ref: 'terrain-grass',
    prompt: 'Using the reference image as the exact base (same grass, same green palette, same scale, same lighting, ' +
      'same style), create a variant: the same meadow grass with a few small grey-beige pebbles scattered discreetly ' +
      '(six to ten small stones, each about 1/30 of the image width), partly nested in the grass. ' + TERRAIN_COMMON,
  },
  'house-1': {
    kind: 'building',
    prompt: 'Original game asset: a small cozy level-1 cottage for a stylized low-poly village-builder game, seen from ' +
      'a high top-down camera (looking down at about 65 degrees, orthographic), so the roof dominates and the ' +
      'footprint reads as a square that fits a square grid of 4 by 4 tiles. Detailed low-poly modelling: warm wooden ' +
      'timber-frame walls, grey stone foundation and a stone chimney, terracotta clay tile roof with clearly visible ' +
      'rows of tiles, a small wooden door and two small windows on the front (bottom) side. Soft daylight from the ' +
      'top-left, consistent with a top-down grass map. Centered, the house fills about 90% of the square. ' +
      'Fully transparent background: no ground, no grass, no terrain, no cast shadow on the ground, no text, ' +
      'no icon, no emoji, no border, no frame.',
  },
  // #136 : même cadrage, même lumière et même rendu que house-1 (image de référence), emprise 3×3.
  'forge-1': {
    kind: 'building', ref: 'house-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, ' +
      'same high top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same warm ' +
      'palette, same materials: grey stone, warm wooden timber frame, terracotta clay roof tiles). Do NOT copy the ' +
      'cottage: create a different building, a small level-1 blacksmith forge for a cozy village-builder game. ' +
      'Its footprint reads as a square that fits a square grid of 3 by 3 tiles (smaller than the 4 by 4 reference ' +
      'cottage). Exactly the same viewing direction as the reference: perfectly frontal, the front wall parallel to ' +
      'the bottom edge of the image, roof ridge running straight from bottom to top, left-right symmetric framing, ' +
      'no side wall visible, no three-quarter or isometric rotation. Stone-and-timber workshop with a sturdy stone chimney, a slightly open front (bottom) side under a ' +
      'small roof overhang showing a glowing orange hearth and a dark iron anvil on a wooden stump, a few small tools. ' +
      'Centered, the forge fills about 90% of the square. Fully transparent background: no ground, no grass, ' +
      'no terrain, no cast shadow on the ground, no smoke, no text, no icon, no emoji, no border, no frame.',
  },
  // #157 (GO du propriétaire du 21/12/2026 + politique #154) : incubateur niveau 1, même cadrage/lumière/rendu que house-1, emprise 3×3.
  'incubator-1': {
    kind: 'building', ref: 'house-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, ' +
      'same high top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same warm ' +
      'palette, same materials: grey stone, warm wooden timber frame). Do NOT copy the cottage: create a different ' +
      'building, a small level-1 creature egg incubator for a cozy village-builder game. Its footprint reads as a square ' +
      'that fits a square grid of 3 by 3 tiles (smaller than the 4 by 4 reference cottage). Exactly the same viewing ' +
      'direction as the reference: perfectly frontal, the front side parallel to the bottom edge of the image, left-right ' +
      'symmetric framing, no three-quarter or isometric rotation. A round stone hatchery with a low stone wall and a domed ' +
      'roof of warm amber glass panes held by a wooden frame, a large nest of straw visible through the glass holding one ' +
      'big oval egg, a small coal brazier with glowing embers at the front (bottom) side and a tiny short stone chimney. ' +
      'Centered, the incubator fills about 90% of the square. Fully transparent background: no ground, no grass, ' +
      'no terrain, no cast shadow on the ground, no smoke, no text, no icon, no emoji, no border, no frame.',
  },
  // #168 (recette du propriétaire du 25/12/2026 + politique #154) : incubateur ÉVÉNEMENTIEL, variante festive et hivernale
  // identifiable de incubator-1 (image de référence : même rendu, même caméra, même lumière), emprise compacte 2×2.
  'incubator-event-1': {
    kind: 'building', ref: 'incubator-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, ' +
      'same high top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same ' +
      'materials and scale logic). Create a clearly identifiable FESTIVE WINTER VARIANT of this egg incubator for ' +
      'special event eggs: a smaller and more compact building whose footprint reads as a square that fits a square ' +
      'grid of 2 by 2 tiles. Exactly the same viewing direction as the reference: perfectly frontal, front side parallel ' +
      'to the bottom edge, left-right symmetric framing. A round pale grey-blue stone base dusted with snow, a domed roof ' +
      'of frosted icy-blue glass panes held by a white-painted wooden frame with a little snow on top, a small golden star ' +
      'ornament at the very top of the dome, a festive red ribbon with a bow around the stone base, a soft nest of straw ' +
      'visible through the frosted glass holding one oval egg, and a tiny brazier with warm glowing embers at the front ' +
      '(bottom) side. Centered, the building fills about 90% of the square. Fully transparent background: no ground, no ' +
      'grass, no terrain, no cast shadow on the ground, no smoke, no text, no icon, no emoji, no border, no frame.',
  },
  // #169 (GO du propriétaire du 25/12/2026 + politique #154) : atelier d'alchimie niveau 1, même rendu que incubator-1, emprise 2×2.
  'alchemy-1': {
    kind: 'building', ref: 'incubator-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, ' +
      'same high top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same ' +
      'materials and scale logic). Do NOT copy the incubator: create a different building, a small level-1 alchemy ' +
      'workshop for a cozy village-builder game, compact, whose footprint reads as a square that fits a square grid of ' +
      '2 by 2 tiles. Exactly the same viewing direction as the reference: perfectly frontal, front side parallel to the ' +
      'bottom edge, left-right symmetric framing, no three-quarter or isometric rotation. A small stone and warm timber ' +
      'workshop with a steep teal-green slate roof, a round window glowing soft green, a crooked little copper chimney pipe, ' +
      'an open front (bottom) side under a small awning showing a black iron cauldron with glowing mint-green liquid and a ' +
      'wooden shelf with three coloured glass flasks (green, turquoise, violet). No egg anywhere. Centered, the building ' +
      'fills about 90% of the square. Fully transparent background: no ground, no grass, no terrain, no cast shadow on ' +
      'the ground, no smoke, no text, no icon, no emoji, no border, no frame.',
  },
  // #171 (demande du propriétaire du 25/12/2026 + politique #154) : stades des cultures sur une parcelle. `crop-sown` fixe le
  // carré de terre commun ; chaque stade le prend comme référence (même cadre, même caméra) : rien ne bouge quand ça pousse.
  'crop-sown': {
    kind: 'crop', ref: 'incubator-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
      'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left). Do NOT draw any building: ' +
      'create one square garden bed for a cozy village-builder game, seen perfectly frontal, front side parallel to the bottom ' +
      'edge, left-right symmetric. A square patch of dark brown freshly tilled soil with four straight horizontal furrows, ' +
      'softly rounded irregular earthy edges, a few small seeds visible in the furrows. No plant, no fence, no wooden frame, no stones. ' +
      'Centered, the bed fills about 92% of the square. ' + CROP_END,
  },
  'crop-ble-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young wheat: neat rows of short fresh green wheat shoots, ankle high, soil still clearly visible between the rows') },
  'crop-ble-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('ripe wheat ready to harvest: four dense rows of tall golden wheat with chunky heavy ears, glowing warm yellow') },
  'crop-roncier-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young bramble: four small low leafy bramble bushes with curved green and purple stems, no berries at all, soil clearly visible around them') },
  'crop-roncier-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('ripe bramble ready to harvest: four full rounded leafy bramble bushes covered with many large crimson and dark purple berries') },
  'crop-lampiole-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young magical cave flower: four small curled turquoise sprouts with two leaves and one closed dark indigo bud each, no light yet, soil clearly visible around them') },
  'crop-lampiole-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('magical lantern flowers ready to harvest, filling ALL FOUR furrows including the bottom (front) one, no loose seeds left: in every furrow, four tall curved turquoise stems, each with large drooping bell-shaped indigo-violet blossoms glowing with warm golden light inside like tiny miner lamps') },
  // #188 (GO du propriétaire du 27/12/2026) : plantes des lieux découverts en aventure
  'crop-saxifrage-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young saxifrage: four small low rosettes of round fleshy green leaves with a few closed pink buds, soil clearly visible around them') },
  'crop-saxifrage-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('saxifrage in full bloom ready to pick: four rounded cushions of green leaves covered with many large star-shaped pink and white flowers') },
  'crop-champignon-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young mushrooms: four small groups of tiny pale blue button mushrooms just coming out of the soil, soil clearly visible around them') },
  'crop-champignon-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('ripe mist mushrooms ready to harvest: four dense groups of large chunky mushrooms with bright blue rounded caps and cream stems') },
  'crop-pommier-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young apple trees: four very small saplings with a thin brown stem and a few fresh green leaves each, no fruit at all, soil clearly visible around them') },
  'crop-pommier-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('dwarf apple trees ready to harvest: four small round leafy apple trees, each loaded with many large shiny red apples') },
  'crop-racine_doree-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young root vegetables: four rows of short feathery green leaf tufts, no root visible, soil clearly visible between them') },
  'crop-racine_doree-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('golden roots ready to harvest: four rows of thick glowing golden-yellow carrot-like roots half out of the soil, each topped with a tuft of green leaves') },
  'crop-airelle-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young lingonberry: four small low bushes with tiny glossy dark green leaves, no berries at all, soil clearly visible around them') },
  'crop-airelle-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('frosted lingonberries ready to harvest: four full low bushes with glossy dark green leaves covered with many large bright red berries lightly dusted with white frost') },
  'crop-roseau-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('young reeds: four small clumps of short thin upright green blades, soil clearly visible around them') },
  'crop-roseau-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt('ripe reeds ready to harvest: four dense clumps of tall upright green reeds with chunky brown velvety cattail heads') },
  // #240 (demande du propriétaire du 29/12/2026 + politique #154) : six plantes propres à DIG!, par lots de trois
  'crop-cendrelle-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'young magical ember herbs: four small low tufts of dark ash-grey leaves with thin faint orange veins, soil clearly visible around them') },
  'crop-cendrelle-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'magical ember herbs ready to harvest: four full bushy clumps of large pointed curled leaves, ash grey and dark burgundy, with edges and veins glowing warm orange like embers, no flame, no smoke') },
  'crop-radis_ambre-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'young radishes: four rows of short broad fresh green leaf tufts, no root visible, soil clearly visible between them') },
  'crop-radis_ambre-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'amber radishes ready to harvest: four rows of big round translucent honey-amber radish roots half out of the soil, softly glowing, each topped with a tuft of broad fresh green leaves') },
  'crop-perle_marais-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'young marsh bulbs: four small clumps of narrow curled teal leaves, no bulb visible, soil clearly visible around them') },
  'crop-perle_marais-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'marsh pearl bulbs ready to harvest: four generous clusters of large round translucent milky aqua bulbs sitting on the soil, softly glowing, each cluster with a few curled deep teal leaves') },
  'crop-prismefleur-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'young magical flowers: four small pale green rosettes, each with one short stem and one closed pearly white bud, soil clearly visible around them') },
  'crop-prismefleur-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'magical prism flowers in full bloom ready to pick: four dense clumps of large wide open flowers with broad petals shifting through pastel rose, gold, mint, sky blue and lilac, pearly hearts, pale green leaves') },
  'crop-givretille-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'young frost blossoms: four small clumps of thin silvery blue-green shoots with tiny closed white buds, soil clearly visible around them, no snow on the soil') },
  'crop-givretille-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'frost blossoms in full bloom ready to pick: four dense clumps of slender silvery blue-green stems covered with many icy pale blue bell flowers with white frosted tips, no snow on the soil') },
  'crop-sauge_lune-grow': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'young moon sage: four small low rosettes of velvety silver-green leaves, no flower at all, soil clearly visible around them') },
  'crop-sauge_lune-ripe': { kind: 'crop', ref: 'crop-sown', prompt: cropPrompt(ALL_ROWS + 'moon sage ready to harvest: four full rounded bushes of broad velvety silver-green leaves with pale yellow glowing crescent veins, topped with several short lavender flower spikes') },
  // #172 (demande du propriétaire du 25/12/2026 + politique #154) : puits niveau 1 (emprise 2×2), fond de l'écran du puits et seau suspendu.
  'well-1': {
    kind: 'building', ref: 'incubator-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
      'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same materials and scale logic). ' +
      'Do NOT copy the incubator: create a different building, a small level-1 water well for a cozy village-builder game, ' +
      'compact, whose footprint reads as a square that fits a square grid of 2 by 2 tiles. Exactly the same viewing direction ' +
      'as the reference: perfectly frontal, left-right symmetric framing, no three-quarter or isometric rotation. A round thick ' +
      'grey stone wall with clearly visible dark blue water inside, two sturdy warm timber posts carrying a small terracotta tile ' +
      'roof set towards the back so the water stays visible, a wooden winch beam with rope and a small wooden bucket hanging ' +
      'above the water. No egg anywhere. Centered, the well fills about 90% of the square. Fully transparent background: no ground, ' +
      'no grass, no terrain, no cast shadow on the ground, no text, no icon, no emoji, no border, no frame.',
  },
  'well-shaft': {
    kind: 'terrain',
    prompt: 'Background illustration for a cozy stylized low-poly mobile game: straight frontal cutaway view inside a round stone ' +
      'well shaft. The whole square is filled edge to edge by curved walls of chunky grey-brown stone blocks with a little moss, ' +
      'warm daylight at the top fading to a cool blue darkness lower down. The bottom quarter of the image is calm glowing ' +
      'turquoise-blue water with a flat horizontal surface and gentle ripples. The centre column is completely empty and ' +
      'uncluttered from top to water. No bucket, no rope, no beam, no roof, no character, no text, no frame, no border.',
  },
  'well-bucket-empty': {
    kind: 'sprite',
    prompt: 'Original game asset, stylized low-poly rendering with soft daylight from the top-left: one empty wooden bucket hanging ' +
      'straight, seen from the front and slightly from above, warm brown staves with two dark iron bands, dark empty inside, no water. ' +
      'Its curved iron handle is raised straight UP and forms a clean arch above the bucket, with the top of the arch exactly at ' +
      'the horizontal centre. No rope. Left-right symmetric, centered, the bucket with its handle fills about 90% of the square. ' +
      'Fully transparent background, no shadow, no text, no border, no frame.',
  },
  'well-bucket-full': {
    kind: 'sprite', ref: 'well-bucket-empty',
    prompt: 'Keep the bucket of the reference image exactly as it is: same bucket, same raised handle, same size, same position, same ' +
      'camera, same light. Only fill it to the brim with clear bright turquoise-blue water with small light reflections, and add ' +
      'two or three small water drops on the outside of the staves. Fully transparent background, no shadow, no text, no border, no frame.',
  },
  // #181 (demande du propriétaire du 25/12/2026 + politique #154) : fonte de la Forge — lingot de fer, fourneau éteint et allumé (même cadre).
  'ingot-iron': {
    kind: 'sprite',
    prompt: 'Original game asset, stylized low-poly rendering with soft daylight from the top-left: one single refined iron ingot, a solid ' +
      'trapezoidal metal bar seen from the front and slightly from above in three-quarter view, smooth brushed light steel-grey metal with ' +
      'cool blue reflections, crisp bevelled edges, a small plain recessed rectangle on the top face. Clearly refined metal: not raw ore, not ' +
      'rock, not gold, not silver coins. Centered, the ingot fills about 88% of the width. Fully transparent background, no shadow, no text, ' +
      'no letters, no border, no frame.',
  },
  'furnace-off': {
    kind: 'sprite',
    prompt: 'Original game asset for a cozy village-builder game, stylized low-poly rendering with soft daylight from the top-left: a small ' +
      'medieval smelting furnace seen straight from the front, left-right symmetric. Squat dome of chunky grey-brown stone blocks with dark iron ' +
      'bands and a short stone chimney on top, one large arched opening in the centre that is dark, cold and empty, and under it a short stone ' +
      'spout leading to an empty rectangular iron casting mould at the bottom centre. No fire, no glow, no smoke. No character, no tools. ' +
      'Centered, the furnace fills about 90% of the square. Fully transparent background: no ground, no shadow, no text, no border, no frame.',
  },
  'furnace-on': {
    kind: 'sprite', ref: 'furnace-off',
    prompt: 'Keep the furnace of the reference image exactly as it is: same stones, same iron bands, same chimney, same mould, same size, same ' +
      'position in the frame, same camera. Only light it: a bright orange and yellow fire burns inside the arched opening over glowing coals, ' +
      'a thin stream of glowing molten orange metal runs down the spout, the casting mould is filled with glowing molten metal, and a warm ' +
      'orange light falls on the stones around the opening. No smoke. Fully transparent background: no ground, no shadow, no text, no border, no frame.',
  },
  // #182 (demande du propriétaire du 25/12/2026 + politique #154) : atelier d'artisanat niveau 1 (emprise 2×2) et une clé par coffre de la mine.
  'leather-1': {   // #213 : Maroquinerie
    kind: 'building', ref: 'incubator-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
      'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same materials and scale logic). ' +
      'Do NOT copy the incubator: create a different building, a small level-1 bag maker and leather craft workshop for a cozy ' +
      'village-builder game, compact, whose footprint reads as a square that fits a square grid of 2 by 2 tiles. Exactly the same ' +
      'viewing direction as the reference: perfectly frontal, front side parallel to the bottom edge, left-right symmetric framing, no ' +
      'three-quarter or isometric rotation. Warm timber walls on a low stone base, a wide russet-brown wooden shingle roof with one big ' +
      'decorative satchel sign mounted on its front gable, an open front (bottom) side under the roof showing a sturdy workbench with ' +
      'a half-finished small shoulder bag, a spool of thick thread, bundles of dried reeds, and two finished bags hanging on pegs. No ' +
      'key, no forge fire, no anvil, no cauldron, no egg, no animal, no skin with a head. Centered, the building fills about 90% of the ' +
      'square. Fully transparent background: no ground, no grass, no terrain, no cast shadow on the ground, no smoke, no text, no ' +
      'icon, no emoji, no border, no frame.',
  },
  'crafting-1': {
    kind: 'building', ref: 'incubator-1',
    prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
      'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same materials and scale logic). ' +
      'Do NOT copy the incubator: create a different building, a small level-1 locksmith and craft workshop for a cozy village-builder ' +
      'game, compact, whose footprint reads as a square that fits a square grid of 2 by 2 tiles. Exactly the same viewing direction as ' +
      'the reference: perfectly frontal, front side parallel to the bottom edge, left-right symmetric framing, no three-quarter or ' +
      'isometric rotation. Warm timber walls on a low stone base, a wide golden-ochre wooden shingle roof with one big decorative iron key ' +
      'mounted on its front gable, an open front (bottom) side under the roof showing a sturdy workbench with a small vice, a hammer, ' +
      'files and three hanging keys. No forge fire, no anvil, no cauldron, no egg. Centered, the building fills about 90% of the ' +
      'square. Fully transparent background: no ground, no grass, no terrain, no cast shadow on the ground, no smoke, no text, no ' +
      'icon, no emoji, no border, no frame.',
  },
  'key-commun': {
    kind: 'sprite',
    prompt: 'Original game asset, stylized low-poly rendering with soft daylight from the top-left: one single medieval treasure-chest key seen flat ' +
      'from the front, standing perfectly upright, bow (handle) at the top, long shaft, bit (teeth) at the bottom right. ' +
      'A humble simple key of plain grey wrought iron: one plain round ring as bow, thin collar, two square teeth, a small rust-brown leather cord tied to the ring. ' +
      'Chunky, thick, instantly readable silhouette even at 40 pixels. Centered, the key fills about 90% of the height. Fully transparent ' +
      'background, no shadow, no text, no letters, no border, no frame.',
  },
  'key-rare': {
    kind: 'sprite', ref: 'key-commun',
    prompt: 'Original game asset, stylized low-poly rendering with soft daylight from the top-left: one single medieval treasure-chest key seen flat ' +
      'from the front, standing perfectly upright, bow (handle) at the top, long shaft, bit (teeth) at the bottom right. ' +
      'Same rendering and same framing as the reference image, but a clearly different, finer key: warm polished bronze and iron, a bow shaped like a three-leaf clover with a carved oak wood inlay, two collars, three teeth. No cord. ' +
      'Chunky, thick, instantly readable silhouette even at 40 pixels. Centered, the key fills about 90% of the height. Fully transparent ' +
      'background, no shadow, no text, no letters, no border, no frame.',
  },
  'key-epique': {
    kind: 'sprite', ref: 'key-commun',
    prompt: 'Original game asset, stylized low-poly rendering with soft daylight from the top-left: one single medieval treasure-chest key seen flat ' +
      'from the front, standing perfectly upright, bow (handle) at the top, long shaft, bit (teeth) at the bottom right. ' +
      'Same rendering and same framing as the reference image, but a clearly different, prestigious key: dark blue steel with bright gold edges, a large crown-shaped bow holding one glowing violet diamond-shaped gem, twisted shaft, four complex teeth. No cord. ' +
      'Chunky, thick, instantly readable silhouette even at 40 pixels. Centered, the key fills about 90% of the height. Fully transparent ' +
      'background, no shadow, no text, no letters, no border, no frame.',
  },
};

// #183 (demande du propriétaire du 25/12/2026 + politique #154) : Sanctuaire de lithomancie (emprise 2×2), cercle d'incantation éteint / actif
// (même cadre) et une pierre d'affinité par matériau du catalogue, toutes sur le même médaillon pour rester une seule famille d'objets.
const AFFINITY = {
  pierre: 'plain light grey rough fieldstone with small chips',
  gres: 'warm sandy beige sandstone with soft horizontal layers',
  charbon: 'matte jet-black coal with sharp facets and tiny ember-orange cracks',
  minerai_fer: 'grey-brown iron ore with rusty orange-red metallic veins',
  granite: 'speckled pink, grey and black granite',
  quartz: 'cluster of milky white translucent quartz crystal points',
  obsidienne: 'glossy black volcanic glass with purple-blue reflections and curved sharp fractures',
  minerai_or: 'dark rock full of bright yellow gold nuggets',
  minerai_argent: 'blue-grey rock full of shiny polished silver veins',
  minerai_platine: 'very pale, almost white mirror-like platinum metal with crisp cube facets',
  rubis: 'deep red faceted ruby, large single gem',
  saphir: 'deep royal blue faceted sapphire, large single gem',
  amethyste: 'cluster of violet amethyst crystal points',
  emeraude: 'rich green rectangular step-cut emerald, large single gem',
  diamant: 'brilliant-cut colourless diamond with icy pale-blue sparkles, large single gem',
  fer_meteorique: 'dark steel-grey meteoric iron with a criss-cross Widmanstatten line pattern and small melted craters',
  cristal_ancien: 'turquoise and pink iridescent ancient crystal, spiral-shaped, glowing from inside',
};
const AFFINITY_BASE = 'Original game asset, stylized low-poly rendering with soft daylight from the top-left: one single magic "affinity stone" ' +
  'talisman seen flat from the front: an upright egg-shaped stone held by a slim open bronze ring band with four small claws and a small ' +
  'pointed tip at the bottom, one simple softly glowing pale-cyan spiral engraved on the metal claw at the top. ';
const AFFINITY_END = ' Chunky, instantly readable silhouette even at 40 pixels. Centered, the talisman fills about 90% of the height. Fully ' +
  'transparent background, no shadow, no text, no letters, no border, no frame.';
for (const [m, look] of Object.entries(AFFINITY)) {
  PROMPTS[`affinity-${m}`] = { kind: 'sprite', ...(m === 'pierre' ? {} : { ref: 'affinity-pierre' }),
    prompt: m === 'pierre' ? `${AFFINITY_BASE}The stone itself is made of ${look}.${AFFINITY_END}`
      : 'Keep exactly the same talisman as the reference image: same bronze ring band, same four claws, same pointed tip, same glowing spiral, same size, ' +
        `same framing, same light. Only replace the grey stone held in the middle by this material: ${look}. The material colour and texture must be ` +
        `obvious at first glance.${AFFINITY_END}` };
}
PROMPTS['sanctuary-1'] = {
  kind: 'building', ref: 'incubator-1',
  prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
    'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same materials and scale logic). ' +
    'Do NOT copy the incubator: create a different building, a small level-1 sanctuary of a stone mage for a cozy village-builder ' +
    'game, compact, whose footprint reads as a square that fits a square grid of 2 by 2 tiles. Exactly the same viewing direction as ' +
    'the reference: perfectly frontal, front side parallel to the bottom edge, left-right symmetric framing, no three-quarter or ' +
    'isometric rotation. A round pale-stone shrine with a slate-blue conical roof topped by a floating cyan crystal, four small standing stones ' +
    'with softly glowing cyan spiral engravings at its corners, an open arched front (bottom) side showing a round stone altar with three ' +
    'coloured pebbles on it. No forge fire, no cauldron, no potion, no egg, no key. Centered, the building fills about 90% of the ' +
    'square. Fully transparent background: no ground, no grass, no terrain, no cast shadow on the ground, no smoke, no text, no ' +
    'icon, no emoji, no border, no frame.',
};
// #214 (GO du propriétaire du 27/12/2026 + politique #154) : Camp d'entraînement niveau 1 (emprise 2×2).
PROMPTS['training-1'] = {
  kind: 'building', ref: 'incubator-1',
  prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
    'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same materials and scale logic). ' +
    'Do NOT copy the incubator: create a different building, a small level-1 training camp for friendly pet creatures in a cozy ' +
    'village-builder game, compact, whose footprint reads as a square that fits a square grid of 2 by 2 tiles. Exactly the same ' +
    'viewing direction as the reference: perfectly frontal, front side parallel to the bottom edge, left-right symmetric framing, no ' +
    'three-quarter or isometric rotation. A square packed-sand training yard on a low stone base, enclosed by a sturdy timber fence with an ' +
    'open gate at the front (bottom) side; at the back a small open timber shelter with a teal-green canvas roof; inside the yard a round ' +
    'straw target with red and white rings, a low wooden jumping hurdle, a balance beam and a stuffed sack hanging from a post; two small ' +
    'teal pennants on the front posts. No weapon, no arrow, no sword, no person, no animal, no fire, no egg. Centered, the building fills about 90% of the ' +
    'square. Fully transparent background: no ground outside the fence, no grass, no terrain, no cast shadow on the ground, no smoke, no text, no ' +
    'icon, no emoji, no border, no frame.',
};
// #227 (GO du propriétaire du 28/12/2026 + politique #154) : Ferme niveau 1 (emprise 2×2).
PROMPTS['farm-1'] = {
  kind: 'building', ref: 'incubator-1',
  prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
    'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same materials and scale logic). ' +
    'Do NOT copy the incubator: create a different building, a small level-1 farmhouse and seed barn for a cozy village-builder game, compact, ' +
    'whose footprint reads as a square that fits a square grid of 2 by 2 tiles. Exactly the same viewing direction as the reference: perfectly ' +
    'frontal, front side parallel to the bottom edge, left-right symmetric framing, no three-quarter or isometric rotation. A little barn with ' +
    'warm red-ochre timber walls, cream wooden trim and a rounded golden thatched roof with a small wooden dormer, on a low pale-stone base; the ' +
    'wide front (bottom) double door stands open on wooden shelves full of seed jars and cloth seed sacks with a few golden grains; on the left a ' +
    'round wicker basket of green sprouts, on the right a small stack of two golden straw bales with a wooden rake leaning on it. ' +
    'No crop field, no tilled soil, no well, no animal, no person, no windmill, no egg, no fire. Centered, the building fills about 90% of the ' +
    'square. Fully transparent background: no ground, no grass, no terrain, no cast shadow on the ground, no smoke, no text, no icon, no ' +
    'emoji, no border, no frame.',
};
// #238 (GO du propriétaire du 29/12/2026 + politique #154) : Citerne niveau 1 (emprise 2×2), dans la famille du puits.
PROMPTS['cistern-1'] = {
  kind: 'building', ref: 'well-1',
  prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
    'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same stone, timber and scale logic). ' +
    'Do NOT copy the well: create a different building of the same family, a small level-1 water cistern (storage tank) for a cozy village-builder ' +
    'game, compact, whose footprint reads as a square that fits a square grid of 2 by 2 tiles. Exactly the same viewing direction as the reference: ' +
    'perfectly frontal, left-right symmetric framing, no three-quarter or isometric rotation. One big, wide, stout round barrel-shaped tank made of thick ' +
    'warm timber staves held by two broad dark iron hoops, standing on a low square grey-stone plinth. It is CLOSED on top by a flat round wooden plank lid ' +
    'with a small iron-hinged hatch and a ring handle, so no water is visible. On the front, near the bottom, one small brass tap; four short stone corner ' +
    'posts around the plinth. No roof, no rope, no winch, no bucket, no open water, no puddle, no gauge, no pipe network, no wheel, no egg, no person. ' +
    'Centered, the cistern fills about 90% of the square. Fully transparent background: no ground, no grass, no terrain, no cast shadow on the ground, ' +
    'no text, no icon, no emoji, no border, no frame.',
};
// #239 (GO du propriétaire du 29/12/2026 + politique #154) : composteur niveau 1 (emprise 2×1, objet large et bas) et icône de l'engrais.
PROMPTS['compost-1'] = {
  kind: 'building', ref: 'well-1',
  prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same high ' +
    'top-down camera at about 65 degrees, orthographic, same soft daylight from the top-left, same timber and scale logic). ' +
    'Do NOT copy the well: create a different object of the same family, a small garden COMPOST BIN for a cozy village-builder game. ' +
    'Its footprint is a wide low rectangle exactly TWICE AS WIDE AS DEEP (2 by 1 tiles): the whole object is about twice as wide as it is tall in the ' +
    'image. Exactly the same viewing direction as the reference: perfectly frontal, long side parallel to the bottom edge, no three-quarter or isometric ' +
    'rotation. Two open wooden crates side by side sharing a middle wall, made of thick warm horizontal timber slats with visible gaps and sturdy corner ' +
    'posts: the left crate is filled with fresh green leaves, herbs, straw and a few red berries; the right crate is filled with rich dark brown crumbly ' +
    'compost with two tiny green sprouts, and a small wooden-handled shovel stands in it. No roof, no lid, no water, no animal, no worm, no flies, no smoke, ' +
    'no person. Centered, the object spans about 92% of the image width. Fully transparent background: no ground, no grass, no terrain, no cast shadow on the ' +
    'ground, no text, no icon, no emoji, no border, no frame.',
};
PROMPTS['fertilizer'] = {
  kind: 'building', ref: 'well-1',
  prompt: 'Original game inventory icon in the same stylized low-poly rendering, same warm materials and same soft daylight from the top-left as the reference ' +
    'image. Do NOT copy the well. One single object: a small plump open burlap sack, light tan, tied with a green cord around its folded rim, brimming with ' +
    'rich dark brown crumbly fertilizer, one bright green two-leaf sprout growing out of the top. Seen from the front, slightly from above. Centered, large, ' +
    'fills about 88% of the square, crisp clean silhouette readable at 32 pixels. Fully transparent background: no ground, no cast shadow, no text, no letters, ' +
    'no label, no border, no frame, no watermark.',
};
// #203 (demande du propriétaire du 27/12/2026 + politique #154) : Fonderie niveau 1 (emprise 2×2), autour du fourneau de la Fonte (#181).
PROMPTS['foundry-1'] = {
  kind: 'building', ref: 'furnace-on',
  prompt: 'Original game asset in the exact same style as the reference image (same stylized low-poly rendering, same stones, same dark iron bands, same ' +
    'soft daylight from the top-left). Create a small level-1 foundry BUILDING for a cozy village-builder game, compact, whose footprint reads as a ' +
    'square that fits a square grid of 2 by 2 tiles. High top-down camera at about 65 degrees, orthographic, perfectly frontal, front side parallel to the ' +
    'bottom edge, left-right symmetric framing, no three-quarter or isometric rotation. The furnace of the reference stands inside the building and is ' +
    'clearly visible through a wide open front (bottom) side, with its glowing fire and molten metal pouring into the casting mould. Around it: thick ' +
    'pale-stone walls, a dark slate-grey tiled roof with copper-orange ridge trim, one short fat stone chimney at the back, a neat stack of three shiny ' +
    'metal ingots on the left and a small wooden crate of rusty iron ore on the right. No anvil, no hammer, no sword, no key, no egg. Centered, the ' +
    'building fills about 90% of the square. Fully transparent background: no ground, no grass, no cast shadow on the ground, no smoke, no text, no ' +
    'icon, no emoji, no border, no frame.',
};
// #241 (demande du propriétaire du 29/12/2026 + politique #154) : verger. Même cadre pour tous les états d'une parcelle ; les états adultes partent du végétal chargé de fruits.
const orchardPrompt = what => 'Keep the garden plot of the reference image exactly as it is: same square bed, same border, same size, same position in the frame, same ' +
  'camera, same light, same stylized low-poly rendering. ' + what + ' One single plant only, centered on the plot, fully inside the image. ' + CROP_END;
PROMPTS['orchard-ready'] = {
  kind: 'building', ref: 'crop-sown',
  prompt: 'Original game asset in the exact same style, camera, light, size and position as the reference image: one square garden plot for a cozy village-builder game, ' +
    'seen from the same high top-down angle. Different content: NO furrows and NO seeds. The square is a flat bed of smooth raked rich brown soil with a thin neat border of ' +
    'small rounded pale stones all around, and in the exact centre one single round planting hole with a low ring of loose dark earth around it, plus one short plain wooden stake ' +
    'standing next to the hole. No plant, no fruit, no tree. ' + CROP_END };
PROMPTS['orchard-eclatier-ripe'] = { kind: 'building', ref: 'orchard-ready', prompt: orchardPrompt('The hole is filled with earth and one single magical fruit TREE grows from the centre: a ' +
  'sturdy visible twisted pale silver-grey trunk with three branches, a wide layered crown of small slender deep teal-green leaves, loaded with about ten large hanging translucent honey-amber teardrop-shaped ' +
  'fruits that glow softly from inside. Clearly a tall tree with a visible trunk, about as high as the plot is wide. Not an apple tree, not an orange tree, no round red or orange fruit.') };
PROMPTS['orchard-nebelis-ripe'] = { kind: 'building', ref: 'orchard-ready', prompt: orchardPrompt('The hole is filled with earth and one single magical berry BUSH grows from the centre: a low, wide, ' +
  'dome-shaped bush without any trunk, curled dusky violet-blue leaves with silvery edges, covered with many clusters of large milky pearl-white luminous round berries with a faint cool glow. Clearly a low bush, ' +
  'half as high as it is wide. Not a blueberry, not a raspberry.') };
PROMPTS['orchard-eclatier-grow'] = { kind: 'building', ref: 'orchard-ready', prompt: orchardPrompt('The hole is filled with earth and one single very young magical tree sapling grows from the centre, tied to the wooden ' +
  'stake: one thin pale silver-grey stem with about eight small slender deep teal-green leaves. No fruit at all, most of the soil clearly visible around it.') };
PROMPTS['orchard-nebelis-grow'] = { kind: 'building', ref: 'orchard-ready', prompt: orchardPrompt('The hole is filled with earth and one single very young magical bush grows from the centre: a small tuft of three short stems ' +
  'with curled dusky violet-blue leaves with silvery edges. No berries at all, most of the soil clearly visible around it.') };
for (const [id, fruit] of [['eclatier', 'hanging amber fruits'], ['nebelis', 'pearl-white berries']]) PROMPTS[`orchard-${id}-adult`] = { kind: 'building', ref: `orchard-${id}-ripe`,
  prompt: `Keep exactly the same image: same plot, same plant, same trunk or stems, same leaves, same shape, same size, same position, same camera, same light. Only remove ALL the ${fruit}: ` +
    'where they were there are only leaves. No fruit, no berry, no flower, no glow anywhere. ' + CROP_END };
PROMPTS['ritual-off'] = {
  kind: 'sprite',
  prompt: 'Original game asset, stylized low-poly rendering for a cozy mobile village-builder game, frontal view slightly from above: a friendly old ' +
    'stone mage (a lithomancer) with a long grey beard, a deep-blue hooded robe with bronze trim and a wooden staff topped by a raw crystal, standing calmly behind ' +
    'a low round stone altar. The altar top is empty and in the open centre, its rim is engraved with a ring of spirals, all dark and unlit; a few raw stones lie ' +
    'at the foot of the altar. Calm, resting pose, eyes closed. Everything fits inside the square with a small margin, left-right balanced. Fully ' +
    'transparent background: no room, no wall, no ground shadow, no text, no letters, no border, no frame.',
};
PROMPTS['ritual-on'] = {
  kind: 'sprite', ref: 'ritual-off',
  prompt: 'Keep exactly the same scene as the reference image: same stone mage, same robe, same altar, same stones, same size, same position in the frame, ' +
    'same camera. Only the ritual is now active: the mage has open eyes and raises both arms, the ring of spirals on the altar rim glows bright cyan, small rock ' +
    'fragments float and swirl in a soft cyan-gold light above the altar, the staff crystal shines. Soft light, no harsh flash. Fully transparent ' +
    'background: no room, no wall, no ground shadow, no text, no letters, no border, no frame.',
};

// #263 : magie du mineur — atelier, mana et fragment de grimoire
PROMPTS['arcane-1'] = {
  kind: 'building', ref: 'cistern-1',
  prompt: 'Original game asset in the exact same style, camera angle, light and rendering as the reference image, but a completely different building: a small cozy ' +
    'miner\'s arcane workshop for a village-builder game. A squat round hut of rough grey stone with sturdy dark timber beams and a pointed roof of deep violet slate, a warm lit ' +
    'round window, an open wooden lean-to on the side sheltering a stone basin filled with softly glowing violet-blue liquid, one glowing amethyst crystal set on top of the roof, and a ' +
    'plain miner\'s pickaxe leaning against the wall. No spiral, no rune, no letters, no text, no person, no barrel. Whole building visible and centred with a small margin. ' +
    'Fully transparent background, no ground tile, no shadow on the ground, no border.' };
PROMPTS['mana'] = {
  kind: 'sprite',
  prompt: 'Original game icon, stylized low-poly hand-painted rendering for a cozy mobile mining game: one small stout round glass vial with a cork stopper and a thin bronze collar, ' +
    'filled with luminous violet-blue liquid energy with a few tiny bright sparks inside. Bold readable silhouette at 24 pixels, high contrast, fills the frame with a small margin, centred. ' +
    'No text, no letters, no label, no skull. Fully transparent background, no shadow, no border.' };
PROMPTS['grimoire-fragment'] = {
  kind: 'sprite',
  prompt: 'Original game asset, stylized low-poly hand-painted rendering for a cozy mobile mining game: one torn piece of an ancient parchment page half stuck in a broken chunk of dark ' +
    'grey rock, with a single simple zigzag lightning-shaped symbol made of exactly three straight strokes glowing violet-blue on the parchment. Warm brown parchment, burnt torn edges, small stone chips. ' +
    'No other symbol, no text, no letters, no hand. Centred with a small margin. Fully transparent background, no ground shadow, no border.' };

// #279 (GO du propriétaire du 30/12/2026 + politique #154) : Pharmacie 2×2, trois remèdes, et UNE planche 3×3 pour les neuf climats (découpée par process-assets.js --pharmacy)
PROMPTS['pharmacy-1'] = {
  kind: 'building', ref: 'cistern-1',
  prompt: 'Original game asset in the exact same style, camera angle, light and rendering as the reference image, but a completely different building: a small cozy village ' +
    'herbalist PHARMACY for a village-builder game where cute creatures are cared for. A compact square cottage with cream plaster walls, sturdy warm timber beams, a soft teal-green shingle ' +
    'roof, bundles of drying herbs hanging under the eaves, a wide open wooden counter window showing small coloured jars and bottles, a wooden mortar and pestle on the counter, two ' +
    'clay pots of healing plants by the door, and a round wooden shop sign carved with one simple green leaf. No red cross, no snake, no letters, no text, no person, no animal, no barrel. ' +
    'Whole building visible and centred with a small margin. Fully transparent background, no ground tile, no shadow on the ground, no border.' };
const remedy = what => ({ kind: 'sprite', prompt: 'Original game icon, stylized low-poly hand-painted rendering for a cozy mobile village and mining game: ' + what + ' Bold readable silhouette at ' +
  '32 pixels, high contrast, fills the frame with a small margin, centred. No text, no letters, no label, no cross, no skull, no needle. Fully transparent background, no shadow, no border.' });
PROMPTS['remedy-balm'] = remedy('one low round open tin of smooth balm, the balm itself swirled half warm orange and half cool icy blue, a small mint leaf resting on top, warm bronze tin.');
PROMPTS['remedy-syrup'] = remedy('one tall slender glass bottle with a cork stopper, filled with clear fresh green-teal syrup, three bright dew drops on the glass and a thin reed tied around its neck with twine.');
PROMPTS['remedy-ointment'] = remedy('one squat rough clay jar filled to the brim with thick ochre and grey mineral clay ointment, a tiny wooden spatula stuck in it, two small polished pebbles in front.');
PROMPTS['climates'] = {
  kind: 'sprite',
  prompt: 'A sprite sheet of exactly NINE separate small weather icons for a cozy underground fantasy mining game, arranged in a perfectly regular 3 by 3 grid on a fully transparent background, all the ' +
    'same size, each one centred in its own cell and well separated from its neighbours by wide empty transparent gaps, nothing crossing from one cell to another. Same stylized low-poly hand-painted ' +
    'rendering, bold readable silhouettes at 32 pixels, high contrast, no outline frame. In reading order: ' +
    'row 1: (1) a glowing orange-red molten core radiating heat waves, (2) a cluster of pale blue ice stalactites with frost sparkles, (3) a grey ash cloud with falling ash flakes and a few embers; ' +
    'row 2: (4) a cracked dry ochre rock with one last small water drop above it, (5) a rising brown-teal muddy underground wave, (6) a swirling sickly yellow-green corrosive mist; ' +
    'row 3: (7) a still dark navy bubble-like sphere of calm air with three faint horizontal lines, (8) a violet fog cloud crossed by two yellow electric arcs, (9) a split grey rock slab with vibration ' +
    'waves on both sides. No text, no numbers, no letters, no grid lines, no border, no background.' };

// #281 (GO du propriétaire du 31/12/2026 + politique #154) : Scierie 2×1 (large et basse) et carriole de récolte portée par un Digling
PROMPTS['sawmill-1'] = {
  kind: 'building', ref: 'compost-1',
  prompt: 'Original game asset in the exact same style, high top-down frontal camera, light and rendering as the reference image, but a completely different building (do NOT copy the compost bin): a small, wide and LOW open-air village ' +
    'SAWMILL, clearly wider than tall (about twice as wide as high). A long sturdy timber workbench under a simple slanted plank roof carried by four posts, a big round steel saw blade standing ' +
    'in the middle of the bench, half cutting a thick brown log; on the left a neat pile of round logs with visible growth rings, on the right a tidy stack of freshly cut golden planks, a little ' +
    'heap of sawdust under the bench. Perfectly frontal, long side parallel to the bottom edge, no isometric rotation, spanning about 92% of the image width. Warm honey wood tones, muted moss-green roof edge. No door, no wall in front, no barrel, no water, no person, no animal, no letters, no text. ' +
    'Whole building visible and centred with a small margin. Fully transparent background, no ground tile, no shadow on the ground, no border.' };
PROMPTS['harvest-cart'] = {
  kind: 'sprite',
  prompt: 'Original game icon, stylized low-poly hand-painted rendering for a cozy mobile village and mining game: one small sturdy wooden two-wheeled HARVEST CART seen in three-quarter view, ' +
    'golden plank sides, two big chunky wooden wheels with dark iron rims, a short front shaft with a soft leather harness strap, loaded with a few logs, two grey stones and a bunch of leafy ' +
    'greens on top. Bold readable silhouette at 32 pixels, high contrast, fills the frame with a small margin, centred. No animal, no person, no text, no letters. Fully transparent background, no ' +
    'shadow, no border.' };

// #284 (GO du propriétaire du 31/12/2026 + politique #154) : nappe de nuages autour de la forêt, texture répétable (public/js/villageMist.js)
PROMPTS['terrain-mist'] = {
  kind: 'terrain',
  prompt: 'Seamless tileable texture: a calm unbroken SEA OF CLOUDS covering an unexplored land, seen from directly above in a cozy mobile village-builder game. Many soft, rounded, overlapping cumulus puffs ' +
    'packed side by side, of varied sizes, clearly FLUFFY CLOUDS and not water, not waves, not smoke, not snow, not rocks. Stylized hand-painted, softly faceted painterly rendering, very soft edges. ' +
    'Muted, slightly dark and desaturated palette that stays quiet behind a dark green forest: grey-green shadows (roughly #6f877f), sage mist mid-tones (roughly #93a89d), warm cream highlights only on the upper-left ' +
    'of the puffs (roughly #c9cdb8). Low contrast. No holes, no ground visible, no sky, no blue. ' + TERRAIN_COMMON };

// #287 (GO du propriétaire du 31/12/2026 + politique #154) : lingots d'or, d'argent et de platine (même cadre que le fer), Atelier de mécanique 2×1 et ses trois pièces
const ingotPrompt = what => 'Keep exactly the same ingot as the reference image: same shape, same size, same position, same camera, same stylized low-poly rendering, same soft daylight from the top-left. Change ONLY the metal: ' + what +
  ' Clearly refined metal, not raw ore, not a coin. Fully transparent background, no shadow, no text, no letters, no border, no frame.';
PROMPTS['ingot-gold'] = { kind: 'sprite', ref: 'ingot-iron', prompt: ingotPrompt('rich warm yellow GOLD with deep amber shadows and bright golden highlights.') };
PROMPTS['ingot-silver'] = { kind: 'sprite', ref: 'ingot-iron', prompt: ingotPrompt('very bright polished SILVER, almost white, neutral with soft pale-grey shadows and mirror-like white highlights, clearly lighter and shinier than iron.') };
PROMPTS['ingot-platinum'] = { kind: 'sprite', ref: 'ingot-iron', prompt: ingotPrompt('precious PLATINUM with a distinct pale icy teal-cyan tint, deep blue-green shadows and crisp white highlights, clearly different from grey iron and from white silver.') };
PROMPTS['mechanics-1'] = {
  kind: 'building', ref: 'sawmill-1',
  prompt: 'Original game asset in the exact same style, high top-down frontal camera, light and rendering as the reference image, but a completely different building (do NOT copy the sawmill, no saw, no logs, no planks pile): a small, wide and LOW village ' +
    'MECHANICS WORKSHOP, clearly wider than tall (about twice as wide as high). A sturdy workbench under a simple slanted slate-blue roof with copper trim carried by four timber posts; on top of the roof ridge one big brass gear wheel as a sign; on the ' +
    'bench a small iron vice, two interlocking brass gears and a coiled steel spring; on the left a rack of straight polished metal rods, on the right an open wooden crate full of small cogs. Perfectly frontal, long side parallel to the bottom edge, no isometric ' +
    'rotation, spanning about 92% of the image width. No furnace, no fire, no anvil, no wall in front, no person, no animal, no letters, no text. Whole building visible and centred with a small margin. Fully transparent background, no ground tile, no shadow on the ground, no border.' };
const partPrompt = what => 'Original game icon, stylized low-poly hand-painted rendering for a cozy mobile village and mining game, soft daylight from the top-left: ' + what + ' One single object, bold readable silhouette at 32 pixels, high contrast, fills the frame ' +
  'with a small margin, centred. No other object, no hand, no person, no text, no letters. Fully transparent background, no shadow, no border.';
PROMPTS['part-gear'] = { kind: 'sprite', prompt: partPrompt('one chunky toothed GEAR WHEEL seen almost from the front, eight thick rounded teeth, brushed steel body with a warm golden ring and golden hub, a round hole in the middle.') };
PROMPTS['part-spring'] = { kind: 'sprite', prompt: partPrompt('one thick helical COIL SPRING standing slightly tilted, five wide well separated turns of bright silvery steel wire, flat closed ends, strong light and dark contrast between front and back turns.') };
PROMPTS['part-axle'] = { kind: 'sprite', prompt: partPrompt('one short sturdy MECHANICAL AXLE lying diagonally from bottom-left to top-right: a thick polished cylindrical dark steel shaft with two raised pale icy-teal metal collars near its ends and a small square key at one tip.') };

// #295 : Autels des artisans. Un autel par métier, même famille (totem 1×1 sur socle de pierre) : bois ici ; plus tard braises, essences, engrenages.
PROMPTS['altar-wood-1'] = {
  kind: 'building', ref: 'sawmill-1',
  prompt: 'Original game asset in the exact same style, high top-down frontal camera, light and rendering as the reference image, but a completely different object (do NOT copy the sawmill, no roof, no bench, no log pile): a small ' +
    'woodcarver\'s ALTAR, one compact carved wooden TOTEM standing on a low square mossy grey-stone plinth, whose footprint is a single square grid tile. The totem is one thick upright tree trunk of warm honey wood; its big round top face shows bold concentric ' +
    'GROWTH RINGS glowing softly amber, like a magic target; below it a carved relief of a crossed axe and hand saw, and two short carved side wings shaped like leaves. A thin band of bright copper around the trunk, two small green sprouts growing from the bark, ' +
    'a few golden wood shavings on the plinth. Perfectly frontal, left-right symmetric, no isometric rotation, slightly taller than wide, bold readable silhouette at 32 pixels. No face, no skull, no religious symbol, no flame, no candle, no person, no animal, no letters, no text. ' +
    'Whole object visible and centred with a small margin. Fully transparent background, no ground tile, no grass, no shadow on the ground, no border.' };

// #296 (GO du propriétaire du 02/01/2027 + politique #154) : four à charbon de la Scierie, montré dans son écran et posé devant elle sur la carte
PROMPTS['charcoal-kiln'] = {
  kind: 'building', ref: 'sawmill-1',
  prompt: 'Original game asset in the exact same style, high top-down frontal camera, light and rendering as the reference image, but a completely different object (do NOT copy the sawmill, no roof, no saw, no posts, no planks): one small rustic CHARCOAL KILN. ' +
    'A squat rounded beehive dome of warm terracotta clay bricks with a few patches of green moss, a low ring of grey stones at its base, one short round clay chimney on the very top centre, and one arched front opening in the middle, glowing deep orange with embers inside. ' +
    'On the left of the opening two short brown logs with visible growth rings, on the right a small heap of shiny black charcoal lumps. Perfectly frontal, no isometric rotation, about as wide as tall, bold simple chunky shapes, very readable silhouette at 32 pixels, high contrast. ' +
    'No smoke, no flame outside, no person, no animal, no letters, no text. Whole object visible and centred with a small margin. Fully transparent background, no ground tile, no grass, no shadow on the ground, no border.' };
// #160 (GO du propriétaire du 02/01/2027 + politique #154) : niveau du joueur et trois premières compétences, montrés dans le Profil
const talentProp = what => 'Original game asset in the exact same style, light and rendering as the reference image, but a completely different object (do NOT copy the reference object): ' + what +
  ' Frontal view, bold simple chunky shapes, warm adventurous colours, high contrast, very readable silhouette at 32 pixels, about as wide as tall. No person, no face, no animal, no letters, no digits, no text. ' +
  'Whole object visible and centred with a small margin. Fully transparent background, no ground, no shadow on the ground, no border, no frame.';
PROMPTS['talent-level'] = { kind: 'building', ref: 'part-gear', prompt: talentProp('one round polished BRONZE MEDALLION with a thick rim, a bright golden five-pointed star in relief in the middle, two small crossed miner\'s picks behind the star, and a short red ribbon folded at the bottom.') };
PROMPTS['talent-mining'] = { kind: 'building', ref: 'part-gear', prompt: talentProp('one sturdy MINER\'S PICKAXE with a shiny steel head and a handle wrapped in brown leather, standing diagonally, with a small round leather water flask hanging from it by a strap.') };
PROMPTS['talent-craft'] = { kind: 'building', ref: 'part-gear', prompt: talentProp('one thick brown LEATHER WORK GLOVE with yellow stitching, firmly holding a small wooden-handled steel hammer upright, with two small golden wood shavings next to it. Empty glove, no arm.') };
PROMPTS['talent-magic'] = { kind: 'building', ref: 'part-gear', prompt: talentProp('one faceted bright blue CRYSTAL floating upright inside an open bronze ring, with two smooth ribbons of glowing blue energy spiralling from the ring into the crystal.') };
function lotEntries(){ return oa.readLedger(LOT_LEDGER); }

function latestSource(id) {
  if (!fs.existsSync(OUT_DIR)) return null;
  const f = fs.readdirSync(OUT_DIR).filter(n => n.startsWith(id + '-') && n.endsWith('.png')).sort().pop();
  return f ? path.join(OUT_DIR, f) : null;
}

async function main() {
  const id = process.argv[2];
  const dry = process.argv.includes('--dry-run');
  const spec = PROMPTS[id];
  if (!spec) { console.error(`asset inconnu : ${id} (connus : ${Object.keys(PROMPTS).join(', ')})`); process.exit(2); }
  const cfg = oa.loadConfig();
  const budget = oa.checkBudget(cfg, 1, lotEntries());
  let reference = null;
  if (spec.ref) {
    reference = latestSource(spec.ref);
    if (!reference) { console.error(`référence ${spec.ref} absente : générer d'abord ${spec.ref}`); process.exit(2); }
  }
  const req = oa.buildRequest(cfg, { prompt: spec.prompt, reference });
  if (spec.kind === 'terrain') {   // texture opaque (le client commun force la transparence)
    req.params.background = 'opaque';
    if (req.json) req.body = JSON.stringify({ ...JSON.parse(req.body), background: 'opaque' });
    else req.body.set('background', 'opaque');
  }
  console.log(`[village-149] ${id} : ${req.endpoint.split('/v1/')[1]}, modèle ${req.params.model}, qualité ${req.params.quality}, ` +
    `fond ${req.params.background}, référence ${reference ? path.basename(reference) : 'aucune'} — lot : ${budget.spent.toFixed(4)} USD / plafond ${cfg.budgetUsd} USD`);
  if (dry) { console.log('[village-149] --dry-run : aucun appel'); return; }
  const started = Date.now();
  const base = { at: new Date().toISOString(), source: 'village-149', target: `village:${id}`, model: req.params.model,
    endpoint: req.endpoint.split('/v1/')[1], params: { size: req.params.size, quality: req.params.quality, background: req.params.background, reference: reference ? path.basename(reference) : null } };
  let out;
  try {
    out = await oa.callImages(cfg, req);
  } catch (err) {
    const e = { ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - started };
    oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
    console.error(`[village-149] ÉCHEC : ${err.message}`);
    process.exit(1);
  }
  const cost = oa.costFromUsage(cfg, out.usage);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '');
  const file = path.join(OUT_DIR, `${id}-${stamp}.png`);
  fs.writeFileSync(file, out.png);
  const e = { ...base, ok: true, file: path.relative(ROOT, file), cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - started, usage: out.usage };
  oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
  const total = oa.spentUsd(lotEntries());
  console.log(`[village-149] OK → ${path.relative(ROOT, file)} — coût ${cost.cost_usd} USD (${cost.basis}) — total du lot ${total.toFixed(4)} USD`);
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });

module.exports = { PROMPTS, LOT_LEDGER };
