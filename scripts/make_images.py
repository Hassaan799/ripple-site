#!/usr/bin/env python3
"""Build the photos, covers and icons in assets/img/.

The MacBook photo and the three sample covers come from Unsplash (free for commercial
use). They are downloaded to a cache folder outside the site, never edited in place.
Run from the site root, then look at the page:
    python3 scripts/make_images.py [path/to/ripple app repo]
"""
import io
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path

from PIL import Image, ImageCms, ImageDraw

SITE = Path(__file__).resolve().parent.parent
APP = Path(sys.argv[1]) if len(sys.argv) > 1 else SITE.parent / "ripple"
OUT = SITE / "assets" / "img"
CACHE = Path(tempfile.gettempdir()) / "ripple-site-photos"
UNSPLASH = "https://images.unsplash.com/photo-"

ROOM = "1726146469671-07210b70c157"  # NHN, unsplash.com/photos/rf3Hy_gxXx0
COVERS = {
    "cover-slow-light": "1580775702218-1f746c0c49b0",  # Craig Melville
    "cover-overpass": "1748885104362-43b61e6abecc",    # Alexander X.
    "cover-salt-room": "1763688506579-93d126d41ebf",   # Rod Long
}
# Crop of the 5200 x 7800 room photo. It leaves out a guitar with a band's artwork on it.
CROP = (1326, 2100, 5200, 6240)
# Corners of the MacBook's screen in the full photo: top left, top right, bottom right,
# bottom left. assets/home.js holds the same corners relative to CROP.
SCREEN = [(3261, 3960), (4952, 4124), (4803, 5341), (3118, 5076)]


def photo(photo_id: str, query: str) -> Image.Image:
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"{photo_id}.jpg"
    if not path.exists():
        with urllib.request.urlopen(f"{UNSPLASH}{photo_id}?{query}") as reply:
            path.write_bytes(reply.read())
    image = Image.open(path)
    profile = image.info.get("icc_profile")
    if profile:
        source = ImageCms.ImageCmsProfile(io.BytesIO(profile))
        return ImageCms.profileToProfile(image, source, ImageCms.createProfile("sRGB"), outputMode="RGB")
    return image.convert("RGB")


def room() -> Image.Image:
    image = photo(ROOM, "w=5200&fm=jpg&q=90")
    ImageDraw.Draw(image).polygon(SCREEN, fill=(4, 4, 4))
    return image.crop(CROP)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    scene = room()
    for width in (1200, 2400):
        size = (width, round(scene.height * width / scene.width))
        scene.resize(size, Image.LANCZOS).save(OUT / f"room-{width}.webp", quality=80, method=6)
    for name, photo_id in COVERS.items():
        cover = photo(photo_id, "w=700&h=700&fit=crop&fm=jpg&q=90")
        cover.save(OUT / f"{name}.webp", quality=82, method=6)
    shutil.copyfile(APP / "Branding" / "ripple-mark.svg", OUT / "mark.svg")
    icon = Image.open(APP / "Branding" / "Ripple-icon.png").convert("RGBA")
    icon.resize((64, 64), Image.LANCZOS).save(OUT / "favicon.png")
    icon.resize((180, 180), Image.LANCZOS).save(OUT / "apple-touch-icon.png")


if __name__ == "__main__":
    main()
