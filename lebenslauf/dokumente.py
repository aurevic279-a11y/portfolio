"""Bringt Zeugnisse und Zertifikate auf die Lebenslauf-Seite.

Der Ordner "pit/Dokumente fuer Website" hat für jeden Eintrag im Lebenslauf einen Unterordner. Was darin liegt,
wird Seite für Seite in ein Bild umgewandelt (ohne Aufnahmedaten) und unter lebenslauf/dokumente/ gespeichert.
Die Originale kommen nie ins Repository. Was aus dem Ordner verschwindet, verschwindet auch von der Seite.

    python lebenslauf/dokumente.py                 # umwandeln, nachfragen, veröffentlichen
    python lebenslauf/dokumente.py --nur-bauen     # nur umwandeln, nichts veröffentlichen
"""
import argparse, hashlib, json, re, shutil, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
# Unterordner -> "docs" in cv.json. "weitere" steht in einer eigenen Karte.
SLOTS = {"1 Bachelor": "bachelor", "2 Gymnasium": "gymnasium", "3 Schule": "schule", "4 Deutsch B2": "b2", "5 Deutsch B1": "b1", "6 Weitere Zertifikate": "weitere"}
IMAGES, WIDTH = {".jpg", ".jpeg", ".png", ".webp"}, 1600
for stream in (sys.stdout, sys.stderr): stream.reconfigure(encoding="utf-8", errors="replace")


def title(path):  # "Kobzar Maksym Zertifikat B1.pdf" -> "Zertifikat B1"
    name = re.sub(r"\b(Maksym|Kobzar)\b", " ", path.stem.replace("_", " "), flags=re.I)
    return re.sub(r"\s+", " ", name).strip(" -–.,") or path.parent.name.split(" ", 1)[1]


def pages(path, tmp):  # Bilder aller Seiten; PDF-Seiten zeichnet Windows selbst
    from PIL import Image, ImageOps
    if path.suffix.lower() in IMAGES:
        files = [path]
    else:
        src, out = tmp / "in.pdf", tmp / "out"
        shutil.copyfile(path, src); shutil.rmtree(out, ignore_errors=True); out.mkdir()
        r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(HERE / "pdf-seiten.ps1"), str(src), str(out), str(WIDTH)],
                           capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
        files = sorted(out.glob("*.png"))
        if r.returncode or not files: raise ValueError("PDF не открывается (возможно, защищён паролем)")
    for f in files:
        im = ImageOps.exif_transpose(Image.open(f))
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA"); im = Image.alpha_composite(Image.new("RGBA", im.size, "white"), im)
        im = im.convert("RGB")
        if im.width > WIDTH: im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
        yield im


def build(source, target):
    target.mkdir(parents=True, exist_ok=True)
    result, problems = {}, []
    with tempfile.TemporaryDirectory() as t:
        for folder, slot in SLOTS.items():
            for path in sorted(p for p in (source / folder).glob("*") if p.is_file() and not p.name.startswith((".", "~")) and p.name.lower() not in ("thumbs.db", "desktop.ini")):
                if path.suffix.lower() not in IMAGES | {".pdf"}:
                    problems.append(f"{folder}\\{path.name}: такой формат не подходит, нужен PDF, JPG или PNG"); continue
                key, sheets = hashlib.sha256(path.read_bytes()).hexdigest()[:10], []
                try:
                    for i, im in enumerate(pages(path, Path(t)), 1):
                        name = f"{slot}-{key}-{i}.jpg"; sheets.append({"src": name, "w": im.width, "h": im.height})
                        im.save(target / name, quality=82, optimize=True)
                except Exception as e:
                    problems.append(f"{folder}\\{path.name}: {e}"); continue
                result.setdefault(slot, []).append({"title": title(path), "pages": sheets})
                print(f"  {folder:<24} {title(path)}  (страниц: {len(sheets)})")
    (target / "index.json").write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    return result, problems


def swap(new, target):  # replaces the published files with the new ones
    target.mkdir(parents=True, exist_ok=True)
    for old in target.glob("*"): old.unlink()
    for f in new.glob("*"): shutil.copyfile(f, target / f.name)


def git(*args, check=True):
    r = subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if check and r.returncode: raise SystemExit("Не получилось загрузить: " + (r.stderr or r.stdout).strip())
    return r.stdout.strip()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--nur-bauen", action="store_true")
    ap.add_argument("--quelle", default=REPO.parent / "Dokumente fuer Website"); ap.add_argument("--ziel", default=HERE / "dokumente")
    a = ap.parse_args(); source, target = Path(a.quelle), Path(a.ziel)
    if not source.is_dir(): raise SystemExit(f"Нет папки {source}")
    print("Готовлю документы...\n")
    with tempfile.TemporaryDirectory() as t: publish(a, source, target, Path(t))


def publish(a, source, target, new):  # nothing reaches the repository before the owner agrees
    result, problems = build(source, new)
    if not result: print("  В папках пока нет документов.")
    if problems: print("\nНЕ добавлено:\n  " + "\n  ".join(problems))
    if a.nur_bauen: return swap(new, target)
    rel = target.resolve().relative_to(REPO).as_posix(); state = lambda d: {f.name: f.read_bytes().replace(b"\r\n", b"\n") if f.suffix == ".json" else f.stat().st_size for f in d.glob("*")}
    if state(new) == state(target) and not git("status", "--porcelain", "--", rel): print("\nНа сайте уже всё так же, загружать нечего."); return
    print("\nЭти документы увидит любой, у кого есть ссылка на сайт."
          "\nПроверьте, нет ли там даты рождения, адреса или номера паспорта."
          "\nУбрать со страницы можно в любой момент, но в истории GitHub копия останется.")
    if input("\nЗагрузить на сайт? Введите 1 и нажмите Enter (просто Enter = отмена): ").strip().lower() not in ("1", "да"):
        print("Ничего не загружено."); return
    swap(new, target); git("add", "-A", "--", rel); git("commit", "-m", "Lebenslauf: Dokumente aktualisiert", "--", rel)
    git("pull", "--rebase", "--autostash"); git("push")
    print("\nГотово. Через 10-20 минут документы появятся здесь:\nhttps://maksym-kobzar.vercel.app/lebenslauf/")


if __name__ == "__main__": main()
