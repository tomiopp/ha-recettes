"""Recettes : base de recettes de cuisine stockée dans Home Assistant."""

from __future__ import annotations

import asyncio
import base64
import binascii
import logging
import os
import re
import secrets
import shutil
from dataclasses import dataclass, field
from datetime import timedelta

import aiohttp
import voluptuous as vol

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.json import json_dumps
from homeassistant.helpers.storage import Store, get_internal_store_manager
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util
from homeassistant.util.file import write_utf8_file_atomic

from . import lecture, modele, photo, proposer

DOMAIN = "recettes"
URL_CARTE = "/recettes_static"
MEDIAS = ("photo_url", "photo_base64", "video_url", "audio_url", "couverture_s", "supprimer_photo", "supprimer_video")

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
_LOGGER = logging.getLogger(__name__)
IA_DELAI_S = 90
PAGE_OCTETS_MAX = 3 * 1024 * 1024
PAGE_DELAI_S = 15


@dataclass
class Donnees:
    store: Store
    dossier: str
    recettes: dict[str, dict]
    verrou: asyncio.Lock = field(default_factory=asyncio.Lock)

    async def effacer(self, hass: HomeAssistant, chemins) -> None:
        for chemin in chemins:
            await hass.async_add_executor_job(photo.effacer, self.dossier, chemin)

    async def appliquer(self, hass: HomeAssistant, recettes: dict[str, dict], nouveaux=()) -> None:
        """Écrit le nouvel état sur le disque (atomique), puis le garde en mémoire.

        Store.async_save avale les erreurs d'écriture (disque plein) : on écrit nous-mêmes pour
        qu'un échec remonte. En cas d'échec, l'état en mémoire ne change pas et les nouveaux fichiers sont effacés.
        """
        contenu = {"version": 1, "minor_version": 1, "key": DOMAIN, "data": {"recettes": recettes}}
        try:
            await hass.async_add_executor_job(_ecrire_stockage, self.store.path, json_dumps(contenu))
        except Exception as err:
            await self.effacer(hass, nouveaux)
            raise HomeAssistantError(translation_domain=DOMAIN, translation_key="ecriture") from err
        # Écrit sans passer par Store : sinon HA croit encore le fichier absent au rechargement (installation neuve).
        get_internal_store_manager(hass).async_invalidate(DOMAIN)
        self.recettes = recettes


def _ecrire_stockage(chemin: str, texte: str) -> None:
    os.makedirs(os.path.dirname(chemin), exist_ok=True)  # .storage absent : cas d'un HA neuf
    write_utf8_file_atomic(chemin, texte, private=True)


def _erreur(cle: str, **variables) -> ServiceValidationError:
    return ServiceValidationError(
        translation_domain=DOMAIN, translation_key=cle, translation_placeholders=variables or None
    )


def _donnees(hass: HomeAssistant) -> Donnees:
    if (donnees := hass.data.get(DOMAIN)) is None:
        raise _erreur("non_charge")
    return donnees


@dataclass
class Medias:
    """Fichiers préparés pour une action ; aucun n'est encore référencé par une recette."""
    photo: str | None = None
    video: str | None = None
    avertissements: list[str] = field(default_factory=list)

    @property
    def nouveaux(self) -> list[str]:
        return [c for c in (self.photo, self.video) if c]

    def avertissement(self) -> str | None:
        return " ".join(self.avertissements) or None


async def _ecrire_image(hass: HomeAssistant, donnees: Donnees, octets: bytes) -> str:
    image, extension = await hass.async_add_executor_job(photo.normaliser, octets)
    return await hass.async_add_executor_job(photo.ecrire, donnees.dossier, image, extension)


async def _telecharger_son(session, url: str | None, medias: Medias) -> bytes | None:
    """Piste son séparée (reels Instagram). Un échec n'empêche pas d'enregistrer la vidéo muette."""
    if not url:
        return None
    try:
        son = await photo.telecharger(session, url, photo.SON_OCTETS_MAX, photo.VIDEO_DELAI_S)
        photo.verifier_video(son)
        return son
    except photo.ErreurPhoto as err:
        medias.avertissements.append(f"Son non ajouté : {err}.")
    except (aiohttp.ClientError, asyncio.TimeoutError, OSError, ValueError) as err:
        _LOGGER.warning("Son %s : %r", url, err)
        medias.avertissements.append("Son non ajouté : téléchargement impossible.")
    return None


