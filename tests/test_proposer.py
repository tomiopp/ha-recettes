import json
from datetime import date, datetime
from pathlib import Path

import proposer as P

LUNDI = date(2026, 12, 21)
AVANT = datetime(2026, 12, 17, 8)
RECETTES = [{"id": i, "nom": i.upper(), "tags": tags, "ingredients": [{"court": "sel"}]}
            for i, tags in (("aa", ["Mijoté"]), ("bb", ["Italien"]), ("cc", ["Pâtes"]), ("dd", []))]


def evt(debut, description=""):
    return {"start": debut, "description": description, "summary": "Resto avec Paul"}


def x(jour, creneau, genre="recette", recette="", **k):
    return {"jour": jour, "creneau": creneau, "type": genre, "recette": recette, **k}


def valider(lignes, evenements=()):
    repas = P.repas_du_calendrier(list(evenements))
    libres = P.creneaux_libres(repas, LUNDI, AVANT)
    return P.valider({"repas": lignes}, RECETTES, repas, libres, LUNDI, 3)


def test_ecarte_id_inconnu_creneau_pris_hors_semaine_et_doublons():
    r = valider(
        [x("2026-12-21", "soir", recette="zz"), x("2026-12-21", "midi", recette="bb"), x("2026-12-28", "soir", recette="bb"),
         x("2026-12-22", "soir", recette="bb"), x("2026-12-23", "soir", recette="bb"), x("2026-12-22", "soir", recette="cc"),
         x("2026-12-24", "soir", recette="aa"), x("pas une date", "soir", recette="cc"), "n'importe quoi"],
        [evt("2026-12-21T12:00:00+01:00"), evt("2026-12-25T19:30:00+01:00", "recette:aa")])
    assert [(p["jour"], p["id"]) for p in r] == [("2026-12-22", "bb")]


def test_restes_seulement_apres_la_source_dans_les_3_jours_et_si_le_plat_est_bon_en_restes():
    r = valider([
        x("2026-12-21", "midi", "restes", "aa"),   # avant la source
        x("2026-12-22", "midi", "restes", "aa"),   # ok (source lundi soir), dépend de la proposition
        x("2026-12-21", "soir", recette="aa"),
        x("2026-12-23", "midi", "restes", "aa"),   # déjà mangés une fois
        x("2026-12-23", "soir", recette="cc"), x("2026-12-24", "midi", "restes", "cc"),  # pâtes : restes permis
    ])
    assert [(p["creneau"], p["type"], p["id"]) for p in r] == [("soir", "recette", "aa"), ("midi", "restes", "aa"), ("soir", "recette", "cc"), ("midi", "restes", "cc")]
    assert [p.get("parts") for p in r] == [6, None, 6, None]  # la cuisson qui a ses restes est doublée
    assert r[1]["source"] == "2026-12-21 soir" and r[1]["titre"] == "Restes de AA"
    deja = valider([x("2026-12-21", "soir", "restes", "aa")], [evt("2026-12-20T19:30:00+01:00", "recette:aa")])
    assert deja[0]["id"] == "aa" and "source" not in deja[0]
    assert valider([x("2026-12-25", "soir", "restes", "aa")], [evt("2026-12-20T19:30:00+01:00", "recette:aa")]) == []


def test_deux_idees_au_plus_alternatives_filtrees_et_reponse_illisible():
    idees = [x(f"2026-12-2{n}", "soir", "idee", titre=t, nature="plat") for n, t in ((1, " Soupe "), (2, "soupe"), (3, "Crêpes"), (4, "Wok"), (5, ""))]
    assert [p["titre"] for p in valider(idees)] == ["Soupe", "Crêpes"]
    [a, _] = valider([x("2026-12-21", "soir", recette="aa", alternatives=["aa", "bb", "zz", "cc", "cc", "dd"]),
                      x("2026-12-22", "soir", recette="bb")])
    assert a["alternatives"] == ["cc", "dd"]
    repas, libres = [], P.creneaux_libres([], LUNDI, AVANT)
    for mauvaise in (None, "texte", {}, {"repas": "x"}):
        assert P.valider(mauvaise, RECETTES, repas, libres, LUNDI, 3) == []


