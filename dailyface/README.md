# DailyFace

A small Windows desktop tool that takes one webcam photo a day, aligns every photo by the
eyes and turns the collection into a timelapse video and a collage.

![How DailyFace works, shown with drawn faces](../img/dailyface.jpg)

Python, OpenCV, NumPy and Pillow. No machine learning model to train or download: face and
eyes are found with the Haar cascades that ship with OpenCV.

## How it works

1. **Waiting in the background.** Started without arguments, the program first makes sure that
   only one copy is running (it binds the local port `127.0.0.1:47613`; a second copy cannot and
   exits). It then waits 20 seconds before the first check.
2. **Once-a-day check.** Every 30 minutes it looks for today's file, `YYYY-MM-DD.jpg`. If there is
   no photo yet and today was not skipped, the camera window opens. After *later* the window
   returns at the first check after two hours; if the camera could not be opened, it tries again
   at the next check.
3. **Detection.** On every second camera frame, the image is reduced to half size and its contrast
   is equalised. One Haar cascade finds the largest face, a second one looks for eyes in the
   upper 55 % of it. Eye pairs that are too close together or at clearly different heights are
   rejected. Without a valid pair the eye position is estimated from the face box. That is enough for
   the preview and for a manual photo, but automatic capture waits for real eye detections.
4. **Alignment.** See below. The live preview already shows the aligned picture, mirrored.
5. **Automatic capture.** After four real eye detections and 1.5 seconds with the face in view, a
   3-2-1 countdown runs and the photo is taken. The program does not measure whether you move. The
   saved eye position is the median of the last (up to ten) detections, so a single wrong one has
   little effect.
6. **Saving.** Three files are written: the original frame, a `.json` file with the eye
   coordinates, and the aligned version in `aligned/`. Because the original is kept, all photos can
   be aligned again later with different settings.
7. **Timelapse and collage.** `make_timelapse.py` aligns all original photos again, blends
   neighbouring photos into each other, prints the date on each frame and writes an MP4 video plus
   a collage of up to 100 evenly spaced photos. If a photo has no `.json` file, the face is
   detected at this point; photos without a recognisable face are skipped and listed.

### The alignment

Two points are enough to define rotation, scale and shift:

- **Rotation:** the angle of the line between the eyes, `atan2(dy, dx)`, is turned to horizontal.
- **Scale:** target eye distance divided by measured eye distance. By default the target is 8 % of
  the frame width, about 102 px at 1280 px.
- **Shift:** the midpoint between the eyes moves to the centre of the frame.

All three are combined into one 2x3 matrix and applied in a single `cv2.warpAffine` call with
bicubic interpolation, so the photo is resampled only once. Where the rotated photo does not cover
the frame, the gap is filled with a blurred continuation of its edges and a soft transition.

## Run it

Windows and Python 3.10 or newer (developed on 3.10):

```
pip install -r requirements.txt

python daily_selfie.py --now     # open the camera window right away
pythonw daily_selfie.py          # wait in the background, one photo a day
python make_timelapse.py         # build video and collage
```

`--now` ignores the once-a-day check: a new photo replaces the one already taken today.

The program does not add itself to the Windows startup. To start it at logon, put a shortcut to
`pythonw.exe "<folder>\daily_selfie.py"` into the startup folder (`Win+R`, `shell:startup`).

Options of `make_timelapse.py`:

| Option | Default | Meaning |
|---|---|---|
| `--fps` | 8 | video frame rate |
| `--fade` | 2 | blended frames between two photos |
| `--size` | from settings | frame size, for example `1920x1080` |
| `--no-date` | off | do not print the date |

With the defaults each photo takes three video frames, which is a little under three photos per second.

## Keys

| Key | Action |
|---|---|
| `SPACE` | take the photo now (a face must have been found) |
| `A` | automatic capture on/off |
| `ESC` or closing the window | remind me later |
| `X` | skip today |

## Settings

`settings.json` in the photo folder is created on the first start. Changes apply after a restart.

| Setting | Default | Meaning |
|---|---|---|
| `language` | `"en"` | `"en"` or `"ru"` |
| `camera_index` | 0 | which camera to use |
| `width`, `height` | 1280, 720 | requested camera resolution |
| `auto_capture` | true | take the photo automatically |
| `hold_seconds` | 1.5 | time with the face in view before the countdown |
| `check_every_minutes` | 30 | interval of the once-a-day check |
| `startup_delay_seconds` | 20 | wait after the start |
| `out_width`, `out_height` | 1280, 720 | size of the aligned frame |
| `eye_dist` | 0.08 | eye distance / frame width; smaller shows more background |
| `eye_y` | 0.5 | height of the eyes, 0.5 is the middle |

Everything is stored in `Pictures\DailyFace` in your user folder. Set the environment variable
`DAILYFACE_DIR` to use a different folder.

## Privacy

The code sends nothing over the network: no upload, no account, no telemetry. Its only socket is the
local one from step 1, which never listens or connects. Photos are ordinary, unencrypted files in
your own folder; if you have a cloud service back up your *Pictures* folder, it will include them.

## Tests

```
python tests/test_dailyface.py
```

The tests need neither a camera nor real photos. They draw a cartoon avatar in different positions,
sizes and tilts and check that `align()` puts both eyes within 1 px of the target when the eye
positions are known. With the project's own detection the eyes of the drawings land within 8 px
(measured: 3.4 px at 1280x720). The tests also run the capture loop with a fake camera, build a video in a temporary folder and compare the two languages.
Not covered: a real webcam and the quality of the detection on real faces.

## Files

| File | Content |
|---|---|
| `common.py` | paths, settings, detection, alignment |
| `daily_selfie.py` | background process and camera window |
| `make_timelapse.py` | video and collage |
| `i18n.py` | all texts in English and Russian |
| `tests/` | tests and the drawn avatar |

Built with the help of Claude Code.
