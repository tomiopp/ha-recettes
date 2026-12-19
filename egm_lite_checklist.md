# Checklist EGM-lite : revue de la partie minuteur

**Base de comparaison (avant exécution) :** commit `44fcf7e` sur `main`, arbre de travail propre hormis cette liste.

- [x] **Sonnerie hors de la page Repas** (défaut P1) : faite côté Home Assistant, hors du dépôt. L'automatisation `automation.recettes_fin_de_minuteur` demande d'abord à l'Echo Dot du séjour « mets un minuteur de 2 secondes » (`alexa_devices.send_text_command`, `continue_on_error`), puis annonce sur la tablette comme avant.
- [x] **P2 : la fermeture de la languette « traverse »** dans [recettes-card.js](custom_components/recettes/www/recettes-card.js) (`_clic`) : quand la languette est ouverte, un toucher hors de `.dock` et `.alarme` la referme et ne fait rien d'autre. Le menu de pages change aussi de page au relâchement du doigt (`_prendreOnglet` / `_lacherOnglet`, hors de `_clic`) : ce geste ne doit pas non plus agir quand la languette est ouverte.
- [x] **Tests** dans [carte.test.js](tests/carte.test.js), à voir échouer avant le correctif : languette ouverte, toucher « fiche » d'une recette la referme sans ouvrir la fiche ; un second toucher l'ouvre.
- [x] **Documentation** : dans [DESIGN.md](DESIGN.md) (minuteurs), préciser que ce premier toucher ne fait que refermer, et noter l'automatisation (Echo Dot).
- [x] **Vérification** : `node --test tests/` (dernier résultat connu : 63 passés, 0 échec).

## Exclus avant revue (proposés, à confirmer)

- P3 : les noms des minuteurs se perdent au redémarrage de Kiosk Satellite, et « Étape 3 » n'indique pas la recette.
- P3 : la languette mord sur la colonne du dimanche ; le panneau défile à partir de deux minuteurs.
- P3 : « Arrêter » et « + 1 min » agissent sur tous les minuteurs terminés.
- Satellite vocal de la tablette indisponible depuis le 18 décembre : à remettre en route en redémarrant Kiosk Satellite.

## Risques non vérifiés

- [⏳ ACK] La sonnerie de l'Echo Dot n'a pas été déclenchée. Test empirique : lancer un minuteur d'une minute depuis la page Repas et écouter l'Echo.
- [⏳ ACK] Son de l'alerte, réveil de l'écran et fluidité de la languette non confirmés sur la tablette.

---

### 🔍 Assumption Lifecycle Legend:

- `[⚠️ UNVERIFIED]` : contrat externe isolé. Demande une preuve indiscutable pour être vérifié.
- `[⏳ ACK]` : hypothèse reconnue. Aucune preuve disponible ; le risque est accepté et un test empirique en boîte noire est prévu.
