// Tests de la carte : node --test tests/ (nécessite jsdom : npm install jsdom)
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const CODE = fs.readFileSync(path.join(__dirname, '..', 'custom_components', 'recettes', 'www', 'recettes-card.js'), 'utf8');

// `callApi` (lecture du calendrier, format HTTP) est servi par l'abonnement et jamais mis dans hass : la carte ne doit plus lire en HTTP.
const connexion = (callApi, abos = { ouverts: [], fermes: 0 }) => ({ subscribeMessage: async (cb, msg) => {
  abos.ouverts.push(msg);
  Promise.resolve(callApi('GET', `calendars/${msg.entity_id}?start=${encodeURIComponent(msg.start)}&end=${encodeURIComponent(msg.end)}`))
    .then((evs) => cb({ events: evs && evs.map((e) => ({ ...e, start: e.start.dateTime || e.start.date })) }));
  return async () => { abos.fermes++; };
} });

function monter(callService, config = {}, extra = {}) {
  const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://exemple.test/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  FENETRES.push(w);
  w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
  w.HTMLMediaElement.prototype.pause = function () {};
  w.eval(CODE);
  const carte = w.document.createElement('recettes-card');
  carte.setConfig(config);
  w.document.body.appendChild(carte);
  const { callApi, ...reste } = extra, abos = { ouverts: [], fermes: 0 };
  const hass = { states: {}, callService, connection: connexion(callApi, abos), ...reste };
  carte.hass = hass;
  return { w, carte, hass, abos };
}
const FENETRES = [];
after(() => FENETRES.forEach((w) => w.close()));
const attendre = () => new Promise((r) => setTimeout(r, 0));
const RECETTE = { id: 'abc', nom: 'Bœuf carottes', ingredients: [{ texte: '2 joues', court: 'joues' }], etapes: ['Préparer.', 'Cuire 4 heures à 140 °C.'], saisons: ['hiver'], tags: [], video: '/local/recettes/0123456789abcdef.mp4', photo: '/local/recettes/0123456789abcdef.webp' };

test('accompagnements : proposés pour une viande, comptés dans les courses, partis avec leur plat', async () => {
  const viande = { ...RECETTE, tags: ['Viande'] }, evs = [];
  const jour = new Date(); jour.setHours(19, 30, 0, 0); if (jour < new Date()) jour.setDate(jour.getDate());
  const ev = (uid, summary, description) => ({ uid, summary, description, start: { dateTime: jour.toISOString() } });
  evs.push(ev('1', viande.nom, 'recette:abc'));
  const supprimes = [];
  const m = monter(async (d) => (d === 'recettes' ? { response: { recettes: [viande] } } : { response: { 'todo.c': { items: [] } } }), { calendrier: 'calendar.repas', liste_courses: 'todo.c' }, {
    callApi: async () => evs.slice(),
    callWS: async (msg) => {
      if (msg.type === 'calendar/event/create') evs.push(ev(String(evs.length + 1), msg.event.summary, msg.event.description));
      if (msg.type === 'calendar/event/delete') { supprimes.push(msg.uid); evs.splice(evs.findIndex((e) => e.uid === msg.uid), 1); }
    },
  });
  const sh = m.carte.shadowRoot, pause = () => new Promise((r) => setTimeout(r, 20));
  await pause();
  sh.querySelector('[data-act="p-semaine"]').click(); await pause();
  sh.querySelector('[data-act="acc"]').click();
  sh.querySelector('[data-act="acc-poser"][data-noms="Riz"]').click(); await pause();
  assert.strictEqual(evs[1].description, 'acc');
  assert.match(sh.querySelector('.acc').textContent, /Riz/);
  sh.querySelector('[data-act="courses-semaine"]').click(); await pause();
  assert.match(sh.querySelector('.articles').textContent, /Riz/);
  sh.querySelector('[data-act="fermer-modal"]').click();
  sh.querySelector('.creneau .retirer').click(); await pause();
  assert.deepStrictEqual(supprimes.sort(), ['1', '2']);
});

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
  bouton.click(); bouton.click(); // double toucher : un seul minuteur
  m.carte._lancerMinuteur(60, 'Minuteur'); // un autre lancement aussitôt ne reprend pas le même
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
  // Après un saut, les timeupdate ne remplacent plus l'icône sous le doigt.
  const icone = sh.querySelector('[data-act="lecture"] svg');
  v.dispatchEvent(new m.w.Event('timeupdate')); v.dispatchEvent(new m.w.Event('timeupdate'));
  assert.strictEqual(sh.querySelector('[data-act="lecture"] svg'), icone);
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
  const dock = () => sh.querySelector('.dock .dock-m');
  assert.match(dock().textContent, /Minuteur/); // le bloc est dans la coquille : il reste d'une page à l'autre
  sh.querySelector('[data-act="fiche"]').click();
  assert.ok(dock());
  sh.querySelector('[data-act="cuisiner"]').click();
  assert.ok(dock());
  sh.querySelector('[data-act="quitter"]').click();
  assert.match(dock().textContent, /Minuteur/);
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
  assert.strictEqual(sh.querySelectorAll('.filtres [data-f]').length, 5);
  assert.strictEqual(sh.querySelector('.filtres [data-f][aria-pressed="true"]').dataset.f, 'tout'); // « Tout » par défaut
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
  assert.strictEqual(sh.querySelector('.filtres [data-f][aria-pressed="true"]').dataset.f, 'automne');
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


const cle = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const PLAT = { ...RECETTE, id: 'abc', nom: 'Bœuf carottes', ingredients: [{ texte: '2 joues', court: 'joues' }, { texte: '600 g de carottes', court: 'Carottes' }, { texte: 'Gros sel', court: 'gros sel' }] };

test('planning : lundi → dimanche, ajout dans un créneau, retrait en deux touchers', async () => {
  const ws = [], lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  const mardi = new Date(lundi); mardi.setDate(mardi.getDate() + 1); mardi.setHours(19, 30);
  let evs = [{ uid: 'u1', summary: 'Bœuf carottes', description: 'recette:abc', start: { dateTime: lundi.toISOString() } }, { uid: 'u2', summary: 'Pizza', description: '', start: { dateTime: mardi.toISOString() } }];
  const m = monter(async () => ({ response: { recettes: [PLAT] } }), { calendrier: 'calendar.repas' },
    { callApi: async () => evs, callWS: async (msg) => { ws.push(msg); return {}; } });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, rangs = [...sh.querySelectorAll('.jour')];
  assert.strictEqual(sh.querySelector('h1').textContent, 'Semaine prochaine');
  assert.strictEqual(rangs.length, 7);
  assert.deepStrictEqual(rangs.map((r) => r.querySelector('b').textContent), ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']);
  assert.match(rangs[0].textContent, /Midi\s*Bœuf carottes/);
  assert.match(rangs[1].textContent, /Soir\s*Pizza/);
  assert.ok(rangs[0].querySelector('[data-act="fiche"][data-id="abc"]'));
  // ajout : soir du lundi
  rangs[0].querySelector('[data-act="choisir"][data-cr="soir"]').click();
  assert.ok(sh.querySelector('.modal .mini-grille [data-act="poser-recette"]'));
  assert.match(sh.querySelector('.modal').textContent, /Restes de Bœuf carottes/); // midi -> restes le soir
  sh.querySelector('.modal [data-act="poser-recette"]').click(); await attendre();
  const c = ws.find((x) => x.type === 'calendar/event/create');
  assert.strictEqual(c.entity_id, 'calendar.repas'); assert.strictEqual(c.event.description, 'recette:abc');
  assert.strictEqual(new Date(c.event.dtstart).getHours(), 19); assert.strictEqual(cle(new Date(c.event.dtstart)), cle(lundi));
  assert.ok(!sh.querySelector('.modal'));
  // retrait : un seul toucher
  evs = evs.slice(0, 1);
  sh.querySelector('[data-act="retirer"][data-cle="u2|"]').click(); await attendre();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ws.find((x) => x.type === 'calendar/event/delete'))), { type: 'calendar/event/delete', entity_id: 'calendar.repas', uid: 'u2' });
  // texte libre
  sh.querySelector('.jour [data-act="choisir"]').click();
  const champ = sh.querySelector('.modal .libre input'); champ.value = '  Resto  ';
  sh.querySelector('.modal [data-act="poser-libre"]').click(); await attendre();
  assert.strictEqual(ws.filter((x) => x.type === 'calendar/event/create').pop().event.summary, 'Resto');
});

test('planning : ouvre sur la semaine en cours ; les semaines passées se consultent sans rien modifier', async () => {
  const lu = new Date(); lu.setHours(12, 30, 0, 0); lu.setDate(lu.getDate() - ((lu.getDay() + 6) % 7) - 7); // lundi de la semaine dernière
  const ev = (uid, summary, description) => ({ uid, summary, description, start: { dateTime: lu.toISOString() } }), lectures = [];
  const viande = { ...PLAT, tags: ['Viande'] }; // un plat qui proposerait « + Accompagnement »
  const m = monter(async (d) => (d === 'recettes' ? { response: { recettes: [viande] } } : { response: { 'todo.c': { items: [] } } }), { calendrier: 'calendar.repas', liste_courses: 'todo.c' },
    { callApi: async (verbe, url) => { lectures.push(decodeURIComponent(url)); return [ev('1', viande.nom, 'recette:' + viande.id), ev('2', 'Riz', 'acc')]; } });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, titre = () => sh.querySelector('h1').textContent, q = (s) => sh.querySelector(s);
  const clic = async (a) => { q(`[data-act="${a}"]`).click(); await attendre(); await attendre(); };
  assert.strictEqual(titre(), 'Cette semaine'); assert.strictEqual(sh.querySelectorAll('.jour.auj').length, 1);
  assert.strictEqual(q('.jour.auj').getAttribute('aria-current'), 'date');
  await clic('sem-prec');
  assert.strictEqual(titre(), 'Semaine dernière');
  assert.match(q('.jours').textContent, new RegExp(viande.nom + '.*Riz'));
  assert.ok(q('.jours [data-act="fiche"]'), 'la recette reste consultable');
  for (const a of ['choisir', 'retirer', 'acc']) assert.ok(!q(`.jours [data-act="${a}"]`), a);
  assert.ok(q('[data-act="vider-semaine"]').hidden && q('[data-act="courses-semaine"]').hidden);
  await clic('sem-prec'); assert.match(titre(), /^Semaine du \d+$/);
  const demande = new Date(lectures.pop().match(/start=([^&]+)/)[1]), voulu = new Date(lu); voulu.setDate(voulu.getDate() - 7); voulu.setHours(0, 0, 0, 0);
  assert.ok(demande <= voulu, 'le calendrier est relu assez loin en arrière');
  await clic('sem-suiv'); await clic('sem-suiv');
  assert.strictEqual(titre(), 'Cette semaine');
  assert.ok(q('.jours [data-act="choisir"]') && !q('[data-act="vider-semaine"]').hidden && !q('[data-act="courses-semaine"]').hidden);
  await clic('sem-suiv'); assert.strictEqual(titre(), 'Semaine prochaine');
  await clic('sem-suiv'); assert.match(q('.p-sem').textContent, /\d+( \S+)? – \d+ /); // « 4 – 10 janvier » ou « 28 décembre – 3 janvier »
  await clic('p-semaine'); assert.strictEqual(titre(), 'Cette semaine'); // l'onglet Planning revient sur la semaine en cours
});

test('courses depuis la fiche : déjà sur la liste et « à la maison » décochés, seuls les cochés partent', async () => {
  const appels = [];
  const m = monter(async (d, s, data, target) => {
    appels.push([d, s, data, target]);
    if (s === 'get_items') return { response: { 'todo.courses': { items: [{ summary: 'carottes', status: 'needs_action' }] } } };
    return { response: { recettes: [PLAT] } };
  }, { liste_courses: 'todo.courses' }); // « gros sel » décoché grâce à l'exception « sel » des produits par défaut
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('[data-act="courses"]').click(); await attendre(); await attendre();
  const box = (n) => [...sh.querySelectorAll('.article')].find((l) => l.querySelector('.n').textContent === n).querySelector('input');
  assert.ok(box('Carottes').disabled && !box('Carottes').checked);
  assert.ok(!box('gros sel').checked && box('joues').checked);
  assert.match(sh.querySelector('[data-act="envoyer"]').textContent, /Ajouter 1 article$/);
  sh.querySelector('[data-act="envoyer"]').click(); await attendre(); await attendre();
  const ajouts = appels.filter((a) => a[1] === 'add_item');
  assert.deepStrictEqual(ajouts.map((a) => [a[2].item, a[3].entity_id]), [['joues', 'todo.courses']]);
  assert.match(sh.querySelector('.messages').textContent, /1 article ajouté/);
});

test('courses : pluriels et « frais » regroupés, « crème fraîche » intacte, « chez soi » et liste reconnus malgré le pluriel', async () => {
  const ing = (...cs) => cs.map((c) => ({ texte: `1 ${c}`, court: c }));
  const plat = { ...PLAT, ingredients: ing('échalotes', 'échalote', 'gingembre frais', 'gingembre', 'oignons', 'crème fraîche', 'crème liquide', 'thyms', "za'atar", 'sauce soja foncée') };
  const m = monter(async (d, s) => (s === 'get_items' ? { response: { 'todo.courses': { items: [{ summary: 'Oignon', status: 'needs_action' }] } } } : { response: { recettes: [plat] } }),
    { liste_courses: 'todo.courses', a_la_maison: ['thym', "za'atar", 'sauce soja'] });
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('[data-act="courses"]').click(); await attendre(); await attendre();
  const lignes = [...sh.querySelectorAll('.article')].map((l) => [l.querySelector('.n').textContent, l.querySelector('input')]);
  assert.deepStrictEqual(lignes.map((l) => l[0]).sort(), ['crème fraîche', 'crème liquide', 'gingembre', 'oignons', 'sauce soja foncée', 'thyms', "za'atar", 'échalote']);
  const etat = Object.fromEntries(lignes.map(([n, i]) => [n, i.disabled ? 'liste' : i.checked ? 'coché' : 'décoché']));
  assert.deepStrictEqual(etat, { 'crème fraîche': 'coché', 'crème liquide': 'coché', gingembre: 'coché', oignons: 'liste', 'sauce soja foncée': 'coché', thyms: 'décoché', "za'atar": 'décoché', échalote: 'coché' });
});

test('courses : « À acheter » rangé par rayon, produits transformés à l\'épicerie, inconnu dans « Autres »', async () => {
  const ing = (...cs) => cs.map((c) => ({ texte: `1 ${c}`, court: c }));
  const plat = { ...PLAT, ingredients: ing('poulet', 'carottes', 'pommes', 'filet de saumon', 'yaourt vanille', 'lait de coco', 'sauce soja', 'pommes de terre', 'beurre demi-sel', 'zorglub') };
  const m = monter(async (d, s) => (s === 'get_items' ? { response: { 'todo.courses': { items: [] } } } : { response: { recettes: [plat] } }), { liste_courses: 'todo.courses', a_la_maison: [] });
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('[data-act="courses"]').click(); await attendre(); await attendre();
  const rayons = {}; let cur;
  for (const e of sh.querySelectorAll('.articles h4.rayon, .articles .article')) { if (e.matches('h4')) rayons[cur = e.textContent] = []; else rayons[cur].push(e.querySelector('.n').textContent); }
  assert.deepStrictEqual(Object.keys(rayons), ['Légumes et herbes', 'Fruits', 'Viandes', 'Poissons', 'Produits laitiers', 'Épicerie', 'Autres']);
  assert.strictEqual(new Set([...sh.querySelectorAll('h4.rayon')].map((h) => h.getAttribute('style'))).size, 7); // une couleur par rayon
  assert.deepStrictEqual(rayons, { 'Légumes et herbes': ['carottes', 'pommes de terre'], Fruits: ['pommes'], Viandes: ['poulet'], Poissons: ['filet de saumon'], 'Produits laitiers': ['beurre demi-sel', 'yaourt vanille'], Épicerie: ['lait de coco', 'sauce soja'], Autres: ['zorglub'] });
});

test('sans calendrier ni liste configurés : pas de Planning, pas de boutons', async () => {
  const m = monter(async () => ({ response: { recettes: [PLAT] } }));
  await attendre();
  const sh = m.carte.shadowRoot;
  assert.ok(sh.querySelector('.liste') && sh.querySelector('.pages').classList.contains('cache')); // sans calendrier : pas de menu
  sh.querySelector('[data-act="fiche"]').click();
  assert.ok(!sh.querySelector('[data-act="courses"]') && !sh.querySelector('[data-act="planning"]'));
});

