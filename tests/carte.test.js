// Tests de la carte : node --test tests/ (nécessite jsdom : npm install jsdom)
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const CODE = fs.readFileSync(path.join(__dirname, '..', 'custom_components', 'recettes', 'www', 'recettes-card.js'), 'utf8');

function monter(callService) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://exemple.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  FENETRES.push(w);
  w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
  w.HTMLMediaElement.prototype.pause = function () {};
  w.eval(CODE);
  const carte = w.document.createElement('recettes-card');
  carte.setConfig({});
  w.document.body.appendChild(carte);
  const hass = { states: {}, callService };
  carte.hass = hass;
  return { w, carte, hass };
}
const FENETRES = [];
after(() => FENETRES.forEach((w) => w.close()));
const attendre = () => new Promise((r) => setTimeout(r, 0));
const RECETTE = { id: 'abc', nom: 'Bœuf carottes', ingredients: [{ texte: '2 joues', court: 'joues' }], etapes: ['Préparer.', 'Cuire 4 heures à 140 °C.'], saisons: ['hiver'], tags: [], video: '/local/recettes/0123456789abcdef.mp4', photo: '/local/recettes/0123456789abcdef.webp' };

test('dureeEtape', () => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const d = w.__recettes.dureeEtape;
  assert.strictEqual(d('Enfourner à 140 °C pendant 4 heures.'), 14400);
  assert.strictEqual(d('Cuire pendant 4 h 30.'), 16200);
  assert.strictEqual(d('Laisser reposer 20 min puis 1 h au frais.'), 3600);
  assert.strictEqual(d('Mixer 30 secondes.'), 30);
  assert.strictEqual(d('1h30 de cuisson'), 5400);
  assert.strictEqual(d('Couper les carottes.'), null);
  assert.strictEqual(d('Ajouter 2 c. à soupe de sucre.'), null);
  assert.strictEqual(d('Servir à 20h.'), null);
  assert.strictEqual(d('Cuire 1 h 2 carottes à la fois.'), 3600);
  assert.strictEqual(d('Cuire 1,5 h.'), 5400);
  assert.strictEqual(d('Ajouter 10 cl de soja et 8 petites carottes.'), null);
});

test('liste vide puis une recette', async () => {
  let m = monter(async () => ({ response: { recettes: [] } }));
  await attendre();
  assert.match(m.carte.shadowRoot.textContent, /Aucune recette/);
  m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  await attendre();
  assert.match(m.carte.shadowRoot.textContent, /Bœuf carottes/);
});

test('erreur de lister : message et Réessayer', async () => {
  const m = monter(async () => { throw new Error('non_charge'); });
  await attendre();
  assert.match(m.carte.shadowRoot.textContent, /Recettes indisponibles/);
  assert.ok(m.carte.shadowRoot.querySelector('[data-act="recharger"]'));
});

test('la vidéo de la fiche survit aux mises à jour de hass', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  await attendre();
  m.carte.shadowRoot.querySelector('[data-act="fiche"]').click();
  const v1 = m.carte.shadowRoot.querySelector('.media video');
  assert.ok(v1 && v1.muted);
  m.carte.hass = { ...m.hass };
  m.carte.hass = { ...m.hass, states: { 'timer.minuteur_recette_1': { state: 'idle', attributes: {} } } };
  assert.strictEqual(m.carte.shadowRoot.querySelector('.media video'), v1);
});

test('mode cuisine : étapes, bouton minuteur, état gardé', async () => {
  const appels = [];
  const m = monter(async (d, s, data) => { appels.push([d, s, data]); return { response: { recettes: [RECETTE] } }; });
  m.hass.states = { 'timer.minuteur_recette_1': { state: 'idle', attributes: {} }, 'timer.minuteur_recette_2': { state: 'idle', attributes: {} }, 'timer.minuteur_recette_3': { state: 'idle', attributes: {} } };
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('[data-act="cuisiner"]').click();
  assert.match(sh.querySelector('.num').textContent, /Étape 1 sur 2/);
  assert.ok(!sh.querySelector('[data-act="minuteur"]'));
  sh.querySelector('[data-act="suiv"]').click();
  const bouton = sh.querySelector('[data-act="minuteur"]');
  assert.match(bouton.textContent, /4 h/);
  bouton.click(); bouton.click(); // deux touchers rapides
  await attendre();
  const lances = appels.filter((a) => a[0] === 'timer').map((a) => a[2].entity_id);
  assert.deepStrictEqual(lances, ['timer.minuteur_recette_1', 'timer.minuteur_recette_2']);
  assert.strictEqual(appels.find((a) => a[0] === 'timer')[2].duration, '04:00:00');
  // état du mode cuisine conservé si la carte est recréée (glissement)
  const m2 = monter(async () => ({ response: { recettes: [RECETTE] } }));
  m2.w.sessionStorage.setItem('recettes-cuisine', m.w.sessionStorage.getItem('recettes-cuisine'));
  const m3 = (() => { const c = m2.w.document.createElement('recettes-card'); c.setConfig({}); m2.w.document.body.appendChild(c); c.hass = { states: {}, callService: async () => ({ response: { recettes: [RECETTE] } }) }; return c; })();
  await attendre();
  assert.match(m3.shadowRoot.querySelector('.num').textContent, /Étape 2 sur 2/);
});

