#!/usr/bin/env python3
"""Records what people say in the game: reads public/js/data/lines.js, writes public/voices/.

The voices come from Kokoro (82M, Apache 2.0, https://huggingface.co/hexgrad/Kokoro-82M),
run through kokoro-onnx. They are nobody's real voice. You need Node, ffmpeg, and:

    pip install kokoro-onnx numpy
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

    python3 tools/voices.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin

Clips it has made before are kept in --cache, so only new or changed lines take time.
"""
import argparse, hashlib, json, os, re, subprocess, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RATE = 24000
# id: role, woman, mixture of Kokoro voices, speed, pitch, language
CAST = {
    'm1': ('civ', 0, {'am_michael': 1}, 1.04, 1.00, 'en-us'),
    'm2': ('civ', 0, {'am_puck': 0.75, 'am_michael': 0.25}, 0.97, 1.02, 'en-us'),
    'm3': ('civ', 0, {'bm_george': 0.7, 'bm_fable': 0.3}, 1.04, 1.00, 'en-gb'),
    'f1': ('civ', 1, {'af_heart': 1}, 1.04, 1.00, 'en-us'),
    'f2': ('civ', 1, {'af_bella': 1}, 1.05, 0.98, 'en-us'),
    'f3': ('civ', 1, {'bf_emma': 1}, 1.06, 1.00, 'en-gb'),
    'c1': ('cop', 0, {'am_fenrir': 0.7, 'am_onyx': 0.3}, 1.08, 1.00, 'en-us'),
    'c2': ('cop', 0, {'am_michael': 0.4, 'am_eric': 0.6}, 1.08, 0.97, 'en-us'),
    'c3': ('cop', 1, {'af_kore': 0.6, 'af_sarah': 0.4}, 1.08, 1.00, 'en-us'),
    'h1': ('hard', 0, {'am_onyx': 0.6, 'am_fenrir': 0.4}, 1.02, 0.93, 'en-us'),
    'h2': ('hard', 0, {'em_alex': 0.4, 'am_fenrir': 0.6}, 1.04, 0.98, 'en-us'),
    'h3': ('hard', 1, {'af_aoede': 0.6, 'ef_dora': 0.4}, 1.04, 0.96, 'en-us'),
    'mc': ('mc', 0, {'am_fenrir': 0.5, 'bm_george': 0.5}, 1.00, 0.96, 'en-us'),  # the man at the microphone in the Cauldron
    'tv': ('tv', 1, {'af_bella': 0.6, 'af_nova': 0.4}, 1.12, 1.04, 'en-us'),  # Vicky, Channel 6
}
COP = re.compile(r'^(cop|you$|search$|siege$|raid$|post$|hello police$)')
HARD = re.compile(r'^(cal |rig |jack |gold |ring spot$|van|guard$|yield$|gang)')
SHOW = re.compile(r'^(ring|tv) (?!spot$)')
ALSO = {'bump', 'dodge', 'hands', 'mugged', 'boom'}  # everybody says these, the hard ones too


def lines():
    js = "import('file://' + process.argv[1]).then((m) => console.log(JSON.stringify([m.SAY, m.TALKS])))"
    return json.loads(subprocess.run(['node', '-e', js, os.path.join(ROOT, 'public/js/data/lines.js')], check=True, capture_output=True, text=True).stdout)


