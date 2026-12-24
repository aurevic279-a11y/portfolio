"""Shared code: paths, settings, face and eye detection, alignment."""
import json
import os
from pathlib import Path

import cv2
import numpy as np

import i18n

# Photos, settings and log live here. Override with the environment variable DAILYFACE_DIR.
PHOTO_DIR = Path(os.environ.get("DAILYFACE_DIR")
                 or Path(os.environ.get("USERPROFILE", str(Path.home()))) / "Pictures" / "DailyFace")
PHOTO_DIR.mkdir(parents=True, exist_ok=True)
CONFIG_FILE = PHOTO_DIR / "settings.json"

DEFAULT_CONFIG = {
    "language": "en",           # UI language: "en" or "ru"
    "camera_index": 0,
    "width": 1280,
    "height": 720,
    "auto_capture": True,       # take the photo automatically once the eyes have been found
    "hold_seconds": 1.5,        # how long the face must stay found before the countdown
    "check_every_minutes": 30,  # how often to check whether a new day has started
    "startup_delay_seconds": 20,
    "out_width": 1280,          # size of the aligned frame
    "out_height": 720,
    "eye_dist": 0.08,           # distance between the eyes / frame width (smaller = more background)
    "eye_y": 0.5,               # height of the eyes in the frame (0.5 = centre)
}

_face = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
_eye = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_eye_tree_eyeglasses.xml")


def load_config():
    cfg = dict(DEFAULT_CONFIG)
    saved = {}
    if CONFIG_FILE.exists():
        try:
            saved = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
        except Exception:
            return cfg
    cfg.update(saved)
    if set(cfg) - set(saved):  # write new settings to the file so the user can see them
        CONFIG_FILE.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
    return cfg


def list_photos():
    return sorted(p for p in PHOTO_DIR.glob("????-??-??.jpg"))


def imread(path):
    data = np.fromfile(str(path), dtype=np.uint8)  # works with non-ASCII paths
    return cv2.imdecode(data, cv2.IMREAD_COLOR)


def imwrite(path, img, quality=95):
    ok, buf = cv2.imencode(Path(path).suffix, img, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if ok:
        buf.tofile(str(path))
    return ok


def detect_face(gray, min_frac=0.15):
    """Largest face as (x, y, w, h), or None."""
    h, w = gray.shape[:2]
    m = int(min(h, w) * min_frac)
    faces = _face.detectMultiScale(gray, 1.1, 6, minSize=(m, m))
    if len(faces) == 0:
        return None
    return tuple(max(faces, key=lambda f: f[2] * f[3]))


def detect_eyes(gray, face):
    """Centres of the left and right eye (as seen in the image), or None."""
    x, y, w, h = face
    roi = gray[y:y + int(h * 0.55), x:x + w]
    eyes = _eye.detectMultiScale(roi, 1.1, 5, minSize=(w // 10, w // 10), maxSize=(w // 3, w // 3))
    pts = [(x + ex + ew / 2, y + ey + eh / 2) for ex, ey, ew, eh in eyes]
    left = [p for p in pts if p[0] < x + w / 2]
    right = [p for p in pts if p[0] >= x + w / 2]
    if not left or not right:
        return None
    # keep the candidates closest to where eyes are expected
    l = min(left, key=lambda p: abs(p[0] - (x + w * 0.3)) + abs(p[1] - (y + h * 0.38)))
    r = min(right, key=lambda p: abs(p[0] - (x + w * 0.7)) + abs(p[1] - (y + h * 0.38)))
    if abs(l[1] - r[1]) > h * 0.15 or (r[0] - l[0]) < w * 0.25:
        return None
    return np.array(l, np.float32), np.array(r, np.float32)


def eyes_from_face_box(face):
    """Estimate the eye positions from the face box when no eyes were detected."""
    x, y, w, h = face
    return (np.array((x + w * 0.31, y + h * 0.39), np.float32),
            np.array((x + w * 0.69, y + h * 0.39), np.float32))


def find_landmarks(img):
    """Returns (face_box, left_eye, right_eye, eyes_detected), or None."""
    gray = cv2.equalizeHist(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    face = detect_face(gray)
    if face is None:
        return None
    eyes = detect_eyes(gray, face)
    if eyes is None:
        return face, *eyes_from_face_box(face), False
    return face, eyes[0], eyes[1], True


_cfg = load_config()
i18n.set_language(_cfg["language"])
# Aligned frame: landscape like the camera, almost no zoom, to keep as much background as possible.
# eye_dist: distance between the eyes as a fraction of the frame width (smaller = more background),
# eye_y: height of the eyes (0.5 = exactly in the middle).
OUT_SIZE = (int(_cfg["out_width"]), int(_cfg["out_height"]))
EYE_DIST = float(_cfg["eye_dist"])
EYE_Y = float(_cfg["eye_y"])


def align(img, le, re, size=None, eye_y=None, eye_dist=None):
    """Rotates, scales and shifts the image so that the eyes land on two fixed points.
    Areas outside the original photo are filled with a blurred continuation of its edges."""
    import math
    W, H = size or OUT_SIZE
    eye_y = EYE_Y if eye_y is None else eye_y
    eye_dist = EYE_DIST if eye_dist is None else eye_dist
    le, re = np.asarray(le, np.float64), np.asarray(re, np.float64)
    dst_l = np.array((W * (0.5 - eye_dist / 2), H * eye_y))
    dst_r = np.array((W * (0.5 + eye_dist / 2), H * eye_y))
    src_c, dst_c = (le + re) / 2, (dst_l + dst_r) / 2
    angle = math.degrees(math.atan2(re[1] - le[1], re[0] - le[0]))
    scale = np.linalg.norm(dst_r - dst_l) / max(np.linalg.norm(re - le), 1e-6)
    M = cv2.getRotationMatrix2D((float(src_c[0]), float(src_c[1])), angle, scale)
    M[:, 2] += dst_c - src_c
    sharp = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    mask = cv2.warpAffine(np.full(img.shape[:2], 255, np.uint8), M, (W, H),
                          flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    if mask.min() == 255:
        return sharp  # the photo covers the whole frame
    small = cv2.resize(sharp, (W // 8, H // 8), interpolation=cv2.INTER_AREA)
    blurred = cv2.resize(cv2.GaussianBlur(small, (0, 0), 6), (W, H), interpolation=cv2.INTER_LINEAR)
    m = cv2.GaussianBlur(cv2.erode(mask, np.ones((9, 9), np.uint8)), (0, 0), 6)
    m = (m.astype(np.float32) / 255)[..., None]
    return (sharp * m + blurred * (1 - m)).astype(np.uint8)


def meta_path(photo):
    return Path(photo).with_suffix(".json")


def save_meta(photo, face, le, re, detected):
    meta_path(photo).write_text(json.dumps({
        "face": [int(v) for v in face],
        "left_eye": [float(v) for v in le],
        "right_eye": [float(v) for v in re],
        "eyes_detected": bool(detected),
    }), encoding="utf-8")


def load_meta(photo):
    p = meta_path(photo)
    if p.exists():
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            return (d["face"], np.array(d["left_eye"], np.float32),
                    np.array(d["right_eye"], np.float32), d.get("eyes_detected", True))
        except Exception:
            return None
    return None
