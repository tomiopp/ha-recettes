import asyncio
import json
import io
import shutil
import subprocess

import pytest
from PIL import Image

import photo


def image(largeur, hauteur, mode="RGB", fmt="JPEG"):
    sortie = io.BytesIO()
    Image.new(mode, (largeur, hauteur)).save(sortie, fmt)
    return sortie.getvalue()


def ouvrir(octets):
    return Image.open(io.BytesIO(octets))


def test_reduction():
    octets, ext = photo.normaliser(image(3000, 2000))
    img = ouvrir(octets)
    assert img.size == (1200, 800) and img.format.lower().startswith(ext[:3])


def test_petite_image_non_agrandie():
    assert ouvrir(photo.normaliser(image(400, 300))[0]).size == (400, 300)


def test_png_transparent_en_rgb():
    assert ouvrir(photo.normaliser(image(50, 50, "RGBA", "PNG"))[0]).mode == "RGB"


def test_pas_une_image():
    with pytest.raises(photo.ErreurPhoto):
        photo.normaliser(b"bonjour")


def test_image_piegee():
    with pytest.raises(photo.ErreurPhoto, match="40"):
        photo.normaliser(image(8000, 6000, "L", "PNG"))  # 48 Mpx


class Reponse:
    def __init__(self, status=200, corps=b"", headers=None):
        self.status, self.headers, self._corps = status, headers or {}, corps
        self.content = self

    async def iter_chunked(self, taille):
        for i in range(0, len(self._corps), taille):
            yield self._corps[i : i + taille]

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False


class Session:
    def __init__(self, *reponses):
        self.reponses, self.urls = list(reponses), []

    def get(self, url, **kw):
        self.urls.append(url)
        return self.reponses.pop(0)


def telecharger(session, url):
    return asyncio.run(photo.telecharger(session, url))


def test_telechargement_ok():
    assert telecharger(Session(Reponse(corps=b"abc")), "https://1.1.1.1/a.jpg") == b"abc"


@pytest.mark.parametrize(
    ("session", "url"),
    [
        (Session(Reponse(corps=b"x" * (photo.OCTETS_MAX + 1))), "https://1.1.1.1/a.jpg"),
        (Session(Reponse(status=404)), "https://1.1.1.1/a.jpg"),
        (Session(), "ftp://1.1.1.1/a.jpg"),
        (Session(), "http://192.168.1.1/a.jpg"),
        (Session(), "http://172.30.32.2/a.jpg"),
        (Session(Reponse(status=302, headers={"Location": "http://127.0.0.1/x"})), "https://1.1.1.1/a.jpg"),
    ],
)
def test_telechargement_refuse(session, url):
    with pytest.raises(photo.ErreurPhoto):
        telecharger(session, url)


@pytest.mark.parametrize(
    "url", ["http://a..b/x.jpg", "http://" + "a" * 64 + ".fr/x.jpg", "http://[foo/x.jpg", "http://[::ffff:192.168.1.1]/x.jpg"]
)
def test_adresse_mal_formee_ou_interne(url):
    with pytest.raises(photo.ErreurPhoto):
        telecharger(Session(), url)


def test_redirection_publique_suivie():
    session = Session(Reponse(status=302, headers={"Location": "https://8.8.8.8/b.jpg"}), Reponse(corps=b"ok"))
    assert telecharger(session, "https://1.1.1.1/a.jpg") == b"ok"
    assert session.urls == ["https://1.1.1.1/a.jpg", "https://8.8.8.8/b.jpg"]


def test_fichiers(tmp_path):
    dossier = str(tmp_path / "recettes")
    chemin = photo.ecrire(dossier, b"x", "webp")
    assert chemin.startswith(photo.URL_PHOTOS) and photo.FICHIER_PHOTO.fullmatch(chemin.rsplit("/", 1)[1])
    gardee = photo.ecrire(dossier, b"y", "jpg").rsplit("/", 1)[1]
    (tmp_path / "recettes" / "a-moi.png").write_bytes(b"z")  # fichier étranger au module
    assert photo.menage(dossier, {gardee}) == 1
    assert sorted(p.name for p in (tmp_path / "recettes").iterdir()) == sorted([gardee, "a-moi.png"])
    photo.effacer(dossier, "/local/recettes/../a-moi.png")  # nom étranger : ignoré
    photo.effacer(dossier, "/local/recettes/" + gardee)
    assert [p.name for p in (tmp_path / "recettes").iterdir()] == ["a-moi.png"]
    assert photo.menage(str(tmp_path / "absent"), set()) == 0


def jpeg_oriente(largeur, hauteur, orientation):
    exif = Image.Exif()
    exif[0x0112] = orientation
    sortie = io.BytesIO()
    Image.new("RGB", (largeur, hauteur)).save(sortie, "JPEG", exif=exif)
    return sortie.getvalue()