def test_consigne_sans_texte_des_repas_libres_et_creneaux_passes_exclus():
    repas = P.repas_du_calendrier([evt("2026-12-10T19:30:00+01:00", "recette:aa"), evt("2026-12-21T12:00:00+01:00"), {"start": "2026-12-22"}])
    libres = P.creneaux_libres(repas, date(2026, 12, 14), datetime(2026, 12, 17, 15))
    assert libres[0] == (date(2026, 12, 17), "soir")
    texte = P.consigne(RECETTES, repas, libres, LUNDI, AVANT.date(), 3, ["leger"], "")
    assert "Paul" not in texte and "cuisinée il y a 7 j" in texte and "Saison : hiver" in texte


def test_contexte_saisons_types_et_prenoms_gardes_a_la_maison():
    from pathlib import Path

    ia = Path(P.__file__).parent / "ia"
    saisons, contexte = ((ia / n).read_text(encoding="utf-8") for n in ("saisons.md", "contexte.md"))
    assert all(P.produits_du_mois(saisons, date(2026, m, 1)) for m in range(1, 13))
    recettes = [{"id": "a1", "nom": "Rôti", "tags": ["Viande", "Rapide", "Zoé"], "ingredients": [{"court": "porc"}]},
                {"id": "b2", "nom": "Riz", "tags": ["Accompagnement"], "ingredients": [{"court": "riz"}]}]
    texte = P.consigne(recettes, [], [], LUNDI, AVANT.date(), 3, [], "", contexte, saisons)
    assert "a1 | Rôti | viande | rapide |" in texte and "b2 |" not in texte and "Zoé" not in texte
    assert "de saison en décembre" in texte and "topinambour" in texte and "asperge" not in texte
    assert "Composer un repas" in texte and "<!--" not in texte
    nu = P.consigne(recettes, [], [], LUNDI, AVANT.date(), 3, [], "")
    assert "Produits de saison" not in nu and "Contexte de la famille" not in nu


def test_identifiant_de_recette_exige_de_l_ia():
    assert P.STRUCTURE["repas"]["selector"]["object"]["fields"]["recette"]["required"]


def test_accompagnements_et_congelateur():
    rs = [{"id": i, "nom": i, "tags": [t], "ingredients": [{"court": "x"}]} for i, t in (("v1", "Viande"), ("a1", "Accompagnement"), ("p1", "Plat"), ("s1", "Soupe"))]
    repas = P.repas_du_calendrier([evt("2026-12-21T12:00:00+01:00", "acc")])
    assert repas == []
    libres = P.creneaux_libres(repas, LUNDI, AVANT)
    lignes = [x("2026-12-21", "midi", recette="v1", accompagnements=["a1", "riz", "Pain", "zz"]),
              x("2026-12-21", "soir", recette="p1", accompagnements=["Riz"]),
              x("2026-12-22", "soir", recette="s1", accompagnements=["a1", "pain"])]
    v, p, s = P.valider({"repas": lignes}, rs, repas, libres, LUNDI, 3)
    assert v["accompagnements"] == [{"id": "a1", "titre": "a1"}, {"titre": "Riz"}]
    assert p["accompagnements"] == [] and s["accompagnements"] == [{"titre": "Pain"}]
    [g] = P.valider({"repas": lignes[:1]}, rs, repas, libres, LUNDI, 3, {"v1": "u1"})
    assert g["congele"] == "u1" and "parts" not in g
    texte = P.consigne(rs, repas, libres, LUNDI, AVANT.date(), 3, [], "", congeles={"v1": "u1"})
    assert "Accompagnements : a1 a1; Riz" in texte and "Au congélateur" in texte


