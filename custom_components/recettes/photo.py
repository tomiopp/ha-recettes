"""Photos de recettes : téléchargement sûr et réduction (sans dépendance à Home Assistant)."""

from __future__ import annotations

import asyncio
import glob
import io
import ipaddress
import json
import os
import re
import secrets
import shutil
import subprocess
import tempfile
from urllib.parse import urljoin, urlsplit

import aiohttp
from PIL import Image, ImageOps, features

LARGEUR_MAX = 1200
PIXELS_MAX = 40_000_000
OCTETS_MAX = 10 * 1024 * 1024
DELAI_S = 15
VIDEO_OCTETS_MAX = 30 * 1024 * 1024
VIDEO_DELAI_S = 60
SON_OCTETS_MAX = 10 * 1024 * 1024
REDIRECTIONS_MAX = 3
PAGE_TIKTOK_MAX = 3 * 1024 * 1024
TIKTOK_CONFORT = 12 * 1024 * 1024  # au-delà, on préfère une version plus légère
PAGES_TIKTOK = ("tiktok.com", "www.tiktok.com", "vm.tiktok.com", "vt.tiktok.com")


class ErreurPhoto(Exception):
    """Photo refusée ou illisible (message en français)."""


def normaliser(octets: bytes) -> tuple[bytes, str]:
    """Image quelconque -> (octets, extension) : RGB, 1 200 px de large au plus, WebP sinon JPEG."""
    try:
        img = Image.open(io.BytesIO(octets))
    except Exception as err:
        raise ErreurPhoto("ce fichier n'est pas une image") from err
    largeur, hauteur = img.size  # lu dans l'en-tête, avant décodage
    if largeur * hauteur > PIXELS_MAX:
        raise ErreurPhoto("image trop grande (plus de 40 mégapixels)")
    try:
        # Décodage déjà réduit (JPEG) : chaque côté reste ≥ 1 200 px, quelle que soit la rotation.
        img.draft("RGB", (LARGEUR_MAX, LARGEUR_MAX))
        img = ImageOps.exif_transpose(img)  # rotation d'abord, la largeur finale est la vraie
        img.thumbnail((LARGEUR_MAX, 10**6), Image.LANCZOS)
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            img = img.convert("RGBA")
            fond = Image.new("RGBA", img.size, (255, 255, 255, 255))
            img = Image.alpha_composite(fond, img)
        img = img.convert("RGB")
    except Exception as err:
        raise ErreurPhoto("image illisible") from err
    sortie = io.BytesIO()
    if features.check("webp"):
        img.save(sortie, "WEBP", quality=80)
        return sortie.getvalue(), "webp"
    img.save(sortie, "JPEG", quality=85, optimize=True)
    return sortie.getvalue(), "jpg"


async def _verifier_hote(url: str) -> None:
    """Refuse les schémas autres que http(s) et les adresses non publiques (réseau local, Supervisor)."""
    try:
        parties = urlsplit(url)
        hote = parties.hostname
    except ValueError as err:
        raise ErreurPhoto("adresse mal formée") from err
    if parties.scheme not in ("http", "https") or not hote:
        raise ErreurPhoto("adresse http(s) attendue")
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(hote, None)
    except (OSError, ValueError) as err:  # ValueError : étiquette invalide (UnicodeError)
        raise ErreurPhoto("serveur introuvable") from err
    for info in infos:
        if not ipaddress.ip_address(info[4][0].split("%")[0]).is_global:
            raise ErreurPhoto("adresse interne refusée")


async def telecharger(session, url: str, octets_max: int = OCTETS_MAX, delai_s: int = DELAI_S) -> bytes:
    """Télécharge un fichier public (image : 10 Mo, 15 s ; vidéo : 30 Mo, 60 s), redirections revérifiées."""
    # shortcut: la résolution DNS est refaite par aiohttp (rebinding possible) ; acceptable pour 3 comptes de confiance.
    for _ in range(REDIRECTIONS_MAX + 1):
        await _verifier_hote(url)
        async with session.get(
            url, allow_redirects=False, timeout=aiohttp.ClientTimeout(total=delai_s)
        ) as reponse:
            if reponse.status in (301, 302, 303, 307, 308) and "Location" in reponse.headers:
                url = urljoin(url, reponse.headers["Location"])
                continue
            if reponse.status != 200:
                raise ErreurPhoto(f"le serveur a répondu {reponse.status}")
            morceaux, total = [], 0
            async for morceau in reponse.content.iter_chunked(64 * 1024):
                total += len(morceau)
                if total > octets_max:
                    raise ErreurPhoto(f"fichier trop lourd (plus de {octets_max // 1024 // 1024} Mo)")
                morceaux.append(morceau)
            return b"".join(morceaux)
    raise ErreurPhoto("trop de redirections")


def est_page_tiktok(url: str) -> bool:
    try:
        return urlsplit(url).hostname in PAGES_TIKTOK
    except ValueError:
        return False


def adresse_tiktok(page: str) -> str:
    """Adresse du MP4 (H.264, son compris) lue dans la page d'une vidéo TikTok."""
    try:
        donnees = re.search(r'id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)</script>', page, re.S)[1]
        video = json.loads(donnees)["__DEFAULT_SCOPE__"]["webapp.video-detail"]["itemInfo"]["itemStruct"]["video"]
        versions = sorted(
            (int(b["PlayAddr"]["DataSize"]), b["PlayAddr"]["UrlList"][0])
            for b in video.get("bitrateInfo") or [] if b["CodecType"] == "h264"
        )
        legeres = [v for v in versions if v[0] <= TIKTOK_CONFORT]
        return (legeres[-1] if legeres else versions[0])[1] if versions else video["playAddr"]
    except (TypeError, KeyError, IndexError, ValueError) as err:
        raise ErreurPhoto("vidéo introuvable dans la page TikTok") from err