test('session restaurée bornée à la recette actuelle', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  m.w.sessionStorage.setItem('recettes-cuisine', JSON.stringify({ id: 'abc', etape: 5, coches: [0, 9], onglet: 'ingredients' }));
  const c = m.w.document.createElement('recettes-card'); c.setConfig({}); m.w.document.body.appendChild(c);
  c.hass = { states: {}, callService: async () => ({ response: { recettes: [RECETTE] } }) };
  await attendre();
  assert.match(c.shadowRoot.querySelector('.num').textContent, /Étape 2 sur 2/);
  assert.strictEqual(c.shadowRoot.querySelectorAll('.cases .fait').length, 1);
});

test('même lecteur vidéo entre fiche et mode cuisine ; retour à la liste = rechargement', async () => {
  let n = 0;
  const m = monter(async (d, s) => { if (s === 'lister') n++; return { response: { recettes: [RECETTE] } }; });
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  const v = sh.querySelector('.media video');
  sh.querySelector('[data-act="son"]').click();
  assert.strictEqual(v.muted, false);
  sh.querySelector('[data-act="cuisiner"]').click();
  assert.strictEqual(sh.querySelector('.vid video'), v);
  sh.querySelector('[data-act="quitter"]').click();
  assert.strictEqual(sh.querySelector('.media video'), v);
  assert.match(sh.querySelector('[data-act="son"]').getAttribute('aria-label'), /Couper/);
  sh.querySelector('[data-act="liste"]').click();
  await attendre();
  assert.strictEqual(n, 2);
});

test('commandes vidéo : saut sur la barre, vitesse, pause, aussi en mode cuisine', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  const v = sh.querySelector('.media video');
  Object.defineProperty(v, 'duration', { value: 40, configurable: true }); // jsdom ne charge pas de média
  const piste = sh.querySelector('.barre b');
  piste.getBoundingClientRect = () => ({ left: 100, width: 200, top: 0, height: 5 });
  const Ev = m.w.MouseEvent;
  sh.querySelector('.barre').dispatchEvent(new Ev('pointerdown', { bubbles: true, composed: true, clientX: 150 }));
  assert.strictEqual(v.currentTime, 10);
  sh.querySelector('.barre').dispatchEvent(new Ev('pointermove', { bubbles: true, composed: true, clientX: 500 })); // au-delà : borné
  assert.strictEqual(v.currentTime, 40);
  sh.querySelector('.barre').dispatchEvent(new Ev('pointerup', { bubbles: true, composed: true }));
  sh.querySelector('.barre').dispatchEvent(new Ev('pointermove', { bubbles: true, composed: true, clientX: 150 })); // relâché : sans effet
  assert.strictEqual(v.currentTime, 40);
  assert.strictEqual(sh.querySelector('.barre').getAttribute('aria-valuenow'), '100');
  const vitesse = sh.querySelector('[data-act="vitesse"]');
  assert.strictEqual(vitesse.textContent, '×1');
  vitesse.click(); assert.strictEqual(v.playbackRate, 1.5); assert.strictEqual(sh.querySelector('[data-act="vitesse"]').textContent, '×1,5');
  vitesse.click(); vitesse.click(); assert.strictEqual(v.playbackRate, 1);
  sh.querySelector('[data-act="cuisiner"]').click();
  assert.ok(sh.querySelector('.vid .barre') && sh.querySelector('.vid [data-act="lecture"]'));
});

test('minuteur en cours visible aussi sur la fiche et la liste, jamais annulé en quittant', async () => {
  const appels = [];
  const m = monter(async (d, s, data) => { appels.push([d, s]); return { response: { recettes: [RECETTE] } }; });
  const fin = new Date(Date.now() + 600000).toISOString();
  m.hass.states = { 'timer.minuteur_recette_1': { state: 'active', attributes: { finishes_at: fin } } };
  m.carte.hass = { ...m.hass };
  await attendre();
  const sh = m.carte.shadowRoot;
  assert.match(sh.querySelector('.tete .chips').textContent, /Minuteur/);
  sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('[data-act="cuisiner"]').click();
  sh.querySelector('[data-act="quitter"]').click();
  assert.match(sh.querySelector('.droite .chips').textContent, /Minuteur/);
  assert.ok(!appels.some((a) => a[0] === 'timer'));
  sh.querySelector('[data-act="cuisiner"]').click();
  sh.querySelector('[data-act="suiv"]').click();
  assert.match(sh.querySelector('.texte').textContent, /140 °C/);
});

