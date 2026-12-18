# Checklist EGM-lite : revue de « Courses de la semaine » (v2)

**Base de comparaison (avant exécution) :** commit `42bfec8` sur `main`, arbre de travail propre (rien en cours).

- [x] **Défaut P1 : produit tapé qui existe déjà dans une recette.** [`_libreAjouter`](custom_components/recettes/www/recettes-card.js) efface le choix de case avec le texte tapé, alors que les choix sont rangés sous le nom affiché de la ligne (celui de la recette). `_libreAjouter` n'a pas accès à la table `m` de `_majArticles` : chercher dans les clés de `this._choixC` celle dont `cle(x) === cle(nom)` et effacer celle-là (en plus du texte tapé, pour un produit absent des recettes).
- [x] **Test du défaut P1** dans [carte.test.js](tests/carte.test.js) : décocher « Carottes », taper « carottes », puis vérifier (a) que « Carottes » est cochée, (b) qu'il n'y a qu'une seule ligne dont la clé est « carottes », (c) qu'un produit tapé absent des recettes se comporte comme avant (déjà couvert par le test de saisie libre, à garder vert). Exécuter `node --test tests/carte.test.js` **avant** le correctif (le nouveau test doit échouer) puis **après** (il doit passer).
- [x] **Nettoyage P2 : supprimer la liste `par`** dans `_majArticles`. Le panneau utilise `[...a.recettes]` (mêmes noms, même ordre d'insertion) à la place de `[...a.par.keys()]`. Couvert par le test existant « courses de la semaine : trois sections… », qui déplie « N recettes » et relit les noms A, B, C.
- [x] **Documentation** : [DESIGN.md](DESIGN.md) (barre d'ajout dans l'en-tête de la fenêtre, bouton orange « N recettes », règles de saisie) et [contexte-repas-recettes.md](../contexte-repas-recettes.md) (hors du dépôt, non versionné : menu poussé et installé `e4fd4a9`, banc de mesure `ee04dd0`, courses `42bfec8`). Préciser que la **dernière version installée est `42bfec8`** et que le correctif et le nettoyage ci-dessus restent locaux jusqu'à l'accord de Thomas pour pousser et installer.
- [x] **Vérification** : `git log --oneline -5` (confirme les commits cités) puis `node --test tests/` (dernier résultat connu : 55 passés, 0 échec ; doit rester vert avec le nouveau test).

## Exclus avant revue (proposés, à confirmer)

- Défaut P2 « deux fenêtres lancées en même temps » : cas rare, sans perte de données ; correction asynchrone plus risquée que le gain.
- Défaut P3 : étiquette et lien d'accessibilité du bouton « N recettes ».
- Les produits tapés ne sont pas mémorisés après fermeture de la fenêtre (choix de conception déjà annoncé).

## Contestations acceptées (revue de spécification)

- « Commits poussés et installés non vérifiés » : poussés et installés dans cette session, confirmés par les retours de `git push` et de HACS ; un `git log` reste dans la vérification.
- « Fichier de contexte hors du dépôt » : chemin déjà donné ; aide-mémoire personnel, non versionné par choix.
- « Nettoyage de `par` sans vérification » : le test existant relit les noms du panneau ; ordre identique.
- « 55 tests non vérifiés » : valeur issue de la dernière exécution (`pass 55`, `fail 0`).

## Risques non vérifiés

- [⏳ ACK] Rendu de l'en-tête (titre, barre, croix) en portrait à 800 px : mesuré seulement à 1024 px. Test empirique : mesurer à 800 px dans le banc `outils/mesure-menu/harness.html` si l'utilisateur le demande.
- [⏳ ACK] Aucun de ces rendus n'a été confirmé sur la tablette réelle.

---

### 🔍 Assumption Lifecycle Legend:

- `[⚠️ UNVERIFIED]` : contrat externe isolé. Demande une preuve indiscutable pour être vérifié.
- `[⏳ ACK]` : hypothèse reconnue. Aucune preuve disponible ; le risque est accepté et un test empirique en boîte noire est prévu.
