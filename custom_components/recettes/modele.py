"""Modèle d'une recette : validation et normalisation (sans dépendance à Home Assistant)."""

from __future__ import annotations

import re

import voluptuous as vol

SAISONS = ("hiver", "printemps", "ete", "automne")

TEXTE = vol.All(str, vol.Strip, vol.Length(min=1, max=2000))
NOM = vol.All(str, vol.Strip, vol.Length(min=1, max=120))


def url(valeur: str) -> str:
    """Adresse http(s) sans espace."""
    valeur = str(valeur).strip()
    if not re.fullmatch(r"https?://\S+", valeur):
        raise vol.Invalid("adresse http(s) attendue")
    return valeur


def _ingredient(valeur):
    """Une ligne simple devient {texte, court} ; court = texte par défaut."""
    if isinstance(valeur, str):
        valeur = {"texte": valeur}
    if not isinstance(valeur, dict):
        raise vol.Invalid("ingrédient : texte ou {texte, court} attendu")
    ing = vol.Schema(
        {
            vol.Required("texte"): TEXTE,
            vol.Optional("court"): NOM,
            # Facultatifs : pastille devant l'ingrédient, et numéros (à partir de 1) des étapes où il sert.
            vol.Optional("emoji"): vol.All(str, vol.Strip, vol.Length(min=1, max=16)),
            vol.Optional("etapes"): vol.All([vol.All(vol.Coerce(int), vol.Range(min=1, max=40))], lambda n: sorted(set(n))),
        }
    )(valeur)
    ing.setdefault("court", ing["texte"])
    return ing


def _sans_doublon(liste: list) -> list:
    return list(dict.fromkeys(liste))


ENTIER_POSITIF = vol.All(vol.Coerce(int), vol.Range(min=1))
ENTIER = vol.All(vol.Coerce(int), vol.Range(min=0))

RECETTE = vol.Schema(
    {
        vol.Required("nom"): NOM,
        vol.Required("ingredients"): vol.All([_ingredient], vol.Length(min=1, max=60)),
        vol.Required("etapes"): vol.All([TEXTE], vol.Length(min=1, max=40)),
        vol.Optional("source"): url,
        vol.Optional("parts"): ENTIER_POSITIF,
        vol.Optional("preparation_min"): ENTIER,
        vol.Optional("cuisson_min"): ENTIER,
        vol.Optional("tags", default=list): vol.All([NOM], _sans_doublon),
        # Liste vide = toute l'année.
        vol.Optional("saisons", default=list): vol.All([vol.In(SAISONS)], _sans_doublon),
        vol.Optional("cuisine"): vol.All(str, vol.Strip, vol.Length(min=1, max=40)),
        vol.Optional("notes"): TEXTE,
    }
)

# Champs fournis par l'utilisateur (le module ajoute id, photo, cree_le, modifie_le).
CLES = tuple(str(cle) for cle in RECETTE.schema)


def valider(donnees: dict) -> dict:
    """Valide une recette complète ; lève vol.Invalid en cas d'erreur."""
    recette = RECETTE(donnees)
    for ing in recette["ingredients"]:
        if any(n > len(recette["etapes"]) for n in ing.get("etapes", [])):
            raise vol.Invalid(f"ingrédient « {ing['court']} » : numéro d'étape inexistant")
    return recette


def fusionner(actuelle: dict, changements: dict) -> dict:
    """Recette actuelle + champs changés ; un champ à None est retiré ; le résultat est revalidé."""
    fusion = {**{k: actuelle[k] for k in CLES if k in actuelle}, **changements}
    return valider({k: v for k, v in fusion.items() if v is not None})