test('planning : double toucher = un seul repas, Entrée dans la recherche ne pose rien, récurrence retirée seule', async () => {
  const ws = []; let fin;
  const auj = new Date(); auj.setHours(19, 30, 0, 0); auj.setDate(auj.getDate() - ((auj.getDay() + 6) % 7) + 7); // lundi de la semaine prochaine
  const evs = [{ uid: 'r1', recurrence_id: '20261218T193000', summary: 'Pizza', description: '', start: { dateTime: auj.toISOString() } }, { uid: 'j', summary: 'Férié', start: { date: cle(auj) } }];
  const m = monter(async () => ({ response: { recettes: [PLAT] } }), { calendrier: 'calendar.repas' },
    { callApi: async () => evs, callWS: (msg) => { ws.push(msg); return new Promise((r) => { fin = r; }); } });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot;
  const midi = `.jour[data-jour="${cle(auj)}"] [data-act="choisir"][data-cr="midi"]`;
  assert.ok(sh.querySelector(midi), 'journée entière ignorée');
  sh.querySelector(midi).click();
  sh.querySelector('.modal .libre input').value = 'Resto';
  const recherche = sh.querySelector('.modal .cherche-m');
  recherche.dispatchEvent(new m.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
  assert.strictEqual(ws.length, 0);
  const v = sh.querySelector('.modal [data-act="poser-recette"]'); v.click(); v.click(); fin({}); await attendre(); await attendre();
  assert.strictEqual(ws.filter((x) => x.type === 'calendar/event/create').length, 1);
  const b = () => sh.querySelector('[data-act="retirer"][data-cle="r1|20261218T193000"]');
  b().click(); fin({});
  const del = ws.find((x) => x.type === 'calendar/event/delete');
  assert.strictEqual(del.recurrence_id, '20261218T193000');
});

test('filtre de cuisine : se combine avec la saison, mémorisé, absent sous 2 cuisines ou 12 recettes', async () => {
  const CUIS = BIBLIO.map((r, i) => ({ ...r, cuisine: i < 6 ? 'Italienne' : i < 9 ? 'Asiatique' : i < 11 ? 'Française' : undefined })); // 6 / 3 / 2 / sans
  const m = monter(async () => ({ response: { recettes: CUIS } }));
  await attendre();
  const sh = m.carte.shadowRoot, n = () => sh.querySelectorAll('.grille .tuile').length;
  const cuisine = (c) => sh.querySelector(`[data-act="cuisine"][data-c="${c}"]`).click();
  const noms = () => [...sh.querySelectorAll('[data-act="cuisine"]')].map((b) => b.dataset.c);
  assert.deepStrictEqual(noms(), ['tout', 'Italienne', 'Asiatique', 'Française']); // les plus fréquentes d'abord
  sh.querySelector('.filtres [data-f="tout"]').click();
  assert.strictEqual(n(), 13);
  cuisine('Italienne'); assert.strictEqual(n(), 6);
  assert.strictEqual(sh.querySelector('.compte').textContent, '6 recettes · Italienne');
  assert.strictEqual(sh.querySelector('[data-act="cuisine"][aria-pressed="true"]').dataset.c, 'Italienne');
  sh.querySelector('.filtres [data-f="hiver"]').click(); // Italienne + hiver (+ toute l'année)
  assert.strictEqual(n(), CUIS.filter((r) => r.cuisine === 'Italienne' && (!r.saisons.length || r.saisons.includes('hiver'))).length);
  const memo = m.w.JSON.parse(m.w.sessionStorage.getItem('recettes-filtre'));
  assert.strictEqual(memo.c, 'Italienne'); assert.strictEqual(memo.f, 'hiver');
  // recherche : ignore les deux filtres
  const champ = sh.querySelector('.cherche input');
  champ.value = 'plat 12'; champ.dispatchEvent(new m.w.Event('input', { bubbles: true, composed: true }));
  assert.strictEqual(n(), 1);
  assert.ok(!sh.querySelector('.filtres button:not([data-o])[aria-pressed="true"]'));
  sh.querySelector('[data-act="effacer"]').click();
  // « Voir tout » remet saison et cuisine à zéro
  const hiver = Array.from({ length: 12 }, (_, i) => ({ ...RECETTE, id: 'h' + i, nom: 'H' + i, saisons: ['hiver'], cuisine: i < 6 ? 'Italienne' : 'Française' }));
  const h = monter(async () => ({ response: { recettes: hiver } })); await attendre();
  const hs = h.carte.shadowRoot;
  hs.querySelector('[data-act="cuisine"][data-c="Française"]').click(); hs.querySelector('.filtres [data-f="ete"]').click();
  assert.strictEqual(hs.querySelectorAll('.grille .tuile').length, 0);
  assert.match(hs.querySelector('.vide').textContent, /Aucune recette avec ces filtres/);
  hs.querySelector('[data-act="tout-filtres"]').click();
  assert.strictEqual(hs.querySelectorAll('.grille .tuile').length, 12);
  assert.strictEqual(hs.querySelector('[data-act="cuisine"][aria-pressed="true"]').dataset.c, 'tout');
  // la fiche montre la cuisine
  sh.querySelector('.filtres [data-f="tout"]').click(); cuisine('Asiatique');
  sh.querySelector('[data-act="fiche"]').click();
  assert.match(sh.querySelector('.droite .etiq').textContent, /Asiatique/);
  // une seule cuisine, ou moins de 12 recettes : pas de rangée
  const une = monter(async () => ({ response: { recettes: BIBLIO.map((r) => ({ ...r, cuisine: 'Française' })) } })); await attendre();
  assert.ok(!une.carte.shadowRoot.querySelector('[data-act="cuisine"]') && une.carte.shadowRoot.querySelector('.filtres'));
  const peu = monter(async () => ({ response: { recettes: CUIS.slice(0, 5) } })); await attendre();
  assert.ok(!peu.carte.shadowRoot.querySelector('.filtres'));
  // une cuisine mémorisée qui n'existe plus : retour sur « Toutes »
  const old = monter(async () => ({ response: { recettes: BIBLIO.map((r, i) => ({ ...r, cuisine: i % 2 ? 'Française' : 'Italienne' })) } }));
  old.w.sessionStorage.setItem('recettes-filtre', JSON.stringify({ f: 'tout', c: 'Disparue', saison: 'hiver' }));
  const c2 = old.w.document.createElement('recettes-card'); c2.setConfig({}); old.w.document.body.appendChild(c2); c2.hass = { states: {}, callService: async () => ({ response: { recettes: BIBLIO.map((r, i) => ({ ...r, cuisine: i % 2 ? 'Française' : 'Italienne' })) } }) };
  await attendre();
  assert.strictEqual(c2.shadowRoot.querySelector('[data-act="cuisine"][aria-pressed="true"]').dataset.c, 'tout');
});

test('mode cuisine : emojis facultatifs, nom toujours affiché, ingrédients de l\'étape surlignés', async () => {
  const R = { ...RECETTE, etapes: ['Éplucher.', 'Cuire.', 'Servir.'], ingredients: [
    { texte: '600 g de carottes', court: 'carottes', emoji: '🥕', etapes: [1] },
    { texte: '1 oignon', court: 'oignon', etapes: [1, 2] }, // sans emoji
    { texte: 'Sel', court: 'sel', emoji: '🧂', etapes: [2] },
    { texte: 'Persil', court: 'persil' }, // sans étape : jamais surligné
  ] };
  const m = monter(async () => ({ response: { recettes: [R] } }));
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  const lis = [...sh.querySelectorAll('.ingr li')];
  assert.strictEqual(lis.length, 4);
  assert.deepStrictEqual(lis.map((l) => l.querySelector('span:last-child').textContent), ['600 g de carottes', '1 oignon', 'Sel', 'Persil']); // les noms sont toujours là
  assert.deepStrictEqual(lis.map((l) => l.querySelector('.em').textContent), ['🥕', '', '🧂', '']);
  assert.ok([...sh.querySelectorAll('.em')].every((e) => e.getAttribute('aria-hidden') === 'true'));
  sh.querySelector('[data-act="cuisiner"]').click();
  const sert = () => [...sh.querySelectorAll('.cases button')].map((b, i) => b.classList.contains('sert') ? i : -1).filter((i) => i >= 0);
  assert.deepStrictEqual(sert(), [0, 1]); // étape 1
  sh.querySelector('[data-act="suiv"]').click(); assert.deepStrictEqual(sert(), [1, 2]); // étape 2
  sh.querySelector('[data-act="suiv"]').click(); assert.deepStrictEqual(sert(), []); // étape 3 : rien
  sh.querySelector('[data-act="prec"]').click(); sh.querySelector('[data-act="prec"]').click();
  assert.deepStrictEqual(sert(), [0, 1]);
  // cocher ne change pas la surbrillance, et garde le nom
  sh.querySelector('.cases [data-n="0"]').click();
  const b0 = sh.querySelector('.cases [data-n="0"]');
  assert.ok(b0.classList.contains('fait') && b0.classList.contains('sert'));
  assert.match(b0.textContent, /600 g de carottes/);
  // reprise de session : étape mémorisée, puis recette raccourcie (étape bornée, surbrillance recalculée)
  sh.querySelector('[data-act="suiv"]').click(); // étape 2
  const memo = m.w.sessionStorage.getItem('recettes-cuisine');
  const reprise = (recette) => {
    const m2 = monter(async () => ({ response: { recettes: [recette] } }));
    m2.w.sessionStorage.setItem('recettes-cuisine', memo);
    const c = m2.w.document.createElement('recettes-card'); c.setConfig({}); m2.w.document.body.appendChild(c);
    c.hass = { states: {}, callService: async () => ({ response: { recettes: [recette] } }) };
    return attendre().then(() => c.shadowRoot);
  };
  const s2 = await reprise(R);
  assert.match(s2.querySelector('.num').textContent, /Étape 2 sur 3/);
  assert.deepStrictEqual([...s2.querySelectorAll('.cases button')].map((x, i) => x.classList.contains('sert') ? i : -1).filter((i) => i >= 0), [1, 2]);
  assert.strictEqual(s2.querySelector('.cases [data-n="2"]').getAttribute('aria-current'), 'step');
  const s3 = await reprise({ ...R, etapes: ['Éplucher.'] }); // une seule étape : la 2e n'existe plus
  assert.match(s3.querySelector('.num').textContent, /Étape 1 sur 1/);
  assert.deepStrictEqual([...s3.querySelectorAll('.cases button')].map((x, i) => x.classList.contains('sert') ? i : -1).filter((i) => i >= 0), [0, 1]);
});

test('toucher n\'importe où sur la vidéo = lecture / pause, aussi en mode cuisine ; la barre et les boutons restent seuls', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  const v = sh.querySelector('.media video');
  let etat = 'pause', appels = [];
  Object.defineProperty(v, 'paused', { get: () => etat === 'pause', configurable: true });
  v.play = () => { appels.push('play'); etat = 'lecture'; return Promise.resolve(); };
  v.pause = () => { appels.push('pause'); etat = 'pause'; };
  v.click(); v.click();
  assert.deepStrictEqual(appels, ['play', 'pause']);
  assert.strictEqual(sh.querySelector('[data-act="lecture"]').getAttribute('aria-label'), 'Lecture'); // icône remise à jour
  v.click(); assert.strictEqual(sh.querySelector('[data-act="lecture"]').getAttribute('aria-label'), 'Pause');
  appels = [];
  sh.querySelector('.barre').click(); sh.querySelector('[data-act="vitesse"]').click(); // ni la barre ni les autres boutons
  assert.deepStrictEqual(appels, []);
  sh.querySelector('[data-act="lecture"]').click(); assert.deepStrictEqual(appels, ['pause']); // le bouton fait toujours un seul basculement
  sh.querySelector('[data-act="cuisiner"]').click();
  const v2 = sh.querySelector('.vid video'); assert.strictEqual(v2, v); // même lecteur déplacé
  appels = []; v2.click(); assert.strictEqual(appels.length, 1);
});


test('cuisine : filtre sans rangée visible ignoré, recherche par cuisine ; fin de glissement de la barre = pas de lecture/pause', async () => {
  const une = BIBLIO.map((r) => ({ ...r, cuisine: 'Italienne' })); // une seule cuisine
  const m = monter(async () => ({ response: { recettes: une } }));
  m.w.sessionStorage.setItem('recettes-filtre', JSON.stringify({ f: 'tout', c: 'Italienne', saison: 'hiver' }));
  const c = m.w.document.createElement('recettes-card'); c.setConfig({}); m.w.document.body.appendChild(c);
  c.hass = { states: {}, callService: async () => ({ response: { recettes: une.map((r, i) => ({ ...r, cuisine: i < 3 ? 'Italienne' : 'Française' })) } }) };
  await attendre();
  assert.strictEqual(c.shadowRoot.querySelector('[data-act="cuisine"][aria-pressed="true"]').dataset.c, 'Italienne'); // 2 cuisines : rangée visible, choix mémorisé appliqué
  assert.strictEqual(c.shadowRoot.querySelectorAll('.grille .tuile').length, 3);
  const seule = BIBLIO.map((r, i) => ({ ...r, cuisine: i === 0 ? 'Italienne' : undefined })); // une seule cuisine présente
  const m1 = monter(async () => ({ response: { recettes: seule } }));
  await attendre();
  const sh = m1.carte.shadowRoot;
  assert.ok(!sh.querySelector('[data-act="cuisine"]'));
  sh.querySelector('.filtres [data-f="tout"]').click();
  m1.carte._cuisineF = 'Italienne'; m1.carte._majGrille();
  assert.strictEqual(sh.querySelectorAll('.grille .tuile').length, 13); // pas de rangée = pas de filtre caché
  const champ = sh.querySelector('.cherche input'); champ.value = 'italienne'; champ.dispatchEvent(new m1.w.Event('input', { bubbles: true, composed: true }));
  assert.strictEqual(sh.querySelectorAll('.grille .tuile').length, 1); // la recherche trouve par cuisine
  // glissement de la barre relâché au-dessus de la vidéo : le clic de fin ne bascule rien
  champ.value = ''; champ.dispatchEvent(new m1.w.Event('input', { bubbles: true, composed: true }));
  sh.querySelector('[data-act="fiche"]').click();
  const v = sh.querySelector('.media video'); let appels = 0;
  Object.defineProperty(v, 'duration', { value: 40, configurable: true });
  v.play = () => { appels++; return Promise.resolve(); };
  sh.querySelector('.barre b').getBoundingClientRect = () => ({ left: 0, width: 100, top: 0, height: 5 });
  const Ev = m1.w.MouseEvent;
  sh.querySelector('.barre').dispatchEvent(new Ev('pointerdown', { bubbles: true, composed: true, clientX: 10 }));
  sh.querySelector('.barre').dispatchEvent(new Ev('pointerup', { bubbles: true, composed: true }));
  v.click(); assert.strictEqual(appels, 0); // clic de fin de glissement
  m1.carte._finGlisse = Date.now() - 1000; v.click(); assert.strictEqual(appels, 1); // un vrai toucher ensuite
});

test('agent IA : bulles, attente, conversation gardée, erreur lisible et message rendu', async () => {
  const appels = [];
  let repondre;
  const callService = (d, s, data) => {
    if (d !== 'conversation') return Promise.resolve({ response: { recettes: [RECETTE] } });
    appels.push(data);
    return new Promise((r) => { repondre = (type, speech) => r({ response: { conversation_id: 'c1', response: { response_type: type, speech: { plain: { speech } } } } }); });
  };
  const m = monter(callService, { calendrier: 'calendar.repas', agent: 'conversation.repas' }, { callApi: async () => [] });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, clic = async (sel) => { sh.querySelector(sel).click(); await attendre(); await attendre(); };
  await clic('[data-act="p-semaine"]');
  const chat = sh.querySelector('.chat'), bulles = () => [...sh.querySelectorAll('.msg span')].slice(-2).map((x) => x.textContent);
  assert.ok(chat.hidden);
  await clic('.agent > [data-act="menu"]');
  assert.ok(!chat.hidden);
  const raton = sh.querySelector('.agent>button');
  raton.dispatchEvent(new m.w.MouseEvent('pointerdown', { bubbles: true, composed: true }));
  assert.ok(raton.classList.contains('presse') && !raton.querySelector('lum-halo'));
  const champ = sh.querySelector('.demande');
  champ.value = 'du poisson'; await clic('[data-act="demander"]');
  assert.ok(sh.querySelector('.attend') && champ.value === '');
  repondre('action_done', 'Un <cabillaud> ?\n* **Lundi** : curry'); await attendre(); await attendre();
  await new Promise((r) => setTimeout(r, 300)); // frappe terminée
  assert.ok(!sh.querySelector('.attend'));
  assert.strictEqual(sh.querySelector('.fil .msg:last-child b').textContent, 'Herbert\u00a0:');
  assert.deepStrictEqual(bulles(), ['du poisson', 'Un <cabillaud> ?\n• Lundi : curry']);
  champ.value = 'oui'; await clic('[data-act="demander"]');
  repondre('error', 'Sorry, 503'); await attendre(); await attendre();
  await new Promise((r) => setTimeout(r, 300));
  assert.match(bulles()[1], /n'a pas répondu/);
  assert.strictEqual(champ.value, 'oui');
  champ.value = 'brouillon'; await clic('[data-act="question"]');
  repondre('action_done', 'Fait.'); await attendre(); await attendre();
  assert.strictEqual(champ.value, 'brouillon');
  assert.deepStrictEqual(appels.map((a) => [a.agent_id, a.text, a.conversation_id]), [['conversation.repas', 'du poisson', undefined], ['conversation.repas', 'oui', 'c1'], ['conversation.repas', 'On mange quoi cette semaine ?', 'c1']]);
  sh.querySelectorAll('[data-act="question"]')[1].click(); await attendre();
  assert.strictEqual(appels.at(-1).text, "Cuisiner avec ce que j'ai");
});

test('échelle : fourchettes, fractions, lignes sans quantité, retour aux parts d\'origine', () => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const e = w.__recettes.echelle;
  assert.strictEqual(e('120 à 150 g de fèves', 2), '240 à 300 g de fèves');
  assert.strictEqual(e('1,5 kg de bœuf', 1.5), '2,25 kg de bœuf');
  assert.strictEqual(e('1/2 oignon', 3), '1,5 oignon');
  assert.strictEqual(e('2-3 gousses d\'ail', 2), '4-6 gousses d\'ail');
  assert.strictEqual(e('1 boîte de tomates (400 g)', 1.5), '1,5 boîte de tomates (400 g)');
  assert.strictEqual(e('125 g de farine', 1.5), '190 g de farine');
  assert.strictEqual(e('sel', 2), 'sel');
  assert.strictEqual(e('une pincée de sel', 2), 'une pincée de sel');
  assert.strictEqual(e('400 g de carottes', 1), '400 g de carottes');
});

