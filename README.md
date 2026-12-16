# Recettes pour Home Assistant

Base de recettes de cuisine stockée dans Home Assistant, avec photos. Pensée pour un dashboard de cuisine sur tablette (la carte arrive dans une version suivante).

## Installation

1. **Paramètres > Marketplace > Ajouter depuis un lien**, puis `https://github.com/tomiopp/ha-recettes`. Télécharger.
2. Redémarrer Home Assistant si le Marketplace le demande.
3. **Paramètres > Appareils et services > Ajouter une intégration > Recettes**.

## Données

- Recettes : `/config/.storage/recettes` (inclus dans les sauvegardes Home Assistant).
- Photos : `/config/www/recettes/`, réduites à 1 200 px (WebP, sinon JPEG).

> ⚠️ **Les photos sont publiques.** Tout ce qui est dans `/config/www` est servi sous `/local/` **sans connexion**. Les noms de fichier sont aléatoires, mais n'y mettez rien de privé.

## Actions

| Action | Rôle | Réponse |
|---|---|---|
| `recettes.ajouter` | Enregistre une recette (+ photo si `photo_url`) | `{id}` (+ `avertissement` si la photo a échoué : la recette est enregistrée quand même) |
| `recettes.modifier` | Change les champs donnés (`photo_url` remplace la photo, `supprimer_photo: true` la retire) | `{id}` (+ `avertissement`) |
| `recettes.supprimer` | Supprime la recette et sa photo | — |
| `recettes.lister` | Toutes les recettes, triées par nom | `{recettes: [...]}` |

Champs d'une recette : `nom`, `ingredients` et `etapes` (obligatoires) ; `source`, `parts`, `preparation_min`, `cuisson_min`, `tags`, `saisons` (`hiver`, `printemps`, `ete`, `automne` ; vide = toute l'année), `notes`.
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

Photos : adresses http(s) publiques seulement (les adresses du réseau local sont refusées), 10 Mo et 40 mégapixels au plus.

## Tests

```sh
pip install -r requirements_test.txt
pytest tests
```