async def _preparer_medias(hass: HomeAssistant, donnees: Donnees, data) -> Medias:
    """Vidéo, puis photo (ou couverture tirée de la vidéo). Ne lève pas : un échec devient un avertissement."""
    medias = Medias()
    session = async_get_clientsession(hass)
    if url := data.get("video_url"):
        try:
            if photo.est_page_tiktok(url):
                octets = await photo.telecharger_tiktok(url)
            else:
                octets = await photo.telecharger(session, url, photo.VIDEO_OCTETS_MAX, photo.VIDEO_DELAI_S)
            photo.verifier_video(octets)
            son = await _telecharger_son(session, data.get("audio_url"), medias)
            try:
                octets = await hass.async_add_executor_job(photo.assembler, octets, son)
            except photo.ErreurPhoto as err:  # la vidéo d'origine reste utilisable
                _LOGGER.debug("Assemblage %s : %r", url, err)
                if son is not None:
                    medias.avertissements.append(f"Son non ajouté : {err}.")
            medias.video = await hass.async_add_executor_job(photo.ecrire, donnees.dossier, octets, "mp4")
        except photo.ErreurPhoto as err:
            medias.avertissements.append(f"Vidéo non enregistrée : {err}.")
        except (aiohttp.ClientError, asyncio.TimeoutError, OSError, ValueError) as err:
            _LOGGER.warning("Vidéo %s : %r", url, err)
            medias.avertissements.append("Vidéo non enregistrée : téléchargement impossible.")
    try:
        if encodee := data.get("photo_base64"):  # photo sans adresse : octets envoyés avec l'appel
            try:
                octets = base64.b64decode(encodee, validate=True)
            except (binascii.Error, ValueError) as err:
                raise photo.ErreurPhoto("photo_base64 illisible") from err
            if len(octets) > photo.OCTETS_MAX:
                raise photo.ErreurPhoto(f"fichier trop lourd (plus de {photo.OCTETS_MAX // 1024 // 1024} Mo)")
            medias.photo = await _ecrire_image(hass, donnees, octets)
        elif url := data.get("photo_url"):
            medias.photo = await _ecrire_image(hass, donnees, await photo.telecharger(session, url))
        elif medias.video:
            chemin = os.path.join(donnees.dossier, os.path.basename(medias.video))
            image = await hass.async_add_executor_job(photo.image_de_video, chemin, data.get("couverture_s", 1))
            medias.photo = await _ecrire_image(hass, donnees, image)
    except photo.ErreurPhoto as err:
        medias.avertissements.append(f"Image non enregistrée : {err}.")
    except (aiohttp.ClientError, asyncio.TimeoutError, OSError, ValueError) as err:
        _LOGGER.warning("Image : %r", err)
        medias.avertissements.append("Image non enregistrée : téléchargement impossible.")
    return medias


async def _verifier_toujours_charge(hass: HomeAssistant, donnees: Donnees, nouveaux) -> None:
    """Sous le verrou : l'entrée a pu être rechargée pendant le téléchargement."""
    if hass.data.get(DOMAIN) is not donnees:
        await donnees.effacer(hass, nouveaux)
        raise _erreur("non_charge")


def _verifier_son(data) -> None:
    if data.get("audio_url") and not data.get("video_url"):
        raise _erreur("son_sans_video")


def _reponse(identifiant: str, avertissement: str | None) -> dict:
    return {"id": identifiant, **({"avertissement": avertissement} if avertissement else {})}


