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
    actuelle = {**modele.valider({**MINIMALE, "source": "https://a.fr", "notes": "x"}), "id": "abc", "photo": "/local/recettes/x.webp"}
    r = modele.fusionner(actuelle, {"source": None, "nom": "Pâtes au pesto"})
    assert "source" not in r and r["notes"] == "x" and r["nom"] == "Pâtes au pesto"
    assert "id" not in r and "photo" not in r  # champs du module gérés à part


def test_fusion_champ_obligatoire_a_none_refuse():
    with pytest.raises(vol.Invalid):
        modele.fusionner(modele.valider(MINIMALE), {"nom": None})