test('parts : fiche pour les convives, + / −, quantités, rappel en cuisine, parts gardées avec le repas', async () => {
  const ws = [], lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  const evs = [{ uid: 'u1', summary: 'Plat', description: 'recette:abc parts:2', start: { dateTime: lundi.toISOString() } }];
  const plat = { ...PLAT, parts: 4, ingredients: [{ texte: '400 g de carottes', court: 'carottes' }, { texte: 'sel', court: 'sel' }], etapes: ['Verser 1 l d\'eau.', 'Servir.'] };
  const m = monter(async () => ({ response: { recettes: [plat] } }), { calendrier: 'calendar.repas', convives: 6 },
    { callApi: async () => evs, callWS: async (msg) => { ws.push(msg); return {}; } });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, texte = () => sh.querySelector('.ingr ul').textContent;
  sh.querySelector('[data-act="fiche"]').click(); // depuis le planning : parts du repas
  assert.match(texte(), /^200 g de carottes/); assert.match(sh.querySelector('.parts').textContent, /2/);
  sh.querySelector('[data-act="parts-plus"]').click();
  assert.match(texte(), /^300 g de carottes/);
  sh.querySelector('[data-act="parts-plus"]').click();
  assert.match(texte(), /^400 g de carottes/); assert.doesNotMatch(sh.querySelector('.infos').textContent, /recette pour/);
  sh.querySelector('[data-act="cuisiner"]').click();
  sh.querySelector('.cases').textContent.includes('400 g de carottes') || assert.fail('cuisine sans quantités recalculées');
  assert.strictEqual(sh.querySelector('.rappel'), null); // parts d'origine : pas de rappel
  sh.querySelector('[data-act="quitter"]').click();
  sh.querySelector('[data-act="parts-plus"]').click();
  sh.querySelector('[data-act="cuisiner"]').click();
  assert.match(sh.querySelector('.rappel').textContent, /pour 4 parts/); // l'étape cite « 1 l d'eau »
  sh.querySelector('[data-act="quitter"]').click();
  sh.querySelector('[data-act="planning"]').click(); await attendre(); await attendre();
  sh.querySelector('[data-act="poser-ici"]').click(); await attendre();
  assert.strictEqual(ws.find((x) => x.type === 'calendar/event/create').event.description, 'recette:abc parts:5');
});

test('courses de la semaine : les habituels configurés sont proposés, décochés ; pas sur la fiche', async () => {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  const evs = [{ uid: 'u1', summary: 'Plat', description: 'recette:abc', start: { dateTime: lundi.toISOString() } }];
  const m = monter(async (d, s) => (s === 'get_items' ? { response: { 'todo.courses': { items: [] } } } : { response: { recettes: [PLAT] } }),
    { calendrier: 'calendar.repas', liste_courses: 'todo.courses', habituels: ['Lait', 'carottes'] }, { callApi: async () => evs, callWS: async () => ({}) });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, box = (n) => [...sh.querySelectorAll('.article')].find((l) => l.querySelector('.n').textContent === n);
  sh.querySelector('[data-act="courses-semaine"]').click(); await attendre(); await attendre();
  assert.ok(!sh.querySelector('[data-act="jour-c"]') && !sh.querySelector('.jours-c')); // une seule liste pour la semaine, pas de choix de jours
  assert.ok(box('Lait') && !box('Lait').querySelector('input').checked && /habituel/.test(box('Lait').textContent)); // aucune recette n'en a besoin : proposé quand même, décoché
  assert.ok(box('Carottes') && box('Carottes').querySelector('input').checked); // habituel utilisé par la recette : coché
  assert.match(sh.querySelector('.articles h3').textContent, /Produits habituels\s*2/);
  assert.ok(box('joues').querySelector('input').checked);
  sh.querySelector('[data-act="fermer-modal"]').click();
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="courses"]').click(); await attendre(); await attendre();
  assert.ok(!/Produits habituels/.test(sh.querySelector('.articles').textContent)); // sur une fiche : pas de section habituels
});

test('congélateur : fin de cuisine, choix dans un créneau vide, retrait du planning = retour dans la liste', async () => {
  const appels = [], ws = [], lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  let evs = [];
  const m = monter(async (d, s, data, cible) => {
    appels.push([d, s, data, cible]);
    if (s === 'get_items') return { response: { 'todo.congel': { items: [{ uid: 'i1', summary: 'Bœuf carottes', description: 'recette:abc · congelé le 3/12' }, { uid: 'i2', summary: 'Bœuf carottes', description: 'recette:abc' }] } } };
    return { response: { recettes: [PLAT] } };
  }, { calendrier: 'calendar.repas', congelateur: 'todo.congel' }, { callApi: async () => evs, callWS: async (msg) => { ws.push(msg); if (msg.type === 'calendar/event/create') evs = [{ uid: 'u1', summary: msg.event.summary, description: msg.event.description, start: { dateTime: msg.event.dtstart } }]; return {}; } });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, ajouts = () => appels.filter((a) => a[1] === 'add_item').map((a) => a[2].item);
  // depuis la fiche : 2 repas (la fin du mode cuisine ne demande plus rien)
  sh.querySelector('[data-act="fiche"]') || sh.querySelector('[data-act="p-recettes"]').click();
  await attendre();
  const fiche = sh.querySelector('[data-act="fiche"]'); if (fiche) fiche.click(); else m.carte._fiche(PLAT);
  sh.querySelector('[data-act="cuisiner"]').click();
  for (let i = 0; i < PLAT.etapes.length; i++) sh.querySelector('[data-act="suiv"]').click();
  assert.ok(!sh.querySelector('[data-act="congel-ok"]'));
  sh.querySelector('[data-act="congeler"]').click();
  sh.querySelector('[data-act="congel-plus"]').click(); sh.querySelector('[data-act="congel-ok"]').click(); await attendre(); await attendre();
  assert.deepStrictEqual(ajouts(), ['Bœuf carottes', 'Bœuf carottes']);
  assert.match(appels.find((a) => a[1] === 'add_item')[2].description, /^recette:abc · congelé le \d+\/\d+$/);
  // créneau vide : le repas congelé est proposé avec son nombre, le poser le sort de la liste
  m.carte._lundi = lundi; await m.carte._semaine(); await attendre(); await attendre();
  sh.querySelector('[data-act="choisir"]').click(); await attendre(); await attendre();
  const b = sh.querySelector('[data-act="poser-congel"]'); assert.match(b.textContent, /Bœuf carottes · 2/);
  b.click(); await attendre(); await attendre();
  assert.strictEqual(ws.find((x) => x.type === 'calendar/event/create').event.description, 'recette:abc congele 3/12'); // la date suit le plat
  assert.deepStrictEqual(appels.filter((a) => a[1] === 'remove_item').map((a) => a[2].item), ['i1']);
  // retrait du planning : le repas retourne dans la liste
  const avant = ajouts().length;
  sh.querySelector('[data-act="retirer"]').click(); await attendre(); await attendre();
  assert.strictEqual(ajouts().length, avant + 1);
  assert.strictEqual(appels.filter((a) => a[1] === 'add_item').pop()[2].description, 'recette:abc · congelé le 3/12');
});

test('import depuis un lien : aperçu corrigeable, enregistrement par ajouter, erreur lisible', async () => {
  const appels = [];
  const lue = { nom: 'Gratin', source: 'https://exemple.fr/g', parts: 4, cuisson_min: 40, photo_url: 'https://exemple.fr/g.jpg',
    ingredients: [{ texte: '600 g de pommes de terre', court: 'pommes de terre' }, { texte: 'sel', court: 'sel' }], etapes: ['Couper.', 'Cuire.'] };
  const m = monter(async (d, s, data) => {
    appels.push([d, s, data]);
    if (s === 'importer') { if (data.url.includes('vide')) throw new Error('Aucune recette trouvée sur cette page.'); return { response: { recette: lue } }; }
    if (s === 'ajouter') return { response: { id: 'n1' } };
    return { response: { recettes: [PLAT] } };
  });
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="importer"]').click();
  sh.querySelector('.m-url').value = 'https://exemple.fr/vide'; sh.querySelector('[data-act="import-lire"]').click(); await attendre(); await attendre();
  assert.match(sh.querySelector('.m-err').textContent, /Aucune recette trouvée/);
  sh.querySelector('.m-url').value = 'https://exemple.fr/g'; sh.querySelector('[data-act="import-lire"]').click(); await attendre(); await attendre();
  assert.strictEqual(sh.querySelector('.m-nom').value, 'Gratin');
  sh.querySelector('.m-ing').value = '600 g de pommes de terre\n\n2 oignons'; // une ligne gardée, une ajoutée, une vide ignorée
  sh.querySelector('[data-act="import-ok"]').click(); await attendre(); await attendre(); await attendre();
  const a = JSON.parse(JSON.stringify(appels.find((x) => x[1] === 'ajouter')[2])); // objets d'une autre fenêtre : copie pour comparer
  assert.deepStrictEqual(a.ingredients, [{ texte: '600 g de pommes de terre', court: 'pommes de terre' }, '2 oignons']);
  assert.deepStrictEqual([a.nom, a.parts, a.cuisson_min, a.source, a.photo_url, a.etapes], ['Gratin', 4, 40, 'https://exemple.fr/g', 'https://exemple.fr/g.jpg', ['Couper.', 'Cuire.']]);
  assert.strictEqual(sh.querySelector('.modal'), null);
});

test('congélateur : page dédiée, vide puis avec ses repas, « Sorti » retire l\'article', async () => {
  const appels = []; let items = [];
  const m = monter(async (d, s, data, cible) => {
    appels.push([d, s, data, cible]);
    if (s === 'get_items') return { response: { 'todo.congel': { items } } };
    if (s === 'remove_item') { items = items.filter((i) => i.uid !== data.item); return {}; }
    return { response: { recettes: [PLAT] } };
  }, { calendrier: 'calendar.repas', congelateur: 'todo.congel' }, { callApi: async () => [], callWS: async () => ({}) });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="p-congel"]').click(); await attendre(); await attendre();
  assert.match(sh.querySelector('.conge-liste').textContent, /Le congélateur est vide/);
  items = [{ uid: 'i1', summary: 'Osso buco', description: 'recette:abc · congelé le 3/12' }];
  sh.querySelector('[data-act="p-congel"]').click(); await attendre(); await attendre();
  assert.match(sh.querySelector('.conge-liste').textContent, /Osso buco.*congelé le 3\/12/);
  sh.querySelector('[data-act="congel-sorti"]').click(); await attendre(); await attendre(); await attendre();
  assert.match(sh.querySelector('.conge-liste').textContent, /est vide/);
});

test('chez moi : produits rangés par rayon (pastille de couleur), émoji repris des recettes', async () => {
  const plat = { ...PLAT, ingredients: [{ texte: '1 brin de thym', court: 'thym', emoji: '🌿' }, { texte: '1 c. à soupe d\'huile', court: 'huile' }] };
  const m = monter(async (d, s, data, cible) => (s === 'get_items' ? { response: { 'todo.chez': { items: [{ uid: 'h1', summary: 'huile' }, { uid: 't1', summary: 'thyms' }, { uid: 'z1', summary: 'zorglub' }] } } } : { response: { recettes: [plat] } }),
    { calendrier: 'calendar.repas', chez_moi: 'todo.chez' }, { callApi: async () => [], callWS: async () => ({}) });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="p-chez"]').click(); await attendre(); await attendre();
  assert.deepStrictEqual([...sh.querySelectorAll('.chez-liste h4.rayon')].map((h) => h.textContent), ['Légumes et herbes', 'Épicerie', 'Autres']);
  assert.deepStrictEqual([...sh.querySelectorAll('.chez-liste .conge-ligne')].map((l) => [l.querySelector('b').textContent, (l.querySelector('.emo') || {}).textContent || '']), [['thyms', '🌿'], ['huile', ''], ['zorglub', '']]);
});

