"""Tests without a camera, without a window and without real photos.

    python tests/test_dailyface.py

DAILYFACE_DIR points to a temporary folder before anything is imported, so the real photo
folder is never touched. All faces are drawings from synthetic.py.
"""
import ast
import contextlib
import datetime as dt
import io
import json
import os
import shutil
import string
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

TMP = Path(tempfile.mkdtemp(prefix="dailyface-test-"))
os.environ["DAILYFACE_DIR"] = str(TMP / "photos")
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]

import cv2
import numpy as np

import common
import daily_selfie
import i18n
import make_timelapse
import synthetic

SCRIPTS = ["common.py", "daily_selfie.py", "i18n.py", "make_timelapse.py"]
# (point between the eyes, eye distance in px, head tilt in degrees)
POSES = [((640, 330), 102, 0), ((560, 300), 110, -9), ((740, 380), 150, 8), ((480, 420), 80, 15),
         ((800, 260), 64, -20), ((640, 360), 200, 3), ((300, 200), 90, 30)]
# poses in which the Haar cascades are expected to recognise the drawing (moderate tilt)
DETECTABLE = [((640, 330), 130, 0), ((560, 300), 110, -9), ((740, 380), 150, 8), ((640, 330), 100, 4),
              ((500, 330), 120, 6), ((720, 300), 100, -5), ((600, 340), 140, -3), ((640, 360), 90, 0)]
MARK = (255, 0, 255)  # a colour that does not occur in the drawing


def tearDownModule():
    shutil.rmtree(TMP, ignore_errors=True)


def mark_eyes(img, le, re, radius):
    """Dots drawn with sub-pixel precision, so their centre can be measured after align()."""
    for p in (le, re):
        cv2.circle(img, (round(p[0] * 256), round(p[1] * 256)), round(radius * 256), MARK, -1, cv2.LINE_AA, 8)


def find_marks(img):
    b, g, r = (img[..., i].astype(np.float32) for i in range(3))
    weight = np.clip(np.minimum(b, r) - g - 100, 0, None)
    mask = (weight > 0).astype(np.uint8)
    n, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    if n != 3:
        raise AssertionError(f"expected 2 eye marks, found {n - 1}")
    points = []
    for x, y, w, h, _ in stats[1:]:
        part = weight[y:y + h, x:x + w]
        ys, xs = np.mgrid[y:y + h, x:x + w]
        points.append(((xs * part).sum() / part.sum(), (ys * part).sum() / part.sum()))
    return sorted(points)


class AlignTest(unittest.TestCase):
    def check(self, tolerance=1.0, **kwargs):
        W, H = kwargs.get("size") or common.OUT_SIZE
        gap = kwargs.get("eye_dist", common.EYE_DIST)
        eye_y = kwargs.get("eye_y", common.EYE_Y)
        want = [(W * (0.5 - gap / 2), H * eye_y), (W * (0.5 + gap / 2), H * eye_y)]
        worst = 0.0
        for center, dist, tilt in POSES:
            img, le, re = synthetic.render(center, dist, tilt)
            mark_eyes(img, le, re, dist * 0.12)
            out = common.align(img, le, re, **kwargs)
            self.assertEqual(out.shape, (H, W, 3))
            for got, target in zip(find_marks(out), want):
                error = float(np.hypot(got[0] - target[0], got[1] - target[1]))
                worst = max(worst, error)
                self.assertLess(error, tolerance, f"pose {center}, {dist} px, {tilt} deg")
        print(f"\n  align {W}x{H}: {len(POSES)} poses, largest eye error {worst:.2f} px")

    def test_default_settings(self):
        self.check()

    def test_custom_size_and_position(self):
        self.check(size=(960, 720), eye_dist=0.14, eye_y=0.42)


class DetectionTest(unittest.TestCase):
    """The complete path without known coordinates: detect the eyes, then align."""

    def test_detect_and_align(self):
        W, H = common.OUT_SIZE
        want = [(W * (0.5 - common.EYE_DIST / 2), H * common.EYE_Y), (W * (0.5 + common.EYE_DIST / 2), H * common.EYE_Y)]
        worst = 0.0
        for center, dist, tilt in DETECTABLE:
            img, le, re = synthetic.render(center, dist, tilt)
            found = common.find_landmarks(img)
            self.assertIsNotNone(found, f"no face: {center}, {dist} px, {tilt} deg")
            self.assertTrue(found[3], "eyes were only estimated")
            mark_eyes(img, le, re, dist * 0.12)
            for got, target in zip(find_marks(common.align(img, found[1], found[2])), want):
                worst = max(worst, float(np.hypot(got[0] - target[0], got[1] - target[1])))
        print(f"\n  detect + align: {len(DETECTABLE)} poses, largest eye error {worst:.1f} px")
        self.assertLess(worst, 8)

    def test_empty_room_has_no_face(self):
        self.assertIsNone(common.find_landmarks(cv2.cvtColor(synthetic.room(), cv2.COLOR_RGB2BGR)))


