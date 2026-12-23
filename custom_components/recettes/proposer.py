"""Repas de la semaine : ce qu'on envoie à l'IA et la vérification de sa réponse (sans Home Assistant)."""

from __future__ import annotations

import re
from datetime import date, datetime, timedelta

CRENEAUX = ("midi", "soir")
ENVIES = ("rapide", "facile", "leger", "reconfortant")
HISTORIQUE_JOURS = 56
IDEES_MAX = 2
RESTES_JOURS = 3
# étiquettes des plats bons en restes (viande grillée ou poêlée : non) ; une recette sans l'une d'elles n'en a pas
BONS_RESTES = ("mijoté", "mijote", "gratin", "curry", "soupe", "ragoût", "ragout", "pâtes", "pates")
HORS_REPAS = ("dessert", "petit-déjeuner", "entrée", "entree", "sauce", "accompagnement")  # étiquettes jamais proposées au déjeuner ni au dîner
CUISSON_SEMAINE_MAX = 60  # minutes, du lundi au vendredi
JOURS = ("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")
CATEGORIES_SAISON = ("hiver", "printemps", "ete", "automne")
MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre")
TYPES = ("petit-déjeuner", "entrée", "plat", "pizza & tarte", "viande", "poisson", "soupe", "grande salade", "accompagnement", "sauce", "dessert")
# seules ces étiquettes partent à l'IA : les autres (prénoms de la famille…) ne sortent pas de la maison
ETIQUETTES = ("rapide", "léger", "four", "mijoté", "gratin", "curry", "ragoût", "pâtes", "familial", "batch cooking",
              "bistrot", "week-end", "fêtes", "végétarien", "asiatique", "italien", "oriental")
AVEC_ACC = ("viande", "poisson", "soupe", "pizza & tarte")  # types servis avec un ou deux accompagnements
ACC_SIMPLES = ("Riz", "Grains", "Pommes de terre", "Pâtes", "Semoule", "Pain", "Légumes verts", "Salade")
ACC_SOUPE = ("Pain", "Tartines", "Fromage", "Œuf")
FICHIER_MAX = 6000  # caractères lus d'un fichier de contexte : au-delà la demande à l'IA enfle sans profit

# Structure imposée à ai_task.generate_data.
_TEXTE = {"selector": {"text": {}}}
STRUCTURE = {
    "repas": {
        "required": True,
        "selector": {"object": {"multiple": True, "fields": {
            "jour": {**_TEXTE, "required": True},
            "creneau": {"required": True, "selector": {"select": {"options": list(CRENEAUX)}}},
            "type": {"required": True, "selector": {"select": {"options": ["recette", "restes", "idee"]}}},
            "recette": {**_TEXTE, "required": True},  # facultatif, Gemini l'oublie et le repas est perdu
            "titre": _TEXTE,
            "nature": {"required": True, "selector": {"select": {"options": ["plat", "entree", "dessert", "petit-dejeuner", "autre"]}}},
            "raison": {**_TEXTE, "required": True},
            "alternatives": {"required": True, "selector": {"text": {"multiple": True}}},
            "accompagnements": {"required": True, "selector": {"text": {"multiple": True}}},
        }}},
    }
}


