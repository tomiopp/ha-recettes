"""Recettes : base de recettes de cuisine stockée dans Home Assistant."""

from __future__ import annotations

import asyncio
import logging
import os
import secrets
from dataclasses import dataclass, field

import aiohttp
import voluptuous as vol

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

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
_LOGGER = logging.getLogger(__name__)


@dataclass
class Donnees:
    store: Store
    dossier: str
    recettes: dict[str, dict]
    verrou: asyncio.Lock = field(default_factory=asyncio.Lock)

    async def appliquer(self, hass: HomeAssistant, recettes: dict[str, dict], chemin: str | None = None) -> None:
        """Écrit le nouvel état sur le disque (atomique), puis le garde en mémoire.

        Store.async_save avale les erreurs d'écriture (disque plein) : on écrit nous-mêmes pour
        qu'un échec remonte. En cas d'échec, l'état en mémoire ne change pas et la nouvelle photo est effacée.
        """
        contenu = {"version": 1, "minor_version": 1, "key": DOMAIN, "data": {"recettes": recettes}}
        try:
            await hass.async_add_executor_job(_ecrire_stockage, self.store.path, json_dumps(contenu))
        except Exception as err:
            await hass.async_add_executor_job(photo.effacer, self.dossier, chemin)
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


async def _preparer_photo(hass: HomeAssistant, donnees: Donnees, url: str) -> tuple[str | None, str | None]:
    """Télécharge, réduit et écrit la photo -> (chemin, avertissement). Ne lève pas."""
    try:
        octets = await photo.telecharger(async_get_clientsession(hass), url)
        image, extension = await hass.async_add_executor_job(photo.normaliser, octets)
        return await hass.async_add_executor_job(photo.ecrire, donnees.dossier, image, extension), None
    except photo.ErreurPhoto as err:
        return None, f"Photo non enregistrée : {err}."
    except (aiohttp.ClientError, asyncio.TimeoutError, OSError, ValueError) as err:
        _LOGGER.warning("Photo %s : %r", url, err)
        return None, "Photo non enregistrée : téléchargement impossible."


async def _verifier_toujours_charge(hass: HomeAssistant, donnees: Donnees, chemin: str | None) -> None:
    """Sous le verrou : l'entrée a pu être rechargée pendant le téléchargement."""
    if hass.data.get(DOMAIN) is not donnees:
        await hass.async_add_executor_job(photo.effacer, donnees.dossier, chemin)
        raise _erreur("non_charge")


def _reponse(identifiant: str, avertissement: str | None) -> dict:
    return {"id": identifiant, **({"avertissement": avertissement} if avertissement else {})}


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Enregistre les actions (disponibles même avant le chargement de l'entrée)."""

    async def ajouter(call: ServiceCall) -> ServiceResponse:
        donnees = _donnees(hass)
        recette = {k: v for k, v in call.data.items() if k != "photo_url"}
        chemin, avertissement = None, None
        if url := call.data.get("photo_url"):
            chemin, avertissement = await _preparer_photo(hass, donnees, url)
        async with donnees.verrou:
            await _verifier_toujours_charge(hass, donnees, chemin)
            identifiant = secrets.token_hex(6)
            maintenant = dt_util.utcnow().isoformat()
            recette.update(id=identifiant, cree_le=maintenant, modifie_le=maintenant)
            if chemin:
                recette["photo"] = chemin
            await donnees.appliquer(hass, {**donnees.recettes, identifiant: recette}, chemin)
        return _reponse(identifiant, avertissement)

    async def modifier(call: ServiceCall) -> ServiceResponse:
        donnees = _donnees(hass)
        identifiant = call.data["id"]
        url, retirer = call.data.get("photo_url"), call.data["supprimer_photo"]
        if url and retirer:
            raise _erreur("photo_contradictoire")
        changements = {k: v for k, v in call.data.items() if k not in ("id", "photo_url", "supprimer_photo")}

        def fusion() -> dict:
            if (actuelle := donnees.recettes.get(identifiant)) is None:
                raise _erreur("inconnue", id=identifiant)
            try:
                return modele.fusionner(actuelle, changements)
            except vol.Invalid as err:
                raise _erreur("invalide", detail=str(err)) from err

        fusion()  # refus avant de télécharger quoi que ce soit
        chemin, avertissement = None, None
        if url:
            chemin, avertissement = await _preparer_photo(hass, donnees, url)
        async with donnees.verrou:
            await _verifier_toujours_charge(hass, donnees, chemin)
            try:  # la recette a pu changer ou disparaître pendant le téléchargement
                recette = fusion()
            except ServiceValidationError:
                await hass.async_add_executor_job(photo.effacer, donnees.dossier, chemin)
                raise
            actuelle = donnees.recettes[identifiant]
            ancienne = actuelle.get("photo")
            nouvelle = chemin or (None if retirer else ancienne)
            recette.update(id=identifiant, cree_le=actuelle["cree_le"], modifie_le=dt_util.utcnow().isoformat())
            if nouvelle:
                recette["photo"] = nouvelle
            await donnees.appliquer(hass, {**donnees.recettes, identifiant: recette}, chemin)
        if ancienne and ancienne != nouvelle:
            await hass.async_add_executor_job(photo.effacer, donnees.dossier, ancienne)
        return _reponse(identifiant, avertissement)

    async def supprimer(call: ServiceCall) -> None:
        donnees = _donnees(hass)
        async with donnees.verrou:
            await _verifier_toujours_charge(hass, donnees, None)
            restantes = dict(donnees.recettes)
            if (recette := restantes.pop(call.data["id"], None)) is None:
                raise _erreur("inconnue", id=call.data["id"])
            await donnees.appliquer(hass, restantes)
        await hass.async_add_executor_job(photo.effacer, donnees.dossier, recette.get("photo"))

    async def lister(call: ServiceCall) -> ServiceResponse:
        recettes = _donnees(hass).recettes.values()
        return {"recettes": sorted(recettes, key=lambda r: r["nom"].casefold())}

    hass.services.async_register(
        DOMAIN, "ajouter", ajouter,
        schema=modele.RECETTE.extend({vol.Optional("photo_url"): modele.url}),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(
        DOMAIN, "modifier", modifier,
        schema=vol.Schema(
            {
                vol.Required("id"): cv.string,
                vol.Optional("photo_url"): modele.url,
                vol.Optional("supprimer_photo", default=False): cv.boolean,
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
        utilisees = {os.path.basename(r["photo"]) for r in donnees.recettes.values() if r.get("photo")}
        if retirees := await hass.async_add_executor_job(photo.menage, donnees.dossier, utilisees):
            _LOGGER.info("%s photo(s) orpheline(s) supprimée(s)", retirees)
    hass.data[DOMAIN] = donnees
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if (donnees := hass.data.get(DOMAIN)) is not None:
        async with donnees.verrou:  # attend la fin d'une écriture en cours
            hass.data.pop(DOMAIN, None)
    return True
