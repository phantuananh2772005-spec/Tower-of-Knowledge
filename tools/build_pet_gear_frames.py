"""Build public/js/pet-gear-frames.js: where each pet's head is in every frame of its animations.

Hats (public/js/pet-gear.js) are drawn over the pet. A GIF cannot tell the page which frame it is
showing, so a hat on a GIF stays put while the head bobs. Instead, while a hat is worn, the page
plays the pet from a strip of the same frames and moves the hat by the offsets written here.

For every frame this finds how far the head moved and tilted from frame 0, by turning the head of
frame 0 a few degrees at a time, sliding it over the frame and keeping the best match. Offsets are in
the image's own pixels, tilts in degrees about the brow line the hat sits on.
Run from the repo root: python tools/build_pet_gear_frames.py   (needs Pillow, numpy and opencv-python-headless)
"""
import json, os, re, sys
import numpy as np
from PIL import Image

try:
    import cv2
except ImportError:
    sys.exit('Needs OpenCV: pip install opencv-python-headless')

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
OUT = os.path.join(ROOT, 'js', 'pet-gear-frames.js')
REACH = 30  # largest shift searched, in pixels
TURN = 30   # largest tilt searched, in degrees

# Each pet's head as measured by hand in pet-gear.js (PETS: x = centre, y = brow line, w = hat width).
_src = open(os.path.join(ROOT, 'js', 'pet-gear.js'), encoding='utf-8').read()
HEADS = {m.group(1): tuple(int(v) for v in m.group(2, 3, 4))
         for m in re.finditer(r"^\s+(\w+): \{ x: (\d+), y: (\d+), w: (\d+)", _src, re.M)}

# Frames where the matcher is fooled (a flash, a spin) get their offset by hand:
# {"pet/state": {frame: [dx, dy, tilt]}}.
_fixes = os.path.join(os.path.dirname(__file__), 'pet_gear_frame_fixes.json')
FIXES = json.load(open(_fixes, encoding='utf-8')) if os.path.exists(_fixes) else {}


def head_of(pet):
    return next((v for k, v in HEADS.items() if k in pet), None)


def gif_frames(path):
    g = Image.open(path)
    out, durations = [], []
    try:
        while True:
            out.append(np.array(g.convert('RGBA')).astype(np.float32))
            durations.append(g.info.get('duration') or 100)
            g.seek(g.tell() + 1)
    except EOFError:
        pass
    return out, durations


def turned(img, cx, cy, deg):
    """The image tilted by deg (clockwise on screen) about (cx, cy)."""
    t = np.deg2rad(deg)
    c, s = np.cos(t), np.sin(t)
    m = np.array([[c, -s, 0], [s, c, 0]], np.float32)
    m[:, 2] = np.array([cx, cy]) - m[:, :2] @ np.array([cx, cy])
    return cv2.warpAffine(img, m, (img.shape[1], img.shape[0]), flags=cv2.INTER_NEAREST, borderValue=(0, 0, 0, 0))


def offsets(frames, pet):
    """For every frame: how far the head moved (dx, dy) and tilted (degrees) from frame 0, and how well it
    matched. Found by turning the head of frame 0 (with its ears, horns or crest) and sliding it over the frame."""
    f0 = frames[0]
    h, w = f0.shape[:2]
    x, y, hw = head_of(pet)
    t, b, l, r = max(0, int(y - .45 * hw)), min(h, int(y + .55 * hw)), max(0, int(x - .6 * hw)), min(w, int(x + .6 * hw))
    tpls = {}
    def tpl(deg):
        if deg not in tpls:
            win = turned(f0, x, y, deg)[t:b, l:r]
            m = (win[..., 3] > 60).astype(np.float32)
            tpls[deg] = (np.dstack([win[..., :3] * m[..., None], m * 255]), max(1.0, m.sum()))
        return tpls[deg]
    out = []
    for fr in frames:
        pad = np.zeros((h + 2 * REACH, w + 2 * REACH, 4), np.float32)
        pad[REACH:REACH + h, REACH:REACH + w] = fr
        seen = pad[..., 3:] > 60
        img = np.dstack([pad[..., :3] * seen, seen * 255.0]).astype(np.float32)
        best = None
        def look(deg):
            nonlocal best
            tp, n = tpl(deg)
            res = cv2.matchTemplate(img, tp, cv2.TM_SQDIFF) / (n * 255 * 255)
            yy, xx = np.mgrid[0:res.shape[0], 0:res.shape[1]]
            dx, dy = xx - (l + REACH), yy - (t + REACH)
            res = res + 0.00002 * (dx * dx + dy * dy) + 0.0004 * abs(deg)
            k = np.unravel_index(np.argmin(res), res.shape)
            if best is None or res[k] < best[0]:
                best = (float(res[k]), int(dx[k]), int(dy[k]), deg)
        for deg in range(-TURN, TURN + 1, 3):
            look(deg)
        for deg in (best[3] - 2, best[3] - 1, best[3] + 1, best[3] + 2):
            look(deg)
        out.append((best[1], best[2], best[3], best[0]))
    return out


