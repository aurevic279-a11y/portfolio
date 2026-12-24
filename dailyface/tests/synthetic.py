"""Draws a cartoon avatar in a simple room, so that nothing here needs a camera or a real face.

render() places the avatar with a known position, scale and tilt and returns the exact
eye coordinates together with the picture.
"""
import math

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 900, 1500                               # avatar canvas
EYE_L, EYE_R = (375.0, 400.0), (525.0, 400.0)  # eye centres on that canvas
EYE_GAP = EYE_R[0] - EYE_L[0]

SKIN, SKIN_DARK, SHADE = (244, 200, 168), (226, 172, 138), (190, 130, 104)
HAIR, SHIRT, SHIRT_DARK = (74, 50, 44), (64, 124, 214), (48, 100, 182)


def _avatar(shirt=SHIRT):
    k = 2  # supersampling
    im = Image.new("RGBA", (W * k, H * k), shirt + (0,))
    d = ImageDraw.Draw(im)

    def box(x0, y0, x1, y1):
        return [x0 * k, y0 * k, x1 * k, y1 * k]

    # the body is much longer than needed, so its lower edge stays outside a tilted picture
    d.rounded_rectangle(box(150, 690, 750, 1700), 150 * k, fill=shirt)
    d.rounded_rectangle(box(385, 580, 515, 760), 60 * k, fill=SKIN_DARK)      # neck
    d.pieslice(box(365, 640, 535, 780), 0, 180, fill=SKIN_DARK)               # neckline
    d.ellipse(box(238, 385, 308, 485), fill=SKIN_DARK)                         # ears
    d.ellipse(box(592, 385, 662, 485), fill=SKIN_DARK)
    d.rounded_rectangle(box(250, 150, 650, 470), 175 * k, fill=HAIR)           # hair behind the head
    d.rounded_rectangle(box(270, 205, 630, 650), 172 * k, fill=SKIN)           # head
    d.pieslice(box(275, 130, 625, 340), 180, 360, fill=HAIR)                   # fringe
    d.ellipse(box(280, 215, 470, 258), fill=HAIR)
    d.ellipse(box(430, 215, 620, 240), fill=HAIR)
    # soft shading around the eyes, so that the Haar cascades recognise the drawing as a face
    shade = Image.new("L", im.size, 0)
    sd = ImageDraw.Draw(shade)
    for ex, ey in (EYE_L, EYE_R):
        sd.ellipse(box(ex - 62, ey - 50, ex + 62, ey + 40), fill=140)
    shade = shade.filter(ImageFilter.GaussianBlur(12 * k))
    im.paste(Image.new("RGBA", im.size, SHADE + (255,)), mask=shade)
    d = ImageDraw.Draw(im)
    for ex, ey in (EYE_L, EYE_R):
        d.ellipse(box(ex - 27, ey - 17, ex + 27, ey + 17), fill=(255, 255, 255))
        d.ellipse(box(ex - 20, ey - 20, ex + 20, ey + 20), fill=(52, 44, 48))
        d.ellipse(box(ex + 3, ey - 13, ex + 13, ey - 3), fill=(255, 255, 255))
        d.arc(box(ex - 44, ey - 52, ex + 44, ey + 8), 205, 335, fill=HAIR, width=11 * k)  # brow
    d.arc(box(428, 430, 472, 492), 20, 160, fill=SKIN_DARK, width=9 * k)       # nose
    d.arc(box(375, 455, 525, 575), 25, 155, fill=(176, 84, 78), width=20 * k)  # smile
    return np.array(im.resize((W, H), Image.LANCZOS))


def room(w=1280, h=720):
    """Plain background with a window, a picture and a shelf (RGB)."""
    k = 2
    im = Image.new("RGB", (w * k, h * k), (214, 221, 228))
    d = ImageDraw.Draw(im)
    s = h / 720 * k

    def box(x0, y0, x1, y1):
        return [x0 * s, y0 * s, x1 * s, y1 * s]

    d.rectangle(box(0, 600, 4000, 720), fill=(186, 196, 206))
    d.rounded_rectangle(box(90, 90, 370, 400), 10 * s, fill=(250, 250, 250))
    d.rectangle(box(106, 106, 354, 384), fill=(168, 206, 236))
    d.rectangle(box(224, 106, 236, 384), fill=(250, 250, 250))
    d.rectangle(box(106, 238, 354, 250), fill=(250, 250, 250))
    d.rounded_rectangle(box(930, 110, 1170, 270), 8 * s, fill=(250, 250, 250))
    d.rectangle(box(946, 126, 1154, 254), fill=(242, 212, 150))
    d.polygon([(946 * s, 254 * s), (1020 * s, 170 * s), (1090 * s, 254 * s)], fill=(120, 168, 140))
    d.polygon([(1040 * s, 254 * s), (1100 * s, 195 * s), (1154 * s, 254 * s)], fill=(92, 142, 120))
    d.rectangle(box(910, 440, 1200, 454), fill=(150, 120, 96))
    for x, c, top in ((930, (91, 155, 255), 350), (962, (232, 128, 100), 366), (994, (250, 196, 90), 344),
                      (1026, (110, 180, 150), 360)):
        d.rectangle(box(x, top, x + 26, 440), fill=c)
    d.rounded_rectangle(box(1110, 400, 1160, 440), 6 * s, fill=(236, 240, 244))
    d.ellipse(box(1096, 340, 1174, 410), fill=(104, 164, 110))
    return np.array(im.resize((w, h), Image.LANCZOS))


def render(center, eye_dist, tilt=0.0, shirt=SHIRT, brightness=1.0, size=(1280, 720)):
    """Returns (BGR image, left eye, right eye).

    center: point midway between the eyes, eye_dist: their distance in pixels,
    tilt: head tilt in degrees, positive = clockwise on the picture.
    """
    w, h = size
    s, a = eye_dist / EYE_GAP, math.radians(tilt)
    c, n = s * math.cos(a), s * math.sin(a)
    mx, my = (EYE_L[0] + EYE_R[0]) / 2, EYE_L[1]
    M = np.array([[c, -n, center[0] - c * mx + n * my],
                  [n, c, center[1] - n * mx - c * my]])
    layer = cv2.warpAffine(_avatar(shirt), M, (w, h), flags=cv2.INTER_AREA,
                           borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0)).astype(np.float32)
    alpha = layer[..., 3:] / 255
    rgb = layer[..., :3] * alpha + room(w, h) * (1 - alpha)
    img = np.clip(rgb * brightness, 0, 255).astype(np.uint8)
    le = M @ np.array([*EYE_L, 1.0])
    re = M @ np.array([*EYE_R, 1.0])
    return cv2.cvtColor(img, cv2.COLOR_RGB2BGR), le, re