class TimelapseTest(unittest.TestCase):
    def setUp(self):
        self.photos = Path(tempfile.mkdtemp(dir=TMP))

    def add_photo(self, day, pose, with_meta=True):
        img, le, re = synthetic.render(*pose)
        path = self.photos / f"2026-01-{day:02d}.jpg"
        common.imwrite(path, img)
        if with_meta:
            common.save_meta(path, (0, 0, 0, 0), le, re, True)
        return path

    def run_script(self, *args, language=None):
        if language:
            (self.photos / "settings.json").write_text(json.dumps({"language": language}), encoding="utf-8")
        env = dict(os.environ, DAILYFACE_DIR=str(self.photos), PYTHONDONTWRITEBYTECODE="1", PYTHONUTF8="1")
        p = subprocess.run([sys.executable, str(ROOT / "make_timelapse.py"), *args], env=env,
                           capture_output=True, text=True, encoding="utf-8", timeout=120)
        self.assertEqual(p.returncode, 0, p.stderr)
        return p.stdout

    def test_video_and_collage(self):
        for day, pose in enumerate(POSES[:5], 1):
            self.add_photo(day, pose)
        common.imwrite(self.photos / "2026-01-06.jpg", np.full((720, 1280, 3), 200, np.uint8))  # no face
        out = self.run_script("--fps", "8", "--fade", "2")
        self.assertIn("Done: 5 photo(s)", out)
        self.assertIn("Skipped (no face found): 2026-01-06.jpg", out)

        video = next((self.photos / "timelapse").glob("timelapse-*.mp4"))
        cap = cv2.VideoCapture(str(video))
        frames = []
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            frames.append(frame)
        fps = cap.get(cv2.CAP_PROP_FPS)
        cap.release()
        self.assertEqual(len(frames), 5 + 4 * 2 + 8)  # photos + blended frames + held last frame
        self.assertEqual(frames[0].shape, (720, 1280, 3))
        self.assertAlmostEqual(fps, 8, places=2)

        # the face stays in place: the same patch looks alike in every photo frame, unlike in the raw photos
        def patch(img):
            return img[300:420, 560:720].astype(np.float32)
        aligned = [np.abs(patch(frames[i * 3]) - patch(frames[0])).mean() for i in range(1, 5)]
        raw = [np.abs(patch(synthetic.render(*p)[0]) - patch(synthetic.render(*POSES[0])[0])).mean()
               for p in POSES[1:5]]
        self.assertLess(max(aligned), min(raw) / 2)

        collage = common.imread(next((self.photos / "timelapse").glob("collage-*.jpg")))
        self.assertEqual(collage.shape, (3 * 135, 2 * 240, 3))

    def test_missing_metadata_is_detected_and_saved(self):
        path = self.add_photo(1, DETECTABLE[1], with_meta=False)
        self.assertIn("Done: 1 photo(s)", self.run_script())
        self.assertTrue(common.load_meta(path)[3])

    def test_russian_output(self):
        self.add_photo(1, POSES[0])
        self.assertIn("Готово: 1 фото", self.run_script(language="ru"))

    def test_no_photos(self):
        self.assertIn("No photos yet", self.run_script())


class FakeCamera:
    def __init__(self, frame):
        self.frame, self.released = frame, False

    def read(self):
        return True, self.frame.copy()

    def release(self):
        self.released = True


