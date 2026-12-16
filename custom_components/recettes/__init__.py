"""Recettes : base de recettes de cuisine stockée dans Home Assistant."""

from __future__ import annotations

import asyncio
import logging
import os
import secrets
from dataclasses import dataclass, field

import aiohttp
import voluptuous as vol

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.json import json_dumps
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType
from homeassistant.util import dt as dt_util
from homeassistant.util.file import write_utf8_file_atomic

from . import modele, photo

DOMAIN = "recettes"
URL_CARTE = "/recettes_static"
MEDIAS = ("photo_url", "video_url", "audio_url", "couverture_s", "supprimer_photo", "supprimer_video")

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
_LOGGER = logging.getLogger(__name__)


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
        if url := data.get("photo_url"):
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
        if call.data.get("photo_url") and call.data["supprimer_photo"]:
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
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    store = Store(hass, 1, DOMAIN)
    contenu = await store.async_load()
    donnees = Donnees(store, hass.config.path("www", "recettes"), (contenu or {"recettes": {}})["recettes"])
    # Stockage absent ou corrompu (HA le met de côté) : surtout ne pas effacer les photos.
    if contenu is not None:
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
