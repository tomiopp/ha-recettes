# Recettes pour Home Assistant

Base de recettes de cuisine stockée dans Home Assistant, avec photos et vidéos, et une carte de dashboard (fiche recette + mode cuisine) pensée pour une tablette murale.

## Installation

1. **Paramètres > Marketplace > Ajouter depuis un lien**, puis `https://github.com/tomiopp/ha-recettes`. Télécharger.
2. Redémarrer Home Assistant si le Marketplace le demande.
3. **Paramètres > Appareils et services > Ajouter une intégration > Recettes**.

## Données

- Recettes : `/config/.storage/recettes` (inclus dans les sauvegardes Home Assistant).
- Photos : `/config/www/recettes/`, réduites à 1 200 px (WebP, sinon JPEG).
- Vidéos : `/config/www/recettes/*.mp4` (30 Mo au plus), réécrites par ffmpeg en MP4 ordinaire pour pouvoir sauter dans la vidéo ; `audio_url` (10 Mo au plus) ajoute une piste son fournie à part, comme celle des reels Instagram. Sans `photo_url`, l'image de couverture est tirée de la vidéo à la seconde `couverture_s` (ffmpeg).

> ⚠️ **Les photos et vidéos sont publiques.** Tout ce qui est dans `/config/www` est servi sous `/local/` **sans connexion**. Les noms de fichier sont aléatoires, mais n'y mettez rien de privé.

## Actions

| Action | Rôle | Réponse |
|---|---|---|
| `recettes.ajouter` | Enregistre une recette (+ photo si `photo_url`, ou `photo_base64` : octets de l'image encodés en base64, 10 Mo au plus) | `{id}` (+ `avertissement` si la photo a échoué : la recette est enregistrée quand même) |
| `recettes.modifier` | Change les champs donnés (`photo_url` remplace la photo, `supprimer_photo: true` la retire) | `{id}` (+ `avertissement`) |
| `recettes.supprimer` | Supprime la recette et sa photo | — |
| `recettes.lister` | Toutes les recettes, triées par nom | `{recettes: [...]}` |
| `recettes.proposer` | Repas proposés par une IA (`ai_task`) pour les créneaux vides d'une semaine (du lundi au vendredi, pas plus d'une heure de cuisson) ; ne modifie rien | `{propositions: [...], libres: n}` |
| `recettes.importer` | Lit la recette d'une page web (format JSON-LD des sites de cuisine) ; ne modifie rien : la carte montre un aperçu à corriger, puis appelle `ajouter` | `{recette: {...}}` |