def casting(say, talks):
    """Who says what: every line gets a man and a woman, short rows get two of each."""
    of = lambda role, f: [v for v, c in CAST.items() if c[0] == role and c[1] == f]
    jobs = {v: {} for v in CAST}
    for k, L in say.items():
        if k.startswith(('deal ', 'me ')):  # the fences and the players only exist as real recordings: tools/swap-voice.py
            continue
        roles = [{'ring': 'mc', 'tv': 'tv'}[k.split()[0]]] if SHOW.match(k) else ['cop'] if COP.match(k) else ['hard'] if HARD.match(k) else ['civ', 'hard'] if k in ALSO else ['civ']
        for role in roles:
            for f in (0, 1):
                V = of(role, f)
                if not V:
                    continue
                if k.startswith('chat '):
                    for t in L:
                        jobs[V[int(k[5:]) % len(V)]][t] = k
                    continue
                n = 2 if len(L) <= 5 and not k.startswith('hello ') else 1
                for i, t in enumerate(L):
                    for j in range(min(n, len(V))):
                        jobs[V[(i + j + len(k)) % len(V)]][t] = k
    M, F, cast = of('civ', 0), of('civ', 1), []
    for i, q in enumerate(talks):
        w = q['who']
        c = [M[i % 3], F[(i // 2) % 3]] if w == 'mf' else [M[i % 3], M[(i + 1) % 3]] if w == 'mm' else [F[i % 3], F[(i + 1) % 3]]
        cast.append(c)
        for n, t in q['say']:
            jobs[c[n]].setdefault(t, 'talk')
    return jobs, cast


def plain(t):
    return re.sub(r'\s+', ' ', t.replace('’', "'").replace('“', '"').replace('”', '"').replace('…', '...')).strip()


def resample(x, k):
    n = int(len(x) / k)
    return np.interp(np.arange(n) * k, np.arange(len(x)), x).astype(np.float32) if abs(k - 1) > 1e-3 else x


def shape(x, key, loud):
    """Cuts the silence, evens out the level, and gives shouting some edge."""
    e = np.convolve(np.abs(x), np.ones(240) / 240, 'same')
    on = np.flatnonzero(e > max(0.004, e.max() * 0.03))
    x = x[max(0, on[0] - 480):min(len(x), on[-1] + 1900)] if len(on) else x
    f = np.fft.rfft(x)
    hz = np.fft.rfftfreq(len(x), 1 / RATE)
    g = 1 / (1 + (90 / np.maximum(hz, 1)) ** 4)
    if loud:
        g = g * (1 + 0.75 * np.exp(-((np.log2(np.maximum(hz, 1) / 2300)) ** 2) / 0.9)) / (1 + (120 / np.maximum(hz, 1)) ** 2)
    if key == 'home sleep':
        g = g / (1 + (hz / 2600) ** 4)
    x = np.fft.irfft(f * g, len(x))
    r = np.sqrt(np.mean(x[np.abs(x) > 0.01] ** 2)) if np.any(np.abs(x) > 0.01) else 1
    x = x * ((0.2 if loud else 0.05 if key == 'home sleep' else 0.14) / max(r, 1e-4))
    x = np.tanh(x * (1.7 if loud else 1.15)) / (1.25 if loud else 1.1)
    x = x * min(1, 0.93 / max(1e-4, np.abs(x).max()))
    n = min(len(x) // 4, 240)
    x[:n] *= np.linspace(0, 1, n)
    x[-n:] *= np.linspace(1, 0, n)
    return x.astype(np.float32)


def mp3(x):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '32k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', '-f', 'mp3', '-'], input=x.tobytes(), check=True, capture_output=True)
    return r.stdout


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('--model', required=True)
    p.add_argument('--voices', required=True)
    p.add_argument('--cache', default=os.path.join(ROOT, '.voices'))
    p.add_argument('--only', help='only these voices, with commas; records them without writing the files')
    p.add_argument('--threads', type=int, default=4)
    a = p.parse_args()
    say, talks = lines()
    jobs, cast = casting(say, talks)
    os.makedirs(a.cache, exist_ok=True)
    todo = {}
    for v, L in jobs.items():
        c = CAST[v]
        for t, k in L.items():
            loud = '!' in t and k != 'home sleep'
            h = hashlib.sha1(json.dumps([c, plain(t), k == 'home sleep', loud, 3]).encode()).hexdigest()[:16]
            todo.setdefault(v, []).append((t, k, loud, os.path.join(a.cache, f'{v}-{h}.mp3')))
    total = sum(map(len, todo.values()))
    print(f'{len(set(t for L in jobs.values() for t in L))} lines, {total} recordings', flush=True)
    K = None
    for v in (a.only.split(',') if a.only else CAST):
        role, f, mix, speed, pitch, lang = CAST[v]
        for t, k, loud, path in todo.get(v, []):
            if os.path.exists(path):
                continue
            if K is None:
                import onnxruntime as ort
                from kokoro_onnx import Kokoro
                o = ort.SessionOptions()
                o.intra_op_num_threads = a.threads
                K = Kokoro.from_session(ort.InferenceSession(a.model, o, providers=['CPUExecutionProvider']), a.voices)
            style = sum(K.get_voice_style(n) * w for n, w in mix.items())
            up = pitch * (1.05 if loud else 1)
            x, sr = K.create(plain(t), voice=style, speed=min(1.4, speed * (1.08 if loud else 0.88 if k == 'home sleep' else 1) / up), lang=lang)
            b = mp3(shape(resample(np.asarray(x, np.float32), up), k, loud))
            with open(path + '.part', 'wb') as o:
                o.write(b)
            os.replace(path + '.part', path)
        print(v, len(todo.get(v, [])), 'done', flush=True)
    if a.only:
        return
    out = os.path.join(ROOT, 'public/voices')
    os.makedirs(out, exist_ok=True)
    text = sorted(set(t for L in jobs.values() for t in L))
    no = {t: i for i, t in enumerate(text)}
    D = {'lines': text, 'talks': cast, 'voices': {}}
    for v, L in todo.items():
        blob, C = b'', {}
        for t, k, loud, path in L:
            b = open(path, 'rb').read()
            C[no[t]] = [len(blob), len(b), round(len(b) / 4)]  # 32 kbit/s: four bytes a millisecond
            blob += b
        with open(os.path.join(out, v + '.mp3'), 'wb') as o:
            o.write(blob)
        D['voices'][v] = {'role': CAST[v][0], 'f': CAST[v][1], 'v': hashlib.sha1(blob).hexdigest()[:8], 'c': C}
        print(v, len(C), 'lines', round(len(blob) / 1024), 'KB')
    with open(os.path.join(out, 'index.json'), 'w', encoding='utf8') as o:
        json.dump(D, o, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    sys.exit(main())