test('chez moi : page triée, ajout, doublon refusé, retrait avec « Annuler », absente sans l\'option', async () => {
  const appels = []; let items = [{ uid: 't1', summary: 'thym' }, { uid: 'h1', summary: 'huile' }];
  const m = monter(async (d, s, data, cible) => {
    appels.push([d, s, data, cible]);
    if (s === 'get_items') return { response: { 'todo.chez': { items } } };
    if (s === 'add_item') { items = [...items, { uid: 'n' + items.length, summary: data.item }]; return {}; }
    if (s === 'remove_item') { items = items.filter((i) => i.uid !== data.item); return {}; }
    return { response: { recettes: [PLAT] } };
  }, { calendrier: 'calendar.repas', chez_moi: 'todo.chez' }, { callApi: async () => [], callWS: async () => ({}) });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, noms = () => [...sh.querySelectorAll('.chez-liste b')].map((b) => b.textContent), ajouts = () => appels.filter((a) => a[1] === 'add_item');
  sh.querySelector('[data-act="p-chez"]').click(); await attendre(); await attendre();
  assert.deepStrictEqual(noms(), ['thym', 'huile']); // rangés par rayon : légumes et herbes avant épicerie
  assert.match(sh.querySelector('.compte').textContent, /2 produits/);
  const champ = sh.querySelector('.chez-in');
  champ.value = 'Sauge'; sh.querySelector('[data-act="chez-saisie"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(ajouts().map((a) => [a[2].item, a[3].entity_id]), [['Sauge', 'todo.chez']]);
  assert.deepStrictEqual(noms(), ['Sauge', 'thym', 'huile']);
  sh.querySelector('.chez-in').value = 'Thyms'; sh.querySelector('[data-act="chez-saisie"]').click(); await attendre(); await attendre();
  assert.strictEqual(ajouts().length, 1); // « thyms » = « thym » : pas de doublon
  sh.querySelector('[data-act="chez-retirer"][data-nom="huile"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.filter((a) => a[1] === 'remove_item').map((a) => a[2].item), ['h1']);
  assert.deepStrictEqual(noms(), ['Sauge', 'thym']);
  assert.ok(sh.querySelector('.annulation.on') && /Retiré de chez moi/.test(sh.querySelector('.annulation').textContent));
  sh.querySelector('[data-act="annuler-retrait"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(ajouts().pop()[2].item, 'huile');
  assert.deepStrictEqual(noms(), ['Sauge', 'thym', 'huile']);
  const sans = monter(async () => ({ response: { recettes: [PLAT] } }), { calendrier: 'calendar.repas' }, { callApi: async () => [], callWS: async () => ({}) });
  await attendre();
  assert.ok(!sans.carte.shadowRoot.querySelector('[data-act="p-chez"]'));
});

test('courses avec chez moi : la liste HA remplace a_la_maison, « Chez moi » décoche et ajoute', async () => {
  const appels = [], ing = (...cs) => cs.map((c) => ({ texte: `1 ${c}`, court: c }));
  const plat = { ...PLAT, ingredients: ing('thyms', 'gingembre') };
  const m = monter(async (d, s, data, cible) => {
    appels.push([d, s, data, cible]);
    if (s === 'get_items') return { response: { [cible.entity_id]: { items: cible.entity_id === 'todo.chez' ? [{ uid: 't1', summary: 'thym' }] : [] } } };
    return { response: { recettes: [plat] } };
  }, { liste_courses: 'todo.courses', chez_moi: 'todo.chez', a_la_maison: ['gingembre'] }); // a_la_maison est ignorée
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('[data-act="courses"]').click(); await attendre(); await attendre(); await attendre();
  const ligne = (n) => [...sh.querySelectorAll('.article')].find((l) => l.querySelector('.n').textContent === n);
  assert.ok(!ligne('thyms').querySelector('input').checked && !ligne('thyms').querySelector('.chez')); // dans la liste : décoché, pas de bouton
  assert.ok(ligne('gingembre').querySelector('input').checked && ligne('gingembre').querySelector('.chez'));
  ligne('gingembre').querySelector('.chez').click(); await attendre(); await attendre();
  const ajout = appels.find((a) => a[1] === 'add_item');
  assert.deepStrictEqual([ajout[2].item, ajout[3].entity_id], ['gingembre', 'todo.chez']);
  assert.ok(!ligne('gingembre').querySelector('input').checked && !ligne('gingembre').querySelector('.chez') && /chez moi/.test(ligne('gingembre').textContent));
  assert.ok(sh.querySelector('[data-act="envoyer"]').disabled); // plus rien à acheter
});

test('planning : une semaine déjà chargée s\'affiche aussitôt, sans attendre le réseau ; relue ensuite', async () => {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 14); // dans 2 semaines
  const urls = [], evs = [{ uid: 'u1', summary: 'Pizza', description: '', start: { dateTime: lundi.toISOString() } }];
  const m = monter(async () => ({ response: { recettes: [PLAT] } }), { calendrier: 'calendar.repas' },
    { callApi: (v, url) => { urls.push(url); return urls.length === 1 ? Promise.resolve(evs) : new Promise(() => {}); } }); // les relectures ne reviennent jamais
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // vers la semaine prochaine
  const sh = m.carte.shadowRoot, fin = new Date(decodeURIComponent(/end=([^&]+)/.exec(urls[0])[1]));
  assert.ok(fin >= new Date(lundi.getTime() + 8 * 86400000)); // la semaine d'après est déjà dans le premier appel
  sh.querySelector('[data-act="sem-suiv"]').click(); // pas d'await : rien n'est revenu du réseau
  assert.match(sh.querySelector('.jours').textContent, /Pizza/);
  assert.strictEqual(urls.length, 3); // une relecture en arrière-plan par flèche
});

test('planning : « Vider » retire tous les repas de la semaine en un clic, « Annuler » les remet', async () => {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7); // semaine prochaine
  const mardi = new Date(lundi); mardi.setDate(mardi.getDate() + 1); mardi.setHours(19, 0, 0, 0);
  let evs = [{ uid: 'u1', summary: 'Pizza', description: '', start: { dateTime: lundi.toISOString() } }, { uid: 'u2', summary: 'Resto', description: '', start: { dateTime: mardi.toISOString() } }];
  const ws = [], m = monter(async () => ({ response: { recettes: [PLAT] } }), { calendrier: 'calendar.repas' }, { callApi: async () => evs, callWS: async (msg) => {
    ws.push(msg);
    if (msg.type === 'calendar/event/delete') evs = evs.filter((e) => e.uid !== msg.uid);
    if (msg.type === 'calendar/event/create') evs = [...evs, { uid: 'n' + evs.length, summary: msg.event.summary, description: msg.event.description, start: { dateTime: msg.event.dtstart } }];
    return {};
  } });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot;
  assert.match(sh.querySelector('.jours').textContent, /Pizza.*Resto/s);
  sh.querySelector('[data-act="vider-semaine"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(ws.filter((x) => x.type === 'calendar/event/delete').map((x) => x.uid).sort(), ['u1', 'u2']);
  assert.ok(!/Pizza|Resto/.test(sh.querySelector('.jours').textContent));
  assert.match(sh.querySelector('.annulation').textContent, /2 repas retirés/);
  assert.strictEqual(sh.querySelector('.annulation .reste').textContent, '5'); // compte à rebours du « Annuler »
  assert.ok(sh.querySelector('.fleches [data-act="sem-suiv"] + [data-act="vider-semaine"]')); // « Vider » juste à droite de la flèche suivante
  sh.querySelector('[data-act="annuler-retrait"]').click(); await attendre(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(ws.filter((x) => x.type === 'calendar/event/create').map((x) => x.event.summary).sort(), ['Pizza', 'Resto']);
  assert.match(sh.querySelector('.jours').textContent, /Pizza.*Resto/s);
  sh.querySelector('[data-act="vider-semaine"]').click(); await attendre(); await attendre(); await attendre();
  sh.querySelector('[data-act="vider-semaine"]').click(); await attendre(); // semaine déjà vide : rien n'est envoyé
  assert.strictEqual(ws.filter((x) => x.type === 'calendar/event/delete').length, 4);
});

test('courses de la semaine : trois sections, ↑ rend un produit habituel (liste HA), les habituels restent même si une recette les utilise', async () => {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  let hab = [{ uid: 'h1', summary: 'lait' }, { uid: 'h2', summary: 'carottes' }]; const appels = [];
  const m = monter(async (d, s, data, cible) => {
    appels.push([d, s, data, cible]);
    if (s === 'get_items') return { response: { [cible.entity_id]: { items: cible.entity_id === 'todo.hab' ? hab : [] } } };
    if (d === 'todo' && cible.entity_id === 'todo.hab') hab = s === 'add_item' ? [...hab, { uid: 'n', summary: data.item }] : hab.filter((i) => i.summary !== data.item);
    return { response: { recettes: [PLAT] } };
  }, { calendrier: 'calendar.repas', liste_courses: 'todo.courses', habituels: 'todo.hab', a_la_maison: ['gros sel', 'sucre'] },
  { callApi: async () => [{ uid: 'u1', summary: 'Bœuf carottes', description: 'recette:abc', start: { dateTime: lundi.toISOString() } }], callWS: async () => ({}) });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, titres = () => [...sh.querySelectorAll('.articles h3')].map((h) => h.textContent.replace(/(\d+)$/, ' · $1')), ligne = (n) => [...sh.querySelectorAll('.article')].find((l) => l.querySelector('.n').textContent === n);
  sh.querySelector('[data-act="courses-semaine"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(titres(), ['Produits habituels · 2', 'À acheter · 1', 'Chez moi · 1']);
  assert.ok(ligne('Carottes') && ligne('Carottes').querySelector('input').checked, 'habituel utilisé par la recette : reste dans les habituels, coché'); // « carottes » fusionné avec « Carottes »
  assert.ok(ligne('lait') && !ligne('lait').querySelector('input').checked);
  assert.strictEqual(ligne('gros sel').querySelector('.voir').textContent, '1 recette'); // chez moi : le nombre de recettes de la semaine, écrit dans le bouton
  assert.strictEqual(ligne('gros sel').querySelector('.d').textContent, ''); // plus de texte redondant
  m.carte._courses([{ ...PLAT, nom: 'A' }, { ...PLAT, nom: 'B' }, { ...PLAT, nom: 'C' }], 'Test', true); await attendre(); await attendre(); await attendre();
  assert.strictEqual(ligne('gros sel').querySelector('.voir').textContent, '3 recettes');
  const coche = ligne('gros sel').querySelector('input').checked, panneau = () => { const n = ligne('gros sel').nextElementSibling; return n && n.matches('.art-recettes') ? [...n.querySelectorAll('b')].map((x) => x.textContent) : null; };
  assert.strictEqual(panneau(), null); // plié au départ
  ligne('gros sel').querySelector('[data-act="voir-recettes"]').click(); // un toucher déplie les recettes concernées, sans cocher la ligne
  assert.deepStrictEqual(panneau(), ['A', 'B', 'C']);
  assert.strictEqual(ligne('gros sel').querySelector('input').checked, coche);
  assert.strictEqual(ligne('gros sel').querySelector('[data-act="voir-recettes"]').getAttribute('aria-expanded'), 'true');
  ligne('gros sel').querySelector('[data-act="voir-recettes"]').click();
  assert.strictEqual(panneau(), null); // un second toucher replie
  assert.ok(!ligne('sucre'), 'chez moi : seulement les produits dont une recette de la semaine a besoin'); // « sucre » est dans a_la_maison mais aucune recette n'en veut
  assert.ok(ligne('joues').querySelector('[data-act="hab-add"]') && !ligne('gros sel').querySelector('[data-act="hab-add"]'));
  ligne('joues').querySelector('input').click(); // décochée à la main : l'état doit survivre au déplacement
  ligne('joues').querySelector('[data-act="hab-add"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.filter((a) => a[1] === 'add_item').map((a) => [a[2].item, a[3].entity_id]), [['joues', 'todo.hab']]);
  assert.deepStrictEqual(titres(), ['Produits habituels · 3', 'À acheter · 0', 'Chez moi · 1']); // « À acheter » reste, avec sa barre de saisie, même vide
  assert.ok(ligne('joues').querySelector('[data-act="hab-retire"]') && !ligne('joues').querySelector('input').checked);
  ligne('Carottes').querySelector('[data-act="hab-retire"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.filter((a) => a[1] === 'remove_item').map((a) => a[2].item), ['carottes']); // le nom de la liste, pas celui de la recette
  assert.deepStrictEqual(titres(), ['Produits habituels · 2', 'À acheter · 1', 'Chez moi · 1']); // « Carottes » redescend dans « À acheter »
});

test('courses : « Sel, poivre » = deux produits ; une ligne longue avec virgules reste un seul produit', async () => {
  const plat = { ...PLAT, ingredients: [{ texte: 'Sel, poivre', court: 'poivre' }, { texte: '2 joues', court: 'joues' }, { texte: 'Yaourt vanille, amandes effilées et pépites de chocolat pour servir', court: 'yaourt vanille' }] };
  const m = monter(async (d, s) => (s === 'get_items' ? { response: { 'todo.courses': { items: [] } } } : { response: { recettes: [plat] } }), { liste_courses: 'todo.courses', a_la_maison: ['sel', 'poivre'] });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, noms = () => [...sh.querySelectorAll('.article .n')].map((n) => n.textContent).sort();
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="courses"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(noms(), ['Sel', 'joues', 'poivre', 'yaourt vanille']);
  assert.ok([...sh.querySelectorAll('.article')].filter((l) => ['Sel', 'poivre'].includes(l.querySelector('.n').textContent)).every((l) => !l.querySelector('input').checked)); // chez moi : décochés
});

test('minuteurs : bloc à droite sur toutes les pages, plusieurs superposés, fenêtre agrandie avec réglages', async () => {
  const appels = [];
  const m = monter(async (d, s, data) => { appels.push([d, s, data]); return { response: { recettes: [RECETTE] } }; });
  const fin = new Date(Date.now() + 600000).toISOString(), t = (id) => `timer.minuteur_recette_${id}`;
  m.hass.states = { [t(1)]: { state: 'active', attributes: { finishes_at: fin, duration: '0:10:00' } }, [t(2)]: { state: 'paused', attributes: { remaining: '0:05:00', duration: '0:10:00' } }, [t(3)]: { state: 'idle', attributes: {} } };
  m.carte.hass = { ...m.hass };
  await attendre();
  const sh = m.carte.shadowRoot, tim = (n) => JSON.parse(JSON.stringify(appels.filter((x) => x[0] === 'timer').map((x) => [x[1], x[2]]).slice(-n)));
  assert.strictEqual(sh.querySelectorAll('.dock-m').length, 2); // actif et en pause, pas l'inactif
  assert.match(sh.querySelectorAll('.dock-m .t')[0].textContent, /^(9:5\d|10:00)$/);
  assert.strictEqual(sh.querySelectorAll('.dock-m .t')[1].textContent, '5:00'); // en pause : le temps restant, figé
  assert.ok(sh.querySelectorAll('.dock-m')[1].classList.contains('pause'));
  sh.querySelector('[data-act="p-semaine"]') && sh.querySelector('[data-act="p-semaine"]').click();
  assert.strictEqual(sh.querySelectorAll('.dock-m').length, 2); // toujours là sur une autre page
  sh.querySelector('.dock-m').click();
  const tiroir = () => sh.querySelector('.dock').classList.contains('ouvert');
  m.hass.states = { ...m.hass.states, [t(3)]: { state: 'paused', attributes: { remaining: '4:05:00', duration: '4:05:00' } } }; m.carte.hass = { ...m.hass }; await attendre();
  assert.strictEqual(sh.querySelectorAll('.dock-m .t')[2].textContent, '4h05'); // quatre heures : forme courte dans la languette
  assert.strictEqual(sh.querySelectorAll('.min-carte .t')[2].textContent, '4:05:00');
  m.hass.states = { ...m.hass.states, [t(3)]: { state: 'idle', attributes: {} } }; m.carte.hass = { ...m.hass }; await attendre();
  assert.ok(tiroir() && !sh.querySelector('.calque').children.length); // le bord s'étire, pas de nouvelle fenêtre
  sh.querySelector('[data-act="min-fermer"]').click(); assert.ok(!tiroir());
  sh.querySelector('.dock-m').click(); sh.querySelector('.zone').click(); assert.ok(!tiroir()); // un toucher sur la page referme
  sh.querySelector('.dock-m').click();
  const cartes = sh.querySelectorAll('.min-carte'); assert.strictEqual(cartes.length, 2);
  const bouton = (carte, faire) => carte.querySelector(`[data-do="${faire}"]`);
  assert.ok(bouton(cartes[1], '60').disabled && bouton(cartes[1], 'reprise')); // en pause : pas de réglage de durée, « Reprendre » au lieu de « Pause »
  bouton(cartes[0], '300').click(); bouton(cartes[0], '-60').click(); bouton(cartes[0], 'pause').click(); bouton(cartes[1], 'reprise').click(); bouton(cartes[1], 'stop').click();
  await attendre();
  assert.deepStrictEqual(tim(5), [
    ['change', { entity_id: t(1), duration: '00:05:00' }], ['change', { entity_id: t(1), duration: '-00:01:00' }],
    ['pause', { entity_id: t(1) }], ['start', { entity_id: t(2) }], ['cancel', { entity_id: t(2) }]]);
  sh.querySelector('.min-nouveau [data-s="300"]').click(); await attendre();
  assert.deepStrictEqual(tim(1), [['start', { entity_id: t(3), duration: '00:05:00' }]]); // nouveau minuteur sur le premier libre
});

test('menu : en-tête du planning rempli avant la réponse du calendrier, pastille sur l\'onglet actif', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas' }, { callApi: () => new Promise(() => {}) });
  await attendre();
  const sh = m.carte.shadowRoot;
  assert.match(sh.querySelector('.t-sem').textContent, /Cette semaine/);
  assert.ok(sh.querySelector('[data-act="p-semaine"] i'));
  sh.querySelector('[data-act="p-recettes"]').click();
  assert.ok(sh.querySelector('[data-act="p-recettes"] i'));
  assert.strictEqual(sh.querySelectorAll('.pages i').length, 1);
});

test('fiche : « Planning » montre une semaine lundi → dimanche, ↑ ↓ changent de semaine, le calendrier suit au-delà du chargé', async () => {
  const ws = [], urls = [], cle = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas' }, { callApi: async (mt, u) => { urls.push(u); return []; }, callWS: async (x) => { ws.push(x); return {}; } });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, lundi = new Date(); lundi.setHours(0, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7));
  sh.querySelector('[data-act="p-recettes"]').click(); await attendre(); sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('[data-act="planning"]').click(); await attendre(); await attendre();
  assert.strictEqual(sh.querySelectorAll('.plan-sem .grille-creneaux b').length, 7); // lundi → dimanche, toujours 7 jours
  assert.match(sh.querySelector('.grille-creneaux b').textContent, /^(Lundi \d+|Aujourd'hui)$/);
  assert.ok(sh.querySelector('[data-act="plan-sem"][data-d="-1"]').disabled); // pas de retour avant la semaine en cours
  assert.strictEqual(sh.querySelectorAll('.grille-creneaux button:not(.plan-fl)').length, 14); // 7 jours × midi et soir
  const titre0 = sh.querySelector('.plan-titre').textContent, avant = urls.length;
  sh.querySelector('[data-act="plan-sem"][data-d="1"]').click(); await attendre();
  const suivante = new Date(lundi); suivante.setDate(suivante.getDate() + 7);
  assert.notStrictEqual(sh.querySelector('.plan-titre').textContent, titre0);
  assert.strictEqual(sh.querySelector('[data-act="poser-ici"]').dataset.jour, cle(suivante)); // semaine suivante : rien de grisé, 1er créneau = lundi midi
  assert.ok(!sh.querySelector('[data-act="plan-sem"][data-d="-1"]').disabled);
  assert.strictEqual(urls.length, avant); // encore dans ce qui est chargé : pas de nouvel appel
  for (let i = 0; i < 6; i++) { sh.querySelector('[data-act="plan-sem"][data-d="1"]').click(); await attendre(); }
  assert.ok(urls.length > avant); // au-delà : le calendrier est relu
  sh.querySelector('[data-act="plan-sem"][data-d="-1"]').click(); sh.querySelector('[data-act="plan-sem"][data-d="-1"]').click();
  sh.querySelector('[data-act="poser-ici"]').click(); await attendre();
  const dt = new Date(ws.find((x) => x.type === 'calendar/event/create').event.dtstart), attendue = new Date(lundi); attendue.setDate(attendue.getDate() + 7 * 5);
  assert.strictEqual(cle(dt), cle(attendue)); // le créneau choisi est bien dans la semaine affichée (5 semaines plus loin)
});

test('menu : un seul nœud permanent, suit la page, masqué sans en-tête de page, pastille replacée au retour', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas', congelateur: 'todo.c', chez_moi: 'todo.cm' }, { callApi: async () => [] });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, menu = sh.querySelector('.pages'), actif = () => [...menu.querySelectorAll('[aria-pressed="true"]')].map((b) => b.dataset.act);
  assert.strictEqual(sh.querySelectorAll('.pages').length, 1);
  assert.deepStrictEqual(actif(), ['p-semaine']); assert.ok(!menu.classList.contains('cache'));
  for (const [act, nom] of [['p-recettes', 'Recettes'], ['p-congel', 'Congélateur'], ['p-chez', 'Chez moi'], ['p-semaine', 'Planning']]) {
    sh.querySelector(`[data-act="${act}"]`).click(); await attendre(); await attendre();
    assert.strictEqual(sh.querySelector('.pages'), menu); // le même nœud : sa place ne dépend plus de la page
    assert.deepStrictEqual(actif(), [act]); assert.strictEqual(menu.querySelectorAll('i').length, 1);
    assert.strictEqual(menu.querySelector('i').parentElement.textContent, nom);
    assert.ok(!sh.querySelector('.tete').matches('.pages *') && !sh.querySelector('.zone .pages')); // plus de menu dans l'en-tête
  }
  sh.querySelector('[data-act="p-recettes"]').click(); await attendre();
  sh.querySelector('[data-act="fiche"]').click(); await attendre();
  assert.ok(menu.classList.contains('cache')); // fiche : pas de menu
  sh.querySelector('[data-act="cuisiner"]').click();
  assert.ok(menu.classList.contains('cache')); // cuisine : pas de menu
  sh.querySelector('[data-act="quitter"]').click();
  m.carte._liste(); await attendre();
  assert.ok(!menu.classList.contains('cache')); assert.deepStrictEqual(actif(), ['p-recettes']);
  assert.strictEqual(menu.querySelector('i').parentElement.textContent, 'Recettes');
});

test('menu : 2 boutons sans congélateur ni chez moi', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas' }, { callApi: async () => [] });
  await attendre(); await attendre();
  assert.deepStrictEqual([...m.carte.shadowRoot.querySelectorAll('.pages button')].map((b) => b.textContent), ['Planning', 'Recettes']);
});

test('messages : couche flottante sur toutes les pages, un seul à la fois, chacun ses 3 s', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas', congelateur: 'todo.c', chez_moi: 'todo.cm' }, { callApi: async () => [] });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, z = sh.querySelector('.messages'), c = m.carte;
  for (const act of ['p-semaine', 'p-recettes', 'p-congel', 'p-chez']) {
    sh.querySelector(`[data-act="${act}"]`).click(); await attendre();
    c._message('Bonjour ' + act);
    assert.match(z.textContent, new RegExp('Bonjour ' + act)); assert.ok(!sh.querySelector('.zone [role="status"]')); // jamais dans la page
    assert.strictEqual(z.querySelectorAll('[role="status"]').length, 1);
  }
  c._messageJusqua = Date.now() + 1000; c._majChips(); assert.ok(z.textContent); // pas encore l'heure : le message reste
  c._messageJusqua = Date.now() - 1; c._majChips(); assert.strictEqual(z.textContent, ''); // l'heure est passée : effacé
  c._message('un'); const fin1 = c._messageJusqua; await new Promise((r) => setTimeout(r, 30)); c._message('deux');
  assert.strictEqual(z.textContent, 'deux'); assert.ok(c._messageJusqua > fin1); // le second remplace le premier et garde ses 3 s
});

test('courses de la semaine : barre de saisie dans « À acheter », produit coché, retirable, saisie gardée', async () => {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  const appels = [];
  const m = monter(async (d, s, data, cible) => { appels.push([d, s, data, cible]); return s === 'get_items' ? { response: { [cible.entity_id]: { items: [] } } } : { response: { recettes: [PLAT] } }; },
    { calendrier: 'calendar.repas', liste_courses: 'todo.courses', a_la_maison: ['gros sel'] },
    { callApi: async () => [{ uid: 'u1', summary: 'Bœuf carottes', description: 'recette:abc', start: { dateTime: lundi.toISOString() } }], callWS: async () => ({}) });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, titres = () => [...sh.querySelectorAll('.articles h3')].map((h) => h.textContent.replace(/(\d+)$/, ' · $1')), ligne = (n) => [...sh.querySelectorAll('.article')].find((l) => l.querySelector('.n').textContent === n);
  sh.querySelector('[data-act="courses-semaine"]').click(); await attendre(); await attendre(); await attendre();
  const champ = () => sh.querySelector('.libre-in'), saisir = (t) => { champ().value = t; };
  assert.ok(champ().closest('.tete-m') && champ().closest('.tete-m').querySelector('.fermer-m')); // la barre est dans l'en-tête de la fenêtre, avant la croix
  assert.ok(!sh.querySelector('.articles .libre'));
  saisir('huile d\'olive'); sh.querySelector('[data-act="libre-add"]').click();
  assert.ok(ligne('huile d\'olive') && ligne('huile d\'olive').querySelector('input').checked); // coché d'office
  assert.strictEqual(ligne('huile d\'olive').querySelector('.d').textContent, 'ajouté à la main');
  assert.strictEqual(champ().value, ''); // vidée, prête pour le suivant
  saisir('gros sel'); champ().dispatchEvent(new m.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); // Entrée valide aussi ; « gros sel » est chez moi, mais tapé = à acheter
  assert.match([...sh.querySelectorAll('.articles h3')].find((h) => /À acheter/.test(h.textContent)).textContent, /4/); // joues, Carottes, huile d'olive, gros sel
  assert.ok(ligne('gros sel').querySelector('input').checked && !sh.querySelector('.art-recettes'));
  saisir('brouillon'); ligne('huile d\'olive').querySelector('input').click(); // un réaffichage ne perd pas ce qu'on est en train de taper
  ligne('huile d\'olive').querySelector('[data-act="libre-retire"]').click();
  assert.strictEqual(champ().value, 'brouillon'); assert.ok(!ligne('huile d\'olive'));
  sh.querySelector('[data-act="envoyer"]').click(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.filter((a) => a[1] === 'add_item').map((a) => a[2].item).sort(), ['gros sel', 'joues', 'Carottes'].sort());
});

test('courses de la semaine : taper un produit déjà décoché dans une recette le recoche, sans doublon', async () => {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  const m = monter(async (d, s, data, cible) => (s === 'get_items' ? { response: { [cible.entity_id]: { items: [] } } } : { response: { recettes: [PLAT] } }),
    { calendrier: 'calendar.repas', liste_courses: 'todo.courses' },
    { callApi: async () => [{ uid: 'u1', summary: 'Bœuf carottes', description: 'recette:abc', start: { dateTime: lundi.toISOString() } }], callWS: async () => ({}) });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, lignes = (n) => [...sh.querySelectorAll('.article')].filter((l) => l.querySelector('.n').textContent.trim().toLowerCase() === n);
  sh.querySelector('[data-act="courses-semaine"]').click(); await attendre(); await attendre(); await attendre();
  const box = () => lignes('carottes')[0].querySelector('input');
  assert.ok(box().checked); box().click(); // on la décoche : le choix est gardé sous le nom de la recette
  assert.ok(!box().checked);
  sh.querySelector('.libre-in').value = 'carottes'; sh.querySelector('[data-act="libre-add"]').click(); // puis on la tape à la main
  assert.strictEqual(lignes('carottes').length, 1); // pas de doublon
  assert.ok(box().checked); // le geste « ajouter » recoche la ligne
});

test('courses de la semaine : un produit dans deux recettes affiche les deux besoins, ajoutés', async () => {
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  const mardi = new Date(lundi); mardi.setDate(mardi.getDate() + 1);
  const A = { ...PLAT, id: 'abc', nom: 'Soupe', ingredients: [{ texte: '2 courgettes', court: 'courgettes' }] }, B = { ...PLAT, id: 'def', nom: 'Gratin', ingredients: [{ texte: '300 g de courgettes', court: 'courgettes' }] };
  const m = monter(async (d, s, data, cible) => (s === 'get_items' ? { response: { [cible.entity_id]: { items: [] } } } : { response: { recettes: [A, B] } }),
    { calendrier: 'calendar.repas', liste_courses: 'todo.courses' },
    { callApi: async () => [{ uid: 'u1', summary: 'Soupe', description: 'recette:abc', start: { dateTime: lundi.toISOString() } }, { uid: 'u2', summary: 'Gratin', description: 'recette:def', start: { dateTime: mardi.toISOString() } }], callWS: async () => ({}) });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="courses-semaine"]').click(); await attendre(); await attendre(); await attendre();
  const l = [...sh.querySelectorAll('.article')].filter((x) => x.querySelector('.n').textContent.trim() === 'courgettes');
  assert.strictEqual(l.length, 1); // une seule ligne
  assert.strictEqual(l[0].querySelector('.d').textContent, '2 courgettes + 300 g de courgettes'); // les besoins des deux recettes, l'un après l'autre
});

test('fiche : « recette pour X » ouvre la fiche sur X parts, malgré les convives', async () => {
  const plat = { ...PLAT, parts: 4, ingredients: [{ texte: '400 g de carottes', court: 'carottes' }] };
  const m = monter(async () => ({ response: { recettes: [plat] } }), { convives: 6 });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  assert.match(sh.querySelector('.ingr ul').textContent, /^400 g de carottes/); // quantités d'origine
  assert.strictEqual(sh.querySelector('.parts span').textContent, '4');
  assert.doesNotMatch(sh.querySelector('.infos').textContent, /recette pour/);
});

test('fiche : étiquettes en listes déroulantes à cocher, enregistrées à chaque choix', async () => {
  const appels = [], plat = { ...PLAT, tags: ['Plat', 'mijoté', 'Thomas'], saisons: ['hiver'], cuisine: 'Italienne' };
  let panne = false;
  const m = monter(async (d, s, data) => { appels.push([s, JSON.parse(JSON.stringify(data || {}))]); if (panne && s === 'modifier') throw new Error('refus'); return { response: { recettes: [plat] } }; }, { personnes: ['Thomas', 'Elodie'] });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, etiq = () => [...sh.querySelectorAll('.etiq .deroule>button b')].map((x) => x.textContent), liste = (g) => sh.querySelector(`.etiq .deroule[data-g="${g}"]`);
  sh.querySelector('[data-act="fiche"]').click();
  assert.deepStrictEqual(etiq(), ['Hiver', 'Italienne', 'Plat', 'Thomas']); // saison, cuisine, type, personnes
  assert.strictEqual(sh.querySelector('.sous').textContent, 'mijoté'); // sous le titre : seulement les tags libres
  const choisir = async (g, v) => { if (liste(g).lastElementChild.hidden) liste(g).firstElementChild.click(); liste(g).querySelector(`[data-v="${v}"]`).click(); await attendre(); };
  const dernier = () => appels.filter((a) => a[0] === 'modifier').at(-1)[1];
  await choisir('saisons', 'printemps');
  assert.deepStrictEqual(dernier(), { id: 'abc', saisons: ['hiver', 'printemps'] });
  assert.strictEqual(liste('saisons').lastElementChild.hidden, false); // la liste reste ouverte pour cocher la suite
  await choisir('type', 'Dessert'); // un seul type
  assert.deepStrictEqual(dernier(), { id: 'abc', tags: ['mijoté', 'Dessert', 'Thomas'] });
  await choisir('pers', 'Elodie');
  assert.deepStrictEqual(dernier(), { id: 'abc', tags: ['mijoté', 'Dessert', 'Thomas', 'Elodie'] });
  liste('cuisine').firstElementChild.click(); sh.querySelector('.et-nv').value = 'Française'; sh.querySelector('[data-act="et-cuisine"]').click(); await attendre();
  assert.deepStrictEqual(dernier(), { id: 'abc', cuisine: ['Italienne', 'Française'] });
  assert.deepStrictEqual(etiq(), ['2 saisons', '2 cuisines', 'Dessert', '2 personnes']); // dans l'ordre des listes
  panne = true; await choisir('saisons', 'ete'); await attendre();
  assert.strictEqual(etiq()[0], '2 saisons'); // refusé par le module : la case revient
  assert.ok(!sh.querySelector('[data-act="recette-suppr"]') && !sh.querySelector('[data-act="etiquettes"]')); // plus de corbeille sur la fiche
});

test('fiche : bouton « Notes » dans la rangée de boutons, mémo enregistré dans `memo` (vide = supprimé)', async () => {
  const appels = [], plat = { ...PLAT, tags: ['mijoté'] };
  const m = monter(async (d, s, data) => { appels.push([s, JSON.parse(JSON.stringify(data || {}))]); return { response: { recettes: [plat] } }; });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, dernier = () => appels.filter((a) => a[0] === 'modifier').at(-1)[1];
  sh.querySelector('[data-act="fiche"]').click();
  assert.strictEqual(sh.querySelector('.sous-l .sous').textContent, 'mijoté');
  assert.ok(!sh.querySelector('.notes-b .pt')); // le commentaire d'extraction ne compte pas : pas de pastille
  sh.querySelector('[data-act="notes"]').click();
  const champ = sh.querySelector('.modal .notes-champ'); assert.strictEqual(champ.value, '');
  champ.value = '  Cuire 5 min de moins  '; champ.dispatchEvent(new m.w.Event('change', { bubbles: true })); await attendre();
  assert.deepStrictEqual(dernier(), { id: 'abc', memo: 'Cuire 5 min de moins' });
  assert.ok(sh.querySelector('.notes-b .pt')); // la fiche montre qu'une note existe
  sh.querySelector('[data-act="fermer-modal"]').click(); sh.querySelector('[data-act="notes"]').click();
  assert.strictEqual(sh.querySelector('.notes-champ').value, 'Cuire 5 min de moins'); // retrouvée à la réouverture
  sh.querySelector('.notes-champ').value = ' '; sh.querySelector('[data-act="fermer-modal"]').click(); await attendre(); // enregistrée aussi à la fermeture
  assert.deepStrictEqual(dernier(), { id: 'abc', memo: null });
  assert.ok(!sh.querySelector('.notes-b .pt'));
});

test('fiche : note refusée, le texte reste à la réouverture et repart à la fermeture', async () => {
  let panne = true; const appels = [];
  const m = monter(async (d, s, data) => { if (s === 'modifier') { appels.push(data.memo); if (panne) throw new Error('refus'); } return { response: { recettes: [{ ...PLAT }] } }; });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="notes"]').click();
  sh.querySelector('.notes-champ').value = 'Moins de sel'; sh.querySelector('[data-act="fermer-modal"]').click(); await attendre();
  sh.querySelector('[data-act="notes"]').click();
  assert.strictEqual(sh.querySelector('.notes-champ').value, 'Moins de sel');
  panne = false; sh.querySelector('[data-act="fermer-modal"]').click(); await attendre();
  assert.strictEqual(appels.at(-1), 'Moins de sel');
  assert.ok(sh.querySelector('.notes-b .pt'));
});

test('fiche : un enregistrement refusé n\'annule pas le choix fait juste après', async () => {
  const plat = { ...PLAT, tags: [], saisons: ['hiver'], cuisine: 'Italienne' };
  let refuser;
  const m = monter(async (d, s, data) => { if (s === 'modifier' && data.saisons) await new Promise((ok, ko) => { refuser = ko; }); return { response: { recettes: [plat] } }; });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, etiq = (g) => sh.querySelector(`.etiq [data-g="${g}"] b`).textContent;
  sh.querySelector('[data-act="fiche"]').click();
  sh.querySelector('.etiq [data-g="saisons"][data-v="ete"]').click(); // en attente
  sh.querySelector('.etiq [data-g="cuisine"][data-v="Italienne"]').click(); await attendre(); // enregistré : plus de cuisine
  refuser(new Error('refus')); await attendre(); await attendre();
  assert.strictEqual(etiq('saisons'), 'Hiver');
  assert.strictEqual(etiq('cuisine'), '—');
});

test('minuteur terminé : alerte affichée jusqu\'à « Arrêter » ; une annulation n\'alerte pas', async () => {
  const appels = [], id = 'timer.minuteur_recette_1';
  const m = monter(async (d, s, data) => { appels.push([d, s, data]); return { response: { recettes: [PLAT] } }; });
  await attendre();
  const zone = () => m.carte.shadowRoot.querySelector('.alarme');
  const etat = (state, extra) => { m.carte.hass = { ...m.hass, states: { [id]: { state, attributes: {}, ...extra } } }; };
  const lancer = (ms) => { const fin = new Date(Date.now() + ms).toISOString(); etat('active', { attributes: { finishes_at: fin } }); return fin; };
  lancer(600000); etat('idle', { last_changed: new Date().toISOString() }); // annulé avant l'heure
  assert.strictEqual(zone().hidden, true);
  const fin = lancer(0); etat('idle', { last_changed: fin });
  assert.strictEqual(zone().hidden, false);
  assert.match(zone().textContent, /C'est prêt/);
  zone().querySelector('[data-act="al-plus"]').click();
  assert.strictEqual(zone().hidden, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(appels.at(-1))), ['timer', 'start', { entity_id: id, duration: '00:01:00' }]);
  etat('idle', { last_changed: fin }); // déjà traité : ne resonne pas
  assert.strictEqual(zone().hidden, true);
  etat('idle', { last_changed: lancer(0) }); zone().querySelector('[data-act="al-stop"]').click();
  assert.strictEqual(zone().hidden, true);
});

test('alerte de fin : arrêtée ailleurs (voix, autre écran), elle se ferme ; « Arrêter » le signale', async () => {
  const appels = [], id = 'timer.minuteur_recette_1', bouton = 'input_button.recettes_arret_alerte';
  const m = monter(async (d, s, data) => { appels.push([d, s, data && data.entity_id]); return { response: { recettes: [] } }; });
  await attendre();
  const zone = () => m.carte.shadowRoot.querySelector('.alarme'), h = (s) => new Date(Date.now() + s * 1000).toISOString();
  const etats = (t, appui) => { m.carte.hass = { ...m.hass, states: { [id]: t, [bouton]: { state: appui, attributes: {} } } }; };
  const finir = (appui) => { const fin = h(0); etats({ state: 'active', attributes: { finishes_at: fin } }, appui); etats({ state: 'idle', last_changed: fin, attributes: {} }, appui); return { state: 'idle', last_changed: fin, attributes: {} }; };
  const fini = finir(h(-60)); // un appui d'avant la fin ne compte pas
  assert.strictEqual(zone().hidden, false);
  etats(fini, h(1));
  assert.strictEqual(zone().hidden, true);
  assert.strictEqual(m.carte._eveille, false); // la veille reprend
  finir('unknown'); zone().querySelector('[data-act="al-stop"]').click();
  assert.deepStrictEqual(appels.pop(), ['input_button', 'press', bouton]);
});

test('minuteur : une coupure ne perd pas l’alerte, un nouveau minuteur ne prend pas celui qui sonne', async () => {
  const appels = [], un = 'timer.minuteur_recette_1', deux = 'timer.minuteur_recette_2';
  const m = monter(async (d, s, data) => { appels.push([d, s, data && data.entity_id]); return { response: { recettes: [] } }; });
  await attendre();
  const fin = new Date().toISOString(), libre = { state: 'idle', last_changed: fin, attributes: {} };
  const etats = (t) => { m.carte.hass = { ...m.hass, states: { [un]: t, [deux]: libre } }; };
  etats({ state: 'active', attributes: { finishes_at: fin } }); etats({ state: 'unavailable', attributes: {} }); etats(libre);
  assert.strictEqual(m.carte.shadowRoot.querySelector('.alarme').hidden, false);
  m.carte.shadowRoot.querySelector('.dock-plus').click(); m.carte.shadowRoot.querySelector('[data-act="min-lancer"]').click(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.at(-1), ['timer', 'start', deux]);
  assert.strictEqual(m.carte.shadowRoot.querySelector('.alarme').hidden, false);
});

test('languette ouverte : le premier toucher ailleurs ne fait que la refermer', async () => {
  const m = monter(async () => ({ response: { recettes: [PLAT] } }));
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, ouvert = () => sh.querySelector('.dock').classList.contains('ouvert'), tuile = () => sh.querySelector('[data-act="fiche"]');
  sh.querySelector('.dock-plus').click(); assert.ok(ouvert());
  tuile().click();
  assert.ok(!ouvert() && tuile() && !sh.querySelector('.droite')); // refermée, la fiche ne s'ouvre pas
  tuile().click();
  assert.ok(sh.querySelector('.droite'));
});

test('minuteur : le nom est écrit dans HA avant le départ et relu après un redémarrage', async () => {
  const appels = [], champ = 'input_text.nom_minuteur_recette_1', id = 'timer.minuteur_recette_1';
  const m = monter(async (d, s, data) => { appels.push([d, s, data && data.value]); return { response: { recettes: [PLAT] } }; });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, etats = { [id]: { state: 'idle', attributes: {} }, [champ]: { state: '', attributes: {} } };
  m.carte.hass = { ...m.hass, states: etats };
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="cuisiner"]').click(); sh.querySelector('[data-act="suiv"]').click();
  sh.querySelector('[data-act="minuteur"]').click(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.slice(-2), [['input_text', 'set_value', 'Bœuf carottes étape 2'], ['timer', 'start', undefined]]);
  const neuve = monter(async () => ({ response: { recettes: [] } })); // tablette redémarrée : la carte ne sait plus rien
  neuve.carte.hass = { ...neuve.hass, states: { [id]: { state: 'paused', attributes: { remaining: '0:05:00' } }, [champ]: { state: 'Bœuf carottes étape 2', attributes: {} } } };
  await attendre();
  assert.strictEqual(neuve.carte.shadowRoot.querySelector('.dock-m .l').textContent, 'Bœuf carottes étape 2');
});

test('alerte de fin : Arrêter fait aussi taire l’enceinte', async () => {
  const appels = [], id = 'timer.minuteur_recette_1', fin = new Date().toISOString(), script = 'script.recettes_arreter_sonnerie';
  const m = monter(async (d, s, data) => { appels.push([d, s, data && data.entity_id]); return { response: { recettes: [] } }; });
  await attendre();
  const etats = (t) => ({ [id]: t, [script]: { state: 'off', attributes: {} }, 'input_boolean.alexa_minuteur_recette_1': { state: 'on', attributes: {} } });
  m.carte.hass = { ...m.hass, states: etats({ state: 'active', last_changed: fin, attributes: { finishes_at: fin, duration: '0:01:00' } }) };
  m.carte.hass = { ...m.hass, states: etats({ state: 'idle', last_changed: fin, attributes: {} }) };
  m.carte.shadowRoot.querySelector('[data-act="al-stop"]').click();
  assert.deepStrictEqual(appels.pop(), ['script', 'turn_on', script]);
});

test('minuteur : Alexa au choix, éteint à chaque lancement', async () => {
  const appels = [], id = 'timer.minuteur_recette_1', b = 'input_boolean.alexa_minuteur_recette_1';
  const m = monter(async (d, s, data) => { appels.push([d, s, data && data.entity_id]); return { response: { recettes: [] } }; });
  await attendre();
  const sh = m.carte.shadowRoot, etats = (t, alexa) => ({ [id]: t, [b]: { state: alexa, attributes: {} } });
  m.carte.hass = { ...m.hass, states: etats({ state: 'idle', attributes: {} }, 'on') };
  sh.querySelector('.dock-plus').click(); sh.querySelector('[data-act="min-lancer"]').click(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.slice(-2), [['input_boolean', 'turn_off', b], ['timer', 'start', id]]);
  m.carte.hass = { ...m.hass, states: etats({ state: 'paused', attributes: { remaining: '0:01:00' } }, 'off') };
  const bouton = () => sh.querySelector('.min-m [data-do="alexa"]');
  assert.strictEqual(bouton().getAttribute('aria-pressed'), 'false');
  bouton().click(); await attendre();
  assert.deepStrictEqual(appels.pop(), ['input_boolean', 'toggle', b]);
  m.carte.hass = { ...m.hass, states: etats({ state: 'paused', attributes: { remaining: '0:01:00' } }, 'on') };
  assert.strictEqual(bouton().getAttribute('aria-pressed'), 'true');
});

test('minuteur à la carte : heures, minutes et secondes choisies sur les roues', async () => {
  const appels = [], id = 'timer.minuteur_recette_1';
  const m = monter(async (d, s, data) => { appels.push([d, s, data && data.duration]); return { response: { recettes: [] } }; });
  await attendre();
  const sh = m.carte.shadowRoot;
  m.carte.hass = { ...m.hass, states: { [id]: { state: 'idle', attributes: {} } } };
  sh.querySelector('.dock-plus').click();
  const lancer = () => sh.querySelector('.min-m [data-act="roue-lancer"]');
  assert.ok(lancer().disabled); // rien de choisi
  [1, 2, 5].forEach((v, u) => sh.querySelector(`.min-m .roue[data-u="${u}"] [data-v="${v}"]`).click());
  assert.deepStrictEqual([...sh.querySelectorAll('.min-m .unite')].map((e) => e.textContent), ['heure', 'minutes', 'secondes']);
  sh.querySelector('.min-m [data-act="roue-zero"]').click(); assert.ok(lancer().disabled);
  [1, 2, 5].forEach((v, u) => sh.querySelector(`.min-m .roue[data-u="${u}"] [data-v="${v}"]`).click());
  lancer().click(); await attendre(); await attendre();
  assert.deepStrictEqual(appels.pop(), ['timer', 'start', '01:02:05']);
});

test('menu : lâché entre deux pages, le curseur ne garde pas le décalage du glissement', async () => {
  const m = monter(async () => ({ response: { recettes: [PLAT] } }), { calendrier: 'calendar.repas' }, { callApi: async () => [] });
  await attendre(); await attendre();
  const c = m.carte, nav = c.shadowRoot.querySelector('.pages'), boutons = [...nav.querySelectorAll('button')], p = nav.querySelector('i');
  boutons.forEach((b, i) => { b.getBoundingClientRect = () => ({ left: i * 100, width: 100 }); });
  const de = boutons.indexOf(p.parentElement), x = de * 100 + 50, vise = de === 0 ? x + 70 : x - 70; // un peu plus qu'à mi-chemin
  c._prendreOnglet({ target: p.parentElement, pointerId: 1, clientX: x });
  c._tirerOnglet({ pointerId: 1, clientX: vise });
  assert.ok(p.style.transform);
  c._lacherOnglet({ pointerId: 1 }, true);
  assert.strictEqual(p.style.transform, '');
});

test('recette supprimée : disparaît aussitôt, « Annuler » la rend, sinon le module l\'efface après 5 s', async () => {
  const appels = [], deux = [PLAT, { ...PLAT, id: 'def', nom: 'Gratin' }];
  const m = monter(async (d, s, data) => { appels.push([s, data]); return { response: { recettes: deux } }; });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, tuiles = () => sh.querySelectorAll('[data-act="fiche"]').length, reel = m.w.setTimeout.bind(m.w);
  m.w.setTimeout = (f, ms, ...a) => reel(f, ms === 5000 ? 20 : ms, ...a); // le délai de 5 s, accéléré
  const appuiLong = async () => {
    const c = sh.querySelector('[data-act="fiche"]'), ev = (type) => new m.w.MouseEvent(type, { bubbles: true, composed: true });
    c.dispatchEvent(ev('pointerdown'));
    await new Promise((r) => reel(r, 700));
    c.dispatchEvent(ev('pointerup')); c.click(); // le clic qui suit n'ouvre pas la recette
    assert.ok(!sh.querySelector('.droite'));
  };
  await appuiLong();
  sh.querySelector('[data-act="recette-suppr"]').click(); await attendre();
  assert.strictEqual(tuiles(), 1); assert.match(sh.querySelector('.annulation').textContent, /Recette supprimée/);
  assert.ok(!appels.some((a) => a[0] === 'supprimer')); // rien n'est effacé pendant les 5 s
  sh.querySelector('[data-act="annuler-retrait"]').click(); await attendre();
  assert.strictEqual(tuiles(), 2); await new Promise((r) => reel(r, 60));
  assert.ok(!appels.some((a) => a[0] === 'supprimer')); // annulé : jamais effacée
  await new Promise((r) => reel(r, 450));
  await appuiLong(); sh.querySelector('[data-act="recette-suppr"]').click();
  await new Promise((r) => reel(r, 60));
  assert.deepStrictEqual(appels.filter((a) => a[0] === 'supprimer').map((a) => a[1].id), [PLAT.id]); // non annulé : effacée du module
});

test('listes déroulantes : ouverture, fermeture, filtre par type', async () => {
  const rs = BIBLIO.map((r, i) => ({ ...r, tags: [i < 2 ? 'Entrée' : i < 3 ? 'dessert' : 'plat'] }));
  const m = monter(async () => ({ response: { recettes: rs } }));
  await attendre();
  const sh = m.carte.shadowRoot, boutons = sh.querySelectorAll('.deroule > button'), listes = sh.querySelectorAll('.deroule > .filtres');
  const type = boutons[boutons.length - 1], liste = listes[listes.length - 1];
  assert.ok(liste.hidden);
  type.click(); assert.ok(!liste.hidden); assert.strictEqual(type.getAttribute('aria-expanded'), 'true');
  boutons[0].click(); assert.ok(liste.hidden && !listes[0].hidden); // une seule ouverte
  sh.querySelector('.compte').click(); assert.ok(listes[0].hidden); // toucher ailleurs ferme
  type.click(); liste.querySelector('[data-t="entree"]').click();
  assert.ok(liste.hidden);
  assert.strictEqual(sh.querySelectorAll('.grille .tuile').length, 2);
  assert.strictEqual(type.querySelector('b').textContent, 'Entrée');
  assert.strictEqual(type.querySelector('.ic').textContent, '🥗');
  assert.ok(type.classList.contains('actif') && !boutons[0].classList.contains('actif'));
  const raz = sh.querySelector('.raz');
  assert.ok(!raz.hidden);
  raz.click();
  assert.ok(raz.hidden && !type.classList.contains('actif'));
  assert.strictEqual(sh.querySelectorAll('.grille .tuile').length, rs.length);
});

test('planning : lu par la connexion permanente ; abonnement refermé, identifiants gardés, journée entière ignorée', async () => {
  const midi = new Date(); midi.setHours(12, 0, 0, 0); const ws = [];
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas' }, {
    callApi: async () => [{ uid: 'u1', recurrence_id: 'r1', summary: 'Pizza', start: { dateTime: midi.toISOString() } }, { uid: 'u2', summary: 'Férié', start: { date: '2026-12-25' } }],
    callWS: async (x) => { ws.push(x); return {}; } });
  await attendre(); await attendre();
  const { type, entity_id: id } = m.abos.ouverts[0];
  assert.deepStrictEqual([type, id], ['calendar/event/subscribe', 'calendar.repas']);
  assert.strictEqual(m.abos.fermes, m.abos.ouverts.length);
  assert.deepStrictEqual([...m.carte._agenda.liste].map((e) => [e.uid, e.titre, e.creneau]), [['u1', 'Pizza', 'midi']]);
  await m.carte._agenda.retirer([...m.carte._agenda.liste]);
  assert.deepStrictEqual({ ...ws[0] }, { type: 'calendar/event/delete', entity_id: 'calendar.repas', uid: 'u1', recurrence_id: 'r1' });
});