async def telecharger_tiktok(url: str) -> bytes:
    """Page puis vidéo dans la même session : TikTok refuse la vidéo sans le cookie posé par la page."""
    entetes = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0 Safari/537.36",
               "Referer": "https://www.tiktok.com/"}
    async with aiohttp.ClientSession(headers=entetes, cookie_jar=aiohttp.CookieJar(quote_cookie=False)) as session:  # TikTok rejette le cookie mis entre guillemets
        page = await telecharger(session, url, PAGE_TIKTOK_MAX, DELAI_S)
        adresse = adresse_tiktok(page.decode("utf-8", "replace"))
        return await telecharger(session, adresse, VIDEO_OCTETS_MAX, VIDEO_DELAI_S)


# Fichiers photo dans /config/www/recettes (servi publiquement sous /local/recettes/).
URL_PHOTOS = "/local/recettes/"
FICHIER_PHOTO = re.compile(r"[0-9a-f]{16}\.(webp|jpg|mp4)")


def ecrire(dossier: str, octets: bytes, extension: str) -> str:
    """Écrit la photo sous un nom aléatoire (imprévisible : /local est public) -> chemin /local/…"""
    os.makedirs(dossier, exist_ok=True)
    nom = f"{secrets.token_hex(8)}.{extension}"
    with open(os.path.join(dossier, nom), "wb") as fichier:
        fichier.write(octets)
    return URL_PHOTOS + nom


def effacer(dossier: str, chemin: str | None) -> None:
    """Efface une photo du module ; ignore tout autre chemin."""
    nom = os.path.basename(chemin or "")
    if FICHIER_PHOTO.fullmatch(nom):
        try:
            os.remove(os.path.join(dossier, nom))
        except FileNotFoundError:
            pass


def stockage_abime(chemin: str) -> bool:
    """HA renomme un stockage illisible en « .corrupt.<date> » : tant qu'il est là, ses médias sont à garder."""
    return bool(glob.glob(glob.escape(chemin) + ".corrupt.*"))


def menage(dossier: str, utilisees: set[str]) -> int:
    """Supprime les photos du module qu'aucune recette n'utilise (arrêt brutal) ; garde le reste."""
    if not os.path.isdir(dossier):
        return 0
    orphelines = [n for n in os.listdir(dossier) if FICHIER_PHOTO.fullmatch(n) and n not in utilisees]
    for nom in orphelines:
        os.remove(os.path.join(dossier, nom))
    return len(orphelines)


def verifier_video(octets: bytes) -> None:
    """Refuse tout ce qui n'est pas un MP4 (boîte « ftyp » en tête)."""
    if octets[4:8] != b"ftyp":
        raise ErreurPhoto("ce fichier n'est pas une vidéo MP4")


def assembler(video: bytes, son: bytes | None) -> bytes:
    """Réécrit la vidéo en MP4 ordinaire (index en tête : saut immédiat dans la vidéo) et y ajoute le son s'il est fourni.

    Les vidéos Instagram arrivent en morceaux (format DASH), l'image et le son à part. Hors boucle d'événements.
    """
    if (ffmpeg := shutil.which("ffmpeg")) is None:
        raise ErreurPhoto("ffmpeg introuvable")
    with tempfile.TemporaryDirectory() as dossier:
        entrees = []
        for nom, octets in (("image.mp4", video), ("son.mp4", son)):
            if octets is not None:
                chemin = os.path.join(dossier, nom)
                with open(chemin, "wb") as f:
                    f.write(octets)
                entrees += ["-i", chemin]
        # Sans son à part, on garde toutes les pistes (un MP4 complet a déjà le sien).
        cartes = ["-map", "0:v:0", "-map", "1:a:0"] if son is not None else ["-map", "0"]
        sortie = os.path.join(dossier, "sortie.mp4")
        try:
            subprocess.run(
                [ffmpeg, "-v", "error", *entrees, *cartes, "-c", "copy", "-movflags", "+faststart", "-y", sortie],
                capture_output=True, timeout=60, check=True,
            )
            with open(sortie, "rb") as f:
                return f.read()
        except (subprocess.SubprocessError, OSError) as err:
            raise ErreurPhoto("assemblage de la vidéo impossible") from err


def image_de_video(chemin_mp4: str, seconde: float) -> bytes:
    """Image JPEG de la vidéo à la seconde donnée, via ffmpeg (à lancer hors de la boucle d'événements)."""
    if (ffmpeg := shutil.which("ffmpeg")) is None:
        raise ErreurPhoto("ffmpeg introuvable")
    try:
        sortie = subprocess.run(
            [ffmpeg, "-v", "error", "-ss", str(max(0.0, seconde)), "-i", chemin_mp4,
             "-frames:v", "1", "-f", "image2pipe", "-vcodec", "mjpeg", "-"],
            capture_output=True, timeout=30, check=True,
        ).stdout
    except (subprocess.SubprocessError, OSError) as err:
        raise ErreurPhoto("image de la vidéo impossible à extraire") from err
    if not sortie:  # seconde au-delà de la fin de la vidéo
        raise ErreurPhoto("seconde au-delà de la fin de la vidéo")
    return sortie


def fichiers_utilises(recettes) -> set[str]:
    """Noms des fichiers (photo et vidéo) référencés par les recettes : le ménage les garde."""
    return {os.path.basename(r[cle]) for r in recettes for cle in ("photo", "video") if r.get(cle)}