async def _articles(hass: HomeAssistant, call: ServiceCall, champ: str) -> list[dict]:
    """Articles à faire de la liste de tâches donnée dans l'appel ; vide si absente ou illisible."""
    if not (liste := call.data.get(champ)):
        return []
    try:
        lus = await hass.services.async_call(
            "todo", "get_items", {"entity_id": liste, "status": ["needs_action"]},
            blocking=True, context=call.context, return_response=True,
        )
        return lus[liste]["items"]
    except (HomeAssistantError, vol.Invalid, KeyError) as err:  # « Idées » marche sans cette liste
        _LOGGER.warning("Liste %s illisible : %r", champ, err)
        return []


async def _congeles(hass: HomeAssistant, call: ServiceCall) -> dict[str, str]:
    """Repas au congélateur : identifiant de recette -> article de la liste."""
    articles = await _articles(hass, call, "congelateur")
    return {m[1]: a["uid"] for a in articles if (m := re.search(r"recette:([0-9a-f]+)", a.get("description") or ""))}


def _fichiers_ia(dossier: str) -> list[str]:
    """Contexte et saisons de la famille : copiés des modèles au premier usage, puis jamais réécrits."""
    lus = []
    for nom in ("contexte.md", "saisons.md"):
        chemin = os.path.join(dossier, nom)
        try:
            if not os.path.exists(chemin):
                os.makedirs(dossier, exist_ok=True)
                shutil.copyfile(os.path.join(os.path.dirname(__file__), "ia", nom), chemin)
            with open(chemin, encoding="utf-8-sig", errors="replace") as f:
                lus.append(f.read())
        except OSError as err:  # « Idées » marche sans ces fichiers
            _LOGGER.warning("Fichier de contexte illisible : %r", err)
            lus.append("")
    return lus