test('planning : lecture en échec, refusée ou sans réponse : une erreur, jamais un planning vide', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas' }, { callApi: async () => [] });
  await attendre(); await attendre();
  const agenda = m.carte._agenda, liste = agenda.liste = [{ uid: 'u1' }], reel = m.w.setTimeout;
  const lire = (subscribeMessage) => { m.hass.connection.subscribeMessage = subscribeMessage; return agenda.charger(); };
  await assert.rejects(() => lire(async (cb) => { setTimeout(() => cb({ events: null })); return async () => {}; }), /illisible/);
  await assert.rejects(() => lire(async () => { throw new Error('refusée'); }), /refusée/);
  m.w.setTimeout = (f, ms) => reel(f, ms === 10000 ? 0 : ms);
  let ferme = 0;
  await assert.rejects(() => lire(async () => async () => { ferme++; }), /sans réponse/);
  await attendre(); assert.strictEqual(ferme, 1);
  assert.strictEqual(agenda.liste, liste); // les repas déjà affichés restent
});

test('tri : récentes, plus rapides, pas faites depuis longtemps ; gardé après réinitialisation', async () => {
  const rs = Array.from({ length: 12 }, (_, i) => ({ ...RECETTE, id: 'a' + i.toString(16), nom: 'R' + String(i).padStart(2, '0'), saisons: [], preparation_min: 0, cuisson_min: i === 5 ? 5 : 30, cree_le: i === 7 ? '2026-12-01' : '2026-01-01' }));
  const il_y_a = (j) => ({ start: { dateTime: new Date(Date.now() - j * 86400000).toISOString() } });
  const evs = rs.slice(2).map((r, i) => ({ uid: r.id, description: 'recette:' + r.id, ...il_y_a(i === 1 ? 200 : 10) })); // R00 et R01 jamais faites, R03 il y a 200 j
  const m = monter(async () => ({ response: { recettes: rs } }), { calendrier: 'calendar.repas' }, { callApi: async () => evs });
  await attendre(); await attendre();
  const s = m.carte.shadowRoot;
  s.querySelector('[data-act="p-recettes"]').click(); await attendre(); await attendre();
  const noms = () => [...s.querySelectorAll('.grille .nom')].map((x) => x.textContent);
  const trier = async (o) => { s.querySelector(`[data-o="${o}"]`).click(); await attendre(); };
  assert.strictEqual(noms()[0], 'R07'); // « Récentes » par défaut
  await trier('recent'); assert.strictEqual(noms()[0], 'R07');
  await trier('rapide'); assert.strictEqual(noms()[0], 'R05');
  await trier('oublie'); assert.deepStrictEqual(noms().slice(0, 3), ['R00', 'R01', 'R03']);
  s.querySelector('.raz').click();
  assert.strictEqual(s.querySelector('[data-o="oublie"]').getAttribute('aria-pressed'), 'true');
  await trier('az'); assert.strictEqual(noms()[0], 'R00');
});

