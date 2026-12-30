"""Recorta cada frase, iguala volumen y ritmo, y apunta en qué instante se dice cada palabra.

Uso: python -I prepare.py <carpeta> [palabras por minuto]
Lee voice/takes/ (lo que deja el narrador) y escribe L<n>.wav y lines.json.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

folder = Path(sys.argv[1])
pace = float(sys.argv[2]) if len(sys.argv) > 2 else 168.0
takes = folder / "voice/takes"
data = json.loads((takes / "local.words.json").read_text(encoding="utf-8"))
PAUSES = {".": 0.2, "?": 0.4, "!": 0.4, "…": 0.4}  # lo que el narrador deja entre dos frases
cursor, lines = 0.0, []
for line in data["lines"]:
    i = line["index"]
    audio, rate = sf.read(takes / f"lines/L{i}.wav", dtype="float32")
    if i:
        cursor += PAUSES.get(data["lines"][i - 1]["text"].rstrip()[-1], 0.2)
    words = [w for w in data["words"] if w["line"] == i]
    start = max(0.0, words[0]["start"] - cursor - 0.06)
    end = min(len(audio) / rate, words[-1]["end"] - cursor + 0.22)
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
                    "start": round((w["start"] - cursor - start) / tempo, 3),
                    "end": round((w["end"] - cursor - start) / tempo, 3),
                }
                for w in words
            ],
        }
    )
    cursor += len(audio) / rate
(folder / "lines.json").write_text(json.dumps(lines, ensure_ascii=False, indent=1), encoding="utf-8")