Champs d'une recette : `nom`, `ingredients` et `etapes` (obligatoires) ; `source`, `parts`, `preparation_min`, `cuisson_min`, `tags`, `tags` `petit-déjeuner`, `entrée`, `plat`, `dessert` ou `sauce` pour le filtre (« Idées » ne propose ni dessert, ni petit-déjeuner, ni sauce) Type (et les prénoms listés dans l'option `personnes` de la carte pour le filtre Personnes) ; `saisons` (`hiver`, `printemps`, `ete`, `automne` ; vide = toute l'année), `cuisine`, `profil` (`leger`, `reconfortant`, `equilibre`), `effort` (`facile`, `moyen`, `long`), `notes`.
Un ingrédient est une ligne de texte, ou `{texte, court}` : `court` est le nom envoyé à la liste de courses.

```yaml
action: recettes.ajouter
data:
  nom: Bœuf carottes
  ingredients:
    - 2 joues de bœuf
    - texte: 600 g de carottes
      court: carottes
  etapes:
    - Couvrir les joues d'eau, porter à frémissement.
    - Cuire 4 h au four à 140 °C.
  saisons: [automne, hiver]
  photo_url: https://exemple.fr/photo.jpg
response_variable: resultat
```

Photos et vidéos : adresses http(s) publiques seulement (les adresses du réseau local sont refusées) ; photo : 10 Mo et 40 mégapixels au plus ; vidéo : MP4, 30 Mo au plus. `modifier` accepte aussi `video_url`, `audio_url`, `couverture_s` et `supprimer_video`. La carte permet de lire ou mettre en pause, de sauter dans la vidéo depuis sa barre et de changer la vitesse (×1, ×1,5, ×2).

## Contexte pour l'IA

**Accompagnements** : sous une viande, un poisson, une soupe ou une pizza & tarte, « + Accompagnement » ajoute jusqu'à deux à-côtés (un second évènement du calendrier, description `acc`), comptés dans les courses. Les repas du congélateur en ont aussi. La liste des noms simples se change avec l'option `accompagnements` de la carte.

**Agent IA** : avec l'option `agent: conversation.assistant_repas` de la carte, le planning a un bouton « Agent IA » qui déplie une conversation avec cet agent. Il remplace l'ancienne fenêtre « Idées » : la carte n'appelle plus `recettes.proposer`, et les options `ia`, `memoire` et les fichiers ci-dessous ne servent qu'à ce service (l'agent a son propre prompt).

Au premier appel de `recettes.proposer`, deux fichiers texte sont créés dans `/config/recettes_ia/` ; modifiez-les librement, une mise à jour ne les réécrit pas.

- `contexte.md` : la famille, la composition des repas, le sens des étiquettes.
- `saisons.md` : les produits de saison, mois par mois (seul le mois en cours est envoyé).

Leur contenu part chez le fournisseur de l'IA à chaque demande. Pour les étiquettes, seules les descriptives (type, rapide, léger, four…) sont envoyées.

## Carte

Le module sert la carte sous `/recettes_static/recettes-card.js`. Ajoutez-la comme ressource du dashboard (type module), puis une vue en mode panneau avec :

```yaml
type: custom:recettes-card
minuteurs: [timer.minuteur_recette_1, timer.minuteur_recette_2, timer.minuteur_recette_3]  # facultatif
noms_minuteurs: [input_text.nom_minuteur_recette_1, input_text.nom_minuteur_recette_2, input_text.nom_minuteur_recette_3]  # facultatif : nom de chaque minuteur, pour les automatisations
arret_sonnerie: script.recettes_arreter_sonnerie  # facultatif : lancé par « Arrêter » et « + 1 min » (faire taire une enceinte)
arret_alerte: input_button.recettes_arret_alerte  # facultatif : « Arrêter » l'actionne, et tout écran ferme l'alerte quand il est actionné (à relier à une phrase « stop » pour la voix)
alexa_minuteurs: [input_boolean.alexa_minuteur_recette_1, input_boolean.alexa_minuteur_recette_2, input_boolean.alexa_minuteur_recette_3]  # facultatif : bouton « Alexa » par minuteur
calendrier: calendar.repas          # facultatif : écran « Cette semaine » (midi / soir, 7 jours), calendrier local HA
liste_courses: todo.liste_courses  # facultatif : bouton Courses (fiche et semaine), liste de tâches HA
a_la_maison: [sel, poivre, huile]  # facultatif : ingrédients décochés par défaut
convives: 3                        # facultatif : nombre de convives à table (la fiche s'ouvre sur les parts de la recette)
habituels: [lait, œufs, café]      # facultatif : proposés (décochés) dans les courses de la semaine, section « Produits habituels »
# habituels: todo.habituels        # ou une liste HA : une flèche ↑ sur les produits « À acheter » les y ajoute, ↓ les retire
congelateur: todo.congelateur      # facultatif : liste HA « un article = un repas congelé »
chez_moi: todo.chez_moi            # facultatif : liste HA « un article = un produit toujours à la maison » (remplace a_la_maison)
```

**Parts** : la fiche recalcule les quantités (`+` / `−`). Un repas posé dans le planning garde ses parts dans la description de l'évènement : `recette:<id> parts:6`. Seul le nombre en tête de ligne est multiplié ; les quantités écrites dans les étapes ne le sont pas.

**Chez moi** : si `chez_moi` est donné (une liste de tâches HA, une ligne = un produit), une page « Chez moi » permet d'ajouter et de retirer les produits toujours à la maison. Dans les courses, ils sont décochés au départ (un produit est reconnu s'il est égal au nom, ou le commence ou le finit ; pluriels ignorés), et un bouton « Chez moi » sur une ligne l'ajoute à la liste. `chez_moi` remplace `a_la_maison` ; si la liste est illisible, la carte retombe sur `a_la_maison`. Seules les lignes « à faire » comptent, et `recettes.proposer` ignore cette liste.

**Courses de la semaine** : une barre « Ajouter un produit à acheter » dans la section « À acheter » ajoute un produit tapé à la main (coché d'office, retirable par ×, même s'il est chez moi). Dans la section « Chez moi », chaque ligne affiche le nombre de recettes de la semaine qui en ont besoin ; le bouton chevron déplie les recettes concernées et la quantité demandée par chacune.

**Congélateur** : si `congelateur` est donné, une page « Congélateur » à côté de Planning et Recettes liste les repas congelés (« Sorti » retire l'article).

**Étiquettes et suppression** : en haut de la fiche, quatre listes déroulantes à cocher (saison, cuisine, type de plat, personnes ; plusieurs cuisines possibles, `cuisine` est une liste, un texte seul reste lu), chaque choix enregistré aussitôt via `recettes.modifier`. Un appui long sur une recette de la liste propose « Supprimer la recette », qui la retire de l'écran ; le module ne l'efface (`recettes.supprimer`, photo et vidéo comprises) qu'après 5 s, et « Annuler » la rend intacte.

**Restes** (`recettes.proposer`) : seulement pour les plats portant l'une des étiquettes `mijoté`, `gratin`, `curry`, `soupe`, `ragoût` ou `pâtes` (viande grillée ou poêlée : non). Une cuisson qui a ses restes est proposée pour 2 × `convives`.

**Congélateur** : la page « Congélateur » propose les plats du planning des 3 derniers jours (« Congeler », daté du jour du repas) et la fiche a un bouton « Congeler » ; on choisit alors combien de repas. Un créneau vide propose « Du congélateur » (`recette:<id> congele` dans l'évènement ; retirer le repas du planning le remet dans la liste). La même page accepte des **produits bruts** (saucisses, légumes surgelés) : on tape le nom, les noms d’ingrédients des recettes sont proposés, et chaque produit indique les recettes qui l’emploient. Ils sont décochés dans les courses (nom exact, « au congélateur ») et « Remplir la semaine » préfère les recettes qui les emploient. Sans quantité : « Sorti » quand il n’y en a plus.

Les flèches du planning remontent aux semaines passées, en consultation seulement.

Cette semaine (si `calendrier`) → liste des recettes → fiche (vidéo en boucle sans le son ; doigt maintenu sur un bord : ×1,5 en avant à droite, en arrière à gauche) → mode cuisine (étapes, ingrédients à cocher, minuteurs HA détectés dans le texte de l'étape). À la fin d'un minuteur, la carte affiche une alerte et sonne (tant qu'elle est à l'écran ; le navigateur exige un premier toucher pour le son). Sur Kiosk Satellite, l'écran reste allumé pendant le mode cuisine.

## Tests

```sh
pip install -r requirements_test.txt
pytest tests
npm install jsdom && node --test tests/   # tests de la carte
```

### Mesure de la mise en page

Les tests ci-dessus ne calculent pas la mise en page : une position de menu ou un titre coupé ne s'y voit pas. Le banc `outils/mesure-menu` monte la carte avec un faux Home Assistant et la mesure dans un vrai navigateur.

```sh
py -m http.server 8765 --bind 127.0.0.1   # depuis la racine du dépôt
# ouvrir http://127.0.0.1:8765/outils/mesure-menu/harness.html à 1024, 1180 et 1280 px de large,
# puis dans la console : await mesurerMenu()
```

Attendu : `menus distincts 1` et `problèmes : aucun`. Le rognage du bas des lettres d'un titre ne se mesure pas : il se voit à l'écran.