async def _proposer(hass: HomeAssistant, call: ServiceCall) -> ServiceResponse:
    """Propose des repas pour les créneaux vides ; ne modifie rien."""
    data = call.data
    recettes = list(_donnees(hass).recettes.values())
    maintenant = dt_util.now()
    lundi = data["semaine"] - timedelta(days=data["semaine"].weekday())
    debut = min(maintenant.date(), lundi) - timedelta(days=proposer.HISTORIQUE_JOURS)
    try:
        lus = await hass.services.async_call(
            "calendar", "get_events",
            {"entity_id": data["calendrier"], "start_date_time": f"{debut} 00:00:00",
             "end_date_time": f"{lundi + timedelta(days=7)} 00:00:00"},
            blocking=True, context=call.context, return_response=True,
        )
        evenements = lus[data["calendrier"]]["events"]
    except (HomeAssistantError, vol.Invalid, KeyError) as err:
        raise _erreur("calendrier", calendrier=data["calendrier"]) from err
    repas = proposer.repas_du_calendrier(evenements, maintenant.tzinfo)
    libres = proposer.creneaux_libres(repas, lundi, maintenant)
    if not libres:
        return {"propositions": [], "libres": 0}
    congeles = await _congeles(hass, call)
    memoire = [a["summary"] for a in await _articles(hass, call, "memoire")]
    recettes = proposer.sans_exclues(recettes, memoire)
    contexte, saisons = await hass.async_add_executor_job(_fichiers_ia, hass.config.path("recettes_ia"))
    tache = {
        "task_name": "Repas de la semaine",
        "instructions": proposer.consigne(recettes, repas, libres, lundi, maintenant.date(),
                                          data["convives"], data["envies"], data["texte"], contexte, saisons, congeles, memoire),
        "structure": proposer.STRUCTURE,
    }
    if ia := data.get("ia"):
        tache["entity_id"] = ia
    try:
        async with asyncio.timeout(IA_DELAI_S):
            reponse = await hass.services.async_call(
                "ai_task", "generate_data", tache, blocking=True, context=call.context, return_response=True
            )
    except Exception as err:  # quota, réseau, clé, délai : un seul message pour la carte
        _LOGGER.warning("Proposition de repas : %r", err)
        raise HomeAssistantError(translation_domain=DOMAIN, translation_key="ia") from err
    propositions = proposer.valider(reponse.get("data"), recettes, repas, libres, lundi, data["convives"], congeles)
    return {"propositions": propositions, "libres": len(libres)}


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Enregistre les actions (disponibles même avant le chargement de l'entrée) et sert la carte."""
    await hass.http.async_register_static_paths(
        # Sans cache longue durée : chaque livraison de la carte doit arriver sur la tablette.
        [StaticPathConfig(URL_CARTE, os.path.join(os.path.dirname(__file__), "www"), False)]
    )

    async def ajouter(call: ServiceCall) -> ServiceResponse:
        _verifier_son(call.data)
        donnees = _donnees(hass)
        recette = {k: v for k, v in call.data.items() if k not in MEDIAS}
        medias = await _preparer_medias(hass, donnees, call.data)
        async with donnees.verrou:
            await _verifier_toujours_charge(hass, donnees, medias.nouveaux)
            identifiant = secrets.token_hex(6)
            maintenant = dt_util.utcnow().isoformat()
            recette.update(id=identifiant, cree_le=maintenant, modifie_le=maintenant)
            for cle in ("photo", "video"):
                if chemin := getattr(medias, cle):
                    recette[cle] = chemin
            await donnees.appliquer(hass, {**donnees.recettes, identifiant: recette}, medias.nouveaux)
        return _reponse(identifiant, medias.avertissement())

    async def modifier(call: ServiceCall) -> ServiceResponse:
        donnees = _donnees(hass)
        identifiant = call.data["id"]
        if (call.data.get("photo_url") or call.data.get("photo_base64")) and call.data["supprimer_photo"]:
            raise _erreur("photo_contradictoire")
        if call.data.get("video_url") and call.data["supprimer_video"]:
            raise _erreur("video_contradictoire")
        _verifier_son(call.data)
        changements = {k: v for k, v in call.data.items() if k != "id" and k not in MEDIAS}

        def fusion() -> dict:
            if (actuelle := donnees.recettes.get(identifiant)) is None:
                raise _erreur("inconnue", id=identifiant)
            try:
                return modele.fusionner(actuelle, changements)
            except vol.Invalid as err:
                raise _erreur("invalide", detail=str(err)) from err

        fusion()  # refus avant de télécharger quoi que ce soit
        medias = await _preparer_medias(hass, donnees, call.data)
        async with donnees.verrou:
            await _verifier_toujours_charge(hass, donnees, medias.nouveaux)
            try:  # la recette a pu changer ou disparaître pendant le téléchargement
                recette = fusion()
            except ServiceValidationError:
                await donnees.effacer(hass, medias.nouveaux)
                raise
            actuelle = donnees.recettes[identifiant]
            anciens, gardes = {}, {}
            for cle in ("photo", "video"):
                anciens[cle] = actuelle.get(cle)
                gardes[cle] = getattr(medias, cle) or (None if call.data[f"supprimer_{cle}"] else anciens[cle])
                if gardes[cle]:
                    recette[cle] = gardes[cle]
            recette.update(id=identifiant, cree_le=actuelle["cree_le"], modifie_le=dt_util.utcnow().isoformat())
            await donnees.appliquer(hass, {**donnees.recettes, identifiant: recette}, medias.nouveaux)
        await donnees.effacer(hass, [anciens[c] for c in anciens if anciens[c] and anciens[c] != gardes[c]])
        return _reponse(identifiant, medias.avertissement())

    async def supprimer(call: ServiceCall) -> None:
        donnees = _donnees(hass)
        async with donnees.verrou:
            await _verifier_toujours_charge(hass, donnees, ())
            restantes = dict(donnees.recettes)
            if (recette := restantes.pop(call.data["id"], None)) is None:
                raise _erreur("inconnue", id=call.data["id"])
            await donnees.appliquer(hass, restantes)
        await donnees.effacer(hass, [recette.get("photo"), recette.get("video")])

    async def lister(call: ServiceCall) -> ServiceResponse:
        recettes = _donnees(hass).recettes.values()
        return {"recettes": sorted(recettes, key=lambda r: r["nom"].casefold())}

    medias_ajout = {
        vol.Optional("photo_url"): modele.url,
        vol.Optional("photo_base64"): vol.All(cv.string, vol.Length(max=photo.OCTETS_MAX * 4 // 3 + 16)),
        vol.Optional("video_url"): modele.url,
        vol.Optional("audio_url"): modele.url,
        vol.Optional("couverture_s", default=1): vol.All(vol.Coerce(float), vol.Range(min=0, max=600)),
    }
    hass.services.async_register(
        DOMAIN, "ajouter", ajouter,
        schema=vol.All(modele.RECETTE.extend(medias_ajout), modele.croisee),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "modifier", modifier,
        schema=vol.Schema(
            {
                vol.Required("id"): cv.string,
                **medias_ajout,
                vol.Optional("supprimer_photo", default=False): cv.boolean,
                vol.Optional("supprimer_video", default=False): cv.boolean,
            },
            extra=vol.ALLOW_EXTRA,  # champs de la recette, validés après fusion
        ),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "supprimer", supprimer, schema=vol.Schema({vol.Required("id"): cv.string})
    )
    hass.services.async_register(DOMAIN, "lister", lister, supports_response=SupportsResponse.ONLY)

    async def importer(call: ServiceCall) -> ServiceResponse:
        """Lit la recette d'une page web ; ne modifie rien (la carte montre un aperçu, puis appelle ajouter)."""
        adresse = call.data["url"]
        try:
            octets = await photo.telecharger(async_get_clientsession(hass), adresse, PAGE_OCTETS_MAX, PAGE_DELAI_S)
        except photo.ErreurPhoto as err:
            raise _erreur("import_page", detail=str(err)) from err
        except (aiohttp.ClientError, asyncio.TimeoutError, OSError, ValueError) as err:
            _LOGGER.warning("Import %s : %r", adresse, err)
            raise _erreur("import_page", detail="téléchargement impossible") from err
        if (recette := await hass.async_add_executor_job(lecture.lire, octets.decode("utf-8", "replace"), adresse)) is None:
            raise _erreur("import_vide")
        return {"recette": recette}

    hass.services.async_register(
        DOMAIN, "importer", importer, schema=vol.Schema({vol.Required("url"): modele.url}), supports_response=SupportsResponse.ONLY
    )

    async def proposer_repas(call: ServiceCall) -> ServiceResponse:
        return await _proposer(hass, call)

    hass.services.async_register(
        DOMAIN, "proposer", proposer_repas,
        schema=vol.Schema(
            {
                vol.Required("calendrier"): cv.entity_domain("calendar"),
                vol.Required("semaine"): cv.date,
                vol.Required("convives"): vol.All(vol.Coerce(int), vol.Range(min=1, max=20)),
                vol.Optional("envies", default=list): [vol.In(proposer.ENVIES)],
                vol.Optional("texte", default=""): vol.All(str, vol.Strip, vol.Length(max=300)),
                vol.Optional("ia"): cv.entity_domain("ai_task"),
                vol.Optional("congelateur"): cv.entity_domain("todo"),
                vol.Optional("memoire"): cv.entity_domain("todo"),
            }
        ),
        supports_response=SupportsResponse.ONLY,
    )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    store = Store(hass, 1, DOMAIN)
    contenu = await store.async_load()
    donnees = Donnees(store, hass.config.path("www", "recettes"), (contenu or {"recettes": {}})["recettes"])
    # Stockage absent ou corrompu (HA le met de côté) : surtout ne pas effacer les photos.
    if await hass.async_add_executor_job(photo.stockage_abime, store.path):
        _LOGGER.warning("Stockage abîmé mis de côté (%s.corrupt.*) : ménage des photos et vidéos suspendu tant qu'il est là", store.path)
    elif contenu is not None:
        utilises = photo.fichiers_utilises(donnees.recettes.values())
        if retires := await hass.async_add_executor_job(photo.menage, donnees.dossier, utilises):
            _LOGGER.info("%s fichier(s) orphelin(s) supprimé(s)", retires)
    hass.data[DOMAIN] = donnees
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if (donnees := hass.data.get(DOMAIN)) is not None:
        async with donnees.verrou:  # attend la fin d'une écriture en cours
            hass.data.pop(DOMAIN, None)
    return True
