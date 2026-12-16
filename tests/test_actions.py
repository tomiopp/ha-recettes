"""Actions du module dans un vrai cœur Home Assistant (téléchargements simulés). Sautés sans homeassistant installé."""

import asyncio
import io
import os
import shutil
import subprocess
import sys
import types
from pathlib import Path

import pytest
from PIL import Image

pytest.importorskip("homeassistant")
from homeassistant.core import HomeAssistant  # noqa: E402
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import custom_components.recettes as R  # noqa: E402
from custom_components.recettes import photo as P  # noqa: E402

BASE = {"nom": "X", "ingredients": ["a"], "etapes": ["b"]}


def jpeg():
    sortie = io.BytesIO()
    Image.new("RGB", (40, 60)).save(sortie, "JPEG")
    return sortie.getvalue()


@pytest.fixture
def mp4(tmp_path):
    if shutil.which("ffmpeg") is None:
        pytest.skip("ffmpeg absent")
    chemin = tmp_path / "v.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=orange:s=72x128:d=2", "-pix_fmt", "yuv420p", str(chemin)], check=True)
    return chemin.read_bytes()


def lancer(tmp_path, monkeypatch, scenario, fichiers):
    """Démarre HA dans tmp_path, remplace les téléchargements par `fichiers` (url -> octets), joue le scénario."""
    async def telecharger(session, url, *args):
        if isinstance(fichiers.get(url), Exception):
            raise fichiers[url]
        return fichiers[url]

    monkeypatch.setattr(P, "telecharger", telecharger)
    monkeypatch.setattr(R, "async_get_clientsession", lambda hass: None)

    async def principal():
        hass = HomeAssistant(str(tmp_path))
        await hass.async_start()

        async def enregistrer(configs):
            pass

        hass.http = types.SimpleNamespace(async_register_static_paths=enregistrer)
        await R.async_setup(hass, {})
        await R.async_setup_entry(hass, None)

        async def appel(service, data, reponse=True):
            return await hass.services.async_call("recettes", service, data, blocking=True, return_response=reponse)

        try:
            await scenario(hass, appel)
        finally:
            await hass.async_stop()

    asyncio.run(principal())


def present(tmp_path, chemin):
    return (tmp_path / "www" / "recettes" / os.path.basename(chemin)).exists()


def test_video_ratee_recette_gardee(tmp_path, monkeypatch):
    async def scenario(hass, appel):
        r = await appel("ajouter", {**BASE, "video_url": "https://e.fr/v.mp4"})
        assert "Vidéo non enregistrée" in r["avertissement"]
        [recette] = (await appel("lister", {}))["recettes"]
        assert "video" not in recette and "photo" not in recette

    lancer(tmp_path, monkeypatch, scenario, {"https://e.fr/v.mp4": b"pas un mp4"})


def test_couverture_tiree_de_la_video_et_remplacement(tmp_path, monkeypatch, mp4):
    async def scenario(hass, appel):
        rid = (await appel("ajouter", {**BASE, "photo_url": "https://e.fr/p.jpg"}))["id"]
        [avant] = (await appel("lister", {}))["recettes"]
        r = await appel("modifier", {"id": rid, "video_url": "https://e.fr/v.mp4", "couverture_s": 1})
        assert "avertissement" not in r
        [apres] = (await appel("lister", {}))["recettes"]
        assert apres["video"].endswith(".mp4") and apres["photo"] != avant["photo"]  # couverture de la vidéo
        assert not present(tmp_path, avant["photo"]) and present(tmp_path, apres["photo"]) and present(tmp_path, apres["video"])
        # redémarrage : le ménage garde photo et vidéo
        await R.async_unload_entry(hass, None)
        await R.async_setup_entry(hass, None)
        assert present(tmp_path, apres["photo"]) and present(tmp_path, apres["video"])
        await appel("supprimer", {"id": rid}, False)
        assert not present(tmp_path, apres["photo"]) and not present(tmp_path, apres["video"])

    lancer(tmp_path, monkeypatch, scenario, {"https://e.fr/p.jpg": jpeg(), "https://e.fr/v.mp4": mp4})


def test_ecriture_impossible_rien_d_efface(tmp_path, monkeypatch, mp4):
    async def scenario(hass, appel):
        rid = (await appel("ajouter", {**BASE, "video_url": "https://e.fr/v.mp4"}))["id"]
        [avant] = (await appel("lister", {}))["recettes"]

        def plein(*a, **k):
            raise OSError(28, "No space left on device")

        monkeypatch.setattr(R, "write_utf8_file_atomic", plein)
        with pytest.raises(HomeAssistantError):
            await appel("modifier", {"id": rid, "video_url": "https://e.fr/v.mp4"})
        with pytest.raises(HomeAssistantError):
            await appel("supprimer", {"id": rid}, False)
        assert present(tmp_path, avant["photo"]) and present(tmp_path, avant["video"])
        assert len(os.listdir(tmp_path / "www" / "recettes")) == 2  # les fichiers du modifier raté sont effacés

    lancer(tmp_path, monkeypatch, scenario, {"https://e.fr/v.mp4": mp4})


def test_refus(tmp_path, monkeypatch):
    async def scenario(hass, appel):
        rid = (await appel("ajouter", BASE))["id"]
        for data, cle in [
            ({"id": rid, "video_url": "https://e.fr/v.mp4", "supprimer_video": True}, "video_contradictoire"),
            ({"id": rid, "photo_url": "https://e.fr/p.jpg", "supprimer_photo": True}, "photo_contradictoire"),
            ({"id": "inconnu"}, "inconnue"),
            ({"id": rid, "saisons": ["mousson"]}, "invalide"),
        ]:
            with pytest.raises(ServiceValidationError) as err:
                await appel("modifier", data)
            assert err.value.translation_key == cle

    lancer(tmp_path, monkeypatch, scenario, {})