class CaptureTest(unittest.TestCase):
    """Runs the real capture loop with a fake camera, no window and a simulated clock."""

    def run_session(self, keys=(), auto=True, seen=True):
        img, le, re = synthetic.render((560, 300), 110, -9)
        start = time.time()  # real date, because the file name comes from it
        camera, clock, keys = FakeCamera(img), [start], list(keys)
        landmarks = ((0, 0, 0, 0), le / 2, re / 2, True) if seen else None  # detection runs at half size

        def wait_key(ms):
            clock[0] += 0.05
            if clock[0] > start + 30:
                raise AssertionError("the capture loop did not finish")
            return keys.pop(0) if keys else -1

        texts = []
        draw = daily_selfie.draw_texts

        def record(view, items):
            texts.extend(i[0] for i in items)
            return draw(view, items)

        with mock.patch.object(daily_selfie, "open_camera", lambda cfg: (camera, img)), \
                mock.patch.object(daily_selfie, "find_landmarks", lambda small: landmarks), \
                mock.patch.object(daily_selfie, "draw_texts", record), \
                mock.patch.object(daily_selfie.time, "time", lambda: clock[0]), \
                mock.patch.multiple(cv2, namedWindow=mock.DEFAULT, setWindowProperty=mock.DEFAULT,
                                    imshow=mock.DEFAULT, destroyAllWindows=mock.DEFAULT,
                                    getWindowProperty=lambda *a: 1.0, waitKey=wait_key):
            result = daily_selfie.capture_session(dict(common.DEFAULT_CONFIG, auto_capture=auto))
        self.assertTrue(camera.released)
        return result, texts, clock[0] - start, (le, re)

    def setUp(self):
        for p in common.PHOTO_DIR.rglob("*.*"):
            if p.suffix in (".jpg", ".json") and p != common.CONFIG_FILE:
                p.unlink()

    def test_automatic_capture(self):
        result, texts, seconds, eyes = self.run_session()
        self.assertEqual(result, "saved")
        self.assertGreater(seconds, 1.5 + 3)  # hold_seconds + countdown
        self.assertTrue({"3", "2", "1"} <= set(texts))
        path = common.PHOTO_DIR / f"{dt.date.today():%Y-%m-%d}.jpg"
        self.assertEqual(common.list_photos(), [path])
        self.assertTrue((common.PHOTO_DIR / "aligned" / path.name).exists())
        _, le, re, _ = common.load_meta(path)
        np.testing.assert_allclose([le, re], eyes, atol=0.01)

    def test_keys(self):
        self.assertEqual(self.run_session([27])[0], "later")
        self.assertEqual(self.run_session([ord("x")])[0], "skip")
        self.assertEqual(common.list_photos(), [])
        self.assertEqual(self.run_session([-1, 32], auto=False)[0], "saved")

    def test_space_without_a_face_takes_no_photo(self):
        self.assertEqual(self.run_session([32, 32, 27], seen=False)[0], "later")
        self.assertEqual(common.list_photos(), [])


class SettingsTest(unittest.TestCase):
    def test_settings_from_the_original_version(self):
        with tempfile.TemporaryDirectory(dir=TMP) as folder:
            file = Path(folder) / "settings.json"
            file.write_text(json.dumps({"eye_dist": 0.11, "camera_index": 1}), encoding="utf-8")
            with mock.patch.object(common, "CONFIG_FILE", file):
                cfg = common.load_config()
            self.assertEqual((cfg["eye_dist"], cfg["camera_index"], cfg["language"]), (0.11, 1, "en"))
            self.assertEqual(json.loads(file.read_text(encoding="utf-8")), cfg)  # new keys were added


class LanguageTest(unittest.TestCase):
    def tearDown(self):
        i18n.set_language("en")

    def test_same_keys_and_placeholders(self):
        def fields(text):
            return {f for _, f, _, _ in string.Formatter().parse(text) if f}
        en, ru = i18n.STRINGS["en"], i18n.STRINGS["ru"]
        self.assertEqual(en.keys(), ru.keys())
        for key in en:
            self.assertTrue(en[key].strip() and ru[key].strip(), key)
            self.assertEqual(fields(en[key]), fields(ru[key]), key)

    def test_every_used_key_exists_and_none_is_left_over(self):
        used = set()
        for name in SCRIPTS:
            for node in ast.walk(ast.parse((ROOT / name).read_text(encoding="utf-8"))):
                if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "tr":
                    used |= {n.value for n in ast.walk(node.args[0])
                             if isinstance(n, ast.Constant) and isinstance(n.value, str)}
        self.assertEqual(used, set(i18n.STRINGS["en"]))

    def test_unknown_language_falls_back_to_english(self):
        i18n.set_language("xx")
        self.assertEqual(i18n.tr("cam_saved"), "Saved")

    def test_camera_texts_fit_and_english_is_ascii(self):
        for lang in ("en", "ru"):
            i18n.set_language(lang)
            texts = [i18n.tr("cam_hint", state=i18n.tr(s)) for s in ("cam_on", "cam_off")]
            texts += [i18n.tr(k) for k in ("cam_searching", "cam_found_auto", "cam_found_manual", "cam_look")]
            for text in texts:
                if lang == "en":
                    self.assertTrue(text.isascii(), text)
                if daily_selfie.Image is not None:  # 960 px: preview width of a 4:3 camera
                    self.assertLess(20 + daily_selfie._FONT.getlength(text), 960 - 20, text)


class SourceTest(unittest.TestCase):
    def test_scripts_compile(self):
        for name in SCRIPTS:
            compile((ROOT / name).read_text(encoding="utf-8"), name, "exec")

    def test_help_in_both_languages(self):
        for lang in ("en", "ru"):
            i18n.set_language(lang)
            with mock.patch.object(sys, "argv", ["make_timelapse.py", "--help"]), \
                    contextlib.redirect_stdout(io.StringIO()) as out, self.assertRaises(SystemExit):
                make_timelapse.main()
            self.assertIn(i18n.tr("tl_help_no_date")[:12], out.getvalue())
        i18n.set_language("en")


if __name__ == "__main__":
    unittest.main(verbosity=2)