test('fenêtres : toucher à côté ferme, pas dedans ni après un glissé parti de dedans ; ouverture depuis le bouton', async () => {
  const m = monter(async () => ({ response: { recettes: BIBLIO } }));
  const images = [];
  m.w.Element.prototype.animate = function (k) { images.push(k); return {}; };
  await attendre();
  const s = m.carte.shadowRoot, calque = s.querySelector('.calque');
  const clic = (el) => el.dispatchEvent(new m.w.MouseEvent('click', { bubbles: true, composed: true, clientX: 10, clientY: 20 }));
  const appui = (el) => el.dispatchEvent(new m.w.MouseEvent('pointerdown', { bubbles: true, composed: true }));
  clic(s.querySelector('[data-act="importer"]'));
  assert.ok(images.some((k) => k[0].transform === 'translate(10px,20px) scale(.2)'));
  clic(calque.querySelector('h2')); assert.ok(calque.firstChild);
  appui(calque.querySelector('h2')); clic(calque); assert.ok(calque.firstChild);
  appui(calque); clic(calque); assert.ok(!calque.firstChild);
});

test('toucher façon iOS : lumière, onglet glissé, photo qui vole et revient, coche des courses', async () => {
  const rs = [{ ...RECETTE, photo: '/local/recettes/0123456789abcdef.webp' }];
  const m = monter(async (d, s) => (s === 'lister' ? { response: { recettes: rs } } : {}), { calendrier: 'calendar.repas' }, { callApi: async () => [] });
  const vols = [];
  m.w.Element.prototype.animate = function (images) { const a = { images }; vols.push({ el: this, a }); return a; };
  Object.assign(m.w.HTMLImageElement.prototype, { decode: async () => {} });
  Object.defineProperties(m.w.HTMLImageElement.prototype, { naturalWidth: { get: () => 400 }, naturalHeight: { get: () => 300 } });
  await attendre(); await attendre();
  const s = m.carte.shadowRoot;
  const geste = (el, type, x) => el.dispatchEvent(new m.w.MouseEvent(type, { bubbles: true, composed: true, clientX: x, clientY: 0 }));
  // lumière : présente sous le doigt, éteinte au lâcher, texte du bouton inchangé
  const onglet = () => s.querySelector('[data-act="p-recettes"]');
  geste(onglet(), 'pointerdown', 5);
  assert.ok(onglet().classList.contains('presse') && onglet().querySelector('lum-halo'));
  geste(onglet(), 'pointerup', 5);
  assert.ok(!onglet().classList.contains('presse') && onglet().querySelector('lum-halo.fin'));
  // glisser la pastille de Planning jusqu'à Recettes ouvre la page
  const boutons = [...s.querySelectorAll('.pages button')];
  boutons.forEach((b, i) => { b.getBoundingClientRect = () => ({ left: i * 100, width: 100, top: 0, height: 44 }); });
  geste(boutons[0], 'pointerdown', 50); geste(boutons[0], 'pointermove', 150); geste(boutons[0], 'pointerup', 150);
  await attendre();
  assert.ok(s.querySelector('.liste'));
  // la photo vole vers la fiche puis revient sur la tuile
  s.querySelector('.tuile').click();
  assert.ok(s.querySelector('.envol') && s.querySelector('.media').style.opacity === '0');
  await attendre();
  // ni la photo ni la pastille du menu ne déclenchent de mise en page
  const cles = (balise) => [...new Set(vols.filter((v) => balise(v.el)).flatMap((v) => v.a.images.flatMap(Object.keys)))].sort();
  assert.deepStrictEqual(cles((el) => el.className === 'envol'), ['clipPath', 'transform']);
  assert.deepStrictEqual(cles((el) => el.tagName === 'I'), ['transform']);
  const finir = () => vols.filter((v) => v.el.className === 'envol' && v.a.onfinish).forEach((v) => { const f = v.a.onfinish; v.a.onfinish = null; f(); });
  finir(); finir();
  assert.ok(!s.querySelector('.envol') && s.querySelector('.media').style.opacity === '');
  s.querySelector('.media [data-act="liste"]').click();
  assert.ok(s.querySelector('.envol') && s.querySelector('.tuile')); // la liste est déjà là pendant le retour
  await attendre(); finir(); finir();
  assert.ok(s.querySelector('.tuile') && !s.querySelector('.envol'));
  // ouverture d'une fenêtre : seul son contenu est animé, sinon le flou n'arrive qu'à la fin
  s.querySelector('[data-act="importer"]').click();
  assert.ok(vols.some((v) => v.el.className === 'modal') && !vols.some((v) => v.el.className.startsWith('calque')));
  // envoi réussi : la coche apparaît
  m.carte._reussite();
  assert.ok(s.querySelector('.succes path'));
});

test('photo en vol : le recadrage tombe juste au départ et à l\'arrivée', async () => {
  const m = monter(async (d, s) => (s === 'lister' ? { response: { recettes: [] } } : {}), {});
  await attendre();
  const de = { x: 40, y: 120, w: 220, h: 165, r: 18, py: 0.5 }, vers = { x: 24, y: 24, w: 480, h: 800, r: 28, py: 0.35 };
  const { W, H, images } = m.carte._trajet(de, vers, 400, 300);
  const visible = (k) => {
    const [x, y, s] = k.transform.match(/-?[\d.]+/g).map(Number), [t, d, b, g] = k.clipPath.match(/-?[\d.]+/g).map(Number);
    return [x + g * s, y + t * s, (W - g - d) * s, (H - t - b) * s].map(Math.round);
  };
  assert.deepStrictEqual(visible(images[0]), [40, 120, 220, 165]);
  assert.deepStrictEqual(visible(images.at(-1)), [24, 24, 480, 800]);
  assert.strictEqual(Math.round((W / H) * 100), 133); // proportions de la photo gardées
});