def test_ecartee_remplacee_par_une_alternative():
    rs = [{"id": i, "nom": i, "tags": ["plat", "mijoté"], "cuisson_min": c, "ingredients": [{"court": "x"}]} for i, c in (("long", 200), ("court", 20))]
    libres = [(LUNDI, "soir")]
    reponse = {"repas": [x(LUNDI.isoformat(), "soir", recette="long", alternatives=["inconnu", "court"])]}
    [ligne] = P.valider(reponse, rs, [], libres, LUNDI, 3)
    assert (ligne["id"], ligne["raison"]) == ("court", "")
    assert "interdits en recette du lundi au vendredi : long." in P.consigne(rs, [], libres, LUNDI, AVANT.date(), 3, [], "")


def test_memoire():
    rs = [{"id": "a", "nom": "Poulpe grillé", "tags": [], "ingredients": [{"court": "x"}]}, {"id": "b", "nom": "Riz", "tags": [], "ingredients": [{"court": "x"}]}]
    memoire = ["Ne plus proposer « poulpe grillé »", "Elodie n'aime pas le céleri"]
    assert [r["id"] for r in P.sans_exclues(rs, memoire)] == ["b"]
    texte = P.consigne(rs, [], [], LUNDI, AVANT.date(), 3, [], "", memoire=memoire)
    assert "- Elodie n'aime pas le céleri" in texte


def test_fuseau_nouvelle_cuisson_et_idee_qui_double_une_recette():
    [r] = P.repas_du_calendrier([evt("2026-12-21T23:30:00+00:00")], datetime.fromisoformat("2026-12-21T00:00:00+01:00").tzinfo)
    assert (r["jour"], r["creneau"]) == (date(2026, 12, 22), "midi")
    # restes à midi d'une cuisson de la veille : la nouvelle cuisson du soir a droit aux siens
    r = valider([x("2026-12-22", "midi", "restes", "aa")],
                [evt("2026-12-20T19:30:00+01:00", "recette:aa"), evt("2026-12-21T12:00:00+01:00", "restes:aa")])
    assert r == []
    r = valider([x("2026-12-23", "midi", "restes", "aa")],
                [evt("2026-12-21T12:00:00+01:00", "restes:aa"), evt("2026-12-21T19:30:00+01:00", "recette:aa")])
    assert [p["id"] for p in r] == ["aa"]
    assert valider([x("2026-12-22", "soir", "idee", titre="Aa", nature="plat")], [evt("2026-12-21T19:30:00+01:00", "recette:aa")]) == []


def test_en_semaine_pas_de_cuisson_de_plus_d_une_heure_mais_ses_restes_oui():
    recettes = [{"id": "aa", "nom": "Osso", "parts": 6, "cuisson_min": 180, "tags": ["mijoté"], "ingredients": []},
                {"id": "bb", "nom": "Udon", "parts": 2, "cuisson_min": 60, "ingredients": []}]
    libres = P.creneaux_libres([], LUNDI, AVANT)
    r = P.valider({"repas": [x("2026-12-21", "soir", recette="aa"), x("2026-12-22", "soir", recette="bb", alternatives=["aa"]),
                             x("2026-12-27", "midi", recette="aa")]}, recettes, [], libres, LUNDI, 3)
    assert [(p["jour"], p["id"]) for p in r] == [("2026-12-22", "bb"), ("2026-12-27", "aa")] and r[0]["alternatives"] == []
    samedi = P.valider({"repas": [x("2026-12-26", "soir", recette="aa"), x("2026-12-28", "midi", "restes", "aa")]},
                       recettes, [], P.creneaux_libres([], LUNDI, AVANT), LUNDI, 3)
    assert [p["id"] for p in samedi] == ["aa"]
    dimanche = P.repas_du_calendrier([evt("2026-12-20T19:30:00+01:00", "recette:aa")])
    lundi_restes = P.valider({"repas": [x("2026-12-21", "midi", "restes", "aa")]}, recettes, dimanche, libres, LUNDI, 3)
    assert lundi_restes[0]["id"] == "aa"
    texte = P.consigne(recettes, [], libres, LUNDI, AVANT.date(), 3, [], "")
    assert texte.count(" | WEEK-END SEULEMENT") == 1 and "2026-12-21 midi (lundi)" in texte
    assert " | NE SE RÉCHAUFFE PAS" not in P.consigne(RECETTES, [], libres, LUNDI, AVANT.date(), 3, [], "")


