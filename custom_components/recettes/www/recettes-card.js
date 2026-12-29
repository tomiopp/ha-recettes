// recettes-card : page Repas de la tablette (liste minimale, fiche recette, mode cuisine), thème clair.
// Données : action recettes.lister (module « recettes »). Servie par le module sous /recettes_static/.
(() => {
const RC_VERSION = '0.8.1';
const SAISONS = { hiver: 'Hiver', printemps: 'Printemps', ete: 'Été', automne: 'Automne' };
const ORDRE_SAISONS = ['hiver', 'printemps', 'ete', 'automne'];
const POUR_SAISON = { hiver: "l'hiver", printemps: 'le printemps', ete: "l'été", automne: "l'automne" };
const SEUIL_FILTRES = 12; // en dessous, pas de filtre : la bibliothèque doit rester simple avec peu de recettes
const CLE_FILTRE = 'recettes-filtre';
// Saisons à la française : déc.-fév. hiver, mars-mai printemps, juin-août été, sept.-nov. automne.
const saisonDuMois = (m) => ['hiver', 'hiver', 'printemps', 'printemps', 'printemps', 'ete', 'ete', 'ete', 'automne', 'automne', 'automne', 'hiver'][m];
const cuisinesDe = (r) => [].concat(r.cuisine || []); // une liste ; une ancienne recette garde un simple texte
const sansAccent = (t) => String(t || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Quantités : seul le nombre en tête de ligne (entier, virgule, fraction, fourchette « 120 à 150 ») est multiplié.
// shortcut: « une pincée », « un oignon » et les nombres entre parenthèses restent tels quels ; les quantités des étapes aussi.
const NB = '(\\d+\\s*/\\s*\\d+|\\d+(?:[.,]\\d+)?)';
const EN_TETE = new RegExp(`^${NB}(?:(\\s+à\\s+|\\s*[-–]\\s*)${NB})?`);
const nombre = (s) => { const f = s.split('/'); return f.length > 1 ? +f[0] / +f[1] : parseFloat(s.replace(',', '.')); };
const quantite = (v) => String(v >= 100 ? Math.round(v / 5) * 5 : v >= 10 ? Math.round(v) : Math.max(1, Math.round(v * 4)) / 4).replace('.', ',');
function echelle(texte, f) {
  const m = f !== 1 && EN_TETE.exec(texte); if (!m) return texte;
  return [m[1], m[3]].filter(Boolean).map((s) => quantite(nombre(s) * f)).join(m[2] || '') + texte.slice(m[0].length);
}
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const TYPES = { 'petit-dejeuner': 'Petit-déjeuner', entree: 'Entrée', plat: 'Plat', 'pizza & tarte': 'Pizza & tarte', viande: 'Viande', poisson: 'Poisson', soupe: 'Soupe', 'grande salade': 'Grande salade', accompagnement: 'Accompagnement', sauce: 'Sauce', dessert: 'Dessert' }; // étiquettes de la recette
// Visuels des filtres. Clés des cuisines et des personnes : en minuscules sans accents.
const ICONES_SAISON = { hiver: '❄️', printemps: '🌸', ete: '☀️', automne: '🍂' };
const ICONES_TYPE = { 'petit-dejeuner': '🥣', entree: '🥗', plat: '🍲', 'pizza & tarte': '🍕', viande: '🥩', poisson: '🐟', soupe: '🍜', 'grande salade': '🥬', accompagnement: '🍚', sauce: '🥫', dessert: '🍰' };
const ICONES_CUISINE = { francaise: '🇫🇷', italienne: '🇮🇹', espagnole: '🇪🇸', portugaise: '🇵🇹', grecque: '🇬🇷', indienne: '🇮🇳', chinoise: '🇨🇳', japonaise: '🇯🇵', coreenne: '🇰🇷', thai: '🇹🇭', thailandaise: '🇹🇭', vietnamienne: '🇻🇳', asiatique: '🥢', mexicaine: '🇲🇽', americaine: '🇺🇸', 'sud-americaine': '🌎',britannique: '🇬🇧', allemande: '🇩🇪', belge: '🇧🇪', suisse: '🇨🇭', marocaine: '🇲🇦', libanaise: '🇱🇧', orientale: '🧆', antillaise: '🌴', creole: '🌴' };
// La Réunion n'a pas d'émoji (🇷🇪 affiche le tricolore) : drapeau « Lö Mahavéli » (SVG fourni par Thomas), volcan et rayons.
ICONES_CUISINE['974'] = `<img src="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><path fill="#36f" d="M8,195.25 C178.83,110.03 349.03,140.83 521.26,167.28 C676.47,191.12 833.42,211.85 992,132.75 L992,804.75 C821.17,889.97 650.97,859.17 478.74,832.72 C323.53,808.88 166.58,788.15 8,867.25 L8,195.25"/><path fill="#f00" d="M500,500 C337.73,585.69 174.81,670.08 8,867.25 C178.83,782.03 349.03,812.83 521.26,839.28 C676.47,863.12 833.42,883.85 992,804.75 C829.5,774.88 667.53,640.34 500,500"/><path fill="#ff0" d="M8,506.05 L8,556.45 C178.66,462.57 348.69,484.52 520.73,502.14 C676.13,518.06 833.25,530.87 992,443.55 L992,493.95 C821.35,570.34 651.32,530.99 479.27,495.74 C323.89,463.9 166.75,434.99 8,506.05"/><path fill="#ff0" d="M500,500 C338.25,378.31 174.87,253.69 8,237.25 L8,195.25 C21.54,188.5 35.06,182.45 49,176.92 C197.9,229.09 346.49,361.86 500,500 M500,500 C648.8,412.18 798,325.44 951,151.08 C964.53,145.71 978.05,139.71 992,132.75 L992,174.75 C829.43,353.03 667.34,425.91 500,500"/><path fill="#ff0" d="M500,500 L475.4,160.2 L524.6,167.8 L500,500"/><path fill="#1A1A1A" opacity="0.2" d="M8,195.25 C178.83,110.03 349.03,140.83 521.26,167.28 C676.47,191.12 833.42,211.85 992,132.75 L992,804.75 C821.17,889.97 650.97,859.17 478.74,832.72 C323.53,808.88 166.58,788.15 8,867.25 L8,195.25 M39.25,214.64 L39.25,819.14 C345.81,690.88 650.43,915.18 960.75,785.36 L960.75,180.86 C654.19,309.12 349.57,84.82 39.25,214.64"/></svg>')}" class="drapeau" width="30" height="30" alt="">`;
// Avatars en relief : dégradés éclairés d'en haut à gauche. En image « data: » pour que leurs identifiants ne se mélangent pas.
const boule = (id, clair, moyen, fonce) => `<radialGradient id="${id}" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="${clair}"/><stop offset=".55" stop-color="${moyen}"/><stop offset="1" stop-color="${fonce}"/></radialGradient>`;
const yeux = (iris, h, cil) => [[25.5, -1], [38.5, 1]].map(([x, c]) => { // h : ouverture ; cil : trait de paupière
  const bord = `M${x - 3.3} ${31 - c * .2}q3.3 ${-h} 6.6 ${c * .4}`;
  return `<path d="${bord}q-3.3 ${h} -6.6 ${-c * .4}z" fill="#fff"/><circle cx="${x}" cy="31" r="${Math.min(1.7, h * .55)}" fill="${iris}"/><circle cx="${x + .6}" cy="30.5" r=".55" fill="#fff"/><path d="${bord}" fill="none" stroke="${cil}" stroke-width="1" stroke-linecap="round"/>`;
}).join('');
const visage = (defs, corps) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${boule('fond', '#ffffff', '#e6ecf4', '#c6d1df')}${defs}<clipPath id="rond"><circle cx="32" cy="32" r="32"/></clipPath></defs><g clip-path="url(#rond)"><circle cx="32" cy="32" r="32" fill="url(#fond)"/>${corps}</g></svg>`);
const AVATARS = {
  // casquette, blond très dégarni sur les côtés, sweat à capuche
  thomas: visage(boule('peau', '#ffe3cb', '#f2c29c', '#d4946a') + boule('haut', '#8fb0d4', '#54779f', '#2f4a6b') + boule('casq', '#ffffff', '#eef1f5', '#b9c3d1'),
    `<path d="M8 66c1-14 11-19 24-19s23 5 24 19z" fill="url(#haut)"/><path d="M21 49c2 8 20 8 22 0" fill="none" stroke="#2f4a6b" stroke-width="3" stroke-linecap="round"/><path d="M28 54v7M36 54v7" stroke="#e8eef6" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M27 40h10v9c-2 3-8 3-10 0z" fill="#d9a077"/>
    <ellipse cx="18.300" cy="33" rx="2.100" ry="3" fill="url(#peau)"/><ellipse cx="45.700" cy="33" rx="2.100" ry="3" fill="url(#peau)"/>
    <ellipse cx="32" cy="30" rx="14.5" ry="16" fill="url(#peau)"/>
    <path d="M18 24c-1.5 4-.8 9 .8 11 .5-3 1.200-7 2.700-10zM46 24c1.500 4 .8 9-.8 11-.5-3-1.200-7-2.700-10z" fill="#e2b552"/>
    <path d="M17.500 23C17 11 24 6 32 6s15 5 14.500 17c-9-3-20-3-29 0z" fill="url(#casq)" stroke="#9aa6b8" stroke-width=".6"/>
    <path d="M17 22.500c9-4 21-4 30 0 1 2.500-1 4-3 3.200-7-2.500-17-2.500-24 0-2 .8-4-.7-3-3.200z" fill="#e3e8ef" stroke="#8f9cb0" stroke-width=".6"/>
    <circle cx="32" cy="6.500" r="1.800" fill="#dfe4ec" stroke="#9aa6b8" stroke-width=".5"/><path d="M32 8v11" stroke="#b9c3d1" stroke-width=".8"/>
    <path d="M22.500 27.200q3-1.600 6-.2M35.500 27q3-1.400 6 .2" fill="none" stroke="#b9893c" stroke-width="1.300" stroke-linecap="round"/>
    ${yeux('#4f7fae', 2.8, '#9a7240')}
    <path d="M31.500 33.500q-2 3.500.8 4" fill="none" stroke="#c98660" stroke-width="1.200" stroke-linecap="round"/>
    <circle cx="22.500" cy="37" r="3" fill="#ee8d7d" opacity=".3"/><circle cx="41.500" cy="37" r="3" fill="#ee8d7d" opacity=".3"/>
    <path d="M27.500 40.500q4.500 3 9 0" fill="none" stroke="#a8604a" stroke-width="1.500" stroke-linecap="round"/>`),
  // brune aux cheveux longs, peau mate
  elodie: visage(boule('peau', '#e6b488', '#c68a5e', '#9d6641') + boule('haut', '#e58577', '#c4574b', '#8d352d') + boule('poil', '#4a4a55', '#1c1b21', '#08080a'),
    `<path d="M32 5C17 5 12 17 12 31c0 12-1 19-6 24 6 5 15 3 18-2h16c3 5 12 7 18 2-5-5-6-12-6-24C52 17 47 5 32 5z" fill="url(#poil)"/>
    <path d="M10 66c2-13 11-18 22-18s20 5 22 18z" fill="url(#haut)"/>
    <path d="M27 40h10v9c-2 4-8 4-10 0z" fill="#ab744d"/>
    <ellipse cx="32" cy="30" rx="13.500" ry="15.500" fill="url(#peau)"/>
    <path d="M18 29c-1-13 6-19 14-19s15 6 14 19c-6-1-12-6-14-11-3 5-8 9-14 11z" fill="url(#poil)"/>
    <path d="M20 17c3-6 9-8 14-7M45 36c.5 7 2 12 5 15M19 36c-.5 7-2 12-5 15" fill="none" stroke="#5d5d6e" stroke-width="1.200" stroke-linecap="round" opacity=".7"/>
    <path d="M22.500 27q3-1.800 6-.4M35.500 26.600q3-1.400 6 .4" fill="none" stroke="#17151a" stroke-width="1.100" stroke-linecap="round"/>
    ${yeux('#3b2314', 3.3, '#111014')}
    <path d="M31.500 33.500q-1.600 3 .9 3.600" fill="none" stroke="#98603c" stroke-width="1.100" stroke-linecap="round"/>
    <circle cx="23" cy="36.500" r="3" fill="#d2604f" opacity=".3"/><circle cx="41" cy="36.500" r="3" fill="#d2604f" opacity=".3"/>
    <path d="M26.500 39q3 .200 5.500 1 2.500-.800 5.500-1-1.500 4.500-5.500 4.500t-5.500-4.500z" fill="#a9443f"/>`),
  // chignon châtain, sourire doux, gilet vert sauge
  mamans: visage(boule('peau', '#ffe3cd', '#f1bf98', '#cf8f66') + boule('haut', '#a9dccd', '#58ab98', '#2f6f61') + boule('poil', '#b27a52', '#7c4c2b', '#4b2a15'),
    `<circle cx="32" cy="7.500" r="6.500" fill="url(#poil)"/>
    <ellipse cx="32" cy="27" rx="16.500" ry="19" fill="url(#poil)"/>
    <path d="M9 66c2-13 12-18 23-18s21 5 23 18z" fill="url(#haut)"/>
    <path d="M32 48v18" stroke="#2f6f61" stroke-width="1" opacity=".6"/><circle cx="28.500" cy="56" r="1" fill="#e9f6f1"/><circle cx="35.500" cy="56" r="1" fill="#e9f6f1"/>
    <path d="M24 49q8 9 16 0" fill="none" stroke="#f7d98a" stroke-width="1.200" stroke-linecap="round"/><circle cx="32" cy="54" r="1.700" fill="#f2b84b"/>
    <path d="M27 40h10v9c-2 3-8 3-10 0z" fill="#d89c74"/>
    <ellipse cx="32" cy="30.500" rx="13.500" ry="15.500" fill="url(#peau)"/>
    <circle cx="18.500" cy="36" r="1.300" fill="#f2b84b"/><circle cx="45.500" cy="36" r="1.300" fill="#f2b84b"/>
    <path d="M18.500 30c-.5-11 6-17 13.500-17s14 6 13.500 17c-5-1-11-5-13.500-10-3 5-8 9-13.500 10z" fill="url(#poil)"/>
    <path d="M22.500 27q3-1.800 6-.4M35.500 26.600q3-1.400 6 .4" fill="none" stroke="#5a3519" stroke-width="1.200" stroke-linecap="round"/>
    ${yeux('#6a4424', 3, '#3a2412')}
    <path d="M31.500 33.500q-1.600 3 .9 3.600" fill="none" stroke="#c98660" stroke-width="1.100" stroke-linecap="round"/>
    <circle cx="22.500" cy="37" r="3" fill="#ee8d7d" opacity=".35"/><circle cx="41.500" cy="37" r="3" fill="#ee8d7d" opacity=".35"/>
    <path d="M27 40q5 4.500 10 0" fill="none" stroke="#b0504a" stroke-width="1.500" stroke-linecap="round"/>`),
};
const TRIS = { az: ['A → Z', '🔤'], recent: ['Récentes', '🆕'], rapide: ['Plus rapides', '⚡'], oublie: ['Pas faites depuis longtemps', '🕰️', 'Oubliées'] }; // 3e : libellé court du bouton
const tempsTotal = (r) => (r.preparation_min || 0) + (r.cuisson_min || 0);
// Éléments qui s'éclairent sous le doigt.
const ECLAIRES = '.pastille:not(span), .pages button, .filtres button, .go, .fermer-m, .nav button, .onglets button, .retirer, .grille-creneaux button, .acc button, .acc-plus, .envoi, .question, .libre input, .m-champ, .parts button, .dock button, .min-carte button';
const CRENEAUX = { midi: [12, 0, 'Midi'], soir: [19, 30, 'Soir'] };
// Accompagnement : un évènement de plus dans la même case, description « acc » ou « acc recette:<id> parts:N ».
const AVEC_ACC = ['viande', 'poisson', 'soupe', 'pizza & tarte'], ACC_MAX = 2;
const ACC_SIMPLES = ['Riz', 'Pommes de terre', 'Pâtes', 'Semoule', 'Pain', 'Légumes verts', 'Salade'], ACC_SOUPE = ['Pain', 'Tartines', 'Fromage', 'Œuf'];
const typeDe = (r) => sansAccent((r && (r.tags || []).find((t) => Object.hasOwn(TYPES, sansAccent(t)))) || '');
// Clé de regroupement des courses : « échalotes » = « échalote », « gingembre frais » = « gingembre » (mais « crème fraîche » reste telle quelle).
// shortcut: pluriel = « s » ou « x » final retiré, sans dictionnaire ; une paire comme pâtes / pâté se confondrait.
const cle = (t) => { const w = sansAccent(t).split(/[^a-z0-9]+/).filter(Boolean);
  return w.filter((x, i) => !(/^(frais|fraiches?)$/.test(x) && !/^(creme|fromage|lait|pates?)$/.test(w[i - 1] || ''))).map((x) => (x.length > 3 && /[sx]$/.test(x) && !/ss$/.test(x) ? x.slice(0, -1) : x)).join(' '); };
const MAISON = ['sel', 'poivre', 'huile', "huile d'olive", 'sucre', 'farine', 'eau']; // « toujours à la maison » : décochés par défaut
// Rayons de « À acheter » : le premier qui reconnaît un mot (sans accent, pluriel toléré) gagne, d'où l'ordre : les produits transformés d'abord (« sauce soja » n'est pas une sauce de légumes), l'épicerie courante en dernier. Rien de reconnu : « Autres ».
// shortcut: liste de mots écrite à la main (vérifiée sur les 354 produits de décembre 2026), un produit nouveau et rare tombe dans « Autres » : allonger la liste au besoin.
const RAYONS_ORDRE = ['Légumes et herbes', 'Fruits', 'Viandes', 'Poissons', 'Produits laitiers', 'Épicerie', 'Autres'];
// Couleur de chaque rayon : fond (r,g,b, teinte système iOS) et texte assombri (contraste ≥ 4,5 sur le fond clair).
const RAYONS_COULEUR = { 'Légumes et herbes': ['52,199,89', '#1c7a38'], Fruits: ['255,149,0', '#a85d00'], Viandes: ['255,59,48', '#c1271c'], Poissons: ['0,122,255', '#0b5fcc'], 'Produits laitiers': ['255,204,0', '#8a6a00'], Épicerie: ['162,132,94', '#6f5334'], Autres: ['60,60,67', '#555b64'] };
const RAYONS = [
  ['Épicerie', 'bouillon|fonds? de|sauce|concentre|coulis|conserve|pelee|concassee|seche|sechee|deshydrate|poudre|fecule|compote|jus|farine|huile|vinaigre|graines|sel|poivre|sucre|eau|fumet|encre|lait de coco|lait concentre|creme de coco|noix de coco|beurre de cacahuete|puree de cacahuete|espelette|pate de|pate a|pate tikka'],
  ['Produits laitiers', 'lait|creme|beurre|fromage|yaourt|yogourt|cottage cheese|mozzarella|parmesan|pecorino|comte|gruyere|emmental|ricotta|mascarpone|feta|chevre|burrata|oeuf|cheddar|reblochon|raclette|boursin|skyr|gorgonzola|roquefort|camembert|brie|halloumi|paneer|beaufort|edam|provolone|stracciatella|mimolette|cantal|morbier|munster|maroilles|bleu'],
  ['Viandes', 'boeuf|veau|porc|poulet|dinde|canard|agneau|lardons?|lard|jambon|saucisse|saucisson|chorizo|merguez|bacon|steak|joue|cote|entrecote|filet mignon|roti|escalope|magret|viande|hache|boulette|gigot|epaule|paleron|jarret|travers|poitrine|cuisse|pilon|foie|boudin|pancetta|guanciale|coppa|speck|mortadelle|lapin|butifarra|nduja|ventreche|rillette|gesier|andouille|bresaola|prosciutto|os a moelle|onglet|bavette|rumsteck|tournedos|osso|collier|echine|langue|rognon|cochon|supreme|abats|spianata'],
  ['Poissons', 'saumon|cabillaud|thon|crevette|gambas|moule|saint-jacques|poisson|merlu|colin|lieu|dorade|daurade|bar|loup|sardine|maquereau|truite|anchois|calamar|encornet|seiche|poulpe|homard|langouste|langoustine|crabe|surimi|huitre|palourde|coque|bulot|hareng|haddock|lotte|raie|sole|turbot|espadon|tarama|fruits de mer|ecrevisse|morue|fletan|limande|sandre|brochet|krill|caviar'],
  ['Légumes et herbes', 'carotte|oignon|echalote|ail|poireau|courgette|aubergine|poivron|tomate|pommes? de terre|patate|champignon|shiitake|morille|cepe|girolle|salade|laitue|roquette|epinard|mache|chou|brocoli|brocolini|asperge|haricot|petit pois|pois|celeri|fenouil|navet|radis|betterave|potiron|potimarron|courge|butternut|concombre|mais|artichaut|endive|cebette|ciboule|gingembre|piment|persil|coriandre|basilic|menthe|thym|romarin|laurier|ciboulette|aneth|sauge|estragon|cerfeuil|herbe|citronnelle|mesclun|pak choi|bok choy|edamame|germes?|pousse|legume|panais|topinambour|blette|cresson|kale|oseille|daikon|chouchou|feve|liveche|verveine|tetragone|garni'],
  ['Fruits', 'pomme|poire|banane|orange|citron|mandarine|clementine|pamplemousse|fraise|framboise|myrtille|cerise|peche|abricot|prune|raisin|ananas|mangue|kiwi|melon|pasteque|figue|datte|grenade|fruit|avocat|litchi|papaye|cassis|groseille|mure|nectarine|rhubarbe|kaki|canneberge|cranberr\\w+|yuzu|combava|lime|zeste'],
  ['Épicerie', 'riz|pate|nouille|vermicelle|spaghetti|tagliatelle|penne|lasagne|semoule|couscous|lentille|pois chiche|coquillette|rigatoni|paccheri|gigantoni|udon|fusilli|farfalle|macaroni|amande|noisette|pistache|noix|cacahuete|pignon|sesame|pain|tortilla|wrap|croutons?|chips|cafe|the|chocolat|cacao|vanille|arome|extrait|biscuit|gelatine|cognac|vin|biere|rhum|miel|moutarde|miso|kombu|nori|tahin\\w*|harissa|ketchup|mayonnaise|cornichon|olive|caper|epice|assaisonnement|cumin|paprika|curcuma|cannelle|muscade|origan|clou|anis|safran|carvi|baie|curry|za.?atar|sriracha|gochujang|nuoc|vetsin|sirop|cassonade|bicarbonate|levure|maizena|chapelure|panko|tempura|flocons|chia|lin|pesto|proteine|whey|chilli|quatre-epices|bouquet'],
].map(([n, m]) => [n, new RegExp('\\b(?:' + m + ')[sx]?\\b')]);
const titreRayon = (n) => `<h4 class="rayon" style="--rf:rgba(${RAYONS_COULEUR[n][0]},.16);--rt:${RAYONS_COULEUR[n][1]}">${n}</h4>`;
const rayon = (nom) => { const s = sansAccent(nom).replace('demi-sel', 'demisel'); return (RAYONS.find(([, re]) => re.test(s)) || ['Autres'])[0]; }; // « beurre demi-sel » n'est pas du sel
// « Sel, poivre » : une ligne sans quantité faite de petits morceaux séparés par des virgules = plusieurs produits (le nom court n'en garde qu'un)
const produitsDe = (i) => { const p = String(i.texte).split(/\s*,\s*/); return !/\d/.test(i.texte) && p.length > 1 && p.every((x) => x && x.split(/\s+/).length <= 3) ? p : [String(i.court || i.texte).trim()]; };
// Produits cités par les recettes : clé → nom le plus court, émoji, noms des recettes qui l'emploient (suggestions du congélateur).
function indexProduits(recettes) {
  const m = new Map();
  for (const r of recettes) for (const i of r.ingredients) for (const nom of produitsDe(i)) {
    const k = cle(nom); if (!k) continue;
    if (!m.has(k)) m.set(k, { nom, emoji: '', recettes: new Set() });
    const p = m.get(k); if (nom.length < p.nom.length) p.nom = nom; if (!p.emoji && i.emoji) p.emoji = i.emoji; p.recettes.add(r.nom);
  }
  return m;
}
const platGele = (i) => /^recette:/.test(i.description || ''); // sinon : un produit brut ajouté à la main

// Liste de courses : des recettes et des listes vers les lignes de chaque section, sans rien afficher.
// Nom exact seulement : « riz » ne cache pas « nouilles de riz », « sucre » ne cache pas « lait concentré non sucré » (une variante est à acheter, à ajouter à « Chez moi » si on l'a).
// Exception : « sel » couvre toutes ses variantes (gros sel, fleur de sel, sel fin).
// `choix` : les cases touchées, par nom affiché ; null hors courses de la semaine (les habituels sont alors ignorés).
// `congel` : produits bruts du congélateur, décochés comme « chez moi » (même règle du nom exact).
function calculCourses({ recettes, libres, habituels, maison, deja, choix, congel = [] }) {
  const m = new Map(), chez = maison.map(cle), gele = new Set(congel.map(cle));
  const ligneDe = (k, nom) => { if (!m.has(k)) m.set(k, { nom, k, details: [], recettes: new Set(), emoji: '' }); return m.get(k); };
  for (const r of recettes) for (const i of r.ingredients) for (const nom of produitsDe(i)) {
    const k = cle(nom); if (!k) continue;
    const a = ligneDe(k, nom);
    if (nom.length < a.nom.length) a.nom = nom; // « échalote » plutôt que « échalotes » ; « gingembre » plutôt que « gingembre frais »
    if (!a.emoji && i.emoji) a.emoji = i.emoji;
    a.details.push(i.texte); a.recettes.add(r.nom);
  }
  for (const nom of libres) ligneDe(cle(nom), nom).libre = true; // produits tapés à la main : toujours « à acheter », même s'ils sont chez moi
  if (choix) for (const h of habituels) { // courses de la semaine : tous les habituels, même sans recette ; sous le nom de la liste (pour le retirer)
    const k = cle(h); if (k) Object.assign(ligneDe(k, h), { hab: true, habNom: h });
  }
  const sections = [[], [], []]; // habituels, à acheter, chez moi
  for (const a of [...m.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))) {
    a.deja = deja.has(a.k);
    a.maison = !a.libre && chez.some((x) => a.k === x || (x === 'sel' && /(^| )sel( |$)/.test(a.k)));
    a.gele = !a.libre && gele.has(a.k);
    a.coche = !a.deja && (choix && a.nom in choix ? choix[a.nom] : a.libre ? true : !a.gele && (a.hab ? a.recettes.size > 0 && !a.maison : !a.maison));
    sections[a.hab ? 0 : a.maison ? 2 : 1].push(a);
  }
  const rayons = {};
  for (const a of sections[1]) (rayons[rayon(a.nom)] = rayons[rayon(a.nom)] || []).push(a);
  return { habituels: sections[0], acheter: RAYONS_ORDRE.filter((n) => rayons[n]).map((n) => [n, rayons[n]]), chezMoi: sections[2], total: m.size };
}
const cleJour = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const jourDe = (cle) => { const [a, m, j] = cle.split('-').map(Number); return new Date(a, m - 1, j); };
const i18nJour = (d) => JOURS[d.getDay()];
const lundiDe = (d) => { const l = new Date(d.getFullYear(), d.getMonth(), d.getDate()); l.setDate(l.getDate() - ((l.getDay() + 6) % 7)); return l; };
const joursDe = (lundi) => [...Array(7)].map((_, i) => { const d = new Date(lundi); d.setDate(d.getDate() + i); return d; });
const plage = (l) => { const f = new Date(l); f.setDate(f.getDate() + 6); return l.getMonth() === f.getMonth() ? `${l.getDate()} – ${f.getDate()} ${MOIS[f.getMonth()]}` : `${l.getDate()} ${MOIS[l.getMonth()]} – ${f.getDate()} ${MOIS[f.getMonth()]}`; };
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const ACCENT = '#FF9F0A';
const VEILLE_MAX_MS = 30 * 60 * 1000;
const CLE_SESSION = 'recettes-cuisine';

// Durée la plus longue citée dans une étape (« 4 heures », « 4 h 30 », « 20 min », « 30 secondes ») -> secondes, ou null.
function dureeEtape(texte) {
  // « à 20h » / « vers 19 h » = une heure de la journée, pas une durée (« 1 à 2 h » en est une) ; « 1 h 2 carottes » : le 2 n'est pas des minutes.
  const re = /(?<!(?<!\d)(?:^|\s)(?:à|vers)\s+)(?<!\d)(?<!\d[.,])(\d+(?:[.,]\d+)?)\s*(?:heures?|h)(?![a-zà-ÿ])(?:\s*(\d{1,2})(?=\s*(?:minutes?|min|mn)(?![a-zà-ÿ])|\s*[.,;:!)]|\s*$|\s+(?:et|puis|au|à|en|de|sans)(?![a-zà-ÿ]))(?:\s*(?:minutes?|min|mn)(?![a-zà-ÿ]))?)?|(\d+)\s*(?:minutes?|min|mn)(?![a-zà-ÿ])|(\d+)\s*(?:secondes?|sec)(?![a-zà-ÿ])/gi;
  let max = null, m;
  while ((m = re.exec(String(texte || '')))) {
    const s = m[1] !== undefined ? parseFloat(m[1].replace(',', '.')) * 3600 + (m[2] ? +m[2] * 60 : 0)
      : m[3] !== undefined ? +m[3] * 60 : +m[4];
    if (s > 0 && (max === null || s > max)) max = Math.round(s);
  }
  return max;
}

const emoji = (i) => `<span class="em" aria-hidden="true">${esc(i.emoji || '')}</span>`; // facultatif : sans emoji, la place reste vide et les noms restent alignés
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const minutes = (n) => (n >= 60 ? Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + String(n % 60).padStart(2, '0') : '') : n + ' min');
const duree = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const CIRC = 2 * Math.PI * 28; // l'anneau d'un minuteur (rayon 28 dans un cadre de 64)
const anneau = () => `<svg class="anneau" viewBox="0 0 64 64" aria-hidden="true"><circle class="piste" cx="32" cy="32" r="28"/><circle class="reste" cx="32" cy="32" r="28" stroke-dasharray="${CIRC.toFixed(1)}" stroke-dashoffset="0"/></svg>`;
const dureeHA = (s) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const CRAN = 40; // hauteur d'une valeur dans les roues, comme dans le style
const roues = () => `<div class="roues">${[['Heures', 'heure', 24], ['Minutes', 'minute', 60], ['Secondes', 'seconde', 60]].map(([nom, unite, n], u) => `<div class="colonne"><div class="roue" data-u="${u}" role="group" aria-label="${nom}">${Array.from({ length: n }, (_, v) => `<button data-act="roue" data-v="${v}">${v}</button>`).join('')}</div><span class="unite" data-nom="${unite}" aria-hidden="true">${unite}</span></div>`).join('')}</div><div class="roue-actions"><button data-act="roue-zero" disabled>Annuler</button><button class="lancer" data-act="roue-lancer" disabled>Démarrer</button></div>`;
const libelleDuree = (s) => (s >= 3600 ? minutes(Math.round(s / 60)) : s >= 60 ? Math.round(s / 60) + ' min' : s + ' s');
const source = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ''); return /instagram/.test(h) ? 'Reel Instagram' : /tiktok/.test(h) ? 'TikTok' : /youtu/.test(h) ? 'YouTube' : h; } catch (e) { return ''; } };
const svg = (d, w = 20, sw = 2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const VITESSES = [1, 1.5, 2];
const APPUI_LONG_MS = 350; // avant de soulever un repas ; un doigt qui bouge plus tôt fait défiler ou change de page
// Mascotte du bouton « Agent IA » : rendus 3D (Wobnimo), de face puis tête tournée vers la conversation ; seuls les yeux changent de couleur.
const RATON = ['', '-bas'].map((d) => `<span class="tete${d && ' vers-chat'}"><img src="/recettes_static/raton${d}.webp" alt=""><img class="yeux" src="/recettes_static/raton${d ? '-bas-or' : '-or'}.webp" alt=""></span>`).join('');
const herbert = (texte) => `<p class="msg ia"><b>Herbert\u00a0:</b><span>${esc(texte)}</span></p>`;
const sansMouvement = () => !!window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
const I = {
  poubelle: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  retour: '<path d="M15 18l-6-6 6-6"/>', suivant: '<path d="M9 18l6-6-6-6"/>', fermer: '<path d="M6 6l12 12M18 6L6 18"/>',
  muet: '<path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/>', son: '<path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  fhaut: '<path d="M12 19V5M5 12l7-7 7 7"/>', fbas: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  envoi: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  panier: '<circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21.5 7H6"/>',
  appareil: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  note: '<path d="M5 3.5h14a1 1 0 0 1 1 1V15l-5 5.5H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"/><path d="M15 20.5V16a1 1 0 0 1 1-1h4M8 8.5h8M8 12h5"/>',
  flocon: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 3 3-3M9 20.5l3-3 3 3M3 11l4.1-1.1L6 5.8M18 18.2l-1.1-4.1L21 13M6 18.2l1.1-4.1L3 13M21 11l-4.1-1.1L18 5.8"/>',
  agenda: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 3v3M16 3v3"/>',
  marmite: '<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-6zM2 10h2M20 10h2M9 6V4M12 6V3M15 6V4"/>',
  minuteur: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>', coche: '<path d="M5 12l5 5 9-10"/>',
  lecture: '<path d="M7 4.5v15l12.5-7.5z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  loupe: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  lien: '<path d="M7 17L17 7M9 7h8v8"/>', rafraichir: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
};

const CSS = `
:host{display:block;height:100dvh;--t:#1d2127;--t2:#555b64;--t3:#5f6670;--acc:${ACCENT}}
*{box-sizing:border-box}
.page{position:relative;height:100%;overflow:hidden;color:var(--t);background:#eef0f2;font-family:-apple-system,"SF Pro Display","Helvetica Neue",Inter,Roboto,Arial,sans-serif;-webkit-tap-highlight-color:transparent}
.fond{position:absolute;inset:-80px;background:center/cover no-repeat;filter:blur(70px) saturate(1.3);opacity:.55}
.voile{position:absolute;inset:0;background:rgba(246,247,249,.62)}
.page.soir .voile{background:rgba(232,234,238,.74)}
.ecran.part{z-index:3;pointer-events:none;overflow:hidden;background:#eef0f2;border-radius:28px;box-shadow:0 20px 60px rgba(31,38,68,.22)}
.ecran{position:absolute;inset:0;animation:entree .2s cubic-bezier(.23,1,.32,1) backwards}
@keyframes entree{from{opacity:0}to{opacity:1}}
.verre{position:relative;background:rgba(255,255,255,.55);-webkit-backdrop-filter:blur(24px) saturate(1.4);backdrop-filter:blur(24px) saturate(1.4);border-radius:20px}
.verre::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;padding:1px;background:linear-gradient(135deg,rgba(255,255,255,.95),rgba(255,255,255,0) 38%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
button{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}button svg{pointer-events:none}
button{transition:transform 160ms cubic-bezier(.23,1,.32,1)}button:active{transform:scale(.97)}.tuile:active{transform:scale(.98)}
button:focus-visible{outline:3px solid #0A84FF;outline-offset:2px}
.pastille{height:44px;padding:0 16px;border-radius:22px;display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.72);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);font-weight:600;font-size:15px}
.rond{width:44px;height:44px;padding:0;justify-content:center}
.etiq{position:relative;z-index:3;align-items:center;display:flex;gap:8px;min-width:0}.etiq .deroule{min-width:0}.etiq .deroule[data-g=saisons],.etiq .deroule[data-g=pers]{flex:none}.etiq .deroule>button{max-width:100%}.etiq .deroule>button b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.etiq .pastille{padding:0 12px;gap:6px}.etiq .deroule>button .ic{width:24px;font-size:19px}.etiq .deroule>button .ic img{width:26px;height:26px}.etiq .filtres{left:0;right:auto;transform-origin:top left;max-height:480px;overflow-y:auto}.etiq .libre{padding:4px;gap:6px}.etiq .libre input{width:140px;height:44px}.etiq .deroule:nth-child(n+3) .filtres{left:auto;right:0;transform-origin:top right}.coche{width:22px;height:22px;flex:none;border-radius:7px;box-shadow:inset 0 0 0 2px rgba(29,33,39,.35);display:inline-flex;align-items:center;justify-content:center;font-size:15px}[aria-pressed="true"]>.coche{background:var(--t);box-shadow:none;color:#fff}
h1{margin:0;font-size:46px;line-height:1.05;font-weight:800;letter-spacing:-.02em}
.centre{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-size:18px;color:var(--t2);text-align:center;padding:40px}
/* liste */
.tuile.verre,.jour.verre{-webkit-backdrop-filter:none;backdrop-filter:none}
.creneau{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.creneau .plat:disabled{pointer-events:none}
.creneau{transition:scale 150ms cubic-bezier(.23,1,.32,1)}.jours{overflow-x:hidden}
.creneau.porte{scale:1.04;z-index:5;background:#fff;box-shadow:0 14px 32px rgba(0,0,0,.25);cursor:grabbing}.creneau.cible{outline:3px solid var(--acc);outline-offset:6px;background:rgba(255,159,10,.14)}
.calque.sortie{pointer-events:none}
.annulation{position:absolute;left:50%;bottom:20px;translate:-50% 0;z-index:6;display:flex;align-items:center;gap:16px;padding:6px 6px 6px 22px;border-radius:30px;background:var(--t);color:#fff;font-weight:600;font-size:16px;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,.25);transition:opacity .18s,transform .18s,visibility .18s}
.annulation button{height:44px;padding:0 20px;border-radius:22px;background:#fff;color:var(--t);font-weight:700}
.annulation:not(.on){opacity:0;transform:translateY(12px);visibility:hidden;pointer-events:none}
.liste{position:absolute;inset:0;padding:40px 48px;overflow-y:auto}
.liste h1{font-size:40px}
.halo{position:relative;isolation:isolate}.halo::before{content:'';position:absolute;z-index:-1;inset:-44px -90px -36px -48px;background:radial-gradient(closest-side,rgba(255,159,10,.34),rgba(255,159,10,.12) 55%,transparent);pointer-events:none}
.rangs{gap:8px}.rangs .pastille{padding:0 12px;gap:6px}.rangs .deroule>button .ic{width:24px;font-size:19px}.rangs .deroule>button .ic img{width:26px;height:26px}
.rangs .raz{color:var(--t2);width:44px;padding:0;justify-content:center;font-size:20px}.rangs .raz[hidden]{display:none}
.compte{margin:6px 0 0;font-size:17px;color:var(--t2)}
.outils{display:flex;align-items:flex-start;gap:8px}.outils>.pastille{margin-top:4px}.tete h1,.tete .pastille,.pages button{white-space:nowrap}.tete h1{overflow:hidden;text-overflow:ellipsis}
.cherche{width:300px;padding:0 0 0 16px}.cherche label{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:8px;cursor:text}.cherche:focus-within{box-shadow:inset 0 0 0 2px var(--acc)}
.cherche input{flex:1;min-width:0;height:100%;border:0;background:transparent;font:inherit;font-size:16px;font-weight:500;color:var(--t);outline:none}
.cherche input::placeholder{color:var(--t3)}.cherche input::-webkit-search-cancel-button{display:none}
.cherche button{width:44px;height:44px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:transparent}.cherche button span{width:30px;height:30px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:rgba(0,0,0,.07)}.cherche button[hidden]{display:none}
.rangs{position:relative;z-index:3;display:flex;flex-wrap:wrap;gap:10px;margin:0 0 24px}
.deroule{position:relative}.deroule>button b{font-weight:700}.deroule>button svg{transform:rotate(90deg);transition:transform .2s}.deroule>button[aria-expanded="true"] svg{transform:rotate(-90deg)}
.filtres{position:absolute;top:calc(100% + 8px);left:0;min-width:100%;display:flex;flex-direction:column;gap:2px;padding:6px;border-radius:22px;background:#fff;box-shadow:0 10px 32px rgba(0,0,0,.18);transform-origin:top left}.filtres[hidden]{display:none}
.deroule>button .ic,.filtres .ic{display:inline-flex;align-items:center;justify-content:center;width:30px;font-size:22px;line-height:1;flex:none}.ic img.drapeau{width:22px;height:22px}.deroule>button.actif{background:var(--t);color:#fff}
.filtres .lib{flex:1;text-align:left}
.filtres button{height:44px;flex:none;padding:0 16px;border-radius:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;white-space:nowrap;background:transparent;font-size:15px;font-weight:600;color:#4a5059}
.filtres button[aria-pressed="true"]{background:rgba(0,0,0,.07);color:var(--t);font-weight:700}
.filtres .ici{font-size:12px;font-weight:700;color:#8a4f00}
.conge-liste{display:flex;flex-direction:column;gap:10px}.conge-ligne{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 20px;border-radius:20px;background:rgba(255,255,255,.7)}.chez-ajout{margin:0 0 14px}.gele-sugg{margin:-4px 0 14px}.gele-sugg:empty{display:none}.article .chez{flex:none;height:36px;padding:0 14px;font-size:14px}.tete-m .libre{flex:0 1 300px;margin-left:auto;gap:8px}.tete-m .libre input,.tete-m .libre .pastille{height:40px}.tete-m .libre input{font-size:15px;padding:0 14px;border-radius:14px}.article .voir{background:var(--acc);box-shadow:none;color:#231400;font-weight:700}.art-recettes{margin:-2px 0 4px 38px;padding:10px 16px;border-radius:14px;display:flex;flex-wrap:wrap;gap:4px 16px;font-size:15px}.art-recettes b{font-weight:700}.article .fleche{width:36px;padding:0;justify-content:center}.conge-ligne b{display:block;font-size:18px;color:var(--t)}.conge-ligne span{font-size:15px;color:var(--t2)}
.vide{grid-column:1/-1;padding:64px 0;display:flex;flex-direction:column;align-items:center;gap:16px;font-size:18px;color:var(--t2)}
.grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px}
.tuile{display:flex;flex-direction:column;text-align:left;padding:0;overflow:hidden}
.tuile .img{aspect-ratio:4/3;background:#dfe3e8 center/cover no-repeat}
.tuile .txt{flex:1;padding:10px 14px 12px;display:flex;flex-direction:column;justify-content:space-between;gap:6px}
.tuile .nom{font-size:17px;font-weight:700;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.tuile .meta{font-size:14px;color:var(--t3)}.tuile[hidden]{display:none}
/* fiche */
.media{position:absolute;left:24px;top:24px;bottom:24px;width:480px;border-radius:28px;overflow:hidden;background:#dfe3e8}
.media video,.media .img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:center 35%/cover no-repeat;-webkit-mask-image:linear-gradient(90deg,#000 78%,transparent);mask-image:linear-gradient(90deg,#000 78%,transparent)}
.bande{position:absolute;top:0;bottom:0;width:56px;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.6)}.bande.g{left:0}.bande.d{right:0}.bande.on{background:rgba(0,0,0,.22)}.bande.on::after{content:"1,5× ›"}.bande.g.on::after{content:"‹ 1,5×"}.media .haut,.media .bas,.vid .bas{z-index:1}.media .haut{position:absolute;left:16px;top:16px}
.media .prise{position:absolute;left:0;right:0;top:16px;margin:0 auto;width:56px;justify-content:center;padding:0}
.media .bas{position:absolute;left:16px;right:56px;bottom:16px;display:flex;align-items:center;gap:10px}
.barre{flex:1;height:44px;display:flex;align-items:center;cursor:pointer;touch-action:none}.barre b{position:relative;flex:1;height:5px;border-radius:3px;background:rgba(255,255,255,.45)}.barre i{position:absolute;left:0;top:0;height:100%;width:0;border-radius:3px;background:#fff}.barre i::after{content:"";position:absolute;right:-8px;top:-5.5px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35)}
.vitesse{min-width:56px;justify-content:center;padding:0 12px;font-variant-numeric:tabular-nums}
.vid .bas{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:8px}
.temps{font-size:13px;font-weight:600;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.5);font-variant-numeric:tabular-nums}
.droite{position:absolute;left:544px;right:40px;top:36px;bottom:32px;display:flex;flex-direction:column;gap:14px;container-type:inline-size}.droite h1{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;padding-bottom:.08em}
.ligne{display:flex;align-items:center;justify-content:space-between;gap:12px}
.src{height:36px;padding:0 14px;border-radius:18px;display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.6);font-size:14px;font-weight:600;color:#3a3f47}
.sous-l{margin-top:4px}.sous{margin:0;font-size:17px;color:var(--t2)}
.notes-champ{flex:none}.nt-extrait{flex:0 1 auto;min-height:72px;padding:14px 16px;border-radius:16px;background:rgba(60,60,67,.1);color:#55555c;font-size:14px;line-height:1.45;white-space:pre-wrap;max-height:30vh;overflow:auto}.nt-extrait b{display:block;font-size:13px;margin-bottom:4px}.notes-b .pt{width:8px;height:8px;border-radius:50%;background:var(--acc)}
.infos{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);padding:16px 8px}
.infos div{padding:0 14px}.infos div+div{border-left:1px solid rgba(0,0,0,.07)}
.infos small{display:block;font-size:13px;color:var(--t3)}.parts{display:flex!important;align-items:center;gap:6px}.parts button{width:44px;height:44px;border-radius:22px;background:rgba(0,0,0,.06);font-size:24px;font-weight:600;line-height:1}.parts button:disabled{opacity:.35}.parts span{min-width:28px;text-align:center}.rappel{margin:0;font-size:15px;color:var(--t2)}.infos b{display:block;margin-top:4px;font-size:22px}
.ingr{flex:1;min-height:0;padding:18px 22px;display:flex;flex-direction:column;gap:12px}
.em{width:24px;height:20px;flex:none;text-align:center;font-size:17px;line-height:20px}
.ingr li{display:flex;align-items:flex-start;gap:8px;break-inside:avoid;margin-bottom:12px}
.ingr h2{margin:0;font-size:18px}.ingr h2 span{font-weight:500;color:var(--t3)}
.ing-defil{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain}.ingr ul{margin:0;padding:0;list-style:none;column-count:2;column-gap:28px;font-size:16.5px;color:#2b3038}
.actions{display:flex;gap:8px}.droite>.go{flex:none;height:60px;border-radius:30px;font-size:19px}
.actions .pastille{height:34px;min-width:0;justify-content:center;gap:6px;padding:0 12px;border-radius:17px;font-size:15px}@container (max-width:520px){.etiq{gap:6px}.etiq .pastille{padding:0 8px;gap:5px;font-size:14px}.etiq .deroule>button>svg{display:none}.etiq .deroule>button .ic{width:18px;font-size:15px}.etiq .deroule>button .ic img{width:20px;height:20px}.actions{gap:6px}.actions .pastille{padding:0 9px;font-size:14px}}
.actions .pastille[disabled]{opacity:1;color:#6b7079;cursor:default}
.actions .pastille[disabled] em{font-style:normal;font-size:12px;font-weight:600;color:#6b7079;background:rgba(0,0,0,.06);border-radius:8px;padding:2px 6px}
.go{flex:1;height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;gap:10px;background:var(--acc);font-size:17px;font-weight:700;color:#231400}
/* cuisine */
.gauche{position:absolute;left:24px;top:24px;bottom:24px;width:480px;border-radius:28px;display:flex;flex-direction:column;overflow:hidden}
.onglets{margin:16px;padding:4px;border-radius:22px;background:rgba(0,0,0,.06);display:grid;grid-template-columns:1fr 1fr}
.onglets button{height:44px;border-radius:20px;background:transparent;font-weight:600;font-size:15px;color:#4a5059}
.onglets button[aria-selected="true"]{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.08);font-weight:700;color:var(--t)}
.cases{flex:1;margin:0;padding:0 20px 20px;list-style:none;overflow-y:auto}
.cases button{width:100%;min-height:46px;display:flex;align-items:center;gap:14px;background:none;text-align:left;font-size:17px;padding:0}
.cases .em{width:28px;height:24px;font-size:21px;line-height:24px}.cases button span:last-child{flex:1}
.cases .sert{background:rgba(255,159,10,.2);box-shadow:inset 0 0 0 2px rgba(214,120,0,.8);border-radius:14px;padding:0 10px;width:calc(100% + 20px);margin:2px -10px}
.cases .c{width:26px;height:26px;border-radius:13px;flex:none;border:2px solid rgba(0,0,0,.22);display:flex;align-items:center;justify-content:center;color:#fff}
.cases .fait{color:#6b7079;text-decoration:line-through}.cases .fait .c{background:#34C759;border-color:#34C759}
.vid{flex:1;position:relative;margin:0 16px 16px;border-radius:20px;overflow:hidden}
.vid video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.etape{position:absolute;left:544px;right:40px;top:36px;bottom:32px;display:flex;flex-direction:column}
.prog{display:flex;gap:5px;margin-top:6px}.prog span{flex:1;height:5px;border-radius:3px;background:rgba(0,0,0,.1)}.prog .ok{background:var(--acc)}
.corps{flex:1;display:flex;flex-direction:column;justify-content:center;gap:28px;padding:0 8px;min-height:0}
.num{font-size:18px;font-weight:700;color:#8a4f00;letter-spacing:.02em;text-transform:uppercase}
.texte{margin:0;font-size:44px;line-height:1.22;font-weight:700;letter-spacing:-.015em;overflow-y:auto}
.texte.long{font-size:34px}
.nav{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.nav button{height:72px;border-radius:36px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:19px;font-weight:700}
.nav .suiv{background:var(--acc);color:#231400;font-weight:800}
.nav button[disabled]{opacity:.45}
.messages{position:absolute;left:50%;bottom:84px;translate:-50% 0;z-index:6;max-width:calc(100% - 48px);pointer-events:none}.messages:empty{display:none}.messages .pastille{height:auto;min-height:44px;padding:10px 18px;white-space:normal;text-align:center}
.tete{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:24px}.tete h1{margin:0 0 -.16em;padding-bottom:.16em}.tete[data-menu]{padding-right:calc(var(--mw,466px) + 12px)}
.quitter{flex:none;width:52px;height:52px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#FF3B30;color:#fff;box-shadow:0 2px 8px rgba(255,59,48,.35)}
.pastille.annuler{background:rgba(255,105,97,.2);color:#8a1f18}.roues{display:grid;grid-template-columns:repeat(3,1fr);margin-top:12px;position:relative}.roues::before{content:'';position:absolute;left:0;right:-10px;top:80px;height:40px;border-radius:10px;background:rgba(0,0,0,.04)}.colonne{position:relative}.colonne .unite{position:absolute;left:38%;top:80px;line-height:40px;font-size:14px;font-weight:500;pointer-events:none}.roue{height:200px;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none}.roue::-webkit-scrollbar{display:none}.roue::before,.roue::after{content:'';display:block;height:80px}.dock .roue button{display:block;width:100%;height:40px;padding:0 66% 0 0;background:none;box-shadow:none;border:0;text-align:right;scroll-snap-align:center;font-size:23px;font-weight:300;font-variant-numeric:tabular-nums;color:var(--t2);animation:cran linear both;animation-timeline:view()}.dock .roue button[aria-pressed="true"]{color:var(--t);font-weight:700}@keyframes cran{0%,100%{opacity:.2;scale:1 .6}50%{opacity:1;scale:1}}.roue-actions{display:flex;justify-content:space-between;margin-top:8px}.roue-actions button{width:76px;height:76px;border-radius:50%;font-size:14px;font-weight:500;background:rgba(0,0,0,.05)}.dock .roue-actions .lancer{background:rgba(52,199,89,.16);color:#1b7a36}.roue-actions button:disabled{opacity:.4}.min-nouveau{display:flex;flex-direction:column}.tiroir .pastille.alexa{align-self:center;justify-content:center;min-width:140px;border:2px solid #0A84FF;background:#fff;color:#0062c4}.tiroir .pastille.alexa[aria-pressed="true"]{background:#0A84FF;color:#fff}.dock{position:absolute;top:0;bottom:0;right:0;width:33.333%;z-index:4;pointer-events:none;filter:drop-shadow(-3px 0 10px rgba(30,34,48,.2))}
.forme{position:absolute;inset:0;pointer-events:auto;background:#fbfbfd;transition:clip-path .38s cubic-bezier(.32,.72,0,1)}
.dock button{color:var(--t)}.languette button{background:none;box-shadow:none;border:0}
.languette{position:absolute;right:0;top:50%;transform:translateY(-50%);width:56px;display:flex;flex-direction:column;align-items:center;gap:6px;transition:opacity .15s}
.dock-m,.dock-plus{display:flex;flex-direction:column;align-items:center;justify-content:center;width:52px;min-height:56px}
.dock-m .anneau{width:48px;height:48px}
.dock-m .t{font-size:12px}
.dock-m .l{max-width:52px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:600;color:var(--t2)}
.tiroir{position:absolute;inset:0;display:flex;flex-direction:column;gap:16px;padding:40px 16px 24px 48px;overflow-y:auto;opacity:0;visibility:hidden;transition:opacity .18s,visibility .18s}
.tiroir-tete{display:flex;align-items:center;justify-content:space-between}.tiroir-tete h2{margin:0;font-size:22px}
.tiroir-fermer{position:absolute;left:4px;top:50%;margin-top:-32px;width:36px;height:64px;border-radius:18px;display:inline-flex;align-items:center;justify-content:center;background:rgba(0,0,0,.06);opacity:0;visibility:hidden;transition:opacity .18s,visibility .18s}.dock.ouvert .tiroir-fermer{opacity:1;visibility:visible;transition-delay:.18s}
.dock.ouvert .languette{opacity:0;visibility:hidden}.dock.ouvert .tiroir{opacity:1;visibility:visible;transition-delay:.18s}
@media (prefers-reduced-motion:reduce){.forme,.languette,.tiroir,.tiroir-fermer{transition:none!important}}.cadran{position:relative;display:grid;place-items:center}.cadran .t{position:absolute;font-weight:700;font-variant-numeric:tabular-nums}.anneau{transform:rotate(-90deg)}.anneau circle{fill:none;stroke-width:5;stroke-linecap:round}.anneau .piste{stroke:rgba(0,0,0,.08)}.anneau .reste{stroke:var(--acc);transition:stroke-dashoffset 1s linear}.pause .anneau .reste{stroke:var(--t3)}.min-m{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.min-nouveau{grid-column:1/-1}.min-nouveau h3{margin:0 0 10px}.min-carte{display:flex;flex-direction:column;align-items:center;gap:12px;padding:22px 16px 18px;border-radius:24px;background:var(--verre);box-shadow:var(--bord)}.min-carte .anneau{width:104px;height:104px}.tiroir .min-carte{gap:8px;padding:12px;flex:none}.tiroir .min-carte .t{font-size:28px}.tiroir .min-carte .l{font-size:20px;text-align:center}.tiroir .min-carte .t.long{font-size:21px}.min-carte .t{font-size:38px}.min-carte .l{font-size:15px;font-weight:600;color:var(--t2)}.min-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.compte:empty::before{content:"\\a0"}
.pages{position:absolute;top:40px;right:48px;z-index:3;isolation:isolate;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;border-radius:24px;background:rgba(0,0,0,.06)}
.pages button{background:transparent;height:44px;padding:0 12px;border-radius:22px;font-size:15px;font-weight:600;color:#4a5059}.pages button{position:relative}.pages button[aria-pressed="true"]{color:var(--t)}.pages i{position:absolute;left:0;top:0;width:100%;height:100%;z-index:-1;border-radius:22px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.08)}
.semaine{position:absolute;inset:0;padding:40px 48px 32px;display:flex;flex-direction:column}
.semaine h1{font-size:40px}
.jours{flex:1;min-height:0;display:flex;flex-direction:column;overflow-y:auto;margin:-12px -24px -32px;padding:12px 24px 32px}
.autres{flex:1 0 auto;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-rows:auto minmax(180px,1fr) minmax(180px,1fr);column-gap:10px}
.jour{display:grid;grid-row:span 3;grid-template-rows:subgrid;row-gap:8px;padding:10px}
.fleches{display:flex;align-items:center;gap:8px;margin-top:8px}.fleches .compte{margin:0;min-width:0;flex:0 1 220px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tete>div:first-child{flex:1 1 0;min-width:190px}.tete>:last-child{flex:0 1 auto;min-width:0}.outils>*{flex:none}.outils>.cherche{flex:0 1 300px;min-width:90px}.fleches .pastille{width:44px;padding:0;justify-content:center}.fleches .vider{width:auto;padding:0 14px;margin-left:4px}.pastille[hidden]{display:none}.annulation .reste{display:inline-block;min-width:1ch;margin-left:6px;opacity:.55;font-variant-numeric:tabular-nums}.pastille:disabled{opacity:.35}
.jour.passe{opacity:.55}.jour.auj{outline:2px solid rgba(214,120,0,.55);outline-offset:-2px}.auj .nomjour b{color:#8a4f00}.auj .nomjour span::before{content:"Aujourd'hui";display:block;font-weight:700;color:#8a4f00}
.nomjour{display:flex;flex-direction:column;align-items:center;text-align:center;padding:6px 0 2px}.nomjour b{font-size:19px}.nomjour span{font-size:16px;color:var(--t3)}
.creneau{position:relative;min-height:0;border-radius:16px;display:flex;flex-direction:column;align-items:stretch;background:rgba(255,255,255,.7);overflow:hidden}
.creneau.ajout{border:1.5px dashed rgba(0,0,0,.12);background:transparent;align-items:center;justify-content:center;gap:6px;padding:0 8px;text-align:center;flex-direction:column}
.creneau.ajout .plus{color:var(--t3);font-size:15px;font-weight:600}
.creneau .plat{flex:1;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;align-items:stretch;gap:8px;padding:8px;text-align:left;background:transparent}
.creneau .vign{flex:1 1 0;min-height:64px;aspect-ratio:auto}.creneau .plat.sans{justify-content:center;align-items:center;text-align:center}
.vign{display:block;width:100%;aspect-ratio:4/3;flex:none;border-radius:12px;background:#dfe3e8 center/cover no-repeat}
.creneau .txt{flex:none;display:flex;flex-direction:column;gap:2px;min-width:0}
.lib{font-size:14px;font-weight:600;color:var(--t3)}.creneau .lib{font-size:16px}
.creneau .nom{font-size:15px;font-weight:700;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical}
.acc{display:flex;align-items:center;gap:4px;padding:0 4px 0 8px;font-size:14px;font-weight:600;min-height:34px}.acc span{flex:1;min-width:0;overflow:hidden;line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.acc button{width:34px;height:34px;flex:none;padding:0;border-radius:17px;display:flex;align-items:center;justify-content:center;color:var(--t3);background:transparent}
.acc-plus{flex:none;margin:0 2px 4px;padding:0;white-space:nowrap;min-height:36px;border-radius:12px;border:1.5px dashed rgba(0,0,0,.14);background:transparent;color:var(--t3);font-size:12.5px;font-weight:600}
.retirer{position:absolute;top:8px;right:8px;width:44px;height:44px;padding:0;border-radius:22px;display:flex;align-items:center;justify-content:center;color:var(--t);background:rgba(255,255,255,.85);box-shadow:0 1px 4px rgba(0,0,0,.18)}
.calque{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(30,34,40,.28)}.calque:empty{display:none}
.modal{width:min(900px,92%);max-height:88%;display:flex;flex-direction:column;gap:16px;padding:26px 30px;border-radius:28px;background:rgba(250,251,252,.97);box-shadow:0 20px 60px rgba(0,0,0,.18)}
.modal:has(.defile+.annuler){width:min-content}.modal>.annuler{white-space:nowrap;justify-content:center}.modal:has(.defile+.annuler) h2{font-size:20px}.modal:has(.defile+.annuler) .tete-m{align-items:flex-start}
.modal .tete-m{display:flex;align-items:center;justify-content:space-between;gap:16px}.modal h2{font-size:26px;margin:0}
.modal .note{margin:-8px 0 0;font-size:15px;color:var(--t2)}
.fermer-m{width:44px;height:44px;flex:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:rgba(0,0,0,.07)}
.defile{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:18px;scrollbar-width:none}.defile::-webkit-scrollbar{display:none}
.modal h3{font-size:15px;font-weight:700;color:var(--t2);margin:0 0 10px}
.libre{display:flex;gap:10px}.libre input{flex:1;min-width:0;height:52px;border-radius:16px;border:1px solid rgba(0,0,0,.14);padding:0 16px;font:inherit;font-size:17px;color:var(--t);background:#fff;outline:none}.libre input:focus{box-shadow:inset 0 0 0 2px var(--acc)}
.libre .pastille{height:52px}.m-champ{width:100%;box-sizing:border-box;border-radius:14px;border:1px solid rgba(0,0,0,.14);padding:12px 14px;font:inherit;font-size:16px;color:var(--t);background:#fff;outline:none;resize:vertical}.m-champ:focus{box-shadow:inset 0 0 0 2px var(--acc)}.m-err{color:#c0392b;font-size:15px}
.puces{display:flex;flex-wrap:wrap;gap:8px}.puces .pastille{background:#fff}.puces .pastille[aria-pressed="true"]{background:var(--t);color:#fff}
.mini-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:12px}
.mini{display:flex;flex-direction:column;text-align:left;padding:0;border-radius:16px;overflow:hidden;background:#fff}
.mini .img{aspect-ratio:1;background:#dfe3e8 center/cover no-repeat}
.mini span{margin:8px 10px 10px;font-size:14px;font-weight:600;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.plan-fl{justify-self:start;width:64px;padding:0;justify-content:center}.plan-titre{grid-column:2/4;margin:0;font-size:17px;font-weight:700}.grille-creneaux{display:grid;grid-template-columns:150px 1fr 1fr;gap:8px 10px;align-items:center}
.grille-creneaux b{font-size:16px}
.grille-creneaux button{min-height:52px;border-radius:14px;padding:6px 14px;text-align:left;background:#fff;font-weight:600;font-size:15px;display:flex;align-items:center;gap:8px}
.grille-creneaux button[disabled]{background:rgba(0,0,0,.04);color:var(--t3);font-weight:500}
.articles{display:flex;flex-direction:column;gap:6px}
.modal .articles h3{display:flex;align-items:center;gap:10px;margin:24px 4px 6px;font-size:21px;font-weight:700;line-height:1.15;letter-spacing:-.015em;color:var(--t)}.modal .articles h3:first-child{margin-top:0}
.articles .cpt{min-width:26px;padding:2px 9px;border-radius:999px;text-align:center;font-size:14px;font-weight:600;letter-spacing:0;color:var(--t2);background:rgba(0,0,0,.07)}
.conge-liste h3{margin:8px 0 0;font-size:21px}.chez-nom{display:flex;align-items:center;gap:10px}.chez-nom .emo{font-size:22px;line-height:1}.conge-liste .rayon:first-child{margin-top:0}
.rayon{align-self:flex-start;margin:14px 4px 0;padding:3px 12px;border-radius:999px;font-size:14px;font-weight:600;letter-spacing:.01em;color:var(--rt,var(--t2));background:var(--rf,rgba(0,0,0,.07))}.articles h3+.rayon{margin-top:0}
.article{min-height:56px;display:flex;align-items:center;gap:14px;padding:6px 14px;border-radius:14px;background:#fff;cursor:pointer}
.article input{width:24px;height:24px;flex:none;accent-color:var(--t)}
.article .n{font-size:17px;font-weight:700}.article .d{font-size:14px;color:var(--t2);margin-left:auto;text-align:right}
.article.deja{opacity:.6;cursor:default}.article em{font-style:normal;font-size:13px;font-weight:600;color:var(--t3)}
.deroule.agent{position:absolute;top:40px;right:calc(var(--mw,466px) - var(--pg,26px) + 3.25px);z-index:4}.deroule.agent.cache{display:none}.pages.avec-agent{grid-template-columns:calc(var(--pg,26px) + 37px)}.deroule.agent>button{width:52px;height:52px;padding:0;border-radius:26px;justify-content:center;background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}.raton{display:grid;width:52px;height:52px}.raton .tete{grid-area:1/1;display:grid;width:52px;height:52px;transition:opacity .2s}.raton img{grid-area:1/1;width:100%;height:100%}.tete.vers-chat,.agent>button[aria-expanded="true"] .tete:not(.vers-chat){opacity:0}.agent>button[aria-expanded="true"] .tete.vers-chat{opacity:1}
.yeux{animation:dore 4s ease-in-out infinite}@keyframes dore{0%,30%,100%{opacity:0}55%,75%{opacity:1}}
@media (prefers-reduced-motion:reduce){.yeux{animation:none;opacity:0}}
.chat{position:absolute;top:calc(100% + 8px);left:0;height:min(560px,calc(100vh - 150px));display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:26px;background:var(--verre-fort);-webkit-backdrop-filter:var(--flou);backdrop-filter:var(--flou);box-shadow:var(--bord),0 18px 48px rgba(31,38,68,.22);text-align:left}.chat[hidden]{display:none}
.fil{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:8px}
.msg{margin:0;max-width:86%;align-self:flex-start;padding:10px 14px;border-radius:20px 20px 20px 6px;background:#fff;font-size:16px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}.msg b{display:block;margin-bottom:8px;font-size:13px;color:var(--t2)}.msg.moi{align-self:flex-end;border-radius:20px 20px 6px 20px;background:var(--t);color:#fff}
.attend{display:flex;gap:5px;padding:16px}.attend i{width:8px;height:8px;border-radius:50%;background:var(--t3);animation:points 1s ease-in-out infinite}.attend i:nth-child(2){animation-delay:.15s}.attend i:nth-child(3){animation-delay:.3s}
@keyframes points{0%,60%,100%{opacity:.35;transform:none}30%{opacity:1;transform:translateY(-5px)}}
.questions{display:flex;flex-wrap:wrap;gap:8px;flex:none}.question{align-self:flex-start;flex:none;min-height:44px;padding:0 16px;border-radius:22px;border:1px solid rgba(0,0,0,.14);background:#fff;font:inherit;font-size:15px;font-weight:600;color:var(--t)}
.saisie{display:flex;gap:8px}.saisie input{flex:1;min-width:0;height:48px;border-radius:24px;border:1px solid rgba(0,0,0,.14);padding:0 18px;font:inherit;font-size:16px;color:var(--t);background:#fff;outline:none}.saisie input:focus{box-shadow:inset 0 0 0 2px var(--acc)}.envoi{width:48px;height:48px;flex:none;border:0;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--t);color:#fff}
@media (prefers-reduced-motion:reduce){.attend i{animation:none;opacity:.7}}
.pied{display:flex;align-items:center;gap:12px}.pied .go{flex:none;padding:0 28px}.pied .info{flex:1;font-size:15px;color:var(--t2)}
.cases,.ing-defil,.liste,.texte,.jours{scrollbar-width:none}.cases::-webkit-scrollbar,.ing-defil::-webkit-scrollbar,.liste::-webkit-scrollbar,.texte::-webkit-scrollbar{display:none}
/* Verre façon Apple. Le flou est réservé à ce qui flotte (boutons, menus, fenêtres, panneaux) : les tuiles et les cases,
   nombreuses, ne sont que translucides, et rien de flou n'est posé sur du flou (tablette). */
.page{--verre:rgba(255,255,255,.48);--verre-fort:rgba(255,255,255,.68);--flou:blur(24px) saturate(1.8);--bord:inset 0 1px 0 rgba(255,255,255,.95),inset 0 0 0 1px rgba(255,255,255,.55);--ombre:0 8px 24px rgba(31,38,68,.12)}
.voile,.page.soir .voile{background:radial-gradient(45% 55% at 8% 12%,rgba(255,159,10,.30),transparent 70%),radial-gradient(40% 55% at 92% 8%,rgba(94,152,255,.28),transparent 70%),radial-gradient(50% 60% at 78% 96%,rgba(255,105,140,.24),transparent 70%),radial-gradient(45% 55% at 16% 92%,rgba(72,199,142,.24),transparent 70%),rgba(244,246,250,.5)}
.page.soir .voile{background-color:rgba(226,229,238,.62)}
.verre{background:var(--verre);-webkit-backdrop-filter:var(--flou);backdrop-filter:var(--flou);box-shadow:var(--bord),var(--ombre)}
.pastille,.fermer-m,.retirer,.src,.pages,.nav button{background:var(--verre);-webkit-backdrop-filter:var(--flou);backdrop-filter:var(--flou);box-shadow:var(--bord),0 4px 14px rgba(31,38,68,.10)}
.pages i,.onglets button[aria-selected="true"]{background:var(--verre-fort);box-shadow:var(--bord),0 2px 8px rgba(31,38,68,.12)}
.deroule>button.actif,.puces .pastille[aria-pressed="true"]{background:rgba(29,33,39,.82);box-shadow:inset 0 1px 0 rgba(255,255,255,.25),var(--ombre)}
.go,.nav .suiv{background:linear-gradient(180deg,rgba(255,184,72,.95),rgba(255,149,0,.88));box-shadow:inset 0 1px 0 rgba(255,255,255,.65),0 8px 20px rgba(255,149,0,.30)}
.quitter{background:linear-gradient(180deg,#ff6b62,#ff3b30);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 4px 14px rgba(255,59,48,.35)}
.filtres,.modal{background:var(--verre-fort);-webkit-backdrop-filter:blur(40px) saturate(1.8);backdrop-filter:blur(40px) saturate(1.8);box-shadow:var(--bord),0 20px 60px rgba(31,38,68,.22)}
.calque{background:rgba(30,34,48,.22)}
.annulation{background:rgba(29,33,39,.72);-webkit-backdrop-filter:var(--flou);backdrop-filter:var(--flou);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),var(--ombre)}
.creneau,.conge-ligne,.mini,.grille-creneaux button,.article,.art-recettes,.libre input,.m-champ{background:var(--verre);box-shadow:var(--bord)}
.libre input,.m-champ{background:var(--verre-fort)}
.modal .pastille,.filtres button{-webkit-backdrop-filter:none;backdrop-filter:none}
.cherche:focus-within,.libre input:focus,.m-champ:focus{box-shadow:inset 0 0 0 2px var(--acc)}
.creneau.porte{background:rgba(255,255,255,.92);box-shadow:0 14px 32px rgba(0,0,0,.25)}.creneau.ajout{background:rgba(255,255,255,.18);box-shadow:none}.creneau.cible{background:rgba(255,159,10,.18)}
.puces .pastille[aria-pressed="false"]{background:var(--verre-fort)}.filtres button{background:transparent}.filtres button[aria-pressed="true"]{background:rgba(29,33,39,.09)}.grille-creneaux button[disabled]{background:rgba(0,0,0,.04);box-shadow:none}
/* Toucher façon iOS : une lumière naît sous le doigt, l'élément grossit un peu au lieu de rétrécir. */
:where(.eclaire){position:relative;isolation:isolate}
lum-halo{position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:radial-gradient(circle 180px at var(--x) var(--y),rgba(255,255,255,.7),rgba(255,255,255,.32) 45%,rgba(110,120,150,.06));transition:opacity .45s}
lum-halo.fin{opacity:0}
.go>lum-halo,.suiv>lum-halo,.actif>lum-halo,.puces [aria-pressed="true"]>lum-halo{background:radial-gradient(circle 180px at var(--x) var(--y),rgba(255,255,255,.34),rgba(255,255,255,.12) 50%,transparent)}
input.presse,textarea.presse{background-image:radial-gradient(circle 220px at var(--x) var(--y),rgba(255,255,255,.7),rgba(255,255,255,.32) 45%,rgba(110,120,150,.06))}
.cherche{transition:transform 160ms cubic-bezier(.23,1,.32,1)}
.presse,.presse:active{transform:scale(1.05)}.go.presse,.go.presse:active,.nav button.presse:active{transform:scale(1.02)}input.presse,textarea.presse,input.presse:active,textarea.presse:active{transform:none}
.pages{touch-action:none}.pages.cache{display:none}.pages.tire button{transform:none!important}
.envol{position:absolute;z-index:4;pointer-events:none;background:#dfe3e8 center/cover no-repeat;transform-origin:0 0}
.succes{position:absolute;left:50%;top:50%;width:120px;height:120px;margin:-60px;z-index:7;display:flex;align-items:center;justify-content:center;border-radius:34px;color:#1f8f47;background:rgba(255,255,255,.82);-webkit-backdrop-filter:blur(30px) saturate(1.8);backdrop-filter:blur(30px) saturate(1.8);box-shadow:0 20px 60px rgba(31,38,68,.22);pointer-events:none;animation:succes 1.3s both}
.succes path{stroke-dasharray:22;stroke-dashoffset:22;animation:trace .35s .18s cubic-bezier(.23,1,.32,1) forwards}
@keyframes succes{0%{opacity:0;transform:scale(.8)}18%,80%{opacity:1;transform:none}100%{opacity:0}}
@keyframes trace{to{stroke-dashoffset:0}}
/* Fond des fenêtres à part : un fondu sur .calque lui-même couperait le flou de la fenêtre jusqu'à la fin de l'animation. */
.calque{background:none}.calque::before{content:'';position:absolute;inset:0;z-index:-1;background:rgba(30,34,48,.22);animation:assombrir .32s cubic-bezier(.32,.72,0,1)}
.calque.sortie::before{animation:assombrir .22s cubic-bezier(.32,.72,0,1) reverse forwards}
@keyframes assombrir{from{opacity:0}}
.alarme:not([hidden]){position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(30,34,48,.55)}.al-carte{width:min(440px,90%);padding:32px 24px;border-radius:32px;text-align:center;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.35);animation:al-pouls 1.5s ease-in-out infinite}.al-carte h2{margin:8px 0 4px;font-size:32px}.al-carte p{margin:0 0 24px;font-size:18px}.al-carte>div{display:flex;justify-content:center;gap:12px}.al-carte button{height:56px;padding:0 28px;font-size:18px}.al-ic{display:inline-block;font-size:64px;animation:al-secoue 1.5s ease-in-out infinite}@keyframes al-pouls{50%{transform:scale(1.04)}}@keyframes al-secoue{0%,40%,100%{transform:rotate(0)}8%,24%{transform:rotate(-16deg)}16%,32%{transform:rotate(16deg)}}
@media (prefers-reduced-motion:reduce){.al-carte,.al-ic{animation:none}}
@media (prefers-reduced-motion:reduce){.presse,.presse:active{transform:none!important}}
@media (prefers-reduced-motion:reduce){.ecran{animation:none}button:active,.tuile:active{transform:none}.creneau{transition:none}.annulation{transform:none!important}}
@media (prefers-reduced-transparency:reduce){.verre,.pastille,.filtres,.modal,.pages,.nav button,.fermer-m,.retirer,.src{background:rgba(255,255,255,.94);-webkit-backdrop-filter:none;backdrop-filter:none}}
/* portrait (tablette tenue debout) */
@media (min-width:600px) and (max-width:1000px){
.tete[data-menu]{padding:64px 0 0}
.autres{grid-template-columns:auto minmax(0,1fr) minmax(0,1fr);grid-template-rows:none;gap:10px}
.jour{grid-column:1/-1;grid-row:auto;grid-template-rows:none;grid-template-columns:subgrid;column-gap:8px}
.nomjour{justify-content:center;min-width:112px;padding:0 6px}
.creneau .plat{flex-direction:row;align-items:center;gap:12px;padding-right:56px}.creneau .plat.sans{padding-right:8px}
.creneau{min-height:112px}
.creneau .vign{flex:0 0 104px;align-self:stretch}.creneau .plat:not(.sans) .txt{flex:1}
.media{right:24px;bottom:auto;width:auto;height:36%}
.media video,.media .img{-webkit-mask-image:linear-gradient(#000 82%,transparent);mask-image:linear-gradient(#000 82%,transparent)}
.droite{left:40px;top:calc(36% + 40px)}
.gauche{right:24px;bottom:auto;width:auto;height:40%}
.etape{left:40px;top:calc(40% + 48px)}
.dock{width:50%}
}
`;

// État du mode cuisine, gardé si la page est quittée par un glissement (même WebView).
let SESSION = null;
const lireSession = () => { if (SESSION) return SESSION; try { SESSION = JSON.parse(sessionStorage.getItem(CLE_SESSION)); } catch (e) { SESSION = null; } return SESSION; };
const ecrireSession = (s) => { SESSION = s; try { s ? sessionStorage.setItem(CLE_SESSION, JSON.stringify(s)) : sessionStorage.removeItem(CLE_SESSION); } catch (e) { /* stockage indisponible : la mémoire suffit */ } };

// ---- Repas du planning : calendrier local HA, un évènement par repas ----
// Description : « recette:<id> [parts:N] [congele [j/m]] » (congele : le repas vient du congélateur, congelé ce jour-là), « restes:<id> », « acc [recette:<id> parts:N] » (accompagnement) ; sinon texte libre (Pizza, Resto).
// proposer.py lit le même format (exemples communs : tests/repas.json).
const lireDescription = (d = '') => {
  const lien = /(recette|restes):([0-9a-f]+)(?: parts:(\d+))?( congele(?: (\d+\/\d+))?)?/.exec(d);
  return { recette: lien ? lien[2] : null, restes: !!lien && lien[1] === 'restes', acc: /^acc\b/.test(d), parts: lien && lien[3] ? +lien[3] : null, congele: !!(lien && lien[4]), gele: (lien && lien[5]) || null };
};
// Description d'un article de la liste du congélateur.
const jourMois = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
const auCongelateur = ({ recette, gele }) => `recette:${recette}${gele ? ` · congelé le ${gele}` : ''}`;
const decrire = ({ recette, restes, acc, parts, congele, gele }) => {
  const lien = recette ? `${restes ? 'restes' : 'recette'}:${recette}${parts ? ` parts:${parts}` : ''}${congele ? ` congele${gele ? ` ${gele}` : ''}` : ''}` : '';
  return acc ? (lien ? `acc ${lien}` : 'acc') : lien;
};

// Repas entre deux dates (`start` devient une Date ; une journée entière n'est pas un repas). Par la connexion permanente et non `callApi` : une lecture HTTP refusée compte pour le bannissement de la tablette.
// Abonnement fermé dès la première réponse ; le service calendar.get_events ne rend pas l'uid, nécessaire pour modifier ou supprimer.
const lireRepas = (hass, calendrier, debut, fin) => new Promise((ok, ko) => {
  const finir = (suite, valeur) => { clearTimeout(delai); suite(valeur); abo.then((fermer) => fermer()).catch(() => {}); };
  const abo = hass.connection.subscribeMessage(
    ({ events }) => (events ? finir(ok, events.filter((e) => e.start.length > 10).map((e) => ({ ...e, start: new Date(e.start) }))) : finir(ko, new Error('Calendrier illisible'))),
    { type: 'calendar/event/subscribe', entity_id: calendrier, start: debut.toISOString(), end: fin.toISOString() }, { resubscribe: false });
  const delai = setTimeout(() => finir(ko, new Error('Calendrier sans réponse')), 10000);
  abo.catch((err) => finir(ko, err));
});

// Lit et écrit les repas ; ne dessine rien. `liste` est la copie affichée, modifiée avant l'écriture quand l'écran ne doit pas attendre ; `occupe` bloque le double toucher.
class PlanningRepas {
  constructor({ hass, config, lundi, avertir }) {
    Object.assign(this, { _ha: hass, _cfg: config, _lundi: lundi, _avertir: avertir, liste: [], occupe: false, _tour: 0 });
  }

  async charger(lundi) {
    const auj = new Date(); auj.setHours(0, 0, 0, 0); const l = lundi || this._lundi() || auj; // la semaine affichée et aujourd'hui
    const d = new Date(Math.min(auj, l)); d.setDate(d.getDate() - 3); // 3 jours avant : pour proposer les restes
    const f = new Date(Math.max(auj, l)); f.setDate(f.getDate() + 7 + 28); // 4 semaines de plus : les flèches s'affichent sans attendre le réseau
    this.debut = d; this.fin = f;
    const tour = ++this._tour;
    const evs = await lireRepas(this._ha(), this._cfg().calendrier, d, f);
    if (tour !== this._tour) return; // une lecture plus récente est partie (flèches touchées vite) : elle seule compte
    this.liste = evs.map((e) => ({ uid: e.uid, rid: e.recurrence_id || null, cle: `${e.uid}|${e.recurrence_id || ''}`, jour: cleJour(e.start), creneau: e.start.getHours() < 16 ? 'midi' : 'soir', titre: e.summary || '', ...lireDescription(e.description), desc: e.description || '' }));
    this.jourCharge = cleJour(new Date());
  }

  plat(jour, cr) { return this.liste.find((x) => !x.acc && x.jour === jour && x.creneau === cr); }
  accs(jour, cr) { return this.liste.filter((x) => x.acc && x.jour === jour && x.creneau === cr); }

  // `lignes` : [titre, description] par évènement. `ecrit(err)` est appelé avant la relecture. Rend null si une écriture est déjà en cours.
  async poser(jour, cr, lignes, ecrit = () => {}) {
    if (this.occupe) return null;
    this.occupe = true;
    try {
      let err = null;
      try { for (const [titre, desc] of lignes) await this._creer(jour, cr, titre, desc); } catch (e) { err = e; }
      ecrit(err);
      if (!err || lignes.length > 1) await this.charger().catch(() => {}); // plusieurs lignes : certaines ont pu passer
      return !err;
    } finally { this.occupe = false; }
  }

  // Affiché tout de suite (`afficher`), puis écrit ; un échec remet les deux repas à leur place. Rend null si le déplacement est impossible.
  deplacer(cle, jour, cr, afficher, echec) {
    const a = this.liste.find((x) => x.cle === cle);
    if (!a || this.occupe) return null;
    const b = this.plat(jour, cr), avec = (e, j, c) => [e, ...this.accs(e.jour, e.creneau)].map((x) => [x, j, c]); // les accompagnements suivent leur plat
    const mouvements = [...avec(a, jour, cr), ...(b ? avec(b, a.jour, a.creneau) : [])], avant = mouvements.map(([e]) => [e, e.jour, e.creneau]);
    this.occupe = true;
    for (const [e, j, c] of mouvements) { e.jour = j; e.creneau = c; }
    afficher();
    return (async () => {
      let faits = 0;
      try {
        for (const [e] of mouvements) { await this._modifier(e, e.jour, e.creneau); faits++; }
      } catch (err) {
        for (const [e, j, c] of avant.slice(0, faits)) await this._modifier(e, j, c).catch(() => {});
        for (const [e, j, c] of avant) { e.jour = j; e.creneau = c; }
        echec(err);
      }
      await this.charger().catch(() => {});
      this.occupe = false;
    })();
  }

  // Enlevés de la liste tout de suite, puis du calendrier ; un repas du congélateur y retourne. La promesse échoue si un retrait est refusé.
  retirer(repas) {
    this.liste = this.liste.filter((x) => !repas.includes(x));
    return Promise.all(repas.map((e) => this._retraitUn(e)));
  }

  // « Annuler » un retrait. Rend le nombre de cases reprises entre-temps (repas non remis).
  async remettre(repas) {
    await this.charger();
    let pris = 0;
    const sautees = new Set(); // case reprise entre-temps : ni le plat ni ses accompagnements
    for (const e of repas) {
      const k = `${e.jour} ${e.creneau}`;
      if (!e.acc && this.plat(e.jour, e.creneau)) { sautees.add(k); pris++; continue; }
      if (e.acc && sautees.has(k)) continue;
      await this._creer(e.jour, e.creneau, e.titre, e.desc);
      const { congelateur } = this._cfg();
      if (e.congele && congelateur) await this._reprendre(e, congelateur).catch(() => this._avertir('Repas remis, mais encore sur la liste du congélateur.'));
    }
    await this.charger();
    return pris;
  }

  // Ressort du congélateur la portion qui vient d'y retourner : par son identifiant, pour ne pas en prendre une autre du même plat.
  async _reprendre(e, id) {
    const rep = await this._ha().callService('todo', 'get_items', { status: ['needs_action'] }, { entity_id: id }, false, true);
    const l = rep && rep.response && rep.response[id], x = ((l && l.items) || []).find((i) => i.summary === e.titre && i.description === auCongelateur(e));
    if (x) await this._ha().callService('todo', 'remove_item', { item: x.uid }, { entity_id: id }); // absente : elle n'y est pas retournée, ne pas en prendre une autre
  }

  _evenement(jour, cr, titre, description) {
    const d = jourDe(jour); d.setHours(CRENEAUX[cr][0], CRENEAUX[cr][1], 0, 0);
    return { summary: titre, dtstart: d.toISOString(), dtend: new Date(d.getTime() + 3600000).toISOString(), description };
  }

  _creer(jour, cr, titre, description) {
    return this._ha().callWS({ type: 'calendar/event/create', entity_id: this._cfg().calendrier, event: this._evenement(jour, cr, titre, description || '') });
  }

  _modifier(e, jour, cr) {
    return this._ha().callWS({ type: 'calendar/event/update', entity_id: this._cfg().calendrier, uid: e.uid, ...(e.rid ? { recurrence_id: e.rid } : {}), event: this._evenement(jour, cr, e.titre, e.desc) });
  }

  // Retire un repas du calendrier ; un repas du congélateur y retourne.
  _retraitUn(e) {
    return this._ha().callWS({ type: 'calendar/event/delete', entity_id: this._cfg().calendrier, uid: e.uid, ...(e.rid ? { recurrence_id: e.rid } : {}) }).then(() => e.congele && this._cfg().congelateur && this._ha().callService('todo', 'add_item', { item: e.titre, description: auCongelateur(e) }, { entity_id: this._cfg().congelateur }).catch(() => this._avertir('Repas retiré, mais pas remis dans la liste du congélateur.')));
  }
}

class RecettesCard extends HTMLElement {
  setConfig(config) {
    this._c = Object.assign({ minuteurs: ['timer.minuteur_recette_1', 'timer.minuteur_recette_2', 'timer.minuteur_recette_3'], noms_minuteurs: ['input_text.nom_minuteur_recette_1', 'input_text.nom_minuteur_recette_2', 'input_text.nom_minuteur_recette_3'], satellite: null, arret_sonnerie: 'script.recettes_arreter_sonnerie', arret_alerte: 'input_button.recettes_arret_alerte', alexa_minuteurs: ['input_boolean.alexa_minuteur_recette_1', 'input_boolean.alexa_minuteur_recette_2', 'input_boolean.alexa_minuteur_recette_3'], calendrier: null, liste_courses: null, convives: null, ia: null, boite: null, congelateur: null, chez_moi: null }, config);
  }
  getCardSize() { return 12; }

  set hass(hass) {
    const premier = !this._hass;
    this._hass = hass;
    if (premier) this._demarrer(); else this._majChips();
    if (!premier && this._vue === 'semaine' && !this._calque.innerHTML && (this._agenda.jourCharge !== cleJour(new Date()) || Date.now() - (this._relu || 0) > 600000)) {
      this._relu = Date.now();
      if (this._agenda.jourCharge !== cleJour(new Date())) this._semaine(); else this._chargerSemaine().then(() => this._majSemaine(), () => {});
    } // ne jamais reconstruire l'écran ici (la vidéo repartirait)
  }

  connectedCallback() {
    if (this._hass && !this._root) this._demarrer();
    else if (this._root) { // retour sur la page (glissement) : reprise de la vidéo visible et de l'écran allumé
      if (this._vue === 'cuisine') { this._eveil(true); this._majOnglet(); }
      this._majChips();
      if (this._vue === 'semaine') this._chargerSemaine().then(() => this._majSemaine(), () => {}); // Alfred ou un autre écran a pu changer le planning
      if (this._vue === 'fiche' && this._lecteur) { const p = this._lecteur.play(); if (p && p.catch) p.catch(() => {}); }
    }
    this._surPagehide = () => this._eveil(false);
    window.addEventListener('pagehide', this._surPagehide);
    // Rotation de la tablette : le tracé de la languette dépend de la hauteur de l'écran.
    this._surResize = () => { if (this._hass && this._page && this._page.querySelector('.forme')) this._majForme(this._minuteurs().length); };
    window.addEventListener('resize', this._surResize);
  }
  disconnectedCallback() {
    this._taire(); // le son reprend au prochain affichage si l'alerte n'a pas été arrêtée
    this._lacher(null, false);
    this._eveil(false);
    if (this._recherche) { this._recherche = ''; const c = this._root && this._root.querySelector('.cherche input'); if (c) { c.value = ''; this._majGrille(); } }
    clearInterval(this._tic); this._tic = null;
    window.removeEventListener('pagehide', this._surPagehide);
    window.removeEventListener('resize', this._surResize);
    this.shadowRoot && this.shadowRoot.querySelectorAll('video').forEach((v) => v.pause());
  }

  _demarrer() {
    if (!this._c) this.setConfig({});
    const sh = this.shadowRoot || this.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="page"><div class="fond"></div><div class="voile"></div><div class="zone"></div><div class="dock"><div class="forme"><div class="languette"></div><div class="tiroir" role="region" aria-label="Minuteurs"><div class="tiroir-tete"><h2>Minuteurs</h2></div><div class="min-m"></div></div><button class="tiroir-fermer" data-act="min-fermer" aria-label="Refermer les minuteurs">${svg(I.suivant, 20, 2.4)}</button></div></div><div class="alarme" role="alertdialog" aria-label="Minuteur terminé" hidden></div><div class="pages cache${this._c.agent ? ' avec-agent' : ''}" role="group" aria-label="Page">${this._c.agent ? '<span class="ph" aria-hidden="true"></span>' : ''}<button data-act="p-semaine" aria-pressed="false">Planning</button><button data-act="p-recettes" aria-pressed="false">Recettes</button>${this._c.congelateur ? '<button data-act="p-congel" aria-pressed="false">Congélateur</button>' : ''}${this._c.chez_moi ? '<button data-act="p-chez" aria-pressed="false">Chez moi</button>' : ''}<i></i></div>${this._c.agent ? this._agent() : ''}<div class="calque"></div><div class="messages"></div><div class="annulation" role="status"></div></div>`;
    this._root = sh.querySelector('.zone');
    this._page = sh.querySelector('.page');
    this._fond = sh.querySelector('.fond');
    this._calque = sh.querySelector('.calque');
    this._menu = sh.querySelector('.pages');
    this._agentEl = sh.querySelector('.agent'); // dans la coquille comme le menu : présent sur toutes les pages
    if (window.ResizeObserver) new ResizeObserver(() => { const w = this._menu.offsetWidth; if (!w) return; this._page.style.setProperty('--mw', w + 'px'); const t = this._menu.querySelector('button:last-of-type').lastChild, r = document.createRange(); r.selectNodeContents(t); this._page.style.setProperty('--pg', this._menu.getBoundingClientRect().right - r.getBoundingClientRect().right + 'px'); }).observe(this._menu); // --pg : l'espace entre le dernier texte du menu et son bord, repris à gauche du raton // les en-têtes réservent la place réelle du menu
    this._agenda = new PlanningRepas({ hass: () => this._hass, config: () => this._c, lundi: () => this._lundi, avertir: (t) => this._message(t) });
    this._reserves = new Set();
    this._libelles = {};
    this._roues = [0, 0, 0]; // heures, minutes, secondes du minuteur à la carte
    this._actifs = new Map(); this._finis = new Map(); // minuteurs en cours, puis terminés mais pas encore arrêtés
    this._recherche = '';
    let f = null; try { f = JSON.parse(sessionStorage.getItem(CLE_FILTRE)); } catch (e) { /* stockage indisponible ou ancien format */ }
    const ici = saisonDuMois(new Date().getMonth()); // la saison a changé depuis le choix : retour sur la saison en cours
    this._filtre = f && f.saison === ici && ORDRE_SAISONS.includes(f.f) ? f.f : 'tout';
    this._typeF = f && Object.hasOwn(TYPES, f.t) ? f.t : 'tout';
    this._persF = f && typeof f.p === 'string' ? f.p : 'tout'; // vérifié à l'usage : la config peut avoir changé
    this._cuisineF = f && typeof f.c === 'string' ? f.c : 'tout'; // vérifié à l'usage : la cuisine peut ne plus exister
    this._tri = f && Object.hasOwn(TRIS, f.o) ? f.o : 'recent';
    this._page.addEventListener('pointerdown', (e) => { this._basSur = e.target; });
    this._page.addEventListener('click', (e) => this._clic(e));
    this._page.addEventListener('scroll', (e) => { this._roueTournee(e.target); if (e.target.classList && e.target.classList.contains('liste')) this._montrer(true); }, true); // « scroll » ne remonte pas : écoute en capture
    this._page.addEventListener('pointerdown', (e) => { this._eclairer(e); this._prendreOnglet(e); });
    this._page.addEventListener('pointermove', (e) => { this._suivreLueur(e); this._tirerOnglet(e); });
    this._page.addEventListener('pointerup', (e) => { this._eteindre(); this._lacherOnglet(e, true); });
    this._page.addEventListener('pointercancel', (e) => { this._eteindre(); this._lacherOnglet(e, false); });
    // Taper ne reconstruit que la grille : le champ garde le focus et le clavier reste ouvert.
    this._page.addEventListener('input', (e) => {
      if (!e.target.matches) return;
      if (e.target.matches('.cherche input')) { this._recherche = e.target.value; this._majGrille(); }
      else if (e.target.matches('.cherche-m')) this._majMini(e.target.value);
      else if (e.target.matches('.gele-in')) this._suggererGele(e.target.value);
    });
    this._page.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('.article input')) { if (this._choixC) this._choixC[e.target.value] = e.target.checked; this._majPied(); } });
    this._page.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('.notes-champ')) this._notesEnregistrer(e.target); });
    this._page.addEventListener('change', (e) => { if (e.target.type === 'file' && e.target.files[0]) { this._photographier(e.target.files[0]); e.target.value = ''; } });
    this._page.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.libre input:not(.cherche-m)')) { if (e.target.classList.contains('chez-in')) this._chezAjouter(); else if (e.target.classList.contains('gele-in')) this._geler(); else if (e.target.classList.contains('libre-in')) this._libreAjouter(); else if (e.target.classList.contains('et-nv')) this._etCuisine(); else this._poserLibre(); } });
    this._page.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.demande')) this._demander(); });
    this._page.addEventListener('keydown', (e) => { if (e.key === 'Escape') { this._derouler(null); this._ouvrirMinuteurs(false); } });
    this._page.addEventListener('pointerdown', (e) => {
      if (this._vue === 'cuisine') this._eveil(true);
      const b = e.target.closest('.barre'); if (!b) return;
      if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà relâché */ }
      this._glisse = true; this._chercher(e);
    });
    this._page.addEventListener('pointermove', (e) => { if (this._glisse) this._chercher(e); });
    const fin = () => { if (this._glisse) this._finGlisse = Date.now(); this._glisse = false; };
    this._page.addEventListener('pointerup', fin);
    this._page.addEventListener('pointercancel', fin);
    this._page.addEventListener('keydown', (e) => {
      const v = this._lecteur; if (!v || !e.target.closest || !e.target.closest('.barre') || !v.duration) return;
      const d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0; if (!d) return;
      e.preventDefault(); v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + d)); this._majCommandes();
    });
    this._page.addEventListener('pointerdown', (e) => this._appuiRecette(e));
    this._page.addEventListener('pointermove', (e) => { const a = this._long; if (a && !a.fait && Math.hypot(e.clientX - a.x, e.clientY - a.y) > 10) this._lacheRecette(); });
    for (const t of ['pointerup', 'pointercancel']) this._page.addEventListener(t, () => this._lacheRecette());
    this._page.addEventListener('pointerdown', (e) => this._appui(e));
    this._page.addEventListener('pointerdown', (e) => this._maintenir(e));
    this._page.addEventListener('pointermove', (e) => this._porter(e));
    this._page.addEventListener('pointerup', (e) => this._lacher(e, true));
    this._page.addEventListener('pointercancel', (e) => this._lacher(e, false));
    this._page.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.creneau, .tuile, .bande')) e.preventDefault(); }); // menu de l'appui long
    // Repas soulevé : ni défilement ni changement de page pendant qu'on le déplace.
    for (const t of ['touchmove', 'touchend']) this._page.addEventListener(t, (e) => { if ((this._port && this._port.actif) || (this._tab && this._tab.actif)) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); } }, { passive: false });
    // Fiche recette : la page suit le doigt vers le bas ; assez loin ou d'un coup sec elle se ferme, sinon elle revient.
    this._page.addEventListener('touchstart', (e) => {
      const t = e.touches[0], liste = e.target.closest && e.target.closest('.ing-defil');
      if (this._bas && this._bas.el && e.touches.length > 1) return; // geste commencé : les autres doigts sont ignorés
      this._revenir(); // un second doigt avant le geste l'annule
      this._bas = this._vue === 'fiche' && e.touches.length === 1 && !this._tiroir && !this._calque.firstChild && !(liste && liste.scrollTop > 0) && !e.target.closest('.deroule, .dock, .barre, .bande') ? { id: t.identifier, x: t.clientX, y: t.clientY, dy: 0, v: 0, t: e.timeStamp, el: null } : null;
    }, { passive: true });
    this._page.addEventListener('touchmove', (e) => {
      const g = this._bas, t = g && [...e.touches].find((x) => x.identifier === g.id); if (!t) return;
      const dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.el) {
        const vers = dy > 0 && dy > Math.abs(dx);
        if (vers && e.cancelable) e.preventDefault(); // avant que le navigateur ne prenne le geste pour un défilement
        if (Math.hypot(dx, dy) < 10) return;
        if (!vers) { this._bas = null; return; }
        g.el = this._root.firstChild; g.el.style.animation = 'none'; // l'apparition, terminée, retiendrait la transformation
      }
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      if (e.timeStamp > g.t) g.v = (dy - g.dy) / (e.timeStamp - g.t); // px/ms
      g.dy = dy; g.t = e.timeStamp;
      const d = Math.max(0, dy);
      g.el.style.transform = `translateY(${d}px) scale(${1 - Math.min(d / 800, 1) * 0.12})`;
    }, { passive: false });
    this._page.addEventListener('touchend', (e) => {
      const g = this._bas; if (g && ![...e.changedTouches].some((x) => x.identifier === g.id)) return;
      if (!g || !g.el) { this._bas = null; return; }
      if (e.timeStamp - g.t > 100) g.v = 0; // doigt arrêté avant de lâcher : plus de coup sec
      if (this._vue === 'fiche' && g.v > -0.3 && (g.dy > 160 || (g.v > 0.5 && g.dy > 40))) this._sortir(); else this._revenir();
    });
    this._page.addEventListener('touchcancel', (e) => { if (this._bas && [...e.changedTouches].some((x) => x.identifier === this._bas.id)) this._revenir(); });
    this._majSoir();
    this._charger();
  }

  // La page d'avant s'affiche aussitôt ; la fiche, posée par-dessus, finit de sortir à la vitesse du doigt.
  _sortir() {
    const g = this._bas, el = g.el, de = el.style.transform; this._bas = null;
    this._retour(); // la photo part de là où le doigt l'a laissée
    if (!el.animate || sansMouvement()) return;
    const media = el.querySelector('.media');
    if (media && this._page.querySelector(':scope>.envol')) media.style.visibility = 'hidden'; // la photo est déjà en vol
    el.classList.add('part'); el.style.transform = 'translateY(100%) scale(.88)';
    this._page.appendChild(el);
    // 2,25 = pente de départ de la courbe : la sortie démarre à la vitesse du doigt, entre 150 et 250 ms.
    const reste = this._page.clientHeight - g.dy, duree = g.v > 0 ? Math.min(250, Math.max(150, 2.25 * reste / g.v)) : 250;
    el.animate([{ transform: de, offset: 0 }], { duration: duree, easing: 'cubic-bezier(.32,.72,0,1)' });
    setTimeout(() => el.remove(), duree);
  }

  // Geste abandonné : la fiche reprend sa place en douceur.
  _revenir() {
    const g = this._bas; this._bas = null; if (!g || !g.el) return;
    const de = g.el.style.transform; g.el.style.transform = '';
    if (g.el.animate && !sansMouvement()) g.el.animate([{ transform: de, offset: 0 }], { duration: 300, easing: 'cubic-bezier(.32,.72,0,1)' });
  }

  _majSoir() {
    const h = new Date().getHours();
    this._page.classList.toggle('soir', h >= 20 || h < 7); // clair atténué le soir
  }

  async _lire() {
    const rep = await this._hass.callService('recettes', 'lister', {}, undefined, false, true);
    const sur = (u) => (/^\/local\/recettes\/[0-9a-f]{16}\.(webp|jpg|mp4)$/.test(u || '') ? u : undefined); // adresses du module seulement
    const sup = this._retrait && this._retrait.e.suppr;
    this._recettes = ((rep && rep.response && rep.response.recettes) || []).filter((r) => !sup || r.id !== sup.id).map((r) => ({ ...r, photo: sur(r.photo), video: sur(r.video) }));
  }

  // Photo réduite sur la tablette : un cliché entier dépasse la taille d'un message Home Assistant.
  async _reduire(fichier) {
    const img = await createImageBitmap(fichier), k = Math.min(1, 1200 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }

  async _photographier(fichier) {
    const id = this._r.id; this._message('Enregistrement de la photo…');
    try {
      const rep = (await this._hass.callService('recettes', 'modifier', { id, photo_base64: await this._reduire(fichier) }, undefined, false, true)).response;
      await this._lire();
      const r = this._recettes.find((x) => x.id === id);
      if (r && this._vue === 'fiche' && this._r.id === id) this._fiche(r, this._n);
      this._message((rep && rep.avertissement) || 'Photo enregistrée');
    } catch (e) { this._message((e && e.message) || 'Photo non enregistrée.'); }
  }

  async _charger() {
    if (!this._recettes) this._afficher(`<div class="centre">Chargement des recettes…</div>`);
    try {
      await this._lire();
    } catch (err) {
      this._recettes = null;
      this._afficher(`<div class="centre"><b style="color:var(--t);font-size:22px">Recettes indisponibles</b><span>Le module Recettes ne répond pas.</span><button class="pastille verre" data-act="recharger">${svg(I.rafraichir)}Réessayer</button></div>`);
      return;
    }
    const s = lireSession();
    const r = s && this._recettes.find((x) => x.id === s.id);
    if (r) this._cuisine(r, s); else if (this._origine === 'liste' || !this._c.calendrier) this._liste(); else return this._semaine(true);
  }

  _afficher(html, fond) {
    this._fond.style.backgroundImage = fond ? `url("${fond}")` : '';
    this._root.innerHTML = `<div class="ecran">${html}</div>`;
    if (this._root.querySelector('.liste, .semaine')) this._root.firstChild.style.animation = 'none'; // ces pages ont leur propre apparition
    this._majMenu();
    this._majChips(); // minuteurs en cours visibles sur tous les écrans
  }

  // Le menu de pages vit dans la coquille, une seule fois : sa place ne dépend d'aucune page. Chaque page porte `data-menu` sur son en-tête ; sans lui (fiche, cuisine, chargement), le menu est masqué.
  _majMenu() {
    const m = this._menu, v = this._root.querySelector('[data-menu]'), actif = v && v.dataset.menu, vu = !!actif && !!this._c.calendrier;
    const etaitVu = this._menuVu, de = this._onglet; this._menuVu = vu;
    if (!vu) this._derouler(null);
    m.classList.toggle('cache', !vu); if (this._agentEl) this._agentEl.classList.toggle('cache', !vu);
    if (!vu) return;
    const boutons = [...m.querySelectorAll('button')], b = boutons.find((x) => x.dataset.act === actif); if (!b) return;
    boutons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    this._onglet = actif;
    const p = m.querySelector('i'), avant = etaitVu && de && de !== actif && boutons.find((x) => x.dataset.act === de);
    b.insertAdjacentElement('afterbegin', p); // la pastille passe d'un bouton à l'autre
    const lache = this._lacheA; this._lacheA = null;
    if (!avant || !p.animate || sansMouvement()) return;
    const z = b.getBoundingClientRect();
    if (lache != null) return void p.animate([{ transform: `translateX(${lache - z.left - z.width / 2}px) scale(1.06)` }, { transform: 'none' }], { duration: 250, easing: 'cubic-bezier(.32,.72,0,1)' });
    p.animate([{ transform: `translateX(${avant.offsetLeft - b.offsetLeft}px)` }, { transform: 'none' }], { duration: 250, easing: 'cubic-bezier(.77,0,.175,1)' });
  }

  _eclairer(e) {
    const el = e.target.closest && e.target.closest(ECLAIRES); if (!el || el.disabled || el.closest('.roue')) return; // pas de halo sur les chiffres des roues
    this._eteindre();
    let halo = null;
    el.classList.add('presse', 'eclaire');
    if (!el.matches('input,textarea,.agent>button')) { halo = document.createElement('lum-halo'); el.appendChild(halo); }
    this._lum = { el, halo, id: e.pointerId }; this._suivreLueur(e);
  }

  _suivreLueur(e) {
    const l = this._lum; if (!l || e.pointerId !== l.id) return;
    const z = l.el.getBoundingClientRect();
    l.el.style.setProperty('--x', `${e.clientX - z.left}px`); l.el.style.setProperty('--y', `${e.clientY - z.top}px`);
  }

  _eteindre() {
    const l = this._lum; if (!l) return; this._lum = null;
    l.el.classList.remove('presse');
    if (l.halo) { l.halo.classList.add('fin'); setTimeout(() => l.halo.remove(), 450); }
  }

  // La pastille du menu se saisit et se glisse ; l'onglet sous le doigt au lâcher est ouvert.
  _prendreOnglet(e) {
    if (this._tiroir) return; // languette ouverte : ni glissement du menu, ni repas soulevé
    const nav = e.target.closest && e.target.closest('.pages'), p = nav && nav.querySelector('i');
    this._tab = p ? { nav, p, id: e.pointerId, x: e.clientX, actif: false } : null;
  }

  _tirerOnglet(e) {
    const o = this._tab; if (!o || e.pointerId !== o.id) return;
    if (!o.actif) {
      if (Math.abs(e.clientX - o.x) < 8) return;
      o.actif = true; o.de = o.p.parentElement; o.boutons = [...o.nav.querySelectorAll('button')];
      if (o.nav.setPointerCapture) try { o.nav.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà relâché */ }
      this._eteindre(); o.boutons.forEach((b) => b.classList.remove('eclaire')); o.nav.classList.add('tire');
    }
    const milieux = o.boutons.map((b) => { const z = b.getBoundingClientRect(); return z.left + z.width / 2; });
    o.centre = Math.min(milieux[milieux.length - 1], Math.max(milieux[0], e.clientX));
    o.vise = o.boutons[milieux.reduce((m, x, i) => (Math.abs(x - o.centre) < Math.abs(milieux[m] - o.centre) ? i : m), 0)];
    o.p.style.transform = `translateX(${o.centre - milieux[o.boutons.indexOf(o.de)]}px) scale(1.06)`;
  }

  _lacherOnglet(e, valide) {
    const o = this._tab; if (!o || e.pointerId !== o.id) return; this._tab = null;
    if (!o.actif) return;
    o.nav.classList.remove('tire');
    const depuis = o.p.style.transform; o.p.style.transform = ''; // sinon le décalage du doigt s'ajoute à la nouvelle place
    if (valide && o.vise !== o.de) { this._lacheA = o.centre; o.vise.click(); } else {
      if (o.p.animate && !sansMouvement()) o.p.animate([{ transform: depuis, offset: 0 }], { duration: 250, easing: 'cubic-bezier(.32,.72,0,1)' });
    }
    this._finOnglet = Date.now(); // après le clic ci-dessus : seul celui du navigateur est ignoré
  }

  // ---- La photo passe de la tuile à la fiche, et retour ----
  // Zone occupée par une photo ; `py` : hauteur du cadrage (la grande photo est calée à 35 %).
  _zone(el) {
    const z = el.getBoundingClientRect(), p = this._page.getBoundingClientRect();
    return { x: z.left - p.left, y: z.top - p.top, w: z.width, h: z.height, r: parseFloat(getComputedStyle(el).borderRadius) || 18, py: el.classList.contains('media') && !el.querySelector('video') ? 0.35 : 0.5 };
  }

  // Trajet d'une photo entre deux zones, sans mise en page ni étirement : la photo entière change d'échelle, clip-path la recadre.
  _trajet(de, vers, iw, ih) {
    const max = Math.max(de.w / iw, de.h / ih, vers.w / iw, vers.h / ih), W = iw * max, H = ih * max;
    const images = Array.from({ length: 11 }, (_, i) => {
      const m = (c) => de[c] + ((vers[c] - de[c]) * i) / 10;
      const w = m('w'), h = m('h'), k = Math.max(w / iw, h / ih), s = k / max;
      const x = m('x') + (w - iw * k) / 2, y = m('y') + (h - ih * k) * m('py'), g = (m('x') - x) / s, t = (m('y') - y) / s;
      const n = (v) => Math.round(v * 1000) / 1000; // sans notation 1e-13 dans le CSS
      return { transform: `translate(${n(x)}px,${n(y)}px) scale(${n(s * 1000) / 1000})`, clipPath: `inset(${n(t)}px ${n(W - g - w / s)}px ${n(H - t - h / s)}px ${n(g)}px round ${n(m('r') / s)}px)` };
    });
    return { W, H, images };
  }

  _fantome(photo, zone) {
    const f = document.createElement('div');
    if (!f.animate || sansMouvement()) return null;
    f.className = 'envol'; f.style.backgroundImage = `url("${photo}")`; f._photo = photo; f._de = zone;
    Object.assign(f.style, { left: `${zone.x}px`, top: `${zone.y}px`, width: `${zone.w}px`, height: `${zone.h}px`, borderRadius: `${zone.r}px` });
    this._page.appendChild(f);
    return f;
  }

  // La photo vole jusqu'à `cible` (masquée le temps du vol), puis se fond dedans.
  _voler(f, cible) {
    const vers = this._zone(cible), fini = () => {
      cible.style.opacity = '';
      f.animate([{ opacity: 0 }], { duration: 140, fill: 'forwards' }).onfinish = () => f.remove();
    };
    cible.style.opacity = '0';
    const im = new Image(); im.src = f._photo; // ses proportions, pour la recadrer sans l'étirer
    Promise.resolve().then(() => im.decode()).then(() => {
      const t = this._trajet(f._de, vers, im.naturalWidth, im.naturalHeight);
      Object.assign(f.style, { left: '0', top: '0', width: `${t.W}px`, height: `${t.H}px`, borderRadius: '0', backgroundSize: '100% 100%' });
      f.animate(t.images, { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'both' }).onfinish = fini;
    }).catch(fini);
  }

  _ouvrirFiche(b, x) {
    const img = b.querySelector('.img, .vign'), de = x.photo && img && this._zone(img);
    const liste = this._root.querySelector('.liste'); this._defil = liste ? liste.scrollTop : 0;
    this._rang = [...this._root.querySelectorAll(`[data-act="fiche"][data-id="${x.id}"]`)].indexOf(b);
    this._fiche(x, +b.dataset.parts || undefined);
    const f = de && this._fantome(x.photo, de), media = this._root.querySelector('.media');
    if (!f) return;
    this._root.firstChild.style.animation = 'none'; // la photo assure la continuité
    this._voler(f, media);
  }

  async _retour() {
    const r = this._r, media = this._root.querySelector('.media');
    const f = r && r.photo && media && this._fantome(r.photo, this._zone(media));
    if (this._recettes) { // la page d'avant aussitôt, déjà en place : seule la photo (ou la fiche) bouge
      if (this._origine === 'liste' || !this._c.calendrier) {
        this._liste(true);
        const avant = JSON.stringify(this._recettes);
        this._lire().then(() => { if (JSON.stringify(this._recettes) !== avant) this._majGrille(); }, () => {});
      } else this._semaine(true, true);
    } else try { await this._charger(); } catch (err) { if (f) f.remove(); throw err; }
    const liste = this._root.querySelector('.liste'); if (liste) liste.scrollTop = this._defil || 0; // la tuile revient sous le doigt
    if (!f) return;
    const tuile = r && this._root.querySelectorAll(`[data-act="fiche"][data-id="${r.id}"]`)[Math.max(0, this._rang)];
    const cible = tuile && tuile.querySelector('.img, .vign');
    if (cible) { const bloc = tuile.closest('.jour') || tuile; if (bloc.getAnimations) bloc.getAnimations().forEach((a) => a.cancel()); }
    const z = cible && cible.getBoundingClientRect(), p = this._page.getBoundingClientRect();
    if (z && z.bottom > p.top && z.top < p.bottom) this._voler(f, cible);
    else f.animate([{ opacity: 0 }], { duration: 200, fill: 'forwards' }).onfinish = () => f.remove();
  }

  // Grande coche qui se dessine au centre : l'envoi a réussi.
  _reussite() {
    const d = document.createElement('div'); d.className = 'succes'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = svg(I.coche, 68, 2.6);
    this._page.appendChild(d);
    setTimeout(() => d.remove(), 1300);
  }

  // Arrivée d'une page : les éléments montent en fondu, l'un après l'autre. Pas rejouée par une simple mise à jour (recherche, retrait).
  _apparaitre(sel, depart = 'translateY(8px)') {
    if (sansMouvement()) return;
    this._root.querySelectorAll(sel).forEach((el, i) => i < 18 && el.animate && el.animate( // au-delà c'est hors écran
      [{ opacity: 0, transform: depart, offset: 0 }], // pas d'arrivée imposée : les jours passés restent estompés
      { duration: 220, delay: Math.min(i, 6) * 25, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }));
  }

  // « Type » et « personne » vivent dans `tags` (reconnus par leur nom) ; les autres tags restent libres.
  _rangerTags(r) {
    const t = r.tags || [], estPers = (x) => this._personnes().some((p) => sansAccent(p) === sansAccent(x)), type = t.find((x) => Object.hasOwn(TYPES, sansAccent(x)));
    return { type, pers: t.filter(estPers), autres: t.filter((x) => x !== type && !estPers(x)) };
  }

  // Étiquettes de la fiche : les listes déroulantes de la page Recettes, à cocher, enregistrées à chaque choix.
  _etiquettes(r) {
    const { type, pers } = this._rangerTags(r), cuis = cuisinesDe(r);
    const listes = [
      ['saisons', 'Saison', '🗓️', ORDRE_SAISONS.map((k) => [k, SAISONS[k], ICONES_SAISON[k], (r.saisons || []).includes(k)])],
      ['cuisine', 'Cuisine', '🌍', [...new Set([...this._cuisines(), ...cuis])].map((c) => [c, c, ICONES_CUISINE[sansAccent(c)] || '🍴', cuis.includes(c)])],
      ['type', 'Type de plat', '🍽️', Object.entries(TYPES).map(([k, l]) => [l, l, ICONES_TYPE[k], !!type && sansAccent(type) === k])],
      ...(this._personnes().length ? [['pers', 'Personnes', '👥', this._personnes().map((p) => [p, p, AVATARS[sansAccent(p)] ? `<img src="${AVATARS[sansAccent(p)]}" width="30" height="30" alt="">` : '🙂', pers.some((x) => sansAccent(x) === sansAccent(p))])]] : []),
    ];
    const autre = '<div class="libre"><input class="et-nv" type="text" maxlength="40" placeholder="Autre cuisine" aria-label="Ajouter une cuisine" enterkeyhint="done" autocomplete="off"><button data-act="et-cuisine">Ajouter</button></div>';
    return listes.map(([g, titre, icone, options]) => {
      const on = options.filter((o) => o[3]), plusieurs = on.length > 1;
      const valeur = plusieurs ? `${on.length} ${{ saisons: 'saisons', cuisine: 'cuisines', type: 'types', pers: 'personnes' }[g]}` : on.length ? esc(on[0][1]) : '—';
      return `<div class="deroule" data-g="${g}"><button class="pastille" data-act="menu" aria-expanded="false" aria-label="${titre} : ${on.length ? esc(on.map((o) => o[1]).join(', ')) : 'aucun choix'}"><span class="ic" aria-hidden="true">${on.length === 1 ? on[0][2] : icone}</span><b>${valeur}</b>${svg(I.suivant, 16, 2.4)}</button><div class="filtres" role="group" aria-label="${titre}" hidden>${options.map(([v, lib, ic, coche]) => `<button data-act="et-choix" data-g="${g}" data-v="${esc(v)}" aria-pressed="${coche}"><span class="ic" aria-hidden="true">${ic}</span><span class="lib">${esc(lib)}</span><span class="coche" aria-hidden="true">${coche ? '✓' : ''}</span></button>`).join('')}${g === 'cuisine' ? autre : ''}</div></div>`;
    }).join('');
  }

  // Sous le titre : les tags libres (mijoté, week-end…) puis l'origine (« Reel Instagram »).
  _sousTitre(r) {
    const txt = [...this._rangerTags(r).autres, r.source ? source(r.source) : ''].filter(Boolean).map(esc).join(' · ');
    return txt ? `<div class="sous-l"><p class="sous">${txt}</p></div>` : '';
  }

  _boutons(r) {
    return `<div class="actions"><button class="pastille notes-b" data-act="notes" aria-label="Notes${r.memo ? ' (une note enregistrée)' : ''}">${svg(I.note, 18, 2)}Notes${r.memo ? '<i class="pt" aria-hidden="true"></i>' : ''}</button>
      ${this._c.liste_courses ? `<button class="pastille" data-act="courses">${svg(I.panier, 18)}Courses</button>` : ''}
      ${this._c.calendrier ? `<button class="pastille" data-act="planning">${svg(I.agenda, 18)}Planning</button>` : ''}
      ${this._c.congelateur ? `<button class="pastille" data-act="congeler">${svg(I.flocon, 18)}Congeler</button>` : ''}</div>`;
  }

  // Mémo libre de la recette, enregistré à la sortie du champ (et à la fermeture) dans `memo`. `notes` (commentaire d’extraction) est seulement affiché.
  _notes() {
    const r = this._r;
    this._modal(`Notes · ${r.nom}`, `<textarea class="m-champ notes-champ" rows="9" maxlength="2000" placeholder="Un mémo pour la prochaine fois : cuisson, astuce, ce qu'on change…" aria-label="Notes sur la recette">${esc(this._brouillons?.[r.id] ?? r.memo ?? '')}</textarea><p class="note nt-etat" role="status" style="margin:0">Enregistré automatiquement.</p>${r.notes ? `<div class="nt-extrait"><b>À l’extraction de la recette</b>${esc(r.notes)}</div>` : ''}`);
  }

  async _notesEnregistrer(champ) {
    const r = this._r, v = champ.value.trim();
    if (v === (r.memo || '')) { if (this._brouillons) delete this._brouillons[r.id]; return; }
    // shortcut: brouillon gardé en mémoire seulement (perdu au rechargement de la page).
    (this._brouillons = this._brouillons || {})[r.id] = champ.value;
    try {
      await this._hass.callService('recettes', 'modifier', { id: r.id, memo: v || null }, undefined, false, true); // null : plus de note
      if (v) r.memo = v; else delete r.memo;
      delete this._brouillons[r.id];
      const z = this._root.querySelector('.actions'); if (z && this._vue === 'fiche' && this._r === r) z.outerHTML = this._boutons(r);
      const e = this._root.querySelector('.nt-etat'); if (e) e.textContent = 'Enregistré ✓';
    } catch (err) { this._message(`Note non enregistrée, rouvre « Notes » pour réessayer. ${(err && err.message) || ''}`); }
  }

  // Redessine les étiquettes en laissant ouverte la liste où l'on coche.
  _majEtiquettes() {
    const z = this._root.querySelector('.etiq'); if (!z || this._vue !== 'fiche') return;
    const o = z.querySelector('[aria-expanded="true"]'), g = o && o.parentElement.dataset.g;
    z.innerHTML = this._etiquettes(this._r);
    const d = g && z.querySelector(`.deroule[data-g="${g}"]`); if (d) { d.firstElementChild.setAttribute('aria-expanded', 'true'); d.lastElementChild.hidden = false; }
  }

  async _etChoisir(g, v) {
    const r = this._r, { type, pers, autres } = this._rangerTags(r), avant = { saisons: r.saisons, cuisine: r.cuisine, tags: r.tags }, champ = g === 'saisons' || g === 'cuisine' ? g : 'tags', egal = (x) => sansAccent(x) === sansAccent(v);
    const bascule = (l) => (l.some(egal) ? l.filter((x) => !egal(x)) : [...l, v]), data = { id: r.id };
    if (g === 'saisons') r.saisons = data.saisons = bascule(r.saisons || []);
    else if (g === 'cuisine') { const c = bascule(cuisinesDe(r)); data.cuisine = c.length ? c : null; if (c.length) r.cuisine = c; else delete r.cuisine; } // null : plus de cuisine
    else r.tags = data.tags = [...autres, ...(g === 'type' ? (type && egal(type) ? [] : [v]) : type ? [type] : []), ...(g === 'pers' ? bascule(pers) : pers)]; // un seul type
    this._majEtiquettes();
    try { await this._hass.callService('recettes', 'modifier', data, undefined, false, true); } catch (e) {
      if (avant[champ] === undefined) delete r[champ]; else r[champ] = avant[champ]; // seulement le champ refusé : un autre choix a pu passer entre-temps
      this._majEtiquettes(); this._message((e && e.message) || 'Enregistrement impossible.');
    }
  }

  _etCuisine() {
    const i = this._root.querySelector('.et-nv'), v = i && i.value.trim().replace(/\s+/g, ' '); if (!v) return;
    const deja = [...this._cuisines(), ...cuisinesDe(this._r)].find((c) => sansAccent(c) === sansAccent(v));
    i.value = '';
    if (!cuisinesDe(this._r).some((c) => sansAccent(c) === sansAccent(v))) this._etChoisir('cuisine', deja || v);
  }

  // Cuisines présentes, les plus fréquentes d'abord ; le filtre choisi qui n'existe plus retombe sur « Toutes ».
  _cuisines() {
    const m = new Map();
    for (const r of this._recettes) for (const c of cuisinesDe(r)) m.set(c, (m.get(c) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map((x) => x[0]);
  }
  _cuisineActive() { const cs = this._cuisines(); return this._recettes.length >= SEUIL_FILTRES && cs.length >= 2 && cs.includes(this._cuisineF) ? this._cuisineF : 'tout'; } // même condition que la rangée de pastilles
  _personnes() { return this._c.personnes || []; }
  _persActive() { return this._recettes.length >= SEUIL_FILTRES && this._personnes().includes(this._persF) ? this._persF : 'tout'; }
  _memoFiltre() { try { sessionStorage.setItem(CLE_FILTRE, JSON.stringify({ f: this._filtre, c: this._cuisineF, t: this._typeF, p: this._persF, o: this._tri, saison: saisonDuMois(new Date().getMonth()) })); } catch (x) { /* mémoire seule */ } }

  _triActif() { return this._tri === 'oublie' && !this._c.calendrier ? 'az' : this._tri; }

  // La liste arrive déjà par nom ; le tri est stable, donc les ex æquo restent de A à Z.
  _trier(rs) {
    const t = this._triActif(), h = this._historique || new Map();
    if (t === 'recent') return [...rs].sort((a, b) => String(b.cree_le || '').localeCompare(String(a.cree_le || '')));
    if (t === 'rapide') return [...rs].sort((a, b) => (tempsTotal(a) || Infinity) - (tempsTotal(b) || Infinity) || 0); // durée inconnue : à la fin
    if (t === 'oublie') return [...rs].sort((a, b) => (h.get(a.id) || '').localeCompare(h.get(b.id) || '')); // jamais faites d'abord
    return rs;
  }

  // Dernier repas de chaque recette sur un an (et les deux semaines à venir : déjà prévue = pas oubliée).
  async _chargerHistorique() {
    const d = new Date(), f = new Date(); d.setDate(d.getDate() - 365); f.setDate(f.getDate() + 14);
    let evs;
    try { evs = await lireRepas(this._hass, this._c.calendrier, d, f); } catch (err) { this._message('Historique du planning indisponible.'); return; }
    const h = new Map();
    for (const e of evs) {
      const lien = /recette:([0-9a-f]+)/.exec(e.description || ''), quand = e.start.toISOString();
      if (lien && quand > (h.get(lien[1]) || '')) h.set(lien[1], quand);
    }
    this._historique = h; this._majGrille();
  }

  _liste(fixe) {
    this._vue = 'liste'; this._origine = 'liste'; this._eveil(false);
    const rs = this._recettes;
    if (!rs.length) return this._afficher(`<div class="centre"><b style="color:var(--t);font-size:22px">Aucune recette</b><span>Les recettes ajoutées apparaîtront ici.</span></div>`);
    const ici = saisonDuMois(new Date().getMonth());
    const cs = this._cuisines();
    const filtres = rs.length < SEUIL_FILTRES ? '' : `<div class="rangs">${this._liste1('Tri', 'tri', 'o', Object.entries(TRIS).filter(([v]) => v !== 'oublie' || this._c.calendrier).map(([v, [lib, icone]]) => [v, lib, icone]))}${this._liste1('Saison', 'filtre', 'f', [['tout', 'Tout', '🗓️'], ...ORDRE_SAISONS.map((f) => [f, SAISONS[f], ICONES_SAISON[f], f === ici])])}${cs.length < 2 ? '' : this._liste1('Cuisine', 'cuisine', 'c', [['tout', 'Toutes', '🌍'], ...cs.map((c) => [c, c, ICONES_CUISINE[sansAccent(c)] || '🍴'])])}${this._liste1('Type de plat', 'type', 't', [['tout', 'Tout', '🍽️'], ...Object.entries(TYPES).map(([v, lib]) => [v, lib, ICONES_TYPE[v]])])}${this._personnes().length ? this._liste1('Personnes', 'personne', 'p', [['tout', 'Toutes', '👥'], ...this._personnes().map((p) => [p, p, AVATARS[sansAccent(p)] ? `<img src="${AVATARS[sansAccent(p)]}" width="30" height="30" alt="">` : '🙂'])]) : ''}<button class="pastille raz" data-act="tout-filtres" aria-label="Réinitialiser les filtres" hidden>↺</button></div>`;
    this._afficher(`<div class="liste">
      <div class="tete" data-menu="p-recettes"><div class="halo"><h1>Recettes</h1><p class="compte"></p></div>
        <div class="outils"><button class="pastille" data-act="importer">Importer un lien</button>
          <div class="pastille cherche"><label>${svg(I.loupe)}<input type="search" placeholder="Rechercher" aria-label="Rechercher une recette, un ingrédient" autocomplete="off" enterkeyhint="search" value="${esc(this._recherche)}"></label><button data-act="effacer" aria-label="Effacer la recherche" ${this._recherche ? '' : 'hidden'}><span>${svg(I.fermer, 16, 2.4)}</span></button></div></div></div>
      ${filtres}<div class="grille"></div></div>`);
    this._majGrille();
    if (filtres && this._triActif() === 'oublie') this._chargerHistorique();
    if (!fixe) this._apparaitre('.rangs, .tuile, .grille .vide');
  }

  // Une liste déroulante : un bouton (choix en cours) et ses options, masquées.
  _liste1(titre, act, attr, options) {
    return `<div class="deroule"><button class="pastille" data-act="menu" aria-expanded="false"><span class="ic" aria-hidden="true"></span>${act === 'tri' ? '' : titre + ' : '}<b></b>${svg(I.suivant, 16, 2.4)}</button><div class="filtres" role="group" aria-label="${titre}" hidden>${options.map(([v, lib, icone, deSaison]) => `<button data-act="${act}" data-${attr}="${esc(v)}"><span class="ic" aria-hidden="true">${icone}</span><span class="lib">${esc(lib)}</span>${deSaison ? '<span class="ici">de saison</span>' : ''}</button>`).join('')}</div></div>`;
  }

  // Ouvre la liste donnée (la referme si elle est ouverte) et ferme les autres ; `null` ferme tout.
  _derouler(d) {
    [...this._root.querySelectorAll('.deroule'), ...(this._agentEl ? [this._agentEl] : [])].forEach((x) => {
      const [b, liste] = x.children, etait = b.getAttribute('aria-expanded') === 'true', ouvrir = x === d && !etait;
      if (!ouvrir && !etait) return;
      b.setAttribute('aria-expanded', String(ouvrir));
      const anime = !!b.animate && !sansMouvement(), choix = [...liste.children];
      const enRoute = anime && !liste.hidden; // relancée en route : forme et opacités repartent de ce qu'on voit
      const depuis = enRoute ? getComputedStyle(liste).transform : 'none', op = enRoute ? getComputedStyle(liste).opacity : 1;
      const ops = choix.map((o) => (enRoute ? getComputedStyle(o).opacity : 0));
      for (const el of [liste, ...choix]) if (el.getAnimations) el.getAnimations().forEach((a) => a.cancel());
      liste.style.pointerEvents = ouvrir ? '' : 'none';
      if (!anime) { liste.hidden = !ouvrir; return; }
      liste.hidden = false;
      // La liste gonfle depuis le bouton : sa taille et sa place au départ, puis elle s'étire avec un léger rebond.
      const petit = `translateY(${b.offsetTop - liste.offsetTop}px) scale(${b.offsetWidth / liste.offsetWidth || 1},${b.offsetHeight / liste.offsetHeight || 0.2})`;
      if (!ouvrir) {
        choix.forEach((o, i) => o.animate([{ opacity: ops[i] }, { opacity: 0 }], { duration: 80, fill: 'forwards' }));
        liste.animate([{ transform: depuis, opacity: op }, { opacity: op, offset: 0.7 }, { transform: petit, opacity: 0 }], { duration: 200, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' }).onfinish = () => { liste.hidden = true; };
        return;
      }
      b.animate([{ transform: 'scale(.94)', offset: 0 }], { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' });
      liste.animate([{ transform: depuis === 'none' ? petit : depuis, opacity: op, offset: 0 }], { duration: 250, easing: 'cubic-bezier(.34,1.3,.64,1)' });
      choix.forEach((o, i) => o.animate([{ opacity: ops[i], offset: 0 }], { duration: 120, delay: enRoute ? 0 : 60, fill: 'backwards' })); // le texte, étiré au départ, n'apparaît qu'ensuite
    });
  }

  // Recherche : nom, ingrédients et étiquettes, tous les mots, sans accents ; elle ignore le filtre de saison.
  _visibles() {
    const mots = sansAccent(this._recherche).split(/\s+/).filter(Boolean), rs = this._recettes;
    if (mots.length) return rs.filter((r) => { const t = sansAccent([r.nom, ...cuisinesDe(r), ...(r.tags || []), ...r.ingredients.map((i) => i.texte)].join(' ')); return mots.every((m) => t.includes(m)); });
    const f = rs.length < SEUIL_FILTRES ? 'tout' : this._filtre, c = this._cuisineActive(), t = rs.length < SEUIL_FILTRES ? 'tout' : this._typeF;
    const p = this._persActive();
    return rs.filter((r) => (p === 'tout' || (r.tags || []).some((x) => sansAccent(x) === sansAccent(p))) && (t === 'tout' || (r.tags || []).some((x) => sansAccent(x) === t)) && (f === 'tout' || !(r.saisons || []).length || r.saisons.includes(f)) && (c === 'tout' || cuisinesDe(r).includes(c))); // « toute l'année » va avec chaque saison
  }

  _majGrille() {
    const g = this._root.querySelector('.grille'); if (!g) return;
    const cherche = this._recherche.trim(), rs = this._recettes.length < SEUIL_FILTRES ? this._visibles() : this._trier(this._visibles()), n = rs.length, f = this._recettes.length < SEUIL_FILTRES ? 'tout' : this._filtre, c = this._cuisineActive(), ici = saisonDuMois(new Date().getMonth()), t = this._recettes.length < SEUIL_FILTRES ? 'tout' : this._typeF;
    const p = this._persActive(), choix = { filtre: f, cuisine: c, type: t, personne: p };
    this._root.querySelectorAll('.filtres button').forEach((b) => {
      const d = b.dataset, tri = d.act === 'tri', ok = tri ? d.o === this._triActif() : choix[d.act] === (d.f || d.c || d.t || d.p);
      b.setAttribute('aria-pressed', String((tri || !cherche) && ok));
      if (!ok) return;
      const bouton = b.closest('.deroule').firstElementChild;
      bouton.querySelector('b').textContent = tri ? TRIS[d.o][2] || TRIS[d.o][0] : b.querySelector('.lib').textContent;
      bouton.querySelector('.ic').innerHTML = b.querySelector('.ic').innerHTML;
      bouton.classList.toggle('actif', !tri && !cherche && choix[d.act] !== 'tout');
    });
    this._root.querySelector('.compte').textContent = cherche ? pluriel(n, 'résultat')
      : (f === 'tout' ? pluriel(n, 'recette') : `${pluriel(n, 'recette')} ${f === ici ? 'de saison' : 'pour ' + POUR_SAISON[f]}`) + (c === 'tout' ? '' : ` · ${c}`) + (t === 'tout' ? '' : ` · ${TYPES[t]}`) + (p === 'tout' ? '' : ` · ${p}`);
    this._root.querySelector('[data-act="effacer"]').hidden = !this._recherche;
    const raz = this._root.querySelector('.raz');
    if (raz) raz.hidden = !!cherche || Object.values(choix).every((v) => v === 'tout');
    g.innerHTML = n ? rs.map((r) => `
      <button class="tuile verre" hidden data-act="fiche" data-id="${esc(r.id)}">
        <div class="img" style="${r.photo ? `background-image:url('${esc(r.photo)}')` : ''}"></div>
        <div class="txt"><span class="nom">${esc(r.nom)}</span>
        <span class="meta">${[(r.preparation_min || 0) + (r.cuisson_min || 0) ? minutes((r.preparation_min || 0) + (r.cuisson_min || 0)) : '', esc(cuisinesDe(r).join(', '))].filter(Boolean).join(' · ')}</span></div>
      </button>`).join('')
      : cherche ? `<div class="vide">Aucune recette pour « ${esc(cherche)} »<button class="pastille" data-act="effacer">Effacer la recherche</button></div>`
        : `<div class="vide">Aucune recette avec ces filtres<button class="pastille" data-act="tout-filtres">Voir tout</button></div>`;
    const cle = [cherche, f, c, t, p, this._triActif()].join('|');
    if (cle !== this._cle) { this._cle = cle; this._lignes = 3; } // autre liste : on repart de 3 lignes
    this._montrer();
  }

  // Trois lignes d'abord ; les suivantes arrivent une à une quand on approche du bas.
  _montrer(defile) {
    const l = this._root.querySelector('.liste'), g = l && l.querySelector('.grille'); if (!g) return;
    const col = getComputedStyle(g).gridTemplateColumns.split(' ').length, tuiles = [...g.querySelectorAll('.tuile')];
    for (;;) {
      tuiles.forEach((x, i) => {
        const cache = i >= this._lignes * col;
        if (defile && x.hidden && !cache && x.animate && !sansMouvement()) x.animate([{ opacity: 0, transform: 'translateY(8px)', offset: 0 }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' });
        x.hidden = cache;
      });
      // tant que l'écran n'est pas rempli il n'y a rien à faire défiler : on ajoute une ligne
      if (!tuiles.length || !tuiles[tuiles.length - 1].hidden || !l.clientHeight || l.scrollHeight - l.scrollTop - l.clientHeight > 80) return;
      this._lignes++;
    }
  }

  // Page « Chez moi » : la liste durable des produits toujours à la maison (liste de tâches HA, une ligne = un produit ; décochés dans les courses).
  async _lireListe(id) {
    try { return (await this._hass.callService('todo', 'get_items', { status: ['needs_action'] }, { entity_id: id }, false, true)).response[id].items; } catch (err) { return null; }
  }

  _lireChezMoi() { return this._lireListe(this._c.chez_moi); }

  async _chezmoi() {
    this._vue = 'chezmoi'; this._eveil(false);
    this._afficher(`<div class="liste"><div class="tete" data-menu="p-chez"><div><h1>Chez moi</h1><p class="compte"></p></div></div>
      <div class="libre chez-ajout"><input class="chez-in" type="text" maxlength="60" placeholder="Ajouter un produit (huile, thym…)" aria-label="Produit toujours à la maison" enterkeyhint="done" autocomplete="off"><button class="pastille" data-act="chez-saisie">Ajouter</button></div>
      <div class="conge-liste chez-liste"></div></div>`);
    this._majChez(await this._lireChezMoi());
  }

  _majChez(items) {
    const z = this._root.querySelector('.chez-liste'); if (!z || this._vue !== 'chezmoi') return;
    const tri = items && [...items].sort((a, b) => a.summary.localeCompare(b.summary, 'fr'));
    this._maisonListe = tri && tri.map((i) => i.summary);
    this._root.querySelector('.compte').textContent = !tri ? '' : tri.length ? `${tri.length} produit${tri.length > 1 ? 's' : ''}` : 'Vide';
    z.innerHTML = !tri ? '<div class="vide">Liste « Chez moi » indisponible</div>'
      : !tri.length ? '<div class="vide">Aucun produit pour l\'instant</div>'
      : (() => {
        const emo = new Map(); // l'émoji d'un produit vient des recettes qui l'utilisent (ceux que Thomas a choisis)
        for (const r of this._recettes) for (const i of r.ingredients) if (i.emoji && !emo.has(cle(i.court || i.texte))) emo.set(cle(i.court || i.texte), i.emoji);
        const ligne = (i) => `<div class="conge-ligne"><div class="chez-nom">${emo.has(cle(i.summary)) ? `<span class="emo">${esc(emo.get(cle(i.summary)))}</span>` : ''}<b>${esc(i.summary)}</b></div><button class="pastille" data-act="chez-retirer" data-uid="${esc(i.uid)}" data-nom="${esc(i.summary)}" aria-label="Retirer ${esc(i.summary)}">Retirer</button></div>`;
        const g = {}; for (const i of tri) (g[rayon(i.summary)] = g[rayon(i.summary)] || []).push(i);
        return RAYONS_ORDRE.filter((n) => g[n]).map((n) => titreRayon(n) + g[n].map(ligne).join('')).join('');
      })();
    this._apparaitre('.conge-ligne, .conge-liste .vide');
  }

  async _chezAjouter() {
    const i = this._root.querySelector('.chez-in'), nom = i && i.value.trim().replace(/\s+/g, ' '); if (!nom) return;
    if ((this._maisonListe || []).some((s) => cle(s) === cle(nom))) return this._message('Déjà dans la liste');
    try { await this._hass.callService('todo', 'add_item', { item: nom }, { entity_id: this._c.chez_moi }); } catch (err) { return this._message('Impossible d\'ajouter : la liste ne répond pas.'); }
    i.value = ''; this._majChez(await this._lireChezMoi());
  }

  async _chezRetirer(b) {
    const nom = b.dataset.nom;
    try { await this._hass.callService('todo', 'remove_item', { item: b.dataset.uid }, { entity_id: this._c.chez_moi }); } catch (err) { return this._message('Impossible de retirer ce produit.'); }
    this._majChez(await this._lireChezMoi());
    this._proposerAnnulation({ chez: nom }, Promise.resolve(true), 'Retiré de chez moi');
  }

  // Depuis la fenêtre Courses : le produit rejoint la liste et se décoche.
  async _chezDepuisCourses(b) {
    const nom = b.dataset.nom;
    try { await this._hass.callService('todo', 'add_item', { item: nom }, { entity_id: this._c.chez_moi }); } catch (err) { return this._message('Impossible : la liste « Chez moi » ne répond pas.'); }
    if (this._maisonListe) this._maisonListe.push(nom);
    if (this._choixC) { this._choixC[nom] = false; return this._majArticles(this._recettesC); } // semaine : la ligne passe dans « Chez moi »
    b.closest('.article').querySelector('input').checked = false; b.outerHTML = '<em>chez moi</em>'; this._majPied();
  }

  // Page Congélateur : la liste HA ; « recette:<id> » = un repas cuisiné pour la famille, sinon un produit brut.
  async _congelo() {
    this._vue = 'congel'; this._eveil(false);
    this._afficher(`<div class="liste"><div class="tete" data-menu="p-congel"><div><h1>Congélateur</h1><p class="compte"></p></div></div>
      <div class="libre chez-ajout"><input class="gele-in" type="text" maxlength="60" placeholder="Ajouter un produit (saucisses, petits pois…)" aria-label="Produit à mettre au congélateur" enterkeyhint="done" autocomplete="off"><button class="pastille" data-act="gele-saisie">Ajouter</button></div>
      <div class="puces gele-sugg"></div><div class="conge-liste"></div></div>`);
    await this._majCongelo();
  }

  async _majCongelo() {
    const semaine = this._c.calendrier ? this._chargerSemaine().then(() => true, () => false) : Promise.resolve(false); // planning illisible : la liste reste
    const items = await this._lireListe(this._c.congelateur);
    const recents = (await semaine) && items ? this._aCongeler(items) : [];
    const z = this._root.querySelector('.conge-liste'); if (!z || this._vue !== 'congel') return;
    this._congelItems = items || [];
    const plats = this._congelItems.filter(platGele), bruts = this._congelItems.filter((i) => !platGele(i));
    this._geles = bruts.map((i) => i.summary);
    this._root.querySelector('.compte').textContent = !items ? '' : !items.length ? 'Vide' : [plats.length && `${plats.length} repas`, bruts.length && pluriel(bruts.length, 'produit')].filter(Boolean).join(' · ');
    const bloc = recents.length ? `<h3>Cuisiné ces 3 derniers jours</h3>${recents.map(({ r, e }) => `<div class="conge-ligne"><div><b>${esc(r.nom)}</b><span>${i18nJour(jourDe(e.jour)).toLowerCase()} ${CRENEAUX[e.creneau][2].toLowerCase()}</span></div><button class="pastille" data-act="congel-recent" data-id="${esc(r.id)}" data-jour="${e.jour}">${svg(I.flocon, 18)}Congeler</button></div>`).join('')}` : '';
    const sorti = (i) => `<button class="pastille" data-act="congel-sorti" data-uid="${esc(i.uid)}">Sorti</button>`;
    const date = (i) => (/congelé le \d+\/\d+/.exec(i.description || '') || [''])[0];
    const index = indexProduits(this._recettes);
    const produit = (i) => {
      const p = index.get(cle(i.summary)), noms = p ? [...p.recettes] : [];
      const usage = noms.length ? `${pluriel(noms.length, 'recette')} : ${noms.slice(0, 3).join(', ')}${noms.length > 3 ? '…' : ''}` : '';
      return `<div class="conge-ligne"><div class="chez-nom">${p && p.emoji ? `<span class="emo">${esc(p.emoji)}</span>` : ''}<div><b>${esc(i.summary)}</b><span>${esc([date(i), usage].filter(Boolean).join(' · '))}</span></div></div>${sorti(i)}</div>`;
    };
    const rayons = {}; for (const i of bruts) (rayons[rayon(i.summary)] = rayons[rayon(i.summary)] || []).push(i);
    const cuisines = plats.map((i) => `<div class="conge-ligne"><div><b>${esc(i.summary)}</b><span>${esc(date(i))}</span></div>${sorti(i)}</div>`).join('');
    const produits = RAYONS_ORDRE.filter((n) => rayons[n]).map((n) => titreRayon(n) + rayons[n].map(produit).join('')).join('');
    z.innerHTML = bloc + (!items ? '<div class="vide">Liste du congélateur indisponible</div>'
      : !items.length ? '<div class="vide">Le congélateur est vide</div>'
      : (cuisines ? `${recents.length || produits ? '<h3>Plats cuisinés</h3>' : ''}${cuisines}` : '') + (produits ? `<h3>Produits</h3>${produits}` : ''));
    this._apparaitre('.conge-ligne, .conge-liste .vide');
  }

  // Noms d'ingrédients des recettes qui contiennent le texte tapé : le même nom sert ensuite aux courses.
  _suggererGele(q) {
    const z = this._root.querySelector('.gele-sugg'); if (!z) return;
    const s = sansAccent(q).trim(), deja = new Set((this._geles || []).map(cle));
    const l = s.length < 2 ? [] : [...indexProduits(this._recettes)].filter(([k, p]) => !deja.has(k) && sansAccent(p.nom).includes(s)).sort((a, b) => b[1].recettes.size - a[1].recettes.size).slice(0, 6);
    z.innerHTML = l.map(([, p]) => `<button class="pastille" data-act="gele-saisie" data-nom="${esc(p.nom)}">${p.emoji ? esc(p.emoji) + ' ' : ''}${esc(p.nom)}</button>`).join('');
  }

  async _geler(texte) {
    const i = this._root.querySelector('.gele-in'), nom = String(texte || (i && i.value) || '').trim().replace(/\s+/g, ' '); if (!nom || !cle(nom)) return;
    const geles = this._geles || (this._geles = []);
    if (geles.some((x) => cle(x) === cle(nom))) return this._message('Déjà au congélateur');
    geles.push(nom); // avant l'envoi : un second toucher ne le double pas
    try { await this._hass.callService('todo', 'add_item', { item: nom, description: `congelé le ${jourMois(new Date())}` }, { entity_id: this._c.congelateur }); } catch (err) { geles.splice(geles.indexOf(nom), 1); return this._message('Impossible d\'ajouter : la liste du congélateur ne répond pas.'); }
    if (i) i.value = ''; this._suggererGele('');
    await this._majCongelo();
  }

  async _congelSortir(uid) {
    const x = (this._congelItems || []).find((i) => i.uid === uid);
    try { await this._hass.callService('todo', 'remove_item', { item: uid }, { entity_id: this._c.congelateur }); } catch (err) { return this._message('Impossible de retirer cet article de la liste.'); }
    await this._majCongelo();
    if (x) this._proposerAnnulation({ gele: { item: x.summary, ...(x.description ? { description: x.description } : {}) } }, Promise.resolve(true), 'Sorti du congélateur');
  }

  // Plats du planning des 3 derniers jours (dernier repas de chaque recette), pas encore mis au congélateur depuis.
  _aCongeler(items) {
    const jours = [0, 1, 2, 3].map((n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; });
    const cles = jours.map(cleJour), par = new Map();
    for (const e of this._repas) {
      if (!e.recette || e.restes || e.acc || e.congele || !cles.includes(e.jour)) continue;
      if (!par.has(e.recette) || par.get(e.recette).jour < e.jour) par.set(e.recette, e);
    }
    return [...par.values()].sort((a, b) => b.jour.localeCompare(a.jour)).map((e) => ({ e, r: this._recettes.find((x) => x.id === e.recette) })).filter(({ e, r }) => {
      const depuis = jours.slice(0, cles.indexOf(e.jour) + 1).map((d) => auCongelateur({ recette: e.recette, gele: jourMois(d) }));
      return r && !items.some((i) => depuis.includes(i.description));
    });
  }

  // ---- Planning : l'écran ; la lecture et l'écriture des repas sont dans PlanningRepas ----
  get _repas() { return this._agenda.liste; }

  _chargerSemaine(lundi) { return this._agenda.charger(lundi); }

  // Ouvre sur la semaine en cours (lundi → dimanche) ; `garder` : retour d'une fiche, on reste sur la semaine regardée.
  async _semaine(garder, immediat) {
    this._vue = 'semaine'; this._origine = 'semaine'; this._eveil(false);
    if (!garder || !this._lundi) this._lundi = lundiDe(new Date());
    this._afficher(`<div class="semaine">
      <div class="tete" data-menu="p-semaine"><div><h1 class="t-sem"></h1><div class="fleches"><button class="pastille" data-act="sem-prec" aria-label="Semaine précédente">${svg(I.retour, 20, 2.2)}</button><p class="compte p-sem"></p><button class="pastille" data-act="sem-suiv" aria-label="Semaine suivante">${svg(I.suivant, 20, 2.2)}</button><button class="pastille vider" data-act="vider-semaine" aria-label="Retirer tous les repas de la semaine">${svg(I.fermer, 18, 2.4)}Vider</button></div></div>
        <div class="outils">${this._c.liste_courses ? `<button class="pastille" data-act="courses-semaine" aria-label="Courses de la semaine">${svg(I.panier)}Courses</button>` : ''}</div></div>
      <div class="jours"></div></div>`);
    this._majEntete();
    const deja = immediat && this._repas; // retour d'une fiche : les repas connus sont là aussitôt, sans nouvelle apparition
    if (deja) this._majSemaine();
    this._relu = Date.now();
    try { await this._chargerSemaine(); } catch (err) {
      const j = this._root.querySelector('.jours'); if (j) j.outerHTML = `<div class="centre" style="position:static;flex:1"><b style="color:var(--t);font-size:20px">Planning indisponible</b><span>Le calendrier ${esc(this._c.calendrier)} ne répond pas.</span><button class="pastille verre" data-act="p-semaine">${svg(I.rafraichir)}Réessayer</button></div>`;
      return;
    }
    this._majSemaine();
    if (!deja) this._apparaitre('.jour');
  }

  _majEntete() {
    const r = this._root, ecart = Math.round((this._lundi - lundiDe(new Date())) / 604800000);
    const t = r.querySelector('.t-sem'), p = r.querySelector('.p-sem'), pr = r.querySelector('[data-act="sem-prec"]');
    if (t) t.textContent = ecart === 0 ? 'Cette semaine' : ecart === 1 ? 'Semaine prochaine' : ecart === -1 ? 'Semaine dernière' : `Semaine du ${this._lundi.getDate()}`;
    if (p) p.textContent = plage(this._lundi);
    r.querySelectorAll('[data-act="vider-semaine"],[data-act="courses-semaine"]').forEach((b) => { b.hidden = ecart < 0; }); // semaine passée : rien à vider ni à acheter
  }

  _changerSemaine(delta) {
    const l = new Date(this._lundi); l.setDate(l.getDate() + 7 * delta);
    this._lundi = l; this._majEntete();
    const fin = new Date(l); fin.setDate(fin.getDate() + 7);
    const chargee = this._agenda.fin && fin <= this._agenda.fin && (l >= lundiDe(new Date()) || l >= this._agenda.debut); // déjà en mémoire : affichée tout de suite, relue ensuite
    const arrivee = () => this._apparaitre('.jour', `translateX(${delta > 0 ? 40 : -40}px)`);
    if (chargee) { this._majSemaine(); arrivee(); }
    this._chargerSemaine().then(() => { this._majSemaine(); if (!chargee) arrivee(); }, () => { if (!chargee) this._message('Planning indisponible.'); });
  }

  _majSemaine() {
    const z = this._root.querySelector('.jours'); if (!z || this._vue !== 'semaine') return;
    if (this._port && this._port.actif) { this._port.maj = true; return; } // pas de reconstruction sous le doigt
    this._majEntete();
    const auj = cleJour(new Date()), semaine = cleJour(lundiDe(new Date())); // une semaine passée entière reste lisible : seuls les jours passés de celle-ci sont estompés
    const html = `<div class="autres">${joursDe(this._lundi).map((d) => { const k = cleJour(d); return `<div class="jour verre${k === auj ? ' auj' : ''}${k < auj && k >= semaine ? ' passe' : ''}" data-jour="${k}"${k === auj ? ' aria-current="date"' : ''}><div class="nomjour"><b>${majuscule(i18nJour(d))}</b><span>${d.getDate()} ${MOIS[d.getMonth()]}</span></div>${this._creneau(k, 'midi')}${this._creneau(k, 'soir')}</div>`; }).join('')}</div>`;
    if (z._html !== html) { z._html = html; z.innerHTML = html; }
  }

  _creneau(jour, cr) {
    const e = this._agenda.plat(jour, cr), lib = CRENEAUX[cr][2];
    const lecture = jour < cleJour(lundiDe(new Date())); // semaine passée : on consulte, on ne modifie pas
    if (!e && lecture) return `<div class="creneau ajout"><span class="lib">${lib}</span><span class="plus">—</span></div>`;
    if (!e) return `<button class="creneau ajout" data-act="choisir" data-jour="${jour}" data-cr="${cr}" aria-label="Ajouter un repas : ${lib}"><span class="lib">${lib}</span><span class="plus">+ Ajouter</span></button>`;
    const r = e.recette && this._recettes.find((x) => x.id === e.recette);
    const accs = this._agenda.accs(jour, cr), plus = !lecture && AVEC_ACC.includes(typeDe(r)) && accs.length < ACC_MAX;
    const cotes = accs.map((a) => `<div class="acc"><span>+ ${esc(a.titre)}</span>${lecture ? '' : `<button data-act="retirer" data-cle="${esc(a.cle)}" aria-label="Retirer l'accompagnement ${esc(a.titre)}">${svg(I.fermer, 14, 2.6)}</button>`}</div>`).join('')
      + (plus ? `<button class="acc-plus" data-act="acc" data-jour="${jour}" data-cr="${cr}">+ Accompagnement</button>` : '');
    return `<div class="creneau" data-jour="${jour}" data-cr="${cr}" data-cle="${esc(e.cle)}"><button class="plat${r && r.photo ? '' : ' sans'}" ${r ? `data-act="fiche" data-id="${esc(r.id)}"${e.parts ? ` data-parts="${e.parts}"` : ''}` : 'disabled'}>${r && r.photo ? `<span class="vign" style="background-image:url('${r.photo}')"></span>` : ''}<span class="txt"><span class="lib">${lib}</span><span class="nom">${esc(e.titre)}</span></span></button>`
      + `${lecture ? '' : `<button class="retirer" data-act="retirer" data-cle="${esc(e.cle)}" aria-label="Retirer ${lib} : ${esc(e.titre)}">${svg(I.fermer, 18, 2.4)}</button>`}${cotes}</div>`;
  }

  _choisirAcc(jour, cr) {
    const e = this._agenda.plat(jour, cr), r = e && this._recettes.find((x) => x.id === e.recette); if (!r) return;
    this._cible = { jour, cr };
    const soupe = typeDe(r) === 'soupe', pei = !soupe && cuisinesDe(r).includes('974') && !this._agenda.accs(jour, cr).length;
    const puce = (attr, lib) => `<button class="pastille" data-act="acc-poser" ${attr}>${esc(lib)}</button>`;
    const recettes = soupe ? [] : this._recettes.filter((x) => typeDe(x) === 'accompagnement');
    this._modal(`Avec · ${e.titre}`, `<div class="puces">${pei ? puce('data-noms="Riz|Grains"', 'Riz + grains') : ''}${(soupe ? ACC_SOUPE : this._c.accompagnements || ACC_SIMPLES).map((n) => puce(`data-noms="${esc(n)}"`, n)).join('')}</div>${recettes.length ? `<div><h3>Tes recettes</h3><div class="puces">${recettes.map((x) => puce(`data-id="${esc(x.id)}"`, x.nom)).join('')}</div></div>` : ''}`);
  }

  async _poserAcc(b) {
    const { jour, cr } = this._cible, e = this._agenda.plat(jour, cr), r = b.dataset.id && this._recettes.find((x) => x.id === b.dataset.id);
    const lignes = r ? [[r.nom, decrire({ acc: true, recette: r.id, parts: (e && e.parts) || this._c.convives })]] : b.dataset.noms.split('|').map((n) => [n, decrire({ acc: true })]);
    const fait = await this._agenda.poser(jour, cr, lignes, (err) => { if (err) this._message(`Impossible d'ajouter l'accompagnement : ${(err && err.message) || err}`); this._fermerModal(); });
    if (fait !== null) this._majSemaine();
  }

  // false : rien posé (refus, ou double toucher).
  async _poser(jour, cr, titre, lien) {
    const fait = await this._agenda.poser(jour, cr, [[titre, lien]], (err) => { this._fermerModal(); if (err) this._message(`Impossible d'ajouter le repas : ${(err && err.message) || err}`); });
    if (fait) this._majSemaine();
    return !!fait;
  }

  // ---- Déplacer un repas : appui long, glisser, lâcher sur une autre case (occupée : les deux s'échangent) ----
  _appui(e) {
    if (this._tiroir || this._vue !== 'semaine' || this._port || this._agenda.occupe || e.button) return;
    const c = e.target.closest('.creneau'); if (!c || !c.dataset.cle || !c.querySelector('.retirer') || e.target.closest('.retirer, .acc, .acc-plus')) return; // sans croix (semaine passée) : pas de déplacement
    const p = this._port = { c, id: e.pointerId, x: e.clientX, y: e.clientY, actif: false, cible: null };
    p.t = setTimeout(() => {
      p.actif = true; c.classList.add('porte'); c.closest('.jour').style.zIndex = 5;
      if (c.setPointerCapture) try { c.setPointerCapture(p.id); } catch (x) { /* pointeur déjà relâché */ }
    }, APPUI_LONG_MS);
  }

  _porter(e) {
    const p = this._port; if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.actif) { if (Math.hypot(dx, dy) > 10) { clearTimeout(p.t); this._port = null; } return; }
    p.c.style.transform = `translate(${dx}px,${dy}px)`; // collé au doigt : aucune transition
    const cible = [...this._root.querySelectorAll('.creneau')].find((x) => { if (x === p.c) return false; const r = x.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }) || null;
    if (cible === p.cible) return;
    if (p.cible) p.cible.classList.remove('cible');
    if (cible) cible.classList.add('cible');
    p.cible = cible;
  }

  _lacher(e, valide) {
    const p = this._port; if (!p || (e && e.pointerId !== p.id)) return;
    clearTimeout(p.t); this._port = null;
    if (!p.actif) return;
    this._finPort = Date.now(); // le « clic » qui suit n'ouvre pas la recette
    if (p.cible) p.cible.classList.remove('cible');
    const de = p.c.style.transform, depose = valide && p.cible;
    const avant = depose && new Map([...this._root.querySelectorAll('.creneau[data-cle]')].map((x) => [x.dataset.cle, x.getBoundingClientRect()]));
    p.c.classList.remove('porte'); p.c.style.transform = ''; p.c.closest('.jour').style.zIndex = '';
    if (depose) { this._deplacer(p.c.dataset.cle, p.cible.dataset.jour, p.cible.dataset.cr); this._rejoindre(avant, p.c.dataset.cle); return; }
    if (p.maj) this._majSemaine(); // le planning a été relu pendant le déplacement
    else if (p.c.animate && !sansMouvement()) p.c.animate([{ transform: de, offset: 0 }], { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' });
  }

  // Après la reconstruction : chaque carte déplacée part de son ancienne position.
  _rejoindre(avant, portee) {
    if (sansMouvement()) return;
    this._root.querySelectorAll('.creneau[data-cle]').forEach((el) => {
      const a = avant.get(el.dataset.cle); if (!a || !el.animate) return;
      const r = el.getBoundingClientRect(), dx = a.left - r.left, dy = a.top - r.top; if (!dx && !dy) return;
      const jour = el.closest('.jour'); el.style.zIndex = jour.style.zIndex = el.dataset.cle === portee ? 6 : 5;
      el.animate([{ transform: `translate(${dx}px,${dy}px)`, offset: 0 }], { duration: 250, easing: 'cubic-bezier(.77,0,.175,1)' }).onfinish = () => { el.style.zIndex = jour.style.zIndex = ''; };
    });
  }

  _deplacer(cle, jour, cr) {
    const fini = this._agenda.deplacer(cle, jour, cr, () => this._majSemaine(), (err) => this._message(`Impossible de déplacer le repas : ${(err && err.message) || err}`));
    return fini ? fini.then(() => this._majSemaine()) : this._majSemaine();
  }

  // Fenêtre « ajouter un repas » pour un créneau : recette, restes d'un repas récent, ou texte libre.
  _choisir(jour, cr) {
    this._cible = { jour, cr };
    const d = jourDe(jour), avant = new Date(d); avant.setDate(avant.getDate() - 3);
    const restes = [...new Map(this._repas.filter((e) => e.recette && !e.restes && !e.acc && jourDe(e.jour) >= avant && (e.jour < jour || (e.jour === jour && cr === 'soir' && e.creneau === 'midi')))
      .map((e) => [e.recette, e])).values()].map((e) => this._recettes.find((x) => x.id === e.recette)).filter(Boolean);
    this._modal(`${majuscule(i18nJour(d))} ${d.getDate()} · ${CRENEAUX[cr][2]}`, `
      <div><h3>Autre chose</h3><div class="libre"><input type="text" placeholder="Pizza, resto, sandwich…" aria-label="Repas libre" enterkeyhint="done"><button class="pastille" data-act="poser-libre">Ajouter</button></div></div>
      <div class="congel"></div>
      ${restes.length ? `<div><h3>Restes</h3><div class="puces">${restes.map((r) => `<button class="pastille" data-act="poser-restes" data-id="${esc(r.id)}">Restes de ${esc(r.nom)}</button>`).join('')}</div></div>` : ''}
      <div><h3>Une recette</h3><div class="libre" style="margin-bottom:12px"><input class="cherche-m" type="search" placeholder="Rechercher" aria-label="Rechercher une recette" autocomplete="off"></div><div class="mini-grille"></div></div>`);
    this._majMini('');
    if (this._c.congelateur) this._chargerCongel();
  }

  // Un article de la liste = un repas ; la description porte « recette:<id> ».
  async _chargerCongel() {
    const modal = this._calque.firstChild; let items = [];
    try { items = (await this._hass.callService('todo', 'get_items', { status: ['needs_action'] }, { entity_id: this._c.congelateur }, false, true)).response[this._c.congelateur].items; } catch (err) { return; } // liste illisible : le choix n'apparaît pas
    const z = this._calque.querySelector('.congel'); if (!z || this._calque.firstChild !== modal) return;
    const par = new Map();
    for (const i of items) { const m = /recette:([0-9a-f]+)/.exec(i.description || ''), r = m && this._recettes.find((x) => x.id === m[1]); if (r && !par.has(r.id)) par.set(r.id, { r, uid: i.uid, n: 0, gele: (/congelé le (\d+\/\d+)/.exec(i.description) || [])[1] }); if (r) par.get(r.id).n++; } // gele : la date de la première portion, celle qui sortira
    if (par.size) z.innerHTML = `<h3>Du congélateur</h3><div class="puces">${[...par.values()].map((c) => `<button class="pastille" data-act="poser-congel" data-id="${esc(c.r.id)}" data-uid="${esc(c.uid)}" data-gele="${esc(c.gele || '')}">${esc(c.r.nom)}${c.n > 1 ? ` · ${c.n}` : ''}</button>`).join('')}</div>`;
  }

  // Fin du mode cuisine : combien de repas partent au congélateur.
  _congeler(r, jour) {
    this._k = 1; this._congelJour = jour;
    this._modal('Au congélateur ?', `<p class="note" style="margin:0">Un repas = ce qu'il faut pour toute la famille.</p><div class="libre"><b class="parts"><button data-act="congel-moins" aria-label="Un repas de moins">−</button><span>1</span><button data-act="congel-plus" aria-label="Un repas de plus">+</button></b></div>`,
      '<div class="pied"><span class="info"></span><button class="go" data-act="congel-ok">Ajouter</button></div>');
    this._congelR = r;
  }

  async _congelOk() {
    const b = this._calque.querySelector('[data-act="congel-ok"]'); if (!b || b.disabled) return;
    b.disabled = true; // un second toucher ne double pas les repas
    const r = this._congelR, k = this._k, gele = jourMois(this._congelJour ? jourDe(this._congelJour) : new Date()); let ok = 0;
    for (let i = 0; i < k; i++) {
      try { await this._hass.callService('todo', 'add_item', { item: r.nom, description: auCongelateur({ recette: r.id, gele }) }, { entity_id: this._c.congelateur }); ok++; } catch (err) { break; }
    }
    this._fermerModal();
    this._message(ok === k ? `${pluriel(ok, 'repas')} au congélateur` : `${ok} sur ${k} repas ajoutés : la liste du congélateur ne répond pas.`);
    if (this._vue === 'congel') this._congelo();
  }

  _majMini(q) {
    const g = this._calque.querySelector('.mini-grille'); if (!g) return;
    const mots = sansAccent(q).split(/\s+/).filter(Boolean), ici = saisonDuMois(new Date().getMonth());
    const rs = this._recettes.filter((r) => { const t = sansAccent([r.nom, ...cuisinesDe(r), ...(r.tags || []), ...r.ingredients.map((i) => i.texte)].join(' ')); return mots.every((m) => t.includes(m)); })
      .sort((a, b) => Number(b.saisons && b.saisons.includes(ici)) - Number(a.saisons && a.saisons.includes(ici))); // de saison d'abord
    g.innerHTML = rs.length ? rs.map((r) => `<button class="mini" data-act="poser-recette" data-id="${esc(r.id)}"><div class="img" style="${r.photo ? `background-image:url('${r.photo}')` : ''}"></div><span>${esc(r.nom)}</span></button>`).join('')
      : `<p class="note" style="margin:0">Aucune recette pour « ${esc(q.trim())} »</p>`;
  }

  _poserLibre() {
    const i = this._calque.querySelector('.libre input:not(.cherche-m)'), t = i && i.value.trim();
    if (!t) { if (i) i.focus(); return; }
    this._poser(this._cible.jour, this._cible.cr, t.slice(0, 80), '');
  }

  // ---- Agent IA : conversation avec l'agent de l'option `agent`, gardée tant que la carte reste ouverte ----
  _agent() {
    return `<div class="deroule agent cache"><button class="pastille" data-act="menu" aria-expanded="false" aria-label="Agent IA"><span class="raton">${RATON}</span></button><div class="chat" role="group" aria-label="Conversation avec Herbert" hidden><div class="fil" role="log">${this._fil()}</div><div class="questions"><button class="question" data-act="question">On mange quoi cette semaine ?</button><button class="question" data-act="question">Cuisiner avec ce que j'ai</button></div><div class="saisie"><input class="demande" type="text" maxlength="800" placeholder="Écris à Herbert…" aria-label="Message à Herbert" enterkeyhint="send"><button class="envoi" data-act="demander" aria-label="Envoyer">${svg(I.envoi, 22, 2.4)}</button></div></div></div>`;
  }

  _fil() {
    const bulles = (this._chat || []).map((m) => (m.moi ? `<p class="msg moi"><span>${esc(m.texte)}</span></p>` : herbert(m.texte))).join('');
    return (bulles || herbert('Qu\u2019est-ce qu\u2019on mange ? Demande-moi.')) + (this._attend ? '<p class="msg ia attend" role="status" aria-label="Herbert réfléchit"><i></i><i></i><i></i></p>' : '');
  }

  _majChat(taper) {
    const fil = this._page.querySelector('.fil'); if (!fil) return;
    fil.innerHTML = this._fil();
    const bulle = taper && fil.lastElementChild.querySelector('span'), texte = bulle && bulle.textContent;
    if (bulle && bulle.animate && !sansMouvement()) { // frappe en direct, une seconde et demie au plus
      let n = 0;
      const pas = Math.max(2, Math.ceil(texte.length / 90));
      const frappe = () => { if (!bulle.isConnected) return; n += pas; bulle.textContent = texte.slice(0, n); fil.scrollTop = fil.scrollHeight; if (n < texte.length) requestAnimationFrame(frappe); };
      bulle.textContent = ''; frappe();
    }
    fil.scrollTop = fil.scrollHeight;
  }

  // Le panneau reste dans la page : décalé à gauche s'il dépasse, il gonfle quand même depuis son bouton.
  _placerChat(d) {
    const [b, chat] = d.children, large = this._page.clientWidth, w = Math.min(460, large - 32);
    const g = b.getBoundingClientRect().left - this._page.getBoundingClientRect().left, dec = Math.min(0, large - 16 - g - w);
    chat.style.width = `${w}px`; chat.style.left = `${dec}px`;
    chat.style.transformOrigin = dec && b.offsetWidth < w ? `${-dec / (1 - b.offsetWidth / w)}px top` : 'top left';
  }

  async _demander(question) {
    const champ = this._page.querySelector('.demande'), text = question || (champ && champ.value.trim());
    if (!text || this._attend) return;
    if (!question) champ.value = ''; // la question toute faite laisse le brouillon en place
    (this._chat = this._chat || []).push({ moi: true, texte: text });
    this._attend = true; this._majChat();
    let texte = null;
    try {
      const rep = (await this._hass.callService('conversation', 'process', { agent_id: this._c.agent, text, language: 'fr', ...(this._conversation ? { conversation_id: this._conversation } : {}) }, undefined, false, true)).response;
      if (rep.response.response_type !== 'error') { // en erreur, le « discours » est le message brut du fournisseur
        this._conversation = rep.conversation_id;
        texte = rep.response.speech.plain.speech.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^\s*[*-]\s+/gm, '• ');
      }
    } catch (err) { /* réseau ou agent absent : même message */ }
    this._attend = false;
    this._chat.push({ texte: texte || "L'IA n'a pas répondu. Réessaie dans un instant." });
    this._majChat(true);
    const ici = this._page.querySelector('.demande');
    if (!texte && ici && !ici.value) ici.value = text; // prêt à renvoyer
    if (this._lundi) { try { await this._chargerSemaine(); this._majSemaine(); } catch (err) { /* planning relu plus tard */ } } // l'agent a pu écrire au calendrier
  }

  // Depuis une fiche : choisir le jour et le créneau.
  async _planning(r) {
    const vue = this._vue;
    try { await this._chargerSemaine(); } catch (err) { this._message('Planning indisponible.'); return; }
    if (this._vue !== vue || this._r !== r) return;
    this._planSem = lundiDe(new Date()); // la semaine en cours, de lundi à dimanche
    this._modal(`Planifier · ${r.nom}`, '<div class="plan-sem"></div>');
    this._majPlanSem();
  }

  // Une semaine de lundi à dimanche ; ↑ et ↓ changent de semaine (pas de retour avant la semaine en cours, les jours passés sont grisés).
  _majPlanSem() {
    const z = this._calque.querySelector('.plan-sem'); if (!z) return;
    const auj = cleJour(new Date()), ecart = Math.round((this._planSem - lundiDe(new Date())) / 604800000);
    const fl = (d, icone, lib) => `<button class="pastille plan-fl" data-act="plan-sem" data-d="${d}" aria-label="${lib}" ${d < 0 && ecart <= 0 ? 'disabled' : ''}>${svg(icone, 22, 2.4)}</button>`; // flèche seule : le libellé reste pour les lecteurs d'écran
    z.innerHTML = `<div class="grille-creneaux">${fl(-1, I.fhaut, 'Semaine précédente')}<p class="plan-titre">${plage(this._planSem)}</p>${joursDe(this._planSem).map((d) => `<b>${cleJour(d) === auj ? "Aujourd'hui" : majuscule(i18nJour(d)) + ' ' + d.getDate()}</b>${['midi', 'soir'].map((cr) => {
      const k = cleJour(d), e = this._agenda.plat(k, cr);
      return k < auj ? `<button disabled>${CRENEAUX[cr][2]}</button>` : e ? `<button disabled>${CRENEAUX[cr][2]} · ${esc(e.titre)}</button>` : `<button data-act="poser-ici" data-jour="${k}" data-cr="${cr}">${svg(I.agenda, 18)}${CRENEAUX[cr][2]}</button>`;
    }).join('')}`).join('')}${fl(1, I.fbas, 'Semaine suivante')}</div>`; // les flèches sont dans la grille : ↑ juste au-dessus de « Lundi », ↓ juste sous « Dimanche"
  }

  async _changerPlanSem(delta) {
    const l = new Date(this._planSem); l.setDate(l.getDate() + 7 * delta);
    if (l < lundiDe(new Date())) return;
    this._planSem = l; this._majPlanSem(); // la semaine s'affiche tout de suite, le calendrier suit si elle dépasse ce qui est chargé
    const fin = new Date(l); fin.setDate(fin.getDate() + 7);
    if (this._agenda.fin && fin <= this._agenda.fin) return;
    try { await this._chargerSemaine(new Date(Math.max(l, this._lundi || 0))); } catch (err) { return this._message('Planning indisponible.'); }
    if (this._planSem === l) this._majPlanSem();
  }

  // ---- Courses : liste HA (Alexa), noms courts, sans doublon ----
  // Avec `chez_moi`, la liste de tâches HA fait foi (sauf si elle est illisible : on retombe sur `a_la_maison` ou les 7 produits par défaut).
  async _courses(recettes, titre, semaine) {
    if (!semaine) { this._choixC = null; this._libresC = []; }
    const vue = this._vue;
    // Les trois lectures partent ensemble : un seul aller-retour au lieu de trois à la suite (sensible par grisfamily.com).
    const [rep, maison, hab, gele] = await Promise.all([
      this._hass.callService('todo', 'get_items', { status: ['needs_action'] }, { entity_id: this._c.liste_courses }, false, true).catch(() => null), // liste illisible : on enverra quand même, sans détection des doublons
      this._c.chez_moi ? this._lireChezMoi() : null,
      typeof this._c.habituels === 'string' ? this._lireListe(this._c.habituels) : null,
      this._c.congelateur ? this._lireListe(this._c.congelateur) : null,
    ]);
    const l = rep && rep.response && rep.response[this._c.liste_courses], deja = new Set(((l && l.items) || []).map((x) => cle(x.summary)));
    if (this._c.chez_moi) this._maisonListe = maison && maison.map((i) => i.summary);
    if (typeof this._c.habituels === 'string') { if (hab) this._habCache = hab.map((i) => i.summary); else if (!this._habCache) this._message('Produits habituels illisibles : la liste ne répond pas.'); } // illisible : on garde la dernière lecture
    if (this._vue !== vue) return; // écran changé pendant la lecture de la liste
    this._deja = deja;
    this._geles = (gele || []).filter((i) => !platGele(i)).map((i) => i.summary);
    this._modal(titre, '<div class="articles"></div>',
      `<div class="pied"><span class="info"></span><button class="go" data-act="envoyer">${svg(I.panier, 22)}<span>Ajouter</span></button></div>`);
    if (this._choixC) this._calque.querySelector('.tete-m').insertBefore(this._barreAjout(), this._calque.querySelector('.fermer-m'));
    this._majArticles(recettes);
  }

  _barreAjout() {
    const b = document.createElement('div'); b.className = 'libre libre-c';
    b.innerHTML = `<input class="libre-in" type="text" maxlength="60" placeholder="Ajouter un produit" aria-label="Produit à ajouter à la liste de courses" enterkeyhint="done" autocomplete="off"><button class="pastille" data-act="libre-add">Ajouter</button>`;
    return b;
  }

  // `habituels` : une liste de noms dans la config, ou une liste de tâches HA (alors la flèche ↑ des courses y ajoute un produit).
  _habituels() { return typeof this._c.habituels === 'string' ? this._habCache || [] : this._c.habituels || []; }

  async _habChanger(b, ajout) {
    const nom = b.dataset.nom, id = this._c.habituels;
    try { await this._hass.callService('todo', ajout ? 'add_item' : 'remove_item', { item: nom }, { entity_id: id }); } catch (err) { return this._message('Impossible : la liste des produits habituels ne répond pas.'); }
    const l = await this._lireListe(id), cache = this._habCache || [];
    this._habCache = l ? l.map((i) => i.summary) : ajout ? [...cache, nom] : cache.filter((s) => s !== nom);
    if (this._choixC) this._choixC[nom] = b.closest('.article').querySelector('input').checked; // la case garde son état
    this._majArticles(this._recettesC);
  }

  _majArticles(recettes) {
    this._recettesC = recettes;
    if (!this._ouvertC) this._ouvertC = new Set();
    const z = this._calque.querySelector('.articles'); if (!z) return;
    const c = calculCourses({ recettes, libres: this._libresC || [], habituels: this._habituels(), deja: this._deja, choix: this._choixC, congel: this._geles || [],
      maison: (this._c.chez_moi && this._maisonListe) || this._c.a_la_maison || MAISON });
    const liste = this._choixC && typeof this._c.habituels === 'string';
    const ligne = (a) => {
      const d = a.deja, maison = a.maison, coche = a.coche, nom = esc(a.nom), n = this._choixC && maison && !a.hab ? a.recettes.size : 0, // « Chez moi » : le nombre de recettes qui en ont besoin
        ouvert = n && this._ouvertC.has(a.k);
      const fleche = !liste ? '' : a.hab ? `<button type="button" class="pastille chez fleche" data-act="hab-retire" data-nom="${esc(a.habNom)}" aria-label="Ne plus garder ${nom} comme habituel">${svg(I.fbas, 18, 2.4)}</button>`
        : !maison ? `<button type="button" class="pastille chez fleche" data-act="hab-add" data-nom="${nom}" aria-label="Garder ${nom} comme produit habituel">${svg(I.fhaut, 18, 2.4)}</button>` : '';
      const bouton = fleche
        + (a.libre && !a.recettes.size && !a.hab ? `<button type="button" class="pastille chez fleche" data-act="libre-retire" data-nom="${nom}" aria-label="Retirer ${nom} de la liste">${svg(I.fermer, 18, 2.4)}</button>` : '')
        + (n ? `<button type="button" class="pastille chez voir" data-act="voir-recettes" data-k="${esc(a.k)}" aria-expanded="${!!ouvert}">${n} recette${n > 1 ? 's' : ''}</button>` : '');
      return `<label class="article${d ? ' deja' : ''}"><input type="checkbox" value="${nom}" ${coche ? 'checked' : ''} ${d ? 'disabled' : ''}><span class="n">${a.emoji ? esc(a.emoji) + ' ' : ''}${nom}</span>${d ? '<em>déjà sur la liste</em>' : a.gele ? '<em>au congélateur</em>' : ''}<span class="d">${esc(n ? '' : a.recettes.size ? a.details.join(a.recettes.size > 1 ? ' + ' : ' · ') : a.libre ? 'ajouté à la main' : 'habituel')}</span>${this._c.chez_moi && !d && !maison && !a.hab ? `<button type="button" class="pastille chez" data-act="chez-add" data-nom="${nom}" aria-label="Toujours chez moi : ${nom}">Chez moi</button>` : ''}${bouton}</label>${ouvert ? `<div class="art-recettes">${[...a.recettes].map((r) => `<b>${esc(r)}</b>`).join('')}</div>` : ''}`;
    };
    const corps = [c.habituels.map(ligne).join(''), c.acheter.map(([n, l]) => titreRayon(n) + l.map(ligne).join('')).join(''), c.chezMoi.map(ligne).join('')];
    const nb = [c.habituels.length, c.acheter.reduce((t, [, l]) => t + l.length, 0), c.chezMoi.length];
    z.innerHTML = (c.total || this._choixC ? corps.map((h, i) => (nb[i] || (i === 1 && this._choixC) ? `<h3>${['Produits habituels', 'À acheter', 'Chez moi'][i]}<span class="cpt">${nb[i]}</span></h3>${h}` : '')).join('') : '')
      + (c.total ? '' : '<p class="note" style="margin:0">Aucun ingrédient pour ces jours.</p>');
    this._majPied();
  }

  _majPied() {
    const n = this._calque.querySelectorAll('.article input:checked').length, b = this._calque.querySelector('[data-act="envoyer"]'); if (!b) return;
    b.disabled = !n; b.querySelector('span').textContent = n ? `Ajouter ${n} article${n > 1 ? 's' : ''}` : 'Rien à ajouter';
    this._calque.querySelector('.pied .info').textContent = 'Décochés au départ : déjà sur la liste, au congélateur ou toujours à la maison.';
  }

  async _envoyer() {
    const noms = [...this._calque.querySelectorAll('.article input:checked')].map((i) => i.value), b = this._calque.querySelector('[data-act="envoyer"]');
    b.disabled = true; b.querySelector('span').textContent = 'Envoi…';
    let ok = 0;
    for (const nom of noms) { try { await this._hass.callService('todo', 'add_item', { item: nom }, { entity_id: this._c.liste_courses }); ok++; } catch (err) { /* compté ci-dessous */ } }
    this._fermerModal();
    if (ok === noms.length) this._reussite();
    this._message(ok === noms.length ? `${ok} article${ok > 1 ? 's' : ''} ajouté${ok > 1 ? 's' : ''} à la liste de courses` : `${ok} sur ${noms.length} articles ajoutés : la liste de courses ne répond pas.`);
  }

  // Courses de la semaine : un produit tapé à la main rejoint « À acheter », coché.
  _libreAjouter() {
    const i = this._calque.querySelector('.libre-in'), nom = i && i.value.trim().replace(/\s+/g, ' '); if (!nom || !cle(nom)) return;
    if (!(this._libresC || []).some((x) => cle(x) === cle(nom))) this._libresC = [...(this._libresC || []), nom];
    for (const k of Object.keys(this._choixC)) if (cle(k) === cle(nom)) delete this._choixC[k]; // le choix est rangé sous le nom affiché de la ligne (celui de la recette), pas sous le texte tapé
    i.value = '';
    this._majArticles(this._recettesC);
    const n = this._calque.querySelector('.libre-in'); if (n) n.focus(); // pour en taper plusieurs de suite
  }

  _coursesSemaine() {
    this._libresC = []; this._ouvertC = new Set();
    const auj = cleJour(new Date()), tous = joursDe(this._lundi).map(cleJour).filter((k) => k >= auj); // les jours passés n'ont plus de courses à faire
    this._joursC = new Set(this._repas.filter((e) => !e.restes && tous.includes(e.jour) && (e.recette ? this._recettes.some((r) => r.id === e.recette) : e.acc)).map((e) => e.jour));
    this._choixC = {};
    this._courses(this._recettesDesJours(), 'Courses de la semaine', true); // une seule liste pour toute la semaine : pas de choix de jours
  }

  _recettesDesJours() {
    return this._repas.filter((e) => !e.restes && this._joursC.has(e.jour)).map((e) => {
      if (!e.recette) return e.acc && { nom: 'Accompagnement', ingredients: [{ texte: e.titre, court: e.titre }] }; // « Riz » posé seul : un article
      const r = this._recettes.find((y) => y.id === e.recette); return r && this._mise(r, e.parts);
    }).filter(Boolean);
  }

  _modal(titre, corps, pied = '') {
    const neuve = !this._calque.firstChild;
    this._calque.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(titre)}"><div class="tete-m"><h2>${esc(titre)}</h2><button class="fermer-m" data-act="fermer-modal" aria-label="Fermer">${svg(I.fermer, 20, 2.4)}</button></div><div class="defile">${corps}</div>${pied}</div>`;
    if (!neuve || !this._calque.animate || sansMouvement()) return;
    // La fenêtre grandit depuis l'endroit touché et y retourne en se fermant.
    const m = this._calque.firstChild, z = m.getBoundingClientRect();
    m._de = this._touche ? `translate(${this._touche[0] - z.left - z.width / 2}px,${this._touche[1] - z.top - z.height / 2}px) scale(.2)` : 'scale(.96)';
    const o = { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' };
    m.animate([{ transform: m._de, offset: 0 }], o);
    m.animate([{ opacity: 0, offset: 0 }], { duration: 90 }); // opaque presque aussitôt : un long fondu laisse la page se lire à travers
  }

  _fermerModal() {
    const m = this._calque.firstChild, nt = m && m.querySelector('.notes-champ');
    if (nt) this._notesEnregistrer(nt); // le clavier tactile ne fait pas toujours « change » avant la fermeture
    if (m && m.animate && !sansMouvement()) {
      const d = m.querySelector('.defile'), haut = d ? d.scrollTop : 0, f = this._calque.cloneNode(false);
      f.classList.add('sortie'); f.appendChild(m); this._calque.after(f); if (d) d.scrollTop = haut;
      const o = { duration: 220, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' };
      m.animate([{ transform: m._de || 'scale(.96)', opacity: 0 }], o).onfinish = () => f.remove();
    }
    this._calque.innerHTML = '';
  }

  // ---- Importer une recette depuis un lien : le module lit la page, on corrige l'aperçu, puis on l'enregistre ----
  _importer() {
    this._imp = null;
    this._modal('Importer une recette', `<p class="note" style="margin:0">Colle l'adresse d'une recette (Marmiton, 750g, Cuisine AZ…).</p>
      <div class="libre"><input class="m-url" type="url" placeholder="https://…" aria-label="Adresse de la recette" enterkeyhint="go"></div><p class="m-err" role="alert" style="margin:0"></p>`,
      '<div class="pied"><span class="info"></span><button class="go" data-act="import-lire">Lire la page</button></div>');
  }

  async _importLire() {
    const url = this._calque.querySelector('.m-url').value.trim(), b = this._calque.querySelector('.go'), err = this._calque.querySelector('.m-err');
    if (!url) return;
    b.disabled = true; b.textContent = 'Lecture…'; err.textContent = '';
    let r;
    try { r = (await this._hass.callService('recettes', 'importer', { url }, undefined, false, true)).response.recette; } catch (e) { b.disabled = false; b.textContent = 'Lire la page'; err.textContent = (e && e.message) || 'Lecture impossible.'; return; }
    this._imp = r;
    const champ = (cls, v, rows) => `<${rows ? 'textarea rows="' + rows + '"' : 'input'} class="m-champ ${cls}" ${rows ? '' : `value="${esc(v)}"`}>${rows ? esc(v) : ''}${rows ? '</textarea>' : ''}`;
    this._modal('Vérifier la recette', `<div><h3>Nom</h3>${champ('m-nom', r.nom)}</div>
      <div><h3>Parts</h3><input class="m-champ m-parts" type="number" min="1" max="50" value="${r.parts || ''}" style="width:120px"></div>
      <div><h3>Ingrédients (un par ligne)</h3>${champ('m-ing', r.ingredients.map((i) => i.texte).join('\n'), 8)}</div>
      <div><h3>Étapes (une par ligne)</h3>${champ('m-etp', r.etapes.join('\n'), 8)}</div><p class="m-err" role="alert" style="margin:0"></p>`,
      '<div class="pied"><span class="info"></span><button class="go" data-act="import-ok">Enregistrer</button></div>');
  }

  async _importOk() {
    const q = (s) => this._calque.querySelector(s), r = this._imp, b = q('.go'), err = q('.m-err');
    const lignes = (s) => q(s).value.split('\n').map((x) => x.trim()).filter(Boolean), courts = new Map(r.ingredients.map((i) => [i.texte, i.court]));
    const data = { nom: q('.m-nom').value.trim(), source: r.source, ingredients: lignes('.m-ing').map((t) => (courts.has(t) ? { texte: t, court: courts.get(t) } : t)), etapes: lignes('.m-etp') };
    for (const [k, v] of [['parts', +q('.m-parts').value], ['preparation_min', r.preparation_min], ['cuisson_min', r.cuisson_min], ['photo_url', r.photo_url]]) if (v) data[k] = v;
    b.disabled = true; b.textContent = 'Enregistrement…'; err.textContent = '';
    let rep;
    try { rep = (await this._hass.callService('recettes', 'ajouter', data, undefined, false, true)).response; } catch (e) { b.disabled = false; b.textContent = 'Enregistrer'; err.textContent = (e && e.message) || 'Enregistrement impossible.'; return; }
    this._fermerModal(); this._imp = null;
    await this._charger();
    this._message(rep && rep.avertissement ? `Recette ajoutée. ${rep.avertissement}` : 'Recette ajoutée');
  }

  _video(r) {
    if (!r.video) return r.photo ? `<div class="img" role="img" aria-label="${esc(r.nom)}" style="background-image:url('${esc(r.photo)}')"></div>` : '';
    return '<span class="emplacement-video"></span>';
  }

  // Un seul lecteur par recette, déplacé entre fiche et mode cuisine : son et position conservés.
  _monterVideo(r) {
    const place = this._root.querySelector('.emplacement-video'); if (!place) return null;
    if (!this._lecteur || this._lecteur.dataset.id !== r.id || this._lecteur.getAttribute('src') !== r.video) { // vidéo remplacée : nouveau lecteur
      if (this._lecteur) { this._lecteur.pause(); this._lecteur.removeAttribute('src'); this._lecteur.load(); } // libère le décodeur
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: true, preload: 'auto', src: r.video }); // muted en propriété : l'attribut seul ne suffit pas partout
      if (r.photo) v.poster = r.photo;
      v.dataset.id = r.id; v.setAttribute('aria-label', `Vidéo : ${r.nom}`);
      v.ontimeupdate = v.onplay = v.onpause = v.onratechange = v.onvolumechange = v.onloadedmetadata = () => this._majCommandes();
      this._lecteur = v;
    }
    place.replaceWith(this._lecteur);
    return this._lecteur;
  }

  _commandes() {
    return `<div class="bande g" data-sens="-1" aria-hidden="true"></div><div class="bande d" data-sens="1" aria-hidden="true"></div>`
      + `<div class="bas"><button class="pastille rond" data-act="lecture"></button><button class="pastille rond" data-act="son"></button>`
      + `<div class="barre" role="slider" tabindex="0" aria-label="Position dans la vidéo" aria-valuemin="0" aria-valuemax="100"><b><i></i></b></div>`
      + `<span class="temps"></span><button class="pastille vitesse" data-act="vitesse" aria-label="Vitesse de lecture"></button></div>`;
  }

  _majCommandes() {
    const v = this._lecteur, z = this._root.querySelector('.bas'); if (!v || !z) return;
    const lec = z.querySelector('[data-act="lecture"]'), son = z.querySelector('[data-act="son"]');
    // Icône réécrite seulement quand l'état change : la remplacer sous le doigt fait perdre le toucher.
    if (lec.dataset.e !== String(v.paused)) { lec.dataset.e = String(v.paused); lec.innerHTML = svg(v.paused ? I.lecture : I.pause); lec.setAttribute('aria-label', v.paused ? 'Lecture' : 'Pause'); }
    if (son.dataset.e !== String(v.muted)) { son.dataset.e = String(v.muted); son.innerHTML = svg(v.muted ? I.muet : I.son); son.setAttribute('aria-label', v.muted ? 'Activer le son' : 'Couper le son'); }
    z.querySelector('.vitesse').textContent = '×' + String(v.playbackRate).replace('.', ',');
    if (v.duration) {
      const pc = 100 * v.currentTime / v.duration;
      z.querySelector('.barre i').style.width = pc + '%';
      z.querySelector('.barre').setAttribute('aria-valuenow', String(Math.round(pc)));
      z.querySelector('.temps').textContent = `${duree(v.currentTime)} / ${duree(v.duration)}`;
    }
  }

  // Doigt maintenu sur un bord de la vidéo : ×1,5 en avant à droite, en arrière à gauche.
  _maintenir(e) {
    const b = e.target.closest && e.target.closest('.bande'), v = this._lecteur; if (!b || !v || this._maintien) return;
    const avance = b.dataset.sens === '1', enPause = v.paused, vitesse = v.playbackRate;
    const jouer = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
    let image, avant = performance.now();
    const debut = avant;
    const lacher = (ev) => {
      if (ev && ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(image); this._maintien = false; b.classList.remove('on');
      window.removeEventListener('pointerup', lacher); window.removeEventListener('pointercancel', lacher);
      v.playbackRate = vitesse;
      // Page ou onglet changé doigt posé : le nouvel écran a déjà réglé la lecture.
      if (!b.isConnected || (this._vue === 'cuisine' && this._s.onglet !== 'video')) return;
      const bref = ev && ev.type === 'pointerup' && performance.now() - debut < 250; // toucher bref : lecture/pause, comme ailleurs sur la vidéo
      if (bref ? !enPause : enPause) v.pause(); else jouer();
      this._majCommandes();
    };
    // Les navigateurs ne lisent pas à l'envers : le retour se fait par petits sauts, un à la fois.
    const suivre = () => {
      if (!b.isConnected) return lacher(); // page quittée doigt posé
      const t = performance.now();
      if (!avance && !v.seeking) { v.currentTime = Math.max(0, v.currentTime - 1.5 * (t - avant) / 1000); avant = t; }
      image = requestAnimationFrame(suivre);
    };
    this._maintien = true; b.classList.add('on');
    window.addEventListener('pointerup', lacher); window.addEventListener('pointercancel', lacher);
    if (avance) { v.playbackRate = 1.5; jouer(); } else v.pause();
    image = requestAnimationFrame(suivre);
  }

  // Toucher ou glisser sur la barre : saut à cet endroit.
  _chercher(e) {
    const v = this._lecteur, b = e.target.closest('.barre'); if (!v || !b || !v.duration) return;
    const r = b.querySelector('b').getBoundingClientRect();
    v.currentTime = v.duration * Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1)));
    this._majCommandes();
  }

  // Une recette supprimée disparaît tout de suite, mais n'est effacée du module qu'après 5 s : « Annuler » la rend sans rien perdre (photo, vidéo).
  _supprimerRecette(id) {
    const r = this._recettes.find((x) => x.id === id); if (!r) return;
    const rang = this._recettes.indexOf(r);
    this._recettes = this._recettes.filter((x) => x !== r);
    const defil = this._root.querySelector('.liste').scrollTop;
    this._fermerModal(); this._liste(); this._root.querySelector('.liste').scrollTop = defil;
    this._proposerAnnulation({ suppr: r, rang }, Promise.resolve(true), 'Recette supprimée');
  }

  _validerSuppr() {
    const r = this._retrait && this._retrait.e.suppr; if (!r) return;
    this._retrait = null;
    this._hass.callService('recettes', 'supprimer', { id: r.id }).catch(() => { this._recettes = [...this._recettes, r]; this._message('Suppression impossible : la recette reste.'); });
  }

  _defaut(r) { return r.parts || null; } // « recette pour X » : on ouvre sur X parts (le planning peut en imposer d'autres)
  _mise(r, n) { return n && r.parts && n !== r.parts ? { ...r, ingredients: r.ingredients.map((i) => ({ ...i, texte: echelle(i.texte, n / r.parts) })) } : r; }

  _parts(r) {
    const n = this._n;
    return `<div class="cp"><small>Parts</small><b class="parts"><button data-act="parts-moins" aria-label="Une part de moins" ${n <= 1 ? 'disabled' : ''}>−</button><span>${n}</span><button data-act="parts-plus" aria-label="Une part de plus" ${n >= 50 ? 'disabled' : ''}>+</button></b>${n !== r.parts ? `<small>recette pour ${r.parts}</small>` : ''}</div>`;
  }

  _changerParts(delta) {
    const n = this._n + delta; if (!this._r.parts || n < 1 || n > 50) return;
    this._n = n;
    const i = this._root.querySelector('.infos .cp'), l = this._root.querySelector('.ingr ul');
    if (i) i.outerHTML = this._parts(this._r);
    const chiffre = this._root.querySelector('.infos .parts span');
    if (chiffre && chiffre.animate && !sansMouvement()) chiffre.animate([{ transform: `translateY(${delta > 0 ? 100 : -100}%)`, opacity: 0, offset: 0 }], { duration: 220, easing: 'cubic-bezier(.23,1,.32,1)' });
    if (l) l.innerHTML = this._mise(this._r, n).ingredients.map((x) => `<li>${emoji(x)}<span>${esc(x.texte)}</span></li>`).join('');
  }

  _fiche(r, parts) {
    this._vue = 'fiche'; this._r = r; this._eveil(false);
    this._n = parts || this._defaut(r); const m = this._mise(r, this._n);
    const infos = [['Préparation', r.preparation_min != null ? minutes(r.preparation_min) : null], ['Cuisson', r.cuisson_min != null ? minutes(r.cuisson_min) : null], ['Parts', r.parts], ['Étapes', r.etapes.length]].filter((x) => x[1] != null);
    this._afficher(`
      <div class="media">${this._video(r)}
        <div class="haut"><button class="pastille" data-act="liste">${svg(I.retour, 20, 2.2)}${this._origine === 'semaine' && this._c.calendrier ? 'Planning' : 'Recettes'}</button></div>
        ${r.video ? this._commandes() : /instagram/i.test(r.source || '') ? '' : `<button class="pastille prise" data-act="photo" aria-label="Prendre une photo du plat">${svg(I.appareil, 24)}</button><input type="file" accept="image/*" capture="environment" hidden>`}
      </div>
      <div class="droite">
        <div class="etiq">${this._etiquettes(r)}</div>
        <div><h1>${esc(r.nom)}</h1>${this._sousTitre(r)}</div>
        ${this._boutons(r)}
        <div class="infos verre">${infos.map(([k, v]) => (k === 'Parts' ? this._parts(r) : `<div><small>${k}</small><b>${esc(v)}</b></div>`)).join('')}</div>
        <div class="ingr verre"><h2>Ingrédients <span>· ${r.ingredients.length}</span></h2><div class="ing-defil"><ul>${m.ingredients.map((i) => `<li>${emoji(i)}<span>${esc(i.texte)}</span></li>`).join('')}</ul></div></div>
        <button class="go" data-act="cuisiner">${svg(I.marmite, 22)}Commencer à cuisiner</button>
      </div>`, r.photo);
    const v = this._monterVideo(r); if (!v) return;
    this._majCommandes();
    const p = v.play(); if (p && p.catch) p.catch(() => {}); // lecture auto refusée : l'affiche reste
  }

  _cuisine(r, s) {
    this._vue = 'cuisine'; this._r = r;
    this._s = s && s.id === r.id ? s : { id: r.id, etape: 0, coches: [], onglet: 'ingredients', parts: this._n };
    this._n = this._s.parts || this._defaut(r); this._s.parts = this._n; const m = this._mise(r, this._n);
    // la recette a pu changer depuis (moins d'étapes ou d'ingrédients)
    this._s.etape = Math.min(Math.max(0, this._s.etape | 0), r.etapes.length - 1);
    this._s.coches = (this._s.coches || []).filter((n) => n >= 0 && n < r.ingredients.length);
    ecrireSession(this._s);
    this._afficher(`
      <div class="gauche verre">
        <div class="onglets" role="tablist"><button role="tab" data-act="onglet" data-o="ingredients">Ingrédients</button><button role="tab" data-act="onglet" data-o="video" ${r.video || r.photo ? '' : 'disabled'}>Vidéo</button></div>
        <ul class="cases">${m.ingredients.map((i, n) => `<li><button data-act="cocher" data-n="${n}" aria-pressed="false"><span class="c">${svg(I.coche, 14, 3.2)}</span>${emoji(i)}<span>${esc(i.texte)}</span></button></li>`).join('')}</ul>
        <div class="vid">${this._video(r)}${r.video ? this._commandes() : ''}</div>
      </div>
      <div class="etape">
        <div class="ligne">
          <div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600;color:var(--t3)">${esc(r.nom)}</div><div class="prog">${r.etapes.map(() => '<span></span>').join('')}</div></div>
          <button class="quitter" data-act="quitter" aria-label="Quitter le mode cuisine">${svg(I.fermer, 22, 2.6)}</button>
        </div>
        <div class="corps"></div>
        <div class="nav"><button class="pastille prec" data-act="prec">${svg(I.retour, 24, 2.4)}Précédent</button><button class="suiv" data-act="suiv"></button></div>
      </div>`, r.photo);
    if (this._monterVideo(r)) this._majCommandes();
    this._majOnglet(); this._majEtape(); this._eveil(true);
  }

  _majOnglet() {
    const o = this._s.onglet;
    this._root.querySelectorAll('.onglets button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.o === o)));
    this._root.querySelector('.cases').style.display = o === 'ingredients' ? '' : 'none';
    const vid = this._root.querySelector('.vid'); vid.style.display = o === 'video' ? '' : 'none';
    const v = vid.querySelector('video');
    if (v) { if (o === 'video') { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }
    if (o === 'ingredients') this._defiler();
  }

  // Coché = barré ; « sert » = ingrédient à utiliser dans l'étape en cours (champ `etapes` de l'ingrédient).
  _majCases() {
    const ing = this._r.ingredients, n = this._s.etape + 1;
    this._root.querySelectorAll('.cases button').forEach((b) => {
      const i = +b.dataset.n, ok = this._s.coches.includes(i);
      b.classList.toggle('fait', ok); b.setAttribute('aria-pressed', String(ok));
      const sert = (ing[i].etapes || []).includes(n); b.classList.toggle('sert', sert);
      if (sert) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }

  // Fait défiler la liste jusqu'au premier ingrédient de l'étape (sans effet si la liste est masquée).
  _defiler() {
    const z = this._root.querySelector('.cases'), p = z && z.querySelector('.sert'); if (!p || z.style.display === 'none' || typeof z.scrollTo !== 'function') return;
    z.scrollTo({ top: z.scrollTop + p.getBoundingClientRect().top - z.getBoundingClientRect().top - 8, behavior: 'smooth' });
  }

  _majEtape() {
    const r = this._r, n = this._s.etape, txt = r.etapes[n], d = dureeEtape(txt);
    this._root.querySelectorAll('.prog span').forEach((sp, i) => sp.classList.toggle('ok', i <= n));
    this._root.querySelector('.corps').innerHTML = `<div class="num">Étape ${n + 1} sur ${r.etapes.length}</div>
      <p class="texte${txt.length > 140 ? ' long' : ''}">${esc(txt).replace(/(\d) (?=°|h\b|min|s\b|cl\b|ml\b|l\b|g\b|kg\b|cm\b)/g, '$1\u00a0')}</p>
      ${this._n && this._n !== r.parts && /\d\s*(g|kg|ml|cl|dl|l)\b/i.test(txt) ? `<p class="rappel">Quantités de cette étape : pour ${r.parts} parts.</p>` : ''}
      ${d ? `<button class="pastille" style="align-self:flex-start;height:56px;padding:0 22px;font-size:17px;font-weight:700" data-act="minuteur" data-s="${d}">${svg(I.minuteur, 22, 2.2)}Lancer un minuteur · ${libelleDuree(d)}</button>` : ''}`;
    this._root.querySelector('.prec').disabled = n === 0;
    this._root.querySelector('.suiv').innerHTML = n === r.etapes.length - 1 ? `Terminer${svg(I.coche, 24, 2.4)}` : `Suivant${svg(I.suivant, 24, 2.4)}`;
    this._majCases(); this._defiler();
  }

  // Pastilles des minuteurs en cours : seule partie mise à jour à chaque changement d'état et chaque seconde.
  _proposerAnnulation(e, fini, texte = 'Repas retiré') {
    const z = this._page.querySelector('.annulation');
    this._validerSuppr(); // une suppression encore en attente est confirmée
    this._retrait = { e, fini };
    z.innerHTML = `<span>${esc(texte)}</span><button data-act="annuler-retrait">Annuler<span class="reste" aria-hidden="true">5</span></button>`; z.classList.add('on');
    clearTimeout(this._finRetrait); this._finRetrait = setTimeout(() => { this._validerSuppr(); this._oublierRetrait(); }, 5000);
    clearInterval(this._ticRetrait); let n = 5; this._ticRetrait = setInterval(() => { const s = z.querySelector('.reste'); if (s) s.textContent = --n; }, 1000); // le compte à rebours : 5, 4, 3…
  }

  _oublierRetrait() {
    clearTimeout(this._finRetrait); clearInterval(this._ticRetrait); this._retrait = null;
    this._page.querySelector('.annulation').classList.remove('on');
  }

  async _annulerRetrait() {
    const r = this._retrait; if (!r) return;
    this._oublierRetrait();
    if (r.e.suppr) { this._recettes.splice(r.e.rang, 0, r.e.suppr); if (this._vue === 'liste') this._liste(); else if (this._vue === 'semaine') this._semaine(true); return; }
    if (!(await r.fini)) return; // le retrait a échoué : rien à remettre
    if (r.e.gele) {
      try { await this._hass.callService('todo', 'add_item', r.e.gele, { entity_id: this._c.congelateur }); } catch (err) { return this._message('Impossible de le remettre au congélateur.'); }
      if (this._vue === 'congel') await this._majCongelo();
      return;
    }
    if (r.e.chez) {
      try { await this._hass.callService('todo', 'add_item', { item: r.e.chez }, { entity_id: this._c.chez_moi }); } catch (err) { return this._message('Impossible de remettre ce produit.'); }
      if (this._vue === 'chezmoi') this._majChez(await this._lireChezMoi());
      return;
    }
    try {
      const pris = await this._agenda.remettre(r.e.tous || [r.e]);
      this._majSemaine();
      if (pris) this._message(pris === 1 ? 'La case est déjà prise : repas non remis.' : `${pris} cases déjà prises : repas non remis.`);
    } catch (err) { this._message(`Impossible de remettre le repas : ${(err && err.message) || err}`); }
  }

  // ---- Minuteurs (entités timer de HA) : pastilles à droite de l'écran sur toutes les pages ; un toucher ouvre la fenêtre agrandie ----
  _minuteurs() {
    const hms = (t) => String(t || '0').split(':').reduce((a, x) => a * 60 + (+x || 0), 0); // « 0:10:00 » → 600
    return this._c.minuteurs.map((id) => [id, this._hass.states[id]]).filter(([, st]) => st && (st.state === 'active' || st.state === 'paused')).map(([id, st]) => {
      const pause = st.state === 'paused', reste = Math.max(0, pause ? hms(st.attributes.remaining) : st.attributes.finishes_at ? (new Date(st.attributes.finishes_at) - Date.now()) / 1000 : 0);
      return { id, pause, reste, total: Math.max(hms(st.attributes.duration), reste) || 1, nom: this._nomMinuteur(id) };
    });
  }

  // Le nom est aussi écrit dans Home Assistant : Alexa le prononce, et il survit au redémarrage de la tablette.
  _champNom(id) { return this._c.noms_minuteurs[this._c.minuteurs.indexOf(id)]; }
  _nomMinuteur(id) {
    const st = this._hass.states[this._champNom(id)], v = st && !['unknown', 'unavailable'].includes(st.state) ? st.state : '';
    return this._libelles[id] || v || 'Minuteur';
  }

  // Alexa au choix, minuteur par minuteur : éteint au lancement, la tablette seule sonne.
  _choixAlexa(id) { const e = this._c.alexa_minuteurs[this._c.minuteurs.indexOf(id)]; return this._hass.states[e] ? e : null; }
  _versAlexa(id) { const e = this._choixAlexa(id); return !!e && this._hass.states[e].state === 'on'; }

  _libre() {
    const libres = this._c.minuteurs.filter((id) => { const st = this._hass.states[id]; return st && st.state !== 'active' && st.state !== 'paused' && !this._reserves.has(id); });
    return libres.find((id) => !this._finis.has(id)) || libres[0]; // un minuteur qui sonne encore n'est repris qu'en dernier
  }

  _majChips() {
    if (!this._root || !this._hass) { this._arreterTic(); return; }
    const zone = this._page.querySelector('.messages'); // un message ne s'efface qu'à son heure : le minuteur du précédent ne doit pas effacer le suivant
    if (zone.innerHTML && Date.now() >= (this._messageJusqua || 0)) zone.innerHTML = '';
    const ms = this._minuteurs();
    ms.forEach((m) => this._reserves.delete(m.id));
    this._suivreFins();
    this._majDock(ms); this._majFenetreMin(ms);
    if (ms.some((m) => !m.pause) && !this._tic) this._tic = setInterval(() => this._majChips(), 1000);
    if (!ms.some((m) => !m.pause)) this._arreterTic();
  }
  _arreterTic() { clearInterval(this._tic); this._tic = null; }

  // Fin d'un minuteur : « en cours » puis « inactif » à l'heure prévue ou après. Une annulation arrive avant cette heure (les deux heures viennent de HA).
  _suivreFins() {
    const arret = Date.parse(this._hass.states[this._c.arret_alerte]?.state); // « Arrêter » sur un autre écran, ou « stop » à la voix
    this._c.minuteurs.forEach((id) => {
      const st = this._hass.states[id]; if (!st || st.state === 'unavailable' || st.state === 'unknown') return; // coupure passagère : on garde l'heure de fin
      if (st.state === 'active') { this._actifs.set(id, Date.parse(st.attributes.finishes_at)); this._finis.delete(id); return; }
      const fin = this._actifs.get(id); this._actifs.delete(id);
      if (st.state === 'idle' && Date.parse(st.last_changed) >= fin - 1000) this._finis.set(id, this._nomMinuteur(id));
      if (Date.parse(st.last_changed) <= arret) this._finis.delete(id);
    });
    this._majAlarme();
  }

  _majAlarme() {
    const z = this._page.querySelector('.alarme'), cle = [...this._finis].join('|');
    if (z.dataset.cle !== cle) {
      if (cle || z.dataset.cle) this._eveil(!!cle || this._vue === 'cuisine'); // alerte fermée, même à distance : la veille reprend
      z.dataset.cle = cle; z.hidden = !cle; this._taire(); // un minuteur de plus qui finit : la sonnerie repart
      z.innerHTML = cle ? `<div class="al-carte"><span class="al-ic" aria-hidden="true">⏰</span><h2>C'est prêt !</h2><p>${[...this._finis.values()].map(esc).join(' · ')}</p><div><button class="pastille" data-act="al-plus">+ 1 min</button><button class="go" data-act="al-stop">Arrêter</button></div></div>` : '';
    }
    if (cle && !this._sonnerie) { this._finSon = Date.now() + 120000; this._biper(); this._sonnerie = setInterval(() => this._biper(), 1500); } else if (!cle) this._taire();
  }

  // Le son n'est autorisé par le navigateur qu'après un toucher : on ouvre la sortie audio au premier.
  _audioPret() {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!this._audio) this._audio = new A();
    if (this._audio.state === 'suspended') this._audio.resume().catch(() => {});
  }

  _biper() {
    if (Date.now() > this._finSon) return this._taire(true); // deux minutes : le son s'arrête, l'alerte reste affichée
    this._audioPret(); const a = this._audio; if (!a) return;
    [0, .22, .44].forEach((t) => {
      const o = a.createOscillator(), g = a.createGain(), d = a.currentTime + t;
      o.frequency.value = 880; g.gain.setValueAtTime(.001, d); g.gain.exponentialRampToValueAtTime(.5, d + .02); g.gain.exponentialRampToValueAtTime(.001, d + .16);
      o.connect(g); g.connect(a.destination); o.start(d); o.stop(d + .18);
    });
  }

  _taire(garder) { clearInterval(this._sonnerie); this._sonnerie = garder ? -1 : null; }

  _finAlarme(encore) {
    const ids = [...this._finis.keys()]; this._finis.clear(); this._majAlarme();
    const bouton = this._c.arret_alerte; // ferme l'alerte sur les autres écrans
    if (!encore && this._hass.states[bouton]) this._hass.callService('input_button', 'press', { entity_id: bouton }).catch(() => this._message('Autres écrans non prévenus.'));
    const script = this._c.arret_sonnerie; // fait taire aussi l'enceinte (Echo Dot), s'il y en a une
    // passé une heure, un « stop » ne ferait que couper ce que l'enceinte joue
    if (ids.some((id) => this._versAlexa(id) && !(Date.now() - Date.parse(this._hass.states[id]?.last_changed) > 3600000)) && this._hass.states[script]) this._hass.callService('script', 'turn_on', { entity_id: script }).catch(() => this._message('Enceinte non arrêtée.'));
    if (encore) ids.forEach((id) => this._hass.callService('timer', 'start', { entity_id: id, duration: dureeHA(60) }).catch(() => this._message('Minuteur non lancé.')));
  }

  // Met à jour le temps et l'anneau sans reconstruire : un toucher en cours n'est pas perdu.
  _majCadrans(z, ms) {
    ms.forEach((m) => {
      const c = z.querySelector(`[data-id="${m.id}"]`); if (!c) return;
      const t = c.querySelector('.t'), long = m.reste >= 3600; // « 4:00:00 » déborde de l'anneau : heures et minutes dans la languette, chiffres réduits dans le panneau
      t.textContent = long && c.classList.contains('dock-m') ? duree(Math.floor(Math.round(m.reste) / 60)).replace(':', 'h') : duree(m.reste); t.classList.toggle('long', long); c.querySelector('.reste').style.strokeDashoffset = (CIRC * (1 - m.reste / m.total)).toFixed(1);
      c.classList.toggle('pause', m.pause);
    });
  }

  _majDock(ms) {
    const d = this._page.querySelector('.dock'), z = d.querySelector('.languette'), cle = ms.map((m) => m.id + m.nom).join('|') || '-';
    if (z.dataset.cle !== cle) {
      z.dataset.cle = cle;
      z.innerHTML = ms.length ? ms.map((m) => `<button class="dock-m" data-act="minuteurs" data-id="${esc(m.id)}" aria-label="${esc(m.nom)}"><span class="cadran">${anneau()}<span class="t"></span></span><span class="l">${esc(m.nom)}</span></button>`).join('')
        : `<button class="dock-plus" data-act="minuteurs" aria-label="Minuteurs">${svg(I.minuteur, 24, 2)}</button>`;
    }
    this._majCadrans(z, ms);
    this._majForme(ms.length);
  }

  // Le fond épouse le bord droit : repliée, une languette dont les bords s'amincissent ; ouverte, le même tracé étiré jusqu'au tiers de l'écran.
  _majForme(n) {
    const f = this._page.querySelector('.forme'), L = f.clientWidth || 341, H = f.clientHeight || 768, ouvert = !!this._tiroir;
    const corps = ouvert ? H : Math.max(1, n) * 76 + 8, mou = ouvert ? 36 : 56, x = ouvert ? 0 : L - 56;
    const haut = ouvert ? 0 : (H - corps) / 2 - mou * .7, bas = ouvert ? H : (H + corps) / 2 + mou * .7;
    const trace = `path('M ${L} ${haut} C ${L} ${haut + mou * .55} ${x} ${haut + mou * .35} ${x} ${haut + mou} L ${x} ${bas - mou} C ${x} ${bas - mou * .35} ${L} ${bas - mou * .55} ${L} ${bas} Z')`;
    if (f.dataset.trace !== trace) { f.dataset.trace = trace; f.style.clipPath = trace; }
  }

  _ouvrirMinuteurs(ouvrir = true) {
    if (!!this._tiroir === ouvrir) return;
    this._tiroir = ouvrir; this._page.querySelector('.dock').classList.toggle('ouvert', ouvrir);
    const ms = this._minuteurs(); this._majFenetreMin(ms, true); this._majForme(ms.length);
  }

  _majFenetreMin(ms, force) {
    const z = this._page.querySelector('.min-m'); if (!this._tiroir) return;
    const cle = ms.map((m) => m.id + m.nom + m.pause + this._versAlexa(m.id)).join('|') + (this._libre() ? '+' : '');
    if (force || z.dataset.cle !== cle) {
      z.dataset.cle = cle;
      z.innerHTML = ms.map((m) => `<div class="min-carte" data-id="${esc(m.id)}"><span class="cadran">${anneau()}<span class="t"></span></span><span class="l">${esc(m.nom)}</span>
        <div class="min-actions">
          <button class="pastille" data-act="min" data-do="-60" data-id="${esc(m.id)}" ${m.pause ? 'disabled' : ''}>− 1 min</button>
          <button class="pastille" data-act="min" data-do="${m.pause ? 'reprise' : 'pause'}" data-id="${esc(m.id)}">${m.pause ? 'Reprendre' : 'Pause'}</button>
          <button class="pastille" data-act="min" data-do="60" data-id="${esc(m.id)}" ${m.pause ? 'disabled' : ''}>+ 1 min</button>
          <button class="pastille" data-act="min" data-do="300" data-id="${esc(m.id)}" ${m.pause ? 'disabled' : ''}>+ 5 min</button>
          <button class="pastille annuler" data-act="min" data-do="stop" data-id="${esc(m.id)}">Arrêter</button>
        </div>${this._choixAlexa(m.id) ? `<button class="pastille alexa" data-act="min" data-do="alexa" data-id="${esc(m.id)}" aria-pressed="${this._versAlexa(m.id)}">${this._versAlexa(m.id) ? '✓ ' : ''}Alexa</button>` : ''}</div>`).join('')
        + (this._libre() ? `<div class="min-nouveau"><h3>Nouveau minuteur</h3><div class="puces">${[60, 180, 300, 600, 900, 1200, 1800, 2700].map((s) => `<button class="pastille" data-act="min-lancer" data-s="${s}">${libelleDuree(s)}</button>`).join('')}</div>${roues()}</div>` : ms.length ? '' : '<p class="note" style="margin:0">Aucun minuteur disponible.</p>');
      this._poserRoues(z);
    }
    this._majCadrans(z, ms);
  }

  // Roues à la façon d'iOS : défilement natif, qui se cale sur une valeur (scroll-snap).
  _poserRoues(z) {
    z.querySelectorAll('.roue').forEach((r, u) => { r.scrollTop = this._roues[u] * CRAN; });
    this._majLancer(z);
  }
  _roueTournee(r) {
    if (!r.classList || !r.classList.contains('roue') || !r.clientHeight) return;
    this._roues[+r.dataset.u] = Math.round(r.scrollTop / CRAN);
    this._majLancer(r.closest('.min-m'));
  }
  _majLancer(z) {
    if (!z.querySelector('.roues')) return;
    z.querySelectorAll('.roue-actions button').forEach((b) => { b.disabled = !this._dureeRoues(); });
    z.querySelectorAll('.unite').forEach((e, u) => { e.textContent = e.dataset.nom + (this._roues[u] > 1 ? 's' : ''); });
    z.querySelectorAll('.roue button').forEach((c) => c.setAttribute('aria-pressed', +c.dataset.v === this._roues[+c.parentNode.dataset.u]));
  }
  _dureeRoues() { const [h, m, s] = this._roues; return h * 3600 + m * 60 + s; }
  _choisirCran(b) { // toucher un chiffre le choisit aussi, sans faire défiler
    const r = b.parentNode; this._roues[+r.dataset.u] = +b.dataset.v; r.scrollTop = +b.dataset.v * CRAN; this._majLancer(r.closest('.min-m'));
  }

  async _minuteurAction(b) {
    const id = b.dataset.id, faire = b.dataset.do, svc = (s, d) => this._hass.callService('timer', s, { entity_id: id, ...d });
    try {
      if (faire === 'alexa') await this._hass.callService('input_boolean', 'toggle', { entity_id: this._choixAlexa(id) });
      else if (faire === 'pause') await svc('pause');
      else if (faire === 'reprise') await svc('start'); // sans durée : reprend
      else if (faire === 'stop') await svc('cancel');
      else await svc('change', { duration: (+faire < 0 ? '-' : '') + dureeHA(Math.abs(+faire)) }); // ± minutes sur un minuteur en cours
    } catch (e) { this._message('Réglage impossible.'); }
  }

  async _lancerMinuteur(sec, nom) {
    const titre = nom || `${this._r.nom} étape ${this._s.etape + 1}`, meme = `${sec}|${titre}`;
    if (this._dernier && this._dernier.meme === meme && Date.now() - this._dernier.a < 1000) return; // double toucher : un seul minuteur
    const libre = this._libre();
    if (!libre) return this._message('Les 3 minuteurs sont déjà utilisés.');
    if (this._finis.has(libre)) this._finAlarme(); // plus que des minuteurs qui sonnent : on arrête l'alerte et l'enceinte avant
    this._reserves.add(libre); // deux touchers rapides ne doivent pas prendre le même minuteur
    this._dernier = { meme, a: Date.now() };
    const champ = this._champNom(libre);
    delete this._libelles[libre];
    // avant le départ, pour que l'automatisation de fin le trouve ; vide sans recette
    const ecrit = !!champ && !!this._hass.states[champ] && await this._hass.callService('input_text', 'set_value', { entity_id: champ, value: nom ? '' : titre.slice(0, 100) }).then(() => true, () => false);
    if (!ecrit) this._libelles[libre] = titre;
    const alexa = this._choixAlexa(libre); // nouveau minuteur : le choix précédent ne compte plus
    if (alexa) await this._hass.callService('input_boolean', 'turn_off', { entity_id: alexa }).catch(() => {});
    try { await this._hass.callService('timer', 'start', { entity_id: libre, duration: dureeHA(sec) }); }
    catch (e) { this._reserves.delete(libre); this._dernier = null; this._message('Minuteur non lancé.'); }
  }

  _message(txt) {
    const z = this._page && this._page.querySelector('.messages'); if (!z) return;
    z.innerHTML = `<span class="pastille" role="status">${esc(txt)}</span>`; // un nouveau message remplace l'ancien, sur toutes les pages
    this._messageJusqua = Date.now() + 3000;
    clearTimeout(this._msgT); this._msgT = setTimeout(() => this._majChips(), 3050);
  }

  // Écran allumé pendant la cuisine (API de Kiosk Satellite), relâché après 30 min sans toucher.
  _eveil(actif) {
    clearTimeout(this._veille);
    const ks = window.kioskSatellite;
    if (ks && typeof ks.setInteractionActive === 'function' && actif !== this._eveille) {
      try { ks.setInteractionActive(actif, 'recettes'); } catch (e) { /* API absente ou refusée : écran de veille normal */ }
    }
    this._eveille = actif;
    if (actif) this._veille = setTimeout(() => this._eveil(false), VEILLE_MAX_MS);
  }

  // Lecture / pause.
  _basculerLecture() {
    const v = this._lecteur; if (!v) return;
    if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause();
    this._majCommandes();
  }

  // Appui long sur une recette de la liste : proposer de la supprimer.
  _appuiRecette(e) {
    this._lacheRecette();
    const c = this._vue === 'liste' && !this._tiroir && !e.button && !this._calque.firstChild && e.target.closest('.tuile'); if (!c) return;
    const a = this._long = { x: e.clientX, y: e.clientY };
    a.t = setTimeout(() => {
      const r = this._recettes.find((x) => x.id === c.dataset.id); if (!r) return;
      a.fait = true; this._touche = [a.x, a.y];
      this._modal(r.nom, '', `<button class="pastille annuler" data-act="recette-suppr" data-id="${esc(r.id)}">${svg(I.poubelle, 20, 2)}Supprimer la recette ?</button>`);
    }, APPUI_LONG_MS);
  }

  _lacheRecette() {
    const a = this._long; if (!a) return;
    clearTimeout(a.t); this._long = null;
    if (a.fait) this._finLong = Date.now(); // le « clic » qui suit n'ouvre ni ne ferme rien
  }

  _clic(e) {
    this._audioPret();
    if (this._finLong && Date.now() - this._finLong < 400) { this._finLong = 0; return; } // un seul clic avalé
    if (this._tiroir && !e.target.closest('.dock, .alarme')) return this._ouvrirMinuteurs(false); // le premier toucher sur la page ne fait que refermer les minuteurs
    if (this._finOnglet && Date.now() - this._finOnglet < 400 && e.target.closest('.pages')) return;
    if (this._lecteur && e.target === this._lecteur) { // toucher n'importe où sur la vidéo, sauf le « clic » qui termine un glissement de la barre
      if (Date.now() - (this._finGlisse || 0) > 500) this._basculerLecture();
      return;
    }
    if (this._finPort && Date.now() - this._finPort < 400 && e.target.closest('.jours')) return;
    if (!e.target.closest('.deroule')) this._derouler(null);
    if (e.target === this._calque) { // toucher à côté de la fenêtre la ferme, sauf pendant un ajout ou après un glissé parti de l'intérieur
      const x = this._calque.querySelector('.fermer-m');
      if ((!this._basSur || this._basSur === this._calque) && x && !x.disabled) this._fermerModal();
      return;
    }
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const zone = b.getBoundingClientRect(); // au clavier, pas de coordonnées : le centre du bouton
    this._touche = e.clientX || e.clientY ? [e.clientX, e.clientY] : [zone.left + zone.width / 2, zone.top + zone.height / 2];
    const act = b.dataset.act, r = this._r;
    if (act === 'recharger') this._charger();
    else if (act === 'fiche') { const x = this._recettes.find((y) => y.id === b.dataset.id); if (x) this._ouvrirFiche(b, x); }
    else if (act === 'photo') b.nextElementSibling.click();
    else if (act === 'liste') this._retour(); // recettes à jour (vidéo remplacée, nouvelle recette)
    else if (act === 'menu') { if (b.parentElement.classList.contains('agent')) this._placerChat(b.parentElement); this._derouler(b.parentElement); }
    else if (act === 'filtre' || act === 'cuisine' || act === 'type' || act === 'personne' || act === 'tout-filtres') {
      if (act === 'filtre') this._filtre = b.dataset.f; else if (act === 'cuisine') this._cuisineF = b.dataset.c; else if (act === 'type') this._typeF = b.dataset.t; else if (act === 'personne') this._persF = b.dataset.p; else { this._filtre = 'tout'; this._cuisineF = 'tout'; this._typeF = 'tout'; this._persF = 'tout'; }
      this._derouler(null);
      this._recherche = ''; const c = this._root.querySelector('.cherche input'); if (c) c.value = '';
      this._memoFiltre(); this._majGrille();
    }
    else if (act === 'tri') {
      this._tri = b.dataset.o; this._derouler(null); this._memoFiltre(); this._majGrille();
      if (this._tri === 'oublie') this._chargerHistorique();
    }
    else if (act === 'effacer') { this._recherche = ''; const c = this._root.querySelector('.cherche input'); if (c) c.value = ''; this._majGrille(); }
    else if (act === 'son') { this._lecteur.muted = !this._lecteur.muted; this._majCommandes(); }
    else if (act === 'lecture') this._basculerLecture();
    else if (act === 'vitesse') { const v = this._lecteur, i = VITESSES.indexOf(v.playbackRate); v.playbackRate = VITESSES[(i + 1) % VITESSES.length]; this._majCommandes(); }
    else if (act === 'p-semaine') this._semaine();
    else if (act === 'sem-prec' || act === 'sem-suiv') this._changerSemaine(act === 'sem-suiv' ? 1 : -1);
    else if (act === 'p-recettes') { this._lignes = 3; this._liste(); }
    else if (act === 'p-congel') this._congelo();
    else if (act === 'p-chez') this._chezmoi();
    else if (act === 'chez-saisie') this._chezAjouter();
    else if (act === 'chez-retirer') this._chezRetirer(b);
    else if (act === 'voir-recettes') { e.preventDefault(); const k = b.dataset.k; if (!this._ouvertC.delete(k)) this._ouvertC.add(k); this._majArticles(this._recettesC); } // déplie les recettes concernées sous la ligne, sans cocher la ligne
    else if (act === 'libre-add') this._libreAjouter();
    else if (act === 'libre-retire') { e.preventDefault(); this._libresC = (this._libresC || []).filter((x) => cle(x) !== cle(b.dataset.nom)); this._majArticles(this._recettesC); }
    else if (act === 'chez-add') this._chezDepuisCourses(b);
    else if (act === 'hab-add' || act === 'hab-retire') this._habChanger(b, act === 'hab-add');
    else if (act === 'congel-sorti') this._congelSortir(b.dataset.uid);
    else if (act === 'gele-saisie') this._geler(b.dataset.nom);
    else if (act === 'choisir') this._choisir(b.dataset.jour, b.dataset.cr);
    else if (act === 'fermer-modal') this._fermerModal();
    else if (act === 'notes') this._notes();
    else if (act === 'acc') this._choisirAcc(b.dataset.jour, b.dataset.cr);
    else if (act === 'acc-poser') this._poserAcc(b);
    else if (act === 'poser-recette') { const x = this._recettes.find((y) => y.id === b.dataset.id); if (x) this._poser(this._cible.jour, this._cible.cr, x.nom, decrire({ recette: x.id, parts: this._defaut(x) })); }
    else if (act === 'poser-restes') { const x = this._recettes.find((y) => y.id === b.dataset.id); if (x) this._poser(this._cible.jour, this._cible.cr, 'Restes de ' + x.nom, decrire({ recette: x.id, restes: true })); }
    else if (act === 'poser-libre') this._poserLibre();
    else if (act === 'importer') this._importer();
    else if (act === 'import-lire') this._importLire();
    else if (act === 'import-ok') this._importOk();
    else if (act === 'poser-congel') {
      const x = this._recettes.find((y) => y.id === b.dataset.id);
      if (x) this._poser(this._cible.jour, this._cible.cr, x.nom, decrire({ recette: x.id, congele: true, gele: b.dataset.gele })).then((ok) => ok && this._hass.callService('todo', 'remove_item', { item: b.dataset.uid }, { entity_id: this._c.congelateur }).catch(() => this._message('Repas posé, mais encore sur la liste du congélateur.')));
    }
    else if (act === 'congel-moins' || act === 'congel-plus') { this._k = Math.min(20, Math.max(1, this._k + (act === 'congel-plus' ? 1 : -1))); this._calque.querySelector('.parts span').textContent = this._k; }
    else if (act === 'congel-ok') this._congelOk();
    else if (act === 'congeler') this._congeler(r);
    else if (act === 'congel-recent') { const x = this._recettes.find((y) => y.id === b.dataset.id); if (x) this._congeler(x, b.dataset.jour); }
    else if (act === 'planning') this._planning(r);
    else if (act === 'et-choix') this._etChoisir(b.dataset.g, b.dataset.v);
    else if (act === 'et-cuisine') this._etCuisine();
    else if (act === 'recette-suppr') this._supprimerRecette(b.dataset.id);
    else if (act === 'plan-sem') this._changerPlanSem(+b.dataset.d);
    else if (act === 'demander') this._demander();
    else if (act === 'question') this._demander(b.textContent);
    else if (act === 'poser-ici') { const d = jourDe(b.dataset.jour), quand = `${b.dataset.jour === cleJour(new Date()) ? "aujourd'hui" : i18nJour(d) + ' ' + d.getDate()} ${CRENEAUX[b.dataset.cr][2].toLowerCase()}`; this._poser(b.dataset.jour, b.dataset.cr, r.nom, decrire({ recette: r.id, parts: this._n })).then((ok) => ok && this._message(`Ajouté au planning : ${quand}`)); }
    else if (act === 'annuler-retrait') this._annulerRetrait();
    else if (act === 'retirer') {
      const cle = b.dataset.cle, e = this._repas.find((x) => x.cle === cle); if (!e) return;
      const tous = e.acc ? [e] : [e, ...this._agenda.accs(e.jour, e.creneau)];
      const retraits = this._agenda.retirer(tous); this._majSemaine();
      const fini = retraits.then(() => true, (err) => { this._oublierRetrait(); this._message(`Impossible de retirer le repas : ${(err && err.message) || err}`); return false; });
      fini.then(() => this._chargerSemaine()).then(() => this._majSemaine(), () => {});
      this._proposerAnnulation({ tous }, fini, e.acc ? 'Accompagnement retiré' : 'Repas retiré');
    }
    else if (act === 'vider-semaine') {
      const auj = cleJour(new Date()), jours = joursDe(this._lundi).map(cleJour).filter((k) => k >= auj), tous = this._repas.filter((x) => jours.includes(x.jour)).sort((a, b) => a.acc - b.acc); // le plat avant ses accompagnements ; les jours passés restent : c'est l'historique
      if (!tous.length) return this._message('Aucun repas à retirer.');
      const retraits = this._agenda.retirer(tous); this._majSemaine();
      const fini = retraits.then(() => true, (err) => { this._oublierRetrait(); this._message(`Impossible de tout retirer : ${(err && err.message) || err}`); return false; });
      fini.then(() => this._chargerSemaine()).then(() => this._majSemaine(), () => {});
      this._proposerAnnulation({ tous }, fini, `${tous.filter((x) => !x.acc).length} repas retiré${tous.filter((x) => !x.acc).length > 1 ? 's' : ''}`);
    }
    else if (act === 'parts-moins' || act === 'parts-plus') this._changerParts(act === 'parts-plus' ? 1 : -1);
    else if (act === 'courses') this._courses([this._mise(r, this._n)], `Courses · ${r.nom}`);
    else if (act === 'courses-semaine') this._coursesSemaine();
    else if (act === 'envoyer') this._envoyer();
    else if (act === 'cuisiner') this._cuisine(r);
    else if (act === 'quitter') { ecrireSession(null); this._fiche(r, this._n); }
    else if (act === 'onglet') { this._s.onglet = b.dataset.o; ecrireSession(this._s); this._majOnglet(); }
    else if (act === 'cocher') { const n = +b.dataset.n, c = this._s.coches; this._s.coches = c.includes(n) ? c.filter((x) => x !== n) : c.concat(n); ecrireSession(this._s); this._majCases(); }
    else if (act === 'prec' && this._s.etape > 0) { this._s.etape--; ecrireSession(this._s); this._majEtape(); }
    else if (act === 'suiv') { if (this._s.etape < r.etapes.length - 1) { this._s.etape++; ecrireSession(this._s); this._majEtape(); } else { ecrireSession(null); this._fiche(r, this._n); } }
    else if (act === 'minuteur') this._lancerMinuteur(+b.dataset.s);
    else if (act === 'minuteurs') this._ouvrirMinuteurs();
    else if (act === 'min-fermer') this._ouvrirMinuteurs(false);
    else if (act === 'al-stop') this._finAlarme();
    else if (act === 'al-plus') this._finAlarme(true);
    else if (act === 'min') this._minuteurAction(b);
    else if (act === 'min-lancer') this._lancerMinuteur(+b.dataset.s, 'Minuteur');
    else if (act === 'roue') this._choisirCran(b);
    else if (act === 'roue-zero') { this._roues = [0, 0, 0]; this._poserRoues(b.closest('.min-m')); }
    else if (act === 'roue-lancer') this._lancerMinuteur(this._dureeRoues(), 'Minuteur');
  }
}

if (!customElements.get('recettes-card')) customElements.define('recettes-card', RecettesCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'recettes-card')) window.customCards.push({ type: 'recettes-card', name: 'Recettes', description: 'Fiche recette et mode cuisine (module Recettes).' });
window.__recettes = { echelle, dureeEtape, saisonDuMois, sansAccent, calculCourses, lireDescription, decrire, PlanningRepas, version: RC_VERSION }; // pour les tests
})();