const BIBLIO = Array.from({ length: 13 }, (_, i) => ({ ...RECETTE, id: 'r' + i, nom: 'Plat ' + i, saisons: [['hiver'], ['ete'], [], ['printemps', 'ete']][i % 4], ingredients: [{ texte: i === 5 ? '600 g de crème fraîche' : 'sel', court: 'x' }] }));

test('saison du mois à la française, recherche sans accents', () => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const { saisonDuMois: s, sansAccent: a } = w.__recettes;
  assert.deepStrictEqual([0, 1, 2, 4, 5, 7, 8, 10, 11].map(s), ['hiver', 'hiver', 'printemps', 'printemps', 'ete', 'ete', 'automne', 'automne', 'hiver']);
  assert.strictEqual(a('Bœuf Crème ÉTÉ'), 'boeuf creme ete');
});

test('bibliothèque : filtres de saison, toute l\'année incluse, recherche, état vide', async () => {
  const m = monter(async () => ({ response: { recettes: BIBLIO } }));
  await attendre();
  const sh = m.carte.shadowRoot, n = () => sh.querySelectorAll('.grille .tuile').length;
  const filtre = (f) => sh.querySelector(`.filtres [data-f="${f}"]`).click();
  assert.strictEqual(sh.querySelectorAll('.filtres button').length, 5);
  assert.strictEqual(sh.querySelectorAll('.filtres [aria-pressed="true"]').length, 1);
  assert.match(sh.querySelector('.filtres .ici').parentElement.dataset.f, /hiver|printemps|ete|automne/);
  filtre('tout'); assert.strictEqual(n(), 13); assert.strictEqual(sh.querySelector('.compte').textContent, '13 recettes');
  filtre('ete'); assert.strictEqual(n(), 9); // été + printemps-été + toute l'année
  assert.strictEqual(n(), BIBLIO.filter((r) => !r.saisons.length || r.saisons.includes('ete')).length);
  filtre('automne'); assert.strictEqual(n(), 3); // seulement « toute l'année »
  assert.strictEqual(m.w.JSON.parse(m.w.sessionStorage.getItem('recettes-filtre')).f, 'automne');
  // recherche : ignore le filtre, accents et majuscules, garde le champ
  const champ = sh.querySelector('.cherche input');
  champ.focus(); champ.value = 'creme FRAICHE'; champ.dispatchEvent(new m.w.Event('input', { bubbles: true, composed: true }));
  assert.strictEqual(n(), 1); assert.strictEqual(sh.querySelector('.compte').textContent, '1 résultat');
  assert.strictEqual(sh.querySelector('.cherche input'), champ); // pas reconstruit
  assert.strictEqual(sh.activeElement, champ);
  champ.value = 'zzz'; champ.dispatchEvent(new m.w.Event('input', { bubbles: true, composed: true }));
  assert.match(sh.querySelector('.vide').textContent, /Aucune recette pour « zzz »/);
  sh.querySelector('.vide [data-act="effacer"]').click();
  assert.strictEqual(n(), 3); assert.strictEqual(champ.value, '');
  // retour depuis une fiche : filtre gardé
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="liste"]').click(); await attendre();
  assert.strictEqual(sh.querySelector('.filtres [aria-pressed="true"]').dataset.f, 'automne');
});

test('moins de 12 recettes : pas de filtre, tout est affiché', async () => {
  const m = monter(async () => ({ response: { recettes: BIBLIO.slice(0, 5) } }));
  await attendre();
  const sh = m.carte.shadowRoot;
  assert.ok(!sh.querySelector('.filtres'));
  assert.strictEqual(sh.querySelectorAll('.grille .tuile').length, 5);
  assert.strictEqual(sh.querySelector('.compte').textContent, '5 recettes');
});

test('recherche : espaces seuls ignorés, vidée quand la carte quitte la page même depuis une fiche', async () => {
  const m = monter(async () => ({ response: { recettes: BIBLIO } }));
  await attendre();
  const sh = m.carte.shadowRoot, champ = () => sh.querySelector('.cherche input');
  sh.querySelector('.filtres [data-f="tout"]').click();
  champ().value = '   '; champ().dispatchEvent(new m.w.Event('input', { bubbles: true, composed: true }));
  assert.strictEqual(sh.querySelector('.compte').textContent, '13 recettes');
  champ().value = 'plat 5'; champ().dispatchEvent(new m.w.Event('input', { bubbles: true, composed: true }));
  sh.querySelector('[data-act="fiche"]').click();
  m.carte.remove(); m.w.document.body.appendChild(m.carte);
  sh.querySelector('[data-act="liste"]').click(); await attendre();
  assert.strictEqual(champ().value, ''); assert.strictEqual(sh.querySelectorAll('.grille .tuile').length, 13);
  assert.ok(!sh.querySelector('.cherche label button')); // bouton hors du label
});
