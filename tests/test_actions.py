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


@pytest.fixture
def son(tmp_path):
    chemin = tmp_path / "a.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=d=2", "-c:a", "aac", str(chemin)], check=True)
    return chemin.read_bytes()


def flux(chemin):
    """Types de pistes du fichier, triés : « audio,video »."""
    sortie = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(chemin)],
                            capture_output=True, text=True, check=True).stdout
    return ",".join(sorted(sortie.split()))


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


def test_photo_envoyee_en_base64(tmp_path, monkeypatch):
    import base64, io
    from PIL import Image
    tampon = io.BytesIO(); Image.new("RGB", (8, 8), "red").save(tampon, "JPEG")
    async def scenario(hass, appel):
        rid = (await appel("ajouter", {**BASE, "photo_base64": base64.b64encode(tampon.getvalue()).decode()}))["id"]
        [r] = (await appel("lister", {}))["recettes"]
        assert r["photo"] and present(tmp_path, r["photo"])
        mauvais = await appel("modifier", {"id": rid, "photo_base64": "%%%"})
        assert "photo_base64" in mauvais["avertissement"]
    lancer(tmp_path, monkeypatch, scenario, {})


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
            ({"id": rid, "audio_url": "https://e.fr/a.mp4"}, "son_sans_video"),
        ]:
            with pytest.raises(ServiceValidationError) as err:
                await appel("modifier", data)
            assert err.value.translation_key == cle
        with pytest.raises(ServiceValidationError) as err:
            await appel("ajouter", {**BASE, "audio_url": "https://e.fr/a.mp4"})
        assert err.value.translation_key == "son_sans_video"

    lancer(tmp_path, monkeypatch, scenario, {})


def test_son_ajoute_puis_son_rate(tmp_path, monkeypatch, mp4, son):
    async def scenario(hass, appel):
        await appel("ajouter", {**BASE, "video_url": "https://e.fr/v.mp4", "audio_url": "https://e.fr/a.mp4"})
        r = await appel("ajouter", {**BASE, "nom": "Y", "video_url": "https://e.fr/v.mp4", "audio_url": "https://e.fr/rate.mp4"})
        assert "Son non ajouté" in r["avertissement"]
        avec, sans = (await appel("lister", {}))["recettes"]
        for recette, pistes in ((avec, "audio,video"), (sans, "video")):
            chemin = tmp_path / "www" / "recettes" / os.path.basename(recette["video"])
            assert flux(chemin) == pistes and "photo" in recette

    lancer(tmp_path, monkeypatch, scenario, {"https://e.fr/v.mp4": mp4, "https://e.fr/a.mp4": son, "https://e.fr/rate.mp4": b"pas un mp4"})


def test_ajouter_refuse_une_etape_inexistante(tmp_path, monkeypatch):
    import voluptuous as vol

    async def scenario(hass, appel):
        with pytest.raises(vol.Invalid, match="étape 5"):
            await appel("ajouter", {**BASE, "ingredients": [{"texte": "a", "etapes": [5]}]})
        r = await appel("ajouter", {**BASE, "cuisine": "Italienne", "ingredients": [{"texte": "a", "emoji": "🥕", "etapes": [1]}]})
        assert r["id"]

    lancer(tmp_path, monkeypatch, scenario, {})


def test_profil_et_effort_par_les_actions(tmp_path, monkeypatch):
    async def scenario(hass, appel):
        r = await appel("ajouter", {**BASE, "profil": "leger", "effort": "facile"})
        await appel("modifier", {"id": r["id"], "profil": "equilibre", "effort": None})
        recette = (await appel("lister", {}))["recettes"][0]
        assert recette["profil"] == "equilibre" and "effort" not in recette

    lancer(tmp_path, monkeypatch, scenario, {})


def test_proposer_lit_le_calendrier_appelle_l_ia_et_filtre(tmp_path, monkeypatch):
    from datetime import date, timedelta

    from homeassistant.core import SupportsResponse

    lundi = date.today() + timedelta(days=7 - date.today().weekday())
    recu = {}

    async def scenario(hass, appel):
        rid = (await appel("ajouter", BASE))["id"]

        async def evenements(call):
            return {"calendar.repas": {"events": []}}

        async def generer(call):
            recu.update(call.data)
            if call.data.get("entity_id") == "ai_task.panne":
                raise HomeAssistantError("quota")
            return {"data": {"repas": [{"jour": str(lundi), "creneau": "soir", "type": "recette", "recette": rid},
                                       {"jour": str(lundi), "creneau": "midi", "type": "recette", "recette": "zz"}]}}

        hass.services.async_register("calendar", "get_events", evenements, supports_response=SupportsResponse.ONLY)
        hass.services.async_register("ai_task", "generate_data", generer, supports_response=SupportsResponse.ONLY)
        data = {"calendrier": "calendar.repas", "semaine": str(lundi), "convives": 3}
        r = await appel("proposer", data)
        assert r["libres"] == 14 and [p["id"] for p in r["propositions"]] == [rid]
        assert recu["task_name"] and rid in recu["instructions"] and "repas" in recu["structure"]
        assert "Contexte de la famille" in recu["instructions"] and "Produits de saison" in recu["instructions"]
        assert Path(hass.config.path("recettes_ia", "contexte.md")).exists()
        with pytest.raises(HomeAssistantError) as err:
            await appel("proposer", {**data, "ia": "ai_task.panne"})
        assert err.value.translation_key == "ia"

    lancer(tmp_path, monkeypatch, scenario, {})


def test_rechargement_sur_installation_neuve_garde_les_recettes(tmp_path, monkeypatch):
    from homeassistant.helpers.storage import get_internal_store_manager

    async def scenario(hass, appel):
        # Comme au démarrage de HA : .storage existe déjà, et la liste de ses fichiers est prise une fois, avant tout ajout.
        (tmp_path / ".storage").mkdir(exist_ok=True)
        await get_internal_store_manager(hass).async_initialize()
        await appel("ajouter", BASE)
        await R.async_unload_entry(hass, None)
        await R.async_setup_entry(hass, None)
        assert [r["nom"] for r in (await appel("lister", {}))["recettes"]] == ["X"]

    lancer(tmp_path, monkeypatch, scenario, {})
