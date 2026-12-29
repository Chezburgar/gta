#!/usr/bin/env python3
"""Puts better recordings into one of the voices in public/voices, line by line.

    python3 tools/swap-voice.py tv folder/

The folder holds the recordings, one line each, and a lines.json that says who says what:
{"take1.wav": "Look at them go!", ...}. The words have to be exactly those in
public/js/data/lines.js. Lines that aren't in the folder keep the recording they have.
Needs numpy and ffmpeg. Running tools/voices.py afterwards would replace these with
computer voices again, so run this one last.
"""
import hashlib, json, os, subprocess, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, RATE, KBPS = os.path.join(ROOT, 'public/voices'), 24000, 48


def read(p):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ar', str(RATE), '-ac', '1', '-f', 'f32le', '-'], check=True, capture_output=True).stdout, np.float32)


def level(x, loud):
    """Cuts the silence at both ends and evens out the loudness, without touching the sound."""
    e = np.convolve(np.abs(x), np.ones(240) / 240, 'same')
    on = np.flatnonzero(e > max(0.003, e.max() * 0.02))
    x = x[max(0, on[0] - 400):min(len(x), on[-1] + 1600)].astype(np.float64)
    x = x * (0.2 if loud else 0.14) / max(1e-4, np.sqrt(np.mean(x[np.abs(x) > 0.01] ** 2)))
    a = np.abs(x)
    x = np.where(a > 0.55, np.sign(x) * (0.55 + 0.25 * np.tanh((a - 0.55) / 0.25)), x)
    n = min(len(x) // 4, 200)
    x[:n] *= np.linspace(0, 1, n)
    x[-n * 2:] *= np.linspace(1, 0, n * 2)
    return x.astype(np.float32)


def mp3(x):
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', '-f', 'mp3', '-'], input=x.tobytes(), check=True, capture_output=True).stdout


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    voice, folder = sys.argv[1:]
    with open(os.path.join(OUT, 'index.json'), encoding='utf8') as f:
        D = json.load(f)
    if voice not in D['voices']:
        sys.exit(f'There is no voice "{voice}". There are: ' + ', '.join(D['voices']))
    with open(os.path.join(folder, 'lines.json'), encoding='utf8') as f:
        new = json.load(f)
    V, no = D['voices'][voice], {t: i for i, t in enumerate(D['lines'])}
    with open(os.path.join(OUT, voice + '.mp3'), 'rb') as f:
        old = f.read()
    clips = {int(i): (old[c[0]:c[0] + c[1]], c[2]) for i, c in V['c'].items()}
    for name, text in new.items():
        if text not in no:
            no[text] = len(D['lines'])
            D['lines'].append(text)
        x = level(read(os.path.join(folder, name)), '!' in text)
        clips[no[text]] = (mp3(x), round(len(x) / RATE * 1000))
    blob, C = b'', {}
    for i, (b, ms) in clips.items():
        C[i] = [len(blob), len(b), ms]
        blob += b
    V['c'], V['v'] = C, hashlib.sha1(blob).hexdigest()[:8]
    with open(os.path.join(OUT, voice + '.mp3'), 'wb') as f:
        f.write(blob)
    with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf8') as f:
        json.dump(D, f, ensure_ascii=False, separators=(',', ':'))
    print(voice, len(new), 'new lines,', len(C), 'in all,', round(len(blob) / 1024), 'KB')


if __name__ == '__main__':
    main()