def test_restes_seulement_des_plats_mijotes_gratins_ou_en_sauce():
    r = valider([x("2026-12-21", "soir", recette="dd"), x("2026-12-22", "midi", "restes", "dd")])  # dd : ni mijoté ni gratin ni sauce
    assert [(p["type"], p["id"]) for p in r] == [("recette", "dd")]
    assert P.consigne(RECETTES, [], [], LUNDI, AVANT.date(), 3, [], "").count(" | BON EN RESTES") == 2


def test_que_des_plats_principaux_aux_repas():
    rs = [{"id": i, "nom": i, "tags": [t], "ingredients": []}
          for i, t in (("a1", "Dessert"), ("b2", "petit-déjeuner"), ("c3", "plat"), ("d4", "Entrée"))]
    assert [r["id"] for r in P.pour_un_repas(rs)] == ["c3"]
    libres = P.creneaux_libres([], LUNDI, AVANT)
    texte = P.consigne(rs, [], libres, LUNDI, AVANT.date(), 3, [], "")
    assert "c3 |" in texte and not any(f"{i} |" in texte for i in ("a1", "b2", "d4"))
    assert "Uniquement des plats principaux" in texte
    for i in ("a1", "b2", "d4"):
        assert P.valider({"repas": [x("2026-12-21", "soir", recette=i)]}, rs, [], libres, LUNDI, 3) == []


def test_une_idee_doit_se_declarer_plat():
    libres = P.creneaux_libres([], LUNDI, AVANT)
    for nature in ("dessert", "entree", "petit-dejeuner", "autre", None):
        brownie = x("2026-12-21", "soir", "idee", titre="Brownie", **({"nature": nature} if nature else {}))
        assert P.valider({"repas": [brownie]}, RECETTES, [], libres, LUNDI, 3) == []
    wok = x("2026-12-21", "soir", "idee", titre="Wok", nature="plat")
    assert [p["titre"] for p in P.valider({"repas": [wok]}, RECETTES, [], libres, LUNDI, 3)] == ["Wok"]
    assert P.STRUCTURE["repas"]["selector"]["object"]["fields"]["nature"]["required"]


def test_lecture_des_repas_comme_la_carte():
    # Mêmes exemples que tests/carte.test.js (tests/repas.json).
    for x in json.loads((Path(__file__).parent / "repas.json").read_text(encoding="utf-8")):
        lus = P.repas_du_calendrier([evt("2026-12-21T19:30:00+01:00", x["description"])])
        if x.get("acc"):
            assert lus == [], x["description"]
            continue
        genre = "restes" if x.get("restes") else "recette" if x.get("recette") else "libre"
        assert (lus[0]["type"], lus[0]["id"]) == (genre, x.get("recette")), x["description"]


def test_congelateur_plats_cuisines_et_produits_bruts():
    plats, bruts = P.trier_congelateur([{"uid": "u1", "summary": "Daube", "description": "recette:ab12 · congelé le 1/12"},
                                        {"uid": "u2", "summary": "Saucisses", "description": "congelé le 2/12"},
                                        {"uid": "u3", "summary": "Petits pois"}])
    assert plats == {"ab12": "u1"} and bruts == ["Saucisses", "Petits pois"]
    libres = P.creneaux_libres([], LUNDI, AVANT)
    assert "Saucisses, Petits pois" in P.consigne(RECETTES, [], libres, LUNDI, AVANT.date(), 3, [], "", bruts=bruts)
    assert "Produits bruts" not in P.consigne(RECETTES, [], libres, LUNDI, AVANT.date(), 3, [], "")