test('filtre par personne : noms donnés par la config, étiquettes des recettes', async () => {
  const rs = Array.from({ length: 12 }, (_, i) => ({ ...RECETTE, id: 'r' + i, nom: 'R' + i, saisons: [], tags: ['plat', i < 2 ? 'Elodie' : 'Thomas'] }));
  const m = monter(async () => ({ response: { recettes: rs } }), { personnes: ['Thomas', 'Elodie'] });
  await attendre();
  const s = m.carte.shadowRoot;
  s.querySelector('[data-p="Elodie"]').click();
  assert.ok(s.querySelector('.deroule>button.actif .ic img'));
  assert.strictEqual(s.querySelectorAll('.tuile').length, 2);
  assert.match(s.querySelector('.compte').textContent, /Elodie/);
  s.querySelector('[data-p="tout"]').click();
  assert.strictEqual(s.querySelectorAll('.tuile').length, 12);
});

test('filtre par personne : avatar « Mamans »', async () => {
  const rs = Array.from({ length: 12 }, (_, i) => ({ ...RECETTE, id: 'm' + i, nom: 'M' + i, saisons: [], tags: ['plat', i < 3 ? 'Mamans' : 'Thomas'] }));
  const m = monter(async () => ({ response: { recettes: rs } }), { personnes: ['Thomas', 'Mamans'] });
  await attendre();
  const s = m.carte.shadowRoot;
  assert.ok(s.querySelector('[data-p="Mamans"] img'));
  s.querySelector('[data-p="Mamans"]').click();
  assert.strictEqual(s.querySelectorAll('.tuile').length, 3);
});

test('liste déroulante animée : masquée à la fin du fondu, rouvrable pendant la fermeture', async () => {
  const m = monter(async () => ({ response: { recettes: BIBLIO } }));
  const fins = [];
  m.w.Element.prototype.animate = function () { const a = {}; fins.push(a); return a; };
  await attendre();
  const sh = m.carte.shadowRoot, bouton = sh.querySelector('.deroule > button'), liste = sh.querySelector('.deroule > .filtres');
  bouton.click(); bouton.click();
  assert.ok(!liste.hidden); // le fondu n'est pas fini
  const fermeture = fins.filter((a) => a.onfinish).pop();
  bouton.click(); assert.strictEqual(bouton.getAttribute('aria-expanded'), 'true'); assert.strictEqual(liste.style.pointerEvents, '');
  bouton.click(); fins.filter((a) => a.onfinish).pop().onfinish();
  assert.ok(liste.hidden && fermeture);
});

test('planning : appui long puis glisser = déplacer ou échanger ; bouger tôt annule ; échec = retour', async () => {
  const lundi = new Date(); lundi.setHours(0, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) + 7);
  const quand = (j, h) => { const d = new Date(lundi); d.setDate(d.getDate() + j); d.setHours(h); return d.toISOString(); };
  const cle = (j) => { const d = new Date(lundi); d.setDate(d.getDate() + j); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const evs = [{ uid: 'a', summary: 'Resto', description: 'note', start: { dateTime: quand(0, 12) } }, { uid: 'b', summary: 'Pizza', start: { dateTime: quand(1, 19) } }];
  const ecrits = []; let panne = null;
  const callWS = async (m) => { if (panne === m.uid) throw new Error('refusé'); ecrits.push(m); const e = evs.find((x) => x.uid === m.uid); e.start = { dateTime: m.event.dtstart }; };
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas' }, { callApi: async () => JSON.parse(JSON.stringify(evs)), callWS });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const caseDe = (j, cr) => sh.querySelector(`.creneau[data-jour="${cle(j)}"][data-cr="${cr}"]`);
  const ev = (el, type, x) => el.dispatchEvent(new m.w.MouseEvent(type, { bubbles: true, composed: true, clientX: x, clientY: 0 }));
  const glisser = async (de, vers, attente = 400) => {
    vers.getBoundingClientRect = () => ({ left: 500, right: 600, top: -1, bottom: 1 });
    ev(de, 'pointerdown', 0); await pause(attente); ev(de, 'pointermove', 550); ev(de, 'pointerup', 550); await pause(20);
  };
  await glisser(caseDe(0, 'midi'), caseDe(2, 'soir'), 0); // bougé avant l'appui long : rien
  assert.strictEqual(ecrits.length, 0);
  await glisser(caseDe(0, 'midi'), caseDe(2, 'soir'));
  assert.strictEqual(ecrits.length, 1); assert.strictEqual(ecrits[0].type, 'calendar/event/update'); assert.strictEqual(ecrits[0].event.description, 'note');
  assert.match(caseDe(2, 'soir').textContent, /Resto/);
  await glisser(caseDe(2, 'soir'), caseDe(1, 'soir')); // case occupée : échange
  assert.match(caseDe(1, 'soir').textContent, /Resto/); assert.match(caseDe(2, 'soir').textContent, /Pizza/);
  panne = 'a'; await glisser(caseDe(2, 'soir'), caseDe(1, 'soir')); // second écrit refusé : le premier est défait
  assert.match(caseDe(1, 'soir').textContent, /Resto/); assert.match(caseDe(2, 'soir').textContent, /Pizza/);
});

test('retrait immédiat, « Annuler » recrée le repas à la même place', async () => {
  const midi = new Date(); midi.setDate(midi.getDate() - ((midi.getDay() + 6) % 7) + 7); midi.setHours(12, 0, 0, 0); // semaine prochaine
  let evs = [{ uid: 'a', summary: 'Resto', description: 'note', start: { dateTime: midi.toISOString() } }];
  const ws = [];
  const callWS = async (x) => { ws.push(x); evs = x.type === 'calendar/event/delete' ? [] : [{ uid: 'b', summary: x.event.summary, description: x.event.description, start: { dateTime: x.event.dtstart } }]; };
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }), { calendrier: 'calendar.repas' }, { callApi: async () => evs, callWS });
  await attendre(); await attendre();
  m.carte.shadowRoot.querySelector('[data-act="sem-suiv"]').click(); await attendre(); // repas de la semaine prochaine
  const sh = m.carte.shadowRoot, toast = sh.querySelector('.annulation');
  sh.querySelector('[data-act="retirer"]').click();
  assert.ok(!sh.querySelector('[data-act="retirer"]')); assert.ok(toast.classList.contains('on'));
  toast.querySelector('button').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(ws.map((x) => x.type), ['calendar/event/delete', 'calendar/event/create']);
  assert.strictEqual(ws[1].event.description, 'note'); assert.match(sh.querySelector('.jours').textContent, /Resto/);
  assert.ok(!toast.classList.contains('on'));
});

// ---- Règles de DESIGN.md vérifiables dans le code ----

test('DESIGN.md : aucune animation ne touche à la mise en page', () => {
  const js = CODE, mise = /(?<![\w-])(width|height|left|top|margin[\w-]*|padding[\w-]*)\s*:/;
  const images = [...js.matchAll(/\.animate\(\[[^\]]*\]|@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g)];
  assert.ok(images.length > 10);
  for (const [a] of images) assert.doesNotMatch(a, mise, a);
  for (const [a] of js.matchAll(/transition:[^;}]*/g)) assert.doesNotMatch(a, /(?<![\w-])(width|height|left|top|margin|padding|all)\b/, a);
});

test('DESIGN.md : la lumière au toucher reste blanche', () => {
  const lignes = CODE.split('\n').filter((l) => /^(lum-halo\{|\.go>lum-halo|input\.presse)/.test(l));
  assert.strictEqual(lignes.length, 3);
  for (const l of lignes) {
    assert.doesNotMatch(l, /var\(--acc|ACCENT/);
    for (const [, r, , b] of l.matchAll(/rgba\((\d+),(\d+),(\d+)/g)) assert.ok(+r <= +b, l); // ni orange ni teinte chaude
  }
});

test('fiche : bouton appareil photo sans vidéo seulement, la photo remplace l’image', async () => {
  const appels = [];
  let plat = { ...PLAT, video: undefined, source: undefined };
  const m = monter(async (d, s, data) => { appels.push([s, data]); return { response: { recettes: [plat] } }; });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  assert.ok(sh.querySelector('[data-act="photo"] + input[type=file][capture]'));
  m.carte._reduire = async () => 'QUJD';
  await m.carte._photographier({});
  const [, data] = appels.find((a) => a[0] === 'modifier');
  assert.deepStrictEqual([data.id, data.photo_base64], [plat.id, 'QUJD']);
  assert.ok(sh.querySelector('[data-act="photo"]'), 'on reste sur la fiche');
  for (const sans of [{ source: 'https://www.instagram.com/reel/x/' }, { video: '/local/recettes/0123456789abcdef.mp4' }]) {
    m.carte._fiche({ ...plat, ...sans });
    assert.strictEqual(sh.querySelector('[data-act="photo"]'), null);
  }
});

test('fiche : la page suit le doigt, se ferme assez loin ou d’un coup sec, revient sinon', async () => {
  const m = monter(async () => ({ response: { recettes: [PLAT] } }));
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  const h = () => sh.querySelector('h1'), W = sh.ownerDocument.defaultView, ecran = () => h().closest('.ecran');
  const ev = (type, x, y, ms) => { const e = new W.Event(type, { bubbles: true, composed: true, cancelable: true }), p = [{ clientX: x, clientY: y }]; Object.defineProperties(e, { touches: { value: p }, changedTouches: { value: p }, timeStamp: { value: ms } }); h().dispatchEvent(e); return e; };
  const glisser = async (points, pause = 10) => { // [dx, dy, ms], puis attente avant de lâcher
    ev('touchstart', 600, 100, 0);
    for (const [dx, dy, ms] of points) ev('touchmove', 600 + dx, 100 + dy, ms);
    const suivi = ecran().style.transform;
    ev('touchend', 600, 100, points[points.length - 1][2] + pause);
    await attendre(); await attendre();
    return suivi;
  };
  assert.match(await glisser([[0, 30, 200], [0, 90, 600]]), /translateY\(90px\) scale/); // suit le doigt
  assert.strictEqual(await glisser([[200, 50, 200]]), ''); // en travers
  assert.strictEqual(await glisser([[0, -200, 200]]), ''); // vers le haut
  await glisser([[0, 250, 300], [0, 200, 350]]); // ramené d'un coup vers le haut
  assert.ok(sh.querySelector('.droite'), 'la fiche reste ouverte');
  assert.strictEqual(ecran().style.transform, '');
  await glisser([[0, 20, 20], [0, 80, 60]], 400); // doigt arrêté avant de lâcher : pas un coup sec
  assert.ok(sh.querySelector('.droite'));
  await glisser([[0, 20, 20], [0, 80, 60]]); // coup sec, court
  assert.strictEqual(sh.querySelector('.droite'), null);
  sh.querySelector('[data-act="fiche"]').click();
  await glisser([[0, 100, 400], [0, 200, 900]]); // lent mais loin
  assert.strictEqual(sh.querySelector('.droite'), null);
  // second doigt ignoré, et la page d'avant s'affiche sans attendre le module
  sh.querySelector('[data-act="fiche"]').click();
  m.carte._hass = { ...m.carte._hass, callService: () => new Promise(() => {}) };
  const doigts = (type, touches, changes, ms) => { const e = new W.Event(type, { bubbles: true, composed: true, cancelable: true }); Object.defineProperties(e, { touches: { value: touches }, changedTouches: { value: changes }, timeStamp: { value: ms } }); h().dispatchEvent(e); };
  const d = (identifier, clientY) => ({ identifier, clientX: 600, clientY }), titre = h();
  doigts('touchstart', [d(1, 100)], [d(1, 100)], 0);
  doigts('touchmove', [d(1, 200)], [d(1, 200)], 500);
  doigts('touchstart', [d(1, 200), d(2, 50)], [d(2, 50)], 510);
  doigts('touchend', [d(1, 200)], [d(2, 50)], 520);
  assert.match(titre.closest('.ecran').style.transform, /translateY\(100px\)/);
  doigts('touchmove', [d(1, 400)], [d(1, 400)], 900);
  doigts('touchend', [], [d(1, 400)], 910);
  assert.ok(!sh.querySelector('.zone .droite') && sh.querySelector('.zone [data-act="fiche"]'), 'liste affichée aussitôt');
});

test('fiche : glisser ramène au planning avec ses jours, sans attendre le calendrier', async () => {
  let attend = false;
  const m = monter(async () => ({ response: { recettes: [PLAT] } }), { calendrier: 'calendar.repas' }, { callApi: () => (attend ? new Promise(() => {}) : Promise.resolve([])) });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, W = sh.ownerDocument.defaultView;
  attend = true;
  m.carte._fiche(PLAT);
  const geste = (type, y, ms) => { const e = new W.Event(type, { bubbles: true, composed: true, cancelable: true }), p = [{ clientX: 600, clientY: y }]; Object.defineProperties(e, { touches: { value: p }, changedTouches: { value: p }, timeStamp: { value: ms } }); sh.querySelector('h1').dispatchEvent(e); };
  geste('touchstart', 100, 0); geste('touchmove', 400, 300); geste('touchend', 400, 310);
  assert.strictEqual(sh.querySelectorAll('.zone .jour').length, 7);
});


test('bibliothèque : trois lignes d\'abord, les suivantes au défilement', async () => {
  const m = monter(async () => ({ response: { recettes: BIBLIO } })); // jsdom rend la règle CSS telle quelle : comptée comme 3 colonnes
  await attendre();
  const sh = m.carte.shadowRoot, vues = () => sh.querySelectorAll('.grille .tuile:not([hidden])').length;
  assert.strictEqual(vues(), 9);
  const l = sh.querySelector('.liste'); // tailles simulées : on est près du bas tant qu'il y a moins de 5 tuiles
  Object.defineProperty(l, 'clientHeight', { value: 500 });
  Object.defineProperty(l, 'scrollHeight', { get: () => (vues() < 12 ? 500 : 900) });
  l.dispatchEvent(new m.w.Event('scroll'));
  assert.strictEqual(vues(), 12);
});

const calcul = (entree) => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const c = w.__recettes.calculCourses({ recettes: [], libres: [], habituels: [], maison: [], deja: new w.Set(), choix: null, ...entree });
  const voir = (l) => l.map((a) => `${a.nom}${a.coche ? ' ✓' : ''}${a.deja ? ' (déjà)' : ''}`);
  return JSON.parse(JSON.stringify({ habituels: voir(c.habituels), acheter: c.acheter.flatMap(([r, l]) => [r, ...voir(l)]), chezMoi: voir(c.chezMoi), total: c.total })); // valeurs venues de la fenêtre jsdom
};
const plat = (nom, ...courts) => ({ nom, ingredients: courts.map((c) => ({ texte: '1 ' + c, court: c })) });

test('calcul des courses : fusion, rayons, chez moi, déjà sur la liste', () => {
  assert.deepStrictEqual(calcul({ recettes: [plat('A', 'courgettes', 'riz', 'gros sel'), plat('B', 'courgette')], maison: ['sel'], deja: new Set(['riz']) }),
    { habituels: [], acheter: ['Légumes et herbes', 'courgette ✓', 'Épicerie', 'riz (déjà)'], chezMoi: ['gros sel'], total: 3 });
});

test('calcul des courses : semaine, habituels, produit tapé à la main, case gardée', () => {
  assert.deepStrictEqual(calcul({ recettes: [plat('A', 'lait', 'riz')], habituels: ['Lait', 'Café'], libres: ['sel'], maison: ['sel'], choix: { riz: false } }),
    { habituels: ['Café', 'lait ✓'].sort((a, b) => a.localeCompare(b, 'fr')), acheter: ['Épicerie', 'riz', 'sel ✓'], chezMoi: [], total: 4 });
});

// Mêmes exemples que tests/test_proposer.py : la carte et Python lisent les repas pareil.
const REPAS = require('./repas.json');

test('repas du planning : lecture et écriture de la description', () => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const { lireDescription: lire, decrire } = w.__recettes;
  for (const x of REPAS) {
    const r = JSON.parse(JSON.stringify(lire(x.description)));
    assert.deepStrictEqual(r, { recette: x.recette || null, restes: !!x.restes, acc: !!x.acc, parts: x.parts || null, congele: !!x.congele, gele: x.gele || null }, x.description);
    if (x.recette || x.acc) assert.strictEqual(decrire(r), x.description);
  }
});

const agenda = (evs, rate = () => false) => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const ecrits = [], avis = [], congel = [];
  const hass = {
    connection: connexion(async () => evs),
    callWS: async (m) => { if (rate(m, ecrits)) throw new Error('refus'); ecrits.push(`${m.type.split('/')[2]} ${m.event ? m.event.summary + ' | ' + m.event.description : m.uid}`); },
    callService: async (d, s, data) => {
      if (s === 'get_items') return { response: { 'todo.congel': { items: [...congel] } } };
      if (s === 'add_item') congel.push({ uid: data.item, summary: data.item, description: data.description });
      ecrits.push(`${s} ${data.item}`);
    },
  };
  const a = new w.__recettes.PlanningRepas({ hass: () => hass, config: () => ({ calendrier: 'calendar.repas', congelateur: 'todo.congel' }), lundi: () => new Date(2026, 11, 21), avertir: (t) => avis.push(t) });
  return { a, ecrits, avis };
};
const evt = (uid, jour, description, summary) => ({ uid, summary, description, start: { dateTime: `${jour}T19:30:00` } });

