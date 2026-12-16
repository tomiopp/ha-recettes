// recettes-card : page Repas de la tablette (liste minimale, fiche recette, mode cuisine), thème clair.
// Données : action recettes.lister (module « recettes »). Servie par le module sous /recettes_static/.
(() => {
const RC_VERSION = '0.4.0';
const SAISONS = { hiver: 'Hiver', printemps: 'Printemps', ete: 'Été', automne: 'Automne' };
const ORDRE_SAISONS = ['hiver', 'printemps', 'ete', 'automne'];
const POUR_SAISON = { hiver: "l'hiver", printemps: 'le printemps', ete: "l'été", automne: "l'automne" };
const SEUIL_FILTRES = 12; // en dessous, pas de filtre : la bibliothèque doit rester simple avec peu de recettes
const CLE_FILTRE = 'recettes-filtre';
// Saisons à la française : déc.-fév. hiver, mars-mai printemps, juin-août été, sept.-nov. automne.
const saisonDuMois = (m) => ['hiver', 'hiver', 'printemps', 'printemps', 'printemps', 'ete', 'ete', 'ete', 'automne', 'automne', 'automne', 'hiver'][m];
const sansAccent = (t) => String(t || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const TEINTE_SAISON = { hiver: ['rgba(48,140,199,.14)', '#1f5f86'], printemps: ['rgba(52,199,89,.16)', '#1d6b34'], ete: ['rgba(255,204,0,.22)', '#7a5c00'], automne: ['rgba(255,159,10,.16)', '#8a4f00'] };
const ACCENT = '#FF9F0A';
const VEILLE_MAX_MS = 30 * 60 * 1000;
const CLE_SESSION = 'recettes-cuisine';

// Durée la plus longue citée dans une étape (« 4 heures », « 4 h 30 », « 20 min », « 30 secondes ») -> secondes, ou null.
function dureeEtape(texte) {
  // « à 20h » / « vers 19 h » = une heure de la journée, pas une durée ; « 1 h 2 carottes » : le 2 n'est pas des minutes.
  const re = /(?<!(?:^|\s)(?:à|vers)\s+)(\d+(?:[.,]\d+)?)\s*(?:heures?|h)(?![a-zà-ÿ])(?:\s*(\d{1,2})(?=\s*(?:minutes?|min|mn)(?![a-zà-ÿ])|\s*[.,;:!)]|\s*$|\s+(?:et|puis|au|à|en|de|sans)(?![a-zà-ÿ]))(?:\s*(?:minutes?|min|mn)(?![a-zà-ÿ]))?)?|(\d+)\s*(?:minutes?|min|mn)(?![a-zà-ÿ])|(\d+)\s*(?:secondes?|sec)(?![a-zà-ÿ])/gi;
  let max = null, m;
  while ((m = re.exec(String(texte || '')))) {
    const s = m[1] !== undefined ? parseFloat(m[1].replace(',', '.')) * 3600 + (m[2] ? +m[2] * 60 : 0)
      : m[3] !== undefined ? +m[3] * 60 : +m[4];
    if (s > 0 && (max === null || s > max)) max = Math.round(s);
  }
  return max;
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const minutes = (n) => (n >= 60 ? Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + String(n % 60).padStart(2, '0') : '') : n + ' min');
const duree = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
const dureeHA = (s) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const libelleDuree = (s) => (s >= 3600 ? minutes(Math.round(s / 60)) : s >= 60 ? Math.round(s / 60) + ' min' : s + ' s');
const source = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ''); return /instagram/.test(h) ? 'Reel Instagram' : /tiktok/.test(h) ? 'TikTok' : /youtu/.test(h) ? 'YouTube' : h; } catch (e) { return ''; } };
const svg = (d, w = 20, sw = 2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const VITESSES = [1, 1.5, 2];
const I = {
  retour: '<path d="M15 18l-6-6 6-6"/>', suivant: '<path d="M9 18l6-6-6-6"/>', fermer: '<path d="M6 6l12 12M18 6L6 18"/>',
  muet: '<path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/>', son: '<path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  panier: '<circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21.5 7H6"/>',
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
.ecran{position:absolute;inset:0;animation:entree .2s steps(6) both}
@keyframes entree{from{opacity:0}to{opacity:1}}
.verre{position:relative;background:rgba(255,255,255,.55);-webkit-backdrop-filter:blur(24px) saturate(1.4);backdrop-filter:blur(24px) saturate(1.4);border-radius:20px}
.verre::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;padding:1px;background:linear-gradient(135deg,rgba(255,255,255,.95),rgba(255,255,255,0) 38%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
button{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:active{transform:scale(.97)}
button:focus-visible{outline:3px solid #0A84FF;outline-offset:2px}
.pastille{height:44px;padding:0 16px;border-radius:22px;display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.72);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);font-weight:600;font-size:15px}
.rond{width:44px;height:44px;padding:0;justify-content:center}
.saison{height:30px;padding:0 12px;border-radius:15px;display:inline-flex;align-items:center;font-size:13px;font-weight:700}
h1{margin:0;font-size:46px;line-height:1.05;font-weight:800;letter-spacing:-.02em}
.centre{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;font-size:18px;color:var(--t2);text-align:center;padding:40px}
/* liste */
.liste{position:absolute;inset:0;padding:40px 48px;overflow-y:auto}
.liste h1{font-size:40px}
.compte{margin:6px 0 0;font-size:17px;color:var(--t2)}
.outils{display:flex;align-items:center;gap:12px}
.cherche{width:300px;padding:0 0 0 16px}.cherche label{flex:1;min-width:0;height:100%;display:flex;align-items:center;gap:8px;cursor:text}.cherche:focus-within{box-shadow:0 0 0 2px var(--acc)}
.cherche input{flex:1;min-width:0;height:100%;border:0;background:transparent;font:inherit;font-size:16px;font-weight:500;color:var(--t);outline:none}
.cherche input::placeholder{color:var(--t3)}.cherche input::-webkit-search-cancel-button{display:none}
.cherche button{width:44px;height:44px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:transparent}.cherche button span{width:30px;height:30px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:rgba(0,0,0,.07)}.cherche button[hidden]{display:none}
.filtres{display:flex;gap:4px;width:max-content;max-width:100%;padding:4px;margin:0 0 24px;border-radius:24px;background:rgba(0,0,0,.06)}
.filtres button{height:44px;padding:0 20px;border-radius:22px;display:inline-flex;align-items:center;gap:8px;background:transparent;font-size:15px;font-weight:600;color:#4a5059}
.filtres button[aria-pressed="true"]{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.08);color:var(--t);font-weight:700}
.filtres .ici{font-size:12px;font-weight:700;color:#8a4f00}
.vide{grid-column:1/-1;padding:64px 0;display:flex;flex-direction:column;align-items:center;gap:16px;font-size:18px;color:var(--t2)}
.grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:20px}
.tuile{display:flex;flex-direction:column;text-align:left;padding:0;overflow:hidden}
.tuile .img{aspect-ratio:4/5;background:#dfe3e8 center/cover no-repeat}
.tuile .txt{padding:14px 16px 16px;display:flex;flex-direction:column;gap:8px}
.tuile .nom{font-size:18px;font-weight:700;line-height:1.2}
.tuile .meta{font-size:14px;color:var(--t3)}
/* fiche */
.media{position:absolute;left:24px;top:24px;bottom:24px;width:480px;border-radius:28px;overflow:hidden;background:#dfe3e8}
.media video,.media .img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:center 35%/cover no-repeat;-webkit-mask-image:linear-gradient(90deg,#000 78%,transparent);mask-image:linear-gradient(90deg,#000 78%,transparent)}
.media .haut{position:absolute;left:16px;top:16px}
.media .bas{position:absolute;left:16px;right:56px;bottom:16px;display:flex;align-items:center;gap:10px}
.barre{flex:1;height:44px;display:flex;align-items:center;cursor:pointer;touch-action:none}.barre b{position:relative;flex:1;height:5px;border-radius:3px;background:rgba(255,255,255,.45)}.barre i{position:absolute;left:0;top:0;height:100%;width:0;border-radius:3px;background:#fff}.barre i::after{content:"";position:absolute;right:-8px;top:-5.5px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35)}
.vitesse{min-width:56px;justify-content:center;padding:0 12px;font-variant-numeric:tabular-nums}
.vid .bas{position:absolute;left:12px;right:12px;bottom:12px;display:flex;align-items:center;gap:8px}
.temps{font-size:13px;font-weight:600;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.5);font-variant-numeric:tabular-nums}
.droite{position:absolute;left:544px;right:40px;top:36px;bottom:32px;display:flex;flex-direction:column;gap:20px}
.ligne{display:flex;align-items:center;justify-content:space-between;gap:12px}
.src{height:36px;padding:0 14px;border-radius:18px;display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.6);font-size:14px;font-weight:600;color:#3a3f47}
.sous{margin:8px 0 0;font-size:17px;color:var(--t2)}
.infos{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);padding:16px 8px}
.infos div{padding:0 14px}.infos div+div{border-left:1px solid rgba(0,0,0,.07)}
.infos small{display:block;font-size:13px;color:var(--t3)}.infos b{display:block;margin-top:4px;font-size:22px}
.ingr{flex:1;min-height:0;padding:18px 22px;display:flex;flex-direction:column;gap:12px}
.ingr h2{margin:0;font-size:18px}.ingr h2 span{font-weight:500;color:var(--t3)}
.ingr ul{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px;row-gap:12px;font-size:16.5px;color:#2b3038;overflow-y:auto}
.actions{display:flex;gap:12px}
.actions .pastille{height:52px;padding:0 20px;font-size:16px}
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
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.chips:empty{display:none}
.tete{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}.tete h1{margin:0}.tete .chips,.droite .chips{margin-top:0}
.quitter{flex:none;width:52px;height:52px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#FF3B30;color:#fff;box-shadow:0 2px 8px rgba(255,59,48,.35)}
.chip{font-variant-numeric:tabular-nums;font-weight:700}.chip.annuler{background:rgba(255,105,97,.2);color:#8a1f18}
.cases,.ingr ul,.liste,.texte{scrollbar-width:none}.cases::-webkit-scrollbar,.ingr ul::-webkit-scrollbar,.liste::-webkit-scrollbar,.texte::-webkit-scrollbar{display:none}
@media (prefers-reduced-motion:reduce){.ecran{animation:none}button:active{transform:none}}
@media (prefers-reduced-transparency:reduce){.verre,.pastille{background:rgba(255,255,255,.94);-webkit-backdrop-filter:none;backdrop-filter:none}}
`;

// État du mode cuisine, gardé si la page est quittée par un glissement (même WebView).
let SESSION = null;
const lireSession = () => { if (SESSION) return SESSION; try { SESSION = JSON.parse(sessionStorage.getItem(CLE_SESSION)); } catch (e) { SESSION = null; } return SESSION; };
const ecrireSession = (s) => { SESSION = s; try { s ? sessionStorage.setItem(CLE_SESSION, JSON.stringify(s)) : sessionStorage.removeItem(CLE_SESSION); } catch (e) { /* stockage indisponible : la mémoire suffit */ } };

class RecettesCard extends HTMLElement {
  setConfig(config) {
    this._c = Object.assign({ minuteurs: ['timer.minuteur_recette_1', 'timer.minuteur_recette_2', 'timer.minuteur_recette_3'], satellite: null }, config);
  }
  getCardSize() { return 12; }

  set hass(hass) {
    const premier = !this._hass;
    this._hass = hass;
    if (premier) this._demarrer(); else this._majChips(); // ne jamais reconstruire l'écran ici (la vidéo repartirait)
  }

  connectedCallback() {
    if (this._hass && !this._root) this._demarrer();
    else if (this._root) { // retour sur la page (glissement) : reprise de la vidéo visible et de l'écran allumé
      if (this._vue === 'cuisine') { this._eveil(true); this._majOnglet(); }
      this._majChips();
      if (this._vue === 'fiche' && this._lecteur) { const p = this._lecteur.play(); if (p && p.catch) p.catch(() => {}); }
    }
    this._surPagehide = () => this._eveil(false);
    window.addEventListener('pagehide', this._surPagehide);
  }
  disconnectedCallback() {
    this._eveil(false);
    if (this._recherche) { this._recherche = ''; const c = this._root && this._root.querySelector('.cherche input'); if (c) { c.value = ''; this._majGrille(); } }
    clearInterval(this._tic); this._tic = null;
    window.removeEventListener('pagehide', this._surPagehide);
    this.shadowRoot && this.shadowRoot.querySelectorAll('video').forEach((v) => v.pause());
  }

  _demarrer() {
    if (!this._c) this.setConfig({});
    const sh = this.shadowRoot || this.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style><div class="page"><div class="fond"></div><div class="voile"></div><div class="zone"></div></div>`;
    this._root = sh.querySelector('.zone');
    this._page = sh.querySelector('.page');
    this._fond = sh.querySelector('.fond');
    this._reserves = new Set();
    this._libelles = {};
    this._recherche = '';
    let f = null; try { f = JSON.parse(sessionStorage.getItem(CLE_FILTRE)); } catch (e) { /* stockage indisponible ou ancien format */ }
    const ici = saisonDuMois(new Date().getMonth()); // la saison a changé depuis le choix : retour sur la saison en cours
    this._filtre = f && f.saison === ici && (ORDRE_SAISONS.includes(f.f) || f.f === 'tout') ? f.f : ici;
    this._page.addEventListener('click', (e) => this._clic(e));
    // Taper ne reconstruit que la grille : le champ garde le focus et le clavier reste ouvert.
    this._page.addEventListener('input', (e) => { if (e.target.matches && e.target.matches('.cherche input')) { this._recherche = e.target.value; this._majGrille(); } });
    this._page.addEventListener('pointerdown', (e) => {
      if (this._vue === 'cuisine') this._eveil(true);
      const b = e.target.closest('.barre'); if (!b) return;
      if (b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà relâché */ }
      this._glisse = true; this._chercher(e);
    });
    this._page.addEventListener('pointermove', (e) => { if (this._glisse) this._chercher(e); });
    this._page.addEventListener('pointerup', () => { this._glisse = false; });
    this._page.addEventListener('pointercancel', () => { this._glisse = false; });
    this._page.addEventListener('keydown', (e) => {
      const v = this._lecteur; if (!v || !e.target.closest || !e.target.closest('.barre') || !v.duration) return;
      const d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0; if (!d) return;
      e.preventDefault(); v.currentTime = Math.min(v.duration, Math.max(0, v.currentTime + d)); this._majCommandes();
    });
    this._majSoir();
    this._charger();
  }

  _majSoir() {
    const h = new Date().getHours();
    this._page.classList.toggle('soir', h >= 20 || h < 7); // clair atténué le soir
  }

  async _charger() {
    this._afficher(`<div class="centre">Chargement des recettes…</div>`);
    try {
      const rep = await this._hass.callService('recettes', 'lister', {}, undefined, false, true);
      const sur = (u) => (/^\/local\/recettes\/[0-9a-f]{16}\.(webp|jpg|mp4)$/.test(u || '') ? u : undefined); // adresses du module seulement
      this._recettes = ((rep && rep.response && rep.response.recettes) || []).map((r) => ({ ...r, photo: sur(r.photo), video: sur(r.video) }));
    } catch (err) {
      this._recettes = null;
      this._afficher(`<div class="centre"><b style="color:var(--t);font-size:22px">Recettes indisponibles</b><span>Le module Recettes ne répond pas.</span><button class="pastille verre" data-act="recharger">${svg(I.rafraichir)}Réessayer</button></div>`);
      return;
    }
    const s = lireSession();
    const r = s && this._recettes.find((x) => x.id === s.id);
    if (r) this._cuisine(r, s); else this._liste();
  }

  _afficher(html, fond) {
    this._fond.style.backgroundImage = fond ? `url("${fond}")` : '';
    this._root.innerHTML = `<div class="ecran">${html}</div>`;
    this._majChips(); // minuteurs en cours visibles sur tous les écrans
  }

  _saisons(r) {
    return (r.saisons || []).map((s) => { const t = TEINTE_SAISON[s] || ['rgba(0,0,0,.06)', '#3a3f47']; return `<span class="saison" style="background:${t[0]};color:${t[1]}">${SAISONS[s] || esc(s)}</span>`; }).join('');
  }

  _liste() {
    this._vue = 'liste'; this._eveil(false);
    const rs = this._recettes;
    if (!rs.length) return this._afficher(`<div class="centre"><b style="color:var(--t);font-size:22px">Aucune recette</b><span>Les recettes ajoutées apparaîtront ici.</span></div>`);
    const ici = saisonDuMois(new Date().getMonth());
    const filtres = rs.length < SEUIL_FILTRES ? '' : `<div class="filtres" role="group" aria-label="Saison">${ORDRE_SAISONS.concat('tout').map((f) => `
      <button data-act="filtre" data-f="${f}">${f === 'tout' ? 'Tout' : SAISONS[f]}${f === ici ? '<span class="ici">de saison</span>' : ''}</button>`).join('')}</div>`;
    this._afficher(`<div class="liste">
      <div class="tete"><div><h1>Recettes</h1><p class="compte"></p></div>
        <div class="outils"><div class="chips"></div>
          <div class="pastille cherche"><label>${svg(I.loupe)}<input type="search" placeholder="Rechercher" aria-label="Rechercher une recette, un ingrédient" autocomplete="off" enterkeyhint="search" value="${esc(this._recherche)}"></label><button data-act="effacer" aria-label="Effacer la recherche" ${this._recherche ? '' : 'hidden'}><span>${svg(I.fermer, 16, 2.4)}</span></button></div></div></div>
      ${filtres}<div class="grille"></div></div>`);
    this._majGrille();
  }

  // Recherche : nom, ingrédients et étiquettes, tous les mots, sans accents ; elle ignore le filtre de saison.
  _visibles() {
    const mots = sansAccent(this._recherche).split(/\s+/).filter(Boolean), rs = this._recettes;
    if (mots.length) return rs.filter((r) => { const t = sansAccent([r.nom, ...(r.tags || []), ...r.ingredients.map((i) => i.texte)].join(' ')); return mots.every((m) => t.includes(m)); });
    const f = rs.length < SEUIL_FILTRES ? 'tout' : this._filtre;
    return f === 'tout' ? rs : rs.filter((r) => !(r.saisons || []).length || r.saisons.includes(f)); // « toute l'année » va avec chaque saison
  }

  _majGrille() {
    const g = this._root.querySelector('.grille'); if (!g) return;
    const cherche = this._recherche.trim(), rs = this._visibles(), n = rs.length, f = this._recettes.length < SEUIL_FILTRES ? 'tout' : this._filtre, ici = saisonDuMois(new Date().getMonth());
    this._root.querySelectorAll('.filtres button').forEach((b) => b.setAttribute('aria-pressed', String(!cherche && b.dataset.f === f)));
    this._root.querySelector('.compte').textContent = cherche ? pluriel(n, 'résultat')
      : f === 'tout' ? pluriel(n, 'recette') : `${pluriel(n, 'recette')} ${f === ici ? 'de saison' : 'pour ' + POUR_SAISON[f]}`;
    this._root.querySelector('[data-act="effacer"]').hidden = !this._recherche;
    g.innerHTML = n ? rs.map((r) => `
      <button class="tuile verre" data-act="fiche" data-id="${esc(r.id)}">
        <div class="img" style="${r.photo ? `background-image:url('${esc(r.photo)}')` : ''}"></div>
        <div class="txt"><span class="nom">${esc(r.nom)}</span><span>${this._saisons(r)}</span>
        <span class="meta">${[r.cuisson_min ? 'Cuisson ' + minutes(r.cuisson_min) : '', r.parts ? r.parts + ' parts' : ''].filter(Boolean).join(' · ')}</span></div>
      </button>`).join('')
      : cherche ? `<div class="vide">Aucune recette pour « ${esc(cherche)} »<button class="pastille" data-act="effacer">Effacer la recherche</button></div>`
        : `<div class="vide">Aucune recette pour ${POUR_SAISON[f]}<button class="pastille" data-act="filtre" data-f="tout">Voir tout</button></div>`;
  }

  _video(r) {
    if (!r.video) return r.photo ? `<div class="img" role="img" aria-label="${esc(r.nom)}" style="background-image:url('${esc(r.photo)}')"></div>` : '';
    return '<span class="emplacement-video"></span>';
  }

  // Un seul lecteur par recette, déplacé entre fiche et mode cuisine : son et position conservés.
  _monterVideo(r) {
    const place = this._root.querySelector('.emplacement-video'); if (!place) return null;
    if (!this._lecteur || this._lecteur.dataset.id !== r.id) {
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
    return `<div class="bas"><button class="pastille rond" data-act="lecture"></button><button class="pastille rond" data-act="son"></button>`
      + `<div class="barre" role="slider" tabindex="0" aria-label="Position dans la vidéo" aria-valuemin="0" aria-valuemax="100"><b><i></i></b></div>`
      + `<span class="temps"></span><button class="pastille vitesse" data-act="vitesse" aria-label="Vitesse de lecture"></button></div>`;
  }

  _majCommandes() {
    const v = this._lecteur, z = this._root.querySelector('.bas'); if (!v || !z) return;
    const lec = z.querySelector('[data-act="lecture"]'), son = z.querySelector('[data-act="son"]');
    lec.innerHTML = svg(v.paused ? I.lecture : I.pause); lec.setAttribute('aria-label', v.paused ? 'Lecture' : 'Pause');
    son.innerHTML = svg(v.muted ? I.muet : I.son); son.setAttribute('aria-label', v.muted ? 'Activer le son' : 'Couper le son');
    z.querySelector('.vitesse').textContent = '×' + String(v.playbackRate).replace('.', ',');
    if (v.duration) {
      const pc = 100 * v.currentTime / v.duration;
      z.querySelector('.barre i').style.width = pc + '%';
      z.querySelector('.barre').setAttribute('aria-valuenow', String(Math.round(pc)));
      z.querySelector('.temps').textContent = `${duree(v.currentTime)} / ${duree(v.duration)}`;
    }
  }

  // Toucher ou glisser sur la barre : saut à cet endroit.
  _chercher(e) {
    const v = this._lecteur, b = e.target.closest('.barre'); if (!v || !b || !v.duration) return;
    const r = b.querySelector('b').getBoundingClientRect();
    v.currentTime = v.duration * Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1)));
    this._majCommandes();
  }

  _fiche(r) {
    this._vue = 'fiche'; this._r = r; this._eveil(false);
    const infos = [['Préparation', r.preparation_min != null ? minutes(r.preparation_min) : null], ['Cuisson', r.cuisson_min != null ? minutes(r.cuisson_min) : null], ['Parts', r.parts], ['Étapes', r.etapes.length]].filter((x) => x[1] != null);
    const src = r.source ? source(r.source) : '';
    this._afficher(`
      <div class="media">${this._video(r)}
        <div class="haut"><button class="pastille" data-act="liste">${svg(I.retour, 20, 2.2)}Recettes</button></div>
        ${r.video ? this._commandes() : ''}
      </div>
      <div class="droite">
        <div class="ligne"><span>${src ? `<span class="src">${src}</span>` : ''}</span><span style="display:flex;gap:8px">${this._saisons(r)}</span></div>
        <div><h1>${esc(r.nom)}</h1>${(r.tags || []).length ? `<p class="sous">${r.tags.map(esc).join(' · ')}</p>` : ''}</div>
        <div class="chips"></div>
        <div class="infos verre">${infos.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
        <div class="ingr verre"><h2>Ingrédients <span>· ${r.ingredients.length}</span></h2><ul>${r.ingredients.map((i) => `<li>${esc(i.texte)}</li>`).join('')}</ul></div>
        <div class="actions">
          <button class="pastille" disabled>${svg(I.panier)}Courses <em>bientôt</em></button>
          <button class="pastille" disabled>${svg(I.agenda)}Planning <em>bientôt</em></button>
          <button class="go" data-act="cuisiner">${svg(I.marmite, 22)}Commencer à cuisiner</button>
        </div>
      </div>`, r.photo);
    const v = this._monterVideo(r); if (!v) return;
    this._majCommandes();
    const p = v.play(); if (p && p.catch) p.catch(() => {}); // lecture auto refusée : l'affiche reste
  }

  _cuisine(r, s) {
    this._vue = 'cuisine'; this._r = r;
    this._s = s && s.id === r.id ? s : { id: r.id, etape: 0, coches: [], onglet: 'ingredients' };
    // la recette a pu changer depuis (moins d'étapes ou d'ingrédients)
    this._s.etape = Math.min(Math.max(0, this._s.etape | 0), r.etapes.length - 1);
    this._s.coches = (this._s.coches || []).filter((n) => n >= 0 && n < r.ingredients.length);
    ecrireSession(this._s);
    this._afficher(`
      <div class="gauche verre">
        <div class="onglets" role="tablist"><button role="tab" data-act="onglet" data-o="ingredients">Ingrédients</button><button role="tab" data-act="onglet" data-o="video" ${r.video || r.photo ? '' : 'disabled'}>Vidéo</button></div>
        <ul class="cases">${r.ingredients.map((i, n) => `<li><button data-act="cocher" data-n="${n}" aria-pressed="false"><span class="c">${svg(I.coche, 14, 3.2)}</span><span>${esc(i.texte)}</span></button></li>`).join('')}</ul>
        <div class="vid">${this._video(r)}${r.video ? this._commandes() : ''}</div>
      </div>
      <div class="etape">
        <div class="ligne">
          <div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600;color:var(--t3)">${esc(r.nom)}</div><div class="prog">${r.etapes.map(() => '<span></span>').join('')}</div></div>
          <button class="quitter" data-act="quitter" aria-label="Quitter le mode cuisine">${svg(I.fermer, 22, 2.6)}</button>
        </div>
        <div class="chips"></div>
        <div class="corps"></div>
        <div class="nav"><button class="pastille prec" data-act="prec">${svg(I.retour, 24, 2.4)}Précédent</button><button class="suiv" data-act="suiv"></button></div>
      </div>`, r.photo);
    if (this._monterVideo(r)) this._majCommandes();
    this._majOnglet(); this._majCases(); this._majEtape(); this._eveil(true);
  }

  _majOnglet() {
    const o = this._s.onglet;
    this._root.querySelectorAll('.onglets button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.o === o)));
    this._root.querySelector('.cases').style.display = o === 'ingredients' ? '' : 'none';
    const vid = this._root.querySelector('.vid'); vid.style.display = o === 'video' ? '' : 'none';
    const v = vid.querySelector('video');
    if (v) { if (o === 'video') { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }
  }

  _majCases() {
    this._root.querySelectorAll('.cases button').forEach((b) => { const ok = this._s.coches.includes(+b.dataset.n); b.classList.toggle('fait', ok); b.setAttribute('aria-pressed', String(ok)); });
  }

  _majEtape() {
    const r = this._r, n = this._s.etape, txt = r.etapes[n], d = dureeEtape(txt);
    this._root.querySelectorAll('.prog span').forEach((sp, i) => sp.classList.toggle('ok', i <= n));
    this._root.querySelector('.corps').innerHTML = `<div class="num">Étape ${n + 1} sur ${r.etapes.length}</div>
      <p class="texte${txt.length > 140 ? ' long' : ''}">${esc(txt).replace(/(\d) (?=°|h\b|min|s\b|cl\b|ml\b|l\b|g\b|kg\b|cm\b)/g, '$1\u00a0')}</p>
      ${d ? `<button class="pastille" style="align-self:flex-start;height:56px;padding:0 22px;font-size:17px;font-weight:700" data-act="minuteur" data-s="${d}">${svg(I.minuteur, 22, 2.2)}Lancer un minuteur · ${libelleDuree(d)}</button>` : ''}`;
    this._root.querySelector('.prec').disabled = n === 0;
    this._root.querySelector('.suiv').innerHTML = n === r.etapes.length - 1 ? `Terminer${svg(I.coche, 24, 2.4)}` : `Suivant${svg(I.suivant, 24, 2.4)}`;
  }

  // Pastilles des minuteurs en cours : seule partie mise à jour à chaque changement d'état et chaque seconde.
  _majChips() {
    const zone = this._root && this._root.querySelector('.chips'); if (!zone || !this._hass) { this._arreterTic(); return; }
    if (Date.now() < (this._messageJusqua || 0)) return;
    const actifs = this._c.minuteurs.map((id) => [id, this._hass.states[id]]).filter(([id, st]) => st && st.state === 'active');
    actifs.forEach(([id]) => this._reserves.delete(id));
    const html = actifs.map(([id, st]) => {
      const reste = st.attributes.finishes_at ? (new Date(st.attributes.finishes_at) - Date.now()) / 1000 : 0;
      const annuler = this._confirme === id;
      return `<button class="pastille chip${annuler ? ' annuler' : ''}" data-act="annuler" data-id="${id}">${svg(I.minuteur, 18, 2.2)}${annuler ? 'Annuler ?' : `${esc(this._libelles[id] || 'Minuteur')} · ${duree(reste)}`}</button>`;
    }).join('');
    if (html !== zone.dataset.html || zone.children.length !== actifs.length) { zone.innerHTML = html; zone.dataset.html = html; } // un toucher en cours n'est pas perdu
    if (actifs.length && !this._tic) this._tic = setInterval(() => this._majChips(), 1000);
    if (!actifs.length) this._arreterTic();
  }
  _arreterTic() { clearInterval(this._tic); this._tic = null; }

  async _lancerMinuteur(sec) {
    const libre = this._c.minuteurs.find((id) => { const st = this._hass.states[id]; return st && st.state !== 'active' && st.state !== 'paused' && !this._reserves.has(id); });
    if (!libre) return this._message('Les 3 minuteurs sont déjà utilisés.');
    this._reserves.add(libre); // deux touchers rapides ne doivent pas prendre le même minuteur
    this._libelles[libre] = `Étape ${this._s.etape + 1}`;
    try { await this._hass.callService('timer', 'start', { entity_id: libre, duration: dureeHA(sec) }); }
    catch (e) { this._reserves.delete(libre); this._message('Minuteur non lancé.'); }
  }

  _message(txt) {
    const z = this._root.querySelector('.chips'); if (!z) return;
    z.innerHTML = `<span class="pastille" role="status">${esc(txt)}</span>`; z.dataset.html = '';
    this._messageJusqua = Date.now() + 3000;
    setTimeout(() => this._majChips(), 3050);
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

  _clic(e) {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const act = b.dataset.act, r = this._r;
    if (act === 'recharger') this._charger();
    else if (act === 'fiche') { const x = this._recettes.find((y) => y.id === b.dataset.id); if (x) this._fiche(x); }
    else if (act === 'liste') this._charger(); // recettes à jour (vidéo remplacée, nouvelle recette)
    else if (act === 'filtre') { this._filtre = b.dataset.f; this._recherche = ''; const c = this._root.querySelector('.cherche input'); if (c) c.value = ''; try { sessionStorage.setItem(CLE_FILTRE, JSON.stringify({ f: this._filtre, saison: saisonDuMois(new Date().getMonth()) })); } catch (x) { /* mémoire seule */ } this._majGrille(); }
    else if (act === 'effacer') { this._recherche = ''; const c = this._root.querySelector('.cherche input'); if (c) c.value = ''; this._majGrille(); }
    else if (act === 'son') { this._lecteur.muted = !this._lecteur.muted; this._majCommandes(); }
    else if (act === 'lecture') { const v = this._lecteur; if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); this._majCommandes(); }
    else if (act === 'vitesse') { const v = this._lecteur, i = VITESSES.indexOf(v.playbackRate); v.playbackRate = VITESSES[(i + 1) % VITESSES.length]; this._majCommandes(); }
    else if (act === 'cuisiner') this._cuisine(r);
    else if (act === 'quitter') { ecrireSession(null); this._fiche(r); }
    else if (act === 'onglet') { this._s.onglet = b.dataset.o; ecrireSession(this._s); this._majOnglet(); }
    else if (act === 'cocher') { const n = +b.dataset.n, c = this._s.coches; this._s.coches = c.includes(n) ? c.filter((x) => x !== n) : c.concat(n); ecrireSession(this._s); this._majCases(); }
    else if (act === 'prec' && this._s.etape > 0) { this._s.etape--; ecrireSession(this._s); this._majEtape(); }
    else if (act === 'suiv') { if (this._s.etape < r.etapes.length - 1) { this._s.etape++; ecrireSession(this._s); this._majEtape(); } else { ecrireSession(null); this._fiche(r); } }
    else if (act === 'minuteur') this._lancerMinuteur(+b.dataset.s);
    else if (act === 'annuler') {
      const id = b.dataset.id;
      if (this._confirme === id) { this._confirme = null; this._hass.callService('timer', 'cancel', { entity_id: id }).catch(() => {}); }
      else { this._confirme = id; clearTimeout(this._confirmeT); this._confirmeT = setTimeout(() => { this._confirme = null; this._majChips(); }, 4000); }
      this._majChips();
    }
  }
}

if (!customElements.get('recettes-card')) customElements.define('recettes-card', RecettesCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'recettes-card')) window.customCards.push({ type: 'recettes-card', name: 'Recettes', description: 'Fiche recette et mode cuisine (module Recettes).' });
window.__recettes = { dureeEtape, saisonDuMois, sansAccent, version: RC_VERSION }; // pour les tests
})();
