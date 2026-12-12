"""Build public/js/pet-gear-frames.js: where each pet's head is in every frame of its animations.

Hats (public/js/pet-gear.js) are drawn over the pet. A GIF cannot tell the page which frame it is
showing, so a hat on a GIF stays put while the head bobs. Instead, while a hat is worn, the page
plays the pet from a strip of the same frames and moves the hat by the offsets written here.

For every frame this finds how far the head moved from frame 0, by sliding the head of frame 0
over the frame and keeping the best match. Offsets are in the image's own pixels.
Run from the repo root: python tools/build_pet_gear_frames.py   (needs Pillow and numpy)
"""
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public')
OUT = os.path.join(ROOT, 'js', 'pet-gear-frames.js')
REACH = 22  # largest shift searched, in pixels

# Same hand-placed heads as TWEAKS in pet-gear.js (x = head centre, y = head top, w = head width).
HEADS = {
    'pyra_phoenix': (0.56, 0.35, 0.25),
    'kim_quy_turtle': (0.83, 0.665, 0.19),
    'astra_stag': (0.625, 0.38, 0.18),
}
# Frames where the matcher is fooled (a flash, a spin) get their offset by hand: {(pet, state): {frame: (dx, dy)}}.
FIXES = json.load(open(os.path.join(os.path.dirname(__file__), 'pet_gear_frame_fixes.json'), encoding='utf-8')) \
    if os.path.exists(os.path.join(os.path.dirname(__file__), 'pet_gear_frame_fixes.json')) else {}


def gif_frames(path):
    g = Image.open(path)
    out, durations = [], []
    try:
        while True:
            out.append(np.array(g.convert('RGBA')))
            durations.append(g.info.get('duration') or 100)
            g.seek(g.tell() + 1)
    except EOFError:
        pass
    return out, durations


def head_box(frame, key):
    h, w = frame.shape[:2]
    if key in HEADS:
        x, y, hw = HEADS[key]
        cx, top, width = x * w, y * h, hw * w
        return int(top - 0.1 * width), int(top + 0.8 * width), int(cx - width / 2), int(cx + width / 2)
    a = frame[..., 3] > 60
    rows = a.sum(1)
    ys = np.nonzero(rows)[0]
    top0, bottom = ys[0], ys[-1]
    tall = bottom - top0 + 1
    widest = rows[top0:top0 + int(np.ceil(tall * 0.45))].max()
    top = top0
    while rows[top] < widest * 0.4:
        top += 1
    band = max(2, round(tall * 0.15))
    xs = np.nonzero(a[top:min(bottom, top + band) + 1])[1]
    cx = xs.mean()
    width = max(tall * 0.25, min(tall * 0.6, (np.ptp(np.nonzero(a.any(0))[0]) + 1) * 0.6))
    return top0, int(top + max(12, tall * 0.3)), int(cx - width / 2), int(cx + width / 2)


def offsets(frames, key):
    f0 = frames[0].astype(np.int32)
    h, w = f0.shape[:2]
    t, b, l, r = head_box(frames[0], key)
    t, b, l, r = max(0, t), min(h, b), max(0, l), min(w, r)
    tpl = f0[t:b, l:r]
    ta = tpl[..., 3] > 60
    out = []
    for fr in frames:
        pad = np.zeros((h + 2 * REACH, w + 2 * REACH, 4), np.int32)
        pad[REACH:REACH + h, REACH:REACH + w] = fr
        best = None
        for dy in range(-REACH, REACH + 1):
            for dx in range(-REACH, REACH + 1):
                win = pad[REACH + t + dy:REACH + b + dy, REACH + l + dx:REACH + r + dx]
                wa = win[..., 3] > 60
                both = ta & wa
                colour = np.abs(win[..., :3] - tpl[..., :3]).sum(-1)[both].sum() / 255
                score = np.count_nonzero(ta ^ wa) * 3 + colour + 0.05 * (dx * dx + dy * dy)
                if best is None or score < best[0]:
                    best = (score, dx, dy)
        out.append((best[1], best[2], best[0] / max(1, np.count_nonzero(ta))))
    return out


def clean(found):
    """Drop frames the matcher could not read (head hidden by an effect, or a lone jump) and fill them in
    from the nearest good frames on each side."""
    n = len(found)
    far = lambda a, b: abs(a[0] - b[0]) + abs(a[1] - b[1])
    bad = [s > 0.95 for _, _, s in found]
    for i in range(n):
        prev, nxt = found[i - 1], found[(i + 1) % n]
        if far(found[i], prev) > 10 and far(found[i], nxt) > 10 and far(prev, nxt) < 6:
            bad[i] = True
    bad[0] = False
    out = []
    for i in range(n):
        if not bad[i]:
            out.append(found[i][:2]); continue
        a = next(j for j in range(i, -n, -1) if not bad[j % n])
        b = next(j for j in range(i, i + n) if not bad[j % n])
        t = (i - a) / (b - a)
        pa, pb = found[a % n], found[b % n]
        out.append((round(pa[0] + (pb[0] - pa[0]) * t), round(pa[1] + (pb[1] - pa[1]) * t)))
    return out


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
        frames, durations = gif_frames(gif)
        if strip is None:
            strip = os.path.join(ROOT, 'assets', f'{pet}_idle_gear_strip.webp')
            Image.fromarray(np.concatenate(frames, axis=1)).save(strip, lossless=True, method=6)
        found = clean(offsets(frames, pet))
        for frame, fix in FIXES.get(f'{pet}/{state}', {}).items():
            found[int(frame)] = tuple(fix)
        h, w = frames[0].shape[:2]
        table[url + os.path.basename(gif)] = {
            'strip': url + os.path.basename(strip),
            'w': w, 'h': h, 'ms': durations,
            'd': [v for pair in found for v in pair],
        }
        print(f'{pet:16s} {state:6s}', ' '.join(f'{x},{y}' for x, y in found), flush=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('// Built by tools/build_pet_gear_frames.py: do not edit by hand.\n')
        f.write('// For each pet GIF: the strip with the same frames, frame size, frame times (ms)\n')
        f.write('// and, per frame, how far the head moved from frame 0 (dx, dy pairs, image pixels).\n')
        f.write('window.PetGearFrames = ' + json.dumps(table, separators=(',', ':')).replace('},"', '},\n"') + ';\n')


if __name__ == '__main__':
    main()
