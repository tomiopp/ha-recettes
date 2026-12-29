# Design de la carte Recettes

Règles de goût exprimées par l'utilisateur. Chaque commentaire garde la date et ses mots : en cas de contradiction, la règle la plus récente l'emporte.

## Surfaces

- **La lumière au toucher est blanche et large (rayon 180 px, 0,7 au centre sur les surfaces claires), jamais de la couleur d'accent.** Vérifié par un test.
  Pourquoi (supposé) : une teinte évoque une sélection, pas un reflet.
  <!-- 2026-12-17 : « la halo lumineux n'est pas orange mais blanc » ; « peut etre moins intense et plus diffus ? » -->

- **Tout bouton, menu, fenêtre ou panneau utilise `--verre` ou `--verre-fort` avec `--bord`.**
  Pourquoi : style Apple.
  <!-- 2026-12-17 : « glassmorphism (apple style) pour tout mon dashboard, boutons etc et toutes fenetre » -->

## Motion

- **Toute fenêtre passe par `_modal` : elle naît du point touché, y retourne et se ferme au toucher en dehors, y compris les futures.**
  Pourquoi : comme sur iOS.
  <!-- 2026-12-17 : « elle s'ouvrent de la ou on a cliqué (animation comme apple) […] si on clic/touche en dehors elle se ferment » -->

- **Une fenêtre est opaque en moins de 100 ms. Jamais de fondu sur le parent d'une surface floutée.**
  Pourquoi : fluidité ; l'opacité du parent coupe le flou jusqu'à la fin de l'animation.
  <!-- 2026-12-17 : « elles sont transparente dans l'animation et d'un coup assez bruquement elle reprennent leur opacité finale. tu peux faire ca plus fluide » -->

- **Une animation ne change jamais la mise en page (`width`, `height`, `left`, `top`, `margin`, `padding`) : `transform`, `opacity` ou `clip-path`. Seule exception : le tracé de la coche.** Vérifié par un test.
  Pourquoi : fluidité sur la tablette murale.
  <!-- 2026-12-17 : « tu peux faire ca plus fluide », puis la revue des animations appliquée -->

- **L'indicateur de sélection glisse de l'ancien choix au nouveau. Le contenu d'une page arrive en fondu de 220 ms, 18 éléments au plus.**
  Pourquoi : aucun saut visible.
  <!-- 2026-12-17 : « le cercle blanc […] doit "slider" de maniere fluide dans la direction du click » ; « une apparition fluide possible ? » -->

## Interaction

- **Tout bouton ou champ s'éclaire sous le doigt (liste `ECLAIRES`) et grandit (1,05 ; 1,02 pour les grands boutons) au lieu de rétrécir. Exceptions : les tuiles de recettes, qui rétrécissent ; le raton « Herbert », qui grandit sans s'éclairer.** Cette règle l'emporte sur le conseil habituel de réduire un bouton pressé.
  Pourquoi : comme sur iOS.
  <!-- 2026-12-17 : « la lumiere est plus intense a l'endroit du toucher et le bouton s'agrandi legerement » -->

- **Un filtre est une liste déroulante sur un bouton `.pastille`, qui gonfle depuis le bouton en 250 ms avec un léger rebond et y rentre en 200 ms, les choix apparaissant ensemble, sur « Tout » par défaut.**
  Pourquoi : les choix apparaissent « petit à petit mais rapidement ».
  <!-- 2026-12-17 : « créé des listes déroulantes pour les filtres […] de base reste sur "tout" » -->

- **Un retrait se fait en un toucher, avec « Annuler » pendant 5 s, sans fenêtre de confirmation.**
  Pourquoi (supposé) : geste courant et réversible.
  <!-- 2026-12-17 : « Les cinq points » -->

- **Pas de balayage pour changer de semaine ni pour fermer une fenêtre.**
  Pourquoi (supposé) : conflit avec le déplacement des repas ou avec les gestes de Kiosk Satellite.
  <!-- 2026-12-17 : « ne fait pas du tout la 3 » -->

- **« Agent IA » déplie une messagerie depuis son bouton, avec l'animation des listes de filtres (pas `_modal`). Trois points pendant l'attente, puis la réponse s'écrit en direct.** Exception à la règle des fenêtres. Son bouton est la tête du raton laveur « Herbert », sans bulle de verre derrière, posée dans le menu principal à gauche de « Planning », sur toutes les pages où le menu apparaît, sans jamais prendre la pastille blanche du menu ; elle se tourne vers la fenêtre quand elle s'ouvre. Chacune de ses réponses est signée « Herbert ».
  <!-- 2026-12-22 : « mettre l'icone IA herbert dans le menu principal à gauche de planning […] c'est une fenetre flotante donc ne fait pas l'animation du cercle blanc qui vient derriere la tete du raccoon quand on clic dessus » -->
  <!-- 2026-12-21 : « appuyer dessus devoile une fenetre de conversation […] meme animation […] que mon animation des boutons saison, cuisine » ; « anime rapidement le texte comme si l'ia taper au clavier » -->

## Mise en page

