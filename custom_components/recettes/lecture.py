"""Lecture d'une recette publiée sur un site (JSON-LD schema.org/Recipe), sans Home Assistant.

Le repérage des blocs JSON-LD est adapté de `parseJsonLd` de Bonap (MIT, Copyright (c) 2025 Aymeric Le Feyer) : voir NOTICE-bonap.md.
"""

from __future__ import annotations

import html
import json
import re
from urllib.parse import urljoin

# Balises <script type="application/ld+json">, y compris le type encodé en entités HTML (Marmiton).
_BLOC = re.compile(
    r"""<script[^>]*type\s*=\s*["']?\s*(?:application/ld\+json|application&#x2F;ld&#x2B;json)\s*["']?[^>]*>(.*?)</script>""",
    re.I | re.S,
)
_NOMBRE = r"(?:\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?|[½¼¾])"
_UNITES = (r"kg|g|mg|dl|cl|ml|l|c\.?\s*à\s*(?:s|c|soupe|café)\.?|cuill?[eè]res?\s+à\s+(?:soupe|café)|pincées?|gousses?|tranches?|"
           r"brins?|bottes?|boîtes?|sachets?|verres?|tasses?|bouquets?|feuilles?|morceaux?|noix")
_DEBUT = re.compile(rf"^(?:{_NOMBRE}(?:\s*(?:à|-|–)\s*{_NOMBRE})?)?\s*(?:(?:{_UNITES})\b\.?)?\s*(?:(?:de|d'|d’|du|des)\s*)?", re.I)
_DUREE = re.compile(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?")


def _texte(valeur) -> str:
    return re.sub(r"\s+([.,])", r"\1", " ".join(html.unescape(re.sub(r"<[^>]+>", " ", str(valeur or ""))).split()))


def court(texte: str) -> str:
    """Nom d'article pour les courses : « 2 gousses d'ail » → « ail » ; sans quantité reconnue, la ligne entière."""
    reste = re.split(r"[,(]", _DEBUT.sub("", texte, count=1))[0].strip()
    return (reste or texte)[:60]


def blocs(page: str) -> list[dict]:
    """Tous les objets JSON-LD de la page, @graph déplié."""
    objets = []
    for contenu in _BLOC.findall(page):
        try:
            donnees = json.loads(contenu.strip())
        except ValueError:
            continue
        for x in donnees if isinstance(donnees, list) else [donnees]:
            if isinstance(x, dict):
                objets.extend(x["@graph"] if isinstance(x.get("@graph"), list) else [x])
    return [x for x in objets if isinstance(x, dict)]


def _etapes(valeur) -> list[str]:
    if isinstance(valeur, str):
        return [t for t in map(_texte, re.split(r"\n+", valeur)) if t]
    if isinstance(valeur, dict):
        return _etapes(valeur["itemListElement"]) if "itemListElement" in valeur else _etapes(valeur.get("text") or valeur.get("name"))
    if isinstance(valeur, list):
        return [e for x in valeur for e in _etapes(x)]
    return []


def _minutes(valeur) -> int | None:
    m = _DUREE.fullmatch(str(valeur or "").strip())
    return ((int(m[1] or 0) * 24 + int(m[2] or 0)) * 60 + int(m[3] or 0)) or None if m else None


def _parts(valeur) -> int | None:
    m = re.search(r"\d+", str(valeur[0] if isinstance(valeur, list) and valeur else valeur or ""))
    return int(m[0]) if m and 1 <= int(m[0]) <= 50 else None


def _image(valeur, base: str) -> str | None:
    if isinstance(valeur, list):
        valeur = valeur[0] if valeur else None
    if isinstance(valeur, dict):
        valeur = valeur.get("url") or valeur.get("contentUrl")
    adresse = urljoin(base, valeur) if isinstance(valeur, str) and valeur.strip() else ""
    return adresse if re.fullmatch(r"https?://\S+", adresse) else None


def lire(page: str, adresse: str) -> dict | None:
    """Première recette complète (nom, ingrédients, étapes) de la page, au format du module ; None sinon."""
    for x in blocs(page):
        types = x.get("@type")
        if "Recipe" not in (types if isinstance(types, list) else [types]):
            continue
        ingredients = [t for t in (_texte(i) for i in x.get("recipeIngredient") or []) if t]
        etapes, nom = _etapes(x.get("recipeInstructions")), _texte(x.get("name"))
        if not (nom and ingredients and etapes):
            continue
        recette = {
            "nom": nom[:120], "source": adresse,
            "ingredients": [{"texte": t[:2000], "court": court(t)} for t in ingredients[:60]],
            "etapes": [e[:2000] for e in etapes[:40]],
        }
        for cle, valeur in (("parts", _parts(x.get("recipeYield"))), ("preparation_min", _minutes(x.get("prepTime"))),
                            ("cuisson_min", _minutes(x.get("cookTime"))), ("photo_url", _image(x.get("image"), adresse))):
            if valeur:
                recette[cle] = valeur
        return recette
    return None