def test_photo_tournee_garde_1200_de_large():
    # 4000 × 3000 stockée « couchée », orientation 6 = portrait 3000 × 4000 à l'affichage.
    assert ouvrir(photo.normaliser(jpeg_oriente(4000, 3000, 6))[0]).size == (1200, 1600)


def test_decodage_reduit():
    img = ouvrir(image(8000, 5000))
    img.draft("RGB", (photo.LARGEUR_MAX, photo.LARGEUR_MAX))
    assert img.size[0] <= 2 * 2400 and img.size[1] >= photo.LARGEUR_MAX  # réduit, sans descendre sous 1 200


def test_limite_video():
    assert telecharger_avec(29)
    with pytest.raises(photo.ErreurPhoto, match="30 Mo"):
        asyncio.run(photo.telecharger(Session(Reponse(corps=b"x" * (31 * 1024 * 1024))), "https://1.1.1.1/v.mp4", photo.VIDEO_OCTETS_MAX))


def telecharger_avec(mo):
    corps = b"x" * (mo * 1024 * 1024)
    return asyncio.run(photo.telecharger(Session(Reponse(corps=corps)), "https://1.1.1.1/v.mp4", photo.VIDEO_OCTETS_MAX)) == corps


def test_verifier_video():
    photo.verifier_video(b"\x00\x00\x00\x18ftypmp42")
    with pytest.raises(photo.ErreurPhoto):
        photo.verifier_video(image(10, 10))


def test_stockage_abime_suspend_le_menage(tmp_path):
    chemin = str(tmp_path / "recettes")
    assert not photo.stockage_abime(chemin)
    (tmp_path / "recettes.corrupt.2026-12-22T10-00").write_text("{")
    assert photo.stockage_abime(chemin)


def test_fichiers_utilises_et_menage_video(tmp_path):
    dossier = str(tmp_path / "recettes")
    p = photo.ecrire(dossier, b"x", "webp")
    v = photo.ecrire(dossier, b"y", "mp4")
    orpheline = photo.ecrire(dossier, b"z", "mp4")
    utilises = photo.fichiers_utilises([{"photo": p, "video": v}, {"nom": "sans médias"}])
    assert utilises == {p.rsplit("/", 1)[1], v.rsplit("/", 1)[1]}
    assert photo.menage(dossier, utilises) == 1
    assert not (tmp_path / "recettes" / orpheline.rsplit("/", 1)[1]).exists()


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg absent")
def test_image_de_video(tmp_path):
    mp4 = tmp_path / "v.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=orange:s=720x1280:d=3", "-pix_fmt", "yuv420p", str(mp4)], check=True)
    photo.verifier_video(mp4.read_bytes())
    jpeg = photo.image_de_video(str(mp4), 2)
    octets, _ = photo.normaliser(jpeg)
    assert ouvrir(octets).size == (720, 1280)
    with pytest.raises(photo.ErreurPhoto):
        photo.image_de_video(str(mp4), 60)  # après la fin


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg absent")
def test_assembler_dash_image_et_son(tmp_path):
    """Image et son à part, en MP4 fragmenté comme les reels : un MP4 ordinaire, index (moov) avant les données."""
    frag = ["-movflags", "frag_keyframe+empty_moov"]
    image, son = tmp_path / "v.mp4", tmp_path / "a.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=orange:s=72x128:d=2", "-pix_fmt", "yuv420p", *frag, str(image)], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=d=2", "-c:a", "aac", *frag, str(son)], check=True)
    sortie = photo.assembler(image.read_bytes(), son.read_bytes())
    assert sortie.index(b"moov") < sortie.index(b"mdat") and b"moof" not in sortie
    chemin = tmp_path / "s.mp4"
    chemin.write_bytes(sortie)
    pistes = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(chemin)],
                            capture_output=True, text=True, check=True).stdout.split()
    assert sorted(pistes) == ["audio", "video"]
    with pytest.raises(photo.ErreurPhoto):
        photo.assembler(b"pas une video", None)


def test_tiktok_page_et_choix_de_la_video():
    assert photo.est_page_tiktok("https://vm.tiktok.com/x/")
    assert not photo.est_page_tiktok("https://v16-webapp-prime.tiktok.com/video/x")
    version = lambda codec, mo: {"CodecType": codec, "PlayAddr": {"DataSize": str(mo << 20), "UrlList": [f"{codec}{mo}"]}}
    video = {"playAddr": "defaut", "bitrateInfo": [version("h264", 21), version("h264", 11), version("h265_hvc1", 8)]}
    page = lambda v: ('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">' + json.dumps(
        {"__DEFAULT_SCOPE__": {"webapp.video-detail": {"itemInfo": {"itemStruct": {"video": v}}}}}) + "</script>")
    assert photo.adresse_tiktok(page(video)) == "h26411"
    assert photo.adresse_tiktok(page({"playAddr": "defaut"})) == "defaut"
    with pytest.raises(photo.ErreurPhoto):
        photo.adresse_tiktok("<html></html>")
