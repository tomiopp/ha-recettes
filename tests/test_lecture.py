import json

import lecture as L
import modele


def page(ld, type_attr="application/ld+json"):
    return f'<html><script type="{type_attr}">{json.dumps(ld)}</script></html>'


RECETTE = {
    "@type": "Recipe", "name": " Bœuf  carottes ", "recipeYield": ["4", "4 personnes"], "prepTime": "PT20M", "cookTime": "PT1H30M",
    "image": [{"@type": "ImageObject", "url": "/img/a.jpg"}],
    "recipeIngredient": ["600 g de carottes", "2 gousses d'ail", "120 à 150 g de fèves", "sel", "1 boîte de tomates pelées (400 g)"],
    "recipeInstructions": [{"@type": "HowToStep", "text": "Couper."}, {"@type": "HowToSection", "itemListElement": [{"@type": "HowToStep", "text": "Cuire <b>1 h</b>."}]}],
}


def test_lit_une_recette_dans_un_graph_et_passe_la_validation_du_module():
    r = L.lire(page({"@graph": [{"@type": "WebSite"}, RECETTE]}), "https://exemple.fr/recette/boeuf")
    assert (r["nom"], r["parts"], r["preparation_min"], r["cuisson_min"]) == ("Bœuf carottes", 4, 20, 90)
    assert r["photo_url"] == "https://exemple.fr/img/a.jpg" and r["etapes"] == ["Couper.", "Cuire 1 h."]
    assert [i["court"] for i in r["ingredients"]] == ["carottes", "ail", "fèves", "sel", "tomates pelées"]
    reste = {k: v for k, v in r.items() if k != "photo_url"}
    assert modele.valider(reste)["nom"] == "Bœuf carottes"


def test_type_encode_en_entites_liste_de_blocs_et_pages_sans_recette():
    p = page([RECETTE], "application&#x2F;ld&#x2B;json")
    assert L.lire(p, "https://exemple.fr/")["nom"] == "Bœuf carottes"
    assert L.lire("<html>rien</html>", "https://exemple.fr/") is None
    assert L.lire('<script type="application/ld+json">{pas du json</script>', "https://exemple.fr/") is None
    sans_etapes = {**RECETTE, "recipeInstructions": []}
    assert L.lire(page(sans_etapes), "https://exemple.fr/") is None


def test_instructions_en_texte_duree_et_parts_bizarres():
    r = L.lire(page({**RECETTE, "recipeInstructions": "Couper.\nCuire.", "recipeYield": "pour 6", "cookTime": "P0DT45M", "prepTime": "n'importe quoi", "image": "pas une image"}), "https://exemple.fr/")
    assert r["etapes"] == ["Couper.", "Cuire."] and r["parts"] == 6 and r["cuisson_min"] == 45
    assert "preparation_min" not in r and "photo_url" not in r
