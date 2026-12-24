"""One webcam photo a day for a timelapse.

Meant to be started at Windows logon: it waits in the background and opens the camera
window once a day. There is no need to line up your face: the program finds the eyes and
rotates, scales and crops the frame so that the eyes are always centred at the same height.
The window shows a live preview of the result. Once the face has been found, the photo is
taken automatically after a few seconds.

Keys:  SPACE - take the photo now    A - automatic capture on/off
       ESC   - remind me later       X - skip today
"""
import datetime as dt
import math
import socket
import sys
import time
import traceback
from collections import deque

import cv2
import numpy as np

from common import (OUT_SIZE, PHOTO_DIR, align, find_landmarks, imwrite,
                    load_config, save_meta)
from i18n import tr

WIN = "DailyFace"
LOG = PHOTO_DIR / "log.txt"

try:
    from PIL import Image, ImageDraw, ImageFont
    _FONT = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 24)
    _FONT_BIG = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 160)
except Exception:
    Image = None


def log(msg):
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(f"{dt.datetime.now():%Y-%m-%d %H:%M:%S}  {msg}\n")


def draw_texts(img, items):
    """items: [(text, (x, y), (b, g, r), big)] - drawn with Pillow, because cv2.putText is ASCII only."""
    if Image is None:
        for text, pos, color, big in items:
            cv2.putText(img, text.encode("ascii", "replace").decode(), (pos[0], pos[1] + 25),
                        cv2.FONT_HERSHEY_SIMPLEX, 4 if big else 0.7, color, 2)
        return img
    pil = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
    d = ImageDraw.Draw(pil)
    for text, pos, color, big in items:
        d.text(pos, text, font=_FONT_BIG if big else _FONT, fill=color[::-1],
               stroke_width=3, stroke_fill=(0, 0, 0))
    return cv2.cvtColor(np.array(pil), cv2.COLOR_RGB2BGR)


def today_path():
    return PHOTO_DIR / f"{dt.date.today():%Y-%m-%d}.jpg"


def skip_marker():
    return PHOTO_DIR / f".skip-{dt.date.today():%Y-%m-%d}"


def open_camera(cfg):
    """Tries DirectShow, then Media Foundation. Returns (cap, first frame) or (None, None)."""
    for backend in (cv2.CAP_DSHOW, cv2.CAP_MSMF, cv2.CAP_ANY):
        cap = cv2.VideoCapture(cfg["camera_index"], backend)
        if not cap.isOpened():
            continue
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, cfg["width"])
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, cfg["height"])
        frame = None
        for _ in range(20):  # give the camera time to adjust its exposure
            ok, f = cap.read()
            if ok:
                frame = f
        if frame is not None:
            return cap, frame
        cap.release()
    return None, None