def clean(found):
    """Drop frames the matcher could not read (head hidden by an effect, or a lone jump) and fill them in
    from the nearest good frames on each side. Tilts are steadied so the hat does not shiver."""
    n = len(found)
    far = lambda a, b: abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2]) / 3
    bad = [f[3] > 0.95 for f in found]
    for i in range(n):
        prev, nxt = found[i - 1], found[(i + 1) % n]
        if far(found[i], prev) > 10 and far(found[i], nxt) > 10 and far(prev, nxt) < 6:
            bad[i] = True
    bad[0] = False
    out = []
    for i in range(n):
        if not bad[i]:
            out.append(list(found[i][:3])); continue
        a = next(j for j in range(i, -n, -1) if not bad[j % n])
        b = next(j for j in range(i, i + n) if not bad[j % n])
        t = (i - a) / (b - a)
        pa, pb = found[a % n], found[b % n]
        out.append([round(pa[k] + (pb[k] - pa[k]) * t) for k in range(3)])
    tilts = [sorted((out[i - 1][2], out[i][2], out[(i + 1) % n][2]))[1] for i in range(n)]
    for i in range(n):
        out[i][2] = 0 if abs(tilts[i]) < 4 else tilts[i]
    out[0] = [0, 0, 0]
    return [tuple(f) for f in out]


def main():
    table = {}
    jobs = []
    pets = os.path.join(ROOT, 'assets', 'pets')
    for pet in sorted(os.listdir(pets)):
        d = os.path.join(pets, pet, '03_spritesheet')
        if not os.path.isdir(d):
            continue
        for state in ('idle', 'attack'):
            gif = os.path.join(d, f'{pet}_{state}.webp')
            strip = os.path.join(d, f'{pet}_{state}_strip.webp')
            if os.path.exists(gif) and os.path.exists(strip):
                jobs.append((pet, state, gif, strip, f'/assets/pets/{pet}/03_spritesheet/'))
    # Sparky and Kitsune: their strips are not the GIF's exact frames, so a strip is cut from the GIF.
    for pet in ('sparky', 'kitsune'):
        gif = os.path.join(ROOT, 'assets', f'{pet}_idle.webp')
        jobs.append((pet, 'idle', gif, None, '/assets/'))
    for pet, state, gif, strip, url in jobs:
        if not head_of(pet):
            continue  # no hat goes on this one
        frames, durations = gif_frames(gif)
        if strip is None:
            strip = os.path.join(ROOT, 'assets', f'{pet}_idle_gear_strip.webp')
            if not os.path.exists(strip):
                Image.fromarray(np.concatenate(frames, axis=1).astype(np.uint8)).save(strip, lossless=True, method=6)
        found = clean(offsets(frames, pet))
        for frame, fix in FIXES.get(f'{pet}/{state}', {}).items():
            found[int(frame)] = tuple(fix)
        h, w = frames[0].shape[:2]
        table[url + os.path.basename(gif)] = {
            'strip': url + os.path.basename(strip),
            'w': w, 'h': h, 'ms': durations,
            'd': [v for x, y, _ in found for v in (x, y)],
            'r': [r for _, _, r in found],
        }
        print(f'{pet:16s} {state:6s}', ' '.join(f'{x},{y},{r}' for x, y, r in found), flush=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('// Built by tools/build_pet_gear_frames.py: do not edit by hand.\n')
        f.write('// For each pet GIF: the strip with the same frames, frame size, frame times (ms)\n')
        f.write('// and, per frame, how far the head moved from frame 0 (d: dx, dy pairs, image pixels) and how far it tilted\n')
        f.write('// about the brow line (r: degrees, clockwise).\n')
        f.write('window.PetGearFrames = ' + json.dumps(table, separators=(',', ':')).replace('},"', '},\n"') + ';\n')


if __name__ == '__main__':
    main()