- **Le menu et les boutons d'en-tête restent à la même place sur toutes les pages.**
  Pourquoi (supposé) : une cible qui bouge gêne le toucher.
  Comment : le menu est un seul élément, créé une fois dans la coquille, hors des pages (jamais recopié dans un en-tête). Une page l'affiche en portant `data-menu` sur son en-tête ; sans cela (fiche, cuisine, chargement) il est masqué. Les en-têtes réservent à droite la place mesurée du menu. Les messages passent dans une couche flottante, jamais dans un en-tête. Tous les onglets ont la même graisse. À vérifier par mesure dans un navigateur (jsdom ne calcule pas la mise en page), à 1024, 1180 et 1280 px. En portrait (600 à 1000 px de large, tablette debout : 854 × 1280), le menu a sa propre ligne au-dessus du titre.
  <!-- 2026-12-17 : « que ce menu et les éléments a coté garde la meme position » ; 2026-12-18 : « il y a toujours un probleme sur congelateur au niveau de la taille du menu » -->

- **Les minuteurs ne sont pas dans l'en-tête : une languette collée au milieu du bord droit, sur toutes les pages, dont les bords s'amincissent jusqu'à disparaître. Un toucher étire ce fond vers la gauche jusqu'au tiers de l'écran, sans nouvelle fenêtre ; un toucher sur la page ou sur le chevron (au milieu du bord gauche du panneau) le referme, et ce toucher ne fait rien d'autre.**
  Pourquoi : des minuteurs dans l'en-tête repoussaient le menu hors de l'écran ; la languette épouse le bord au lieu de flotter sur la page. L'étirement anime `clip-path`.

- **Sous les durées proposées, trois roues (heures, minutes, secondes) à la façon d'iOS, glissées au doigt, puis « Démarrer » (« Annuler » remet à zéro). Chiffres fins (celui choisi en gras) sans boîte ni halo, une seule bande très pâle sur la ligne choisie, qui porte l'unité.**
  Pourquoi : demande d'un minuteur précis. Le défilement est natif (`scroll-snap`) ; toucher un chiffre le choisit aussi.
- **À la fin d'un minuteur, une alerte couvre l'écran (réveil qui sonne) avec un bip répété, jusqu'à « Arrêter » ou « + 1 min ». Le son se coupe seul après 2 min, l'alerte reste.**
  Pourquoi : sans signal, la fin passait inaperçue. Une annulation ne déclenche rien.
  Par défaut, un minuteur ne sonne que sur la tablette ; le bouton bleu « Alexa » sous le minuteur, dans la languette, l'envoie aussi à l'Echo (`input_boolean.alexa_minuteur_recette_1` à `3`, éteint à chaque lancement). Pour ceux-là, hors de la page Repas, c'est l'automatisation « Recettes : fin de minuteur » qui fait sonner l'Echo Dot du séjour (minuteur Alexa de 2 s), avec le nom que la carte a écrit dans `input_text.nom_minuteur_recette_1` à `3` (recette et étape ; « cuisine » sans recette). « Arrêter » et « + 1 min » font aussi taire l'Echo (`script.recettes_arreter_sonnerie`).
  <!-- 2026-12-18 : « code un nouveau minuteur disponible sur toutes les pages et qui s'affichera sur la droite de l'ecran. possibilité d'appuyer dessus pour l'afficher en plus grand et proposer des reglages supplémentaires […] et penser a la superposition de plusieurs minuteurs si besoin » -->

- **Les flèches précédent/suivant encadrent la valeur qu'elles changent.**
  Pourquoi (supposé) : on voit ce qu'elles commandent.
  <!-- 2026-12-17 : « les afficher plutot a gauche et droite des dates de la semaines » -->

- **Les semaines passées se consultent sans rien modifier : ni ajout, ni retrait, ni déplacement, ni « Vider » ou « Courses » ; les recettes s’ouvrent.**
  Pourquoi : c’est l’historique de ce qui a été mangé. <!-- 2026-12-23 : « possible de revenir en arriere pour voir les semaine précédente ? » -->

## Courses de la semaine

- **La barre « Ajouter un produit » est dans l'en-tête de la fenêtre, à droite du titre, avant la croix.**
  Pourquoi : elle reste visible sans défiler et la saisie en cours survit au réaffichage de la liste. Un produit tapé arrive coché dans « À acheter », même s'il est chez moi.
- **Les titres de section (« Produits habituels », « À acheter », « Chez moi ») sont en grand (21 px, gras, texte plein), avec le nombre dans une pastille ; les rayons de « À acheter » sont en 14 px gras, gris foncé.**
  Pourquoi : le gris clair sur le verre se lisait mal ; la hiérarchie vient de la taille, de la graisse et du contraste (pas du gris pâle).
  <!-- 2026-12-22 : « aujourd'hui en gris et pas très visible à l'oeil... concocte moi quelques chose de mieux et plus design et respecte /apple-design » -->
