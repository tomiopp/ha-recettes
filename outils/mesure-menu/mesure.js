// Mesure la place du menu de pages dans un vrai navigateur (jsdom ne calcule pas la mise en page).
// Pour chaque page, avec 0, 1 et 3 minuteurs, avec et sans message, on relève la position et la taille du menu,
// et on cherche un titre coupé, des boutons qui touchent le menu ou une en-tête qui déborde.
// Résultat attendu : « menus distincts 1 » et « problèmes: aucun ». À lancer à 1024, 1180 et 1280 px de large.
// La police par défaut n'a pas de vraie différence entre deux graisses : Segoe UI révèle les écarts de largeur.
window.mesurerMenu = async (police = '"Segoe UI",Arial,sans-serif') => {
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  await attendre(1800);
  const c = window.carte, sh = c.shadowRoot;
  const st = document.createElement('style'); st.textContent = `.page, .page *{font-family:${police} !important}`; sh.appendChild(st);
  const R = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 10) / 10).join('/'); };
  const fin = new Date(Date.now() + 600000).toISOString(), vus = new Set(), pb = new Set();
  const etats = [0, 1, 3].map((n) => Object.fromEntries([1, 2, 3].map((i) => ['timer.minuteur_recette_' + i, i <= n ? { state: 'active', attributes: { finishes_at: fin, duration: '0:10:00' } } : { state: 'idle', attributes: {} }])));
  for (const act of ['p-semaine', 'p-recettes', 'p-congel', 'p-chez', 'p-recettes', 'p-congel']) {
    sh.querySelector(`[data-act="${act}"]`).click(); await attendre(900);
    for (const e of etats) for (const msg of [false, true]) {
      c.hass = { ...c._hass, states: e };
      if (msg) c._message('3 repas ajoutés · 1 créneau(x) déjà pris · 1 en échec');
      await attendre(120);
      const menu = sh.querySelector('.pages'), t = sh.querySelector('.tete'), h1 = t.querySelector('h1'), o = t.querySelector('.outils');
      vus.add(R(menu));
      if (h1.scrollWidth > h1.clientWidth + 1 && act !== 'p-semaine') pb.add('titre coupé : ' + act);
      if (o && o.getBoundingClientRect().right > menu.getBoundingClientRect().left - 4) pb.add('boutons contre le menu : ' + act);
      if (t.scrollWidth > t.clientWidth + 1) pb.add('en-tête qui déborde : ' + act);
      c._messageJusqua = 0; c._majChips();
    }
  }
  return `largeur ${innerWidth} : menus distincts ${vus.size} (${[...vus]}) ; problèmes : ${[...pb].join(' | ') || 'aucun'}`;
};
