"""Setzt ein neues Foto und/oder das universelle Lebenslauf-PDF ein.

    python lebenslauf/update.py --foto "C:/.../foto.jpg"
    python lebenslauf/update.py --pdf "C:/.../Maksym_Kobzar_Lebenslauf.pdf"
    python lebenslauf/update.py --ohne-pdf          # PDF wieder entfernen, der Knopf druckt dann die Seite

Das Foto wird auf 5:6 zugeschnitten, verkleinert und ohne Aufnahmedaten gespeichert.
Danach: node lebenslauf/check.mjs, commit, push.
"""
import argparse, datetime, re, shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
PDF = "Maksym_Kobzar_Lebenslauf.pdf"


def photo(path):
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    w, h = im.size
    if w / h > 5 / 6:  # zu breit: seitlich beschneiden
        n = round(h * 5 / 6); im = im.crop(((w - n) // 2, 0, (w - n) // 2 + n, h))
    else:              # zu hoch: unten mehr wegnehmen als oben, damit der Kopf bleibt
        n = round(w * 6 / 5); top = round((h - n) * 0.08); im = im.crop((0, top, w, top + n))
    im.resize((600, 720), Image.LANCZOS).save(HERE / "foto.jpg", quality=88)


ap = argparse.ArgumentParser(); ap.add_argument("--foto"); ap.add_argument("--pdf"); ap.add_argument("--ohne-pdf", action="store_true")
a = ap.parse_args()
if not (a.foto or a.pdf or a.ohne_pdf): ap.error("--foto, --pdf oder --ohne-pdf angeben")
f = HERE / "cv.json"; s = f.read_text(encoding="utf-8")
if a.foto: photo(a.foto)
if a.pdf:
    if Path(a.pdf).read_bytes()[:5] != b"%PDF-": raise SystemExit("Das ist keine PDF-Datei: " + a.pdf)
    shutil.copyfile(a.pdf, HERE / PDF); s = re.sub(r'"pdf": (null|"[^"]*")', f'"pdf": "{PDF}"', s, count=1)
if a.ohne_pdf: (HERE / PDF).unlink(missing_ok=True); s = re.sub(r'"pdf": (null|"[^"]*")', '"pdf": null', s, count=1)
s = re.sub(r'"updated": "[^"]*"', f'"updated": "{datetime.date.today()}"', s, count=1)
s = re.sub(r'"version": (\d+)', lambda m: f'"version": {int(m[1]) + 1}', s, count=1)
f.write_text(s, encoding="utf-8", newline="\n")
print("Fertig. Naechster Schritt: node lebenslauf/check.mjs")
