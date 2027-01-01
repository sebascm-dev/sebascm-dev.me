"""Banda sonora del promo: música original, efectos y voz, con cada golpe donde lo pide la imagen.

Uso: python -I score.py <carpeta con sonido.json>   → musica.wav, efectos.wav, voz.wav y mezcla*.wav
Todo se sintetiza aquí: no hay muestras ajenas ni licencias. Misma entrada, mismo sonido.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
rng = np.random.default_rng(7)
TAU = 2 * np.pi


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def seconds(n):
    return np.arange(int(n * SR)) / SR


def band(x, lo=None, hi=None, order=2):
    nyq = SR / 2
    if lo and hi:
        return sosfilt(butter(order, [lo / nyq, min(hi, nyq * 0.98) / nyq], "band", output="sos"), x, axis=0)
    if lo:
        return sosfilt(butter(order, lo / nyq, "high", output="sos"), x, axis=0)
    return sosfilt(butter(order, min(hi, nyq * 0.98) / nyq, "low", output="sos"), x, axis=0)


def put(bus, x, at, gain=1.0, pan=0.0):
    """Suma x en el bus. Un sonido mono se coloca con pan (−1 izquierda, 1 derecha)."""
    i = int(round(at * SR))
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), len(bus) - i)
    if n <= 0:
        return
    if x.ndim == 1:
        a = (pan + 1) * np.pi / 4
        bus[i : i + n, 0] += x[:n] * gain * np.cos(a) * 1.414
        bus[i : i + n, 1] += x[:n] * gain * np.sin(a) * 1.414
    else:
        bus[i : i + n] += x[:n] * gain


# ------------------------------------------------------------------ percusión
def kick():
    t = seconds(0.34)
    f = 46 + 118 * np.exp(-t / 0.021) + 40 * np.exp(-t / 0.085)
    body = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.125)
    click = band(rng.standard_normal(len(t)), 2200, 9000) * np.exp(-t / 0.0035)
    return np.tanh((body * 1.5 + click * 0.24) * 1.5) * 0.9 * np.minimum(1, (0.34 - t) / 0.03)


def clap():
    t = seconds(0.3)
    n = band(rng.standard_normal((len(t), 2)), 900, 6800)
    env = sum(np.where(t >= d, np.exp(-(t - d) / 0.007), 0) for d in (0, 0.011, 0.022)) * 0.5 + np.where(t >= 0.03, np.exp(-(t - 0.03) / 0.062), 0)
    return n * env[:, None] * 0.55


def hat(length, tau):
    t = seconds(length)
    return band(rng.standard_normal(len(t)), 7600, 16500) * np.exp(-t / tau) * 0.5


def snare_roll(beat, beats):
    out = np.zeros((int((beats * beat + 0.3) * SR), 2))
    at, step = 0.0, beat / 2
    while at < beats * beat - 0.01:
        k = at / (beats * beat)
        t = seconds(0.12)
        x = band(rng.standard_normal(len(t)), 1200, 8500) * np.exp(-t / 0.03) + np.sin(TAU * (190 + 60 * k) * t) * np.exp(-t / 0.03) * 0.5
        put(out, x, at, 0.12 + 0.42 * k**1.6)
        step = beat / 2 if k < 0.4 else beat / 4 if k < 0.75 else beat / 8
        at += step
    return out


# ------------------------------------------------------------------ sintetizadores
def saw(f, t, phase):
    """Diente de sierra sin los agudos que chirrían (PolyBLEP)."""
    dt = f / SR
    p = (f * t + phase) % 1.0
    y = 2 * p - 1
    a, b = p < dt, p > 1 - dt
    u = p[a] / dt
    y[a] -= u + u - u * u - 1
    u = (p[b] - 1) / dt
    y[b] -= u * u + u + u + 1
    return y


def chord_hit(notes, length, cutoff, attack=0.004, release=0.09, spread=0.011):
    t = seconds(length + release)
    out = np.zeros((len(t), 2))
    for m in notes:
        for v, det in enumerate((-1, -0.45, 0.1, 0.55, 1)):
            x = saw(hz(m) * (1 + det * spread), t, rng.random())
            side = (-1) ** v * (0.25 + 0.15 * v)
            out[:, 0] += x * (1 - max(0, side))
            out[:, 1] += x * (1 + min(0, side))
    env = np.minimum(1, t / attack) * np.where(t < length, 1, np.exp(-(t - length) / (release / 4)))
    return band(out, 170, cutoff) * env[:, None] / (len(notes) * 3.1)


def pluck(m, length=0.34, bright=1.0):
    """Campana de madera y cristal: dos operadores que se apagan deprisa."""
    t = seconds(length)
    f = hz(m)
    mod = np.sin(TAU * f * 3.0 * t) * np.exp(-t / 0.045) * 2.1 * bright
    x = np.sin(TAU * f * t + mod) * np.exp(-t / 0.115) + 0.32 * np.sin(TAU * 2 * f * t) * np.exp(-t / 0.06)
    return x * np.minimum(1, t / 0.0015) * np.minimum(1, (length - t) / 0.02)


def bass(m, length):
    t = seconds(length)
    f = hz(m)
    x = np.sin(TAU * f * t) * 0.85 + band(saw(f, t, 0.0) + 0.6 * saw(f * 1.004, t, 0.4), hi=620) * 0.42
    return np.tanh(x * 1.25) * np.minimum(1, t / 0.004) * np.minimum(1, (length - t) / 0.018) * np.exp(-t / 0.7)


def noise_sweep(length, lo, hi, rise=True):
    """Ruido que sube (o baja) por bloques de filtro cruzados."""
    n = int(length * SR)
    x, out = rng.standard_normal((n, 2)), np.zeros((n, 2))
    k = np.linspace(0, 1, n)
    steps = 9
    for i in range(steps):
        c = i / (steps - 1)
        f = lo * (hi / lo) ** c
        w = np.clip(1 - np.abs((k if rise else 1 - k) - c) * (steps - 1), 0, 1)
        out += band(x, f * 0.7, f * 1.5) * w[:, None]
    return out


def riser(length):
    t = seconds(length)
    k = t / length
    x = noise_sweep(length, 500, 9000) * (k**2.2)[:, None] * 0.7
    f = 220 * 2 ** (k * 2)
    tone = np.sin(TAU * np.cumsum(f) / SR) + 0.5 * np.sin(TAU * np.cumsum(f * 1.5) / SR)
    x += (tone * k**2.6 * 0.16)[:, None]
    return x * np.minimum(1, (length - t) / 0.012)[:, None]


def boom():
    t = seconds(1.7)
    f = 38 + 70 * np.exp(-t / 0.06)
    low = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.42)
    crash = band(rng.standard_normal((len(t), 2)), 2600, 13000) * np.exp(-t / 0.36)[:, None] * 0.2
    smack = band(rng.standard_normal(len(t)), 180, 2400) * np.exp(-t / 0.03) * 0.5
    return np.tanh(low * 1.6 + smack)[:, None] * 0.8 * np.ones((1, 2)) + crash


def tap():
    t = seconds(0.09)
    f = 950 + 1300 * np.exp(-t / 0.006)
    return np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.014) + band(rng.standard_normal(len(t)), 3000, 9000) * np.exp(-t / 0.0022) * 0.5


def key():
    t = seconds(0.04)
    return band(rng.standard_normal(len(t)), 1800, 6000) * np.exp(-t / 0.004)


def whoosh(length, top, peak=0.45):
    t = seconds(length)
    k = t / length
    env = np.where(k < peak, (k / peak) ** 2.2, np.exp(-(k - peak) / 0.17))
    x = noise_sweep(length, 260, top, True) * env[:, None]
    drift = np.linspace(-0.5, 0.5, len(t))
    return np.stack([x[:, 0] * (1 - np.maximum(0, drift)), x[:, 1] * (1 + np.minimum(0, drift))], 1) * np.minimum(1, (length - t) / 0.03)[:, None]


def lifted():
    """Una pieza que se despega: aire corto y nota que sube."""
    t = seconds(0.26)
    f = 330 * 2 ** (np.minimum(1, t / 0.12) * 0.9)
    return np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.06) * np.minimum(1, t / 0.005) * 0.6


def shimmer(root):
    out = np.zeros((int(2.2 * SR), 2))
    for i, n in enumerate((0, 7, 12, 16, 19, 24, 28)):
        put(out, pluck(root + 24 + n, 0.9, 0.5), i * 0.048, 0.3 - i * 0.02, (-1) ** i * 0.6)
    return out


def thump():
    t = seconds(0.22)
    f = 70 + 130 * np.exp(-t / 0.018)
    return np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.06) + band(rng.standard_normal(len(t)), 700, 3500) * np.exp(-t / 0.012) * 0.35


def room(length, tau, lo=260, hi=8500):
    t = seconds(length)
    ir = band(rng.standard_normal((len(t), 2)), lo, hi) * np.exp(-t / tau)[:, None]
    return ir / np.sqrt((ir**2).sum(0).mean())


def wet(x, ir):
    return np.stack([fftconvolve(x[:, c], ir[:, c])[: len(x)] for c in (0, 1)], 1)


# ------------------------------------------------------------------ estilos
STYLES = {
    # acordes (notas sobre la raíz), bajo, melodía en grados de la pentatónica y timbre
    "impulso": {"root": 54, "chords": [(0, 3, 7, 10), (-4, 0, 3, 7), (3, 7, 10, 14), (-2, 2, 5, 10)], "low": (0, -4, 3, -2), "tune": (12, 15, 19, 22, 19, 15, 17, 19), "cut": 5200, "swing": 0.0},
    "brillo": {"root": 50, "chords": [(0, 4, 7, 14), (-1, 4, 7, 11), (-3, 0, 4, 9), (-5, 2, 7, 11)], "low": (0, -1, -3, -5), "tune": (12, 16, 19, 21, 24, 21, 19, 14), "cut": 6400, "swing": 0.06},
    "noche": {"root": 57, "chords": [(0, 3, 7, 14), (-4, 0, 3, 10), (-7, -2, 5, 8), (-5, 2, 5, 10)], "low": (0, -4, -7, -5), "tune": (12, 19, 15, 24, 22, 19, 15, 14), "cut": 3800, "swing": 0.0},
}
CALM, FULL = {"hook", "pains"}, {"use", "word", "trio", "wall", "cloud"}


def compose(plan, total):
    style, beat = STYLES[plan["music"]], plan["beat"] / 60
    shots = [{**s, "at": s["from"] / 60, "to": (s["from"] + s["frames"]) / 60} for s in plan["shots"]]
    reveal = next((s for s in shots if s["kind"] == "reveal"), None)
    drop = plan["drop"] / 60 if plan.get("drop") is not None else shots[0]["at"]
    end = next((s for s in shots if s["kind"] == "end"), None)
    land = plan["land"] / 60 if plan.get("land") is not None else total
    bus = {n: np.zeros((int(total * SR), 2)) for n in ("drums", "bass", "chords", "pluck", "fx")}
    root, K, C, H, O = style["root"], kick(), clap(), hat(0.07, 0.016), hat(0.24, 0.07)
    kicks = []
    count = int(np.ceil(total / beat))
    # La rejilla se cuenta desde el estallido: ahí cae siempre un primer tiempo.
    shift = round(drop / beat)

    def kind(t):
        return next((s for s in reversed(shots) if s["at"] <= t + 0.01), shots[0])

    for n in range(count):
        t = n * beat
        shot, bar = kind(t), (n - shift) // 4 % 4
        name, pos = shot["kind"], (n - shift) % 4
        chord = [root + c for c in style["chords"][bar]]
        low = root + style["low"][bar] - 12
        calm = name in CALM or (name == "reveal" and t < drop - 0.01)
        late = end and t >= land + 4 * beat - 0.01
        if calm:
            # Contenido: latido, tictac y un acorde cerrado que se va abriendo.
            k = (t - shots[0]["at"]) / max(drop, 1e-6)
            if name != "reveal":
                put(bus["drums"], K, t, 0.34 + 0.2 * k)
                for h in range(2):
                    put(bus["drums"], H, t + h * beat / 2, 0.16 + 0.12 * k, 0.3 if h else -0.3)
                for s in range(4):
                    put(bus["pluck"], pluck(root + style["tune"][(n * 4 + s) % 8] - 12, 0.3, 0.45), t + s * beat / 4, 0.1 + 0.14 * k + (0.06 if s == 0 else 0), (-1) ** s * 0.35)
            if n % 2 == 0:
                put(bus["chords"], chord_hit(chord, beat * 1.9, 500 + 1500 * k, 0.12, 0.3), t, 0.5)
            continue
        if name == "beats":
            # Silencio y golpe: cada palabra, un acorde entero.
            hit = any(abs(f / 60 - t) < 0.02 for f in plan["hits"])
            if hit:
                put(bus["drums"], K, t, 1.0)
                put(bus["drums"], C, t, 0.7)
                kicks.append(t)
                put(bus["chords"], chord_hit([*chord, chord[0] + 12], beat * 0.85, 7800), t, 1.15)
                put(bus["bass"], bass(low, beat * 1.3), t, 1.0)
                put(bus["chords"], chord_hit(chord, beat * 0.3, 7800), t + beat * 0.75, 0.9)
                put(bus["drums"], K, t + beat * 0.75, 0.85)
                put(bus["fx"], boom() * 0.5, t, 0.7)
            else:
                put(bus["bass"], bass(low, beat * 0.45), t + beat / 2, 0.9)
                put(bus["drums"], C, t + beat / 2, 0.55)
                for s in range(4):
                    put(bus["drums"], H, t + s * beat / 4, 0.34 + 0.08 * s, (-1) ** s * 0.4)
            continue
        if late:
            continue
        peak = name == "wall" or name == "word"
        put(bus["drums"], K, t, 1.0)
        kicks.append(t)
        if pos % 2 == 1:
            put(bus["drums"], C, t, 0.62)
        put(bus["drums"], O, t + beat / 2, 0.34, 0.15)
        for s in range(4):
            put(bus["drums"], H, t + (s + (style["swing"] if s % 2 else 0)) * beat / 4, 0.2 if s % 2 else 0.12, (-1) ** s * 0.45)
        # Bajo a contratiempo, que es lo que empuja.
        for at, size, up in ((0.5, 0.42, 0), (0.75, 0.22, 12 if pos == 3 else 0)):
            put(bus["bass"], bass(low + up, beat * size), t + at * beat, 0.8)
        # Acordes cortados: uno y su respuesta.
        for at, size in ((0, 0.55), (0.75, 0.3)) if pos % 2 == 0 else ((0.5, 0.42),):
            put(bus["chords"], chord_hit(chord, beat * size, style["cut"] * (1.25 if peak else 1)), t + at * beat, 0.78)
        for s in range(4):
            step = (n * 4 + s) % 16
            if step in (0, 3, 6, 8, 10, 11, 14) or (peak and step % 2 == 0):
                note = root + style["tune"][(step // 2 + bar) % 8]
                put(bus["pluck"], pluck(note + (12 if peak and step % 4 == 2 else 0), 0.36), t + s * beat / 4, 0.3 + (0.12 if s == 0 else 0), 0.4 * np.sin(step))
    if reveal:
        roll = snare_roll(beat, min(4, reveal["at"] / beat))
        put(bus["fx"], roll, reveal["at"] - min(4, reveal["at"] / beat) * beat, 0.5)
        pad = chord_hit([root + c for c in style["chords"][0]] + [root + 12], max(0.5, drop - reveal["at"]), 2600, 0.25, 0.5)
        put(bus["chords"], pad, reveal["at"], 0.75)
    if end:
        # Resuelve: acorde largo y el motivo, cada vez más lejos.
        final = [root + c for c in style["chords"][2 if plan["music"] == "impulso" else 0]]
        put(bus["chords"], chord_hit([*final, final[0] + 12], max(1, total - land - 1.2), 3400, 0.01, 1.1), land + 4 * beat, 0.62)
        put(bus["bass"], bass(final[0] - 24 if final[0] > 50 else final[0] - 12, 1.6), land + 4 * beat, 0.8)
        for i in range(12):
            put(bus["pluck"], pluck(final[i % len(final)] + 12 * (1 + i // 4 % 2), 0.5), land + (4 + i * 0.5) * beat, 0.34 * 0.84**i, (-1) ** i * 0.5)
    # El bombo aparta a los demás un instante: de ahí viene el balanceo.
    duck = np.ones(int(total * SR))
    shape = 1 - 0.78 * np.exp(-seconds(beat * 0.95) / 0.1)
    for t in kicks:
        i = int(t * SR)
        seg = duck[i : i + len(shape)]
        np.minimum(seg, shape[: len(seg)], out=seg)
    for n in ("bass", "chords"):
        bus[n] *= duck[:, None]
    bus["pluck"] *= (0.45 + 0.55 * duck)[:, None]
    # Eco de corchea con puntillo, de lado a lado.
    delay, echo = int(beat * 0.75 * SR), np.zeros_like(bus["pluck"])
    for i in range(1, 5):
        echo[delay * i :] += bus["pluck"][: -delay * i, :: -1 if i % 2 else 1] * 0.38**i
    hall = room(1.6, 0.42)
    dry = bus["drums"] * 0.86 + bus["bass"] * 0.62 + bus["chords"] * 0.9 + (bus["pluck"] + band(echo, 400, 6000)) * 0.62 + bus["fx"] * 0.6
    send = bus["chords"] * 0.3 + bus["pluck"] * 0.34 + bus["fx"] * 0.3 + band(bus["drums"], 900) * 0.07
    whole = band(dry + wet(send, hall) * 0.36, 28)
    # Aire: realce suave por encima de 3 kHz, que es lo que hace que suene a actual.
    return whole + band(whole, 3000, order=1) * 0.85 + band(whole, 7500, order=1) * 0.5


def effects(plan, total):
    beat, root = plan["beat"] / 60, STYLES[plan["music"]]["root"]
    out = np.zeros((int(total * SR), 2))
    # nombre: (sonido, ganancia, segundo del pico dentro del sonido y cuándo debe caer respecto a la marca)
    made = {
        "toque": (tap(), 0.5, 0, 0), "tecla": (key(), 0.5, 0, 0), "golpe": (thump(), 0.5, 0, 0), "impacto": (boom(), 0.62, 0, 0), "hondo": (boom() * 0.6, 0.7, 0, 0),
        "barrido": (whoosh(0.62, 5200), 0.3, 0.28, 0.2), "barrido-largo": (whoosh(1.05, 7800), 0.42, 0.47, 0.34), "despega": (lifted(), 0.34, 0, 0.04), "brillo": (shimmer(root), 0.5, 0, 0), "subida": (riser(beat * 2), 0.42, 0, 0),
    }
    for s in plan["sounds"]:
        x, gain, peak, due = made[s["name"]]
        put(out, x, s["f"] / 60 + due - peak, gain * s["gain"])
    return out + wet(out, room(1.2, 0.3, 300)) * 0.12


def voices(plan, total, folder):
    out = np.zeros((int(total * SR), 2))
    for v in plan["voices"]:
        x, rate = sf.read(v["file"], always_2d=False)
        x = x.mean(1) if x.ndim > 1 else x
        if rate != SR:
            x = np.interp(np.arange(0, len(x) * SR / rate) * rate / SR, np.arange(len(x)), x)
        x = band(x, 85)
        x = x / (np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2)) + 1e-9) * 0.15
        put(out, np.tanh(x * 1.5) / 1.35, v["f"] / 60)
    return out


def follow(x, attack, release):
    """Envolvente para apartar la música mientras se habla."""
    step = SR // 200
    level = np.array([np.abs(x[i : i + step]).max() for i in range(0, len(x), step)])
    y, now = np.zeros_like(level), 0.0
    for i, v in enumerate(np.clip(level / 0.05, 0, 1)):
        now += (v - now) * (attack if v > now else release)
        y[i] = now
    return np.interp(np.arange(len(x)), np.arange(len(level)) * step, y)


def main():
    folder = Path(sys.argv[1])
    plan = json.loads((folder / "sonido.json").read_text("utf-8"))
    total = plan["seconds"]
    fade = np.minimum(1, (total - seconds(total)[: int(total * SR)]) / 1.1)[:, None]
    music, fx, voice = compose(plan, total), effects(plan, total), voices(plan, total, folder)
    music *= 0.2 / (np.sqrt(np.mean(music**2)) + 1e-9)
    for name, talk in (("mezcla", voice), ("mezcla-sin-voz", None)):
        bed = music
        if talk is not None and plan["voices"]:
            env = follow(talk[:, 0], 0.35, 0.03)[:, None]
            # Se aparta sobre todo donde vive la voz. Los graves siguen empujando.
            mid = band(music, 300, 5000)
            bed = music * (1 - 0.42 * env) - mid * 0.26 * env
        x = bed + fx * 0.8 + (talk * 1.55 if talk is not None else 0)
        x = np.tanh(x * 1.1) * fade
        sf.write(folder / f"{name}.wav", x / max(1, np.abs(x).max() / 0.97), SR, subtype="PCM_24")


main()