def capture_session(cfg):
    """Opens the camera window. Returns 'saved' | 'later' | 'skip' | 'error'."""
    cap, frame = open_camera(cfg)
    if cap is None:
        log(tr("log_no_camera"))
        return "error"
    h, w = frame.shape[:2]
    W, H = OUT_SIZE
    disp_h = 720
    disp_w = int(W * disp_h / H)

    cv2.namedWindow(WIN, cv2.WINDOW_AUTOSIZE)
    cv2.setWindowProperty(WIN, cv2.WND_PROP_TOPMOST, 1)

    auto = cfg["auto_capture"]
    smooth = None                # smoothed eye coordinates (in the original frame)
    history = deque(maxlen=10)   # latest real eye detections, used for the saved photo
    stable_since = None
    countdown_start = None
    result = "later"
    frame_i = 0
    lost = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            result = "error"
            break
        frame_i += 1

        if frame_i % 2 == 0 or smooth is None:  # detect on every second frame only, to save CPU
            small = cv2.resize(frame, (w // 2, h // 2))
            lm = find_landmarks(small)
            if lm is None:
                lost += 1
            else:
                lost = 0
                cur = np.array([lm[1], lm[2]], np.float64) * 2
                smooth = cur if smooth is None else smooth * 0.7 + cur * 0.3
                if lm[3]:  # found by the eye detector, not estimated from the face box
                    history.append(cur)
            if lost > 15:
                smooth, stable_since, countdown_start = None, None, None
                history.clear()

        texts = []
        if smooth is None:
            # no face: just show the camera image
            view = cv2.resize(frame, (int(w * disp_h / h), disp_h))
            view = cv2.flip(view, 1)
            texts.append((tr("cam_searching"), (20, 15), (0, 165, 255), False))
            color = (0, 0, 255)
        else:
            crop = align(frame, smooth[0], smooth[1])
            view = cv2.flip(cv2.resize(crop, (disp_w, disp_h)), 1)
            ready = len(history) >= 4
            if ready:
                stable_since = stable_since or time.time()
                color = (0, 220, 0)
                texts.append((tr("cam_found_auto" if auto else "cam_found_manual"),
                              (20, 15), (0, 220, 0), False))
            else:
                stable_since, countdown_start = None, None
                color = (0, 200, 255)
                texts.append((tr("cam_look"), (20, 15), (0, 200, 255), False))

        if auto and stable_since and time.time() - stable_since >= cfg["hold_seconds"]:
            countdown_start = countdown_start or time.time()
        snap = False
        vh, vw = view.shape[:2]
        if countdown_start:
            left = 3 - (time.time() - countdown_start)
            if left <= 0:
                snap = True
            else:
                texts.append((str(math.ceil(left)), (vw // 2 - 45, vh // 2 - 110), (255, 255, 255), True))

        cv2.rectangle(view, (0, 0), (vw - 1, vh - 1), color, 6)
        texts.append((tr("cam_hint", state=tr("cam_on" if auto else "cam_off")),
                      (20, vh - 40), (230, 230, 230), False))
        view = draw_texts(view, texts)
        cv2.imshow(WIN, view)

        key = cv2.waitKey(1)
        if frame_i > 5 and cv2.getWindowProperty(WIN, cv2.WND_PROP_VISIBLE) < 1:
            result = "later"   # window closed with its X button
            break
        if key == 27:
            result = "later"
            break
        if key in (ord("x"), ord("X"), ord("ч"), ord("Ч")):  # same key on a Russian layout
            result = "skip"
            break
        if key in (ord("a"), ord("A"), ord("ф"), ord("Ф")):
            auto = not auto
            countdown_start = None
        if key == 32 and smooth is not None:
            snap = True

        if snap:
            eyes = np.median(np.array(history), axis=0) if history else smooth
            path = today_path()
            imwrite(path, frame)                                  # original frame
            x0, y0 = eyes.min(axis=0)
            save_meta(path, (int(x0), int(y0), 0, 0), eyes[0], eyes[1], True)
            aligned_dir = PHOTO_DIR / "aligned"
            aligned_dir.mkdir(exist_ok=True)
            final = align(frame, eyes[0], eyes[1])
            imwrite(aligned_dir / path.name, final)               # aligned frame
            shown = draw_texts(cv2.resize(final, (disp_w, disp_h)),
                               [(tr("cam_saved"), (20, 15), (0, 220, 0), False)])
            cv2.imshow(WIN, shown)
            cv2.waitKey(1500)
            log(tr("log_saved", name=path.name))
            result = "saved"
            break

    cap.release()
    cv2.destroyAllWindows()
    return result


def single_instance():
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind(("127.0.0.1", 47613))
        return s
    except OSError:
        return None


def message(text):
    import ctypes
    ctypes.windll.user32.MessageBoxW(0, text, "DailyFace", 0x30)


def main():
    once = "--now" in sys.argv
    lock = None if once else single_instance()
    if not once and lock is None:
        return  # already running
    cfg = load_config()
    if not once:
        time.sleep(cfg["startup_delay_seconds"])
    retry_at = 0
    while True:
        if once or (not today_path().exists() and not skip_marker().exists() and time.time() >= retry_at):
            r = capture_session(cfg)
            if r == "skip":
                skip_marker().touch()
            elif r == "later":
                retry_at = time.time() + 2 * 3600
            elif r == "error":
                retry_at = time.time() + 10 * 60
                if once:
                    message(tr("msg_no_camera"))
            if once:
                return
        time.sleep(cfg["check_every_minutes"] * 60)


if __name__ == "__main__":
    if sys.stderr is None:  # pythonw has no console, so errors go to the log
        sys.stderr = open(LOG, "a", encoding="utf-8")
        sys.stdout = sys.stderr
    try:
        main()
    except Exception:
        log(tr("log_error", trace=traceback.format_exc()))
        message(tr("msg_crash", log=LOG))
