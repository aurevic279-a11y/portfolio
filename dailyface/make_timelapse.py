"""Turns all daily photos into a video and a collage.

Every photo is aligned by the eyes (rotation + scale + shift), so the face stays in the
same place even if you sat a little differently each day.

    python make_timelapse.py                 # video at 8 frames/s + collage
    python make_timelapse.py --fps 12 --fade 3 --no-date
"""
import argparse
import datetime as dt
import math

import cv2
import numpy as np

from common import OUT_SIZE, PHOTO_DIR, align, find_landmarks, imread, imwrite, list_photos, load_meta, save_meta
from i18n import tr


def get_eyes(path, img):
    meta = load_meta(path)
    if meta is None:
        lm = find_landmarks(img)
        if lm is None:
            return None
        save_meta(path, *lm)
        meta = lm
    _, le, re, _ = meta
    return le, re


def put_date(img, text):
    h = img.shape[0]
    cv2.putText(img, text, (20, h - 25), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.putText(img, text, (20, h - 25), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (255, 255, 255), 2, cv2.LINE_AA)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fps", type=float, default=8, help=tr("tl_help_fps"))
    ap.add_argument("--fade", type=int, default=2, help=tr("tl_help_fade"))
    ap.add_argument("--size", default=None, help=tr("tl_help_size"))
    ap.add_argument("--no-date", action="store_true", help=tr("tl_help_no_date"))
    args = ap.parse_args()
    W, H = map(int, args.size.lower().split("x")) if args.size else OUT_SIZE

    photos = list_photos()
    if not photos:
        print(tr("tl_no_photos", folder=PHOTO_DIR))
        return

    frames, dates, skipped = [], [], []
    for p in photos:
        img = imread(p)
        eyes = None if img is None else get_eyes(p, img)
        if eyes is None:
            skipped.append(p.name)
            continue
        f = align(img, *eyes, (W, H))
        frames.append(f)
        dates.append(p.stem)
        print(tr("tl_ok", name=p.name))

    if not frames:
        print(tr("tl_no_faces"))
        return

    out_dir = PHOTO_DIR / "timelapse"
    out_dir.mkdir(exist_ok=True)
    stamp = f"{dt.datetime.now():%Y%m%d-%H%M}"

    # --- video ---
    video = out_dir / f"timelapse-{stamp}.mp4"
    vw = cv2.VideoWriter(str(video), cv2.VideoWriter_fourcc(*"mp4v"), args.fps, (W, H))
    for i, f in enumerate(frames):
        cur = f.copy()
        if not args.no_date:
            put_date(cur, dates[i])
        vw.write(cur)
        if i + 1 < len(frames):
            nxt = frames[i + 1]
            for k in range(1, args.fade + 1):
                t = k / (args.fade + 1)
                mix = cv2.addWeighted(f, 1 - t, nxt, t, 0)
                if not args.no_date:
                    put_date(mix, dates[i] if t < 0.5 else dates[i + 1])
                vw.write(mix)
    for _ in range(int(args.fps)):  # hold the last frame for about a second
        vw.write(cur)
    vw.release()

    # --- collage (up to 100 evenly spaced photos) ---
    n = len(frames)
    idx = np.linspace(0, n - 1, min(n, 100)).round().astype(int)
    idx = sorted(set(idx))
    cols = math.ceil(math.sqrt(len(idx) * H / W))
    rows = math.ceil(len(idx) / cols)
    tw, th = 240, int(240 * H / W)
    grid = np.zeros((rows * th, cols * tw, 3), np.uint8)
    for j, i in enumerate(idx):
        t = cv2.resize(frames[i], (tw, th), interpolation=cv2.INTER_AREA)
        if not args.no_date:
            cv2.putText(t, dates[i], (6, th - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 3, cv2.LINE_AA)
            cv2.putText(t, dates[i], (6, th - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
        r, c = divmod(j, cols)
        grid[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = t
    collage = out_dir / f"collage-{stamp}.jpg"
    imwrite(collage, grid)

    print("\n" + tr("tl_done", count=len(frames)))
    print(tr("tl_video", path=video))
    print(tr("tl_collage", path=collage))
    if skipped:
        print(tr("tl_skipped", names=", ".join(skipped)))


if __name__ == "__main__":
    main()