def saison(jour: date) -> str:
    return CATEGORIES_SAISON[jour.month % 12 // 3]  # à la française : déc.-fév. = hiver


def sans_commentaires(texte: str) -> str:
    return re.sub(r"<!--.*?-->\n?", "", texte or "", flags=re.S).strip()[:FICHIER_MAX]


def produits_du_mois(texte: str, jour: date) -> str:
    """La section « ## Mois » du fichier des saisons."""
    for section in re.split(r"(?m)^##[ \t]+", texte or "")[1:]:
        titre, _, corps = section.partition("\n")
        if titre.strip().casefold() == MOIS[jour.month - 1]:
            return sans_commentaires(corps)
    return ""


def type_de(recette: dict) -> str:
    tags = {t.casefold() for t in recette.get("tags") or []}
    return next((t for t in TYPES if t in tags), "?")


def _etiquettes(recette: dict) -> str:
    tags = {t.casefold() for t in recette.get("tags") or []}
    type_ = type_de(recette)
    return f"{type_} | {', '.join(t for t in ETIQUETTES if t in tags) or '-'}"


def bon_en_restes(recette: dict) -> bool:
    return any(t.casefold() in BONS_RESTES for t in recette.get("tags") or [])


def mijote(recette: dict) -> bool:
    return (recette.get("cuisson_min") or 0) > CUISSON_SEMAINE_MAX


def pour_un_repas(recettes: list[dict]) -> list[dict]:
    return [r for r in recettes if not any(t.casefold() in HORS_REPAS for t in r.get("tags") or [])]


def repas_du_calendrier(evenements: list[dict], fuseau=None) -> list[dict]:
    """Même lecture que la carte : avant 16 h = midi ; les journées entières ne sont pas des repas."""
    repas = []
    for e in evenements:
        if "T" not in (debut := str(e.get("start", ""))) or re.match(r"acc\b", e.get("description") or ""):  # un accompagnement n'est pas un repas
            continue
        quand = datetime.fromisoformat(debut)
        if fuseau and quand.tzinfo:
            quand = quand.astimezone(fuseau)  # certains calendriers rendent un autre décalage
        lien = re.search(r"(recette|restes):([0-9a-f]+)", e.get("description") or "")
        repas.append({
            "jour": quand.date(), "creneau": "midi" if quand.hour < 16 else "soir",
            "type": lien[1] if lien else "libre", "id": lien[2] if lien else None,
        })
    return repas


def creneaux_libres(repas: list[dict], lundi: date, maintenant: datetime) -> list[tuple[date, str]]:
    pris = {(r["jour"], r["creneau"]) for r in repas}
    jours = (lundi + timedelta(days=n) for n in range(7))
    return [
        (j, c) for j in jours for c in CRENEAUX
        if (j, c) not in pris and j >= maintenant.date()
        and not (j == maintenant.date() and c == "midi" and maintenant.hour >= 14)
    ]


def sans_exclues(recettes: list[dict], memoire: list[str]) -> list[dict]:
    """Une ligne « Ne plus proposer « Nom » » écarte la recette pour de bon, sans compter sur l'IA."""
    exclues = {m[1].casefold() for ligne in memoire if (m := re.match(r'\s*ne plus proposer\s*[«"]\s*(.+?)\s*[»"]', ligne, re.I))}
    return [r for r in recettes if r["nom"].casefold() not in exclues]


def trier_congelateur(articles: list[dict]) -> tuple[dict[str, str], list[str]]:
    """Les repas cuisinés (identifiant de recette -> article) et les produits bruts ajoutés à la main."""
    plats, bruts = {}, []
    for a in articles:
        if m := re.search(r"recette:([0-9a-f]+)", a.get("description") or ""):
            plats[m[1]] = a["uid"]
        else:
            bruts.append(a["summary"])
    return plats, bruts


def consigne(recettes: list[dict], repas: list[dict], libres, lundi: date, aujourdhui: date,
             convives: int, envies: list[str], texte: str, contexte: str = "", saisons: str = "", congeles: dict | None = None,
             memoire: list[str] | None = None, bruts: list[str] | None = None) -> str:
    derniere = {}
    for r in repas:
        if r["id"] and r["jour"] < aujourdhui:
            derniere[r["id"]] = max(r["jour"], derniere.get(r["id"], r["jour"]))
    lignes = []
    for r in pour_un_repas(recettes):
        total = (r.get("preparation_min") or 0) + (r.get("cuisson_min") or 0)
        lignes.append(" | ".join([
            r["id"], r["nom"], _etiquettes(r), "/".join([r["cuisine"]] if isinstance(r.get("cuisine"), str) else r.get("cuisine") or ["?"]), r.get("profil", "?"), r.get("effort", "?"),
            f"{total} min" if total else "?", "/".join(r.get("saisons") or ["toute l'année"]),
            f"cuisinée il y a {(aujourdhui - derniere[r['id']]).days} j" if r["id"] in derniere else "pas faite depuis longtemps",
            ", ".join(i["court"] for i in r["ingredients"][:8]),
        ]) + (" | WEEK-END SEULEMENT" if mijote(r) else "") + (" | BON EN RESTES" if bon_en_restes(r) else ""))
    semaine = [f"{r['jour']} {r['creneau']} : {r['type']} {r['id'] or ''}".strip()
               for r in repas if lundi - timedelta(days=RESTES_JOURS) <= r["jour"] < lundi + timedelta(days=7)]
    contexte = sans_commentaires(contexte)
    produits = produits_du_mois(saisons, lundi)
    return "\n".join([
        "Tu composes les repas d'une famille. Remplis chaque créneau libre (recette, restes ou idée, jamais vide), en français.",
        f"Convives : {convives}. Saison : {saison(lundi)}.",
        "Règles :",
        "- Privilégie les recettes de la liste, de saison, pas faites depuis longtemps ; jamais deux fois la même.",
        "- Alterne léger et réconfortant. Midi : restes ou plat rapide et léger. Soir : plat principal.",
        f"- Cuisiner une fois, manger deux fois : un créneau « restes » reprend une recette des {RESTES_JOURS} jours précédents ; "
        "elle sera cuisinée en double. Restes seulement d'une recette marquée BON EN RESTES (plat mijoté, gratin, curry, soupe, pâtes) : "
        "jamais de viande grillée ou poêlée (steak, poulet poêlé…).",
        "- Varie : pas deux jours de suite le même genre de plat (pâtes, gratin, soupe…).",
        f"- Du lundi au vendredi, pas de recette à plus de {CUISSON_SEMAINE_MAX} min de cuisson (marquée WEEK-END SEULEMENT) ; "
        "ses restes restent possibles.",
        *([f"- Identifiants interdits en recette du lundi au vendredi : {', '.join(longues)}."] if (longues := [r["id"] for r in pour_un_repas(recettes) if mijote(r)]) else []),
        "- Uniquement des plats principaux : jamais de dessert, d'entrée, de petit-déjeuner ni de boisson, même en idée. "
        "« nature » = ce que c'est vraiment (plat, entree, dessert, petit-dejeuner, autre).",
        f"- Au plus {IDEES_MAX} idées hors liste (type « idee », avec un titre court, nature « plat »).",
        "- Pour recette et restes, « recette » = l'identifiant exact, obligatoire (vide seulement pour une idée). « raison » : une phrase courte. "
        "« alternatives » : 2 autres identifiants de la liste.",
        "- jour au format AAAA-MM-JJ.",
        *([f"- Préfère les recettes dont les légumes, fruits ou produits de la mer sont de saison en {MOIS[lundi.month - 1]} "
           "(liste ci-dessous) ; c'est une préférence, jamais une interdiction. Quand c'est le cas, dis-le dans « raison ».",
           "Produits de saison :", produits] if produits else []),
        *(["Contexte de la famille :", contexte] if contexte else []),
        *(["Mémoire de la famille (à respecter) :", "\n".join(f"- {x}" for x in memoire)[:FICHIER_MAX]] if memoire else []),
        "- « accompagnements » : pour un plat de type viande, poisson ou pizza & tarte, un (deux au plus) parmi les identifiants ou les noms ci-dessous ; "
        f"pour une soupe, un parmi : {', '.join(ACC_SOUPE)}. Liste vide pour tout le reste. Cuisine 974 : Riz et Grains.",
        "Accompagnements : " + "; ".join([f"{r['id']} {r['nom']}" for r in recettes if type_de(r) == "accompagnement"] + list(ACC_SIMPLES)),
        *(["Au congélateur, à proposer pour un soir chargé (type « recette », avec l'identifiant) : " + ", ".join(congeles)] if congeles else []),
        *(["Produits bruts au congélateur, déjà achetés : " + ", ".join(bruts)[:FICHIER_MAX]
           + ". Préfère les recettes qui les emploient, et dis-le dans « raison »."] if bruts else []),
        f"Envies : {', '.join(envies) or 'aucune'}. Demande : {texte or 'aucune'}",
        "Créneaux libres : " + ", ".join(f"{j} {c} ({JOURS[j.weekday()]})" for j, c in libres),
        "Déjà prévu : " + ("; ".join(semaine) or "rien"),
        "Recettes (identifiant | nom | type | étiquettes | cuisine | profil | effort | temps | saisons | historique | ingrédients) :",
        *lignes,
    ])


def _rang(moment):
    return moment[0], CRENEAUX.index(moment[1])


def accompagnements(choix, recette: dict, recettes: list[dict]) -> list[dict]:
    """Deux au plus, pris parmi les recettes « accompagnement » et les noms simples ; rien pour un plat complet."""
    genre = type_de(recette)
    if genre not in AVEC_ACC or not isinstance(choix, list):
        return []
    permis = {n.casefold(): {"titre": n} for n in (ACC_SOUPE if genre == "soupe" else ACC_SIMPLES)}
    if genre != "soupe":
        permis.update({r["id"]: {"id": r["id"], "titre": r["nom"]} for r in recettes if type_de(r) == "accompagnement"})
    retenus = dict.fromkeys(k for c in choix if (k := str(c).strip().casefold()) in permis)
    return [permis[k] for k in retenus][:2]


def valider(reponse, recettes: list[dict], repas: list[dict], libres, lundi: date, convives: int,
            congeles: dict | None = None) -> list[dict]:
    """Ne garde que ce qui peut être posé tel quel ; tout le reste est écarté."""
    if not isinstance(reponse, dict) or not isinstance(reponse.get("repas"), list):
        return []
    index = {r["id"]: r for r in pour_un_repas(recettes)}
    libres = set(libres)
    congeles = dict(congeles or {})  # identifiant de recette -> article de la liste du congélateur
    semaine = {r["id"] for r in repas if r["type"] == "recette" and lundi <= r["jour"] < lundi + timedelta(days=7)}
    cuisines = [(r["jour"], r["creneau"], r["id"]) for r in repas if r["type"] == "recette"]
    restes_pris = [(r["jour"], r["creneau"], r["id"]) for r in repas if r["type"] == "restes"]
    retenus, pris, idees = [], set(), 0
    titres = {index[i]["nom"].casefold() for i in semaine if i in index}  # une idée ne double pas un plat déjà là

    def moment(x):
        try:
            return date.fromisoformat(str(x.get("jour"))), str(x.get("creneau"))
        except (ValueError, AttributeError):
            return None

    lignes = [(m, n, x) for n, x in enumerate(reponse["repas"]) if isinstance(x, dict) and (m := moment(x)) in libres]
    lignes.sort(key=lambda t: (_rang(t[0]), t[1]))  # dans l'ordre : la source avant ses restes
    def poser(jour, creneau, x) -> bool:
        nonlocal idees
        genre, rid = x.get("type"), str(x.get("recette") or "")
        ligne = {"jour": jour.isoformat(), "creneau": creneau, "type": genre}
        if genre == "recette" and rid in congeles and rid in index and rid not in semaine:  # déjà cuit : ni durée ni restes
            semaine.add(rid)
            ligne.update(id=rid, titre=index[rid]["nom"], congele=congeles.pop(rid))
        elif genre == "recette" and rid in index and rid not in semaine and not (jour.weekday() < 5 and mijote(index[rid])):
            semaine.add(rid)
            cuisines.append((jour, creneau, rid))
            ligne.update(id=rid, titre=index[rid]["nom"], parts=convives)
        elif genre == "restes" and rid in index and bon_en_restes(index[rid]):
            avant = [(j, c) for j, c, i in cuisines if i == rid and 0 <= (jour - j).days <= RESTES_JOURS
                     and (j < jour or (c == "midi" and creneau == "soir"))]
            if not avant:
                return False
            source = max(avant, key=_rang)
            if any(i == rid and _rang((j, c)) > _rang(source) for j, c, i in restes_pris):
                return False  # cette cuisson a déjà ses restes
            restes_pris.append((jour, creneau, rid))
            ligne.update(id=rid, titre=f"Restes de {index[rid]['nom']}")
            if any(p["jour"] == source[0].isoformat() and p["creneau"] == source[1] for p in retenus):
                ligne["source"] = f"{source[0]} {source[1]}"  # la carte retire les restes si la source est changée
        elif genre == "idee" and idees < IDEES_MAX and x.get("nature") == "plat":  # l'IA déclare ce qu'elle propose
            titre = " ".join(str(x.get("titre") or "").split())[:80]
            if not titre or titre.casefold() in titres:
                return False
            titres.add(titre.casefold())
            idees += 1
            ligne["titre"] = titre
        else:
            return False
        if rid in index and genre != "idee":
            ligne["accompagnements"] = accompagnements(x.get("accompagnements"), index[rid], recettes)
        ligne["raison"] = " ".join(str(x.get("raison") or "").split())[:160]
        alternatives = x.get("alternatives")
        ligne["alternatives"] = alternatives if isinstance(alternatives, list) else []
        pris.add((jour, creneau))
        retenus.append(ligne)
        return True

    for (jour, creneau), _, x in lignes:
        if (jour, creneau) in pris or poser(jour, creneau, x):
            continue
        # Écartée (trop longue en semaine, déjà prise, restes sans plat…) : la première alternative qui respecte les règles.
        autres = x.get("alternatives")
        any(poser(jour, creneau, {"type": "recette", "recette": a, "alternatives": autres}) for a in (autres if isinstance(autres, list) else []))
    for ligne in retenus:  # une cuisson qui a ses restes est faite en double
        if "source" in ligne:
            for source in retenus:
                if f"{source['jour']} {source['creneau']}" == ligne["source"]:
                    source["parts"] = 2 * convives
    for ligne in retenus:  # après coup : une alternative ne doit doubler aucun repas retenu
        ligne["alternatives"] = list(dict.fromkeys(
            a for a in ligne["alternatives"] if isinstance(a, str) and a in index and a not in semaine
            and not (date.fromisoformat(ligne["jour"]).weekday() < 5 and mijote(index[a]))))[:2]
    return retenus
