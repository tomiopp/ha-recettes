# Checklist EGM-lite : revue des fiches recette

**Base de comparaison (avant exécution) :** commit `46b8103` sur `main`, arbre de travail propre hormis cette liste.

**Règle confirmée par Thomas :** la fiche, le planning et les courses partent sur « recette pour X », même au-dessus des 3 convives : les restes servent aux autres jours. Exception voulue, confirmée par Thomas : l'écran « Idées » planifie pour les `convives` (2 × avec restes) et reste tel quel. Aucun changement de code sur les parts.

- [x] **P2 : refus d'un enregistrement d'étiquette** (`_etChoisir`) : ne remettre que le champ envoyé (`saisons`, `cuisine` ou `tags`), pas les trois. Limite acceptée : deux choix rapides sur le même champ, dont le premier échoue, peuvent encore afficher un état périmé jusqu'au rechargement.
- [x] **Tests** dans [carte.test.js](tests/carte.test.js), à voir échouer avant le correctif :
  - Saison puis cuisine cochées coup sur coup, la première refusée : la cuisine reste affichée.
- [x] **Documentation** : dans [DESIGN.md](DESIGN.md) (section « Fiche recette »), préciser que planning et courses suivent aussi les parts de la recette, et pourquoi (les restes), sauf les repas posés par « Idées » (`convives`, 2 × avec restes).
- [x] **Vérification** : `node --test tests/` (dernier résultat connu : 61 passés, 0 échec).

## Exclus avant revue (proposés, à confirmer)

- P3 « deux types sur une recette » : la liste n'en montre qu'un, l'autre reste sous le titre.
- P3 « suppression refusée » : la recette ne réapparaît qu'au prochain affichage de la liste.
- Ancien défaut P1 « courses calculées sur les parts de la recette et non les 3 convives » : écarté par Thomas, c'est voulu.

## Risques non vérifiés

- [⏳ ACK] Aucun enregistrement réel d'étiquette ni suppression réelle sur Home Assistant. Test empirique : cocher une étiquette, quitter la fiche, revenir.
- [⏳ ACK] Rendu des fiches non confirmé sur la tablette.

---

### 🔍 Assumption Lifecycle Legend:

- `[⚠️ UNVERIFIED]` : contrat externe isolé. Demande une preuve indiscutable pour être vérifié.
- `[⏳ ACK]` : hypothèse reconnue. Aucune preuve disponible ; le risque est accepté et un test empirique en boîte noire est prévu.
