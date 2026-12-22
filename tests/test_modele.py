import pytest
import voluptuous as vol

import modele

MINIMALE = {"nom": " Pâtes ", "ingredients": ["pâtes"], "etapes": ["Cuire."]}


def test_recette_minimale():
    r = modele.valider(MINIMALE)
    assert r["nom"] == "Pâtes"
    assert r["ingredients"] == [{"texte": "pâtes", "court": "pâtes"}]
    assert r["tags"] == [] and r["saisons"] == []


def test_ingredient_avec_nom_court():
    r = modele.valider({**MINIMALE, "ingredients": [{"texte": "600 g de carottes", "court": "carottes"}]})
    assert r["ingredients"][0]["court"] == "carottes"


@pytest.mark.parametrize(
    "modif",
    [
        {"saisons": ["mousson"]},
        {"etapes": ["  "]},
        {"ingredients": ["x"] * 61},
        {"nom": "x" * 121},
        {"source": "ftp://exemple.fr"},
        {"parts": 0},
        {"inconnu": 1},
    ],
)
def test_refus(modif):
    with pytest.raises(vol.Invalid):
        modele.valider({**MINIMALE, **modif})


def test_saisons_sans_doublon():
    assert modele.valider({**MINIMALE, "saisons": ["hiver", "hiver", "automne"]})["saisons"] == ["hiver", "automne"]


def test_cles():
    assert set(modele.CLES) >= {"nom", "ingredients", "etapes", "saisons", "notes"}


def test_fusion_retire_un_champ_a_none():
    actuelle = {**modele.valider({**MINIMALE, "source": "https://a.fr", "notes": "x", "memo": "à moi"}), "id": "abc", "photo": "/local/recettes/x.webp"}
    r = modele.fusionner(actuelle, {"source": None, "nom": "Pâtes au pesto"})
    assert "source" not in r and r["notes"] == "x" and r["memo"] == "à moi" and r["nom"] == "Pâtes au pesto"
    assert "id" not in r and "photo" not in r  # champs du module gérés à part


def test_fusion_champ_obligatoire_a_none_refuse():
    with pytest.raises(vol.Invalid):
        modele.fusionner(modele.valider(MINIMALE), {"nom": None})


def test_cuisine_emoji_et_etapes_des_ingredients():
    r = modele.valider({**MINIMALE, "cuisine": " Italienne ", "etapes": ["A.", "B."],
                        "ingredients": [{"texte": "2 carottes", "court": "carottes", "emoji": "🥕", "etapes": [2, 1, 2]}, "sel"]})
    assert r["cuisine"] == ["Italienne"]  # une cuisine seule devient une liste
    assert r["ingredients"][0]["emoji"] == "🥕" and r["ingredients"][0]["etapes"] == [1, 2]
    assert "emoji" not in r["ingredients"][1] and "etapes" not in r["ingredients"][1]  # facultatifs


@pytest.mark.parametrize(
    "ingredient",
    [{"texte": "x", "etapes": [2]}, {"texte": "x", "etapes": [0]}, {"texte": "x", "emoji": ""}, {"texte": "x", "emoji": "a" * 17}],
)
def test_ingredient_refus(ingredient):
    with pytest.raises(vol.Invalid):
        modele.valider({**MINIMALE, "ingredients": [ingredient]})  # 1 seule étape : « 2 » n'existe pas


def test_fusion_raccourcir_les_etapes_revalide_les_ingredients():
    actuelle = modele.valider({**MINIMALE, "etapes": ["A.", "B."], "ingredients": [{"texte": "x", "etapes": [2]}]})
    with pytest.raises(vol.Invalid):
        modele.fusionner(actuelle, {"etapes": ["A."]})


@pytest.mark.parametrize("etapes", [[1.9], ["1"], [True]])
def test_etapes_entiers_stricts(etapes):
    with pytest.raises(vol.Invalid):
        modele.valider({**MINIMALE, "ingredients": [{"texte": "x", "etapes": etapes}]})


def test_emoji_pas_du_texte():
    with pytest.raises(vol.Invalid):
        modele.valider({**MINIMALE, "ingredients": [{"texte": "x", "emoji": "carottes"}]})
    for ok in ("🥕", "🌶️", "👨‍🍳"):  # variante d'affichage et séquence avec liaison
        assert modele.valider({**MINIMALE, "ingredients": [{"texte": "x", "emoji": ok}]})["ingredients"][0]["emoji"] == ok


def test_message_etape_inexistante_dit_combien():
    with pytest.raises(vol.Invalid, match=r"étape 3 citée.*1 étape"):
        modele.valider({**MINIMALE, "ingredients": [{"texte": "x", "etapes": [3]}]})


def test_profil_et_effort_valeurs_fermees_et_facultatives():
    r = modele.valider({**MINIMALE, "profil": "leger", "effort": "long"})
    assert (r["profil"], r["effort"]) == ("leger", "long")
    assert "profil" not in modele.valider(MINIMALE) and "effort" not in modele.valider(MINIMALE)
    assert "effort" not in modele.fusionner(r, {"effort": None})  # null retire le champ
    for champ in ("profil", "effort"):
        with pytest.raises(vol.Invalid):
            modele.valider({**MINIMALE, champ: "autre"})


def test_plusieurs_cuisines():
    assert modele.valider({**MINIMALE, "cuisine": [" Italienne ", "Française", "Italienne"]})["cuisine"] == ["Italienne", "Française"]
    with pytest.raises(vol.Invalid):
        modele.valider({**MINIMALE, "cuisine": []})