test('repas du planning : poser refuse un double toucher', async () => {
  const { a, ecrits } = agenda([]);
  const [un, deux] = await Promise.all([a.poser('2026-12-23', 'soir', [['Pizza', '']]), a.poser('2026-12-23', 'soir', [['Pizza', '']])]);
  assert.deepStrictEqual([un, deux, ecrits], [true, null, ['create Pizza | ']]);
});

test('repas du planning : un repas congelé retiré puis remis fait l\'aller-retour avec le congélateur', async () => {
  const evs = [evt('1', '2026-12-23', 'recette:aa congele', 'Daube')];
  const { a, ecrits } = agenda(evs);
  await a.charger();
  const tous = [...a.liste];
  const fini = a.retirer(tous);
  assert.strictEqual(a.liste.length, 0); // retiré de l'écran sans attendre
  await fini; evs.length = 0;
  assert.strictEqual(await a.remettre(tous), 0);
  assert.deepStrictEqual(ecrits, ['delete 1', 'add_item Daube', 'create Daube | recette:aa congele', 'remove_item Daube']);
});

test('repas du planning : un déplacement refusé à moitié remet tout en place', async () => {
  let refuse = false;
  const { a, ecrits } = agenda([evt('1', '2026-12-23', 'recette:aa', 'Daube'), evt('2', '2026-12-24', 'recette:bb', 'Gratin')],
    (m, faits) => !refuse && faits.length === 1 && (refuse = true)); // le 2e écrit échoue, une seule fois
  await a.charger();
  let erreur;
  const lire = () => JSON.stringify(a.liste.map((e) => [e.titre, e.jour]));
  const avant = lire();
  await a.deplacer('1|', '2026-12-24', 'soir', () => {}, (e) => { erreur = e.message; });
  assert.deepStrictEqual([erreur, lire()], ['refus', avant]);
  assert.strictEqual(ecrits.length, 2); // le premier écrit, puis défait
});

test('repas du planning : retirer puis annuler garde la date de congélation, même avec deux portions', async () => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const evs = [evt('1', '2026-12-23', 'recette:aa congele 3/12', 'Daube')];
  let n = 0, items = [{ uid: 'autre', summary: 'Daube', description: 'recette:aa · congelé le 20/12' }];
  const hass = {
    connection: connexion(async () => evs), callWS: async () => {},
    callService: async (d, s, data) => {
      if (s === 'get_items') return { response: { 'todo.congel': { items: [...items] } } };
      if (s === 'add_item') items.push({ uid: 'n' + ++n, summary: data.item, description: data.description });
      if (s === 'remove_item') items.splice(items.findIndex((i) => i.uid === data.item || i.summary === data.item), 1);
    },
  };
  const a = new w.__recettes.PlanningRepas({ hass: () => hass, config: () => ({ calendrier: 'calendar.repas', congelateur: 'todo.congel' }), lundi: () => new Date(2026, 11, 21), avertir: () => {} });
  await a.charger();
  const tous = [...a.liste];
  await a.retirer(tous); evs.length = 0;
  assert.strictEqual(items[1].description, 'recette:aa · congelé le 3/12');
  await a.remettre(tous);
  assert.deepStrictEqual(items.map((i) => i.uid), ['autre']); // c'est bien la portion du 3/12 qui repart
});

test('congélateur : les plats cuisinés ces 3 derniers jours se congèlent après coup, à la date du repas', async () => {
  const jour = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  const ev = (uid, n, description) => { const d = jour(n); d.setHours(19, 30, 0, 0); return { uid, summary: 'x', description, start: { dateTime: d.toISOString() } }; };
  const recettes = ['aa', 'bb', 'cc', 'dd', 'ee', 'ff'].map((id) => ({ ...RECETTE, id, nom: 'Plat ' + id }));
  const items = [];
  const m = monter(async (d, s, data) => {
    if (s === 'get_items') return { response: { 'todo.congel': { items: [...items] } } };
    if (s === 'add_item') { items.push({ uid: 'n' + items.length, summary: data.item, description: data.description }); return {}; }
    return { response: { recettes } };
  }, { calendrier: 'calendar.repas', congelateur: 'todo.congel' }, { callApi: async () => [
    ev('1', -1, 'recette:aa'), ev('2', -6, 'recette:bb'), ev('3', 1, 'recette:cc'), // trop vieux et à venir : non proposés
    ev('4', -1, 'restes:dd'), ev('5', -2, 'recette:ee congele 1/12'), ev('6', -1, 'acc recette:ff'),
  ] });
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot, proposes = () => [...sh.querySelectorAll('[data-act="congel-recent"]')].map((b) => b.dataset.id);
  sh.querySelector('[data-act="p-congel"]').click(); await attendre(); await attendre(); await attendre();
  assert.deepStrictEqual(proposes(), ['aa']);
  sh.querySelector('[data-act="congel-recent"]').click();
  sh.querySelector('[data-act="congel-ok"]').click(); await attendre(); await attendre(); await attendre(); await attendre();
  const hier = jour(-1);
  assert.strictEqual(items[0].description, `recette:aa · congelé le ${hier.getDate()}/${hier.getMonth() + 1}`);
  assert.deepStrictEqual(proposes(), []); // déjà au congélateur : plus proposé
  assert.match(sh.querySelector('.conge-liste').textContent, /Plat aa/);
});

test('fiche : le commentaire d’extraction est affiché en gris sous la note, sans pouvoir le modifier', async () => {
  const m = monter(async () => ({ response: { recettes: [{ ...PLAT, notes: 'Quantités <estimées>' }] } }), {});
  await attendre(); await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="notes"]').click();
  assert.ok(!sh.querySelector('.notes-b .pt'));
  assert.strictEqual(sh.querySelector('.notes-champ').value, '');
  assert.match(sh.querySelector('.modal .nt-extrait').textContent, /Quantités <estimées>/);
});

test('type « Pizza & tarte » : au filtre et sur la fiche, servi avec un accompagnement', () => {
  const source = require('fs').readFileSync('custom_components/recettes/www/recettes-card.js', 'utf8');
  assert.match(source, /const AVEC_ACC = \[[^\]]*'pizza & tarte'/);
  assert.match(source, /const TYPES = \{[^}]*'pizza & tarte': 'Pizza & tarte'/);
});

test('vidéo : doigt maintenu à droite = ×1,5, à gauche = retour ; relâché, tout revient', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click();
  const v = sh.querySelector('.media video'), w = m.w;
  v.pause = () => {};
  const doigt = (cible, type) => cible.dispatchEvent(new w.MouseEvent(type, { bubbles: true, composed: true }));
  doigt(sh.querySelector('.bande.d'), 'pointerdown');
  assert.strictEqual(v.playbackRate, 1.5);
  doigt(w, 'pointerup');
  assert.strictEqual(v.playbackRate, 1);
  v.currentTime = 10;
  doigt(sh.querySelector('.bande.g'), 'pointerdown');
  await new Promise((ok) => setTimeout(ok, 200));
  doigt(w, 'pointerup');
  const t = v.currentTime;
  assert.ok(t < 10 && t > 9, String(t));
  await new Promise((ok) => setTimeout(ok, 100));
  assert.strictEqual(v.currentTime, t); // relâché : ne recule plus
});

test('fiche : remonter dans les ingrédients ou tenir un bord de la vidéo ne ferme pas la fiche', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  await attendre();
  const sh = m.carte.shadowRoot, W = m.w;
  sh.querySelector('[data-act="fiche"]').click();
  const tirer = (cible) => {
    for (const [type, y, ms] of [['touchstart', 100, 0], ['touchmove', 400, 300]]) {
      const e = new W.Event(type, { bubbles: true, composed: true, cancelable: true }), p = [{ clientX: 600, clientY: y }];
      Object.defineProperties(e, { touches: { value: p }, changedTouches: { value: p }, timeStamp: { value: ms } }); cible.dispatchEvent(e);
    }
    return sh.querySelector('.ecran').style.transform;
  };
  sh.querySelector('.ing-defil').scrollTop = 40;
  assert.strictEqual(tirer(sh.querySelector('.ingr li')), '');
  assert.strictEqual(tirer(sh.querySelector('.bande.d')), '');
});

test('vidéo : toucher bref sur un bord = lecture/pause ; onglet changé doigt posé = la vidéo reste arrêtée', async () => {
  const m = monter(async () => ({ response: { recettes: [RECETTE] } }));
  await attendre();
  const sh = m.carte.shadowRoot, w = m.w;
  sh.querySelector('[data-act="fiche"]').click();
  const v = sh.querySelector('.media video');
  let enPause = false;
  Object.defineProperty(v, 'paused', { get: () => enPause });
  v.play = () => { enPause = false; return Promise.resolve(); };
  v.pause = () => { enPause = true; };
  const doigt = (cible, type) => cible.dispatchEvent(new w.MouseEvent(type, { bubbles: true, composed: true }));
  const bref = () => { doigt(sh.querySelector('.bande.d'), 'pointerdown'); doigt(w, 'pointerup'); };
  bref(); assert.strictEqual(enPause, true);
  bref(); assert.strictEqual(enPause, false);
  sh.querySelector('[data-act="cuisiner"]').click();
  sh.querySelector('[data-o="video"]').click();
  doigt(sh.querySelector('.vid .bande.d'), 'pointerdown');
  await new Promise((ok) => setTimeout(ok, 300));
  sh.querySelector('[data-o="ingredients"]').click();
  doigt(w, 'pointerup');
  assert.strictEqual(enPause, true);
  assert.strictEqual(v.playbackRate, 1);
});

test('courses : un produit tapé pour la semaine ne suit pas dans les courses d\'une recette', async () => {
  const m = monter(async (d, s) => (s === 'get_items' ? { response: { 'todo.courses': { items: [] } } } : { response: { recettes: [PLAT] } }), { liste_courses: 'todo.courses' });
  await attendre();
  m.carte._libresC = ['Sopalin']; // resté des courses de la semaine
  await m.carte._courses([PLAT], 'Courses · Bœuf carottes'); await attendre();
  assert.doesNotMatch(m.carte.shadowRoot.querySelector('.articles').textContent, /Sopalin/);
});

test('congélateur : toucher « Ajouter » deux fois ne double pas les repas', async () => {
  const appels = [];
  const m = monter(async (d, s) => { appels.push(s); return { response: { recettes: [PLAT] } }; }, { congelateur: 'todo.congel' });
  await attendre();
  m.carte._congeler(PLAT);
  const b = m.carte.shadowRoot.querySelector('[data-act="congel-ok"]');
  b.click(); b.click(); await attendre(); await attendre();
  assert.strictEqual(appels.filter((s) => s === 'add_item').length, 1);
});

test('repas du planning : remise au congélateur refusée puis « Annuler » : les autres portions restent', async () => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const evs = [evt('1', '2026-12-23', 'recette:aa congele 3/12', 'Daube')], retires = [];
  const hass = {
    connection: connexion(async () => evs), callWS: async () => {},
    callService: async (d, s, data) => {
      if (s === 'get_items') return { response: { 'todo.congel': { items: [{ uid: 'autre', summary: 'Daube', description: 'recette:aa · congelé le 20/12' }] } } };
      if (s === 'add_item') throw new Error('liste muette');
      retires.push(data.item);
    },
  };
  const a = new w.__recettes.PlanningRepas({ hass: () => hass, config: () => ({ calendrier: 'calendar.repas', congelateur: 'todo.congel' }), lundi: () => new Date(2026, 11, 21), avertir: () => {} });
  await a.charger();
  const tous = [...a.liste];
  await a.retirer(tous); evs.length = 0;
  await a.remettre(tous);
  assert.deepStrictEqual(retires, []);
});

// Un fondu qui reste accroché à l'écran enferme le flou des listes (étiquettes presque transparentes au retour de cuisine).
test('fiche : le fondu d\'entrée d\'un écran ne reste pas accroché une fois fini', () => {
  assert.match(CODE, /\.ecran\{[^}]*animation:entree [^;}]* backwards\}/);
});

test('minuteur : toucher « Lancer » deux fois n\'en démarre qu\'un ; après un échec on peut réessayer', async () => {
  const lances = []; let refuse = false;
  const states = { 'timer.minuteur_recette_1': { state: 'idle', attributes: {} }, 'timer.minuteur_recette_2': { state: 'idle', attributes: {} } };
  const m = monter(async (d, s, data) => { if (s === 'start') { if (refuse) throw new Error('refus'); lances.push(data.entity_id); } return { response: { recettes: [RECETTE] } }; }, {}, { states });
  await attendre();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="cuisiner"]').click(); sh.querySelector('[data-act="suiv"]').click();
  const bouton = () => sh.querySelector('[data-act="minuteur"]');
  refuse = true; bouton().click(); await attendre(); await attendre();
  refuse = false; bouton().click(); bouton().click(); await attendre(); await attendre();
  assert.strictEqual(lances.length, 1);
});

test('minuteur : relancé depuis un autre appareil, le nom écrit dans HA l\'emporte sur l\'ancien', async () => {
  const champ = 'input_text.nom_minuteur_recette_1', id = 'timer.minuteur_recette_1';
  const states = { [id]: { state: 'idle', attributes: {} }, [champ]: { state: '', attributes: {} } };
  const m = monter(async (d, s, data) => { if (s === 'set_value') states[champ] = { state: data.value, attributes: {} }; return { response: { recettes: [] } }; }, {}, { states });
  await attendre();
  m.carte._r = PLAT; m.carte._s = { etape: 0 };
  await m.carte._lancerMinuteur(60);
  assert.strictEqual(m.carte._nomMinuteur(id), 'Bœuf carottes étape 1');
  states[champ] = { state: 'Riz', attributes: {} };
  assert.strictEqual(m.carte._nomMinuteur(id), 'Riz');
});

test('vidéo remplacée : la fiche lit la nouvelle sans recharger la page', async () => {
  let video = '/local/recettes/aaaaaaaaaaaaaaaa.mp4';
  const m = monter(async () => ({ response: { recettes: [{ ...RECETTE, video }] } }));
  await attendre();
  const sh = m.carte.shadowRoot, lue = () => sh.querySelector('.media video').getAttribute('src');
  sh.querySelector('[data-act="fiche"]').click(); assert.strictEqual(lue(), video);
  video = '/local/recettes/bbbbbbbbbbbbbbbb.mp4';
  await m.carte._lire(); m.carte._fiche(m.carte._recettes[0]);
  assert.strictEqual(lue(), video);
});

test('dureeEtape : « 1 à 2 h » donne la borne haute, « à 19h » reste une heure de la journée', () => {
  const { w } = monter(async () => ({ response: { recettes: [] } }));
  const d = w.__recettes.dureeEtape;
  assert.strictEqual(d('Mariner pendant 1 à 2 h.'), 7200);
  assert.strictEqual(d('Laisser mijoter 2 à 3 heures.'), 10800);
  assert.strictEqual(d('Servir à 19h.'), null);
  assert.strictEqual(d('Servir vers 20 h 30.'), null);
});

test('congélateur : produits bruts ajoutés avec suggestions, comptés à part des repas, décochés dans les courses', async () => {
  const liste = [{ uid: '1', summary: 'Osso buco', description: 'recette:ab · congelé le 1/12' }];
  const R = { ...RECETTE, ingredients: [{ texte: '6 saucisses fumées', court: 'saucisses fumées', emoji: '🌭' }, { texte: '1 oignon', court: 'oignon' }] };
  let n = 1;
  const m = monter(async (d, s, data, cible) => {
    if (d === 'recettes') return { response: { recettes: [R] } };
    if (s === 'add_item' && cible.entity_id === 'todo.f') liste.push({ uid: String(++n), summary: data.item, description: data.description });
    if (s === 'remove_item') liste.splice(liste.findIndex((i) => i.uid === data.item), 1);
    return { response: { 'todo.f': { items: liste.slice() }, 'todo.c': { items: [] } } };
  }, { congelateur: 'todo.f', liste_courses: 'todo.c' });
  const pause = () => new Promise((r) => setTimeout(r, 20));
  await pause();
  const sh = m.carte.shadowRoot;
  sh.querySelector('[data-act="p-congel"]').click(); await pause();
  const champ = () => sh.querySelector('.gele-in'), texte = () => sh.querySelector('.conge-liste').textContent;
  champ().value = 'saucisse'; champ().dispatchEvent(new m.w.Event('input', { bubbles: true }));
  assert.match(sh.querySelector('.gele-sugg').textContent, /saucisses fumées/);
  sh.querySelector('.gele-sugg [data-act="gele-saisie"]').click(); await pause();
  assert.strictEqual(liste[1].summary, 'saucisses fumées');
  assert.match(liste[1].description, /^congelé le \d+\/\d+$/);
  assert.strictEqual(champ().value, '');
  assert.strictEqual(sh.querySelector('.compte').textContent, '1 repas · 1 produit');
  assert.match(texte(), /1 recette : Bœuf carottes/);
  champ().value = 'Saucisses fumée'; sh.querySelector('.chez-ajout [data-act="gele-saisie"]').click(); await pause();
  assert.strictEqual(liste.length, 2); // déjà au congélateur
  champ().value = 'Petits pois'; const ajout = sh.querySelector('.chez-ajout [data-act="gele-saisie"]'); ajout.click(); ajout.click(); await pause();
  assert.strictEqual(liste.length, 3); // double toucher : un seul
  sh.querySelector('[data-act="congel-sorti"][data-uid="2"]').click(); await pause();
  assert.ok(!/saucisses/.test(texte()));
  sh.querySelector('[data-act="annuler-retrait"]').click(); await pause();
  assert.match(texte(), /saucisses fumées/);
  sh.querySelector('[data-act="p-recettes"]').click(); await pause();
  sh.querySelector('[data-act="fiche"]').click(); sh.querySelector('[data-act="courses"]').click(); await pause();
  const ligne = (v) => sh.querySelector(`.article input[value="${v}"]`);
  assert.strictEqual(ligne('saucisses fumées').checked, false);
  assert.match(ligne('saucisses fumées').closest('.article').textContent, /au congélateur/);
  assert.strictEqual(ligne('oignon').checked, true);
});