- **Les rayons ont une pastille de couleur (vert légumes, orange fruits, rouge viandes, bleu poissons, jaune laitiers, brun épicerie, gris autres), dans « À acheter » comme sur la page « Chez moi », où chaque produit reprend en plus l'émoji que ses recettes lui donnent.**
  Pourquoi : distinguer les rayons d'un coup d'œil ; l'émoji n'est pas inventé, il vient des recettes (un produit sans émoji dans les recettes n'en a pas).
  <!-- 2026-12-22 : « mettre des couleurs pour les catégories pour mieux distinguer » ; « mettre les catégories dans page Chez moi et les emojis aussi » -->
- **Dans « Chez moi », un bouton orange écrit « N recette(s) » et déplie juste les noms des recettes concernées.**
  Pourquoi : une seule information par ligne (pas de compteur en double), lisible d'un coup d'œil. Il ne coche pas la ligne.

- **On décide de congeler après coup, jamais à la fin de la cuisson : la page Congélateur propose les plats du planning des 3 derniers jours, datés du jour du repas ; la fiche a aussi un bouton « Congeler ».**
  Pourquoi : en finissant de cuisiner, on ne sait pas encore s’il y aura des restes à congeler. <!-- 2026-12-22 : « on ne va pas savoir tout de suite apres avoir cuisiner si ce plat va aller au congélateur ou pas » -->

- **La page Congélateur accepte aussi des produits bruts (saucisses, légumes surgelés), dans la même liste HA : sans « recette: » dans la description, c’est un produit. On tape le nom, des pastilles proposent ceux des recettes ; chaque produit indique les recettes qui l’emploient.**
  Pourquoi : les utiliser dans de futures recettes. Les courses les décochent (« au congélateur », même règle du nom exact que « Chez moi ») et « Remplir la semaine » préfère les recettes qui les emploient. Pas de quantité : « Sorti » quand il n’y en a plus. <!-- 2026-12-23 : « pouvoir rajouter des produits bruts : viande saucisse, legumes congelées etc qui pourront servir dans mes futures recettes » -->

## Fiche recette

- **Les étiquettes (saison, cuisine, type de plat, personnes) sont en haut de la fiche, de gauche à droite sur une seule ligne, en listes déroulantes du même format que la page Recettes, à cocher.**
  Pourquoi : même geste partout ; chaque choix est enregistré aussitôt, sans fenêtre ni bouton « Enregistrer ». Plusieurs choix dans une liste s'écrivent en compte (« 2 saisons »). Le titre tient sur 2 lignes au plus ; les tags libres et l'origine (« Reel Instagram ») sont en gris juste en dessous.
- **Sur la fiche, les listes d'étiquettes n'écrivent pas leur nom : l'émoji et la valeur suffisent** (le nom reste pour les lecteurs d'écran).
  Pourquoi : gagner de la place.
- **La fiche s'ouvre sur les parts de la recette (« recette pour X »), pas sur le nombre de convives.**
  Pourquoi : les quantités affichées sont celles écrites par la recette ; − et + les adaptent.
  Le planning et les courses suivent aussi ces parts, même au-dessus des 3 convives : les restes servent aux autres jours.
- **Sous le texte gris, une ligne de boutons « Notes, Courses, Planning, Congeler » (34 px de haut). « Notes » ouvre une fenêtre avec un champ libre, enregistré tout seul (en quittant le champ ou en fermant).**
  Pourquoi : garder un mémo par recette (« cuire 5 min de moins ») pour la prochaine fois, sans bouton « Enregistrer ». Sous le champ, le commentaire écrit à l'extraction (`notes`) est en gris, non modifiable ; la note perso est dans `memo`. Un point de couleur sur le bouton signale une note perso seulement. <!-- 2026-12-22 : « une partie grisé non modifiable en bas […] le commentaire a l'extraction ne compte pas » --> <!-- 2026-12-22 : « ajouter un bouton "notes" pour des memos et notes sur une recette qui s'enregistre » -->
- **Pas de corbeille sur la fiche : un appui long sur une recette de la liste propose « Supprimer la recette », avec « Annuler » pendant 5 s.**
  Pourquoi : la recette n'est effacée du module (photo et vidéo comprises) qu'à la fin des 5 s ; avant, rien n'est perdu.

- **Les ingrédients restent sur 2 colonnes et défilent au doigt ; « Commencer à cuisiner » est un grand bouton sur toute la largeur, tout en bas.**
  <!-- 2026-12-23 : « les tags en haut […] tiennent sur 1 ligne […] le gros titre tient sur 2 lignes maximum […] créer une nouvelle ligne pour les boutons […] grand bouton large tout en bas » -->
- **Vidéo : doigt maintenu sur une bande étroite au bord droit = avance ×1,5, au bord gauche = retour ×1,5 ; relâché, la lecture reprend comme avant.**
  <!-- 2026-12-23 : « comme pour les réseaux sociaux » -->

## Libellés

- **Chaque filtre a un visuel et un libellé précis (« Type de plat », pas « Type »).**
  Pourquoi : visibilité.
  <!-- 2026-12-17 : « illustrer par des visuels […] (autre nom mieux parlant existant ?) » -->
