"""Recorta cada frase, iguala volumen y ritmo, y apunta en qué instante se dice cada palabra.

Uso: python -I prepare.py <carpeta> [palabras por minuto]
Lee voice/takes/ (lo que deja el narrador) y escribe L<n>.wav y lines.json.
Corta de la toma completa con los tiempos que da el narrador, sin suponer sus pausas ni sus recortes.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

folder = Path(sys.argv[1])
pace = float(sys.argv[2]) if len(sys.argv) > 2 else 190.0
takes = folder / "voice/takes"
data = json.loads((takes / "local.words.json").read_text(encoding="utf-8"))
audio, rate = sf.read(takes / data["audio"]["file"], dtype="float32")
starts = [line["start"] for line in data["lines"]] + [float("inf")]
lines = []
for line, following in zip(data["lines"], starts[1:]):
    i = line["index"]
    words = [w for w in data["words"] if w["line"] == i]
    start = max(0.0, words[0]["start"] - 0.06)
    end = min(len(audio) / rate, words[-1]["end"] + 0.22, following - 0.06)
    cut = audio[int(start * rate) : int(end * rate)].copy()
    edge = int(0.02 * rate)
    cut[:edge] *= np.linspace(0, 1, edge)
    cut[-3 * edge :] *= np.linspace(1, 0, 3 * edge)
    cut *= 10 ** (-20 / 20) / max(1e-4, float(np.sqrt(np.mean(cut[np.abs(cut) > 0.01] ** 2))))
    # Solo se frena lo que va deprisa: acelerar una voz se nota.
    tempo = round(min(1.0, max(0.86, pace / (len(words) / (len(cut) / rate) * 60))), 3)
    raw = folder / "cut.wav"
    sf.write(raw, np.clip(cut, -1, 1), rate)
    stretch = f"rubberband=tempo={tempo}:pitchq=quality:formant=preserved" if tempo != 1 else "anull"
    out = folder / f"L{i}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-af", stretch, "-ar", "48000", out], check=True)
    raw.unlink()
    lines.append(
        {
            "text": line["text"],
            "seconds": round(sf.info(out).duration, 3),
            "words": [
                {
                    "text": w["text"],
                    "start": round((w["start"] - start) / tempo, 3),
                    "end": round((w["end"] - start) / tempo, 3),
                }
                for w in words
            ],
        }
    )
(folder / "lines.json").write_text(json.dumps(lines, ensure_ascii=False, indent=1), encoding="utf-8")
